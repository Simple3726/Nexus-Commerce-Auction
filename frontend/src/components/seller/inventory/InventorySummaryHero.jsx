import Icon from '../../common/Icon'
import { formatVND } from '../../../utils/currency'

export function InventorySummaryHero({
  stats,
  onRefresh,
  onOpenAuditLogs,
  onOpenBatchRestock,
  onExportCsv,
  selectedCount = 0,
}) {
  return (
    <div className="bg-white border border-[#E5E2DA] rounded-xl p-5 shadow-xs space-y-4">
      {/* Top Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1A1A]">
              Inventory & Stock Management
            </h1>
            <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#FAF9F5] border border-[#E5E2DA] text-[#666666] rounded-full">
              Live Warehouse Sync
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#666666] mt-0.5">
            Monitor real-time SKU stock levels, configure low-stock alerts, and manage batch replenishment
          </p>
        </div>

        {/* Global Action CTAs */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#444444] bg-[#FAF9F5] hover:bg-white border border-[#E5E2DA] rounded-lg transition-colors cursor-pointer"
            title="Refresh inventory counts"
          >
            <Icon name="refresh" className="size-4 text-[#666666]" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={onOpenAuditLogs}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#444444] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg transition-colors cursor-pointer"
            title="View stock change history"
          >
            <Icon name="history" className="size-4 text-[#666666]" />
            <span>Stock History</span>
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#333333] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg transition-colors cursor-pointer"
            title="Export stock levels as CSV"
          >
            <Icon name="file_download" className="size-4 text-[#666666]" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={onOpenBatchRestock}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Icon name="add_circle" className="size-4 text-white" />
            <span>{selectedCount > 0 ? `Restock Selected (${selectedCount})` : 'Batch Restock'}</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
        {/* Total SKUs */}
        <div className="bg-[#FAF9F5] border border-[#EBE8DF] rounded-lg p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#737373]">Total SKUs</span>
            <Icon name="inventory_2" className="size-4 text-[#888888]" />
          </div>
          <div className="mt-1 text-xl font-bold text-[#1A1A1A]">{stats.total}</div>
          <span className="text-[11px] text-[#888888] mt-0.5 block">Catalog items</span>
        </div>

        {/* Healthy Stock */}
        <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-emerald-800">In Stock</span>
            <Icon name="check_circle" className="size-4 text-emerald-600" />
          </div>
          <div className="mt-1 text-xl font-bold text-emerald-950">{stats.inStock}</div>
          <span className="text-[11px] text-emerald-700/80 mt-0.5 block">Optimal stock levels</span>
        </div>

        {/* Low Stock Warning */}
        <div className="bg-amber-50/70 border border-amber-200/80 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-amber-800">Low Stock</span>
            <Icon name="warning" className="size-4 text-amber-600" />
          </div>
          <div className="mt-1 text-xl font-bold text-amber-950">{stats.lowStock}</div>
          <span className="text-[11px] text-amber-700/80 mt-0.5 block">At or below threshold</span>
        </div>

        {/* Out of Stock Alert */}
        <div className="bg-rose-50/70 border border-rose-200/80 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-rose-800">Out of Stock</span>
            <Icon name="error" className="size-4 text-rose-600" />
          </div>
          <div className="mt-1 text-xl font-bold text-rose-950">{stats.outOfStock}</div>
          <span className="text-[11px] text-rose-700/80 mt-0.5 block">Needs replenishment</span>
        </div>

        {/* Total Stock Units & Valuation */}
        <div className="bg-[#FAF9F5] border border-[#EBE8DF] rounded-lg p-3 col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#737373]">Inventory Valuation</span>
            <Icon name="payments" className="size-4 text-[#888888]" />
          </div>
          <div className="mt-1 text-base sm:text-lg font-bold text-[#1A1A1A] truncate" title={formatVND(stats.totalValuation)}>
            {formatVND(stats.totalValuation)}
          </div>
          <span className="text-[11px] text-[#888888] mt-0.5 block">
            {stats.totalUnits.toLocaleString('vi-VN')} total units in warehouse
          </span>
        </div>
      </div>
    </div>
  )
}
