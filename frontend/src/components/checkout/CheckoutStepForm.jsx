import { useState, useMemo, useEffect } from 'react';
import { DELIVERY_OPTIONS } from '../../data/mockCheckoutData';
import { VoucherDropdownSelector } from '../cart/VoucherDropdownSelector';
import { calculateVoucherDiscount, findVoucherByCode } from '../../data/vouchers';
import { getAuthUser } from '../../utils/auth';
import { getAccessToken } from '../../api/client';
import {
  getAddresses,
  addAddress,
  persistAddressesToLocalProfile,
  getProfileShippingAddresses,
} from '../../api/user';
import {
  FALLBACK_VIETNAM_PROVINCES,
  FALLBACK_VIETNAM_DISTRICTS,
  fetchProvinces,
  fetchDistrictsByProvince,
  fetchWardsByDistrict,
} from '../../api/vietnamProvinces';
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

  const profileAddresses = useMemo(() => getProfileShippingAddresses(), []);
  const initialDefaultAddr = selectedAddress || profileAddresses[0];

  const defaultFullName = isKhanh
    ? 'Mai Văn Khánh'
    : initialDefaultAddr?.fullName || user?.alias || user?.name || 'Nguyên Ngọc';
  const defaultPhone = isKhanh
    ? '+84 912 345 678'
    : initialDefaultAddr?.phone || user?.phone || '0916671227';
  const defaultStreet = isKhanh
    ? '123 Nguyễn Trãi, Phường 2'
    : initialDefaultAddr?.street || '215 Đường 138';
  const defaultWard = isKhanh
    ? 'Phường 2'
    : initialDefaultAddr?.ward || 'Phường Tăng Nhơn Phú';
  const initialParsed = parseDistrictAndCity(
    isKhanh ? 'Quận 5, TP. Hồ Chí Minh' : initialDefaultAddr?.city || 'Thành phố Hồ Chí Minh',
    initialDefaultAddr?.district || (isKhanh ? 'Quận 5' : 'TP. Thủ Đức'),
    defaultWard
  );

  // Form input states for address (matching backend ShippingAddressDto)
  const [addressForm, setAddressForm] = useState({
    fullName: defaultFullName,
    phone: defaultPhone,
    street: defaultStreet,
    ward: defaultWard,
    district: initialParsed.district,
    city: isKhanh ? 'TP. Hồ Chí Minh' : initialDefaultAddr?.city || 'Thành phố Hồ Chí Minh',
    country: initialDefaultAddr?.country || 'Vietnam',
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
    return profileAddresses;
  }, [isKhanh, defaultPhone, profileAddresses]);

  const [savedAddressesList, setSavedAddressesList] = useState(fallbackAddressesList);
  const [isAddAddressModalOpen, setIsAddAddressModalOpen] = useState(false);
  const [isSavingNewAddress, setIsSavingNewAddress] = useState(false);
  const [modalError, setModalError] = useState('');
  const [modalSelectedProvince, setModalSelectedProvince] = useState('Thành phố Hồ Chí Minh');
  const [modalProvincesList, setModalProvincesList] = useState(FALLBACK_VIETNAM_PROVINCES);
  const [modalDistrictsList, setModalDistrictsList] = useState(() => FALLBACK_VIETNAM_DISTRICTS[79] || []);
  const [modalWardsList, setModalWardsList] = useState([]);

  // Main checkout form districts and wards
  const [mainDistrictsList, setMainDistrictsList] = useState(() => FALLBACK_VIETNAM_DISTRICTS[79] || []);
  const [mainWardsList, setMainWardsList] = useState([]);

  const [newAddressForm, setNewAddressForm] = useState({
    tag: '',
    fullName: defaultFullName,
    phone: defaultPhone,
    city: 'Thành phố Hồ Chí Minh',
    district: '',
    ward: '',
    street: '',
    isDefault: false,
  });

  // Preload administrative divisions (provinces, districts, wards)
  useEffect(() => {
    let active = true;
    fetchProvinces()
      .then((data) => {
        if (active && Array.isArray(data) && data.length > 0) {
          setModalProvincesList(data);
        }
      })
      .catch(() => {});

    fetchDistrictsByProvince('Thành phố Hồ Chí Minh')
      .then((districts) => {
        if (active && Array.isArray(districts) && districts.length > 0) {
          setModalDistrictsList(districts);
          setMainDistrictsList(districts);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Update main districts list whenever addressForm.city changes
  useEffect(() => {
    let active = true;
    if (!addressForm.city) return () => { active = false; };
    fetchDistrictsByProvince(addressForm.city)
      .then((districts) => {
        if (active && Array.isArray(districts) && districts.length > 0) {
          setMainDistrictsList(districts);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [addressForm.city]);

  // Update main wards list whenever addressForm.district changes
  useEffect(() => {
    let active = true;
    if (addressForm.district) {
      fetchWardsByDistrict(addressForm.district, addressForm.city)
        .then((wards) => {
          if (active && Array.isArray(wards) && wards.length > 0) {
            setMainWardsList(wards);
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [addressForm.district, addressForm.city]);

  const handleModalProvinceChange = async (provinceName) => {
    setModalSelectedProvince(provinceName);
    setNewAddressForm((prev) => ({
      ...prev,
      city: provinceName,
      district: '',
      ward: '',
    }));
    setModalDistrictsList([]);
    setModalWardsList([]);

    if (!provinceName) return;
    try {
      const districts = await fetchDistrictsByProvince(provinceName);
      setModalDistrictsList(districts || []);
    } catch {
      // fallback handled in fetchDistrictsByProvince
    }
  };

  const handleModalDistrictChange = async (districtName) => {
    setNewAddressForm((prev) => ({
      ...prev,
      district: districtName,
      ward: '',
    }));
    setModalWardsList([]);

    if (!districtName) return;
    try {
      const wards = await fetchWardsByDistrict(districtName, modalSelectedProvince);
      setModalWardsList(wards || []);
    } catch {
      // fallback handled in fetchWardsByDistrict
    }
  };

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

  // Handle Saving New Shipping Address (adds to saved list and persists to profile)
  const handleSaveNewAddress = async () => {
    setModalError('');
    if (!newAddressForm.fullName.trim()) {
      setModalError('Vui lòng nhập họ và tên người nhận.');
      return;
    }
    if (!newAddressForm.phone.trim()) {
      setModalError('Vui lòng nhập số điện thoại nhận hàng.');
      return;
    }
    if (!newAddressForm.city.trim()) {
      setModalError('Vui lòng chọn Tỉnh / Thành phố.');
      return;
    }
    if (!newAddressForm.district.trim()) {
      setModalError('Vui lòng chọn Quận / Huyện.');
      return;
    }
    if (!newAddressForm.ward.trim()) {
      setModalError('Vui lòng chọn Phường / Xã.');
      return;
    }
    if (!newAddressForm.street.trim()) {
      setModalError('Vui lòng nhập địa chỉ cụ thể (số nhà, tên đường).');
      return;
    }

    setIsSavingNewAddress(true);
    const fullAddress = [
      newAddressForm.street.trim(),
      newAddressForm.ward.trim(),
      newAddressForm.district.trim(),
      newAddressForm.city.trim(),
    ].filter(Boolean).join(', ');

    const newAddr = {
      id: `addr-${Date.now()}`,
      tag: newAddressForm.tag.trim() || 'Saved Address',
      fullName: newAddressForm.fullName.trim(),
      phone: newAddressForm.phone.trim(),
      street: newAddressForm.street.trim(),
      ward: newAddressForm.ward.trim(),
      district: newAddressForm.district.trim(),
      city: newAddressForm.city.trim(),
      country: 'Vietnam',
      isDefault: Boolean(newAddressForm.isDefault),
      fullAddress,
    };

    try {
      if (getAccessToken()) {
        try {
          const apiRes = await addAddress(newAddr);
          if (apiRes?.id) newAddr.id = apiRes.id;
        } catch {
          // keep local
        }
      }

      const existingList = savedAddressesList || [];
      const updatedList = newAddr.isDefault
        ? [newAddr, ...existingList.map((a) => ({ ...a, isDefault: false }))]
        : [...existingList, newAddr];

      setSavedAddressesList(updatedList);
      persistAddressesToLocalProfile(updatedList, newAddr.isDefault ? fullAddress : null);

      setSelectedAddress(newAddr);
      const nextAddress = {
        fullName: newAddr.fullName,
        phone: newAddr.phone,
        street: newAddr.street,
        ward: newAddr.ward || '',
        district: newAddr.district || '',
        city: newAddr.city,
        country: newAddr.country || 'Vietnam',
        orderNote: addressForm.orderNote,
      };
      setAddressForm(nextAddress);
      if (onRefreshShippingOptions) {
        onRefreshShippingOptions(nextAddress);
      }

      setIsAddAddressModalOpen(false);
      setNewAddressForm({
        tag: '',
        fullName: defaultFullName,
        phone: defaultPhone,
        city: 'Thành phố Hồ Chí Minh',
        district: '',
        ward: '',
        street: '',
        isDefault: false,
      });
      setModalSelectedProvince('Thành phố Hồ Chí Minh');
      fetchDistrictsByProvince('Thành phố Hồ Chí Minh').then((d) => setModalDistrictsList(d || [])).catch(() => {});
      setModalWardsList([]);
      if (window.nexusToast?.success) {
        window.nexusToast.success('Đã thêm và áp dụng địa chỉ giao hàng mới!');
      }
    } catch (err) {
      setModalError(err?.message || 'Có lỗi khi lưu địa chỉ mới.');
    } finally {
      setIsSavingNewAddress(false);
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
              <div className="flex items-center justify-between mb-2.5">
                <label className="text-xs font-semibold text-[#71717A] uppercase tracking-wider block">
                  Saved Addresses ({savedAddressesList.length})
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setModalError('');
                    setIsAddAddressModalOpen(true);
                  }}
                  className="text-xs font-semibold text-[#E46E2E] hover:text-[#CE5E20] flex items-center gap-1 transition-colors cursor-pointer py-1 px-2.5 rounded-lg hover:bg-[#FFF5ED]"
                >
                  <span className="material-symbols-outlined text-[16px]">add_location_alt</span>
                  <span>+ Thêm địa chỉ nhận hàng</span>
                </button>
              </div>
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
                        {[addr.street, addr.ward, addr.district, addr.city].filter(Boolean).join(', ')}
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
                  placeholder="Nguyên Ngọc"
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
                  placeholder="0916671227"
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
                  placeholder="215 Đường 138"
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                  Ward / Commune (Phường / Xã)
                </label>
                <input
                  type="text"
                  list="nexus-main-wards-datalist"
                  value={addressForm.ward || ''}
                  onChange={(e) => setAddressForm({ ...addressForm, ward: e.target.value })}
                  placeholder="Phường Tăng Nhơn Phú"
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all"
                />
                <datalist id="nexus-main-wards-datalist">
                  {mainWardsList.map((w) => (
                    <option key={w.code || w.name} value={w.name} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#71717A] mb-1.5">
                  District (Quận / Huyện) <span className="text-[#E46E2E]">*</span>
                </label>
                <input
                  type="text"
                  required
                  list="nexus-main-districts-datalist"
                  value={addressForm.district || ''}
                  onChange={(e) => setAddressForm({ ...addressForm, district: e.target.value })}
                  placeholder="TP. Thủ Đức"
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all"
                />
                <datalist id="nexus-main-districts-datalist">
                  {mainDistrictsList.map((d) => (
                    <option key={d.code || d.name} value={d.name} />
                  ))}
                </datalist>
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
                  placeholder="Thành phố Hồ Chí Minh"
                  className="w-full h-10 px-3.5 text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all"
                />
                <datalist id="nexus-vietnam-provinces">
                  {modalProvincesList.map((prov) => (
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

      {/* Modal: Add New Shipping Address */}
      {isAddAddressModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl border border-neutral-200 max-w-lg w-full overflow-hidden max-h-[90vh] flex flex-col">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/60">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#FFF0E8] text-[#E46E2E] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">add_location_alt</span>
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-neutral-900">Thêm địa chỉ nhận hàng mới</h3>
                  <p className="text-[11px] text-neutral-500">Lưu vào hồ sơ để sử dụng cho đơn này và các đơn sau</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddAddressModalOpen(false)}
                className="text-neutral-400 hover:text-neutral-600 p-1 rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1 text-xs">
              {modalError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px]">error</span>
                  <span>{modalError}</span>
                </div>
              )}

              {/* Tag / Label */}
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">
                  Nhãn gợi nhớ (Tùy chọn)
                </label>
                <input
                  type="text"
                  value={newAddressForm.tag}
                  onChange={(e) => setNewAddressForm({ ...newAddressForm, tag: e.target.value })}
                  placeholder="VD: Văn phòng làm việc, Nhà riêng, Nhà bố mẹ..."
                  className="w-full h-9 px-3 text-xs rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-[#E46E2E]"
                />
              </div>

              {/* Recipient Name & Phone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    Họ và tên người nhận <span className="text-[#E46E2E]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newAddressForm.fullName}
                    onChange={(e) => setNewAddressForm({ ...newAddressForm, fullName: e.target.value })}
                    placeholder="VD: Nguyên Ngọc"
                    className="w-full h-9 px-3 text-xs rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-[#E46E2E]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    Số điện thoại nhận hàng <span className="text-[#E46E2E]">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={newAddressForm.phone}
                    onChange={(e) => setNewAddressForm({ ...newAddressForm, phone: e.target.value })}
                    placeholder="VD: 0916671227"
                    className="w-full h-9 px-3 text-xs rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-[#E46E2E]"
                  />
                </div>
              </div>

              {/* Province / City */}
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">
                  Tỉnh / Thành phố <span className="text-[#E46E2E]">*</span>
                </label>
                <select
                  required
                  value={modalSelectedProvince}
                  onChange={(e) => handleModalProvinceChange(e.target.value)}
                  className="w-full h-9 px-3 text-xs rounded-xl border border-neutral-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#E46E2E] cursor-pointer"
                >
                  <option value="">-- Chọn Tỉnh / Thành phố --</option>
                  {modalProvincesList.map((p) => (
                    <option key={p.code} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                  {modalSelectedProvince && !modalProvincesList.some((p) => p.name === modalSelectedProvince) && (
                    <option value={modalSelectedProvince}>{modalSelectedProvince}</option>
                  )}
                </select>
              </div>

              {/* District & Ward */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    Quận / Huyện <span className="text-[#E46E2E]">*</span>
                  </label>
                  <select
                    required
                    value={newAddressForm.district}
                    onChange={(e) => handleModalDistrictChange(e.target.value)}
                    disabled={!modalSelectedProvince}
                    className="w-full h-9 px-3 text-xs rounded-xl border border-neutral-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#E46E2E] cursor-pointer disabled:bg-neutral-100 disabled:cursor-not-allowed disabled:text-neutral-400"
                  >
                    <option value="">
                      {modalSelectedProvince
                        ? (modalDistrictsList.length > 0 ? '-- Chọn Quận / Huyện --' : 'Đang tải danh sách...')
                        : '-- Chọn Tỉnh / TP trước --'}
                    </option>
                    {modalDistrictsList.map((d) => (
                      <option key={d.code || d.name} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                    {newAddressForm.district && !modalDistrictsList.some((d) => d.name === newAddressForm.district) && (
                      <option value={newAddressForm.district}>{newAddressForm.district}</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    Phường / Xã <span className="text-[#E46E2E]">*</span>
                  </label>
                  <select
                    required
                    value={newAddressForm.ward}
                    onChange={(e) => setNewAddressForm((prev) => ({ ...prev, ward: e.target.value }))}
                    disabled={!newAddressForm.district}
                    className="w-full h-9 px-3 text-xs rounded-xl border border-neutral-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#E46E2E] cursor-pointer disabled:bg-neutral-100 disabled:cursor-not-allowed disabled:text-neutral-400"
                  >
                    <option value="">
                      {newAddressForm.district
                        ? (modalWardsList.length > 0 ? '-- Chọn Phường / Xã --' : 'Đang tải danh sách...')
                        : '-- Chọn Quận / Huyện trước --'}
                    </option>
                    {modalWardsList.map((w) => (
                      <option key={w.code || w.name} value={w.name}>
                        {w.name}
                      </option>
                    ))}
                    {newAddressForm.ward && !modalWardsList.some((w) => w.name === newAddressForm.ward) && (
                      <option value={newAddressForm.ward}>{newAddressForm.ward}</option>
                    )}
                  </select>
                </div>
              </div>

              {/* Street Address */}
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">
                  Địa chỉ cụ thể (Số nhà, tên đường, tòa nhà) <span className="text-[#E46E2E]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newAddressForm.street}
                  onChange={(e) => setNewAddressForm({ ...newAddressForm, street: e.target.value })}
                  placeholder="VD: 215 Đường 138, Khu phố 3..."
                  className="w-full h-9 px-3 text-xs rounded-xl border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-[#E46E2E]"
                />
              </div>

              {/* Is Default Checkbox */}
              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newAddressForm.isDefault}
                  onChange={(e) => setNewAddressForm({ ...newAddressForm, isDefault: e.target.checked })}
                  className="w-4 h-4 text-[#E46E2E] border-neutral-300 rounded focus:ring-[#E46E2E]"
                />
                <span className="text-xs text-neutral-700 font-medium">Đặt làm địa chỉ nhận hàng mặc định</span>
              </label>
            </div>

            {/* Modal Footer */}
            <div className="p-4 sm:p-5 border-t border-neutral-100 flex items-center justify-end gap-2.5 bg-neutral-50/40">
              <button
                type="button"
                onClick={() => setIsAddAddressModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-xl transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isSavingNewAddress}
                onClick={handleSaveNewAddress}
                className="px-4 py-2 text-xs font-bold text-white bg-[#E46E2E] hover:bg-[#CE5E20] rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSavingNewAddress ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[16px]">check</span>
                    <span>Lưu & Sử dụng địa chỉ này</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
};

export default CheckoutStepForm;
