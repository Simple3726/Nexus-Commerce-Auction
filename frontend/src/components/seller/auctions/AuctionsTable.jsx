import { useState, useEffect } from 'react'
import Icon from '../../common/Icon'
import { formatVND, formatSecondsCountdown } from '../../../api/seller/auctions'
import { formatAuctionCategoryVi } from './AuctionsFilterToolbar'

export function AuctionsTable({
  auctions = [],
  onOpenBidHistory,
  onExtendTime,
  onNavigateCockpit,
}) {
  const [ticker, setTicker] = useState(0)

  useEffect(() => {
    const interval = setInterval(() => {
      setTicker((prev) => prev + 1)
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  if (auctions.length === 0) {
    return (
      <div className="bg-white border border-[#E5E2DA] rounded-xl p-12 text-center space-y-3 shadow-xs">
        <div className="w-12 h-12 rounded-full bg-[#FAF9F5] border border-[#E5E2DA] flex items-center justify-center mx-auto text-[#737373]">
          <Icon name="gavel" className="size-6 text-[#888888]" />
        </div>
        <h3 className="text-sm font-bold text-[#1A1A1A]">Không tìm thấy phiên đấu giá nào</h3>
        <p className="text-xs text-[#737373] max-w-sm mx-auto">
          Chưa có phiên đấu giá nào khớp với bộ lọc hiện tại. Hãy thử xóa từ khóa tìm kiếm hoặc chọn trạng thái khác.
        </p>
      </div>
    )
  }

  return (
    <div className="bg-white border border-[#E5E2DA] rounded-xl overflow-hidden shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#FAF9F5] border-b border-[#E5E2DA] text-[11px] font-semibold text-[#666666] uppercase tracking-wider">
              <th className="py-3 px-4">Lô &amp; Sản phẩm</th>
              <th className="py-3 px-4">Giá đặt hiện tại / Mức giá</th>
              <th className="py-3 px-4">Hoạt động trả giá</th>
              <th className="py-3 px-4">Thời gian còn lại</th>
              <th className="py-3 px-4">Trạng thái</th>
              <th className="py-3 px-4">Người dẫn đầu</th>
              <th className="py-3 px-4 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0ECE1] text-xs">
            {auctions.map((lot) => {
              const adjustedSeconds = Math.max(0, (lot.timeRemainingSeconds || 0) - ticker)
              const isEndingSoon = lot.status === 'LIVE' && adjustedSeconds < 3600

              return (
                <tr
                  key={lot.id}
                  className="hover:bg-[#FCFBF8] transition-colors group"
                >
                  {/* Lot & Product Info */}
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={lot.image}
                        alt={lot.title}
                        loading="lazy"
                        decoding="async"
                        className="w-12 h-12 rounded-lg object-cover border border-[#E5E2DA] shrink-0 bg-neutral-100"
                        onError={(e) => {
                          e.target.onerror = null
                          e.target.src =
                            'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=400&q=80'
                        }}
                      />
                      <div className="min-w-0 max-w-xs sm:max-w-sm">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] font-bold text-[#E46E2E] bg-orange-50 border border-orange-200 px-1.5 py-0.2 rounded">
                            {lot.lotNumber}
                          </span>
                          <span className="text-[11px] text-[#737373] font-medium">
                            {formatAuctionCategoryVi(lot.category)}
                          </span>
                        </div>
                        <h4 className="text-xs font-bold text-[#1A1A1A] line-clamp-1 mt-0.5 group-hover:text-[#E46E2E] transition-colors">
                          {lot.title}
                        </h4>
                        <span className="text-[10px] text-[#888888] font-mono block">
                          SKU: {lot.sku}
                        </span>
                      </div>
                    </div>
                  </td>

                  {/* Pricing Details */}
                  <td className="py-3.5 px-4">
                    {lot.status === 'UPCOMING' ? (
                      <div>
                        <span className="text-[11px] text-[#737373] block">Giá khởi điểm</span>
                        <span className="font-bold text-xs text-[#1A1A1A]">
                          {formatVND(lot.startingPrice)}
                        </span>
                        <span className="text-[10px] text-[#888888] block">
                          Giá sàn: {formatVND(lot.reservePrice)}
                        </span>
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-baseline gap-1">
                          <span className="font-bold text-sm text-[#1A1A1A]">
                            {formatVND(lot.currentBid)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {lot.isReserveMet ? (
                            <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                              Đã đạt giá sàn
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded">
                              Chưa đạt giá sàn
                            </span>
                          )}
                          <span className="text-[10px] text-[#737373]">
                            +{formatVND(lot.bidIncrement)} bước giá tối thiểu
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
                        className="inline-flex items-center gap-1 font-bold text-xs text-sky-700 hover:text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 px-2 py-1 rounded cursor-pointer transition-colors"
                        title="Xem lịch sử đặt giá"
                      >
                        <Icon name="history" className="size-3.5 text-sky-600" />
                        <span>{lot.totalBids} lượt đặt</span>
                      </button>
                    </div>
                    {lot.uniqueBidders > 0 && (
                      <span className="text-[10px] text-[#737373] mt-0.5 block">
                        {lot.uniqueBidders} người tham gia
                      </span>
                    )}
                  </td>

                  {/* Time Remaining */}
                  <td className="py-3.5 px-4">
                    {lot.status === 'LIVE' ? (
                      <div className="space-y-0.5">
                        <div
                          className={`font-mono text-xs font-bold inline-flex items-center gap-1.5 px-2 py-0.5 rounded ${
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
                          <span className="text-[10px] text-rose-600 font-semibold block">
                            🔥 Sắp kết thúc!
                          </span>
                        )}
                      </div>
                    ) : lot.status === 'UPCOMING' ? (
                      <div className="space-y-0.5">
                        <span className="text-[11px] text-sky-700 font-medium flex items-center gap-1">
                          <Icon name="event" className="size-3.5 text-sky-500" />
                          Bắt đầu sau {formatSecondsCountdown(lot.timeRemainingSeconds)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[11px] text-[#737373] font-medium flex items-center gap-1">
                        <Icon name="check_circle" className="size-3.5 text-emerald-600" />
                        Đã kết thúc
                      </span>
                    )}
                  </td>

                  {/* Status Badge */}
                  <td className="py-3.5 px-4">
                    {lot.status === 'LIVE' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
                        ĐANG DIỄN RA
                      </span>
                    ) : lot.status === 'UPCOMING' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800">
                        <span className="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
                        SẮP DIỄN RA
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-neutral-200 text-neutral-800">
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
                          className="w-6 h-6 rounded-full object-cover border border-[#E5E2DA]"
                        />
                        <div>
                          <span className="font-semibold text-xs text-[#222222] block leading-tight">
                            {lot.topBidder.alias}
                          </span>
                          <span className="text-[10px] text-[#737373] block leading-tight">
                            {lot.topBidder.tier}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <span className="text-[#888888] text-[11px] italic">Chưa có lượt đặt</span>
                    )}
                  </td>

                  {/* Actions */}
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5 justify-end">
                      {lot.status === 'LIVE' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onExtendTime(lot.id, 15)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#444444] bg-[#FAF9F5] hover:bg-white border border-[#E5E2DA] hover:border-[#D0CCC2] rounded-md transition cursor-pointer"
                            title="Gia hạn thêm 15 phút"
                          >
                            <Icon name="more_time" className="size-3.5 text-[#666666]" />
                            <span>+15 phút</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onNavigateCockpit(lot)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-md transition cursor-pointer shadow-2xs"
                            title="Mở phòng điều hành đấu giá trực tiếp"
                          >
                            <Icon name="sensors" className="size-3.5 text-white animate-pulse" />
                            <span>Phòng đấu giá</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenBidHistory(lot)}
                        aria-label="Xem toàn bộ lịch sử đặt giá"
                        className="p-1 text-[#666666] hover:text-[#1A1A1A] hover:bg-[#FAF9F5] border border-transparent hover:border-[#E5E2DA] rounded transition cursor-pointer"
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
    </div>
  )
}
