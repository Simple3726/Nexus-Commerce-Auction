import { TICKET_FILTER_OPTIONS } from '../../../constants/supportTickets'
import { Button, Input, Select } from '../../ui'

export default function TicketListToolbar({
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  priorityFilter,
  onPriorityFilterChange,
  categoryFilter,
  onCategoryFilterChange,
  agentFilter,
  onAgentFilterChange,
  timeframeFilter,
  onTimeframeFilterChange,
  onExportCsv,
  onCreateTicket,
}) {
  return (
    <div className="bg-white p-3 rounded-xl shadow-xs border border-[#E5E5E0] flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
      {/* Search Input */}
      <div className="relative flex-1 w-full sm:min-w-[300px]">
        <label htmlFor="ticket-search-input" className="sr-only">
          Tìm kiếm phiếu hỗ trợ
        </label>
        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#434343] text-[20px] pointer-events-none z-10">
          search
        </span>
        <Input
          id="ticket-search-input"
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Tìm kiếm theo mã phiếu, tiêu đề hoặc email khách hàng..."
          className="w-full pl-10 pr-14 h-9 bg-[#FAF9F5] border-[#E5E5E0] rounded-lg text-xs text-[#222222] placeholder:text-[#434343]/70 focus-visible:bg-white"
        />
        <kbd className="absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 bg-[#efeeea] rounded text-[11px] text-[#434343] font-semibold select-none border border-[#E5E5E0] pointer-events-none">
          ⌘K
        </kbd>
      </div>

      {/* Filters Row */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Status Dropdown */}
        <div className="w-[160px]">
          <Select
            ariaLabel="Lọc theo trạng thái phiếu"
            value={statusFilter}
            onValueChange={onStatusFilterChange}
            options={TICKET_FILTER_OPTIONS.statuses.map((s) => ({ value: s, label: s }))}
            size="sm"
            searchable={false}
            triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
          />
        </div>

        {/* Priority Dropdown */}
        <div className="w-[160px]">
          <Select
            ariaLabel="Lọc theo mức độ ưu tiên"
            value={priorityFilter}
            onValueChange={onPriorityFilterChange}
            options={TICKET_FILTER_OPTIONS.priorities.map((p) => ({ value: p, label: p }))}
            size="sm"
            searchable={false}
            triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
          />
        </div>

        {/* Category Dropdown */}
        <div className="hidden sm:block w-[165px]">
          <Select
            ariaLabel="Lọc theo danh mục phiếu"
            value={categoryFilter}
            onValueChange={onCategoryFilterChange}
            options={TICKET_FILTER_OPTIONS.categories.map((c) => ({ value: c, label: c }))}
            size="sm"
            searchable={false}
            triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
          />
        </div>

        {/* Assigned Agent Dropdown */}
        <div className="hidden md:block w-[165px]">
          <Select
            ariaLabel="Lọc theo chuyên viên phụ trách"
            value={agentFilter}
            onValueChange={onAgentFilterChange}
            options={TICKET_FILTER_OPTIONS.agents.map((a) => ({ value: a, label: a }))}
            size="sm"
            searchable={false}
            triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
          />
        </div>

        {/* Timeframe Dropdown */}
        <div className="hidden lg:block w-[140px]">
          <Select
            ariaLabel="Lọc theo khoảng thời gian"
            value={timeframeFilter}
            onValueChange={onTimeframeFilterChange}
            options={TICKET_FILTER_OPTIONS.timeframes.map((tf) => ({ value: tf, label: tf }))}
            size="sm"
            searchable={false}
            triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
          />
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-2 pt-2 xl:pt-0 shrink-0">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onExportCsv}
          className="h-9 px-3 rounded-lg bg-[#efeeea] hover:bg-[#e3e2df] text-xs font-semibold text-[#222222] border-[#E5E5E0] cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]">download</span>
          <span>Xuất CSV</span>
        </Button>

        <Button
          type="button"
          variant="brand"
          size="sm"
          onClick={onCreateTicket}
          className="h-9 px-4 rounded-lg bg-[#E46E2E] hover:bg-[#D25E1F] text-xs font-semibold text-white shadow-xs cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          <span>Tạo phiếu mới</span>
        </Button>
      </div>
    </div>
  )
}
