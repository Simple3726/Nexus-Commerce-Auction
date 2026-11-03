import { useState, useMemo, useEffect } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { CartItemsList } from '../../components/cart/CartItemsList';
import { getCartItems, updateCartQuantity, removeCartItem, removeCartItems, clearCart } from '../../utils/cart';
import { formatVND } from '../../utils/currency';
import { MOCK_VOUCHERS } from '../../data/mockCheckoutData';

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

  // Voucher State
  const [voucherCode, setVoucherCode] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = sessionStorage.getItem('nexus_applied_voucher');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [voucherError, setVoucherError] = useState('');

  // Subtotal Calculation
  const subtotal = useMemo(() => {
    return items.reduce((acc, item) => acc + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0);
  }, [items]);

  // Discount Calculation
  const discountAmount = useMemo(() => {
    if (!appliedVoucher) return 0;
    if (appliedVoucher.type === 'percentage') {
      return subtotal * appliedVoucher.rate;
    }
    return Math.min(appliedVoucher.amount || appliedVoucher.discount || 0, subtotal);
  }, [appliedVoucher, subtotal]);

  // Total Payment Calculation
  const totalAmount = useMemo(() => {
    return Math.max(0, subtotal - discountAmount);
  }, [subtotal, discountAmount]);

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

  // Voucher handlers
  const handleApplyVoucher = (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (e?.stopPropagation) e.stopPropagation();
    setVoucherError('');
    const code = voucherCode.trim().toUpperCase();
    if (!code) return;

    if (MOCK_VOUCHERS && MOCK_VOUCHERS[code]) {
      const found = MOCK_VOUCHERS[code];
      const voucherData = {
        code: found.code,
        type: found.type,
        rate: found.rate,
        amount: found.amount,
        description: found.description,
      };
      setAppliedVoucher(voucherData);
      try {
        sessionStorage.setItem('nexus_applied_voucher', JSON.stringify(voucherData));
      } catch {
        // ignore
      }
      setVoucherCode('');
    } else if (code === 'NEXUSVIP') {
      const vipVoucher = {
        code: 'NEXUSVIP',
        type: 'fixed',
        amount: 100000.0,
        description: 'Nexus VIP Collector Privilege (100.000 đ off)',
      };
      setAppliedVoucher(vipVoucher);
      try {
        sessionStorage.setItem('nexus_applied_voucher', JSON.stringify(vipVoucher));
      } catch {
        // ignore
      }
      setVoucherCode('');
    } else if (code === 'SUMMER10') {
      const summerVoucher = {
        code: 'SUMMER10',
        type: 'percentage',
        rate: 0.1,
        description: 'Summer Curated Event (10% off)',
      };
      setAppliedVoucher(summerVoucher);
      try {
        sessionStorage.setItem('nexus_applied_voucher', JSON.stringify(summerVoucher));
      } catch {
        // ignore
      }
      setVoucherCode('');
    } else {
      setVoucherError('Invalid promo code. Try NEXUS10 or WELCOME');
    }
  };

  const handleRemoveVoucher = () => {
    setAppliedVoucher(null);
    setVoucherError('');
    try {
      sessionStorage.removeItem('nexus_applied_voucher');
    } catch {
      // ignore
    }
  };

  // Navigation to checkout page
  const handleProceedToCheckout = () => {
    if (items.length === 0) return;
    if (window.nexusNavigate) {
      window.nexusNavigate('/checkout');
    } else {
      window.history.pushState({}, '', '/checkout');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-[#222222] font-sans antialiased flex flex-col selection:bg-[#E46E2E]/20 selection:text-[#E46E2E]">
      {/* Top App Bar Header */}
      <CatalogHeader disableCartAnimation />

      {/* Main Cart Workspace */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-8 py-8 lg:py-12">
        {/* Breadcrumb Context */}
        <div className="flex items-center gap-2 text-xs text-[#71717A] mb-6">
          <a href="/products" className="hover:text-[#E46E2E] transition-colors">
            Catalog & Products
          </a>
          <span>/</span>
          <span className="font-semibold text-[#222222]">
            Shopping Cart
          </span>
        </div>

        {items.length === 0 ? (
          /* Empty Cart State */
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
          /* Separate Standalone Shopping Cart Page: Left 8 Cols (Items) + Right 4 Cols (Summary & Checkout CTA) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left 8 Columns: Items List Only */}
            <div className="lg:col-span-8 space-y-6">
              <CartItemsList
                items={items}
                onUpdateQuantity={handleUpdateQuantity}
                onRemoveItem={handleRemoveItem}
                onRemoveSelected={handleRemoveSelected}
                onClearCart={handleClearCart}
              />
            </div>

            {/* Right 4 Columns: Sticky Summary, Voucher Code, and Confirm Order Button */}
            <div className="lg:col-span-4 sticky top-28 space-y-6">
              <div className="bg-white border border-[#E5E5E0] rounded-2xl p-6 sm:p-7 shadow-xs space-y-6 font-sans">
                {/* Header */}
                <div className="pb-4 border-b border-[#E5E5E0]">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base sm:text-lg font-bold text-[#222222]">Order Summary</h3>
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#FAF9F5] border border-[#E5E5E0] text-[#71717A]">
                      {items.length} {items.length === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                  <p className="text-xs text-[#71717A] mt-0.5">
                    Review your items and proceed to shipping & payment.
                  </p>
                </div>

                {/* Subtotal & Discount Breakdown */}
                <div className="space-y-3.5 text-xs">
                  <div className="flex items-center justify-between text-[#71717A]">
                    <span>Items Subtotal</span>
                    <span className="font-bold text-[#222222] tabular-nums text-sm">
                      {formatVND(subtotal)}
                    </span>
                  </div>

                  {appliedVoucher && (
                    <div className="flex items-center justify-between text-emerald-600 bg-emerald-50 px-3 py-2 rounded-xl border border-emerald-200">
                      <div className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[16px]">sell</span>
                        <span className="font-bold">{appliedVoucher.code}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold tabular-nums">
                          -{formatVND(discountAmount)}
                        </span>
                        <button
                          type="button"
                          onClick={handleRemoveVoucher}
                          className="text-[#71717A] hover:text-rose-600 transition-colors cursor-pointer"
                          title="Remove voucher"
                        >
                          <span className="material-symbols-outlined text-[16px]">close</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[#71717A]">
                    <span>Shipping & Delivery Fee</span>
                    <span className="font-medium text-[#71717A] italic">
                      Calculated at checkout
                    </span>
                  </div>
                </div>

                {/* Voucher Code Input */}
                <div className="pt-4 border-t border-[#E5E5E0] space-y-2">
                  <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider block">
                    Voucher / Promo Code
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={voucherCode}
                      onChange={(e) => setVoucherCode(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          handleApplyVoucher(e);
                        }
                      }}
                      placeholder="Promo code (e.g. NEXUS10)"
                      className="flex-1 h-10 px-3.5 text-xs rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs uppercase focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all placeholder:text-neutral-400"
                    />
                    <button
                      type="button"
                      onClick={handleApplyVoucher}
                      className="px-4 h-10 rounded-xl bg-[#FAF9F5] border border-[#E5E5E0] hover:bg-neutral-100 text-[#222222] text-xs font-bold transition-all cursor-pointer shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1"
                    >
                      Apply
                    </button>
                  </div>
                  {voucherError && (
                    <p className="text-[11px] text-rose-600 font-medium">{voucherError}</p>
                  )}
                </div>

                {/* Total Payment Due */}
                <div className="pt-4 border-t border-[#E5E5E0] flex items-baseline justify-between">
                  <div>
                    <span className="text-xs uppercase font-bold text-[#71717A] tracking-wider block">
                      Total Payment
                    </span>
                    <span className="text-[11px] text-[#71717A]">Taxes included</span>
                  </div>
                  <div className="text-right">
                    <div className="text-2xl font-extrabold text-[#E46E2E] tabular-nums">
                      {formatVND(totalAmount)}
                    </div>
                  </div>
                </div>

                {/* Confirm Order / Proceed to Checkout CTA Button */}
                <div>
                  <button
                    type="button"
                    onClick={handleProceedToCheckout}
                    className="w-full h-12 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white font-bold text-sm tracking-wide transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none"
                  >
                    <span>Xác nhận đặt hàng</span>
                    <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
                  </button>
                </div>
              </div>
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
