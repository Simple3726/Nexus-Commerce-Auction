import { useState, useEffect } from 'react';
import Icon from '../../common/Icon';
import {
  createSellerShipment,
  getSellerShipment,
  syncSellerShipment,
  getSellerShipmentLabel,
  cancelSellerShipment,
} from '../../../api/shipping';
import {
  updateSellerOrderStatus,
  ORDER_STATUS_LABELS_VI,
  GHN_STATUS_LABELS_VI,
} from '../../../api/orders';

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
  onStatusChanged,
}) {
  const [remoteShipment, setRemoteShipment] = useState(null);
  const [loadingShipment, setLoadingShipment] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionSuccess, setActionSuccess] = useState('');
  const [actionError, setActionError] = useState('');
  const [copiedTracking, setCopiedTracking] = useState(false);

  useEffect(() => {
    let active = true;

    if (!isOpen || !order?.id) {
      Promise.resolve().then(() => {
        if (!active) return;
        setRemoteShipment(null);
        setActionError('');
        setActionSuccess('');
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
      setLoadingShipment(true);
    });

    getSellerShipment(order.id)
      .then((res) => {
        if (!active) return;
        const data = res?.data || res;
        if (data && (data.trackingNumber || data.shipmentId)) {
          setRemoteShipment(data);
        } else {
          setRemoteShipment(null);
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

  if (!isOpen || !order) return null;

  const trackingNumber =
    remoteShipment?.trackingNumber ||
    (order.fulfillment?.trackingNumber && !order.fulfillment.trackingNumber.startsWith('GHN-8942') && order.fulfillment.trackingNumber !== 'Chưa tạo vận đơn' ? order.fulfillment.trackingNumber : null) ||
    (remoteShipment ? remoteShipment.trackingNumber : null);

  const rawShipmentStatus = remoteShipment?.status || order.status;
  const shipmentStatusVi = GHN_STATUS_LABELS_VI[rawShipmentStatus] || ORDER_STATUS_LABELS_VI[rawShipmentStatus] || rawShipmentStatus;
  const isCancellable = rawShipmentStatus === 'CREATED' || rawShipmentStatus === 'PICKING' || rawShipmentStatus === 'ready_to_pick';

  const handleCreateShipment = async () => {
    setActionLoading(true);
    setActionError('');
    setActionSuccess('');
    try {
      const res = await createSellerShipment(order.id);
      const data = res?.data || res;
      setRemoteShipment(data);
      setActionSuccess(`Đã tạo vận đơn GHN thành công! Mã: ${data?.trackingNumber || 'Đang cập nhật'}`);
      onStatusChanged?.();
    } catch (err) {
      setActionError(err?.message || 'Không thể tạo vận đơn GHN. Vui lòng kiểm tra lại đơn hàng.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSyncShipment = async () => {
    setActionLoading(true);
    setActionError('');
    setActionSuccess('');
    try {
      const res = await syncSellerShipment(order.id);
      const data = res?.data || res;
      setRemoteShipment(data);
      const ghnLabel = GHN_STATUS_LABELS_VI[data?.status] || data?.status || 'Mới nhất';
      setActionSuccess(`Đồng bộ GHN thành công! Trạng thái: ${ghnLabel}`);
      onStatusChanged?.();
    } catch (err) {
      setActionError(err?.message || 'Không thể đồng bộ từ GHN.');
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
    if (!window.confirm('Bạn có chắc muốn hủy vận đơn GHN cho đơn hàng này?')) return;
    setActionLoading(true);
    setActionError('');
    setActionSuccess('');
    try {
      const res = await cancelSellerShipment(order.id);
      const data = res?.data || res;
      setRemoteShipment(data);
      setActionSuccess('Vận đơn GHN đã được hủy.');
      onStatusChanged?.();
    } catch (err) {
      setActionError(err?.message || 'Không thể hủy vận đơn GHN.');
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
                  {order.typeLabel || (order.type === 'AUCTION_WIN' ? 'Đấu giá thắng' : 'Mua trực tiếp')}
                </span>
              </div>
              <p className="text-xs text-[#737373] mt-0.5">
                Đặt lúc: {order.displayTime}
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
                order.status === 'PAID' || order.status === 'PENDING'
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
                  order.status === 'PAID' || order.status === 'PENDING'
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
                className="size-4 shrink-0 mt-0.5"
              />
              <div className="space-y-0.5">
                <div className="font-semibold text-xs">Trạng thái: {orderStatusLabel}</div>
                <div className="text-[11px] opacity-90">{order.fulfillment?.slaDeadline || 'Vận chuyển tiêu chuẩn GHN'}</div>
                {order.fulfillment?.notes && (
                  <div className="text-[11px] opacity-80 pt-0.5">
                    Ghi chú: {order.fulfillment.notes}
                  </div>
                )}
              </div>
            </div>

            {/* Customer Information Card */}
            <div className="bg-white border border-[#E5E2DA] rounded-lg p-3.5 space-y-2">
              <span className="text-[11px] font-semibold text-[#737373] uppercase tracking-wider block">
                Thông tin khách hàng
              </span>

              <div className="space-y-1">
                <div className="font-semibold text-sm text-[#1A1A1A]">{order.buyer.name}</div>
                <div className="text-[#555555]">
                  Số điện thoại: <strong className="text-[#1A1A1A] font-mono">{order.buyer.phone}</strong>
                </div>
                <div className="text-[#737373]">
                  Địa chỉ giao nhận: <span className="text-[#333333]">{order.buyer.address}</span>
                </div>
              </div>
            </div>

            {/* Products List */}
            <div className="bg-white border border-[#E5E2DA] rounded-lg p-3.5 space-y-2.5">
              <span className="text-[11px] font-semibold text-[#737373] uppercase tracking-wider block">
                Sản phẩm đặt mua ({order.items.length})
              </span>

              <div className="divide-y divide-[#EBE8DF]">
                {order.items.map((item, idx) => (
                  <div key={idx} className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-3">
                    <img
                      src={item.thumbnail || item.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80'}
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
                      <div className="text-[11px] text-[#666666]">{item.variant || item.condition || 'Chính hãng'}</div>
                      <div className="flex items-center justify-between pt-1">
                        <span className="font-mono text-[#E46E2E] font-medium">
                          {formatVND(item.unitPrice)}
                        </span>
                        <span className="text-[#737373]">Số lượng: ×{item.quantity}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Action Feedback Notifications */}
            {actionSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <Icon name="check_circle" className="size-4 text-emerald-600 shrink-0" />
                  <span>{actionSuccess}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActionSuccess('')}
                  className="text-emerald-700 hover:text-emerald-900 cursor-pointer ml-2"
                >
                  <Icon name="close" className="size-3.5" />
                </button>
              </div>
            )}
            {actionError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <Icon name="error" className="size-4 text-rose-600 shrink-0" />
                  <span>{actionError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setActionError('')}
                  className="text-rose-700 hover:text-rose-900 cursor-pointer ml-2"
                >
                  <Icon name="close" className="size-3.5" />
                </button>
              </div>
            )}

            {/* Logistics & GHN Shipment Management Card */}
            <div className="bg-white border border-[#E5E2DA] rounded-lg p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#737373] uppercase tracking-wider block">
                  Vận chuyển &amp; Vận đơn GHN
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-orange-50 text-[#E46E2E] border border-orange-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E46E2E]"></span>
                  Giao Hàng Nhanh (GHN)
                </span>
              </div>

              {/* Warehouse Origin Badge */}
              <div className="bg-[#FAF9F5] p-2.5 rounded border border-[#EBE8DF] text-[11px] text-[#666666] flex items-center gap-2">
                <Icon name="warehouse" className="size-4 text-[#737373] shrink-0" />
                <div>
                  <span className="font-medium text-[#1A1A1A]">Kho gửi hàng duy nhất: </span>
                  <span>72 Lê Thánh Tôn, Phường Sài Gòn, TP. Hồ Chí Minh</span>
                </div>
              </div>

              {loadingShipment ? (
                <div className="py-4 text-center text-[#737373] text-xs">
                  <span className="inline-block animate-spin mr-1.5">⏳</span>
                  Đang tải thông tin vận đơn GHN...
                </div>
              ) : trackingNumber ? (
                <div className="space-y-3">
                  {/* Waybill Code and Status */}
                  <div className="bg-orange-50/50 p-3 rounded-lg border border-orange-200/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-[10px] uppercase font-semibold text-[#737373] block">
                          Mã vận đơn GHN
                        </span>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="font-mono font-bold text-base text-[#E46E2E] tracking-wider">
                            {trackingNumber}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyTracking(trackingNumber)}
                            className="inline-flex items-center gap-1 text-[11px] text-[#666666] hover:text-[#E46E2E] transition-colors cursor-pointer"
                            title="Sao chép mã vận đơn"
                          >
                            <Icon name="content_copy" className="size-3.5" />
                            <span>{copiedTracking ? 'Đã sao chép!' : 'Chép'}</span>
                          </button>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] uppercase font-semibold text-[#737373] block">
                          Trạng thái vận chuyển
                        </span>
                        <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[11px] font-semibold bg-white border border-[#DDD8CE] text-[#1A1A1A]">
                          {shipmentStatusVi}
                        </span>
                      </div>
                    </div>

                    {remoteShipment?.estimatedDeliveryAt && (
                      <div className="text-[11px] text-[#666666] pt-1 border-t border-orange-200/60 flex items-center gap-1.5">
                        <Icon name="schedule" className="size-3.5 text-[#E46E2E]" />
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
                    <button
                      type="button"
                      onClick={handlePrintA5}
                      disabled={actionLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#E46E2E] hover:bg-[#D05C1E] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Icon name="print" className="size-4" />
                      <span>In phiếu gửi A5 (GHN)</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleSyncShipment}
                      disabled={actionLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-[#FAF9F5] text-[#333333] border border-[#DDD8CE] rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Icon name="sync" className={`size-4 text-[#666666] ${actionLoading ? 'animate-spin' : ''}`} />
                      <span>Đồng bộ GHN</span>
                    </button>

                    {isCancellable && (
                      <button
                        type="button"
                        onClick={handleCancelShipment}
                        disabled={actionLoading}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Icon name="cancel" className="size-3.5" />
                        <span>Hủy vận đơn GHN</span>
                      </button>
                    )}
                  </div>

                  {/* Scanned Tracking Events (if any) */}
                  {Array.isArray(remoteShipment?.events) && remoteShipment.events.length > 0 && (
                    <div className="pt-2 border-t border-[#EBE8DF] space-y-1.5">
                      <span className="text-[10px] font-semibold text-[#737373] uppercase tracking-wider block">
                        Nhật ký quét bưu cục ({remoteShipment.events.length})
                      </span>
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {remoteShipment.events.map((evt, idx) => (
                          <div key={idx} className="p-2 bg-[#FAF9F5] rounded border border-[#EBE8DF] text-[11px] flex items-start gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#E46E2E] mt-1 shrink-0" />
                            <div className="flex-1">
                              <div className="font-medium text-[#1A1A1A]">{evt.description || evt.externalStatus}</div>
                              {evt.location && <div className="text-[10px] text-[#737373]">{evt.location}</div>}
                            </div>
                            <span className="text-[10px] text-[#888888] tabular-nums shrink-0">
                              {evt.occurredAt ? new Date(evt.occurredAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (() => {
                // Cho phép tạo vận đơn khi đơn đã sẵn sàng hoặc là đơn COD
                const isCod =
                  (order.paymentMethod || order.payment?.method || '').toUpperCase() === 'COD' ||
                  String(order.paymentMethod || '').includes('COD');
                const isPendingPayment = order.status === 'PENDING_PAYMENT';
                const canCreate =
                  ['PAID', 'CONFIRMED', 'PROCESSING'].includes(order.status) ||
                  (isCod && isPendingPayment);
                return (
                  <div className="bg-[#FAF9F5] p-3 rounded-lg border border-dashed border-[#DDD8CE] text-center space-y-2">
                    <p className="text-[#666666] text-xs">
                      Đơn hàng chưa có mã vận đơn giao nhận GHN.
                    </p>

                    <button
                      type="button"
                      onClick={handleCreateShipment}
                      disabled={actionLoading || !canCreate}
                      title={
                        !canCreate
                          ? isPendingPayment
                            ? 'Đơn hàng chưa thanh toán — không thể tạo vận đơn'
                            : 'Trạng thái đơn không hợp lệ để tạo vận đơn'
                          : 'Tạo mã vận đơn GHN cho đơn này'
                      }
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors shadow-2xs ${
                        canCreate
                          ? 'bg-[#E46E2E] hover:bg-[#D05C1E] text-white cursor-pointer disabled:opacity-50'
                          : 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
                      }`}
                    >
                      <Icon name="local_shipping" className="size-4" />
                      <span>{actionLoading ? 'Đang tạo vận đơn...' : 'Tạo vận đơn GHN ngay'}</span>
                    </button>

                    <p className="text-[10px] text-[#888888]">
                      {isCod && isPendingPayment
                        ? 'Đơn COD: GHN sẽ thu hộ tiền hàng và phí ship khi giao hàng.'
                        : canCreate
                        ? 'Hệ thống sẽ kết nối cổng vận chuyển GHN và cấp mã vận đơn từ kho trung tâm.'
                        : 'Vui lòng chờ đơn hàng được thanh toán xong.'}
                    </p>
                  </div>
                );
              })()}
            </div>

            {/* Financial Summary */}
            <div className="bg-white border border-[#E5E2DA] rounded-lg p-3.5 space-y-2">
              <span className="text-[11px] font-semibold text-[#737373] uppercase tracking-wider block">
                Chi tiết thanh toán
              </span>

              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-[#666666]">
                  <span>Tiền hàng:</span>
                  <span className="font-mono">{formatVND(order.financials?.subtotal || order.financials?.escrowTotal)}</span>
                </div>
                <div className="flex justify-between text-[#666666]">
                  <span>Phí vận chuyển GHN:</span>
                  <span className="font-mono">{formatVND(order.financials?.shippingFee || 0)}</span>
                </div>
                <div className="flex justify-between text-rose-600">
                  <span>Phí nền tảng Nexus (5%):</span>
                  <span className="font-mono">- {formatVND(order.financials?.platformFee || Math.round((order.financials?.escrowTotal || 0) * 0.05))}</span>
                </div>
                {order.financials?.discount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Giảm giá voucher:</span>
                    <span className="font-mono">- {formatVND(order.financials.discount)}</span>
                  </div>
                )}
                <div className="border-t border-[#E5E2DA] pt-2 flex justify-between font-bold text-[#1A1A1A] text-sm">
                  <span>Thực nhận người bán:</span>
                  <span className="font-mono text-emerald-700">
                    {formatVND(order.financials?.sellerNet || order.financials?.netSellerPayout || Math.round((order.financials?.escrowTotal || 0) * 0.95))}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Drawer Actions Footer */}
          <div className="bg-white px-5 py-3 border-t border-[#E5E2DA] flex items-center justify-between gap-2">
            {trackingNumber ? (
              <button
                type="button"
                onClick={handlePrintA5}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#333333] bg-[#FAF9F5] hover:bg-white border border-[#DDD8CE] rounded-lg transition-colors cursor-pointer"
              >
                <Icon name="print" className="size-4 text-[#666666]" />
                <span>In tem A5</span>
              </button>
            ) : (
              <div></div>
            )}

            <div className="flex items-center gap-2">
              {(order.status === 'PAID' || order.status === 'PENDING') && (
                <button
                  type="button"
                  onClick={() => onConfirmOrder(order)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition-colors cursor-pointer shadow-2xs"
                >
                  Xác nhận đơn
                </button>
              )}

              {['PAID', 'CONFIRMED', 'PENDING', 'READY_TO_SHIP'].includes(order.status) && !trackingNumber && (
                <button
                  type="button"
                  onClick={handleCancelOrder}
                  disabled={actionLoading}
                  className="px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  Hủy đơn
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 text-xs font-medium text-[#666666] hover:text-[#1A1A1A] transition-colors cursor-pointer"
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
