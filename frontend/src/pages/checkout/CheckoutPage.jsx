import { isSellerWorkspace, getAuthUser } from '../../utils/auth';
import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { CheckoutTopNav } from '../../components/checkout/CheckoutTopNav';
import { CheckoutStepForm } from '../../components/checkout/CheckoutStepForm';
import { CheckoutStepOtpPayment } from '../../components/checkout/CheckoutStepOtpPayment';
import { CheckoutStepSuccess } from '../../components/checkout/CheckoutStepSuccess';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { DEFAULT_CHECKOUT_ITEMS } from '../../data/mockCheckoutData';
import { getCartItems, clearCart } from '../../utils/cart';
import { initiatePayment } from '../../api/payments';
import { getAccessToken } from '../../api/client';
import { getAddresses } from '../../api/user';
import {
  syncLocalCartToBackend,
  initializeCheckout,
  getShippingOptions,
  confirmShipping,
  placeOrder,
  formatShippingAddressString,
  parseDistrictAndCity,
} from '../../api/commerce';

function getInitialSavedAddress() {
  if (typeof window !== 'undefined') {
    try {
      const sess = window.sessionStorage?.getItem('nexus_user_profile');
      const raw = sess || window.localStorage?.getItem('nexus_user_profile');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.addresses) && parsed.addresses.length > 0) {
          const primary = parsed.addresses.find((a) => a.isDefault) || parsed.addresses[0];
          const parsedDC = parseDistrictAndCity(primary.city || primary.province, primary.district, primary.ward);
          return {
            id: primary.id,
            tag: primary.label || 'Home',
            fullName: primary.recipientName || '',
            phone: primary.phone || primary.phoneNumber || '',
            street: primary.addressLine || primary.streetAddress || '',
            ward: primary.ward || '',
            district: primary.district || parsedDC.district,
            city: parsedDC.city || primary.city || primary.province || '',
            country: primary.country || 'Vietnam',
            isDefault: Boolean(primary.isDefault),
          };
        }
      }
    } catch {
      // ignore
    }
  }
  return null;
}

