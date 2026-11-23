import { useState, useEffect, useCallback } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { OrderHeaderBar } from '../../components/orders/OrderHeaderBar';
import { ShipmentTrackingTimeline } from '../../components/orders/ShipmentTrackingTimeline';
import { OrderItemsCard } from '../../components/orders/OrderItemsCard';
import { OrderFinancialSummary } from '../../components/orders/OrderFinancialSummary';
import { OrderInvoiceCard } from '../../components/orders/OrderInvoiceCard';
import { ProductReviewModal } from '../../components/orders/ProductReviewModal';
import { OrderRefundReturnModal } from '../../components/orders/OrderRefundReturnModal';
import { PaymentCountdownBadge } from '../../components/orders/PaymentCountdownBadge';
import {
  fetchOrderDetail,
  cancelOrder,
  payOrderWithWallet,
  canBuyerCancelOrder,
  canBuyerRequestRefund,
  canBuyerReviewOrder,
  ORDER_STATUS_META,
} from '../../api/orders';
import { useOrderRealtimeSync } from '../../hooks/useOrderRealtimeSync';
import { initiatePayment } from '../../api/payments';
import { getWalletByType } from '../../api/wallet';
import { addToCart } from '../../utils/cart';
import { formatVND } from '../../utils/currency';
import {
  useDispatch,
  useStore,
  selectOrderById,
  upsertOrderDetail,
  invalidateOrdersCache,
} from '../../store';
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
  Select,
} from '../../components/ui';

