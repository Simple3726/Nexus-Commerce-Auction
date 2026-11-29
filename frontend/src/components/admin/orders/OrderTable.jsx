import { useMemo, useState } from 'react'
import { getPaymentMethodMeta } from '../../../api/orders'
import { Button, Card, PaginationBar } from '../../ui'

function formatVND(amount) {
  if (!amount && amount !== 0) return '0 đ';
  return new Intl.NumberFormat('vi-VN').format(amount) + ' đ';
}

function getEscrowBadge(status) {
  switch (status) {
    case 'PENDING_PAYMENT':
      return {
        label: 'Chưa thanh toán',
        icon: 'schedule',
        className: 'text-amber-700',
      }
    case 'CANCELLED':
    case 'CANCELLED_RETURN':
      return {
        label: 'Đã hủy / Không ký quỹ',
        icon: 'cancel',
        className: 'text-rose-700',
      }
    case 'REFUNDED':
      return {
        label: 'Đã hoàn tiền',
        icon: 'undo',
        className: 'text-neutral-600',
      }
    default:
      return {
        label: 'Đã ký quỹ Escrow',
        icon: 'lock',
        className: 'text-emerald-700',
      }
  }
}

export default function OrderTable({
  orders,
  isLoading = false,
  selectedOrderIds,
  onToggleSelectAll,
  onToggleSelectOrder,
  onInspectOrder,
  onCopyTracking,
}) {
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const totalPages = Math.max(1, Math.ceil(orders.length / pageSize))
  const safeCurrentPage = Math.min(currentPage, totalPages)

  const paginatedOrders = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * pageSize
    return orders.slice(startIndex, startIndex + pageSize)
  }, [orders, safeCurrentPage, pageSize])

  const isAllSelected =
    orders.length > 0 && selectedOrderIds.length === orders.length

  const getStatusBadge = (status, label) => {
    switch (status) {
      case 'PENDING_PAYMENT':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold leading-tight bg-amber-50 text-amber-800 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"></span>
            <span>{label || 'Chờ thanh toán'}</span>
          </span>
        )
      case 'PAID':
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold leading-tight bg-sky-50 text-sky-800 border border-sky-200">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0"></span>
            <span>{label || 'Đã thanh toán – chờ xác nhận'}</span>
          </span>
        )
      case 'CONFIRMED':
      case 'READY_TO_SHIP':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold leading-tight bg-blue-50 text-blue-900 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-700 shrink-0"></span>
            <span>{label || 'Đã xác nhận – chờ tạo vận đơn'}</span>
          </span>
        )
      case 'PROCESSING':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold leading-tight bg-purple-50 text-purple-900 border border-purple-200">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-600 shrink-0"></span>
            <span>{label || 'Đang chuẩn bị hàng – chờ GHN lấy'}</span>
          </span>
        )
      case 'SHIPPED':
      case 'IN_TRANSIT':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold leading-tight bg-orange-50 text-orange-900 border border-orange-200">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500 shrink-0"></span>
            <span>{label || 'Đang giao hàng'}</span>
          </span>
        )
      case 'DELIVERED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold leading-tight bg-emerald-50 text-emerald-800 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0"></span>
            <span>{label || 'Đã giao thành công'}</span>
          </span>
        )
      case 'CANCELLED':
      case 'CANCELLED_RETURN':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold leading-tight bg-rose-50 text-rose-800 border border-rose-200">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"></span>
            <span>{label || 'Đã hủy'}</span>
          </span>
        )
      case 'REFUNDED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold leading-tight bg-neutral-100 text-neutral-800 border border-neutral-300">
            <span className="w-1.5 h-1.5 rounded-full bg-neutral-500 shrink-0"></span>
            <span>{label || 'Đã hoàn tiền'}</span>
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold leading-tight bg-neutral-100 text-neutral-700">
            <span>{label || status}</span>
          </span>
        )
    }
  }

  return (
    <Card className="bg-white rounded-2xl border-[#efeeea] shadow-xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#efeeea] bg-[#faf9f5] text-[11px] font-semibold uppercase tracking-wider text-[#574239]">
              <th scope="col" className="py-3 pl-3 pr-1.5 w-8">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Chọn tất cả đơn hàng"
                  className="w-4 h-4 rounded border-[#dec0b4] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer"
                />
              </th>
              <th scope="col" className="py-3 px-2 whitespace-nowrap">Mã đơn &amp; Hình thức</th>
              <th scope="col" className="py-3 px-2 whitespace-nowrap">Sản phẩm</th>
              <th scope="col" className="py-3 px-2 whitespace-nowrap">Người mua / Người bán</th>
              <th scope="col" className="py-3 px-2 whitespace-nowrap">Tổng thanh toán</th>
              <th scope="col" className="py-3 px-2 whitespace-nowrap">Vận chuyển GHN</th>
              <th scope="col" className="py-3 px-2 whitespace-nowrap">Trạng thái</th>
              <th
                scope="col"
                className="sticky right-0 z-10 bg-[#faf9f5] shadow-[-6px_0_10px_-6px_rgba(27,28,26,0.12)] py-3 pl-2 pr-3 text-right whitespace-nowrap"
              >
                Thao tác
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#efeeea] text-xs text-[#1b1c1a]">
            {isLoading && orders.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#574239]" aria-live="polite">
                  <div className="flex flex-col items-center justify-center gap-2.5">
                    <div className="w-10 h-10 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E]" aria-hidden="true">
                      <span className="material-symbols-outlined text-[22px] animate-spin">
                        sync
                      </span>
                    </div>
                    <p className="font-semibold text-sm text-[#1b1c1a]">
                      Đang tải danh sách đơn hàng...
                    </p>
                    <p className="text-xs text-[#737373]">
                      Hệ thống đang đồng bộ dữ liệu đơn hàng toàn sàn, vui lòng chờ giây lát.
                    </p>
                  </div>
                </td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#574239]">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-[36px] text-[#dec0b4]" aria-hidden="true">
                      receipt_long
                    </span>
                    <p className="font-medium text-sm text-[#1b1c1a]">Không tìm thấy đơn hàng phù hợp</p>
                    <p className="text-xs text-[#574239]">Hãy thử đặt lại từ khóa tìm kiếm hoặc bộ lọc trạng thái.</p>
                  </div>
                </td>
              </tr>
            ) : (
              paginatedOrders.map((order) => {
                const isSelected = selectedOrderIds.includes(order.id)
                const firstItem = order.items?.[0]

                return (
                  <tr
                    key={order.id}
                    className={`group hover:bg-[#faf9f5]/80 transition-colors ${
                      isSelected ? 'bg-[#faf9f5]' : ''
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="py-3.5 pl-3 pr-1.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelectOrder(order.id)}
                        aria-label={`Chọn đơn hàng ${order.orderNumber}`}
                        className="w-4 h-4 rounded border-[#dec0b4] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer"
                      />
                    </td>

                    {/* Order ID & Type */}
                    <td className="py-3.5 px-2">
                      <div className="flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => onInspectOrder(order)}
                          className="font-bold text-xs text-[#1b1c1a] hover:text-[#E46E2E] transition-colors text-left flex items-center gap-1 cursor-pointer tabular-nums max-w-[155px] 2xl:max-w-[210px]"
                          title={order.orderNumber}
                        >
                          <span className="truncate">{order.orderNumber}</span>
                          <span className="material-symbols-outlined text-[13px] shrink-0">open_in_new</span>
                        </button>

                        <div className="flex items-center gap-1">
                          <span
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap ${
                              order.type === 'AUCTION_WIN' || order.type === 'auction'
                                ? 'bg-purple-50 text-purple-800 border border-purple-200'
                                : 'bg-neutral-100 text-neutral-700 border border-neutral-200'
                            }`}
                          >
                            {order.type === 'AUCTION_WIN' || order.type === 'auction' ? 'Đấu giá thắng' : 'Mua trực tiếp'}
                          </span>
                        </div>

                        <span className="text-[11px] text-[#666666] tabular-nums whitespace-nowrap">{order.displayTime || order.createdAt}</span>
                      </div>
                    </td>

                    {/* Product Item Preview */}
                    <td className="py-3.5 px-2">
                      <div className="flex items-center gap-2">
                        <img
                          src={firstItem?.thumbnail || firstItem?.imageUrl || firstItem?.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80'}
                          alt={firstItem?.title}
                          loading="lazy"
                          decoding="async"
                          className="w-9 h-9 rounded-lg object-cover border border-[#efeeea] shrink-0 bg-neutral-100"
                          onError={(e) => {
                            const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';
                            if (e.target.src !== placeholder) {
                              e.target.src = placeholder;
                            }
                          }}
                        />
                        <div className="flex flex-col min-w-0 max-w-[140px] xl:max-w-[175px] 2xl:max-w-[210px]">
                          <span
                            className="text-[13px] font-semibold text-[#1b1c1a] truncate"
                            title={firstItem?.title}
                          >
                            {firstItem?.title}
                          </span>
                          <div className="flex items-center gap-1 text-[11px] text-[#555555] tabular-nums mt-0.5">
                            <span className="truncate" title={firstItem?.sku || 'SKU-NEXUS'}>
                              SKU: {firstItem?.sku || 'SKU-NEXUS'}
                            </span>
                            <span className="shrink-0 whitespace-nowrap">• SL: {firstItem?.quantity || 1}</span>
                          </div>
                          <span className="text-[11px] text-[#666666] whitespace-nowrap">
                            {firstItem?.condition || 'Chính hãng'}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Buyer / Seller */}
                    <td className="py-3.5 px-2">
                      <div className="flex flex-col gap-1">
                        {/* Buyer */}
                        <div className="flex items-center gap-1 whitespace-nowrap">
                          <span className="text-[11px] font-semibold text-[#666666] w-7 shrink-0">Mua:</span>
                          <span className="text-xs font-semibold text-[#1b1c1a] truncate max-w-[96px] xl:max-w-[125px]" title={order.buyer?.name}>
                            {order.buyer?.name}
                          </span>
                        </div>

                        {/* Seller */}
                        <div className="flex items-center gap-1 whitespace-nowrap">
                          <span className="text-[11px] font-semibold text-[#666666] w-7 shrink-0">Bán:</span>
                          <span className="text-xs text-[#555555] truncate max-w-[96px] xl:max-w-[125px]" title={order.seller?.name}>
                            {order.seller?.name}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Financials & Escrow */}
                    <td className="py-3.5 px-2 whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        <span className="text-sm font-bold text-[#1b1c1a] tabular-nums">
                          {formatVND(order.financials?.totalAmount || order.financials?.escrowTotal)}
                        </span>

                        {(() => {
                          const escrow = getEscrowBadge(order.status)
                          const pm = getPaymentMethodMeta(order.paymentMethod)
                          return (
                            <>
                              <span className={`text-[11px] font-medium flex items-center gap-1 ${escrow.className}`}>
                                <span className="material-symbols-outlined text-[12px]">{escrow.icon}</span>
                                <span>{escrow.label}</span>
                              </span>
                              <span
                                className={`inline-flex items-center w-fit px-1.5 py-0.5 rounded text-[10px] font-semibold border ${pm.badgeClass}`}
                                title={pm.label}
                              >
                                {pm.shortLabel}
                              </span>
                            </>
                          )
                        })()}
                      </div>
                    </td>

                    {/* Fulfillment & Carrier */}
                    <td className="py-3.5 px-2 whitespace-nowrap">
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-medium text-[#1b1c1a]">
                          {order.fulfillment?.carrier || 'GHN Express'}
                        </span>

                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-[#E46E2E] bg-orange-50 px-1.5 py-0.5 rounded border border-orange-200 tabular-nums font-bold">
                            {order.fulfillment?.trackingNumber || order.trackingNumber || 'Chưa tạo vận đơn'}
                          </span>
                          {order.fulfillment?.trackingNumber && order.fulfillment.trackingNumber !== 'Chưa tạo vận đơn' && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => onCopyTracking(order.fulfillment.trackingNumber)}
                              className="p-0.5 text-[#574239] hover:text-[#1b1c1a] rounded"
                              aria-label={`Sao chép mã vận đơn ${order.fulfillment.trackingNumber}`}
                              title="Sao chép mã"
                            >
                              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">content_copy</span>
                            </Button>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Escrow / Order Status */}
                    <td className="py-3.5 px-2">
                      <div className="space-y-1 max-w-[145px] xl:max-w-[165px]">
                        {getStatusBadge(order.status, order.statusLabel)}
                        {order.statusLockedByAdmin && (
                          <div className="inline-flex items-center gap-1 px-1.5 py-0.2 bg-amber-50 border border-amber-300 rounded text-[10px] font-semibold text-amber-900 whitespace-nowrap">
                            🔒 Khóa Admin
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Actions */}
                    <td
                      className={`sticky right-0 z-10 py-3.5 pl-2 pr-3 text-right shadow-[-6px_0_10px_-6px_rgba(27,28,26,0.12)] ${
                        isSelected ? 'bg-[#faf9f5]' : 'bg-white group-hover:bg-[#faf9f5]'
                      }`}
                    >
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="brand"
                          size="xs"
                          onClick={() => onInspectOrder(order)}
                          className="px-2.5 py-1 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg shadow-2xs whitespace-nowrap"
                          aria-label={`Xem chi tiết và xử lý đơn hàng ${order.orderNumber}`}
                          title="Xem chi tiết & Xử lý đơn hàng"
                        >
                          Xử lý
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {!isLoading && orders.length > 0 && (
        <PaginationBar
          currentPage={safeCurrentPage}
          totalPages={totalPages}
          totalItems={orders.length}
          pageSize={pageSize}
          pageSizeOptions={[10, 20, 50, 100]}
          onPageChange={setCurrentPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize)
            setCurrentPage(1)
          }}
          itemLabel="đơn hàng"
          ariaLabel="Phân trang danh sách đơn hàng"
          className="px-4 py-3 border-t border-[#e5e2de] bg-[#faf9f5]/60 rounded-none border-x-0 border-b-0"
        />
      )}
    </Card>
  )
}