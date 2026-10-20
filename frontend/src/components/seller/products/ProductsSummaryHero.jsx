import Icon from '../../common/Icon'
import { navigate } from '../../../utils/navigation'

export function ProductsSummaryHero({ stats, onRefresh, onExport }) {
  return (
    <div className="bg-white border border-[#E5E2DA] rounded-xl p-5 shadow-xs space-y-4">
      {/* Top Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1A1A]">
            Quản lý Sản phẩm
          </h1>
          <p className="text-xs sm:text-sm text-[#666666] mt-0.5">
            Theo dõi danh mục hàng hóa, kiểm soát tồn kho và các phiên đấu giá của bạn
          </p>
        </div>

        {/* Global Action CTAs */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#444444] bg-[#FAF9F5] hover:bg-white border border-[#E5E2DA] rounded-lg transition-colors cursor-pointer"
            title="Làm mới dữ liệu"
          >
            <Icon name="refresh" className="size-4 text-[#666666]" />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            onClick={onExport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#333333] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg transition-colors cursor-pointer"
          >
            <Icon name="file_download" className="size-4 text-[#666666]" />
            <span>Xuất file</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/seller/product/create')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Icon name="add" className="size-4 text-white" />
            <span>+ Đăng sản phẩm mới</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
        {/* Total Products */}
        <div className="bg-[#FAF9F5] border border-[#EBE8DF] rounded-lg p-3">
          <span className="text-[11px] font-medium text-[#737373] block">Tổng sản phẩm</span>
          <div className="mt-1 text-xl font-bold text-[#1A1A1A]">{stats.total}</div>
          <span className="text-[11px] text-[#888888] mt-0.5 block">Trong kho của bạn</span>
        </div>

        {/* Active Products */}
        <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-emerald-800">Đang bán</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          </div>
          <div className="mt-1 text-xl font-bold text-emerald-900">{stats.active}</div>
          <span className="text-[11px] text-emerald-700/80 mt-0.5 block">Hiển thị trên sàn</span>
        </div>

        {/* Live Auction */}
        <div className="bg-orange-50/70 border border-orange-200/80 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#C85A1B]">Đang đấu giá</span>
            <Icon name="gavel" className="size-3.5 text-[#E46E2E]" />
          </div>
          <div className="mt-1 text-xl font-bold text-[#B04C14]">{stats.inAuction}</div>
          <span className="text-[11px] text-[#C85A1B]/80 mt-0.5 block">Phiên đấu giá Live</span>
        </div>

        {/* Low Stock Warning */}
        <div className="bg-amber-50/70 border border-amber-200/80 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-amber-800">Sắp hết hàng</span>
            <Icon name="warning" className="size-3.5 text-amber-600" />
          </div>
          <div className="mt-1 text-xl font-bold text-amber-900">{stats.lowStock}</div>
          <span className="text-[11px] text-amber-700 mt-0.5 block">Cần nhập thêm kho</span>
        </div>

        {/* Out of Stock */}
        <div className="bg-red-50/70 border border-red-200/80 rounded-lg p-3 col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-red-800">Hết hàng</span>
            <span className="text-[10px] font-bold text-red-600 bg-red-100 px-1.5 py-0.2 rounded">Kho = 0</span>
          </div>
          <div className="mt-1 text-xl font-bold text-red-900">{stats.outOfStock}</div>
          <span className="text-[11px] text-red-700 mt-0.5 block">Tạm ngừng hiển thị</span>
        </div>
      </div>
    </div>
  )
}
