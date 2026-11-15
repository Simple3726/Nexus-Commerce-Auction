import { Badge, Button, Card, CardContent } from '../ui';
import { formatVND } from '../../utils/currency';

export function AuctionSettlementCard({
  settlement,
  loading = false,
  onNavigate,
}) {
  if (!loading && !settlement) return null;

  const isWinner = Boolean(settlement?.isWinner);

  return (
    <Card
      aria-label="Kết quả chốt phiên đấu giá"
      className={`rounded-2xl backdrop-blur-md border shadow-sm ${
        isWinner
          ? 'bg-emerald-950/75 border-emerald-400/50 text-white'
          : 'bg-black/50 border-white/15 text-white'
      }`}
    >
      <CardContent className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span
              className={`material-symbols-outlined text-[20px] ${
                isWinner ? 'text-emerald-400' : 'text-brand'
              }`}
            >
              {isWinner ? 'emoji_events' : 'gavel'}
            </span>
            <h3 className="text-sm font-bold">
              {isWinner
                ? 'Chúc mừng! Bạn đã thắng phiên đấu giá'
                : 'Kết quả chốt phiên'}
            </h3>
          </div>
          {settlement?.status && (
            <Badge
              variant={isWinner ? 'success' : 'secondary'}
              className="bg-white/15 text-white border-white/20"
            >
              {settlement.status}
            </Badge>
          )}
        </div>

        {loading && !settlement ? (
          <p className="text-xs text-white/75">Đang tải thông tin chốt phiên...</p>
        ) : settlement ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-white/70 block">Giá chốt</span>
                <span className="font-bold text-sm tabular-nums text-white">
                  {settlement.finalPrice !== undefined
                    ? formatVND(settlement.finalPrice)
                    : 'Chưa có'}
                </span>
              </div>
              <div>
                <span className="text-white/70 block">Người thắng</span>
                <span className="font-semibold text-white">
                  {isWinner
                    ? `${settlement.maskedWinnerName || 'Bạn'} (Bạn)`
                    : settlement.maskedWinnerName || 'Không có người thắng'}
                </span>
              </div>
              <div>
                <span className="text-white/70 block">Thanh toán</span>
                <span className="font-semibold text-white">
                  {settlement.paymentStatus || '—'}
                </span>
              </div>
            </div>

            {(settlement.settledAt || settlement.paymentDeadlineAt) && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-white/75 pt-2 border-t border-white/10">
                {settlement.settledAt && (
                  <span>
                    Chốt lúc: {new Date(settlement.settledAt).toLocaleString('vi-VN')}
                  </span>
                )}
                {settlement.paymentDeadlineAt && (
                  <span>
                    Hạn thanh toán:{' '}
                    {new Date(settlement.paymentDeadlineAt).toLocaleString('vi-VN')}
                  </span>
                )}
              </div>
            )}

            {isWinner && (
              <div className="pt-1 flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="brand"
                  size="sm"
                  onClick={() => onNavigate?.('/orders')}
                  className="text-xs font-bold gap-1.5"
                >
                  <span className="material-symbols-outlined text-[16px]">payments</span>
                  <span>Xem đơn hàng &amp; Thanh toán</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onNavigate?.('/bids')}
                  className="text-xs font-semibold text-white hover:bg-white/10"
                >
                  Lịch sử đặt giá của tôi
                </Button>
              </div>
            )}
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

export default AuctionSettlementCard;

