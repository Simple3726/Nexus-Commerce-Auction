import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Badge,
} from '../ui';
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

function formatBuyerFriendlyNote(note) {
  if (!note) return '';
  const trimmed = String(note).trim();

  if (/^Order created from checkout\b/i.test(trimmed)) {
    return 'Đơn hàng được khởi tạo từ phiên thanh toán của bạn.';
  }

  if (/^Auction order created asynchronously from auction\.settled\.v1\b/i.test(trimmed)) {
    return 'Đơn hàng được tạo tự động sau khi bạn thắng phiên đấu giá.';
  }

  const vnpayIpnMatch = trimmed.match(/^Payment confirmed via VNPAY IPN\s*\(TxnNo:\s*([^)]+)\)/i);
  if (vnpayIpnMatch) {
    const txnNo = vnpayIpnMatch[1]?.trim();
    return txnNo && txnNo.toLowerCase() !== 'null'
      ? `Đã xác nhận thanh toán qua VNPAY (Mã GD: ${txnNo}).`
      : 'Đã xác nhận thanh toán qua VNPAY.';
  }

  const vnpayTxnMatch = trimmed.match(/^Payment confirmed via VNPay txn\s+(.+)$/i);
  if (vnpayTxnMatch) {
    const txnNo = vnpayTxnMatch[1]?.trim();
    return txnNo && txnNo.toLowerCase() !== 'null'
      ? `Đã xác nhận thanh toán qua VNPAY (Mã GD: ${txnNo}).`
      : 'Đã xác nhận thanh toán qua VNPAY.';
  }

  const ghnMatch = trimmed.match(/^GHN waybill\s+(.+)$/i);
  if (ghnMatch) {
    return `Đã khởi tạo vận đơn GHN (${ghnMatch[1]}).`;
  }

  return trimmed;
}

const ROLE_BADGE_CLASSES = {
  ADMIN: 'bg-purple-50 text-purple-900 border-purple-200',
  SELLER: 'bg-sky-50 text-sky-900 border-sky-200',
  CARRIER: 'bg-brand-light text-primary border-outline-variant/80',
  BUYER: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  SYSTEM: 'bg-surface-container-low text-secondary border-line',
};

export const OrderStatusHistoryCard = ({ statusHistory = [], statusLockedByAdmin = false }) => {
  const safeHistory = Array.isArray(statusHistory) ? statusHistory : [];

  return (
    <Card className="font-sans">
      <CardHeader className="py-4 px-5 md:px-6">
        <CardTitle className="flex items-center gap-2 text-base font-bold">
          <span className="material-symbols-outlined text-primary">history</span>
          <span>Lịch sử xử lý đơn hàng</span>
        </CardTitle>

        {statusLockedByAdmin ? (
          <Badge variant="warning" className="gap-1 w-fit">
            <span className="material-symbols-outlined text-[13px]">support_agent</span>
            <span>Hỗ trợ bởi CSKH NEXUS</span>
          </Badge>
        ) : (
          <Badge variant="outline" className="text-secondary w-fit">
            {safeHistory.length > 0 ? `${safeHistory.length} bản ghi` : 'Tự động đồng bộ'}
          </Badge>
        )}
      </CardHeader>

      <CardContent>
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
                (item.fromStatus
                  ? ORDER_STATUS_LABELS_VI[item.fromStatus] || item.fromStatus
                  : 'Khởi tạo đơn');
              const toLabel =
                item.toStatusLabel ||
                item.newStatusLabel ||
                (item.toStatus ? ORDER_STATUS_LABELS_VI[item.toStatus] || item.toStatus : 'Cập nhật');
              const timeText = formatHistoryTime(item.changedAt || item.createdAt);

              return (
                <div
                  key={item.id || item.historyId || idx}
                  className="p-3 rounded-xl bg-surface-container-low border border-line text-xs space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap leading-snug">
                      <span className="text-secondary font-medium">{fromLabel}</span>
                      <span className="text-outline">→</span>
                      <span className="font-bold text-on-surface">{toLabel}</span>
                    </div>

                    <Badge
                      variant="outline"
                      className={`rounded-md text-[10px] font-bold px-2 py-0.5 ${roleBadgeClass}`}
                    >
                      {roleLabel}
                    </Badge>
                  </div>

                  {item.note && (
                    <p className="text-[11px] text-secondary leading-relaxed bg-surface-container-lowest px-2.5 py-1.5 rounded-lg border border-line/80">
                      Ghi chú: {formatBuyerFriendlyNote(item.note)}
                    </p>
                  )}

                  {timeText && (
                    <div className="text-[10px] text-secondary tabular-nums text-right">
                      {timeText}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-surface-container-low border border-line text-xs text-secondary leading-relaxed">
            Đơn hàng đang được hệ thống NEXUS Escrow &amp; đối tác GHN tự động ghi nhận mốc xử lý theo thời gian thực.
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default OrderStatusHistoryCard;
