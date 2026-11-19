import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { isPickupAddress } from '../../api/user';
import {
  validateShippingAddressForm,
} from '../../utils/profileValidation';
import * as vietnamProvincesApi from '../../api/vietnamProvinces';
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

  // Vietnam Administrative Divisions state (Open API v2)
  const [provinces, setProvinces] = useState(vietnamProvincesApi.FALLBACK_VIETNAM_PROVINCES || []);
  const [selectedProvinceCode, setSelectedProvinceCode] = useState('');
  const [wards, setWards] = useState([]);
  const [isLoadingProvinces, setIsLoadingProvinces] = useState(false);
  const [isLoadingWards, setIsLoadingWards] = useState(false);
  const [isManualLocation, setIsManualLocation] = useState(false);

  const [newAddr, setNewAddr] = useState({
    label: '',
    recipientName: '',
    phone: '',
    addressLine: '',
    ward: '',
    city: '',
    country: 'Việt Nam',
    fullAddress: '',
    deliveryNotes: '',
    latitude: null,
    longitude: null,
    providerPlaceId: null,
    mapProvider: 'GOONG',
    isDefault: false,
  });

  const [suggestedPlaceLabel, setSuggestedPlaceLabel] = useState('');
  const hasManualLabelEditRef = useRef(false);
  const hasManualFullAddressEditRef = useRef(false);

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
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
        const data = await vietnamProvincesApi.fetchProvinces();
        if (isMounted && Array.isArray(data) && data.length > 0) {
          setProvinces(data);
        }
      } catch {
        // Fallback already pre-initialized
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
    setTimeout(() => setToastMessage(null), 3000);
  };

  const matchProvinceFromText = (provinceText) => findMatchingProvince(provinceText, provinces);

  const handleOpenModal = () => {
    setEditingAddressId(null);
    hasManualLabelEditRef.current = false;
    hasManualFullAddressEditRef.current = false;
    setSuggestedPlaceLabel('');
    const isPickup = activeSubTab === 'pickup';
    setAddressType(isPickup ? 'PICKUP' : 'DELIVERY');
    setNewAddr({
      label: '',
      recipientName: isPickup ? (profile?.storeName || profile?.fullName || '') : (profile?.fullName || ''),
      phone: profile?.phone || '',
      addressLine: '',
      ward: '',
      city: '',
      country: 'Việt Nam',
      fullAddress: '',
      deliveryNotes: '',
      latitude: null,
      longitude: null,
      providerPlaceId: null,
      mapProvider: 'GOONG',
      isDefault: addresses.length === 0,
    });
    setSelectedProvinceCode('');
    setWards([]);
    setIsManualLocation(false);
    setErrors({});
    setTouched({});
    setIsModalOpen(true);
  };

  const handleOpenEditModal = async (addr) => {
    setEditingAddressId(addr.id);
    hasManualLabelEditRef.current = false;
    hasManualFullAddressEditRef.current = false;
    setSuggestedPlaceLabel('');
    setAddressType(isPickupAddress(addr) ? 'PICKUP' : 'DELIVERY');

    const cityVal = addr.city || addr.province || '';
    const wardVal = addr.ward || addr.district || '';
    const streetVal = addr.addressLine || addr.streetAddress || addr.street || '';
    const countryVal = addr.country || 'Việt Nam';
    const fullVal =
      (addr.fullAddress || addr.full_address || '').trim() ||
      composeFullAddress({
        addressLine: streetVal,
        ward: wardVal,
        city: cityVal,
        country: countryVal,
      });

    setNewAddr({
      label: addr.label || addr.title || 'Nhà riêng',
      recipientName: addr.recipientName || '',
      phone: addr.phone || addr.phoneNumber || '',
      addressLine: streetVal,
      ward: wardVal,
      city: cityVal,
      country: countryVal,
      fullAddress: fullVal,
      deliveryNotes: addr.deliveryNotes || '',
      latitude: addr.latitude ?? null,
      longitude: addr.longitude ?? null,
      providerPlaceId: addr.providerPlaceId || null,
      mapProvider: addr.mapProvider || 'GOONG',
      isDefault: Boolean(addr.isDefault),
    });

    setErrors({});
    setTouched({});
    setIsModalOpen(true);

    const matchedProv = matchProvinceFromText(cityVal);
    if (matchedProv) {
      setIsManualLocation(false);
      setSelectedProvinceCode(String(matchedProv.code));
      try {
        const wardsList = await vietnamProvincesApi.fetchWardsByProvince(matchedProv.code);
        setWards(wardsList || []);
      } catch {
        setWards([]);
      }
    } else if (cityVal) {
      setIsManualLocation(true);
      setSelectedProvinceCode('');
      setWards([]);
    }
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingAddressId(null);
    setSuggestedPlaceLabel('');
    setSelectedProvinceCode('');
    setWards([]);
    setErrors({});
    setTouched({});
  };

  const handleFieldChange = (field, value) => {
    if (field === 'label') {
      hasManualLabelEditRef.current = Boolean(String(value || '').trim());
    }
    if (field === 'fullAddress') {
      hasManualFullAddressEditRef.current = Boolean(String(value || '').trim());
    } else if (['addressLine', 'ward', 'city', 'country'].includes(field)) {
      hasManualFullAddressEditRef.current = false;
    }

    setNewAddr((prev) => {
      const updated = { ...prev, [field]: value };
      if (['addressLine', 'ward', 'city', 'country'].includes(field)) {
        updated.fullAddress = composeFullAddress(updated);
      }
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

  // Stable refs so memoized InteractiveAddressMapPicker never re-renders unnecessarily
  const locationLookupRef = useRef({ provinces, selectedProvinceCode, wards });
  useEffect(() => {
    locationLookupRef.current = { provinces, selectedProvinceCode, wards };
  }, [provinces, selectedProvinceCode, wards]);

  // Callback when user selects a location on InteractiveAddressMapPicker (Autocomplete, Click, Drag Marker, or GPS)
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
        // ignore ward fetch error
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

    const fullAddress =
      (newAddr.fullAddress || '').trim() || composeFullAddress(newAddr);

    try {
      if (editingAddressId) {
        const updatedItem = {
          id: editingAddressId,
          ...newAddr,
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
        ...newAddr,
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
      showToast(err?.message || 'Không thể lưu địa chỉ giao hàng.', true);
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
                <InteractiveAddressMapPicker
                  latitude={newAddr.latitude}
                  longitude={newAddr.longitude}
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
                          Có thể chỉnh sửa trực tiếp
                        </span>
                      </div>
                      <Input
                        type="text"
                        aria-label="Xem trước địa chỉ đầy đủ"
                        value={
                          newAddr.fullAddress ||
                          composeFullAddress(newAddr)
                        }
                        onChange={(e) => handleFieldChange('fullAddress', e.target.value)}
                        className="h-8 text-xs font-medium bg-surface-container-lowest"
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

                {/* 1 & 2. Chọn Tỉnh/Thành phố rồi chọn Phường/Xã */}
                <div className="p-2.5 bg-surface-container-low/75 border border-line rounded-xl space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-on-surface flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[15px] text-primary">pin_drop</span>
                      <span>1. Chọn Tỉnh / Thành phố &amp; 2. Chọn Phường / Xã</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setIsManualLocation(!isManualLocation);
                        if (isManualLocation && newAddr.city) {
                          const match = matchProvinceFromText(newAddr.city);
                          if (match) {
                            setSelectedProvinceCode(String(match.code));
                            vietnamProvincesApi.fetchWardsByProvince(match.code).then((w) => setWards(w || []));
                          }
                        }
                      }}
                      className="text-[11px] text-primary hover:underline font-semibold cursor-pointer shrink-0"
                    >
                      {isManualLocation ? 'Chọn từ danh sách' : 'Nhập thủ công'}
                    </button>
                  </div>

                  {!isManualLocation ? (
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
                                  ? 'Nhập Phường / Xã thủ công'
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
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {/* Manual City input */}
                      <div className="space-y-1">
                        <Label className="text-[11px]">
                          1. Tỉnh / Thành phố <span className="text-rose-500">*</span>
                        </Label>
                        <Input
                          type="text"
                          placeholder="Nhập Tỉnh / Thành phố"
                          value={newAddr.city}
                          onChange={(e) => handleFieldChange('city', e.target.value)}
                          onBlur={() => handleBlur('city')}
                          aria-invalid={Boolean(touched.city && errors.city)}
                          className="bg-surface-container-lowest h-9 text-xs"
                          required
                        />
                        {touched.city && errors.city && (
                          <p className="text-xs text-rose-600 flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px]">error</span>
                            <span>{errors.city}</span>
                          </p>
                        )}
                      </div>

                      {/* Manual Ward input */}
                      <div className="space-y-1">
                        <Label className="text-[11px]">2. Phường / Xã</Label>
                        <Input
                          type="text"
                          placeholder="Nhập Phường / Xã"
                          value={newAddr.ward}
                          onChange={(e) => handleFieldChange('ward', e.target.value)}
                          className="bg-surface-container-lowest h-9 text-xs"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. Địa chỉ cụ thể */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <Label>
                      3. Địa chỉ cụ thể <span className="text-rose-500">*</span>
                    </Label>
                    <span className="text-[10px] text-secondary font-normal">
                      Có thể chỉnh sửa số nhà, ngõ/ngách trước khi lưu
                    </span>
                  </div>
                  <Input
                    type="text"
                    placeholder="Số nhà, tòa nhà, ngõ/ngách, tên đường..."
                    value={newAddr.addressLine}
                    onChange={(e) => handleFieldChange('addressLine', e.target.value)}
                    onBlur={() => handleBlur('addressLine')}
                    aria-invalid={Boolean(touched.addressLine && errors.addressLine)}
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
                        const val = e.target.value;
                        handleFieldChange('country', val);
                        if (val && val.toLowerCase() !== 'vietnam' && val.toLowerCase() !== 'việt nam') {
                          setIsManualLocation(true);
                        }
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
              <Button type="submit" variant="default" size="sm">
                Lưu địa chỉ
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
