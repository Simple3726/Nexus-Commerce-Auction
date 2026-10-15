import Icon from '../../common/Icon'
import { AUCTION_PERFORMANCE_DATA } from '../../../api/seller/dashboard.mock'

function AuctionPerformanceCard({ onLaunchAuction }) {
  const {
    badge,
    metrics,
    uplift,
    endingSoonAuctions,
    totalAuctions,
  } = AUCTION_PERFORMANCE_DATA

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
            <h2 className="text-base font-bold text-[#222222]">Auction Performance</h2>
          </div>
          <span className="text-xs font-semibold text-[#E46E2E] bg-orange-50 px-2 py-0.5 rounded border border-orange-200">
            {badge}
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
            <span className="text-[#434343] font-medium">{uplift.label}</span>
            <span className="font-bold text-emerald-700">{uplift.premiumBadge}</span>
          </div>
          <div className="w-full bg-neutral-200 h-2 rounded-full overflow-hidden flex">
            <div
              className="bg-neutral-400 h-full"
              style={{ width: uplift.startFloorRatio }}
              title={`Starting Floor: ${uplift.startTotal}`}
            ></div>
            <div
              className="bg-[#E46E2E] h-full"
              style={{ width: uplift.highestBidRatio }}
              title={`Current Highest Bid: ${uplift.currentTotal}`}
            ></div>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#737373] mt-1.5">
            <span>Start Total: {uplift.startTotal}</span>
            <span className="font-semibold text-[#222222]">Current Total: {uplift.currentTotal}</span>
          </div>
        </div>

        {/* Auctions Ending Soon List */}
        <div className="mt-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#222222] uppercase tracking-wide">
              Ending Soon (Urgent)
            </span>
            <span className="text-[11px] text-[#737373]">Pulsing countdown</span>
          </div>
          <div className="space-y-2.5">
            {endingSoonAuctions.map((auction) => (
              <div
                key={auction.id}
                className="p-2.5 bg-white border border-[#E5E2DA] rounded-lg hover:border-orange-300 transition flex items-center justify-between"
              >
                <div>
                  <h3 className="text-xs font-semibold text-[#222222]">{auction.title}</h3>
                  <div className="flex items-center gap-2 mt-0.5 text-[11px] text-[#737373]">
                    <span>{auction.bids}</span>
                    <span>•</span>
                    <span className={`font-medium ${auction.statusColor}`}>{auction.status}</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold text-[#E46E2E]">{auction.price}</div>
                  {auction.isUrgent ? (
                    <div className="text-[11px] font-semibold text-orange-700 bg-orange-100 px-1.5 py-0.2 rounded mt-0.5 inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-orange-600 animate-pulse-subtle"></span>
                      {auction.countdown}
                    </div>
                  ) : (
                    <div className="text-[11px] font-semibold text-neutral-700 bg-neutral-100 px-1.5 py-0.2 rounded mt-0.5 inline-flex items-center gap-1">
                      {auction.countdown}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Action Row */}
      <div className="flex items-center justify-between gap-3 pt-4 mt-4 border-t border-[#FAF9F5]">
        <a className="text-xs font-semibold text-[#434343] hover:text-[#222222] transition" href="#auctions">
          View All {totalAuctions} Auctions â†’
        </a>
        <button
          className="px-3.5 py-1.5 bg-[#E46E2E] text-white text-xs font-semibold rounded-lg hover:bg-[#CE5E20] transition shadow-sm cursor-pointer"
          type="button"
          onClick={onLaunchAuction}
        >
          + Launch Live Auction
        </button>
      </div>
    </div>
  )
}

export default AuctionPerformanceCard


