import Icon from '../../common/Icon'
import {
  Badge,
  Card,
  Input,
  Select,
  Tabs,
  TabsList,
  TabsTrigger,
} from '../../ui'
import { AUCTION_CATEGORIES, formatAuctionCategoryVi } from '../../../api/seller/auctions'

const SORT_OPTIONS = [
  { value: 'ending_soon', label: 'Sắp kết thúc nhất' },
  { value: 'highest_bid', label: 'Giá đặt hiện tại cao nhất' },
  { value: 'most_bids', label: 'Nhiều lượt đặt giá nhất' },
  { value: 'price_low', label: 'Giá khởi điểm: Thấp đến cao' },
  { value: 'newest', label: 'Mới đăng nhất' },
]

export function AuctionsFilterToolbar({
  activeTab,
  onTabChange,
  counts,
  searchTerm,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  sortBy,
  onSortChange,
}) {
  const tabs = [
    { id: 'ALL', label: 'Tất cả phiên', count: counts.total },
    { id: 'LIVE', label: 'Đang diễn ra', count: counts.live, hasLiveDot: true },
    { id: 'UPCOMING', label: 'Sắp diễn ra', count: counts.upcoming },
    { id: 'ENDED', label: 'Đã kết thúc', count: counts.ended },
  ]

  const categoryOptions = AUCTION_CATEGORIES.map((cat) => ({
    value: cat,
    label: formatAuctionCategoryVi(cat),
  }))

  return (
    <Card className="bg-white border-[#E5E2DA] rounded-2xl shadow-sm overflow-visible">
      {/* Top Status Tabs (shadcn Tabs) */}
      <div className="border-b border-[#E5E2DA] px-4 py-2.5">
        <Tabs value={activeTab} onValueChange={onTabChange} className="w-full">
          <TabsList
            aria-label="Lọc theo trạng thái phiên đấu giá"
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
                  {tab.hasLiveDot && (
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full ${
                        isActive ? 'bg-[#E46E2E]' : 'bg-emerald-600 animate-pulse'
                      }`}
                    />
                  )}
                  <span>{tab.label}</span>
                  <Badge
                    variant={isActive ? 'default' : 'secondary'}
                    className={
                      isActive
                        ? 'bg-[#E46E2E] text-white border-transparent text-[11px] px-2 py-0'
                        : 'bg-[#FAF9F5] border-[#E5E2DA] text-[#52525B] text-[11px] px-2 py-0'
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

      {/* Filter & Search Bar */}
      <div
        role="search"
        aria-label="Tìm kiếm và lọc phiên đấu giá"
        className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#FCFBF8] rounded-b-2xl"
      >
        {/* Search Input Bar */}
        <div className="relative flex-1 max-w-md">
          <label htmlFor="seller-auction-search" className="sr-only">
            Tìm kiếm phiên đấu giá theo mã lô, tiêu đề, mã SKU hoặc người dẫn đầu
          </label>
          <Icon
            name="search"
            className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#52525B] pointer-events-none"
            aria-hidden="true"
          />
          <Input
            id="seller-auction-search"
            type="search"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm theo mã lô, tiêu đề, mã SKU hoặc người dẫn đầu..."
            className="pl-9 pr-9 text-xs sm:text-sm bg-white border-[#E5E2DA] text-[#222222] placeholder:text-[#71717A]"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Xóa tìm kiếm"
              title="Xóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#52525B] hover:text-[#1A1A1A] cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
            >
              <Icon name="close" className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Category & Sorting Controls (Project Select Dropdowns) */}
        <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-2 min-w-[210px]">
            <label
              htmlFor="seller-auction-category"
              className="text-xs text-[#52525B] font-medium whitespace-nowrap hidden sm:inline"
            >
              Danh mục:
            </label>
            <Select
              id="seller-auction-category"
              ariaLabel="Lọc theo danh mục"
              value={selectedCategory}
              onValueChange={onCategoryChange}
              options={categoryOptions}
              searchable={false}
              size="sm"
              className="flex-1"
            />
          </div>

          <div className="flex items-center gap-2 min-w-[230px]">
            <label
              htmlFor="seller-auction-sort"
              className="text-xs text-[#52525B] font-medium whitespace-nowrap hidden sm:inline"
            >
              Sắp xếp:
            </label>
            <Select
              id="seller-auction-sort"
              ariaLabel="Sắp xếp phiên đấu giá"
              value={sortBy}
              onValueChange={onSortChange}
              options={SORT_OPTIONS}
              searchable={false}
              size="sm"
              className="flex-1"
            />
          </div>
        </div>
      </div>
    </Card>
  )
}
