import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  getAddresses,
  deleteAddress as apiDeleteAddress,
  persistAddressesToLocalProfile,
  getProfileShippingAddresses,
  getUserProfile,
  isPickupAddress,
} from '../../api/user';
import { CheckoutAddAddressModal } from './CheckoutAddAddressModal';
import { CheckoutSelectAddressModal } from './CheckoutSelectAddressModal';
import { VoucherDropdownSelector } from '../cart/VoucherDropdownSelector';
import { getAuthUser } from '../../utils/auth';
import { getAccessToken, getRefreshToken } from '../../api/client';
import { calculateParcelMetrics } from '../../api/shipping';
import { buildShippingAddressDto, parseDistrictAndCity } from '../../api/commerce';
import { formatVND } from '../../utils/currency';
import { calculateVoucherDiscount, calculateShippingDiscount, isShippingVoucher } from '../../utils/vouchers';
import { resolveSellerInfo } from '../../utils/seller';
import { navigate } from '../../utils/navigation';
import { Button } from '../ui';
import {
  useDispatch,
  useStore,
  selectCachedSavedAddresses,
  setSavedAddressesCache,
} from '../../store';

// eslint-disable-next-line react-refresh/only-export-components
export const isMockAddress = (addr) => {
  if (!addr) return true;
  const street = String(addr.street || addr.addressLine || addr.streetAddress || '');
  return !street.trim();
};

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
  isInitializingSession = false,
  buyerWallet = null,
  isLoadingWallet = false,
}) => {
  const dispatch = useDispatch();
  const reduxStore = useStore();

  const resolvedParcelMetrics = useMemo(
    () => parcelMetrics || calculateParcelMetrics(items),
    [parcelMetrics, items]
  );

  const user = getAuthUser();
  const profileAddresses = useMemo(() => {
    const cachedRedux = selectCachedSavedAddresses(reduxStore?.getState())?.items;
    if (Array.isArray(cachedRedux) && cachedRedux.length > 0) {
      return cachedRedux;
    }
    return getProfileShippingAddresses();
  }, [reduxStore]);
  const initialDefaultAddr =
    selectedAddress || profileAddresses.find((a) => a.isDefault) || profileAddresses[0] || null;

  const defaultFullName =
    selectedAddress?.fullName ||
    selectedAddress?.recipientName ||
    initialDefaultAddr?.fullName ||
    user?.name ||
    user?.fullName ||
    user?.alias ||
    '';
  const defaultPhone =
    selectedAddress?.phone ||
    selectedAddress?.phoneNumber ||
    initialDefaultAddr?.phone ||
    user?.phone ||
    user?.phoneNumber ||
    '';
  const defaultStreet =
    selectedAddress?.street ||
    selectedAddress?.addressLine ||
    initialDefaultAddr?.street ||
    initialDefaultAddr?.addressLine ||
    '';
  const defaultWard =
    selectedAddress?.ward || initialDefaultAddr?.ward || '';
  const initialParsed = parseDistrictAndCity(
    selectedAddress?.city || selectedAddress?.province || initialDefaultAddr?.city || initialDefaultAddr?.province || '',
    selectedAddress?.district || initialDefaultAddr?.district || '',
    defaultWard
  );

  // Form input states for address (matching backend ShippingAddressDto)
  const [addressForm, setAddressForm] = useState({
    fullName: defaultFullName,
    phone: defaultPhone,
    street: defaultStreet,
    ward: defaultWard,
    district: selectedAddress?.district || initialDefaultAddr?.district || initialParsed.district || '',
    city: selectedAddress?.city || selectedAddress?.province || initialDefaultAddr?.city || initialParsed.city || '',
    country: selectedAddress?.country || initialDefaultAddr?.country || 'Vietnam',
    orderNote: orderNote || '',
  });

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSelectModalOpen, setIsSelectModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState(null);
  const [savedAddressesList, setSavedAddressesList] = useState(() => {
    try {
      const local = Array.isArray(profileAddresses) && profileAddresses.length > 0
        ? profileAddresses
        : getProfileShippingAddresses();
      if (Array.isArray(local) && local.length > 0) {
        return local.filter((a) => !isMockAddress(a));
      }
    } catch {
      // ignore
    }
    return [];
  });

  const savedDeliveryAddresses = useMemo(() => {
    return savedAddressesList.filter((a) => !isPickupAddress(a));
  }, [savedAddressesList]);

  const onRefreshShippingRef = useRef(onRefreshShippingOptions);
  useEffect(() => {
    onRefreshShippingRef.current = onRefreshShippingOptions;
  }, [onRefreshShippingOptions]);

  const selectedAddressRef = useRef(selectedAddress);
  useEffect(() => {
    selectedAddressRef.current = selectedAddress;
  }, [selectedAddress]);

  const defaultFullNameRef = useRef(defaultFullName);
  useEffect(() => {
    defaultFullNameRef.current = defaultFullName;
  }, [defaultFullName]);

  const defaultPhoneRef = useRef(defaultPhone);
  useEffect(() => {
    defaultPhoneRef.current = defaultPhone;
  }, [defaultPhone]);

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
  }, [setSelectedAddress, user?.name, user?.fullName, user?.phone, user?.phoneNumber, orderNote]);

  const handleSelectAddressRef = useRef(handleSelectAddress);
  useEffect(() => {
    handleSelectAddressRef.current = handleSelectAddress;
  }, [handleSelectAddress]);

  const handleOpenEditAddress = (addr) => {
    setEditingAddress(addr);
    setIsSelectModalOpen(false);
    setIsAddModalOpen(true);
  };

  const handleCloseAddModal = () => {
    setIsAddModalOpen(false);
    setEditingAddress(null);
  };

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
      dispatch(setSavedAddressesCache(next));
      return next;
    });
    handleSelectAddress(mappedAddr);
    setIsAddModalOpen(false);
    setEditingAddress(null);
  };

  const handleAddressUpdated = (updatedAddr) => {
    const mappedAddr = {
      ...updatedAddr,
      id: updatedAddr.id || editingAddress?.id,
      tag: updatedAddr.tag || updatedAddr.label || 'Nhà riêng',
      fullName: updatedAddr.fullName || updatedAddr.recipientName || defaultFullName,
      phone: updatedAddr.phone || updatedAddr.phoneNumber || defaultPhone,
      street: updatedAddr.street || updatedAddr.addressLine || '',
      ward: updatedAddr.ward || '',
      district: updatedAddr.district || '',
      city: updatedAddr.city || updatedAddr.province || '',
      country: updatedAddr.country || 'Vietnam',
      isDefault: Boolean(updatedAddr.isDefault),
    };
    setSavedAddressesList((prev) => {
      const next = prev.map((a) =>
        a.id === mappedAddr.id
          ? mappedAddr
          : mappedAddr.isDefault
            ? { ...a, isDefault: false }
            : a
      );
      persistAddressesToLocalProfile(next, mappedAddr.isDefault ? mappedAddr.fullAddress : null);
      dispatch(setSavedAddressesCache(next));
      return next;
    });
    if (selectedAddress?.id === mappedAddr.id || !selectedAddress || mappedAddr.isDefault) {
      handleSelectAddress(mappedAddr);
    }
    setIsAddModalOpen(false);
    setEditingAddress(null);
  };

  const handleDeleteAddress = async (addressId) => {
    try {
      await apiDeleteAddress(addressId);
    } catch (err) {
      console.warn('Lỗi khi xóa địa chỉ qua API:', err);
    }

    setSavedAddressesList((prev) => {
      const next = prev.filter((a) => a.id !== addressId);
      const defaultItem = next.find((a) => a.isDefault) || next[0] || null;
      persistAddressesToLocalProfile(next, defaultItem?.fullAddress || null);
      dispatch(setSavedAddressesCache(next));
      return next;
    });

    if (selectedAddress?.id === addressId) {
      const remaining = savedAddressesList.filter((a) => a.id !== addressId);
      const nextSelected = remaining.find((a) => a.isDefault) || remaining[0] || null;
      if (nextSelected) {
        handleSelectAddress(nextSelected);
      } else {
        setSelectedAddress?.(null);
        setAddressForm((prev) => ({
          ...prev,
          fullName: user?.fullName || user?.name || '',
          phone: user?.phone || user?.phoneNumber || '',
          street: '',
          ward: '',
          district: '',
          city: '',
          postalCode: '',
          deliveryNotes: orderNote || '',
          selectedAddressId: null,
          formattedAddress: '',
        }));
      }
    }
  };

  // Pre-select default address on mount if not already selected
  useEffect(() => {
    if (!selectedAddressRef.current && initialDefaultAddr && !isMockAddress(initialDefaultAddr)) {
      handleSelectAddressRef.current?.(initialDefaultAddr);
    }
  }, [initialDefaultAddr]);

  // Load real saved addresses from User Service strictly once on mount when authenticated
  const hasLoadedAddressesRef = useRef(false);
  useEffect(() => {
    let active = true;
    const hasAuth = Boolean(getAccessToken() || getRefreshToken() || getAuthUser());
    if (!hasAuth) return () => { active = false; };
    if (hasLoadedAddressesRef.current) return () => { active = false; };
    hasLoadedAddressesRef.current = true;

    (async () => {
      try {
        const addrResult = await getAddresses(false);
        if (!active) return;
        let listToUse = Array.isArray(addrResult) ? addrResult : [];

        if (listToUse.length === 0) {
          let freshProfileAddresses = getProfileShippingAddresses();
          if (freshProfileAddresses.length === 0) {
            await getUserProfile().catch(() => null);
            if (!active) return;
            freshProfileAddresses = getProfileShippingAddresses();
          }
          if (freshProfileAddresses.length > 0) {
            listToUse = freshProfileAddresses;
          }
        }

        if (listToUse.length === 0) return;

        const mapped = listToUse.map((addr) => {
          const parsed = parseDistrictAndCity(addr.city || addr.province, addr.district);
          return {
            ...addr,
            id: addr.id,
            tag: addr.label === 'Home' ? 'Nhà riêng' : (addr.label || addr.tag || (addr.isDefault ? 'Địa chỉ mặc định' : 'Địa chỉ đã lưu')),
            fullName: addr.recipientName || addr.fullName || defaultFullNameRef.current,
            phone: addr.phone || addr.phoneNumber || defaultPhoneRef.current,
            street: addr.addressLine || addr.streetAddress || addr.street || '',
            ward: addr.ward || '',
            district: addr.district || parsed.district || '',
            city: addr.city || addr.province || parsed.city || '',
            country: addr.country || 'Vietnam',
            isDefault: Boolean(addr.isDefault),
          };
        });

        const validMapped = mapped.filter((a) => !isMockAddress(a));
        setSavedAddressesList(validMapped);
        dispatch(setSavedAddressesCache(validMapped));
        // Prioritize actual buyer delivery address over seller pickup warehouse
        const deliveryList = validMapped.filter((a) => !isPickupAddress(a));
        const primary = deliveryList.find((a) => a.isDefault) || deliveryList[0] || validMapped.find((a) => a.isDefault) || validMapped[0];
        if (primary && (!selectedAddressRef.current || isMockAddress(selectedAddressRef.current) || selectedAddressRef.current.id === 'addr-primary')) {
          handleSelectAddressRef.current?.(primary);
        }
      } catch {
        if (active) {
          const fallback = getProfileShippingAddresses().filter((a) => !isMockAddress(a));
          if (fallback.length > 0) {
            setSavedAddressesList(fallback);
            dispatch(setSavedAddressesCache(fallback));
            const deliveryFallback = fallback.filter((a) => !isPickupAddress(a));
            const primary = deliveryFallback.find((a) => a.isDefault) || deliveryFallback[0] || fallback.find((a) => a.isDefault) || fallback[0];
            if (primary && (!selectedAddressRef.current || isMockAddress(selectedAddressRef.current))) {
              handleSelectAddressRef.current?.(primary);
            }
          }
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [dispatch]);

  // Also auto-select default address on mount if savedAddressesList already populated from profile cache
  useEffect(() => {
    const deliveryList = savedAddressesList.filter((a) => !isPickupAddress(a));
    if (isMockAddress(selectedAddress) && savedAddressesList.length > 0) {
      const primary = deliveryList.find((a) => a.isDefault) || deliveryList[0] || savedAddressesList.find((a) => a.isDefault) || savedAddressesList[0];
      if (primary && !isMockAddress(primary)) {
        handleSelectAddressRef.current?.(primary);
      }
    } else if (selectedAddress && isPickupAddress(selectedAddress) && deliveryList.length > 0) {
      // Prioritize buyer shipping address over pickup warehouse address at checkout
      const primary = deliveryList.find((a) => a.isDefault) || deliveryList[0];
      if (primary) {
        handleSelectAddressRef.current?.(primary);
      }
    }
  }, [selectedAddress, savedAddressesList]);

  // Voucher states: Separated for Order/Product Voucher and Shipping Voucher (supports applying both simultaneously)
  const [appliedOrderVoucher, setAppliedOrderVoucher] = useState(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = sessionStorage.getItem('nexus_applied_order_voucher');
      if (saved) return JSON.parse(saved);
      const legacy = sessionStorage.getItem('nexus_applied_voucher');
      if (legacy) {
        const parsed = JSON.parse(legacy);
        return !isShippingVoucher(parsed) ? parsed : null;
      }
      return null;
    } catch {
      return null;
    }
  });

  const [appliedShippingVoucher, setAppliedShippingVoucher] = useState(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = sessionStorage.getItem('nexus_applied_shipping_voucher');
      if (saved) return JSON.parse(saved);
      const legacy = sessionStorage.getItem('nexus_applied_voucher');
      if (legacy) {
        const parsed = JSON.parse(legacy);
        return isShippingVoucher(parsed) ? parsed : null;
      }
      return null;
    } catch {
      return null;
    }
  });

  const appliedVoucher = appliedOrderVoucher || appliedShippingVoucher;

  const [appliedVouchersByStore] = useState(() => {
    if (typeof window === 'undefined') return {};
    try {
      const saved = sessionStorage.getItem('nexus_applied_store_vouchers');
      return saved ? JSON.parse(saved) || {} : {};
    } catch {
      return {};
    }
  });

  // Active delivery options: use real carrier quotes from commerce-service
  const availableDeliveryOptions = useMemo(() => {
    if (Array.isArray(shippingOptions) && shippingOptions.length > 0) {
      return shippingOptions;
    }
    return [];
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

  // Shipping discount: ONLY offsets shipping fee, never discounts product subtotal, and cannot exceed shipping fee
  const shippingFeeDiscount = useMemo(() => {
    if (!appliedShippingVoucher || shippingFee <= 0) return 0;
    return calculateShippingDiscount(appliedShippingVoucher, shippingFee);
  }, [appliedShippingVoucher, shippingFee]);

  const effectiveShippingFee = Math.max(0, shippingFee - shippingFeeDiscount);

  // Product/Order voucher discount (applies to subtotal according to voucher scope: PLATFORM, SHOP, CATEGORY, PRODUCT)
  const globalDiscountAmount = useMemo(() => {
    if (!appliedOrderVoucher || subtotal <= 0) return 0;
    return calculateVoucherDiscount(appliedOrderVoucher, items, subtotal);
  }, [appliedOrderVoucher, items, subtotal]);

  const storeVoucherDiscount = useMemo(() => {
    if (!appliedVouchersByStore || !Array.isArray(items) || items.length === 0 || subtotal <= 0) return 0;
    const subtotalByStore = new Map();
    items.forEach((item) => {
      const sellerId = String(item?.sellerId || item?.seller_id || '').trim();
      const explicitStoreName = String(item?.storeName || item?.store_name || item?.sellerName || '').trim();
      const resolved = resolveSellerInfo({
        seller_id: sellerId || undefined,
        storeName: explicitStoreName || undefined,
      });
      const storeName = explicitStoreName || resolved?.name || 'Cửa hàng Nexus';
      const storeKey = sellerId || `store:${storeName.toLowerCase()}`;
      const lineTotal = (Number(item?.price) || 0) * (Number(item?.quantity) || 1);
      subtotalByStore.set(storeKey, (subtotalByStore.get(storeKey) || 0) + lineTotal);
    });

    let totalStoreDiscount = 0;
    subtotalByStore.forEach((storeSubtotal, storeKey) => {
      const voucher = appliedVouchersByStore[storeKey];
      if (!voucher || storeSubtotal <= 0) return;
      totalStoreDiscount += Math.min(calculateVoucherDiscount(voucher, storeSubtotal), storeSubtotal);
    });
    return Math.min(totalStoreDiscount, subtotal);
  }, [appliedVouchersByStore, items, subtotal]);

  const localProductDiscount = useMemo(() => {
    return Math.min(globalDiscountAmount + storeVoucherDiscount, subtotal);
  }, [globalDiscountAmount, storeVoucherDiscount, subtotal]);

  const totalDiscountAmount = localProductDiscount + shippingFeeDiscount;

  const discountAmount =
    checkoutSession?.status === 'CONFIRMED' && Number(checkoutSession?.discountAmount) > 0
      ? Number(checkoutSession.discountAmount)
      : totalDiscountAmount;

  const totalAmount = useMemo(() => {
    if (
      checkoutSession?.status === 'CONFIRMED' &&
      Number(checkoutSession?.totalAmount) > 0 &&
      !appliedOrderVoucher &&
      !appliedShippingVoucher &&
      storeVoucherDiscount === 0
    ) {
      return Number(checkoutSession.totalAmount);
    }
    return Math.max(0, subtotal - localProductDiscount) + effectiveShippingFee;
  }, [checkoutSession, subtotal, localProductDiscount, effectiveShippingFee, appliedOrderVoucher, appliedShippingVoucher, storeVoucherDiscount]);

  const hasValidAddress = Boolean(
    addressForm.street &&
    (addressForm.ward || addressForm.district || addressForm.city) &&
    !isMockAddress(addressForm)
  );

  const isShippingCalculating =
    shippingQuoteStatus === 'loading' ||
    isInitializingSession ||
    (hasValidAddress &&
      shippingQuoteStatus === 'idle' &&
      !shippingQuoteError &&
      availableDeliveryOptions.length === 0);

  const hasRealShippingQuote =
    Boolean(
      (checkoutSession?.status === 'CONFIRMED' && checkoutSession?.shippingFee != null) ||
      (shippingQuoteStatus === 'ready' && availableDeliveryOptions.length > 0)
    );

  const walletAvailableBalance = Number(buyerWallet?.availableBalance ?? 0);
  const isWalletInsufficient =
    paymentMethod === 'WALLET' &&
    !isLoadingWallet &&
    buyerWallet != null &&
    walletAvailableBalance < totalAmount;

  const canSubmit =
    !isRedirecting &&
    !isSubmittingOrder &&
    !isShippingCalculating &&
    !isWalletInsufficient &&
    hasValidAddress &&
    hasRealShippingQuote;

  const handleApplyVoucher = (voucher, type) => {
    const isShip = type === 'SHIPPING' || isShippingVoucher(voucher);
    if (isShip) {
      setAppliedShippingVoucher(voucher);
      try {
        sessionStorage.setItem('nexus_applied_shipping_voucher', JSON.stringify(voucher));
      } catch {
        // ignore
      }
    } else {
      setAppliedOrderVoucher(voucher);
      try {
        sessionStorage.setItem('nexus_applied_order_voucher', JSON.stringify(voucher));
        sessionStorage.setItem('nexus_applied_voucher', JSON.stringify(voucher));
      } catch {
        // ignore
      }
    }
    if (onVoucherChange) {
      onVoucherChange(voucher, addressForm, activeDelivery);
    }
  };

  const handleRemoveVoucher = (type) => {
    if (type === 'SHIPPING') {
      setAppliedShippingVoucher(null);
      try {
        sessionStorage.removeItem('nexus_applied_shipping_voucher');
      } catch {
        // ignore
      }
    } else if (type === 'ORDER') {
      setAppliedOrderVoucher(null);
      try {
        sessionStorage.removeItem('nexus_applied_order_voucher');
        sessionStorage.removeItem('nexus_applied_voucher');
      } catch {
        // ignore
      }
    } else {
      setAppliedShippingVoucher(null);
      setAppliedOrderVoucher(null);
      try {
        sessionStorage.removeItem('nexus_applied_shipping_voucher');
        sessionStorage.removeItem('nexus_applied_order_voucher');
        sessionStorage.removeItem('nexus_applied_voucher');
      } catch {
        // ignore
      }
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
    if (isShippingCalculating || isSubmittingOrder || isRedirecting || isWalletInsufficient) return;
    if (!hasValidAddress) {
      setIsSelectModalOpen(true);
      return;
    }
    if (!hasRealShippingQuote) {
      if (onRefreshShippingOptions) {
        onRefreshShippingOptions(addressForm);
      }
      return;
    }
    const shippingAddressDto = buildShippingAddressDto(addressForm);
    const combinedCouponCode = [appliedShippingVoucher?.code, appliedOrderVoucher?.code].filter(Boolean).join(',') || null;

    onSubmitCheckout({
      shippingDetails: {
        ...addressForm,
        ...shippingAddressDto,
        deliveryMethod: activeDelivery,
      },
      shippingAddressDto,
      selectedShippingOption: activeDelivery,
      couponCode: combinedCouponCode,
      shippingCouponCode: appliedShippingVoucher?.code || null,
      orderCouponCode: appliedOrderVoucher?.code || null,
      paymentMethod,
      cardDetails: null,
      pricing: {
        subtotal,
        shippingFee: effectiveShippingFee,
        originalShippingFee: shippingFee,
        shippingFeeDiscount,
        productDiscount: localProductDiscount,
        discountAmount,
        totalAmount,
      },
      orderItems: items,
    });
  };

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-3.5 pb-28 sm:py-8 lg:py-12 font-sans">
      {checkoutError && (
        <div className="mb-4 sm:mb-6 rounded-xl border border-amber-200 bg-amber-50 px-3.5 sm:px-4 py-2.5 sm:py-3 text-xs text-amber-800 flex items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-amber-600 shrink-0">info</span>
            <span>{checkoutError}</span>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-6 lg:gap-8 items-start">
          {/* Left Column: 7 Cols - Shipping, Delivery & Payment Details */}
          <div className="lg:col-span-7 space-y-3.5 sm:space-y-6">
            {/* Card 1: Shipping Information */}
            <section className="bg-white rounded-2xl border border-[#E5E5E0] p-3.5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between gap-2.5 mb-3.5 sm:mb-5 pb-2.5 sm:pb-3 border-b border-[#E5E5E0]">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center border border-[#E46E2E]/20 shrink-0">
                    <span className="material-symbols-outlined text-[18px] sm:text-[20px]">location_on</span>
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-[#222222] truncate">Thông tin giao hàng</h2>
                    <p className="hidden sm:block text-xs text-[#71717A]">Chọn địa chỉ đã lưu hoặc nhập thông tin người nhận mới.</p>
                  </div>
                </div>
              </div>

              {/* Saved Addresses Section & Selected Address Display */}
              <div className="mb-3.5 sm:mb-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-[#71717A] uppercase tracking-wider">
                    <span className="material-symbols-outlined text-[15px] sm:text-[17px] text-[#E46E2E]">
                      bookmark
                    </span>
                    <span>Địa chỉ đã lưu ({savedDeliveryAddresses.length > 0 ? savedDeliveryAddresses.length : savedAddressesList.length})</span>
                  </div>
                </div>

                {/* Outside Active Delivery Address Banner */}
                {selectedAddress ? (
                  <div className={`p-3 sm:p-4 rounded-xl border relative transition-all shadow-2xs ${
                    isPickupAddress(selectedAddress)
                      ? 'border-amber-400 bg-amber-50/50'
                      : 'border-[#E46E2E] bg-[#FFF8F5]'
                  }`}>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap min-w-0">
                        <span className="text-xs font-bold text-[#222222]">
                          {selectedAddress.tag || selectedAddress.label || (isPickupAddress(selectedAddress) ? 'Kho hàng / Địa chỉ lấy hàng' : 'Nhà riêng')}
                        </span>
                        {isPickupAddress(selectedAddress) ? (
                          <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300">
                            <span className="material-symbols-outlined text-[12px] sm:text-[13px]">warehouse</span>
                            <span>Kho hàng / Địa chỉ lấy hàng (Shop)</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            <span className="material-symbols-outlined text-[12px] sm:text-[13px]">home_pin</span>
                            <span>Địa chỉ giao hàng đã chọn</span>
                          </span>
                        )}
                        {selectedAddress.isDefault && (
                          <span className="text-[10px] font-semibold px-1.5 sm:px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600 border border-neutral-200">
                            Mặc định
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setIsSelectModalOpen(true)}
                        className="px-2.5 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-semibold rounded-lg border border-[#E46E2E]/40 text-[#E46E2E] bg-white hover:bg-[#FFF8F5] transition-colors shrink-0 cursor-pointer shadow-2xs flex items-center gap-1 whitespace-nowrap"
                      >
                        <span className="material-symbols-outlined text-[14px] sm:text-[15px]">sync_alt</span>
                        <span>Thay đổi</span>
                      </button>
                    </div>

                    <div className="space-y-0.5">
                      <p className="text-xs font-bold sm:font-medium text-[#222222]">
                        {selectedAddress.fullName || selectedAddress.recipientName} • {selectedAddress.phone || selectedAddress.phoneNumber}
                      </p>
                      <p className="text-xs text-[#71717A] leading-relaxed">
                        {selectedAddress.fullAddress ||
                          [
                            selectedAddress.street || selectedAddress.addressLine,
                            selectedAddress.ward,
                            selectedAddress.city || selectedAddress.province,
                          ]
                            .filter(Boolean)
                            .join(', ')}
                      </p>

                      {isPickupAddress(selectedAddress) && (
                        <div className="pt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-amber-800 font-medium">
                          <span className="material-symbols-outlined text-[14px]">info</span>
                          <span>Lưu ý: Bạn đang dùng địa chỉ kho của shop để nhận hàng.</span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAddress(null);
                              setIsAddModalOpen(true);
                            }}
                            className="text-[#E46E2E] font-bold hover:underline cursor-pointer"
                          >
                            + Thêm địa chỉ nhận hàng cá nhân
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-4 sm:p-5 rounded-xl border border-dashed border-[#E5E5E0] bg-[#FAFAF8] text-center space-y-2">
                    <span className="material-symbols-outlined text-neutral-400 text-2xl sm:text-3xl">location_off</span>
                    <p className="text-xs text-neutral-600 font-medium">Chưa chọn địa chỉ giao hàng.</p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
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
                        onClick={() => {
                          setEditingAddress(null);
                          setIsAddModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#E46E2E] text-white hover:bg-[#d05d1f] transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[16px]">add</span>
                        <span>Thêm địa chỉ mới</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Order Notes / Delivery Instructions */}
              <div>
                <label className="block text-[11px] sm:text-xs font-semibold text-[#71717A] mb-1.5">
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
                  className="w-full p-2.5 sm:p-3 text-xs sm:text-sm rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all placeholder:text-neutral-400"
                />
              </div>
            </section>

            {/* Card 2: Delivery Method */}
            <section className="bg-white rounded-2xl border border-[#E5E5E0] p-3.5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-3.5 sm:mb-4 pb-2.5 sm:pb-3 border-b border-[#E5E5E0]">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center border border-[#E46E2E]/20 shrink-0">
                    <span className="material-symbols-outlined text-[18px] sm:text-[20px]">local_shipping</span>
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-[#222222] truncate">Phương thức vận chuyển</h2>
                    <p className="hidden sm:block text-xs text-[#71717A]">Biểu phí thời gian thực từ các đơn vị vận chuyển đối tác.</p>
                  </div>
                </div>

                {checkoutSession?.checkoutId && onRefreshShippingOptions && (
                  <button
                    type="button"
                    onClick={() => onRefreshShippingOptions(addressForm)}
                    disabled={shippingQuoteStatus === 'loading'}
                    className="text-[11px] sm:text-xs font-semibold text-[#E46E2E] no-underline hover:opacity-80 flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[15px] sm:text-[16px]">refresh</span>
                    <span>{shippingQuoteStatus === 'loading' ? 'Đang tính phí...' : 'Cập nhật phí vận chuyển'}</span>
                  </button>
                )}
              </div>

              {shippingQuoteStatus === 'loading' && (
                <div className="mb-3.5 sm:mb-4 rounded-xl border border-neutral-200 bg-neutral-50 p-4 sm:p-5 flex flex-col items-center justify-center gap-1.5 sm:gap-2 text-center">
                  <span className="material-symbols-outlined text-[#E46E2E] animate-spin text-2xl">progress_activity</span>
                  <p className="text-xs font-semibold text-neutral-800">Đang tính phí vận chuyển GHN...</p>
                  <p className="text-[11px] text-neutral-500">Đang gửi trọng lượng ({resolvedParcelMetrics.weightKgText}) và kích thước ({resolvedParcelMetrics.dimensionsText}) tới GHN</p>
                </div>
              )}

              {shippingQuoteStatus === 'fulfillment_pending' && (
                <div className="mb-3.5 sm:mb-4 rounded-xl border border-amber-200 bg-amber-50/80 px-3 sm:px-3.5 py-2.5 text-xs text-amber-800 flex items-start gap-2">
                  <span className="material-symbols-outlined text-[16px] text-amber-600 mt-0.5 shrink-0">schedule</span>
                  <div>
                    <p className="font-semibold">Đang chờ API tính phí vận chuyển từ Fulfillment Service</p>
                    <p className="text-[11px] text-amber-700 mt-0.5">
                      {shippingQuoteError ||
                        'Commerce API (/api/v1/checkout/:id/shipping-options) đã kết nối; đang đợi phản hồi tính cước từ GHN.'}
                    </p>
                  </div>
                </div>
              )}

              {shippingQuoteStatus === 'loading' ? (
                <div className="space-y-2.5 py-2">
                  <div className="animate-pulse p-3.5 sm:p-4 rounded-xl border border-neutral-200 bg-neutral-50 flex items-center justify-between">
                    <div className="space-y-2 flex-1">
                      <div className="h-4 bg-neutral-200 rounded w-1/3"></div>
                      <div className="h-3 bg-neutral-200 rounded w-1/2"></div>
                    </div>
                    <div className="h-4 bg-neutral-200 rounded w-16"></div>
                  </div>
                  <div className="animate-pulse p-3.5 sm:p-4 rounded-xl border border-neutral-200 bg-neutral-50 flex items-center justify-between">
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
              ) : availableDeliveryOptions.length === 0 ? (
                <div className="p-4 sm:p-5 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 text-center space-y-2.5">
                  <span className="material-symbols-outlined text-neutral-400 text-2xl">local_shipping</span>
                  <p className="text-xs font-semibold text-neutral-800">Chưa có bảng giá vận chuyển</p>
                  <p className="text-[11px] text-neutral-500 max-w-sm mx-auto">
                    {shippingQuoteError || 'Vui lòng chọn hoặc nhập địa chỉ nhận hàng để GHN tính toán cước phí chính xác theo kiện hàng.'}
                  </p>
                  {onRefreshShippingOptions && (
                    <button
                      type="button"
                      onClick={() => onRefreshShippingOptions(addressForm)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#E46E2E] text-white hover:bg-[#ce5e20] transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]">refresh</span>
                      <span>Tính phí vận chuyển GHN</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5 sm:space-y-3">
                  {availableDeliveryOptions.map((opt) => {
                    const isSelected = deliveryMethod === opt.id || deliveryMethod === opt.quoteId;
                    return (
                      <label
                        key={opt.quoteId || opt.id}
                        className={`flex items-start justify-between gap-2.5 p-3 sm:p-4 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                            : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 sm:gap-3.5 min-w-0 flex-1">
                          <input
                            type="radio"
                            name="deliveryMethod"
                            value={opt.id || opt.quoteId}
                            checked={isSelected}
                            onChange={() => handleDeliveryOptionChange(opt)}
                            className="mt-0.5 sm:mt-1 h-4 w-4 text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E] shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                              <span className="text-xs sm:text-sm font-bold text-[#222222] leading-snug">{opt.name || opt.serviceTypeName}</span>
                              {opt.estimate && (
                                <span className="text-[10px] sm:text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap shrink-0">
                                  {opt.estimate}
                                </span>
                              )}
                            </div>
                            {opt.description && (
                              <p className="text-[11px] sm:text-xs text-[#71717A] mt-0.5 sm:mt-1 leading-relaxed">{opt.description}</p>
                            )}
                            <p className="text-[11px] text-[#71717A] mt-0.5 sm:mt-1 font-medium">
                              Đơn vị vận chuyển: {opt.carrier || opt.carrierName || 'GHN'}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs sm:text-sm font-extrabold sm:font-bold text-[#E46E2E] sm:text-[#222222] whitespace-nowrap shrink-0 tabular-nums">
                          {formatVND(opt.price)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Card 3: Payment Method */}
            <section className="bg-white rounded-2xl border border-[#E5E5E0] p-3.5 sm:p-6 shadow-xs">
              <div className="flex items-center gap-2.5 sm:gap-3 mb-3.5 sm:mb-5 pb-2.5 sm:pb-3 border-b border-[#E5E5E0]">
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center border border-[#E46E2E]/20 shrink-0">
                  <span className="material-symbols-outlined text-[18px] sm:text-[20px]">account_balance_wallet</span>
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-[#222222] truncate">Phương thức thanh toán</h2>
                  <p className="hidden sm:block text-xs text-[#71717A]">Chọn cổng thanh toán trực tuyến VNPAY, Ví NEXUS hoặc thanh toán tiền mặt khi nhận hàng.</p>
                </div>
              </div>

              <div className="space-y-2.5 sm:space-y-3.5">
                {/* Option 1: VNPAY Gateway (Default & Recommended) */}
                <div
                  onClick={() => setPaymentMethod('VNPAY')}
                  className={`p-3 sm:p-4 rounded-xl border transition-all cursor-pointer ${
                    paymentMethod === 'VNPAY'
                      ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                      : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 sm:gap-3.5 min-w-0 flex-1">
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="VNPAY"
                        checked={paymentMethod === 'VNPAY'}
                        onChange={() => setPaymentMethod('VNPAY')}
                        className="mt-0.5 sm:mt-1 h-4 w-4 text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span className="text-xs sm:text-sm font-bold text-[#222222] leading-snug">
                            Cổng thanh toán VNPAY (ATM / QR Code / Visa / Napas)
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E46E2E] text-white tracking-wide uppercase whitespace-nowrap shrink-0">
                            Khuyên dùng
                          </span>
                        </div>
                        <p className="text-[11px] sm:text-xs text-[#71717A] mt-1 leading-relaxed">
                          Chuyển hướng an toàn tới Cổng thanh toán VNPAY Sandbox. Quét mã VietQR hoặc thanh toán thẻ ngân hàng.
                        </p>
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-blue-600 text-[20px] sm:text-[24px] shrink-0">
                      credit_card
                    </span>
                  </div>
                </div>

                {/* Option 2: COD */}
                <div
                  onClick={() => setPaymentMethod('COD')}
                  className={`p-3 sm:p-4 rounded-xl border transition-all cursor-pointer ${
                    paymentMethod === 'COD'
                      ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                      : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 sm:gap-3.5 min-w-0 flex-1">
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="COD"
                        checked={paymentMethod === 'COD'}
                        onChange={() => setPaymentMethod('COD')}
                        className="mt-0.5 sm:mt-1 h-4 w-4 text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="text-xs sm:text-sm font-bold text-[#222222] block leading-snug">Thanh toán khi nhận hàng (COD)</span>
                        <p className="text-[11px] sm:text-xs text-[#71717A] mt-0.5 leading-relaxed">Thanh toán tiền mặt trực tiếp sau khi đồng kiểm sản phẩm khi nhận hàng.</p>
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-[#71717A] text-[20px] sm:text-[24px] shrink-0">
                      payments
                    </span>
                  </div>
                </div>

                {/* Option 3: NEXUS Buyer Wallet */}
                <div
                  onClick={() => setPaymentMethod('WALLET')}
                  className={`p-3 sm:p-4 rounded-xl border transition-all cursor-pointer ${
                    paymentMethod === 'WALLET'
                      ? 'border-[#E46E2E] bg-[#FFF8F5] ring-1 ring-[#E46E2E]/30'
                      : 'border-[#E5E5E0] hover:border-neutral-300 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 sm:gap-3.5 min-w-0 flex-1">
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="WALLET"
                        checked={paymentMethod === 'WALLET'}
                        onChange={() => setPaymentMethod('WALLET')}
                        className="mt-0.5 sm:mt-1 h-4 w-4 text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span className="text-xs sm:text-sm font-bold text-[#222222] leading-snug">
                            Ví NEXUS (Ví Mua Hàng)
                          </span>
                          <span className="text-[10px] sm:text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap shrink-0">
                            {isLoadingWallet
                              ? 'Đang tải số dư...'
                              : buyerWallet != null
                                ? `Số dư khả dụng: ${formatVND(walletAvailableBalance)}`
                                : 'Thanh toán nhanh qua ví'}
                          </span>
                        </div>
                        <p className="text-[11px] sm:text-xs text-[#71717A] mt-1 leading-relaxed">
                          Thanh toán tức thì từ số dư Ví Mua Hàng NEXUS. Tiền được bảo vệ ký quỹ cho đến khi bạn xác nhận nhận hàng.
                        </p>
                        {isWalletInsufficient && (
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-red-600 font-medium">
                            <span>
                              Số dư ví không đủ (còn thiếu {formatVND(Math.max(0, totalAmount - walletAvailableBalance))}).
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate('/wallet');
                              }}
                              className="underline font-bold text-[#E46E2E] hover:text-[#c95b20] cursor-pointer"
                            >
                              Nạp tiền vào ví
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-[#E46E2E] text-[20px] sm:text-[24px] shrink-0">
                      account_balance_wallet
                    </span>
                  </div>
                </div>
              </div>

              {/* Payment Button: Fixed bottom action bar on mobile (<lg), inline under Payment Method on desktop (lg+) */}
              <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E5E5E0] px-3.5 py-3 shadow-[0_-8px_24px_rgba(0,0,0,0.06)] lg:static lg:bg-transparent lg:backdrop-blur-none lg:px-0 lg:py-0 lg:pt-4 lg:mt-4 lg:shadow-none">
                <Button
                  type="submit"
                  disabled={!canSubmit}
                  className="w-full h-11 sm:h-12 rounded-xl font-bold text-xs sm:text-sm tracking-wide flex items-center justify-center gap-2 shadow-md hover:shadow-lg disabled:bg-neutral-200 disabled:text-neutral-500 disabled:border-neutral-200 disabled:shadow-none disabled:opacity-100 disabled:cursor-not-allowed"
                >
                  {isRedirecting ? (
                    <>
                      <span className="material-symbols-outlined text-[18px] sm:text-[20px] animate-spin">progress_activity</span>
                      <span>Đang chuyển hướng tới VNPAY Sandbox...</span>
                    </>
                  ) : isSubmittingOrder ? (
                    <>
                      <span className="material-symbols-outlined text-[18px] sm:text-[20px] animate-spin">progress_activity</span>
                      <span>Đang xử lý đặt hàng...</span>
                    </>
                  ) : isShippingCalculating ? (
                    <>
                      <span className="material-symbols-outlined text-[18px] sm:text-[20px] animate-spin">progress_activity</span>
                      <span>Đang tính phí vận chuyển...</span>
                    </>
                  ) : !hasValidAddress ? (
                    <>
                      <span className="material-symbols-outlined text-[18px] sm:text-[20px]">location_on</span>
                      <span>Vui lòng chọn địa chỉ giao hàng</span>
                    </>
                  ) : !hasRealShippingQuote ? (
                    <>
                      <span className="material-symbols-outlined text-[18px] sm:text-[20px]">error_outline</span>
                      <span>Chưa thể lấy cước vận chuyển</span>
                    </>
                  ) : isWalletInsufficient ? (
                    <>
                      <span className="material-symbols-outlined text-[18px] sm:text-[20px]">account_balance_wallet</span>
                      <span>Số dư Ví NEXUS không đủ</span>
                    </>
                  ) : paymentMethod === 'VNPAY' ? (
                    <>
                      <span className="material-symbols-outlined text-[18px] sm:text-[20px]">open_in_new</span>
                      <span>{`Thanh toán qua VNPAY • ${formatVND(totalAmount)}`}</span>
                    </>
                  ) : paymentMethod === 'WALLET' ? (
                    <>
                      <span className="material-symbols-outlined text-[18px] sm:text-[20px]">account_balance_wallet</span>
                      <span>{`Thanh toán bằng Ví NEXUS • ${formatVND(totalAmount)}`}</span>
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-[18px] sm:text-[20px]">check_circle</span>
                      <span>{`Đặt hàng • ${formatVND(totalAmount)}`}</span>
                    </>
                  )}
                </Button>
                <div className="hidden lg:flex mt-3 items-center justify-center gap-1.5 text-[11px] text-[#71717A]">
                  <span className="material-symbols-outlined text-[14px] text-emerald-600">verified_user</span>
                  <span>Khoản tiền được bảo vệ an toàn trong tài khoản ký quỹ NEXUS cho đến khi bạn xác nhận nhận hàng.</span>
                </div>
              </div>
            </section>
          </div>

          {/* Right Column: 5 Cols - Sticky Order Summary Card */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-3.5 sm:space-y-6">
            <div className="bg-white rounded-2xl border border-[#E5E5E0] p-3.5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between pb-3 sm:pb-4 border-b border-[#E5E5E0]">
                <h2 className="text-sm sm:text-base font-bold text-[#222222]">Tóm tắt đơn hàng</h2>
                <span className="text-[11px] sm:text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#FAF9F5] border border-[#E5E5E0] text-[#71717A]">
                  {items.length} sản phẩm
                </span>
              </div>

              {/* Item List Compact Preview */}
              <div className="divide-y divide-[#E5E5E0] max-h-56 overflow-y-auto pr-1 my-2.5 sm:my-3">
                {items.map((item) => (
                  <div key={item.cartItemId || item.id} className="py-2.5 sm:py-3 flex items-center justify-between gap-2.5 sm:gap-3">
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <img
                        loading="lazy"
decoding="async"
src={item.thumbnail || item.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80'}
                        alt={item.name}
                        className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl object-cover bg-[#FAF9F5] border border-[#E5E5E0] shrink-0"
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
                          Số lượng: {item.quantity}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] text-[#71717A] whitespace-nowrap tabular-nums">
                        {formatVND(Number(item.price) || 0)}
                      </p>
                      <p className="text-xs font-bold text-[#222222] whitespace-nowrap tabular-nums mt-0.5">
                        {formatVND((Number(item.price) || 0) * (Number(item.quantity) || 1))}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Cost Breakdown (matches ShoppingCartPage summary) */}
              <div className="space-y-2.5 sm:space-y-3 pt-3.5 sm:pt-4 border-t border-[#E5E5E0] text-xs mb-4 sm:mb-5">
                <div className="flex items-center justify-between text-[#71717A]">
                  <span>Tạm tính</span>
                  <span className="font-bold text-[#222222] tabular-nums text-xs sm:text-sm">
                    {formatVND(subtotal)}
                  </span>
                </div>

                {/* Product/Order voucher discount */}
                {appliedOrderVoucher && globalDiscountAmount > 0 && (
                  <div className="flex items-center justify-between text-[#71717A] gap-2">
                    <span className="flex items-center gap-1 min-w-0 truncate">
                      <span className="material-symbols-outlined text-[14px] text-[#E46E2E] shrink-0">sell</span>
                      <span className="truncate">Mã giảm giá <span>{appliedOrderVoucher.code}</span></span>
                    </span>
                    <span className="font-semibold tabular-nums text-rose-600 shrink-0">
                      -{formatVND(globalDiscountAmount)}
                    </span>
                  </div>
                )}

                {/* Store voucher discount */}
                {storeVoucherDiscount > 0 && (
                  <div className="flex items-center justify-between text-[#71717A]">
                    <span>Voucher cửa hàng</span>
                    <span className="font-semibold tabular-nums text-rose-600">
                      -{formatVND(storeVoucherDiscount)}
                    </span>
                  </div>
                )}

                {!appliedOrderVoucher && storeVoucherDiscount === 0 && localProductDiscount > 0 && (
                  <div className="flex items-center justify-between text-[#71717A]">
                    <span>Giảm giá sản phẩm</span>
                    <span className="font-semibold tabular-nums text-rose-600">
                      -{formatVND(localProductDiscount)}
                    </span>
                  </div>
                )}

                {/* Shipping Fee */}
                <div className="flex items-center justify-between text-[#71717A] gap-2">
                  <span>Phí vận chuyển</span>
                  {isShippingCalculating ? (
                    <span className="text-amber-600 font-medium flex items-center gap-1 text-[11px]">
                      <span className="material-symbols-outlined text-[13px] animate-spin">progress_activity</span>
                      Đang tính phí...
                    </span>
                  ) : !hasValidAddress ? (
                    <span className="text-neutral-400 text-[11px] font-normal">Chưa chọn địa chỉ</span>
                  ) : !hasRealShippingQuote ? (
                    <span className="text-rose-600 text-[11px] font-medium flex items-center gap-1">
                      <span className="material-symbols-outlined text-[13px]">warning</span>
                      Chưa lấy được cước
                    </span>
                  ) : shippingFeeDiscount > 0 ? (
                    <span className="font-semibold text-[#222222] tabular-nums flex items-center gap-1.5">
                      <span className="line-through text-neutral-400 font-normal">{formatVND(shippingFee)}</span>
                      <span className="text-emerald-700">{formatVND(effectiveShippingFee)}</span>
                    </span>
                  ) : shippingFee > 0 ? (
                    <span className="font-semibold text-[#222222] tabular-nums">
                      {formatVND(shippingFee)}
                    </span>
                  ) : (
                    <span className="font-semibold text-emerald-600">0 đ (Miễn phí)</span>
                  )}
                </div>

                {/* Shipping Voucher Discount */}
                {appliedShippingVoucher && shippingFeeDiscount > 0 && (
                  <div className="flex items-center justify-between text-emerald-700 bg-emerald-50 px-2.5 py-1.5 rounded-lg border border-emerald-200 text-xs gap-2">
                    <span className="flex items-center gap-1 font-medium min-w-0 truncate">
                      <span className="material-symbols-outlined text-[14px] text-emerald-600 shrink-0">local_shipping</span>
                      <span className="truncate">Giảm phí vận chuyển <span>{appliedShippingVoucher.code}</span></span>
                    </span>
                    <span className="font-bold tabular-nums shrink-0">
                      -{formatVND(shippingFeeDiscount)}
                    </span>
                  </div>
                )}
              </div>

              {/* Voucher Promo Code Dropdown Selector */}
              <div className="pt-3.5 sm:pt-4 border-t border-[#E5E5E0] mb-4 sm:mb-5">
                <VoucherDropdownSelector
                  items={items}
                  subtotal={subtotal}
                  shippingFee={shippingFee}
                  appliedVoucher={appliedVoucher}
                  appliedOrderVoucher={appliedOrderVoucher}
                  appliedShippingVoucher={appliedShippingVoucher}
                  onApplyVoucher={handleApplyVoucher}
                  onApplyOrderVoucher={(v) => handleApplyVoucher(v, 'ORDER')}
                  onApplyShippingVoucher={(v) => handleApplyVoucher(v, 'SHIPPING')}
                  onRemoveVoucher={handleRemoveVoucher}
                  onRemoveOrderVoucher={() => handleRemoveVoucher('ORDER')}
                  onRemoveShippingVoucher={() => handleRemoveVoucher('SHIPPING')}
                  showAppliedPill={false}
                />
              </div>

              {/* Total Payment Due */}
              <div className="pt-3.5 sm:pt-4 border-t border-[#E5E5E0] flex justify-between items-baseline gap-2">
                <div className="min-w-0">
                  <span className="text-[11px] sm:text-xs uppercase font-bold text-[#71717A] tracking-wider block">
                    Tổng thanh toán
                  </span>
                  <span className="text-[10px] sm:text-[11px] text-[#71717A]">Đã bao gồm thuế & bảo vệ ký quỹ</span>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-lg sm:text-2xl font-extrabold text-[#E46E2E] tabular-nums">
                    {isShippingCalculating ? (
                      <span className="text-xs sm:text-sm font-medium text-amber-600 animate-pulse">Đang tính tổng...</span>
                    ) : !hasRealShippingQuote ? (
                      <span className="text-xs sm:text-sm font-medium text-neutral-400">Chưa có cước phí</span>
                    ) : (
                      formatVND(totalAmount)
                    )}
                  </span>
                </div>
              </div>

              <div className="mt-3.5 sm:mt-4 pt-3 border-t border-[#E5E5E0] flex items-center justify-center gap-1.5 text-[11px] text-[#71717A]">
                <span className="material-symbols-outlined text-[14px] text-emerald-600 shrink-0">verified_user</span>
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
        onOpenAddAddressModal={() => {
          setEditingAddress(null);
          setIsAddModalOpen(true);
        }}
        onEditAddress={handleOpenEditAddress}
        onDeleteAddress={handleDeleteAddress}
        shippingOnly={true}
        mode="checkout"
      />

      {/* Modal to add new or edit address directly to database (with Interactive Map Picker) */}
      <CheckoutAddAddressModal
        isOpen={isAddModalOpen}
        onClose={handleCloseAddModal}
        onAddressAdded={handleAddressAdded}
        onAddressUpdated={handleAddressUpdated}
        onDeleteAddress={handleDeleteAddress}
        addressToEdit={editingAddress}
        defaultRecipient={addressForm.fullName}
        defaultPhone={addressForm.phone}
        defaultCity={addressForm.city}
        defaultAddressLine={addressForm.street}
        shippingOnly={true}
        mode="checkout"
      />
    </div>
  );
};

export default CheckoutStepForm;
