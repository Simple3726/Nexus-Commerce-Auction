import { useEffect, useRef } from 'react'
import { Button, Input, Select } from '../../ui'

const CATEGORY_OPTIONS = [
  { value: 'all', label: 'Tất cả danh mục' },
  { value: 'auth', label: 'Tài khoản & Phân quyền' },
  { value: 'financial', label: 'Tài chính & Ký quỹ' },
  { value: 'compliance', label: 'Hỗ trợ & Tuân thủ' },
  { value: 'order', label: 'Đơn hàng' },
  { value: 'auction', label: 'Đấu giá' },
]

const ACTOR_OPTIONS = [
  { value: 'all', label: 'Tất cả vai trò' },
  { value: 'ADMIN', label: 'Quản trị viên' },
  { value: 'SELLER', label: 'Người bán' },
  { value: 'BUYER', label: 'Người mua' },
  { value: 'SYSTEM', label: 'Hệ thống' },
]

const DATE_RANGE_OPTIONS = [
  { value: 'all', label: 'Toàn bộ thời gian' },
  { value: 'today', label: 'Hôm nay' },
  { value: '24h', label: '24 giờ qua' },
  { value: '7d', label: '7 ngày qua' },
  { value: '30d', label: '30 ngày qua' },
]

export default function AuditToolbar({
  searchQuery,
  onSearchChange,
  categoryFilter,
  onCategoryFilterChange,
  actorFilter,
  onActorFilterChange,
  dateRangeFilter,
  onDateRangeFilterChange,
  onVerifyIntegrity,
  isVerifyingIntegrity = false,
  onExportCsv,
  onRefresh,
  isRefreshing = false,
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
    <section
      aria-label="Tìm kiếm và bộ lọc nhật ký kiểm toán"
      className="flex flex-col gap-3 bg-white p-4 rounded-2xl border border-[#E5E5E0] shadow-xs"
    >
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-0">
          <label htmlFor="audit-search-input" className="sr-only">
            Tìm nhật ký kiểm toán theo hành động, tên người thực hiện, đối tượng hoặc IP
          </label>
          <span
            aria-hidden="true"
            className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#574239] text-[18px] pointer-events-none"
          >
            search
          </span>
          <Input
            ref={searchInputRef}
            id="audit-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Tìm nhật ký kiểm toán theo hành động, tên người thực hiện, đối tượng hoặc IP"
            placeholder="Tìm nhật ký kiểm toán theo tên người dùng, hành động, đối tượng hoặc IP..."
            className="h-9 pl-9 pr-14 bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222] placeholder:text-[#574239]/75"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#574239] hover:text-[#1b1c1a] cursor-pointer"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                close
              </span>
            </button>
          ) : (
            <div
              aria-hidden="true"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center pointer-events-none"
            >
              <kbd className="px-1.5 py-0.5 rounded bg-[#efeeea] text-[#434343] text-[10px] font-mono font-semibold border border-[#E5E5E0]">
                Ctrl+K
              </kbd>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onRefresh && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="gap-1.5"
            >
              <span
                aria-hidden="true"
                className={`material-symbols-outlined text-[16px] ${
                  isRefreshing ? 'animate-spin' : ''
                }`}
              >
                refresh
              </span>
              <span>Làm mới</span>
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onVerifyIntegrity}
            disabled={isVerifyingIntegrity}
            className="gap-1.5"
          >
            <span
              aria-hidden="true"
              className={`material-symbols-outlined text-[16px] text-emerald-700 ${
                isVerifyingIntegrity ? 'animate-spin' : ''
              }`}
            >
              {isVerifyingIntegrity ? 'sync' : 'verified'}
            </span>
            <span>Kiểm Tra Toàn Vẹn</span>
          </Button>

          <Button
            type="button"
            variant="brand"
            size="sm"
            onClick={onExportCsv}
            className="gap-1.5"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
              file_download
            </span>
            <span>Xuất CSV</span>
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#f4f4f0]">
        <Select
          id="audit-category-filter"
          ariaLabel="Lọc theo danh mục kiểm toán"
          value={categoryFilter}
          onValueChange={onCategoryFilterChange}
          options={CATEGORY_OPTIONS}
          searchable={false}
          size="sm"
          className="w-48 sm:w-52"
          triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
        />

        <Select
          id="audit-actor-filter"
          ariaLabel="Lọc theo vai trò thực hiện"
          value={actorFilter}
          onValueChange={onActorFilterChange}
          options={ACTOR_OPTIONS}
          searchable={false}
          size="sm"
          className="w-40 sm:w-44"
          triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
        />

        <Select
          id="audit-date-range-filter"
          ariaLabel="Lọc theo khoảng thời gian kiểm toán"
          value={dateRangeFilter}
          onValueChange={onDateRangeFilterChange}
          options={DATE_RANGE_OPTIONS}
          searchable={false}
          size="sm"
          icon="calendar_today"
          className="w-44 sm:w-48"
          triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
        />
      </div>
    </section>
  )
}
