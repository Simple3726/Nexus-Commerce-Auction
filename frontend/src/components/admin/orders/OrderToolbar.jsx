import { useRef, useEffect } from 'react'

export default function OrderToolbar({
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  typeFilter,
  onTypeFilterChange,
  selectedCount,
  totalFiltered,
  onResetFilters,
  onBatchAction,
}) {
  const searchInputRef = useRef(null)

  // ⌘K / Ctrl+K focus
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (searchInputRef.current) {
          searchInputRef.current.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const hasActiveFilters =
    searchQuery.trim() !== '' || statusFilter !== 'all' || typeFilter !== 'all'

  return (
    <div className="bg-white p-4 rounded-2xl border border-[#efeeea] shadow-xs flex flex-col gap-3">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[280px]">
          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[18px] text-[#574239]">
            search
          </span>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search order ID (#NX-...), buyer, seller, tracking number, or SKU..."
            className="w-full pl-10 pr-16 py-2.5 text-xs text-[#1b1c1a] bg-[#faf9f5] border border-[#e3e2df] rounded-xl focus:outline-none focus:border-[#E46E2E] focus:bg-white transition-colors placeholder:text-[#999]"
          />
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 pointer-events-none">
            <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono text-[#574239] bg-white border border-[#e3e2df] rounded shadow-2xs">
              ⌘K
            </kbd>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Status Filter */}
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
              className="appearance-none pl-3 pr-8 py-2 text-xs font-medium text-[#1b1c1a] bg-[#faf9f5] border border-[#e3e2df] rounded-xl focus:outline-none focus:border-[#E46E2E] cursor-pointer"
            >
              <option value="all">All Order Statuses</option>
              <option value="ESCROW_HELD">Escrow Secured</option>
              <option value="READY_TO_SHIP">Ready To Ship</option>
              <option value="IN_TRANSIT">In Transit</option>
              <option value="DELIVERED">Delivered &amp; Settled</option>
              <option value="DISPUTED">Disputed / Frozen</option>
            </select>
            <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-[16px] text-[#574239] pointer-events-none">
              expand_more
            </span>
          </div>

          {/* Type Filter */}
          <div className="relative">
            <select
              value={typeFilter}
              onChange={(e) => onTypeFilterChange(e.target.value)}
              className="appearance-none pl-3 pr-8 py-2 text-xs font-medium text-[#1b1c1a] bg-[#faf9f5] border border-[#e3e2df] rounded-xl focus:outline-none focus:border-[#E46E2E] cursor-pointer"
            >
              <option value="all">All Order Types</option>
              <option value="AUCTION_WIN">Auction Win</option>
              <option value="RETAIL_BUY">Retail Buy Now</option>
            </select>
            <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 text-[16px] text-[#574239] pointer-events-none">
              expand_more
            </span>
          </div>

          {/* Reset Filters */}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100/70 rounded-xl transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">clear_all</span>
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Secondary Bar: Selection actions & summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[#f4f4f0] text-xs text-[#574239]">
        <div className="flex items-center gap-2">
          <span>
            Showing <strong className="text-[#1b1c1a]">{totalFiltered}</strong> matching orders
          </span>
          {selectedCount > 0 && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#1b1c1a] text-white font-medium text-[11px]">
              {selectedCount} selected
            </span>
          )}
        </div>

        {selectedCount > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onBatchAction('release')}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold text-xs transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">verified</span>
              <span>Batch Release Escrow</span>
            </button>

            <button
              type="button"
              onClick={() => onBatchAction('freeze')}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 font-semibold text-xs transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">ac_unit</span>
              <span>Freeze Funds</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
