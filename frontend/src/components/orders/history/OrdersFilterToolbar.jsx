/**
 * OrdersFilterToolbar Component
 * Filter, search, and sorting controls with active filter chips
 */

export const OrdersFilterToolbar = ({
  searchTerm,
  onSearchChange,
  statusFilter,
  onStatusChange,
  timeframeFilter,
  onTimeframeChange,
  sortFilter,
  onSortChange,
  onResetFilters,
}) => {
  return (
    <section className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-4 mb-6 shadow-2xs">
      {/* Top Filter Bar: Search + Dropdowns */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        {/* Search Input */}
        <div className="relative flex-1">
          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none text-[1.2rem]">
            search
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by Order ID, Lot #, or item title..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-surface border border-surface-container-high rounded-lg focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary placeholder:text-secondary text-on-surface transition-all"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-sm">close</span>
            </button>
          )}
        </div>

        {/* Filter Dropdowns Cluster */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Status filter */}
          <div className="flex items-center gap-1.5 px-3 py-2 bg-surface border border-surface-container-high rounded-lg text-sm text-on-surface">
            <span className="text-secondary text-xs font-medium">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => onStatusChange(e.target.value)}
              className="bg-transparent text-on-surface font-medium focus:outline-none text-xs sm:text-sm cursor-pointer border-none p-0 pr-4"
            >
              <option value="all">All Statuses</option>
              <option value="in_transit">In Transit</option>
              <option value="delivered">Delivered</option>
              <option value="winning">Winning</option>
              <option value="outbid">Outbid</option>
              <option value="pending_payment">Pending Payment</option>
            </select>
          </div>

          {/* Timeframe filter */}
          <div className="flex items-center gap-1.5 px-3 py-2 bg-surface border border-surface-container-high rounded-lg text-sm text-on-surface">
            <span className="text-secondary text-xs font-medium">Period:</span>
            <select
              value={timeframeFilter}
              onChange={(e) => onTimeframeChange(e.target.value)}
              className="bg-transparent text-on-surface font-medium focus:outline-none text-xs sm:text-sm cursor-pointer border-none p-0 pr-4"
            >
              <option value="30_days">Last 30 Days</option>
              <option value="3_months">Past 3 Months</option>
              <option value="2025">2025 History</option>
              <option value="all_time">All-Time Archive</option>
            </select>
          </div>

          {/* Sort filter */}
          <div className="flex items-center gap-1.5 px-3 py-2 bg-surface border border-surface-container-high rounded-lg text-sm text-on-surface">
            <span className="text-secondary text-xs font-medium">Sort:</span>
            <select
              value={sortFilter}
              onChange={(e) => onSortChange(e.target.value)}
              className="bg-transparent text-on-surface font-medium focus:outline-none text-xs sm:text-sm cursor-pointer border-none p-0 pr-4"
            >
              <option value="recent">Most Recent First</option>
              <option value="highest_value">Highest Value First</option>
              <option value="ending_soon">Auction Ending Soonest</option>
            </select>
          </div>
        </div>
      </div>

      {/* Active Filter Pill Badges */}
      <div className="flex items-center flex-wrap gap-2 pt-3 mt-3 border-t border-surface-container-high text-xs">
        <span className="text-secondary font-medium">Active Filters:</span>

        {timeframeFilter && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container text-on-surface border border-surface-container-high">
            <span>
              Timeframe:{' '}
              <strong className="font-semibold">
                {timeframeFilter === '30_days'
                  ? 'Last 30 Days'
                  : timeframeFilter === '3_months'
                  ? 'Past 3 Months'
                  : timeframeFilter === '2025'
                  ? '2025 History'
                  : 'All-Time Archive'}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => onTimeframeChange('30_days')}
              className="hover:text-primary transition-colors flex items-center cursor-pointer"
              title="Reset timeframe"
            >
              <span className="material-symbols-outlined text-[13px]">close</span>
            </button>
          </span>
        )}

        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container text-on-surface border border-surface-container-high">
          <span>
            Scope: <strong className="font-semibold">Auctions &amp; Store Purchases</strong>
          </span>
          <button
            type="button"
            className="hover:text-primary transition-colors flex items-center cursor-pointer"
            title="Scope fixed to all acquisitions"
          >
            <span className="material-symbols-outlined text-[13px]">close</span>
          </button>
        </span>

        {statusFilter !== 'all' && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
            <span>
              Status: <strong className="font-semibold capitalize">{statusFilter.replace('_', ' ')}</strong>
            </span>
            <button
              type="button"
              onClick={() => onStatusChange('all')}
              className="hover:text-primary-dark transition-colors flex items-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[13px]">close</span>
            </button>
          </span>
        )}

        {searchTerm && (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container text-on-surface border border-surface-container-high">
            <span>Query: &ldquo;{searchTerm}&rdquo;</span>
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="hover:text-primary transition-colors flex items-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[13px]">close</span>
            </button>
          </span>
        )}

        <button
          type="button"
          onClick={onResetFilters}
          className="text-primary hover:underline text-xs font-semibold ml-2 cursor-pointer"
        >
          Reset all filters
        </button>
      </div>
    </section>
  );
};
