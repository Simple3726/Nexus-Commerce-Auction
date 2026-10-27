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
    { id: 'ALL', label: 'All Products', count: stats.total },
    {
      id: 'ACTIVE',
      label: 'Active',
      count: stats.active,
      badgeColor: 'bg-emerald-100 text-emerald-800',
    },
    {
      id: 'AUCTION',
      label: 'In Auction',
      count: stats.inAuction,
      badgeColor: 'bg-orange-100 text-[#E46E2E]',
    },
    {
      id: 'LOW_STOCK',
      label: 'Low Stock',
      count: stats.lowStock,
      badgeColor: 'bg-amber-100 text-amber-800',
    },
    {
      id: 'OUT_OF_STOCK',
      label: 'Out of Stock',
      count: stats.outOfStock,
      badgeColor: 'bg-red-100 text-red-700',
    },
    {
      id: 'DRAFT',
      label: 'Draft',
      count: stats.draft,
      badgeColor: 'bg-neutral-100 text-neutral-700',
    },
  ]

  return (
    <div className="bg-white border border-[#E5E2DA] rounded-xl shadow-xs overflow-hidden">
      {/* Primary Status Tabs */}
      <div className="flex items-center overflow-x-auto scrollbar-none border-b border-[#E5E2DA] px-4 pt-1">
        <div className="flex gap-1 sm:gap-2">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`relative flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-medium border-b-2 whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? 'border-[#E46E2E] text-[#E46E2E] font-semibold'
                    : 'border-transparent text-[#666666] hover:text-[#1A1A1A] hover:border-[#DDD8CE]'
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
      <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#FCFBF8]/80">
        {/* Search Input Box */}
        <div className="relative flex-1 max-w-md">
          <Icon
            name="search"
            className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#888888] pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by product name, SKU..."
            className="w-full pl-9 pr-8 py-2 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#222222] placeholder:text-[#999999] focus:bg-white focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] shadow-2xs transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#999999] hover:text-[#444444] p-1 cursor-pointer"
              title="Clear search"
            >
              <Icon name="close" className="size-3.5" />
            </button>
          )}
        </div>

        {/* Dropdowns Row: Category & Sort */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Category Dropdown */}
          <div className="flex items-center gap-1.5 text-xs text-[#555555]">
            <span className="font-medium hidden sm:inline">Category:</span>
            <select
              value={selectedCategory}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="px-3 py-2 text-xs bg-[#FAF9F5] hover:bg-white border border-[#DDD8CE] rounded-lg text-[#333333] font-medium focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] shadow-2xs transition-all cursor-pointer"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Sort By Dropdown */}
          <div className="flex items-center gap-1.5 text-xs text-[#555555]">
            <span className="font-medium hidden sm:inline">Sort by:</span>
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value)}
              className="px-3 py-2 text-xs bg-[#FAF9F5] hover:bg-white border border-[#DDD8CE] rounded-lg text-[#333333] font-medium focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] shadow-2xs transition-all cursor-pointer"
            >
              <option value="NEWEST">Newest</option>
              <option value="PRICE_DESC">Price: High to Low</option>
              <option value="PRICE_ASC">Price: Low to High</option>
              <option value="STOCK_DESC">Stock: High to Low</option>
              <option value="STOCK_ASC">Stock: Low to High</option>
              <option value="BEST_SELLING">Best Selling</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  )
}
