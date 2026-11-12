import Icon from '../../common/Icon';

function formatVND(amount) {
  return new Intl.NumberFormat('vi-VN').format(amount) + ' đ';
}

function getStatusBadge(status) {
  switch (status) {
    case 'PENDING_PAYMENT':
      return {
        bg: 'bg-amber-50 text-amber-900 border-amber-200',
        dot: 'bg-amber-500',
        label: 'Chờ thanh toán',
      };
    case 'PAID':
    case 'PENDING':
      return {
        bg: 'bg-sky-50 text-sky-800 border-sky-200',
        dot: 'bg-sky-600',
        label: 'Đã thanh toán – chờ xác nhận',
      };
    case 'CONFIRMED':
    case 'READY_TO_SHIP':
      return {
        bg: 'bg-blue-50 text-blue-900 border-blue-200',
        dot: 'bg-blue-700',
        label: 'Đã xác nhận – chờ tạo vận đơn',
      };
    case 'PROCESSING':
      return {
        bg: 'bg-purple-50 text-purple-900 border-purple-200',
        dot: 'bg-purple-600',
        label: 'Đang chuẩn bị hàng – chờ GHN lấy',
      };
    case 'SHIPPED':
    case 'IN_TRANSIT':
      return {
        bg: 'bg-orange-50 text-orange-900 border-orange-200',
        dot: 'bg-orange-600',
        label: 'Đang giao hàng',
      };
    case 'DELIVERED':
      return {
        bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        dot: 'bg-emerald-600',
        label: 'Đã giao thành công',
      };
    case 'CANCELLED':
    case 'CANCELLED_RETURN':
      return {
        bg: 'bg-rose-50 text-rose-800 border-rose-200',
        dot: 'bg-rose-500',
        label: 'Đã hủy',
      };
    case 'REFUNDED':
      return {
        bg: 'bg-neutral-100 text-neutral-800 border-neutral-300',
        dot: 'bg-neutral-500',
        label: 'Đã hoàn tiền',
      };
    default:
      return {
        bg: 'bg-gray-50 text-gray-700 border-gray-200',
        dot: 'bg-gray-400',
        label: status,
      };
  }
}

