import { useEffect, useRef, useState } from 'react'
import { Select } from '../../ui/select'
import { Button } from '../../ui/button'

const ROLE_OPTIONS = [
  { value: 'all', label: 'All Roles' },
  { value: 'admin', label: 'Admin' },
  { value: 'seller', label: 'Seller' },
  { value: 'buyer', label: 'Buyer' },
  { value: 'support', label: 'Support' },
]

const STATUS_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'pending', label: 'Pending KYC' },
]

const GENDER_OPTIONS = [
  { value: 'all', label: 'All Genders' },
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
]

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
    <section className="bg-white border border-[#E5E5E0] rounded-2xl p-3 sm:p-4 mb-4 sm:mb-5 shadow-xs">
      <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 sm:gap-4">
        {/* Left Side: Search & Filter Controls */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
          {/* Comprehensive Search Input */}
          <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[240px] sm:max-w-md">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] sm:text-[20px] text-[#434343]/70 pointer-events-none">
              search
            </span>
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by name, email, or phone..."
              className="w-full bg-[#FAF9F5] border border-[#E5E5E0] focus:border-[#222222] focus:bg-white text-xs sm:text-sm text-[#222222] placeholder-[#434343]/60 pl-9 pr-12 sm:pr-14 py-2 rounded-xl outline-none transition-all shadow-2xs"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-[#E5E5E0] bg-white text-[9px] sm:text-[10px] font-semibold text-[#434343] select-none pointer-events-none">
              <span>⌘</span>
              <span>K</span>
            </div>
          </div>

          {/* Filter Dropdowns Grid / Row */}
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:flex-wrap">
            {/* Role Filter */}
            <Select
              value={roleFilter}
              onValueChange={onRoleFilterChange}
              options={ROLE_OPTIONS}
              size="sm"
              className="w-full sm:w-[130px]"
              ariaLabel="Lọc theo vai trò"
            />

            {/* Status Filter */}
            <Select
              value={statusFilter}
              onValueChange={onStatusFilterChange}
              options={STATUS_OPTIONS}
              size="sm"
              className="w-full sm:w-[135px]"
              ariaLabel="Lọc theo trạng thái"
            />

            {/* Gender Filter */}
            <Select
              value={genderFilter}
              onValueChange={onGenderFilterChange}
              options={GENDER_OPTIONS}
              size="sm"
              className="w-full sm:w-[130px]"
              ariaLabel="Lọc theo giới tính"
            />

            {/* More Filters Toggle */}
            <Button
              type="button"
              variant={isMoreFiltersOpen ? 'default' : 'outline'}
              size="sm"
              onClick={() => setIsMoreFiltersOpen((prev) => !prev)}
              className={isMoreFiltersOpen ? 'bg-[#222222] text-white border-[#222222]' : ''}
            >
              <span className="material-symbols-outlined text-[16px]">tune</span>
              <span>Filters</span>
            </Button>

            {/* Reset Button */}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onResetFilters}
              className="col-span-2 sm:col-span-1 text-xs text-[#434343] hover:text-[#222222] underline-offset-4 hover:underline"
            >
              Reset
            </Button>
          </div>
        </div>

        {/* Right Side Actions */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#E5E5E0]">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onExportCsv}
            className="flex-1 sm:flex-initial"
          >
            <span className="material-symbols-outlined text-[18px]">download</span>
            <span>Export CSV</span>
          </Button>
          <Button
            type="button"
            variant="brand"
            size="sm"
            onClick={onCreateUser}
            className="flex-1 sm:flex-initial shadow-xs"
          >
            <span className="material-symbols-outlined text-[18px]">person_add</span>
            <span>+ Create User</span>
          </Button>
        </div>
      </div>

      {/* Collapsible More Filters Panel */}
      {isMoreFiltersOpen && (
        <div className="mt-3 pt-3 border-t border-[#E5E5E0] flex flex-wrap items-center gap-2 text-xs text-[#434343] animate-in fade-in duration-150">
          <span className="font-semibold text-[#222222] mr-1">Quick Filters:</span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onStatusFilterChange('active')}
            className="rounded-full bg-[#FAF9F5]"
          >
            Active Only
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onRoleFilterChange('seller')}
            className="rounded-full border-amber-200 text-amber-800 bg-amber-50 hover:bg-amber-100"
          >
            Sellers (Enterprise)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onStatusFilterChange('pending')}
            className="rounded-full border-purple-200 text-purple-800 bg-purple-50 hover:bg-purple-100"
          >
            KYC Pending
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onStatusFilterChange('suspended')}
            className="rounded-full border-rose-200 text-rose-800 bg-rose-50 hover:bg-rose-100"
          >
            Suspended
          </Button>
        </div>
      )}
    </section>
  )
}
