import { useState, useEffect } from 'react';
import { getBuyerOrderTracking } from '../../api/shipping';

/**
 * 5 Standard milestones for GHN shipment tracking
 */
const MILESTONE_DEFS = [
  { key: 'CREATED', title: 'Đã tạo vận đơn', badge: 'Waybill Created', icon: 'receipt_long' },
  { key: 'PICKING', title: 'Chờ lấy hàng', badge: 'Picking Up', icon: 'inventory_2' },
  { key: 'IN_TRANSIT', title: 'Đang luân chuyển', badge: 'In Transit', icon: 'local_shipping' },
  { key: 'OUT_FOR_DELIVERY', title: 'Đang giao hàng', badge: 'Out for Delivery', icon: 'directions_bike' },
  { key: 'DELIVERED', title: 'Giao thành công', badge: 'Delivered', icon: 'check_circle' },
];

/**
 * Map various carrier and order statuses to the 1-5 progress step index (0 to 4)
 */
function resolveStepIndex(status) {
  if (!status) return 0;
  const s = String(status).toUpperCase();

  if (s === 'DELIVERED' || s === 'FINISH' || s === 'COMPLETED') return 4;
  if (s === 'OUT_FOR_DELIVERY' || s === 'DELIVERING' || s === 'DELIVERY') return 3;
  if (s === 'IN_TRANSIT' || s === 'TRANSPORTING' || s === 'STORING' || s === 'SORTING' || s === 'SHIPPED') return 2;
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

export function ShipmentTrackingTimeline({ orderId, order }) {
  const [remoteShipment, setRemoteShipment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [isLogOpen, setIsLogOpen] = useState(true);

  const effectiveId = orderId || order?.orderId || order?.id;

  useEffect(() => {
    let active = true;
    if (!effectiveId) {
      setLoading(false);
      return;
    }

    setLoading(true);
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
    remoteShipment?.trackingNumber ||
    (order?.carrier?.trackingCode && !order.carrier.trackingCode.startsWith('GHTK') ? order.carrier.trackingCode : null) ||
    order?.fulfillment?.trackingNumber ||
    remoteShipment?.shipmentId;

  const currentStatus = remoteShipment?.status || order?.status || 'CREATED';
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

  const estimatedArrival =
    remoteShipment?.estimatedDeliveryAt
      ? formatDate(remoteShipment.estimatedDeliveryAt)
      : order?.estimatedArrival
      ? `${order.estimatedArrival} ${order.estimatedTime || ''}`
      : 'Đang cập nhật';

  // Fallback if no shipment created yet
  if (!loading && !trackingNumber) {
    return (
      <section className="bg-white border border-[#DDD8CE] rounded-xl p-6 lg:p-7 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E2DA]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 text-[#E46E2E] flex items-center justify-center font-bold text-xs">
              GHN
            </div>
            <div>
              <h3 className="font-semibold text-sm text-[#1A1A1A]">
                Giao Hàng Nhanh (GHN Express)
              </h3>
              <p className="text-xs text-[#737373]">
                Kho trung tâm: 72 Lê Thánh Tôn, Phường Sài Gòn, TP. Hồ Chí Minh
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-800 border border-blue-200 self-start sm:self-auto">
            <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse"></span>
            Đang chuẩn bị kiện hàng
          </span>
        </div>

        <div className="bg-[#FAF9F5] rounded-lg p-4 border border-[#EBE8DF] flex items-start gap-3">
          <span className="material-symbols-outlined text-lg text-[#E46E2E] mt-0.5 shrink-0">
            inventory_2
          </span>
          <div className="space-y-1 text-xs">
            <p className="font-medium text-[#1A1A1A]">
              Người bán đang đóng gói sản phẩm và chuẩn bị bàn giao cho bưu tá GHN.
            </p>
            <p className="text-[#737373] text-[11px] leading-relaxed">
              Mã vận đơn điện tử sẽ được cấp ngay khi kiện hàng được xuất kho tại Kho Trung Tâm (72 Lê Thánh Tôn). Bạn có thể quay lại theo dõi lộ trình trực tiếp sau ít phút.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="bg-white border border-[#DDD8CE] rounded-xl p-6 lg:p-8 shadow-xs space-y-7">
      {/* Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#E5E2DA]">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="px-2.5 py-1 text-xs font-semibold text-[#1A1A1A] bg-orange-50 border border-orange-200 rounded-md flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#E46E2E]"></span>
              GHN Express
            </span>
            <span className="text-xs text-[#737373]">Mã vận đơn:</span>
            <span className="font-mono font-bold text-base text-[#1A1A1A] tracking-wider">
              {trackingNumber}
            </span>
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
          </div>

          <p className="text-xs text-[#737373] flex items-center gap-1.5 pt-0.5">
            <span className="material-symbols-outlined text-xs text-[#E46E2E]">warehouse</span>
            <span>Kho xuất phát: 72 Lê Thánh Tôn, Phường Sài Gòn, TP. HCM (WH_001)</span>
          </p>
        </div>

        {/* Estimated Arrival Banner */}
        <div className="lg:text-right bg-[#FAF9F5] p-3.5 rounded-lg border border-[#EBE8DF]">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-[#737373]">
            Dự kiến nhận hàng
          </div>
          <div className="text-sm sm:text-base font-bold text-[#1A1A1A] tabular-nums mt-0.5">
            {estimatedArrival}
          </div>
          <div className="text-xs text-emerald-700 font-medium mt-0.5 flex items-center lg:justify-end gap-1">
            <span className="material-symbols-outlined text-xs">verified</span>
            <span>Trạng thái: {currentStatus}</span>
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
            const isPending = idx > activeStepIdx;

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
      <div className="bg-[#FAF9F5] border border-[#EBE8DF] rounded-lg overflow-hidden transition-all duration-200">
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
              Nhật ký hành trình bưu kiện ({events.length > 0 ? `${events.length} mốc quét` : 'Cập nhật từ GHN'})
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
            {events.length === 0 ? (
              <div className="py-3 text-center text-[#737373] text-xs">
                Chưa có dữ liệu quét bưu cục chi tiết từ bưu tá. Trạng thái sẽ cập nhật tự động khi đơn hàng di chuyển qua các trạm trung chuyển GHN.
              </div>
            ) : (
              events.map((evt, idx) => (
                <div key={idx} className="py-3 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <span className="w-2 h-2 rounded-full mt-1.5 shrink-0 bg-[#E46E2E]"></span>
                    <div>
                      <p className="font-semibold text-[#1A1A1A]">
                        {evt.description || evt.externalStatus || evt.internalStatus}
                      </p>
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
              ))
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export default ShipmentTrackingTimeline;

