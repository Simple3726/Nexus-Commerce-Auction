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
    <div className="bg-white border border-line rounded-xl p-6 sm:p-7 shadow-xs space-y-6">
      {/* Title */}
      <div className="pb-4 border-b border-line">
        <h3 className="text-lg font-bold text-ink">Order Summary</h3>
        <p className="text-xs text-muted mt-0.5">
          Review financial allocations before funding escrow.
        </p>
      </div>

      {/* Breakdown */}
      <div className="space-y-3.5 text-xs">
        <div className="flex items-center justify-between text-secondary">
          <span>Items Subtotal</span>
          <span className="font-bold text-ink tabular-nums">
            ${subtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </span>
        </div>

        <div className="flex items-center justify-between text-secondary">
          <span className="flex items-center gap-1">
            <span>Insured White-Glove Transit</span>
            <span
              className="material-symbols-outlined text-[14px] text-muted cursor-help"
              title="Armored carrier with consignee PIN verification"
            >
              info
            </span>
          </span>
          <span className="font-bold text-ink tabular-nums">
            ${shippingFee.toFixed(2)}
          </span>
        </div>

        <div className="flex items-center justify-between text-secondary">
          <span className="flex items-center gap-1">
            <span>Escrow & Custody Insurance</span>
            <span
              className="material-symbols-outlined text-[14px] text-muted cursor-help"
              title="Underwritten by Lloyd's of London syndicate up to $1M"
            >
              shield
            </span>
          </span>
          <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
            {escrowFee === 0 ? 'Complimentary' : `$${escrowFee.toFixed(2)}`}
          </span>
        </div>

        <div className="flex items-center justify-between text-secondary">
          <span>Estimated Sales Tax / VAT ({(taxRate * 100).toFixed(0)}%)</span>
          <span className="font-bold text-ink tabular-nums">
            ${taxAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </div>

        {appliedCoupon && (
          <div className="flex items-center justify-between text-primary bg-primary-fixed/40 px-3 py-2 rounded-lg border border-outline-variant">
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
                className="text-muted hover:text-red-600 transition-colors cursor-pointer"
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
        <form onSubmit={handleApplyPromo} className="space-y-1.5 pt-2 border-t border-line">
          <label className="text-xs font-bold text-secondary uppercase tracking-wider block">
            Voucher / Escrow Code
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={promoInput}
              onChange={(e) => setPromoInput(e.target.value)}
              placeholder="e.g. NEXUSVIP"
              className="flex-1 px-3.5 py-2 rounded-lg border border-line bg-surface text-ink text-xs uppercase focus:outline-hidden focus:border-primary focus:bg-white transition-colors"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-surface-container border border-outline-variant hover:border-ink text-ink text-xs font-bold transition-all cursor-pointer"
            >
              Apply
            </button>
          </div>
          {promoError ? (
            <p className="text-[11px] text-red-600 font-medium">{promoError}</p>
          ) : (
            <p className="text-[11px] text-muted">
              Use code <code className="font-bold text-ink">NEXUSVIP</code> for $100 VIP collector credit.
            </p>
          )}
        </form>
      )}

      {/* Total Display */}
      <div className="pt-4 border-t border-line flex items-baseline justify-between">
        <div>
          <span className="text-xs uppercase font-bold text-secondary tracking-wider block">
            Total Due in Escrow
          </span>
          <span className="text-[11px] text-muted">Including taxes & carrier insurance</span>
        </div>
        <div className="text-right">
          <div className="text-2xl font-extrabold text-ink tabular-nums">
            ${finalTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[11px] text-secondary font-medium">USD Currency</span>
        </div>
      </div>

      {/* Checkout CTA */}
      <button
        type="button"
        disabled={isProcessing}
        onClick={onCheckout}
        className="w-full py-3.5 px-6 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white font-bold text-sm tracking-wide transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
      >
        {isProcessing ? (
          <>
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            <span>Redirecting to Checkout...</span>
          </>
        ) : (
          <>
            <span className="material-symbols-outlined text-[20px]">qr_code_scanner</span>
            <span>Proceed to Checkout & QR Payment</span>
          </>
        )}
      </button>

      {/* Escrow Assurances */}
      <div className="space-y-3 pt-3 border-t border-line/70">
        <div className="flex items-center gap-2.5 text-xs text-secondary">
          <span className="material-symbols-outlined text-[18px] text-emerald-600 shrink-0">
            verified
          </span>
          <span>Lloyd's Underwritten $1,000,000 Custody Policy</span>
        </div>
        <div className="flex items-center gap-2.5 text-xs text-secondary">
          <span className="material-symbols-outlined text-[18px] text-primary shrink-0">
            satellite_alt
          </span>
          <span>Continuous Encrypted GPS Transit Telemetry</span>
        </div>
        <div className="flex items-center gap-2.5 text-xs text-secondary">
          <span className="material-symbols-outlined text-[18px] text-muted shrink-0">
            lock
          </span>
          <span>End-to-End 256-Bit TLS Bank-Grade Encryption</span>
        </div>
      </div>
    </div>
  );
};
