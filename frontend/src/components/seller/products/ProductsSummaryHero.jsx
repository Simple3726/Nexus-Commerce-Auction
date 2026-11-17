import Icon from '../../common/Icon'
import { Badge, Button, Card, CardContent } from '../../ui'
import { navigate } from '../../../utils/navigation'

export function ProductsSummaryHero({ stats, onRefresh, onExport, isLoading = false }) {
  return (
    <Card className="bg-white border-[#E5E2DA] rounded-xl shadow-xs">
      <CardContent className="p-5 space-y-4">
        {/* Top Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1A1A]">
                Quản lý sản phẩm
              </h1>
              <Badge
                variant="secondary"
                className="bg-[#FAF9F5] border-[#E5E2DA] text-[#52525B]"
              >
                Trung tâm danh mục
              </Badge>
            </div>
            <p className="text-xs sm:text-sm text-[#52525B] mt-0.5">
              Theo dõi tồn kho gian hàng, mức cảnh báo hết hàng và các sản phẩm đang đấu giá trực tiếp
            </p>
          </div>

          {/* Global Action CTAs */}
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefresh}
              aria-label="Làm mới dữ liệu sản phẩm"
              title="Làm mới dữ liệu"
              className="gap-1.5 text-xs font-medium text-[#3F3F46] bg-[#FAF9F5] hover:bg-white border-[#E5E2DA] shadow-2xs"
            >
              <Icon
                name="refresh"
                aria-hidden="true"
                className={`size-4 text-[#52525B] ${isLoading ? 'animate-spin' : ''}`}
              />
              <span>Làm mới</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onExport}
              aria-label="Xuất danh sách sản phẩm ra CSV"
              title="Xuất danh sách sản phẩm"
              className="gap-1.5 text-xs font-medium text-[#333333] bg-white hover:bg-[#FAF9F5] border-[#DDD8CE] shadow-2xs"
            >
              <Icon name="file_download" aria-hidden="true" className="size-4 text-[#52525B]" />
              <span>Xuất CSV</span>
            </Button>

            <Button
              type="button"
              variant="brand"
              size="sm"
              onClick={() => navigate('/seller/product/create')}
              className="gap-1.5 text-xs font-semibold shadow-xs"
            >
              <Icon name="add" aria-hidden="true" className="size-4 text-white" />
              <span>Thêm sản phẩm mới</span>
            </Button>
          </div>
        </div>

        {/* KPI Cards Grid */}
        <div
          role="region"
          aria-label="Thống kê tổng quan sản phẩm"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1"
        >
          {/* Total Products */}
          <Card className="bg-[#FAF9F5] border-[#E5E2DA] rounded-xl shadow-2xs hover:border-[#DDD8CE] transition-colors">
            <CardContent className="p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#52525B] block">Tổng sản phẩm</span>
                <Icon name="inventory_2" aria-hidden="true" className="size-3.5 text-[#52525B]" />
              </div>
              {isLoading ? (
                <div className="mt-2 h-7 w-12 bg-[#E5E2DA] rounded-md animate-pulse" />
              ) : (
                <div className="mt-1 text-2xl font-bold tracking-tight text-[#1A1A1A] tabular-nums">
                  {stats.total}
                </div>
              )}
              <span className="text-[11px] text-[#52525B] mt-0.5 block">Trong kho gian hàng</span>
            </CardContent>
          </Card>

          {/* Active Products */}
          <Card className="bg-emerald-50/60 border-emerald-200/80 rounded-xl shadow-2xs hover:border-emerald-300 transition-colors">
            <CardContent className="p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-emerald-900">Đang bán</span>
                <span aria-hidden="true" className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
              </div>
              {isLoading ? (
                <div className="mt-2 h-7 w-12 bg-emerald-200/60 rounded-md animate-pulse" />
              ) : (
                <div className="mt-1 text-2xl font-bold tracking-tight text-emerald-950 tabular-nums">
                  {stats.active}
                </div>
              )}
              <span className="text-[11px] text-emerald-800 mt-0.5 block">Hiển thị trên sàn</span>
            </CardContent>
          </Card>

          {/* Live Auction */}
          <Card className="bg-orange-50/60 border-orange-200/80 rounded-xl shadow-2xs hover:border-orange-300 transition-colors">
            <CardContent className="p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#B84B14]">Đang đấu giá</span>
                <Icon name="gavel" aria-hidden="true" className="size-3.5 text-[#E46E2E]" />
              </div>
              {isLoading ? (
                <div className="mt-2 h-7 w-12 bg-orange-200/60 rounded-md animate-pulse" />
              ) : (
                <div className="mt-1 text-2xl font-bold tracking-tight text-[#A5400D] tabular-nums">
                  {stats.inAuction}
                </div>
              )}
              <span className="text-[11px] text-[#B84B14] mt-0.5 block">Phiên đấu giá trực tiếp</span>
            </CardContent>
          </Card>

          {/* Low Stock Warning */}
          <Card className="bg-amber-50/60 border-amber-200/80 rounded-xl shadow-2xs hover:border-amber-300 transition-colors">
            <CardContent className="p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-amber-900">Sắp hết hàng</span>
                <Icon name="warning" aria-hidden="true" className="size-3.5 text-amber-700" />
              </div>
              {isLoading ? (
                <div className="mt-2 h-7 w-12 bg-amber-200/60 rounded-md animate-pulse" />
              ) : (
                <div className="mt-1 text-2xl font-bold tracking-tight text-amber-950 tabular-nums">
                  {stats.lowStock}
                </div>
              )}
              <span className="text-[11px] text-amber-800 mt-0.5 block">Cần nhập thêm hàng</span>
            </CardContent>
          </Card>

          {/* Out of Stock */}
          <Card className="bg-rose-50/60 border-rose-200/80 rounded-xl shadow-2xs hover:border-rose-300 transition-colors col-span-2 sm:col-span-1">
            <CardContent className="p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-rose-900">Hết hàng</span>
                <Badge variant="destructive" className="text-[10px] font-bold px-1.5 py-0">
                  SL = 0
                </Badge>
              </div>
              {isLoading ? (
                <div className="mt-2 h-7 w-12 bg-rose-200/60 rounded-md animate-pulse" />
              ) : (
                <div className="mt-1 text-2xl font-bold tracking-tight text-rose-950 tabular-nums">
                  {stats.outOfStock}
                </div>
              )}
              <span className="text-[11px] text-rose-800 mt-0.5 block">Tạm ngưng giao dịch</span>
            </CardContent>
          </Card>
        </div>
      </CardContent>
    </Card>
  )
}
