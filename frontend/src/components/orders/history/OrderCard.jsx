import { useState } from 'react';
import { formatVND } from '../../../utils/currency';
import { addToCart } from '../../../utils/cart';
import { ProductReviewModal } from '../ProductReviewModal';
import { OrderRefundReturnModal } from '../OrderRefundReturnModal';

export const OrderCard = ({ order, onCancelOrder }) => {
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [isRefundOpen, setIsRefundOpen] = useState(false);

  const handleReorder = (e) => {
    e.stopPropagation();
    if (!order.items || order.items.length === 0) return;
    order.items.forEach((item) => {
      addToCart(
        {
          id: item.productId || item.id,
          title: item.title,
          price: item.unitPrice,
          thumbnail: item.image,
          display_price: item.unitPrice,
        },
        item.quantity || 1,
        {
          variantName: item.variantName,
          sku: item.skuCode,
          price: item.unitPrice,
        }
      );
    });
    if (window.nexusNavigate) {
      window.nexusNavigate('/cart');
    } else {
      window.location.assign('/cart');
    }
  };
  const handleNavigateProduct = (e, productId) => {
    e.stopPropagation();
    if (!productId) return;
    const url = `/products/${productId}`;
    if (window.nexusNavigate) {
      window.nexusNavigate(url);
    } else {
      window.location.assign(url);
    }
  };

  const handleNavigateDetail = () => {
    const targetId = order.id || order.orderNumber;
    const url = `/orders/${targetId}`;
    if (window.nexusNavigate) {
      window.nexusNavigate(url);
    } else {
      window.location.assign(url);
    }
  };

  const statusToneClasses = {
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    sky: 'bg-sky-50 text-sky-800 border-sky-200',
    violet: 'bg-violet-50 text-violet-800 border-violet-200',
    rose: 'bg-rose-50 text-rose-800 border-rose-200',
    neutral: 'bg-neutral-100 text-neutral-800 border-neutral-200',
  };

  const toneClass = statusToneClasses[order.statusTone] || statusToneClasses.neutral;

  const formattedDate = order.createdAt
    ? new Date(order.createdAt).toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : '';

  return (
    <article className="bg-white border border-[#E5E5E0] rounded-2xl shadow-xs overflow-hidden transition-all hover:shadow-md">
      {/* 1. Order Card Header */}
      <div className="bg-[#FAF9F5] px-5 sm:px-6 py-3.5 border-b border-[#E5E5E0] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-mono font-bold text-sm text-[#222222]">
            #{order.orderNumber || order.id}
          </span>
          {formattedDate && (
            <>
              <span className="text-[#A1A1AA]">•</span>
              <span className="text-[#71717A] flex items-center gap-1">
                <span className="material-symbols-outlined text-[15px]">schedule</span>
                <span>{formattedDate}</span>
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {order.isWithin7Days && (
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
              <span className="material-symbols-outlined text-[13px]">verified_user</span>
              <span>Đổi trả 7 ngày (còn {order.daysRemaining} ngày)</span>
            </span>
          )}
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold border flex items-center gap-1.5 ${toneClass}`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-current" />
            <span>{order.statusLabel}</span>
          </span>
        </div>
      </div>

      {/* 2. Order Card Body: Multiple Products inside this 1 Card */}
      <div className="divide-y divide-[#F4F4F5] px-5 sm:px-6">
        {order.items && order.items.length > 0 ? (
          order.items.map((item, idx) => (
            <div
              key={item.id || idx}
              onClick={(e) => handleNavigateProduct(e, item.productId)}
              className={`py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 group ${
                item.productId ? 'cursor-pointer hover:bg-neutral-50/70 -mx-5 sm:-mx-6 px-5 sm:px-6 transition-colors' : ''
              }`}
              title={item.productId ? 'Click để xem chi tiết sản phẩm này' : undefined}
            >
              {/* Product Thumbnail & Details */}
              <div className="flex items-center gap-4 min-w-0 flex-1">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-neutral-100 border border-[#E5E5E0] overflow-hidden shrink-0 flex items-center justify-center">
                  <img
                    src={
                      item.image ||
                      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=300&q=80'
                    }
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    loading="lazy"
                  />
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <h4 className="text-sm font-bold text-[#222222] truncate group-hover:text-[#E46E2E] transition-colors">
                    {item.title}
                  </h4>
                  {(item.variantName || item.skuCode) && (
                    <p className="text-xs text-[#71717A] truncate">
                      {item.variantName ? `Phân loại: ${item.variantName}` : `SKU: ${item.skuCode}`}
                    </p>
                  )}
                  <div className="text-xs text-[#71717A] flex items-center gap-2">
                    <span>Số lượng: x{item.quantity}</span>
                    <span>•</span>
                    <span className="font-medium text-[#222222]">{formatVND(item.unitPrice)}</span>
                  </div>
                </div>
              </div>

              {/* Product Subtotal & Quick Link */}
              <div className="text-left sm:text-right shrink-0 flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto pt-2 sm:pt-0 border-t sm:border-t-0 border-[#F4F4F5]">
                <div className="text-sm font-bold text-[#222222] tabular-nums">
                  {formatVND(item.subtotal)}
                </div>
                {item.productId && (
                  <span className="text-[11px] font-semibold text-[#E46E2E] flex items-center gap-0.5 mt-0.5 group-hover:underline">
                    <span>Xem sản phẩm</span>
                    <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
                  </span>
                )}
              </div>
            </div>
          ))
        ) : (
          <div className="py-6 text-center text-xs text-[#71717A]">
            Không có thông tin chi tiết sản phẩm
          </div>
        )}
      </div>

      {/* 3. Order Card Footer: Summary & Actions */}
      <div className="bg-[#FAFAFA] px-5 sm:px-6 py-4 border-t border-[#E5E5E0] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        {/* Total Summary */}
        <div className="text-xs text-[#71717A] space-y-0.5">
          <div>
            <span>Tổng cộng ({order.itemCount || order.items?.length || 0} sản phẩm): </span>
            <span className="text-base font-extrabold text-[#E46E2E] tabular-nums">
              {formatVND(order.totalAmount)}
            </span>
          </div>
          {order.shippingAddress && (
            <p className="text-[11px] text-[#A1A1AA] truncate max-w-md">
              Giao đến: {order.shippingAddress}
            </p>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end flex-wrap">
          {order.status === 'PENDING_PAYMENT' && onCancelOrder && (
            <button
              type="button"
              onClick={() => onCancelOrder(order)}
              className="px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer border border-rose-200"
            >
              Hủy đơn
            </button>
          )}

          {order.status === 'PENDING_PAYMENT' && order.paymentUrl && (
            <a
              href={order.paymentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 bg-[#E46E2E] hover:bg-[#d05c1e] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">credit_card</span>
              <span>Thanh toán ngay</span>
            </a>
          )}

          {/* Mua lại (Reorder) */}
          <button
            type="button"
            onClick={handleReorder}
            className="px-3.5 py-2 bg-white hover:bg-neutral-50 text-[#222222] border border-[#E5E5E0] text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-2xs flex items-center gap-1.5"
            title="Thêm các sản phẩm trong đơn này vào giỏ hàng và mua lại"
          >
            <span className="material-symbols-outlined text-[16px] text-[#E46E2E]">shopping_bag</span>
            <span>Mua lại</span>
          </button>

          {/* 7-Day Actions: Đánh giá & Yêu cầu hoàn tiền */}
          {order.isWithin7Days && order.status !== 'CANCELLED' && order.status !== 'PENDING_PAYMENT' && (
            <>
              <button
                type="button"
                onClick={() => setIsReviewOpen(true)}
                className="px-3.5 py-2 bg-white hover:bg-amber-50/50 text-amber-800 border border-amber-200 text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-2xs flex items-center gap-1"
                title="Đánh giá chất lượng sản phẩm trong vòng 7 ngày"
              >
                <span className="material-symbols-outlined text-[16px] text-amber-500 fill-icon">star</span>
                <span>Đánh giá</span>
              </button>

              <button
                type="button"
                onClick={() => setIsRefundOpen(true)}
                className="px-3.5 py-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-2xs flex items-center gap-1"
                title="Yêu cầu trả hàng & hoàn tiền trong vòng 7 ngày"
              >
                <span className="material-symbols-outlined text-[16px] text-rose-600">assignment_return</span>
                <span>Đổi trả / Hoàn tiền</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleNavigateDetail}
            className="px-4 py-2 bg-white hover:bg-neutral-50 text-[#222222] border border-[#E5E5E0] text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
          >
            <span>Xem chi tiết</span>
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
          </button>
        </div>
      </div>

      {/* Review Modal */}
      <ProductReviewModal
        isOpen={isReviewOpen}
        onClose={() => setIsReviewOpen(false)}
        order={order}
      />

      {/* Refund / Return Modal */}
      <OrderRefundReturnModal
        isOpen={isRefundOpen}
        onClose={() => setIsRefundOpen(false)}
        order={order}
      />
    </article>
  );
};

export default OrderCard;