export function OrdersTable({
  orders,
  selectedOrderIds,
  onSelectOrder,
  onSelectAll,
  onConfirmOrder,
  onPrintLabel,
  onViewDetail,
  onBatchConfirm,
  onBatchPrint,
}) {
  const isAllSelected = orders.length > 0 && selectedOrderIds.length === orders.length;
  const isPartiallySelected =
    selectedOrderIds.length > 0 && selectedOrderIds.length < orders.length;

  return (
    <div className="bg-white border border-[#E5E2DA] rounded-2xl shadow-sm overflow-hidden flex flex-col">
      {/* Batch Floating Action Bar */}
      {selectedOrderIds.length > 0 && (
        <div className="bg-[#1A1A1A] text-white px-5 py-2.5 flex items-center justify-between gap-4 transition-all">
          <div className="flex items-center gap-2.5">
            <span className="w-5 h-5 rounded-full bg-[#E46E2E] flex items-center justify-center text-[11px] font-bold">
              {selectedOrderIds.length}
            </span>
            <span className="text-xs font-medium">
              đơn hàng đã chọn
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBatchConfirm}
              className="px-3 py-1 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-md transition-colors cursor-pointer"
            >
              Xác nhận hàng loạt
            </button>
            <button
              type="button"
              onClick={onBatchPrint}
              className="px-3 py-1 text-xs font-medium bg-[#E46E2E] hover:bg-[#D05C1E] text-white rounded-md transition-colors cursor-pointer"
            >
              In tem ({selectedOrderIds.length})
            </button>
            <button
              type="button"
              onClick={() => onSelectAll(false)}
              className="px-2 py-1 text-xs text-[#999999] hover:text-white transition-colors cursor-pointer"
            >
              Bỏ chọn
            </button>
          </div>
        </div>
      )}

      {/* Main Table Container */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm">
          <thead>
            <tr className="bg-[#FAF9F5] border-b border-[#E5E2DA] text-[11px] sm:text-xs font-semibold text-[#666666] uppercase tracking-wider">
              <th className="py-3.5 px-4 w-10 text-center">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  ref={(input) => {
                    if (input) input.indeterminate = isPartiallySelected;
                  }}
                  onChange={(e) => onSelectAll(e.target.checked)}
                  className="rounded border-[#DDD8CE] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer size-3.5"
                />
              </th>
              <th className="py-3.5 px-4 min-w-[140px]">Mã đơn hàng</th>
              <th className="py-3.5 px-4 min-w-[190px]">Khách hàng</th>
              <th className="py-3.5 px-4 min-w-[270px]">Sản phẩm</th>
              <th className="py-3.5 px-4 min-w-[140px]">Tổng thanh toán</th>
              <th className="py-3.5 px-4 min-w-[160px]">Trạng thái</th>
              <th className="py-3.5 px-4 min-w-[130px] text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EBE8DF]">
            {orders.length === 0 ? (
              <tr>
                <td colSpan="7" className="py-12 text-center text-[#737373]">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <Icon name="search_off" className="size-6 text-[#999999]" />
                    <span className="font-medium text-sm text-[#333333]">
                      Không tìm thấy đơn hàng nào
                    </span>
                    <span className="text-xs text-[#888888]">
                      Hãy thử điều chỉnh lại bộ lọc hoặc từ khóa tìm kiếm.
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              orders.map((order) => {
                const isSelected = selectedOrderIds.includes(order.id);
                const badge = getStatusBadge(order.status);

                return (
                  <tr
                    key={order.id}
                    className={`hover:bg-[#FAF9F5]/70 transition-colors ${
                      isSelected ? 'bg-orange-50/40' : ''
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="py-3.5 px-4 text-center align-top">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => onSelectOrder(order.id, e.target.checked)}
                        className="rounded border-[#DDD8CE] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer size-3.5 mt-0.5"
                      />
                    </td>

                    {/* Order ID & Time */}
                    <td className="py-3.5 px-4 align-top">
                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() => onViewDetail(order)}
                          className="font-bold text-[#1A1A1A] hover:text-[#E46E2E] cursor-pointer font-mono text-xs block"
                        >
                          {order.orderNumber}
                        </button>
                        <span
                          className={`inline-block px-1.5 py-0.2 text-[10px] font-medium rounded ${
                            order.type === 'AUCTION_WIN'
                              ? 'bg-purple-50 text-purple-800 border border-purple-200'
                              : 'bg-neutral-100 text-neutral-700 border border-neutral-200'
                          }`}
                        >
                          {order.typeLabel || (order.type === 'AUCTION_WIN' ? 'Đấu giá thắng' : 'Mua trực tiếp')}
                        </span>
                        <div className="text-[11px] text-[#737373]">{order.displayTime}</div>
                      </div>
                    </td>

                    {/* Buyer Information */}
                    <td className="py-3.5 px-4 align-top">
                      <div className="space-y-0.5">
                        <div className="font-semibold text-[#1A1A1A]">
                          {order.buyer.name}
                        </div>
                        <div className="text-[11px] text-[#666666] font-mono">
                          {order.buyer.phone}
                        </div>
                        <div
                          className="text-[11px] text-[#737373] line-clamp-1 max-w-[210px]"
                          title={order.buyer.address}
                        >
                          {order.buyer.address}
                        </div>
                      </div>
                    </td>

                    {/* Products details */}
                    <td className="py-3.5 px-4 align-top">
                      <div className="space-y-2">
                        {order.items.map((item, idx) => (
                          <div key={idx} className="flex items-start gap-2.5">
                            <img
                              src={item.thumbnail || item.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80'}
                              alt={item.title}
                              loading="lazy"
                              decoding="async"
                              className="w-10 h-10 rounded-lg object-cover border border-[#DDD8CE] bg-white shrink-0"
                              onError={(e) => {
                                const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';
                                if (e.target.src !== placeholder) {
                                  e.target.src = placeholder;
                                }
                              }}
                            />
                            <div className="space-y-0.5 min-w-0">
                              <h4
                                className="font-medium text-xs text-[#1A1A1A] line-clamp-1"
                                title={item.title}
                              >
                                {item.title}
                              </h4>
                              <p className="text-[11px] text-[#737373] line-clamp-1">
                                {item.variant || item.condition || 'Chính hãng'}
                              </p>
                              <div className="flex items-center gap-2 text-[11px]">
                                <span className="font-mono text-[#E46E2E] font-medium">
                                  {formatVND(item.unitPrice)}
                                </span>
                                <span className="text-[#888888]">×{item.quantity}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </td>

                    {/* Financials & Payout */}
                    <td className="py-3.5 px-4 align-top">
                      <div className="space-y-0.5">
                        <div className="font-bold text-[#1A1A1A]">
                          {formatVND(order.financials?.escrowTotal || order.financials?.totalAmount || 0)}
                        </div>
                        <div className="text-[11px] text-[#666666]">
                          Thực nhận: <span className="font-medium text-emerald-700">{formatVND(order.financials?.sellerNet || order.financials?.netSellerPayout || Math.round((order.financials?.escrowTotal || 0) * 0.95))}</span>
                        </div>
                      </div>
                    </td>

                    {/* Status & Carrier */}
                    <td className="py-3.5 px-4 align-top">
                      <div className="space-y-1">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full border ${badge.bg}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`}></span>
                          <span>{badge.label}</span>
                        </span>
                        <div className="text-[11px] text-[#666666]">
                          {order.fulfillment?.carrier || 'Giao Hàng Nhanh (GHN)'}
                        </div>
                        {order.fulfillment?.trackingNumber && order.fulfillment.trackingNumber !== 'Chưa tạo vận đơn' && (
                          <div className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-orange-50 border border-orange-200 rounded text-[10px] font-mono font-medium text-[#E46E2E]">
                            <span>GHN:</span>
                            <span className="font-bold">{order.fulfillment.trackingNumber}</span>
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Actions Column */}
                    <td className="py-3.5 px-4 align-top text-right">
                      <div className="flex flex-col items-end gap-1">
                        {(order.status === 'PAID' || order.status === 'PENDING') && (
                          <button
                            type="button"
                            onClick={() => onConfirmOrder(order)}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-md transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
                          >
                            Xác nhận đơn
                          </button>
                        )}

                        {(order.status === 'CONFIRMED' || order.status === 'READY_TO_SHIP') && (
                          <button
                            type="button"
                            onClick={() => onViewDetail(order)}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
                          >
                            Tạo vận đơn GHN
                          </button>
                        )}

                        {order.status === 'PROCESSING' && (
                          <button
                            type="button"
                            onClick={() => onPrintLabel(order)}
                            className="px-2 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                          >
                            In tem A5
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onViewDetail(order)}
                          className="px-2 py-0.5 text-[11px] text-[#666666] hover:text-[#1A1A1A] transition-colors cursor-pointer font-medium"
                        >
                          Chi tiết &gt;
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="bg-[#FAF9F5] border-t border-[#E5E2DA] px-4 py-2.5 flex items-center justify-between text-xs text-[#737373]">
        <div>
          Tổng cộng: <strong className="text-[#1A1A1A]">{orders.length}</strong> đơn hàng
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled
            className="px-2 py-1 border border-[#DDD8CE] rounded bg-white text-[#AAAAAA] cursor-not-allowed text-xs"
          >
            Trước
          </button>
          <span className="text-[#1A1A1A] px-2 font-medium">1 / 1</span>
          <button
            type="button"
            disabled
            className="px-2 py-1 border border-[#DDD8CE] rounded bg-white text-[#AAAAAA] cursor-not-allowed text-xs"
          >
            Sau
          </button>
        </div>
      </div>
    </div>
  );
}
