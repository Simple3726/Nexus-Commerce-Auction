import { navigate } from '../../utils/navigation';

export const CheckoutStepSuccess = ({
  orderData,
  orderId = '#ORD-2026-8829',
  transactionId = '#TXN-849201'
}) => {
  const isQr = orderData?.paymentMethod === 'QR_PAY';
  const shipping = orderData?.shippingDetails;
  const pricing = orderData?.pricing;
  const items = orderData?.orderItems || [];

  const totalAmount = pricing?.totalAmount || 17489;
  const deliveryEstimate = shipping?.deliveryMethod?.estimate || '3–5 Business Days';
  const carrier = shipping?.deliveryMethod?.carrier || 'GHTK Secure Logistics';

  const handleDownloadReceipt = () => {
    window.print();
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {/* 1. Hero Confirmation Header (Centered) */}
      <div className="text-center max-w-2xl mx-auto mb-10">
        <div className="w-16 h-16 rounded-full bg-emerald-50 border-2 border-emerald-500 text-emerald-600 flex items-center justify-center mx-auto mb-4 shadow-sm animate-in zoom-in duration-300">
          <span className="material-symbols-outlined text-[36px] font-bold">check</span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#222222] font-sans">
          Payment Successful! Your Order is Confirmed
        </h1>

        <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FAF9F5] border border-[#E5E5E0] text-xs font-semibold text-[#434343]">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span>
            {isQr
              ? `Paid via QR Code • Transaction ID: ${transactionId}`
              : orderData?.paymentMethod === 'CARD'
              ? `Paid via Card • Transaction ID: ${transactionId}`
              : 'Payment Method: Cash on Delivery (COD)'}
          </span>
        </div>
      </div>

      {/* 2. Main Content Grid (12 Columns) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column (7 Cols - Order & Delivery Summary Card) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5E5E0] p-6 sm:p-7 shadow-xs space-y-6">
          {/* Header Banner: Order ID & Estimated Delivery */}
          <div className="bg-[#FAF9F5] rounded-xl p-4 border border-[#E5E5E0] flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-[11px] font-semibold text-[#434343] uppercase tracking-wider block">
                Official Order Reference
              </span>
              <span className="text-base font-extrabold text-[#222222] font-mono">
                {orderId}
              </span>
            </div>

            <div className="flex items-center gap-2.5 text-right">
              <span className="w-9 h-9 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]">local_shipping</span>
              </span>
              <div>
                <span className="text-[11px] font-semibold text-[#434343] block">
                  Est. Delivery: {deliveryEstimate}
                </span>
                <span className="text-xs font-bold text-emerald-700 block">
                  {carrier}
                </span>
              </div>
            </div>
          </div>

          {/* Recipient Details & Delivery Address */}
          <div className="pb-5 border-b border-[#E5E5E0]">
            <h3 className="text-xs font-bold text-[#222222] uppercase tracking-wider mb-2.5">
              Consignee & Shipping Destination
            </h3>
            <div className="text-xs text-[#434343] space-y-1 leading-relaxed">
              <p className="font-bold text-[#222222]">{shipping?.fullName || 'Alexander Vance'}</p>
              <p>{shipping?.phone || '+84 912 345 678'}</p>
              <p>{shipping?.street || 'Villa 18, Riverside Residence, Nguyen Van Linh St.'}</p>
              <p>{shipping?.city || 'District 7, Ho Chi Minh City, Vietnam'}</p>
              {shipping?.orderNote && (
                <p className="mt-2 text-neutral-500 italic">
                  Note: "{shipping.orderNote}"
                </p>
              )}
            </div>
          </div>

          {/* Purchased Items List */}
          <div className="pb-5 border-b border-[#E5E5E0]">
            <h3 className="text-xs font-bold text-[#222222] uppercase tracking-wider mb-3">
              Purchased Items ({items.length})
            </h3>
            <div className="divide-y divide-[#E5E5E0] max-h-64 overflow-y-auto pr-1">
              {items.map((item) => (
                <div key={item.cartItemId || item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={item.image || item.thumbnail}
                      alt={item.name}
                      className="w-12 h-12 rounded-lg object-cover border border-[#E5E5E0] bg-neutral-100 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#222222] truncate">{item.name}</p>
                      <p className="text-[11px] text-[#434343] truncate">
                        Qty: {item.quantity} • {item.variant || item.variantDescription || 'Standard Lot'}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[#222222] shrink-0">
                    ${(Number(item.price) * Number(item.quantity)).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Final Price Breakdown */}
          <div className="space-y-2 text-xs pt-1">
            <div className="flex justify-between text-[#434343]">
              <span>Subtotal</span>
              <span className="font-semibold text-[#222222]">
                ${(pricing?.subtotal || 17489).toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div className="flex justify-between text-[#434343]">
              <span>Insured Shipping Fee</span>
              <span className="font-semibold text-[#222222]">
                ${(pricing?.shippingFee || 25).toFixed(2)}
              </span>
            </div>

            {pricing?.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-600 font-semibold">
                <span>Promotional Voucher Discount</span>
                <span>-${pricing.discountAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
              </div>
            )}

            <div className="pt-3 border-t border-[#E5E5E0] flex justify-between items-baseline">
              <div>
                <span className="text-sm font-bold text-[#222222] block">Total Amount Paid</span>
                <span className="text-[10px] text-neutral-400">Escrow verification complete</span>
              </div>
              <div className="text-right">
                <span className="text-2xl font-extrabold text-[#E46E2E]">
                  ${totalAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
                <span className="block text-[11px] font-medium text-neutral-500">
                  ≈ {(totalAmount * 25000).toLocaleString('vi-VN')} đ
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (5 Cols - Verified QR E-Receipt Ticket) */}
        <aside className="lg:col-span-5">
          <div className="bg-white rounded-2xl border border-[#E5E5E0] shadow-md overflow-hidden relative">
            {/* Ticket Top Header */}
            <div className="p-6 bg-gradient-to-br from-[#FAF9F5] to-white border-b border-[#E5E5E0]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-extrabold tracking-widest text-[#222222] uppercase">
                  NEXUS DIGITAL RECEIPT
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-300">
                  <span className="material-symbols-outlined text-[13px]">verified</span>
                  VERIFIED PAID
                </span>
              </div>
              <h2 className="text-sm font-bold text-[#222222]">
                Digital E-Receipt & Delivery QR
              </h2>
              <p className="text-[11px] text-[#434343] mt-0.5">
                Official encrypted shipment and authentication token
              </p>
            </div>

            {/* Side Perforated Divider with Notch Cutouts */}
            <div className="relative flex items-center justify-between py-1 bg-white">
              {/* Left Notch */}
              <div className="w-4 h-8 bg-[#FAF9F5] rounded-r-full border-t border-r border-b border-[#E5E5E0] -ml-px" />
              {/* Dashed Line */}
              <div className="flex-1 border-t-2 border-dashed border-[#E5E5E0] mx-3" />
              {/* Right Notch */}
              <div className="w-4 h-8 bg-[#FAF9F5] rounded-l-full border-t border-l border-b border-[#E5E5E0] -mr-px" />
            </div>

            {/* Ticket Body: Scannable QR Matrix */}
            <div className="p-6 text-center space-y-4">
              <div className="inline-block p-4 bg-white rounded-xl border border-[#E5E5E0] shadow-xs relative">
                <div className="w-44 h-44 sm:w-48 sm:h-48 mx-auto relative flex items-center justify-center">
                  <img
                    src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=NEXUS-VERIFIED-RECEIPT-${orderId.replace('#', '')}-${totalAmount}`}
                    alt="Digital E-Receipt QR"
                    className="w-full h-full object-contain"
                  />
                  {/* Central N Badge */}
                  <div className="absolute inset-0 m-auto w-8 h-8 rounded-md bg-[#222222] text-white flex items-center justify-center font-bold text-xs border border-white shadow">
                    N
                  </div>
                </div>

                {/* Bottom-right verified checkmark badge on QR */}
                <span className="absolute bottom-2 right-2 w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-md">
                  <span className="material-symbols-outlined text-[16px]">check</span>
                </span>
              </div>

              <div>
                <span className="text-xs font-mono font-bold text-[#222222] block">
                  Order Code: {orderId}
                </span>
                <p className="text-[11px] text-[#434343] leading-relaxed mt-1 max-w-xs mx-auto">
                  Scan this QR code with your phone to track real-time delivery status or present it to the courier upon delivery.
                </p>
              </div>

              {/* Full-width outline download button */}
              <button
                type="button"
                onClick={handleDownloadReceipt}
                className="w-full h-10 rounded-lg border border-[#222222] text-xs font-bold text-[#222222] hover:bg-[#222222] hover:text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <span className="material-symbols-outlined text-[16px]">download</span>
                <span>Download QR E-Receipt</span>
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* 3. Bottom Navigation Actions */}
      <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => navigate('/products')}
          className="px-6 h-12 rounded-xl border border-[#222222] text-[#222222] hover:bg-neutral-100 text-xs sm:text-sm font-bold tracking-wide transition-colors cursor-pointer"
        >
          Continue Shopping
        </button>

        <button
          type="button"
          onClick={() => navigate('/orders')}
          className="px-8 h-12 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white text-xs sm:text-sm font-bold tracking-wide shadow-md hover:shadow-lg transition-all cursor-pointer flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-[20px]">local_shipping</span>
          <span>Track My Order</span>
        </button>
      </div>
    </div>
  );
};

