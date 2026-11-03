import { useState, useMemo, useEffect } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { CheckoutStepper } from '../../components/cart/CheckoutStepper';
import { CartItemsList } from '../../components/cart/CartItemsList';
import { ShippingAddressForm } from '../../components/cart/ShippingAddressForm';
import { CarrierSelection } from '../../components/cart/CarrierSelection';
import { PaymentEscrowSection } from '../../components/cart/PaymentEscrowSection';
import { OrderSummaryCard } from '../../components/cart/OrderSummaryCard';
import { CheckoutStepQrPayment } from '../../components/checkout/CheckoutStepQrPayment';
import { getCartItems, updateCartQuantity, removeCartItem, removeCartItems, clearCart } from '../../utils/cart';
import { getAuthUser } from '../../utils/auth';

export const ShoppingCartPage = () => {
  // Cart Items State initialized from persistent storage
  const [items, setItems] = useState(() => getCartItems());

  // Listen for storage / cart update events across components/tabs
  useEffect(() => {
    const handleCartSync = () => {
      setItems(getCartItems());
    };
    window.addEventListener('nexus_cart_updated', handleCartSync);
    window.addEventListener('storage', handleCartSync);
    return () => {
      window.removeEventListener('nexus_cart_updated', handleCartSync);
      window.removeEventListener('storage', handleCartSync);
    };
  }, []);

  // Address Form State
  const [addressData, setAddressData] = useState(() => {
    const user = getAuthUser();
    return {
      fullName: user?.fullName || user?.username || 'Alexander Vance',
      phone: user?.phone || '+1 (555) 234-5678',
      street: user?.address || '742 Evergreen Terrace',
      apartment: user?.apartment || 'Apt 4B',
      city: user?.city || 'Springfield',
      state: user?.state || 'OR',
      zipCode: user?.zipCode || '97477',
      country: user?.country || 'United States',
      saveToProfile: true,
    };
  });
  const [selectedSavedAddressId, setSelectedSavedAddressId] = useState('addr-1');
  const [isManualAddress, setIsManualAddress] = useState(false);

  // Carrier State
  const [selectedCarrierId, setSelectedCarrierId] = useState('ghtk-priority');
  const [deliveryNotes, setDeliveryNotes] = useState('');

  // Payment State
  const [paymentMethod, setPaymentMethod] = useState('qr_pay');

  // Coupon State
  const [appliedCoupon, setAppliedCoupon] = useState(null);

  // Order Flow State
  const [isProcessing, setIsProcessing] = useState(false);
  const [orderCompleted, setOrderCompleted] = useState(false);
  const [escrowCertificate, setEscrowCertificate] = useState(null);
  const [isShowingQr, setIsShowingQr] = useState(false);
  const [isQrVerified, setIsQrVerified] = useState(false);
  const [orderId, setOrderId] = useState('#ORD-2026-8829');

  // Shipping Fee Calculation
  const shippingFee = selectedCarrierId === 'ghtk-priority' ? 25.0 : 12.0;

  // Subtotal Calculation
  const subtotal = useMemo(() => {
    return items.reduce((acc, item) => acc + item.price * item.quantity, 0);
  }, [items]);

  // Handlers for cart actions
  const handleUpdateQuantity = (itemId, newQty) => {
    const updated = updateCartQuantity(itemId, newQty);
    setItems(updated);
  };

  const handleRemoveItem = (itemId) => {
    const updated = removeCartItem(itemId);
    setItems(updated);
  };

  const handleRemoveSelected = (itemIds) => {
    const updated = removeCartItems(itemIds);
    setItems(updated);
  };

  const handleClearCart = async () => {
    let ok = true;
    if (window.nexusConfirm) {
      ok = await window.nexusConfirm({
        title: 'Clear Shopping Bag',
        message: 'Are you sure you want to clear all reserved lots and items from your bag?',
        confirmText: 'Clear Bag',
        variant: 'danger',
      });
    } else if (typeof window !== 'undefined' && window.confirm) {
      ok = window.confirm('Are you sure you want to clear your reserved items?');
    }
    if (ok) {
      const updated = clearCart();
      setItems(updated);
    }
  };

  const handleCompleteOrder = () => {
    if (items.length === 0) {
      if (window.nexusToast) {
        window.nexusToast.warning('Your cart is empty. Please add lots or products before checking out.');
      } else {
        alert('Your cart is empty. Please add lots or products before checking out.');
      }
      return;
    }

    if (paymentMethod === 'qr_pay') {
      const randomOrderNum = Math.floor(1000 + Math.random() * 9000);
      setOrderId(`#ORD-2026-${randomOrderNum}`);
      setIsShowingQr(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setIsProcessing(true);
    setTimeout(() => {
      setIsProcessing(false);
      setOrderCompleted(true);
      clearCart();
      setItems([]);
      setEscrowCertificate({
        orderId: `NX-ORD-${Math.floor(100000 + Math.random() * 900000)}`,
        escrowContractHash: `0x${Array.from({ length: 32 }, () =>
          Math.floor(Math.random() * 16).toString(16)
        ).join('')}`,
        totalLocked:
          subtotal -
          (appliedCoupon ? appliedCoupon.discount : 0) +
          shippingFee +
          (subtotal - (appliedCoupon ? appliedCoupon.discount : 0)) * 0.08,
        timestamp: new Date().toUTCString(),
        inspectionDeadline: '7 Business Days Post-Delivery',
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 1200);
  };

  const handleQrPaymentVerified = () => {
    setIsQrVerified(true);
    setTimeout(() => {
      setIsQrVerified(false);
      setIsShowingQr(false);
      setOrderCompleted(true);
      clearCart();
      setItems([]);
      setEscrowCertificate({
        orderId: orderId.replace('#', 'NX-'),
        escrowContractHash: `0x${Array.from({ length: 32 }, () =>
          Math.floor(Math.random() * 16).toString(16)
        ).join('')}`,
        totalLocked:
          subtotal -
          (appliedCoupon ? appliedCoupon.discount : 0) +
          shippingFee +
          (subtotal - (appliedCoupon ? appliedCoupon.discount : 0)) * 0.08,
        timestamp: new Date().toUTCString(),
        inspectionDeadline: '7 Business Days Post-Delivery',
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 1500);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-[#222222] font-sans antialiased flex flex-col selection:bg-[#E46E2E]/20 selection:text-[#E46E2E]">
      {/* Top App Bar Header */}
      <CatalogHeader disableCartAnimation />

      {/* Stepper Banner - only display when checkout has items and is not completed */}
      {items.length > 0 && !orderCompleted && <CheckoutStepper currentStep={2} />}

      {/* Main Checkout Workspace */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-8 py-8 lg:py-12">
        {/* Breadcrumb Context */}
        <div className="flex items-center gap-2 text-xs text-[#71717A] mb-6">
          <a href="/products" className="hover:text-[#E46E2E] transition-colors">
            Catalog & Auctions
          </a>
          <span>/</span>
          <span className="font-semibold text-[#222222]">
            {isShowingQr ? 'VietQR Payment' : 'Shopping Cart & Escrow Checkout'}
          </span>
        </div>

        {isShowingQr ? (
          <CheckoutStepQrPayment
            pricing={{
              totalAmount:
                subtotal -
                (appliedCoupon ? appliedCoupon.discount : 0) +
                shippingFee +
                (subtotal - (appliedCoupon ? appliedCoupon.discount : 0)) * 0.08,
            }}
            onBackToCheckout={() => setIsShowingQr(false)}
            onPaymentVerified={handleQrPaymentVerified}
            isVerified={isQrVerified}
            orderRef={`NEXUS ${orderId.replace('#', '')}`}
          />
        ) : orderCompleted && escrowCertificate ? (
          /* Order Confirmation / Escrow Vault State */
          <div className="max-w-2xl mx-auto bg-white border border-[#E5E5E0] rounded-2xl p-8 sm:p-10 shadow-sm text-center space-y-6 animate-fadeIn">
            <div className="w-16 h-16 rounded-full bg-emerald-50 border-2 border-emerald-500 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
              <span className="material-symbols-outlined text-3xl font-bold">verified_user</span>
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-[#222222]">
                Escrow Vault Successfully Funded
              </h2>
              <p className="text-sm text-[#71717A] leading-relaxed">
                Your payment of{' '}
                <strong className="text-[#222222]">
                  ${escrowCertificate.totalLocked.toFixed(2)} USD
                </strong>{' '}
                has been locked in the Nexus Escrow Smart Vault. Consignors have been notified for white-glove armored dispatch.
              </p>
            </div>

            {/* Escrow Certificate Badge */}
            <div className="p-5 rounded-xl bg-[#FAF9F5] border border-[#E5E5E0] text-left space-y-2.5 text-xs">
              <div className="flex justify-between items-center pb-2 border-b border-[#E5E5E0]">
                <span className="font-bold text-[#222222]">Order Reference</span>
                <span className="font-mono font-bold text-[#E46E2E]">
                  {escrowCertificate.orderId}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#71717A]">Escrow Vault Contract</span>
                <span className="font-mono text-[#71717A] truncate max-w-[200px]" title={escrowCertificate.escrowContractHash}>
                  {escrowCertificate.escrowContractHash.substring(0, 16)}...
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#71717A]">Inspection Guarantee Window</span>
                <span className="font-semibold text-emerald-700">
                  {escrowCertificate.inspectionDeadline}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[#71717A]">Settlement Timestamp</span>
                <span className="text-[#71717A]">{escrowCertificate.timestamp}</span>
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={() => {
                  window.history.pushState({}, '', '/order-tracking');
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }}
                className="px-6 h-11 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white text-xs font-bold transition-all shadow-md hover:shadow-lg cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm">local_shipping</span>
                <span>Track Order & Shipment</span>
              </button>
              <a
                href="/products"
                className="px-6 h-11 rounded-xl border border-[#E5E5E0] hover:border-[#222222] text-xs font-bold text-[#222222] transition-colors cursor-pointer flex items-center justify-center"
              >
                Browse More Catalog Lots
              </a>
            </div>
          </div>
        ) : items.length === 0 ? (
          /* Empty Cart State - Only show empty cart notice, hide checkout forms & summary */
          <div className="max-w-2xl mx-auto bg-white border border-[#E5E5E0] rounded-2xl p-10 sm:p-14 shadow-xs text-center space-y-6 my-8 animate-fadeIn">
            <div className="w-20 h-20 rounded-full bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center mx-auto text-[#71717A] shadow-2xs">
              <span className="material-symbols-outlined text-4xl text-[#71717A]">
                shopping_bag
              </span>
            </div>

            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FAF9F5] border border-[#E5E5E0] text-xs font-semibold text-[#71717A]">
                <span>0 Lots Reserved</span>
              </div>
              <h2 className="text-2xl font-bold text-[#222222]">
                Your cart is currently empty.
              </h2>
              <p className="text-sm text-[#71717A] max-w-md mx-auto leading-relaxed">
                Looks like you haven&apos;t added any items to your cart yet. Browse verified lots and authentic direct purchases with escrow clearance.
              </p>
            </div>

            <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
              <a
                href="/products"
                onClick={(e) => {
                  if (window.nexusNavigate) {
                    e.preventDefault();
                    window.nexusNavigate('/products');
                  }
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 h-12 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white text-sm font-semibold transition-all shadow-md hover:shadow-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">shopping_bag</span>
                <span>Discover Curated Lots & Direct Buy Products →</span>
              </a>
              <a
                href="/auctions"
                onClick={(e) => {
                  if (window.nexusNavigate) {
                    e.preventDefault();
                    window.nexusNavigate('/auctions');
                  }
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 h-12 rounded-xl border border-[#E5E5E0] hover:border-[#222222] text-[#222222] text-sm font-semibold transition-colors cursor-pointer bg-white"
              >
                <span className="material-symbols-outlined text-[18px]">gavel</span>
                <span>Explore Live Auctions</span>
              </a>
            </div>
          </div>
        ) : (
          /* Normal 12-Column Checkout Layout */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left 8 Columns: Form & Item Sections */}
            <div className="lg:col-span-8 space-y-8">
              {/* Section 1: Cart Items */}
              <CartItemsList
                items={items}
                onUpdateQuantity={handleUpdateQuantity}
                onRemoveItem={handleRemoveItem}
                onRemoveSelected={handleRemoveSelected}
                onClearCart={handleClearCart}
              />

              {/* Section 2: Consignee & Shipping Address */}
              <ShippingAddressForm
                formData={addressData}
                onChange={setAddressData}
                selectedSavedId={selectedSavedAddressId}
                onSelectSavedAddress={setSelectedSavedAddressId}
                isEditingManual={isManualAddress}
                onToggleManualEdit={setIsManualAddress}
              />

              {/* Section 3: Carrier Logistics */}
              <CarrierSelection
                selectedCarrierId={selectedCarrierId}
                onSelectCarrier={setSelectedCarrierId}
                deliveryNotes={deliveryNotes}
                onChangeDeliveryNotes={setDeliveryNotes}
              />

              {/* Section 4: Settlement & Escrow Engine */}
              <PaymentEscrowSection
                selectedMethod={paymentMethod}
                onSelectMethod={setPaymentMethod}
              />
            </div>

            {/* Right 4 Columns: Sticky Order Summary */}
            <div className="lg:col-span-4 sticky top-28 space-y-6">
              <OrderSummaryCard
                subtotal={subtotal}
                shippingFee={items.length > 0 ? shippingFee : 0}
                escrowFee={0.0}
                taxRate={0.08}
                appliedCoupon={appliedCoupon}
                onApplyCoupon={setAppliedCoupon}
                onRemoveCoupon={() => setAppliedCoupon(null)}
                onCheckout={handleCompleteOrder}
                isProcessing={isProcessing}
              />
            </div>
          </div>
        )}
      </main>

      {/* Global Footer */}
      <CatalogFooter />
    </div>
  );
};

export default ShoppingCartPage;
