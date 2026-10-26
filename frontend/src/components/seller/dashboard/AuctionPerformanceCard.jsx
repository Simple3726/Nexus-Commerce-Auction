import Icon from '../../common/Icon'
import { navigate } from '../../../utils/navigation'

function AuctionPerformanceCard({ onLaunchAuction }) {
  const metrics = [
    { label: 'Active Lots', value: '0', isHighlight: false },
    { label: 'Total Bids', value: '0', isHighlight: true },
    { label: 'Avg Bids/Lot', value: '0.0', isHighlight: false },
    { label: 'Avg Uplift', value: '0.0%', isHighlight: false },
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
            <h2 className="text-base font-bold text-[#222222]">Auction Performance</h2>
          </div>
          <span className="text-xs font-semibold text-[#737373] bg-neutral-100 px-2 py-0.5 rounded border border-neutral-200">
            0 Active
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
            <span className="text-[#434343] font-medium">Reserve vs Final Price Uplift</span>
            <span className="font-bold text-neutral-600">+0.0% Premium</span>
          </div>
          <div className="w-full bg-neutral-200 h-2 rounded-full overflow-hidden flex">
            <div
              className="bg-neutral-300 h-full"
              style={{ width: '0%' }}
              title="Starting Floor: 0 đ"
            ></div>
            <div
              className="bg-[#E46E2E] h-full"
              style={{ width: '0%' }}
              title="Current Highest Bid: 0 đ"
            ></div>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#737373] mt-1.5">
            <span>Start Total: 0 đ</span>
            <span className="font-semibold text-[#222222]">Current Total: 0 đ</span>
          </div>
        </div>

        {/* Auctions Ending Soon List */}
        <div className="mt-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#222222] uppercase tracking-wide">
              Ending Soon
            </span>
            <span className="text-[11px] text-[#737373]">Live countdown</span>
          </div>
          <div className="py-6 px-4 bg-[#FAF9F5] border border-dashed border-[#E5E2DA] rounded-lg text-center space-y-1">
            <Icon name="gavel" className="size-5 text-[#999999] mx-auto" />
            <p className="text-xs font-semibold text-[#333333]">No active auctions running</p>
            <p className="text-[11px] text-[#737373]">
              Launch a live lot to start receiving real-time competitive bids.
            </p>
          </div>
        </div>
      </div>

      {/* Action Row */}
      <div className="flex items-center justify-between gap-3 pt-4 mt-4 border-t border-[#FAF9F5]">
        <button
          type="button"
          onClick={() => navigate('/seller/auctions')}
          className="text-xs font-semibold text-[#434343] hover:text-[#222222] transition cursor-pointer"
        >
          View All Auctions →
        </button>
        <button
          className="px-3.5 py-1.5 bg-[#E46E2E] text-white text-xs font-semibold rounded-lg hover:bg-[#CE5E20] transition shadow-sm cursor-pointer"
          type="button"
          onClick={onLaunchAuction || (() => navigate('/seller/auctions'))}
        >
          + Launch Live Auction
        </button>
      </div>
    </div>
  )
}

export default AuctionPerformanceCard
