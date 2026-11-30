import { useEffect, useState } from 'react'
import {
  getAuctionBids,
  getAuctionDetail,
  getAuctionSettlement,
} from '../../../api/auction'
import { formatVND } from '../../../utils/currency'
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../ui'

const STATUS_BADGE_MAP = {
  live: {
    label: 'ĐANG DIỄN RA',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  closing: {
    label: 'SẮP ĐÓNG PHIÊN',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  upcoming: {
    label: 'SẮP DIỄN RA',
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  scheduled: {
    label: 'SẮP DIỄN RA',
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  escrow_held: {
    label: 'GIỮ KÝ QUỸ',
    className: 'bg-[#efeeea] text-[#434343] border-[#cfc4c5]',
  },
  ended: {
    label: 'ĐÃ KẾT THÚC',
    className: 'bg-[#FAF9F5] text-[#434343] border-[#E5E5E0]',
  },
  cancelled: {
    label: 'ĐÃ HỦY',
    className: 'bg-red-50 text-[#ba1a1a] border-red-200',
  },
}

const PAYMENT_STATUS_VI = {
  PAID: 'Đã thanh toán',
  SETTLED: 'Đã quyết toán',
  COMPLETED: 'Hoàn tất thanh toán',
  PENDING: 'Chờ thanh toán',
  UNPAID: 'Chưa thanh toán',
  ESCROW_HELD: 'Đang giữ ký quỹ',
  EXPIRED: 'Quá hạn thanh toán',
  CANCELLED: 'Đã hủy',
  REFUNDED: 'Đã hoàn tiền',
}

function formatDateTimeVi(value) {
  if (!value) return 'Chưa xác định'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatPriceDisplay(value, fallbackFormatted = '0 đ') {
  if (value === null || value === undefined || value === '') {
    return fallbackFormatted
  }
  const num = Number(value)
  if (!Number.isFinite(num)) return fallbackFormatted
  return formatVND(num) || fallbackFormatted
}

export default function AdminAuctionDetailModal({
  auction,
  isOpen,
  onClose,
  onOpenBidMonitor,
  onForceCancel,
}) {
  const [detail, setDetail] = useState(null)
  const [bids, setBids] = useState([])
  const [settlement, setSettlement] = useState(null)
  const [isLoadingDetail, setIsLoadingDetail] = useState(false)

  useEffect(() => {
    if (!isOpen || !auction?.id) return undefined

    let cancelled = false
    const statusLower = String(auction.status || '').toLowerCase()
    const shouldFetchSettlement = statusLower === 'ended' || statusLower === 'escrow_held'

    const loadAll = async () => {
      setIsLoadingDetail(true)
      setDetail(null)
      setSettlement(null)
      setBids(Array.isArray(auction.bidHistory) ? auction.bidHistory : [])

      const requests = [
        getAuctionDetail(auction.id),
        getAuctionBids(auction.id, { sort: 'TIME_DESC', size: 20 }),
        shouldFetchSettlement ? getAuctionSettlement(auction.id) : Promise.resolve(null),
      ]

      const [detailRes, bidsRes, settlementRes] = await Promise.allSettled(requests)
      if (cancelled) return

      if (detailRes.status === 'fulfilled' && detailRes.value?.data) {
        setDetail(detailRes.value.data)
      }

      if (bidsRes.status === 'fulfilled' && Array.isArray(bidsRes.value)) {
        setBids(bidsRes.value)
      }

      if (settlementRes.status === 'fulfilled' && settlementRes.value?.data) {
        setSettlement(settlementRes.value.data)
      }

      setIsLoadingDetail(false)
    }

    queueMicrotask(() => {
      if (!cancelled) loadAll()
    })

    return () => {
      cancelled = true
    }
  }, [isOpen, auction?.id, auction?.status, auction?.bidHistory])

  if (!isOpen || !auction) return null

  const statusLower = String(auction.status || '').toLowerCase()
  const isLive = statusLower === 'live'
  const isClosing = statusLower === 'closing'
  const isUpcoming = statusLower === 'upcoming' || statusLower === 'scheduled'
  const isEnded = statusLower === 'ended'
  const isEscrow = statusLower === 'escrow_held'
  const isCancelled = statusLower === 'cancelled'

  const statusMeta = STATUS_BADGE_MAP[statusLower] || {
    label: auction.statusLabel || 'KHÔNG XÁC ĐỊNH',
    className: 'bg-[#FAF9F5] text-[#434343] border-[#E5E5E0]',
  }

  const title = detail?.title || auction.title || 'Lô đấu giá'
  const image = detail?.imageUrl || auction.image || '/placeholder-product.svg'
  const category = detail?.category || auction.category || 'Danh mục đấu giá'
  const sellerName =
    detail?.sellerName || detail?.seller?.name || auction.seller?.name || 'Đối tác gian hàng'
  const sellerId = auction.seller?.id

  const startingPriceText = formatPriceDisplay(
    detail?.startingPrice ?? auction.startingPrice,
    auction.startPriceFormatted || '0 đ'
  )
  const currentPriceText = formatPriceDisplay(
    detail?.currentPrice ?? auction.currentBid,
    auction.currentBidFormatted || '0 đ'
  )
  const bidIncrementVal = detail?.bidIncrement ?? auction.bidIncrement
  const buyNowVal = detail?.buyNowPrice ?? auction.buyNowPrice
  const bidCount = detail?.bidCount ?? auction.bidCount ?? bids.length ?? 0

  const startTimeVal = detail?.startTime ?? auction.startTime
  const endTimeVal = detail?.endTime ?? auction.endTime
  const cancelReasonText =
    detail?.cancelReason ||
    detail?.cancellationReason ||
    auction.cancelReason ||
    auction.cancellationReason ||
    'Đã hủy bởi quản trị viên'

  const winnerDisplay = settlement?.maskedWinnerName || auction.winner || null
  const finalPriceDisplay =
    settlement?.finalPrice !== undefined
      ? formatPriceDisplay(settlement.finalPrice, currentPriceText)
      : auction.hammerPrice
      ? formatPriceDisplay(auction.hammerPrice, currentPriceText)
      : currentPriceText
  const paymentStatusRaw = settlement?.paymentStatus
    ? String(settlement.paymentStatus).toUpperCase()
    : null
  const paymentStatusLabel = paymentStatusRaw
    ? PAYMENT_STATUS_VI[paymentStatusRaw] || paymentStatusRaw
    : null

  const roomSlugOrId = detail?.slug || auction.slug || auction.id
  const roomHref = `/auctions/${encodeURIComponent(String(roomSlugOrId))}`

  const displayedBids = bids.map((b, idx) => ({
    id: b.id ?? `bid-${idx}`,
    bidder: b.bidderName ?? b.bidder ?? b.maskedBidderName ?? 'Ẩn danh',
    amount:
      typeof b.amount === 'number'
        ? formatVND(b.amount)
        : b.amount || '0 đ',
    time: b.timestamp ?? b.time ?? formatDateTimeVi(b.placedAt ?? b.placed_at),
    isWinning: Boolean(b.isWinning ?? b.verified ?? idx === 0),
  }))

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="font-nimbus max-w-2xl bg-white rounded-2xl border-[#E5E5E0] p-0 overflow-hidden gap-0">
        <DialogHeader className="px-6 py-4 border-b border-[#E5E5E0] bg-[#FAF9F5]">
          <div className="flex flex-wrap items-start justify-between gap-3 pr-6">
            <div className="flex items-start gap-2.5">
              <span
                className="material-symbols-outlined text-[20px] text-[#E46E2E] mt-0.5"
                aria-hidden="true"
              >
                gavel
              </span>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <DialogTitle className="text-base font-bold text-[#222222]">
                    Chi Tiết Phiên Đấu Giá
                  </DialogTitle>
                  <Badge className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${statusMeta.className}`}>
                    {statusMeta.label}
                  </Badge>
                </div>
                <DialogDescription className="text-[11px] text-[#434343] font-mono mt-0.5">
                  {auction.code} • SKU: {auction.sku}
                </DialogDescription>
              </div>
            </div>

            <a
              href={roomHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#efeeea] text-[11px] font-semibold text-[#222222] transition-colors shrink-0"
            >
              <span>Mở phòng đấu giá</span>
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                open_in_new
              </span>
            </a>
          </div>
        </DialogHeader>

        <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="flex items-center gap-3.5 p-3.5 bg-[#FAF9F5] rounded-xl border border-[#E5E5E0]">
            <img
              src={image}
              alt={title}
              className="w-16 h-16 rounded-lg object-cover border border-[#E5E5E0] shrink-0 bg-[#efeeea]"
              loading="lazy"
              decoding="async"
            />
            <div className="flex-1 min-w-0">
              <h3 className="text-sm font-bold text-[#222222] leading-snug line-clamp-2">
                {title}
              </h3>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs text-[#434343]">
                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    category
                  </span>
                  {category}
                </span>
                <span aria-hidden="true">•</span>
                <span className="inline-flex items-center gap-1 font-medium text-[#222222]">
                  <span className="material-symbols-outlined text-[14px] text-[#434343]" aria-hidden="true">
                    storefront
                  </span>
                  {sellerName}
                  {sellerId && (
                    <span className="font-mono text-[11px] text-[#555555]">({sellerId})</span>
                  )}
                </span>
              </div>
            </div>
          </div>

          {isCancelled && (
            <div className="p-3.5 rounded-xl bg-red-50/80 border border-red-200 flex items-start gap-2.5 text-xs text-[#93000a]">
              <span className="material-symbols-outlined text-[18px] text-[#ba1a1a] shrink-0 mt-0.5" aria-hidden="true">
                report
              </span>
              <div>
                <p className="font-bold text-[#ba1a1a]">Lý do hủy phiên đấu giá</p>
                <p className="mt-0.5 leading-relaxed">{cancelReasonText}</p>
              </div>
            </div>
          )}

          {(isEnded || isEscrow) && (winnerDisplay || settlement) && (
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[18px] text-emerald-700" aria-hidden="true">
                  emoji_events
                </span>
                <div>
                  <span className="text-[#434343] block text-[11px]">Kết quả chốt phiên</span>
                  <strong className="text-[#222222]">
                    {winnerDisplay ? `Người thắng: ${winnerDisplay}` : 'Đã chốt kết quả phiên'}
                  </strong>
                  <span className="mx-1.5 text-[#434343]">•</span>
                  <strong className="text-emerald-700 font-mono tabular-nums">
                    {finalPriceDisplay}
                  </strong>
                </div>
              </div>
              {paymentStatusLabel && (
                <Badge className="bg-white text-emerald-800 border border-emerald-300 text-[11px] font-semibold px-2.5 py-0.5">
                  {paymentStatusLabel}
                </Badge>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl border border-[#E5E5E0] bg-white">
              <span className="text-[11px] text-[#555555] block">Giá khởi điểm</span>
              <strong className="text-xs font-bold text-[#222222] font-mono tabular-nums mt-0.5 block">
                {startingPriceText}
              </strong>
            </div>

            <div className="p-3 rounded-xl border border-[#E5E5E0] bg-white">
              <span className="text-[11px] text-[#555555] block">
                {isEnded || isEscrow ? 'Giá chốt phiên' : 'Giá hiện tại'}
              </span>
              <strong
                className={`text-xs font-bold font-mono tabular-nums mt-0.5 block ${
                  isCancelled ? 'line-through text-[#ba1a1a]' : 'text-emerald-700'
                }`}
              >
                {currentPriceText}
              </strong>
            </div>

            <div className="p-3 rounded-xl border border-[#E5E5E0] bg-white">
              <span className="text-[11px] text-[#555555] block">Tổng lượt trả giá</span>
              <strong className="text-xs font-bold text-[#222222] font-mono tabular-nums mt-0.5 block">
                {bidCount} lượt
              </strong>
            </div>

            <div className="p-3 rounded-xl border border-[#E5E5E0] bg-white">
              <span className="text-[11px] text-[#555555] block">Giá sàn bảo lưu</span>
              <strong
                className={`text-xs font-semibold mt-0.5 block ${
                  auction.reserveMet ? 'text-emerald-700' : 'text-[#222222]'
                }`}
              >
                {auction.reserveStatus || 'Không đặt giá sàn'}
              </strong>
            </div>

            {bidIncrementVal ? (
              <div className="p-3 rounded-xl border border-[#E5E5E0] bg-white">
                <span className="text-[11px] text-[#555555] block">Bước giá tối thiểu</span>
                <strong className="text-xs font-bold text-[#222222] font-mono tabular-nums mt-0.5 block">
                  {formatVND(bidIncrementVal)}
                </strong>
              </div>
            ) : null}

            {buyNowVal ? (
              <div className="p-3 rounded-xl border border-[#E5E5E0] bg-white">
                <span className="text-[11px] text-[#555555] block">Giá mua ngay</span>
                <strong className="text-xs font-bold text-[#E46E2E] font-mono tabular-nums mt-0.5 block">
                  {formatVND(buyNowVal)}
                </strong>
              </div>
            ) : null}
          </div>

          <div className="p-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F5] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-[11px] text-[#555555] block">Thời gian bắt đầu</span>
              <span className="font-medium text-[#222222] tabular-nums mt-0.5 block">
                {startTimeVal ? formatDateTimeVi(startTimeVal) : auction.dateRange || 'Chưa xác định'}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-[#555555] block">Thời gian kết thúc</span>
              <span className="font-medium text-[#222222] tabular-nums mt-0.5 block">
                {endTimeVal ? formatDateTimeVi(endTimeVal) : auction.dateRange || 'Chưa xác định'}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-[#555555] block">Tình trạng thời gian</span>
              <span className="font-semibold text-[#222222] mt-0.5 block">
                {auction.timeStatus || statusMeta.label}
              </span>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#434343]">
                Lịch sử trả giá gần nhất ({displayedBids.length})
              </span>
              {isLoadingDetail && (
                <span className="text-[11px] text-[#555555]">Đang đồng bộ dữ liệu...</span>
              )}
            </div>

            <div className="border border-[#E5E5E0] rounded-xl overflow-hidden divide-y divide-[#E5E5E0] max-h-52 overflow-y-auto">
              {isLoadingDetail && displayedBids.length === 0 ? (
                <div className="p-4 text-center text-xs text-[#434343]">
                  Đang tải lịch sử trả giá...
                </div>
              ) : displayedBids.length > 0 ? (
                displayedBids.map((bid) => (
                  <div
                    key={bid.id}
                    className="flex items-center justify-between p-2.5 hover:bg-[#FAF9F5] text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono font-medium text-[#222222] truncate">
                        {bid.bidder}
                      </span>
                      {bid.isWinning && (
                        <Badge className="text-[10px] px-1.5 py-0 bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Dẫn đầu
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-3 font-mono shrink-0">
                      <span className="font-bold text-[#222222] tabular-nums">
                        {bid.amount}
                      </span>
                      <span className="text-[#574239] text-[11px] tabular-nums">
                        {bid.time}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-4 text-center text-xs text-[#434343]">
                  Chưa ghi nhận lượt trả giá nào cho phiên này.
                </div>
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="px-6 py-3.5 border-t border-[#E5E5E0] bg-[#FAF9F5] flex-wrap sm:justify-between items-center gap-2">
          <div className="flex items-center gap-2">
            {(isLive || isClosing) && onOpenBidMonitor && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onClose()
                  onOpenBidMonitor(auction)
                }}
                className="text-xs font-semibold border-[#E5E5E0] bg-white hover:bg-[#efeeea] text-[#222222] gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  monitoring
                </span>
                Theo dõi trực tiếp
              </Button>
            )}

            {(isLive || isClosing || isUpcoming) && onForceCancel && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onClose()
                  onForceCancel(auction)
                }}
                className="text-xs font-semibold border-red-200 bg-red-50/70 hover:bg-red-100 text-[#ba1a1a] gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  cancel
                </span>
                Cưỡng chế hủy
              </Button>
            )}
          </div>

          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={onClose}
            className="bg-[#222222] text-white text-xs font-semibold hover:bg-[#000000]"
          >
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
