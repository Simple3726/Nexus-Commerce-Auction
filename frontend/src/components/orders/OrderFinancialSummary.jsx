export const OrderFinancialSummary = ({ financials }) => {
  return (
    <div className="bg-white border border-line rounded-xl p-6 shadow-xs space-y-5">
      <div className="pb-3 border-b border-line">
        <h2 className="text-base sm:text-lg font-bold text-ink">
          Payment & Escrow Summary
        </h2>
      </div>

      <div className="space-y-3 text-xs sm:text-sm">
        {/* Item Subtotal */}
        <div className="flex justify-between items-center text-muted">
          <span>Item Subtotal</span>
          <span className="tabular-nums font-semibold text-ink">
            ${financials.itemSubtotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </span>
        </div>

        {/* Insured Courier */}
        <div className="flex justify-between items-center text-muted">
          <span className="flex items-center gap-1.5">
            <span>{financials.shippingTitle}</span>
            <span
              className="material-symbols-outlined text-xs text-secondary cursor-help"
              title={financials.shippingTooltip}
            >
              info
            </span>
          </span>
          <span className="tabular-nums font-semibold text-ink">
            ${financials.shippingFee.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </span>
        </div>

        {/* Escrow Custody Fee */}
        <div className="flex justify-between items-center text-muted">
          <span className="flex items-center gap-1.5">
            <span>Escrow Custody & Authentication Fee</span>
            <span className="text-[10px] bg-surface-container text-primary px-1.5 py-0.5 rounded font-bold uppercase">
              {financials.escrowBadge}
            </span>
          </span>
          <span className="tabular-nums font-semibold text-ink">
            ${financials.escrowFee.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </span>
        </div>

        {/* Regional Taxes */}
        <div className="flex justify-between items-center text-muted">
          <span>Regional Taxes / Import VAT</span>
          <span className="tabular-nums font-semibold text-ink">
            ${financials.taxes.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </span>
        </div>

        {/* VIP Credit */}
        <div className="flex justify-between items-center text-primary">
          <span className="flex items-center gap-1">
            <span className="material-symbols-outlined text-sm">loyalty</span>
            <span>VIP Buyer Privilege Credit</span>
          </span>
          <span className="tabular-nums font-semibold">
            -${Math.abs(financials.memberCredit).toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </span>
        </div>

        {/* Total Settled */}
        <div className="pt-3 border-t border-line flex justify-between items-center">
          <div>
            <span className="text-sm sm:text-base font-bold text-ink">Total Amount Paid</span>
            <p className="text-[11px] text-muted">Charged via {financials.paymentMethod}</p>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            ${financials.totalSettled.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Escrow Protection Callout */}
      <div className="p-4 bg-surface border border-outline-variant rounded-lg flex items-start gap-3">
        <span className="material-symbols-outlined text-brand text-xl mt-0.5">verified_user</span>
        <div className="text-xs text-muted space-y-1">
          <span className="font-bold text-ink block">Buyer Protection & Escrow Guarantee</span>
          <p className="leading-relaxed">
            Your payment of{' '}
            <strong className="text-ink">
              ${financials.totalSettled.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </strong>{' '}
            is held in secure escrow. Funds will be released to the seller only after you confirm satisfaction or when the 48-hour inspection period concludes.
          </p>
        </div>
      </div>
    </div>
  );
};
