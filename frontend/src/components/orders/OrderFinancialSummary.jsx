import { formatVND } from '../../utils/currency';
import { Card, Badge } from '../ui';

export const OrderFinancialSummary = ({ financials = {} }) => {
  const itemSubtotal = Number(financials.itemSubtotal ?? financials.subtotal) || 0;
  const shippingFee = Number(financials.shippingFee) || 0;
  const escrowFee = Number(financials.escrowFee) || 0;
  const taxes = Number(financials.taxes ?? financials.taxAmount) || 0;
  const memberCredit = Number(financials.memberCredit ?? financials.discountAmount) || 0;
  const totalSettled = Number(financials.totalSettled ?? financials.totalAmount ?? financials.totalDisbursed) || (itemSubtotal + shippingFee + taxes - Math.abs(memberCredit));

  return (
    <Card className="rounded-2xl p-6 shadow-xs space-y-5 border-line bg-surface-container-lowest">
      <div className="pb-3 border-b border-[#E5E5E0]">
        <h2 className="text-base sm:text-lg font-bold text-[#222222]">
          Chi tiết thanh toán & Ký quỹ an toàn
        </h2>
      </div>

      <div className="space-y-3 text-xs sm:text-sm">
        {/* Item Subtotal */}
        <div className="flex justify-between items-center text-[#71717A]">
          <span>Tổng tiền hàng</span>
          <span className="tabular-nums font-semibold text-[#222222]">
            {formatVND(itemSubtotal)}
          </span>
        </div>

        {/* Insured Courier */}
        <div className="flex justify-between items-center text-[#71717A]">
          <span className="flex items-center gap-1.5">
            <span>{financials.shippingTitle || 'Phí vận chuyển GHN'}</span>
            <span
              className="material-symbols-outlined text-xs text-[#71717A] cursor-help"
              title={financials.shippingTooltip || 'Cước phí vận chuyển Giao Hàng Nhanh (GHN)'}
            >
              info
            </span>
          </span>
          <span className="tabular-nums font-semibold text-[#222222]">
            {shippingFee === 0 ? 'Miễn phí' : formatVND(shippingFee)}
          </span>
        </div>

        {/* Escrow Custody Fee */}
        {escrowFee > 0 ? (
          <div className="flex justify-between items-center text-[#71717A]">
            <span className="flex items-center gap-1.5">
              <span>Phí bảo vệ ký quỹ Escrow</span>
              <Badge variant="warm" className="text-[10px] uppercase font-bold px-1.5 py-0.5">
                {financials.escrowBadge || 'NEXUS Bảo chứng'}
              </Badge>
            </span>
            <span className="tabular-nums font-semibold text-[#222222]">
              {formatVND(escrowFee)}
            </span>
          </div>
        ) : (
          <div className="flex justify-between items-center text-[#71717A]">
            <span className="flex items-center gap-1.5">
              <span>Phí bảo vệ ký quỹ Escrow</span>
              <Badge variant="warm" className="text-[10px] uppercase font-bold px-1.5 py-0.5">
                {financials.escrowBadge || 'MIỄN PHÍ'}
              </Badge>
            </span>
            <span className="tabular-nums font-semibold text-[#222222]">
              Miễn phí
            </span>
          </div>
        )}

        {/* Regional Taxes */}
        {taxes > 0 && (
          <div className="flex justify-between items-center text-[#71717A]">
            <span>Thuế GTGT (VAT)</span>
            <span className="tabular-nums font-semibold text-[#222222]">
              {formatVND(taxes)}
            </span>
          </div>
        )}

        {/* VIP Credit */}
        {memberCredit !== 0 && (
          <div className="flex justify-between items-center text-[#E46E2E]">
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-sm">loyalty</span>
              <span>Ưu đãi thành viên / Voucher</span>
            </span>
            <span className="tabular-nums font-semibold">
              -{formatVND(Math.abs(memberCredit))}
            </span>
          </div>
        )}

        {/* Total Settled */}
        <div className="pt-3 border-t border-[#E5E5E0] flex justify-between items-center">
          <div>
            <span className="text-sm sm:text-base font-bold text-[#222222]">Tổng thanh toán</span>
            <p className="text-[11px] text-[#71717A]">
              Phương thức: {financials.paymentMethod || 'VNPAY / NEXUS Escrow'}
            </p>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-[#E46E2E] tabular-nums">
            {formatVND(totalSettled)}
          </div>
        </div>
      </div>

      {/* Escrow Protection Callout */}
      <div className="p-4 bg-[#FAF9F5] border border-[#E5E5E0] rounded-xl flex items-start gap-3">
        <span className="material-symbols-outlined text-[#E46E2E] text-xl mt-0.5">verified_user</span>
        <div className="text-xs text-[#71717A] space-y-1">
          <span className="font-bold text-[#222222] block">Bảo đảm Thanh toán & Ký quỹ NEXUS Escrow</span>
          <p className="leading-relaxed">
            Khoản thanh toán{' '}
            <strong className="text-[#222222]">
              {formatVND(totalSettled)}
            </strong>{' '}
            đang được bảo vệ an toàn trong tài khoản ký quỹ trung gian NEXUS Escrow và chỉ giải ngân cho Người bán sau khi đơn hàng giao thành công.
          </p>
        </div>
      </div>
    </Card>
  );
};
