import { useEffect, useRef, useMemo } from 'react'
import { Button, Input, Select } from '../../ui'

const DEFAULT_ACTION_OPTIONS = [
  { value: 'OrderCreated', label: 'Tạo đơn hàng (OrderCreated)' },
  { value: 'BidPlaced', label: 'Đặt giá đấu (BidPlaced)' },
  { value: 'UserLoggedIn', label: 'Đăng nhập (UserLoggedIn)' },
  { value: 'UserRegistered', label: 'Đăng ký mới (UserRegistered)' },
  { value: 'AuctionSettled', label: 'Quyết toán đấu giá (AuctionSettled)' },
  { value: 'EscrowLocked', label: 'Khóa ký quỹ (EscrowLocked)' },
  { value: 'DisputeRaised', label: 'Tạo khiếu nại (DisputeRaised)' },
  { value: 'PayoutDispatched', label: 'Giải ngân (PayoutDispatched)' },
]

const DEFAULT_SERVICE_OPTIONS = [
  { value: 'auth-service', label: 'auth-service' },
  { value: 'commerce-engine', label: 'commerce-engine' },
  { value: 'live-auction-broker', label: 'live-auction-broker' },
  { value: 'escrow-vault', label: 'escrow-vault' },
  { value: 'notification-worker', label: 'notification-worker' },
]

const SEVERITY_OPTIONS = [
  { value: 'all', label: 'Tất cả mức độ' },
  { value: 'CRITICAL', label: 'Nghiêm trọng (CRITICAL)' },
  { value: 'WARN', label: 'Cảnh báo (WARN)' },
  { value: 'INFO', label: 'Thông tin (INFO)' },
  { value: 'SUCCESS', label: 'Thành công (SUCCESS)' },
  { value: 'AUDIT', label: 'Kiểm toán (AUDIT)' },
]

const DATE_RANGE_OPTIONS = [
  { value: 'all', label: 'Toàn bộ thời gian' },
  { value: '24h', label: '24 giờ qua' },
  { value: 'today', label: 'Hôm nay' },
  { value: '7d', label: '7 ngày qua' },
  { value: '30d', label: '30 ngày qua' },
]

export default function EventToolbar({
  searchQuery,
  onSearchChange,
  actionFilter,
  onActionFilterChange,
  serviceFilter,
  onServiceFilterChange,
  severityFilter,
  onSeverityFilterChange,
  dateRangeFilter,
  onDateRangeFilterChange,
  isTailing,
  onToggleTail,
  onRefresh,
  onExport,
  onResetFilters,
  availableActions = [],
  availableServices = [],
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

  const actionOptions = useMemo(() => {
    const allLabel = `Tất cả hành động${availableActions.length > 0 ? ` (${availableActions.length})` : ''}`
    const items =
      availableActions.length > 0
        ? availableActions.map((act) => ({ value: act, label: act }))
        : DEFAULT_ACTION_OPTIONS
    return [{ value: 'all', label: allLabel }, ...items]
  }, [availableActions])

  const serviceOptions = useMemo(() => {
    const allLabel = `Tất cả phân hệ${availableServices.length > 0 ? ` (${availableServices.length})` : ''}`
    const items =
      availableServices.length > 0
        ? availableServices.map((svc) => ({ value: svc, label: svc }))
        : DEFAULT_SERVICE_OPTIONS
    return [{ value: 'all', label: allLabel }, ...items]
  }, [availableServices])

  return (
    <section
      aria-label="Tìm kiếm và bộ lọc nhật ký sự kiện"
      className="p-4 rounded-2xl bg-white border border-[#E5E5E0] shadow-xs mb-4 flex flex-col gap-3"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-xl">
          <label htmlFor="eventSearch" className="sr-only">
            Tìm nhật ký sự kiện theo hành động, nội dung hoặc tác nhân
          </label>
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#574239]"
          >
            <span className="material-symbols-outlined text-[18px]">search</span>
          </div>
          <Input
            ref={searchInputRef}
            type="text"
            id="eventSearch"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Tìm nhật ký sự kiện theo hành động, nội dung hoặc tác nhân"
            placeholder="Tìm nhật ký sự kiện theo hành động, nội dung hoặc tác nhân..."
            className="h-9 pl-10 pr-16 bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222] placeholder:text-[#574239]/75"
          />
          <div
            aria-hidden="true"
            className="absolute inset-y-0 right-0 pr-2.5 flex items-center pointer-events-none"
          >
            <kbd className="px-1.5 py-0.5 text-[10px] font-semibold text-[#434343] bg-[#efeeea] rounded border border-[#E5E5E0] shadow-2xs font-mono">
              ⌘K
            </kbd>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            <span>{isRefreshing ? 'Đang tải...' : 'Làm mới'}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onExport}
            className="gap-1.5"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
              file_download
            </span>
            <span>Xuất dữ liệu (JSON)</span>
          </Button>

          <Button
            type="button"
            variant={isTailing ? 'brand' : 'outline'}
            size="sm"
            onClick={onToggleTail}
            aria-pressed={isTailing}
            className="gap-2"
          >
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-80 ${
                  isTailing ? 'bg-white' : 'bg-gray-400'
                }`}
              />
              <span
                className={`relative inline-flex rounded-full h-2 w-2 ${
                  isTailing ? 'bg-white' : 'bg-gray-500'
                }`}
              />
            </span>
            <span>{isTailing ? 'Đang theo dõi trực tiếp' : 'Đã tạm dừng luồng'}</span>
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[#efeeea]">
        <div className="flex items-center gap-1 text-[#434343] text-xs font-semibold mr-1">
          <span aria-hidden="true" className="material-symbols-outlined text-[14px]">
            tune
          </span>
          <span>Bộ lọc:</span>
        </div>

        <Select
          id="event-action-filter"
          ariaLabel="Lọc theo hành động sự kiện"
          value={actionFilter}
          onValueChange={onActionFilterChange}
          options={actionOptions}
          searchable={false}
          size="sm"
          className="w-48 sm:w-56"
          triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
        />

        <Select
          id="event-service-filter"
          ariaLabel="Lọc theo phân hệ dịch vụ"
          value={serviceFilter}
          onValueChange={onServiceFilterChange}
          options={serviceOptions}
          searchable={false}
          size="sm"
          className="w-44 sm:w-48"
          triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
        />

        <Select
          id="event-severity-filter"
          ariaLabel="Lọc theo mức độ sự kiện"
          value={severityFilter}
          onValueChange={onSeverityFilterChange}
          options={SEVERITY_OPTIONS}
          searchable={false}
          size="sm"
          className="w-44 sm:w-48"
          triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
        />

        <Select
          id="event-date-range-filter"
          ariaLabel="Lọc theo khoảng thời gian sự kiện"
          value={dateRangeFilter}
          onValueChange={onDateRangeFilterChange}
          options={DATE_RANGE_OPTIONS}
          searchable={false}
          size="sm"
          icon="calendar_today"
          className="w-40 sm:w-44"
          triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
        />

        <Button
          type="button"
          variant="link"
          size="sm"
          onClick={onResetFilters}
          className="text-xs text-[#E46E2E] font-semibold ml-auto"
        >
          Đặt lại bộ lọc
        </Button>
      </div>
    </section>
  )
}
