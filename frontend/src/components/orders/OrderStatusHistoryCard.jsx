import { Card, Badge } from '../ui';
import { ACTOR_ROLE_LABELS_VI, ORDER_STATUS_LABELS_VI } from '../../api/orders';

function formatHistoryTime(ts) {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return String(ts);
    return d.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return String(ts);
  }
}

const ROLE_BADGE_CLASSES = {
  ADMIN: 'bg-purple-50 text-purple-900 border-purple-200',
  SELLER: 'bg-sky-50 text-sky-900 border-sky-200',
  CARRIER: 'bg-orange-50 text-[#E46E2E] border-orange-200',
  BUYER: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  SYSTEM: 'bg-neutral-100 text-neutral-700 border-neutral-200',
};

export const OrderStatusHistoryCard = ({ statusHistory = [], statusLockedByAdmin = false }) => {
  const safeHistory = Array.isArray(statusHistory) ? statusHistory : [];

  return (
    <Card className="p-6 space-y-4 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-surface-container-high">
        <h3 className="text-base font-bold text-on-surface flex items-center gap-2">
          <span className="material-symbols-outlined text-[#E46E2E]">history</span>
          <span>Lịch sử xử lý đơn hàng</span>
        </h3>

        {statusLockedByAdmin ? (
          <Badge
            variant="outline"
            className="gap-1 px-2.5 py-0.5 text-[11px] font-bold bg-amber-50 text-amber-900 border-amber-300"
          >
            <span className="material-symbols-outlined text-[13px]">gavel</span>
            <span>Bảo chứng Trọng tài Admin</span>
          </Badge>
        ) : (
          <Badge variant="outline" className="text-[11px] font-semibold text-secondary">
            {safeHistory.length > 0 ? `${safeHistory.length} bản ghi` : 'Tự động đồng bộ'}
          </Badge>
        )}
      </div>

      {safeHistory.length > 0 ? (
        <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
          {safeHistory.map((item, idx) => {
            const roleKey = String(item.actorRole || 'SYSTEM').toUpperCase();
            const roleLabel =
              item.actorRoleLabel || ACTOR_ROLE_LABELS_VI[roleKey] || roleKey;
            const roleBadgeClass =
              ROLE_BADGE_CLASSES[roleKey] || ROLE_BADGE_CLASSES.SYSTEM;
            const fromLabel =
              item.fromStatusLabel ||
              item.oldStatusLabel ||
              (item.fromStatus ? ORDER_STATUS_LABELS_VI[item.fromStatus] || item.fromStatus : 'Khởi tạo đơn');
            const toLabel =
              item.toStatusLabel ||
              item.newStatusLabel ||
              (item.toStatus ? ORDER_STATUS_LABELS_VI[item.toStatus] || item.toStatus : 'Cập nhật');
            const timeText = formatHistoryTime(item.changedAt || item.createdAt);

            return (
              <div
                key={item.id || item.historyId || idx}
                className="p-3 rounded-xl bg-[#FAF9F5] border border-[#EBE8DF] text-xs space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap leading-snug">
                    <span className="text-[#71717A] font-medium">{fromLabel}</span>
                    <span className="text-[#A1A1AA]">→</span>
                    <span className="font-bold text-[#222222]">{toLabel}</span>
                  </div>

                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 ${roleBadgeClass}`}
                  >
                    {roleLabel}
                  </span>
                </div>

                {item.note && (
                  <p className="text-[11px] text-[#52525B] leading-relaxed bg-white/80 px-2.5 py-1.5 rounded-lg border border-[#EFECE6]">
                    Ghi chú: {item.note}
                  </p>
                )}

                {timeText && (
                  <div className="text-[10px] text-[#71717A] tabular-nums text-right">
                    {timeText}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-4 rounded-xl bg-[#FAF9F5] border border-[#EBE8DF] text-xs text-[#71717A] leading-relaxed">
          Đơn hàng đang được hệ thống NEXUS Escrow &amp; đối tác GHN tự động ghi nhận mốc xử lý theo thời gian thực.
        </div>
      )}
    </Card>
  );
};

export default OrderStatusHistoryCard;

