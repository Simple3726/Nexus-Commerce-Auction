import Icon from '../../common/Icon'
import { ORDERS_OVERVIEW_DATA } from '../../../data/sellerDashboardData'

function OrdersOverviewCard({ onProcessOrders }) {
  const {
    totalOrders,
    gmv,
    periodBadge,
    progressSegments,
    breakdown,
    actionButtonLabel,
  } = ORDERS_OVERVIEW_DATA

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

        {/* Segmented Progress Bar representing distribution */}
        <div className="w-full h-3 bg-neutral-100 rounded-full flex overflow-hidden my-4 ring-1 ring-neutral-200">
          {progressSegments.map((segment, idx) => (
            <div
              key={idx}
              className={segment.bg}
              style={{ width: segment.width }}
              title={segment.title}
            ></div>
          ))}
        </div>

        {/* Detailed Status Breakdown List */}
        <div className="space-y-3 mt-4 text-xs">
          {breakdown.map((item) => (
            <div key={item.label} className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${item.colorDot}`}></span>
                <span className={`font-medium ${item.labelColor}`}>{item.label}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className={`font-semibold ${item.countColor}`}>{item.count}</span>
                <span className="text-[#737373] w-10 text-right">{item.percentage}</span>
                <span className="text-[#434343] font-mono w-16 text-right">{item.amount}</span>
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
