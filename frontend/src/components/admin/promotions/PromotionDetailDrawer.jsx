import { formatVND } from '../../../utils/currency'

export default function PromotionDetailDrawer({
  isOpen,
  onClose,
  promotion,
  onEditPromotion,
  onTogglePause,
  onCopyPromoCode,
}) {
  if (!isOpen || !promotion) return null

  const isPaused = promotion.status === 'PAUSED'
  const isExpired = promotion.status === 'EXPIRED'
  const scope = (promotion.scope || '').toUpperCase()

  const mockRedemptions = [
    {
      id: 'RED-9901',
      buyer: 'vintage_collector_99',
      orderId: '#ORD-7712',
      discountClaimed: promotion.discountLabel || '$20.00',
      deviceType: 'MacBook Pro • macOS 15.1',
      time: '12m ago',
      status: 'VERIFIED',
    },
    {
      id: 'RED-9902',
      buyer: 'tokyo_curator_88',
      orderId: '#ORD-7709',
      discountClaimed: promotion.discountLabel || '$18.50',
      deviceType: 'iPhone 16 Pro • iOS 18.2',
      time: '45m ago',
      status: 'VERIFIED',
    },
    {
      id: 'RED-9903',
      buyer: 'geneva_horology',
      orderId: '#ORD-7685',
      discountClaimed: promotion.discountLabel || '$20.00',
      deviceType: 'Windows 11 • Edge 130',
      time: '2h ago',
      status: 'VERIFIED',
    },
    {
      id: 'RED-9904',
      buyer: 'shadow_proxy_bot',
      orderId: '#ORD-BLOCKED',
      discountClaimed: '$0.00',
      deviceType: 'Tor Exit Node • 185.220.x',
      time: '3h ago',
      status: 'BLOCKED_FRAUD',
    },
  ]

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black/40 backdrop-blur-xs flex justify-end">
      <div className="w-full sm:max-w-md bg-white h-full shadow-2xl flex flex-col border-l border-[#E5E5E0] animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5] shrink-0">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E]">
              confirmation_number
            </span>
            <h2 className="text-sm sm:text-base font-bold text-[#222222]">
              Chi Tiết Chiến Dịch Khuyến Mãi
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Campaign Header Card */}
          <div className="p-4 rounded-xl bg-[#FAF9F5] border border-[#E5E5E0] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#434343]">
                {promotion.scopeBadge || promotion.scope}
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                {promotion.status}
              </span>
            </div>
            <h3 className="text-base font-bold text-[#222222]">{promotion.name}</h3>
            <p className="text-xs text-[#434343]">{promotion.description}</p>
            <div className="pt-2 flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-white border border-[#E5E5E0] text-[#222222] tracking-wider select-all">
                {promotion.code}
              </span>
              <button
                type="button"
                onClick={() => onCopyPromoCode(promotion.code)}
                className="px-2.5 py-1 text-xs font-semibold bg-white border border-[#E5E5E0] rounded text-[#222222] hover:bg-gray-100 transition-colors flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]">content_copy</span>
                <span>Sao chép mã</span>
              </button>
            </div>
          </div>

          {/* Scope Specific Details (Shipping or Category) */}
          {scope === 'SHIPPING' && (
            <div className="p-4 bg-cyan-50/70 border border-cyan-200 rounded-xl space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-cyan-950 uppercase tracking-wide">
                <span className="material-symbols-outlined text-[16px] text-cyan-700">local_shipping</span>
                <span>Chính sách Vận chuyển (Shipping Scope)</span>
              </div>
              <div className="space-y-1 text-cyan-900">
                <div className="flex justify-between py-1 border-b border-cyan-200/60">
                  <span className="text-muted">Kiểu miễn phí:</span>
                  <span className="font-semibold">{promotion.discountLabel}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-cyan-200/60">
                  <span className="text-muted">Đơn vị vận chuyển:</span>
                  <span className="font-semibold">{promotion.shippingOptions?.carrier || 'Tất cả phương thức'}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-muted">Giảm tối đa phí ship:</span>
                  <span className="font-semibold">{formatVND(promotion.shippingOptions?.maxShippingDiscount || 30000)}</span>
                </div>
              </div>
            </div>
          )}

          {scope === 'CATEGORY' && (
            <div className="p-4 bg-purple-50/70 border border-purple-200 rounded-xl space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-purple-950 uppercase tracking-wide">
                <span className="material-symbols-outlined text-[16px] text-purple-700">category</span>
                <span>Danh mục Áp dụng (Category Scope)</span>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(promotion.categoryTargets?.categoryNames?.length
                  ? promotion.categoryTargets.categoryNames
                  : promotion.categories || ['All Global Categories']
                ).map((catName, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-900 font-medium text-[11px] border border-purple-200"
                  >
                    {catName}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Performance Velocity Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-white border border-[#E5E5E0] rounded-xl shadow-2xs">
              <span className="text-[11px] text-[#434343] block">Lượt Đã Đổi</span>
              <span className="text-lg font-bold text-[#222222] mt-0.5 block">
                {(promotion.used || 0).toLocaleString()}
              </span>
              <span className="text-[10px] text-emerald-700 font-medium">
                trên {(promotion.limit || 1000).toLocaleString()} giới hạn
              </span>
            </div>

            <div className="p-3 bg-white border border-[#E5E5E0] rounded-xl shadow-2xs">
              <span className="text-[11px] text-[#434343] block">Mức Giảm Giá</span>
              <span className="text-lg font-bold text-[#222222] mt-0.5 block">
                {promotion.discountLabel}
              </span>
              <span className="text-[10px] text-[#434343]">
                {promotion.maxCap} • {promotion.minSpend}
              </span>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="p-3.5 bg-[#FAF9F5] rounded-xl border border-[#E5E5E0] space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#222222]">Tiến độ Ngân sách</span>
              <span className="font-bold text-[#222222]">{promotion.usagePct || 0}%</span>
            </div>
            <div className="w-full h-2 bg-[#E5E5E0] rounded-full overflow-hidden">
              <div
                className="bg-[#222222] h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.min(promotion.usagePct || 0, 100)}%` }}
              ></div>
            </div>
            <span className="text-[11px] text-[#434343] block">
              {promotion.usageRule || '1 lần/tài khoản • Kiểm định thiết bị SHA-256'}
            </span>
          </div>

          {/* Protocol MKT-SEC-04 Telemetry Card */}
          <div className="p-4 bg-white border border-[#E5E5E0] rounded-xl space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#222222] uppercase tracking-wide">
              <span className="material-symbols-outlined text-[17px] text-[#E46E2E]">
                security
              </span>
              <span>Giám Sát Gian Lận &amp; Escrow</span>
            </div>
            <div className="space-y-1.5 text-xs text-[#434343]">
              <div className="flex items-center justify-between py-1 border-b border-[#E5E5E0]/60">
                <span>Chống Sybil Attack:</span>
                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                  Active Shield
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#E5E5E0]/60">
                <span>Đối tượng khách hàng:</span>
                <span className="font-semibold text-[#222222]">{promotion.targetAudience}</span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span>Thời hạn chiến dịch:</span>
                <span className="font-medium text-[#222222]">{promotion.dateRange}</span>
              </div>
            </div>
          </div>

          {/* Live Redemption Feed */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-[#222222] uppercase tracking-wide block">
              Nhật Ký Sử Dụng Gần Nhất
            </span>
            <div className="space-y-1.5">
              {mockRedemptions.map((log) => (
                <div
                  key={log.id}
                  className="p-2.5 bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg text-xs flex items-center justify-between"
                >
                  <div className="flex flex-col">
                    <span className="font-medium text-[#222222]">{log.buyer}</span>
                    <span className="text-[10px] text-[#7e7576]">
                      {log.orderId} • {log.deviceType}
                    </span>
                  </div>
                  <div className="text-right flex flex-col items-end">
                    <span
                      className={`font-semibold ${
                        log.status === 'BLOCKED_FRAUD' ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {log.discountClaimed}
                    </span>
                    <span className="text-[10px] text-[#7e7576]">{log.time}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-[#E5E5E0] bg-[#FAF9F5] flex items-center justify-between shrink-0">
          {!isExpired && (
            <button
              type="button"
              onClick={() => onTogglePause(promotion)}
              className="px-3 py-2 rounded-lg text-xs font-medium border border-[#E5E5E0] bg-white hover:bg-gray-100 transition-colors flex items-center gap-1.5 cursor-pointer text-[#222222]"
            >
              <span className="material-symbols-outlined text-[16px]">
                {isPaused ? 'play_circle' : 'pause_circle'}
              </span>
              <span>{isPaused ? 'Tiếp tục chạy' : 'Tạm dừng'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onClose()
              onEditPromotion(promotion)
            }}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#E46E2E] hover:bg-[#d05c1e] text-white transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs ml-auto"
          >
            <span className="material-symbols-outlined text-[16px]">edit</span>
            <span>Chỉnh sửa Chiến dịch</span>
          </button>
        </div>
      </div>
    </div>
  )
}
