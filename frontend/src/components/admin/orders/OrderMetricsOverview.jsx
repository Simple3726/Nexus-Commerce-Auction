export default function OrderMetricsOverview({ metrics, onExportCsv, onRefresh }) {
  if (!metrics) return null

  return (
    <div className="flex flex-col w-full mb-6">
      {/* Top Header & Breadcrumb */}
      <div className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5 text-xs text-[#574239]">
            <span>Admin Portal</span>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span>Commerce Engine</span>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span className="text-[#1b1c1a] font-semibold">Orders &amp; Escrow Settlements</span>
          </div>

          <div className="flex items-baseline gap-3 mt-1">
            <h1 className="text-[#1b1c1a] font-bold text-2xl tracking-tight">
              Order Management
            </h1>
            <span className="text-xs text-[#574239] hidden sm:inline font-mono">
              ORD-ENGINE-2026
            </span>
          </div>

          <p className="text-sm text-[#574239]">
            Monitor marketplace retail transactions, auction settlements, bonded escrow smart contracts, and carrier fulfillment.
          </p>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#574239] bg-white border border-[#e3e2df] rounded-xl hover:bg-[#faf9f5] hover:text-[#1b1c1a] transition-colors shadow-xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">sync</span>
            <span>Refresh Telemetry</span>
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#000000] hover:bg-[#1b1c1a] rounded-xl transition-all shadow-sm hover:shadow cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>Export Orders CSV</span>
          </button>
        </div>
      </div>

      {/* 4 Primary KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-2">
        {/* Total Orders */}
        <div className="bg-white p-5 rounded-2xl border border-[#efeeea] shadow-xs flex flex-col justify-between hover:border-[#dec0b4] transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#574239]">
              Total Orders
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#FAF9F5] flex items-center justify-center text-[#1b1c1a]">
              <span className="material-symbols-outlined text-[18px]">receipt_long</span>
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight text-[#1b1c1a]">
                {metrics.totalOrders.count}
              </span>
              <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                {metrics.totalOrders.growth}
              </span>
            </div>
            <p className="text-xs text-[#574239] mt-1">
              {metrics.totalOrders.subText}
            </p>
          </div>
        </div>

        {/* Gross Merchandise Value */}
        <div className="bg-white p-5 rounded-2xl border border-[#efeeea] shadow-xs flex flex-col justify-between hover:border-[#dec0b4] transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#574239]">
              Gross Platform GMV
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#FAF9F5] flex items-center justify-center text-[#E46E2E]">
              <span className="material-symbols-outlined text-[18px]">payments</span>
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight text-[#1b1c1a]">
                {metrics.totalGmv.value}
              </span>
              <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                {metrics.totalGmv.growth}
              </span>
            </div>
            <p className="text-xs text-[#574239] mt-1">
              {metrics.totalGmv.subText}
            </p>
          </div>
        </div>

        {/* Escrow Secured Volume */}
        <div className="bg-white p-5 rounded-2xl border border-[#efeeea] shadow-xs flex flex-col justify-between hover:border-[#dec0b4] transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#574239]">
              Escrow Secured
            </span>
            <span className="text-[11px] font-semibold text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-full">
              {metrics.escrowSecured.badge}
            </span>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight text-[#1b1c1a]">
                {metrics.escrowSecured.value}
              </span>
            </div>
            <p className="text-xs text-[#574239] mt-1 flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px] text-purple-600">lock</span>
              <span>{metrics.escrowSecured.lockedCount}</span>
            </p>
          </div>
        </div>

        {/* Pending Settlement SLA */}
        <div className="bg-white p-5 rounded-2xl border border-[#efeeea] shadow-xs flex flex-col justify-between hover:border-[#dec0b4] transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#574239]">
              In-Transit &amp; Fulfillment
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center text-amber-700">
              <span className="material-symbols-outlined text-[18px]">local_shipping</span>
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight text-[#1b1c1a]">
                {metrics.pendingSettlement.count}
              </span>
              <span className="text-[11px] font-semibold text-amber-700 bg-amber-100/60 px-1.5 py-0.5 rounded">
                {metrics.pendingSettlement.slaWarning}
              </span>
            </div>
            <p className="text-xs text-[#574239] mt-1">
              {metrics.pendingSettlement.subText}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
