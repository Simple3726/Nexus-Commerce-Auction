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
    <div className="bg-[#FFFFFF] p-4 rounded-2xl border border-[#E5E5E0] shadow-xs flex flex-col gap-3">
      {/* Row 1: Search Bar & Primary Actions */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-0">
          <label htmlFor="disputeSearchInput" className="sr-only">
            Tìm kiếm khiếu nại theo mã tranh chấp, mã đơn hàng hoặc tài khoản
          </label>
          <span
            aria-hidden="true"
            className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[#434343] text-[18px] z-10 pointer-events-none"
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
            className="h-10 pl-10 pr-4 rounded-xl bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222] placeholder:text-[#757575]"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0 justify-end">
          <Button
            variant="outline"
            size="default"
            onClick={onExportCsv}
            className="h-10 px-3.5 rounded-xl border-[#E5E5E0] bg-[#FAF9F5] hover:bg-[#efeeea] text-xs font-semibold gap-1.5 whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">file_download</span>
            <span>Xuất File CSV</span>
          </Button>

          <Button
            variant="brand"
            size="default"
            onClick={onArbitrateHighPriority}
            className="h-10 px-4 rounded-xl text-xs font-semibold gap-1.5 whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">gavel</span>
            <span>Phán quyết ưu tiên cao</span>
          </Button>
        </div>
      </div>

      {/* Row 2: Dropdown Filters & Reset */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="w-full sm:w-48">
          <Select
            id="dispute-status-filter"
            ariaLabel="Lọc theo trạng thái khiếu nại"
            size="sm"
            searchable={false}
            value={statusFilter}
            onValueChange={onStatusFilterChange}
            options={DISPUTE_STATUS_OPTIONS}
            className="h-9 rounded-xl bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222] font-medium"
          />
        </div>

        <div className="w-full sm:w-48">
          <Select
            id="dispute-type-filter"
            ariaLabel="Lọc theo phân loại khiếu nại"
            size="sm"
            searchable={false}
            value={typeFilter}
            onValueChange={onTypeFilterChange}
            options={DISPUTE_TYPE_OPTIONS}
            className="h-9 rounded-xl bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222] font-medium"
          />
        </div>

        <div className="w-full sm:w-48">
          <Select
            id="dispute-priority-filter"
            ariaLabel="Lọc theo mức ưu tiên"
            size="sm"
            searchable={false}
            value={priorityFilter}
            onValueChange={onPriorityFilterChange}
            options={DISPUTE_PRIORITY_OPTIONS}
            className="h-9 rounded-xl bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222] font-medium"
          />
        </div>

        <Button
          variant="outline"
          size="icon"
          onClick={onResetFilters}
          title="Đặt lại bộ lọc"
          aria-label="Đặt lại bộ lọc"
          className="h-9 w-9 rounded-xl border-[#E5E5E0] bg-[#FAF9F5] hover:bg-[#efeeea] shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">restart_alt</span>
        </Button>
      </div>
    </div>
  )
}
