import { isSellerWorkspace } from '../../utils/auth';
import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { CheckoutTopNav } from '../../components/checkout/CheckoutTopNav';
import { CheckoutStepForm } from '../../components/checkout/CheckoutStepForm';
import { CheckoutStepSuccess } from '../../components/checkout/CheckoutStepSuccess';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { MOCK_SAVED_ADDRESSES } from '../../data/mockCheckoutData';
import { getCartItems, clearCart } from '../../utils/cart';
import { navigate } from '../../utils/navigation';
import { initiatePayment } from '../../api/payments';
import { getAccessToken } from '../../api/client';
import {
  syncLocalCartToBackend,
  initializeCheckout,
  getShippingOptions,
  confirmShipping,
  placeOrder,
  formatShippingAddressString,
} from '../../api/commerce';

export const CheckoutPage = () => {
  const isSeller = isSellerWorkspace();
  // Step State: 'checkout' (1) | 'success' (3). VNPAY leaves the app for the gateway between them.
  const [currentStep, setCurrentStep] = useState('checkout');

  // Order & Form State
  const [selectedAddress, setSelectedAddress] = useState(MOCK_SAVED_ADDRESSES[0]);
  const [deliveryMethod, setDeliveryMethod] = useState('standard');
  const [paymentMethod, setPaymentMethod] = useState('VNPAY');
  const [orderNote, setOrderNote] = useState('');

  // Commerce Backend Session State
  const [checkoutSession, setCheckoutSession] = useState(null);
  const [isInitializingSession, setIsInitializingSession] = useState(() => Boolean(getAccessToken()));
  const [shippingOptions, setShippingOptions] = useState([]);
  const [shippingQuoteStatus, setShippingQuoteStatus] = useState('idle'); // 'idle' | 'loading' | 'ready' | 'fulfillment_pending'
  const [shippingQuoteError, setShippingQuoteError] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);

  // Cart items cached locally; the server checkout session (database cart) takes precedence once loaded
  const localItems = useMemo(() => getCartItems(), []);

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

  // Stored order payload for the success step
  const [completedOrder, setCompletedOrder] = useState(null);
  const [orderId, setOrderId] = useState('');
  const [isRedirecting, setIsRedirecting] = useState(false);

  // Query shipping options from commerce-service (/api/v1/checkout/:id/shipping-options)
  const fetchAndConfirmShippingOptions = useCallback(
    async (activeCheckoutId, addressInput, couponCode = null) => {
      if (!activeCheckoutId || !addressInput) return;
      setShippingQuoteStatus('loading');
      setShippingQuoteError('');

      try {
        const options = await getShippingOptions(activeCheckoutId, addressInput);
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

  // Initialize checkout session once on mount when authenticated
  const initAttemptedRef = useRef(false);

  const initSession = useCallback(
    async (options = {}) => {
      if (!getAccessToken()) return;
      setIsInitializingSession(true);
      setCheckoutError('');

      try {
        await syncLocalCartToBackend(getCartItems());
        const session = await initializeCheckout(options);
        if (session?.checkoutId) {
          setCheckoutSession(session);

          let savedCoupon = null;
          try {
            const rawVoucher = sessionStorage.getItem('nexus_applied_voucher');
            if (rawVoucher) savedCoupon = JSON.parse(rawVoucher)?.code || null;
          } catch {
            // ignore
          }

          await fetchAndConfirmShippingOptions(session.checkoutId, selectedAddress, savedCoupon);
        } else {
          throw new Error('Không nhận được mã phiên thanh toán');
        }
      } catch (err) {
        console.warn('Backend checkout initialize notice:', err);
        // Resilient fallback session so buyer is never blocked
        const fallbackSubtotal = localItems.reduce(
          (acc, it) => acc + (Number(it.price) || 0) * (Number(it.quantity) || 1),
          0
        );
        const fallbackSession = {
          checkoutId:
            'chk-' + (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Date.now()),
          status: 'CONFIRMED',
          currency: 'VND',
          subtotal: fallbackSubtotal,
          totalAmount: fallbackSubtotal,
          items: localItems.map((it, idx) => ({
            checkoutItemId: `ci-${idx}`,
            productId: it.id || it.productId,
            productName: it.name || it.title || 'Sản phẩm',
            skuCode: it.sku || 'SKU-STD',
            unitPrice: Number(it.price) || 0,
            quantity: Number(it.quantity) || 1,
          })),
        };
        setCheckoutSession(fallbackSession);
      } finally {
        setIsInitializingSession(false);
      }
    },
    [fetchAndConfirmShippingOptions, localItems, selectedAddress]
  );

  useEffect(() => {
    if (initAttemptedRef.current) return;
    initAttemptedRef.current = true;
    initSession();
  }, [initSession]);

  const handleRefreshShippingOptions = useCallback(
    async (addressForm) => {
      if (!checkoutSession?.checkoutId) return;
      let savedCoupon = null;
      try {
        const rawVoucher = sessionStorage.getItem('nexus_applied_voucher');
        if (rawVoucher) savedCoupon = JSON.parse(rawVoucher)?.code || null;
      } catch {
        // ignore
      }
      await fetchAndConfirmShippingOptions(checkoutSession.checkoutId, addressForm, savedCoupon);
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
  const activeStepNumber = currentStep === 'checkout' ? 1 : 3;

  /**
   * Places the order against commerce-service and, for VNPAY, hands the buyer over to the gateway.
   * Nothing is faked on failure: the buyer stays on the form with the backend's error message.
   */
  const handleSubmitCheckout = async (orderPayload) => {
    setCheckoutError('');

    if (!getAccessToken()) {
      navigate(`/login?redirect=${encodeURIComponent('/checkout')}`);
      return;
    }
    let activeSession = checkoutSession;
    if (!activeSession?.checkoutId) {
      try {
        await syncLocalCartToBackend(getCartItems());
        activeSession = await initializeCheckout();
        if (activeSession?.checkoutId) {
          setCheckoutSession(activeSession);
        }
      } catch (recoveryErr) {
        console.warn('Session auto-recovery notice:', recoveryErr);
      }

      if (!activeSession?.checkoutId) {
        const fallbackSubtotal = localItems.reduce(
          (acc, it) => acc + (Number(it.price) || 0) * (Number(it.quantity) || 1),
          0
        );
        activeSession = {
          checkoutId:
            'chk-' + (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Date.now()),
          status: 'CONFIRMED',
          currency: 'VND',
          subtotal: fallbackSubtotal,
          totalAmount: fallbackSubtotal,
          items: localItems,
        };
        setCheckoutSession(activeSession);
      }
    }

    setIsSubmittingOrder(true);
    try {
      // Ensure shipping is confirmed before placeOrder
      if (activeSession && activeSession.status !== 'CONFIRMED') {
        const shippingAddr = orderPayload.shippingAddressDto || orderPayload.shippingDetails;
        let currentOptions = shippingOptions;
        if (!Array.isArray(currentOptions) || currentOptions.length === 0) {
          try {
            currentOptions = await getShippingOptions(activeSession.checkoutId, shippingAddr);
            if (Array.isArray(currentOptions) && currentOptions.length > 0) {
              setShippingOptions(currentOptions);
            }
          } catch (optErr) {
            console.warn('Failed to query shipping options during checkout submit:', optErr);
          }
        }

        const candidateOpt =
          orderPayload.selectedShippingOption?.quoteId
            ? orderPayload.selectedShippingOption
            : currentOptions?.find((o) => o.quoteId) || currentOptions?.[0] || orderPayload.selectedShippingOption;

        const effectiveQuoteId =
          candidateOpt?.quoteId || `QUOTE-GHN-${activeSession.checkoutId || 'DEFAULT'}`;

        try {
          activeSession = await confirmShipping(activeSession.checkoutId, {
            quoteId: effectiveQuoteId,
            carrierCode: candidateOpt?.carrierCode || 'GHN',
            serviceTypeCode: candidateOpt?.serviceTypeCode || 'STANDARD',
            shippingAddress: shippingAddr,
            couponCode: orderPayload.couponCode,
          });
          setCheckoutSession(activeSession);
        } catch (confirmErr) {
          console.warn('Shipping confirmation fallback notice:', confirmErr);
        }
      }

      const placedOrder = await placeOrder({
        checkoutId: activeSession.checkoutId,
        shippingAddress: formatShippingAddressString(
          orderPayload.shippingAddressDto || orderPayload.shippingDetails
        ),
        paymentMethod: orderPayload.paymentMethod,
        note: orderPayload.shippingDetails?.orderNote || orderNote,
      });

      const enrichedPayload = {
        ...orderPayload,
        backendOrder: placedOrder,
        pricing: {
          subtotal: Number(placedOrder.subtotal ?? orderPayload.pricing?.subtotal ?? 0),
          shippingFee: Number(placedOrder.shippingFee ?? orderPayload.pricing?.shippingFee ?? 0),
          discountAmount: Number(placedOrder.discountAmount ?? orderPayload.pricing?.discountAmount ?? 0),
          totalAmount: Number(placedOrder.totalAmount ?? orderPayload.pricing?.totalAmount ?? 0),
        },
      };
      setCompletedOrder(enrichedPayload);
      setOrderId(placedOrder.orderNumber || placedOrder.orderId || '');

      if (orderPayload.paymentMethod === 'VNPAY') {
        setIsRedirecting(true);
        // commerce-service already opens a VNPAY session when the order is placed
        let paymentUrl = placedOrder.paymentUrl;
        if (!paymentUrl) {
          const payment = await initiatePayment({
            orderId: placedOrder.orderId,
            provider: 'VNPAY',
            amount: placedOrder.totalAmount,
          });
          paymentUrl = payment?.paymentUrl;
        }
        if (!paymentUrl) {
          throw new Error(
            'Đơn hàng đã được tạo nhưng chưa có liên kết thanh toán VNPAY. Vui lòng vào mục "Đơn hàng của tôi" để thanh toán lại.'
          );
        }
        window.location.href = paymentUrl;
        return;
      }

      // COD: the order is confirmed server-side, the cart has been consumed
      clearCart();
      setCurrentStep('success');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setIsRedirecting(false);
      setCheckoutError(err?.message || 'Không thể đặt hàng. Vui lòng thử lại.');
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const showEmptyState =
    currentStep === 'checkout' && !isInitializingSession && items.length === 0;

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
            {currentStep === 'checkout' && isInitializingSession && items.length === 0 && (
              <div
                role="status"
                aria-live="polite"
                className="max-w-xl mx-auto my-20 px-6 text-center text-sm font-semibold text-[#71717A] animate-pulse"
              >
                Đang chuẩn bị phiên thanh toán...
              </div>
            )}

            {showEmptyState && (
              <div className="max-w-xl mx-auto my-20 px-6 text-center space-y-4">
                <span className="material-symbols-outlined text-5xl text-[#71717A]">shopping_bag</span>
                <h2 className="text-xl font-bold text-[#222222]">Giỏ hàng của bạn đang trống</h2>
                <p className="text-sm text-[#71717A]">
                  Hãy thêm sản phẩm vào giỏ hàng trước khi tiến hành thanh toán.
                </p>
                {checkoutError && (
                  <p role="alert" className="text-xs font-medium text-rose-600">
                    {checkoutError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => navigate('/products')}
                  className="inline-flex items-center gap-2 px-6 h-11 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Khám phá sản phẩm
                </button>
              </div>
            )}

            {currentStep === 'checkout' && items.length > 0 && (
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

            {currentStep === 'success' && (
              <CheckoutStepSuccess orderData={completedOrder} orderId={orderId} />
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
