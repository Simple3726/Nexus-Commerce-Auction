import { useState, useEffect, useMemo } from 'react'
import Icon from '../../common/Icon'
import { navigate } from '../../../utils/navigation'
import { getSellerAuctions } from '../../../api/seller/auctions'
import { formatVND } from '../../../utils/currency'

function AuctionPerformanceCard({ onLaunchAuction }) {
  const [auctions, setAuctions] = useState([])

  useEffect(() => {
    let isMounted = true
    getSellerAuctions()
      .then((res) => {
        if (isMounted && Array.isArray(res)) {
          setAuctions(res)
        }
      })
      .catch(() => {})
    return () => {
      isMounted = false
    }
  }, [])

  const stats = useMemo(() => {
    const liveLots = auctions.filter((a) => String(a.status || '').toUpperCase() === 'LIVE')
    const totalBids = auctions.reduce((sum, a) => sum + (Number(a.bidsCount) || 0), 0)
    const avgBids = auctions.length > 0 ? (totalBids / auctions.length).toFixed(1) : '0.0'
    const startTotal = liveLots.reduce((sum, a) => sum + (Number(a.startingPrice) || 0), 0)
    const currentTotal = liveLots.reduce((sum, a) => sum + (Number(a.currentBid || a.startingPrice) || 0), 0)
    const upliftPct =
      startTotal > 0 ? (((currentTotal - startTotal) / startTotal) * 100).toFixed(1) : '0.0'

    return {
      liveCount: liveLots.length,
      totalBids: String(totalBids),
      avgBids,
      upliftPct: `${upliftPct}%`,
      startTotalStr: startTotal > 0 ? formatVND(startTotal) : '0 đ',
      currentTotalStr: currentTotal > 0 ? formatVND(currentTotal) : '0 đ',
      liveLots: liveLots.slice(0, 3),
    }
  }, [auctions])

  const metrics = [
    { label: 'Phiên đang mở', value: String(stats.liveCount), isHighlight: false },
    { label: 'Tổng lượt đặt', value: stats.totalBids, isHighlight: true },
    { label: 'TB lượt/phiên', value: stats.avgBids, isHighlight: false },
    { label: 'Tăng giá TB', value: stats.upliftPct, isHighlight: false },
  ]

  return (
    <div
      className="lg:col-span-5 bg-white border border-[#E5E2DA] rounded-lg p-5 shadow-sm flex flex-col justify-between"
      data-purpose="auction-performance-hub"
    >
      <div>
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <span className="p-1 bg-orange-100 text-[#E46E2E] rounded flex items-center justify-center">
              <Icon name="gavel" className="size-4" />
            </span>
            <h2 className="text-base font-bold text-[#222222]">Hiệu suất đấu giá</h2>
          </div>
          <span className="text-xs font-semibold text-[#737373] bg-neutral-100 px-2 py-0.5 rounded border border-neutral-200">
            {stats.liveCount} đang diễn ra
          </span>
        </div>

        {/* Auction Metrics 4-Box Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 my-3 text-center">
          {metrics.map((m) => (
            <div key={m.label} className="p-2 bg-[#FAF9F5] rounded border border-[#E5E2DA]">
              <div className="text-xs text-[#737373]">{m.label}</div>
              <div
                className={`text-lg font-bold ${
                  m.isHighlight ? 'text-[#E46E2E]' : 'text-[#222222]'
                }`}
              >
                {m.value}
              </div>
            </div>
          ))}
        </div>

        {/* Price Uplift Visual Bar */}
        <div className="p-3 bg-neutral-50 rounded-lg border border-[#E5E2DA] my-3">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-[#434343] font-medium">Mức chênh lệch so với giá khởi điểm</span>
            <span className="font-bold text-neutral-600">+{stats.upliftPct}</span>
          </div>
          <div className="w-full bg-neutral-200 h-2 rounded-full overflow-hidden flex">
            <div
              className="bg-neutral-300 h-full"
              style={{ width: stats.liveCount > 0 ? '60%' : '0%' }}
              title={`Tổng giá khởi điểm: ${stats.startTotalStr}`}
            ></div>
            <div
              className="bg-[#E46E2E] h-full"
              style={{ width: stats.liveCount > 0 ? '40%' : '0%' }}
              title={`Tổng giá đặt hiện tại: ${stats.currentTotalStr}`}
            ></div>
          </div>
          <div className="flex items-center justify-between text-xs text-[#666666] mt-2 tabular-nums gap-2">
            <span>Tổng khởi điểm: {stats.startTotalStr}</span>
            <span className="font-semibold text-[#1b1c1a]">Tổng hiện tại: {stats.currentTotalStr}</span>
          </div>
        </div>

        {/* Auctions Ending Soon List */}
        <div className="mt-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#222222] uppercase tracking-wide">
              Sắp kết thúc
            </span>
            <span className="text-xs text-[#737373]">Đếm ngược trực tiếp</span>
          </div>
          {stats.liveLots.length === 0 ? (
            <div className="py-6 px-4 bg-[#FAF9F5] border border-dashed border-[#E5E5E0] rounded-lg text-center space-y-1">
              <Icon name="gavel" className="size-5 text-[#999999] mx-auto" />
              <p className="text-[13px] font-semibold text-[#333333]">Chưa có phiên đấu giá đang diễn ra</p>
              <p className="text-xs text-[#737373]">
                Tạo phiên đấu giá trực tiếp để bắt đầu nhận lượt trả giá cạnh tranh theo thời gian thực.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {stats.liveLots.map((lot) => (
                <div
                  key={lot.id}
                  className="p-3 bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 pr-2">
                    <div className="text-[13px] font-semibold text-[#1b1c1a] truncate">{lot.title}</div>
                    <div className="text-xs text-[#666666] tabular-nums mt-0.5">{lot.bidsCount || 0} lượt đặt</div>
                  </div>
                  <div className="text-right shrink-0 text-sm font-bold text-[#E46E2E] tabular-nums whitespace-nowrap">
                    {formatVND(lot.currentBid || lot.startingPrice || 0)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Action Row */}
      <div className="flex items-center justify-between gap-3 pt-4 mt-4 border-t border-[#FAF9F5]">
        <button
          type="button"
          onClick={() => navigate('/seller/auctions')}
          className="text-xs font-semibold text-[#434343] hover:text-[#222222] transition cursor-pointer"
        >
          Xem tất cả đấu giá →
        </button>
        <button
          className="px-3.5 py-1.5 bg-[#E46E2E] text-white text-xs font-semibold rounded-lg hover:bg-[#CE5E20] transition shadow-sm cursor-pointer"
          type="button"
          onClick={onLaunchAuction || (() => navigate('/seller/auctions'))}
        >
          + Mở phiên đấu giá
        </button>
      </div>
    </div>
  )
}

export default AuctionPerformanceCard