export const CheckoutPage = () => {
  const isSeller = isSellerWorkspace();
  // Step State: 'checkout' (1) | 'otp_payment' (2A) | 'otp_verified' (2B) | 'success' (3)
  const [currentStep, setCurrentStep] = useState('checkout');

  // Order & Form State
  const [selectedAddress, setSelectedAddress] = useState(getInitialSavedAddress);
  const selectedAddressRef = useRef(selectedAddress);
  useEffect(() => {
    selectedAddressRef.current = selectedAddress;
  }, [selectedAddress]);
  const [deliveryMethod, setDeliveryMethod] = useState('standard');
  const [paymentMethod, setPaymentMethod] = useState('VNPAY');
  const [orderNote, setOrderNote] = useState('');

  // Commerce Backend Session State
  const [checkoutSession, setCheckoutSession] = useState(null);
  const [shippingOptions, setShippingOptions] = useState([]);
  const [shippingQuoteStatus, setShippingQuoteStatus] = useState('idle'); // 'idle' | 'loading' | 'ready' | 'fulfillment_pending'
  const [shippingQuoteError, setShippingQuoteError] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  // Cart / Order Items
  const localItems = useMemo(() => {
    const cart = getCartItems();
    return cart && cart.length > 0 ? cart : DEFAULT_CHECKOUT_ITEMS;
  }, []);

  const items = useMemo(() => {
    if (checkoutSession?.items && checkoutSession.items.length > 0) {
      const localByProduct = new Map(
        localItems.map((li) => [String(li.id || li.productId || '').toLowerCase(), li])
      );
      return checkoutSession.items.map((ci) => {
        const localMatch = localByProduct.get(String(ci.productId || '').toLowerCase());
        return {
          id: ci.productId,
          cartItemId: ci.checkoutItemId || localMatch?.cartItemId || ci.productId,
          name: ci.productName || localMatch?.name || 'Nexus Product',
          variantDescription: ci.variantName || localMatch?.variantDescription || ci.skuCode,
          price: Number(ci.unitPrice ?? localMatch?.price ?? 0),
          quantity: Number(ci.quantity ?? localMatch?.quantity ?? 1),
          thumbnail:
            localMatch?.thumbnail ||
            localMatch?.image ||
            'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=1200&q=80',
          sku: ci.skuCode || localMatch?.sku,
          sellerId: ci.sellerId || localMatch?.sellerId,
        };
      });
    }
    return localItems;
  }, [checkoutSession, localItems]);

  // Stored Order Payload for OTP & Success steps
  const [completedOrder, setCompletedOrder] = useState(null);
  const [orderId, setOrderId] = useState('#ORD-2026-8829');
  const [transactionId, setTransactionId] = useState('#TXN-849201');
  const [isRedirecting, setIsRedirecting] = useState(false);

  // Query shipping options from commerce-service (/api/v1/checkout/:id/shipping-options)
  const fetchAndConfirmShippingOptions = useCallback(
    async (activeCheckoutId, addressInput, couponCode = null, parcelMetrics = null) => {
      if (!activeCheckoutId || !addressInput) return;
      setShippingQuoteStatus('loading');
      setShippingQuoteError('');

      try {
        const options = await getShippingOptions(activeCheckoutId, addressInput, parcelMetrics);
        if (Array.isArray(options) && options.length > 0) {
          setShippingOptions(options);
          setShippingQuoteStatus('ready');
          const defaultOpt = options.find((o) => o.isDefault) || options[0];
          setDeliveryMethod(defaultOpt.id);

          try {
            const confirmed = await confirmShipping(activeCheckoutId, {
              quoteId: defaultOpt.quoteId,
              carrierCode: defaultOpt.carrierCode,
              serviceTypeCode: defaultOpt.serviceTypeCode,
              shippingAddress: addressInput,
              couponCode,
            });
            setCheckoutSession(confirmed);
          } catch (confirmErr) {
            setCheckoutError(confirmErr?.message || '');
          }
        } else {
          setShippingQuoteStatus('fulfillment_pending');
        }
      } catch (err) {
        setShippingQuoteStatus('fulfillment_pending');
        setShippingQuoteError(
          err?.code === 'FULFILLMENT_SERVICE_UNAVAILABLE'
            ? 'Fulfillment Service chưa trả báo giá vận chuyển (FULFILLMENT_SERVICE_UNAVAILABLE). Đang hiển thị phí vận chuyển tiêu chuẩn.'
            : ''
        );
      }
    },
    []
  );

  // Initialize checkout session on mount when authenticated
  useEffect(() => {
    let active = true;
    if (!getAccessToken() && !getAuthUser()) return () => { active = false; };

    const initSession = async () => {
      try {
        await syncLocalCartToBackend(getCartItems());
        const session = await initializeCheckout();
        if (!active || !session?.checkoutId) return;
        setCheckoutSession(session);

        let activeAddress = selectedAddressRef.current;
        try {
          const remoteAddresses = await getAddresses();
          if (active && Array.isArray(remoteAddresses) && remoteAddresses.length > 0) {
            const primary = remoteAddresses.find((a) => a.isDefault) || remoteAddresses[0];
            const parsedDC = parseDistrictAndCity(primary.city || primary.province, primary.district, primary.ward);
            activeAddress = {
              id: primary.id,
              tag: primary.label || 'Home',
              fullName: primary.recipientName || '',
              phone: primary.phone || primary.phoneNumber || '',
              street: primary.addressLine || primary.streetAddress || '',
              ward: primary.ward || '',
              district: primary.district || parsedDC.district,
              city: parsedDC.city || primary.city || primary.province || '',
              country: primary.country || 'Vietnam',
              isDefault: Boolean(primary.isDefault),
            };
            setSelectedAddress(activeAddress);
            selectedAddressRef.current = activeAddress;
          }
        } catch (addrErr) {
          console.warn('Failed to load user address during checkout initialization:', addrErr);
        }

        let savedCoupon = null;
        try {
          const rawVoucher = sessionStorage.getItem('nexus_applied_voucher');
          if (rawVoucher) savedCoupon = JSON.parse(rawVoucher)?.code || null;
        } catch {
          // ignore
        }

        if (activeAddress) {
          await fetchAndConfirmShippingOptions(session.checkoutId, activeAddress, savedCoupon);
        }
      } catch (err) {
        // Keep local checkout form interactive if backend session cannot be initialized
        console.warn('Backend checkout session initialization failed:', err);
      }
    };

    initSession();
    return () => {
      active = false;
    };
  }, [fetchAndConfirmShippingOptions]);

  const handleRefreshShippingOptions = useCallback(
    async (addressForm, parcelMetrics = null) => {
      setSelectedAddress(addressForm);
      if (!checkoutSession?.checkoutId) return;
      let savedCoupon = null;
      try {
        const rawVoucher = sessionStorage.getItem('nexus_applied_voucher');
        if (rawVoucher) savedCoupon = JSON.parse(rawVoucher)?.code || null;
      } catch {
        // ignore
      }
      await fetchAndConfirmShippingOptions(checkoutSession.checkoutId, addressForm, savedCoupon, parcelMetrics);
    },
    [checkoutSession, fetchAndConfirmShippingOptions]
  );

  const handleSelectShippingOption = useCallback(
    async (option, addressForm, appliedVoucher) => {
      if (!checkoutSession?.checkoutId || !option?.quoteId) return;
      try {
        const confirmed = await confirmShipping(checkoutSession.checkoutId, {
          quoteId: option.quoteId,
          carrierCode: option.carrierCode,
          serviceTypeCode: option.serviceTypeCode,
          shippingAddress: addressForm,
          couponCode: appliedVoucher?.code || null,
        });
        setCheckoutSession(confirmed);
        setCheckoutError('');
      } catch (err) {
        setCheckoutError(err?.message || '');
      }
    },
    [checkoutSession]
  );

  const handleVoucherChange = useCallback(
    async (voucher, addressForm, activeDeliveryOption) => {
      if (!checkoutSession?.checkoutId || !activeDeliveryOption?.quoteId) return;
      try {
        const confirmed = await confirmShipping(checkoutSession.checkoutId, {
          quoteId: activeDeliveryOption.quoteId,
          carrierCode: activeDeliveryOption.carrierCode,
          serviceTypeCode: activeDeliveryOption.serviceTypeCode,
          shippingAddress: addressForm,
          couponCode: voucher?.code || null,
        });
        setCheckoutSession(confirmed);
        setCheckoutError('');
      } catch (err) {
        setCheckoutError(err?.message || '');
      }
    },
    [checkoutSession]
  );

  // Numeric step for the Top Nav
  const activeStepNumber = useMemo(() => {
    if (currentStep === 'checkout') return 1;
    if (
      currentStep === 'otp_payment' ||
      currentStep === 'otp_verified' ||
      currentStep === 'qr_payment' ||
      currentStep === 'qr_verified'
    ) {
      return 2;
    }
    return 3;
  }, [currentStep]);

  const transitionToNextStep = (orderPayload, resolvedOrderId, resolvedTxnId) => {
    setOrderId(resolvedOrderId);
    setTransactionId(resolvedTxnId);
    setCompletedOrder(orderPayload);

    if (orderPayload.paymentMethod === 'VNPAY') {
      setIsRedirecting(true);
      const validUuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const existingId =
        orderPayload.orderId ||
        orderPayload.id ||
        orderPayload.backendOrder?.orderId ||
        orderPayload.backendOrder?.id;
      const targetOrderId = validUuidPattern.test(existingId)
        ? existingId
        : (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : 'c9bf9e57-1685-4c89-bafb-ff5af830be8a');
      const totalAmount = orderPayload?.pricing?.totalAmount || 4525000;

      initiatePayment({ orderId: targetOrderId, provider: 'VNPAY', amount: totalAmount })
        .then((res) => {
          if (res?.paymentUrl) {
            window.location.href = res.paymentUrl;
          } else {
            setIsRedirecting(false);
            clearCart();
            setCurrentStep('success');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        })
        .catch((err) => {
          console.warn('Failed to initiate VNPAY session with backend:', err);
          setIsRedirecting(false);
          clearCart();
          setCurrentStep('success');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      return;
    }

    if (orderPayload.paymentMethod === 'OTP_PAY' || orderPayload.paymentMethod === 'QR_PAY') {
      setCurrentStep('otp_payment');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      // Direct success for Card or COD
      clearCart();
      setCurrentStep('success');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Handler for submitting Step 1 Checkout Form
  const handleSubmitCheckout = (orderPayload) => {
    const randomOrderNum = Math.floor(1000 + Math.random() * 9000);
    const fallbackOrderId = `#ORD-2026-${randomOrderNum}`;
    const fallbackTxnId = `#TXN-${Math.floor(100000 + Math.random() * 900000)}`;

    // If no active backend checkout session, transition immediately (preserves synchronous flow & unit tests)
    if (!checkoutSession?.checkoutId) {
      transitionToNextStep(orderPayload, fallbackOrderId, fallbackTxnId);
      return;
    }

    setIsSubmittingOrder(true);
    setCheckoutError('');

    const submitBackendOrder = async () => {
      try {
        // Ensure shipping is confirmed if a real quoteId is available
        const opt = orderPayload.selectedShippingOption;
        if (opt?.quoteId && checkoutSession.status !== 'CONFIRMED') {
          const confirmed = await confirmShipping(checkoutSession.checkoutId, {
            quoteId: opt.quoteId,
            carrierCode: opt.carrierCode,
            serviceTypeCode: opt.serviceTypeCode,
            shippingAddress: orderPayload.shippingAddressDto || orderPayload.shippingDetails,
            couponCode: orderPayload.couponCode,
          });
          setCheckoutSession(confirmed);
        }

        const placedOrder = await placeOrder({
          checkoutId: checkoutSession.checkoutId,
          shippingAddress: formatShippingAddressString(
            orderPayload.shippingAddressDto || orderPayload.shippingDetails
          ),
          paymentMethod: orderPayload.paymentMethod,
          note: orderPayload.shippingDetails?.orderNote || orderNote,
        });

        const realOrderNumber = placedOrder?.orderNumber
          ? String(placedOrder.orderNumber).startsWith('#')
            ? placedOrder.orderNumber
            : `#${placedOrder.orderNumber}`
          : fallbackOrderId;

        const enrichedPayload = {
          ...orderPayload,
          orderId: placedOrder?.orderId,
          id: placedOrder?.orderId,
          backendOrder: placedOrder,
          paymentUrl: placedOrder?.paymentUrl || null,
          pricing: {
            subtotal: Number(placedOrder?.subtotal ?? orderPayload.pricing?.subtotal ?? 0),
            shippingFee: Number(placedOrder?.shippingFee ?? orderPayload.pricing?.shippingFee ?? 0),
            discountAmount: Number(placedOrder?.discountAmount ?? orderPayload.pricing?.discountAmount ?? 0),
            totalAmount: Number(placedOrder?.totalAmount ?? orderPayload.pricing?.totalAmount ?? 0),
          },
        };

        transitionToNextStep(enrichedPayload, realOrderNumber, fallbackTxnId);
      } catch (err) {
        const errorMsg = err?.response?.data?.message || err?.message || 'Không thể tạo đơn hàng. Vui lòng thử lại sau.';
        setCheckoutError(errorMsg);
      } finally {
        setIsSubmittingOrder(false);
      }
    };

    submitBackendOrder();
  };

  // Handler for OTP payment completion
  const handlePaymentVerified = () => {
    // 1. Enter micro-state STEP 2B: OTP_VERIFIED (1.5 seconds)
    setCurrentStep('otp_verified');

    // 2. Transition to STEP 3: ORDER_SUCCESS after 1.5 seconds
    setTimeout(() => {
      clearCart();
      setCurrentStep('success');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 1500);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F5] flex flex-col font-sans text-[#222222] antialiased selection:bg-[#E46E2E]/20 selection:text-[#E46E2E]">
      {/* Shared Header: Checkout Top Navigation with 3-Step Progress */}
      <CheckoutTopNav currentStep={activeStepNumber} />

      {/* Main Multi-Step Checkout Body */}
      <main className="flex-1">
        {isSeller ? (
          <div className="max-w-[800px] mx-auto px-4 py-16 text-center space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/10 text-amber-600 flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-[36px]">storefront</span>
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-ink">Checkout Restricted for Seller Accounts</h2>
              <p className="text-secondary text-sm max-w-md mx-auto leading-relaxed">
                You are currently signed in as a Seller Partner. Purchases are exclusively reserved for Buyer accounts. To purchase items, please log in with a Buyer account or return to your Seller Console.
              </p>
            </div>
            <div className="flex items-center justify-center gap-4 pt-2">
              <a
                href="/seller/products"
                className="px-6 py-2.5 rounded-xl bg-primary text-white font-bold text-sm hover:bg-primary-hover transition-colors inline-flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                <span>Back to Seller Console</span>
              </a>
              <a
                href="/"
                className="px-6 py-2.5 rounded-xl border border-line bg-surface hover:bg-neutral-50 text-ink font-semibold text-sm transition-colors"
              >
                Explore Marketplace
              </a>
            </div>
          </div>
        ) : (
          <>
        {currentStep === 'checkout' && (
          <CheckoutStepForm
            items={items}
            onSubmitCheckout={handleSubmitCheckout}
            selectedAddress={selectedAddress}
            setSelectedAddress={setSelectedAddress}
            deliveryMethod={deliveryMethod}
            setDeliveryMethod={setDeliveryMethod}
            paymentMethod={paymentMethod}
            setPaymentMethod={setPaymentMethod}
            orderNote={orderNote}
            setOrderNote={setOrderNote}
            isRedirecting={isRedirecting}
            checkoutSession={checkoutSession}
            shippingOptions={shippingOptions}
            shippingQuoteStatus={shippingQuoteStatus}
            shippingQuoteError={shippingQuoteError}
            onRefreshShippingOptions={handleRefreshShippingOptions}
            onSelectShippingOption={handleSelectShippingOption}
            onVoucherChange={handleVoucherChange}
            isSubmittingOrder={isSubmittingOrder}
            checkoutError={checkoutError}
          />
        )}

        {(currentStep === 'otp_payment' ||
          currentStep === 'otp_verified' ||
          currentStep === 'qr_payment' ||
          currentStep === 'qr_verified') && (
          <CheckoutStepOtpPayment
            pricing={completedOrder?.pricing}
            onBackToCheckout={() => setCurrentStep('checkout')}
            onPaymentVerified={handlePaymentVerified}
            isVerified={currentStep === 'otp_verified' || currentStep === 'qr_verified'}
            orderRef={`NEXUS ${orderId.replace('#', '')}`}
            consigneePhone={selectedAddress?.phone}
          />
        )}

        {currentStep === 'success' && (
          <CheckoutStepSuccess
            orderData={completedOrder}
            orderId={orderId}
            transactionId={transactionId}
          />
        )}
      </>
        )}
      </main>

      {/* Global Footer */}
      <CatalogFooter />
    </div>
  );
};

export default CheckoutPage;
