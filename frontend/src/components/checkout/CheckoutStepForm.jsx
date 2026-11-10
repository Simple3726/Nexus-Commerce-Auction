import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { getAddresses, persistAddressesToLocalProfile } from '../../api/user';
import { CheckoutAddAddressModal } from './CheckoutAddAddressModal';
import { CheckoutSelectAddressModal } from './CheckoutSelectAddressModal';
import { VoucherDropdownSelector } from '../cart/VoucherDropdownSelector';
import { getAuthUser } from '../../utils/auth';
import { getAccessToken } from '../../api/client';
import { FALLBACK_VIETNAM_PROVINCES } from '../../api/vietnamProvinces';
import { calculateParcelMetrics, CENTRAL_WAREHOUSE } from '../../api/shipping';
import { buildShippingAddressDto, parseDistrictAndCity } from '../../api/commerce';
import { formatVND } from '../../utils/currency';
import { Button, Badge, Input } from '../ui';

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
  parcelMetrics = null,
}) => {
  const resolvedParcelMetrics = useMemo(
    () => parcelMetrics || calculateParcelMetrics(items),
    [parcelMetrics, items]
  );

  const user = getAuthUser();

  const defaultFullName =
    user?.name || user?.fullName || selectedAddress?.fullName || selectedAddress?.recipientName || '';
  const defaultPhone =
    user?.phone || user?.phoneNumber || selectedAddress?.phone || selectedAddress?.phoneNumber || '';
  const defaultStreet =
    selectedAddress?.street || selectedAddress?.addressLine || '';
  const defaultWard =
    selectedAddress?.ward || '';
  const initialParsed = parseDistrictAndCity(
    selectedAddress?.city || selectedAddress?.province || '',
    selectedAddress?.district || ''
  );

  // Form input states for address (matching backend ShippingAddressDto)
  const [addressForm, setAddressForm] = useState({
    fullName: defaultFullName,
    phone: defaultPhone,
    street: defaultStreet,
    ward: defaultWard,
    district: selectedAddress?.district || initialParsed.district || '',
    city: selectedAddress?.city || selectedAddress?.province || (selectedAddress ? initialParsed.city : '') || '',
    country: selectedAddress?.country || 'Vietnam',
    orderNote: orderNote || '',
  });

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSelectModalOpen, setIsSelectModalOpen] = useState(false);
  const [savedAddressesList, setSavedAddressesList] = useState([]);

  const onRefreshShippingRef = useRef(onRefreshShippingOptions);
  useEffect(() => {
    onRefreshShippingRef.current = onRefreshShippingOptions;
  }, [onRefreshShippingOptions]);

  // Handle Saved Address Selection
  const handleSelectAddress = useCallback((addr) => {
    if (!addr) return;
    const parsed = parseDistrictAndCity(addr.city || addr.province, addr.district);
    setSelectedAddress(addr);
    const nextAddress = {
      fullName: addr.fullName || addr.recipientName || user?.name || user?.fullName || '',
      phone: addr.phone || addr.phoneNumber || user?.phone || user?.phoneNumber || '',
      street: addr.street || addr.addressLine || '',
      ward: addr.ward || '',
      district: addr.district || parsed.district || '',
      city: addr.city || addr.province || parsed.city || '',
      country: addr.country || 'Vietnam',
      orderNote: orderNote || '',
    };
    setAddressForm((prev) => ({
      ...prev,
      ...nextAddress,
    }));
    if (onRefreshShippingRef.current) {
      onRefreshShippingRef.current(nextAddress);
    }
  }, [setSelectedAddress, user, orderNote]);

  const handleAddressAdded = (createdAddr) => {
    const mappedAddr = {
      ...createdAddr,
      tag: createdAddr.tag || createdAddr.label || 'Nhà riêng',
      fullName: createdAddr.fullName || createdAddr.recipientName || defaultFullName,
      phone: createdAddr.phone || createdAddr.phoneNumber || defaultPhone,
      street: createdAddr.street || createdAddr.addressLine || '',
      ward: createdAddr.ward || '',
      district: createdAddr.district || '',
      city: createdAddr.city || createdAddr.province || '',
      country: createdAddr.country || 'Vietnam',
      isDefault: Boolean(createdAddr.isDefault),
    };
    setSavedAddressesList((prev) => {
      const next = mappedAddr.isDefault
        ? [mappedAddr, ...prev.map((a) => ({ ...a, isDefault: false }))]
        : [mappedAddr, ...prev];
      persistAddressesToLocalProfile(next, mappedAddr.isDefault ? mappedAddr.fullAddress : null);
      return next;
    });
    handleSelectAddress(mappedAddr);
  };

  // Load real saved addresses from User Service (GET /api/v1/users/addresses) when authenticated
  useEffect(() => {
    let active = true;
    if (!getAccessToken()) return () => { active = false; };

    getAddresses()
      .then((remoteList) => {
        if (!active || !Array.isArray(remoteList) || remoteList.length === 0) return;
        const mapped = remoteList.map((addr) => {
          const parsed = parseDistrictAndCity(addr.city || addr.province, addr.district);
          return {
            ...addr,
            id: addr.id,
            tag: addr.label || 'Địa chỉ đã lưu',
            fullName: addr.recipientName || defaultFullName,
            phone: addr.phone || defaultPhone,
            street: addr.addressLine || addr.streetAddress || '',
            ward: addr.ward || '',
            district: addr.district || parsed.district || '',
            city: addr.city || addr.province || parsed.city || '',
            country: addr.country || 'Vietnam',
            isDefault: Boolean(addr.isDefault),
          };
        });
        setSavedAddressesList(mapped);
        const primary = mapped.find((a) => a.isDefault) || mapped[0];
        if (primary && !selectedAddress) {
          handleSelectAddress(primary);
        }
      })
      .catch(() => {
        // user has no saved addresses or offline
      });

    return () => {
      active = false;
    };
  }, [defaultFullName, defaultPhone, selectedAddress, handleSelectAddress]);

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

  // Active delivery options: strictly populated from commerce-service shipping-options API
  const availableDeliveryOptions = useMemo(() => {
    return Array.isArray(shippingOptions) ? shippingOptions : [];
  }, [shippingOptions]);

  // Synchronize delivery selection when live backend options are fetched
  useEffect(() => {
    if (availableDeliveryOptions.length > 0) {
      const match = availableDeliveryOptions.find(
        (d) => d.id === deliveryMethod || d.quoteId === deliveryMethod
      );
      if (!match && setDeliveryMethod) {
        const defaultOpt =
          availableDeliveryOptions.find((o) => o.isDefault) || availableDeliveryOptions[0];
        setDeliveryMethod(defaultOpt.id || defaultOpt.quoteId);
      }
    }
  }, [availableDeliveryOptions, deliveryMethod, setDeliveryMethod]);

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
                    <h2 className="text-base font-bold text-[#222222]">Thông tin giao hàng</h2>
                    <p className="text-xs text-[#71717A]">Chọn địa chỉ đã lưu hoặc nhập thông tin người nhận mới.</p>
                  </div>
                </div>
                {checkoutSession?.checkoutId && (
                  <Badge variant="success" className="text-[11px] font-semibold px-2.5 py-1">
                    Phiên #{String(checkoutSession.checkoutId).slice(0, 8)}
                  </Badge>
                )}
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
                    <span>Địa chỉ đã lưu ({savedAddressesList.length})</span>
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
                      <span>Thêm địa chỉ mới</span>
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
                            {selectedAddress.tag || selectedAddress.label || 'Nhà riêng'}
                          </span>
                          {selectedAddress.isDefault && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600 border border-neutral-200">
                              Mặc định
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
                          {selectedAddress.fullAddress ||
                            [
                              selectedAddress.street || selectedAddress.addressLine,
                              selectedAddress.ward,
                              selectedAddress.city || selectedAddress.province,
                            ]
                              .filter(Boolean)
                              .join(', ')}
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
                        <span>Thêm địa chỉ mới</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Address Form Fields (matching Commerce Service ShippingAddressDto) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                    Họ và tên người nhận <span className="text-[#E46E2E]">*</span>
                  </label>
                  <Input
                    type="text"
                    required
                    value={addressForm.fullName}
                    onChange={(e) => setAddressForm({ ...addressForm, fullName: e.target.value })}
                    placeholder="Họ và tên người nhận"
                    className="w-full h-10 px-3.5 text-sm rounded-xl bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                    Số điện thoại <span className="text-[#E46E2E]">*</span>
                  </label>
                  <Input
                    type="tel"
                    required
                    value={addressForm.phone}
                    onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })}
                    placeholder="Số điện thoại nhận hàng"
                    className="w-full h-10 px-3.5 text-sm rounded-xl bg-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                    Địa chỉ nhận hàng (Số nhà, tên đường) <span className="text-[#E46E2E]">*</span>
                  </label>
                  <Input
                    type="text"
                    required
                    value={addressForm.street}
                    onChange={(e) => setAddressForm({ ...addressForm, street: e.target.value })}
                    placeholder="Số nhà, tên đường..."
                    className="w-full h-10 px-3.5 text-sm rounded-xl bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                    Phường / Xã
                  </label>
                  <Input
                    type="text"
                    value={addressForm.ward || ''}
                    onChange={(e) => setAddressForm({ ...addressForm, ward: e.target.value })}
                    placeholder="Phường / Xã"
                    className="w-full h-10 px-3.5 text-sm rounded-xl bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                    Quận / Huyện
                  </label>
                  <Input
                    type="text"
                    value={addressForm.district || ''}
                    onChange={(e) => setAddressForm({ ...addressForm, district: e.target.value })}
                    placeholder="Quận / Huyện (tùy chọn)"
                    className="w-full h-10 px-3.5 text-sm rounded-xl bg-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                    Tỉnh / Thành phố <span className="text-[#E46E2E]">*</span>
                  </label>
                  <Input
                    type="text"
                    required
                    list="nexus-vietnam-provinces"
                    value={addressForm.city}
                    onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                    onBlur={() => {
                      if (onRefreshShippingOptions && checkoutSession?.checkoutId) {
                        onRefreshShippingOptions(addressForm);
                      }
                    }}
                    placeholder="Tỉnh / Thành phố"
                    className="w-full h-10 px-3.5 text-sm rounded-xl bg-white"
                  />
                  <datalist id="nexus-vietnam-provinces">
                    {FALLBACK_VIETNAM_PROVINCES.map((prov) => (
                      <option key={prov.code} value={prov.name} />
                    ))}
                  </datalist>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                    Ghi chú đơn hàng / Hướng dẫn giao hàng
                  </label>
                  <textarea
                    rows={2}
                    value={addressForm.orderNote}
                    onChange={(e) => {
                      setAddressForm({ ...addressForm, orderNote: e.target.value });
                      setOrderNote(e.target.value);
                    }}
                    placeholder="VD: Gọi trước khi giao 15 phút, hàng dễ vỡ xin nhẹ tay..."
                    className="w-full p-3 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all placeholder:text-neutral-400"
                  />
                </div>
              </div>
            </section>

            {/* Card 2: Delivery Method */}
            <section className="bg-white rounded-2xl border border-[#E5E5E0] p-6 shadow-xs">
              <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-[#E5E5E0]">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center border border-[#E46E2E]/20">
                    <span className="material-symbols-outlined text-[20px]">local_shipping</span>
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-[#222222]">Phương thức vận chuyển</h2>
                    <p className="text-xs text-[#71717A]">Biểu phí thời gian thực từ các đơn vị vận chuyển đối tác.</p>
                  </div>
                </div>

                {checkoutSession?.checkoutId && onRefreshShippingOptions && (
                  <button
                    type="button"
                    onClick={() => onRefreshShippingOptions(addressForm)}
                    disabled={shippingQuoteStatus === 'loading'}
                    className="text-xs font-semibold text-[#E46E2E] hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[16px]">refresh</span>
                    <span>{shippingQuoteStatus === 'loading' ? 'Đang tính phí...' : 'Cập nhật phí vận chuyển'}</span>
                  </button>
                )}
              </div>

              {/* GHN Central Warehouse & Parcel Metrics Strip */}
              <div className="mb-4 rounded-xl border border-neutral-200 bg-neutral-50/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-600">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px] text-[#E46E2E]">warehouse</span>
                  <span>
                    Xuất kho: <strong className="text-[#222222]">{CENTRAL_WAREHOUSE.name}</strong> ({CENTRAL_WAREHOUSE.city})
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono text-[11px] text-neutral-700">
                  <span>{resolvedParcelMetrics.weightKgText}</span>
                  <span className="text-neutral-300">•</span>
                  <span>{resolvedParcelMetrics.dimensionsText}</span>
                </div>
              </div>

              {shippingQuoteStatus === 'fulfillment_pending' && (
                <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-800 flex items-start gap-2">
                  <span className="material-symbols-outlined text-[16px] text-amber-600 mt-0.5">schedule</span>
                  <div>
                    <p className="font-semibold">Đang chờ API tính phí vận chuyển từ Fulfillment Service</p>
                    <p className="text-[11px] text-amber-700 mt-0.5">
                      {shippingQuoteError ||
                        'Vui lòng nhập hoặc chọn địa chỉ nhận hàng để nhận báo giá vận chuyển thời gian thực từ hệ thống.'}
                    </p>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                {shippingQuoteStatus === 'loading' ? (
                  <div className="space-y-2.5 py-2">
                    <div className="animate-pulse p-4 rounded-xl border border-neutral-200 bg-neutral-50 flex items-center justify-between">
                      <div className="space-y-2 flex-1">
                        <div className="h-4 bg-neutral-200 rounded w-1/3"></div>
                        <div className="h-3 bg-neutral-200 rounded w-1/2"></div>
                      </div>
                      <div className="h-4 bg-neutral-200 rounded w-16"></div>
                    </div>
                    <div className="animate-pulse p-4 rounded-xl border border-neutral-200 bg-neutral-50 flex items-center justify-between">
                      <div className="space-y-2 flex-1">
                        <div className="h-4 bg-neutral-200 rounded w-1/4"></div>
                        <div className="h-3 bg-neutral-200 rounded w-2/5"></div>
                      </div>
                      <div className="h-4 bg-neutral-200 rounded w-16"></div>
                    </div>
                    <p className="text-xs text-neutral-500 text-center flex items-center justify-center gap-1.5 pt-1">
                      <span className="material-symbols-outlined text-[16px] animate-spin text-[#E46E2E]">progress_activity</span>
                      <span>Đang tính phí vận chuyển từ máy chủ...</span>
                    </p>
                  </div>
                ) : availableDeliveryOptions.length > 0 ? (
                  availableDeliveryOptions.map((opt) => {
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
                            value={opt.id || opt.quoteId}
                            checked={isSelected}
                            onChange={() => handleDeliveryOptionChange(opt)}
                            className="mt-1 h-4 w-4 text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E]"
                          />
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-[#222222]">{opt.name || opt.serviceTypeName}</span>
                              {opt.estimate && (
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  {opt.estimate}
                                </span>
                              )}
                            </div>
                            {opt.description && (
                              <p className="text-xs text-[#71717A] mt-1">{opt.description}</p>
                            )}
                            <p className="text-[11px] text-[#71717A] mt-1 font-medium">
                              Đơn vị vận chuyển: {opt.carrier || opt.carrierName || 'GHN'}
                            </p>
                          </div>
                        </div>
                        <span className="text-sm font-bold text-[#222222] whitespace-nowrap ml-4">
                          {formatVND(opt.price)}
                        </span>
                      </label>
                    );
                  })
                ) : (
                  <div className="p-5 rounded-xl border border-dashed border-[#E5E5E0] bg-[#FAFAF8] text-center space-y-2">
                    <span className="material-symbols-outlined text-neutral-400 text-3xl">local_shipping</span>
                    <p className="text-xs text-neutral-600 font-medium">
                      Chưa có phương thức vận chuyển
                    </p>
                    <p className="text-[11px] text-neutral-500 max-w-sm mx-auto">
                      Vui lòng nhập hoặc chọn địa chỉ nhận hàng để nhận báo giá vận chuyển trực tiếp từ máy chủ (GHN, GHTK, Viettel Post).
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* Card 3: Payment Method */}
            <section className="bg-white rounded-2xl border border-[#E5E5E0] p-6 shadow-xs">
              <div className="flex items-center gap-3 mb-5 pb-3 border-b border-[#E5E5E0]">
                <span className="w-8 h-8 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center border border-[#E46E2E]/20">
                  <span className="material-symbols-outlined text-[20px]">account_balance_wallet</span>
                </span>
                <div>
                  <h2 className="text-base font-bold text-[#222222]">Phương thức thanh toán</h2>
                  <p className="text-xs text-[#71717A]">Chọn cổng thanh toán trực tuyến VNPAY hoặc thanh toán tiền mặt khi nhận hàng.</p>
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
                            Khuyên dùng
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

                {/* Option 2: COD */}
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
                        <span className="text-sm font-bold text-[#222222]">Thanh toán khi nhận hàng (COD)</span>
                        <p className="text-xs text-[#71717A] mt-0.5">Thanh toán tiền mặt trực tiếp sau khi đồng kiểm sản phẩm khi nhận hàng.</p>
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
                <Button
                  type="submit"
                  disabled={isRedirecting || isSubmittingOrder}
                  className="w-full h-12 rounded-xl font-bold text-sm tracking-wide flex items-center justify-center gap-2 shadow-md hover:shadow-lg"
                >
                  {isRedirecting ? (
                    <>
                      <span className="material-symbols-outlined text-[20px] animate-spin">progress_activity</span>
                      <span>Đang chuyển hướng tới VNPAY Sandbox...</span>
                    </>
                  ) : paymentMethod === 'VNPAY' ? (
                    <>
                      <span className="material-symbols-outlined text-[20px]">open_in_new</span>
                      <span>{isSubmittingOrder ? 'Đang xử lý đặt hàng...' : `Thanh toán qua VNPAY • ${formatVND(totalAmount)}`}</span>
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-[20px]">check_circle</span>
                      <span>{isSubmittingOrder ? 'Đang xử lý đặt hàng...' : `Đặt hàng • ${formatVND(totalAmount)}`}</span>
                    </>
                  )}
                </Button>
                <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-[#71717A]">
                  <span className="material-symbols-outlined text-[14px] text-emerald-600">verified_user</span>
                  <span>Khoản tiền được bảo vệ an toàn trong tài khoản ký quỹ NEXUS cho đến khi bạn xác nhận nhận hàng.</span>
                </div>
              </div>
            </section>
          </div>

          {/* Right Column: 5 Cols - Sticky Order Summary Card */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
            <div className="bg-white rounded-2xl border border-[#E5E5E0] p-6 shadow-xs">
              <div className="flex items-center justify-between pb-4 border-b border-[#E5E5E0]">
                <h2 className="text-base font-bold text-[#222222]">Tóm tắt đơn hàng</h2>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#FAF9F5] border border-[#E5E5E0] text-[#71717A]">
                  {items.length} sản phẩm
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
                          SL: {item.quantity} • {formatVND(Number(item.price) || 0)}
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
                  <span>Tạm tính</span>
                  <span className="font-medium text-[#222222]">
                    {formatVND(subtotal)}
                  </span>
                </div>

                <div className="flex justify-between text-emerald-600 font-medium">
                  <span className="text-emerald-600">Phí vận chuyển bảo hiểm</span>
                  <span className="font-semibold text-emerald-600">
                    {formatVND(shippingFee)}
                  </span>
                </div>

                {discountAmount > 0 && (
                  <div className="flex justify-between text-rose-600 font-semibold">
                    <span>Giảm giá voucher</span>
                    <span className="font-semibold text-rose-600">-{formatVND(discountAmount)}</span>
                  </div>
                )}

                <div className="pt-3 border-t border-[#E5E5E0] flex justify-between items-baseline">
                  <div>
                    <span className="text-sm font-bold text-[#222222] block">Tổng thanh toán</span>
                    <span className="text-[10px] text-neutral-400 font-normal">Đã bao gồm thuế & bảo vệ ký quỹ</span>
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
                <span>Khoản tiền được bảo vệ an toàn trong tài khoản ký quỹ NEXUS cho đến khi bạn xác nhận nhận hàng.</span>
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

      {/* Modal to add new address directly to database (with Interactive Map Picker) */}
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
