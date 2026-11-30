import { useState, useEffect } from 'react'
import Icon from '../../common/Icon'
import { Badge, Button, Card, CardContent } from '../../ui'
import { formatVND, formatSecondsCountdown, formatAuctionCategoryVi } from '../../../api/seller/auctions'

export function AuctionsTable({
  auctions = [],
  onOpenBidHistory,
  onOpenInquiries,
  onEditAuction,
  onCancelAuction,
  onNavigateCockpit,
  isLoading = false,
  error = null,
  onRetry,
  pagination = null,
  onPageChange,
}) {
  const [ticker, setTicker] = useState(0)

  useEffect(() => {
    const interval = setInterval(() => {
      setTicker((prev) => prev + 1)
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  if (isLoading && auctions.length === 0) {
    return (
      <Card aria-live="polite" className="bg-white border-[#E5E2DA] rounded-2xl shadow-sm">
        <CardContent className="p-12 text-center space-y-3">
          <div
            aria-hidden="true"
            className="w-8 h-8 border-2 border-[#E46E2E] border-t-transparent rounded-full animate-spin mx-auto"
          />
          <p className="text-xs sm:text-sm font-medium text-[#52525B]">
            Đang tải danh sách phiên đấu giá từ máy chủ...
          </p>
        </CardContent>
      </Card>
    )
  }

  if (error && auctions.length === 0) {
    return (
      <Card role="alert" className="bg-white border-[#E5E2DA] rounded-2xl shadow-sm">
        <CardContent className="p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto text-rose-600">
            <Icon name="cloud_off" className="size-6" aria-hidden="true" />
          </div>
          <h3 className="text-sm sm:text-base font-bold text-[#1A1A1A]">Không thể tải phiên đấu giá</h3>
          <p className="text-xs sm:text-sm text-[#52525B] max-w-md mx-auto">{error}</p>
          {onRetry && (
            <Button type="button" variant="brand" size="sm" onClick={onRetry} className="text-xs font-semibold">
              Thử tải lại
            </Button>
          )}
        </CardContent>
      </Card>
    )
  }

  if (auctions.length === 0) {
    return (
      <Card aria-live="polite" className="bg-white border-[#E5E2DA] rounded-2xl shadow-sm">
        <CardContent className="p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-[#FAF9F5] border border-[#E5E2DA] flex items-center justify-center mx-auto text-[#52525B]">
            <Icon name="gavel" className="size-6 text-[#52525B]" aria-hidden="true" />
          </div>
          <h3 className="text-sm sm:text-base font-bold text-[#1A1A1A]">Không tìm thấy phiên đấu giá nào</h3>
          <p className="text-xs sm:text-sm text-[#52525B] max-w-sm mx-auto">
            Chưa có phiên đấu giá nào khớp với bộ lọc hiện tại. Hãy thử xóa từ khóa tìm kiếm hoặc chọn trạng thái khác.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="bg-white border-[#E5E2DA] rounded-2xl overflow-hidden shadow-sm">
      <div className="overflow-x-auto">
        <table
          aria-label="Danh sách phiên đấu giá của người bán"
          className="w-full text-left border-collapse"
        >
          <thead>
            <tr className="bg-[#FAF9F5] border-b border-[#E5E2DA] text-[11px] sm:text-xs font-semibold text-[#52525B] uppercase tracking-wider">
              <th scope="col" className="py-3.5 px-4 font-semibold whitespace-nowrap">Lô &amp; Sản phẩm</th>
              <th scope="col" className="py-3.5 px-4 font-semibold whitespace-nowrap">Giá đặt hiện tại / Mức giá</th>
              <th scope="col" className="py-3.5 px-4 font-semibold whitespace-nowrap">Hoạt động trả giá</th>
              <th scope="col" className="py-3.5 px-4 font-semibold whitespace-nowrap">Thời gian còn lại</th>
              <th scope="col" className="py-3.5 px-4 font-semibold whitespace-nowrap">Trạng thái</th>
              <th scope="col" className="py-3.5 px-4 font-semibold whitespace-nowrap">Người dẫn đầu</th>
              <th scope="col" className="py-3.5 px-4 font-semibold text-right whitespace-nowrap">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E2DA] text-sm">
            {auctions.map((lot) => {
              const adjustedSeconds = Math.max(0, (lot.timeRemainingSeconds || 0) - ticker)
              const isEndingSoon = lot.status === 'LIVE' && adjustedSeconds < 3600
              const canEdit =
                lot.canEdit !== undefined
                  ? lot.canEdit
                  : lot.status === 'UPCOMING' && (lot.totalBids || 0) === 0
              const canCancel =
                lot.canCancel !== undefined
                  ? lot.canCancel
                  : (lot.status === 'LIVE' || lot.status === 'UPCOMING') &&
                    (lot.totalBids || 0) === 0 &&
                    !lot.isCancelled
              const isCancelled = lot.isCancelled || lot.rawStatus === 'CANCELLED'

              return (
                <tr key={lot.id} className="hover:bg-[#FAF9F5] transition-colors group">
                  {/* Lot & Product Info */}
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={lot.image}
                        alt={lot.title}
                        loading="lazy"
                        decoding="async"
                        className="w-12 h-12 rounded-xl object-cover border border-[#E5E2DA] shrink-0 bg-neutral-100"
                        onError={(e) => {
                          e.target.onerror = null
                          e.target.src =
                            'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=400&q=80'
                        }}
                      />
                      <div className="min-w-0 max-w-xs sm:max-w-sm">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="warm"
                            className="font-mono text-[10px] font-bold px-1.5 py-0 rounded"
                          >
                            {lot.lotNumber}
                          </Badge>
                          <span className="text-[11px] text-[#52525B] font-medium">
                            {formatAuctionCategoryVi(lot.category)}
                          </span>
                        </div>
                        <h4 className="text-xs sm:text-sm font-semibold text-[#1A1A1A] line-clamp-1 mt-0.5 group-hover:text-[#C8561B] transition-colors">
                          {lot.title}
                        </h4>
                        <span className="text-[11px] text-[#52525B] font-mono block">
                          SKU: {lot.sku}
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap mt-1">
                          {lot.buyNowPrice > 0 && (
                            <span className="text-[10px] font-semibold text-orange-700 bg-orange-50 border border-orange-200 px-1.5 py-0.5 rounded">
                              Mua ngay
                            </span>
                          )}
                          {lot.depositRequired && (
                            <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 rounded">
                              Cần cọc
                            </span>
                          )}
                          {lot.endedByBuyNow && (
                            <span className="text-[10px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded">
                              Chốt Mua ngay
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Pricing Details */}
                  <td className="py-4 px-4 whitespace-nowrap">
                    {lot.status === 'UPCOMING' ? (
                      <div>
                        <span className="text-[11px] text-[#52525B] block">Giá khởi điểm</span>
                        <span className="font-bold text-xs sm:text-sm text-[#1A1A1A] tabular-nums">
                          {formatVND(lot.startingPrice)}
                        </span>
                        <span className="text-[11px] text-[#52525B] block tabular-nums">
                          {lot.reservePrice > 0
                            ? `Giá sàn: ${formatVND(lot.reservePrice)}`
                            : `Bước giá: +${formatVND(lot.bidIncrement)}`}
                        </span>
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-baseline gap-1">
                          <span className="font-bold text-sm text-[#1A1A1A] tabular-nums">
                            {formatVND(lot.currentBid || lot.startingPrice)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <Badge
                            variant={lot.isReserveMet ? 'success' : 'warning'}
                            className="text-[10px] px-1.5 py-0"
                          >
                            {lot.isReserveMet ? 'Đã đạt giá sàn' : 'Chưa đạt giá sàn'}
                          </Badge>
                          <span className="text-[11px] text-[#52525B] tabular-nums">
                            +{formatVND(lot.bidIncrement)} bước giá
                          </span>
                        </div>
                      </div>
                    )}
                  </td>

                  {/* Bids Activity */}
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onOpenBidHistory(lot)}
                        aria-label={`Xem lịch sử đặt giá cho ${lot.lotNumber} (${lot.totalBids} lượt đặt)`}
                        className="h-auto px-2.5 py-1 text-xs font-semibold text-sky-800 hover:text-sky-950 bg-sky-50 hover:bg-sky-100 border-sky-200 gap-1"
                        title="Xem lịch sử đặt giá"
                      >
                        <Icon name="history" className="size-3.5 text-sky-700" aria-hidden="true" />
                        <span>{lot.totalBids} lượt đặt</span>
                      </Button>
                    </div>
                    {lot.uniqueBidders > 0 && (
                      <span className="text-[11px] text-[#52525B] mt-0.5 block">
                        {lot.uniqueBidders} người tham gia
                      </span>
                    )}
                  </td>

                  {/* Time Remaining */}
                  <td className="py-4 px-4 whitespace-nowrap">
                    {lot.status === 'LIVE' ? (
                      <div className="space-y-0.5">
                        <div
                          className={`font-mono text-xs font-bold inline-flex items-center gap-1.5 px-2 py-0.5 rounded tabular-nums ${
                            isEndingSoon
                              ? 'bg-rose-50 text-rose-800 border border-rose-200 animate-pulse'
                              : 'bg-neutral-100 text-[#222222]'
                          }`}
                        >
                          <Icon
                            name="timer"
                            className={`size-3.5 ${isEndingSoon ? 'text-rose-700' : 'text-[#52525B]'}`}
                            aria-hidden="true"
                          />
                          <span>{formatSecondsCountdown(adjustedSeconds)}</span>
                        </div>
                        {isEndingSoon && (
                          <span className="text-[11px] text-rose-700 font-semibold block">
                            Sắp kết thúc!
                          </span>
                        )}
                      </div>
                    ) : lot.status === 'UPCOMING' ? (
                      (() => {
                        if (adjustedSeconds > 0) {
                          return (
                            <span className="text-xs text-sky-800 font-medium flex items-center gap-1 tabular-nums">
                              <Icon name="event" className="size-3.5 text-sky-600" aria-hidden="true" />
                              Bắt đầu sau {formatSecondsCountdown(adjustedSeconds)}
                            </span>
                          )
                        }
                        const endMs = lot.endTime ? new Date(lot.endTime).getTime() : NaN
                        const isPastEnd = Number.isFinite(endMs) && endMs <= Date.now()
                        if (isPastEnd) {
                          return (
                            <span className="text-xs text-[#52525B] font-medium flex items-center gap-1">
                              <Icon name="schedule" className="size-3.5 text-neutral-500" aria-hidden="true" />
                              Đã qua giờ mở
                            </span>
                          )
                        }
                        return (
                          <span className="text-xs text-amber-800 font-medium flex items-center gap-1">
                            <Icon name="hourglass_top" className="size-3.5 text-amber-600" aria-hidden="true" />
                            Đang chờ kích hoạt...
                          </span>
                        )
                      })()
                    ) : isCancelled ? (
                      <span className="text-xs text-rose-700 font-medium flex items-center gap-1">
                        <Icon name="cancel" className="size-3.5 text-rose-600" aria-hidden="true" />
                        Đã hủy phiên
                      </span>
                    ) : (
                      <span className="text-xs text-[#52525B] font-medium flex items-center gap-1">
                        <Icon name="check_circle" className="size-3.5 text-emerald-700" aria-hidden="true" />
                        Đã kết thúc
                      </span>
                    )}
                  </td>

                  {/* Status Badge */}
                  <td className="py-4 px-4 whitespace-nowrap">
                    {lot.status === 'LIVE' ? (
                      <Badge variant="success" className="gap-1.5 font-semibold">
                        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                        ĐANG DIỄN RA
                      </Badge>
                    ) : lot.status === 'UPCOMING' ? (
                      <Badge className="bg-sky-100 text-sky-900 border-sky-200 gap-1.5 font-semibold">
                        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-sky-600" />
                        SẮP DIỄN RA
                      </Badge>
                    ) : isCancelled ? (
                      <Badge variant="destructive" className="font-semibold">
                        ĐÃ HỦY
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="font-semibold">
                        ĐÃ KẾT THÚC
                      </Badge>
                    )}
                  </td>

                  {/* Top Bidder */}
                  <td className="py-3.5 px-4">
                    {lot.topBidder ? (
                      <div className="flex items-center gap-2">
                        <img
                          src={lot.topBidder.avatar}
                          alt={lot.topBidder.alias}
                          loading="lazy"
                          decoding="async"
                          className="w-7 h-7 rounded-full object-cover border border-[#E5E2DA]"
                        />
                        <div>
                          <span className="font-semibold text-xs text-[#222222] block leading-tight">
                            {lot.topBidder.alias}
                          </span>
                          <span className="text-[11px] text-[#52525B] block leading-tight">
                            {lot.topBidder.tier}
                          </span>
                        </div>
                      </div>
                    ) : lot.totalBids > 0 ? (
                      <button
                        type="button"
                        onClick={() => onOpenBidHistory(lot)}
                        className="text-xs font-medium text-sky-800 hover:text-sky-950 underline underline-offset-2 cursor-pointer"
                      >
                        Xem người đặt ({lot.totalBids})
                      </button>
                    ) : (
                      <span className="text-[#52525B] text-xs italic">Chưa có lượt đặt</span>
                    )}
                  </td>

                  {/* Actions */}
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5 justify-end flex-wrap">
                      {canEdit && onEditAuction && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onEditAuction(lot)}
                          className="h-auto px-2.5 py-1 text-xs font-medium text-[#3F3F46] bg-[#FAF9F5] hover:bg-white border-[#E5E2DA] gap-1 shadow-2xs"
                          title="Chỉnh sửa cấu hình trước giờ mở phiên"
                        >
                          <Icon name="edit" className="size-3.5 text-[#52525B]" aria-hidden="true" />
                          <span>Chỉnh sửa</span>
                        </Button>
                      )}

                      {canCancel && onCancelAuction && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onCancelAuction(lot)}
                          className="h-auto px-2.5 py-1 text-xs font-medium text-rose-800 bg-rose-50 hover:bg-rose-100 border-rose-200 gap-1"
                          title="Hủy phiên đấu giá (khi chưa có lượt đặt giá)"
                        >
                          <Icon name="cancel" className="size-3.5 text-rose-700" aria-hidden="true" />
                          <span>Hủy phiên</span>
                        </Button>
                      )}

                      {(lot.status === 'LIVE' || lot.status === 'UPCOMING') && !isCancelled && (
                        <Button
                          type="button"
                          variant="brand"
                          size="sm"
                          onClick={() => onNavigateCockpit(lot)}
                          className="h-auto px-3 py-1 text-xs font-semibold gap-1 shadow-xs"
                          title="Vào phòng đấu giá trực tiếp"
                        >
                          <Icon name="sensors" className="size-3.5 text-white animate-pulse" aria-hidden="true" />
                          <span>Vào phòng đấu giá</span>
                        </Button>
                      )}

                      {onOpenInquiries && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => onOpenInquiries(lot)}
                          aria-label="Hỏi đáp người mua"
                          title="Hỏi đáp người mua"
                          className="size-8 text-[#52525B] hover:text-[#E46E2E] hover:bg-[#FAF9F5]"
                        >
                          <Icon name="forum" className="size-4" aria-hidden="true" />
                        </Button>
                      )}

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => onOpenBidHistory(lot)}
                        aria-label="Xem toàn bộ lịch sử đặt giá"
                        title="Xem toàn bộ lịch sử đặt giá"
                        className="size-8 text-[#52525B] hover:text-[#1A1A1A] hover:bg-[#FAF9F5]"
                      >
                        <Icon name="visibility" className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Server Pagination Footer */}
      {pagination && pagination.totalPages > 1 && (
        <nav
          aria-label="Phân trang danh sách phiên đấu giá"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-t border-[#E5E2DA] bg-[#FAF9F5] text-xs sm:text-sm"
        >
          <span className="text-[#52525B]">
            Trang <strong className="text-[#1A1A1A]">{pagination.page + 1}</strong> /{' '}
            {pagination.totalPages} ({pagination.totalElements} phiên đấu giá)
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pagination.page <= 0 || isLoading}
              onClick={() => onPageChange?.(Math.max(0, pagination.page - 1))}
              className="text-xs font-medium bg-white border-[#DDD8CE] shadow-2xs"
            >
              Trang trước
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pagination.page + 1 >= pagination.totalPages || isLoading}
              onClick={() => onPageChange?.(pagination.page + 1)}
              className="text-xs font-medium bg-white border-[#DDD8CE] shadow-2xs"
            >
              Trang tiếp
            </Button>
          </div>
        </nav>
      )}
    </Card>
  )
}
