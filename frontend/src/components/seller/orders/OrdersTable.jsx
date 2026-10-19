import Icon from '../../common/Icon';

function formatVND(amount) {
  return new Intl.NumberFormat('vi-VN').format(amount) + ' đ';
}

function getStatusBadge(status) {
  switch (status) {
    case 'PENDING':
      return {
        bg: 'bg-amber-50 text-amber-800 border-amber-200',
        dot: 'bg-amber-500',
        label: 'Chờ xác nhận',
      };
    case 'READY_TO_SHIP':
      return {
        bg: 'bg-blue-50 text-blue-700 border-blue-200',
        dot: 'bg-blue-500',
        label: 'Chờ lấy hàng',
      };
    case 'IN_TRANSIT':
      return {
        bg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        dot: 'bg-indigo-500',
        label: 'Đang vận chuyển',
      };
    case 'DELIVERED':
      return {
        bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        dot: 'bg-emerald-500',
        label: 'Đã giao thành công',
      };
    case 'CANCELLED_RETURN':
      return {
        bg: 'bg-rose-50 text-rose-700 border-rose-200',
        dot: 'bg-rose-500',
        label: 'Đã hủy / Quá hạn',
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
  onMarkShipped,
  onViewDetail,
  onBatchConfirm,
  onBatchPrint,
}) {
  const isAllSelected = orders.length > 0 && selectedOrderIds.length === orders.length;
  const isPartiallySelected =
    selectedOrderIds.length > 0 && selectedOrderIds.length < orders.length;

  return (
    <div className="bg-white border border-[#E5E2DA] rounded-2xl shadow-sm overflow-hidden flex flex-col">
      {/* Batch Floating Action Bar (Appears when >= 1 order selected) */}
      {selectedOrderIds.length > 0 && (
        <div className="bg-[#222222] text-white px-5 py-3 flex items-center justify-between gap-4 animate-fadeIn transition-all">
          <div className="flex items-center gap-3">
            <span className="w-6 h-6 rounded-full bg-[#E46E2E] flex items-center justify-center text-xs font-bold">
              {selectedOrderIds.length}
            </span>
            <span className="text-xs sm:text-sm font-semibold">
              đơn hàng đã được chọn để xử lý hàng loạt
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBatchConfirm}
              className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors cursor-pointer"
            >
              Xác nhận loạt ({selectedOrderIds.length})
            </button>
            <button
              type="button"
              onClick={onBatchPrint}
              className="px-3 py-1.5 text-xs font-semibold bg-[#E46E2E] hover:bg-[#D05C1E] text-white rounded-lg transition-colors cursor-pointer"
            >
              In nhãn vận đơn ({selectedOrderIds.length})
            </button>
            <button
              type="button"
              onClick={() => onSelectAll(false)}
              className="px-2.5 py-1.5 text-xs text-[#AAAAAA] hover:text-white transition-colors cursor-pointer"
            >
              Bỏ chọn
            </button>
          </div>
        </div>
      )}

      {/* Main Table Container */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#FAF9F5] border-b border-[#E5E2DA] text-[11px] font-bold text-[#737373] uppercase tracking-wider">
              <th className="py-3.5 px-4 w-12 text-center">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  ref={(input) => {
                    if (input) input.indeterminate = isPartiallySelected;
                  }}
                  onChange={(e) => onSelectAll(e.target.checked)}
                  className="rounded border-[#DDD8CE] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer size-4"
                />
              </th>
              <th className="py-3.5 px-4 min-w-[150px]">Mã đơn & Thời gian</th>
              <th className="py-3.5 px-4 min-w-[200px]">Khách hàng & Địa chỉ</th>
              <th className="py-3.5 px-4 min-w-[280px]">Sản phẩm & Chi tiết</th>
              <th className="py-3.5 px-4 min-w-[150px]">Tổng tiền (Escrow)</th>
              <th className="py-3.5 px-4 min-w-[180px]">Trạng thái & Hạn SLA</th>
              <th className="py-3.5 px-4 min-w-[150px] text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EBE8DF] text-xs sm:text-sm">
            {orders.length === 0 ? (
              <tr>
                <td colSpan="7" className="py-16 text-center text-[#737373]">
                  <div className="flex flex-col items-center justify-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-[#FAF9F5] border border-[#E5E2DA] flex items-center justify-center text-[#999999]">
                      <Icon name="search_off" className="size-6" />
                    </div>
                    <span className="font-semibold text-sm text-[#222222]">
                      Không tìm thấy đơn hàng nào phù hợp bộ lọc
                    </span>
                    <span className="text-xs text-[#888888] max-w-sm">
                      Hãy thử đổi từ khóa tìm kiếm hoặc chọn lại tab trạng thái khác.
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
                    <td className="py-4 px-4 text-center align-top">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => onSelectOrder(order.id, e.target.checked)}
                        className="rounded border-[#DDD8CE] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer size-4 mt-1"
                      />
                    </td>

                    {/* Order ID & Time */}
                    <td className="py-4 px-4 align-top">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onViewDetail(order)}
                            className="font-bold text-[#222222] hover:text-[#E46E2E] cursor-pointer font-mono text-sm"
                          >
                            {order.orderNumber}
                          </button>
                        </div>
                        <span
                          className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded-md uppercase tracking-wider ${
                            order.type === 'AUCTION_WIN'
                              ? 'bg-purple-100 text-purple-800 border border-purple-200'
                              : 'bg-sky-100 text-sky-800 border border-sky-200'
                          }`}
                        >
                          {order.typeLabel}
                        </span>
                        <div className="text-[11px] text-[#737373]">{order.displayTime}</div>
                      </div>
                    </td>

                    {/* Buyer Information */}
                    <td className="py-4 px-4 align-top">
                      <div className="flex items-start gap-2.5">
                        <img
                          src={order.buyer.avatar}
                          alt={order.buyer.name}
                          className="w-8 h-8 rounded-full object-cover border border-[#DDD8CE] mt-0.5 shrink-0"
                        />
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-[#222222] text-xs">
                              {order.buyer.name}
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.2 bg-amber-50 text-amber-700 rounded border border-amber-200">
                              ⭐ {order.buyer.reputationScore}%
                            </span>
                          </div>
                          <div className="text-[11px] text-[#555555] font-mono">
                            {order.buyer.phone}
                          </div>
                          <p
                            className="text-[11px] text-[#737373] line-clamp-2 max-w-[220px]"
                            title={order.buyer.address}
                          >
                            {order.buyer.address}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Products details */}
                    <td className="py-4 px-4 align-top">
                      <div className="space-y-2">
                        {order.items.map((item, idx) => (
                          <div key={idx} className="flex items-start gap-2.5">
                            <img
                              src={item.thumbnail}
                              alt={item.title}
                              className="w-11 h-11 rounded-lg object-cover border border-[#DDD8CE] bg-white shrink-0"
                            />
                            <div className="space-y-0.5">
                              <h4
                                className="font-medium text-xs text-[#222222] line-clamp-1 max-w-[230px]"
                                title={item.title}
                              >
                                {item.title}
                              </h4>
                              <p className="text-[11px] text-[#737373] line-clamp-1">
                                {item.variant}
                              </p>
                              <div className="flex items-center gap-2 text-[11px]">
                                <span className="font-mono text-[#E46E2E] font-semibold">
                                  {formatVND(item.unitPrice)}
                                </span>
                                <span className="text-[#888888]">× {item.quantity}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </td>

                    {/* Financials & Escrow */}
                    <td className="py-4 px-4 align-top">
                      <div className="space-y-1">
                        <div className="font-bold text-sm text-[#222222]">
                          {formatVND(order.financials.escrowTotal)}
                        </div>
                        <div className="text-[11px] text-[#737373]">
                          Thực nhận:{' '}
                          <span className="font-semibold text-emerald-700">
                            {formatVND(order.financials.netSellerPayout)}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#888888] flex items-center gap-1">
                          <Icon name="verified_user" className="size-3 text-emerald-600" />
                          <span>Escrow Bảo chứng</span>
                        </div>
                      </div>
                    </td>

                    {/* Status & SLA Deadline */}
                    <td className="py-4 px-4 align-top">
                      <div className="space-y-1.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-full border ${badge.bg}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`}></span>
                          <span>{badge.label}</span>
                        </span>

                        {/* Fulfillment SLA Tracker */}
                        <div className="space-y-0.5">
                          <div className="text-[11px] font-medium text-[#444444]">
                            {order.fulfillment.carrier}
                          </div>
                          {order.fulfillment.slaDeadline && (
                            <div
                              className={`text-[11px] ${
                                order.fulfillment.isUrgent
                                  ? 'text-rose-600 font-bold flex items-center gap-1'
                                  : 'text-[#737373]'
                              }`}
                            >
                              {order.fulfillment.isUrgent && (
                                <Icon name="alarm" className="size-3 text-rose-600 animate-pulse" />
                              )}
                              <span>{order.fulfillment.slaDeadline}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Actions Column */}
                    <td className="py-4 px-4 align-top text-right">
                      <div className="flex flex-col items-end gap-1.5">
                        {order.status === 'PENDING' && (
                          <button
                            type="button"
                            onClick={() => onConfirmOrder(order)}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition-all cursor-pointer shadow-xs whitespace-nowrap"
                          >
                            Xác nhận đơn
                          </button>
                        )}

                        {order.status === 'READY_TO_SHIP' && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onPrintLabel(order)}
                              className="px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                              title="In phiếu gửi hàng"
                            >
                              In nhãn
                            </button>
                            <button
                              type="button"
                              onClick={() => onMarkShipped(order)}
                              className="px-2.5 py-1.5 text-xs font-semibold text-[#222222] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                            >
                              Giao shipper
                            </button>
                          </div>
                        )}

                        {order.status === 'IN_TRANSIT' && (
                          <button
                            type="button"
                            onClick={() => onViewDetail(order)}
                            className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Tra cứu hành trình
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onViewDetail(order)}
                          className="px-2.5 py-1 text-xs text-[#666666] hover:text-[#222222] hover:bg-[#FAF9F5] rounded transition-colors cursor-pointer font-medium"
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

      {/* Table Pagination Footer */}
      <div className="bg-[#FAF9F5] border-t border-[#E5E2DA] px-4 py-3 flex items-center justify-between text-xs text-[#737373]">
        <div>
          Hiển thị <span className="font-bold text-[#222222]">{orders.length}</span> / {orders.length} đơn hàng
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled
            className="px-2.5 py-1 border border-[#DDD8CE] rounded bg-white text-[#AAAAAA] cursor-not-allowed"
          >
            Trang trước
          </button>
          <span className="font-semibold text-[#222222] px-2">1 / 1</span>
          <button
            type="button"
            disabled
            className="px-2.5 py-1 border border-[#DDD8CE] rounded bg-white text-[#AAAAAA] cursor-not-allowed"
          >
            Trang sau
          </button>
        </div>
      </div>
    </div>
  );
}
