import { Button, Card, Skeleton } from '../../ui'

export default function OrderMetricsOverview({ metrics, isLoading = false, onExportCsv, onRefresh }) {
  if (!metrics) return null

  return (
    <section aria-label="Tổng quan chỉ số đơn hàng" className="flex flex-col w-full mb-6">
      {/* Top Header */}
      <div className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline gap-3 mt-1">
            <h1 className="text-[#1b1c1a] font-bold text-2xl tracking-tight">
              Quản lý đơn hàng
            </h1>
          </div>

          <p className="text-sm text-[#574239]">
            Theo dõi giao dịch mua trực tiếp, đơn đấu giá, ký quỹ Escrow và vận chuyển GHN.
          </p>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            className="gap-2 border-[#e3e2df] bg-white text-[#574239] hover:bg-[#faf9f5] hover:text-[#1b1c1a]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">sync</span>
            <span>Làm mới dữ liệu</span>
          </Button>

          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={onExportCsv}
            className="gap-2 bg-[#000000] text-white hover:bg-[#1b1c1a]"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
            <span>Xuất CSV đơn hàng</span>
          </Button>
        </div>
      </div>

      {/* 4 Primary KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-2">
        {isLoading ? (
          [...Array(4)].map((_, idx) => (
            <Card
              key={idx}
              className="bg-white p-5 rounded-2xl border-[#efeeea] shadow-xs flex flex-col justify-between min-h-[132px]"
              aria-busy="true"
            >
              <div className="flex items-center justify-between">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="w-8 h-8 rounded-lg" />
              </div>
              <div className="mt-4 space-y-2">
                <Skeleton className="h-7 w-32" />
                <Skeleton className="h-3.5 w-36" />
              </div>
            </Card>
          ))
        ) : (
          <>
        {/* Total Orders */}
        <Card className="bg-white p-5 rounded-2xl border-[#efeeea] shadow-xs flex flex-col justify-between min-h-[132px] hover:border-[#dec0b4] transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#574239]">
              Tổng đơn hàng
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#FAF9F5] flex items-center justify-center text-[#1b1c1a]" aria-hidden="true">
              <span className="material-symbols-outlined text-[18px]">receipt_long</span>
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight text-[#1b1c1a] tabular-nums">
                {metrics.totalOrders.count}
              </span>
            </div>
            <p className="text-xs text-[#574239] mt-1">
              {metrics.totalOrders.subText}
            </p>
          </div>
        </Card>

        {/* Gross Merchandise Value */}
        <Card className="bg-white p-5 rounded-2xl border-[#efeeea] shadow-xs flex flex-col justify-between min-h-[132px] hover:border-[#dec0b4] transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#574239]">
              Tổng giá trị giao dịch
            </span>
            <div className="w-8 h-8 rounded-lg bg-[#FAF9F5] flex items-center justify-center text-[#E46E2E]" aria-hidden="true">
              <span className="material-symbols-outlined text-[18px]">payments</span>
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight text-[#1b1c1a] tabular-nums">
                {metrics.totalGmv.value}
              </span>
            </div>
            <p className="text-xs text-[#574239] mt-1">
              {metrics.totalGmv.subText}
            </p>
          </div>
        </Card>

        {/* Escrow Secured Volume */}
        <Card className="bg-white p-5 rounded-2xl border-[#efeeea] shadow-xs flex flex-col justify-between min-h-[132px] hover:border-[#dec0b4] transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#574239]">
              Đang ký quỹ Escrow
            </span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center text-purple-700" aria-hidden="true">
              <span className="material-symbols-outlined text-[18px]">lock</span>
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight text-[#1b1c1a] tabular-nums">
                {metrics.escrowSecured.value}
              </span>
            </div>
            <p className="text-xs text-[#574239] mt-1">
              {metrics.escrowSecured.lockedCount}
            </p>
          </div>
        </Card>

        {/* Pending Settlement SLA */}
        <Card className="bg-white p-5 rounded-2xl border-[#efeeea] shadow-xs flex flex-col justify-between min-h-[132px] hover:border-[#dec0b4] transition-colors">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#574239]">
              Đang vận chuyển
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 flex items-center justify-center text-amber-700" aria-hidden="true">
              <span className="material-symbols-outlined text-[18px]">local_shipping</span>
            </div>
          </div>
          <div className="mt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight text-[#1b1c1a] tabular-nums">
                {metrics.pendingSettlement.count}
              </span>
            </div>
            <p className="text-xs text-[#574239] mt-1">
              {metrics.pendingSettlement.subText}
            </p>
          </div>
        </Card>
          </>
        )}
      </div>
    </section>
  )
}
