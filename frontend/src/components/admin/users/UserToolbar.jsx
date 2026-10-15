import React, { useEffect, useRef, useState } from 'react'

export default function UserToolbar({
  searchQuery,
  onSearchChange,
  roleFilter,
  onRoleFilterChange,
  statusFilter,
  onStatusFilterChange,
  genderFilter,
  onGenderFilterChange,
  onResetFilters,
  onExportCsv,
  onCreateUser,
}) {
  const searchInputRef = useRef(null)
  const [isMoreFiltersOpen, setIsMoreFiltersOpen] = useState(false)

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        searchInputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <section className="bg-white border border-[#E5E5E0] rounded-xl p-3 sm:p-4 mb-4 sm:mb-5 shadow-2xs">
      <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 sm:gap-4">
        {/* Left Side: Search & Filter Controls */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
          {/* Comprehensive Search Input */}
          <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[240px] sm:max-w-md">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] sm:text-[20px] text-[#434343] pointer-events-none">
              search
            </span>
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by name, email, or phone..."
              className="w-full bg-[#FAF9F5] border border-[#E5E5E0] focus:border-[#222222] focus:bg-white text-xs sm:text-sm text-[#222222] placeholder-[#434343]/60 pl-9 pr-12 sm:pr-14 py-2 rounded-lg outline-none transition-all"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#E5E5E0] bg-white text-[9px] sm:text-[10px] font-semibold text-[#434343] select-none pointer-events-none">
              <span>⌘</span>
              <span>K</span>
            </div>
          </div>

          {/* Filter Dropdowns Grid / Row */}
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:flex-wrap">
            {/* Role Filter */}
            <div className="relative">
              <select
                value={roleFilter}
                onChange={(e) => onRoleFilterChange(e.target.value)}
                className="w-full sm:w-auto appearance-none bg-white border border-[#E5E5E0] hover:border-[#7e7576] text-xs font-medium text-[#222222] pl-3 pr-7 py-2 rounded-lg outline-none cursor-pointer transition-colors"
              >
                <option value="all">All Roles</option>
                <option value="admin">Admin</option>
                <option value="seller">Seller</option>
                <option value="buyer">Buyer</option>
                <option value="support">Support</option>
              </select>
              <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[16px] text-[#434343] pointer-events-none">
                expand_more
              </span>
            </div>

            {/* Status Filter */}
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => onStatusFilterChange(e.target.value)}
                className="w-full sm:w-auto appearance-none bg-white border border-[#E5E5E0] hover:border-[#7e7576] text-xs font-medium text-[#222222] pl-3 pr-7 py-2 rounded-lg outline-none cursor-pointer transition-colors"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="pending">Pending KYC</option>
              </select>
              <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[16px] text-[#434343] pointer-events-none">
                expand_more
              </span>
            </div>

            {/* Gender Filter */}
            <div className="relative">
              <select
                value={genderFilter}
                onChange={(e) => onGenderFilterChange(e.target.value)}
                className="w-full sm:w-auto appearance-none bg-white border border-[#E5E5E0] hover:border-[#7e7576] text-xs font-medium text-[#222222] pl-3 pr-7 py-2 rounded-lg outline-none cursor-pointer transition-colors"
              >
                <option value="all">All Genders</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
              <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[16px] text-[#434343] pointer-events-none">
                expand_more
              </span>
            </div>

            {/* More Filters Toggle */}
            <button
              type="button"
              onClick={() => setIsMoreFiltersOpen((prev) => !prev)}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 border rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                isMoreFiltersOpen
                  ? 'border-[#222222] bg-[#FAF9F5] text-[#222222]'
                  : 'border-[#E5E5E0] hover:bg-[#FAF9F5] text-[#434343] hover:text-[#222222]'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">tune</span>
              <span>Filters</span>
            </button>

            {/* Reset Button */}
            <button
              type="button"
              onClick={onResetFilters}
              className="col-span-2 sm:col-span-1 px-2.5 py-1.5 text-xs font-medium text-[#434343] hover:text-[#222222] transition-colors underline-offset-4 hover:underline text-center cursor-pointer"
            >
              Reset
            </button>
          </div>
        </div>

        {/* Right Side Actions */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#E5E5E0]">
          <button
            type="button"
            onClick={onExportCsv}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2 border border-[#434343] hover:bg-[#FAF9F5] rounded-lg text-xs font-semibold text-[#434343] hover:text-[#222222] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onCreateUser}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 bg-[#E46E2E] hover:bg-[#D25E1F] active:bg-[#C05413] text-white rounded-lg text-xs font-bold transition-all shadow-sm hover:shadow cursor-pointer whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]">person_add</span>
            <span>+ Create User</span>
          </button>
        </div>
      </div>

      {/* Collapsible More Filters Panel */}
      {isMoreFiltersOpen && (
        <div className="mt-3 pt-3 border-t border-[#E5E5E0] flex flex-wrap items-center gap-2 text-xs text-[#434343] animate-in fade-in duration-150">
          <span className="font-semibold text-[#222222] mr-1">Quick Filters:</span>
          <button
            type="button"
            onClick={() => onStatusFilterChange('active')}
            className="px-2.5 py-1 rounded-full border border-[#E5E5E0] hover:border-[#222222] bg-[#FAF9F5] text-xs cursor-pointer"
          >
            Active Only
          </button>
          <button
            type="button"
            onClick={() => onRoleFilterChange('seller')}
            className="px-2.5 py-1 rounded-full border border-amber-200 text-amber-800 bg-amber-50 hover:bg-amber-100 text-xs cursor-pointer"
          >
            Sellers (Enterprise)
          </button>
          <button
            type="button"
            onClick={() => onStatusFilterChange('pending')}
            className="px-2.5 py-1 rounded-full border border-purple-200 text-purple-800 bg-purple-50 hover:bg-purple-100 text-xs cursor-pointer"
          >
            KYC Pending
          </button>
          <button
            type="button"
            onClick={() => onStatusFilterChange('suspended')}
            className="px-2.5 py-1 rounded-full border border-rose-200 text-rose-800 bg-rose-50 hover:bg-rose-100 text-xs cursor-pointer"
          >
            Suspended
          </button>
        </div>
      )}
    </section>
  )
}
