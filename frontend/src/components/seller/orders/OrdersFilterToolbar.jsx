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
    { id: 'ALL', label: 'All Orders', count: stats.totalOrders },
    {
      id: 'PENDING',
      label: 'Pending Action',
      count: stats.pendingConfirmation,
      badgeColor: 'bg-amber-100 text-amber-800',
    },
    {
      id: 'READY_TO_SHIP',
      label: 'Awaiting Pickup',
      count: stats.readyToShip,
      badgeColor: 'bg-blue-100 text-blue-800',
    },
    { id: 'IN_TRANSIT', label: 'In Transit', count: stats.inTransit },
    { id: 'DELIVERED', label: 'Delivered', count: stats.delivered },
    { id: 'CANCELLED_RETURN', label: 'Cancelled / Returned', count: stats.cancelledReturns },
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
            placeholder="Search by Order ID (#NX-...), buyer name, tracking no, or product..."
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
            <span className="text-xs text-[#737373]">Type:</span>
            <select
              value={selectedType}
              onChange={(e) => onTypeChange(e.target.value)}
              className="text-xs font-semibold text-[#222222] bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Order Types</option>
              <option value="AUCTION_WIN">Auction Won</option>
              <option value="RETAIL_BUY">Buy Now (Retail)</option>
            </select>
          </div>

          {/* Carrier Filter */}
          <div className="flex items-center gap-1.5 bg-white border border-[#DDD8CE] rounded-lg px-2.5 py-1.5 shadow-xs">
            <span className="text-xs text-[#737373]">Carrier:</span>
            <select
              value={selectedCarrier}
              onChange={(e) => onCarrierChange(e.target.value)}
              className="text-xs font-semibold text-[#222222] bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Carriers</option>
              <option value="GHN">GHN Express</option>
              <option value="GHTK">GHTK</option>
              <option value="Viettel">Viettel Post</option>
              <option value="DHL">DHL Express</option>
            </select>
          </div>

          {/* Sort By */}
          <div className="flex items-center gap-1.5 bg-white border border-[#DDD8CE] rounded-lg px-2.5 py-1.5 shadow-xs">
            <span className="text-xs text-[#737373]">Sort by:</span>
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value)}
              className="text-xs font-semibold text-[#222222] bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="NEWEST">Newest</option>
              <option value="OLDEST">Oldest</option>
              <option value="SLA_URGENT">SLA Urgency</option>
              <option value="PRICE_DESC">Highest Value</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
