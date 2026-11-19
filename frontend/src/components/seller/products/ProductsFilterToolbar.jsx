import Icon from '../../common/Icon'
import {
  Badge,
  Button,
  Card,
  Input,
  Select,
  Tabs,
  TabsList,
  TabsTrigger,
} from '../../ui'

const SORT_OPTIONS = [
  { value: 'NEWEST', label: 'Mới nhất' },
  { value: 'PRICE_DESC', label: 'Giá: Cao đến Thấp' },
  { value: 'PRICE_ASC', label: 'Giá: Thấp đến Cao' },
  { value: 'STOCK_DESC', label: 'Tồn kho: Nhiều đến Ít' },
  { value: 'STOCK_ASC', label: 'Tồn kho: Ít đến Nhiều' },
  { value: 'BEST_SELLING', label: 'Bán chạy nhất' },
]

export function ProductsFilterToolbar({
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  sortBy,
  onSortChange,
  stats,
  categories = ['All Categories'],
}) {
  const tabs = [
    { id: 'ALL', label: 'Tất cả sản phẩm', count: stats.total },
    {
      id: 'ACTIVE',
      label: 'Đang bán',
      count: stats.active,
      badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    },
    {
      id: 'AUCTION',
      label: 'Đang đấu giá',
      count: stats.inAuction,
      badgeClass: 'bg-orange-100 text-[#B84B14] border-orange-200',
    },
    {
      id: 'LOW_STOCK',
      label: 'Sắp hết hàng',
      count: stats.lowStock,
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
    },
    {
      id: 'OUT_OF_STOCK',
      label: 'Hết hàng',
      count: stats.outOfStock,
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    },
    {
      id: 'DRAFT',
      label: 'Bản nháp',
      count: stats.draft,
      badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
    },
    {
      id: 'INACTIVE',
      label: 'Ngừng bán',
      count: stats.inactive || 0,
      badgeClass: 'bg-stone-100 text-stone-800 border-stone-200',
    },
  ]

  const categoryOptions = categories.map((cat) => ({
    value: cat,
    label: cat === 'All Categories' ? 'Tất cả danh mục' : cat,
  }))

  return (
    <Card className="bg-white border-[#E5E2DA] rounded-2xl shadow-sm overflow-visible">
      {/* Primary Status Tabs (shadcn Tabs) */}
      <div className="border-b border-[#E5E2DA] px-4 py-2.5">
        <Tabs value={activeTab} onValueChange={onTabChange} className="w-full">
          <TabsList
            aria-label="Lọc theo trạng thái sản phẩm"
            className="bg-transparent border-0 p-0 gap-1 sm:gap-2 overflow-x-auto scrollbar-none"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id
              return (
                <TabsTrigger
                  key={tab.id}
                  value={tab.id}
                  className="text-xs sm:text-sm font-semibold gap-2"
                >
                  <span>{tab.label}</span>
                  <Badge
                    variant={isActive ? 'default' : 'secondary'}
                    className={
                      isActive
                        ? 'bg-[#E46E2E] text-white border-transparent text-[11px] px-2 py-0'
                        : `${tab.badgeClass || 'bg-[#FAF9F5] border-[#E5E2DA] text-[#52525B]'} text-[11px] px-2 py-0`
                    }
                  >
                    {tab.count}
                  </Badge>
                </TabsTrigger>
              )
            })}
          </TabsList>
        </Tabs>
      </div>

      {/* Filter and Search Bar Controls */}
      <div
        role="search"
        aria-label="Tìm kiếm và lọc sản phẩm"
        className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#FCFBF8] rounded-b-2xl"
      >
        {/* Search Input Box */}
        <div className="relative flex-1 max-w-md">
          <label htmlFor="seller-product-search" className="sr-only">
            Tìm kiếm sản phẩm theo tên hoặc mã SKU
          </label>
          <Icon
            name="search"
            aria-hidden="true"
            className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#52525B] pointer-events-none"
          />
          <Input
            id="seller-product-search"
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm kiếm theo tên sản phẩm, mã SKU..."
            className="pl-9 pr-9 text-xs sm:text-sm bg-white border-[#E5E2DA] text-[#222222] placeholder:text-[#71717A]"
          />
          {searchQuery && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => onSearchChange('')}
              aria-label="Xóa tìm kiếm"
              title="Xóa tìm kiếm"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#52525B] hover:text-[#1A1A1A]"
            >
              <Icon name="close" className="size-4" aria-hidden="true" />
            </Button>
          )}
        </div>

        {/* Dropdowns Row: Category & Sort (Project Select Component) */}
        <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-2 min-w-[210px]">
            <label
              htmlFor="seller-product-category"
              className="text-xs text-[#52525B] font-medium whitespace-nowrap hidden sm:inline"
            >
              Danh mục:
            </label>
            <Select
              id="seller-product-category"
              ariaLabel="Lọc theo danh mục sản phẩm"
              value={selectedCategory}
              onValueChange={onCategoryChange}
              options={categoryOptions}
              searchable={categoryOptions.length >= 10}
              size="sm"
              className="flex-1"
              triggerClassName="bg-white border-[#E5E2DA]"
            />
          </div>

          <div className="flex items-center gap-2 min-w-[220px]">
            <label
              htmlFor="seller-product-sort"
              className="text-xs text-[#52525B] font-medium whitespace-nowrap hidden sm:inline"
            >
              Sắp xếp:
            </label>
            <Select
              id="seller-product-sort"
              ariaLabel="Sắp xếp danh sách sản phẩm"
              value={sortBy}
              onValueChange={onSortChange}
              options={SORT_OPTIONS}
              searchable={false}
              size="sm"
              className="flex-1"
              triggerClassName="bg-white border-[#E5E2DA]"
            />
          </div>
        </div>
      </div>
    </Card>
  )
}
