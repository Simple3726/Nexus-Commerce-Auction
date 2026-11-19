import { formatVND } from '../../utils/currency';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Badge,
  Separator,
} from '../ui';

export const OrderFinancialSummary = ({ financials = {} }) => {
  const itemSubtotal = Number(financials.itemSubtotal ?? financials.subtotal) || 0;
  const shippingFee = Number(financials.shippingFee) || 0;
  const escrowFee = Number(financials.escrowFee) || 0;
  const taxes = Number(financials.taxes ?? financials.taxAmount) || 0;
  const memberCredit = Number(financials.memberCredit ?? financials.discountAmount) || 0;
  const auctionDepositAmount = Number(financials.auctionDepositAmount) || 0;
  const totalSettled =
    Number(financials.totalSettled ?? financials.totalAmount ?? financials.totalDisbursed) ||
    itemSubtotal + shippingFee + taxes - Math.abs(memberCredit);
  const remainingPayable = Math.max(0, totalSettled - auctionDepositAmount);

  return (
    <Card className="font-sans">
      <CardHeader className="py-4 px-5 md:px-6">
        <CardTitle className="flex items-center gap-2 font-bold">
          <span className="material-symbols-outlined text-primary">payments</span>
          <span>Chi tiết thanh toán &amp; Ký quỹ an toàn</span>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-5">
        <div className="space-y-3 text-xs sm:text-sm">
          {/* Item Subtotal */}
          <div className="flex justify-between items-center text-secondary">
            <span>Tổng tiền hàng</span>
            <span className="tabular-nums font-semibold text-on-surface">
              {formatVND(itemSubtotal)}
            </span>
          </div>

          {/* Insured Courier */}
          <div className="flex justify-between items-center text-secondary">
            <span className="flex items-center gap-1.5">
              <span>{financials.shippingTitle || 'Phí vận chuyển GHN'}</span>
              <span
                className="material-symbols-outlined text-xs text-secondary cursor-help"
                title={
                  financials.shippingTooltip || 'Cước phí vận chuyển Giao Hàng Nhanh (GHN)'
                }
              >
                info
              </span>
            </span>
            <span className="tabular-nums font-semibold text-on-surface">
              {shippingFee === 0 ? 'Miễn phí' : formatVND(shippingFee)}
            </span>
          </div>

          {/* Escrow Custody Fee */}
          <div className="flex justify-between items-center text-secondary">
            <span className="flex items-center gap-1.5">
              <span>Phí bảo vệ ký quỹ Escrow</span>
              <Badge
                variant="warm"
                className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded-md"
              >
                {financials.escrowBadge || (escrowFee > 0 ? 'NEXUS Bảo chứng' : 'MIỄN PHÍ')}
              </Badge>
            </span>
            <span className="tabular-nums font-semibold text-on-surface">
              {escrowFee > 0 ? formatVND(escrowFee) : 'Miễn phí'}
            </span>
          </div>

          {/* Regional Taxes */}
          {taxes > 0 && (
            <div className="flex justify-between items-center text-secondary">
              <span>Thuế GTGT (VAT)</span>
              <span className="tabular-nums font-semibold text-on-surface">
                {formatVND(taxes)}
              </span>
            </div>
          )}

          {/* VIP Credit */}
          {memberCredit !== 0 && (
            <div className="flex justify-between items-center text-primary">
              <span className="flex items-center gap-1">
                <span className="material-symbols-outlined text-sm">loyalty</span>
                <span>Ưu đãi thành viên / Voucher</span>
              </span>
              <span className="tabular-nums font-semibold">
                -{formatVND(Math.abs(memberCredit))}
              </span>
            </div>
          )}

          {/* Auction Deposit Offset */}
          {auctionDepositAmount > 0 && (
            <div className="flex justify-between items-center text-emerald-700 font-medium">
              <span className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-sm">lock</span>
                <span>Tiền cọc đấu giá đã ký quỹ (10%)</span>
              </span>
              <span className="tabular-nums font-semibold">
                -{formatVND(auctionDepositAmount)}
              </span>
            </div>
          )}

          <Separator className="my-1" />

          {/* Total Settled / Remaining Payable */}
          {auctionDepositAmount > 0 ? (
            <div className="space-y-2 pt-1">
              <div className="flex justify-between items-center gap-4 text-xs sm:text-sm text-secondary">
                <span>Tổng giá trị đơn hàng</span>
                <span className="tabular-nums font-semibold text-on-surface">
                  {formatVND(totalSettled)}
                </span>
              </div>
              <div className="flex justify-between items-center gap-4">
                <div>
                  <span className="text-sm sm:text-base font-bold text-on-surface">
                    Số tiền cần thanh toán thêm
                  </span>
                  <p className="text-[11px] text-secondary mt-0.5">
                    Phương thức: {financials.paymentMethod || 'Ví NEXUS / VNPAY'}
                  </p>
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-primary tabular-nums">
                  {formatVND(remainingPayable)}
                </div>
              </div>
            </div>
          ) : (
            <div className="pt-1 flex justify-between items-center gap-4">
              <div>
                <span className="text-sm sm:text-base font-bold text-on-surface">
                  Tổng thanh toán
                </span>
                <p className="text-[11px] text-secondary mt-0.5">
                  Phương thức: {financials.paymentMethod || 'VNPAY / NEXUS Escrow'}
                </p>
              </div>
              <div className="text-xl sm:text-2xl font-extrabold text-primary tabular-nums">
                {formatVND(totalSettled)}
              </div>
            </div>
          )}
        </div>

        {/* Escrow Protection Callout */}
        <div className="p-4 bg-surface-container-low border border-line rounded-xl flex items-start gap-3">
          <span className="material-symbols-outlined text-primary text-xl mt-0.5 shrink-0">
            verified_user
          </span>
          <div className="text-xs text-secondary space-y-1">
            <span className="font-bold text-on-surface block">
              Bảo đảm Thanh toán &amp; Ký quỹ NEXUS Escrow
            </span>
            <p className="leading-relaxed">
              Khoản thanh toán{' '}
              <strong className="text-on-surface">{formatVND(totalSettled)}</strong> đang được
              bảo vệ an toàn trong tài khoản ký quỹ trung gian NEXUS Escrow và chỉ giải ngân cho
              Người bán sau khi đơn hàng giao thành công.
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
