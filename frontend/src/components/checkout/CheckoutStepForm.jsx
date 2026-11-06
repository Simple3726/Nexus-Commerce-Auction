import { useState, useMemo, useEffect } from 'react';
import { MOCK_SAVED_ADDRESSES, DELIVERY_OPTIONS } from '../../data/mockCheckoutData';
import { VoucherDropdownSelector } from '../cart/VoucherDropdownSelector';
import { calculateVoucherDiscount, findVoucherByCode } from '../../data/vouchers';
import { getAuthUser } from '../../utils/auth';
import { getAccessToken } from '../../api/client';
import { getAddresses } from '../../api/user';
import { FALLBACK_VIETNAM_PROVINCES } from '../../api/vietnamProvinces';
import { buildShippingAddressDto, parseDistrictAndCity } from '../../api/commerce';
import { formatVND } from '../../utils/currency';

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

  const defaultFullName = isKhanh
    ? 'Mai Văn Khánh'
    : user?.name || selectedAddress?.fullName || 'Alexander Vance';
  const defaultPhone = user?.phone || selectedAddress?.phone || '+84 912 345 678';
  const defaultStreet = isKhanh
    ? '123 Nguyễn Trãi, Phường 2'
    : selectedAddress?.street || 'Villa 18, Riverside Residence, Nguyen Van Linh St.';
  const defaultWard = isKhanh
    ? 'Phường 2'
    : selectedAddress?.ward || 'Tan Phong Ward';
  const initialParsed = parseDistrictAndCity(
    isKhanh ? 'Quận 5, TP. Hồ Chí Minh' : selectedAddress?.city || 'District 7, Ho Chi Minh City',
    selectedAddress?.district || (isKhanh ? 'Quận 5' : 'District 7'),
    defaultWard
  );

  // Form input states for address (matching backend ShippingAddressDto)
  const [addressForm, setAddressForm] = useState({
    fullName: defaultFullName,
    phone: defaultPhone,
    street: defaultStreet,
    ward: defaultWard,
    district: initialParsed.district,
    city: isKhanh ? 'TP. Hồ Chí Minh' : selectedAddress?.city || 'District 7, Ho Chi Minh City',
    country: selectedAddress?.country || 'Vietnam',
    orderNote: orderNote || '',
  });

  const fallbackAddressesList = useMemo(() => {
    if (isKhanh) {
      return [
        {
          id: 'addr-khanh-home',
          tag: 'Home (Mai Văn Khánh)',
          fullName: 'Mai Văn Khánh',
          phone: defaultPhone,
          street: '123 Nguyễn Trãi',
          ward: 'Phường 2',
          district: 'Quận 5',
          city: 'TP. Hồ Chí Minh',
          country: 'Vietnam',
          isDefault: true,
        },
        {
          id: 'addr-khanh-office',
          tag: 'Office (Bitexco)',
          fullName: 'Mai Văn Khánh',
          phone: defaultPhone,
          street: 'Tòa nhà Bitexco, 2 Hải Triều',
          ward: 'Phường Bến Nghé',
          district: 'Quận 1',
          city: 'TP. Hồ Chí Minh',
          country: 'Vietnam',
          isDefault: false,
        },
      ];
    }
    return MOCK_SAVED_ADDRESSES.map((addr) => {
      const parsed = parseDistrictAndCity(addr.city, addr.district, addr.ward);
      return {
        ...addr,
        district: addr.district || parsed.district,
      };
    });
  }, [isKhanh, defaultPhone]);

  const [savedAddressesList, setSavedAddressesList] = useState(fallbackAddressesList);

  // Load real saved addresses from User Service (GET /api/v1/users/addresses) when authenticated
  useEffect(() => {
    let active = true;
    if (!getAccessToken()) return () => { active = false; };

    getAddresses()
      .then((remoteList) => {
        if (!active || !Array.isArray(remoteList) || remoteList.length === 0) return;
        const mapped = remoteList.map((addr) => {
          const parsed = parseDistrictAndCity(addr.city || addr.province, addr.district, addr.ward);
          return {
            id: addr.id,
            tag: addr.label || 'Saved Address',
            fullName: addr.recipientName || defaultFullName,
            phone: addr.phone || defaultPhone,
            street: addr.addressLine || addr.streetAddress || '',
            ward: addr.ward || '',
            district: parsed.district,
            city: parsed.city || addr.city || addr.province || '',
            country: addr.country || 'Vietnam',
            isDefault: Boolean(addr.isDefault),
          };
        });
        setSavedAddressesList(mapped);
        const primary = mapped.find((a) => a.isDefault) || mapped[0];
        if (primary) {
          setSelectedAddress(primary);
          setAddressForm((prev) => ({
            ...prev,
            fullName: primary.fullName,
            phone: primary.phone,
            street: primary.street,
            ward: primary.ward || '',
            district: primary.district || '',
            city: primary.city,
            country: primary.country || 'Vietnam',
          }));
        }
      })
      .catch(() => {
        // Keep fallback saved addresses on error
      });

    return () => {
      active = false;
    };
  }, [defaultFullName, defaultPhone, setSelectedAddress]);

  // Voucher state
  const [appliedVoucher, setAppliedVoucher] = useState(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = sessionStorage.getItem('nexus_applied_voucher');
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      if (parsed?.code?.toUpperCase() === 'MYSHOP30') {
        const healed = {
          ...parsed,
          percent: 30,
          rate: 0.3,
          maxDiscount: 80000,
          minOrder: 200000,
          type: 'percentage',
        };
        try {
          sessionStorage.setItem('nexus_applied_voucher', JSON.stringify(healed));
        } catch {
          // ignore
        }
        return healed;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  // Handle Saved Address Selection
  const handleSelectAddress = (addr) => {
    const parsed = parseDistrictAndCity(addr.city, addr.district, addr.ward);
    setSelectedAddress(addr);
    const nextAddress = {
      fullName: addr.fullName,
      phone: addr.phone,
      street: addr.street,
      ward: addr.ward || '',
      district: addr.district || parsed.district,
      city: addr.city,
      country: addr.country || 'Vietnam',
      orderNote: addressForm.orderNote,
    };
    setAddressForm(nextAddress);
    if (onRefreshShippingOptions) {
      onRefreshShippingOptions(nextAddress);
    }
  };

  // Active delivery options: use real carrier quotes from commerce-service when available, otherwise fallback
  const availableDeliveryOptions = useMemo(() => {
    if (Array.isArray(shippingOptions) && shippingOptions.length > 0) {
      return shippingOptions;
    }
    return DELIVERY_OPTIONS;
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
    availableDeliveryOptions[0];

  const shippingFee =
    checkoutSession?.status === 'CONFIRMED' && checkoutSession?.shippingFee != null
      ? Number(checkoutSession.shippingFee)
      : Number(activeDelivery?.price ?? 0);

  const localDiscountAmount = useMemo(() => {
    if (!appliedVoucher) return 0;
    const fullVoucher = findVoucherByCode(appliedVoucher.code);
    const merged = {
      ...appliedVoucher,
      ...(fullVoucher || {}),
      maxDiscount: fullVoucher?.maxDiscount ?? appliedVoucher.maxDiscount ?? null,
      minOrder: fullVoucher?.minOrder ?? appliedVoucher.minOrder ?? 0,
      type: fullVoucher?.type || appliedVoucher.type || 'fixed',
      rate: (fullVoucher?.percent ? fullVoucher.percent / 100 : fullVoucher?.rate) || appliedVoucher.rate || 0,
      percent: fullVoucher?.percent ?? appliedVoucher.percent,
    };
    if (appliedVoucher.code?.toUpperCase() === 'MYSHOP30') {
      merged.percent = 30;
      merged.rate = 0.3;
      merged.maxDiscount = 80000;
      merged.minOrder = 200000;
      merged.type = 'percentage';
    }
    const calculated = calculateVoucherDiscount(merged, subtotal);
    return Math.min(calculated, subtotal);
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
    <form onSubmit={handleSubmit} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 font-sans">
      {checkoutError && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-amber-600">info</span>
            <span>{checkoutError}</span>
          </div>
        </div>
      )}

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

            {/* Quick-Selector Saved Addresses */}
            <div className="mb-5">
              <label className="text-xs font-semibold text-[#71717A] uppercase tracking-wider block mb-2.5">
                Saved Addresses
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {savedAddressesList.map((addr) => {
                  const isSelected = selectedAddress?.id === addr.id;
                  return (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => handleSelectAddress(addr)}
                      className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer relative ${
                        isSelected
                          ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                          : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs font-bold text-[#222222] flex items-center gap-1.5">
                          {addr.tag}
                          {addr.isDefault && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600">
                              Default
                            </span>
                          )}
                        </span>
                        {isSelected && (
                          <span className="material-symbols-outlined text-[#E46E2E] text-[18px]">
                            check_circle
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-[#222222]">{addr.fullName} • {addr.phone}</p>
                      <p className="text-xs text-[#71717A] mt-1 line-clamp-2 leading-relaxed">
                        {[addr.street, addr.ward, addr.city].filter(Boolean).join(', ')}
                      </p>
                    </button>
                  );
                })}
              </div>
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
                  placeholder="Alexander Vance"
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
                  placeholder="+84 912 345 678"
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
                  placeholder="Villa 18, Riverside Residence, Nguyen Van Linh St."
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                  Ward / Commune (Phường / Xã)
                </label>
                <input
                  type="text"
                  value={addressForm.ward || ''}
                  onChange={(e) => setAddressForm({ ...addressForm, ward: e.target.value })}
                  placeholder="Tan Phong Ward"
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                  District (Quận / Huyện) <span className="text-[#E46E2E]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={addressForm.district || ''}
                  onChange={(e) => setAddressForm({ ...addressForm, district: e.target.value })}
                  placeholder="District 7"
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                  City / Province <span className="text-[#E46E2E]">*</span>
                </label>
                <input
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
                  placeholder="District 7, Ho Chi Minh City"
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all"
                />
                <datalist id="nexus-vietnam-provinces">
                  {FALLBACK_VIETNAM_PROVINCES.map((prov) => (
                    <option key={prov.code} value={prov.name} />
                  ))}
                </datalist>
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
                  <p className="text-xs text-[#71717A]">All shipments include insured tamper-resistant escort.</p>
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
                  <span>{shippingQuoteStatus === 'loading' ? 'Calculating...' : 'Update Shipping Fee'}</span>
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
                      'Commerce API (/api/v1/checkout/:id/shipping-options) đã kết nối; tạm hiển thị phí vận chuyển tiêu chuẩn trong lúc đợi Fulfillment API.'}
                  </p>
                </div>
              </div>
            )}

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
                        <p className="text-[11px] text-[#71717A] mt-1 font-medium">Carrier: {opt.carrier}</p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-[#222222] whitespace-nowrap ml-4">
                      {formatVND(opt.price)}
                    </span>
                  </label>
                );
              })}
            </div>
          </section>

          {/* Card 3: Payment Method */}
          <section className="bg-white rounded-2xl border border-[#E5E5E0] p-6 shadow-xs">
            <div className="flex items-center gap-3 mb-5 pb-3 border-b border-[#E5E5E0]">
              <span className="w-8 h-8 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center border border-[#E46E2E]/20">
                <span className="material-symbols-outlined text-[20px]">account_balance_wallet</span>
              </span>
              <div>
                <h2 className="text-base font-bold text-[#222222]">Payment Method</h2>
                <p className="text-xs text-[#71717A]">Select online OTP payment or cash on delivery.</p>
              </div>
            </div>

            <div className="space-y-3.5">
              {/* Option 1: OTP_PAY (Default) */}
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
                          Online Payment (OTP Verification)
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E46E2E] text-white tracking-wide uppercase">
                          Recommended
                        </span>
                      </div>
                      <p className="text-xs text-[#E46E2E] font-medium mt-1">
                        Instant 3D Secure verification with 6-digit OTP sent via SMS/Email.
                      </p>
                      <p className="text-xs text-[#71717A] mt-0.5">
                        Compatible with all Vietnam Banks, Domestic ATM & E-Wallets.
                      </p>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[#E46E2E] text-[24px]">
                    password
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
                disabled={isSubmittingOrder}
                className="w-full h-12 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white font-bold text-sm tracking-wide flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-[0.99] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-2 disabled:opacity-60"
              >
                {paymentMethod === 'OTP_PAY' || paymentMethod === 'QR_PAY' ? (
                  <>
                    <span className="material-symbols-outlined text-[20px]">lock</span>
                    <span>{isSubmittingOrder ? 'Processing...' : `Payment • ${formatVND(totalAmount)}`}</span>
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
                  {formatVND(shippingFee)}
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
  );
};

export default CheckoutStepForm;
