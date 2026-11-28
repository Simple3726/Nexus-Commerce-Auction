import { useCallback, useEffect, useState } from 'react'
import Icon from '../../common/Icon'
import { formatVND, formatAuctionCategoryVi } from '../../../api/seller/auctions'
import { getAuctionBids } from '../../../api/auction'

function formatBidDateTime(bid) {
  if (bid?.timeAgo) return bid.timeAgo
  if (bid?.placedAt) {
    const parsed = new Date(bid.placedAt)
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    }
  }
  return bid?.timestamp || 'Vừa xong'
}

export function AuctionBidHistoryDrawer({ lot, isOpen, onClose }) {
  const [bids, setBids] = useState(() => (Array.isArray(lot?.bids) ? lot.bids : []))
  const [isLoading, setIsLoading] = useState(false)
  const [loadError, setLoadError] = useState(null)

  const lotId = lot?.id
  const lotBids = lot?.bids

  const fetchBids = useCallback(
    async (isCancelled = () => false) => {
      if (!lotId) return
      const fallbackBids = Array.isArray(lotBids) ? lotBids : []
      setBids(fallbackBids)
      if (fallbackBids.length === 0) {
        setIsLoading(true)
      }
      setLoadError(null)

      try {
        const fetched = await getAuctionBids(lotId, { sort: 'TIME_DESC', size: 50 })
        if (!isCancelled() && Array.isArray(fetched) && (fetched.length > 0 || fallbackBids.length === 0)) {
          setBids(fetched)
        }
      } catch (err) {
        if (!isCancelled() && fallbackBids.length === 0) {
          setLoadError(err?.message || 'Không thể tải lịch sử đặt giá.')
        }
      } finally {
        if (!isCancelled()) {
          setIsLoading(false)
        }
      }
    },
    [lotId, lotBids]
  )

  useEffect(() => {
    if (!isOpen || !lotId) return undefined
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) {
        fetchBids(() => cancelled)
      }
    })
    return () => {
      cancelled = true
    }
  }, [isOpen, lotId, fetchBids])

  if (!isOpen || !lot) return null

  const displayedCount = bids.length > 0 ? bids.length : lot.totalBids || 0

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-white h-full shadow-2xl flex flex-col justify-between border-l border-[#E5E2DA] animate-in slide-in-from-right duration-250">
        {/* Header */}
        <div className="p-4 border-b border-[#E5E2DA] flex items-start justify-between bg-[#FAF9F5]">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#E46E2E] bg-orange-50 border border-orange-200 px-1.5 py-0.2 rounded">
                {lot.lotNumber}
              </span>
              <span className="text-xs text-[#737373] font-medium">
                {formatAuctionCategoryVi(lot.category)}
              </span>
            </div>
            <h3 className="text-sm font-bold text-[#1A1A1A] mt-1 line-clamp-1">
              {lot.title}
            </h3>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-xs text-[#666666]">Giá đặt hiện tại:</span>
              <span className="font-bold text-sm text-[#1A1A1A]">
                {formatVND(lot.currentBid)}
              </span>
              {lot.isReserveMet && (
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                  Đã đạt giá sàn
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#737373] hover:text-[#1A1A1A] hover:bg-white rounded-lg border border-transparent hover:border-[#E5E2DA] transition cursor-pointer"
            title="Đóng ngăn chi tiết"
          >
            <Icon name="close" className="size-5" />
          </button>
        </div>

        {/* Bidding Timeline Log */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-[#666666]">
            <span>Dòng thời gian đặt giá ({displayedCount} lượt)</span>
            <span className="text-[11px] text-[#888888]">Bảo đảm ký quỹ 100%</span>
          </div>

          {isLoading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2 text-[#666666] text-xs">
              <Icon name="progress_activity" className="size-5 animate-spin text-[#E46E2E]" />
              <span>Đang tải lịch sử đặt giá...</span>
            </div>
          ) : loadError ? (
            <div className="text-center py-8 px-4 rounded-xl border border-rose-200 bg-rose-50/60 space-y-2">
              <p className="text-xs text-rose-700 font-medium">{loadError}</p>
              <button
                type="button"
                onClick={() => fetchBids()}
                className="px-3 py-1.5 text-xs font-semibold text-rose-800 bg-white hover:bg-rose-50 border border-rose-200 rounded-lg transition cursor-pointer"
              >
                Thử lại
              </button>
            </div>
          ) : bids.length === 0 ? (
            <div className="text-center py-10 text-[#888888] text-xs">
              Chưa có lượt đặt giá nào được ghi nhận cho lô này.
            </div>
          ) : (
            <div className="space-y-2.5">
              {bids.map((b, idx) => (
                <div
                  key={b.id || idx}
                  className={`p-3 rounded-xl border transition-all ${
                    b.isWinning
                      ? 'bg-emerald-50/70 border-emerald-200 ring-1 ring-emerald-300'
                      : 'bg-[#FAF9F5] border-[#EBE8DF]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center font-mono text-xs font-bold ${
                          b.isWinning
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#E5E2DA] text-[#666666]'
                        }`}
                      >
                        #{idx + 1}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-[#1A1A1A]">
                            {b.alias || b.bidderName || b.baseBidderName || 'Ẩn danh'}
                          </span>
                          {(b.escrowSecured ?? lot.depositRequired) && (
                            <span
                              className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-emerald-800 bg-emerald-100/80 px-1 py-0.2 rounded"
                              title="Đã xác thực tiền cọc ký quỹ"
                            >
                              <Icon name="verified_user" className="size-3 text-emerald-600" />
                              Ký quỹ
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-[#737373]">{formatBidDateTime(b)}</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="font-mono text-xs font-bold text-[#1A1A1A] block">
                        {formatVND(b.amount)}
                      </span>
                      {b.isWinning && (
                        <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">
                          {lot.status === 'ENDED' ? 'Giá cao nhất' : 'Đang dẫn đầu'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-[#E5E2DA] bg-[#FAF9F5] flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2 text-xs font-semibold text-[#444444] bg-white hover:bg-neutral-50 border border-[#E5E2DA] rounded-lg transition cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  )
}
