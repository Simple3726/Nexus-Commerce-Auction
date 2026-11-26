import { useRef, useEffect } from 'react'
import { Badge, Button, Card, Input, Select } from '../../ui'

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'Tất cả trạng thái' },
  { value: 'SHIPPING', label: 'Đang giao vận (Vận đơn)' },
  { value: 'PENDING_PAYMENT', label: 'Chờ thanh toán' },
  { value: 'PAID', label: 'Đã thanh toán' },
  { value: 'CONFIRMED', label: 'Đã xác nhận' },
  { value: 'PROCESSING', label: 'Đang chuẩn bị hàng' },
  { value: 'SHIPPED', label: 'Đang giao hàng' },
  { value: 'DELIVERED', label: 'Đã giao thành công' },
  { value: 'CANCELLED', label: 'Đã hủy' },
  { value: 'REFUNDED', label: 'Đã hoàn tiền' },
]

const TYPE_FILTER_OPTIONS = [
  { value: 'all', label: 'Tất cả hình thức' },
  { value: 'auction', label: 'Đấu giá thắng' },
  { value: 'retail', label: 'Mua trực tiếp' },
]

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
    <Card
      role="region"
      aria-label="Bộ lọc và tìm kiếm đơn hàng"
      className="bg-white p-4 rounded-2xl border-[#efeeea] shadow-xs flex flex-col gap-3"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 w-full sm:min-w-[280px]">
          <label htmlFor="admin-order-search" className="sr-only">
            Tìm kiếm đơn hàng theo mã đơn, người mua, người bán, mã vận đơn hoặc SKU
          </label>
          <span
            className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[18px] text-[#574239] pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <Input
            id="admin-order-search"
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm mã đơn (#ORD-...), người mua, người bán, mã vận đơn hoặc SKU..."
            className="w-full h-10 pl-10 pr-16 text-xs text-[#1b1c1a] bg-[#faf9f5] border-[#e3e2df] rounded-xl focus-visible:border-[#E46E2E] focus-visible:bg-white placeholder:text-[#757575]"
          />
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 pointer-events-none" aria-hidden="true">
            <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono text-[#574239] bg-white border border-[#e3e2df] rounded shadow-2xs">
              ⌘K
            </kbd>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Status Filter */}
          <div className="min-w-[200px]">
            <Select
              value={statusFilter}
              onValueChange={onStatusFilterChange}
              searchable={false}
              size="default"
              ariaLabel="Lọc theo trạng thái đơn hàng"
              options={STATUS_FILTER_OPTIONS}
              className="h-10 text-xs font-medium bg-[#faf9f5] border-[#e3e2df] rounded-xl"
            />
          </div>

          {/* Type Filter */}
          <div className="min-w-[165px]">
            <Select
              value={typeFilter}
              onValueChange={onTypeFilterChange}
              searchable={false}
              size="default"
              ariaLabel="Lọc theo hình thức giao dịch"
              options={TYPE_FILTER_OPTIONS}
              className="h-10 text-xs font-medium bg-[#faf9f5] border-[#e3e2df] rounded-xl"
            />
          </div>

          {/* Reset Filters */}
          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onResetFilters}
              className="h-10 gap-1.5 px-3 text-xs font-medium text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100/70 rounded-xl"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">clear_all</span>
              <span>Đặt lại</span>
            </Button>
          )}
        </div>
      </div>

      {/* Secondary Bar: Selection actions & summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[#f4f4f0] text-xs text-[#574239]">
        <div className="flex items-center gap-2">
          <span>
            Hiển thị <strong className="text-[#1b1c1a]">{totalFiltered}</strong> đơn hàng phù hợp
          </span>
          {selectedCount > 0 && (
            <Badge className="rounded-full bg-[#1b1c1a] text-white font-medium text-[11px] px-2 py-0.5 border-0">
              {selectedCount} đã chọn
            </Badge>
          )}
        </div>

        {selectedCount > 0 && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onBatchAction('release')}
              className="h-8 gap-1 px-3 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-semibold text-xs"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">verified</span>
              <span>Giải ngân hàng loạt</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onBatchAction('freeze')}
              className="h-8 gap-1 px-3 rounded-lg bg-rose-50 text-rose-800 hover:bg-rose-100 font-semibold text-xs"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">ac_unit</span>
              <span>Đóng băng ký quỹ</span>
            </Button>
          </div>
        )}
      </div>
    </Card>
  )
}
