import { useState, useEffect } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { OrderHeaderBar } from '../../components/orders/OrderHeaderBar';
import { ShipmentTrackingHero } from '../../components/orders/ShipmentTrackingHero';
import { OrderItemsCard } from '../../components/orders/OrderItemsCard';
import { OrderFinancialSummary } from '../../components/orders/OrderFinancialSummary';
import { DeliveryDestinationCard } from '../../components/orders/DeliveryDestinationCard';
import { CarrierSecurityCard } from '../../components/orders/CarrierSecurityCard';
import { SellerReviewCard } from '../../components/orders/SellerReviewCard';
import { ProductReviewModal } from '../../components/orders/ProductReviewModal';
import { OrderRefundReturnModal } from '../../components/orders/OrderRefundReturnModal';
import { fetchOrderDetail } from '../../api/orders';
import { addToCart } from '../../utils/cart';

export const OrderDetailPage = ({ orderId }) => {
  const [orderState, setOrderState] = useState({
    order: null,
    loading: true,
    error: null,
  });

  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [isRefundOpen, setIsRefundOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const handleReorder = () => {
    if (!order?.items || order.items.length === 0) return;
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
    showToast(`Đã thêm ${order.items.length} sản phẩm vào giỏ hàng thành công!`);
    if (window.nexusNavigate) {
      window.nexusNavigate('/cart');
    } else {
      window.location.assign('/cart');
    }
  };

  useEffect(() => {
    let active = true;

    fetchOrderDetail(orderId)
      .then((res) => {
        if (active) {
          setOrderState({
            order: res,
            loading: false,
            error: null,
          });
        }
      })
      .catch((err) => {
        if (active) {
          setOrderState({
            order: null,
            loading: false,
            error: err?.message || 'Không thể tải chi tiết đơn hàng.',
          });
        }
      });

    return () => {
      active = false;
    };
  }, [orderId]);

  const { order, loading, error } = orderState;

  return (
    <div className="bg-surface text-on-surface min-h-screen flex flex-col font-sans selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* Top Application Bar */}
      <CatalogHeader cartCount={0} />

      {/* Main Order Workspace Canvas */}
      <main className="flex-grow w-full max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10 py-8 space-y-8">
        {loading ? (
          <div className="space-y-6 animate-pulse">
            <div className="h-10 bg-neutral-200 rounded-xl w-1/3" />
            <div className="h-48 bg-neutral-200 rounded-2xl w-full" />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 h-96 bg-neutral-200 rounded-2xl" />
              <div className="lg:col-span-5 h-96 bg-neutral-200 rounded-2xl" />
            </div>
          </div>
        ) : error || !order ? (
          <div className="bg-white rounded-2xl border border-neutral-200 p-12 text-center shadow-sm space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-3xl">error_outline</span>
            </div>
            <h2 className="text-lg font-bold text-neutral-900">Không tìm thấy đơn hàng</h2>
            <p className="text-xs text-neutral-500 leading-relaxed">
              {error || 'Đơn hàng không tồn tại hoặc bạn không có quyền xem thông tin đơn hàng này.'}
            </p>
            <div className="pt-2">
              <a
                href="/orders"
                onClick={(e) => {
                  e.preventDefault();
                  if (window.nexusNavigate) window.nexusNavigate('/orders');
                  else window.location.assign('/orders');
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E46E2E] text-white text-xs font-semibold hover:bg-[#d05c1e] transition-colors"
              >
                <span>Về danh sách đơn hàng</span>
              </a>
            </div>
          </div>
        ) : (
          <>
            {/* Toast Notification */}
            {toastMessage && (
              <div className="fixed bottom-6 right-6 z-50 bg-[#222222] text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2.5 text-xs font-medium animate-fadeIn border border-white/10">
                <span className="material-symbols-outlined text-[#E46E2E] text-base">check_circle</span>
                <span>{toastMessage}</span>
              </div>
            )}

            {/* 1. Breadcrumbs & Order Header Bar */}
            <OrderHeaderBar order={order} />

            {/* 2. 7-Day Guarantee Banner & Quick Fulfillment Actions */}
            <div className="bg-white border border-[#E5E5E0] rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#FAF9F5] border border-[#E5E5E0] text-[#222222] flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-[16px] text-[#E46E2E]">verified_user</span>
                    <span>Quyền lợi người mua NEXUS</span>
                  </span>
                  {order.isWithin7Days ? (
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                      <span className="material-symbols-outlined text-[15px]">schedule</span>
                      <span>Hỗ trợ đổi trả & đánh giá 7 ngày (Còn {order.daysRemaining} ngày)</span>
                    </span>
                  ) : (
                    <span className="px-3 py-1 rounded-full text-xs font-medium bg-neutral-100 text-[#71717A] border border-neutral-200">
                      Đã qua thời hạn 7 ngày đổi trả
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#71717A] leading-relaxed pt-1">
                  {order.isWithin7Days
                    ? 'Bạn có thể gửi đánh giá chất lượng sản phẩm thực tế hoặc yêu cầu hoàn tiền / đổi trả nếu sản phẩm có lỗi hay sai sót.'
                    : 'Đơn hàng đã hoàn tất quá 7 ngày. Bạn vẫn có thể mua lại các sản phẩm này hoặc liên hệ hotline để được hỗ trợ bảo hành.'}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2.5 w-full md:w-auto justify-end flex-wrap shrink-0">
                {/* Mua lại (Reorder) */}
                <button
                  type="button"
                  onClick={handleReorder}
                  className="px-4 py-2.5 bg-white hover:bg-neutral-50 text-[#222222] border border-[#E5E5E0] text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-2xs flex items-center gap-1.5"
                  title="Thêm toàn bộ sản phẩm trong đơn này vào giỏ hàng"
                >
                  <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">shopping_bag</span>
                  <span>Mua lại tất cả</span>
                </button>

                {/* 7-Day Actions */}
                {order.isWithin7Days && order.status !== 'CANCELLED' && order.status !== 'PENDING_PAYMENT' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setIsReviewOpen(true)}
                      className="px-4 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-2xs flex items-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[18px] text-amber-600 fill-icon">star</span>
                      <span>Đánh giá sản phẩm</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsRefundOpen(true)}
                      className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 text-xs font-bold rounded-xl transition-colors cursor-pointer shadow-2xs flex items-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[18px] text-rose-600">assignment_return</span>
                      <span>Yêu cầu hoàn tiền / Đổi trả</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* 3. Hero Shipment Tracking Stepper & Carrier Telemetry Module */}
            <ShipmentTrackingHero order={order} />

            {/* 4. Two-Column Split Details (7 cols : 5 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Purchased Lots & Financial Custody Breakdown */}
              <div className="lg:col-span-7 space-y-6">
                <OrderItemsCard items={order.items} />
                <OrderFinancialSummary financials={order.financials} />
              </div>

              {/* Right Column: Destination, Carrier Security & Seller Evaluation */}
              <div className="lg:col-span-5 space-y-6">
                <DeliveryDestinationCard destination={order.destination} />
                <CarrierSecurityCard carrier={order.carrier} />
                <SellerReviewCard sellerReview={order.sellerReview} />
              </div>
            </div>

            {/* 5. Bottom Fulfillment & Buyer Protection Assurance */}
            <div className="bg-[#FAF9F5] border border-[#E5E5E0] rounded-2xl p-6 text-xs text-[#71717A] space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#222222]">
                <span className="material-symbols-outlined text-[#E46E2E]">security</span>
                <span>Chính sách Thực hiện Giao nhận & Bảo chứng NEXUS</span>
              </div>
              <p className="leading-relaxed">
                Tất cả đơn hàng thực hiện trên sàn giao dịch NEXUS đều được bảo chứng 100% bằng tài khoản ký quỹ trung gian NEXUS Escrow. Tiền chỉ được giải ngân cho người bán sau khi kiện hàng được bàn giao an toàn và người mua không có khiếu nại trong thời hạn bảo vệ 7 ngày.
              </p>
            </div>

            {/* Review Modal */}
            <ProductReviewModal
              isOpen={isReviewOpen}
              onClose={() => setIsReviewOpen(false)}
              order={order}
              onSubmitSuccess={() => {
                showToast('Đánh giá sản phẩm đã được gửi thành công!');
              }}
            />

            {/* Refund / Return Modal */}
            <OrderRefundReturnModal
              isOpen={isRefundOpen}
              onClose={() => setIsRefundOpen(false)}
              order={order}
              onSubmitSuccess={() => {
                showToast('Hồ sơ yêu cầu đổi trả / hoàn tiền đã được tiếp nhận!');
              }}
            />
          </>
        )}
      </main>

      {/* Master Auction House Footer */}
      <CatalogFooter />
    </div>
  );
};

export default OrderDetailPage;
