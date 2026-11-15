import {
  Badge,
  Button,
  Card,
  CardContent,
  Tabs,
  TabsList,
  TabsTrigger,
} from '../../ui';
import { formatVND } from '../../../utils/currency';

const BID_STATUS_TABS = [
  { id: 'ALL', label: 'Tất cả lượt đặt giá' },
  { id: 'WINNING', label: 'Đang dẫn đầu' },
  { id: 'OUTBID', label: 'Bị vượt giá' },
  { id: 'WON', label: 'Đã thắng' },
  { id: 'LOST', label: 'Không trúng' },
];

const BID_STATUS_BADGE_MAP = {
  WINNING: { label: 'Đang dẫn đầu', variant: 'success' },
  OUTBID: { label: 'Bị vượt giá', variant: 'warning' },
  WON: { label: 'Đã thắng', variant: 'warm' },
  LOST: { label: 'Không trúng', variant: 'secondary' },
};

export function PersonalBidsHistoryPanel({
  myBids,
  bidsLoading,
  bidsError,
  bidStatusTab,
  bidPage,
  bidTotalPages,
  onChangeStatusTab,
  onChangePage,
  onReload,
  onNavigate,
}) {
  return (
    <section aria-label="Lịch sử đặt giá cá nhân" className="space-y-5">
      <Tabs
        value={bidStatusTab}
        onValueChange={(val) => {
          onChangeStatusTab?.(val);
        }}
        className="w-full"
      >
        <TabsList className="w-full justify-start overflow-x-auto scrollbar-none pb-1 bg-surface-container-low/95 border-line">
          {BID_STATUS_TABS.map((tab) => (
            <TabsTrigger
              key={tab.id}
              value={tab.id}
              className="font-bold text-xs whitespace-nowrap"
            >
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {bidsLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((idx) => (
            <Card key={idx} className="border-[#E5E5E0] bg-white rounded-2xl animate-pulse">
              <CardContent className="p-5 flex items-center gap-4">
                <div className="w-16 h-16 rounded-xl bg-neutral-200 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-neutral-200 rounded w-1/2" />
                  <div className="h-3 bg-neutral-100 rounded w-1/3" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : bidsError ? (
        <Card className="border-rose-200 bg-white rounded-2xl">
          <CardContent className="p-10 text-center space-y-3">
            <span className="material-symbols-outlined text-4xl text-rose-500">error_outline</span>
            <h3 className="text-base font-bold text-[#222222]">
              Không thể tải lịch sử đặt giá cá nhân
            </h3>
            <p className="text-xs text-[#71717A] max-w-md mx-auto">{bidsError}</p>
            <Button variant="brand" size="sm" onClick={onReload} className="mt-2">
              Thử lại
            </Button>
          </CardContent>
        </Card>
      ) : myBids.length === 0 ? (
        <Card className="border-[#E5E5E0] bg-white rounded-2xl shadow-xs">
          <CardContent className="p-12 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-neutral-100 text-[#71717A] flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-3xl">gavel</span>
            </div>
            <h3 className="text-base font-bold text-[#222222]">Chưa có lượt đặt giá nào</h3>
            <p className="text-xs text-[#71717A] max-w-sm mx-auto leading-relaxed">
              Bạn chưa tham gia đặt giá ở trạng thái này. Khám phá các phiên đấu giá đang diễn ra ngay!
            </p>
            <Button variant="brand" size="sm" onClick={() => onNavigate?.('/auctions')}>
              Khám phá đấu giá
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {myBids.map((bid) => {
            const badgeCfg = BID_STATUS_BADGE_MAP[bid.status] || {
              label: bid.status || 'Đang xử lý',
              variant: 'secondary',
            };
            return (
              <Card
                key={bid.id}
                className="border-[#E5E5E0] bg-white rounded-2xl shadow-2xs hover:border-neutral-300 transition-colors"
              >
                <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    {bid.imageUrl ? (
                      <img
                        src={bid.imageUrl}
                        alt={bid.productName}
                        loading="lazy"
                        className="w-16 h-16 rounded-xl object-cover border border-[#E5E5E0] shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-neutral-100 flex items-center justify-center text-[#71717A] shrink-0">
                        <span className="material-symbols-outlined">gavel</span>
                      </div>
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-[#222222] truncate">
                          {bid.productName}
                        </h3>
                        <Badge variant={badgeCfg.variant}>{badgeCfg.label}</Badge>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#52525B]">
                        <span>
                          Giá bạn đặt:{' '}
                          <strong className="text-[#222222] tabular-nums">
                            {formatVND(bid.amount)}
                          </strong>
                        </span>
                        <span>
                          Giá hiện tại:{' '}
                          <strong className="text-[#E46E2E] tabular-nums">
                            {formatVND(bid.currentPrice)}
                          </strong>
                        </span>
                      </div>
                      {bid.placedAt && (
                        <p className="text-[11px] text-[#71717A] tabular-nums">
                          Đặt lúc: {new Date(bid.placedAt).toLocaleString('vi-VN')}
                        </p>
                      )}
                      {bid.status === 'WON' && (
                        <p className="text-[11px] text-sky-700 font-medium">
                          Thanh toán: {bid.paymentStatus || 'PENDING'}
                          {bid.paymentDeadlineAt
                            ? ` • Hạn: ${new Date(bid.paymentDeadlineAt).toLocaleString('vi-VN')}`
                            : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {bid.auctionId && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onNavigate?.(`/auctions/${bid.auctionId}`)}
                        className="text-xs font-semibold gap-1"
                      >
                        <span>Vào phòng đấu giá</span>
                        <span className="material-symbols-outlined text-[15px]">
                          arrow_forward
                        </span>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {bidTotalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={bidPage <= 0 || bidsLoading}
                onClick={() => onChangePage?.(Math.max(0, bidPage - 1))}
                className="text-xs"
              >
                Trang trước
              </Button>
              <span className="text-xs text-[#52525B] tabular-nums px-2">
                Trang {bidPage + 1} / {bidTotalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={bidPage + 1 >= bidTotalPages || bidsLoading}
                onClick={() => onChangePage?.(bidPage + 1)}
                className="text-xs"
              >
                Trang sau
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default PersonalBidsHistoryPanel;

