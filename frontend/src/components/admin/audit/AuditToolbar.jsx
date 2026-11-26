import { useEffect, useRef } from 'react'
import { Button, Input, Select } from '../../ui'

const CATEGORY_OPTIONS = [
  { value: 'all', label: 'Tất cả phân mục' },
  { value: 'auth', label: 'Xác thực & Phân quyền' },
  { value: 'order', label: 'Vòng đời đơn hàng' },
  { value: 'payment', label: 'Thanh toán & Ký quỹ' },
  { value: 'auction', label: 'Điều phối đấu giá' },
  { value: 'rbac', label: 'Thay đổi vai trò & đặc quyền' },
]

const ACTOR_OPTIONS = [
  { value: 'all', label: 'Tất cả tác nhân' },
  { value: 'Superuser', label: 'Quản trị tối cao' },
  { value: 'System Daemon', label: 'Tiến trình hệ thống' },
  { value: 'Merchant', label: 'Người bán' },
  { value: 'Collector', label: 'Nhà sưu tầm' },
  { value: 'Buyer', label: 'Người mua' },
]

const RECORD_TYPE_OPTIONS = [
  { value: 'all', label: 'Tất cả bản ghi (Bất biến)' },
  { value: 'consensus', label: 'Đã đóng dấu đồng thuận' },
  { value: 'notarized', label: 'Đã công chứng chéo' },
]

const DATE_RANGE_OPTIONS = [
  { value: 'all', label: 'Toàn bộ thời gian' },
  { value: 'today', label: 'Hôm nay' },
  { value: '24h', label: '24 giờ qua' },
  { value: '7d', label: '7 ngày qua' },
  { value: '30d', label: '30 ngày qua' },
  { value: 'q2', label: 'Quý tài chính hiện tại' },
  { value: 'custom', label: 'Khoảng thời gian tùy chỉnh' },
]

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
      className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-[#E5E5E0] shadow-xs"
    >
      <div className="flex flex-1 flex-wrap items-center gap-2">
        <div className="relative flex-1 w-full sm:min-w-[260px] max-w-md">
          <label htmlFor="audit-search-input" className="sr-only">
            Tìm nhật ký kiểm toán theo hành động, mã người dùng hoặc IP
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
            aria-label="Tìm nhật ký kiểm toán theo hành động, mã người dùng hoặc IP"
            placeholder="Tìm nhật ký kiểm toán theo hành động, mã người dùng hoặc IP..."
            className="h-9 pl-9 pr-14 bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222] placeholder:text-[#574239]/75"
          />
          <div
            aria-hidden="true"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center pointer-events-none"
          >
            <kbd className="px-1.5 py-0.5 rounded bg-[#efeeea] text-[#434343] text-[10px] font-mono font-semibold border border-[#E5E5E0]">
              ⌘K
            </kbd>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            id="audit-category-filter"
            ariaLabel="Lọc theo phân mục kiểm toán"
            value={categoryFilter}
            onValueChange={onCategoryFilterChange}
            options={CATEGORY_OPTIONS}
            searchable={false}
            size="sm"
            className="w-44 sm:w-48"
            triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
          />

          <Select
            id="audit-actor-filter"
            ariaLabel="Lọc theo tác nhân thực hiện"
            value={actorFilter}
            onValueChange={onActorFilterChange}
            options={ACTOR_OPTIONS}
            searchable={false}
            size="sm"
            className="w-40 sm:w-44"
            triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
          />

          <Select
            id="audit-record-type-filter"
            ariaLabel="Lọc theo trạng thái công chứng bản ghi"
            value={recordTypeFilter}
            onValueChange={onRecordTypeFilterChange}
            options={RECORD_TYPE_OPTIONS}
            searchable={false}
            size="sm"
            className="w-44 sm:w-52"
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
      </div>

      <div className="flex items-center gap-2 self-end xl:self-auto shrink-0">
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
          <span className="hidden sm:inline">Kiểm Tra Toàn Vẹn Sổ Cái</span>
          <span className="sm:hidden">Kiểm tra</span>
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
          <span>Xuất Bản Ghi Kiểm Toán</span>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={onRefresh}
          disabled={isRefreshing}
          title="Làm mới dữ liệu"
          aria-label="Làm mới dữ liệu"
        >
          <span
            aria-hidden="true"
            className={`material-symbols-outlined text-[18px] ${
              isRefreshing ? 'animate-spin' : ''
            }`}
          >
            sync
          </span>
        </Button>
      </div>
    </section>
  )
}
