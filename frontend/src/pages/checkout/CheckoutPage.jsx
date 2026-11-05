import { isSellerWorkspace } from '../../utils/auth';
import { useState, useMemo } from 'react';
import { CheckoutTopNav } from '../../components/checkout/CheckoutTopNav';
import { CheckoutStepForm } from '../../components/checkout/CheckoutStepForm';
import { CheckoutStepOtpPayment } from '../../components/checkout/CheckoutStepOtpPayment';
import { CheckoutStepSuccess } from '../../components/checkout/CheckoutStepSuccess';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { DEFAULT_CHECKOUT_ITEMS, MOCK_SAVED_ADDRESSES } from '../../data/mockCheckoutData';
import { getCartItems, clearCart } from '../../utils/cart';

export const CheckoutPage = () => {
  const isSeller = isSellerWorkspace();
  // Step State: 'checkout' (1) | 'otp_payment' (2A) | 'otp_verified' (2B) | 'success' (3)
  const [currentStep, setCurrentStep] = useState('checkout');

  // Order & Form State
  const [selectedAddress, setSelectedAddress] = useState(MOCK_SAVED_ADDRESSES[0]);
  const [deliveryMethod, setDeliveryMethod] = useState('standard');
  const [paymentMethod, setPaymentMethod] = useState('OTP_PAY');
  const [orderNote, setOrderNote] = useState('');

  // Cart / Order Items
  const items = useMemo(() => {
    const cart = getCartItems();
    return cart && cart.length > 0 ? cart : DEFAULT_CHECKOUT_ITEMS;
  }, []);

  // Stored Order Payload for OTP & Success steps
  const [completedOrder, setCompletedOrder] = useState(null);
  const [orderId, setOrderId] = useState('#ORD-2026-8829');
  const [transactionId, setTransactionId] = useState('#TXN-849201');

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

  // Handler for submitting Step 1 Checkout Form
  const handleSubmitCheckout = (orderPayload) => {
    const randomOrderNum = Math.floor(1000 + Math.random() * 9000);
    const newOrderId = `#ORD-2026-${randomOrderNum}`;
    const newTxnId = `#TXN-${Math.floor(100000 + Math.random() * 900000)}`;

    setOrderId(newOrderId);
    setTransactionId(newTxnId);
    setCompletedOrder(orderPayload);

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
