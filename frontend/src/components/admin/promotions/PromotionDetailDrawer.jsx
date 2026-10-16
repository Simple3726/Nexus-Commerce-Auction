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

  const mockRedemptions = [
    {
      id: 'RED-9901',
      buyer: 'vintage_collector_99',
      orderId: '#ORD-7712',
      discountClaimed: '$20.00',
      deviceType: 'MacBook Pro • macOS 15.1',
      time: '12m ago',
      status: 'VERIFIED',
    },
    {
      id: 'RED-9902',
      buyer: 'tokyo_curator_88',
      orderId: '#ORD-7709',
      discountClaimed: '$18.50',
      deviceType: 'iPhone 16 Pro • iOS 18.2',
      time: '45m ago',
      status: 'VERIFIED',
    },
    {
      id: 'RED-9903',
      buyer: 'geneva_horology',
      orderId: '#ORD-7685',
      discountClaimed: '$20.00',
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
              Campaign Telemetry &amp; Dossier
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
                {promotion.scopeBadge}
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                {promotion.status}
              </span>
            </div>
            <h3 className="text-base font-bold text-[#222222]">{promotion.name}</h3>
            <p className="text-xs text-[#434343]">{promotion.description}</p>
            <div className="pt-2 flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-1 rounded bg-white border border-[#E5E5E0] text-[#222222]">
                {promotion.code}
              </span>
              <button
                type="button"
                onClick={() => onCopyPromoCode(promotion.code)}
                className="px-2.5 py-1 text-xs font-semibold bg-white border border-[#E5E5E0] rounded text-[#222222] hover:bg-gray-100 transition-colors flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[14px]">content_copy</span>
                <span>Copy Code</span>
              </button>
            </div>
          </div>

          {/* Performance Velocity Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-white border border-[#E5E5E0] rounded-xl shadow-2xs">
              <span className="text-[11px] text-[#434343] block">Discounts Redeemed</span>
              <span className="text-lg font-bold text-[#222222] mt-0.5 block">
                {promotion.used.toLocaleString()}
              </span>
              <span className="text-[10px] text-emerald-700 font-medium">
                of {promotion.limit.toLocaleString()} max cap
              </span>
            </div>

            <div className="p-3 bg-white border border-[#E5E5E0] rounded-xl shadow-2xs">
              <span className="text-[11px] text-[#434343] block">Discount Value</span>
              <span className="text-lg font-bold text-[#222222] mt-0.5 block">
                {promotion.discountLabel}
              </span>
              <span className="text-[10px] text-[#434343]">{promotion.maxCap}</span>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="p-3.5 bg-[#FAF9F5] rounded-xl border border-[#E5E5E0] space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#222222]">Budget Consumption</span>
              <span className="font-bold text-[#222222]">{promotion.usagePct}%</span>
            </div>
            <div className="w-full h-2 bg-[#E5E5E0] rounded-full overflow-hidden">
              <div
                className="bg-[#222222] h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.min(promotion.usagePct, 100)}%` }}
              ></div>
            </div>
            <span className="text-[11px] text-[#434343] block">{promotion.usageRule}</span>
          </div>

          {/* Protocol MKT-SEC-04 Telemetry Card */}
          <div className="p-4 bg-white border border-[#E5E5E0] rounded-xl space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#222222] uppercase tracking-wide">
              <span className="material-symbols-outlined text-[17px] text-[#E46E2E]">
                security
              </span>
              <span>Abuse Protection Telemetry</span>
            </div>
            <div className="space-y-1.5 text-xs text-[#434343]">
              <div className="flex items-center justify-between py-1 border-b border-[#E5E5E0]/60">
                <span>Sybil Attack Detection:</span>
                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                  Active Shield
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#E5E5E0]/60">
                <span>Device Fingerprint Cache:</span>
                <span className="font-mono text-[#222222] font-medium">Unique SHA-256</span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span>Velocity Throttling Limit:</span>
                <span className="font-semibold text-[#222222]">10 req / 60s per IP</span>
              </div>
            </div>
          </div>

          {/* Live Redemption Feed */}
          <div className="space-y-2">
            <span className="text-xs font-bold text-[#222222] uppercase tracking-wide block">
              Recent Redemptions Audit Log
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
        <div className="p-4 border-t border-[#E5E5E0] bg-[#FAF9F5] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose()
              onEditPromotion(promotion)
            }}
            className="px-4 py-2 bg-white border border-[#E5E5E0] hover:bg-gray-100 rounded-lg text-xs font-semibold text-[#222222] transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <span className="material-symbols-outlined text-[16px]">edit</span>
            <span>Edit Campaign</span>
          </button>

          {!isExpired && (
            <button
              type="button"
              onClick={() => {
                onTogglePause(promotion)
              }}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                isPaused
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                {isPaused ? 'play_circle' : 'pause_circle'}
              </span>
              <span>{isPaused ? 'Resume Promotion' : 'Pause Promotion'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
