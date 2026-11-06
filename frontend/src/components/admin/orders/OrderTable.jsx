function formatVND(amount) {
  if (!amount && amount !== 0) return '0 đ';
  return new Intl.NumberFormat('vi-VN').format(amount) + ' đ';
}

export default function OrderTable({
  orders,
  selectedOrderIds,
  onToggleSelectAll,
  onToggleSelectOrder,
  onInspectOrder,
  onOpenEscrowModal,
  onCopyTracking,
}) {
  const isAllSelected =
    orders.length > 0 && selectedOrderIds.length === orders.length

  const getStatusBadge = (status, label) => {
    switch (status) {
      case 'PENDING_PAYMENT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            {label || 'Chờ thanh toán'}
          </span>
        )
      case 'PAID':
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-800 border border-sky-200">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
            {label || 'Đã thanh toán – chờ xác nhận'}
          </span>
        )
      case 'CONFIRMED':
      case 'READY_TO_SHIP':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-900 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-700"></span>
            {label || 'Đã xác nhận – chờ tạo vận đơn'}
          </span>
        )
      case 'PROCESSING':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-900 border border-purple-200">
            <span className="w-1.5 h-1.5 rounded-full bg-purple-600"></span>
            {label || 'Đang chuẩn bị hàng – chờ GHN lấy'}
          </span>
        )
      case 'SHIPPED':
      case 'IN_TRANSIT':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-orange-50 text-orange-900 border border-orange-200">
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500"></span>
            {label || 'Đang giao hàng'}
          </span>
        )
      case 'DELIVERED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
            {label || 'Đã giao thành công'}
          </span>
        )
      case 'CANCELLED':
      case 'CANCELLED_RETURN':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-800 border border-rose-200">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
            {label || 'Đã hủy'}
          </span>
        )
      case 'REFUNDED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-neutral-100 text-neutral-800 border border-neutral-300">
            <span className="w-1.5 h-1.5 rounded-full bg-neutral-500"></span>
            {label || 'Đã hoàn tiền'}
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-neutral-100 text-neutral-700">
            {label || status}
          </span>
        )
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-[#efeeea] shadow-xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#efeeea] bg-[#faf9f5] text-[11px] font-semibold uppercase tracking-wider text-[#574239]">
              <th className="py-3.5 pl-4 pr-2 w-10">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Select all orders"
                  className="w-4 h-4 rounded border-[#dec0b4] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer"
                />
              </th>
              <th className="py-3.5 px-3 min-w-[130px]">Mã đơn &amp; Hình thức</th>
              <th className="py-3.5 px-3 min-w-[220px]">Sản phẩm</th>
              <th className="py-3.5 px-3 min-w-[180px]">Người mua / Người bán</th>
              <th className="py-3.5 px-3 min-w-[150px]">Tổng thanh toán</th>
              <th className="py-3.5 px-3 min-w-[170px]">Vận chuyển GHN</th>
              <th className="py-3.5 px-3 min-w-[150px]">Trạng thái</th>
              <th className="py-3.5 pr-4 pl-3 text-right min-w-[110px]">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#efeeea] text-xs text-[#1b1c1a]">
            {orders.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#574239]">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-[36px] text-[#dec0b4]">
                      receipt_long
                    </span>
                    <p className="font-medium text-sm text-[#1b1c1a]">Không tìm thấy đơn hàng phù hợp</p>
                    <p className="text-xs text-[#574239]">Hãy thử đặt lại từ khóa tìm kiếm hoặc bộ lọc trạng thái.</p>
                  </div>
                </td>
              </tr>
            ) : (
              orders.map((order) => {
                const isSelected = selectedOrderIds.includes(order.id)
                const firstItem = order.items?.[0]

                return (
                  <tr
                    key={order.id}
                    className={`hover:bg-[#faf9f5]/80 transition-colors ${
                      isSelected ? 'bg-[#faf9f5]' : ''
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="py-4 pl-4 pr-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelectOrder(order.id)}
                        aria-label={`Select order ${order.orderNumber}`}
                        className="w-4 h-4 rounded border-[#dec0b4] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer"
                      />
                    </td>

                    {/* Order ID & Type */}
                    <td className="py-4 px-3">
                      <div className="flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => onInspectOrder(order)}
                          className="font-bold text-[#1b1c1a] hover:text-[#E46E2E] transition-colors text-left flex items-center gap-1 cursor-pointer font-mono"
                        >
                          <span>{order.orderNumber}</span>
                          <span className="material-symbols-outlined text-[14px]">open_in_new</span>
                        </button>

                        <div className="flex items-center gap-1">
                          <span
                            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                              order.type === 'AUCTION_WIN' || order.type === 'auction'
                                ? 'bg-purple-50 text-purple-800 border border-purple-200'
                                : 'bg-neutral-100 text-neutral-700 border border-neutral-200'
                            }`}
                          >
                            {order.type === 'AUCTION_WIN' || order.type === 'auction' ? 'Đấu giá thắng' : 'Mua trực tiếp'}
                          </span>
                        </div>

                        <span className="text-[11px] text-[#574239]">{order.displayTime || order.createdAt}</span>
                      </div>
                    </td>

                    {/* Product Item Preview */}
                    <td className="py-4 px-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={firstItem?.thumbnail || firstItem?.imageUrl || firstItem?.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80'}
                          alt={firstItem?.title}
                          loading="lazy"
                          decoding="async"
                          className="w-12 h-12 rounded-lg object-cover border border-[#efeeea] shrink-0 bg-neutral-100"
                          onError={(e) => {
                            const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';
                            if (e.target.src !== placeholder) {
                              e.target.src = placeholder;
                            }
                          }}
                        />
                        <div className="flex flex-col min-w-0">
                          <span
                            className="font-semibold text-[#1b1c1a] truncate max-w-[200px]"
                            title={firstItem?.title}
                          >
                            {firstItem?.title}
                          </span>
                          <span className="text-[11px] text-[#574239] font-mono">
                            SKU: {firstItem?.sku || 'SKU-NEXUS'} • SL: {firstItem?.quantity || 1}
                          </span>
                          <span className="text-[11px] text-[#574239]">
                            {firstItem?.condition || 'Chính hãng'}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Buyer / Seller */}
                    <td className="py-4 px-3">
                      <div className="flex flex-col gap-1.5">
                        {/* Buyer */}
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] uppercase font-bold text-[#574239] w-12">Mua:</span>
                          <span className="font-semibold text-[#1b1c1a] truncate max-w-[120px]">
                            {order.buyer?.name}
                          </span>
                        </div>

                        {/* Seller */}
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] uppercase font-bold text-[#574239] w-12">Bán:</span>
                          <span className="text-[#574239] truncate max-w-[120px]">
                            {order.seller?.name}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Financials & Escrow */}
                    <td className="py-4 px-3">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-bold text-[#1b1c1a]">
                          {formatVND(order.financials?.totalAmount || order.financials?.escrowTotal)}
                        </span>

                        <span className="text-[11px] text-emerald-700 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[12px]">lock</span>
                          <span>Đã ký quỹ Escrow</span>
                        </span>
                      </div>
                    </td>

                    {/* Fulfillment & Carrier */}
                    <td className="py-4 px-3">
                      <div className="flex flex-col gap-1">
                        <span className="font-medium text-[#1b1c1a]">
                          {order.fulfillment?.carrier || 'GHN Express'}
                        </span>

                        <div className="flex items-center gap-1">
                          <code className="text-[10px] text-[#E46E2E] bg-orange-50 px-1.5 py-0.5 rounded border border-orange-200 font-mono font-bold">
                            {order.fulfillment?.trackingNumber || order.trackingNumber || 'Chưa tạo vận đơn'}
                          </code>
                          {order.fulfillment?.trackingNumber && order.fulfillment.trackingNumber !== 'Chưa tạo vận đơn' && (
                            <button
                              type="button"
                              onClick={() => onCopyTracking(order.fulfillment.trackingNumber)}
                              className="p-0.5 text-[#574239] hover:text-[#1b1c1a] rounded transition-colors cursor-pointer"
                              title="Sao chép mã"
                            >
                              <span className="material-symbols-outlined text-[14px]">content_copy</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Escrow / Order Status */}
                    <td className="py-4 px-3">
                      <div className="space-y-1">
                        {getStatusBadge(order.status, order.statusLabel)}
                        {order.statusLockedByAdmin && (
                          <div className="inline-flex items-center gap-1 px-1.5 py-0.2 bg-amber-50 border border-amber-300 rounded text-[10px] font-semibold text-amber-900 block">
                            🔒 Khóa Admin
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="py-4 pr-4 pl-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onInspectOrder(order)}
                          className="px-2.5 py-1 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
                          title="Trọng tài / Can thiệp trạng thái"
                        >
                          Trọng tài
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}