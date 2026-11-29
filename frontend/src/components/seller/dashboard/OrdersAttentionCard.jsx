import { useState, useEffect, useMemo } from 'react'
import Icon from '../../common/Icon'
import { navigate } from '../../../utils/navigation'
import { fetchSellerOrders } from '../../../api/orders'
import { formatVND } from '../../../utils/currency'
import { formatFriendlyOrderCode } from '../../../utils/orderCode'

function resolveBuyerName(order) {
  const candidates = [
    order?.receiver?.fullName,
    order?.receiver?.name,
    order?.buyer?.name,
    order?.buyerName,
    order?.destination?.recipientName,
  ]
  for (const candidate of candidates) {
    const clean = String(candidate || '').trim()
    if (clean) return clean
  }
  return 'Khách hàng'
}

function resolveOrderStatusMeta(status) {
  const key = String(status || '').toUpperCase()
  if (key === 'CONFIRMED') {
    return {
      label: 'Chờ gửi hàng',
      cls: 'bg-sky-50 text-sky-700 border-sky-200',
    }
  }
  if (key === 'PROCESSING') {
    return {
      label: 'Đang đóng gói',
      cls: 'bg-orange-50 text-orange-700 border-orange-200',
    }
  }
  return {
    label: 'Chờ xác nhận',
    cls: 'bg-amber-50 text-amber-700 border-amber-200',
  }
}

function resolveOrderSummary(order) {
  const items = Array.isArray(order?.items) ? order.items : []
  const firstTitle = String(
    items[0]?.title || items[0]?.productName || items[0]?.productTitle || ''
  ).trim()
  if (firstTitle) {
    return items.length > 1 ? `${firstTitle} (+${items.length - 1} sp)` : firstTitle
  }
  const count = Number(order?.itemCount || items.length || 0)
  return count > 0 ? `${count} sản phẩm` : ''
}

function formatShortOrderTime(iso) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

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
              Các đơn hàng cần xác nhận hoặc bàn giao vận chuyển sớm để giao đúng hẹn
            </p>
          </div>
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
            {urgentOrders.slice(0, 4).map((order) => {
              const displayCode = formatFriendlyOrderCode(order.orderCode || order.orderNumber || order.id)
              const buyerName = resolveBuyerName(order)
              const statusMeta = resolveOrderStatusMeta(order.status)
              const summary = resolveOrderSummary(order)
              const shortTime = formatShortOrderTime(order.createdAt || order.placedAt)

              return (
                <div key={order.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        title={order.id}
                        className="text-[13px] font-bold text-[#1b1c1a] tabular-nums whitespace-nowrap"
                      >
                        {displayCode}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border whitespace-nowrap ${statusMeta.cls}`}
                      >
                        {statusMeta.label}
                      </span>
                      <span className="text-[13px] font-medium text-[#4b4744] truncate">
                        • {buyerName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1 min-w-0 text-xs">
                      <span className="text-[13px] font-bold text-[#E46E2E] tabular-nums whitespace-nowrap shrink-0">
                        {formatVND(Number(order.totalAmount ?? order.total) || 0)}
                      </span>
                      {summary && (
                        <span className="text-[#737373] truncate">
                          · {summary}
                        </span>
                      )}
                      {shortTime && (
                        <span className="text-[#9a938d] whitespace-nowrap shrink-0 hidden sm:inline">
                          · {shortTime}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(`/seller/orders?order=${encodeURIComponent(order.id)}`)
                    }
                    className="px-3.5 py-1.5 rounded-lg bg-[#FFF5F0] text-[#E46E2E] border border-orange-200 text-xs font-semibold hover:bg-orange-100 transition cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    Xử lý đơn
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Footer link */}
      <div className="pt-3 mt-2 border-t border-[#FAF9F5] flex items-center justify-between text-[13px]">
        <span className="text-[#737373]">Cập nhật đơn chờ xử lý tự động</span>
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
