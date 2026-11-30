import { useState, useEffect } from 'react';
import Icon from '../../common/Icon';
import { Badge, Button, Card, CardContent } from '../../ui';
import {
  createSellerShipment,
  getSellerShipment,
  getSellerShipmentLabel,
  cancelSellerShipment,
  formatShipmentErrorMessage,
} from '../../../api/shipping';
import {
  updateSellerOrderStatus,
  ORDER_STATUS_LABELS_VI,
  GHN_STATUS_LABELS_VI,
  formatShipmentEventTitle,
  getPaymentMethodMeta,
} from '../../../api/orders';

function formatVND(amount) {
  if (!amount && amount !== 0) return '0 đ';
  return new Intl.NumberFormat('vi-VN').format(amount) + ' đ';
}

function DrawerItemThumbnail({ src, alt, isEnriching }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const resolvedSrc = src && failedSrc !== src ? src : null;

  if (resolvedSrc) {
    return (
      <img
        src={resolvedSrc}
        alt={alt}
        loading="lazy"
        decoding="async"
        className="w-14 h-14 rounded-lg object-cover border border-[#DDD8CE] bg-white shrink-0"
        onError={() => setFailedSrc(src)}
      />
    );
  }

  if (!src && isEnriching) {
    return (
      <div
        className="w-14 h-14 rounded-lg border border-[#E5E2DA] bg-[#F4F2EC] animate-pulse shrink-0"
        aria-hidden="true"
      />
    );
  }

  return (
    <div
      className="w-14 h-14 rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] text-[#A1A1AA] flex items-center justify-center shrink-0"
      aria-hidden="true"
    >
      <Icon name="image" className="size-4" />
    </div>
  );
}

