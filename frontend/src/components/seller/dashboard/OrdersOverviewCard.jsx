import { useState, useEffect, useMemo } from 'react'
import Icon from '../../common/Icon'
import { fetchAllSellerOrders } from '../../../api/orders'
import { formatVND } from '../../../utils/currency'

function OrdersOverviewCard({ onProcessOrders }) {
  const [orders, setOrders] = useState([])

  useEffect(() => {
    let isMounted = true
    fetchAllSellerOrders({ skipCatalogEnrichment: true })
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

  const { totalOrders, settledGmv, breakdown } = useMemo(() => {
    const total = orders.length
    const sumAmount = (list) =>
      list.reduce((acc, o) => acc + (Number(o.totalAmount ?? o.total) || 0), 0)
    const sumSellerNet = (list) =>
      list.reduce(
        (acc, o) =>
          acc + Math.max(0, (Number(o.subtotal ?? o.totalAmount ?? o.total) || 0) - (Number(o.discountAmount) || 0)),
        0
      )
    const pct = (count) => (total > 0 ? `${((count / total) * 100).toFixed(1)}%` : '0.0%')
    const rawPct = (count) => (total > 0 ? (count / total) * 100 : 0)
    const fmt = (amt) => (amt > 0 ? formatVND(amt) : '0 đ')

    const pending = orders.filter((o) =>
      ['PENDING_PAYMENT', 'PAID'].includes(String(o.status || '').toUpperCase())
    )
    const processing = orders.filter((o) =>
      ['CONFIRMED', 'PROCESSING'].includes(String(o.status || '').toUpperCase())
    )
    const shipping = orders.filter((o) =>
      ['SHIPPED', 'SHIPPING', 'IN_TRANSIT'].includes(String(o.status || '').toUpperCase())
    )
    const delivered = orders.filter((o) =>
      ['DELIVERED', 'COMPLETED'].includes(String(o.status || '').toUpperCase())
    )
    const cancelled = orders.filter((o) =>
      ['CANCELLED', 'REFUNDED', 'RETURNED'].includes(String(o.status || '').toUpperCase())
    )

    return {
      totalOrders: total,
      settledGmv: fmt(sumSellerNet(delivered)),
      breakdown: [
        {
          label: 'Chờ xác nhận',
          colorDot: 'bg-amber-500',
          barColor: 'bg-amber-500',
          labelColor: 'text-amber-900',
          count: pending.length,
          countColor: 'text-amber-700',
          percentage: pct(pending.length),
          widthPct: rawPct(pending.length),
          amount: fmt(sumAmount(pending)),
        },
        {
          label: 'Đang chuẩn bị',
          colorDot: 'bg-blue-600',
          barColor: 'bg-blue-600',
          labelColor: 'text-blue-900',
          count: processing.length,
          countColor: 'text-blue-700',
          percentage: pct(processing.length),
          widthPct: rawPct(processing.length),
          amount: fmt(sumAmount(processing)),
        },
        {
          label: 'Đang vận chuyển',
          colorDot: 'bg-purple-600',
          barColor: 'bg-purple-600',
          labelColor: 'text-purple-900',
          count: shipping.length,
          countColor: 'text-purple-700',
          percentage: pct(shipping.length),
          widthPct: rawPct(shipping.length),
          amount: fmt(sumAmount(shipping)),
        },
        {
          label: 'Đã giao thành công',
          colorDot: 'bg-emerald-600',
          barColor: 'bg-emerald-600',
          labelColor: 'text-emerald-900',
          count: delivered.length,
          countColor: 'text-emerald-700',
          percentage: pct(delivered.length),
          widthPct: rawPct(delivered.length),
          amount: fmt(sumSellerNet(delivered)),
        },
        {
          label: 'Đã hủy / Hoàn trả',
          colorDot: 'bg-rose-500',
          barColor: 'bg-rose-500',
          labelColor: 'text-rose-900',
          count: cancelled.length,
          countColor: 'text-rose-700',
          percentage: pct(cancelled.length),
          widthPct: rawPct(cancelled.length),
          amount: fmt(sumAmount(cancelled)),
        },
      ],
    }
  }, [orders])

  return (
    <div
      className="lg:col-span-4 bg-white border border-[#E5E2DA] rounded-lg p-6 shadow-sm flex flex-col justify-between"
      data-purpose="orders-breakdown-card"
    >
      <div>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#222222]">Tổng quan đơn hàng</h2>
          <span className="px-2 py-0.5 bg-neutral-100 text-[#434343] text-xs rounded font-medium">
            Toàn thời gian
          </span>
        </div>
        <div className="mt-2">
          <div className="text-2xl font-bold text-[#222222]">{totalOrders}</div>
          <p className="text-xs text-[#737373]">{settledGmv} doanh số đã đối soát</p>
        </div>

        {/* Gradient Progress Bar */}
        <div
          className="relative w-full h-3 rounded-full my-4 overflow-hidden shadow-inner ring-1 ring-black/5 bg-neutral-100 flex"
          title={`Phân bổ đơn hàng: ${totalOrders} đơn`}
        >
          {totalOrders > 0 ? (
            breakdown.map((item) =>
              item.widthPct > 0 ? (
                <div
                  key={item.label}
                  className={`h-full ${item.barColor}`}
                  style={{ width: `${item.widthPct}%` }}
                  title={`${item.label}: ${item.count} (${item.percentage})`}
                />
              ) : null
            )
          ) : (
            <div className="w-full h-full rounded-full bg-neutral-200" />
          )}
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
          <span>Đi tới Quản lý đơn hàng</span>
          <Icon name="arrow_forward" className="size-3.5" />
        </button>
      </div>
    </div>
  )
}

export default OrdersOverviewCard
