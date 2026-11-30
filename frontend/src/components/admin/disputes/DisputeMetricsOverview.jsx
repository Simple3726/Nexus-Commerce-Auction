export default function DisputeMetricsOverview({ metrics }) {
  if (!metrics) return null

  const { quickChips, overview } = metrics

  return (
    <div className="flex flex-col w-full">
      {/* Top Bar */}
      <div className="pb-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-baseline gap-3">
            <h1 className="text-[#222222] font-bold text-2xl tracking-tight">
              Quản Lý Khiếu Nại Tranh Chấp
            </h1>
            <span className="text-xs text-[#555555] hidden sm:inline whitespace-nowrap">
              Mã phân hệ: DSP-SEC-2026
            </span>
          </div>

          <p className="text-sm text-[#434343]">
            Xử lý các tranh chấp giao dịch, mâu thuẫn giữa người mua và người bán, đánh giá uy tín và đưa ra phán quyết giải ngân / hoàn quỹ ký quỹ Escrow.
          </p>
        </div>

        {/* Quick Indicator Pills */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2 bg-[#FFFFFF] px-3 py-2 rounded-xl shadow-xs border border-[#E5E5E0] whitespace-nowrap">
            <span className="w-2.5 h-2.5 rounded-full bg-[#E46E2E] animate-pulse shrink-0" />
            <div className="flex flex-col">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#555555]">
                Khiếu nại đang mở
              </span>
              <span className="text-xs font-semibold text-[#222222] tabular-nums">
                {quickChips.activeDisputes}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-[#FFFFFF] px-3 py-2 rounded-xl shadow-xs border border-[#E5E5E0] whitespace-nowrap">
            <span className="material-symbols-outlined text-[18px] text-[#222222] shrink-0" aria-hidden="true">
              lock_clock
            </span>
            <div className="flex flex-col">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#555555]">
                Quỹ Escrow đang khóa
              </span>
              <span className="text-xs font-semibold text-[#222222] tabular-nums">
                {quickChips.escrowLocked}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-[#FFFFFF] px-3 py-2 rounded-xl shadow-xs border border-[#E5E5E0] whitespace-nowrap">
            <span className="material-symbols-outlined text-[18px] text-[#16A34A] shrink-0" aria-hidden="true">
              speed
            </span>
            <div className="flex flex-col">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#555555]">
                SLA xử lý trung bình
              </span>
              <span className="text-xs font-semibold text-[#222222]">
                {quickChips.avgResolutionSla}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Metric Summary Cards (4 Column Grid) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1 */}
        <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#E5E5E0] shadow-xs flex flex-col justify-between gap-3 hover:border-[#E46E2E] transition-all">
          <div className="flex items-center justify-between gap-2 text-[#434343]">
            <span className="text-[11px] font-semibold uppercase tracking-wider truncate">
              Tổng số khiếu nại
            </span>
            <span className="material-symbols-outlined text-[20px] text-[#434343] shrink-0" aria-hidden="true">
              balance
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-[#222222] tabular-nums whitespace-nowrap">
              {overview.totalDisputes.count}{' '}
              <span className="text-sm font-normal text-[#434343]">vụ việc</span>
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-[11px] font-semibold text-[#16A34A] bg-[#DCFCE7] px-2.5 py-0.5 rounded-full">
              <span className="material-symbols-outlined text-[12px]" aria-hidden="true">trending_down</span>
              {overview.totalDisputes.badge}
            </span>
          </div>
          <div className="text-xs text-[#555555] flex items-center justify-between gap-2 pt-2.5 border-t border-[#F4F4F0]">
            <span className="whitespace-nowrap">Đang tồn đọng:</span>
            <span className="font-semibold text-[#222222] whitespace-nowrap truncate">
              {overview.totalDisputes.backlog}
            </span>
          </div>
        </div>

        {/* Card 2 */}
        <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#E5E5E0] shadow-xs flex flex-col justify-between gap-3 hover:border-[#E46E2E] transition-all">
          <div className="flex items-center justify-between gap-2 text-[#434343]">
            <span className="text-[11px] font-semibold uppercase tracking-wider truncate">
              Quỹ đang giữ trong Escrow
            </span>
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E] shrink-0" aria-hidden="true">
              verified_user
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-[#222222] tabular-nums whitespace-nowrap">
              {overview.escrowHold.amount}
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-[11px] font-semibold text-[#434343] bg-[#F4F4F0] px-2.5 py-0.5 rounded-full">
              {overview.escrowHold.badge}
            </span>
          </div>
          <div className="text-xs text-[#555555] flex items-center justify-between gap-2 pt-2.5 border-t border-[#F4F4F0]">
            <span className="whitespace-nowrap">Giao dịch phong tỏa:</span>
            <span className="font-semibold text-[#222222] whitespace-nowrap truncate">
              {overview.escrowHold.lockedCount}
            </span>
          </div>
        </div>

        {/* Card 3 */}
        <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#E5E5E0] shadow-xs flex flex-col justify-between gap-3 hover:border-[#E46E2E] transition-all">
          <div className="flex items-center justify-between gap-2 text-[#434343]">
            <span className="text-[11px] font-semibold uppercase tracking-wider truncate">
              Thời gian xử lý trung bình
            </span>
            <span className="material-symbols-outlined text-[20px] text-[#434343] shrink-0" aria-hidden="true">
              schedule
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-[#222222] tabular-nums whitespace-nowrap">
              {overview.avgResolutionTime.time}
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-[11px] font-semibold text-[#16A34A] bg-[#DCFCE7] px-2.5 py-0.5 rounded-full">
              {overview.avgResolutionTime.badge}
            </span>
          </div>
          <div className="text-xs text-[#555555] flex items-center justify-between gap-2 pt-2.5 border-t border-[#F4F4F0]">
            <span className="whitespace-nowrap">Mục tiêu cam kết:</span>
            <span className="font-semibold text-[#222222] whitespace-nowrap truncate">
              {overview.avgResolutionTime.target}
            </span>
          </div>
        </div>

        {/* Card 4 */}
        <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#E5E5E0] shadow-xs flex flex-col justify-between gap-3 hover:border-[#E46E2E] transition-all">
          <div className="flex items-center justify-between gap-2 text-[#434343]">
            <span className="text-[11px] font-semibold uppercase tracking-wider truncate">
              Cảnh báo đánh giá uy tín
            </span>
            <span className="material-symbols-outlined text-[20px] text-[#DC2626] shrink-0" aria-hidden="true">
              flag
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-[#222222] tabular-nums whitespace-nowrap">
              {overview.reputationFlags.count}
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 text-[11px] font-semibold text-[#DC2626] bg-[#FEE2E2] px-2.5 py-0.5 rounded-full">
              {overview.reputationFlags.badge}
            </span>
          </div>
          <div className="text-xs text-[#555555] flex items-center justify-between gap-2 pt-2.5 border-t border-[#F4F4F0]">
            <span className="whitespace-nowrap">Nguyên nhân chính:</span>
            <span className="font-semibold text-[#222222] whitespace-nowrap truncate">
              {overview.reputationFlags.primaryCause}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
