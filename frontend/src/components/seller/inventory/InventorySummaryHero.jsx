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
              Quản lý kho &amp; Tồn kho
            </h1>
            <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#FAF9F5] border border-[#E5E2DA] text-[#666666] rounded-full">
              Đồng bộ kho trực tiếp
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#666666] mt-0.5">
            Theo dõi tồn kho từng mã SKU theo thời gian thực, thiết lập cảnh báo sắp hết và nhập hàng loạt
          </p>
        </div>

        {/* Global Action CTAs */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#444444] bg-[#FAF9F5] hover:bg-white border border-[#E5E2DA] rounded-lg shadow-2xs transition-all active:scale-[0.99] cursor-pointer"
            title="Làm mới số liệu tồn kho"
          >
            <Icon name="refresh" className="size-4 text-[#666666]" />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            onClick={onOpenAuditLogs}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#444444] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg shadow-2xs transition-all active:scale-[0.99] cursor-pointer"
            title="Xem lịch sử biến động kho"
          >
            <Icon name="history" className="size-4 text-[#666666]" />
            <span>Lịch sử kho</span>
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#333333] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg shadow-2xs transition-all active:scale-[0.99] cursor-pointer"
            title="Xuất báo cáo tồn kho dạng CSV"
          >
            <Icon name="file_download" className="size-4 text-[#666666]" />
            <span>Xuất CSV</span>
          </button>

          <button
            type="button"
            onClick={onOpenBatchRestock}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D45E20] rounded-lg shadow-xs transition-all active:scale-[0.99] cursor-pointer"
          >
            <Icon name="add_circle" className="size-4 text-white" />
            <span>
              {selectedCount > 0 ? `Nhập thêm đã chọn (${selectedCount})` : 'Nhập kho hàng loạt'}
            </span>
          </button>
        </div>
      </div>

      {/* KPI Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
        {/* Total SKUs */}
        <div className="bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl p-3.5 transition-all hover:border-[#DDD8CE] shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#737373]">Tổng mã SKU</span>
            <Icon name="inventory_2" className="size-3.5 text-[#888888]" />
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-[#1A1A1A]">{stats.total}</div>
          <span className="text-[11px] text-[#888888] mt-0.5 block">Mặt hàng trong danh mục</span>
        </div>

        {/* Healthy Stock */}
        <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-xl p-3.5 transition-all hover:border-emerald-300 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-emerald-800">Còn hàng</span>
            <Icon name="check_circle" className="size-3.5 text-emerald-600" />
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-emerald-950">{stats.inStock}</div>
          <span className="text-[11px] text-emerald-700/80 mt-0.5 block">Mức tồn kho an toàn</span>
        </div>

        {/* Low Stock Warning */}
        <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-3.5 transition-all hover:border-amber-300 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-amber-800">Sắp hết hàng</span>
            <Icon name="warning" className="size-3.5 text-amber-600" />
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-amber-950">{stats.lowStock}</div>
          <span className="text-[11px] text-amber-700/80 mt-0.5 block">Chạm hoặc dưới ngưỡng cảnh báo</span>
        </div>

        {/* Out of Stock Alert */}
        <div className="bg-rose-50/60 border border-rose-200/80 rounded-xl p-3.5 transition-all hover:border-rose-300 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-rose-800">Hết hàng</span>
            <Icon name="error" className="size-3.5 text-rose-600" />
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-rose-950">{stats.outOfStock}</div>
          <span className="text-[11px] text-rose-700/80 mt-0.5 block">Cần bổ sung kho ngay</span>
        </div>

        {/* Total Stock Units & Valuation */}
        <div className="bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl p-3.5 transition-all hover:border-[#DDD8CE] shadow-2xs col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#737373]">Giá trị tồn kho</span>
            <Icon name="payments" className="size-3.5 text-[#888888]" />
          </div>
          <div className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-[#1A1A1A] truncate" title={formatVND(stats.totalValuation)}>
            {formatVND(stats.totalValuation)}
          </div>
          <span className="text-[11px] text-[#888888] mt-0.5 block">
            {stats.totalUnits.toLocaleString('vi-VN')} đơn vị trong kho
          </span>
        </div>
      </div>
    </div>
  )
}
