import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  validateShippingAddressForm,
} from '../../utils/profileValidation';
import * as administrativeCatalog from '../../api/administrativeCatalog';
import { AddressAutocompleteField } from '../address/AddressAutocompleteField';
import { formatAddressVerificationError } from '../address/addressVerificationError';
import { getBrowserGoogleMapsApiKey } from '../address/googleMapsConfig';
import { InteractiveAddressMapPicker } from '../profile/InteractiveAddressMapPicker';
import { addAddress, updateAddress, isPickupAddress, getPlaceDetail, verifyManualAddress } from '../../api/user';
import {
  Button,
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

function buildInitialAddrState({
  defaultRecipient = '',
  defaultPhone = '',
  defaultCity = '',
  defaultAddressLine = '',
} = {}) {
  const initialCity = defaultCity || '';
  const initialStreet = defaultAddressLine || '';
  return {
    label: 'Nhà riêng',
    recipientName: defaultRecipient || '',
    phone: defaultPhone || '',
    addressLine: initialStreet,
    addressDetail: '',
    ward: '',
    wardCode: '',
    city: initialCity,
    provinceCode: '',
    country: 'Vietnam',
    fullAddress: composeFullAddress({
      addressLine: initialStreet,
      city: initialCity,
      country: 'Vietnam',
    }),
    deliveryNotes: '',
    latitude: null,
    longitude: null,
    providerPlaceId: null,
    verificationToken: null,
    mapProvider: 'GOOGLE_PLACES',
    verificationStatus: 'UNVERIFIED',
    isDefault: true,
  };
}

function buildEditAddrState(addressToEdit, provincesList = []) {
  const city = addressToEdit.city || addressToEdit.province || '';
  const ward = addressToEdit.ward || '';
  const country = addressToEdit.country || 'Vietnam';
  const street = addressToEdit.street || addressToEdit.addressLine || '';
  const detail = addressToEdit.addressDetail || addressToEdit.address_detail || '';
  const isVn = isVietnamCountry(country);
  const matchedProv =
    isVn && city
      ? (administrativeCatalog.findCatalogProvince(provincesList, city) ||
          findMatchingProvince(city, provincesList))
      : null;

  return {
    id: addressToEdit.id,
    label: addressToEdit.tag || addressToEdit.label || 'Nhà riêng',
    recipientName: addressToEdit.fullName || addressToEdit.recipientName || '',
    phone: addressToEdit.phone || addressToEdit.phoneNumber || '',
    addressLine: street,
    addressDetail: detail,
    ward,
    wardCode: isVn ? (addressToEdit.wardCode || addressToEdit.ward_code || '') : '',
    city,
    provinceCode: isVn
      ? (addressToEdit.provinceCode || addressToEdit.province_code || matchedProv?.code || '')
      : '',
    country,
    fullAddress:
      addressToEdit.fullAddress ||
      buildCanonicalFullAddress({ addressLine: street, addressDetail: detail, ward, city, country }),
    deliveryNotes: addressToEdit.deliveryNotes || '',
    latitude: addressToEdit.latitude ?? null,
    longitude: addressToEdit.longitude ?? null,
    providerPlaceId: isVn ? (addressToEdit.providerPlaceId || null) : null,
    verificationToken: null,
    mapProvider: addressToEdit.mapProvider || 'GOOGLE_PLACES',
    verificationStatus: isVn ? (addressToEdit.verificationStatus || 'UNVERIFIED') : 'UNVERIFIED',
    isDefault: Boolean(addressToEdit.isDefault),
  };
}

export const CheckoutAddAddressModal = ({
  isOpen,
  onClose,
  onAddressAdded,
  onAddressUpdated,
  onDeleteAddress,
  addressToEdit = null,
  defaultRecipient = '',
  defaultPhone = '',
  defaultCity = '',
  defaultAddressLine = '',
  shippingOnly = false,
  mode = 'profile',
}) => {
  const isShippingOnly = Boolean(shippingOnly || mode === 'checkout');
  const isEditMode = Boolean(addressToEdit?.id);
  const [provinces, setProvinces] = useState([]);
  const [selectedProvinceCode, setSelectedProvinceCode] = useState('');
  const [wards, setWards] = useState([]);
  const [isLoadingProvinces, setIsLoadingProvinces] = useState(true);
  const [isLoadingWards, setIsLoadingWards] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [pinChallenge, setPinChallenge] = useState(null);
  const [pinMapGoogleState, setPinMapGoogleState] = useState({
    required: false,
    ready: false,
    unavailable: false,
    provenance: 'NONE',
  });
  const hasBrowserGoogleMapsKey = Boolean(getBrowserGoogleMapsApiKey());
  const isPinMapUnavailable = Boolean(
    pinChallenge && (!hasBrowserGoogleMapsKey || pinMapGoogleState.unavailable)
  );
  const [addressType, setAddressType] = useState(() => (isShippingOnly ? 'DELIVERY' : (isPickupAddress(addressToEdit) ? 'PICKUP' : 'DELIVERY')));

  const [newAddr, setNewAddr] = useState(() => {
    if (addressToEdit) {
      return buildEditAddrState(addressToEdit, provinces);
    }
    return buildInitialAddrState({
      defaultRecipient,
      defaultPhone,
      defaultCity,
      defaultAddressLine,
    });
  });
  const [suggestedPlaceLabel, setSuggestedPlaceLabel] = useState(
    () => (addressToEdit ? (addressToEdit.street || addressToEdit.addressLine || '') : '')
  );
  const hasManualLabelEditRef = useRef(false);

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  const [prevSyncState, setPrevSyncState] = useState({ isOpen, addressToEdit, isShippingOnly, provinces });
  const modalTriggerChanged =
    prevSyncState.isOpen !== isOpen ||
    prevSyncState.addressToEdit !== addressToEdit ||
    prevSyncState.isShippingOnly !== isShippingOnly;
  const provincesLoaded = prevSyncState.provinces !== provinces;

  if (modalTriggerChanged || provincesLoaded) {
    setPrevSyncState({ isOpen, addressToEdit, isShippingOnly, provinces });
    if (isOpen && modalTriggerChanged) {
      if (addressToEdit) {
        const editInitial = buildEditAddrState(addressToEdit, provinces);
        setNewAddr(editInitial);
        setErrors({});
        setTouched({});
        setErrorMessage(null);
        setSuggestedPlaceLabel(editInitial.addressLine || '');
        const matched =
          isVietnamCountry(editInitial.country) && editInitial.city
            ? (administrativeCatalog.findCatalogProvince(provinces, editInitial.city) ||
                findMatchingProvince(editInitial.city, provinces))
            : null;
        setSelectedProvinceCode(matched ? String(matched.code) : '');
        if (!matched) {
          setWards([]);
        }
        setAddressType(isShippingOnly ? 'DELIVERY' : (isPickupAddress(addressToEdit) ? 'PICKUP' : 'DELIVERY'));
      } else {
        const nextInitial = buildInitialAddrState({
          defaultRecipient,
          defaultPhone,
          defaultCity,
          defaultAddressLine,
        });
        setNewAddr(nextInitial);
        setErrors({});
        setTouched({});
        setErrorMessage(null);
        setSuggestedPlaceLabel('');
        setAddressType('DELIVERY');
        const matched = nextInitial.city
          ? (administrativeCatalog.findCatalogProvince(provinces, nextInitial.city) ||
              findMatchingProvince(nextInitial.city, provinces))
          : null;
        setSelectedProvinceCode(matched ? String(matched.code) : '');
        if (!matched) {
          setWards([]);
        }
      }
    } else if (isOpen && provincesLoaded && isVietnamCountry(newAddr.country) && !selectedProvinceCode) {
      const targetCity = addressToEdit?.city || addressToEdit?.province || defaultCity;
      const matched = targetCity
        ? (administrativeCatalog.findCatalogProvince(provinces, targetCity) ||
            findMatchingProvince(targetCity, provinces))
        : null;
      if (matched) {
        setSelectedProvinceCode(String(matched.code));
        setNewAddr((prev) => ({
          ...prev,
          provinceCode: prev.provinceCode || matched.code,
        }));
      }
    }
  }

  useEffect(() => {
    if (!isOpen) return undefined;
    hasManualLabelEditRef.current = false;

    const targetCountry = addressToEdit?.country || 'Vietnam';
    if (!isVietnamCountry(targetCountry)) {
      return undefined;
    }

    let active = true;
    const targetCity = addressToEdit?.city || addressToEdit?.province || defaultCity;
    const matched = targetCity
      ? (administrativeCatalog.findCatalogProvince(provinces, targetCity) || findMatchingProvince(targetCity, provinces))
      : null;
    if (matched) {
      administrativeCatalog.fetchAdminWards(matched.code).then((w) => {
        if (!active) return;
        const safeWards = w || [];
        setSelectedProvinceCode(String(matched.code));
        setWards(safeWards);
        if (addressToEdit?.ward && safeWards.length > 0) {
          const matchedWard =
            administrativeCatalog.findCatalogWard(safeWards, addressToEdit.ward) ||
            findMatchingWard(addressToEdit.ward, safeWards);
          if (matchedWard) {
            setNewAddr((prev) => ({
              ...prev,
              provinceCode: prev.provinceCode || matched.code,
              wardCode: prev.wardCode || matchedWard.code,
            }));
          }
        } else {
          setNewAddr((prev) => (prev.provinceCode ? prev : { ...prev, provinceCode: matched.code }));
        }
      }).catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [isOpen, addressToEdit, defaultCity, provinces]);

  useEffect(() => {
    let isMounted = true;
    const loadProvinces = async () => {
      try {
        const data = await administrativeCatalog.fetchAdminProvinces();
        if (isMounted && Array.isArray(data)) {
          setProvinces(data);
        }
      } catch {
        if (isMounted) setProvinces([]);
      } finally {
        if (isMounted) setIsLoadingProvinces(false);
      }
    };
    loadProvinces();
    return () => {
      isMounted = false;
    };
  }, []);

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

  const handleFieldChange = (field, value) => {
    if (field === 'fullAddress') {
      return;
    }
    if (field === 'label') {
      hasManualLabelEditRef.current = true;
    }

    if (field === 'addressLine' || field === 'ward' || field === 'city' || field === 'country' || field === 'addressDetail') {
      setPinChallenge(null);
    }

    setNewAddr((prev) => {
      if (field === 'addressLine') {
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
      }
      if (field === 'ward') {
        const matchedWard = administrativeCatalog.findCatalogWard(wards, value);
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
      }
      if (field === 'city' || field === 'country') {
        const isVnCountry = field === 'country' ? isVietnamCountry(value) : isVietnamCountry(prev.country);
        const updated = {
          ...prev,
          [field]: value,
          ...(isVnCountry ? {} : { provinceCode: '', wardCode: '' }),
          ...(field === 'city' ? { provinceCode: '', ward: '', wardCode: '' } : {}),
          providerPlaceId: null,
          verificationToken: null,
          pinConfirmationToken: null,
          latitude: null,
          longitude: null,
          verificationStatus: 'UNVERIFIED',
        };
        updated.fullAddress = buildCanonicalFullAddress(updated);
        return updated;
      }
      if (field === 'addressDetail') {
        const updated = {
          ...prev,
          addressDetail: value,
          verificationToken: null,
          pinConfirmationToken: null,
          verificationStatus: 'UNVERIFIED',
        };
        updated.fullAddress = buildCanonicalFullAddress(updated);
        return updated;
      }
      const updated = { ...prev, [field]: value };
      updated.fullAddress = buildCanonicalFullAddress(updated);
      return updated;
    });

    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleBlur = (field) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const result = validateShippingAddressForm(newAddr);
    setErrors((prev) => {
      const next = { ...prev };
      if (result.errors[field]) {
        next[field] = result.errors[field];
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

  const locationLookupRef = useRef({ provinces, selectedProvinceCode, wards });
  useEffect(() => {
    locationLookupRef.current = { provinces, selectedProvinceCode, wards };
  }, [provinces, selectedProvinceCode, wards]);

  const handleMapLocationSelect = useCallback(async (locData) => {
    if (!locData) return;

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
        if (locData.ward && safeWards.length > 0) {
          const matchedWard =
            administrativeCatalog.findCatalogWard(safeWards, locData.ward) ||
            findMatchingWard(locData.ward, safeWards);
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
        // ignore ward lookup error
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

  const handleSubmit = async (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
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
      setErrors(validation.errors);
      const errorList = Object.values(validation.errors).filter(Boolean);
      setErrorMessage(
        errorList.length > 0
          ? `Vui lòng hoàn tất thông tin: ${errorList.join(', ')}`
          : 'Vui lòng kiểm tra lại các trường bắt buộc.'
      );
      return;
    }

    const fullAddress = buildCanonicalFullAddress(newAddr);

    const resolvedAddressType = isShippingOnly ? 'SHIPPING' : (addressType === 'PICKUP' ? 'PICKUP' : 'SHIPPING');

    setIsSubmitting(true);
    setErrorMessage(null);

    let effectiveVerificationToken = newAddr.verificationToken || null;
    let effectivePinConfirmationToken = pinChallenge?.token || newAddr.pinConfirmationToken || null;
    let effectiveProviderPlaceId = newAddr.providerPlaceId || null;
    let effectiveStreetAddress = newAddr.addressLine;
    let effectiveLat = newAddr.latitude;
    let effectiveLng = newAddr.longitude;

    if (isPinMapUnavailable) {
      setIsSubmitting(false);
      setErrorMessage(
        'Thiếu cấu hình Google Maps JavaScript API trên trình duyệt (VITE_GOOGLE_MAPS_API_KEY). Không thể xác nhận ghim vị trí từ dữ liệu Google.'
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
          const suggestedLat = manualResult.suggestedLatitude ?? manualResult.latitude;
          const suggestedLng = manualResult.suggestedLongitude ?? manualResult.longitude;
          setPinChallenge({
            token: manualResult.pinConfirmationToken,
            suggestedLatitude: Number(suggestedLat),
            suggestedLongitude: Number(suggestedLng),
            maxPinDriftMeters: manualResult.maxPinDriftMeters ?? 1500,
            viewport: manualResult.viewport || null,
            reasonCode: manualResult.reasonCode || 'PIN_CONFIRMATION_REQUIRED',
          });
          setNewAddr((prev) => ({
            ...prev,
            latitude: Number(suggestedLat),
            longitude: Number(suggestedLng),
            pinConfirmationToken: manualResult.pinConfirmationToken,
          }));
          setIsSubmitting(false);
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
          setErrorMessage(formatted);
          setIsSubmitting(false);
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
          const suggestedLat = refreshed.suggestedLatitude ?? refreshed.latitude;
          const suggestedLng = refreshed.suggestedLongitude ?? refreshed.longitude;
          setPinChallenge({
            token: refreshed.pinConfirmationToken,
            suggestedLatitude: Number(suggestedLat),
            suggestedLongitude: Number(suggestedLng),
            maxPinDriftMeters: refreshed.maxPinDriftMeters ?? 1500,
            viewport: refreshed.viewport || null,
            reasonCode: refreshed.reasonCode || 'PIN_CONFIRMATION_REQUIRED',
          });
          setNewAddr((prev) => ({
            ...prev,
            latitude: Number(suggestedLat),
            longitude: Number(suggestedLng),
            pinConfirmationToken: refreshed.pinConfirmationToken,
          }));
          setIsSubmitting(false);
          return;
        }
        if (refreshed?.verificationToken) {
          effectiveVerificationToken = refreshed.verificationToken;
        }
      } catch {
        // Keep verificationToken null in SHADOW mode or let backend reject in ENFORCE
      }
    }

    const payload = {
      ...newAddr,
      addressLine: effectiveStreetAddress,
      providerPlaceId: effectiveProviderPlaceId,
      latitude: effectiveLat,
      longitude: effectiveLng,
      verificationToken: effectiveVerificationToken,
      pinConfirmationToken: effectivePinConfirmationToken,
      addressType: resolvedAddressType,
      fullAddress,
    };

    try {
      if (isEditMode) {
        const updated = await updateAddress(addressToEdit.id, payload);
        if (onAddressUpdated) {
          onAddressUpdated(updated);
        }
      } else {
        const created = await addAddress(payload);
        if (onAddressAdded) {
          onAddressAdded(created);
        }
      }
      setPinChallenge(null);
      onClose();
    } catch (err) {
      console.error('Failed to save shipping address:', err);
      const challengeDetails = err?.details || err?.error?.details;
      if (err?.code === 'USR_ADDRESS_PIN_CONFIRMATION_REQUIRED' && challengeDetails?.pinConfirmationToken) {
        const suggestedLat = challengeDetails.suggestedLatitude;
        const suggestedLng = challengeDetails.suggestedLongitude;
        setPinChallenge({
          token: challengeDetails.pinConfirmationToken,
          suggestedLatitude: Number(suggestedLat),
          suggestedLongitude: Number(suggestedLng),
          maxPinDriftMeters: challengeDetails.maxPinDriftMeters ?? 1500,
          viewport: challengeDetails.viewport || null,
          reasonCode: challengeDetails.reasonCode || 'PIN_CONFIRMATION_REQUIRED',
        });
        setNewAddr((prev) => ({
          ...prev,
          latitude: Number(suggestedLat),
          longitude: Number(suggestedLng),
          pinConfirmationToken: challengeDetails.pinConfirmationToken,
        }));
      }
      const formatted = formatAddressVerificationError(err);
      if (err?.code?.startsWith('USR_ADDRESS_')) {
        setErrors((prev) => ({ ...prev, addressLine: formatted }));
      }
      setErrorMessage(formatted || 'Không thể lưu địa chỉ giao hàng. Vui lòng kiểm tra lại thông tin và thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteThisAddress = async () => {
    if (!addressToEdit?.id) return;
    let ok = true;
    const addressName = addressToEdit.street || addressToEdit.addressLine || addressToEdit.fullAddress || 'này';
    if (window.nexusConfirm) {
      ok = await window.nexusConfirm({
        title: 'Xóa địa chỉ nhận hàng',
        message: `Bạn có chắc chắn muốn xóa địa chỉ "${addressName}" không?`,
        confirmText: 'Xóa địa chỉ',
        variant: 'danger',
      });
    } else if (typeof window !== 'undefined' && window.confirm) {
      ok = window.confirm(`Bạn có chắc chắn muốn xóa địa chỉ "${addressName}" không?`);
    }
    if (!ok) return;

    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      if (onDeleteAddress) {
        await onDeleteAddress(addressToEdit.id);
      }
      onClose();
    } catch (err) {
      setErrorMessage(err?.message || 'Không thể xóa địa chỉ. Vui lòng thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent onClose={onClose} size="3xl" className="max-w-6xl xl:max-w-7xl p-5 sm:p-6 md:p-7 space-y-4 max-h-[85vh] my-auto overflow-y-auto">
        <DialogHeader className="pb-3 pr-8 space-y-0.5">
          <DialogTitle className="text-base sm:text-lg">
            {isEditMode
              ? (isShippingOnly ? 'Chỉnh sửa địa chỉ nhận hàng' : 'Chỉnh sửa địa chỉ giao hàng')
              : (isShippingOnly ? 'Thêm địa chỉ nhận hàng mới' : 'Thêm địa chỉ giao hàng mới')}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {isEditMode
              ? 'Cập nhật thông tin người nhận và vị trí giao hàng chính xác.'
              : 'Tìm kiếm địa điểm trên bản đồ hoặc chọn Tỉnh/Thành phố & Phường/Xã để định vị giao hàng chính xác.'}
          </DialogDescription>
        </DialogHeader>

        {errorMessage && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">error</span>
            <span>{errorMessage}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
            {/* Left Column: Enlarged Interactive Map */}
            <div className="lg:col-span-7 xl:col-span-7 space-y-3">
              <InteractiveAddressMapPicker
                latitude={newAddr.latitude}
                longitude={newAddr.longitude}
                locationProvenance={newAddr.providerPlaceId ? (newAddr.mapProvider || 'GOOGLE_PLACES') : 'NONE'}
                onLocationSelect={handleMapLocationSelect}
              />
            </div>

            {/* Right Column: Recipient & Administrative Form Fields */}
            <div className="lg:col-span-5 xl:col-span-5 space-y-3">
              {/* Full Address Summary Preview */}
              {(newAddr.addressLine || newAddr.ward || newAddr.city || newAddr.fullAddress) && (
                <div className="p-2.5 bg-[#FFF8F5] border border-[#E46E2E]/20 rounded-xl flex items-start gap-2 text-xs text-[#222222]">
                  <span className="material-symbols-outlined text-[17px] text-[#E46E2E] shrink-0 mt-0.5">home_pin</span>
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold block text-[11px] uppercase tracking-wider text-[#71717A]">
                        Xem trước địa chỉ đầy đủ:
                      </span>
                      <span className="text-[10px] text-[#71717A]">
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
                      <span className="text-[10px] font-mono text-[#71717A] block">
                        Tọa độ GPS: {Number(newAddr.latitude).toFixed(6)}, {Number(newAddr.longitude).toFixed(6)}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Address Type Selector - Hidden in shippingOnly / checkout mode */}
              {!isShippingOnly && (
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
                          ? 'border-[#E46E2E] bg-[#FFF8F5] text-[#E46E2E] ring-1 ring-[#E46E2E]'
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
              )}

              {/* Address Label */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Label>
                    Nhãn địa chỉ <span className="text-rose-500">*</span>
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
                      className="text-[11px] text-[#E46E2E] hover:underline font-semibold cursor-pointer truncate max-w-[65%]"
                      title={`Điền nhanh "${suggestedPlaceLabel}" vào nhãn địa chỉ`}
                    >
                      Dùng tên địa điểm: {suggestedPlaceLabel}
                    </button>
                  )}
                </div>
                <Input
                  type="text"
                  placeholder="VD: Nhà riêng (Hà Nội), Văn phòng, hoặc tên tòa nhà..."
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
                    Họ và tên người nhận <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    type="text"
                    value={newAddr.recipientName}
                    onChange={(e) => handleFieldChange('recipientName', e.target.value)}
                    onBlur={() => handleBlur('recipientName')}
                    aria-invalid={Boolean(touched.recipientName && errors.recipientName)}
                    placeholder="Họ và tên đầy đủ"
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

              {/* Vietnam 2-Level Administrative Divisions */}
              <div className="p-2.5 bg-neutral-50 border border-neutral-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#222222] flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px] text-[#E46E2E]">pin_drop</span>
                    <span>1. Chọn Tỉnh / Thành phố &amp; 2. Chọn Phường / Xã (Mô hình 2 cấp)</span>
                  </span>
                </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label htmlFor="checkout-address-province-select" className="text-[11px]">
                        Tỉnh / Thành phố <span className="text-rose-500">*</span>
                      </Label>
                      <Select
                        id="checkout-address-province-select"
                        value={selectedProvinceCode}
                        onChange={handleProvinceChange}
                        options={[
                          { value: '', label: isLoadingProvinces ? 'Đang tải tỉnh/thành...' : '-- Chọn Tỉnh / Thành phố --' },
                          ...provinceSelectOptions,
                        ]}
                        className="h-9 text-xs"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="checkout-address-ward-select" className="text-[11px]">
                        Phường / Xã <span className="text-rose-500">*</span>
                      </Label>
                      <Select
                        id="checkout-address-ward-select"
                        value={newAddr.ward}
                        onChange={(e) => handleFieldChange('ward', e.target.value)}
                        disabled={!selectedProvinceCode || isLoadingWards}
                        options={[
                          {
                            value: '',
                            label: !selectedProvinceCode
                              ? '-- Chọn tỉnh trước --'
                              : isLoadingWards
                              ? 'Đang tải phường/xã...'
                              : '-- Chọn Phường / Xã --',
                          },
                          ...wardSelectOptions,
                        ]}
                        className="h-9 text-xs"
                      />
                      {touched.ward && errors.ward && (
                        <p className="text-xs text-rose-600 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px]">error</span>
                          <span>{errors.ward}</span>
                        </p>
                      )}
                    </div>
                  </div>
                {touched.city && errors.city && (
                  <p className="text-xs text-rose-600 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">error</span>
                    <span>{errors.city}</span>
                  </p>
                )}
              </div>

              {/* Street Address Autocomplete + Separated Address Detail */}
              <AddressAutocompleteField
                id="checkout-address-autocomplete"
                purpose="USER_ADDRESS"
                province={newAddr.city}
                provinceCode={newAddr.provinceCode}
                ward={newAddr.ward}
                wardCode={newAddr.wardCode}
                value={newAddr.addressLine}
                addressDetail={newAddr.addressDetail || ''}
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

              {pinChallenge && (
                <div
                  data-testid="checkout-pin-challenge-panel"
                  className="p-3 rounded-xl border border-amber-300 bg-amber-50/70 space-y-2.5"
                >
                  <div className="flex items-start gap-2 text-xs text-amber-900">
                    <span className="material-symbols-outlined text-[18px] text-[#E46E2E] shrink-0 mt-0.5">
                      where_to_vote
                    </span>
                    <div>
                      <p className="font-semibold">
                        Vui lòng xác nhận hoặc kéo ghim đúng vị trí giao/nhận hàng trên bản đồ
                      </p>
                      <p className="text-[11px] text-amber-800 mt-0.5">
                        Hệ thống giữ nguyên Tỉnh/Phường và tên đường bạn đã nhập; bạn chỉ cần điều chỉnh ghim (tối đa {pinChallenge.maxPinDriftMeters}m) rồi bấm xác nhận bên dưới.
                      </p>
                    </div>
                  </div>
                  <InteractiveAddressMapPicker
                    pinChallengeMode={true}
                    locationProvenance={pinChallenge.provider || 'GOOGLE_PLACES'}
                    anchorCenter={{
                      lat: pinChallenge.suggestedLatitude,
                      lng: pinChallenge.suggestedLongitude,
                    }}
                    maxDriftMeters={pinChallenge.maxPinDriftMeters}
                    latitude={newAddr.latitude ?? pinChallenge.suggestedLatitude}
                    longitude={newAddr.longitude ?? pinChallenge.suggestedLongitude}
                    onGoogleMapStateChange={setPinMapGoogleState}
                    onPinDrag={({ latitude, longitude }) => {
                      setNewAddr((prev) => ({
                        ...prev,
                        latitude,
                        longitude,
                      }));
                    }}
                  />
                </div>
              )}

              {/* Delivery Notes */}
              <div className="space-y-1">
                <Label>Ghi chú giao hàng (Tùy chọn)</Label>
                <Input
                  type="text"
                  value={newAddr.deliveryNotes}
                  onChange={(e) => handleFieldChange('deliveryNotes', e.target.value)}
                  placeholder="VD: Mã cổng, giao trong giờ hành chính..."
                  className="h-9"
                />
              </div>

              {/* Set as Default Address */}
              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-[#222222]">
                  <input
                    type="checkbox"
                    checked={newAddr.isDefault}
                    onChange={(e) => setNewAddr((prev) => ({ ...prev, isDefault: e.target.checked }))}
                    className="rounded border-[#E5E5E0] text-[#E46E2E] focus:ring-[#E46E2E] w-4 h-4 cursor-pointer"
                  />
                  <span>Đặt làm địa chỉ giao hàng mặc định</span>
                </label>
              </div>
            </div>
          </div>

          <DialogFooter className="sticky -bottom-5 sm:-bottom-6 md:-bottom-7 -mx-5 sm:-mx-6 md:-mx-7 px-5 sm:px-6 md:px-7 py-3 bg-white/95 backdrop-blur-sm border-t border-[#E5E5E0] z-30 flex items-center justify-between gap-2.5 shadow-md mt-4">
            {isEditMode && onDeleteAddress ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDeleteThisAddress}
                disabled={isSubmitting}
                className="text-rose-600 border-rose-200 hover:bg-rose-50 hover:border-rose-300 flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">delete</span>
                <span>Xóa địa chỉ</span>
              </Button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClose}
                disabled={isSubmitting}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                variant="default"
                size="sm"
                disabled={isSubmitting || isPinMapUnavailable}
                className="bg-[#E46E2E] hover:bg-[#d05d1f] text-white font-semibold shadow-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmitting
                  ? (isEditMode ? 'Đang lưu thay đổi...' : 'Đang lưu địa chỉ...')
                  : (pinChallenge
                      ? 'Xác nhận vị trí ghim & Lưu'
                      : (isEditMode ? 'Lưu thay đổi' : 'Lưu & Sử dụng địa chỉ này'))}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default CheckoutAddAddressModal;
