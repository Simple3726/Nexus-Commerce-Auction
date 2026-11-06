function formatMoney(amount) {
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) return '0 ₫';
  return `${num.toLocaleString('vi-VN')} ₫`;
}

export const OrderFinancialSummary = ({ financials = {} }) => {
  const itemSubtotal = financials.itemSubtotal ?? financials.subtotal ?? 0;
  const shippingFee = financials.shippingFee ?? 0;
  const escrowFee = financials.escrowFee ?? 0;
  const taxes = financials.taxes ?? 0;
  const memberCredit = financials.memberCredit ?? financials.discountAmount ?? 0;
  const totalSettled = financials.totalSettled ?? financials.totalAmount ?? financials.totalDisbursed ?? 0;

  return (
    <div className="bg-white border border-line rounded-xl p-6 shadow-xs space-y-5">
      <div className="pb-3 border-b border-line">
        <h2 className="text-base sm:text-lg font-bold text-ink">
          Chi tiết thanh toán &amp; Ký quỹ Escrow
        </h2>
      </div>

      <div className="space-y-3 text-xs sm:text-sm">
        {/* Item Subtotal */}
        <div className="flex justify-between items-center text-muted">
          <span>Tạm tính tiền hàng</span>
          <span className="tabular-nums font-semibold text-ink">
            {formatMoney(itemSubtotal)}
          </span>
        </div>

        {/* Insured Courier */}
        <div className="flex justify-between items-center text-muted">
          <span className="flex items-center gap-1.5">
            <span>{financials.shippingTitle || 'Phí vận chuyển GHN'}</span>
            <span
              className="material-symbols-outlined text-xs text-secondary cursor-help"
              title={financials.shippingTooltip || 'Phí vận chuyển Giao Hàng Nhanh'}
            >
              info
            </span>
          </span>
          <span className="tabular-nums font-semibold text-ink">
            {formatMoney(shippingFee)}
          </span>
        </div>

        {/* Escrow Custody Fee */}
        <div className="flex justify-between items-center text-muted">
          <span className="flex items-center gap-1.5">
            <span>Phí bảo vệ ký quỹ Escrow</span>
            <span className="text-[10px] bg-surface-container text-primary px-1.5 py-0.5 rounded font-bold uppercase">
              {financials.escrowBadge || 'MIỄN PHÍ'}
            </span>
          </span>
          <span className="tabular-nums font-semibold text-ink">
            {formatMoney(escrowFee)}
          </span>
        </div>

        {/* Regional Taxes */}
        {Number(taxes) > 0 && (
          <div className="flex justify-between items-center text-muted">
            <span>Thuế VAT</span>
            <span className="tabular-nums font-semibold text-ink">
              {formatMoney(taxes)}
            </span>
          </div>
        )}

        {/* VIP Credit / Discount */}
        {Number(memberCredit) > 0 && (
          <div className="flex justify-between items-center text-primary">
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-sm">loyalty</span>
              <span>Giảm giá / Voucher</span>
            </span>
            <span className="tabular-nums font-semibold">
              -{formatMoney(Math.abs(memberCredit))}
            </span>
          </div>
        )}

        {/* Total Settled */}
        <div className="pt-3 border-t border-line flex justify-between items-center">
          <div>
            <span className="text-sm sm:text-base font-bold text-ink">Tổng thanh toán</span>
            <p className="text-[11px] text-muted">
              Thanh toán qua {financials.paymentMethod || 'VNPAY / NEXUS Escrow'}
            </p>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {formatMoney(totalSettled)}
          </div>
        </div>
      </div>

      {/* Escrow Protection Callout */}
      <div className="p-4 bg-surface border border-outline-variant rounded-lg flex items-start gap-3">
        <span className="material-symbols-outlined text-brand text-xl mt-0.5">verified_user</span>
        <div className="text-xs text-muted space-y-1">
          <span className="font-bold text-ink block">Bảo đảm Thanh toán &amp; Ký quỹ NEXUS Escrow</span>
          <p className="leading-relaxed">
            Khoản thanh toán{' '}
            <strong className="text-ink">
              {formatMoney(totalSettled)}
            </strong>{' '}
            đang được bảo vệ an toàn trong tài khoản ký quỹ Escrow và chỉ giải ngân cho Người bán sau khi đơn hàng giao thành công.
          </p>
        </div>
      </div>
    </div>
  );
};
