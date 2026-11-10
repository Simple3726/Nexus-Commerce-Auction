export default function DisputeMetricsOverview({ metrics }) {
  if (!metrics) return null

  const { quickChips, overview } = metrics

  return (
    <div className="flex flex-col w-full mb-6">
      {/* Breadcrumb & Top Bar */}
      <div className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5 text-xs text-[#434343]">
            <span>Cổng Quản Trị</span>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span>Bảo Mật &amp; Tin Cậy</span>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span className="text-[#222222] font-semibold">Quản Lý Khiếu Nại Tranh Chấp</span>
          </div>

          <div className="flex items-baseline gap-3 mt-1">
            <h1 className="text-[#222222] font-semibold text-2xl tracking-tight">
              Quản Lý Khiếu Nại Tranh Chấp
            </h1>
            <span className="text-xs text-[#434343] hidden sm:inline">
              Mã phân hệ: DSP-SEC-2026
            </span>
          </div>

          <p className="text-sm text-[#434343]">
            Xử lý các tranh chấp giao dịch, mâu thuẫn giữa người mua và người bán, đánh giá uy tín và đưa ra phán quyết giải ngân / hoàn quỹ ký quỹ Escrow.
          </p>
        </div>

        {/* Quick Indicator Pills */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-2 bg-[#FFFFFF] px-3.5 py-2 rounded-lg shadow-sm border border-[#E5E5E0]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#E46E2E] animate-pulse"></span>
            <div className="flex flex-col">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#434343]">
                Khiếu nại đang mở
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
                Quỹ Escrow đang khóa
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
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1 */}
        <div className="bg-[#FFFFFF] p-5 rounded-lg border border-[#E5E5E0] shadow-sm flex flex-col justify-between hover:border-[#E46E2E] transition-all">
          <div className="flex items-center justify-between text-[#434343] mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Tổng số khiếu nại
            </span>
            <span className="material-symbols-outlined text-[20px] text-[#434343]">
              balance
            </span>
          </div>
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-2xl font-bold text-[#222222]">
              {overview.totalDisputes.count}{' '}
              <span className="text-sm font-normal text-[#434343]">vụ việc</span>
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A34A] bg-[#DCFCE7] px-2 py-0.5 rounded">
              <span className="material-symbols-outlined text-[12px]">trending_down</span>{' '}
              {overview.totalDisputes.badge}
            </span>
          </div>
          <div className="text-xs text-[#434343] flex items-center justify-between pt-2 border-t border-[#F4F4F0]">
            <span>Đang tồn đọng:</span>
            <span className="font-semibold text-[#222222]">
              {overview.totalDisputes.backlog}
            </span>
          </div>
        </div>

        {/* Card 2 */}
        <div className="bg-[#FFFFFF] p-5 rounded-lg border border-[#E5E5E0] shadow-sm flex flex-col justify-between hover:border-[#E46E2E] transition-all">
          <div className="flex items-center justify-between text-[#434343] mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Quỹ đang giữ trong Escrow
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
            <span>Giao dịch phong tỏa:</span>
            <span className="font-semibold text-[#222222]">
              {overview.escrowHold.lockedCount}
            </span>
          </div>
        </div>

        {/* Card 3 */}
        <div className="bg-[#FFFFFF] p-5 rounded-lg border border-[#E5E5E0] shadow-sm flex flex-col justify-between hover:border-[#E46E2E] transition-all">
          <div className="flex items-center justify-between text-[#434343] mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Thời gian xử lý trung bình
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
            <span>Mục tiêu cam kết:</span>
            <span className="font-semibold text-[#222222]">
              {overview.avgResolutionTime.target}
            </span>
          </div>
        </div>

        {/* Card 4 */}
        <div className="bg-[#FFFFFF] p-5 rounded-lg border border-[#E5E5E0] shadow-sm flex flex-col justify-between hover:border-[#E46E2E] transition-all">
          <div className="flex items-center justify-between text-[#434343] mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Cảnh báo đánh giá uy tín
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
            <span>Nguyên nhân chính:</span>
            <span className="font-semibold text-[#222222] truncate ml-1">
              {overview.reputationFlags.primaryCause}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
