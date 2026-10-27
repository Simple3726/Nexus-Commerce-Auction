export default function AuditMetricsOverview({ metrics }) {
  if (!metrics) return null

  const { consensus, overview } = metrics

  return (
    <div className="flex flex-col gap-5 w-full">
      {/* 1. Breadcrumbs & Top Quick Meta */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <nav className="flex items-center gap-1.5 text-[#5f5e5e]">
          <span className="flex items-center gap-1 text-[#474746]">
            <span className="material-symbols-outlined text-[16px]">domain</span>
            <span>Admin Portal</span>
          </span>
          <span className="text-[#cfc4c5]">/</span>
          <span className="text-[#5f5e5e]">Compliance &amp; Security</span>
          <span className="text-[#cfc4c5]">/</span>
          <span className="text-[#1b1c1a] font-semibold">Audit Logs</span>
        </nav>

        <div className="flex items-center gap-2 text-[#5f5e5e] font-mono text-[11px]">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#e9e8e4] text-[#1b1c1a] font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse"></span>
            LEDGER CONSENSUS: {consensus.status}
          </span>
          <span className="text-[#cfc4c5]">•</span>
          <span className="font-semibold text-[#1b1c1a]">BLOCK {consensus.blockNumber}</span>
        </div>
      </div>

      {/* 2. Page Header Section */}
      <header className="bg-white rounded-xl p-5 sm:p-6 shadow-xs border border-[#efeeea] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FAF9F5] border border-[#efeeea] flex items-center justify-center text-black shrink-0 shadow-2xs">
              <span className="material-symbols-outlined text-[22px]">verified_user</span>
            </div>
            <div>
              <h1 className="text-2xl font-bold text-[#1b1c1a] tracking-tight leading-tight">
                Audit Logs
              </h1>
              <p className="text-xs sm:text-sm text-[#5f5e5e] mt-0.5">
                Monitor immutable audit trails for critical platform activities including logins, order processing, payments, and auction results.
              </p>
            </div>
          </div>
        </div>

        {/* Compliance Badges */}
        <div className="flex flex-wrap items-center gap-2 pt-1 xl:pt-0 shrink-0">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f4f4f0] border border-[#e3e2df] text-[#1b1c1a] text-xs font-medium">
            <span className="material-symbols-outlined text-[16px] text-[#5f5e5e]">
              history_toggle_off
            </span>
            <span>7 Years Compliant (WORM)</span>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
            <span className="material-symbols-outlined text-[16px] text-emerald-700">
              shield_lock
            </span>
            <span>SHA-256 Merkle Chain Verified</span>
          </div>

          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f4f4f0] border border-[#e3e2df] text-[#1b1c1a] text-xs font-medium">
            <span className="material-symbols-outlined text-[16px] text-[#5f5e5e]">
              verified
            </span>
            <span>SOC2 Type II • ISO 27001</span>
          </div>
        </div>
      </header>

      {/* 3. Summary Metric Cards Row (4 cards) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1 */}
        <div className="bg-white rounded-xl p-4 sm:p-5 shadow-xs border border-[#efeeea] flex flex-col justify-between gap-3 hover:border-black transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#5f5e5e] font-semibold">
              Total Audit Trails
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#f4f4f0] flex items-center justify-center text-[#1b1c1a]">
              <span className="material-symbols-outlined text-[18px]">receipt_long</span>
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex items-baseline gap-2">
              <span className="text-[26px] font-bold tracking-tight text-[#1b1c1a] leading-none">
                {overview.totalAuditTrails.count}
              </span>
              <span className="inline-flex items-center text-xs font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                {overview.totalAuditTrails.delta}
              </span>
            </div>
            <p className="text-xs text-[#5f5e5e] flex items-center gap-1 pt-1 border-t border-[#f4f4f0]">
              <span className="material-symbols-outlined text-[14px] text-emerald-600">
                lock
              </span>
              {overview.totalAuditTrails.note}
            </p>
          </div>
        </div>

        {/* Card 2 */}
        <div className="bg-white rounded-xl p-4 sm:p-5 shadow-xs border border-[#efeeea] flex flex-col justify-between gap-3 hover:border-black transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#5f5e5e] font-semibold">
              Security &amp; Auth Audits
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#f4f4f0] flex items-center justify-center text-[#1b1c1a]">
              <span className="material-symbols-outlined text-[18px]">passkey</span>
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex items-baseline gap-2">
              <span className="text-[26px] font-bold tracking-tight text-[#1b1c1a] leading-none">
                {overview.securityAuthAudits.count}
              </span>
              <span className="text-xs text-[#5f5e5e]">
                {overview.securityAuthAudits.delta}
              </span>
            </div>
            <p className="text-xs text-[#5f5e5e] flex items-center gap-1 pt-1 border-t border-[#f4f4f0]">
              <span className="material-symbols-outlined text-[14px] text-emerald-600">
                fingerprint
              </span>
              {overview.securityAuthAudits.note}
            </p>
          </div>
        </div>

        {/* Card 3 */}
        <div className="bg-white rounded-xl p-4 sm:p-5 shadow-xs border border-[#efeeea] flex flex-col justify-between gap-3 hover:border-black transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#5f5e5e] font-semibold">
              Financial &amp; Settlement
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#f4f4f0] flex items-center justify-center text-[#1b1c1a]">
              <span className="material-symbols-outlined text-[18px]">account_balance</span>
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex items-baseline gap-2">
              <span className="text-[26px] font-bold tracking-tight text-[#1b1c1a] leading-none">
                {overview.financialSettlement.count}
              </span>
              <span className="inline-flex items-center text-xs font-semibold text-[#1b1c1a] bg-[#efeeea] px-1.5 py-0.5 rounded">
                {overview.financialSettlement.badge}
              </span>
            </div>
            <p className="text-xs text-[#5f5e5e] flex items-center gap-1 pt-1 border-t border-[#f4f4f0]">
              <span className="material-symbols-outlined text-[14px] text-[#1b1c1a]">
                payments
              </span>
              {overview.financialSettlement.note}
            </p>
          </div>
        </div>

        {/* Card 4 */}
        <div className="bg-white rounded-xl p-4 sm:p-5 shadow-xs border border-[#efeeea] flex flex-col justify-between gap-3 hover:border-emerald-600 transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#5f5e5e] font-semibold">
              Integrity &amp; Tamper Detection
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <span className="material-symbols-outlined text-[18px]">tap_and_play</span>
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex items-baseline gap-2">
              <span className="text-[26px] font-bold tracking-tight text-emerald-800 leading-none">
                {overview.integrityTamper.count}
              </span>
              <span className="text-xs text-emerald-700 font-semibold bg-emerald-100/70 px-1.5 py-0.5 rounded">
                {overview.integrityTamper.badge}
              </span>
            </div>
            <p className="text-xs text-[#5f5e5e] flex items-center gap-1 pt-1 border-t border-[#f4f4f0]">
              <span className="material-symbols-outlined text-[14px] text-emerald-600">
                check_circle
              </span>
              {overview.integrityTamper.note}
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
