import { useState, useMemo } from 'react';
import { MOCK_SAVED_ADDRESSES, DELIVERY_OPTIONS, MOCK_VOUCHERS } from '../../data/mockCheckoutData';
import { getAuthUser } from '../../utils/auth';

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
  setOrderNote
}) => {
  const user = getAuthUser();
  const isKhanh = user?.email?.toLowerCase().includes('maivankhanh') || user?.name?.toLowerCase().includes('khanh');
  const defaultFullName = isKhanh ? 'Mai Văn Khánh' : (user?.name || selectedAddress?.fullName || 'Alexander Vance');
  const defaultPhone = user?.phone || selectedAddress?.phone || '+84 912 345 678';
  const defaultStreet = isKhanh ? '123 Nguyễn Trãi, Phường 2' : (selectedAddress?.street || 'Villa 18, Riverside Residence, Nguyen Van Linh St.');
  const defaultCity = isKhanh ? 'Quận 5, TP. Hồ Chí Minh' : (selectedAddress?.city || 'District 7, Ho Chi Minh City');

  // Form input states for address
  const [addressForm, setAddressForm] = useState({
    fullName: defaultFullName,
    phone: defaultPhone,
    street: defaultStreet,
    city: defaultCity,
    orderNote: orderNote || ''
  });

  const savedAddressesList = useMemo(() => {
    if (isKhanh) {
      return [
        {
          id: 'addr-khanh-home',
          tag: 'Nhà riêng (Mai Văn Khánh)',
          fullName: 'Mai Văn Khánh',
          phone: defaultPhone,
          street: '123 Nguyễn Trãi, Phường 2',
          city: 'Quận 5, TP. Hồ Chí Minh',
          country: 'Vietnam',
          isDefault: true
        },
        {
          id: 'addr-khanh-office',
          tag: 'Văn phòng (Bitexco)',
          fullName: 'Mai Văn Khánh',
          phone: defaultPhone,
          street: 'Tòa nhà Bitexco, 2 Hải Triều',
          city: 'Quận 1, TP. Hồ Chí Minh',
          country: 'Vietnam',
          isDefault: false
        }
      ];
    }
    return MOCK_SAVED_ADDRESSES;
  }, [isKhanh, defaultPhone]);

  // Credit Card Form State
  const [cardForm, setCardForm] = useState({
    cardNumber: '4242 •••• •••• 4242',
    cardName: 'ALEXANDER VANCE',
    expiry: '12/28',
    cvv: '•••'
  });

  // Voucher state
  const [voucherCode, setVoucherCode] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState(null);
  const [voucherError, setVoucherError] = useState('');

  // Handle Saved Address Selection
  const handleSelectAddress = (addr) => {
    setSelectedAddress(addr);
    setAddressForm({
      fullName: addr.fullName,
      phone: addr.phone,
      street: addr.street,
      city: addr.city,
      orderNote: addressForm.orderNote
    });
  };

  // Calculations
  const subtotal = useMemo(() => {
    return items.reduce((acc, item) => acc + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0);
  }, [items]);

  const activeDelivery = DELIVERY_OPTIONS.find((d) => d.id === deliveryMethod) || DELIVERY_OPTIONS[0];
  const shippingFee = activeDelivery.price;

  const discountAmount = useMemo(() => {
    if (!appliedVoucher) return 0;
    if (appliedVoucher.type === 'percentage') {
      return subtotal * appliedVoucher.rate;
    }
    return Math.min(appliedVoucher.amount, subtotal);
  }, [appliedVoucher, subtotal]);

  const totalAmount = useMemo(() => {
    return Math.max(0, subtotal + shippingFee - discountAmount);
  }, [subtotal, shippingFee, discountAmount]);

  const handleApplyVoucher = (e) => {
    e.preventDefault();
    setVoucherError('');
    const clean = voucherCode.trim().toUpperCase();
    if (!clean) return;

    if (MOCK_VOUCHERS[clean]) {
      setAppliedVoucher(MOCK_VOUCHERS[clean]);
      setVoucherCode('');
    } else {
      setVoucherError('Invalid promo code. Try NEXUS10 or WELCOME.');
    }
  };

  const handleRemoveVoucher = () => {
    setAppliedVoucher(null);
    setVoucherError('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmitCheckout({
      shippingDetails: {
        ...addressForm,
        deliveryMethod: activeDelivery,
      },
      paymentMethod,
      cardDetails: paymentMethod === 'CARD' ? cardForm : null,
      pricing: {
        subtotal,
        shippingFee,
        discountAmount,
        totalAmount,
      },
      orderItems: items
    });
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 font-sans">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: 7 Cols - Shipping, Delivery & Payment Details */}
        <div className="lg:col-span-7 space-y-6">
          {/* Card 1: Shipping Information */}
          <section className="bg-white rounded-2xl border border-[#E5E5E0] p-6 shadow-xs">
            <div className="flex items-center gap-3 mb-5 pb-3 border-b border-[#E5E5E0]">
              <span className="w-8 h-8 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center border border-[#E46E2E]/20">
                <span className="material-symbols-outlined text-[20px]">location_on</span>
              </span>
              <div>
                <h2 className="text-base font-bold text-[#222222]">Shipping Information</h2>
                <p className="text-xs text-[#71717A]">Select a saved destination or specify custom consignee details.</p>
              </div>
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
                        {addr.street}, {addr.city}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Address Form Fields */}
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
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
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
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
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
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                  City / Province <span className="text-[#E46E2E]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={addressForm.city}
                  onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                  placeholder="District 7, Ho Chi Minh City"
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
                />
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
                  className="w-full p-3 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all placeholder:text-neutral-400"
                />
              </div>
            </div>
          </section>

          {/* Card 2: Delivery Method */}
          <section className="bg-white rounded-2xl border border-[#E5E5E0] p-6 shadow-xs">
            <div className="flex items-center gap-3 mb-5 pb-3 border-b border-[#E5E5E0]">
              <span className="w-8 h-8 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center border border-[#E46E2E]/20">
                <span className="material-symbols-outlined text-[20px]">local_shipping</span>
              </span>
              <div>
                <h2 className="text-base font-bold text-[#222222]">Delivery Method</h2>
                <p className="text-xs text-[#71717A]">All shipments include insured tamper-resistant escort.</p>
              </div>
            </div>

            <div className="space-y-3">
              {DELIVERY_OPTIONS.map((opt) => {
                const isSelected = deliveryMethod === opt.id;
                return (
                  <label
                    key={opt.id}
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
                        onChange={() => setDeliveryMethod(opt.id)}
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
                      ${opt.price.toFixed(2)}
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
                <p className="text-xs text-[#71717A]">Select instant QR scan, credit card, or cash on delivery.</p>
              </div>
            </div>

            <div className="space-y-3.5">
              {/* Option 1: QR_PAY (Default) */}
              <div
                onClick={() => setPaymentMethod('QR_PAY')}
                className={`p-4 rounded-xl border transition-all cursor-pointer ${
                  paymentMethod === 'QR_PAY'
                    ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                    : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3.5">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="QR_PAY"
                      checked={paymentMethod === 'QR_PAY'}
                      onChange={() => setPaymentMethod('QR_PAY')}
                      className="mt-1 h-4 w-4 text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E]"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#222222]">
                          VietQR / E-Wallet Instant QR Scan
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E46E2E] text-white tracking-wide uppercase">
                          Recommended
                        </span>
                      </div>
                      <p className="text-xs text-[#E46E2E] font-medium mt-1">
                        Instant verification within 3–5 seconds after scanning.
                      </p>
                      <p className="text-xs text-[#71717A] mt-0.5">
                        Compatible with all 40+ Vietnam Banking Apps, MoMo, ZaloPay, VNPay.
                      </p>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-[#E46E2E] text-[24px]">
                    qr_code_2
                  </span>
                </div>
              </div>

              {/* Option 2: CARD */}
              <div
                onClick={() => setPaymentMethod('CARD')}
                className={`p-4 rounded-xl border transition-all cursor-pointer ${
                  paymentMethod === 'CARD'
                    ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                    : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-start gap-3.5">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="CARD"
                      checked={paymentMethod === 'CARD'}
                      onChange={() => setPaymentMethod('CARD')}
                      className="mt-1 h-4 w-4 text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E]"
                    />
                    <div>
                      <span className="text-sm font-bold text-[#222222]">Credit / Debit Card</span>
                      <p className="text-xs text-[#71717A] mt-0.5">Visa, Mastercard, JCB, or Amex with 3D-Secure.</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-neutral-400">
                    <span className="material-symbols-outlined text-[24px]">credit_card</span>
                  </div>
                </div>

                {/* Inline Card Input when selected */}
                {paymentMethod === 'CARD' && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mt-4 pt-4 border-t border-[#E5E5E0] grid grid-cols-1 sm:grid-cols-2 gap-3"
                  >
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-[#71717A] mb-1">
                        Card Number
                      </label>
                      <input
                        type="text"
                        value={cardForm.cardNumber}
                        onChange={(e) => setCardForm({ ...cardForm, cardNumber: e.target.value })}
                        className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#71717A] mb-1">
                        Expiry Date
                      </label>
                      <input
                        type="text"
                        value={cardForm.expiry}
                        onChange={(e) => setCardForm({ ...cardForm, expiry: e.target.value })}
                        className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#71717A] mb-1">
                        Security CVC / CVV
                      </label>
                      <input
                        type="password"
                        maxLength={4}
                        value={cardForm.cvv}
                        onChange={(e) => setCardForm({ ...cardForm, cvv: e.target.value })}
                        className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
                      />
                    </div>
                  </div>
                )}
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
                      src={item.thumbnail}
                      alt={item.name}
                      className="w-12 h-12 rounded-xl object-cover bg-[#FAF9F5] border border-[#E5E5E0] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#222222] truncate">{item.name}</p>
                      <p className="text-[11px] text-[#71717A]">
                        Qty: {item.quantity} • ${(Number(item.price) || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[#222222] whitespace-nowrap">
                    ${((Number(item.price) || 0) * (Number(item.quantity) || 1)).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              ))}
            </div>

            {/* Voucher Promo Code Input */}
            <div className="pt-3 border-t border-[#E5E5E0]">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={voucherCode}
                  onChange={(e) => setVoucherCode(e.target.value)}
                  placeholder="Promo code (e.g. NEXUS10)"
                  className="flex-1 h-10 px-3.5 text-xs rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all placeholder:text-neutral-400"
                />
                <button
                  type="button"
                  onClick={handleApplyVoucher}
                  className="px-4 h-10 rounded-xl bg-[#FAF9F5] border border-[#E5E5E0] hover:bg-neutral-100 text-[#222222] text-xs font-bold transition-all cursor-pointer shadow-2xs"
                >
                  Apply
                </button>
              </div>

              {voucherError && (
                <p className="text-[11px] text-rose-500 font-medium mt-1.5">{voucherError}</p>
              )}

              {appliedVoucher && (
                <div className="mt-2 flex items-center justify-between p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  <div className="flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-emerald-600">verified</span>
                    <span className="font-bold">{appliedVoucher.code}</span>
                    <span>({appliedVoucher.description})</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveVoucher}
                    className="text-xs text-rose-600 hover:underline font-semibold cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            {/* Cost Breakdown */}
            <div className="space-y-2.5 pt-4 border-t border-[#E5E5E0] text-xs">
              <div className="flex justify-between text-[#71717A]">
                <span>Items Subtotal</span>
                <span className="font-medium text-[#222222]">
                  ${subtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="flex justify-between text-[#71717A]">
                <span>Insured Delivery</span>
                <span className="font-medium text-[#222222]">
                  ${shippingFee.toFixed(2)}
                </span>
              </div>

              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>Voucher Discount</span>
                  <span>-${discountAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                </div>
              )}

              <div className="pt-3 border-t border-[#E5E5E0] flex justify-between items-baseline">
                <div>
                  <span className="text-sm font-bold text-[#222222] block">Total Payment</span>
                  <span className="text-[10px] text-neutral-400 font-normal">All taxes & escrow protection included</span>
                </div>
                <div className="text-right">
                  <span className="text-xl sm:text-2xl font-extrabold text-[#E46E2E]">
                    ${totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                  <span className="block text-[11px] font-medium text-[#71717A]">
                    ≈ {(totalAmount * 25000).toLocaleString('vi-VN')} đ
                  </span>
                </div>
              </div>
            </div>

            {/* Dynamic Primary CTA Button */}
            <div className="mt-6">
              <button
                type="submit"
                className="w-full h-12 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white font-bold text-sm tracking-wide flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all cursor-pointer"
              >
                {paymentMethod === 'QR_PAY' ? (
                  <>
                    <span className="material-symbols-outlined text-[20px]">qr_code_scanner</span>
                    <span>
                      Payment • ${totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[20px]">shopping_bag</span>
                    <span>
                      Place Order • ${totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </span>
                  </>
                )}
              </button>

              <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-[#71717A]">
                <span className="material-symbols-outlined text-[14px] text-emerald-600">verified_user</span>
                <span>Funds held safely in NEXUS Escrow until delivery approval.</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </form>
  );
};

export default CheckoutStepForm;
