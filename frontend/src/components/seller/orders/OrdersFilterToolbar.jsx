import Icon from '../../common/Icon';

export function OrdersFilterToolbar({
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  selectedType,
  onTypeChange,
  selectedCarrier,
  onCarrierChange,
  sortBy,
  onSortChange,
  stats,
}) {
  const tabs = [
    { id: 'ALL', label: 'Tất cả đơn', count: stats.totalOrders },
    {
      id: 'PAID',
      label: 'Chờ xác nhận',
      count: stats.pendingConfirmation || 0,
      badgeColor: 'bg-amber-100 text-amber-800',
    },
    {
      id: 'CONFIRMED',
      label: 'Chờ tạo vận đơn',
      count: stats.readyToShip || 0,
      badgeColor: 'bg-blue-100 text-blue-800',
    },
    {
      id: 'PROCESSING',
      label: 'Chờ GHN lấy',
      count: stats.processing || 0,
      badgeColor: 'bg-purple-100 text-purple-800',
    },
    { id: 'SHIPPED', label: 'Đang giao', count: stats.inTransit || 0, badgeColor: 'bg-orange-100 text-orange-800' },
    { id: 'DELIVERED', label: 'Đã giao', count: stats.delivered || 0, badgeColor: 'bg-emerald-100 text-emerald-800' },
    { id: 'CANCELLED', label: 'Đã hủy', count: stats.cancelledReturns || 0, badgeColor: 'bg-rose-100 text-rose-800' },
  ];

  return (
    <div className="bg-white border border-[#E5E2DA] rounded-2xl shadow-sm overflow-hidden">
      {/* Primary Status Tabs */}
      <div className="flex items-center overflow-x-auto scrollbar-none border-b border-[#E5E2DA] px-4 pt-2">
        <div className="flex gap-1 sm:gap-2">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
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
            );
          })}
        </div>
      </div>

      {/* Filter and Search Secondary Bar */}
      <div className="p-3.5 sm:p-4 bg-[#FAF9F5]/60 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 max-w-lg">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#737373]">
            <Icon name="search" className="size-4 text-[#737373]" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm theo mã đơn (#NX-...), tên khách, mã vận đơn, sản phẩm..."
            className="w-full pl-9 pr-9 py-2 text-xs sm:text-sm bg-white border border-[#DDD8CE] rounded-lg text-[#222222] placeholder-[#888888] focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#999999] hover:text-[#222222] cursor-pointer"
            >
              <Icon name="close" className="size-4" />
            </button>
          )}
        </div>

        {/* Filter Dropdowns */}
        <div className="flex items-center gap-2.5 flex-wrap sm:flex-nowrap">
          {/* Order Type Filter */}
          <div className="flex items-center gap-1.5 bg-white border border-[#DDD8CE] rounded-lg px-2.5 py-1.5 shadow-xs">
            <span className="text-xs text-[#737373]">Hình thức:</span>
            <select
              value={selectedType}
              onChange={(e) => onTypeChange(e.target.value)}
              className="text-xs font-semibold text-[#222222] bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="ALL">Tất cả hình thức</option>
              <option value="AUCTION_WIN">Đấu giá thắng</option>
              <option value="RETAIL_BUY">Mua trực tiếp</option>
            </select>
          </div>

          {/* Carrier Filter */}
          <div className="flex items-center gap-1.5 bg-white border border-[#DDD8CE] rounded-lg px-2.5 py-1.5 shadow-xs">
            <span className="text-xs text-[#737373]">ĐVVC:</span>
            <select
              value={selectedCarrier}
              onChange={(e) => onCarrierChange(e.target.value)}
              className="text-xs font-semibold text-[#222222] bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="ALL">Tất cả ĐVVC</option>
              <option value="GHN">Giao Hàng Nhanh (GHN)</option>
            </select>
          </div>

          {/* Sort By */}
          <div className="flex items-center gap-1.5 bg-white border border-[#DDD8CE] rounded-lg px-2.5 py-1.5 shadow-xs">
            <span className="text-xs text-[#737373]">Sắp xếp:</span>
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value)}
              className="text-xs font-semibold text-[#222222] bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="NEWEST">Mới nhất</option>
              <option value="OLDEST">Cũ nhất</option>
              <option value="PRICE_DESC">Giá trị cao nhất</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
