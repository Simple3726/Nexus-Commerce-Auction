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
      {/* Primary Toolbar Card */}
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
                        : 'bg-[#F2EFE9] text-[#666666]'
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
              className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#888888] pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Tìm theo tên sản phẩm, mã SKU hoặc danh mục..."
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-white border border-[#E5E2DA] rounded-xl text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#999999] hover:text-[#444444] p-1 cursor-pointer"
                title="Xóa từ khóa tìm kiếm"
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
                <option value="ALL_CATEGORIES">Tất cả danh mục</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Sort Dropdown */}
            <div className="flex items-center gap-1.5 text-xs text-[#555555]">
              <span className="font-medium hidden sm:inline">Sắp xếp:</span>
              <select
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value)}
                className="px-2.5 py-2 text-xs sm:text-sm bg-white border border-[#E5E2DA] rounded-xl text-[#333333] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] cursor-pointer"
              >
                <option value="LOWEST_STOCK">Tồn kho thấp nhất (Ưu tiên)</option>
                <option value="HIGHEST_STOCK">Tồn kho cao nhất</option>
                <option value="HIGHEST_VALUE">Giá trị tồn kho (Cao đến thấp)</option>
                <option value="NAME_ASC">Tên sản phẩm (A-Z)</option>
                <option value="SKU_ASC">Mã SKU</option>
              </select>
            </div>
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
