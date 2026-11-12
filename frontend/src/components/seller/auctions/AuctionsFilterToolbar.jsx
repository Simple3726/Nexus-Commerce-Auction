import Icon from '../../common/Icon'
import { AUCTION_CATEGORIES, formatAuctionCategoryVi } from '../../../api/seller/auctions'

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

  return (
    <div className="bg-white border border-[#E5E2DA] rounded-2xl shadow-sm overflow-hidden">
      {/* Top Status Tabs */}
      <div className="flex items-center overflow-x-auto scrollbar-none border-b border-[#E5E2DA] px-4 pt-2 gap-1 sm:gap-2">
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
                  : 'border-transparent text-[#666666] hover:text-[#1A1A1A] hover:border-[#D1CDC3]'
              }`}
            >
              {tab.hasLiveDot && (
                <span
                  className={`w-2 h-2 rounded-full ${
                    isActive ? 'bg-[#E46E2E]' : 'bg-emerald-500 animate-pulse'
                  }`}
                />
              )}
              <span>{tab.label}</span>
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full font-bold transition-all ${
                  isActive
                    ? 'bg-[#E46E2E] text-white shadow-xs'
                    : 'bg-[#FAF9F5] border border-[#E5E2DA] text-[#666666]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          )
        })}
      </div>

      {/* Filter & Search Bar */}
      <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#FCFBF8]">
        {/* Search Input Bar */}
        <div className="relative flex-1 max-w-md">
          <Icon name="search" className="size-4 absolute left-3 top-2.5 text-[#888888]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm theo mã lô, tiêu đề, mã SKU hoặc người dẫn đầu..."
            className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-white border border-[#E5E2DA] rounded-xl text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-all"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 top-2.5 text-[#999999] hover:text-[#444444] cursor-pointer"
              title="Xóa tìm kiếm"
            >
              <Icon name="close" className="size-4" />
            </button>
          )}
        </div>

        {/* Category & Sorting Controls */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          {/* Category Dropdown */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[#666666] font-medium hidden sm:inline">Danh mục:</span>
            <select
              value={selectedCategory}
              onChange={(e) => onCategoryChange(e.target.value)}
              className="px-2.5 py-2 text-xs sm:text-sm bg-white border border-[#E5E2DA] rounded-xl text-[#333333] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] cursor-pointer"
            >
              {AUCTION_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {formatAuctionCategoryVi(cat)}
                </option>
              ))}
            </select>
          </div>

          {/* Sort By Dropdown */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[#666666] font-medium hidden sm:inline">Sắp xếp:</span>
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value)}
              className="px-2.5 py-2 text-xs sm:text-sm bg-white border border-[#E5E2DA] rounded-xl text-[#333333] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] cursor-pointer"
            >
              <option value="ending_soon">Sắp kết thúc nhất</option>
              <option value="highest_bid">Giá đặt hiện tại cao nhất</option>
              <option value="most_bids">Nhiều lượt đặt giá nhất</option>
              <option value="price_low">Giá khởi điểm: Thấp đến cao</option>
              <option value="newest">Mới đăng nhất</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  )
}
