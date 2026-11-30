import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { isPickupAddress, getPlaceDetail, verifyManualAddress } from '../../api/user';
import {
  validateShippingAddressForm,
} from '../../utils/profileValidation';
import * as administrativeCatalog from '../../api/administrativeCatalog';
import { AddressAutocompleteField } from '../address/AddressAutocompleteField';
import { formatAddressVerificationError } from '../address/addressVerificationError';
import { getBrowserGoogleMapsApiKey } from '../address/googleMapsConfig';
import { InteractiveAddressMapPicker } from './InteractiveAddressMapPicker';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Badge,
  Input,
  Label,
  Select,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../ui';

function stripViAccents(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[-_.,()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeProvinceCore(str = '') {
  return stripViAccents(str)
    .replace(/^(thanh pho|tinh|tp)\s+/i, '')
    .replace(/\s+(city|province|ville)$/i, '')
    .trim();
}

function findMatchingProvince(provinceText, provincesList) {
  if (!provinceText || !Array.isArray(provincesList) || provincesList.length === 0) {
    return null;
  }
  const targetCore = normalizeProvinceCore(provinceText);
  if (!targetCore || targetCore.length < 2) return null;

  return (
    provincesList.find((p) => normalizeProvinceCore(p.name) === targetCore) ||
    provincesList.find((p) => normalizeProvinceCore(p.name).replace(/\s+/g, '') === targetCore.replace(/\s+/g, '')) ||
    provincesList.find((p) => {
      const pCore = normalizeProvinceCore(p.name);
      return pCore.length >= 3 && (pCore.includes(targetCore) || targetCore.includes(pCore));
    }) ||
    null
  );
}

function normalizeWardCore(str = '') {
  return stripViAccents(str)
    .replace(/^(phuong|xa|thi tran|tt)\s+/i, '')
    .replace(/\s+(ward|commune|district)$/i, '')
    .trim();
}

function findMatchingWard(wardText, wardsList) {
  if (!wardText || !Array.isArray(wardsList) || wardsList.length === 0) {
    return null;
  }
  const targetFull = stripViAccents(wardText);
  const targetCore = normalizeWardCore(wardText);
  if (!targetCore || targetCore.length < 2) return null;

  return (
    wardsList.find((w) => stripViAccents(w.name) === targetFull) ||
    wardsList.find((w) => normalizeWardCore(w.name) === targetCore) ||
    wardsList.find((w) => {
      const wCore = normalizeWardCore(w.name);
      return wCore.length >= 3 && (wCore.includes(targetCore) || targetCore.includes(wCore));
    }) ||
    null
  );
}

function composeFullAddress({ addressLine, ward, city, country } = {}) {
  const cleanCountry = (country || '').trim();
  const includeCountry =
    cleanCountry &&
    cleanCountry.toLowerCase() !== 'vietnam' &&
    cleanCountry.toLowerCase() !== 'việt nam'
      ? cleanCountry
      : null;

  const rawParts = [addressLine, ward, city, includeCountry]
    .map((p) => (p || '').trim())
    .filter(Boolean);

  const deduped = [];
  for (const part of rawParts) {
    const partNorm = stripViAccents(part);
    const alreadyPresent = deduped.some((existing) => {
      const exNorm = stripViAccents(existing);
      return exNorm === partNorm || exNorm.endsWith(` ${partNorm}`) || exNorm.includes(`, ${partNorm}`);
    });
    if (!alreadyPresent) {
      deduped.push(part);
    }
  }
  return deduped.join(', ');
}

function isVietnamCountry(country) {
  const clean = String(country || '').trim().toLowerCase();
  return !clean || clean === 'vietnam' || clean === 'việt nam' || clean === 'vn';
}

function buildCanonicalFullAddress(addr = {}) {
  const street = (addr.addressLine || '').trim();
  const detail = (addr.addressDetail || '').trim();
  return composeFullAddress({
    ...addr,
    addressLine: detail && street ? `${detail}, ${street}` : detail || street,
  });
}

function translateAddressError(msg) {
  if (!msg) return null;
  const s = String(msg);
  if (/address label is required/i.test(s)) return 'Vui lòng nhập tên gợi nhớ địa chỉ.';
  if (/address label/i.test(s)) return 'Tên gợi nhớ địa chỉ không hợp lệ.';
  if (/recipient name is required/i.test(s)) return 'Vui lòng nhập họ tên người nhận.';
  if (/recipient name/i.test(s)) return 'Họ tên người nhận phải từ 2 đến 120 ký tự.';
  if (/phone number is required|phone is required/i.test(s)) return 'Vui lòng nhập số điện thoại người nhận.';
  if (/valid phone/i.test(s)) return 'Vui lòng nhập số điện thoại hợp lệ.';
  if (/street address is required/i.test(s)) return 'Vui lòng nhập địa chỉ cụ thể.';
  if (/street address/i.test(s)) return 'Địa chỉ cụ thể phải có ít nhất 3 ký tự.';
  if (/city \/ province is required/i.test(s)) return 'Vui lòng chọn Tỉnh / Thành phố.';
  if (/city \/ province/i.test(s)) return 'Tỉnh / Thành phố không hợp lệ.';
  if (/country is required/i.test(s)) return 'Vui lòng nhập quốc gia.';
  return s;
}

function translateAddressErrorsMap(errs = {}) {
  const mapped = {};
  for (const [k, v] of Object.entries(errs)) {
    if (v) mapped[k] = translateAddressError(v);
  }
  return mapped;
}

export const ProfileAddressesTab = ({
  profile,
  onAddAddress,
  onUpdateAddress,
  onDeleteAddress,
  onSetDefaultAddress,
}) => {
  const [addresses, setAddresses] = useState(profile?.addresses || []);
  const [prevProfileAddresses, setPrevProfileAddresses] = useState(profile?.addresses);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);

  if (profile?.addresses !== prevProfileAddresses) {
    setPrevProfileAddresses(profile?.addresses);
    if (Array.isArray(profile?.addresses)) {
      setAddresses(profile.addresses);
    }
  }

  // Unified 2-level Vietnam Administrative Divisions state (no legacy 63-province fallback)
  const [provinces, setProvinces] = useState([]);
  const [selectedProvinceCode, setSelectedProvinceCode] = useState('');
  const [wards, setWards] = useState([]);
  const [isLoadingProvinces, setIsLoadingProvinces] = useState(true);
  const [isLoadingWards, setIsLoadingWards] = useState(false);

  const [newAddr, setNewAddr] = useState({
    label: '',
    recipientName: '',
    phone: '',
    addressLine: '',
    addressDetail: '',
    ward: '',
    wardCode: '',
    city: '',
    provinceCode: '',
    country: 'Vietnam',
    fullAddress: '',
    deliveryNotes: '',
    latitude: null,
    longitude: null,
    providerPlaceId: null,
    verificationToken: null,
    mapProvider: 'GOOGLE_PLACES',
    verificationStatus: 'UNVERIFIED',
    isDefault: false,
  });

  const [suggestedPlaceLabel, setSuggestedPlaceLabel] = useState('');
  const hasManualLabelEditRef = useRef(false);

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [pinChallenge, setPinChallenge] = useState(null);
  const [mapGoogleState, setMapGoogleState] = useState({
    required: false,
    ready: false,
    unavailable: false,
    provenance: 'NONE',
  });
  const hasBrowserGoogleMapsKey = Boolean(getBrowserGoogleMapsApiKey());
  const isPinMapUnavailable = Boolean(
    pinChallenge && (!hasBrowserGoogleMapsKey || mapGoogleState.unavailable)
  );
  const [activeSubTab, setActiveSubTab] = useState('delivery'); // 'delivery' | 'pickup'
  const [addressType, setAddressType] = useState('DELIVERY'); // 'DELIVERY' | 'PICKUP'

  const deliveryAddresses = useMemo(
    () => addresses.filter((a) => !isPickupAddress(a)),
    [addresses]
  );
  const pickupAddresses = useMemo(
    () => addresses.filter((a) => isPickupAddress(a)),
    [addresses]
  );
  const currentTabAddresses = activeSubTab === 'pickup' ? pickupAddresses : deliveryAddresses;

  const provinceSelectOptions = useMemo(
    () =>
      provinces.map((p) => ({
        value: String(p.code),
        label: p.name,
      })),
    [provinces]
  );

  const wardSelectOptions = useMemo(() => {
    const base = wards.map((w) => ({
      value: w.name,
      label: w.name,
    }));
    if (newAddr.ward && !wards.some((w) => w.name === newAddr.ward)) {
      return [{ value: newAddr.ward, label: newAddr.ward }, ...base];
    }
    return base;
  }, [wards, newAddr.ward]);

  useEffect(() => {
    let isMounted = true;
    const loadProvinces = async () => {
      setIsLoadingProvinces(true);
      try {
        const data = await administrativeCatalog.fetchAdminProvinces();
        if (isMounted && Array.isArray(data)) {
          setProvinces(data);
        }
      } catch {
        if (isMounted) setProvinces([]);
      } finally {
        if (isMounted) {
          setIsLoadingProvinces(false);
        }
      }
    };
    loadProvinces();
    return () => {
      isMounted = false;
    };
  }, []);

  const showToast = (msg, isError = false) => {
    setToastMessage({ text: msg, isError });
    setTimeout(() => setToastMessage(null), 3500);
  };

  const matchProvinceFromText = (provinceText) =>
    administrativeCatalog.findCatalogProvince(provinces, provinceText) || findMatchingProvince(provinceText, provinces);

  const handleOpenModal = () => {
    setEditingAddressId(null);
    hasManualLabelEditRef.current = false;
    setSuggestedPlaceLabel('');
    const isPickup = activeSubTab === 'pickup';
    setAddressType(isPickup ? 'PICKUP' : 'DELIVERY');
    setNewAddr({
      label: '',
      recipientName: isPickup ? (profile?.storeName || profile?.fullName || '') : (profile?.fullName || ''),
      phone: profile?.phone || '',
      addressLine: '',
      addressDetail: '',
      ward: '',
      wardCode: '',
      city: '',
      provinceCode: '',
      country: 'Vietnam',
      fullAddress: '',
      deliveryNotes: '',
      latitude: null,
      longitude: null,
      providerPlaceId: null,
      verificationToken: null,
      mapProvider: 'GOOGLE_PLACES',
      verificationStatus: 'UNVERIFIED',
      isDefault: addresses.length === 0,
    });
    setSelectedProvinceCode('');
    setWards([]);
    setErrors({});
    setTouched({});
    setIsModalOpen(true);
  };

  const handleOpenEditModal = async (addr) => {
    setEditingAddressId(addr.id);
    hasManualLabelEditRef.current = false;
    setSuggestedPlaceLabel('');
    setAddressType(isPickupAddress(addr) ? 'PICKUP' : 'DELIVERY');

    const cityVal = addr.city || addr.province || '';
    const wardVal = addr.ward || addr.district || '';
    const streetVal = addr.addressLine || addr.streetAddress || addr.street || '';
    const detailVal = addr.addressDetail || addr.address_detail || '';
    const countryVal = addr.country || 'Việt Nam';
    const isVn = isVietnamCountry(countryVal);
    const fullVal =
      (addr.fullAddress || addr.full_address || '').trim() ||
      buildCanonicalFullAddress({
        addressLine: streetVal,
        addressDetail: detailVal,
        ward: wardVal,
        city: cityVal,
        country: countryVal,
      });

    setNewAddr({
      label: addr.label || addr.title || 'Nhà riêng',
      recipientName: addr.recipientName || '',
      phone: addr.phone || addr.phoneNumber || '',
      addressLine: streetVal,
      addressDetail: detailVal,
      ward: wardVal,
      wardCode: isVn ? (addr.wardCode || addr.ward_code || '') : '',
      city: cityVal,
      provinceCode: isVn ? (addr.provinceCode || addr.province_code || '') : '',
      country: countryVal,
      fullAddress: fullVal,
      deliveryNotes: addr.deliveryNotes || '',
      latitude: addr.latitude ?? null,
      longitude: addr.longitude ?? null,
      providerPlaceId: isVn ? (addr.providerPlaceId || null) : null,
      verificationToken: null,
      mapProvider: addr.mapProvider || 'GOOGLE_PLACES',
      verificationStatus: isVn ? (addr.verificationStatus || 'UNVERIFIED') : 'UNVERIFIED',
      isDefault: Boolean(addr.isDefault),
    });

    setErrors({});
    setTouched({});
    setIsModalOpen(true);

    const matchedProv = isVn ? matchProvinceFromText(cityVal) : null;
    if (matchedProv) {
      setSelectedProvinceCode(String(matchedProv.code));
      try {
        const wardsList = await administrativeCatalog.fetchAdminWards(matchedProv.code);
        setWards(wardsList || []);
      } catch {
        setWards([]);
      }
    } else {
      setSelectedProvinceCode('');
      setWards([]);
    }
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingAddressId(null);
    setSuggestedPlaceLabel('');
    setPinChallenge(null);
    setSelectedProvinceCode('');
    setWards([]);
    setErrors({});
    setTouched({});
  };

  const handleFieldChange = (field, value) => {
    if (field === 'fullAddress') {
      return;
    }

    if (field === 'addressLine' || field === 'ward' || field === 'city' || field === 'country' || field === 'addressDetail') {
      setPinChallenge(null);
    }

    if (field === 'addressLine') {
      // Editing street location after selecting a suggestion invalidates prior placeId / token / verification
      setNewAddr((prev) => {
        const updated = {
          ...prev,
          addressLine: value,
          providerPlaceId: null,
          verificationToken: null,
          pinConfirmationToken: null,
          latitude: null,
          longitude: null,
          verificationStatus: 'UNVERIFIED',
        };
        updated.fullAddress = buildCanonicalFullAddress(updated);
        return updated;
      });
      return;
    }

    if (field === 'ward') {
      const matchedWard = administrativeCatalog.findCatalogWard(wards, value);
      setNewAddr((prev) => {
        const updated = {
          ...prev,
          ward: matchedWard ? matchedWard.name : value,
          wardCode: matchedWard ? matchedWard.code : '',
          providerPlaceId: null,
          verificationToken: null,
          pinConfirmationToken: null,
          latitude: null,
          longitude: null,
          verificationStatus: 'UNVERIFIED',
        };
        updated.fullAddress = buildCanonicalFullAddress(updated);
        return updated;
      });
      return;
    }

    if (field === 'country') {
      const nextIsVn = isVietnamCountry(value);
      if (!nextIsVn) {
        setSelectedProvinceCode('');
        setWards([]);
      }
      setNewAddr((prev) => {
        const prevWasVn = isVietnamCountry(prev.country);
        const crossedCountryBoundary = prevWasVn !== nextIsVn;
        const updated = {
          ...prev,
          country: value,
          provinceCode: '',
          wardCode: '',
          ...(crossedCountryBoundary ? { city: '', ward: '', addressLine: '' } : {}),
          providerPlaceId: null,
          verificationToken: null,
          latitude: null,
          longitude: null,
          verificationStatus: 'UNVERIFIED',
        };
        updated.fullAddress = buildCanonicalFullAddress(updated);
        return updated;
      });
      return;
    }

    if (field === 'label') {
      hasManualLabelEditRef.current = Boolean(String(value || '').trim());
    }

    setNewAddr((prev) => {
      const isSpatialClear = field === 'city';
      const updated = {
        ...prev,
        [field]: value,
        ...(isSpatialClear
          ? {
              provinceCode: '',
              wardCode: '',
              providerPlaceId: null,
              verificationToken: null,
              latitude: null,
              longitude: null,
              verificationStatus: 'UNVERIFIED',
            }
          : {}),
        ...(field === 'addressDetail'
          ? {
              verificationToken: null,
              verificationStatus: 'UNVERIFIED',
            }
          : {}),
      };
      updated.fullAddress = buildCanonicalFullAddress(updated);
      if (touched[field]) {
        const result = validateShippingAddressForm(updated);
        setErrors((prevErrs) => {
          const next = { ...prevErrs };
          if (result.errors[field]) {
            next[field] = translateAddressError(result.errors[field]);
          } else {
            delete next[field];
          }
          return next;
        });
      }
      return updated;
    });
  };

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const result = validateShippingAddressForm(newAddr);
    setErrors((prev) => {
      const next = { ...prev };
      if (result.errors[field]) {
        next[field] = translateAddressError(result.errors[field]);
      } else {
        delete next[field];
      }
      return next;
    });
  };

  const handleProvinceChange = async (e) => {
    const code = e.target.value;
    setSelectedProvinceCode(code);

    if (!code) {
      setNewAddr((prev) => {
        const updated = {
          ...prev,
          city: '',
          provinceCode: '',
          ward: '',
          wardCode: '',
          providerPlaceId: null,
          verificationToken: null,
          latitude: null,
          longitude: null,
          verificationStatus: 'UNVERIFIED',
        };
        updated.fullAddress = buildCanonicalFullAddress(updated);
        return updated;
      });
      setWards([]);
      return;
    }

    const found = provinces.find((p) => String(p.code) === String(code));
    const cityName = found ? found.name : '';
    setNewAddr((prev) => {
      const updated = {
        ...prev,
        city: cityName,
        provinceCode: found ? found.code : code,
        ward: '',
        wardCode: '',
        providerPlaceId: null,
        verificationToken: null,
        latitude: null,
        longitude: null,
        verificationStatus: 'UNVERIFIED',
      };
      updated.fullAddress = buildCanonicalFullAddress(updated);
      return updated;
    });
    setErrors((prev) => {
      const next = { ...prev };
      delete next.city;
      return next;
    });

    setIsLoadingWards(true);
    try {
      const wardsList = await administrativeCatalog.fetchAdminWards(code);
      setWards(wardsList || []);
    } catch {
      setWards([]);
    } finally {
      setIsLoadingWards(false);
    }
  };

  // Stable refs so memoized InteractiveAddressMapPicker never re-renders unnecessarily
  const locationLookupRef = useRef({ provinces, selectedProvinceCode, wards });
  useEffect(() => {
    locationLookupRef.current = { provinces, selectedProvinceCode, wards };
  }, [provinces, selectedProvinceCode, wards]);

  // Callback when user selects a location on InteractiveAddressMapPicker (Autocomplete, Click, Drag Marker, or GPS)
  const handleMapLocationSelect = useCallback(async (locData) => {
    if (!locData) return;
    if (locData.source === 'pin_challenge') {
      setNewAddr((prev) => ({
        ...prev,
        latitude: locData.latitude ?? prev.latitude,
        longitude: locData.longitude ?? prev.longitude,
      }));
      return;
    }

    const {
      provinces: curProvinces,
      selectedProvinceCode: curProvCode,
      wards: curWards,
    } = locationLookupRef.current;

    const matchedProv = locData.province
      ? (administrativeCatalog.findCatalogProvince(curProvinces, locData.province) ||
          findMatchingProvince(locData.province, curProvinces))
      : null;
    const resolvedCityName = matchedProv ? matchedProv.name : (locData.province || '');
    const candidateLabel = (locData.suggestedLabel || locData.placeName || '').trim();
    const isAutocompleteSource = locData.source === 'autocomplete';
    const nextPlaceId = isAutocompleteSource
      ? (locData.providerPlaceId || locData.placeId || null)
      : null;
    const nextToken = isAutocompleteSource ? (locData.verificationToken || null) : null;

    if (candidateLabel) {
      setSuggestedPlaceLabel(candidateLabel);
    }

    setNewAddr((prev) => {
      const shouldAutoFillLabel =
        Boolean(candidateLabel) &&
        (!prev.label?.trim() ||
          (isAutocompleteSource && !hasManualLabelEditRef.current));

      const nextStreet = locData.streetAddress ?? prev.addressLine;
      const nextCity = resolvedCityName || prev.city;
      const nextWard = locData.ward ?? prev.ward;

      const updated = {
        ...prev,
        label: shouldAutoFillLabel ? candidateLabel : prev.label,
        latitude: locData.latitude ?? null,
        longitude: locData.longitude ?? null,
        providerPlaceId: nextPlaceId,
        verificationToken: nextToken,
        mapProvider: isAutocompleteSource
          ? (locData.mapProvider || prev.mapProvider || 'GOOGLE_PLACES')
          : 'REVERSE_COORDINATES_UNVERIFIED',
        verificationStatus: 'UNVERIFIED',
        addressLine: nextStreet,
        city: nextCity,
        provinceCode: matchedProv ? matchedProv.code : (resolvedCityName ? '' : prev.provinceCode),
        ward: nextWard,
        wardCode: locData.ward ? '' : prev.wardCode,
      };
      updated.fullAddress = buildCanonicalFullAddress(updated);
      return updated;
    });

    setErrors((prev) => {
      if (!prev.addressLine && !prev.city && !prev.label) return prev;
      const next = { ...prev };
      if (locData.streetAddress) delete next.addressLine;
      if (resolvedCityName) delete next.city;
      if (candidateLabel && !hasManualLabelEditRef.current) delete next.label;
      return next;
    });

    if (matchedProv) {
      const nextCode = String(matchedProv.code);
      const alreadyLoaded = nextCode === String(curProvCode) && curWards.length > 0;
      if (nextCode !== String(curProvCode)) {
        setSelectedProvinceCode(nextCode);
      }

      try {
        let safeWards = curWards;
        if (!alreadyLoaded) {
          setIsLoadingWards(true);
          const wardsList = await administrativeCatalog.fetchAdminWards(matchedProv.code);
          safeWards = wardsList || [];
          setWards(safeWards);
        }
        if (safeWards.length > 0) {
          const wardCandidates = [
            locData.ward,
            ...(locData.fullAddress
              ? String(locData.fullAddress)
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : []),
          ].filter(Boolean);

          let matchedWard = null;
          for (const candidate of wardCandidates) {
            matchedWard =
              administrativeCatalog.findCatalogWard(safeWards, candidate) ||
              findMatchingWard(candidate, safeWards);
            if (matchedWard) break;
          }

          if (matchedWard) {
            setNewAddr((prev) => {
              const updated = {
                ...prev,
                provinceCode: matchedProv.code,
                ward: matchedWard.name,
                wardCode: matchedWard.code,
              };
              updated.fullAddress = buildCanonicalFullAddress(updated);
              return updated;
            });
          }
        }
      } catch {
        // ignore ward fetch error
      } finally {
        if (!alreadyLoaded) {
          setIsLoadingWards(false);
        }
      }
    } else if (resolvedCityName) {
      setSelectedProvinceCode('');
      setWards([]);
    }
  }, []);

  const handleSetDefault = async (id) => {
    try {
      if (onSetDefaultAddress) {
        await onSetDefaultAddress(id);
      }
      setAddresses((prev) =>
        prev.map((a) => ({ ...a, isDefault: a.id === id }))
      );
      showToast('Đã cập nhật địa chỉ giao hàng mặc định.');
    } catch (err) {
      showToast(err?.message || 'Không thể cập nhật địa chỉ mặc định.', true);
    }
  };

  const handleDelete = async (id) => {
    let ok = true;
    if (window.nexusConfirm) {
      ok = await window.nexusConfirm({
        title: 'Xóa địa chỉ giao hàng',
        message: 'Bạn có chắc chắn muốn xóa địa chỉ giao hàng này không?',
        confirmText: 'Xóa địa chỉ',
        variant: 'danger',
      });
    } else if (typeof window !== 'undefined' && window.confirm) {
      ok = window.confirm('Bạn có chắc chắn muốn xóa địa chỉ giao hàng này không?');
    }
    if (!ok) {
      return;
    }
    try {
      if (onDeleteAddress) {
        await onDeleteAddress(id);
      }
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      showToast('Đã xóa địa chỉ thành công.');
    } catch (err) {
      showToast(err?.message || 'Không thể xóa địa chỉ.', true);
    }
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();

    setTouched({
      label: true,
      recipientName: true,
      phone: true,
      addressLine: true,
      ward: true,
      city: true,
      country: true,
    });

    const validation = validateShippingAddressForm(newAddr);
    if (!validation.isValid) {
      setErrors(translateAddressErrorsMap(validation.errors));
      return;
    }

    const fullAddress = buildCanonicalFullAddress(newAddr);

    let effectiveVerificationToken = newAddr.verificationToken || null;
    let effectivePinConfirmationToken = pinChallenge?.token || newAddr.pinConfirmationToken || null;
    let effectiveProviderPlaceId = newAddr.providerPlaceId || null;
    let effectiveStreetAddress = newAddr.addressLine;
    let effectiveLat = newAddr.latitude;
    let effectiveLng = newAddr.longitude;

    if (isPinMapUnavailable) {
      showToast(
        'Thiếu cấu hình khóa Google Maps JavaScript API (VITE_GOOGLE_MAPS_API_KEY). Không thể xác nhận ghim vị trí từ dữ liệu Google.',
        true
      );
      return;
    }

    if (
      isVietnamCountry(newAddr.country) &&
      !effectivePinConfirmationToken &&
      !effectiveVerificationToken &&
      !effectiveProviderPlaceId &&
      typeof verifyManualAddress === 'function'
    ) {
      try {
        const manualResult = await verifyManualAddress({
          provinceCode: newAddr.provinceCode,
          wardCode: newAddr.wardCode,
          streetAddress: newAddr.addressLine,
          addressDetail: newAddr.addressDetail,
          purpose: 'USER_ADDRESS',
        });
        if (manualResult?.verificationOutcome === 'NEEDS_PIN_CONFIRMATION' && manualResult?.pinConfirmationToken) {
          const suggestedLat = Number(manualResult.suggestedLatitude ?? manualResult.latitude);
          const suggestedLng = Number(manualResult.suggestedLongitude ?? manualResult.longitude);
          setPinChallenge({
            token: manualResult.pinConfirmationToken,
            suggestedLatitude: suggestedLat,
            suggestedLongitude: suggestedLng,
            maxPinDriftMeters: manualResult.maxPinDriftMeters ?? 1500,
            viewport: manualResult.viewport || null,
            reasonCode: manualResult.reasonCode || 'PIN_CONFIRMATION_REQUIRED',
          });
          setNewAddr((prev) => ({
            ...prev,
            latitude: suggestedLat,
            longitude: suggestedLng,
            pinConfirmationToken: manualResult.pinConfirmationToken,
          }));
          return;
        }
        if (manualResult?.verificationOutcome === 'VERIFIED' && manualResult?.verificationToken) {
          effectiveVerificationToken = manualResult.verificationToken;
          effectiveProviderPlaceId = manualResult.placeId || effectiveProviderPlaceId;
          effectiveStreetAddress = manualResult.streetAddress || effectiveStreetAddress;
          effectiveLat = manualResult.latitude ?? effectiveLat;
          effectiveLng = manualResult.longitude ?? effectiveLng;
        }
      } catch (err) {
        const errCode = err?.code || err?.error?.code;
        if (errCode?.startsWith('USR_ADDRESS_') && errCode !== 'USR_ADDRESS_PROVIDER_UNAVAILABLE') {
          const formatted = formatAddressVerificationError(err);
          setErrors((prev) => ({ ...prev, addressLine: formatted }));
          showToast(formatted, true);
          return;
        }
      }
    } else if (
      isVietnamCountry(newAddr.country) &&
      !effectivePinConfirmationToken &&
      effectiveProviderPlaceId &&
      !effectiveVerificationToken &&
      typeof getPlaceDetail === 'function'
    ) {
      try {
        const refreshed = await getPlaceDetail(effectiveProviderPlaceId, {
          provinceCode: newAddr.provinceCode,
          wardCode: newAddr.wardCode,
          purpose: 'USER_ADDRESS',
          addressDetail: newAddr.addressDetail,
        });
        if (refreshed?.verificationOutcome === 'NEEDS_PIN_CONFIRMATION' && refreshed?.pinConfirmationToken) {
          const suggestedLat = Number(refreshed.suggestedLatitude ?? refreshed.latitude);
          const suggestedLng = Number(refreshed.suggestedLongitude ?? refreshed.longitude);
          setPinChallenge({
            token: refreshed.pinConfirmationToken,
            suggestedLatitude: suggestedLat,
            suggestedLongitude: suggestedLng,
            maxPinDriftMeters: refreshed.maxPinDriftMeters ?? 1500,
            viewport: refreshed.viewport || null,
            reasonCode: refreshed.reasonCode || 'PIN_CONFIRMATION_REQUIRED',
          });
          setNewAddr((prev) => ({
            ...prev,
            latitude: suggestedLat,
            longitude: suggestedLng,
            pinConfirmationToken: refreshed.pinConfirmationToken,
          }));
          return;
        }
        if (refreshed?.verificationToken) {
          effectiveVerificationToken = refreshed.verificationToken;
        }
      } catch {
        // Keep verificationToken null in SHADOW mode or let backend reject in ENFORCE
      }
    }

    const submitAddr = {
      ...newAddr,
      addressLine: effectiveStreetAddress,
      providerPlaceId: effectiveProviderPlaceId,
      latitude: effectiveLat,
      longitude: effectiveLng,
      verificationToken: effectiveVerificationToken,
      pinConfirmationToken: effectivePinConfirmationToken,
    };

    try {
      if (editingAddressId) {
        const updatedItem = {
          id: editingAddressId,
          ...submitAddr,
          addressType: addressType === 'PICKUP' ? 'PICKUP' : 'SHIPPING',
          fullAddress,
        };
        let saved = updatedItem;
        if (onUpdateAddress) {
          const res = await onUpdateAddress(editingAddressId, updatedItem);
          if (res?.data) saved = { ...updatedItem, ...res.data, fullAddress: res.data.fullAddress || fullAddress };
          else if (res?.id) saved = { ...updatedItem, ...res, fullAddress: res.fullAddress || fullAddress };
        }
        setAddresses((prev) =>
          prev.map((a) => {
            if (a.id === editingAddressId) return saved;
            return saved.isDefault ? { ...a, isDefault: false } : a;
          })
        );
        handleCloseModal();
        showToast('Đã cập nhật địa chỉ thành công.');
        return;
      }

      const draft = {
        id: `addr-${Date.now()}`,
        ...submitAddr,
        addressType: addressType === 'PICKUP' ? 'PICKUP' : 'SHIPPING',
        fullAddress,
      };

      let created = draft;
      if (onAddAddress) {
        const res = await onAddAddress(draft);
        if (res?.data?.id) {
          created = { ...draft, ...res.data, fullAddress: res.data.fullAddress || fullAddress };
        } else if (res?.id) {
          created = { ...draft, ...res, fullAddress: res.fullAddress || fullAddress };
        }
      }

      if (created.isDefault) {
        setAddresses((prev) => [
          ...prev.map((a) => ({ ...a, isDefault: false })),
          created,
        ]);
      } else {
        setAddresses((prev) => [...prev, created]);
      }

      handleCloseModal();
      showToast('Đã thêm địa chỉ giao hàng mới thành công.');
    } catch (err) {
      const formatted = formatAddressVerificationError(err);
      if (err?.code?.startsWith('USR_ADDRESS_')) {
        setErrors((prev) => ({ ...prev, addressLine: formatted }));
      }
      showToast(formatted || 'Không thể lưu địa chỉ giao hàng.', true);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {toastMessage && (
        <div
          className={`p-3.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
            toastMessage.isError
              ? 'bg-rose-50 border border-rose-200 text-rose-800'
              : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">
            {toastMessage.isError ? 'error' : 'check_circle'}
          </span>
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Sub-tab Switcher: Delivery vs Pickup */}
      <div className="flex items-center gap-2 border-b border-neutral-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveSubTab('delivery')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeSubTab === 'delivery'
              ? 'bg-primary text-white shadow-xs'
              : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-600'
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">home_pin</span>
          <span>Địa chỉ nhận hàng (Giao hàng)</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${activeSubTab === 'delivery' ? 'bg-white/20 text-white' : 'bg-neutral-200 text-neutral-700'}`}>
            {deliveryAddresses.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('pickup')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeSubTab === 'pickup'
              ? 'bg-[#E46E2E] text-white shadow-xs'
              : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-600'
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">warehouse</span>
          <span>Kho hàng / Địa chỉ lấy hàng của Shop</span>
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${activeSubTab === 'pickup' ? 'bg-white/20 text-white' : 'bg-neutral-200 text-neutral-700'}`}>
            {pickupAddresses.length}
          </span>
        </button>
      </div>

      <Card>
        <CardHeader>
          <div>
            <div className="flex items-center gap-2.5">
              <CardTitle>
                {activeSubTab === 'pickup'
                  ? 'Kho hàng & Địa chỉ lấy hàng của Shop'
                  : 'Địa chỉ giao hàng đã lưu'}
              </CardTitle>
              <Badge variant={activeSubTab === 'pickup' ? 'default' : 'warm'} className="tabular-nums">
                {currentTabAddresses.length}
              </Badge>
            </div>
            <CardDescription>
              {activeSubTab === 'pickup'
                ? 'Quản lý địa chỉ kho để đối tác vận chuyển (GHN, Viettel Post...) đến lấy hàng đi giao cho khách mua.'
                : 'Quản lý địa chỉ nhận hàng cá nhân cho các đơn mua ngay và vật phẩm trúng đấu giá.'}
            </CardDescription>
          </div>

          <Button
            variant="default"
            size="sm"
            onClick={handleOpenModal}
            className={`self-start sm:self-auto ${activeSubTab === 'pickup' ? 'bg-[#E46E2E] hover:bg-[#d05d1f]' : ''}`}
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            <span>Thêm địa chỉ mới</span>
          </Button>
        </CardHeader>

        <CardContent>
          {/* Addresses Grid */}
          {currentTabAddresses.length === 0 ? (
            <div className="text-center py-8 space-y-2">
              <span className="material-symbols-outlined text-4xl text-neutral-300">
                {activeSubTab === 'pickup' ? 'warehouse' : 'location_off'}
              </span>
              <p className="text-xs text-secondary">
                {activeSubTab === 'pickup'
                  ? 'Chưa có địa chỉ kho hàng / lấy hàng nào được lưu.'
                  : 'Chưa có địa chỉ giao hàng nhận hàng nào được lưu.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {currentTabAddresses.map((addr) => {
                const isPickup = isPickupAddress(addr);
                const displayLabel = addr.label || addr.title || (isPickup ? 'Kho hàng / Địa chỉ lấy hàng' : 'Nhà riêng');
                const displayStreet = addr.addressLine || addr.streetAddress || addr.street || '';
                const displayWard = addr.ward || addr.district || '';
                const displayCity = addr.city || addr.province || '';
                const displayFullAddress =
                  (addr.fullAddress || addr.full_address || '').trim() ||
                  composeFullAddress({
                    addressLine: displayStreet,
                    ward: displayWard,
                    city: displayCity,
                    country: addr.country,
                  });
                const hasCoords =
                  addr.latitude !== null &&
                  addr.latitude !== undefined &&
                  addr.longitude !== null &&
                  addr.longitude !== undefined &&
                  Number.isFinite(Number(addr.latitude)) &&
                  Number.isFinite(Number(addr.longitude));

                return (
                  <div
                    key={addr.id}
                    className={`p-5 rounded-2xl border flex flex-col justify-between transition-all duration-150 ${
                      addr.isDefault
                        ? 'border-primary bg-brand-light/45 shadow-xs'
                        : 'border-line bg-surface-container-lowest hover:border-outline/60 shadow-2xs'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1">
                          <h3 className="text-sm font-semibold text-on-surface leading-snug">
                            {displayLabel}
                          </h3>
                          {isPickup ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                              <span className="material-symbols-outlined text-[12px]">warehouse</span>
                              <span>Kho lấy hàng (Shop)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                              <span className="material-symbols-outlined text-[12px]">home_pin</span>
                              <span>Địa chỉ nhận hàng</span>
                            </span>
                          )}
                        </div>
                        {addr.isDefault && (
                          <Badge variant="default" className="uppercase text-[10px] px-2 py-0.5 rounded-md">
                            Mặc định
                          </Badge>
                        )}
                      </div>

                      <div className="space-y-0.5 text-xs text-secondary">
                        <div className="font-semibold text-ink">{addr.recipientName}</div>
                        <div className="font-mono text-secondary">{addr.phone || addr.phoneNumber}</div>
                        <div className="pt-1.5 text-muted leading-relaxed">
                          {displayFullAddress}
                        </div>
                      </div>

                      {hasCoords && (
                        <div className="pt-1 flex items-center gap-1.5 text-[11px] text-secondary font-mono">
                          <span className="material-symbols-outlined text-[14px] text-primary">
                            my_location
                          </span>
                          <span>
                            {Number(addr.latitude).toFixed(5)}, {Number(addr.longitude).toFixed(5)}
                          </span>
                        </div>
                      )}

                      {addr.deliveryNotes && (
                        <div className="pt-2 border-t border-line text-xs text-secondary italic">
                          Ghi chú: {addr.deliveryNotes}
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center justify-between pt-3.5 mt-4 border-t border-line text-xs">
                      {!addr.isDefault ? (
                        <button
                          type="button"
                          onClick={() => handleSetDefault(addr.id)}
                          className="font-semibold text-primary hover:text-primary-container transition-colors duration-150 cursor-pointer"
                        >
                          Đặt làm mặc định
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-emerald-700 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px]">check</span>
                          <span>Địa chỉ chính</span>
                        </span>
                      )}

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(addr)}
                          className="text-secondary hover:text-primary cursor-pointer p-1.5 rounded-lg hover:bg-surface-container-low transition-colors duration-150"
                          title="Chỉnh sửa địa chỉ & vị trí bản đồ"
                        >
                          <span className="material-symbols-outlined text-[16px]">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(addr.id)}
                          className="text-secondary hover:text-rose-600 cursor-pointer p-1.5 rounded-lg hover:bg-rose-50 transition-colors duration-150"
                          title="Xóa địa chỉ"
                        >
                          <span className="material-symbols-outlined text-[16px]">delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Address Shadcn Dialog with Responsive 2-Column Desktop Layout */}
      <Dialog open={isModalOpen} onOpenChange={(open) => !open && handleCloseModal()}>
        <DialogContent onClose={handleCloseModal} size="3xl" className="max-w-6xl xl:max-w-7xl p-5 sm:p-6 md:p-7 space-y-4 max-h-[82vh] my-auto">
          <DialogHeader className="pb-3 pr-8 space-y-0.5">
            <DialogTitle className="text-base sm:text-lg">
              {editingAddressId ? 'Chỉnh sửa địa chỉ giao hàng' : 'Thêm địa chỉ giao hàng mới'}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Tìm kiếm địa điểm trên bản đồ hoặc chọn Tỉnh/Thành phố &amp; Phường/Xã để định vị giao hàng chính xác.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddSubmit} noValidate className="space-y-4 text-xs">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
              {/* Left Column on Desktop: Enlarged Interactive Map */}
              <div className="lg:col-span-7 xl:col-span-7 space-y-3">
                {pinChallenge && (
                  <div
                    data-testid="profile-pin-challenge-banner"
                    className="p-3 rounded-xl border border-amber-300 bg-amber-50/80 text-xs text-amber-900 flex items-start gap-2"
                  >
                    <span className="material-symbols-outlined text-[18px] text-[#E46E2E] shrink-0 mt-0.5">
                      where_to_vote
                    </span>
                    <div>
                      <p className="font-semibold">
                        Vui lòng xác nhận hoặc kéo ghim đúng vị trí giao/nhận hàng trên bản đồ
                      </p>
                      <p className="text-[11px] text-amber-800 mt-0.5">
                        Kéo ghim tới đúng vị trí trong phạm vi tối đa {pinChallenge.maxPinDriftMeters}m rồi bấm &ldquo;Xác nhận vị trí ghim &amp; Lưu&rdquo;.
                      </p>
                    </div>
                  </div>
                )}
                <InteractiveAddressMapPicker
                  pinChallengeMode={Boolean(pinChallenge)}
                  locationProvenance={
                    pinChallenge
                      ? (pinChallenge.provider || 'GOOGLE_PLACES')
                      : (newAddr.providerPlaceId ? (newAddr.mapProvider || 'GOOGLE_PLACES') : 'NONE')
                  }
                  anchorCenter={
                    pinChallenge
                      ? {
                          lat: pinChallenge.suggestedLatitude,
                          lng: pinChallenge.suggestedLongitude,
                        }
                      : null
                  }
                  maxDriftMeters={pinChallenge?.maxPinDriftMeters ?? null}
                  latitude={newAddr.latitude}
                  longitude={newAddr.longitude}
                  onGoogleMapStateChange={setMapGoogleState}
                  onLocationSelect={handleMapLocationSelect}
                />
              </div>

              {/* Right Column on Desktop: Recipient & Administrative Form Fields */}
              <div className="lg:col-span-5 xl:col-span-5 space-y-3">
                {/* Address Full Summary / Preview Box (Placed above form fields) */}
                {(newAddr.addressLine || newAddr.ward || newAddr.city || newAddr.fullAddress) && (
                  <div className="p-2.5 bg-brand-light/60 border border-outline-variant/80 rounded-xl flex items-start gap-2 text-xs text-on-surface">
                    <span className="material-symbols-outlined text-[17px] text-primary shrink-0 mt-0.5">home_pin</span>
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold block text-[11px] uppercase tracking-wider text-on-surface-variant">
                          Xem trước địa chỉ đầy đủ (Sẽ được lưu):
                        </span>
                        <span className="text-[10px] text-secondary">
                          Chỉ xem — tự động tổng hợp
                        </span>
                      </div>
                      <Input
                        type="text"
                        aria-label="Xem trước địa chỉ đầy đủ"
                        value={buildCanonicalFullAddress(newAddr)}
                        readOnly
                        className="h-8 text-xs font-medium bg-neutral-100 text-neutral-700 cursor-default"
                      />
                      {newAddr.latitude !== null && newAddr.longitude !== null && (
                        <span className="text-[10px] font-mono text-secondary block">
                          Tọa độ GPS: {Number(newAddr.latitude).toFixed(6)}, {Number(newAddr.longitude).toFixed(6)}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Address Type Selector */}
                <div className="space-y-1.5 pb-1">
                  <Label className="text-xs font-semibold text-neutral-700">Mục đích sử dụng địa chỉ</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAddressType('DELIVERY');
                        if (!newAddr.label || newAddr.label.includes('Kho')) {
                          handleFieldChange('label', 'Nhà riêng');
                        }
                      }}
                      className={`p-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        addressType === 'DELIVERY'
                          ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary'
                          : 'border-neutral-200 hover:border-neutral-300 text-neutral-600 bg-white'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]">home_pin</span>
                      <span>Địa chỉ nhận hàng</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddressType('PICKUP');
                        if (!newAddr.label || newAddr.label === 'Nhà riêng') {
                          handleFieldChange('label', 'Kho hàng / Địa chỉ lấy hàng');
                        }
                      }}
                      className={`p-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        addressType === 'PICKUP'
                          ? 'border-[#E46E2E] bg-orange-50/70 text-[#E46E2E] ring-1 ring-[#E46E2E]'
                          : 'border-neutral-200 hover:border-neutral-300 text-neutral-600 bg-white'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]">warehouse</span>
                      <span>Kho hàng của Shop</span>
                    </button>
                  </div>
                </div>

                {/* Address Label */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <Label>
                      Tên gợi nhớ địa chỉ <span className="text-rose-500">*</span>
                    </Label>
                    {suggestedPlaceLabel && newAddr.label !== suggestedPlaceLabel && (
                      <button
                        type="button"
                        onClick={() => {
                          hasManualLabelEditRef.current = false;
                          setNewAddr((prev) => ({ ...prev, label: suggestedPlaceLabel }));
                          setErrors((prev) => {
                            if (!prev.label) return prev;
                            const next = { ...prev };
                            delete next.label;
                            return next;
                          });
                        }}
                        className="text-[11px] text-primary hover:underline font-semibold cursor-pointer truncate max-w-[65%]"
                        title={`Điền nhanh "${suggestedPlaceLabel}" vào tên gợi nhớ`}
                      >
                        Dùng tên địa điểm: {suggestedPlaceLabel}
                      </button>
                    )}
                  </div>
                  <Input
                    type="text"
                    placeholder="VD: Nhà riêng (Hà Nội), Văn phòng, hoặc tên công ty/tòa nhà..."
                    value={newAddr.label}
                    onChange={(e) => handleFieldChange('label', e.target.value)}
                    onBlur={() => handleBlur('label')}
                    aria-invalid={Boolean(touched.label && errors.label)}
                    className="h-9"
                    required
                  />
                  {touched.label && errors.label && (
                    <p className="text-xs text-rose-600 flex items-center gap-1">
                      <span className="material-symbols-outlined text-[14px]">error</span>
                      <span>{errors.label}</span>
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Recipient Name */}
                  <div className="space-y-1">
                    <Label>
                      Họ tên người nhận <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      type="text"
                      value={newAddr.recipientName}
                      onChange={(e) => handleFieldChange('recipientName', e.target.value)}
                      onBlur={() => handleBlur('recipientName')}
                      aria-invalid={Boolean(touched.recipientName && errors.recipientName)}
                      placeholder="Nhập họ và tên người nhận"
                      className="h-9"
                      required
                    />
                    {touched.recipientName && errors.recipientName && (
                      <p className="text-xs text-rose-600 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">error</span>
                        <span>{errors.recipientName}</span>
                      </p>
                    )}
                  </div>

                  {/* Phone Number */}
                  <div className="space-y-1">
                    <Label>
                      Số điện thoại <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      type="text"
                      value={newAddr.phone}
                      onChange={(e) => handleFieldChange('phone', e.target.value)}
                      onBlur={() => handleBlur('phone')}
                      aria-invalid={Boolean(touched.phone && errors.phone)}
                      placeholder="0987654321"
                      className="h-9"
                      required
                    />
                    {touched.phone && errors.phone && (
                      <p className="text-xs text-rose-600 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">error</span>
                        <span>{errors.phone}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* 1 & 2. Chọn Tỉnh/Thành phố rồi chọn Phường/Xã (Việt Nam) hoặc nhập địa chỉ quốc tế chưa xác minh */}
                {isVietnamCountry(newAddr.country) ? (
                  <>
                    <div className="p-2.5 bg-surface-container-low/75 border border-line rounded-xl space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-on-surface flex items-center gap-1.5">
                          <span className="material-symbols-outlined text-[15px] text-primary">pin_drop</span>
                          <span>1. Chọn Tỉnh / Thành phố &amp; 2. Chọn Phường / Xã (Mô hình 2 cấp)</span>
                        </span>
                      </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {/* Step 1: Province / City Custom Shadcn Select */}
                          <div className="space-y-1">
                            <Label htmlFor="city-select" className="text-[11px]">
                              1. Tỉnh / Thành phố <span className="text-rose-500">*</span>
                            </Label>
                            <Select
                              id="city-select"
                              name="city"
                              ariaLabel="Tỉnh / Thành phố"
                              icon="location_city"
                              size="sm"
                              allowClear
                              loading={isLoadingProvinces}
                              value={selectedProvinceCode}
                              onChange={handleProvinceChange}
                              onBlur={() => handleBlur('city')}
                              error={Boolean(touched.city && errors.city)}
                              triggerClassName="bg-surface-container-lowest h-9 text-xs"
                              placeholder={
                                isLoadingProvinces
                                  ? 'Đang tải tỉnh/thành...'
                                  : 'Chọn Tỉnh / Thành phố'
                              }
                              searchPlaceholder="Tìm nhanh Tỉnh / Thành phố..."
                              options={provinceSelectOptions}
                            />
                            {touched.city && errors.city && (
                              <p className="text-xs text-rose-600 flex items-center gap-1">
                                <span className="material-symbols-outlined text-[14px]">error</span>
                                <span>{errors.city}</span>
                              </p>
                            )}
                          </div>

                          {/* Step 2: Ward / Commune Custom Shadcn Select */}
                          <div className="space-y-1">
                            <div className="flex items-center justify-between">
                              <Label htmlFor="ward-select" className="text-[11px]">
                                2. Phường / Xã <span className="text-rose-500">*</span>
                              </Label>
                              {isLoadingWards && (
                                <span className="text-[10px] text-secondary flex items-center gap-1">
                                  <span className="w-2.5 h-2.5 border border-line border-t-primary rounded-full animate-spin"></span>
                                  <span>Đang tải...</span>
                                </span>
                              )}
                            </div>
                            <Select
                              id="ward-select"
                              name="ward"
                              ariaLabel="Phường / Xã"
                              icon="signpost"
                              size="sm"
                              allowClear
                              value={newAddr.ward || ''}
                              onChange={(e) => handleFieldChange('ward', e.target.value)}
                              disabled={!selectedProvinceCode || isLoadingWards}
                              loading={isLoadingWards}
                              triggerClassName="bg-surface-container-lowest h-9 text-xs"
                              placeholder={
                                !selectedProvinceCode
                                  ? 'Chọn Tỉnh / Thành trước'
                                  : isLoadingWards
                                    ? 'Đang tải Phường / Xã...'
                                    : wards.length === 0
                                      ? 'Không có danh sách Phường/Xã'
                                      : 'Chọn Phường / Xã'
                              }
                              searchPlaceholder="Tìm nhanh Phường / Xã..."
                              options={wardSelectOptions}
                            />
                            {touched.ward && errors.ward && (
                              <p className="text-xs text-rose-600 flex items-center gap-1">
                                <span className="material-symbols-outlined text-[14px]">error</span>
                                <span>{errors.ward}</span>
                              </p>
                            )}
                          </div>
                        </div>
                    </div>

                    {/* 3. Địa chỉ cụ thể (Autocomplete gắn provider contract) */}
                    <AddressAutocompleteField
                      id="profile-address-autocomplete"
                      purpose="USER_ADDRESS"
                      province={newAddr.city}
                      provinceCode={newAddr.provinceCode}
                      ward={newAddr.ward}
                      wardCode={newAddr.wardCode}
                      value={newAddr.addressLine}
                      addressDetail={newAddr.addressDetail}
                      providerPlaceId={newAddr.providerPlaceId}
                      verificationStatus={newAddr.verificationStatus}
                      onStreetTextChange={(val) => handleFieldChange('addressLine', val)}
                      onAddressDetailChange={(val) => handleFieldChange('addressDetail', val)}
                      onSelectSuggestion={(loc) => {
                        const needsPin = loc?.verificationOutcome === 'NEEDS_PIN_CONFIRMATION' && loc?.pinConfirmationToken;
                        if (needsPin) {
                          setPinChallenge({
                            token: loc.pinConfirmationToken,
                            suggestedLatitude: Number(loc.suggestedLatitude ?? loc.latitude),
                            suggestedLongitude: Number(loc.suggestedLongitude ?? loc.longitude),
                            maxPinDriftMeters: loc.maxPinDriftMeters ?? 1500,
                            viewport: loc.viewport || null,
                            reasonCode: loc.reasonCode || 'PIN_CONFIRMATION_REQUIRED',
                          });
                        } else {
                          setPinChallenge(null);
                        }
                        setNewAddr((prev) => {
                          const updated = {
                            ...prev,
                            addressLine: loc.streetAddress || loc.mainText || prev.addressLine,
                            provinceCode: loc.provinceCode || prev.provinceCode || selectedProvinceCode || '',
                            wardCode: loc.wardCode || prev.wardCode || '',
                            providerPlaceId: loc.placeId || null,
                            verificationToken: needsPin ? null : (loc.verificationToken || null),
                            pinConfirmationToken: needsPin ? loc.pinConfirmationToken : null,
                            latitude: loc.suggestedLatitude ?? loc.latitude ?? null,
                            longitude: loc.suggestedLongitude ?? loc.longitude ?? null,
                            mapProvider: loc.provider || 'GOOGLE_PLACES',
                            verificationStatus: 'UNVERIFIED',
                          };
                          updated.fullAddress = buildCanonicalFullAddress(updated);
                          return updated;
                        });
                        setErrors((prev) => {
                          const next = { ...prev };
                          delete next.addressLine;
                          return next;
                        });
                      }}
                      onBlur={() => handleBlur('addressLine')}
                      error={touched.addressLine ? errors.addressLine : ''}
                    />
                  </>
                ) : (
                  <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2.5">
                    <div className="flex items-start gap-2 text-[11px] text-amber-800">
                      <span className="material-symbols-outlined text-[16px] shrink-0 mt-0.5">public_off</span>
                      <span>
                        Quốc gia ngoài Việt Nam chưa hỗ trợ danh mục hành chính 2 cấp &amp; xác minh vị trí (trạng thái lưu: <strong>UNVERIFIED</strong>).
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label className="text-[11px]">
                          Thành phố / Bang / Tỉnh <span className="text-rose-500">*</span>
                        </Label>
                        <Input
                          type="text"
                          placeholder="VD: Singapore, Tokyo..."
                          value={newAddr.city}
                          onChange={(e) => handleFieldChange('city', e.target.value)}
                          onBlur={() => handleBlur('city')}
                          aria-invalid={Boolean(touched.city && errors.city)}
                          className="h-9 bg-white"
                          required
                        />
                        {touched.city && errors.city && (
                          <p className="text-xs text-rose-600">{errors.city}</p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]">Khu vực / Quận / Mã vùng</Label>
                        <Input
                          type="text"
                          placeholder="Không bắt buộc"
                          value={newAddr.ward}
                          onChange={(e) => handleFieldChange('ward', e.target.value)}
                          onBlur={() => handleBlur('ward')}
                          className="h-9 bg-white"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">
                        Địa chỉ đường phố <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        type="text"
                        placeholder="Số nhà, tên đường..."
                        value={newAddr.addressLine}
                        onChange={(e) => handleFieldChange('addressLine', e.target.value)}
                        onBlur={() => handleBlur('addressLine')}
                        aria-invalid={Boolean(touched.addressLine && errors.addressLine)}
                        className="h-9 bg-white"
                        required
                      />
                      {touched.addressLine && errors.addressLine && (
                        <p className="text-xs text-rose-600">{errors.addressLine}</p>
                      )}
                    </div>
                  </div>
                )}

                {/* Country & Delivery Instructions side-by-side on desktop */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <Label>
                      Quốc gia <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      type="text"
                      placeholder="Việt Nam"
                      value={newAddr.country}
                      onChange={(e) => {
                        handleFieldChange('country', e.target.value);
                      }}
                      onBlur={() => handleBlur('country')}
                      aria-invalid={Boolean(touched.country && errors.country)}
                      className="h-9"
                      required
                    />
                    {touched.country && errors.country && (
                      <p className="text-xs text-rose-600 flex items-center gap-1">
                        <span className="material-symbols-outlined text-[14px]">error</span>
                        <span>{errors.country}</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label>Ghi chú giao hàng (Tùy chọn)</Label>
                    <Input
                      type="text"
                      placeholder="Mã cổng, gửi lễ tân tòa nhà..."
                      value={newAddr.deliveryNotes}
                      onChange={(e) => handleFieldChange('deliveryNotes', e.target.value)}
                      className="h-9"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-0.5">
                  <input
                    type="checkbox"
                    id="setAsDefault"
                    checked={newAddr.isDefault}
                    onChange={(e) => setNewAddr({ ...newAddr, isDefault: e.target.checked })}
                    className="w-3.5 h-3.5 rounded accent-primary border-line text-primary focus:ring-primary cursor-pointer"
                  />
                  <label htmlFor="setAsDefault" className="text-on-surface text-xs font-medium cursor-pointer select-none">
                    Đặt làm địa chỉ giao hàng mặc định
                  </label>
                </div>
              </div>
            </div>

            <DialogFooter className="pt-2.5 mt-1 border-t border-line/80">
              <Button variant="outline" size="sm" onClick={handleCloseModal}>
                Hủy
              </Button>
              <Button
                type="submit"
                variant="default"
                size="sm"
                disabled={isPinMapUnavailable}
              >
                {pinChallenge ? 'Xác nhận vị trí ghim & Lưu' : 'Lưu địa chỉ'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
