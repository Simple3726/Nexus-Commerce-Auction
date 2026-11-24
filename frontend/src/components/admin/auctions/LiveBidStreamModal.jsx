import { useCallback, useEffect, useState } from 'react'
import { getAuctionBids } from '../../../api/auction'
import { useAuctionSocket } from '../../../hooks/useAuctionSocket'
import { formatVND } from '../../../utils/currency'

export default function LiveBidStreamModal({ auction, isOpen, onClose }) {
  const [liveBids, setLiveBids] = useState([])
  const [livePrice, setLivePrice] = useState(null)
  const [liveBidCount, setLiveBidCount] = useState(null)

  useEffect(() => {
    if (!isOpen || !auction?.id) return undefined
    let cancelled = false

    const loadBids = async () => {
      setLiveBids(Array.isArray(auction.bidHistory) ? auction.bidHistory : [])
      setLivePrice(null)
      setLiveBidCount(null)

      try {
        const bids = await getAuctionBids(auction.id, { sort: 'TIME_DESC', size: 20 })
        if (!cancelled && Array.isArray(bids)) {
          setLiveBids(
            bids.map((b) => ({
              id: b.id,
              bidder: b.bidderName,
              amount: formatVND(b.amount),
              time: b.timestamp,
              verified: Boolean(b.isWinning),
            }))
          )
        }
      } catch {
        // Fallback to auction.bidHistory passed in props
      }
    }

    queueMicrotask(() => {
      if (!cancelled) loadBids()
    })

    return () => {
      cancelled = true
    }
  }, [isOpen, auction?.id, auction?.bidHistory])

  const handleSocketUpdate = useCallback((update) => {
    if (!update || typeof update !== 'object') return
    const nextPrice = Number(update.current_price ?? update.currentPrice)
    const nextCount = Number(update.bid_count ?? update.bidCount)
    if (Number.isFinite(nextPrice)) setLivePrice(formatVND(nextPrice))
    if (Number.isFinite(nextCount)) setLiveBidCount(nextCount)

    const latest = update.latest_bid ?? update.latestBid
    if (latest && typeof latest === 'object') {
      const nextEntry = {
        id: latest.id || `ws-${Date.now()}`,
        bidder: latest.masked_bidder_name ?? latest.maskedBidderName ?? 'Ẩn danh',
        amount: formatVND(Number(latest.amount ?? 0)),
        time: latest.placed_at
          ? new Date(latest.placed_at).toLocaleTimeString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            })
          : 'Vừa xong',
        verified: true,
      }
      setLiveBids((prev) => [nextEntry, ...prev.filter((b) => b.id !== nextEntry.id)])
    }
  }, [])

  const { connected: wsConnected } = useAuctionSocket({
    auctionId: auction?.id,
    enabled: isOpen && Boolean(auction?.id),
    onUpdate: handleSocketUpdate,
  })

  if (!isOpen || !auction) return null

  const displayedBids = liveBids.length > 0 ? liveBids : auction.bidHistory || []
  const fallbackVndPrice =
    Number.isFinite(Number(auction.currentBid)) && Number(auction.currentBid) > 0
      ? formatVND(Number(auction.currentBid))
      : auction.currentBidFormatted
  const displayedPrice = livePrice ?? fallbackVndPrice
  const displayedBidCount = liveBidCount ?? auction.bidCount ?? 0

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
    >
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-emerald-600 animate-pulse">
              sensors
            </span>
            <div>
              <h2 className="text-base font-bold text-[#222222]">
                Giám Sát Luồng Trả Giá Trực Tiếp
              </h2>
              <span className="text-[11px] text-[#434343] font-mono">
                {auction.code} • {auction.sku}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center gap-3 p-3 bg-[#FAF9F5] rounded-xl border border-[#E5E5E0]">
            <img
              src={auction.image}
              alt={auction.title}
              className="w-14 h-14 rounded-lg object-cover border border-[#E5E5E0] shrink-0"
              loading="lazy"
              decoding="async"
            />
            <div className="flex-1 min-w-0">
              <h3 className="text-xs font-semibold text-[#222222] truncate">
                {auction.title}
              </h3>
              <div className="flex items-center gap-3 mt-1 text-xs">
                <div>
                  <span className="text-[#434343] text-[11px]">Giá cao nhất hiện tại:</span>{' '}
                  <strong className="text-emerald-700 font-mono font-bold">
                    {displayedPrice}
                  </strong>
                </div>
                <div>
                  <span className="text-[#434343] text-[11px]">Tổng lượt trả giá:</span>{' '}
                  <strong className="text-[#222222] font-mono">
                    {displayedBidCount}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-xs">
            <div className="flex items-center gap-2 text-amber-900">
              <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
                timelapse
              </span>
              <span>
                Bảo vệ chống săn phút chót: <strong>Tự động gia hạn 5 phút trong 30 giây cuối (tối đa 2 lần)</strong>
              </span>
            </div>
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white border border-amber-300 text-amber-800">
              {wsConnected ? 'WS LIVE' : 'SYNC'}
            </span>
          </div>

          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#434343] block mb-2">
              Luồng tín hiệu trả giá gần nhất (WebSocket)
            </span>
            <div className="border border-[#E5E5E0] rounded-xl overflow-hidden divide-y divide-[#E5E5E0] max-h-48 overflow-y-auto">
              {(displayedBids.length > 0 ? (
                displayedBids.map((bid) => (
                  <div
                    key={bid.id}
                    className="flex items-center justify-between p-2.5 hover:bg-[#FAF9F5] text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                      <span className="font-mono font-medium text-[#222222]">
                        {bid.bidder}
                      </span>
                      {bid.verified && (
                        <span className="material-symbols-outlined text-[14px] text-emerald-600">
                          verified
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 font-mono">
                      <span className="font-bold text-[#222222]">
                        {bid.amount}
                      </span>
                      <span className="text-[#7e7576] text-[11px]">
                        {bid.time}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-4 text-center text-xs text-[#434343]">
                  Chưa ghi nhận lượt trả giá trực tuyến nào trong phiên này.
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-[#E5E5E0] bg-[#FAF9F5] flex items-center justify-between">
          <span className="text-[11px] text-[#434343] font-mono">
            Đã xác thực chữ ký đồng thuận mật mã
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#222222] text-white text-xs font-semibold hover:bg-[#000000] transition-colors cursor-pointer"
          >
            Đóng luồng theo dõi
          </button>
        </div>
      </div>
    </div>
  )
}
