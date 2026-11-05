import { useState, useEffect, useMemo, useRef } from 'react';
import { getAddresses, persistAddressesToLocalProfile } from '../../api/user';
import { CheckoutAddAddressModal } from './CheckoutAddAddressModal';
import { CheckoutSelectAddressModal } from './CheckoutSelectAddressModal';
import { VoucherDropdownSelector } from '../cart/VoucherDropdownSelector';
import { getAuthUser } from '../../utils/auth';
import { getAccessToken } from '../../api/client';
import { buildShippingAddressDto, parseDistrictAndCity } from '../../api/commerce';
import { formatVND } from '../../utils/currency';
import {
  getShippingProvinces,
  getShippingWards,
  calculateParcelMetrics,
  CENTRAL_WAREHOUSE,
} from '../../api/shipping';

export const CheckoutStepForm = ({
  items = [],
  onSubmitCheckout,
  selectedAddress,
  setSelectedAddress,
  deliveryMethod,
  setDeliveryMethod,
  paymentMethod,
  setPaymentMethod,
  orderNote,
  setOrderNote,
  isRedirecting = false,
  checkoutSession = null,
  shippingOptions = [],
  shippingQuoteStatus = 'idle',
  shippingQuoteError = '',
  onRefreshShippingOptions,
  onSelectShippingOption,
  onVoucherChange,
  isSubmittingOrder = false,
  checkoutError = '',
}) => {
  const user = getAuthUser();
  const isKhanh =
    user?.email?.toLowerCase().includes('maivankhanh') ||
    user?.name?.toLowerCase().includes('khanh');

  const defaultFullName =
    selectedAddress?.fullName ||
    selectedAddress?.recipientName ||
    (isKhanh ? 'Mai Văn Khánh' : user?.name || '');
  const defaultPhone =
    selectedAddress?.phone ||
    selectedAddress?.phoneNumber ||
    user?.phone ||
    '';
  const defaultStreet =
    selectedAddress?.street ||
    selectedAddress?.addressLine ||
    selectedAddress?.streetAddress ||
    (isKhanh ? '123 Nguyễn Trãi' : '');
  const defaultWard =
    selectedAddress?.ward ||
    (isKhanh ? 'Phường 2' : '');
  const defaultCity =
    selectedAddress?.city ||
    selectedAddress?.province ||
    (isKhanh ? 'TP. Hồ Chí Minh' : '');
  const initialParsed = parseDistrictAndCity(
    defaultCity,
    selectedAddress?.district || (isKhanh ? 'Quận 5' : ''),
    defaultWard
  );

  // Form input states for address (matching backend ShippingAddressDto)
  const [addressForm, setAddressForm] = useState({
    fullName: defaultFullName,
    phone: defaultPhone,
    street: defaultStreet,
    ward: defaultWard,
    district: initialParsed.district,
    city: defaultCity,
    country: selectedAddress?.country || 'Vietnam',
    orderNote: orderNote || '',
  });

  const parcelMetrics = useMemo(() => calculateParcelMetrics(items), [items]);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSelectModalOpen, setIsSelectModalOpen] = useState(false);

  const [provincesList, setProvincesList] = useState([]);
  const [wardsList, setWardsList] = useState([]);
  const [isLoadingWards, setIsLoadingWards] = useState(false);

  const selectedProvinceId = useMemo(() => {
    if (!addressForm.city || !Array.isArray(provincesList) || provincesList.length === 0) return null;
    const currentCity = addressForm.city.toLowerCase().trim();
    const matched = provincesList.find(
      (p) =>
        currentCity.includes(p.name.toLowerCase()) ||
        p.name.toLowerCase().includes(currentCity)
    );
    return matched ? matched.id : null;
  }, [addressForm.city, provincesList]);

  const activeWardsList = useMemo(
    () => (selectedProvinceId ? wardsList : []),
    [selectedProvinceId, wardsList]
  );

  // Fetch 2-level provinces from fulfillment-service (GHN proxy)
  useEffect(() => {
    let active = true;
    getShippingProvinces().then((list) => {
      if (!active || !Array.isArray(list)) return;
      setProvincesList(list);
    });

    return () => {
      active = false;
    };
  }, []);

  // Fetch wards when selected province changes
  useEffect(() => {
    if (!selectedProvinceId) return;
    let active = true;

    Promise.resolve().then(() => {
      if (active) setIsLoadingWards(true);
    });
    getShippingWards(selectedProvinceId).then((wards) => {
      if (!active) return;
      setWardsList(wards || []);
      setIsLoadingWards(false);
    });

    return () => {
      active = false;
    };
  }, [selectedProvinceId]);

  const handleProvinceChange = (e) => {
    const provName = e.target.value;
    const next = {
      ...addressForm,
      city: provName,
      ward: '',
    };
    setAddressForm(next);
  };

  const handleWardChange = (e) => {
    const wardName = e.target.value;
    const next = {
      ...addressForm,
      ward: wardName,
    };
    setAddressForm(next);
    if (onRefreshShippingOptions && checkoutSession?.checkoutId && next.city && wardName) {
      onRefreshShippingOptions(next, parcelMetrics);
    }
  };

  const fallbackAddressesList = useMemo(() => {
    if (isKhanh) {
      return [
        {
          id: 'addr-khanh-home',
          tag: 'Home (Mai Văn Khánh)',
          fullName: 'Mai Văn Khánh',
          phone: defaultPhone || '0901234567',
          street: '123 Nguyễn Trãi',
          ward: 'Phường 2',
          district: 'Quận 5',
          city: 'TP. Hồ Chí Minh',
          country: 'Vietnam',
          isDefault: true,
        },
      ];
    }
    if (typeof window !== 'undefined') {
      try {
        const sess = window.sessionStorage?.getItem('nexus_user_profile');
        const raw = sess || window.localStorage?.getItem('nexus_user_profile');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed.addresses) && parsed.addresses.length > 0) {
            return parsed.addresses.map((addr) => {
              const parsedDC = parseDistrictAndCity(addr.city || addr.province, addr.district, addr.ward);
              return {
                id: addr.id,
                tag: addr.label || 'Saved Address',
                fullName: addr.recipientName || '',
                phone: addr.phone || '',
                street: addr.addressLine || addr.streetAddress || '',
                ward: addr.ward || '',
                district: addr.district || parsedDC.district,
                city: parsedDC.city || addr.city || addr.province || '',
                country: addr.country || 'Vietnam',
                isDefault: Boolean(addr.isDefault),
              };
            });
          }
        }
      } catch {
        // ignore
      }
    }
    return [];
  }, [isKhanh, defaultPhone]);

  const [savedAddressesList, setSavedAddressesList] = useState(fallbackAddressesList);

  // Sync address form when selectedAddress prop updates from parent or selection
  const [prevSelectedAddress, setPrevSelectedAddress] = useState(selectedAddress);
  if (selectedAddress !== prevSelectedAddress) {
    setPrevSelectedAddress(selectedAddress);
    if (selectedAddress) {
      const parsed = parseDistrictAndCity(
        selectedAddress.city || selectedAddress.province,
        selectedAddress.district
      );
      setAddressForm((prev) => ({
        ...prev,
        fullName: selectedAddress.fullName || selectedAddress.recipientName || prev.fullName || '',
        phone: selectedAddress.phone || selectedAddress.phoneNumber || prev.phone || '',
        street: selectedAddress.street || selectedAddress.addressLine || selectedAddress.streetAddress || '',
        ward: selectedAddress.ward || '',
        district: selectedAddress.district || parsed.district,
        city: selectedAddress.city || selectedAddress.province || parsed.city || '',
        country: selectedAddress.country || 'Vietnam',
      }));
    }
  }

  // Handle Saved Address Selection
  const handleSelectAddress = (addr) => {
    if (!addr) return;
    const parsed = parseDistrictAndCity(addr.city, addr.district);
    setSelectedAddress(addr);
    const nextAddress = {
      fullName: addr.fullName || addr.recipientName || '',
      phone: addr.phone || addr.phoneNumber || '',
      street: addr.street || addr.addressLine || '',
      ward: addr.ward || '',
      district: addr.district || parsed.district,
      city: addr.city || addr.province || '',
      country: addr.country || 'Vietnam',
      orderNote: addressForm.orderNote,
    };
    setAddressForm(nextAddress);

    if (onRefreshShippingOptions) {
      onRefreshShippingOptions(nextAddress, parcelMetrics);
    }
  };

  const handleAddressAdded = (createdAddr) => {
    setSavedAddressesList((prev) => {
      const next = createdAddr.isDefault
        ? [createdAddr, ...prev.map((a) => ({ ...a, isDefault: false }))]
        : [createdAddr, ...prev];
      persistAddressesToLocalProfile(next, createdAddr.isDefault ? createdAddr.fullAddress : null);
      return next;
    });
    handleSelectAddress(createdAddr);
  };

  const onRefreshShippingRef = useRef(onRefreshShippingOptions);
  useEffect(() => {
    onRefreshShippingRef.current = onRefreshShippingOptions;
  }, [onRefreshShippingOptions]);

  // Load real saved addresses from User Service (GET /api/v1/users/addresses) when authenticated
  useEffect(() => {
    let active = true;
    if (!getAccessToken() && !getAuthUser()) return () => { active = false; };

    getAddresses()
      .then((remoteList) => {
        if (!active || !Array.isArray(remoteList) || remoteList.length === 0) return;
        const mapped = remoteList.map((addr) => {
          const parsed = parseDistrictAndCity(addr.city || addr.province, addr.district, addr.ward);
          return {
            id: addr.id,
            tag: addr.label || 'Saved Address',
            fullName: addr.recipientName || user?.name || '',
            phone: addr.phone || addr.phoneNumber || user?.phone || '',
            street: addr.addressLine || addr.streetAddress || '',
            ward: addr.ward || '',
            district: addr.district || parsed.district,
            city: parsed.city || addr.city || addr.province || '',
            country: addr.country || 'Vietnam',
            isDefault: Boolean(addr.isDefault),
          };
        });
        setSavedAddressesList(mapped);
        const primary = mapped.find((a) => a.isDefault) || mapped[0];
        if (primary && (!selectedAddress || !selectedAddress.street)) {
          const parsed = parseDistrictAndCity(primary.city, primary.district, primary.ward);
          setSelectedAddress(primary);
          const nextAddress = {
            fullName: primary.fullName || primary.recipientName || '',
            phone: primary.phone || primary.phoneNumber || '',
            street: primary.street || primary.addressLine || '',
            ward: primary.ward || '',
            district: primary.district || parsed.district,
            city: primary.city || primary.province || '',
            country: primary.country || 'Vietnam',
          };
          setAddressForm((prev) => ({
            ...prev,
            ...nextAddress,
          }));
          if (onRefreshShippingRef.current) {
            onRefreshShippingRef.current(nextAddress);
          }
        }
      })
      .catch(() => {
        // Keep fallback saved addresses on error
      });

    return () => {
      active = false;
    };
  }, [user?.name, user?.phone, setSelectedAddress, selectedAddress]);

  // Voucher state
  const [appliedVoucher, setAppliedVoucher] = useState(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = sessionStorage.getItem('nexus_applied_voucher');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });


  // Active delivery options: use real carrier quotes from commerce-service when available (GHN 2-level)
  const availableDeliveryOptions = useMemo(() => {
    if (Array.isArray(shippingOptions) && shippingOptions.length > 0) {
      return shippingOptions;
    }
    return [];
  }, [shippingOptions]);

  // Calculations (prefer server checkout session totals when confirmed, fallback to client calculation)
  const localSubtotal = useMemo(() => {
    return items.reduce((acc, item) => acc + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0);
  }, [items]);

  const subtotal =
    checkoutSession && Number(checkoutSession.subtotal) > 0
      ? Number(checkoutSession.subtotal)
      : localSubtotal;

  const activeDelivery =
    availableDeliveryOptions.find((d) => d.id === deliveryMethod || d.quoteId === deliveryMethod) ||
    availableDeliveryOptions[0] ||
    null;

  const shippingFee =
    checkoutSession?.status === 'CONFIRMED' && checkoutSession?.shippingFee != null
      ? Number(checkoutSession.shippingFee)
      : Number(activeDelivery?.price ?? 0);

  const localDiscountAmount = useMemo(() => {
    if (!appliedVoucher) return 0;
    if (appliedVoucher.type === 'percentage') {
      const raw = subtotal * (appliedVoucher.rate || 0);
      return appliedVoucher.maxDiscount ? Math.min(raw, appliedVoucher.maxDiscount, subtotal) : Math.min(raw, subtotal);
    }
    return Math.min(appliedVoucher.discount ?? appliedVoucher.amount ?? 0, subtotal);
  }, [appliedVoucher, subtotal]);

  const discountAmount =
    checkoutSession?.status === 'CONFIRMED' && Number(checkoutSession?.discountAmount) > 0
      ? Number(checkoutSession.discountAmount)
      : localDiscountAmount;

  const totalAmount = useMemo(() => {
    if (
      checkoutSession?.status === 'CONFIRMED' &&
      Number(checkoutSession?.totalAmount) > 0 &&
      !appliedVoucher
    ) {
      return Number(checkoutSession.totalAmount);
    }
    return Math.max(0, subtotal + shippingFee - discountAmount);
  }, [checkoutSession, subtotal, shippingFee, discountAmount, appliedVoucher]);

  const handleApplyVoucher = (voucher) => {
    setAppliedVoucher(voucher);
    if (onVoucherChange) {
      onVoucherChange(voucher, addressForm, activeDelivery);
    }
  };

  const handleRemoveVoucher = () => {
    setAppliedVoucher(null);
    try {
      sessionStorage.removeItem('nexus_applied_voucher');
    } catch {
      // ignore
    }
    if (onVoucherChange) {
      onVoucherChange(null, addressForm, activeDelivery);
    }
  };

  const handleDeliveryOptionChange = (opt) => {
    setDeliveryMethod(opt.id);
    if (onSelectShippingOption) {
      onSelectShippingOption(opt, addressForm, appliedVoucher);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const shippingAddressDto = buildShippingAddressDto(addressForm);
    onSubmitCheckout({
      shippingDetails: {
        ...addressForm,
        ...shippingAddressDto,
        deliveryMethod: activeDelivery,
      },
      shippingAddressDto,
      selectedShippingOption: activeDelivery,
      couponCode: appliedVoucher?.code || null,
      paymentMethod,
      cardDetails: null,
      pricing: {
        subtotal,
        shippingFee,
        discountAmount,
        totalAmount,
      },
      orderItems: items,
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 font-sans">
      {checkoutError && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-amber-600">info</span>
            <span>{checkoutError}</span>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: 7 Cols - Shipping, Delivery & Payment Details */}
        <div className="lg:col-span-7 space-y-6">
          {/* Card 1: Shipping Information */}
          <section className="bg-white rounded-2xl border border-[#E5E5E0] p-6 shadow-xs">
            <div className="flex items-center justify-between gap-3 mb-5 pb-3 border-b border-[#E5E5E0]">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center border border-[#E46E2E]/20">
                  <span className="material-symbols-outlined text-[20px]">location_on</span>
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#222222]">Shipping Information</h2>
                  <p className="text-xs text-[#71717A]">Select a saved destination or specify custom consignee details.</p>
                </div>
              </div>
              {checkoutSession?.checkoutId && (
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Session #{String(checkoutSession.checkoutId).slice(0, 8)}
                </span>
              )}
            </div>

            {/* Single Central Warehouse & Parcel Estimation Banner */}
            <div className="mb-5 p-3.5 bg-[#F9F9F8] rounded-xl border border-[#E5E5E0] flex items-start gap-3">
              <span className="w-8 h-8 rounded-lg bg-orange-50 text-[#E46E2E] flex items-center justify-center shrink-0 mt-0.5 border border-orange-200/50">
                <span className="material-symbols-outlined text-[18px]">warehouse</span>
              </span>
              <div className="text-xs">
                <div className="font-bold text-[#222222] flex items-center gap-2">
                  <span>{CENTRAL_WAREHOUSE.name}</span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Kho gửi duy nhất
                  </span>
                </div>
                <p className="text-[#71717A] mt-0.5">
                  Địa chỉ kho: <strong>{CENTRAL_WAREHOUSE.fullDisplay}</strong>
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[#71717A]">
                  <span className="inline-flex items-center gap-1 font-medium text-neutral-800 bg-white px-2 py-0.5 rounded border border-neutral-200">
                    <span className="material-symbols-outlined text-[13px] text-[#E46E2E]">scale</span>
                    {parcelMetrics.weightKgText}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-neutral-800 bg-white px-2 py-0.5 rounded border border-neutral-200">
                    <span className="material-symbols-outlined text-[13px] text-[#E46E2E]">inventory_2</span>
                    {parcelMetrics.dimensionsText}
                  </span>
                  <span className="text-neutral-500">
                    • Cước GHN tính tự động theo khoảng cách & cân nặng thực tế (địa chỉ 2 cấp)
                  </span>
                </div>
              </div>
            </div>

            {/* Saved Addresses Section & Popup Trigger */}
            <div className="mb-5">
              <div className="flex items-center justify-between mb-2.5">
                <button
                  type="button"
                  onClick={() => setIsSelectModalOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#71717A] uppercase tracking-wider hover:text-[#E46E2E] transition-colors cursor-pointer group"
                  title="Nhấp để mở danh sách địa chỉ đã lưu"
                >
                  <span className="material-symbols-outlined text-[17px] text-[#E46E2E]">
                    bookmark
                  </span>
                  <span>Saved Addresses ({savedAddressesList.length})</span>
                  <span className="material-symbols-outlined text-[16px] text-neutral-400 group-hover:text-[#E46E2E] transition-colors">
                    open_in_new
                  </span>
                </button>

                <div className="flex items-center gap-2">
                  {savedAddressesList.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setIsSelectModalOpen(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 hover:border-neutral-400 transition-colors cursor-pointer shadow-2xs"
                    >
                      <span className="material-symbols-outlined text-[15px]">list</span>
                      <span>Chọn từ danh sách</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#FFF8F5] text-[#E46E2E] hover:bg-[#FFEFE7] border border-[#E46E2E]/30 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]">add</span>
                    <span>Add New Address</span>
                  </button>
                </div>
              </div>

              {/* Outside Active Delivery Address Banner */}
              {selectedAddress ? (
                <div className="p-4 rounded-xl border border-[#E46E2E] bg-[#FFF8F5] relative transition-all shadow-2xs">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#222222]">
                          {selectedAddress.tag || selectedAddress.label || 'Home'}
                        </span>
                        {selectedAddress.isDefault && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600 border border-neutral-200">
                            Default
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          <span className="material-symbols-outlined text-[13px]">check_circle</span>
                          <span>Địa chỉ giao hàng đã chọn</span>
                        </span>
                      </div>
                      <p className="text-xs font-medium text-[#222222]">
                        {selectedAddress.fullName || selectedAddress.recipientName} • {selectedAddress.phone || selectedAddress.phoneNumber}
                      </p>
                      <p className="text-xs text-[#71717A] mt-0.5 leading-relaxed">
                        {selectedAddress.fullAddress || `${selectedAddress.street || selectedAddress.addressLine}, ${selectedAddress.city || selectedAddress.province}`}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsSelectModalOpen(true)}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#E46E2E]/40 text-[#E46E2E] bg-white hover:bg-[#FFF8F5] transition-colors shrink-0 cursor-pointer shadow-2xs flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-[15px]">sync_alt</span>
                      <span>Thay đổi</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-5 rounded-xl border border-dashed border-[#E5E5E0] bg-[#FAFAF8] text-center space-y-2">
                  <span className="material-symbols-outlined text-neutral-400 text-3xl">location_off</span>
                  <p className="text-xs text-neutral-600 font-medium">Chưa chọn địa chỉ giao hàng.</p>
                  <div className="flex items-center justify-center gap-2">
                    {savedAddressesList.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setIsSelectModalOpen(true)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[15px]">list</span>
                        <span>Chọn địa chỉ đã lưu</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsAddModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#E46E2E] text-white hover:bg-[#d05d1f] transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">add</span>
                      <span>Add New Address</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Address Form Fields (matching Commerce Service ShippingAddressDto) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                  Full Name <span className="text-[#E46E2E]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={addressForm.fullName}
                  onChange={(e) => setAddressForm({ ...addressForm, fullName: e.target.value })}
                  placeholder="Họ và tên người nhận"
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                  Phone Number <span className="text-[#E46E2E]">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={addressForm.phone}
                  onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })}
                  placeholder="0901234567"
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                  Street Address & Residence <span className="text-[#E46E2E]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={addressForm.street}
                  onChange={(e) => setAddressForm({ ...addressForm, street: e.target.value })}
                  placeholder="Số nhà, tên đường, khu vực"
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                  Tỉnh / Thành phố <span className="text-[#E46E2E]">*</span>
                </label>
                <select
                  value={addressForm.city}
                  onChange={handleProvinceChange}
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all cursor-pointer"
                >
                  <option value="">-- Chọn Tỉnh / Thành phố --</option>
                  {addressForm.city && !provincesList.some((p) => p.name === addressForm.city) && (
                    <option value={addressForm.city}>{addressForm.city}</option>
                  )}
                  {provincesList.map((prov) => (
                    <option key={prov.id} value={prov.name}>
                      {prov.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#71717A] mb-1.5 flex items-center justify-between">
                  <span>Phường / Xã <span className="text-[#E46E2E]">*</span></span>
                  {isLoadingWards && <span className="text-[10px] text-neutral-400 font-normal">Đang tải...</span>}
                </label>
                <select
                  disabled={!selectedProvinceId && !addressForm.ward}
                  value={addressForm.ward || ''}
                  onChange={handleWardChange}
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all cursor-pointer disabled:bg-neutral-100 disabled:text-neutral-400"
                >
                  <option value="">
                    {!selectedProvinceId && !addressForm.ward ? '-- Vui lòng chọn Tỉnh/Thành trước --' : '-- Chọn Phường / Xã --'}
                  </option>
                  {addressForm.ward && !activeWardsList.some((w) => w.name === addressForm.ward) && (
                    <option value={addressForm.ward}>{addressForm.ward}</option>
                  )}
                  {activeWardsList.map((w) => (
                    <option key={w.id} value={w.name}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                  Order Note / Courier Instructions
                </label>
                <textarea
                  rows={2}
                  value={addressForm.orderNote}
                  onChange={(e) => {
                    setAddressForm({ ...addressForm, orderNote: e.target.value });
                    setOrderNote(e.target.value);
                  }}
                  placeholder="e.g. Call 15 mins before arrival, delicate artwork package..."
                  className="w-full p-3 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all placeholder:text-neutral-400"
                />
              </div>
            </div>
          </section>

          {/* Card 2: Delivery Method */}
          <section className="bg-white rounded-2xl border border-[#E5E5E0] p-6 shadow-xs">
            <div className="flex items-center justify-between gap-3 mb-5 pb-3 border-b border-[#E5E5E0]">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center border border-[#E46E2E]/20">
                  <span className="material-symbols-outlined text-[20px]">local_shipping</span>
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#222222]">Delivery Method</h2>
                  <p className="text-xs text-[#71717A]">
                    Vận chuyển hỏa tốc &amp; an toàn qua Giao Hàng Nhanh (GHN) từ Kho Trung Tâm
                  </p>
                </div>
              </div>

              {checkoutSession?.checkoutId && onRefreshShippingOptions && (
                <button
                  type="button"
                  onClick={() => onRefreshShippingOptions(addressForm, parcelMetrics)}
                  disabled={shippingQuoteStatus === 'loading'}
                  className="text-xs font-semibold text-[#E46E2E] hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <span className={`material-symbols-outlined text-[16px] ${shippingQuoteStatus === 'loading' ? 'animate-spin' : ''}`}>
                    {shippingQuoteStatus === 'loading' ? 'progress_activity' : 'refresh'}
                  </span>
                  <span>{shippingQuoteStatus === 'loading' ? 'Đang tính cước...' : 'Cập nhật cước'}</span>
                </button>
              )}
            </div>

            {shippingQuoteStatus === 'fulfillment_pending' && (
              <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-800 flex items-start gap-2">
                <span className="material-symbols-outlined text-[16px] text-amber-600 mt-0.5">schedule</span>
                <div>
                  <p className="font-semibold">Đang chờ API tính phí vận chuyển từ Fulfillment Service</p>
                  <p className="text-[11px] text-amber-700 mt-0.5">
                    {shippingQuoteError ||
                      'Chưa nhận được cước từ GHN. Vui lòng kiểm tra lại địa chỉ giao hàng hoặc ấn Cập nhật cước.'}
                  </p>
                </div>
              </div>
            )}

            {shippingQuoteStatus === 'loading' ? (
              <div className="p-6 rounded-xl border border-dashed border-[#E46E2E]/40 bg-[#FFF8F5]/60 flex items-center justify-center gap-3 text-sm text-[#E46E2E] font-medium">
                <span className="material-symbols-outlined text-[22px] animate-spin">progress_activity</span>
                <span>Đang tính cước vận chuyển từ Giao Hàng Nhanh (GHN)...</span>
              </div>
            ) : availableDeliveryOptions.length > 0 ? (
              <div className="space-y-3">
                {availableDeliveryOptions.map((opt) => {
                  const isSelected = deliveryMethod === opt.id || deliveryMethod === opt.quoteId;
                  return (
                    <label
                      key={opt.quoteId || opt.id}
                      className={`flex items-start justify-between p-4 rounded-xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                          : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        <input
                          type="radio"
                          name="deliveryMethod"
                          value={opt.id}
                          checked={isSelected}
                          onChange={() => handleDeliveryOptionChange(opt)}
                          className="mt-1 h-4 w-4 text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E]"
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[#222222]">{opt.name}</span>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {opt.estimate}
                            </span>
                          </div>
                          <p className="text-xs text-[#71717A] mt-1">{opt.description}</p>
                          <p className="text-[11px] text-[#71717A] mt-1 font-medium">Carrier: {opt.carrier || 'GHN'}</p>
                        </div>
                      </div>
                      <span className="text-sm font-bold text-[#222222] whitespace-nowrap ml-4">
                        {formatVND(opt.price)}
                      </span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <div className="p-5 rounded-xl border border-dashed border-neutral-300 bg-neutral-50/70 text-center">
                <span className="material-symbols-outlined text-[28px] text-neutral-400 mb-1.5 block mx-auto">
                  pin_drop
                </span>
                <p className="text-sm font-semibold text-neutral-700">
                  Chưa có biểu phí vận chuyển
                </p>
                <p className="text-xs text-neutral-500 mt-1 max-w-md mx-auto">
                  Vui lòng chọn địa chỉ giao hàng (Tỉnh/Thành, Phường/Xã) để nhận cước phí chính xác từ Giao Hàng Nhanh (GHN).
                </p>
              </div>
            )}
          </section>

          {/* Card 3: Payment Method */}
          <section className="bg-white rounded-2xl border border-[#E5E5E0] p-6 shadow-xs">
            <div className="flex items-center gap-3 mb-5 pb-3 border-b border-[#E5E5E0]">
              <span className="w-8 h-8 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center border border-[#E46E2E]/20">
                <span className="material-symbols-outlined text-[20px]">account_balance_wallet</span>
              </span>
              <div>
                <h2 className="text-base font-bold text-[#222222]">Payment Method</h2>
                <p className="text-xs text-[#71717A]">Select VNPAY online payment gateway or cash on delivery.</p>
              </div>
            </div>

            <div className="space-y-3.5">
              {/* Option 1: VNPAY Gateway (Default & Recommended) */}
              <div
                onClick={() => setPaymentMethod('VNPAY')}
                className={`p-4 rounded-xl border transition-all cursor-pointer ${
                  paymentMethod === 'VNPAY'
                    ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                    : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3.5">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="VNPAY"
                      checked={paymentMethod === 'VNPAY'}
                      onChange={() => setPaymentMethod('VNPAY')}
                      className="mt-1 h-4 w-4 text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E]"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#222222]">
                          Cổng thanh toán VNPAY (ATM / QR Code / Visa / Napas)
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E46E2E] text-white tracking-wide uppercase">
                          Recommended
                        </span>
                      </div>
                      <p className="text-xs text-[#71717A] mt-1">
                        Chuyển hướng an toàn tới Cổng thanh toán VNPAY Sandbox. Quét mã VietQR hoặc thanh toán thẻ ngân hàng.
                      </p>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-blue-600 text-[24px]">
                    credit_card
                  </span>
                </div>
              </div>

              {/* Option 2: OTP_PAY */}
              <div
                onClick={() => setPaymentMethod('OTP_PAY')}
                className={`p-4 rounded-xl border transition-all cursor-pointer ${
                  paymentMethod === 'OTP_PAY' || paymentMethod === 'QR_PAY'
                    ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                    : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3.5">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="OTP_PAY"
                      checked={paymentMethod === 'OTP_PAY' || paymentMethod === 'QR_PAY'}
                      onChange={() => setPaymentMethod('OTP_PAY')}
                      className="mt-1 h-4 w-4 text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E]"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#222222]">
                          OTP Payment via Verified Card
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 tracking-wide uppercase">
                          Simulated
                        </span>
                      </div>
                      <p className="text-xs text-[#71717A] mt-1">
                        Authenticate payment instantly using 6-digit OTP code sent to your registered consignee phone.
                      </p>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-emerald-600 text-[24px]">
                    phonelink_lock
                  </span>
                </div>
              </div>

              {/* Option 3: COD */}
              <div
                onClick={() => setPaymentMethod('COD')}
                className={`p-4 rounded-xl border transition-all cursor-pointer ${
                  paymentMethod === 'COD'
                    ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                    : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3.5">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="COD"
                      checked={paymentMethod === 'COD'}
                      onChange={() => setPaymentMethod('COD')}
                      className="mt-1 h-4 w-4 text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E]"
                    />
                    <div>
                      <span className="text-sm font-bold text-[#222222]">Cash on Delivery (COD)</span>
                      <p className="text-xs text-[#71717A] mt-0.5">Pay in cash directly upon insured physical inspection.</p>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[#71717A] text-[24px]">
                    payments
                  </span>
                </div>
              </div>
            </div>

            {/* Payment Button directly under Payment Method */}
            <div className="pt-4 border-t border-[#E5E5E0] mt-4">
              <button
                type="submit"
                disabled={isRedirecting || isSubmittingOrder}
                className="w-full h-12 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] disabled:opacity-75 disabled:cursor-wait text-white font-bold text-sm tracking-wide flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-[0.99] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-2"
              >
                {isRedirecting ? (
                  <>
                    <span className="material-symbols-outlined text-[20px] animate-spin">progress_activity</span>
                    <span>Đang chuyển hướng tới VNPAY Sandbox...</span>
                  </>
                ) : paymentMethod === 'OTP_PAY' || paymentMethod === 'QR_PAY' ? (
                  <>
                    <span className="material-symbols-outlined text-[20px]">lock</span>
                    <span>{isSubmittingOrder ? 'Processing...' : `Payment • ${formatVND(totalAmount)}`}</span>
                  </>
                ) : paymentMethod === 'VNPAY' ? (
                  <>
                    <span className="material-symbols-outlined text-[20px]">open_in_new</span>
                    <span>Pay with VNPAY • {formatVND(totalAmount)}</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[20px]">check_circle</span>
                    <span>{isSubmittingOrder ? 'Placing Order...' : `Place Order • ${formatVND(totalAmount)}`}</span>
                  </>
                )}
              </button>
              <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-[#71717A]">
                <span className="material-symbols-outlined text-[14px] text-emerald-600">verified_user</span>
                <span>Funds held safely in NEXUS Escrow until delivery approval.</span>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: 5 Cols - Sticky Order Summary Card */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
          <div className="bg-white rounded-2xl border border-[#E5E5E0] p-6 shadow-xs">
            <div className="flex items-center justify-between pb-4 border-b border-[#E5E5E0]">
              <h2 className="text-base font-bold text-[#222222]">Order Summary</h2>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#FAF9F5] border border-[#E5E5E0] text-[#71717A]">
                {items.length} {items.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {/* Item List Compact Preview */}
            <div className="divide-y divide-[#E5E5E0] max-h-56 overflow-y-auto pr-1 my-3">
              {items.map((item) => (
                <div key={item.cartItemId || item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={item.thumbnail || item.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80'}
                      alt={item.name}
                      className="w-12 h-12 rounded-xl object-cover bg-[#FAF9F5] border border-[#E5E5E0] shrink-0"
                      onError={(e) => {
                        const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';
                        if (e.target.src !== placeholder) {
                          e.target.src = placeholder;
                        }
                      }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#222222] truncate">{item.name}</p>
                      {(item.variantDescription || item.variant) && (
                        <p className="text-[11px] text-[#71717A] truncate font-medium">
                          {item.variantDescription || item.variant}
                        </p>
                      )}
                      <p className="text-[11px] text-[#71717A]">
                        Qty: {item.quantity} • {formatVND(Number(item.price) || 0)}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[#222222] whitespace-nowrap">
                    {formatVND((Number(item.price) || 0) * (Number(item.quantity) || 1))}
                  </span>
                </div>
              ))}
            </div>

            {/* Voucher Promo Code Dropdown Selector */}
            <div className="pt-3 border-t border-[#E5E5E0]">
              <VoucherDropdownSelector
                subtotal={subtotal}
                appliedVoucher={appliedVoucher}
                onApplyVoucher={handleApplyVoucher}
                onRemoveVoucher={handleRemoveVoucher}
                showAppliedPill={true}
              />
            </div>

            {/* Cost Breakdown */}
            <div className="space-y-2.5 pt-4 border-t border-[#E5E5E0] text-xs">
              <div className="flex justify-between text-[#71717A]">
                <span>Items Subtotal</span>
                <span className="font-medium text-[#222222]">
                  {formatVND(subtotal)}
                </span>
              </div>

              <div className="flex justify-between text-emerald-600 font-medium">
                <span className="text-emerald-600">Insured Delivery</span>
                <span className="font-semibold text-emerald-600">
                  {availableDeliveryOptions.length > 0 || shippingFee > 0
                    ? formatVND(shippingFee)
                    : shippingQuoteStatus === 'loading'
                    ? 'Đang tính...'
                    : 'Chưa tính'}
                </span>
              </div>

              {discountAmount > 0 && (
                <div className="flex justify-between text-rose-600 font-semibold">
                  <span>Voucher Discount</span>
                  <span className="font-semibold text-rose-600">-{formatVND(discountAmount)}</span>
                </div>
              )}

              <div className="pt-3 border-t border-[#E5E5E0] flex justify-between items-baseline">
                <div>
                  <span className="text-sm font-bold text-[#222222] block">Total Payment</span>
                  <span className="text-[10px] text-neutral-400 font-normal">All taxes & escrow protection included</span>
                </div>
                <div className="text-right">
                  <span className="text-xl sm:text-2xl font-extrabold text-[#E46E2E]">
                    {formatVND(totalAmount)}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[#E5E5E0] flex items-center justify-center gap-1.5 text-[11px] text-[#71717A]">
              <span className="material-symbols-outlined text-[14px] text-emerald-600">verified_user</span>
              <span>Funds held safely in NEXUS Escrow until delivery approval.</span>
            </div>
          </div>
        </aside>
      </div>
    </form>

    {/* Modal to select from saved addresses popup */}
    <CheckoutSelectAddressModal
      isOpen={isSelectModalOpen}
      onClose={() => setIsSelectModalOpen(false)}
      addresses={savedAddressesList}
      selectedAddressId={selectedAddress?.id}
      onSelectAddress={handleSelectAddress}
      onOpenAddAddressModal={() => setIsAddModalOpen(true)}
    />

    {/* Modal to add new address directly to database */}
    <CheckoutAddAddressModal
      isOpen={isAddModalOpen}
      onClose={() => setIsAddModalOpen(false)}
      onAddressAdded={handleAddressAdded}
      defaultRecipient={addressForm.fullName}
      defaultPhone={addressForm.phone}
      defaultCity={addressForm.city}
      defaultAddressLine={addressForm.street}
    />
  </div>
);
};

export default CheckoutStepForm;
