import { useEffect } from 'react'
import { formatVND } from '../../../utils/currency'
import { Badge, Button } from '../../ui'

const STATUS_LABELS = {
  ACTIVE: 'Đang chạy',
  PAUSED: 'Tạm dừng',
  SCHEDULED: 'Đã lên lịch',
  EXPIRED: 'Hết hạn',
}

const STATUS_BADGE_VARIANT = {
  ACTIVE: 'success',
  PAUSED: 'warning',
  SCHEDULED: 'info',
  EXPIRED: 'secondary',
}

export default function PromotionDetailDrawer({
  isOpen,
  onClose,
  promotion,
  onEditPromotion,
  onTogglePause,
  onCopyPromoCode,
}) {
  useEffect(() => {
    if (!isOpen) return undefined
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen || !promotion) return null

  const isPaused = promotion.status === 'PAUSED'
  const isExpired = promotion.status === 'EXPIRED'
  const scope = (promotion.scope || '').toUpperCase()
  const redemptions = Array.isArray(promotion.redemptions) ? promotion.redemptions : []
  const usagePct = Math.min(Math.max(Number(promotion.usagePct || 0), 0), 100)

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-black/40 backdrop-blur-xs flex justify-end font-nimbus"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="promotion-detail-drawer-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-white h-full shadow-2xl flex flex-col border-l border-[#E5E5E0] animate-in slide-in-from-right duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5] shrink-0">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[22px] text-[#E46E2E]" aria-hidden="true">
              confirmation_number
            </span>
            <h2
              id="promotion-detail-drawer-title"
              style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
              className="text-base sm:text-lg font-bold text-[#222222]"
            >
              Chi Tiết Chiến Dịch Khuyến Mãi
            </h2>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Đóng bảng chi tiết"
            className="w-8 h-8 text-[#525252] hover:text-[#222222] hover:bg-gray-100 rounded-lg"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </Button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-sm">
          {/* Campaign Header Card */}
          <div className="p-4 rounded-xl bg-[#FAF9F5] border border-[#E5E5E0] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#434343]">
                {promotion.scopeBadge ||
                  (scope === 'SHIPPING'
                    ? 'Vận chuyển'
                    : scope === 'CATEGORY'
                    ? 'Theo danh mục'
                    : 'Toàn sàn')}
              </span>
              <Badge
                variant={STATUS_BADGE_VARIANT[promotion.status] || 'secondary'}
                className="text-xs font-semibold px-2.5 py-0.5"
              >
                {STATUS_LABELS[promotion.status] || promotion.status}
              </Badge>
            </div>
            <h3 className="text-lg font-bold text-[#222222]">{promotion.name}</h3>
            <p className="text-xs sm:text-sm text-[#434343]">{promotion.description}</p>
            <div className="pt-2 flex items-center gap-2 flex-wrap">
              <code className="font-mono tabular-nums text-sm font-bold px-3 py-1 rounded-lg bg-white border border-[#E5E5E0] text-[#222222] tracking-wider select-all">
                {promotion.code}
              </code>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => onCopyPromoCode?.(promotion.code)}
                aria-label={`Sao chép mã ${promotion.code}`}
                className="h-8 px-3 text-xs font-semibold text-[#222222]"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  content_copy
                </span>
                <span>Sao chép mã</span>
              </Button>
            </div>
          </div>

          {/* Scope Specific Details (Shipping or Category) */}
          {scope === 'SHIPPING' && (
            <div className="p-4 bg-cyan-50/70 border border-cyan-200 rounded-xl space-y-2 text-xs sm:text-sm">
              <div className="flex items-center gap-1.5 font-bold text-cyan-950 uppercase tracking-wide">
                <span className="material-symbols-outlined text-[18px] text-cyan-700" aria-hidden="true">
                  local_shipping
                </span>
                <span>Chính Sách Ưu Đãi Vận Chuyển</span>
              </div>
              <div className="space-y-1 text-cyan-950">
                <div className="flex justify-between py-1 border-b border-cyan-200/60">
                  <span className="text-cyan-900">Kiểu miễn phí:</span>
                  <span className="font-semibold tabular-nums">{promotion.discountLabel}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-cyan-200/60">
                  <span className="text-cyan-900">Đơn vị vận chuyển:</span>
                  <span className="font-semibold">
                    {promotion.shippingOptions?.carrier || 'Tất cả phương thức'}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-cyan-900">Giảm tối đa phí ship:</span>
                  <span className="font-semibold tabular-nums">
                    {formatVND(promotion.shippingOptions?.maxShippingDiscount || 30000)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {scope === 'CATEGORY' && (
            <div className="p-4 bg-purple-50/70 border border-purple-200 rounded-xl space-y-2 text-xs sm:text-sm">
              <div className="flex items-center gap-1.5 font-bold text-purple-950 uppercase tracking-wide">
                <span className="material-symbols-outlined text-[18px] text-purple-700" aria-hidden="true">
                  category
                </span>
                <span>Danh Mục Áp Dụng</span>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(promotion.categoryTargets?.categoryNames?.length
                  ? promotion.categoryTargets.categoryNames
                  : promotion.categories || ['Tất cả danh mục toàn sàn']
                ).map((catName, idx) => (
                  <Badge
                    key={idx}
                    variant="secondary"
                    className="px-2.5 py-0.5 rounded-md bg-purple-100 text-purple-900 font-medium text-xs border-purple-200"
                  >
                    {catName}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {/* Performance Velocity Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-white border border-[#E5E5E0] rounded-xl shadow-2xs">
              <span className="text-xs text-[#434343] block">Lượt Đã Đổi</span>
              <span className="text-xl font-bold text-[#222222] mt-0.5 block tabular-nums">
                {(promotion.used || 0).toLocaleString('vi-VN')}
              </span>
              <span className="text-xs text-emerald-700 font-medium tabular-nums">
                trên {(promotion.limit || 1000).toLocaleString('vi-VN')} giới hạn
              </span>
            </div>

            <div className="p-3 bg-white border border-[#E5E5E0] rounded-xl shadow-2xs">
              <span className="text-xs text-[#434343] block">Mức Giảm Giá</span>
              <span className="text-xl font-bold text-[#222222] mt-0.5 block tabular-nums">
                {promotion.discountLabel}
              </span>
              <span className="text-xs text-[#434343] tabular-nums block">
                {promotion.maxCap} • {promotion.minSpend}
              </span>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="p-3.5 bg-[#FAF9F5] rounded-xl border border-[#E5E5E0] space-y-1.5">
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="font-semibold text-[#222222]">Tiến độ Ngân sách</span>
              <span className="font-bold text-[#222222] tabular-nums">{usagePct}%</span>
            </div>
            <div
              className="w-full h-2 bg-[#E5E5E0] rounded-full overflow-hidden"
              role="progressbar"
              aria-label="Tiến độ ngân sách khuyến mãi"
              aria-valuenow={usagePct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="bg-[#222222] h-full rounded-full transition-all duration-300"
                style={{ width: `${usagePct}%` }}
              ></div>
            </div>
            <span className="text-xs text-[#434343] block">
              {promotion.usageRule || '1 lần/tài khoản • Kiểm định thiết bị SHA-256'}
            </span>
          </div>

          {/* Protocol MKT-SEC-04 Telemetry Card */}
          <div className="p-4 bg-white border border-[#E5E5E0] rounded-xl space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#222222] uppercase tracking-wide">
              <span className="material-symbols-outlined text-[18px] text-[#E46E2E]" aria-hidden="true">
                security
              </span>
              <span>Giám Sát Gian Lận &amp; Ký Quỹ</span>
            </div>
            <div className="space-y-1.5 text-xs sm:text-sm text-[#434343]">
              <div className="flex items-center justify-between py-1 border-b border-[#E5E5E0]/60">
                <span>Chống trục lợi tài khoản ảo:</span>
                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" aria-hidden="true"></span>
                  Đang bảo vệ
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#E5E5E0]/60">
                <span>Đối tượng khách hàng:</span>
                <span className="font-semibold text-[#222222]">
                  {promotion.targetAudience || 'Tất cả khách hàng'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span>Thời hạn chiến dịch:</span>
                <span className="font-medium text-[#222222] tabular-nums">{promotion.dateRange}</span>
              </div>
            </div>
          </div>

          {/* Live Redemption Feed */}
          <div className="space-y-2">
            <span className="text-xs sm:text-sm font-bold text-[#222222] uppercase tracking-wide block">
              Nhật Ký Sử Dụng Gần Nhất
            </span>
            {redemptions.length === 0 ? (
              <div className="p-4 bg-[#FAF9F5] border border-[#E5E5E0] rounded-xl text-center text-xs text-[#525252]">
                Chưa ghi nhận lượt sử dụng nào cho chiến dịch khuyến mãi này.
              </div>
            ) : (
              <div className="space-y-1.5">
                {redemptions.map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg text-xs sm:text-sm flex items-center justify-between gap-2"
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="font-medium text-[#222222] truncate">{log.buyer}</span>
                      <span className="text-xs text-[#525252] tabular-nums truncate">
                        {log.orderId} • {log.deviceType}
                      </span>
                    </div>
                    <div className="text-right flex flex-col items-end shrink-0">
                      <span
                        className={`font-semibold tabular-nums ${
                          log.status === 'BLOCKED_FRAUD' ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {log.discountClaimed}
                      </span>
                      <span className="text-xs text-[#525252] tabular-nums">{log.time}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-[#E5E5E0] bg-[#FAF9F5] flex items-center justify-between gap-2 shrink-0">
          {!isExpired && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onTogglePause?.(promotion)}
              className="gap-1.5 text-[#222222]"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                {isPaused ? 'play_circle' : 'pause_circle'}
              </span>
              <span>{isPaused ? 'Tiếp tục chạy' : 'Tạm dừng'}</span>
            </Button>
          )}

          <Button
            type="button"
            variant="brand"
            size="sm"
            onClick={() => {
              onClose?.()
              onEditPromotion?.(promotion)
            }}
            className="gap-1.5 ml-auto"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              edit
            </span>
            <span>Chỉnh sửa Chiến dịch</span>
          </Button>
        </div>
      </div>
    </div>
  )
}
