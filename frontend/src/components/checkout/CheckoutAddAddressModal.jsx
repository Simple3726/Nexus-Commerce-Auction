import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  validateShippingAddressForm,
} from '../../utils/profileValidation';
import * as vietnamProvincesApi from '../../api/vietnamProvinces';
import { InteractiveAddressMapPicker } from '../profile/InteractiveAddressMapPicker';
import { addAddress, updateAddress, isPickupAddress } from '../../api/user';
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
    ward: '',
    city: initialCity,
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
    mapProvider: 'GOONG',
    isDefault: true,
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
  const [provinces, setProvinces] = useState(vietnamProvincesApi.FALLBACK_VIETNAM_PROVINCES || []);
  const [selectedProvinceCode, setSelectedProvinceCode] = useState(() => {
    const initialProvinces = vietnamProvincesApi.FALLBACK_VIETNAM_PROVINCES || [];
    const targetCity = addressToEdit?.city || addressToEdit?.province || defaultCity;
    const matched = targetCity ? findMatchingProvince(targetCity, initialProvinces) : null;
    return matched ? String(matched.code) : '';
  });
  const [wards, setWards] = useState([]);
  const [isLoadingProvinces, setIsLoadingProvinces] = useState(true);
  const [isLoadingWards, setIsLoadingWards] = useState(false);
  const [isManualLocation, setIsManualLocation] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [addressType, setAddressType] = useState(() => (isShippingOnly ? 'DELIVERY' : (isPickupAddress(addressToEdit) ? 'PICKUP' : 'DELIVERY')));

  const [newAddr, setNewAddr] = useState(() => {
    if (addressToEdit) {
      return {
        id: addressToEdit.id,
        label: addressToEdit.tag || addressToEdit.label || 'Nhà riêng',
        recipientName: addressToEdit.fullName || addressToEdit.recipientName || '',
        phone: addressToEdit.phone || addressToEdit.phoneNumber || '',
        addressLine: addressToEdit.street || addressToEdit.addressLine || '',
        ward: addressToEdit.ward || '',
        city: addressToEdit.city || addressToEdit.province || '',
        country: addressToEdit.country || 'Vietnam',
        fullAddress: addressToEdit.fullAddress || composeFullAddress({
          addressLine: addressToEdit.street || addressToEdit.addressLine || '',
          ward: addressToEdit.ward || '',
          city: addressToEdit.city || addressToEdit.province || '',
          country: addressToEdit.country || 'Vietnam',
        }),
        deliveryNotes: addressToEdit.deliveryNotes || '',
        latitude: addressToEdit.latitude || null,
        longitude: addressToEdit.longitude || null,
        providerPlaceId: addressToEdit.providerPlaceId || null,
        mapProvider: addressToEdit.mapProvider || 'GOONG',
        isDefault: Boolean(addressToEdit.isDefault),
      };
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
  const hasManualFullAddressEditRef = useRef(false);

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  const [prevSyncState, setPrevSyncState] = useState({ isOpen, addressToEdit, isShippingOnly });
  if (
    prevSyncState.isOpen !== isOpen ||
    prevSyncState.addressToEdit !== addressToEdit ||
    prevSyncState.isShippingOnly !== isShippingOnly
  ) {
    setPrevSyncState({ isOpen, addressToEdit, isShippingOnly });
    if (isOpen) {
      if (addressToEdit) {
        const editInitial = {
          id: addressToEdit.id,
          label: addressToEdit.tag || addressToEdit.label || 'Nhà riêng',
          recipientName: addressToEdit.fullName || addressToEdit.recipientName || '',
          phone: addressToEdit.phone || addressToEdit.phoneNumber || '',
          addressLine: addressToEdit.street || addressToEdit.addressLine || '',
          ward: addressToEdit.ward || '',
          city: addressToEdit.city || addressToEdit.province || '',
          country: addressToEdit.country || 'Vietnam',
          fullAddress: addressToEdit.fullAddress || composeFullAddress({
            addressLine: addressToEdit.street || addressToEdit.addressLine || '',
            ward: addressToEdit.ward || '',
            city: addressToEdit.city || addressToEdit.province || '',
            country: addressToEdit.country || 'Vietnam',
          }),
          deliveryNotes: addressToEdit.deliveryNotes || '',
          latitude: addressToEdit.latitude || null,
          longitude: addressToEdit.longitude || null,
          providerPlaceId: addressToEdit.providerPlaceId || null,
          mapProvider: addressToEdit.mapProvider || 'GOONG',
          isDefault: Boolean(addressToEdit.isDefault),
        };
        setNewAddr(editInitial);
        setErrors({});
        setTouched({});
        setErrorMessage(null);
        setSuggestedPlaceLabel(editInitial.addressLine || '');
        setIsManualLocation(false);
        const matched = editInitial.city ? findMatchingProvince(editInitial.city, provinces) : null;
        setSelectedProvinceCode(matched ? String(matched.code) : '');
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
        setIsManualLocation(false);
        setAddressType('DELIVERY');
        const matched = nextInitial.city ? findMatchingProvince(nextInitial.city, provinces) : null;
        setSelectedProvinceCode(matched ? String(matched.code) : '');
        if (!matched) {
          setWards([]);
        }
      }
    }
  }

  useEffect(() => {
    if (!isOpen) return undefined;
    hasManualLabelEditRef.current = false;
    hasManualFullAddressEditRef.current = false;

    let active = true;
    const targetCity = addressToEdit?.city || addressToEdit?.province || defaultCity;
    const matched = targetCity ? findMatchingProvince(targetCity, provinces) : null;
    if (matched) {
      vietnamProvincesApi.fetchWardsByProvince(matched.code).then((w) => {
        if (active) {
          setWards(w || []);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [isOpen, addressToEdit, defaultCity, provinces]);

  useEffect(() => {
    let isMounted = true;
    const loadProvinces = async () => {
      try {
        const data = await vietnamProvincesApi.fetchProvinces();
        if (isMounted && Array.isArray(data) && data.length > 0) {
          setProvinces(data);
        }
      } catch {
        // Fallback already pre-initialized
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
    if (field === 'label') {
      hasManualLabelEditRef.current = true;
    }
    if (field === 'fullAddress') {
      hasManualFullAddressEditRef.current = true;
    }

    setNewAddr((prev) => {
      const updated = { ...prev, [field]: value };
      if (!hasManualFullAddressEditRef.current && (field === 'addressLine' || field === 'ward' || field === 'city')) {
        updated.fullAddress = composeFullAddress(updated);
      }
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
    hasManualFullAddressEditRef.current = false;

    if (!code) {
      setNewAddr((prev) => {
        const updated = { ...prev, city: '', ward: '' };
        updated.fullAddress = composeFullAddress(updated);
        return updated;
      });
      setWards([]);
      return;
    }

    const found = provinces.find((p) => String(p.code) === String(code));
    const cityName = found ? found.name : '';
    setNewAddr((prev) => {
      const updated = { ...prev, city: cityName, ward: '' };
      updated.fullAddress = composeFullAddress(updated);
      return updated;
    });
    setErrors((prev) => {
      const next = { ...prev };
      delete next.city;
      return next;
    });

    setIsLoadingWards(true);
    try {
      const wardsList = await vietnamProvincesApi.fetchWardsByProvince(code);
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

    const matchedProv = findMatchingProvince(locData.province, curProvinces);
    const resolvedCityName = matchedProv ? matchedProv.name : (locData.province || '');
    const candidateLabel = (locData.suggestedLabel || locData.placeName || '').trim();

    if (candidateLabel) {
      setSuggestedPlaceLabel(candidateLabel);
    }

    hasManualFullAddressEditRef.current = false;

    setNewAddr((prev) => {
      const shouldAutoFillLabel =
        Boolean(candidateLabel) &&
        (!prev.label?.trim() ||
          (locData.source === 'autocomplete' && !hasManualLabelEditRef.current));

      const nextStreet = locData.streetAddress ? locData.streetAddress : prev.addressLine;
      const nextCity = resolvedCityName || prev.city;
      const nextWard = locData.ward ? locData.ward : prev.ward;
      const nextCountry = prev.country || 'Vietnam';

      const composed = composeFullAddress({
        addressLine: nextStreet,
        ward: nextWard,
        city: nextCity,
        country: nextCountry,
      });

      return {
        ...prev,
        label: shouldAutoFillLabel ? candidateLabel : prev.label,
        latitude: locData.latitude ?? prev.latitude,
        longitude: locData.longitude ?? prev.longitude,
        providerPlaceId: locData.providerPlaceId ?? prev.providerPlaceId,
        mapProvider: locData.mapProvider || prev.mapProvider || 'GOONG',
        addressLine: nextStreet,
        city: nextCity,
        ward: nextWard,
        fullAddress: composed || locData.fullAddress || prev.fullAddress,
      };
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
      setIsManualLocation(false);
      const nextCode = String(matchedProv.code);
      const alreadyLoaded = nextCode === String(curProvCode) && curWards.length > 0;
      if (nextCode !== String(curProvCode)) {
        setSelectedProvinceCode(nextCode);
      }

      try {
        let safeWards = curWards;
        if (!alreadyLoaded) {
          setIsLoadingWards(true);
          const wardsList = await vietnamProvincesApi.fetchWardsByProvince(matchedProv.code);
          safeWards = wardsList || [];
          setWards(safeWards);
        }
        if (locData.ward && safeWards.length > 0) {
          const matchedWard = findMatchingWard(locData.ward, safeWards);
          if (matchedWard) {
            setNewAddr((prev) => {
              const updated = { ...prev, ward: matchedWard.name };
              if (!hasManualFullAddressEditRef.current) {
                updated.fullAddress = composeFullAddress(updated);
              }
              return updated;
            });
          }
        }
      } catch {
        // ignore
      } finally {
        if (!alreadyLoaded) {
          setIsLoadingWards(false);
        }
      }
    } else if (resolvedCityName) {
      setSelectedProvinceCode('');
      setWards([]);
      setIsManualLocation(true);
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

    const fullAddress =
      (newAddr.fullAddress || '').trim() || composeFullAddress(newAddr);

    const resolvedAddressType = isShippingOnly ? 'SHIPPING' : (addressType === 'PICKUP' ? 'PICKUP' : 'SHIPPING');

    const payload = {
      ...newAddr,
      addressType: resolvedAddressType,
      fullAddress,
    };

    setIsSubmitting(true);
    setErrorMessage(null);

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
      onClose();
    } catch (err) {
      console.error('Failed to save shipping address:', err);
      setErrorMessage(err?.message || 'Không thể lưu địa chỉ giao hàng. Vui lòng kiểm tra lại thông tin và thử lại.');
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
                    </div>
                    <Input
                      type="text"
                      aria-label="Xem trước địa chỉ đầy đủ"
                      value={newAddr.fullAddress || composeFullAddress(newAddr)}
                      onChange={(e) => handleFieldChange('fullAddress', e.target.value)}
                      className="h-8 text-xs font-medium bg-white"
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

              {/* Vietnam Administrative Divisions */}
              <div className="p-2.5 bg-neutral-50 border border-neutral-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#222222] flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px] text-[#E46E2E]">pin_drop</span>
                    <span>1. Chọn Tỉnh / Thành phố & 2. Chọn Phường / Xã</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsManualLocation(!isManualLocation);
                    }}
                    className="text-[11px] text-[#E46E2E] hover:underline font-semibold cursor-pointer shrink-0"
                  >
                    {isManualLocation ? 'Dùng danh mục hành chính' : 'Nhập tự do'}
                  </button>
                </div>

                {!isManualLocation ? (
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
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-[11px]">
                        Tỉnh / Thành phố <span className="text-rose-500">*</span>
                      </Label>
                      <Input
                        type="text"
                        placeholder="VD: Thành phố Hồ Chí Minh"
                        value={newAddr.city}
                        onChange={(e) => handleFieldChange('city', e.target.value)}
                        onBlur={() => handleBlur('city')}
                        className="h-9 text-xs"
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Phường / Xã</Label>
                      <Input
                        type="text"
                        placeholder="VD: Phường Bến Thành"
                        value={newAddr.ward}
                        onChange={(e) => handleFieldChange('ward', e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>
                )}
                {touched.city && errors.city && (
                  <p className="text-xs text-rose-600 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">error</span>
                    <span>{errors.city}</span>
                  </p>
                )}
              </div>

              {/* Street Address */}
              <div className="space-y-1">
                <Label>
                  Số nhà, tên đường <span className="text-rose-500">*</span>
                </Label>
                <Input
                  type="text"
                  value={newAddr.addressLine}
                  onChange={(e) => handleFieldChange('addressLine', e.target.value)}
                  onBlur={() => handleBlur('addressLine')}
                  aria-invalid={Boolean(touched.addressLine && errors.addressLine)}
                  placeholder="Số nhà, tòa nhà, tên đường (VD: 123 Đường Lê Lợi)"
                  className="h-9"
                  required
                />
                {touched.addressLine && errors.addressLine && (
                  <p className="text-xs text-rose-600 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">error</span>
                    <span>{errors.addressLine}</span>
                  </p>
                )}
              </div>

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
                disabled={isSubmitting}
                className="bg-[#E46E2E] hover:bg-[#d05d1f] text-white font-semibold shadow-sm cursor-pointer"
              >
                {isSubmitting
                  ? (isEditMode ? 'Đang lưu thay đổi...' : 'Đang lưu địa chỉ...')
                  : (isEditMode ? 'Lưu thay đổi' : 'Lưu & Sử dụng địa chỉ này')}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default CheckoutAddAddressModal;
