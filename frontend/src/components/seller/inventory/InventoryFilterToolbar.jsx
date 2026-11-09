import Icon from '../../common/Icon'

export function InventoryFilterToolbar({
  activeTab,
  onTabChange,
  stats,
  searchQuery,
  onSearchChange,
  categories,
  selectedCategory,
  onCategoryChange,
  sortBy,
  onSortChange,
  selectedCount = 0,
  onClearSelection,
  onQuickAddStock,
  onOpenBatchRestock,
}) {
  const tabs = [
    { id: 'ALL', label: 'Tất cả mặt hàng', count: stats.total },
    { id: 'IN_STOCK', label: 'Còn hàng', count: stats.inStock, color: 'text-emerald-700' },
    { id: 'LOW_STOCK', label: 'Cảnh báo sắp hết', count: stats.lowStock, color: 'text-amber-700' },
    { id: 'OUT_OF_STOCK', label: 'Hết hàng', count: stats.outOfStock, color: 'text-rose-700' },
  ]

  return (
    <div className="space-y-3">
      {/* Top Navigation Filter Tabs */}
      <div className="flex items-center justify-between border-b border-[#E5E2DA] overflow-x-auto scrollbar-none">
        <div className="flex items-center gap-1 min-w-max pb-px">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`relative flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium transition-colors cursor-pointer select-none ${
                  isActive
                    ? 'text-[#E46E2E] font-semibold border-b-2 border-[#E46E2E]'
                    : 'text-[#666666] hover:text-[#1A1A1A] hover:bg-[#FAF9F5]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 text-[10px] rounded-full font-bold ${
                    isActive
                      ? 'bg-orange-100 text-[#E46E2E]'
                      : 'bg-[#F0ECE1] text-[#737373]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-white border border-[#E5E2DA] rounded-xl p-3 shadow-xs">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[220px]">
          <Icon
            name="search"
            className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#888888] pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm theo tên sản phẩm, mã SKU hoặc danh mục..."
            className="w-full pl-9 pr-8 py-2 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#1A1A1A] placeholder-[#888888] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#888888] hover:text-[#333333] cursor-pointer"
              title="Xóa từ khóa tìm kiếm"
            >
              <Icon name="close" className="size-3.5" />
            </button>
          )}
        </div>

        {/* Dropdowns */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Category Filter */}
          <div className="relative">
            <select
              value={selectedCategory}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="appearance-none pl-3 pr-8 py-2 text-xs bg-[#FAF9F5] hover:bg-white border border-[#DDD8CE] rounded-lg text-[#333333] font-medium focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition-colors cursor-pointer"
            >
              <option value="ALL_CATEGORIES">Tất cả danh mục</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <Icon
              name="expand_more"
              className="absolute right-2 top-1/2 -translate-y-1/2 size-4 text-[#737373] pointer-events-none"
            />
          </div>

          {/* Sort By Dropdown */}
          <div className="relative">
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value)}
              className="appearance-none pl-3 pr-8 py-2 text-xs bg-[#FAF9F5] hover:bg-white border border-[#DDD8CE] rounded-lg text-[#333333] font-medium focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition-colors cursor-pointer"
            >
              <option value="LOWEST_STOCK">Sắp xếp: Tồn kho thấp nhất (Ưu tiên)</option>
              <option value="HIGHEST_STOCK">Sắp xếp: Tồn kho cao nhất</option>
              <option value="HIGHEST_VALUE">Sắp xếp: Giá trị tồn kho (Cao đến thấp)</option>
              <option value="NAME_ASC">Sắp xếp: Tên sản phẩm (A-Z)</option>
              <option value="SKU_ASC">Sắp xếp: Mã SKU</option>
            </select>
            <Icon
              name="sort"
              className="absolute right-2 top-1/2 -translate-y-1/2 size-4 text-[#737373] pointer-events-none"
            />
          </div>
        </div>
      </div>

      {/* Floating Bulk Selection Action Banner */}
      {selectedCount > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 bg-[#FFFBF7] border border-[#FDBA74] rounded-xl shadow-xs animate-in fade-in slide-in-from-top-1 duration-150">
          <div className="flex items-center gap-2">
            <span className="flex items-center justify-center w-5 h-5 bg-[#E46E2E] text-white rounded-full text-[11px] font-bold">
              {selectedCount}
            </span>
            <span className="text-xs font-semibold text-[#1A1A1A]">
              Đã chọn {selectedCount} mã SKU
            </span>
            <button
              type="button"
              onClick={onClearSelection}
              className="text-xs text-[#737373] hover:text-[#1A1A1A] underline cursor-pointer ml-1"
            >
              Bỏ chọn tất cả
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => onQuickAddStock(10)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#444444] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg transition-colors cursor-pointer"
            >
              <Icon name="add" className="size-3.5 text-[#E46E2E]" />
              <span>+10 mỗi mã</span>
            </button>

            <button
              type="button"
              onClick={() => onQuickAddStock(50)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#444444] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg transition-colors cursor-pointer"
            >
              <Icon name="add" className="size-3.5 text-[#E46E2E]" />
              <span>+50 mỗi mã</span>
            </button>

            <button
              type="button"
              onClick={onOpenBatchRestock}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition-colors cursor-pointer shadow-xs"
            >
              <Icon name="edit" className="size-3.5 text-white" />
              <span>Tùy chỉnh điều chỉnh hàng loạt</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
