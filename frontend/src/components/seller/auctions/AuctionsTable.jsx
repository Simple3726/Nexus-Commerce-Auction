import { useState, useEffect } from 'react'
import Icon from '../../common/Icon'
import { formatVND, formatSecondsCountdown, formatAuctionCategoryVi } from '../../../api/seller/auctions'

export function AuctionsTable({
  auctions = [],
  onOpenBidHistory,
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
      <div className="bg-white border border-[#E5E2DA] rounded-2xl p-12 text-center space-y-3 shadow-sm">
        <div className="w-8 h-8 border-2 border-[#E46E2E] border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs sm:text-sm font-medium text-[#666666]">
          Đang tải danh sách phiên đấu giá từ máy chủ...
        </p>
      </div>
    )
  }

  if (error && auctions.length === 0) {
    return (
      <div className="bg-white border border-[#E5E2DA] rounded-2xl p-12 text-center space-y-3 shadow-sm">
        <div className="w-12 h-12 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto text-rose-500">
          <Icon name="cloud_off" className="size-6" />
        </div>
        <h3 className="text-sm sm:text-base font-bold text-[#1A1A1A]">Không thể tải phiên đấu giá</h3>
        <p className="text-xs sm:text-sm text-[#737373] max-w-md mx-auto">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg cursor-pointer"
          >
            Thử tải lại
          </button>
        )}
      </div>
    )
  }

  if (auctions.length === 0) {
    return (
      <div className="bg-white border border-[#E5E2DA] rounded-2xl p-12 text-center space-y-3 shadow-sm">
        <div className="w-12 h-12 rounded-full bg-[#FAF9F5] border border-[#E5E2DA] flex items-center justify-center mx-auto text-[#737373]">
          <Icon name="gavel" className="size-6 text-[#888888]" />
        </div>
        <h3 className="text-sm sm:text-base font-bold text-[#1A1A1A]">Không tìm thấy phiên đấu giá nào</h3>
        <p className="text-xs sm:text-sm text-[#737373] max-w-sm mx-auto">
          Chưa có phiên đấu giá nào khớp với bộ lọc hiện tại. Hãy thử xóa từ khóa tìm kiếm hoặc chọn trạng thái khác.
        </p>
      </div>
    )
  }

  return (
    <div className="bg-white border border-[#E5E2DA] rounded-2xl overflow-hidden shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-[#FAF9F5] border-b border-[#E5E2DA] text-xs font-semibold text-[#555555] uppercase tracking-wide">
              <th className="py-4 px-4 font-semibold min-w-[260px] whitespace-nowrap">Lô &amp; Sản phẩm</th>
              <th className="py-4 px-4 font-semibold min-w-[190px] whitespace-nowrap">Giá đặt hiện tại / Mức giá</th>
              <th className="py-4 px-4 font-semibold min-w-[150px] whitespace-nowrap">Hoạt động trả giá</th>
              <th className="py-4 px-4 font-semibold min-w-[165px] whitespace-nowrap">Thời gian còn lại</th>
              <th className="py-4 px-4 font-semibold min-w-[140px] whitespace-nowrap">Trạng thái</th>
              <th className="py-4 px-4 font-semibold min-w-[150px] whitespace-nowrap">Người dẫn đầu</th>
              <th className="py-4 px-4 font-semibold text-right min-w-[120px] whitespace-nowrap">Thao tác</th>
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
                          <span className="tabular-nums text-xs font-bold text-[#E46E2E] bg-orange-50 border border-orange-200 px-2 py-0.5 rounded whitespace-nowrap">
                            {lot.lotNumber}
                          </span>
                          <span className="text-xs text-[#666666] font-medium whitespace-nowrap">
                            {formatAuctionCategoryVi(lot.category)}
                          </span>
                        </div>
                        <h4 className="text-sm font-semibold text-[#1A1A1A] line-clamp-1 mt-1 group-hover:text-[#E46E2E] transition-colors">
                          {lot.title}
                        </h4>
                        <span className="text-xs text-[#737373] tabular-nums block mt-0.5 whitespace-nowrap">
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
                        <span className="text-xs text-[#666666] block">Giá khởi điểm</span>
                        <span className="font-bold text-[15px] text-[#1A1A1A] tabular-nums">
                          {formatVND(lot.startingPrice)}
                        </span>
                        <span className="text-xs text-[#737373] tabular-nums block mt-0.5">
                          {lot.reservePrice > 0
                            ? `Giá sàn: ${formatVND(lot.reservePrice)}`
                            : `Bước giá: +${formatVND(lot.bidIncrement)}`}
                        </span>
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-baseline gap-1">
                          <span className="font-bold text-[15px] text-[#1A1A1A] tabular-nums">
                            {formatVND(lot.currentBid || lot.startingPrice)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          {lot.isReserveMet ? (
                            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full whitespace-nowrap">
                              Đã đạt giá sàn
                            </span>
                          ) : (
                            <span className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full whitespace-nowrap">
                              Chưa đạt giá sàn
                            </span>
                          )}
                          <span className="text-xs text-[#666666] tabular-nums whitespace-nowrap">
                            +{formatVND(lot.bidIncrement)} bước giá
                          </span>
                        </div>
                      </div>
                    )}
                  </td>

                  {/* Bids Activity */}
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenBidHistory(lot)}
                        className="inline-flex items-center gap-1 font-semibold text-xs text-sky-700 hover:text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 px-2.5 py-1 rounded-lg cursor-pointer transition-colors"
                        title="Xem lịch sử đặt giá"
                      >
                        <Icon name="history" className="size-3.5 text-sky-600" />
                        <span>{lot.totalBids} lượt đặt</span>
                      </button>
                    </div>
                    {lot.uniqueBidders > 0 && (
                      <span className="text-[11px] text-[#737373] mt-0.5 block">
                        {lot.uniqueBidders} người tham gia
                      </span>
                    )}
                  </td>

                  {/* Time Remaining */}
                  <td className="py-4 px-4 whitespace-nowrap">
                    {lot.status === 'LIVE' ? (
                      <div className="space-y-0.5">
                        <div
                          className={`tabular-nums text-[13px] font-bold inline-flex items-center gap-1.5 px-2.5 py-1 rounded ${
                            isEndingSoon
                              ? 'bg-rose-50 text-rose-700 border border-rose-200 animate-pulse'
                              : 'bg-neutral-100 text-[#222222]'
                          }`}
                        >
                          <Icon
                            name="timer"
                            className={`size-3.5 ${isEndingSoon ? 'text-rose-600' : 'text-[#666666]'}`}
                          />
                          <span>{formatSecondsCountdown(adjustedSeconds)}</span>
                        </div>
                        {isEndingSoon && (
                          <span className="text-xs text-rose-600 font-semibold block">
                            🔥 Sắp kết thúc!
                          </span>
                        )}
                      </div>
                    ) : lot.status === 'UPCOMING' ? (
                      <div className="space-y-0.5">
                        <span className="text-[13px] text-sky-700 font-medium flex items-center gap-1">
                          <Icon name="event" className="size-3.5 text-sky-500" />
                          Bắt đầu sau {formatSecondsCountdown(lot.timeRemainingSeconds)}
                        </span>
                      </div>
                    ) : isCancelled ? (
                      <span className="text-[13px] text-rose-700 font-medium flex items-center gap-1">
                        <Icon name="cancel" className="size-3.5 text-rose-600" />
                        Đã hủy phiên
                      </span>
                    ) : (
                      <span className="text-[13px] text-[#666666] font-medium flex items-center gap-1">
                        <Icon name="check_circle" className="size-3.5 text-emerald-600" />
                        Đã kết thúc
                      </span>
                    )}
                  </td>

                  {/* Status Badge */}
                  <td className="py-4 px-4 whitespace-nowrap">
                    {lot.status === 'LIVE' ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                        ĐANG DIỄN RA
                      </span>
                    ) : lot.status === 'UPCOMING' ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-100 text-sky-800 border border-sky-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0"></span>
                        SẮP DIỄN RA
                      </span>
                    ) : isCancelled ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-200">
                        ĐÃ HỦY
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-neutral-100 text-neutral-800 border border-neutral-200">
                        ĐÃ KẾT THÚC
                      </span>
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
                          <span className="text-[11px] text-[#737373] block leading-tight">
                            {lot.topBidder.tier}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <span className="text-[#888888] text-xs italic">Chưa có lượt đặt</span>
                    )}
                  </td>

                  {/* Actions */}
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5 justify-end flex-wrap">
                      {canEdit && onEditAuction && (
                        <button
                          type="button"
                          onClick={() => onEditAuction(lot)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#444444] bg-[#FAF9F5] hover:bg-white border border-[#E5E2DA] hover:border-[#D0CCC2] rounded-lg transition cursor-pointer shadow-2xs"
                          title="Chỉnh sửa cấu hình trước giờ mở phiên"
                        >
                          <Icon name="edit" className="size-3.5 text-[#666666]" />
                          <span>Chỉnh sửa</span>
                        </button>
                      )}

                      {canCancel && onCancelAuction && (
                        <button
                          type="button"
                          onClick={() => onCancelAuction(lot)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition cursor-pointer"
                          title="Hủy phiên đấu giá (khi chưa có lượt đặt giá)"
                        >
                          <Icon name="cancel" className="size-3.5 text-rose-600" />
                          <span>Hủy phiên</span>
                        </button>
                      )}

                      {(lot.status === 'LIVE' || lot.status === 'UPCOMING') && !isCancelled && (
                        <button
                          type="button"
                          onClick={() => onNavigateCockpit(lot)}
                          className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D45E20] rounded-lg transition cursor-pointer shadow-xs active:scale-[0.99]"
                          title="Vào phòng đấu giá trực tiếp"
                        >
                          <Icon name="sensors" className="size-3.5 text-white animate-pulse" />
                          <span>Vào phòng đấu giá</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenBidHistory(lot)}
                        aria-label="Xem toàn bộ lịch sử đặt giá"
                        className="p-1.5 text-[#666666] hover:text-[#1A1A1A] hover:bg-[#FAF9F5] border border-transparent hover:border-[#E5E2DA] rounded-lg transition cursor-pointer"
                        title="Xem toàn bộ lịch sử đặt giá"
                      >
                        <Icon name="visibility" className="size-4" />
                      </button>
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-t border-[#E5E2DA] bg-[#FAF9F5] text-xs sm:text-sm">
          <span className="text-[#737373]">
            Trang <strong className="text-[#1A1A1A]">{pagination.page + 1}</strong> /{' '}
            {pagination.totalPages} ({pagination.totalElements} phiên đấu giá)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 0 || isLoading}
              onClick={() => onPageChange?.(Math.max(0, pagination.page - 1))}
              className="px-3 py-1.5 text-xs font-medium bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg disabled:opacity-40 cursor-pointer shadow-2xs"
            >
              Trang trước
            </button>
            <button
              type="button"
              disabled={pagination.page + 1 >= pagination.totalPages || isLoading}
              onClick={() => onPageChange?.(pagination.page + 1)}
              className="px-3 py-1.5 text-xs font-medium bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg disabled:opacity-40 cursor-pointer shadow-2xs"
            >
              Trang tiếp
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
