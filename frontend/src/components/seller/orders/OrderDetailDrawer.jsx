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
        <div className="w-screen max-w-xl bg-[#FAF9F5] shadow-2xl flex flex-col border-l border-[#DDD8CE]">
          {/* Drawer Header */}
          <div className="bg-white px-5 py-3.5 border-b border-[#E5E2DA] flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-[#1A1A1A] font-mono">
                  {order.orderNumber}
                </h3>
                <span
                  className={`px-2 py-0.5 text-[10px] font-medium rounded ${
                    order.type === 'AUCTION_WIN'
                      ? 'bg-purple-50 text-purple-800 border border-purple-200'
                      : 'bg-neutral-100 text-neutral-700 border border-neutral-200'
                  }`}
                >
                  {order.typeLabel}
                </span>
              </div>
              <p className="text-xs text-[#737373] mt-0.5">
                Ordered at: {order.displayTime}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1 text-[#666666] hover:text-[#1A1A1A] rounded transition-colors cursor-pointer"
            >
              <Icon name="close" className="size-5" />
            </button>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            {/* Status Alert Banner */}
            <div
              className={`p-3.5 rounded-lg border flex items-start gap-2.5 ${
                order.status === 'PENDING'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : order.status === 'READY_TO_SHIP'
                  ? 'bg-blue-50 border-blue-200 text-blue-900'
                  : order.status === 'IN_TRANSIT'
                  ? 'bg-neutral-100 border-neutral-300 text-neutral-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <Icon
                name={
                  order.status === 'PENDING'
                    ? 'schedule'
                    : order.status === 'READY_TO_SHIP'
                    ? 'inventory_2'
                    : order.status === 'IN_TRANSIT'
                    ? 'local_shipping'
                    : 'check_circle'
                }
                className="size-4 shrink-0 mt-0.5"
              />
              <div className="space-y-0.5">
                <div className="font-semibold text-xs">Status: {order.statusLabel}</div>
                <div className="text-[11px] opacity-90">{order.fulfillment.slaDeadline}</div>
                {order.fulfillment.notes && (
                  <div className="text-[11px] opacity-80 pt-0.5">
                    Notes: {order.fulfillment.notes}
                  </div>
                )}
              </div>
            </div>

            {/* Customer Information Card */}
            <div className="bg-white border border-[#E5E2DA] rounded-lg p-3.5 space-y-2">
              <span className="text-[11px] font-semibold text-[#737373] uppercase tracking-wider block">
                Customer Information
              </span>

              <div className="space-y-1">
                <div className="font-semibold text-sm text-[#1A1A1A]">{order.buyer.name}</div>
                <div className="text-[#555555]">
                  Phone: <strong className="text-[#1A1A1A] font-mono">{order.buyer.phone}</strong>
                </div>
                <div className="text-[#737373]">
                  Shipping Address: <span className="text-[#333333]">{order.buyer.address}</span>
                </div>
              </div>
            </div>

            {/* Products List */}
            <div className="bg-white border border-[#E5E2DA] rounded-lg p-3.5 space-y-2.5">
              <span className="text-[11px] font-semibold text-[#737373] uppercase tracking-wider block">
                Order Items ({order.items.length})
              </span>

              <div className="divide-y divide-[#EBE8DF]">
                {order.items.map((item, idx) => (
                  <div key={idx} className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-3">
                    <img
                      src={item.thumbnail || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80'}
                      alt={item.title}
                      className="w-14 h-14 rounded-lg object-cover border border-[#DDD8CE] bg-white shrink-0"
                      onError={(e) => {
                        const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';
                        if (e.target.src !== placeholder) {
                          e.target.src = placeholder;
                        }
                      }}
                    />
                    <div className="flex-1 space-y-0.5">
                      <h5 className="font-medium text-xs text-[#1A1A1A]">{item.title}</h5>
                      <div className="text-[11px] text-[#737373]">SKU: {item.sku}</div>
                      <div className="text-[11px] text-[#666666]">{item.variant}</div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-mono text-[#E46E2E] font-medium">
                          {formatVND(item.unitPrice)}
                        </span>
                        <span className="text-[#737373]">Quantity: ×{item.quantity}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Logistics & Carrier */}
            <div className="bg-white border border-[#E5E2DA] rounded-lg p-3.5 space-y-2">
              <span className="text-[11px] font-semibold text-[#737373] uppercase tracking-wider block">
                Shipping & Logistics
              </span>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-[#FAF9F5] p-2.5 rounded border border-[#EBE8DF]">
                  <span className="text-[11px] text-[#737373] block">Carrier:</span>
                  <span className="font-medium text-[#1A1A1A] mt-0.5 block">
                    {order.fulfillment.carrier}
                  </span>
                </div>
                <div className="bg-[#FAF9F5] p-2.5 rounded border border-[#EBE8DF]">
                  <span className="text-[11px] text-[#737373] block">Tracking Number:</span>
                  <span className="font-mono font-bold text-[#E46E2E] mt-0.5 block">
                    {order.fulfillment.trackingNumber}
                  </span>
                </div>
              </div>
            </div>

            {/* Financial Summary */}
            <div className="bg-white border border-[#E5E2DA] rounded-lg p-3.5 space-y-2">
              <span className="text-[11px] font-semibold text-[#737373] uppercase tracking-wider block">
                Payment Details
              </span>

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-[#666666]">
                  <span>Item Subtotal:</span>
                  <span className="font-mono">{formatVND(order.financials.subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#666666]">
                  <span>Shipping Fee:</span>
                  <span className="font-mono">{formatVND(order.financials.shippingFee)}</span>
                </div>
                <div className="flex justify-between text-rose-600">
                  <span>Platform Service Fee (4%):</span>
                  <span className="font-mono">- {formatVND(order.financials.platformFee)}</span>
                </div>
                {order.financials.discount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Seller Voucher Discount:</span>
                    <span className="font-mono">- {formatVND(order.financials.discount)}</span>
                  </div>
                )}
                <div className="border-t border-[#E5E2DA] pt-2 flex justify-between font-bold text-[#1A1A1A] text-sm">
                  <span>Net Seller Payout:</span>
                  <span className="font-mono text-emerald-700">
                    {formatVND(order.financials.netSellerPayout)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Drawer Actions Footer */}
          <div className="bg-white px-5 py-3 border-t border-[#E5E2DA] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onPrintLabel(order)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#333333] bg-[#FAF9F5] hover:bg-white border border-[#DDD8CE] rounded-lg transition-colors cursor-pointer"
            >
              <Icon name="print" className="size-4 text-[#666666]" />
              <span>Print Shipping Label</span>
            </button>

            <div className="flex items-center gap-2">
              {order.status === 'PENDING' && (
                <button
                  type="button"
                  onClick={() => onConfirmOrder(order)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition-colors cursor-pointer shadow-2xs"
                >
                  Confirm Order
                </button>
              )}

              {order.status === 'READY_TO_SHIP' && (
                <button
                  type="button"
                  onClick={() => onMarkShipped(order)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer shadow-2xs"
                >
                  Hand Over to Courier
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 text-xs font-medium text-[#666666] hover:text-[#1A1A1A] transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
