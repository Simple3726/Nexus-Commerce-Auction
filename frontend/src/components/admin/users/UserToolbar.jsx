import { useEffect, useRef, useState } from 'react'
import { Button, Card, Input, Select } from '../../ui'

const ROLE_OPTIONS = [
  { value: 'all', label: 'Tất Cả Vai Trò' },
  { value: 'admin', label: 'Quản Trị Viên' },
  { value: 'staff', label: 'Nhân Sự Hệ Thống' },
  { value: 'seller', label: 'Người Bán' },
  { value: 'buyer', label: 'Người Mua' },
  { value: 'support', label: 'Hỗ Trợ Viên' },
]

const STATUS_OPTIONS = [
  { value: 'all', label: 'Tất Cả Trạng Thái' },
  { value: 'active', label: 'Đang Hoạt Động' },
  { value: 'suspended', label: 'Đã Khóa' },
  { value: 'pending', label: 'Chờ Duyệt KYC' },
]

const GENDER_OPTIONS = [
  { value: 'all', label: 'Tất Cả Giới Tính' },
  { value: 'male', label: 'Nam' },
  { value: 'female', label: 'Nữ' },
  { value: 'other', label: 'Khác' },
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
    <Card
      role="region"
      aria-label="Bộ lọc và tìm kiếm người dùng"
      className="bg-white border-[#E5E2DA] rounded-2xl p-3 sm:p-4 mb-4 sm:mb-5 shadow-xs"
    >
      <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 sm:gap-4">
        {/* Left Side: Search & Filter Controls */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
          {/* Comprehensive Search Input */}
          <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[240px] sm:max-w-md">
            <label htmlFor="admin-user-search" className="sr-only">
              Tìm kiếm người dùng theo tên, email hoặc số điện thoại
            </label>
            <span
              className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] sm:text-[20px] text-[#574239] pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <Input
              id="admin-user-search"
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Tìm kiếm theo tên, email, hoặc số điện thoại..."
              aria-label="Tìm kiếm người dùng"
              className="w-full h-9 bg-[#FAF9F5] border-[#E5E2DA] focus-visible:bg-white focus-visible:border-[#E46E2E] text-xs text-[#1B1C1A] placeholder:text-[#757575] pl-9 pr-4 rounded-xl"
            />
          </div>

          {/* Filter Dropdowns Grid / Row */}
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:flex-wrap">
            {/* Role Filter */}
            <Select
              value={roleFilter}
              onValueChange={onRoleFilterChange}
              options={ROLE_OPTIONS}
              searchable={false}
              size="sm"
              className="w-full sm:w-auto sm:min-w-[165px]"
              ariaLabel="Lọc theo vai trò"
            />

            {/* Status Filter */}
            <Select
              value={statusFilter}
              onValueChange={onStatusFilterChange}
              options={STATUS_OPTIONS}
              searchable={false}
              size="sm"
              className="w-full sm:w-auto sm:min-w-[175px]"
              ariaLabel="Lọc theo trạng thái"
            />

            {/* Gender Filter */}
            <Select
              value={genderFilter}
              onValueChange={onGenderFilterChange}
              options={GENDER_OPTIONS}
              searchable={false}
              size="sm"
              className="w-full sm:w-auto sm:min-w-[165px]"
              ariaLabel="Lọc theo giới tính"
            />

            {/* More Filters Toggle */}
            <Button
              type="button"
              variant={isMoreFiltersOpen ? 'soft' : 'outline'}
              size="sm"
              onClick={() => setIsMoreFiltersOpen((prev) => !prev)}
              aria-pressed={isMoreFiltersOpen}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">tune</span>
              <span>Bộ Lọc</span>
            </Button>

            {/* Reset Button */}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onResetFilters}
              className="col-span-2 sm:col-span-1 text-xs text-[#574239] hover:text-[#1B1C1A] underline-offset-4 hover:underline"
            >
              Đặt Lại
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
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
            <span>Xuất CSV</span>
          </Button>
          <Button
            type="button"
            variant="brand"
            size="sm"
            onClick={onCreateUser}
            className="flex-1 sm:flex-initial shadow-xs"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">person_add</span>
            <span>Thêm Người Dùng</span>
          </Button>
        </div>
      </div>

      {/* Collapsible More Filters Panel */}
      {isMoreFiltersOpen && (
        <div className="mt-3 pt-3 border-t border-[#E5E5E0] flex flex-wrap items-center gap-2 text-xs text-[#574239] animate-in fade-in duration-150">
          <span className="font-semibold text-[#1B1C1A] mr-1">Lọc Nhanh:</span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onStatusFilterChange('active')}
            className="rounded-full"
          >
            Chỉ Đang Hoạt Động
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onRoleFilterChange('seller')}
            className="rounded-full"
          >
            Người Bán (Doanh Nghiệp)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => onStatusFilterChange('pending')}
            className="rounded-full"
          >
            Chờ Duyệt KYC
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="xs"
            onClick={() => onStatusFilterChange('suspended')}
            className="rounded-full"
          >
            Đã Khóa
          </Button>
        </div>
      )}
    </Card>
  )
}
