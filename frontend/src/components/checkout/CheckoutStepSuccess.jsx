import { navigate } from '../../utils/navigation';
import { formatVND } from '../../utils/currency';
import { CENTRAL_WAREHOUSE } from '../../api/shipping';
import { Button, Badge } from '../ui';

export const CheckoutStepSuccess = ({
  orderData,
  orderId = '#ORD-2026-8829',
  transactionId = '#TXN-849201'
}) => {
  const isVnpay = orderData?.paymentMethod === 'VNPAY';
  const isWallet = orderData?.paymentMethod === 'WALLET';
  const shipping = orderData?.shippingDetails;
  const pricing = orderData?.pricing;
  const items = orderData?.orderItems || [];

  const totalAmount = pricing?.totalAmount || 0;
  const deliveryEstimate = shipping?.deliveryMethod?.estimate || '2–4 ngày làm việc';
  const carrier = shipping?.deliveryMethod?.carrier || 'Giao Hàng Nhanh (GHN)';

  const handleDownloadReceipt = () => {
    window.print();
  };

  return (
    <div className="max-w-5xl mx-auto px-3.5 sm:px-6 py-5 sm:py-12 font-sans">
      {/* 1. Hero Confirmation Header (Centered) */}
      <div className="text-center max-w-2xl mx-auto mb-6 sm:mb-10">
        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-emerald-50 border-2 border-emerald-500 text-emerald-600 flex items-center justify-center mx-auto mb-3 sm:mb-4 shadow-sm animate-in zoom-in duration-300">
          <span className="material-symbols-outlined text-[30px] sm:text-[36px] font-bold">check</span>
        </div>

        <h1 className="text-xl sm:text-3xl font-extrabold text-[#222222]">
          Đặt hàng thành công!
        </h1>

        <div className="mt-2.5 sm:mt-3 flex justify-center">
          <Badge variant="outline" className="px-3 sm:px-3.5 py-1.5 sm:py-1 text-[11px] sm:text-xs font-semibold text-secondary gap-1.5 sm:gap-2 shadow-2xs max-w-full whitespace-normal text-left sm:text-center leading-snug">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            <span>
              {isVnpay
                ? `Thanh toán qua cổng VNPAY • Mã GD: ${transactionId}`
                : isWallet
                  ? 'Thanh toán thành công qua Ví NEXUS (Ký quỹ an toàn)'
                  : 'Phương thức thanh toán: Tiền mặt khi nhận hàng (COD)'}
            </span>
          </Badge>
        </div>
      </div>

      {/* 2. Main Content Grid (12 Columns) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-8 items-start">
        {/* Left Column (7 Cols - Order & Delivery Summary Card) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-7 shadow-xs space-y-4 sm:space-y-6">
          {/* Header Banner: Order ID & Estimated Delivery */}
          <div className="bg-[#FAF9F5] rounded-xl p-3 sm:p-4 border border-[#E5E5E0] flex flex-wrap items-center justify-between gap-3 sm:gap-4">
            <div>
              <span className="text-[10px] sm:text-[11px] font-semibold text-[#71717A] uppercase tracking-wider block">
                Mã đơn hàng chính thức
              </span>
              <span className="text-sm sm:text-base font-extrabold text-[#222222] font-mono">
                {orderId}
              </span>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 text-left sm:text-right">
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center border border-[#E46E2E]/20 shrink-0">
                <span className="material-symbols-outlined text-[18px] sm:text-[20px]">local_shipping</span>
              </span>
              <div>
                <span className="text-[11px] font-semibold text-[#71717A] block">
                  Dự kiến giao: {deliveryEstimate}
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
              Người nhận & Địa chỉ giao hàng
            </h3>
            <div className="text-xs text-[#71717A] space-y-1 leading-relaxed">
              <p className="font-bold text-[#222222]">{shipping?.fullName || shipping?.recipientName || 'Khách hàng Nexus'}</p>
              {shipping?.phone && <p>{shipping.phone}</p>}
              {shipping?.street && <p>{shipping.street}</p>}
              {shipping?.ward && <p>{shipping.ward}</p>}
              {shipping?.city && <p>{shipping.city}</p>}
              {shipping?.country && <p>{shipping.country}</p>}
              {shipping?.orderNote && (
                <p className="mt-2 text-neutral-500 italic">
                  Ghi chú: "{shipping.orderNote}"
                </p>
              )}
              <p className="pt-2 text-[11px] text-[#52525B] flex items-center gap-1">
                <span className="material-symbols-outlined text-[14px] text-[#E46E2E]">warehouse</span>
                <span>Kho xuất phát: {CENTRAL_WAREHOUSE.name} — {CENTRAL_WAREHOUSE.fullDisplay}</span>
              </p>
            </div>
          </div>

          {/* Purchased Items List */}
          <div className="pb-5 border-b border-[#E5E5E0]">
            <h3 className="text-xs font-bold text-[#222222] uppercase tracking-wider mb-3">
              Sản phẩm đã đặt ({items.length})
            </h3>
            <div className="divide-y divide-[#E5E5E0] max-h-64 overflow-y-auto pr-1">
              {items.map((item) => (
                <div key={item.cartItemId || item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      loading="lazy"
decoding="async"
src={item.image || item.thumbnail || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80'}
                      alt={item.name}
                      className="w-12 h-12 rounded-xl object-cover bg-[#FAF9F5] border border-[#E5E5E0] shrink-0"
                      onError={(e) => {
                        const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';
                        if (e.target.src !== placeholder) {
                          e.target.src = placeholder;
                        }
                      }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#222222] truncate">{item.name}</p>
                      {item.variantDescription && (
                        <p className="text-[11px] text-[#71717A] truncate font-medium">
                          {item.variantDescription}
                        </p>
                      )}
                      <p className="text-[11px] text-[#71717A]">
                        SL: {item.quantity} • {formatVND(Number(item.price) || 0)}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[#222222] whitespace-nowrap">
                    {formatVND((Number(item.price) || 0) * (Number(item.quantity) || 1))}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Pricing Summary Breakdown */}
          <div className="space-y-2 text-xs pt-2">
            <div className="flex justify-between text-[#71717A]">
              <span>Tạm tính</span>
              <span className="font-medium text-[#222222]">
                {formatVND(pricing?.subtotal || totalAmount - 25)}
              </span>
            </div>
            <div className="flex justify-between text-[#71717A]">
              <span>Phí vận chuyển bảo hiểm</span>
              <span className="font-medium text-[#222222]">
                {formatVND(pricing?.shippingFee || 25)}
              </span>
            </div>
            {pricing?.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-600 font-semibold">
                <span>Giảm giá voucher</span>
                <span>-{formatVND(pricing.discountAmount)}</span>
              </div>
            )}
            <div className="pt-3 border-t border-[#E5E5E0] flex justify-between items-baseline">
              <span className="text-sm font-bold text-[#222222]">Tổng tiền thanh toán</span>
              <div className="text-right">
                <span className="text-xl font-extrabold text-[#E46E2E]">
                  {formatVND(totalAmount)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (5 Cols - Digital E-Receipt Ticket with QR) */}
        <aside className="lg:col-span-5">
          <div className="bg-white rounded-2xl border border-[#E5E5E0] shadow-md overflow-hidden relative">
            {/* Ticket Top Header */}
            <div className="p-6 bg-gradient-to-br from-[#FAF9F5] to-white border-b border-[#E5E5E0]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-extrabold tracking-widest text-[#222222] uppercase">
                  BIÊN LAI ĐIỆN TỬ NEXUS
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-300">
                  <span className="material-symbols-outlined text-[13px]">verified</span>
                  ĐÃ XÁC THỰC
                </span>
              </div>
              <h2 className="text-sm font-bold text-[#222222]">
                Biên lai điện tử & Mã QR giao nhận
              </h2>
              <p className="text-[11px] text-[#71717A] mt-0.5">
                Mã xác thực kiện hàng và chứng từ giao dịch chính thức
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
                    alt="Mã QR Biên lai điện tử"
                    className="w-full h-full object-contain"
                    loading="lazy"
                    decoding="async"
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
                  Mã đơn: {orderId}
                </span>
                <p className="text-[11px] text-[#71717A] leading-relaxed mt-1 max-w-xs mx-auto">
                  Quét mã QR này bằng điện thoại để theo dõi trạng thái vận chuyển theo thời gian thực hoặc xuất trình cho bưu tá khi nhận hàng.
                </p>
              </div>

              {/* Full-width outline download button */}
              <Button
                variant="outline"
                size="lg"
                onClick={handleDownloadReceipt}
                className="w-full h-11 border-on-surface text-on-surface hover:bg-on-surface hover:text-surface transition-colors flex items-center justify-center gap-1.5 shadow-xs font-bold text-xs"
              >
                <span className="material-symbols-outlined text-[16px]">download</span>
                <span>Tải biên lai điện tử</span>
              </Button>
            </div>
          </div>
        </aside>
      </div>

      {/* 3. Bottom Navigation Actions */}
      <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
        <Button
          variant="outline"
          size="lg"
          onClick={() => navigate('/products')}
          className="px-6 h-12 border-on-surface text-on-surface hover:bg-surface-container text-xs sm:text-sm font-bold tracking-wide"
        >
          Tiếp tục mua sắm
        </Button>

        <Button
          variant="brand"
          size="lg"
          onClick={() => navigate('/orders')}
          className="px-8 h-12 text-xs sm:text-sm font-bold tracking-wide shadow-md hover:shadow-lg flex items-center gap-2"
        >
          <span className="material-symbols-outlined text-[20px]">local_shipping</span>
          <span>Theo dõi đơn hàng</span>
        </Button>
      </div>
    </div>
  );
};

export default CheckoutStepSuccess;
