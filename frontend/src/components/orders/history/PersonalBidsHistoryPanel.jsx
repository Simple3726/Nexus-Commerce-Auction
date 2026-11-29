import { useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  PaginationBar,
  Tabs,
  TabsList,
  TabsTrigger,
} from '../../ui';
import { ensureAuctionOrder } from '../../../api/orders';
import { formatVND } from '../../../utils/currency';
import { toAuctionPath } from '../../../utils/productSlug';

const NIMBUS_FONT_STYLE = {
  fontFamily: "'Nimbus Sans', 'NimbusSans', 'Nimbus Sans L', sans-serif",
};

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
  bidTotalElements,
  bidPageSize = 10,
  onChangeStatusTab,
  onChangePage,
  onChangePageSize,
  onReload,
  onNavigate,
  onViewOrder,
}) {
  const [openingBidId, setOpeningBidId] = useState(null);

  const handleOpenWonOrder = async (bid) => {
    if (onViewOrder) {
      onViewOrder(bid);
      return;
    }
    if (!bid?.auctionId || openingBidId) return;
    setOpeningBidId(bid.id);
    try {
      const order = await ensureAuctionOrder(
        {
          auctionId: bid.auctionId,
          productName: bid.productName,
          imageUrl: bid.imageUrl,
          finalPrice: bid.finalPrice ?? bid.amount ?? bid.currentPrice,
          paymentDeadlineAt: bid.paymentDeadlineAt,
        },
        { id: bid.auctionId, title: bid.productName }
      );
      if (order?.id) {
        onNavigate?.(`/orders/${order.id}`);
        return;
      }
      onNavigate?.('/orders?channel=AUCTION_WIN');
    } finally {
      setOpeningBidId(null);
    }
  };
  const resolvedTotalItems =
    typeof bidTotalElements === 'number' && bidTotalElements >= 0
      ? bidTotalElements
      : myBids.length;

  return (
    <section
      aria-labelledby="personal-bids-heading"
      style={NIMBUS_FONT_STYLE}
      className="font-nimbus space-y-5"
    >
      <h2 id="personal-bids-heading" className="sr-only">
        Lịch sử đặt giá cá nhân
      </h2>
      <Tabs
        value={bidStatusTab}
        onValueChange={(val) => {
          onChangeStatusTab?.(val);
        }}
        className="w-full"
      >
        <TabsList
          aria-label="Lọc trạng thái lượt đặt giá"
          className="w-full justify-start overflow-x-auto scrollbar-none pb-1 bg-surface-container-low/95 border-line"
        >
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
        <div
          role="status"
          aria-live="polite"
          aria-label="Đang tải lịch sử đặt giá cá nhân"
          className="space-y-3"
        >
          {[1, 2, 3].map((idx) => (
            <Card key={idx} className="border-[#EAEAEA] bg-white rounded-2xl animate-pulse motion-reduce:animate-none">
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
          <CardContent role="alert" className="p-10 text-center space-y-3">
            <span aria-hidden="true" className="material-symbols-outlined text-4xl text-rose-600">error_outline</span>
            <h3 className="text-base font-bold text-[#1b1c1a]">
              Không thể tải lịch sử đặt giá cá nhân
            </h3>
            <p className="text-xs text-[#434343] max-w-md mx-auto">{bidsError}</p>
            <Button variant="brand" size="sm" onClick={onReload} className="mt-2">
              Thử lại
            </Button>
          </CardContent>
        </Card>
      ) : myBids.length === 0 ? (
        <Card className="border-[#EAEAEA] bg-white rounded-2xl shadow-2xs">
          <CardContent className="p-12 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-[#FAF9F5] border border-[#EAEAEA] text-[#52525B] flex items-center justify-center mx-auto">
              <span aria-hidden="true" className="material-symbols-outlined text-3xl">gavel</span>
            </div>
            <h3 className="text-base font-bold text-[#1b1c1a]">Chưa có lượt đặt giá nào</h3>
            <p className="text-xs text-[#434343] max-w-sm mx-auto leading-relaxed">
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
                className="border-[#EAEAEA] bg-white rounded-2xl shadow-2xs hover:border-[#C2410C]/35 transition-colors"
              >
                <CardContent className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    {bid.imageUrl ? (
                      <img
                        src={bid.imageUrl}
                        alt={bid.productName}
                        loading="lazy"
                        decoding="async"
                        className="w-16 h-16 rounded-xl object-cover border border-[#EAEAEA] shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-[#F4F3EE] border border-[#EAEAEA] flex items-center justify-center text-[#52525B] shrink-0">
                        <span aria-hidden="true" className="material-symbols-outlined">gavel</span>
                      </div>
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-[#1b1c1a] truncate">
                          {bid.productName}
                        </h3>
                        <Badge variant={badgeCfg.variant}>{badgeCfg.label}</Badge>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#434343]">
                        <span>
                          Giá bạn đặt:{' '}
                          <strong className="text-[#1b1c1a] tabular-nums">
                            {formatVND(bid.amount)}
                          </strong>
                        </span>
                        <span>
                          Giá hiện tại:{' '}
                          <strong className="text-[#C2410C] tabular-nums">
                            {formatVND(bid.currentPrice)}
                          </strong>
                        </span>
                      </div>
                      {bid.placedAt && (
                        <p className="text-[11px] text-[#52525B] tabular-nums">
                          Đặt lúc: {new Date(bid.placedAt).toLocaleString('vi-VN')}
                        </p>
                      )}
                      {bid.status === 'WON' && (
                        <p className="text-[11px] text-sky-800 font-medium">
                          Thanh toán: {bid.paymentStatus || 'PENDING'}
                          {bid.paymentDeadlineAt
                            ? ` • Hạn: ${new Date(bid.paymentDeadlineAt).toLocaleString('vi-VN')}`
                            : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0 self-end sm:self-center">
                    {bid.status === 'WON' && bid.paymentStatus !== 'PAID' && bid.auctionId && (
                      <Button
                        type="button"
                        variant="brand"
                        size="sm"
                        disabled={openingBidId === bid.id}
                        onClick={() => handleOpenWonOrder(bid)}
                        className="text-xs font-bold gap-1.5 cursor-pointer"
                      >
                        <span
                          aria-hidden="true"
                          className={`material-symbols-outlined text-[15px] ${
                            openingBidId === bid.id ? 'animate-spin motion-reduce:animate-none' : ''
                          }`}
                        >
                          {openingBidId === bid.id ? 'progress_activity' : 'payments'}
                        </span>
                        <span>
                          {openingBidId === bid.id
                            ? 'Đang mở đơn...'
                            : 'Xem đơn hàng & Thanh toán'}
                        </span>
                      </Button>
                    )}
                    {bid.auctionId && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          onNavigate?.(
                            toAuctionPath({ id: bid.auctionId, slug: bid.auctionSlug })
                          )
                        }
                        className="text-xs font-semibold gap-1 cursor-pointer"
                      >
                        <span>Vào phòng đấu giá</span>
                        <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                          arrow_forward
                        </span>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {(bidTotalPages > 1 || typeof onChangePageSize === 'function') && (
            <PaginationBar
              currentPage={bidPage + 1}
              totalPages={bidTotalPages}
              totalItems={resolvedTotalItems}
              pageSize={bidPageSize}
              pageSizeOptions={[10, 20, 50]}
              onPageChange={(nextOneBased) => onChangePage?.(Math.max(0, nextOneBased - 1))}
              onPageSizeChange={onChangePageSize}
              itemLabel="lượt đặt giá"
              ariaLabel="Phân trang lịch sử đặt giá cá nhân"
              className="mt-4 rounded-2xl border border-[#EAEAEA] bg-white shadow-2xs"
            />
          )}
        </div>
      )}
    </section>
  );
}

export default PersonalBidsHistoryPanel;

