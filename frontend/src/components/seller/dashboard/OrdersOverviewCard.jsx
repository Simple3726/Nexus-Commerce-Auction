import Icon from '../../common/Icon'

const DEFAULT_BREAKDOWN = [
  { label: 'Pending Action', colorDot: 'bg-amber-500', labelColor: 'text-amber-900', count: 0, countColor: 'text-amber-700', percentage: '0.0%', amount: '0 đ' },
  { label: 'Processing', colorDot: 'bg-blue-600', labelColor: 'text-blue-900', count: 0, countColor: 'text-blue-700', percentage: '0.0%', amount: '0 đ' },
  { label: 'In Transit', colorDot: 'bg-purple-600', labelColor: 'text-purple-900', count: 0, countColor: 'text-purple-700', percentage: '0.0%', amount: '0 đ' },
  { label: 'Delivered', colorDot: 'bg-emerald-600', labelColor: 'text-emerald-900', count: 0, countColor: 'text-emerald-700', percentage: '0.0%', amount: '0 đ' },
  { label: 'Cancelled / Return', colorDot: 'bg-rose-500', labelColor: 'text-rose-900', count: 0, countColor: 'text-rose-700', percentage: '0.0%', amount: '0 đ' },
]

function OrdersOverviewCard({ onProcessOrders }) {
  const totalOrders = 0
  const gmv = '0 đ GMV Settled'
  const periodBadge = 'All Time'
  const breakdown = DEFAULT_BREAKDOWN
  const actionButtonLabel = 'Go to Orders Console'

  return (
    <div
      className="lg:col-span-4 bg-white border border-[#E5E2DA] rounded-lg p-6 shadow-sm flex flex-col justify-between"
      data-purpose="orders-breakdown-card"
    >
      <div>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#222222]">Orders Overview</h2>
          <span className="px-2 py-0.5 bg-neutral-100 text-[#434343] text-xs rounded font-medium">
            {periodBadge}
          </span>
        </div>
        <div className="mt-2">
          <div className="text-2xl font-bold text-[#222222]">{totalOrders}</div>
          <p className="text-xs text-[#737373]">{gmv}</p>
        </div>

        {/* Gradient Progress Bar */}
        <div
          className="relative w-full h-3 rounded-full my-4 overflow-hidden shadow-inner ring-1 ring-black/5 bg-neutral-100"
          title="Orders Distribution: 0 Orders"
        >
          <div className="w-full h-full rounded-full bg-neutral-200" />
        </div>

        {/* Detailed Status Breakdown List */}
        <div className="space-y-3 mt-4 text-xs">
          {breakdown.map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${item.colorDot}`}></span>
                <span className={`font-medium truncate ${item.labelColor}`}>{item.label}</span>
              </div>
              <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                <span className={`font-semibold min-w-[20px] text-right ${item.countColor}`}>{item.count}</span>
                <span className="text-[#737373] min-w-[38px] text-right">{item.percentage}</span>
                <span className="text-[#1A1A1A] font-semibold font-mono whitespace-nowrap min-w-[105px] text-right">
                  {item.amount}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Fast CTA Footer Button */}
      <div className="pt-5 mt-4 border-t border-[#FAF9F5]">
        <button
          type="button"
          onClick={onProcessOrders}
          className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-[#FFF5F0] hover:bg-orange-100 text-[#E46E2E] border border-orange-200 text-xs font-semibold rounded-lg transition cursor-pointer"
        >
          <span>{actionButtonLabel}</span>
          <Icon name="arrow_forward" className="size-3.5" />
        </button>
      </div>
    </div>
  )
}

export default OrdersOverviewCard
