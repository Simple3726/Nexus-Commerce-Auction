import Icon from '../../common/Icon'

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
      badgeColor: 'bg-emerald-100 text-emerald-800',
    },
    {
      id: 'AUCTION',
      label: 'Đang đấu giá',
      count: stats.inAuction,
      badgeColor: 'bg-orange-100 text-[#E46E2E]',
    },
    {
      id: 'LOW_STOCK',
      label: 'Sắp hết hàng',
      count: stats.lowStock,
      badgeColor: 'bg-amber-100 text-amber-800',
    },
    {
      id: 'OUT_OF_STOCK',
      label: 'Hết hàng',
      count: stats.outOfStock,
      badgeColor: 'bg-red-100 text-red-700',
    },
    {
      id: 'DRAFT',
      label: 'Bản nháp',
      count: stats.draft,
      badgeColor: 'bg-amber-100 text-amber-800',
    },
    {
      id: 'INACTIVE',
      label: 'Ngừng bán',
      count: stats.inactive || 0,
      badgeColor: 'bg-stone-100 text-stone-700',
    },
  ]

  return (
    <div className="bg-white border border-[#E5E2DA] rounded-2xl shadow-sm overflow-hidden">
      {/* Primary Status Tabs */}
      <div className="flex items-center overflow-x-auto scrollbar-none border-b border-[#E5E2DA] px-4 pt-2">
        <div className="flex gap-1 sm:gap-2">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-3 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? 'border-[#E46E2E] text-[#E46E2E]'
                    : 'border-transparent text-[#737373] hover:text-[#222222] hover:border-[#DDD8CE]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[11px] px-2 py-0.5 rounded-full font-bold transition-colors ${
                    isActive
                      ? 'bg-[#E46E2E] text-white shadow-xs'
                      : tab.badgeColor || 'bg-[#F2EFE9] text-[#666666]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Filter and Search Bar Controls */}
      <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#FCFBF8]">
        {/* Search Input Box */}
        <div className="relative flex-1 max-w-md">
          <Icon
            name="search"
            className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#888888]"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm kiếm theo tên sản phẩm, mã SKU..."
            className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-white border border-[#E5E2DA] rounded-xl text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#999999] hover:text-[#444444] p-1 cursor-pointer"
            >
              <Icon name="close" className="size-3.5" />
            </button>
          )}
        </div>

        {/* Dropdowns Row: Category & Sort */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Category Dropdown */}
          <div className="flex items-center gap-1.5 text-xs text-[#555555]">
            <span className="font-medium hidden sm:inline">Danh mục:</span>
            <select
              value={selectedCategory}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="px-2.5 py-2 text-xs sm:text-sm bg-white border border-[#E5E2DA] rounded-xl text-[#333333] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] cursor-pointer"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All Categories' ? 'Tất cả danh mục' : cat}
                </option>
              ))}
            </select>
          </div>

          {/* Sort By Dropdown */}
          <div className="flex items-center gap-1.5 text-xs text-[#555555]">
            <span className="font-medium hidden sm:inline">Sắp xếp:</span>
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value)}
              className="px-2.5 py-2 text-xs sm:text-sm bg-white border border-[#E5E2DA] rounded-xl text-[#333333] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] cursor-pointer"
            >
              <option value="NEWEST">Mới nhất</option>
              <option value="PRICE_DESC">Giá: Cao đến Thấp</option>
              <option value="PRICE_ASC">Giá: Thấp đến Cao</option>
              <option value="STOCK_DESC">Tồn kho: Nhiều đến Ít</option>
              <option value="STOCK_ASC">Tồn kho: Ít đến Nhiều</option>
              <option value="BEST_SELLING">Bán chạy nhất</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  )
}
