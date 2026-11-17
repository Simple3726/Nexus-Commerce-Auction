import { useState, useEffect, useCallback } from 'react';
import { getBuyerOrderTracking, CENTRAL_WAREHOUSE } from '../../api/shipping';
import { GHN_STATUS_LABELS_VI, ORDER_STATUS_LABELS_VI } from '../../api/orders';
import { Card, Badge, Button } from '../ui';

/**
 * 5 Standard milestones for GHN shipment tracking
 */
const MILESTONE_DEFS = [
  { key: 'CREATED', title: 'Đã tạo vận đơn', badge: 'Khởi tạo vận đơn GHN', icon: 'receipt_long' },
  { key: 'PICKING', title: 'Chờ lấy hàng', badge: 'Bưu tá tiếp nhận', icon: 'inventory_2' },
  { key: 'IN_TRANSIT', title: 'Đang luân chuyển', badge: 'Trung chuyển bưu cục', icon: 'local_shipping' },
  { key: 'OUT_FOR_DELIVERY', title: 'Đang giao hàng', badge: 'Đang phát tới bạn', icon: 'directions_bike' },
  { key: 'DELIVERED', title: 'Giao thành công', badge: 'Hoàn tất ký nhận', icon: 'check_circle' },
];

/**
 * Map various carrier and order statuses to the 1-5 progress step index (0 to 4)
 */
function resolveStepIndex(status) {
  if (!status) return 0;
  const s = String(status).toUpperCase();

  if (s === 'DELIVERED' || s === 'FINISH' || s === 'COMPLETED') return 4;
  if (s === 'OUT_FOR_DELIVERY' || s === 'DELIVERING' || s === 'DELIVERY' || s === 'SHIPPED') return 3;
  if (s === 'IN_TRANSIT' || s === 'TRANSPORTING' || s === 'STORING' || s === 'SORTING') return 2;
  if (s === 'PICKING' || s === 'READY_TO_PICK' || s === 'PICKED' || s === 'READY_TO_SHIP' || s === 'PROCESSING') return 1;
  return 0; // CREATED, PAID, CONFIRMED, PENDING
}

function formatDate(isoStr) {
  if (!isoStr) return '';
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return isoStr;
    return d.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return isoStr;
  }
}

function formatTrackingEventDescription(desc) {
  if (!desc) return '';
  const trimmed = String(desc).trim();

  // Dịch các thông báo tạo vận đơn GHN sang tiếng Việt chuẩn cho người mua
  if (/^GHN waybill created\b/i.test(trimmed)) {
    return 'Đã khởi tạo vận đơn GHN thành công';
  }
  const waybillMatch = trimmed.match(/^GHN waybill\s+([A-Za-z0-9_-]+)\s+created/i);
  if (waybillMatch) {
    return `Đã khởi tạo vận đơn GHN (${waybillMatch[1]}) thành công`;
  }
  if (/^GHN waybill\b/i.test(trimmed)) {
    return trimmed.replace(/^GHN waybill\b/i, 'Vận đơn GHN');
  }

  return trimmed;
}

function isRealTrackingCode(code) {
  if (!code) return false;
  const str = String(code).trim();
  if (!str) return false;
  if (str.startsWith('TRK-') || str === 'Chưa tạo vận đơn') {
    return false;
  }
  return true;
}

