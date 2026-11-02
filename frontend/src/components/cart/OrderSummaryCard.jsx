import { useState } from 'react';

export const OrderSummaryCard = ({
  subtotal = 1650.0,
  shippingFee = 25.0,
  escrowFee = 0.0,
  taxRate = 0.08,
  appliedCoupon = null,
  onApplyCoupon,
  onRemoveCoupon,
  onCheckout,
  isProcessing = false,
}) => {
  const [promoInput, setPromoInput] = useState('');
  const [promoError, setPromoError] = useState('');

  const discountAmount = appliedCoupon ? appliedCoupon.discount : 0;
  const taxableBase = Math.max(0, subtotal - discountAmount);
  const taxAmount = taxableBase * taxRate;
  const finalTotal = taxableBase + shippingFee + escrowFee + taxAmount;

  const handleApplyPromo = (e) => {
    e.preventDefault();
    setPromoError('');
    const code = promoInput.trim().toUpperCase();
    if (!code) return;

    if (code === 'NEXUSVIP') {
      onApplyCoupon?.({
        code: 'NEXUSVIP',
        discount: 100.0,
        description: 'Nexus VIP Collector Privilege ($100.00 off)',
      });
      setPromoInput('');
    } else if (code === 'SUMMER10') {
      onApplyCoupon?.({
        code: 'SUMMER10',
        discount: subtotal * 0.1,
        description: 'Summer Curated Event (10% off)',
      });
      setPromoInput('');
    } else {
      setPromoError('Invalid coupon code. Try "NEXUSVIP"');
    }
  };

  return (
    <div className="bg-white border border-[#E5E5E0] rounded-2xl p-6 sm:p-7 shadow-xs space-y-6 font-sans">
      {/* Title */}
      <div className="pb-4 border-b border-[#E5E5E0]">
        <h3 className="text-base sm:text-lg font-bold text-[#222222]">Order Summary</h3>
        <p className="text-xs text-[#71717A] mt-0.5">
          Review financial allocations before funding escrow.
        </p>
      </div>

      {/* Breakdown */}
      <div className="space-y-3.5 text-xs">
        <div className="flex items-center justify-between text-[#71717A]">
          <span>Items Subtotal</span>
          <span className="font-bold text-[#222222] tabular-nums">
            ${subtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </span>
        </div>

        <div className="flex items-center justify-between text-[#71717A]">
          <span className="flex items-center gap-1">
            <span>Insured White-Glove Transit</span>
            <span
              className="material-symbols-outlined text-[14px] text-[#71717A] cursor-help"
              title="Armored carrier with consignee PIN verification"
            >
              info
            </span>
          </span>
          <span className="font-bold text-[#222222] tabular-nums">
            ${shippingFee.toFixed(2)}
          </span>
        </div>

        <div className="flex items-center justify-between text-[#71717A]">
          <span className="flex items-center gap-1">
            <span>Escrow & Custody Insurance</span>
            <span
              className="material-symbols-outlined text-[14px] text-[#71717A] cursor-help"
              title="Underwritten by Lloyd's of London syndicate up to $1M"
            >
              shield
            </span>
          </span>
          <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
            {escrowFee === 0 ? 'Complimentary' : `$${escrowFee.toFixed(2)}`}
          </span>
        </div>

        <div className="flex items-center justify-between text-[#71717A]">
          <span>Estimated Sales Tax / VAT ({(taxRate * 100).toFixed(0)}%)</span>
          <span className="font-bold text-[#222222] tabular-nums">
            ${taxAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>

        {appliedCoupon && (
          <div className="flex items-center justify-between text-[#E46E2E] bg-[#FFF8F5] px-3 py-2 rounded-xl border border-[#E46E2E]/30">
            <div className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">sell</span>
              <span className="font-bold">{appliedCoupon.code}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-bold tabular-nums">
                -${appliedCoupon.discount.toFixed(2)}
              </span>
              <button
                type="button"
                onClick={onRemoveCoupon}
                className="text-[#71717A] hover:text-rose-600 transition-colors cursor-pointer"
                title="Remove coupon"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Promo Code Input */}
      {!appliedCoupon && (
        <form onSubmit={handleApplyPromo} className="space-y-2 pt-2 border-t border-[#E5E5E0]">
          <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider block">
            Voucher / Escrow Code
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={promoInput}
              onChange={(e) => setPromoInput(e.target.value)}
              placeholder="e.g. NEXUSVIP"
              className="flex-1 h-10 px-3.5 text-xs rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs uppercase focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all placeholder:text-neutral-400"
            />
            <button
              type="submit"
              className="px-4 h-10 rounded-xl bg-[#FAF9F5] border border-[#E5E5E0] hover:bg-neutral-100 text-[#222222] text-xs font-bold transition-all cursor-pointer shadow-2xs"
            >
              Apply
            </button>
          </div>
          {promoError ? (
            <p className="text-[11px] text-rose-600 font-medium">{promoError}</p>
          ) : (
            <p className="text-[11px] text-[#71717A]">
              Use code <code className="font-bold text-[#E46E2E]">NEXUSVIP</code> for $100 VIP collector credit.
            </p>
          )}
        </form>
      )}

      {/* Total Display */}
      <div className="pt-4 border-t border-[#E5E5E0] flex items-baseline justify-between">
        <div>
          <span className="text-xs uppercase font-bold text-[#71717A] tracking-wider block">
            Total Due in Escrow
          </span>
          <span className="text-[11px] text-[#71717A]">Including taxes & carrier insurance</span>
        </div>
        <div className="text-right">
          <div className="text-2xl font-extrabold text-[#E46E2E] tabular-nums">
            ${finalTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[11px] text-[#71717A] font-medium">USD Currency</span>
        </div>
      </div>

      {/* Checkout CTA */}
      <button
        type="button"
        disabled={isProcessing}
        onClick={onCheckout}
        className="w-full h-12 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white font-bold text-sm tracking-wide transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
      >
        {isProcessing ? (
          <>
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            <span>Redirecting to Checkout...</span>
          </>
        ) : (
          <>
            <span className="material-symbols-outlined text-[20px]">payment</span>
            <span>Payment</span>
          </>
        )}
      </button>

      {/* Escrow Assurances */}
      <div className="space-y-3 pt-3 border-t border-[#E5E5E0]">
        <div className="flex items-center gap-2.5 text-xs text-[#71717A]">
          <span className="material-symbols-outlined text-[18px] text-emerald-600 shrink-0">
            verified
          </span>
          <span>Lloyd's Underwritten $1,000,000 Custody Policy</span>
        </div>
        <div className="flex items-center gap-2.5 text-xs text-[#71717A]">
          <span className="material-symbols-outlined text-[18px] text-[#E46E2E] shrink-0">
            satellite_alt
          </span>
          <span>Continuous Encrypted GPS Transit Telemetry</span>
        </div>
        <div className="flex items-center gap-2.5 text-xs text-[#71717A]">
          <span className="material-symbols-outlined text-[18px] text-[#71717A] shrink-0">
            lock
          </span>
          <span>End-to-End 256-Bit TLS Bank-Grade Encryption</span>
        </div>
      </div>
    </div>
  );
};

export default OrderSummaryCard;
