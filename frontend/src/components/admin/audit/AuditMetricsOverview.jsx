import { Badge, Card } from '../../ui'

export default function AuditMetricsOverview({ metrics }) {
  if (!metrics) return null

  const { overview } = metrics

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Page Header */}
      <Card className="p-5 border-[#E5E5E0] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#1b1c1a] shrink-0 shadow-2xs">
            <span aria-hidden="true" className="material-symbols-outlined text-[22px]">
              fact_check
            </span>
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#1b1c1a] tracking-tight leading-tight">
              Nhật Ký Kiểm Toán
            </h1>
            <p className="text-xs sm:text-sm text-[#434343] mt-0.5">
              Theo dõi lịch sử thao tác quản trị, biến động ví ký quỹ và các thay đổi phân quyền trên hệ thống.
            </p>
          </div>
        </div>
      </Card>

      {/* Summary Metric Cards Row (4 cards computed from real data) */}
      <section aria-label="Chỉ số tổng quan kiểm toán" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-4 border-[#E5E5E0] flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#434343] font-semibold">
              Tổng Bản Ghi Kiểm Toán
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#f4f4f0] flex items-center justify-center text-[#1b1c1a]">
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                receipt_long
              </span>
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-2xl font-bold tracking-tight text-[#1b1c1a] leading-none tabular-nums block">
              {overview.totalAuditTrails.count}
            </span>
            <p className="text-xs text-[#574239] pt-1 border-t border-[#f4f4f0]">
              {overview.totalAuditTrails.note}
            </p>
          </div>
        </Card>

        <Card className="p-4 border-[#E5E5E0] flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#434343] font-semibold">
              Tài Khoản &amp; Phân Quyền
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#f4f4f0] flex items-center justify-center text-[#1b1c1a]">
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                manage_accounts
              </span>
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-2xl font-bold tracking-tight text-[#1b1c1a] leading-none tabular-nums block">
              {overview.securityAuthAudits.count}
            </span>
            <p className="text-xs text-[#574239] pt-1 border-t border-[#f4f4f0]">
              {overview.securityAuthAudits.note}
            </p>
          </div>
        </Card>

        <Card className="p-4 border-[#E5E5E0] flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#434343] font-semibold">
              Tài Chính &amp; Ký Quỹ
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#f4f4f0] flex items-center justify-center text-[#1b1c1a]">
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                account_balance_wallet
              </span>
            </div>
          </div>
          <div className="space-y-1">
            <span className="text-2xl font-bold tracking-tight text-[#1b1c1a] leading-none tabular-nums block">
              {overview.financialSettlement.count}
            </span>
            <p className="text-xs text-[#574239] pt-1 border-t border-[#f4f4f0]">
              {overview.financialSettlement.note}
            </p>
          </div>
        </Card>

        <Card className="p-4 border-[#E5E5E0] flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[#434343] font-semibold">
              Toàn Vẹn Mã Băm
            </span>
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                overview.integrityTamper.isWarning
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                {overview.integrityTamper.isWarning ? 'warning' : 'verified'}
              </span>
            </div>
          </div>
          <div className="space-y-1">
            <div className="flex items-baseline gap-2">
              <span
                className={`text-2xl font-bold tracking-tight leading-none tabular-nums ${
                  overview.integrityTamper.isWarning ? 'text-amber-700' : 'text-emerald-800'
                }`}
              >
                {overview.integrityTamper.count}
              </span>
              {overview.integrityTamper.badge && (
                <Badge
                  variant={overview.integrityTamper.isWarning ? 'warning' : 'success'}
                  className="text-[11px] px-2 py-0.5 rounded"
                >
                  {overview.integrityTamper.badge}
                </Badge>
              )}
            </div>
            <p className="text-xs text-[#574239] pt-1 border-t border-[#f4f4f0]">
              {overview.integrityTamper.note}
            </p>
          </div>
        </Card>
      </section>
    </div>
  )
}
