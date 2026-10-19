import Icon from '../../common/Icon';

function formatVND(amount) {
  if (!amount && amount !== 0) return '0 đ';
  return new Intl.NumberFormat('vi-VN').format(amount) + ' đ';
}

export function OrderDetailDrawer({
  order,
  isOpen,
  onClose,
  onConfirmOrder,
  onPrintLabel,
  onMarkShipped,
}) {
  if (!isOpen || !order) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 pl-10 max-w-full flex">
        <div className="w-screen max-w-2xl bg-[#FAF9F5] shadow-2xl flex flex-col border-l border-[#DDD8CE]">
          {/* Drawer Header */}
          <div className="bg-white px-6 py-4 border-b border-[#E5E2DA] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-[#E46E2E]">
                <Icon name="receipt_long" className="size-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base sm:text-lg font-bold text-[#222222] font-mono">
                    {order.orderNumber}
                  </h3>
                  <span
                    className={`px-2 py-0.5 text-[10px] font-bold rounded uppercase tracking-wider ${
                      order.type === 'AUCTION_WIN'
                        ? 'bg-purple-100 text-purple-800'
                        : 'bg-sky-100 text-sky-800'
                    }`}
                  >
                    {order.typeLabel}
                  </span>
                </div>
                <p className="text-xs text-[#737373]">
                  Đặt hàng lúc: {order.displayTime} • {order.fulfillment.carrier}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#737373] hover:text-[#222222] hover:bg-[#FAF9F5] rounded-lg transition-colors cursor-pointer"
            >
              <Icon name="close" className="size-5" />
            </button>
          </div>

          {/* Drawer Body (Scrollable) */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Status & SLA Alert Banner */}
            <div
              className={`p-4 rounded-xl border flex items-start gap-3 ${
                order.status === 'PENDING'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : order.status === 'READY_TO_SHIP'
                  ? 'bg-blue-50 border-blue-200 text-blue-900'
                  : order.status === 'IN_TRANSIT'
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <Icon
                name={
                  order.status === 'PENDING'
                    ? 'hourglass_empty'
                    : order.status === 'READY_TO_SHIP'
                    ? 'inventory'
                    : order.status === 'IN_TRANSIT'
                    ? 'local_shipping'
                    : 'check_circle'
                }
                className="size-5 shrink-0 mt-0.5"
              />
              <div className="flex-1 text-xs space-y-1">
                <div className="font-bold text-sm">Trạng thái: {order.statusLabel}</div>
                <div>{order.fulfillment.slaDeadline}</div>
                {order.fulfillment.notes && (
                  <div className="font-medium mt-1">Ghi chú: {order.fulfillment.notes}</div>
                )}
              </div>
            </div>

            {/* Customer Information Card */}
            <div className="bg-white border border-[#E5E2DA] rounded-xl p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#737373] flex items-center gap-1.5">
                <Icon name="person" className="size-4" />
                <span>Thông tin Khách hàng & Giao nhận</span>
              </h4>

              <div className="flex items-start gap-3">
                <img
                  src={order.buyer.avatar}
                  alt={order.buyer.name}
                  className="w-12 h-12 rounded-full object-cover border border-[#DDD8CE]"
                />
                <div className="flex-1 space-y-1 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-[#222222]">{order.buyer.name}</span>
                    <span className="px-2 py-0.5 text-[10px] font-semibold bg-amber-50 text-amber-800 rounded-full border border-amber-200">
                      {order.buyer.tier}
                    </span>
                    <span className="text-[11px] text-emerald-600 font-medium">
                      (Uy tín: {order.buyer.reputationScore}%)
                    </span>
                  </div>
                  <div className="text-[#555555] flex items-center gap-3">
                    <span>SĐT: <strong className="text-[#222222] font-mono">{order.buyer.phone}</strong></span>
                    <span>•</span>
                    <span>Email: <span className="text-[#222222]">{order.buyer.email}</span></span>
                  </div>
                  <div className="text-[#737373] pt-1">
                    <span className="font-medium text-[#444444]">Địa chỉ nhận hàng:</span>{' '}
                    {order.buyer.address}
                  </div>
                </div>
              </div>
            </div>

            {/* Purchased Items List */}
            <div className="bg-white border border-[#E5E2DA] rounded-xl p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#737373] flex items-center gap-1.5">
                <Icon name="shopping_bag" className="size-4" />
                <span>Kiện hàng sản phẩm ({order.items.length})</span>
              </h4>

              <div className="divide-y divide-[#EBE8DF]">
                {order.items.map((item, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3.5">
                    <img
                      src={item.thumbnail}
                      alt={item.title}
                      className="w-16 h-16 rounded-xl object-cover border border-[#DDD8CE] bg-white shrink-0"
                    />
                    <div className="flex-1 space-y-1 text-xs">
                      <h5 className="font-semibold text-sm text-[#222222]">{item.title}</h5>
                      <div className="text-[11px] text-[#737373]">SKU: {item.sku}</div>
                      <div className="text-[11px] text-[#555555]">{item.variant}</div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-mono text-[#E46E2E] font-bold text-sm">
                          {formatVND(item.unitPrice)}
                        </span>
                        <span className="text-[#737373] font-medium">Số lượng: × {item.quantity}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Logistics & Carrier */}
            <div className="bg-white border border-[#E5E2DA] rounded-xl p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#737373] flex items-center gap-1.5">
                <Icon name="local_shipping" className="size-4" />
                <span>Vận chuyển & Mã theo dõi (Logistics)</span>
              </h4>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-[#FAF9F5] p-3 rounded-lg border border-[#EBE8DF]">
                  <span className="text-[11px] text-[#737373] block">Đơn vị vận chuyển:</span>
                  <span className="font-semibold text-[#222222] mt-0.5 block">
                    {order.fulfillment.carrier}
                  </span>
                </div>
                <div className="bg-[#FAF9F5] p-3 rounded-lg border border-[#EBE8DF]">
                  <span className="text-[11px] text-[#737373] block">Mã vận đơn:</span>
                  <span className="font-mono font-bold text-[#E46E2E] mt-0.5 block">
                    {order.fulfillment.trackingNumber}
                  </span>
                </div>
              </div>
            </div>

            {/* Financial & Escrow Summary */}
            <div className="bg-white border border-[#E5E2DA] rounded-xl p-4 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#737373] flex items-center gap-1.5">
                <Icon name="account_balance_wallet" className="size-4" />
                <span>Dòng tiền Escrow & Khấu trừ</span>
              </h4>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between text-[#555555]">
                  <span>Tổng tiền hàng (Subtotal):</span>
                  <span className="font-mono font-medium">{formatVND(order.financials.subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#555555]">
                  <span>Phí vận chuyển bưu tá:</span>
                  <span className="font-mono">{formatVND(order.financials.shippingFee)}</span>
                </div>
                <div className="flex justify-between text-rose-600">
                  <span>Phí dịch vụ nền tảng Nexus (4%):</span>
                  <span className="font-mono">- {formatVND(order.financials.platformFee)}</span>
                </div>
                {order.financials.discount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Mã giảm giá người bán tài trợ:</span>
                    <span className="font-mono">- {formatVND(order.financials.discount)}</span>
                  </div>
                )}
                <div className="border-t border-[#E5E2DA] pt-2 flex justify-between text-sm font-bold text-[#222222]">
                  <span>Thực nhận về ví Người bán:</span>
                  <span className="font-mono text-emerald-700 text-base">
                    {formatVND(order.financials.netSellerPayout)}
                  </span>
                </div>
                <div className="text-[11px] text-[#888888] pt-1">
                  Phương thức: {order.financials.paymentMethod}
                </div>
              </div>
            </div>
          </div>

          {/* Drawer Actions Footer */}
          <div className="bg-white px-6 py-4 border-t border-[#E5E2DA] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onPrintLabel(order)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#222222] bg-[#FAF9F5] hover:bg-white border border-[#DDD8CE] rounded-lg transition-colors cursor-pointer"
            >
              <Icon name="print" className="size-4 text-[#737373]" />
              <span>In phiếu gửi hàng</span>
            </button>

            <div className="flex items-center gap-2">
              {order.status === 'PENDING' && (
                <button
                  type="button"
                  onClick={() => onConfirmOrder(order)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition-all cursor-pointer shadow-sm"
                >
                  Xác nhận đơn ngay
                </button>
              )}

              {order.status === 'READY_TO_SHIP' && (
                <button
                  type="button"
                  onClick={() => onMarkShipped(order)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-all cursor-pointer shadow-sm"
                >
                  Bàn giao cho shipper
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-[#737373] hover:text-[#222222] transition-colors cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
