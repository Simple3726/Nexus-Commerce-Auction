import Icon from '../../common/Icon'
import { navigate } from '../../../utils/navigation'

export function ProductsSummaryHero({ stats, onRefresh, onExport, isLoading = false }) {
  return (
    <div className="bg-white border border-[#E5E2DA] rounded-xl p-5 shadow-xs space-y-4">
      {/* Top Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1A1A]">
              Quản lý sản phẩm
            </h1>
            <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#FAF9F5] border border-[#E5E2DA] text-[#666666] rounded-full">
              Trung tâm danh mục
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#666666] mt-0.5">
            Theo dõi tồn kho gian hàng, mức cảnh báo hết hàng và các sản phẩm đang đấu giá trực tiếp
          </p>
        </div>

        {/* Global Action CTAs */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#444444] bg-[#FAF9F5] hover:bg-white border border-[#E5E2DA] rounded-lg shadow-2xs transition-all active:scale-[0.99] cursor-pointer"
            title="Làm mới dữ liệu"
          >
            <Icon name="refresh" className={`size-4 text-[#666666] ${isLoading ? 'animate-spin' : ''}`} />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            onClick={onExport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#333333] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg shadow-2xs transition-all active:scale-[0.99] cursor-pointer"
            title="Xuất danh sách sản phẩm"
          >
            <Icon name="file_download" className="size-4 text-[#666666]" />
            <span>Xuất CSV</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/seller/product/create')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D45E20] rounded-lg shadow-xs transition-all active:scale-[0.99] cursor-pointer"
          >
            <Icon name="add" className="size-4 text-white" />
            <span>Thêm sản phẩm mới</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
        {/* Total Products */}
        <div className="bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl p-3.5 transition-all hover:border-[#DDD8CE] shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#737373] block">Tổng sản phẩm</span>
            <Icon name="inventory_2" className="size-3.5 text-[#888888]" />
          </div>
          {isLoading ? (
            <div className="mt-2 h-7 w-12 bg-[#E5E2DA] rounded-md animate-pulse" />
          ) : (
            <div className="mt-1 text-2xl font-bold tracking-tight text-[#1A1A1A]">{stats.total}</div>
          )}
          <span className="text-[11px] text-[#888888] mt-0.5 block">Trong kho gian hàng</span>
        </div>

        {/* Active Products */}
        <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-xl p-3.5 transition-all hover:border-emerald-300 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-emerald-800">Đang bán</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          </div>
          {isLoading ? (
            <div className="mt-2 h-7 w-12 bg-emerald-200/60 rounded-md animate-pulse" />
          ) : (
            <div className="mt-1 text-2xl font-bold tracking-tight text-emerald-950">{stats.active}</div>
          )}
          <span className="text-[11px] text-emerald-700/80 mt-0.5 block">Hiển thị trên sàn</span>
        </div>

        {/* Live Auction */}
        <div className="bg-orange-50/60 border border-orange-200/80 rounded-xl p-3.5 transition-all hover:border-orange-300 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#C85A1B]">Đang đấu giá</span>
            <Icon name="gavel" className="size-3.5 text-[#E46E2E]" />
          </div>
          {isLoading ? (
            <div className="mt-2 h-7 w-12 bg-orange-200/60 rounded-md animate-pulse" />
          ) : (
            <div className="mt-1 text-2xl font-bold tracking-tight text-[#B04C14]">{stats.inAuction}</div>
          )}
          <span className="text-[11px] text-[#C85A1B]/80 mt-0.5 block">Phiên đấu giá trực tiếp</span>
        </div>

        {/* Low Stock Warning */}
        <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-3.5 transition-all hover:border-amber-300 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-amber-800">Sắp hết hàng</span>
            <Icon name="warning" className="size-3.5 text-amber-600" />
          </div>
          {isLoading ? (
            <div className="mt-2 h-7 w-12 bg-amber-200/60 rounded-md animate-pulse" />
          ) : (
            <div className="mt-1 text-2xl font-bold tracking-tight text-amber-950">{stats.lowStock}</div>
          )}
          <span className="text-[11px] text-amber-700 mt-0.5 block">Cần nhập thêm hàng</span>
        </div>

        {/* Out of Stock */}
        <div className="bg-rose-50/60 border border-rose-200/80 rounded-xl p-3.5 col-span-2 sm:col-span-1 transition-all hover:border-rose-300 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-rose-800">Hết hàng</span>
            <span className="text-[10px] font-bold text-rose-700 bg-rose-100/90 border border-rose-200 px-1.5 py-0.2 rounded-md">SL = 0</span>
          </div>
          {isLoading ? (
            <div className="mt-2 h-7 w-12 bg-rose-200/60 rounded-md animate-pulse" />
          ) : (
            <div className="mt-1 text-2xl font-bold tracking-tight text-rose-950">{stats.outOfStock}</div>
          )}
          <span className="text-[11px] text-rose-700 mt-0.5 block">Tạm ngưng giao dịch</span>
        </div>
      </div>
    </div>
  )
}
