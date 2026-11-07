import Icon from '../../common/Icon'
import { AUCTION_CATEGORIES } from '../../../api/seller/auctions'

export const AUCTION_CATEGORY_LABELS_VI = {
  'All Categories': 'Tất cả danh mục',
  Watches: 'Đồng hồ cao cấp',
  'Luxury Bags': 'Túi xách xa xỉ',
  'Art & Collectibles': 'Nghệ thuật & Sưu tầm',
  Sneakers: 'Giày phiên bản giới hạn',
  Electronics: 'Thiết bị điện tử',
  Audio: 'Thiết bị âm thanh',
  Cameras: 'Máy ảnh & Ống kính',
  Jewelry: 'Trang sức & Đá quý',
  Fashion: 'Thời trang thiết kế',
  Collectibles: 'Vật phẩm sưu tầm',
  Antiques: 'Đồ cổ quý hiếm',
}

export function formatAuctionCategoryVi(cat) {
  if (!cat) return 'Khác'
  return AUCTION_CATEGORY_LABELS_VI[cat] || cat
}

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
    <div className="bg-white border border-[#E5E2DA] rounded-xl p-4 shadow-xs space-y-3.5">
      {/* Upper Filter Row: Status Tabs & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Status Tab Group */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 lg:pb-0">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#1A1A1A] text-white shadow-2xs'
                    : 'bg-[#FAF9F5] text-[#555555] hover:bg-[#F2EFE9] hover:text-[#1A1A1A] border border-[#E5E2DA]'
                }`}
              >
                {tab.hasLiveDot && (
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isActive ? 'bg-emerald-400' : 'bg-emerald-500 animate-pulse'
                    }`}
                  />
                )}
                <span>{tab.label}</span>
                <span
                  className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    isActive ? 'bg-white/20 text-white' : 'bg-[#E5E2DA] text-[#666666]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}
        </div>

        {/* Category & Sorting Controls */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          {/* Category Dropdown */}
          <select
            value={selectedCategory}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="text-xs bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg px-2.5 py-1.5 text-[#222222] font-medium focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] cursor-pointer"
          >
            {AUCTION_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {formatAuctionCategoryVi(cat)}
              </option>
            ))}
          </select>

          {/* Sort By Dropdown */}
          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value)}
            className="text-xs bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg px-2.5 py-1.5 text-[#222222] font-medium focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] cursor-pointer"
          >
            <option value="ending_soon">Sắp kết thúc nhất</option>
            <option value="highest_bid">Giá đặt hiện tại cao nhất</option>
            <option value="most_bids">Nhiều lượt đặt giá nhất</option>
            <option value="price_low">Giá khởi điểm: Thấp đến cao</option>
            <option value="newest">Mới đăng nhất</option>
          </select>
        </div>
      </div>

      {/* Search Input Bar */}
      <div className="relative w-full">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#737373]">
          <Icon name="search" className="size-4" />
        </div>
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Tìm theo mã lô, tiêu đề, mã SKU hoặc người dẫn đầu..."
          className="w-full pl-9 pr-10 py-2 text-xs bg-[#FAF9F5] hover:bg-white focus:bg-white border border-[#E5E2DA] rounded-lg text-[#222222] placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition-all"
        />
        {searchTerm && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#737373] hover:text-[#222222] cursor-pointer"
            title="Xóa tìm kiếm"
          >
            <Icon name="close" className="size-4" />
          </button>
        )}
      </div>
    </div>
  )
}
