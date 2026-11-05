import { useState, useMemo } from 'react';
import { CheckoutTopNav } from '../../components/checkout/CheckoutTopNav';
import { CheckoutStepForm } from '../../components/checkout/CheckoutStepForm';
import { CheckoutStepOtpPayment } from '../../components/checkout/CheckoutStepOtpPayment';
import { CheckoutStepSuccess } from '../../components/checkout/CheckoutStepSuccess';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { DEFAULT_CHECKOUT_ITEMS, MOCK_SAVED_ADDRESSES } from '../../data/mockCheckoutData';
import { getCartItems, clearCart } from '../../utils/cart';
import { initiatePayment } from '../../api/payments';

export const CheckoutPage = () => {
  // Step State: 'checkout' (1) | 'otp_payment' (2A) | 'otp_verified' (2B) | 'success' (3)
  const [currentStep, setCurrentStep] = useState('checkout');

  // Order & Form State
  const [selectedAddress, setSelectedAddress] = useState(MOCK_SAVED_ADDRESSES[0]);
  const [deliveryMethod, setDeliveryMethod] = useState('standard');
  const [paymentMethod, setPaymentMethod] = useState('VNPAY');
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
  const [isRedirecting, setIsRedirecting] = useState(false);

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

    if (orderPayload.paymentMethod === 'VNPAY') {
      setIsRedirecting(true);
      const validUuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const existingId = orderPayload.orderId || orderPayload.id;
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
      </main>

      {/* Global Footer */}
      <CatalogFooter />
    </div>
  );
};

export default CheckoutPage;
