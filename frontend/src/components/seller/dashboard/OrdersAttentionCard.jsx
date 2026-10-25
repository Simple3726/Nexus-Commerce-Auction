import Icon from '../../common/Icon'
import { navigate } from '../../../utils/navigation'

function OrdersAttentionCard() {
  const urgentCount = 0
  const totalPendingCount = 0

  return (
    <div className="lg:col-span-7 bg-white border border-[#E5E2DA] rounded-lg p-5 shadow-sm flex flex-col justify-between">
      <div>
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-[#FAF9F5] gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-[#222222]">Orders Requiring Attention</h2>
              <span className="px-2 py-0.5 text-[11px] font-bold bg-neutral-100 text-[#737373] rounded-full">
                {urgentCount} Urgent
              </span>
            </div>
            <p className="text-xs text-[#737373] mt-0.5">
              Orders requiring immediate seller confirmation or dispatch to maintain SLA guarantee
            </p>
          </div>
          <span className="text-[11px] text-[#737373] font-mono">
            SLA: Normal
          </span>
        </div>

        {/* Empty Orders State */}
        <div className="py-10 px-4 text-center">
          <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-2 border border-emerald-100">
            <Icon name="check_circle" className="size-5" />
          </div>
          <p className="text-xs font-semibold text-[#222222]">All orders are up to date</p>
          <p className="text-[11px] text-[#737373] mt-0.5">
            You have no orders currently awaiting urgent confirmation or dispatch.
          </p>
        </div>
      </div>

      {/* Footer link */}
      <div className="pt-3 mt-2 border-t border-[#FAF9F5] flex items-center justify-between text-xs">
        <span className="text-[#737373]">Live SLA tracking enabled</span>
        <button
          type="button"
          onClick={() => navigate('/seller/orders')}
          className="font-semibold text-[#E46E2E] hover:underline cursor-pointer"
        >
          View All {totalPendingCount} Pending Orders →
        </button>
      </div>
    </div>
  )
}

export default OrdersAttentionCard
