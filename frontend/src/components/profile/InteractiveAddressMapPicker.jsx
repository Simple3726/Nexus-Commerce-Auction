import { useState, useEffect, useRef, useCallback } from 'react';
import {
  autocompleteAddress,
  getPlaceDetail,
  reverseGeocode,
} from '../../api/user';

const DEFAULT_CENTER = { lat: 10.7769, lng: 106.7009 }; // Phường Bến Thành, TP. Hồ Chí Minh
const DEFAULT_ZOOM = 15;
const TILE_SIZE = 256;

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
  return (worldX / scale) * 360 - 180;
}

function worldYToLat(worldY, zoom) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const n = Math.PI - (2 * Math.PI * worldY) / scale;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

export const InteractiveAddressMapPicker = ({
  latitude,
  longitude,
  onLocationSelect,
}) => {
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
  const [hasPickedLocation, setHasPickedLocation] = useState(hasInitialCoords);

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
  const [isDraggingMarker, setIsDraggingMarker] = useState(false);

  const mapContainerRef = useRef(null);
  const debounceTimerRef = useRef(null);

  // Sync external latitude/longitude props if changed
  useEffect(() => {
    if (
      latitude !== null &&
      latitude !== undefined &&
      latitude !== '' &&
      longitude !== null &&
      longitude !== undefined &&
      longitude !== '' &&
      Number.isFinite(Number(latitude)) &&
      Number.isFinite(Number(longitude))
    ) {
      const nextLat = Number(latitude);
      const nextLng = Number(longitude);
      setMarkerPos({ lat: nextLat, lng: nextLng });
      setMapCenter({ lat: nextLat, lng: nextLng });
      setHasPickedLocation(true);
    }
  }, [latitude, longitude]);

  const performReverseGeocode = useCallback(
    async (lat, lng, sourceLabel = 'Map') => {
      const cleanLat = Number(Number(lat).toFixed(7));
      const cleanLng = Number(Number(lng).toFixed(7));
      setMarkerPos({ lat: cleanLat, lng: cleanLng });
      setMapCenter({ lat: cleanLat, lng: cleanLng });
      setHasPickedLocation(true);
      setIsReversing(true);
      setStatusNote(`Đang lấy địa chỉ từ tọa độ (${cleanLat.toFixed(4)}, ${cleanLng.toFixed(4)})...`);

      try {
        const res = await reverseGeocode(cleanLat, cleanLng);
        const formatted =
          res?.formattedAddress ||
          res?.formatted_address ||
          [res?.streetAddress || res?.street_address, res?.ward, res?.province]
            .filter(Boolean)
            .join(', ');

        setResolvedAddressText(formatted || `${cleanLat}, ${cleanLng}`);
        setStatusNote(`Đã cập nhật vị trí từ ${sourceLabel}`);

        if (onLocationSelect) {
          onLocationSelect({
            latitude: cleanLat,
            longitude: cleanLng,
            streetAddress: res?.streetAddress || res?.street_address || '',
            ward: res?.ward || '',
            province: res?.province || '',
            fullAddress: formatted || '',
            providerPlaceId: res?.placeId || res?.place_id || null,
            mapProvider: res?.provider || 'GOONG',
          });
        }
      } catch {
        setStatusNote('Đã lưu tọa độ GPS (bạn có thể chỉnh sửa địa chỉ bên dưới)');
        if (onLocationSelect) {
          onLocationSelect({
            latitude: cleanLat,
            longitude: cleanLng,
          });
        }
      } finally {
        setIsReversing(false);
      }
    },
    [onLocationSelect]
  );

  // Autocomplete input handler with 300ms debounce
  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchQuery(val);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (!val || val.trim().length < 2) {
      setSuggestions([]);
      setShowDropdown(false);
      return;
    }

    debounceTimerRef.current = setTimeout(async () => {
      setIsSearching(true);
      try {
        const list = await autocompleteAddress(val.trim(), {
          lat: markerPos.lat,
          lng: markerPos.lng,
          limit: 5,
        });
        setSuggestions(Array.isArray(list) ? list : []);
        setShowDropdown(true);
      } catch {
        setSuggestions([]);
      } finally {
        setIsSearching(false);
      }
    }, 300);
  };

  // Select suggestion from Autocomplete dropdown
  const handleSelectSuggestion = async (suggestion) => {
    setShowDropdown(false);
    setSearchQuery(suggestion.description || suggestion.mainText || '');
    setIsReversing(true);
    setStatusNote('Đang tải tọa độ địa điểm...');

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

      const formatted =
        detail?.formattedAddress ||
        detail?.formatted_address ||
        suggestion.description ||
        '';
      const street =
        detail?.streetAddress ||
        detail?.street_address ||
        suggestion.streetAddress ||
        suggestion.mainText ||
        '';
      const ward = detail?.ward || suggestion.ward || '';
      const province = detail?.province || suggestion.province || '';

      setMarkerPos({ lat: nextLat, lng: nextLng });
      setMapCenter({ lat: nextLat, lng: nextLng });
      setZoom(16);
      setHasPickedLocation(true);
      setResolvedAddressText(formatted);
      setStatusNote('Đã chọn địa điểm từ gợi ý bản đồ');

      if (onLocationSelect) {
        onLocationSelect({
          latitude: nextLat,
          longitude: nextLng,
          streetAddress: street,
          ward,
          province,
          fullAddress: formatted,
          providerPlaceId:
            detail?.placeId ||
            detail?.place_id ||
            suggestion.placeId ||
            suggestion.place_id ||
            null,
          mapProvider: detail?.provider || suggestion.provider || 'GOONG',
        });
      }
    } finally {
      setIsReversing(false);
    }
  };

  // Browser Geolocation API ("Use Current Location")
  const handleUseCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setStatusNote('Trình duyệt không hỗ trợ định vị GPS.');
      return;
    }

    setIsLocatingGps(true);
    setStatusNote('Đang xác định vị trí GPS hiện tại của bạn...');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocatingGps(false);
        const lat = Number(pos.coords.latitude.toFixed(7));
        const lng = Number(pos.coords.longitude.toFixed(7));
        setZoom(16);
        performReverseGeocode(lat, lng, 'GPS hiện tại');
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

  // Compute clicked / dragged lat-lng from pointer event on map viewport
  const pointerEventToLatLng = (clientX, clientY) => {
    const container = mapContainerRef.current;
    if (!container) return markerPos;
    const rect = container.getBoundingClientRect();
    const width = rect.width || 440;
    const height = rect.height || 230;
    const offsetX = clientX - rect.left - width / 2;
    const offsetY = clientY - rect.top - height / 2;

    const centerWorldX = lngToWorldX(mapCenter.lng, zoom);
    const centerWorldY = latToWorldY(mapCenter.lat, zoom);

    const targetLng = Math.max(
      -180,
      Math.min(180, worldXToLng(centerWorldX + offsetX, zoom))
    );
    const targetLat = Math.max(
      -85,
      Math.min(85, worldYToLat(centerWorldY + offsetY, zoom))
    );

    return {
      lat: Number(targetLat.toFixed(7)),
      lng: Number(targetLng.toFixed(7)),
    };
  };

  const handleMapClick = (e) => {
    if (isDraggingMarker) return;
    const coords = pointerEventToLatLng(e.clientX, e.clientY);
    performReverseGeocode(coords.lat, coords.lng, 'vị trí click trên bản đồ');
  };

  // Marker Drag & Drop handlers
  const handleMarkerMouseDown = (e) => {
    e.stopPropagation();
    setIsDraggingMarker(true);
  };

  const handleMapMouseMove = (e) => {
    if (!isDraggingMarker) return;
    const coords = pointerEventToLatLng(e.clientX, e.clientY);
    setMarkerPos(coords);
    setHasPickedLocation(true);
  };

  const handleMapMouseUp = (e) => {
    if (!isDraggingMarker) return;
    e.stopPropagation();
    setIsDraggingMarker(false);
    const coords = pointerEventToLatLng(e.clientX, e.clientY);
    performReverseGeocode(coords.lat, coords.lng, 'kéo thả Marker');
  };

  // Compute tile grid for the interactive viewport
  const renderMapTiles = () => {
    const width = 520;
    const height = 240;
    const centerWorldX = lngToWorldX(mapCenter.lng, zoom);
    const centerWorldY = latToWorldY(mapCenter.lat, zoom);

    const centerTileX = Math.floor(centerWorldX / TILE_SIZE);
    const centerTileY = Math.floor(centerWorldY / TILE_SIZE);
    const maxTile = Math.pow(2, zoom);

    const tiles = [];
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const rawX = centerTileX + dx;
        const tileY = centerTileY + dy;
        if (tileY < 0 || tileY >= maxTile) continue;
        const tileX = ((rawX % maxTile) + maxTile) % maxTile;

        const tileWorldX = rawX * TILE_SIZE;
        const tileWorldY = tileY * TILE_SIZE;
        const left = Math.round(width / 2 + (tileWorldX - centerWorldX));
        const top = Math.round(height / 2 + (tileWorldY - centerWorldY));

        tiles.push({
          key: `${zoom}-${rawX}-${tileY}`,
          url: `https://tile.openstreetmap.org/${zoom}/${tileX}/${tileY}.png`,
          left,
          top,
        });
      }
    }

    const markerOffsetX = lngToWorldX(markerPos.lng, zoom) - centerWorldX;
    const markerOffsetY = latToWorldY(markerPos.lat, zoom) - centerWorldY;

    return { tiles, markerOffsetX, markerOffsetY };
  };

  const { tiles, markerOffsetX, markerOffsetY } = renderMapTiles();

  return (
    <div className="p-3.5 bg-slate-50/80 border border-slate-200 rounded-lg space-y-3">
      {/* Header & Use Current Location GPS Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[18px] text-primary">
            map
          </span>
          <span className="text-xs font-semibold text-slate-800">
            Chọn vị trí trên bản đồ (Goong / MapLibre Interactive)
          </span>
        </div>

        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={isLocatingGps}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium bg-white hover:bg-slate-100 text-primary border border-slate-200 rounded-md shadow-2xs transition-colors duration-150 cursor-pointer disabled:opacity-60"
        >
          <span className="material-symbols-outlined text-[14px]">
            my_location
          </span>
          <span>
            {isLocatingGps ? 'Đang định vị GPS...' : 'Dùng vị trí hiện tại (GPS)'}
          </span>
        </button>
      </div>

      {/* Smart Address Autocomplete Search Box */}
      <div className="relative">
        <div className="relative flex items-center">
          <span className="material-symbols-outlined text-[16px] text-slate-400 absolute left-3 pointer-events-none">
            search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={handleSearchChange}
            onFocus={() => {
              if (suggestions.length > 0) setShowDropdown(true);
            }}
            placeholder="Tìm nhanh địa điểm, tòa nhà, tên đường trên bản đồ..."
            aria-label="Tìm kiếm địa điểm trên bản đồ"
            className="w-full bg-white border border-slate-200 rounded-md pl-9 pr-8 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
          />
          {(isSearching || isReversing) && (
            <span className="w-3.5 h-3.5 border-2 border-slate-300 border-t-primary rounded-full animate-spin absolute right-3"></span>
          )}
          {!isSearching && !isReversing && searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSuggestions([]);
                setShowDropdown(false);
              }}
              className="absolute right-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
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
            className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg max-h-48 overflow-y-auto divide-y divide-slate-100"
          >
            {suggestions.map((item, idx) => (
              <li key={item.placeId || item.place_id || idx}>
                <button
                  type="button"
                  onClick={() => handleSelectSuggestion(item)}
                  className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-start gap-2 transition-colors duration-100 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px] text-primary shrink-0 mt-0.5">
                    location_on
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-slate-900 truncate">
                      {item.mainText || item.main_text || item.description}
                    </div>
                    {(item.secondaryText || item.secondary_text || item.description) && (
                      <div className="text-[11px] text-slate-500 truncate">
                        {item.secondaryText || item.secondary_text || item.description}
                      </div>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Interactive Map Canvas (Click to set marker + Drag & Drop Marker) */}
      <div
        ref={mapContainerRef}
        data-testid="interactive-map-canvas"
        onClick={handleMapClick}
        onMouseMove={handleMapMouseMove}
        onMouseUp={handleMapMouseUp}
        onMouseLeave={() => {
          if (isDraggingMarker) setIsDraggingMarker(false);
        }}
        className="relative w-full h-52 rounded-md overflow-hidden border border-slate-300 bg-slate-200 select-none cursor-crosshair shadow-inner"
      >
        {/* Map Tiles Layer */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            left: '50%',
            top: '50%',
            width: 520,
            height: 240,
            marginLeft: -260,
            marginTop: -120,
          }}
        >
          {tiles.map((t) => (
            <img
              key={t.key}
              src={t.url}
              alt=""
              draggable={false}
              className="absolute w-[256px] h-[256px] max-w-none pointer-events-none"
              style={{ left: `${t.left}px`, top: `${t.top}px` }}
            />
          ))}
        </div>

        {/* Draggable Map Marker */}
        <div
          role="button"
          tabIndex={0}
          aria-label="Kéo thả ghim vị trí giao hàng"
          data-testid="map-draggable-marker"
          onMouseDown={handleMarkerMouseDown}
          onClick={(e) => e.stopPropagation()}
          style={{
            left: `calc(50% + ${markerOffsetX}px)`,
            top: `calc(50% + ${markerOffsetY}px)`,
          }}
          className={`absolute -translate-x-1/2 -translate-y-full z-10 flex flex-col items-center transition-transform ${
            isDraggingMarker ? 'scale-125 cursor-grabbing' : 'cursor-grab hover:scale-110'
          }`}
          title="Kéo thả Marker để tinh chỉnh đúng vị trí giao hàng"
        >
          <span className="material-symbols-outlined text-[34px] text-rose-600 drop-shadow-md">
            location_on
          </span>
          <span className="w-2.5 h-1 bg-slate-900/40 rounded-full -mt-1"></span>
        </div>

        {/* Zoom Controls */}
        <div
          className="absolute top-2.5 right-2.5 z-10 flex flex-col bg-white/95 border border-slate-200 rounded-md shadow-xs overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(18, z + 1))}
            className="w-7 h-7 flex items-center justify-center text-slate-700 hover:bg-slate-100 font-bold text-sm cursor-pointer border-b border-slate-200"
            title="Phóng to bản đồ"
            aria-label="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(5, z - 1))}
            className="w-7 h-7 flex items-center justify-center text-slate-700 hover:bg-slate-100 font-bold text-sm cursor-pointer"
            title="Thu nhỏ bản đồ"
            aria-label="Zoom out"
          >
            −
          </button>
        </div>

        {/* Map Helper Overlay */}
        <div className="absolute bottom-2 left-2 right-2 z-10 flex items-center justify-between gap-2 pointer-events-none">
          <span className="px-2 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-normal">
            Click vào bản đồ hoặc kéo ghim đỏ để chọn tọa độ
          </span>
          <span className="px-1.5 py-0.5 rounded bg-white/90 text-slate-600 text-[10px] border border-slate-200">
            Goong / OSM VN
          </span>
        </div>
      </div>

      {/* Coordinate Preview & Selected Position Confirmation Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-[11px]">
        <div className="flex items-center gap-2 text-slate-700">
          <span className="font-semibold text-slate-600">Vị trí đã chọn:</span>
          <code
            data-testid="coordinate-preview"
            className="px-2 py-0.5 bg-white border border-slate-200 rounded font-mono text-xs text-primary font-semibold"
          >
            {markerPos.lat.toFixed(6)}, {markerPos.lng.toFixed(6)}
          </code>
          {hasPickedLocation && (
            <span className="inline-flex items-center gap-0.5 text-emerald-700 font-medium">
              <span className="material-symbols-outlined text-[14px]">
                verified
              </span>
              <span>GPS Ready</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            performReverseGeocode(
              markerPos.lat,
              markerPos.lng,
              'nút Chọn vị trí này'
            )
          }
          className="inline-flex items-center justify-center gap-1 px-2.5 py-1 bg-primary/10 hover:bg-primary/20 text-primary font-semibold rounded-md transition-colors duration-150 cursor-pointer self-start sm:self-auto"
        >
          <span className="material-symbols-outlined text-[14px]">
            pin_drop
          </span>
          <span>Chọn vị trí này</span>
        </button>
      </div>

      {/* Reverse Geocoded Address Preview / Status Note */}
      {(resolvedAddressText || statusNote) && (
        <div className="text-[11px] text-slate-600 bg-white border border-slate-200/80 rounded px-2.5 py-1.5 flex items-start gap-1.5">
          <span className="material-symbols-outlined text-[14px] text-primary shrink-0 mt-0.5">
            my_location
          </span>
          <div className="min-w-0 flex-1">
            {resolvedAddressText && (
              <div className="font-medium text-slate-800 truncate">
                {resolvedAddressText}
              </div>
            )}
            {statusNote && (
              <div className="text-[10px] text-slate-500">{statusNote}</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default InteractiveAddressMapPicker;

