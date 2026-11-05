export default function OrderDetailDrawer({
  order,
  isOpen,
  onClose,
  onOpenEscrowModal,
  onCopyTracking,
  onShowToast,
}) {
  if (!isOpen || !order) return null

  const firstItem = order.items?.[0]

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 max-w-full flex pl-10">
        <div className="w-screen max-w-2xl bg-white shadow-2xl border-l border-[#efeeea] flex flex-col animate-in slide-in-from-right duration-300">
          {/* Drawer Header */}
          <div className="p-6 border-b border-[#efeeea] bg-[#faf9f5] flex items-center justify-between">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold text-[#E46E2E] bg-[#E46E2E]/10 px-2 py-0.5 rounded">
                  {order.orderNumber}
                </span>
                <span className="text-xs font-semibold uppercase px-2 py-0.5 rounded bg-white border border-[#dec0b4] text-[#1b1c1a]">
                  {order.typeLabel}
                </span>
                <span className="text-xs text-[#574239]">{order.displayTime}</span>
              </div>
              <h2 className="text-lg font-bold text-[#1b1c1a] mt-1">
                Order Telemetry &amp; Escrow Ledger
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-[#574239] hover:text-[#1b1c1a] hover:bg-white rounded-xl transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs text-[#1b1c1a]">
            {/* Status & Escrow Summary Banner */}
            <div className="p-4 rounded-xl border border-purple-200 bg-purple-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center text-purple-700 shrink-0">
                  <span className="material-symbols-outlined text-[22px]">lock</span>
                </div>
                <div>
                  <h4 className="font-bold text-sm text-purple-900">
                    {order.financials?.payoutStatus}
                  </h4>
                  <p className="text-purple-700 text-[11px] mt-0.5">
                    Protected by Nexus Escrow Smart Contract &amp; 48-hour post-delivery inspection window.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onOpenEscrowModal(order)}
                className="px-3.5 py-1.5 text-xs font-bold text-white bg-purple-700 hover:bg-purple-800 rounded-lg transition-colors shadow-xs shrink-0 cursor-pointer"
              >
                Manage Escrow
              </button>
            </div>

            {/* Product Item Card */}
            <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-3">
              <h3 className="font-bold text-xs uppercase tracking-wider text-[#574239]">
                Consignment / Purchased Items
              </h3>
              <div className="flex items-start gap-4">
                <img
                  src={firstItem?.thumbnail || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80'}
                  alt={firstItem?.title}
                  className="w-16 h-16 rounded-xl object-cover border border-[#efeeea] shrink-0"
                  onError={(e) => {
                    const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';
                    if (e.target.src !== placeholder) {
                      e.target.src = placeholder;
                    }
                  }}
                />
                <div className="flex-1 min-w-0">
                  <h4 className="font-bold text-sm text-[#1b1c1a] leading-tight">
                    {firstItem?.title}
                  </h4>
                  <p className="text-[11px] text-[#574239] mt-1 font-mono">
                    SKU: {firstItem?.sku} • Category: {firstItem?.category}
                  </p>
                  <div className="flex items-baseline justify-between mt-2 pt-2 border-t border-[#f4f4f0]">
                    <span className="text-[#574239]">
                      Qty: {firstItem?.quantity} × ${firstItem?.unitPrice?.toFixed(2)}
                    </span>
                    <span className="text-sm font-bold text-[#1b1c1a]">
                      ${(firstItem?.quantity * firstItem?.unitPrice)?.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Buyer & Seller Dual Profile */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Buyer */}
              <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[11px] uppercase tracking-wider text-[#574239]">
                    Buyer Identity
                  </span>
                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                    Score: {order.buyer?.trustScore}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <img
                    src={order.buyer?.avatar}
                    alt={order.buyer?.name}
                    className="w-9 h-9 rounded-full object-cover"
                  />
                  <div>
                    <h5 className="font-bold text-[#1b1c1a]">{order.buyer?.name}</h5>
                    <p className="text-[10px] text-[#574239]">{order.buyer?.email}</p>
                  </div>
                </div>
                <div className="pt-2 text-[11px] text-[#574239] space-y-1">
                  <p><strong>Phone:</strong> {order.buyer?.phone}</p>
                  <p><strong>Address:</strong> {order.buyer?.address}</p>
                </div>
              </div>

              {/* Seller */}
              <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[11px] uppercase tracking-wider text-[#574239]">
                    Seller / Consignor
                  </span>
                  <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                    {order.seller?.badge || 'Verified'}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <img
                    src={order.seller?.avatar}
                    alt={order.seller?.name}
                    className="w-9 h-9 rounded-full object-cover"
                  />
                  <div>
                    <h5 className="font-bold text-[#1b1c1a]">{order.seller?.name}</h5>
                    <p className="text-[10px] text-[#574239]">{order.seller?.email}</p>
                  </div>
                </div>
                <div className="pt-2 text-[11px] text-[#574239] space-y-1">
                  <p><strong>Merchant ID:</strong> {order.seller?.id}</p>
                  <p><strong>Trust Rating:</strong> {order.seller?.trustScore}% Positive</p>
                </div>
              </div>
            </div>

            {/* Financial Ledger & Fees Breakdown */}
            <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-2.5">
              <h3 className="font-bold text-xs uppercase tracking-wider text-[#574239]">
                Financial Settlement Ledger
              </h3>
              <div className="space-y-1.5 text-xs text-[#574239]">
                <div className="flex justify-between">
                  <span>Gross Item Subtotal:</span>
                  <span className="font-medium text-[#1b1c1a]">
                    ${order.financials?.subtotal?.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Shipping &amp; Logistics Surcharge:</span>
                  <span className="font-medium text-[#1b1c1a]">
                    ${order.financials?.shippingFee?.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Platform Commission Fee (Escrow Take Rate):</span>
                  <span className="font-medium">
                    +${order.financials?.platformFee?.toFixed(2)}
                  </span>
                </div>
                {order.financials?.discount > 0 && (
                  <div className="flex justify-between text-rose-600">
                    <span>Voucher Discount:</span>
                    <span>-${order.financials?.discount?.toFixed(2)}</span>
                  </div>
                )}
                <div className="pt-2 border-t border-[#efeeea] flex justify-between text-sm font-bold text-[#1b1c1a]">
                  <span>Total Buyer Deposited into Escrow:</span>
                  <span className="text-[#E46E2E]">
                    ${order.financials?.totalAmount?.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between text-xs font-semibold text-purple-700 pt-1">
                  <span>Net Expected Seller Payout:</span>
                  <span>
                    ${order.financials?.netSellerPayout?.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            {/* Carrier Logistics & Tracking */}
            <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-xs uppercase tracking-wider text-[#574239]">
                  Carrier Logistics &amp; Waybill
                </h3>
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                  {order.fulfillment?.status}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-[11px]">
                <div>
                  <span className="text-[#574239]">Carrier Service:</span>
                  <p className="font-bold text-[#1b1c1a]">{order.fulfillment?.carrier}</p>
                </div>
                <div>
                  <span className="text-[#574239]">Tracking Waybill:</span>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span className="font-mono font-bold text-[#1b1c1a]">
                      {order.fulfillment?.trackingNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCopyTracking(order.fulfillment?.trackingNumber)}
                      className="text-[#574239] hover:text-[#1b1c1a]"
                    >
                      <span className="material-symbols-outlined text-[13px]">content_copy</span>
                    </button>
                  </div>
                </div>
                <div>
                  <span className="text-[#574239]">Origin Hub:</span>
                  <p className="font-medium text-[#1b1c1a]">{order.fulfillment?.origin}</p>
                </div>
                <div>
                  <span className="text-[#574239]">Destination:</span>
                  <p className="font-medium text-[#1b1c1a]">{order.fulfillment?.destination}</p>
                </div>
              </div>
            </div>

            {/* Timeline Stepper */}
            <div className="p-4 rounded-xl border border-[#efeeea] bg-white space-y-3">
              <h3 className="font-bold text-xs uppercase tracking-wider text-[#574239]">
                Order Lifecycle Timeline
              </h3>
              <div className="space-y-4">
                {order.timeline?.map((step, idx) => (
                  <div key={idx} className="flex items-start gap-3 relative">
                    <div
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                        step.completed
                          ? 'bg-emerald-600 text-white'
                          : 'bg-neutral-200 text-neutral-500'
                      }`}
                    >
                      {step.completed ? (
                        <span className="material-symbols-outlined text-[13px]">check</span>
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-neutral-400"></span>
                      )}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <h6 className="font-semibold text-xs text-[#1b1c1a]">{step.step}</h6>
                        <span className="text-[10px] text-[#574239]">{step.time}</span>
                      </div>
                      <p className="text-[11px] text-[#574239] mt-0.5">{step.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Drawer Footer Actions */}
          <div className="p-4 border-t border-[#efeeea] bg-[#faf9f5] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onShowToast(`Waybill label generated for ${order.orderNumber}`)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#574239] bg-white border border-[#e3e2df] rounded-xl hover:text-[#1b1c1a] transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">print</span>
              <span>Print Waybill</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenEscrowModal(order)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-purple-700 hover:bg-purple-800 rounded-xl transition-colors shadow-xs cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">verified</span>
                <span>Release Escrow Payout</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
