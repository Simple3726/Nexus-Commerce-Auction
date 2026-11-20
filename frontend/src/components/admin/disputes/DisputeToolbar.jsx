import { useEffect, useRef } from 'react'
import { Button } from '../../ui/button'
import { Input } from '../../ui/input'
import { Select } from '../../ui/select'

const DISPUTE_STATUS_OPTIONS = [
  { value: 'all', label: 'Trạng thái: Tất cả' },
  { value: 'open', label: 'Đang mở' },
  { value: 'review', label: 'Đang xem xét' },
  { value: 'resolved', label: 'Đã giải quyết' },
  { value: 'closed', label: 'Đã đóng' },
]

const DISPUTE_TYPE_OPTIONS = [
  { value: 'all', label: 'Phân loại: Tất cả' },
  { value: 'order', label: 'Giao dịch / Đơn hàng' },
  { value: 'auction', label: 'Đấu giá trực tiếp' },
  { value: 'rating', label: 'Cảnh báo đánh giá' },
  { value: 'escrow', label: 'Yêu cầu giữ quỹ Escrow' },
]

const DISPUTE_PRIORITY_OPTIONS = [
  { value: 'all', label: 'Mức ưu tiên: Tất cả' },
  { value: 'high', label: 'Ưu tiên cao (< 2h SLA)' },
  { value: 'normal', label: 'Mức bình thường' },
  { value: 'freeze', label: 'Đóng băng vốn Escrow' },
]

export default function DisputeToolbar({
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  typeFilter,
  onTypeFilterChange,
  priorityFilter,
  onPriorityFilterChange,
  onResetFilters,
  onExportCsv,
  onArbitrateHighPriority,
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
    <div className="bg-[#FFFFFF] p-4 rounded-t-lg border border-[#E5E5E0] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
      {/* Search Bar */}
      <div className="relative flex-1 w-full sm:min-w-[300px]">
        <label htmlFor="disputeSearchInput" className="sr-only">
          Tìm kiếm khiếu nại theo mã tranh chấp, mã đơn hàng hoặc tài khoản
        </label>
        <span
          aria-hidden="true"
          className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#434343] text-[20px] z-10 pointer-events-none"
        >
          search
        </span>
        <Input
          ref={searchInputRef}
          type="text"
          id="disputeSearchInput"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Tìm kiếm khiếu nại theo mã tranh chấp, mã đơn hàng, tài khoản..."
          className="h-9 pl-10 pr-12 text-xs"
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-medium text-[#434343] bg-[#E2DFDE] px-1.5 py-0.5 rounded pointer-events-none">
          ⌘K
        </span>
      </div>

      {/* Dropdown Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-44">
          <Select
            id="dispute-status-filter"
            ariaLabel="Lọc theo trạng thái khiếu nại"
            size="sm"
            searchable={false}
            value={statusFilter}
            onValueChange={onStatusFilterChange}
            options={DISPUTE_STATUS_OPTIONS}
          />
        </div>

        <div className="w-48">
          <Select
            id="dispute-type-filter"
            ariaLabel="Lọc theo phân loại khiếu nại"
            size="sm"
            searchable={false}
            value={typeFilter}
            onValueChange={onTypeFilterChange}
            options={DISPUTE_TYPE_OPTIONS}
          />
        </div>

        <div className="w-48">
          <Select
            id="dispute-priority-filter"
            ariaLabel="Lọc theo mức ưu tiên"
            size="sm"
            searchable={false}
            value={priorityFilter}
            onValueChange={onPriorityFilterChange}
            options={DISPUTE_PRIORITY_OPTIONS}
          />
        </div>

        <Button
          variant="outline"
          size="icon"
          onClick={onResetFilters}
          title="Đặt lại bộ lọc"
          aria-label="Đặt lại bộ lọc"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">restart_alt</span>
        </Button>
      </div>

      {/* Actions Right */}
      <div className="flex items-center gap-2 shrink-0">
        <Button
          variant="outline"
          size="sm"
          onClick={onExportCsv}
          className="gap-1.5"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">file_download</span>
          <span>Xuất File CSV</span>
        </Button>

        <Button
          variant="brand"
          size="sm"
          onClick={onArbitrateHighPriority}
          className="gap-1.5"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">gavel</span>
          <span>Phán quyết ưu tiên cao</span>
        </Button>
      </div>
    </div>
  )
}
