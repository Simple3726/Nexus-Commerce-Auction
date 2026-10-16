import { useState, useMemo } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { CheckoutStepper } from '../../components/cart/CheckoutStepper';
import { CartItemsList } from '../../components/cart/CartItemsList';
import { ShippingAddressForm } from '../../components/cart/ShippingAddressForm';
import { CarrierSelection } from '../../components/cart/CarrierSelection';
import { PaymentEscrowSection } from '../../components/cart/PaymentEscrowSection';
import { OrderSummaryCard } from '../../components/cart/OrderSummaryCard';

// Initial Mock Cart Items matching Stitch Warm Editorial aesthetic
const INITIAL_CART_ITEMS = [
  {
    id: 'cart-item-1',
    name: 'Planar Magnetic Audiophile Studio Reference Headphones',
    thumbnail: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500&auto=format&fit=crop&q=80',
    price: 850.0,
    quantity: 1,
    isAuction: true,
    badge: 'AUCTION WIN',
    sku: 'NX-AUCT-8821',
    variantDescription: 'Matte Obsidian / Open-Back / Serial #042/100',
    hammerDate: 'Oct 12, 2026',
  },
  {
    id: 'cart-item-2',
    name: 'Leica M11 Rangefinder Camera Body – Silver Chrome Edition',
    thumbnail: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=500&auto=format&fit=crop&q=80',
    price: 800.0,
    quantity: 1,
    isAuction: false,
    badge: 'RETAIL BUY',
    sku: 'NX-RETAIL-4402',
    variantDescription: '60MP Full-Frame BSI Sensor / M-Mount / Mint In Box',
  },
];

export const ShoppingCartPage = () => {
  // Cart Items State
  const [items, setItems] = useState(INITIAL_CART_ITEMS);

  // Address Form State
  const [addressData, setAddressData] = useState({
    fullName: 'Alexander Vance',
    phone: '+1 (555) 234-5678',
    street: '742 Evergreen Terrace',
    apartment: 'Apt 4B',
    city: 'Springfield',
    state: 'OR',
    zipCode: '97477',
    country: 'United States',
    saveToProfile: true,
  });
  const [selectedSavedAddressId, setSelectedSavedAddressId] = useState('addr-1');
  const [isManualAddress, setIsManualAddress] = useState(false);

  // Carrier State
  const [selectedCarrierId, setSelectedCarrierId] = useState('ghtk-priority');
  const [deliveryNotes, setDeliveryNotes] = useState('');

  // Payment State
  const [paymentMethod, setPaymentMethod] = useState('vault');
  const [cardDetails, setCardDetails] = useState({
    cardNumber: '•••• •••• •••• 4242',
    cardName: 'Alexander Vance',
    expiry: '12/28',
    cvv: '•••',
    postalCode: '97477',
  });

  // Coupon State
  const [appliedCoupon, setAppliedCoupon] = useState(null);

  // Order Flow State
  const [isProcessing, setIsProcessing] = useState(false);
  const [orderCompleted, setOrderCompleted] = useState(false);
  const [escrowCertificate, setEscrowCertificate] = useState(null);

  // Shipping Fee Calculation
  const shippingFee = selectedCarrierId === 'ghtk-priority' ? 25.0 : 12.0;

  // Subtotal Calculation
  const subtotal = useMemo(() => {
    return items.reduce((acc, item) => acc + item.price * item.quantity, 0);
  }, [items]);

  // Handlers for cart actions
  const handleUpdateQuantity = (itemId, newQty) => {
    setItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, quantity: newQty } : item))
    );
  };

  const handleRemoveItem = (itemId) => {
    setItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const handleClearCart = () => {
    if (window.confirm('Are you sure you want to clear your reserved items?')) {
      setItems([]);
    }
  };

  const handleCompleteOrder = () => {
    if (items.length === 0) {
      alert('Your cart is empty. Please add lots or products before checking out.');
      return;
    }

    setIsProcessing(true);
    setTimeout(() => {
      setIsProcessing(false);
      setOrderCompleted(true);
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
    }, 1200);
  };

  return (
    <div className="min-h-screen bg-background text-on-surface antialiased flex flex-col selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* Top App Bar Header */}
      <CatalogHeader cartCount={items.length} />

      {/* Stepper Banner */}
      <CheckoutStepper currentStep={2} />

      {/* Main Checkout Workspace */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-6 sm:px-10 py-8 lg:py-12">
        {/* Breadcrumb Context */}
        <div className="flex items-center gap-2 text-xs text-secondary mb-6">
          <a href="/products" className="hover:text-primary transition-colors">
            Catalog & Auctions
          </a>
          <span>/</span>
          <span className="font-semibold text-ink">Shopping Cart & Escrow Checkout</span>
        </div>

        {orderCompleted && escrowCertificate ? (
          /* Order Confirmation / Escrow Vault State */
          <div className="max-w-2xl mx-auto bg-white border border-line rounded-2xl p-8 sm:p-10 shadow-lg text-center space-y-6 animate-fadeIn">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto shadow-inner">
              <span className="material-symbols-outlined text-3xl">verified_user</span>
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-ink">
                Escrow Vault Successfully Funded
              </h2>
              <p className="text-sm text-secondary leading-relaxed">
                Your payment of{' '}
                <strong className="text-ink">
                  ${escrowCertificate.totalLocked.toFixed(2)} USD
                </strong>{' '}
                has been locked in the Nexus Escrow Smart Vault. Consignors have been notified for white-glove armored dispatch.
              </p>
            </div>

            {/* Escrow Certificate Badge */}
            <div className="p-5 rounded-xl bg-surface border border-line text-left space-y-2.5 text-xs">
              <div className="flex justify-between items-center pb-2 border-b border-line">
                <span className="font-bold text-ink">Order Reference</span>
                <span className="font-mono font-bold text-primary">
                  {escrowCertificate.orderId}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-secondary">Escrow Vault Contract</span>
                <span className="font-mono text-muted truncate max-w-[200px]" title={escrowCertificate.escrowContractHash}>
                  {escrowCertificate.escrowContractHash.substring(0, 16)}...
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-secondary">Inspection Guarantee Window</span>
                <span className="font-semibold text-emerald-700">
                  {escrowCertificate.inspectionDeadline}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-secondary">Settlement Timestamp</span>
                <span className="text-muted">{escrowCertificate.timestamp}</span>
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={() => {
                  window.history.pushState({}, '', '/order-tracking');
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }}
                className="px-6 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-bold transition-all shadow-sm cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm">local_shipping</span>
                <span>Track Order & Shipment</span>
              </button>
              <a
                href="/products"
                className="px-6 py-2.5 rounded-lg border border-line hover:border-ink text-xs font-bold text-ink transition-colors cursor-pointer"
              >
                Browse More Catalog Lots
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
                cardDetails={cardDetails}
                onChangeCardDetails={setCardDetails}
                vaultBalance={4250.0}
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
