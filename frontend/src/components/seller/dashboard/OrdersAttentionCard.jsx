import { useState, useEffect, useMemo } from 'react'
import Icon from '../../common/Icon'
import { navigate } from '../../../utils/navigation'
import { fetchSellerOrders } from '../../../api/orders'
import { formatVND } from '../../../utils/currency'

function OrdersAttentionCard() {
  const [orders, setOrders] = useState([])

  useEffect(() => {
    let isMounted = true
    fetchSellerOrders({ skipCatalogEnrichment: true })
      .then((res) => {
        if (isMounted && Array.isArray(res)) {
          setOrders(res)
        }
      })
      .catch(() => {})
    return () => {
      isMounted = false
    }
  }, [])

  const urgentOrders = useMemo(
    () =>
      orders.filter((o) =>
        ['PAID', 'CONFIRMED', 'PROCESSING'].includes(String(o.status || '').toUpperCase())
      ),
    [orders]
  )

  const urgentCount = urgentOrders.length
  const totalPendingCount = urgentOrders.length

  return (
    <div className="lg:col-span-7 bg-white border border-[#E5E2DA] rounded-lg p-5 shadow-sm flex flex-col justify-between">
      <div>
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-[#FAF9F5] gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-[#222222]">Đơn hàng cần xử lý ngay</h2>
              <span className="px-2.5 py-0.5 text-xs font-bold bg-neutral-100 text-[#555555] rounded-full whitespace-nowrap">
                {urgentCount} khẩn cấp
              </span>
            </div>
            <p className="text-[13px] text-[#737373] mt-0.5">
              Các đơn hàng cần người bán xác nhận hoặc bàn giao vận chuyển ngay để đảm bảo cam kết SLA
            </p>
          </div>
          <span className="text-xs font-medium text-[#666666] whitespace-nowrap">
            SLA: Ổn định
          </span>
        </div>

        {/* Orders List or Empty State */}
        {urgentOrders.length === 0 ? (
          <div className="py-10 px-4 text-center">
            <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-2 border border-emerald-100">
              <Icon name="check_circle" className="size-5" />
            </div>
            <p className="text-sm font-semibold text-[#222222]">Tất cả đơn hàng đã được xử lý</p>
            <p className="text-xs text-[#737373] mt-0.5">
              Hiện không có đơn hàng nào đang chờ xác nhận hoặc giao gấp.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#FAF9F5] my-2">
            {urgentOrders.slice(0, 4).map((order) => (
              <div key={order.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#1b1c1a] truncate tabular-nums">
                    #{order.orderCode || order.id} • {order.buyerName || 'Khách hàng NEXUS'}
                  </div>
                  <div className="text-[13px] font-bold text-[#E46E2E] tabular-nums mt-0.5 whitespace-nowrap">
                    {formatVND(Number(order.totalAmount ?? order.total) || 0)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/seller/orders')}
                  className="px-3.5 py-1.5 rounded-lg bg-[#FFF5F0] text-[#E46E2E] border border-orange-200 text-xs font-semibold hover:bg-orange-100 transition cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Xử lý đơn
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer link */}
      <div className="pt-3 mt-2 border-t border-[#FAF9F5] flex items-center justify-between text-[13px]">
        <span className="text-[#737373]">Theo dõi SLA trực tiếp đang bật</span>
        <button
          type="button"
          onClick={() => navigate('/seller/orders')}
          className="font-semibold text-[#E46E2E] hover:underline cursor-pointer whitespace-nowrap"
        >
          Xem tất cả {totalPendingCount} đơn chờ xử lý →
        </button>
      </div>
    </div>
  )
}

export default OrdersAttentionCard
