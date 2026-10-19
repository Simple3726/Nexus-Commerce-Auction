export default function DisputeMetricsOverview({ metrics }) {
  if (!metrics) return null

  const { quickChips, overview } = metrics

  return (
    <div className="flex flex-col w-full mb-6">
      {/* Breadcrumb & Top Bar */}
      <div className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5 text-xs text-[#434343]">
            <span>Admin Portal</span>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span>Trust &amp; Safety</span>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span className="text-[#222222] font-semibold">Dispute Management</span>
          </div>

          <div className="flex items-baseline gap-3 mt-1">
            <h1 className="text-[#222222] font-semibold text-2xl tracking-tight">
              Dispute Management
            </h1>
            <span className="text-xs text-[#434343] hidden sm:inline">
              Portal Reference: DSP-SEC-2026
            </span>
          </div>

          <p className="text-sm text-[#434343]">
            Handle transactional disputes, buyer-seller conflicts, reputation rating flags, and resolution outcomes
          </p>
        </div>

        {/* Quick Indicator Pills */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-2 bg-[#FFFFFF] px-3.5 py-2 rounded-lg shadow-sm border border-[#E5E5E0]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#E46E2E] animate-pulse"></span>
            <div className="flex flex-col">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#434343]">
                Active Disputes
              </span>
              <span className="text-xs font-semibold text-[#222222]">
                {quickChips.activeDisputes}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-[#FFFFFF] px-3.5 py-2 rounded-lg shadow-sm border border-[#E5E5E0]">
            <span className="material-symbols-outlined text-[18px] text-[#222222]">
              lock_clock
            </span>
            <div className="flex flex-col">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#434343]">
                Escrow Locked
              </span>
              <span className="text-xs font-semibold text-[#222222]">
                {quickChips.escrowLocked}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 bg-[#FFFFFF] px-3.5 py-2 rounded-lg shadow-sm border border-[#E5E5E0]">
            <span className="material-symbols-outlined text-[18px] text-[#16A34A]">
              speed
            </span>
            <div className="flex flex-col">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#434343]">
                Avg Resolution SLA
              </span>
              <span className="text-xs font-semibold text-[#222222]">
                {quickChips.avgResolutionSla}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Metric Summary Cards (4 Column Grid) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1 */}
        <div className="bg-[#FFFFFF] p-5 rounded-lg border border-[#E5E5E0] shadow-sm flex flex-col justify-between hover:border-[#E46E2E] transition-all">
          <div className="flex items-center justify-between text-[#434343] mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Total Disputes Filed
            </span>
            <span className="material-symbols-outlined text-[20px] text-[#434343]">
              balance
            </span>
          </div>
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-2xl font-bold text-[#222222]">
              {overview.totalDisputes.count}{' '}
              <span className="text-sm font-normal text-[#434343]">Lifetime</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A34A] bg-[#DCFCE7] px-2 py-0.5 rounded">
              <span className="material-symbols-outlined text-[12px]">trending_down</span>{' '}
              {overview.totalDisputes.badge}
            </span>
          </div>
          <div className="text-xs text-[#434343] flex items-center justify-between pt-2 border-t border-[#F4F4F0]">
            <span>Current backlog:</span>
            <span className="font-semibold text-[#222222]">
              {overview.totalDisputes.backlog}
            </span>
          </div>
        </div>

        {/* Card 2 */}
        <div className="bg-[#FFFFFF] p-5 rounded-lg border border-[#E5E5E0] shadow-sm flex flex-col justify-between hover:border-[#E46E2E] transition-all">
          <div className="flex items-center justify-between text-[#434343] mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Funds in Escrow Hold
            </span>
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E]">
              verified_user
            </span>
          </div>
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-2xl font-bold text-[#222222]">
              {overview.escrowHold.amount}
            </span>
            <span className="text-[11px] font-medium text-[#434343] bg-[#F4F4F0] px-2 py-0.5 rounded">
              {overview.escrowHold.badge}
            </span>
          </div>
          <div className="text-xs text-[#434343] flex items-center justify-between pt-2 border-t border-[#F4F4F0]">
            <span>Isolated capital:</span>
            <span className="font-semibold text-[#222222]">
              {overview.escrowHold.lockedCount}
            </span>
          </div>
        </div>

        {/* Card 3 */}
        <div className="bg-[#FFFFFF] p-5 rounded-lg border border-[#E5E5E0] shadow-sm flex flex-col justify-between hover:border-[#E46E2E] transition-all">
          <div className="flex items-center justify-between text-[#434343] mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Average Resolution Time
            </span>
            <span className="material-symbols-outlined text-[20px] text-[#434343]">
              schedule
            </span>
          </div>
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-2xl font-bold text-[#222222]">
              {overview.avgResolutionTime.time}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A34A] bg-[#DCFCE7] px-2 py-0.5 rounded">
              {overview.avgResolutionTime.badge}
            </span>
          </div>
          <div className="text-xs text-[#434343] flex items-center justify-between pt-2 border-t border-[#F4F4F0]">
            <span>Internal target:</span>
            <span className="font-semibold text-[#222222]">
              {overview.avgResolutionTime.target}
            </span>
          </div>
        </div>

        {/* Card 4 */}
        <div className="bg-[#FFFFFF] p-5 rounded-lg border border-[#E5E5E0] shadow-sm flex flex-col justify-between hover:border-[#E46E2E] transition-all">
          <div className="flex items-center justify-between text-[#434343] mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Reputation Review Flags
            </span>
            <span className="material-symbols-outlined text-[20px] text-[#DC2626]">
              flag
            </span>
          </div>
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-2xl font-bold text-[#222222]">
              {overview.reputationFlags.count}
            </span>
            <span className="text-[11px] font-medium text-[#DC2626] bg-[#FEE2E2] px-2 py-0.5 rounded font-semibold">
              {overview.reputationFlags.badge}
            </span>
          </div>
          <div className="text-xs text-[#434343] flex items-center justify-between pt-2 border-t border-[#F4F4F0]">
            <span>Primary cause:</span>
            <span className="font-semibold text-[#222222] truncate ml-1">
              {overview.reputationFlags.primaryCause}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
