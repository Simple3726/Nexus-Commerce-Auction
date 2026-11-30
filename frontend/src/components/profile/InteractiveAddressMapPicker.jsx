import { useState, useRef, useCallback, useEffect, useMemo, memo } from 'react';
import {
  autocompleteAddress,
  extractSuggestedAddressLabel,
  getPlaceDetail,
  reverseGeocode,
} from '../../api/user';
import { getBrowserGoogleMapsApiKey } from '../address/googleMapsConfig';

const DEFAULT_CENTER = { lat: 10.7769, lng: 106.7009 }; // Phường Bến Thành, TP. Hồ Chí Minh
const DEFAULT_ZOOM = 15;
const MIN_ZOOM = 5;
const MAX_ZOOM = 19;
const TILE_SIZE = 256;

function haversineMeters(lat1, lng1, lat2, lng2) {
  if (!Number.isFinite(lat1) || !Number.isFinite(lng1) || !Number.isFinite(lat2) || !Number.isFinite(lng2)) {
    return 0;
  }
  const R = 6371000;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
}

let googleMapsPromise = null;
function loadGoogleMapsJsApi(apiKey) {
  if (!apiKey || typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (typeof window.google?.maps?.Map === 'function') {
    return Promise.resolve(window.google.maps);
  }
  if (!googleMapsPromise) {
    googleMapsPromise = new Promise((resolve) => {
      const existing = document.querySelector('script[data-nexus-gmaps="1"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(window.google?.maps || null), { once: true });
        existing.addEventListener('error', () => {
          googleMapsPromise = null;
          resolve(null);
        }, { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&language=vi`;
      script.async = true;
      script.defer = true;
      script.dataset.nexusGmaps = '1';
      script.onload = () => resolve(window.google?.maps || null);
      script.onerror = () => {
        googleMapsPromise = null;
        resolve(null);
      };
      document.head.appendChild(script);
    });
  }
  return googleMapsPromise;
}

function normalizeLocationProvenance(raw) {
  const value = String(raw || '').trim().toUpperCase();
  return value || 'NONE';
}

function isGoogleDerivedProvenance(provenance) {
  const norm = normalizeLocationProvenance(provenance);
  return norm === 'GOOGLE_PLACES' || norm === 'GOOGLE_GEOCODING' || norm === 'GOOGLE';
}

// Web Mercator projection helpers (EPSG:4326 <-> World Pixels at zoom)
function lngToWorldX(lng, zoom) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  return ((lng + 180) / 360) * scale;
}

function latToWorldY(lat, zoom) {
  const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const rad = (clampedLat * Math.PI) / 180;
  const scale = TILE_SIZE * Math.pow(2, zoom);
  return (
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * scale
  );
}

function worldXToLng(worldX, zoom) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const rawLng = (worldX / scale) * 360 - 180;
  return Math.max(-180, Math.min(180, rawLng));
}

function worldYToLat(worldY, zoom) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const n = Math.PI - (2 * Math.PI * worldY) / scale;
  const rawLat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return Math.max(-85.051128, Math.min(85.051128, rawLat));
}

function buildTileUrls(mapLayer, zoom, tileX, tileY) {
  const sub = ['a', 'b', 'c'][Math.abs(tileX + tileY) % 3];
  if (mapLayer === 'satellite') {
    return {
      url: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${tileY}/${tileX}`,
      fallbackUrl: `https://${sub}.tile.openstreetmap.org/${zoom}/${tileX}/${tileY}.png`,
    };
  }
  return {
    url: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${zoom}/${tileY}/${tileX}`,
    fallbackUrl: `https://${sub}.tile.openstreetmap.org/${zoom}/${tileX}/${tileY}.png`,
  };
}

// Public OSM (Photon -> Nominatim) fallback for ArcGIS/OSM map search when backend authoritative provider is unavailable
const VIETNAM_BBOX = '102.14,8.18,109.46,23.39';

function mapPhotonFeatureToSuggestion(feature, idx) {
  const coords = feature?.geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const lng = Number(coords[0]);
  const lat = Number(coords[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const p = feature?.properties || {};
  const streetLine = [p.housenumber, p.street].filter(Boolean).join(' ').trim();
  const mainText = (p.name || streetLine || p.district || p.city || '').trim();
  if (!mainText) return null;

  const ward = (p.district || p.suburb || p.locality || '').trim();
  const province = (p.city || p.state || '').trim();
  const secondaryParts = [];
  if (streetLine && streetLine.toLowerCase() !== mainText.toLowerCase()) {
    secondaryParts.push(streetLine);
  }
  if (ward && ward.toLowerCase() !== mainText.toLowerCase()) {
    secondaryParts.push(ward);
  }
  if (province && province.toLowerCase() !== ward.toLowerCase() && province.toLowerCase() !== mainText.toLowerCase()) {
    secondaryParts.push(province);
  }
  const secondaryText = secondaryParts.join(', ');
  const description = [mainText, secondaryText].filter(Boolean).join(', ');
  const streetAddress = [p.name, streetLine && streetLine !== p.name ? streetLine : '']
    .filter(Boolean)
    .join(', ')
    .trim() || mainText;

  return {
    placeId: `osm-photon-${p.osm_type || 'N'}-${p.osm_id || idx}`,
    mainText,
    secondaryText,
    description,
    streetAddress,
    ward,
    province,
    placeName: p.name || '',
    suggestedLabel: extractSuggestedAddressLabel(p.name || mainText),
    latitude: Number(lat.toFixed(7)),
    longitude: Number(lng.toFixed(7)),
    provider: 'OSM',
    authoritative: false,
  };
}

function mapNominatimItemToSuggestion(item, idx) {
  const lat = Number(item?.lat);
  const lng = Number(item?.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const addr = item?.address || {};
  const streetLine = [addr.house_number, addr.road].filter(Boolean).join(' ').trim();
  const mainText = (
    item.name ||
    streetLine ||
    (item.display_name ? item.display_name.split(',')[0] : '')
  ).trim();
  if (!mainText) return null;

  const ward = (addr.suburb || addr.quarter || addr.village || addr.town || addr.city_district || '').trim();
  const province = (addr.city || addr.state || addr.province || '').trim();
  const description = (item.display_name || [mainText, ward, province].filter(Boolean).join(', ')).trim();
  const secondaryParts = [];
  if (streetLine && streetLine.toLowerCase() !== mainText.toLowerCase()) secondaryParts.push(streetLine);
  if (ward && ward.toLowerCase() !== mainText.toLowerCase()) secondaryParts.push(ward);
  if (province && province.toLowerCase() !== ward.toLowerCase()) secondaryParts.push(province);

  return {
    placeId: `osm-nom-${item.place_id || idx}`,
    mainText,
    secondaryText: secondaryParts.join(', ') || description,
    description,
    streetAddress: [item.name, streetLine && streetLine !== item.name ? streetLine : '']
      .filter(Boolean)
      .join(', ')
      .trim() || mainText,
    ward,
    province,
    placeName: item.name || '',
    suggestedLabel: extractSuggestedAddressLabel(item.name || mainText),
    latitude: Number(lat.toFixed(7)),
    longitude: Number(lng.toFixed(7)),
    provider: 'OSM',
    authoritative: false,
  };
}

async function searchOsmPlacesFallback(query, { lat, lng, limit = 5, signal } = {}) {
  if (typeof fetch !== 'function' || !query || query.trim().length < 2) return [];
  const q = query.trim();

  // 1. Try Photon (fast OSM autocomplete with Vietnam bounding box & location bias)
  try {
    const photonParams = new URLSearchParams({
      q,
      limit: String(limit),
      bbox: VIETNAM_BBOX,
    });
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      photonParams.set('lat', String(lat));
      photonParams.set('lon', String(lng));
    }
    const resp = await fetch(`https://photon.komoot.io/api/?${photonParams.toString()}`, {
      method: 'GET',
      signal,
    });
    if (resp.ok) {
      const json = await resp.json();
      const features = Array.isArray(json?.features) ? json.features : [];
      const mapped = features.map(mapPhotonFeatureToSuggestion).filter(Boolean);
      if (mapped.length > 0) {
        return mapped.slice(0, limit);
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError' || signal?.aborted) throw err;
  }

  // 2. Fallback to OpenStreetMap Nominatim Vietnam search
  try {
    const nomParams = new URLSearchParams({
      q,
      format: 'json',
      addressdetails: '1',
      countrycodes: 'vn',
      limit: String(limit),
    });
    const resp = await fetch(`https://nominatim.openstreetmap.org/search?${nomParams.toString()}`, {
      method: 'GET',
      headers: { 'Accept-Language': 'vi,en' },
      signal,
    });
    if (resp.ok) {
      const list = await resp.json();
      if (Array.isArray(list)) {
        return list.map(mapNominatimItemToSuggestion).filter(Boolean).slice(0, limit);
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError' || signal?.aborted) throw err;
  }

  return [];
}

const InteractiveAddressMapPickerComponent = ({
  latitude,
  longitude,
  onLocationSelect,
  pinChallengeMode = false,
  locationProvenance = 'NONE',
  anchorCenter = null,
  maxDriftMeters = null,
  onPinDrag = null,
  onGoogleMapStateChange = null,
}) => {
  const googleMapsApiKey = getBrowserGoogleMapsApiKey();
  const hasInitialCoords =
    latitude !== null &&
    latitude !== undefined &&
    latitude !== '' &&
    longitude !== null &&
    longitude !== undefined &&
    longitude !== '' &&
    Number.isFinite(Number(latitude)) &&
    Number.isFinite(Number(longitude));

  const [markerPos, setMarkerPos] = useState(() =>
    hasInitialCoords
      ? { lat: Number(latitude), lng: Number(longitude) }
      : DEFAULT_CENTER
  );
  const [mapCenter, setMapCenter] = useState(() =>
    hasInitialCoords
      ? { lat: Number(latitude), lng: Number(longitude) }
      : DEFAULT_CENTER
  );
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [mapLayer, setMapLayer] = useState('street'); // 'street' | 'satellite'

  // Search / Autocomplete state
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);

  // Reverse geocoding & Geolocation state
  const [isReversing, setIsReversing] = useState(false);
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [resolvedAddressText, setResolvedAddressText] = useState('');
  const [statusNote, setStatusNote] = useState('');

  // High-performance DOM & state refs (avoid React re-renders during 60/120fps drag)
  const mapContainerRef = useRef(null);
  const worldLayerRef = useRef(null);
  const markerElRef = useRef(null);
  const googleLayerRef = useRef(null);
  const googleMapInstanceRef = useRef(null);
  const googleMarkerRef = useRef(null);
  const [googleMapReady, setGoogleMapReady] = useState(false);
  const [googleMapLoadFailed, setGoogleMapLoadFailed] = useState(false);

  const [prevPropProvenance, setPrevPropProvenance] = useState(locationProvenance);
  const [internalProvenance, setInternalProvenance] = useState(() =>
    normalizeLocationProvenance(locationProvenance)
  );
  if (locationProvenance !== prevPropProvenance) {
    setPrevPropProvenance(locationProvenance);
    setInternalProvenance(normalizeLocationProvenance(locationProvenance));
  }

  const effectiveProvenance = normalizeLocationProvenance(internalProvenance);
  const isGoogleDerived = Boolean(pinChallengeMode) || isGoogleDerivedProvenance(effectiveProvenance);
  const googleMapUnavailable = isGoogleDerived && (!googleMapsApiKey || googleMapLoadFailed);

  const anchorLat = anchorCenter?.lat ?? null;
  const anchorLng = anchorCenter?.lng ?? null;

  const coordSyncKey = hasInitialCoords
    ? `${Number(latitude).toFixed(7)},${Number(longitude).toFixed(7)}`
    : '';
  const [prevPinMode, setPrevPinMode] = useState(pinChallengeMode);
  const [prevChallengeCoordKey, setPrevChallengeCoordKey] = useState(
    pinChallengeMode ? coordSyncKey : ''
  );
  if (pinChallengeMode !== prevPinMode || (pinChallengeMode && coordSyncKey && coordSyncKey !== prevChallengeCoordKey)) {
    if (pinChallengeMode !== prevPinMode) {
      setPrevPinMode(pinChallengeMode);
    }
    if (pinChallengeMode && coordSyncKey) {
      setPrevChallengeCoordKey(coordSyncKey);
      const nextPos = { lat: Number(latitude), lng: Number(longitude) };
      setMarkerPos(nextPos);
      setMapCenter(nextPos);
      setZoom(17);
    }
  }

  const currentDriftMeters = useMemo(() => {
    if (!pinChallengeMode || anchorLat == null || anchorLng == null) return null;
    return Math.round(
      haversineMeters(anchorLat, anchorLng, markerPos.lat, markerPos.lng)
    );
  }, [pinChallengeMode, anchorLat, anchorLng, markerPos.lat, markerPos.lng]);

  const performReverseGeocodeRef = useRef(null);
  const coordPreviewRef = useRef(null);
  const debounceTimerRef = useRef(null);
  const searchAbortRef = useRef(null);
  const reverseAbortRef = useRef(null);
  const reverseCacheRef = useRef(new Map());
  const osmSearchCacheRef = useRef(new Map());
  const searchBoxContainerRef = useRef(null);
  const interactionRef = useRef({
    mode: null, // 'pan' | 'marker' | null
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
    rect: null,
    startCenterWorldX: 0,
    startCenterWorldY: 0,
  });

  // Sync external latitude/longitude props ONLY when changed from outside (e.g. opening Edit modal)
  const [prevCoords, setPrevCoords] = useState({ lat: latitude, lng: longitude });
  if (latitude !== prevCoords.lat || longitude !== prevCoords.lng) {
    setPrevCoords({ lat: latitude, lng: longitude });
    if (hasInitialCoords) {
      const nextLat = Number(latitude);
      const nextLng = Number(longitude);
      const isEchoFromSelf =
        Math.abs(markerPos.lat - nextLat) < 1e-6 &&
        Math.abs(markerPos.lng - nextLng) < 1e-6;

      if (!isEchoFromSelf) {
        setMarkerPos({ lat: nextLat, lng: nextLng });
        setMapCenter({ lat: nextLat, lng: nextLng });
      }
    }
  }

  // Keep latest zoom & mapCenter in a ref for non-passive wheel listener
  const viewStateRef = useRef({ mapCenter, zoom, markerPos });
  useEffect(() => {
    viewStateRef.current = { mapCenter, zoom, markerPos };
  }, [mapCenter, zoom, markerPos]);

  // Reset transient GPU transform right after mapCenter/zoom commits
  useEffect(() => {
    if (worldLayerRef.current) {
      worldLayerRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
  }, [mapCenter, zoom]);

  // Attach non-passive wheel zoom listener so scrolling over map zooms smoothly without scrolling modal
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return undefined;

    let wheelRaf = null;
    const handleWheel = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (wheelRaf) return;

      const delta = e.deltaY < 0 ? 1 : -1;
      const clientX = e.clientX;
      const clientY = e.clientY;

      wheelRaf = requestAnimationFrame(() => {
        wheelRaf = null;
        const { mapCenter: curCenter, zoom: curZoom } = viewStateRef.current;
        const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, curZoom + delta));
        if (nextZoom === curZoom) return;

        // Cursor-centered zoom (keeps point under cursor stationary like Google Maps)
        const rect = container.getBoundingClientRect();
        const offsetX = clientX - rect.left - rect.width / 2;
        const offsetY = clientY - rect.top - rect.height / 2;

        const cursorWorldX = lngToWorldX(curCenter.lng, curZoom) + offsetX;
        const cursorWorldY = latToWorldY(curCenter.lat, curZoom) + offsetY;
        const cursorLng = worldXToLng(cursorWorldX, curZoom);
        const cursorLat = worldYToLat(cursorWorldY, curZoom);

        const nextCenterWorldX = lngToWorldX(cursorLng, nextZoom) - offsetX;
        const nextCenterWorldY = latToWorldY(cursorLat, nextZoom) - offsetY;

        setZoom(nextZoom);
        setMapCenter({
          lat: Number(worldYToLat(nextCenterWorldY, nextZoom).toFixed(7)),
          lng: Number(worldXToLng(nextCenterWorldX, nextZoom).toFixed(7)),
        });
      });
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      container.removeEventListener('wheel', handleWheel);
      if (wheelRaf) cancelAnimationFrame(wheelRaf);
    };
  }, []);

  const performReverseGeocode = useCallback(
    async (lat, lng, sourceLabel = 'bản đồ', { recenter = false } = {}) => {
      const cleanLat = Number(Number(lat).toFixed(7));
      const cleanLng = Number(Number(lng).toFixed(7));

      setMarkerPos({ lat: cleanLat, lng: cleanLng });
      if (recenter) {
        setMapCenter({ lat: cleanLat, lng: cleanLng });
      }

      if (pinChallengeMode) {
        if (!googleMapsApiKey || googleMapLoadFailed) {
          return;
        }
        const distMeters =
          anchorLat != null && anchorLng != null
            ? Math.round(haversineMeters(anchorLat, anchorLng, cleanLat, cleanLng))
            : 0;
        setStatusNote(`Đã cập nhật ghim tại (${cleanLat.toFixed(5)}, ${cleanLng.toFixed(5)}) — cách điểm gợi ý ${distMeters}m`);
        if (onPinDrag) {
          onPinDrag({ latitude: cleanLat, longitude: cleanLng, distanceMeters: distMeters });
        }
        if (onLocationSelect) {
          onLocationSelect({
            latitude: cleanLat,
            longitude: cleanLng,
            source: 'pin_challenge',
          });
        }
        return;
      }

      if (sourceLabel !== 'GPS hiện tại') {
        setInternalProvenance('USER_PIN');
      }

      const cacheKey = `${cleanLat.toFixed(4)},${cleanLng.toFixed(4)}`;
      if (reverseCacheRef.current.has(cacheKey)) {
        const cached = reverseCacheRef.current.get(cacheKey);
        setResolvedAddressText(cached.formatted || `${cleanLat}, ${cleanLng}`);
        setStatusNote(`Đã cập nhật vị trí từ ${sourceLabel}`);
        if (onLocationSelect) {
          onLocationSelect({
            ...cached.payload,
            latitude: cleanLat,
            longitude: cleanLng,
          });
        }
        return;
      }

      if (reverseAbortRef.current) {
        reverseAbortRef.current.abort();
      }
      const abortController = new AbortController();
      reverseAbortRef.current = abortController;

      setIsReversing(true);
      setStatusNote(`Đang lấy địa chỉ tại (${cleanLat.toFixed(4)}, ${cleanLng.toFixed(4)})...`);

      try {
        const res = await reverseGeocode(cleanLat, cleanLng, {
          signal: abortController.signal,
        });
        if (abortController.signal.aborted) return;

        const formatted =
          res?.formattedAddress ||
          res?.formatted_address ||
          [res?.streetAddress || res?.street_address, res?.ward, res?.province]
            .filter(Boolean)
            .join(', ');

        setResolvedAddressText(formatted || `${cleanLat}, ${cleanLng}`);
        setStatusNote(`Đã cập nhật vị trí từ ${sourceLabel}`);

        const payload = {
          latitude: cleanLat,
          longitude: cleanLng,
          streetAddress: res?.streetAddress || res?.street_address || '',
          ward: res?.ward || '',
          province: res?.province || '',
          fullAddress: formatted || '',
          placeName: res?.placeName || '',
          suggestedLabel: res?.suggestedLabel || res?.placeName || '',
          source: 'reverse',
          providerPlaceId: res?.placeId || res?.place_id || null,
          mapProvider: res?.provider || 'APPROXIMATE',
        };

        reverseCacheRef.current.set(cacheKey, { formatted, payload });

        if (onLocationSelect) {
          onLocationSelect(payload);
        }
      } catch (err) {
        if (err?.name === 'AbortError' || abortController.signal.aborted) return;
        setStatusNote('Đã lưu tọa độ GPS (bạn có thể chỉnh sửa địa chỉ bên dưới)');
        if (onLocationSelect) {
          onLocationSelect({
            latitude: cleanLat,
            longitude: cleanLng,
          });
        }
        return;
      } finally {
        if (reverseAbortRef.current === abortController) {
          setIsReversing(false);
        }
      }
    },
    [onLocationSelect, pinChallengeMode, anchorLat, anchorLng, onPinDrag, googleMapsApiKey, googleMapLoadFailed]
  );

  useEffect(() => {
    performReverseGeocodeRef.current = performReverseGeocode;
  }, [performReverseGeocode]);

  useEffect(() => {
    if (typeof onGoogleMapStateChange === 'function') {
      onGoogleMapStateChange({
        required: isGoogleDerived,
        ready: Boolean(googleMapsApiKey && googleMapReady && !googleMapLoadFailed),
        unavailable: googleMapUnavailable,
        provenance: effectiveProvenance,
      });
    }
  }, [
    onGoogleMapStateChange,
    isGoogleDerived,
    googleMapsApiKey,
    googleMapReady,
    googleMapLoadFailed,
    googleMapUnavailable,
    effectiveProvenance,
  ]);

  useEffect(() => {
    let active = true;
    if (!googleMapsApiKey || !googleLayerRef.current) {
      return undefined;
    }
    loadGoogleMapsJsApi(googleMapsApiKey).then((gmaps) => {
      if (!active || !googleLayerRef.current) return;
      if (!gmaps || typeof gmaps.Map !== 'function') {
        setGoogleMapLoadFailed(true);
        setGoogleMapReady(false);
        return;
      }
      setGoogleMapLoadFailed(false);
      if (!googleMapInstanceRef.current) {
        const map = new gmaps.Map(googleLayerRef.current, {
          center: markerPos,
          zoom: pinChallengeMode ? 17 : zoom,
          mapTypeId: mapLayer === 'satellite' ? 'hybrid' : 'roadmap',
          disableDefaultUI: false,
          gestureHandling: 'greedy',
        });
        const marker = new gmaps.Marker({
          position: markerPos,
          map,
          draggable: true,
        });
        marker.addListener('dragend', () => {
          const pos = marker.getPosition();
          if (pos && performReverseGeocodeRef.current) {
            performReverseGeocodeRef.current(pos.lat(), pos.lng(), 'kéo thả ghim Google Maps', { recenter: false });
          }
        });
        map.addListener('click', (ev) => {
          if (ev?.latLng && performReverseGeocodeRef.current) {
            marker.setPosition(ev.latLng);
            performReverseGeocodeRef.current(ev.latLng.lat(), ev.latLng.lng(), 'chọn trên Google Maps', { recenter: false });
          }
        });
        googleMapInstanceRef.current = map;
        googleMarkerRef.current = marker;
      }
      setGoogleMapReady(true);
    });
    return () => {
      active = false;
    };
    // Initialize Google Maps JS instance once when API key is provided
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleMapsApiKey]);

  useEffect(() => {
    if (googleMapReady && googleMapInstanceRef.current && googleMarkerRef.current) {
      googleMarkerRef.current.setPosition(markerPos);
      googleMapInstanceRef.current.panTo(markerPos);
    }
  }, [googleMapReady, markerPos]);

  // Close autocomplete dropdown when clicking outside the search box
  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (
        searchBoxContainerRef.current &&
        !searchBoxContainerRef.current.contains(event.target)
      ) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Unified search: backend provider first, then free OSM (Photon -> Nominatim) fallback on ArcGIS/OSM map
  const fetchSuggestionsWithFallback = useCallback(
    async (queryText, signal) => {
      const q = queryText.trim();
      if (q.length < 2) return [];

      try {
        const list = await autocompleteAddress(q, {
          lat: markerPos.lat,
          lng: markerPos.lng,
          limit: 5,
          signal,
        });
        if (Array.isArray(list) && list.length > 0) {
          return list;
        }
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) {
          throw err;
        }
        // Backend authoritative provider unavailable (e.g. missing GOOGLE_PLACES_API_KEY) -> fall through to OSM
      }

      if (pinChallengeMode) {
        return [];
      }

      const cacheKey = q.toLowerCase();
      if (osmSearchCacheRef.current.has(cacheKey)) {
        return osmSearchCacheRef.current.get(cacheKey);
      }

      const fallbackList = await searchOsmPlacesFallback(q, {
        lat: markerPos.lat,
        lng: markerPos.lng,
        limit: 5,
        signal,
      });
      if (fallbackList.length > 0) {
        osmSearchCacheRef.current.set(cacheKey, fallbackList);
      }
      return fallbackList;
    },
    [markerPos.lat, markerPos.lng, pinChallengeMode]
  );

  // Autocomplete input handler with 250ms debounce & AbortController
  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchQuery(val);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    if (searchAbortRef.current) {
      searchAbortRef.current.abort();
    }

    if (!val || val.trim().length < 2) {
      setSuggestions([]);
      setShowDropdown(false);
      setIsSearching(false);
      return;
    }

    debounceTimerRef.current = setTimeout(async () => {
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setIsSearching(true);
      try {
        const list = await fetchSuggestionsWithFallback(val.trim(), controller.signal);
        if (!controller.signal.aborted) {
          setSuggestions(Array.isArray(list) ? list : []);
          setShowDropdown(true);
        }
      } catch (err) {
        if (err?.name !== 'AbortError' && !controller.signal.aborted) {
          setSuggestions([]);
          setShowDropdown(false);
        }
      } finally {
        if (searchAbortRef.current === controller) {
          setIsSearching(false);
        }
      }
    }, 250);
  };

  // Select suggestion from Autocomplete dropdown
  const handleSelectSuggestion = async (suggestion) => {
    setShowDropdown(false);
    setSearchQuery(suggestion.description || suggestion.mainText || '');
    setIsReversing(true);
    setStatusNote('Đang di chuyển tới địa điểm...');

    try {
      let detail = suggestion;
      if (
        suggestion.latitude === undefined ||
        suggestion.latitude === null ||
        suggestion.longitude === undefined ||
        suggestion.longitude === null
      ) {
        detail = await getPlaceDetail(suggestion.placeId || suggestion.place_id, {
          lat: markerPos.lat,
          lng: markerPos.lng,
        });
      }

      const nextLat = Number(
        Number(detail?.latitude ?? suggestion?.latitude ?? DEFAULT_CENTER.lat).toFixed(7)
      );
      const nextLng = Number(
        Number(detail?.longitude ?? suggestion?.longitude ?? DEFAULT_CENTER.lng).toFixed(7)
      );

      let street =
        detail?.streetAddress ||
        detail?.street_address ||
        suggestion.streetAddress ||
        suggestion.mainText ||
        '';
      let ward = detail?.ward || suggestion.ward || '';
      let province = detail?.province || suggestion.province || '';

      const suggestedLabel =
        detail?.suggestedLabel ||
        detail?.placeName ||
        suggestion.suggestedLabel ||
        suggestion.placeName ||
        extractSuggestedAddressLabel(suggestion.mainText || suggestion.main_text || '');

      // Enrich OSM POI results when ward/province is missing or is an industrial zone rather than an administrative Ward/Commune
      if (
        (suggestion.provider === 'OSM' || !province || !ward || /^(khu\s|kcn\b)/i.test(ward)) &&
        Number.isFinite(nextLat) &&
        Number.isFinite(nextLng)
      ) {
        try {
          const rev = await reverseGeocode(nextLat, nextLng);
          if (rev) {
            if (ward && /^(khu\s|kcn\b)/i.test(ward) && rev.ward && rev.ward !== ward) {
              if (!street.toLowerCase().includes(ward.toLowerCase())) {
                street = [street, ward].filter(Boolean).join(', ');
              }
              ward = rev.ward;
            } else if (!ward && rev.ward) {
              ward = rev.ward;
            }
            if (!province && rev.province) {
              province = rev.province;
            }
          }
        } catch {
          // keep suggestion components on reverse failure
        }
      }

      const formatted =
        [street, ward, province].filter(Boolean).join(', ') ||
        detail?.formattedAddress ||
        detail?.formatted_address ||
        suggestion.description ||
        '';

      const selectedProvenance = normalizeLocationProvenance(
        detail?.provider || suggestion?.provider || 'NONE'
      );
      setInternalProvenance(selectedProvenance);
      setSearchQuery(formatted);
      setMarkerPos({ lat: nextLat, lng: nextLng });
      setMapCenter({ lat: nextLat, lng: nextLng });
      setZoom(17);
      setResolvedAddressText(formatted);
      setStatusNote(
        isGoogleDerivedProvenance(selectedProvenance) && (!googleMapsApiKey || googleMapLoadFailed)
          ? 'Đã nhận gợi ý từ Google nhưng thiếu Google Maps JavaScript API key để hiển thị bản đồ.'
          : 'Đã chọn địa điểm từ gợi ý bản đồ'
      );

      if (onLocationSelect) {
        onLocationSelect({
          latitude: nextLat,
          longitude: nextLng,
          streetAddress: street,
          ward,
          province,
          fullAddress: formatted,
          placeName: suggestedLabel,
          suggestedLabel,
          source: 'autocomplete',
          providerPlaceId:
            detail?.placeId ||
            detail?.place_id ||
            suggestion.placeId ||
            suggestion.place_id ||
            null,
          mapProvider: detail?.provider || suggestion.provider || 'NONE',
        });
      }
    } finally {
      setIsReversing(false);
    }
  };

  // Execute search immediately on clicking magnifying glass or pressing Enter
  const handleExecuteSearch = async (overrideQuery) => {
    const q = (typeof overrideQuery === 'string' ? overrideQuery : searchQuery).trim();
    if (!q) return;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    if (searchAbortRef.current) {
      searchAbortRef.current.abort();
    }

    if (suggestions.length > 0) {
      handleSelectSuggestion(suggestions[0]);
      return;
    }

    const controller = new AbortController();
    searchAbortRef.current = controller;
    setIsSearching(true);
    try {
      const list = await fetchSuggestionsWithFallback(q, controller.signal);
      if (!controller.signal.aborted) {
        const results = Array.isArray(list) ? list : [];
        setSuggestions(results);
        if (results.length > 0) {
          handleSelectSuggestion(results[0]);
        } else {
          setShowDropdown(false);
          setStatusNote(`Không tìm thấy kết quả cho "${q}"`);
        }
      }
    } catch (err) {
      if (err?.name !== 'AbortError' && !controller.signal.aborted) {
        setSuggestions([]);
      }
    } finally {
      if (searchAbortRef.current === controller) {
        setIsSearching(false);
      }
    }
  };

  // Browser Geolocation API ("Use Current Location")
  const handleUseCurrentLocation = () => {
    if (pinChallengeMode && googleMapUnavailable) {
      setStatusNote('Không thể định vị trên bản đồ khi chưa cấu hình Google Maps JavaScript API.');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatusNote('Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }

    setIsLocatingGps(true);
    setStatusNote('Đang xác định vị trí GPS hiện tại của bạn...');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocatingGps(false);
        if (!pinChallengeMode) {
          setInternalProvenance('USER_GPS');
        }
        const lat = Number(pos.coords.latitude.toFixed(7));
        const lng = Number(pos.coords.longitude.toFixed(7));
        setZoom(17);
        performReverseGeocode(lat, lng, 'GPS hiện tại', { recenter: true });
      },
      () => {
        setIsLocatingGps(false);
        setStatusNote(
          'Không thể truy cập GPS (vui lòng cấp quyền vị trí hoặc chọn trực tiếp trên bản đồ).'
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  };

  // Convert viewport clientX/clientY to LatLng using cached rect
  const clientXYToLatLng = (clientX, clientY, rect, centerWorldX, centerWorldY, curZoom) => {
    const width = rect?.width || 560;
    const height = rect?.height || 256;
    const offsetX = clientX - (rect?.left || 0) - width / 2;
    const offsetY = clientY - (rect?.top || 0) - height / 2;

    return {
      lat: Number(worldYToLat(centerWorldY + offsetY, curZoom).toFixed(7)),
      lng: Number(worldXToLng(centerWorldX + offsetX, curZoom).toFixed(7)),
      offsetX,
      offsetY,
    };
  };

  // Unified GPU-accelerated Pointer Handlers (Pan Map OR Drag Marker OR Click-to-Pin)
  const handleCanvasPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const container = mapContainerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    interactionRef.current = {
      mode: 'pan',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
      rect,
      startCenterWorldX: lngToWorldX(mapCenter.lng, zoom),
      startCenterWorldY: latToWorldY(mapCenter.lat, zoom),
    };
    container.classList.remove('cursor-grab');
    container.classList.add('cursor-grabbing');
    if (container.setPointerCapture && e.pointerId !== undefined) {
      try {
        container.setPointerCapture(e.pointerId);
      } catch {
        // ignore in synthetic test environments
      }
    }
  };

  const handleMarkerPointerDown = (e) => {
    e.stopPropagation();
    if (e.button !== undefined && e.button !== 0) return;
    const container = mapContainerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    interactionRef.current = {
      mode: 'marker',
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
      rect,
      startCenterWorldX: lngToWorldX(mapCenter.lng, zoom),
      startCenterWorldY: latToWorldY(mapCenter.lat, zoom),
    };
    container.classList.remove('cursor-grab');
    container.classList.add('cursor-grabbing');
    if (container.setPointerCapture && e.pointerId !== undefined) {
      try {
        container.setPointerCapture(e.pointerId);
      } catch {
        // ignore in synthetic test environments
      }
    }
  };

  const handleCanvasPointerMove = (e) => {
    const state = interactionRef.current;
    if (!state.mode) return;

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    state.lastX = e.clientX;
    state.lastY = e.clientY;

    if (!state.moved && Math.hypot(dx, dy) > 4) {
      state.moved = true;
    }

    if (state.mode === 'pan' && state.moved) {
      // Pure GPU compositor translation - 0 React re-renders!
      if (worldLayerRef.current) {
        worldLayerRef.current.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      }
    } else if (state.mode === 'marker') {
      const pos = clientXYToLatLng(
        e.clientX,
        e.clientY,
        state.rect,
        state.startCenterWorldX,
        state.startCenterWorldY,
        zoom
      );
      if (markerElRef.current) {
        markerElRef.current.style.transform = `translate3d(${pos.offsetX}px, ${pos.offsetY}px, 0) translate(-50%, -100%) scale(1.18)`;
      }
      if (coordPreviewRef.current) {
        coordPreviewRef.current.textContent = `${pos.lat.toFixed(6)}, ${pos.lng.toFixed(6)}`;
      }
    }
  };

  const finishPointerInteraction = (e) => {
    const state = interactionRef.current;
    if (!state.mode) return;

    const container = mapContainerRef.current;
    if (container) {
      container.classList.remove('cursor-grabbing');
      container.classList.add('cursor-grab');
    }
    if (container?.releasePointerCapture && state.pointerId !== undefined) {
      try {
        container.releasePointerCapture(state.pointerId);
      } catch {
        // ignore
      }
    }

    const mode = state.mode;
    const wasMoved = state.moved;
    const clientX = e?.clientX ?? state.lastX;
    const clientY = e?.clientY ?? state.lastY;
    const dx = clientX - state.startX;
    const dy = clientY - state.startY;

    interactionRef.current.mode = null;

    if (mode === 'pan') {
      if (wasMoved) {
        // Commit panned mapCenter smoothly without moving marker or triggering network spam
        const nextCenterWorldX = state.startCenterWorldX - dx;
        const nextCenterWorldY = state.startCenterWorldY - dy;
        setMapCenter({
          lat: Number(worldYToLat(nextCenterWorldY, zoom).toFixed(7)),
          lng: Number(worldXToLng(nextCenterWorldX, zoom).toFixed(7)),
        });
      } else {
        // Clean click on map -> drop marker right under cursor without jumping mapCenter
        const clicked = clientXYToLatLng(
          clientX,
          clientY,
          state.rect,
          state.startCenterWorldX,
          state.startCenterWorldY,
          zoom
        );
        performReverseGeocode(clicked.lat, clicked.lng, 'vị trí click trên bản đồ', {
          recenter: false,
        });
      }
    } else if (mode === 'marker') {
      const dropped = clientXYToLatLng(
        clientX,
        clientY,
        state.rect,
        state.startCenterWorldX,
        state.startCenterWorldY,
        zoom
      );
      if (markerElRef.current) {
        markerElRef.current.style.transform = `translate3d(${Math.round(dropped.offsetX)}px, ${Math.round(dropped.offsetY)}px, 0) translate(-50%, -100%)`;
      }
      performReverseGeocode(dropped.lat, dropped.lng, 'kéo thả ghim', {
        recenter: false,
      });
    }
  };

  // Fallback click handler for keyboard / synthetic test fireEvent.click
  const handleFallbackClick = (e) => {
    if (e.detail !== 0) return; // Real mouse clicks already handled via pointerup
    const container = mapContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const clicked = clientXYToLatLng(
      e.clientX,
      e.clientY,
      rect,
      lngToWorldX(mapCenter.lng, zoom),
      latToWorldY(mapCenter.lat, zoom),
      zoom
    );
    performReverseGeocode(clicked.lat, clicked.lng, 'vị trí click trên bản đồ', {
      recenter: false,
    });
  };

  // Memoized overscan tile grid (7x5 = 1792x1280px) so surrounding tiles are preloaded during pan
  const { tiles, markerOffsetX, markerOffsetY } = useMemo(() => {
    const centerWorldX = lngToWorldX(mapCenter.lng, zoom);
    const centerWorldY = latToWorldY(mapCenter.lat, zoom);

    const centerTileX = Math.floor(centerWorldX / TILE_SIZE);
    const centerTileY = Math.floor(centerWorldY / TILE_SIZE);
    const maxTile = Math.pow(2, zoom);

    const tileList = [];
    for (let dx = -3; dx <= 3; dx++) {
      for (let dy = -3; dy <= 3; dy++) {
        const rawX = centerTileX + dx;
        const tileY = centerTileY + dy;
        if (tileY < 0 || tileY >= maxTile) continue;
        const tileX = ((rawX % maxTile) + maxTile) % maxTile;

        const tileWorldX = rawX * TILE_SIZE;
        const tileWorldY = tileY * TILE_SIZE;
        const offsetX = Math.round(tileWorldX - centerWorldX);
        const offsetY = Math.round(tileWorldY - centerWorldY);

        const { url, fallbackUrl } = buildTileUrls(mapLayer, zoom, tileX, tileY);

        tileList.push({
          key: `${mapLayer}-${zoom}-${rawX}-${tileY}`,
          url,
          fallbackUrl,
          offsetX,
          offsetY,
        });
      }
    }

    return {
      tiles: tileList,
      markerOffsetX: Math.round(lngToWorldX(markerPos.lng, zoom) - centerWorldX),
      markerOffsetY: Math.round(latToWorldY(markerPos.lat, zoom) - centerWorldY),
    };
  }, [mapCenter.lat, mapCenter.lng, markerPos.lat, markerPos.lng, zoom, mapLayer]);

  return (
    <div className="p-3 bg-surface-container-low/85 border border-line rounded-xl space-y-2.5">
      {/* Header & Layer / GPS Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[18px] text-primary">
            map
          </span>
          <span className="text-xs font-semibold text-on-surface">
            Chọn vị trí trên bản đồ
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Layer Switcher: Street vs Hybrid Satellite Imagery (Neutral Gray style) */}
          <div className="inline-flex rounded-xl shadow-2xs border border-line bg-surface-container-lowest p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setMapLayer('street')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${mapLayer === 'street'
                ? 'bg-neutral-600 text-white shadow-2xs'
                : 'text-secondary hover:text-on-surface hover:bg-surface-container-low'
                }`}
              title="Bản đồ đường phố chi tiết tiếng Việt"
            >
              <span className="material-symbols-outlined text-[13px]">map</span>
              <span>Đường phố</span>
            </button>
            <button
              type="button"
              onClick={() => setMapLayer('satellite')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${mapLayer === 'satellite'
                ? 'bg-neutral-600 text-white shadow-2xs'
                : 'text-secondary hover:text-on-surface hover:bg-surface-container-low'
                }`}
              title="Ảnh vệ tinh thực tế kèm tên đường tiếng Việt"
            >
              <span className="material-symbols-outlined text-[13px]">satellite_alt</span>
              <span>Vệ tinh thực tế</span>
            </button>
          </div>

          <button
            type="button"
            disabled={googleMapUnavailable}
            onClick={() =>
              performReverseGeocode(
                markerPos.lat,
                markerPos.lng,
                'nút Chọn vị trí này',
                { recenter: true }
              )
            }
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 bg-primary hover:bg-primary-hover text-on-primary font-semibold rounded-xl shadow-2xs transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[14px]">
              pin_drop
            </span>
            <span>Chọn vị trí này</span>
          </button>
        </div>
      </div>

      {/* Search Bar + Use Current Location Row */}
      <div className="flex items-center gap-2">
        {/* Smart Address Autocomplete Search Box */}
        <div ref={searchBoxContainerRef} className="relative flex-1 min-w-0">
          <div className="relative flex items-center">
            <button
              type="button"
              onClick={() => handleExecuteSearch()}
              className="absolute left-2 text-secondary hover:text-primary hover:bg-surface-container-low p-1 rounded-lg transition-colors cursor-pointer z-10"
              title="Tìm kiếm địa điểm này"
              aria-label="Tìm kiếm"
            >
              <span className="material-symbols-outlined text-[17px] block">
                search
              </span>
            </button>
            <input
              type="text"
              value={searchQuery}
              onChange={handleSearchChange}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleExecuteSearch();
                }
              }}
              onFocus={() => {
                if (suggestions.length > 0) setShowDropdown(true);
              }}
              placeholder="Tìm nhanh tòa nhà, trường học, số nhà, tên đường..."
              aria-label="Tìm kiếm địa điểm trên bản đồ"
              className="w-full bg-surface-container-lowest border border-line rounded-xl pl-9 pr-8 py-2.5 text-xs text-on-surface placeholder:text-secondary/70 focus:border-primary focus:ring-2 focus:ring-primary/15 focus:outline-none transition-all"
            />
            {(isSearching || isReversing) && (
              <span className="w-3.5 h-3.5 border-2 border-line border-t-primary rounded-full animate-spin absolute right-3"></span>
            )}
            {!isSearching && !isReversing && searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSuggestions([]);
                  setShowDropdown(false);
                }}
                className="absolute right-2.5 text-secondary hover:text-on-surface cursor-pointer"
                title="Xóa tìm kiếm"
              >
                <span className="material-symbols-outlined text-[15px]">
                  close
                </span>
              </button>
            )}
          </div>

          {/* Autocomplete Suggestions Dropdown */}
          {showDropdown && suggestions.length > 0 && (
            <ul
              role="listbox"
              aria-label="Gợi ý địa chỉ"
              className="absolute z-50 mt-1.5 w-full bg-surface-container-lowest border border-line rounded-xl shadow-[0_14px_38px_-8px_rgba(27,28,26,0.18)] max-h-52 overflow-y-auto p-1.5 space-y-0.5"
            >
              {suggestions.map((item, idx) => (
                <li key={item.placeId || item.place_id || idx}>
                  <button
                    type="button"
                    onClick={() => handleSelectSuggestion(item)}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-brand-light/70 flex items-start gap-2.5 transition-colors duration-100 cursor-pointer group"
                  >
                    <span className="material-symbols-outlined text-[16px] text-primary shrink-0 mt-0.5">
                      location_on
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-on-surface group-hover:text-primary truncate">
                        {item.mainText || item.main_text || item.description}
                      </div>
                      {(item.secondaryText || item.secondary_text || item.description) && (
                        <div className="text-[11px] text-secondary truncate">
                          {item.secondaryText || item.secondary_text || item.description}
                        </div>
                      )}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {showDropdown && !isSearching && suggestions.length === 0 && searchQuery.trim().length >= 2 && (
            <div
              role="status"
              className="absolute z-50 mt-1.5 w-full bg-surface-container-lowest border border-line rounded-xl shadow-[0_14px_38px_-8px_rgba(27,28,26,0.18)] px-3 py-2.5 text-xs text-secondary"
            >
              Không tìm thấy gợi ý cho &ldquo;{searchQuery.trim()}&rdquo;. Hãy thử nhập rõ hơn tên đường hoặc địa danh.
            </div>
          )}
        </div>

        {/* Use Current Location Button (GPS) */}
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={isLocatingGps}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold bg-surface-container-lowest hover:bg-brand-light text-primary border border-line hover:border-outline-variant rounded-xl shadow-2xs transition-colors duration-150 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          title="Định vị tọa độ GPS hiện tại của thiết bị"
        >
          <span className="material-symbols-outlined text-[15px]">
            my_location
          </span>
          <span>
            {isLocatingGps ? 'Đang định vị...' : 'Vị trí hiện tại'}
          </span>
        </button>
      </div>

      {/* GPU-Accelerated Slippy Map Viewport (Drag to pan, Scroll to zoom, Click/Drag pin) */}
      <div
        ref={mapContainerRef}
        data-testid="interactive-map-canvas"
        data-provenance={effectiveProvenance}
        onClick={googleMapUnavailable ? undefined : handleFallbackClick}
        onPointerDown={googleMapUnavailable ? undefined : handleCanvasPointerDown}
        onPointerMove={googleMapUnavailable ? undefined : handleCanvasPointerMove}
        onPointerUp={googleMapUnavailable ? undefined : finishPointerInteraction}
        onPointerCancel={googleMapUnavailable ? undefined : finishPointerInteraction}
        style={{ touchAction: 'none' }}
        className={`relative w-full h-72 sm:h-80 md:h-96 lg:h-[400px] xl:h-[450px] rounded-xl overflow-hidden border border-line bg-surface-container select-none shadow-inner ${googleMapUnavailable ? 'cursor-not-allowed' : 'cursor-grab'
          }`}
      >
        {googleMapUnavailable ? (
          <div
            role="alert"
            data-testid="google-maps-unavailable-error"
            className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center bg-rose-50/95 text-rose-900"
          >
            <span className="material-symbols-outlined text-[32px] text-rose-600 mb-2">
              wrong_location
            </span>
            <p className="text-xs font-bold">
              Không thể hiển thị bản đồ Google Maps để xác nhận vị trí
            </p>
            <p className="text-[11px] text-rose-700 mt-1 max-w-md">
              {!googleMapsApiKey
                ? 'Thiếu cấu hình khóa trình duyệt Google Maps (VITE_GOOGLE_MAPS_API_KEY). Không cho phép hiển thị tọa độ Google hoặc xác nhận ghim PIN_CONFIRMED trên bản đồ khác.'
                : 'Không thể tải Google Maps JavaScript API. Vui lòng thử lại hoặc kiểm tra kết nối mạng.'}
            </p>
          </div>
        ) : (
          <>
            {/* GPU-Translated World Layer (strictly for non-Google provenance only) */}
            {!isGoogleDerived && !googleMapReady && (
              <div
                ref={worldLayerRef}
                className="absolute left-1/2 top-1/2 w-0 h-0 will-change-transform"
                style={{ transform: 'translate3d(0px, 0px, 0px)' }}
              >
                {/* Overscan Tile Layer */}
                {tiles.map((t) => (
                  <img
                    loading="lazy"
                    key={t.key}
                    src={t.url}
                    alt=""
                    draggable={false}
                    decoding="async"
                    onError={(e) => {
                      if (!e.currentTarget.dataset.fallback && t.fallbackUrl) {
                        e.currentTarget.dataset.fallback = '1';
                        e.currentTarget.src = t.fallbackUrl;
                      }
                    }}
                    className="absolute w-[256px] h-[256px] max-w-none pointer-events-none select-none will-change-transform"
                    style={{
                      left: 0,
                      top: 0,
                      transform: `translate3d(${t.offsetX}px, ${t.offsetY}px, 0)`,
                    }}
                  />
                ))}

                {/* Draggable Map Marker */}
                <div
                  ref={markerElRef}
                  role="button"
                  tabIndex={0}
                  aria-label="Kéo thả ghim vị trí giao hàng"
                  data-testid="map-draggable-marker"
                  onPointerDown={handleMarkerPointerDown}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    left: 0,
                    top: 0,
                    transform: `translate3d(${markerOffsetX}px, ${markerOffsetY}px, 0) translate(-50%, -100%)`,
                  }}
                  className="absolute z-10 flex flex-col items-center cursor-grab active:cursor-grabbing will-change-transform"
                  title="Kéo thả ghim đỏ để tinh chỉnh đúng vị trí giao hàng"
                >
                  <span className="material-symbols-outlined text-[36px] text-rose-600 drop-shadow-md">
                    location_on
                  </span>
                  <span className="w-2.5 h-1 bg-ink/45 rounded-full -mt-1"></span>
                </div>
              </div>
            )}

            {/* Loading placeholder while Google Maps JS initializes for Google provenance (zero non-Google tiles) */}
            {isGoogleDerived && !googleMapReady && (
              <div
                data-testid="google-maps-loading-placeholder"
                className="absolute inset-0 z-10 flex items-center justify-center bg-surface-container text-xs text-muted"
              >
                Đang tải Google Maps...
              </div>
            )}

            {/* Zoom + Recenter Controls */}
            {!isGoogleDerived && !googleMapReady && (
              <div
                className="absolute top-2.5 right-2.5 z-20 flex flex-col bg-surface-container-lowest/95 border border-line rounded-xl shadow-xs overflow-hidden"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + 1))}
                  className="w-7 h-7 flex items-center justify-center text-on-surface hover:bg-surface-container-low font-bold text-sm cursor-pointer border-b border-line"
                  title="Phóng to (hoặc lăn chuột)"
                  aria-label="Phóng to"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - 1))}
                  className="w-7 h-7 flex items-center justify-center text-on-surface hover:bg-surface-container-low font-bold text-sm cursor-pointer border-b border-line"
                  title="Thu nhỏ (hoặc lăn chuột)"
                  aria-label="Thu nhỏ"
                >
                  −
                </button>
                <button
                  type="button"
                  onClick={() => setMapCenter({ ...markerPos })}
                  className="w-7 h-7 flex items-center justify-center text-primary hover:bg-brand-light cursor-pointer"
                  title="Đưa tâm bản đồ về ghim đỏ"
                  aria-label="Đưa tâm bản đồ về ghim đỏ"
                >
                  <span className="material-symbols-outlined text-[15px]">center_focus_strong</span>
                </button>
              </div>
            )}

            {/* Official Google Maps JS container */}
            {googleMapsApiKey && (
              <div
                ref={googleLayerRef}
                data-testid="google-maps-js-container"
                className={`absolute inset-0 z-15 ${googleMapReady ? 'block' : 'hidden'}`}
              />
            )}

            {/* Keep Google's native bottom attribution/logo completely unobstructed when Google Maps is active */}
            <div
              className={`absolute left-2 right-2 z-20 flex items-center justify-between gap-2 pointer-events-none ${googleMapReady ? 'top-2.5' : 'bottom-2'
                }`}
            >
              <span className="px-2.5 py-0.5 rounded-lg bg-ink/75 text-white text-[10px] font-normal">
                Kéo để di chuyển • Lăn chuột để thu phóng • Nhấp để đặt ghim
              </span>
              <span
                data-testid="map-provider-badge"
                className="px-2 py-0.5 rounded-lg bg-surface-container-lowest/90 text-on-surface text-[10px] border border-line font-semibold"
              >
                {googleMapReady
                  ? 'Google Maps'
                  : (isGoogleDerived
                      ? 'Google Maps'
                      : (mapLayer === 'satellite' ? 'ArcGIS Satellite' : 'ArcGIS / OSM Map'))}
              </span>
            </div>
          </>
        )}
      </div>

      {pinChallengeMode && anchorCenter && (
        <div
          data-testid="pin-drift-banner"
          className={`text-xs rounded-xl px-3 py-2 border flex items-center justify-between gap-2 ${maxDriftMeters && currentDriftMeters > maxDriftMeters
            ? 'bg-rose-50 border-rose-200 text-rose-800'
            : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
        >
          <span className="flex items-center gap-1.5 font-medium">
            <span className="material-symbols-outlined text-[16px]">pin_drop</span>
            <span>
              Vị trí ghim cách điểm gợi ý <strong>{currentDriftMeters ?? 0}m</strong>
              {maxDriftMeters ? ` / tối đa ${maxDriftMeters}m` : ''}
            </span>
          </span>
          {maxDriftMeters && currentDriftMeters > maxDriftMeters && (
            <span className="text-[11px] font-semibold">Vượt phạm vi cho phép</span>
          )}
        </div>
      )}

      {/* Visually hidden coordinate preview for accessibility & automated tests */}
      <span
        ref={coordPreviewRef}
        data-testid="coordinate-preview"
        className="sr-only"
      >
        {markerPos.lat.toFixed(6)}, {markerPos.lng.toFixed(6)}
      </span>

      {/* Reverse Geocoded Address Preview / Status Note */}
      {(resolvedAddressText || statusNote) && (
        <div className="text-[11px] text-secondary bg-surface-container-lowest border border-line rounded-xl px-3 py-2 flex items-start gap-2">
          <span className="material-symbols-outlined text-[14px] text-primary shrink-0 mt-0.5">
            my_location
          </span>
          <div className="min-w-0 flex-1">
            {resolvedAddressText && (
              <div className="font-semibold text-on-surface truncate">
                {resolvedAddressText}
              </div>
            )}
            {statusNote && (
              <div className="text-[10px] text-secondary">{statusNote}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const InteractiveAddressMapPicker = memo(InteractiveAddressMapPickerComponent);

export default InteractiveAddressMapPicker;
