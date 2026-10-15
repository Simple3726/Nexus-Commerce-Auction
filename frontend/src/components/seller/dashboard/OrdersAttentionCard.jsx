import { useState } from 'react'
import { ORDERS_ATTENTION_DATA } from '../../../api/seller/dashboard.mock'

function OrdersAttentionCard() {
  const { urgentCount, slaDeadline, totalPendingCount, orders: initialOrders } =
    ORDERS_ATTENTION_DATA

  const [orders, setOrders] = useState(initialOrders)

  const handleAction = (orderId) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'Completed',
              statusStyle: 'bg-emerald-50 text-emerald-800 border-emerald-200',
              actionLabel: 'Done âœ“',
              actionStyle: 'text-emerald-700 border border-emerald-300 bg-emerald-50',
            }
          : o
      )
    )
  }

  return (
    <div className="lg:col-span-7 bg-white border border-[#E5E2DA] rounded-lg p-5 shadow-sm flex flex-col justify-between">
      <div>
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-[#FAF9F5] gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-[#222222]">Orders Requiring Attention</h2>
              <span className="px-2 py-0.5 text-[11px] font-bold bg-amber-100 text-amber-800 rounded-full">
                {urgentCount} Urgent
              </span>
            </div>
            <p className="text-xs text-[#737373] mt-0.5">
              {urgentCount} orders currently require action to maintain SLA delivery guarantee
            </p>
          </div>
          <span className="text-[11px] text-[#737373] font-mono">
            SLA Deadline: {slaDeadline}
          </span>
        </div>

        {/* Table of Urgent Orders */}
        <div className="overflow-x-auto mt-3">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[11px] font-semibold text-[#737373] uppercase tracking-wider border-b border-[#E5E2DA] bg-[#FAF9F5]/60">
                <th className="py-2.5 px-3">Order & Buyer</th>
                <th className="py-2.5 px-2">Item</th>
                <th className="py-2.5 px-2">Time</th>
                <th className="py-2.5 px-2 text-right">Amount</th>
                <th className="py-2.5 px-2">Status</th>
                <th className="py-2.5 px-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FAF9F5]">
              {orders.map((order) => (
                <tr key={order.id} className="hover:bg-neutral-50/70 transition">
                  <td className="py-3 px-3">
                    <div className="font-semibold text-[#222222]">#{order.id}</div>
                    <div className="text-[11px] text-[#737373]">{order.buyer}</div>
                  </td>
                  <td className="py-3 px-2 font-medium text-[#434343]">
                    {order.isAuction && (
                      <span className="text-orange-700 font-semibold mr-1">[Auction]</span>
                    )}
                    {order.item}
                  </td>
                  <td className="py-3 px-2 text-[#737373] text-[11px]">{order.time}</td>
                  <td className="py-3 px-2 text-right font-bold text-[#222222]">{order.amount}</td>
                  <td className="py-3 px-2">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-semibold border rounded whitespace-nowrap ${order.statusStyle}`}
                    >
                      {order.status}
                    </span>
                  </td>
                  <td className="py-3 px-2 text-right">
                    <button
                      className={`px-2.5 py-1 text-xs font-semibold rounded transition cursor-pointer ${order.actionStyle}`}
                      onClick={() => handleAction(order.id)}
                    >
                      {order.actionLabel}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer link */}
      <div className="pt-3 mt-2 border-t border-[#FAF9F5] flex items-center justify-between text-xs">
        <span className="text-[#737373]">Batch processing saves approx. 14 mins</span>
        <a className="font-semibold text-[#E46E2E] hover:underline" href="#pending-orders">
          View All {totalPendingCount} Pending Orders â†’
        </a>
      </div>
    </div>
  )
}

export default OrdersAttentionCard


