import { useEffect, useRef } from 'react'

export default function AuditToolbar({
  searchQuery,
  onSearchChange,
  categoryFilter,
  onCategoryFilterChange,
  actorFilter,
  onActorFilterChange,
  recordTypeFilter,
  onRecordTypeFilterChange,
  dateRangeFilter,
  onDateRangeFilterChange,
  onVerifyIntegrity,
  onExportCsv,
  onRefresh,
}) {
  const searchInputRef = useRef(null)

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

  return (
    <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-[#efeeea] shadow-xs">
      {/* Search & Filter Controls */}
      <div className="flex flex-1 flex-wrap items-center gap-2">
        {/* Search with ⌘K */}
        <div className="relative flex-1 min-w-[260px] max-w-md">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#5f5e5e] text-[18px]">
            search
          </span>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search audit logs by action, user ID, or IP address..."
            className="w-full bg-[#f4f4f0] text-[#1b1c1a] placeholder:text-[#5f5e5e] pl-9 pr-14 py-2 rounded-lg text-xs outline-none focus:bg-[#efeeea] focus:ring-1 focus:ring-black transition-colors"
          />
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center pointer-events-none">
            <kbd className="px-1.5 py-0.5 rounded bg-[#e3e2df] text-[#5f5e5e] text-[10px] font-mono font-medium">
              ⌘K
            </kbd>
          </div>
        </div>

        {/* Dropdowns */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Category Dropdown */}
          <div className="relative">
            <select
              value={categoryFilter}
              onChange={(e) => onCategoryFilterChange(e.target.value)}
              className="appearance-none bg-[#f4f4f0] hover:bg-[#efeeea] text-[#1b1c1a] text-xs pl-3 pr-8 py-2 rounded-lg outline-none cursor-pointer transition-colors"
            >
              <option value="all">All Categories</option>
              <option value="auth">User Authentication &amp; RBAC</option>
              <option value="order">Order Lifecycle</option>
              <option value="payment">Payment &amp; Escrow</option>
              <option value="auction">Live Auction Broker</option>
              <option value="rbac">Role &amp; Permission Shift</option>
            </select>
            <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[#5f5e5e] text-[16px] pointer-events-none">
              expand_more
            </span>
          </div>

          {/* Actor Dropdown */}
          <div className="relative">
            <select
              value={actorFilter}
              onChange={(e) => onActorFilterChange(e.target.value)}
              className="appearance-none bg-[#f4f4f0] hover:bg-[#efeeea] text-[#1b1c1a] text-xs pl-3 pr-8 py-2 rounded-lg outline-none cursor-pointer transition-colors"
            >
              <option value="all">All Actors</option>
              <option value="Superuser">Superuser</option>
              <option value="System Daemon">System Daemon</option>
              <option value="Merchant">Merchant</option>
              <option value="Collector">Collector</option>
              <option value="Buyer">Buyer</option>
            </select>
            <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[#5f5e5e] text-[16px] pointer-events-none">
              expand_more
            </span>
          </div>

          {/* Record Immutability Filter */}
          <div className="relative">
            <select
              value={recordTypeFilter}
              onChange={(e) => onRecordTypeFilterChange(e.target.value)}
              className="appearance-none bg-[#f4f4f0] hover:bg-[#efeeea] text-[#1b1c1a] text-xs pl-3 pr-8 py-2 rounded-lg outline-none cursor-pointer transition-colors"
            >
              <option value="all">All Records (Verified Immutable)</option>
              <option value="consensus">Consensus Stamped</option>
              <option value="notarized">Cross-Notarized</option>
            </select>
            <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[#5f5e5e] text-[16px] pointer-events-none">
              expand_more
            </span>
          </div>

          {/* Date Range Dropdown */}
          <div className="relative">
            <select
              value={dateRangeFilter}
              onChange={(e) => onDateRangeFilterChange(e.target.value)}
              className="appearance-none bg-[#f4f4f0] hover:bg-[#efeeea] text-[#1b1c1a] text-xs pl-3 pr-8 py-2 rounded-lg outline-none cursor-pointer transition-colors"
            >
              <option value="7d">Last 7 Days</option>
              <option value="today">Today</option>
              <option value="30d">Last 30 Days</option>
              <option value="q2">Fiscal Quarter (Q2)</option>
              <option value="custom">Custom RFC3339 Range</option>
            </select>
            <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[#5f5e5e] text-[16px] pointer-events-none">
              calendar_today
            </span>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-2 self-end lg:self-auto shrink-0">
        <button
          type="button"
          onClick={onVerifyIntegrity}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#f4f4f0] hover:bg-[#efeeea] text-[#1b1c1a] text-xs font-semibold transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px] text-emerald-700">
            verified
          </span>
          <span className="hidden sm:inline">Verify Ledger Integrity</span>
          <span className="sm:hidden">Verify</span>
        </button>

        <button
          type="button"
          onClick={onExportCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E46E2E] hover:opacity-90 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">file_download</span>
          <span>Export Audit Records</span>
        </button>

        <button
          type="button"
          onClick={onRefresh}
          className="p-2 rounded-lg bg-[#f4f4f0] hover:bg-[#efeeea] text-[#1b1c1a] transition-colors cursor-pointer"
          title="Refresh Feed"
          aria-label="Refresh Feed"
        >
          <span className="material-symbols-outlined text-[18px]">sync</span>
        </button>
      </div>
    </div>
  )
}