export function OrderDetailDrawer({
  order,
  isOpen,
  isEnrichingImages = false,
  onClose,
  onConfirmOrder,
  onCreateShipment,
  onPrintLabel,
  onStatusChanged,
}) {
  const [remoteShipment, setRemoteShipment] = useState(null);
  const [loadingShipment, setLoadingShipment] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionSuccess, setActionSuccess] = useState('');
  const [actionError, setActionError] = useState('');
  const [copiedTracking, setCopiedTracking] = useState(false);
  const [shipmentCancelled, setShipmentCancelled] = useState(false);
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  useEffect(() => {
    let active = true;

    if (!isOpen || !order?.id) {
      Promise.resolve().then(() => {
        if (!active) return;
        setRemoteShipment(null);
        setActionError('');
        setActionSuccess('');
        setShipmentCancelled(false);
        setShowCancelForm(false);
        setCancelReason('');
      });
      return () => {
        active = false;
      };
    }

    // Reset sạch state của đơn hàng trước đó khi chuyển sang xem đơn mới
    Promise.resolve().then(() => {
      if (!active) return;
      setRemoteShipment(null);
      setActionError('');
      setActionSuccess('');
      setShipmentCancelled(false);
      setShowCancelForm(false);
      setCancelReason('');
      setLoadingShipment(true);
    });

    getSellerShipment(order.id)
      .then((res) => {
        if (!active) return;
        const data = res?.data || res;
        // Vận đơn đã hủy coi như chưa có vận đơn -> seller có thể tạo lại
        if (data && (data.trackingNumber || data.shipmentId) && data.status !== 'CANCELLED') {
          setRemoteShipment(data);
        } else {
          setRemoteShipment(null);
          if (data?.status === 'CANCELLED') setShipmentCancelled(true);
        }
      })
      .catch(() => {
        // Đơn hàng chưa tạo vận đơn trên fulfillment-service (404 là bình thường)
        if (active) {
          setRemoteShipment(null);
        }
      })
      .finally(() => {
        if (active) setLoadingShipment(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, order?.id]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !order) return null;

  const trackingNumber = shipmentCancelled ? null : (
    remoteShipment?.trackingNumber ||
    (order.fulfillment?.trackingNumber && !order.fulfillment.trackingNumber.startsWith('GHN-8942') && order.fulfillment.trackingNumber !== 'Chưa tạo vận đơn' ? order.fulfillment.trackingNumber : null) ||
    (remoteShipment ? remoteShipment.trackingNumber : null)
  );

  const rawShipmentStatus = remoteShipment?.status || order.status;
  const shipmentStatusVi = GHN_STATUS_LABELS_VI[rawShipmentStatus] || ORDER_STATUS_LABELS_VI[rawShipmentStatus] || rawShipmentStatus;
  // GHN chỉ cho hủy khi chưa lấy hàng (khớp với backend: CREATED / PICKING)
  const isCancellable = rawShipmentStatus === 'CREATED' || rawShipmentStatus === 'PICKING';

  const handleCreateShipment = async () => {
    setActionLoading(true);
    setActionError('');
    setActionSuccess('');
    try {
      let data;
      if (onCreateShipment) {
        data = await onCreateShipment(order);
      } else {
        const res = await createSellerShipment(order.id);
        data = res?.data || res;
        onStatusChanged?.();
      }
      setRemoteShipment(data);
      setShipmentCancelled(false);
      setActionSuccess(`Đã tạo vận đơn GHN thành công! Mã: ${data?.trackingNumber || 'Đang cập nhật'}`);
    } catch (err) {
      setActionError(
        formatShipmentErrorMessage(err, 'Không thể tạo vận đơn GHN. Vui lòng kiểm tra lại đơn hàng.')
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handlePrintA5 = async () => {
    setActionLoading(true);
    setActionError('');
    try {
      const res = await getSellerShipmentLabel(order.id, 'A5');
      const data = res?.data || res;
      if (data?.url) {
        window.open(data.url, '_blank');
      } else {
        onPrintLabel?.(order);
      }
    } catch {
      onPrintLabel?.(order);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelShipment = async () => {
    const reason = cancelReason.trim();
    if (!reason) {
      setActionError('Vui lòng nhập lý do hủy vận đơn.');
      return;
    }
    setActionLoading(true);
    setActionError('');
    setActionSuccess('');
    try {
      await cancelSellerShipment(order.id, reason);
      // Đơn hàng quay về "Đã xác nhận – chờ tạo vận đơn"; seller có thể tạo lại vận đơn mới
      setRemoteShipment(null);
      setShipmentCancelled(true);
      setShowCancelForm(false);
      setCancelReason('');
      setActionSuccess('Đã hủy vận đơn GHN. Bạn có thể tạo lại vận đơn mới cho đơn hàng này.');
      onStatusChanged?.();
    } catch (err) {
      setActionError(formatShipmentErrorMessage(err, 'Không thể hủy vận đơn GHN.'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmInsideDrawer = async () => {
    if (!onConfirmOrder) return;
    setActionLoading(true);
    setActionError('');
    setActionSuccess('');
    try {
      const result = await onConfirmOrder(order);
      if (result && result.ok === false) {
        setActionError(result.message || 'Không thể xác nhận đơn hàng.');
      } else {
        setActionSuccess('Đã xác nhận đơn hàng thành công! Bạn có thể tạo vận đơn GHN ngay.');
      }
    } catch (err) {
      setActionError(err?.message || 'Không thể xác nhận đơn hàng.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelOrder = async () => {
    const reason = window.prompt('Vui lòng nhập lý do hủy đơn hàng:');
    if (!reason || !reason.trim()) return;
    setActionLoading(true);
    setActionError('');
    setActionSuccess('');
    try {
      await updateSellerOrderStatus(order.id, 'CANCELLED', reason.trim());
      setActionSuccess('Đã hủy đơn hàng thành công.');
      onStatusChanged?.();
      setTimeout(() => onClose?.(), 1000);
    } catch (err) {
      setActionError(err?.message || 'Không thể hủy đơn hàng.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCopyTracking = (code) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(code);
    }
    setCopiedTracking(true);
    setTimeout(() => setCopiedTracking(false), 2000);
  };

  const orderStatusLabel = ORDER_STATUS_LABELS_VI[order.status] || order.statusLabel || order.status;

  return (
    <div
      className="seller-orders-nimbus fixed inset-0 z-50 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-detail-drawer-title"
    >
      {/* Backdrop */}
      <div
        aria-hidden="true"
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="fixed inset-y-0 right-0 pl-10 max-w-full flex">
        <div className="w-screen max-w-xl bg-[#FAF9F5] shadow-2xl flex flex-col border-l border-[#DDD8CE]">
          {/* Drawer Header */}
          <div className="bg-white px-5 py-3.5 border-b border-[#E5E2DA] flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="order-detail-drawer-title"
                  className="text-base font-bold text-[#1A1A1A] tabular-nums"
                >
                  {order.orderNumber}
                </h2>
                <Badge
                  variant="secondary"
                  className={`px-2 py-0.5 text-[10px] font-medium rounded ${
                    order.type === 'AUCTION_WIN'
                      ? 'bg-purple-50 text-purple-800 border-purple-200'
                      : 'bg-neutral-100 text-neutral-700 border-neutral-200'
                  }`}
                >
                  {order.typeLabel || (order.type === 'AUCTION_WIN' ? 'Đấu giá thắng' : 'Mua trực tiếp')}
                </Badge>
                {(() => {
                  const pm = getPaymentMethodMeta(order.paymentMethod || order.payment?.method);
                  return (
                    <Badge
                      variant="outline"
                      className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${pm.badgeClass}`}
                    >
                      {pm.shortLabel}
                    </Badge>
                  );
                })()}
              </div>
              <p className="text-xs text-[#52525B] mt-0.5">
                Đặt lúc: {order.displayTime}
              </p>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Đóng chi tiết đơn hàng"
              className="h-8 w-8 text-[#52525B] hover:text-[#1A1A1A] rounded-lg"
            >
              <Icon name="close" aria-hidden="true" className="size-5" />
            </Button>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs custom-scrollbar">
            {/* Status Alert Banner */}
            <div
              className={`p-3.5 rounded-xl border flex items-start gap-2.5 ${
                order.status === 'PENDING_PAYMENT' || order.status === 'PAID' || order.status === 'PENDING'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : order.status === 'CONFIRMED' || order.status === 'READY_TO_SHIP'
                  ? 'bg-blue-50 border-blue-200 text-blue-900'
                  : order.status === 'PROCESSING'
                  ? 'bg-purple-50 border-purple-200 text-purple-900'
                  : order.status === 'SHIPPED' || order.status === 'IN_TRANSIT'
                  ? 'bg-orange-50 border-orange-200 text-orange-900'
                  : order.status === 'DELIVERED'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <Icon
                name={
                  order.status === 'PENDING_PAYMENT' || order.status === 'PAID' || order.status === 'PENDING'
                    ? 'schedule'
                    : order.status === 'CONFIRMED' || order.status === 'READY_TO_SHIP'
                    ? 'inventory_2'
                    : order.status === 'PROCESSING'
                    ? 'hourglass_top'
                    : order.status === 'SHIPPED' || order.status === 'IN_TRANSIT'
                    ? 'local_shipping'
                    : order.status === 'DELIVERED'
                    ? 'check_circle'
                    : 'cancel'
                }
                aria-hidden="true"
                className="size-4 shrink-0 mt-0.5"
              />
              <div className="space-y-0.5">
                <div className="font-semibold text-xs">Trạng thái: {orderStatusLabel}</div>
                <div className="text-[11px] opacity-90">{order.fulfillment?.slaDeadline || 'Vận chuyển tiêu chuẩn GHN'}</div>
                {order.fulfillment?.notes && (
                  <div className="text-[11px] opacity-85 pt-0.5">
                    Ghi chú: {order.fulfillment.notes}
                  </div>
                )}
              </div>
            </div>

            {/* Customer Information Card */}
            <Card className="bg-white border-[#E5E2DA] rounded-xl shadow-2xs">
              <CardContent className="p-3.5 md:p-3.5 space-y-2">
                <span className="text-[11px] font-semibold text-[#52525B] uppercase tracking-wider block">
                  Thông tin khách hàng
                </span>

                <div className="space-y-1">
                  <div className="font-semibold text-sm text-[#1A1A1A]">{order.buyer.name}</div>
                  <div className="text-[#52525B]">
                    Số điện thoại: <strong className="text-[#1A1A1A] tabular-nums">{order.buyer.phone}</strong>
                  </div>
                  <div className="text-[#52525B]">
                    Địa chỉ giao nhận: <span className="text-[#333333]">{order.buyer.address}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Payment Method & Financial Summary */}
            <Card className="bg-white border-[#E5E2DA] rounded-xl shadow-2xs">
              <CardContent className="p-3.5 md:p-3.5 space-y-2">
                <span className="text-[11px] font-semibold text-[#52525B] uppercase tracking-wider flex items-center gap-1.5">
                  <Icon name="payments" aria-hidden="true" className="size-3.5 text-[#E46E2E]" />
                  <span>Thanh toán &amp; Đối soát</span>
                </span>
                {(() => {
                  const methodKey = String(order.paymentMethod || order.payment?.method || 'COD').toUpperCase();
                  const pm = getPaymentMethodMeta(methodKey);
                  const isCod = methodKey === 'COD';
                  const totalAmt = order.financials?.escrowTotal || order.financials?.totalAmount || 0;
                  const netAmt = order.financials?.sellerNet ?? order.financials?.netSellerPayout ?? order.financials?.subtotal ?? totalAmt;
                  return (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#52525B]">Phương thức:</span>
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${pm.badgeClass}`}>
                          {pm.label}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#52525B]">Tổng thanh toán:</span>
                        <span className="font-bold text-[#1A1A1A] tabular-nums">{formatVND(totalAmt)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#52525B]">Thực nhận dự kiến:</span>
                        <span className="font-bold text-emerald-700 tabular-nums">{formatVND(netAmt)}</span>
                      </div>
                      {order.status === 'PENDING_PAYMENT' && (
                        <div className="mt-1.5 p-2 rounded-lg bg-[#FAF9F5] border border-[#E5E2DA] text-[11px] text-[#52525B]">
                          {isCod
                            ? 'Đơn COD: Khách thanh toán khi nhận hàng. Người bán có thể bấm "Xác nhận đơn" và tạo vận đơn GHN ngay.'
                            : `Đơn ${pm.shortLabel}: Đang chờ người mua hoàn tất thanh toán trực tuyến trước khi giao hàng.`}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </CardContent>
            </Card>

            {/* Products List */}
            <Card className="bg-white border-[#E5E2DA] rounded-xl shadow-2xs">
              <CardContent className="p-3.5 md:p-3.5 space-y-2.5">
                <span className="text-[11px] font-semibold text-[#52525B] uppercase tracking-wider block">
                  Sản phẩm đặt mua ({order.items.length})
                </span>

                <div className="divide-y divide-[#EBE8DF]">
                  {order.items.map((item, idx) => (
                    <div key={idx} className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-3">
                      <DrawerItemThumbnail
                        src={item.thumbnail || item.image}
                        alt={item.title}
                        isEnriching={isEnrichingImages}
                      />
                      <div className="flex-1 space-y-0.5">
                        <p className="font-medium text-xs text-[#1A1A1A]">{item.title}</p>
                        <div className="text-[11px] text-[#52525B]">SKU: {item.sku}</div>
                        <div className="text-[11px] text-[#52525B]">{item.variant || item.condition || 'Chính hãng'}</div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="tabular-nums text-[#E46E2E] font-semibold">
                            {formatVND(item.unitPrice)}
                          </span>
                          <span className="text-[#52525B]">Số lượng: ×{item.quantity}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Action Feedback Notifications */}
            {actionSuccess && (
              <div
                role="status"
                aria-live="polite"
                className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2">
                  <Icon name="check_circle" aria-hidden="true" className="size-4 text-emerald-700 shrink-0" />
                  <span>{actionSuccess}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActionSuccess('')}
                  aria-label="Đóng thông báo thành công"
                  className="text-emerald-700 hover:text-emerald-900 cursor-pointer ml-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <Icon name="close" aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            )}
            {actionError && (
              <div
                role="alert"
                className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg flex items-center justify-between text-xs"
              >
                <div className="flex items-center gap-2">
                  <Icon name="error" aria-hidden="true" className="size-4 text-rose-700 shrink-0" />
                  <span>{actionError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActionError('')}
                  aria-label="Đóng thông báo lỗi"
                  className="text-rose-700 hover:text-rose-900 cursor-pointer ml-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
                >
                  <Icon name="close" aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            )}

            {/* Logistics & GHN Shipment Management Card */}
            <Card className="bg-white border-[#E5E2DA] rounded-xl shadow-2xs">
              <CardContent className="p-3.5 md:p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#52525B] uppercase tracking-wider block">
                    Vận chuyển &amp; Vận đơn GHN
                  </span>
                  <Badge className="gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-orange-50 text-[#B84B14] border-orange-200">
                    <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#E46E2E]"></span>
                    Giao Hàng Nhanh (GHN)
                  </Badge>
                </div>

              {/* Warehouse Origin Badge */}
              <div className="bg-[#FAF9F5] p-2.5 rounded border border-[#EBE8DF] text-[11px] text-[#52525B] flex items-center gap-2">
                <Icon name="warehouse" aria-hidden="true" className="size-4 text-[#52525B] shrink-0" />
                <div>
                  <span className="font-medium text-[#1A1A1A]">Kho gửi hàng duy nhất: </span>
                  <span>72 Lê Thánh Tôn, Phường Sài Gòn, TP. Hồ Chí Minh</span>
                </div>
              </div>

              {loadingShipment ? (
                <div role="status" aria-live="polite" className="py-4 text-center text-[#52525B] text-xs">
                  <Icon name="sync" aria-hidden="true" className="size-4 inline-block animate-spin mr-1.5 align-text-bottom" />
                  Đang tải thông tin vận đơn GHN...
                </div>
              ) : trackingNumber ? (
                <div className="space-y-3">
                  {/* Waybill Code and Status */}
                  <div className="bg-orange-50/50 p-3 rounded-lg border border-orange-200/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-[10px] uppercase font-semibold text-[#52525B] block">
                          Mã vận đơn GHN
                        </span>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="tabular-nums font-bold text-base text-[#E46E2E] tracking-wider">
                            {trackingNumber}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => handleCopyTracking(trackingNumber)}
                            aria-label={copiedTracking ? 'Đã sao chép mã vận đơn' : `Sao chép mã vận đơn ${trackingNumber}`}
                            className="h-6 px-1.5 gap-1 text-[11px] text-[#52525B] hover:text-[#E46E2E]"
                            title="Sao chép mã vận đơn"
                          >
                            <Icon name="content_copy" aria-hidden="true" className="size-3.5" />
                            <span>{copiedTracking ? 'Đã sao chép!' : 'Chép'}</span>
                          </Button>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] uppercase font-semibold text-[#52525B] block">
                          Trạng thái vận chuyển
                        </span>
                        <Badge
                          variant="outline"
                          className="mt-0.5 px-2 py-0.5 rounded text-[11px] font-semibold bg-white border-[#DDD8CE] text-[#1A1A1A]"
                        >
                          {shipmentStatusVi}
                        </Badge>
                      </div>
                    </div>

                    {remoteShipment?.estimatedDeliveryAt && (
                      <div className="text-[11px] text-[#52525B] pt-1 border-t border-orange-200/60 flex items-center gap-1.5">
                        <Icon name="schedule" aria-hidden="true" className="size-3.5 text-[#E46E2E]" />
                        <span>
                          Dự kiến giao:{' '}
                          <strong className="text-[#1A1A1A]">
                            {new Date(remoteShipment.estimatedDeliveryAt).toLocaleDateString('vi-VN', {
                              weekday: 'short',
                              year: 'numeric',
                              month: '2-digit',
                              day: '2-digit',
                            })}
                          </strong>
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Shipment Actions Grid */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      variant="brand"
                      size="xs"
                      onClick={handlePrintA5}
                      disabled={actionLoading}
                      className="h-8 gap-1.5 px-3 rounded-lg text-xs font-semibold"
                    >
                      <Icon name="print" aria-hidden="true" className="size-4" />
                      <span>In phiếu gửi A5 (GHN)</span>
                    </Button>

                    {isCancellable && !showCancelForm && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="xs"
                        onClick={() => {
                          setShowCancelForm(true);
                          setActionError('');
                        }}
                        disabled={actionLoading}
                        className="h-8 gap-1 px-2.5 rounded-lg text-xs font-medium"
                      >
                        <Icon name="cancel" aria-hidden="true" className="size-3.5" />
                        <span>Hủy vận đơn GHN</span>
                      </Button>
                    )}
                  </div>

                  {isCancellable && showCancelForm && (
                    <div className="space-y-2 p-3 rounded-lg border border-red-200 bg-red-50/60">
                      <label htmlFor="cancel-shipment-reason" className="text-[11px] font-semibold text-[#52525B] block">
                        Lý do hủy vận đơn <span className="text-red-600">*</span>
                      </label>
                      <textarea
                        id="cancel-shipment-reason"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        maxLength={500}
                        rows={3}
                        placeholder="VD: Nhập sai địa chỉ nhận hàng, cần đổi kích thước/cân nặng kiện hàng..."
                        className="w-full rounded-md border border-[#DDD8CE] bg-white p-2 text-xs text-[#1A1A1A] focus:outline-none focus:ring-2 focus:ring-[#E46E2E]/40"
                      />
                      <p className="text-[10px] text-[#52525B]">
                        Đơn hàng sẽ quay về &quot;Đã xác nhận – chờ tạo vận đơn&quot;, mã vận đơn cũ bị vô hiệu và bạn có thể tạo lại vận đơn mới.
                      </p>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="destructive"
                          size="xs"
                          onClick={handleCancelShipment}
                          disabled={actionLoading || !cancelReason.trim()}
                          className="h-8 px-3 rounded-lg text-xs font-medium"
                        >
                          Xác nhận hủy vận đơn
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => {
                            setShowCancelForm(false);
                            setCancelReason('');
                          }}
                          disabled={actionLoading}
                          className="h-8 px-3 rounded-lg text-xs font-medium bg-white"
                        >
                          Không hủy
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Scanned Tracking Events (if any) */}
                  {Array.isArray(remoteShipment?.events) && remoteShipment.events.length > 0 && (
                    <div className="pt-2 border-t border-[#EBE8DF] space-y-1.5">
                      <span className="text-[10px] font-semibold text-[#52525B] uppercase tracking-wider block">
                        Nhật ký quét bưu cục ({remoteShipment.events.length})
                      </span>
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {remoteShipment.events.map((evt, idx) => (
                          <div key={idx} className="p-2 bg-[#FAF9F5] rounded border border-[#EBE8DF] text-[11px] flex items-start gap-2">
                            <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#E46E2E] mt-1 shrink-0" />
                            <div className="flex-1">
                              <div className="font-medium text-[#1A1A1A]">{formatShipmentEventTitle(evt)}</div>
                              {evt.location && <div className="text-[10px] text-[#52525B]">{evt.location}</div>}
                            </div>
                            <span className="text-[10px] text-[#52525B] tabular-nums shrink-0">
                              {evt.occurredAt ? new Date(evt.occurredAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (() => {
                // Chỉ cho phép tạo vận đơn GHN sau khi người bán đã xác nhận đơn hàng
                const isCod =
                  (order.paymentMethod || order.payment?.method || '').toUpperCase() === 'COD' ||
                  String(order.paymentMethod || '').includes('COD');
                const isPendingPayment = order.status === 'PENDING_PAYMENT';
                const canCreate = ['CONFIRMED', 'READY_TO_SHIP', 'PROCESSING'].includes(order.status);
                const needsConfirmFirst =
                  order.status === 'PAID' ||
                  order.status === 'PENDING' ||
                  (isCod && isPendingPayment);
                return (
                  <div className="bg-[#FAF9F5] p-3 rounded-lg border border-dashed border-[#DDD8CE] text-center space-y-2">
                    <p className="text-[#52525B] text-xs">
                      Đơn hàng chưa có mã vận đơn giao nhận GHN.
                    </p>

                    <Button
                      type="button"
                      variant={canCreate ? 'brand' : 'secondary'}
                      size="sm"
                      onClick={handleCreateShipment}
                      disabled={actionLoading || !canCreate}
                      title={
                        !canCreate
                          ? needsConfirmFirst
                            ? 'Vui lòng xác nhận đơn hàng trước khi tạo vận đơn GHN'
                            : isPendingPayment
                            ? 'Đơn hàng chưa thanh toán — không thể tạo vận đơn'
                            : 'Trạng thái đơn không hợp lệ để tạo vận đơn'
                          : 'Tạo mã vận đơn GHN cho đơn này'
                      }
                      className={`gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold shadow-2xs ${
                        canCreate
                          ? ''
                          : 'bg-neutral-200 text-neutral-600 border-transparent'
                      }`}
                    >
                      <Icon name="local_shipping" aria-hidden="true" className="size-4" />
                      <span>{actionLoading ? 'Đang tạo vận đơn...' : 'Tạo vận đơn GHN ngay'}</span>
                    </Button>

                    <p className="text-[10px] text-[#52525B]">
                      {needsConfirmFirst
                        ? 'Vui lòng bấm "Xác nhận đơn" ở góc dưới trước khi khởi tạo vận đơn GHN.'
                        : canCreate
                        ? 'Hệ thống sẽ kết nối cổng vận chuyển GHN và cấp mã vận đơn từ kho trung tâm.'
                        : 'Vui lòng chờ đơn hàng được thanh toán và xác nhận xong.'}
                    </p>
                  </div>
                );
              })()}
              </CardContent>
            </Card>

            {/* Financial Summary */}
            <Card className="bg-white border-[#E5E2DA] rounded-xl shadow-2xs">
              <CardContent className="p-3.5 md:p-3.5 space-y-2">
                <span className="text-[11px] font-semibold text-[#52525B] uppercase tracking-wider block">
                  Chi tiết thanh toán
                </span>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between text-[#52525B]">
                    <span>Tiền hàng:</span>
                    <span className="tabular-nums text-[#1A1A1A]">{formatVND(order.financials?.subtotal || order.financials?.escrowTotal)}</span>
                  </div>
                  <div className="flex justify-between text-[#52525B]">
                    <span>Phí vận chuyển GHN:</span>
                    <span className="tabular-nums text-[#1A1A1A]">{formatVND(order.financials?.shippingFee || 0)}</span>
                  </div>
                  {order.financials?.discount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Giảm giá voucher:</span>
                      <span className="tabular-nums">- {formatVND(order.financials.discount)}</span>
                    </div>
                  )}
                  <div className="border-t border-[#E5E2DA] pt-2 flex justify-between font-bold text-[#1A1A1A] text-sm">
                    <span>Thực nhận người bán:</span>
                    <span className="tabular-nums text-emerald-700">
                      {formatVND(order.financials?.sellerNet ?? order.financials?.netSellerPayout ?? order.financials?.subtotal ?? order.financials?.escrowTotal ?? 0)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Drawer Actions Footer */}
          <div className="bg-white px-5 py-3 border-t border-[#E5E2DA] flex items-center justify-end gap-2">
            <div className="flex items-center gap-2">
              {(() => {
                const isCod =
                  String(order.paymentMethod || order.payment?.method || '')
                    .toUpperCase()
                    .includes('COD');
                const canConfirm =
                  order.status === 'PAID' ||
                  order.status === 'PENDING' ||
                  (isCod && order.status === 'PENDING_PAYMENT');
                const canCancel =
                  ['PAID', 'CONFIRMED', 'PENDING', 'READY_TO_SHIP'].includes(order.status) ||
                  (isCod && order.status === 'PENDING_PAYMENT');
                return (
                  <>
                    {canConfirm && (
                      <Button
                        type="button"
                        variant="brand"
                        size="xs"
                        onClick={handleConfirmInsideDrawer}
                        disabled={actionLoading}
                        className="h-8 px-3.5 text-xs font-semibold rounded-lg shadow-2xs"
                      >
                        {actionLoading ? 'Đang xác nhận...' : 'Xác nhận đơn'}
                      </Button>
                    )}

                    {canCancel && !trackingNumber && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="xs"
                        onClick={handleCancelOrder}
                        disabled={actionLoading}
                        className="h-8 px-3 text-xs font-medium rounded-lg"
                      >
                        Hủy đơn
                      </Button>
                    )}
                  </>
                );
              })()}

              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={onClose}
                className="h-8 px-3.5 text-xs font-medium text-[#3F3F46] bg-white hover:bg-[#FAF9F5] border-[#DDD8CE] rounded-lg"
              >
                Đóng
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
