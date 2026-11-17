import Icon from '../../common/Icon'
import { Badge, Button, Card, CardContent } from '../../ui'
import { navigate } from '../../../utils/navigation'

export function ProductsSummaryHero({
  stats,
  activeTab = 'ALL',
  onTabChange,
  onRefresh,
  onExport,
  isLoading = false,
}) {
  const kpiCards = [
    {
      tabId: 'ALL',
      label: 'Tổng sản phẩm',
      ariaLabel: `Xem tất cả sản phẩm (${stats.total})`,
      value: stats.total,
      sub: 'Trong kho gian hàng',
      icon: 'inventory_2',
      iconClass: 'text-[#52525B]',
    },
    {
      tabId: 'ACTIVE',
      label: 'Đang bán',
      ariaLabel: `Lọc sản phẩm đang bán (${stats.active})`,
      value: stats.active,
      sub: 'Hiển thị trên sàn',
      dotClass: 'bg-emerald-600',
    },
    {
      tabId: 'AUCTION',
      label: 'Đang đấu giá',
      ariaLabel: `Lọc sản phẩm đang đấu giá (${stats.inAuction})`,
      value: stats.inAuction,
      sub: 'Phiên đấu giá trực tiếp',
      icon: 'gavel',
      iconClass: 'text-[#E46E2E]',
    },
    {
      tabId: 'LOW_STOCK',
      label: 'Sắp hết hàng',
      ariaLabel: `Lọc sản phẩm sắp hết hàng (${stats.lowStock})`,
      value: stats.lowStock,
      sub: 'Cần nhập thêm hàng',
      icon: 'warning',
      iconClass: 'text-amber-700',
    },
    {
      tabId: 'OUT_OF_STOCK',
      label: 'Hết hàng',
      ariaLabel: `Lọc sản phẩm hết hàng (${stats.outOfStock})`,
      value: stats.outOfStock,
      sub: 'Tạm ngưng giao dịch',
      icon: 'block',
      iconClass: 'text-rose-700',
    },
  ]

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
          {kpiCards.map((card, idx) => {
            const isSelected = activeTab === card.tabId
            return (
              <Card
                key={card.tabId}
                className={`rounded-xl transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 ${
                  idx === kpiCards.length - 1 ? 'col-span-2 sm:col-span-1' : ''
                } ${
                  isSelected
                    ? 'bg-white border-[#E46E2E] ring-1 ring-[#E46E2E]/30 shadow-xs'
                    : 'bg-[#FAF9F5] border-[#E5E2DA] hover:bg-white hover:border-[#CFCAC0] shadow-2xs'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onTabChange?.(card.tabId)}
                  aria-label={card.ariaLabel}
                  aria-pressed={isSelected}
                  className="w-full h-full text-left p-3.5 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold tracking-tight text-[#52525B]">
                      {card.label}
                    </span>
                    {card.dotClass ? (
                      <span aria-hidden="true" className={`w-2 h-2 rounded-full ${card.dotClass}`} />
                    ) : (
                      <Icon name={card.icon} aria-hidden="true" className={`size-3.5 ${card.iconClass}`} />
                    )}
                  </div>
                  {isLoading ? (
                    <div className="mt-2 h-7 w-12 rounded-md bg-[#E5E2DA]" />
                  ) : (
                    <div className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-[#1A1A1A]">
                      {card.value}
                    </div>
                  )}
                  <span className="text-[11px] mt-0.5 block text-[#52525B]">{card.sub}</span>
                </button>
              </Card>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