export function ShipmentTrackingTimeline({ orderId, order }) {
  const [remoteShipment, setRemoteShipment] = useState(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isLogOpen, setIsLogOpen] = useState(true);

  const effectiveId = orderId || order?.orderId || order?.id;

  const loadTracking = useCallback(async () => {
    if (!effectiveId) return;
    setLoading(true);
    try {
      const res = await getBuyerOrderTracking(effectiveId);
      const data = res?.data || res;
      if (data && (data.trackingNumber || data.shipmentId || data.status)) {
        setRemoteShipment(data);
      }
    } catch {
      // Order may not have a GHN waybill generated yet
    } finally {
      setLoading(false);
    }
  }, [effectiveId]);

  useEffect(() => {
    if (!effectiveId) return;
    let active = true;

    Promise.resolve().then(() => {
      if (active) setLoading(true);
    });
    getBuyerOrderTracking(effectiveId)
      .then((res) => {
        if (!active) return;
        const data = res?.data || res;
        if (data && (data.trackingNumber || data.shipmentId || data.status)) {
          setRemoteShipment(data);
        }
      })
      .catch(() => {
        // Order may not have a GHN waybill generated yet
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [effectiveId]);

  const trackingNumber =
    (isRealTrackingCode(remoteShipment?.trackingNumber) && remoteShipment.trackingNumber) ||
    (isRealTrackingCode(order?.trackingNumber) && order.trackingNumber) ||
    (isRealTrackingCode(order?.carrier?.trackingCode) && order.carrier.trackingCode) ||
    (isRealTrackingCode(order?.fulfillment?.trackingNumber) && order.fulfillment.trackingNumber) ||
    (isRealTrackingCode(remoteShipment?.shipmentId) && remoteShipment.shipmentId) ||
    null;

  // Nếu Admin đã khóa trạng thái (Arbitration Override) thì luôn ưu tiên trạng thái đơn hàng từ commerce-service.
  // Ngoài ra, nếu trạng thái đơn hàng tiến xa hơn trạng thái thô từ GHN (VD: Admin chuyển SHIPPED/DELIVERED
  // trong khi GHN sandbox vẫn ở CREATED), không để remoteShipment.status kéo lùi timeline về bước trước đó.
  const orderStatus = order?.status ? String(order.status).toUpperCase() : null;
  const shipmentStatus = remoteShipment?.status ? String(remoteShipment.status).toUpperCase() : null;
  const isLockedByAdmin = Boolean(order?.statusLockedByAdmin);

  let currentStatus = shipmentStatus || orderStatus || 'CREATED';
  if (isLockedByAdmin && orderStatus) {
    currentStatus = orderStatus;
  } else if (orderStatus && shipmentStatus) {
    if (resolveStepIndex(orderStatus) > resolveStepIndex(shipmentStatus)) {
      currentStatus = orderStatus;
    } else {
      currentStatus = shipmentStatus;
    }
  }
  const statusVi =
    GHN_STATUS_LABELS_VI[currentStatus] ||
    GHN_STATUS_LABELS_VI[String(currentStatus).toLowerCase()] ||
    ORDER_STATUS_LABELS_VI[String(currentStatus).toUpperCase()] ||
    '';
  const activeStepIdx = resolveStepIndex(currentStatus);

  const handleCopyCode = (code) => {
    if (!code) return;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(code);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const events = Array.isArray(remoteShipment?.events) ? remoteShipment.events : [];
  const fallbackCheckpoints = Array.isArray(order?.checkpoints) ? order.checkpoints : [];

  const isDelivered = activeStepIdx === 4;
  const deliveredHistoryAt = Array.isArray(order?.statusHistory)
    ? [...order.statusHistory]
        .reverse()
        .find((h) => String(h.newStatus || h.toStatus || '').toUpperCase() === 'DELIVERED')?.changedAt
    : null;
  const deliveredEventAt =
    events.find(
      (evt) =>
        String(evt.internalStatus || '').toUpperCase() === 'DELIVERED' ||
        String(evt.externalStatus || '').toLowerCase() === 'delivered'
    )?.occurredAt || null;

  const rawDeliveredAt = isLockedByAdmin
    ? order?.completedAt || deliveredHistoryAt || remoteShipment?.deliveredAt || deliveredEventAt || order?.updatedAt
    : remoteShipment?.deliveredAt || order?.completedAt || deliveredHistoryAt || deliveredEventAt || order?.updatedAt;

  const deliveredAtFormatted = rawDeliveredAt ? formatDate(rawDeliveredAt) : 'Đã hoàn tất';

  const estimatedArrival =
    remoteShipment?.estimatedDeliveryAt
      ? formatDate(remoteShipment.estimatedDeliveryAt)
      : order?.estimatedArrival
      ? `${order.estimatedArrival} ${order.estimatedTime || ''}`.trim()
      : 'Đang cập nhật';

  const isCancelledOrRefunded =
    order?.status === 'CANCELLED' || order?.status === 'REFUNDED';

  // Chỉ hiện khung thông báo riêng khi đơn đã hủy / hoàn tiền.
  // Các trường hợp còn lại (kể cả chưa có mã vận đơn) luôn giữ thanh hành trình 5 bước
  // để không bị nháy rồi biến mất sau khi API tracking trả về.
  if (isCancelledOrRefunded) {
    return (
      <Card as="section" className="bg-white border border-[#DDD8CE] rounded-2xl p-6 lg:p-7 shadow-xs space-y-5 font-sans">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E2DA]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 text-[#E46E2E] flex items-center justify-center font-bold text-xs">
              GHN
            </div>
            <div>
              <h3 className="font-bold text-sm text-[#1A1A1A]">
                Giao Hàng Nhanh (GHN Express)
              </h3>
              <p className="text-xs text-[#737373]">
                Kho trung tâm: {CENTRAL_WAREHOUSE.fullDisplay}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
            {isCancelledOrRefunded ? (
              <Badge
                variant="outline"
                className="px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-800 border-rose-200 gap-1.5"
              >
                <span className="w-2 h-2 rounded-full bg-rose-600" />
                <span>{order?.status === 'REFUNDED' ? 'Đã hoàn tiền' : 'Đơn hàng đã hủy'}</span>
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-800 border-blue-200 gap-1.5"
              >
                <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                <span>Đang chuẩn bị kiện hàng</span>
              </Badge>
            )}

            {!isCancelledOrRefunded && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={loadTracking}
                disabled={loading}
                className="h-8 px-2.5 text-xs gap-1 font-semibold"
              >
                <span className={`material-symbols-outlined text-[15px] ${loading ? 'animate-spin' : ''}`}>
                  refresh
                </span>
                <span>Làm mới</span>
              </Button>
            )}
          </div>
        </div>

        <div className="bg-[#FAF9F5] rounded-xl p-4 border border-[#EBE8DF] flex items-start gap-3">
          <span className="material-symbols-outlined text-lg text-[#E46E2E] mt-0.5 shrink-0">
            {isCancelledOrRefunded ? 'info' : 'inventory_2'}
          </span>
          <div className="space-y-1 text-xs">
            <p className="font-semibold text-[#1A1A1A]">
              {isCancelledOrRefunded
                ? order?.cancelReason || 'Đơn hàng đã dừng quy trình xuất kho và tạo vận đơn GHN.'
                : 'Người bán đang đóng gói sản phẩm và chuẩn bị bàn giao cho bưu tá GHN.'}
            </p>
            <p className="text-[#737373] text-[11px] leading-relaxed">
              {isCancelledOrRefunded
                ? 'Mọi khoản thanh toán ký quỹ trên NEXUS Escrow được đối soát tự động theo chính sách bảo vệ người mua.'
                : 'Mã vận đơn điện tử sẽ được cấp ngay khi kiện hàng được xuất kho tại Kho Trung Tâm (72 Lê Thánh Tôn). Bạn có thể bấm Làm mới để kiểm tra trạng thái mới nhất.'}
            </p>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card as="section" className="bg-white border border-[#DDD8CE] rounded-2xl p-6 lg:p-8 shadow-xs space-y-7 font-sans">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#E5E2DA]">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Badge
              variant="outline"
              className="px-2.5 py-1 text-xs font-semibold text-[#1A1A1A] bg-orange-50 border-orange-200 rounded-md gap-1.5"
            >
              <span className="w-2 h-2 rounded-full bg-[#E46E2E]" />
              <span>GHN Express</span>
            </Badge>
            <span className="text-xs text-[#737373]">Mã vận đơn:</span>
            <span className="font-mono font-bold text-base text-[#1A1A1A] tracking-wider">
              {trackingNumber || <span className="font-sans font-semibold text-sm text-[#737373]">Đang chờ cấp mã</span>}
            </span>
            {trackingNumber && (
              <button
                type="button"
                onClick={() => handleCopyCode(trackingNumber)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#E46E2E] hover:text-[#d05c1e] transition-colors pl-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm">
                  {copied ? 'check' : 'content_copy'}
                </span>
                <span>{copied ? 'Đã sao chép!' : 'Sao chép'}</span>
              </button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadTracking}
              disabled={loading}
              className="h-7 px-2.5 text-[11px] gap-1 font-semibold ml-1"
            >
              <span className={`material-symbols-outlined text-[14px] ${loading ? 'animate-spin' : ''}`}>
                refresh
              </span>
              <span>Làm mới hành trình</span>
            </Button>
          </div>

          <p className="text-xs text-[#737373] flex items-center gap-1.5 pt-0.5">
            <span className="material-symbols-outlined text-xs text-[#E46E2E]">warehouse</span>
            <span>Kho xuất phát: {CENTRAL_WAREHOUSE.fullDisplay} ({CENTRAL_WAREHOUSE.code})</span>
          </p>
        </div>

        {/* Estimated Arrival / Delivered Timestamp Banner */}
        <div className="lg:text-right bg-[#FAF9F5] p-3.5 rounded-xl border border-[#EBE8DF]">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-[#737373]">
            {isDelivered ? 'Đã giao thành công' : 'Dự kiến nhận hàng'}
          </div>
          <div className="text-sm sm:text-base font-bold text-[#1A1A1A] tabular-nums mt-0.5">
            {isDelivered ? deliveredAtFormatted : estimatedArrival}
          </div>
          <div className="text-xs text-emerald-700 font-medium mt-0.5 flex items-center lg:justify-end gap-1">
            <span className="material-symbols-outlined text-xs">verified</span>
            <span>
              Trạng thái: {currentStatus}
              {statusVi && statusVi !== currentStatus ? ` (${statusVi})` : ''}
            </span>
          </div>
        </div>
      </div>

      {/* 5-Step Milestone Progress Stepper */}
      <div className="relative pt-2 pb-2">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-6 md:gap-2 relative">
          {/* Connector Line behind steps (Desktop) */}
          <div className="hidden md:block absolute top-5 left-[10%] right-[10%] h-0.5 z-0 bg-[#E5E2DA]">
            <div
              className="h-full bg-[#E46E2E] transition-all duration-300"
              style={{ width: `${Math.min(100, (activeStepIdx / 4) * 100)}%` }}
            />
          </div>

          {/* Render 5 Milestones */}
          {MILESTONE_DEFS.map((step, idx) => {
            const isCompleted = idx < activeStepIdx || (idx === 4 && activeStepIdx === 4);
            const isActive = idx === activeStepIdx && activeStepIdx < 4;

            return (
              <div
                key={step.key}
                className="flex flex-row md:flex-col items-start md:items-center text-left md:text-center gap-3 md:gap-2 relative z-10"
              >
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 shadow-xs transition-colors ${
                    isCompleted
                      ? 'bg-[#E46E2E] text-white'
                      : isActive
                      ? 'bg-[#E46E2E] text-white ring-4 ring-orange-100 font-bold'
                      : 'bg-[#FAF9F5] text-[#999999] border border-[#DDD8CE]'
                  }`}
                >
                  <span className="material-symbols-outlined text-lg">
                    {isCompleted ? 'check' : step.icon}
                  </span>
                </div>

                <div className="space-y-0.5">
                  <h4
                    className={`text-xs font-semibold ${
                      isActive ? 'text-[#E46E2E]' : isCompleted ? 'text-[#1A1A1A]' : 'text-[#888888]'
                    }`}
                  >
                    {step.title}
                  </h4>
                  <span className="inline-block text-[10px] text-[#737373] font-medium">
                    {step.badge}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Checkpoint Telemetry Scan Log */}
      <div className="bg-[#FAF9F5] border border-[#EBE8DF] rounded-xl overflow-hidden transition-all duration-200">
        <button
          type="button"
          onClick={() => setIsLogOpen(!isLogOpen)}
          className="w-full flex items-center justify-between p-3.5 cursor-pointer select-none font-semibold text-xs text-[#1A1A1A] hover:bg-[#F3EFE6] transition-colors"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[#E46E2E] text-base">
              local_shipping
            </span>
            <span>
              Nhật ký hành trình bưu kiện (
              {events.length > 0
                ? `${events.length} mốc quét`
                : fallbackCheckpoints.length > 0
                  ? `${fallbackCheckpoints.length} mốc cập nhật`
                  : 'Cập nhật từ GHN'}
              )
            </span>
          </div>
          <span
            className={`material-symbols-outlined text-[#737373] transition-transform duration-200 ${
              isLogOpen ? 'rotate-180' : ''
            }`}
          >
            expand_more
          </span>
        </button>

        {isLogOpen && (
          <div className="p-4 pt-0 divide-y divide-[#EBE8DF] text-xs">
            {events.length > 0 ? (
              events.map((evt, idx) => {
                const rawExt = evt.externalStatus || evt.internalStatus || '';
                const extLabelVi =
                  GHN_STATUS_LABELS_VI[rawExt] ||
                  GHN_STATUS_LABELS_VI[String(rawExt).toLowerCase()] ||
                  null;
                return (
                  <div key={idx} className="py-3 flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <span className="w-2 h-2 rounded-full mt-1.5 shrink-0 bg-[#E46E2E]" />
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-[#1A1A1A]">
                            {formatTrackingEventDescription(evt.description) || extLabelVi || rawExt}
                          </p>
                          {extLabelVi && evt.description && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-orange-50 text-[#E46E2E] border border-orange-200">
                              {extLabelVi}
                            </span>
                          )}
                        </div>
                        {evt.location && (
                          <p className="text-[#737373] text-[11px] mt-0.5 flex items-center gap-1">
                            <span className="material-symbols-outlined text-xs">place</span>
                            <span>{evt.location}</span>
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="text-right text-[11px] text-[#737373] tabular-nums whitespace-nowrap">
                      {formatDate(evt.occurredAt)}
                    </div>
                  </div>
                );
              })
            ) : fallbackCheckpoints.length > 0 ? (
              fallbackCheckpoints.map((chk, idx) => (
                <div key={chk.id || idx} className="py-3 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <span
                      className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                        chk.status === 'active' ? 'bg-[#E46E2E]' : 'bg-emerald-600'
                      }`}
                    />
                    <div>
                      <p className="font-semibold text-[#1A1A1A]">{chk.title}</p>
                      {chk.description && (
                        <p className="text-[#737373] text-[11px] mt-0.5">{chk.description}</p>
                      )}
                    </div>
                  </div>
                  <div className="text-right text-[11px] text-[#737373] tabular-nums whitespace-nowrap">
                    {chk.timestamp}
                  </div>
                </div>
              ))
            ) : (
              <div className="py-3 text-center text-[#737373] text-xs">
                Chưa có dữ liệu quét bưu cục chi tiết từ bưu tá. Trạng thái sẽ cập nhật tự động khi đơn hàng di chuyển qua các trạm trung chuyển GHN.
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}

export default ShipmentTrackingTimeline;
