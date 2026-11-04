import { useState, useEffect } from 'react';
import {
  validateShippingAddressForm,
} from '../../utils/profileValidation';
import * as vietnamProvincesApi from '../../api/vietnamProvinces';
import { InteractiveAddressMapPicker } from './InteractiveAddressMapPicker';

export const ProfileAddressesTab = ({
  profile,
  onAddAddress,
  onUpdateAddress,
  onDeleteAddress,
  onSetDefaultAddress,
}) => {
  const [addresses, setAddresses] = useState(profile?.addresses || []);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState(null);
  const [toastMessage, setToastMessage] = useState(null);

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
    country: 'Vietnam',
    deliveryNotes: '',
    latitude: null,
    longitude: null,
    providerPlaceId: null,
    mapProvider: 'GOONG',
    isDefault: false,
  });

  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  useEffect(() => {
    if (Array.isArray(profile?.addresses)) {
      setAddresses(profile.addresses);
    }
  }, [profile?.addresses]);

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

  const matchProvinceFromText = (provinceText) => {
    if (!provinceText || !Array.isArray(provinces)) return null;
    const norm = provinceText.trim().toLowerCase();
    return (
      provinces.find((p) => p.name?.toLowerCase() === norm) ||
      provinces.find(
        (p) =>
          p.name?.toLowerCase().includes(norm) ||
          norm.includes(
            p.name
              ?.toLowerCase()
              .replace(/^thành phố\s+/i, '')
              .replace(/^tỉnh\s+/i, '')
          )
      ) ||
      null
    );
  };

  const handleOpenModal = () => {
    setEditingAddressId(null);
    setNewAddr({
      label: '',
      recipientName: profile?.fullName || '',
      phone: profile?.phone || '',
      addressLine: '',
      ward: '',
      city: '',
      country: 'Vietnam',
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
    const cityVal = addr.city || addr.province || '';
    const wardVal = addr.ward || addr.district || '';
    const streetVal = addr.addressLine || addr.streetAddress || addr.street || '';

    setNewAddr({
      label: addr.label || addr.title || 'Home',
      recipientName: addr.recipientName || '',
      phone: addr.phone || addr.phoneNumber || '',
      addressLine: streetVal,
      ward: wardVal,
      city: cityVal,
      country: addr.country || 'Vietnam',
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
    setSelectedProvinceCode('');
    setWards([]);
    setErrors({});
    setTouched({});
  };

  const handleFieldChange = (field, value) => {
    setNewAddr((prev) => {
      const updated = { ...prev, [field]: value };
      if (touched[field]) {
        const result = validateShippingAddressForm(updated);
        setErrors((prevErrs) => {
          const next = { ...prevErrs };
          if (result.errors[field]) {
            next[field] = result.errors[field];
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
      setNewAddr((prev) => ({ ...prev, city: '', ward: '' }));
      setWards([]);
      return;
    }

    const found = provinces.find((p) => String(p.code) === String(code));
    const cityName = found ? found.name : '';
    setNewAddr((prev) => ({ ...prev, city: cityName, ward: '' }));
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

  // Callback when user selects a location on InteractiveAddressMapPicker (Autocomplete, Click, Drag Marker, or GPS)
  const handleMapLocationSelect = async (locData) => {
    if (!locData) return;

    const matchedProv = matchProvinceFromText(locData.province);
    const resolvedCityName = matchedProv ? matchedProv.name : (locData.province || '');

    setNewAddr((prev) => ({
      ...prev,
      latitude: locData.latitude ?? prev.latitude,
      longitude: locData.longitude ?? prev.longitude,
      providerPlaceId: locData.providerPlaceId ?? prev.providerPlaceId,
      mapProvider: locData.mapProvider || prev.mapProvider || 'GOONG',
      addressLine: locData.streetAddress ? locData.streetAddress : prev.addressLine,
      city: resolvedCityName || prev.city,
      ward: locData.ward ? locData.ward : prev.ward,
    }));

    setErrors((prev) => {
      const next = { ...prev };
      if (locData.streetAddress) delete next.addressLine;
      if (resolvedCityName) delete next.city;
      return next;
    });

    if (matchedProv) {
      setSelectedProvinceCode(String(matchedProv.code));
      setIsLoadingWards(true);
      try {
        const wardsList = await vietnamProvincesApi.fetchWardsByProvince(matchedProv.code);
        const safeWards = wardsList || [];
        setWards(safeWards);
        if (locData.ward) {
          const normWard = locData.ward.trim().toLowerCase();
          const matchedWard = safeWards.find(
            (w) =>
              w.name?.toLowerCase() === normWard ||
              w.name?.toLowerCase().includes(normWard) ||
              normWard.includes(
                w.name
                  ?.toLowerCase()
                  .replace(/^phường\s+/i, '')
                  .replace(/^xã\s+/i, '')
              )
          );
          if (matchedWard) {
            setNewAddr((prev) => ({ ...prev, ward: matchedWard.name }));
          }
        }
      } catch {
        // ignore ward fetch error
      } finally {
        setIsLoadingWards(false);
      }
    }
  };

  const handleSetDefault = async (id) => {
    try {
      if (onSetDefaultAddress) {
        await onSetDefaultAddress(id);
      }
      setAddresses((prev) =>
        prev.map((a) => ({ ...a, isDefault: a.id === id }))
      );
      showToast('Default delivery address updated.');
    } catch {
      showToast('Could not update default address.', true);
    }
  };

  const handleDelete = async (id) => {
    let ok = true;
    if (window.nexusConfirm) {
      ok = await window.nexusConfirm({
        title: 'Remove Delivery Address',
        message: 'Are you sure you want to remove this delivery address?',
        confirmText: 'Remove Address',
        variant: 'danger',
      });
    } else if (typeof window !== 'undefined' && window.confirm) {
      ok = window.confirm('Are you sure you want to remove this delivery address?');
    }
    if (!ok) {
      return;
    }
    try {
      if (onDeleteAddress) {
        await onDeleteAddress(id);
      }
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      showToast('Address removed successfully.');
    } catch {
      showToast('Could not remove address.', true);
    }
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();

    setTouched({
      label: true,
      recipientName: true,
      phone: true,
      addressLine: true,
      city: true,
      country: true,
    });

    const validation = validateShippingAddressForm(newAddr);
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    const fullAddress = [
      newAddr.addressLine,
      newAddr.ward,
      newAddr.city,
      newAddr.country && newAddr.country !== 'Vietnam' ? newAddr.country : null,
    ]
      .filter(Boolean)
      .join(', ');

    try {
      if (editingAddressId) {
        const updatedItem = {
          id: editingAddressId,
          ...newAddr,
          fullAddress,
        };
        let saved = updatedItem;
        if (onUpdateAddress) {
          const res = await onUpdateAddress(editingAddressId, updatedItem);
          if (res?.data) saved = { ...updatedItem, ...res.data };
          else if (res?.id) saved = { ...updatedItem, ...res };
        }
        setAddresses((prev) =>
          prev.map((a) => {
            if (a.id === editingAddressId) return saved;
            return saved.isDefault ? { ...a, isDefault: false } : a;
          })
        );
        handleCloseModal();
        showToast('Shipping address updated successfully.');
        return;
      }

      const draft = {
        id: `addr-${Date.now()}`,
        ...newAddr,
        fullAddress,
      };

      let created = draft;
      if (onAddAddress) {
        const res = await onAddAddress(draft);
        if (res?.data?.id) {
          created = { ...draft, ...res.data };
        } else if (res?.id) {
          created = { ...draft, ...res };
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
      showToast('New shipping address added successfully.');
    } catch {
      showToast('Could not save shipping address.', true);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {toastMessage && (
        <div
          className={`p-3 rounded-md text-xs font-medium flex items-center gap-2 ${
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

      <div className="bg-white border border-slate-200 rounded-lg p-5 md:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-slate-200 gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                Saved Shipping Addresses
              </h2>
              <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 border border-slate-200 text-slate-600 tabular-nums">
                {addresses.length}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Manage delivery addresses, warehouse locations, and GPS coordinates for auction shipments and orders.
            </p>
          </div>

          <button
            type="button"
            onClick={handleOpenModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-primary hover:bg-primary-hover text-white rounded-md transition-colors duration-150 cursor-pointer shadow-xs self-start sm:self-auto focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:outline-none"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            <span>Add New Address</span>
          </button>
        </div>

        {/* Addresses Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-5">
          {addresses.map((addr) => {
            const displayLabel = addr.label || addr.title || 'Home';
            const displayStreet = addr.addressLine || addr.streetAddress || addr.street || '';
            const displayWard = addr.ward || addr.district || '';
            const displayCity = addr.city || addr.province || '';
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
                className={`p-4 rounded-md border flex flex-col justify-between transition-colors duration-150 ${
                  addr.isDefault
                    ? 'border-primary bg-slate-50/70 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                      {displayLabel}
                    </h3>
                    {addr.isDefault && (
                      <span className="px-2 py-0.5 text-[10px] font-medium uppercase rounded bg-primary text-white shrink-0">
                        Default
                      </span>
                    )}
                  </div>

                  <div className="space-y-0.5 text-xs text-slate-600">
                    <div className="font-medium text-slate-800">{addr.recipientName}</div>
                    <div className="font-mono text-slate-500">{addr.phone || addr.phoneNumber}</div>
                    <div className="pt-1 text-slate-600 leading-relaxed">
                      {displayStreet}
                      {displayWard && `, ${displayWard}`}
                      {displayCity && `, ${displayCity}`}
                      {addr.country && ` (${addr.country})`}
                    </div>
                  </div>

                  {hasCoords && (
                    <div className="pt-1 flex items-center gap-1.5 text-[11px] text-slate-500 font-mono">
                      <span className="material-symbols-outlined text-[14px] text-primary">
                        my_location
                      </span>
                      <span>
                        {Number(addr.latitude).toFixed(5)}, {Number(addr.longitude).toFixed(5)}
                      </span>
                    </div>
                  )}

                  {addr.deliveryNotes && (
                    <div className="pt-2 border-t border-slate-200 text-xs text-slate-500 italic">
                      Note: {addr.deliveryNotes}
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-between pt-3 mt-3 border-t border-slate-200 text-xs">
                  {!addr.isDefault ? (
                    <button
                      type="button"
                      onClick={() => handleSetDefault(addr.id)}
                      className="font-medium text-primary hover:text-primary-hover transition-colors duration-150 cursor-pointer"
                    >
                      Set as Default
                    </button>
                  ) : (
                    <span className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                      <span className="material-symbols-outlined text-[14px]">check</span>
                      <span>Primary Address</span>
                    </span>
                  )}

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(addr)}
                      className="text-slate-400 hover:text-primary cursor-pointer p-1 rounded hover:bg-slate-100 transition-colors duration-150"
                      title="Edit Address & Map Location"
                    >
                      <span className="material-symbols-outlined text-[16px]">edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(addr.id)}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer p-1 rounded hover:bg-rose-50 transition-colors duration-150"
                      title="Remove Address"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Add / Edit Address Modal with Interactive Map */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40">
          <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full p-5 sm:p-6 shadow-lg space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                {editingAddressId ? 'Edit Shipping Address' : 'Add New Shipping Address'}
              </h3>
              <button
                type="button"
                onClick={handleCloseModal}
                className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors duration-150 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <form onSubmit={handleAddSubmit} noValidate className="space-y-3.5 text-xs">
              {/* Interactive Map & Smart Autocomplete Section */}
              <InteractiveAddressMapPicker
                latitude={newAddr.latitude}
                longitude={newAddr.longitude}
                onLocationSelect={handleMapLocationSelect}
              />

              {/* Address Label */}
              <div className="space-y-1">
                <label className="block font-medium text-slate-700">
                  Address Label <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Home (Hanoi), Office (District 1)"
                  value={newAddr.label}
                  onChange={(e) => handleFieldChange('label', e.target.value)}
                  onBlur={() => handleBlur('label')}
                  aria-invalid={Boolean(touched.label && errors.label)}
                  className={`w-full bg-white border rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors duration-150 ${
                    touched.label && errors.label
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                      : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
                  }`}
                  required
                />
                {touched.label && errors.label && (
                  <p className="text-xs text-rose-600 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">error</span>
                    <span>{errors.label}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Recipient Name */}
                <div className="space-y-1">
                  <label className="block font-medium text-slate-700">
                    Recipient Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={newAddr.recipientName}
                    onChange={(e) => handleFieldChange('recipientName', e.target.value)}
                    onBlur={() => handleBlur('recipientName')}
                    aria-invalid={Boolean(touched.recipientName && errors.recipientName)}
                    placeholder="Full name"
                    className={`w-full bg-white border rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors duration-150 ${
                      touched.recipientName && errors.recipientName
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                        : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
                    }`}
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
                  <label className="block font-medium text-slate-700">
                    Phone Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={newAddr.phone}
                    onChange={(e) => handleFieldChange('phone', e.target.value)}
                    onBlur={() => handleBlur('phone')}
                    aria-invalid={Boolean(touched.phone && errors.phone)}
                    placeholder="0987654321"
                    className={`w-full bg-white border rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors duration-150 ${
                      touched.phone && errors.phone
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                        : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
                    }`}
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

              {/* 1 & 2. Chọn Tỉnh/Thành phố rồi chọn Phường/Xã (Vietnam Provinces Open API v2) */}
              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-800 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[15px] text-primary">pin_drop</span>
                    <span>1. Chọn Tỉnh / Thành phố & 2. Chọn Phường / Xã</span>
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
                    className="text-[11px] text-primary hover:underline font-normal cursor-pointer"
                  >
                    {isManualLocation ? 'Chọn từ danh sách' : 'Nhập tay (Enter manually)'}
                  </button>
                </div>

                {!isManualLocation ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Step 1: Province / City Select */}
                    <div className="space-y-1">
                      <label htmlFor="city-select" className="block font-medium text-slate-700">
                        1. Tỉnh / Thành phố (City / Province) <span className="text-rose-500">*</span>
                      </label>
                      <select
                        id="city-select"
                        name="city"
                        aria-label="City / Province"
                        value={selectedProvinceCode}
                        onChange={handleProvinceChange}
                        onBlur={() => handleBlur('city')}
                        aria-invalid={Boolean(touched.city && errors.city)}
                        className={`w-full bg-white border rounded-md px-3 py-2 text-sm text-slate-900 focus:outline-none transition-colors duration-150 cursor-pointer ${
                          touched.city && errors.city
                            ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                            : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
                        }`}
                      >
                        <option value="">
                          {isLoadingProvinces ? 'Đang tải danh sách tỉnh/thành...' : '-- Chọn Tỉnh / Thành phố --'}
                        </option>
                        {provinces.map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      {touched.city && errors.city && (
                        <p className="text-xs text-rose-600 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[14px]">error</span>
                          <span>{errors.city}</span>
                        </p>
                      )}
                    </div>

                    {/* Step 2: Ward / Commune Select */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label htmlFor="ward-select" className="block font-medium text-slate-700">
                          2. Phường / Xã (Ward / Commune)
                        </label>
                        {isLoadingWards && (
                          <span className="text-[11px] text-slate-400 flex items-center gap-1">
                            <span className="w-3 h-3 border border-slate-300 border-t-primary rounded-full animate-spin"></span>
                            <span>Đang tải...</span>
                          </span>
                        )}
                      </div>
                      <select
                        id="ward-select"
                        name="ward"
                        aria-label="Phường / Xã (Ward / District)"
                        value={newAddr.ward || ''}
                        onChange={(e) => handleFieldChange('ward', e.target.value)}
                        disabled={!selectedProvinceCode || isLoadingWards}
                        className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150 cursor-pointer"
                      >
                        <option value="">
                          {!selectedProvinceCode
                            ? '-- Chọn Tỉnh / Thành trước --'
                            : isLoadingWards
                              ? 'Đang tải Phường / Xã...'
                              : wards.length === 0
                                ? 'Nhập Phường / Xã thủ công'
                                : '-- Chọn Phường / Xã (Ward / Commune) --'}
                        </option>
                        {newAddr.ward &&
                          !wards.some((w) => w.name === newAddr.ward) && (
                            <option value={newAddr.ward}>{newAddr.ward}</option>
                          )}
                        {wards.map((w) => (
                          <option key={w.code} value={w.name}>
                            {w.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Manual City input */}
                    <div className="space-y-1">
                      <label className="block font-medium text-slate-700">
                        1. Tỉnh / Thành phố (City / Province) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        placeholder="City / Province"
                        value={newAddr.city}
                        onChange={(e) => handleFieldChange('city', e.target.value)}
                        onBlur={() => handleBlur('city')}
                        aria-invalid={Boolean(touched.city && errors.city)}
                        className={`w-full bg-white border rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors duration-150 ${
                          touched.city && errors.city
                            ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                            : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
                        }`}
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
                      <label className="block font-medium text-slate-700">2. Phường / Xã (Ward / District)</label>
                      <input
                        type="text"
                        placeholder="Phường / Xã (Ward / District)"
                        value={newAddr.ward}
                        onChange={(e) => handleFieldChange('ward', e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Địa chỉ cụ thể do người dùng tự nhập hoặc chỉnh sửa lại sau Reverse Geocoding */}
              <div className="pt-2 border-t border-slate-100 space-y-1">
                <div className="flex items-center justify-between">
                  <label className="block font-medium text-slate-700">
                    3. Địa chỉ cụ thể (Street Address) <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] text-slate-500 font-normal">
                    Có thể chỉnh sửa lại số nhà, ngõ/ngách trước khi lưu
                  </span>
                </div>
                <input
                  type="text"
                  placeholder="House / building number, street name..."
                  value={newAddr.addressLine}
                  onChange={(e) => handleFieldChange('addressLine', e.target.value)}
                  onBlur={() => handleBlur('addressLine')}
                  aria-invalid={Boolean(touched.addressLine && errors.addressLine)}
                  className={`w-full bg-white border rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors duration-150 ${
                    touched.addressLine && errors.addressLine
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                      : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
                  }`}
                  required
                />
                {touched.addressLine && errors.addressLine && (
                  <p className="text-xs text-rose-600 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">error</span>
                    <span>{errors.addressLine}</span>
                  </p>
                )}
              </div>

              {/* Address Full Summary / Preview Box */}
              {(newAddr.addressLine || newAddr.ward || newAddr.city) && (
                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md flex items-start gap-2 text-xs text-slate-700">
                  <span className="material-symbols-outlined text-[16px] text-primary shrink-0 mt-0.5">home_pin</span>
                  <div className="space-y-0.5 flex-1">
                    <span className="font-semibold block text-[11px] uppercase tracking-wider text-slate-500">
                      Xem trước địa chỉ đầy đủ:
                    </span>
                    <span className="text-slate-900 font-medium leading-snug block">
                      {[newAddr.addressLine, newAddr.ward, newAddr.city, newAddr.country && newAddr.country !== 'Vietnam' ? newAddr.country : null]
                        .filter(Boolean)
                        .join(', ') || 'Chưa có thông tin'}
                    </span>
                    {newAddr.latitude !== null && newAddr.longitude !== null && (
                      <span className="text-[11px] font-mono text-slate-500 block">
                        Tọa độ GPS: {Number(newAddr.latitude).toFixed(6)}, {Number(newAddr.longitude).toFixed(6)}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Country */}
              <div className="space-y-1">
                <label className="block font-medium text-slate-700">
                  Quốc gia (Country) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Country"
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
                  className={`w-full bg-white border rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition-colors duration-150 ${
                    touched.country && errors.country
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-400'
                      : 'border-slate-200 focus:border-slate-400 focus:ring-1 focus:ring-slate-400'
                  }`}
                  required
                />
                {touched.country && errors.country && (
                  <p className="text-xs text-rose-600 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px]">error</span>
                    <span>{errors.country}</span>
                  </p>
                )}
              </div>

              {/* Delivery Instructions */}
              <div className="space-y-1">
                <label className="block font-medium text-slate-700">Delivery Instructions (Optional)</label>
                <input
                  type="text"
                  placeholder="Gate code, reception drop-off instructions..."
                  value={newAddr.deliveryNotes}
                  onChange={(e) => handleFieldChange('deliveryNotes', e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-md px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:ring-1 focus:ring-slate-400 focus:outline-none transition-colors duration-150"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="setAsDefault"
                  checked={newAddr.isDefault}
                  onChange={(e) => setNewAddr({ ...newAddr, isDefault: e.target.checked })}
                  className="rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
                />
                <label htmlFor="setAsDefault" className="text-slate-700 font-normal cursor-pointer select-none">
                  Set as default shipping address
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-3.5 py-1.5 border border-slate-200 rounded-md text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors duration-150 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-primary hover:bg-primary-hover text-white font-medium text-xs rounded-md shadow-xs transition-colors duration-150 cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 focus-visible:outline-none"
                >
                  Save Address
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
