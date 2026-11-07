import { useState, useEffect, useCallback } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { OrderHeaderBar } from '../../components/orders/OrderHeaderBar';
import { ShipmentTrackingTimeline } from '../../components/orders/ShipmentTrackingTimeline';
import { OrderItemsCard } from '../../components/orders/OrderItemsCard';
import { OrderFinancialSummary } from '../../components/orders/OrderFinancialSummary';
import { DeliveryDestinationCard } from '../../components/orders/DeliveryDestinationCard';
import { CarrierSecurityCard } from '../../components/orders/CarrierSecurityCard';
import { SellerReviewCard } from '../../components/orders/SellerReviewCard';
import { OrderStatusHistoryCard } from '../../components/orders/OrderStatusHistoryCard';
import { ProductReviewModal } from '../../components/orders/ProductReviewModal';
import { OrderRefundReturnModal } from '../../components/orders/OrderRefundReturnModal';
import { fetchOrderDetail, cancelOrder, canBuyerCancelOrder } from '../../api/orders';
import { addToCart } from '../../utils/cart';
import {
  Button,
  Badge,
  Card,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '../../components/ui';

export const OrderDetailPage = ({ orderId }) => {
  const [orderState, setOrderState] = useState({
    order: null,
    loading: true,
    error: null,
  });

  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [isRefundOpen, setIsRefundOpen] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('Tôi muốn thay đổi thông tin nhận hàng');
  const [isSubmittingCancel, setIsSubmittingCancel] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const reloadDetail = useCallback(async () => {
    try {
      const res = await fetchOrderDetail(orderId);
      setOrderState({
        order: res,
        loading: false,
        error: null,
      });
    } catch (err) {
      setOrderState((prev) => ({
        order: prev.order,
        loading: false,
        error: prev.order ? null : err?.message || 'Không thể tải chi tiết đơn hàng.',
      }));
    }
  }, [orderId]);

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

  const handleConfirmCancel = async () => {
    if (!order?.id) return;
    setIsSubmittingCancel(true);
    try {
      await cancelOrder(order.id, cancelReason);
      showToast(`Đã hủy thành công đơn hàng #${order.orderNumber || order.id}`);
      setIsCancelOpen(false);
      await reloadDetail();
    } catch (err) {
      showToast(`Không thể hủy đơn: ${err?.message || 'Vui lòng thử lại sau.'}`);
    } finally {
      setIsSubmittingCancel(false);
    }
  };

  const canCancel =
    order?.canCancel ?? canBuyerCancelOrder(order?.status, order?.statusLockedByAdmin);

  const latestAdminNote = Array.isArray(order?.statusHistory)
    ? [...order.statusHistory].reverse().find((h) => h.actorRole === 'ADMIN' && h.note)?.note
    : null;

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
              <Button
                variant="brand"
                size="sm"
                onClick={(e) => {
                  e.preventDefault();
                  if (window.nexusNavigate) window.nexusNavigate('/orders');
                  else window.location.assign('/orders');
                }}
                className="gap-2"
              >
                <span>Về danh sách đơn hàng</span>
              </Button>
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

            {/* 1b. Admin Arbitration Lock Banner (inherited from Admin Order Console) */}
            {order.statusLockedByAdmin && (
              <Card className="p-4 sm:p-5 border-amber-300 bg-amber-50/80 rounded-2xl flex items-start gap-3.5 shadow-2xs">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 border border-amber-200">
                  <span className="material-symbols-outlined text-[22px]">gavel</span>
                </div>
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-amber-950">
                      Đơn hàng đang được bảo chứng bởi Trọng tài Admin NEXUS
                    </h3>
                    <Badge variant="warning" className="text-[10px] font-bold">
                      Khóa đồng bộ tự động
                    </Badge>
                  </div>
                  <p className="text-amber-900/90 leading-relaxed">
                    {latestAdminNote
                      ? `Phán quyết / Ghi chú từ Trọng tài Admin: "${latestAdminNote}"`
                      : 'Trạng thái đơn hàng này đã được bộ phận Trọng tài NEXUS xác minh và khóa bảo vệ để đảm bảo quyền lợi ký quỹ của người mua.'}
                  </p>
                </div>
              </Card>
            )}

            {/* 2. 7-Day Guarantee Banner & Quick Fulfillment Actions */}
            <Card className="p-5 sm:p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-line">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge variant="outline" className="px-3 py-1 text-xs font-bold gap-1.5 text-on-surface">
                    <span className="material-symbols-outlined text-[16px] text-[#E46E2E]">verified_user</span>
                    <span>Quyền lợi người mua NEXUS</span>
                  </Badge>
                  {order.isWithin7Days ? (
                    <Badge variant="warning" className="px-3 py-1 text-xs font-bold gap-1">
                      <span className="material-symbols-outlined text-[15px]">schedule</span>
                      <span>Hỗ trợ đổi trả &amp; đánh giá 7 ngày (Còn {order.daysRemaining} ngày)</span>
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="px-3 py-1 text-xs font-medium text-secondary">
                      Đã qua thời hạn 7 ngày đổi trả
                    </Badge>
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
                {/* Thanh toán ngay khi chờ thanh toán */}
                {order.status === 'PENDING_PAYMENT' && order.paymentUrl && (
                  <a
                    href={order.paymentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex"
                  >
                    <Button variant="brand" size="sm" className="gap-1.5 font-bold shadow-xs">
                      <span className="material-symbols-outlined text-[18px]">credit_card</span>
                      <span>Thanh toán ngay</span>
                    </Button>
                  </a>
                )}

                {/* Hủy đơn hàng trước khi GHN lấy/giao */}
                {canCancel && (
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setIsCancelOpen(true)}
                    className="gap-1.5 font-bold shadow-2xs"
                  >
                    <span className="material-symbols-outlined text-[18px]">cancel</span>
                    <span>Hủy đơn hàng</span>
                  </Button>
                )}

                {/* Mua lại (Reorder) */}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleReorder}
                  className="gap-1.5 shadow-2xs font-bold"
                  title="Thêm toàn bộ sản phẩm trong đơn này vào giỏ hàng"
                >
                  <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">shopping_bag</span>
                  <span>Mua lại tất cả</span>
                </Button>

                {/* 7-Day Actions */}
                {order.isWithin7Days && order.status !== 'CANCELLED' && order.status !== 'PENDING_PAYMENT' && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setIsReviewOpen(true)}
                      className="gap-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300 shadow-2xs font-bold"
                    >
                      <span className="material-symbols-outlined text-[18px] text-amber-600 fill-icon">star</span>
                      <span>Đánh giá sản phẩm</span>
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setIsRefundOpen(true)}
                      className="gap-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-300 shadow-2xs font-bold"
                    >
                      <span className="material-symbols-outlined text-[18px] text-rose-600">assignment_return</span>
                      <span>Yêu cầu hoàn tiền / Đổi trả</span>
                    </Button>
                  </>
                )}
              </div>
            </Card>

            {/* 3. Real GHN Shipment Tracking Timeline (/api/v1/orders/:id/tracking) */}
            <ShipmentTrackingTimeline orderId={order.id} order={order} />

            {/* 4. Two-Column Split Details (7 cols : 5 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Purchased Lots, Financial Breakdown & Fulfillment Audit Trail */}
              <div className="lg:col-span-7 space-y-6">
                <OrderItemsCard items={order.items} />
                <OrderFinancialSummary financials={order.financials} />
                <OrderStatusHistoryCard
                  statusHistory={order.statusHistory}
                  statusLockedByAdmin={order.statusLockedByAdmin}
                />
              </div>

              {/* Right Column: Destination, Carrier Security & Seller Evaluation */}
              <div className="lg:col-span-5 space-y-6">
                <DeliveryDestinationCard destination={order.destination} />
                <CarrierSecurityCard carrier={order.carrier} />
                <SellerReviewCard sellerReview={order.sellerReview} />
              </div>
            </div>

            {/* 5. Bottom Fulfillment & Buyer Protection Assurance */}
            <Card className="bg-[#FAF9F5] border-[#E5E5E0] rounded-2xl p-6 text-xs text-[#71717A] space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#222222]">
                <span className="material-symbols-outlined text-[#E46E2E]">security</span>
                <span>Chính sách Thực hiện Giao nhận &amp; Bảo chứng NEXUS</span>
              </div>
              <p className="leading-relaxed">
                Tất cả đơn hàng thực hiện trên sàn giao dịch NEXUS đều được điều phối qua Kho Trung Tâm NEXUS (72 Lê Thánh Tôn, Phường Sài Gòn, TP. Hồ Chí Minh) kết hợp đối tác Giao Hàng Nhanh (GHN Express) và bảo chứng 100% bằng tài khoản ký quỹ NEXUS Escrow. Tiền chỉ được giải ngân cho người bán sau khi kiện hàng được bàn giao an toàn và người mua không có khiếu nại trong thời hạn bảo vệ 7 ngày.
              </p>
            </Card>

            {/* Cancel Order Confirmation Dialog */}
            <Dialog open={isCancelOpen} onOpenChange={setIsCancelOpen}>
              <DialogContent onClose={() => setIsCancelOpen(false)} size="sm" className="space-y-4 font-sans">
                <DialogHeader className="pb-3 border-b border-[#E5E5E0]">
                  <DialogTitle className="text-sm font-bold text-[#222222] flex items-center gap-2">
                    <span className="material-symbols-outlined text-rose-600 text-lg">cancel</span>
                    <span>Hủy đơn hàng #{order.orderNumber || order.id}</span>
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[#71717A] leading-relaxed pt-1">
                    Đơn hàng chưa bàn giao cho bưu tá GHN nên bạn có thể hủy ngay lập tức. Nếu đã thanh toán qua VNPAY, tiền ký quỹ sẽ được hoàn trả tự động.
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-1.5 py-1">
                  <label className="text-xs font-semibold text-[#222222] block">
                    Lý do hủy đơn:
                  </label>
                  <select
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    className="w-full p-2.5 bg-white border border-[#E5E5E0] rounded-xl text-xs text-[#222222] focus:outline-hidden focus:border-[#E46E2E]"
                  >
                    <option value="Tôi muốn thay đổi thông tin nhận hàng">Tôi muốn thay đổi thông tin nhận hàng</option>
                    <option value="Tôi muốn đổi phương thức thanh toán">Tôi muốn đổi phương thức thanh toán</option>
                    <option value="Tôi tìm thấy sản phẩm giá tốt hơn">Tôi tìm thấy sản phẩm giá tốt hơn</option>
                    <option value="Tôi không có nhu cầu mua nữa">Tôi không có nhu cầu mua nữa</option>
                    <option value="Khác">Khác</option>
                  </select>
                </div>

                <DialogFooter className="pt-3 border-t border-[#E5E5E0] flex items-center justify-end gap-2.5">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsCancelOpen(false)}
                    className="text-xs"
                  >
                    Quay lại
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={isSubmittingCancel}
                    onClick={handleConfirmCancel}
                    className="text-xs font-bold gap-1.5"
                  >
                    {isSubmittingCancel ? (
                      <>
                        <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                        <span>Đang hủy...</span>
                      </>
                    ) : (
                      <span>Xác nhận hủy đơn</span>
                    )}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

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
