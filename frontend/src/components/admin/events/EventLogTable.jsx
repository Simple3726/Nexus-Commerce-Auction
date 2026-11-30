import { useState } from 'react'
import { Badge, Button } from '../../ui'

// ─── Ánh xạ tên kỹ thuật → Nghiệp vụ tiếng Việt ────────────────────────────
const EVENT_TYPE_VI = {
  'user.wallet_escrow_processed.v1':  'Xử lý ký quỹ ví',
  'user.wallet_topup_completed.v1':   'Nạp tiền vào ví',
  'user.wallet_payout_completed.v1':  'Giải ngân ví',
  'user.wallet_refund_completed.v1':  'Hoàn tiền vào ví',
  'user.wallet_escrow_released.v1':   'Giải phóng ký quỹ',
  'user.wallet_hold_placed.v1':       'Giữ số dư ví',
  'user.wallet_tagup_completed.v1':   'Nạp tiền vào ví',
  STORE_APPROVED:    'Phê duyệt cửa hàng',
  STORE_REJECTED:    'Từ chối cửa hàng',
  USER_REGISTERED:   'Đăng ký tài khoản mới',
  USER_VERIFIED:     'Xác thực tài khoản',
  USER_SUSPENDED:    'Khóa tài khoản',
  USER_ACTIVATED:    'Kích hoạt tài khoản',
  PASSWORD_CHANGED:  'Đổi mật khẩu',
  LOGIN_SUCCESS:     'Đăng nhập thành công',
  LOGIN_FAILED:      'Đăng nhập thất bại',
  ORDER_CREATED:     'Tạo đơn hàng',
  ORDER_COMPLETED:   'Hoàn thành đơn hàng',
  ORDER_CANCELLED:   'Hủy đơn hàng',
  AUCTION_STARTED:   'Khởi động phiên đấu giá',
  AUCTION_SETTLED:   'Quyết toán phiên đấu giá',
  AUCTION_FAILED:    'Phiên đấu giá thất bại',
  BID_PLACED:        'Đặt giá đấu',
  PRODUCT_CREATED:   'Tạo sản phẩm',
  PRODUCT_UPDATED:   'Cập nhật sản phẩm',
  PRODUCT_DELETED:   'Xóa sản phẩm',
  CATEGORY_CREATED:  'Tạo danh mục',
  CATEGORY_UPDATED:  'Cập nhật danh mục',
  SHIPMENT_CREATED:  'Tạo vận đơn',
  SHIPMENT_UPDATED:  'Cập nhật vận đơn',
  NOTIFICATION_SENT: 'Gửi thông báo',
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
function getEventLabel(action) {
  if (!action) return 'Sự kiện hệ thống'
  return EVENT_TYPE_VI[action] || EVENT_TYPE_VI[action.toUpperCase()] || action
}

function formatTimestampVN(ts) {
  if (!ts) return '—'
  try {
    const date = new Date(ts)
    if (isNaN(date.getTime())) return ts
    return date.toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
  } catch {
    return ts
  }
}

function getRelativeTime(ts) {
  if (!ts) return ''
  try {
    const date = new Date(ts)
    if (isNaN(date.getTime())) return ''
    const diffMs = Date.now() - date.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    if (diffMins < 1) return 'Vừa xong'
    if (diffMins < 60) return `${diffMins} phút trước`
    const diffHours = Math.floor(diffMins / 60)
    if (diffHours < 24) return `${diffHours} giờ trước`
    const diffDays = Math.floor(diffHours / 24)
    return `${diffDays} ngày trước`
  } catch {
    return ''
  }
}

function shortenId(id = '') {
  if (!id || id.length <= 20) return id
  return id.slice(0, 8) + '...' + id.slice(-4)
}

// ─── Component ───────────────────────────────────────────────────────────────
export default function EventLogTable({
  logs = [],
  selectedIds = [],
  isLoading = false,
  onToggleSelectAll,
  onToggleSelectRow,
  onViewPayload,
  onCopyTraceId,
  onFilterEntity,
}) {
  const [copiedTrace, setCopiedTrace] = useState(null)
  const isAllSelected = logs.length > 0 && selectedIds.length === logs.length

  const handleCopyTrace = (traceId) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(traceId)
    }
    setCopiedTrace(traceId)
    if (onCopyTraceId) onCopyTraceId(traceId)
    setTimeout(() => setCopiedTrace(null), 2000)
  }

  const renderSeverityBadge = (severity) => {
    switch (severity) {
      case 'CRITICAL':
        return (
          <Badge variant="destructive" className="px-2 py-0.5 text-[11px] whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-red-600 shrink-0" aria-hidden="true" />
            Nghiêm trọng
          </Badge>
        )
      case 'SUCCESS':
        return (
          <Badge variant="success" className="px-2 py-0.5 text-[11px] whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" aria-hidden="true" />
            Thành công
          </Badge>
        )
      case 'AUDIT':
        return (
          <Badge
            variant="secondary"
            className="px-2 py-0.5 text-[11px] bg-indigo-50 text-indigo-700 border-indigo-200 whitespace-nowrap"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-600 shrink-0" aria-hidden="true" />
            Kiểm toán
          </Badge>
        )
      case 'WARN':
        return (
          <Badge variant="warning" className="px-2 py-0.5 text-[11px] whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600 shrink-0" aria-hidden="true" />
            Cảnh báo
          </Badge>
        )
      case 'INFO':
      default:
        return (
          <Badge
            variant="secondary"
            className="px-2 py-0.5 text-[11px] bg-slate-100 text-slate-700 border-slate-200 whitespace-nowrap"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0" aria-hidden="true" />
            Thông tin
          </Badge>
        )
    }
  }

  return (
    <div className="overflow-x-auto w-full max-w-full rounded-2xl bg-white border border-[#E5E5E0] shadow-xs">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="bg-[#f4f4f0] text-[#434343] text-xs uppercase tracking-wider font-semibold border-b border-[#E5E5E0]">
            <th scope="col" className="w-10 px-3 py-3.5 text-center shrink-0">
              <input
                type="checkbox"
                checked={isAllSelected}
                onChange={onToggleSelectAll}
                aria-label="Chọn tất cả dòng"
                className="rounded cursor-pointer accent-[#E46E2E] h-4 w-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
              />
            </th>
            <th scope="col" className="px-3 py-3.5 whitespace-nowrap w-36">
              Thời Gian
            </th>
            <th scope="col" className="px-3 py-3.5 whitespace-nowrap w-44">
              Sự Kiện
            </th>
            <th scope="col" className="px-3 py-3.5 whitespace-nowrap w-24">
              Mức Độ
            </th>
            <th scope="col" className="px-3 py-3.5 w-auto">
              Thông Điệp
            </th>
            <th scope="col" className="px-3 py-3.5 whitespace-nowrap w-36">
              Tác Nhân
            </th>
            <th scope="col" className="w-28 px-3 py-3.5 text-right whitespace-nowrap shrink-0">
              Thao Tác
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#efeeea] text-xs text-[#222222]">
          {isLoading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <tr key={`skeleton-evt-${i}`} className="animate-pulse">
                <td className="px-3 py-3.5 text-center">
                  <div className="h-4 w-4 bg-[#e5e4e0] rounded mx-auto" />
                </td>
                <td className="px-3 py-3.5">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-28 mb-1.5" />
                  <div className="h-2.5 bg-[#f0efe9] rounded w-16" />
                </td>
                <td className="px-3 py-3.5">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-32 mb-1.5" />
                  <div className="h-2.5 bg-[#f0efe9] rounded w-20" />
                </td>
                <td className="px-3 py-3.5">
                  <div className="h-5 bg-[#e5e4e0] rounded-full w-20" />
                </td>
                <td className="px-3 py-3.5">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-64 mb-1.5" />
                  <div className="h-2.5 bg-[#f0efe9] rounded w-40" />
                </td>
                <td className="px-3 py-3.5">
                  <div className="h-3.5 bg-[#e5e4e0] rounded w-24 mb-1.5" />
                  <div className="h-2.5 bg-[#f0efe9] rounded w-16" />
                </td>
                <td className="px-3 py-3.5 text-right">
                  <div className="h-7 w-16 bg-[#e5e4e0] rounded-lg ml-auto" />
                </td>
              </tr>
            ))
          ) : logs.length === 0 ? (
            <tr>
              <td colSpan={7} className="py-12 text-center text-[#574239]">
                <div className="flex flex-col items-center justify-center gap-2">
                  <span aria-hidden="true" className="material-symbols-outlined text-[36px] text-[#8b7267]">
                    dataset
                  </span>
                  <p className="font-semibold text-[#1b1c1a]">Chưa có nhật ký sự kiện nào</p>
                  <p className="text-xs text-[#574239]">
                    Các sự kiện vận hành tự động từ hệ thống sẽ hiển thị tại đây khi phát sinh.
                  </p>
                </div>
              </td>
            </tr>
          ) : (
            logs.map((log) => {
              const isSelected = selectedIds.includes(log.id)
              const eventLabel = getEventLabel(log.action)
              const isVietnameseName = eventLabel !== log.action
              const tsFormatted = formatTimestampVN(log.timestamp)
              const relativeTime = getRelativeTime(log.timestamp)
              const operatorDisplay = log.operator?.name || 'Hệ thống'

              return (
                <tr
                  key={log.id}
                  className={`hover:bg-[#f4f4f0]/60 transition-colors group ${
                    isSelected ? 'bg-[#FFF9F5]' : ''
                  }`}
                >
                  {/* Checkbox */}
                  <td className="px-3 py-3.5 text-center">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelectRow(log.id)}
                      aria-label={`Chọn sự kiện ${log.id}`}
                      className="row-checkbox rounded accent-[#E46E2E] cursor-pointer h-4 w-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
                    />
                  </td>

                  {/* Thời gian (giờ VN) */}
                  <td className="px-3 py-3.5 whitespace-nowrap text-[#434343] tabular-nums">
                    <div className="font-semibold text-[#222222] text-[11px] leading-tight">{tsFormatted}</div>
                    <div className="text-[10px] text-[#8b7267] mt-0.5">{relativeTime}</div>
                  </td>

                  {/* Tên sự kiện (Việt hoá) + mã kỹ thuật rút gọn */}
                  <td className="px-3 py-3.5">
                    <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                      <span className="font-semibold text-[#222222] text-xs leading-snug">
                        {isVietnameseName ? eventLabel : (
                          <span className="font-mono">{eventLabel}</span>
                        )}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-[#efeeea] text-[#574239] font-medium shrink-0">
                        {log.service}
                      </span>
                    </div>
                    {isVietnameseName && (
                      <div className="font-mono text-[9px] text-[#8b7267] leading-tight truncate max-w-[160px]">
                        {log.action}
                      </div>
                    )}
                    {/* Nút sao chép trace ID */}
                    <button
                      type="button"
                      onClick={() => handleCopyTrace(log.id)}
                      aria-label={`Sao chép mã truy vết ${log.id}`}
                      className="font-mono text-[9px] text-[#8b7267] hover:text-[#E46E2E] transition-colors cursor-pointer flex items-center gap-0.5 mt-0.5 text-left rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
                      title="Nhấn để sao chép mã truy vết"
                    >
                      <span>{shortenId(log.id)}</span>
                      <span aria-hidden="true" className="material-symbols-outlined text-[10px]">
                        {copiedTrace === log.id ? 'check' : 'content_copy'}
                      </span>
                    </button>
                  </td>

                  {/* Mức độ */}
                  <td className="px-3 py-3.5">
                    {renderSeverityBadge(log.severity)}
                  </td>

                  {/* Thông điệp — truncate 2 dòng */}
                  <td className="px-3 py-3.5 text-[#434343] leading-relaxed max-w-[320px]">
                    <p className="line-clamp-2 text-xs">{log.message}</p>
                  </td>

                  {/* Tác nhân */}
                  <td className="px-3 py-3.5 whitespace-nowrap">
                    <div className="text-[11px] font-semibold text-[#222222] truncate max-w-[130px]">
                      {operatorDisplay}
                    </div>
                    <div className="text-[10px] text-[#8b7267] mt-0.5">
                      {log.operator?.type || 'Hệ thống'}
                    </div>
                  </td>

                  {/* Thao tác */}
                  <td className="px-3 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() => onViewPayload(log)}
                        title="Xem chi tiết JSON"
                        aria-label="Xem chi tiết JSON"
                      >
                        <span
                          aria-hidden="true"
                          className="material-symbols-outlined text-[14px] text-[#E46E2E]"
                        >
                          code
                        </span>
                        <span>Chi tiết</span>
                      </Button>

                      <Button
                        type="button"
                        variant="secondary"
                        size="icon-xs"
                        onClick={() => onFilterEntity(log)}
                        title="Lọc theo tác nhân này"
                        aria-label="Lọc theo tác nhân này"
                      >
                        <span aria-hidden="true" className="material-symbols-outlined text-[14px]">
                          filter_alt
                        </span>
                      </Button>
                    </div>
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