export const OrderDetailPage = ({ orderId }) => {
  const dispatch = useDispatch();
  const reduxStore = useStore();
  const [orderState, setOrderState] = useState(() => {
    const cachedOrder = selectOrderById(reduxStore?.getState(), orderId);
    return {
      order: cachedOrder || null,
      loading: !cachedOrder,
      error: null,
    };
  });

  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [isRefundOpen, setIsRefundOpen] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('Tôi muốn thay đổi thông tin nhận hàng');
  const [isSubmittingCancel, setIsSubmittingCancel] = useState(false);
  const [isInitiatingPayment, setIsInitiatingPayment] = useState(false);
  const [isPayingWithWallet, setIsPayingWithWallet] = useState(false);
  const [buyerWallet, setBuyerWallet] = useState(null);
  const [walletLoadError, setWalletLoadError] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [isPaymentExpired, setIsPaymentExpired] = useState(false);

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
      if (res) {
        dispatch(upsertOrderDetail(res));
      }
    } catch (err) {
      setOrderState((prev) => ({
        order: prev.order,
        loading: false,
        error: prev.order ? null : err?.message || 'Không thể tải chi tiết đơn hàng.',
      }));
    }
  }, [orderId, dispatch]);

  useEffect(() => {
    let active = true;
    const cachedOrder = selectOrderById(reduxStore?.getState(), orderId);
    if (cachedOrder) {
      setOrderState((prev) =>
        prev.order?.id === cachedOrder.id && !prev.loading
          ? prev
          : { order: cachedOrder, loading: false, error: null }
      );
    }

    fetchOrderDetail(orderId)
      .then((res) => {
        if (active) {
          setOrderState({
            order: res,
            loading: false,
            error: null,
          });
          if (res) {
            dispatch(upsertOrderDetail(res));
          }
        }
      })
      .catch((err) => {
        if (active) {
          setOrderState((prev) => ({
            order: prev.order || null,
            loading: false,
            error: prev.order ? null : err?.message || 'Không thể tải chi tiết đơn hàng.',
          }));
        }
      });

    return () => {
      active = false;
    };
  }, [orderId, dispatch, reduxStore]);

  const handleRealtimeOrderEvent = useCallback(
    (event) => {
      const nextStatus = String(event?.newStatus || '').toUpperCase();
      if (!nextStatus) return;
      const meta = ORDER_STATUS_META[nextStatus];
      setOrderState((prev) => {
        if (!prev.order) return prev;
        return {
          ...prev,
          order: {
            ...prev.order,
            status: nextStatus,
            statusLabel: event.statusLabel || meta?.label || prev.order.statusLabel,
            statusTone: meta?.tone || prev.order.statusTone,
            trackingNumber: event.trackingNumber ?? prev.order.trackingNumber,
            statusLockedByAdmin:
              typeof event.statusLockedByAdmin === 'boolean'
                ? event.statusLockedByAdmin
                : prev.order.statusLockedByAdmin,
            updatedAt: event.changedAt || prev.order.updatedAt,
          },
        };
      });
      reloadDetail();
    },
    [reloadDetail]
  );

  useOrderRealtimeSync({
    orderId: orderState.order?.id || orderId,
    enabled: Boolean(orderId),
    onOrderEvent: handleRealtimeOrderEvent,
    onSyncFallback: reloadDetail,
  });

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
      dispatch(invalidateOrdersCache());
      showToast(`Đã hủy thành công đơn hàng #${order.orderNumber || order.id}`);
      setIsCancelOpen(false);
      await reloadDetail();
    } catch (err) {
      showToast(`Không thể hủy đơn: ${err?.message || 'Vui lòng thử lại sau.'}`);
    } finally {
      setIsSubmittingCancel(false);
    }
  };

  const handlePaymentExpired = useCallback(() => {
    setIsPaymentExpired(true);
  }, []);

  const canCancel =
    order?.canCancel ?? canBuyerCancelOrder(order?.status, order?.statusLockedByAdmin);

  const isAuctionOrder =
    order?.orderType === 'AUCTION_WIN' ||
    String(order?.source || '').toUpperCase().includes('AUCTION');
  const canPayNow =
    order?.status === 'PENDING_PAYMENT' &&
    (isAuctionOrder ||
      order?.paymentMethod === 'VNPAY' ||
      order?.paymentMethod === 'QR_PAY' ||
      Boolean(order?.paymentUrl));

  const auctionDepositAmount =
    Number(order?.auctionDepositAmount ?? order?.financials?.auctionDepositAmount) || 0;
  const remainingToPay = Math.max(0, (Number(order?.totalAmount) || 0) - auctionDepositAmount);
  const walletAvailable =
    buyerWallet && typeof buyerWallet.availableBalance === 'number'
      ? buyerWallet.availableBalance
      : null;
  const hasEnoughWallet = walletAvailable === null ? true : walletAvailable >= remainingToPay;

  const loadBuyerWallet = useCallback(async () => {
    try {
      const w = await getWalletByType('BUYER', { allowFallback: false });
      if (w && typeof w.availableBalance === 'number') {
        setBuyerWallet(w);
        setWalletLoadError(false);
      } else {
        setBuyerWallet(null);
        setWalletLoadError(true);
      }
    } catch {
      setBuyerWallet(null);
      setWalletLoadError(true);
    }
  }, []);

  useEffect(() => {
    if (!canPayNow) return undefined;
    let active = true;
    getWalletByType('BUYER', { allowFallback: false })
      .then((w) => {
        if (!active) return;
        if (w && typeof w.availableBalance === 'number') {
          setBuyerWallet(w);
          setWalletLoadError(false);
        } else {
          setBuyerWallet(null);
          setWalletLoadError(true);
        }
      })
      .catch(() => {
        if (active) {
          setBuyerWallet(null);
          setWalletLoadError(true);
        }
      });
    return () => {
      active = false;
    };
  }, [canPayNow, order?.id]);

  const handlePayWithWallet = async () => {
    if (!order || isPayingWithWallet || isInitiatingPayment) return;
    setIsPayingWithWallet(true);
    try {
      await payOrderWithWallet(order.id || order.orderId);
      dispatch(invalidateOrdersCache());
      showToast('Thanh toán bằng Ví NEXUS thành công!');
      await reloadDetail();
      await loadBuyerWallet();
    } catch (err) {
      showToast(err?.message || 'Thanh toán bằng Ví NEXUS thất bại. Vui lòng kiểm tra số dư ví.');
    } finally {
      setIsPayingWithWallet(false);
    }
  };

  const handlePayNow = async () => {
    if (!order || isInitiatingPayment || isPayingWithWallet) return;
    if (order.paymentUrl) {
      window.location.assign(order.paymentUrl);
      return;
    }
    setIsInitiatingPayment(true);
    try {
      const payment = await initiatePayment({
        orderId: order.id || order.orderId,
        provider: 'VNPAY',
        amount: remainingToPay > 0 ? remainingToPay : order.totalAmount,
      });
      if (payment?.paymentUrl) {
        window.location.assign(payment.paymentUrl);
        return;
      }
      showToast('Không lấy được liên kết thanh toán VNPAY. Vui lòng thử lại.');
    } catch (err) {
      showToast(err?.message || 'Không thể khởi tạo thanh toán VNPAY. Vui lòng thử lại.');
    } finally {
      setIsInitiatingPayment(false);
    }
  };

  const latestAdminNote = Array.isArray(order?.statusHistory)
    ? [...order.statusHistory].reverse().find((h) => h.actorRole === 'ADMIN' && h.note)?.note
    : null;

  return (
    <div className="font-nimbus bg-surface text-on-surface min-h-screen flex flex-col selection:bg-primary-fixed selection:text-on-primary-fixed">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-neutral-900 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Bỏ qua đến nội dung chính
      </a>
      {/* Top Application Bar */}
      <CatalogHeader />

      {/* Main Order Workspace Canvas */}
      <main id="main-content" className="flex-grow w-full max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10 py-8 space-y-8">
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

            {/* Auction Deposit-Offset Breakdown Card for Pending Checkout */}
            {canPayNow && isAuctionOrder && auctionDepositAmount > 0 && (
              <Card className="p-4 sm:p-5 bg-amber-50/70 border border-amber-200 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 font-bold text-amber-900">
                    <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
                      account_balance_wallet
                    </span>
                    <span>Chi tiết cấn trừ tiền cọc 10% đơn thắng đấu giá</span>
                  </div>
                  {walletAvailable !== null ? (
                    <span className="text-[11px] font-semibold text-neutral-700">
                      Số dư khả dụng Ví NEXUS:{' '}
                      <strong className={hasEnoughWallet ? 'text-emerald-700' : 'text-rose-700'}>
                        {formatVND(walletAvailable)}
                      </strong>
                    </span>
                  ) : walletLoadError ? (
                    <span className="text-[11px] text-neutral-600 flex items-center gap-1.5">
                      <span>Chưa tải được số dư ví</span>
                      <button
                        type="button"
                        onClick={loadBuyerWallet}
                        className="font-semibold text-[#E46E2E] hover:text-[#CE5E20] underline cursor-pointer"
                      >
                        Thử lại
                      </button>
                    </span>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-white/80 rounded-xl p-3 border border-amber-100">
                  <div>
                    <span className="text-[11px] text-neutral-500 block">Tổng giá trị đơn hàng</span>
                    <span className="font-bold text-neutral-900 tabular-nums">
                      {formatVND(order.totalAmount)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-neutral-500 block">Đã cấn trừ tiền cọc 10%</span>
                    <span className="font-bold text-emerald-700 tabular-nums">
                      -{formatVND(auctionDepositAmount)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-neutral-500 block">Số tiền cần thanh toán thêm</span>
                    <span className="font-extrabold text-[#E46E2E] tabular-nums text-sm">
                      {formatVND(remainingToPay)}
                    </span>
                  </div>
                </div>
                {walletAvailable !== null && !hasEnoughWallet && (
                  <div className="flex items-center justify-between gap-2 flex-wrap text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    <span>
                      Ví NEXUS chưa đủ số dư để thanh toán phần còn lại ({formatVND(remainingToPay)}). Bạn có thể nạp thêm tiền hoặc chọn thanh toán qua VNPAY.
                    </span>
                    <a
                      href="/wallet?tab=topup"
                      onClick={(e) => {
                        if (window.nexusNavigate) {
                          e.preventDefault();
                          window.nexusNavigate('/wallet?tab=topup');
                        }
                      }}
                      className="font-bold underline text-[#E46E2E] hover:text-[#CE5E20] shrink-0"
                    >
                      Nạp thêm vào Ví
                    </a>
                  </div>
                )}
              </Card>
            )}

            {/* 1. Top-Left Quick Fulfillment Actions (Borderless) */}
            {order?.status === 'PENDING_PAYMENT' && order?.paymentDeadlineAt && (
              <div className="flex items-center gap-2 flex-wrap">
                <PaymentCountdownBadge
                  deadlineAt={order.paymentDeadlineAt}
                  onExpired={handlePaymentExpired}
                />
              </div>
            )}

            <div className="flex items-center justify-start gap-2.5 flex-wrap">
              {/* Thanh toán ngay khi chờ thanh toán */}
              {canPayNow && (
                <>
                  <Button
                    type="button"
                    variant="brand"
                    size="sm"
                    disabled={
                      isPaymentExpired ||
                      isPayingWithWallet ||
                      isInitiatingPayment ||
                      (walletAvailable !== null && !hasEnoughWallet)
                    }
                    onClick={handlePayWithWallet}
                    className="gap-1.5 font-bold border-0 shadow-none cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {isPayingWithWallet ? 'progress_activity' : 'account_balance_wallet'}
                    </span>
                    <span>
                      {isPayingWithWallet ? 'Đang thanh toán Ví...' : 'Thanh toán bằng Ví Nexus'}
                    </span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isPaymentExpired || isInitiatingPayment || isPayingWithWallet}
                    onClick={handlePayNow}
                    className="gap-1.5 font-bold border-[#E46E2E]/40 text-[#E46E2E] hover:bg-amber-50 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {isInitiatingPayment ? 'progress_activity' : isPaymentExpired ? 'timer_off' : 'credit_card'}
                    </span>
                    <span>
                      {isInitiatingPayment
                        ? 'Đang kết nối VNPAY...'
                        : isPaymentExpired
                          ? 'Hết hạn thanh toán'
                          : isAuctionOrder || auctionDepositAmount > 0
                            ? 'Thanh toán qua VNPAY'
                            : 'Thanh toán ngay'}
                    </span>
                  </Button>
                </>
              )}

              {/* Hủy đơn hàng trước khi GHN lấy/giao */}
              {canCancel && (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => setIsCancelOpen(true)}
                  className="gap-1.5 font-bold border-0 shadow-none"
                >
                  <span className="material-symbols-outlined text-[18px]">cancel</span>
                  <span>Hủy đơn hàng</span>
                </Button>
              )}

              {/* Mua lại (Reorder) */}
              <Button
                variant="ghost"
                size="sm"
                onClick={handleReorder}
                className="gap-1.5 font-bold border-0 shadow-none bg-[#F4F1EA] hover:bg-[#EAE5DA] text-[#222222]"
                title="Thêm toàn bộ sản phẩm trong đơn này vào giỏ hàng"
              >
                <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">shopping_bag</span>
                <span>Mua lại tất cả</span>
              </Button>

              {/* 7-Day Actions */}
              {canBuyerReviewOrder(order) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsReviewOpen(true)}
                  className="gap-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300 shadow-2xs font-bold"
                >
                  <span className="material-symbols-outlined text-[18px] text-amber-600 fill-icon">star</span>
                  <span>Đánh giá sản phẩm</span>
                </Button>
              )}

              {canBuyerRequestRefund(order) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsRefundOpen(true)}
                  className="gap-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-300 shadow-2xs font-bold"
                >
                  <span className="material-symbols-outlined text-[18px] text-rose-600">assignment_return</span>
                  <span>Yêu cầu hoàn tiền / Đổi trả</span>
                </Button>
              )}
            </div>

            {/* 2. Breadcrumbs & Order Header Bar */}
            <OrderHeaderBar order={order} />

            {/* 2b. Return / Refund Status Card */}
            {order.refundRequest && (
              <Card
                className={`p-4 sm:p-5 rounded-2xl flex items-start gap-3.5 shadow-2xs ${
                  order.refundRequest.state === 'REFUNDED'
                    ? 'border-emerald-300 bg-emerald-50/80'
                    : 'border-rose-300 bg-rose-50/70'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                    order.refundRequest.state === 'REFUNDED'
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                      : 'bg-rose-100 text-rose-800 border-rose-200'
                  }`}
                >
                  <span className="material-symbols-outlined text-[22px]">assignment_return</span>
                </div>
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3
                      className={`text-sm font-bold ${
                        order.refundRequest.state === 'REFUNDED' ? 'text-emerald-950' : 'text-rose-950'
                      }`}
                    >
                      Yêu cầu Trả hàng / Hoàn tiền: {order.refundRequest.stateLabel}
                    </h3>
                    {order.refundRequest.ticketCode && (
                      <Badge variant="outline" className="text-[10px] font-mono font-bold bg-white">
                        #{order.refundRequest.ticketCode}
                      </Badge>
                    )}
                  </div>
                  <p
                    className={`leading-relaxed ${
                      order.refundRequest.state === 'REFUNDED' ? 'text-emerald-900/90' : 'text-rose-900/90'
                    }`}
                  >
                    Lý do: {order.refundRequest.reason}
                    {order.refundRequest.requestedAt
                      ? ` • Gửi lúc ${new Date(order.refundRequest.requestedAt).toLocaleString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        })}`
                      : ''}
                  </p>
                </div>
              </Card>
            )}

            {/* 2c. Admin Arbitration Lock Banner (inherited from Admin Order Console) */}
            {order.statusLockedByAdmin && (
              <Card className="p-4 sm:p-5 border-amber-300 bg-amber-50/80 rounded-2xl flex items-start gap-3.5 shadow-2xs">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 border border-amber-200">
                  <span className="material-symbols-outlined text-[22px]">support_agent</span>
                </div>
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-amber-950">
                      Đơn hàng đang được hỗ trợ bởi Bộ phận CSKH NEXUS
                    </h3>
                    <Badge variant="warning" className="text-[10px] font-bold">
                      Cập nhật thủ công
                    </Badge>
                  </div>
                  <p className="text-amber-900/90 leading-relaxed">
                    {latestAdminNote
                      ? `Ghi chú từ Bộ phận Hỗ trợ: "${latestAdminNote}"`
                      : 'Trạng thái đơn hàng này đã được Bộ phận Hỗ trợ NEXUS kiểm tra và xác nhận để đảm bảo quyền lợi cho bạn.'}
                  </p>
                </div>
              </Card>
            )}

            {/* 3. Real GHN Shipment Tracking Timeline (/api/v1/orders/:id/tracking) */}
            <ShipmentTrackingTimeline orderId={order.id} order={order} />

            {/* 4. Two-Column Split Details (7 cols : 5 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Purchased Lots & Financial Breakdown */}
              <div className="lg:col-span-7 space-y-6">
                <OrderItemsCard items={order.items} />
                <OrderFinancialSummary financials={order.financials} />
              </div>

              {/* Right Column: Order Invoice & Shipping Summary */}
              <div className="lg:col-span-5 space-y-6">
                <OrderInvoiceCard order={order} />
              </div>
            </div>

            {/* 5. Bottom Fulfillment & Buyer Protection Assurance */}
            <Card className="bg-surface-container-low border-line p-6 text-xs text-secondary space-y-2 font-nimbus">
              <div className="flex items-center gap-2 text-sm font-bold text-on-surface">
                <span aria-hidden="true" className="material-symbols-outlined text-primary">security</span>
                <span>Chính sách Thực hiện Giao nhận &amp; Bảo chứng NEXUS</span>
              </div>
              <p className="leading-relaxed">
                Tất cả đơn hàng thực hiện trên sàn giao dịch NEXUS đều được điều phối qua Kho Trung Tâm NEXUS (72 Lê Thánh Tôn, Phường Sài Gòn, TP. Hồ Chí Minh) kết hợp đối tác Giao Hàng Nhanh (GHN Express) và bảo chứng 100% bằng tài khoản ký quỹ NEXUS Escrow. Tiền chỉ được giải ngân cho người bán sau khi kiện hàng được bàn giao an toàn và người mua không có khiếu nại trong thời hạn bảo vệ 7 ngày.
              </p>
            </Card>

            {/* Cancel Order Confirmation Dialog */}
            <Dialog open={isCancelOpen} onOpenChange={setIsCancelOpen}>
              <DialogContent onClose={() => setIsCancelOpen(false)} size="sm" className="space-y-4 font-nimbus">
                <DialogHeader className="pb-3 border-b border-[#E5E5E0]">
                  <DialogTitle className="text-sm font-bold text-[#222222] flex items-center gap-2">
                    <span aria-hidden="true" className="material-symbols-outlined text-rose-600 text-lg">cancel</span>
                    <span>Hủy đơn hàng #{order.orderNumber || order.id}</span>
                  </DialogTitle>
                  <DialogDescription className="text-xs text-[#71717A] leading-relaxed pt-1">
                    Đơn hàng chưa bàn giao cho bưu tá GHN nên bạn có thể hủy ngay lập tức. Nếu đã thanh toán qua VNPAY, tiền ký quỹ sẽ được hoàn trả tự động.
                  </DialogDescription>
                </DialogHeader>

                <div className="space-y-1.5 py-1">
                  <label htmlFor="order-detail-cancel-reason" className="text-xs font-semibold text-[#222222] block">
                    Lý do hủy đơn:
                  </label>
                  <Select
                    id="order-detail-cancel-reason"
                    value={cancelReason}
                    onValueChange={setCancelReason}
                    ariaLabel="Lý do hủy đơn"
                    searchable={false}
                    options={[
                      { value: 'Tôi muốn thay đổi thông tin nhận hàng', label: 'Tôi muốn thay đổi thông tin nhận hàng' },
                      { value: 'Tôi muốn đổi phương thức thanh toán', label: 'Tôi muốn đổi phương thức thanh toán' },
                      { value: 'Tôi tìm thấy sản phẩm giá tốt hơn', label: 'Tôi tìm thấy sản phẩm giá tốt hơn' },
                      { value: 'Tôi không có nhu cầu mua nữa', label: 'Tôi không có nhu cầu mua nữa' },
                      { value: 'Khác', label: 'Khác' },
                    ]}
                  />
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
                dispatch(invalidateOrdersCache());
                showToast('Đánh giá sản phẩm đã được gửi thành công!');
                reloadDetail();
              }}
            />

            {/* Refund / Return Modal */}
            <OrderRefundReturnModal
              isOpen={isRefundOpen}
              onClose={() => setIsRefundOpen(false)}
              order={order}
              onSubmitSuccess={() => {
                dispatch(invalidateOrdersCache());
                showToast('Hồ sơ yêu cầu đổi trả / hoàn tiền đã được tiếp nhận!');
                reloadDetail();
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
