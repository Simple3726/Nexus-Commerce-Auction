import { TICKET_FILTER_OPTIONS } from '../../../data/mockSupportTicketList'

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
      <div className="relative flex-1 min-w-[300px]">
        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#434343] text-[20px]">
          search
        </span>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search tickets by ticket ID, subject, or customer email..."
          className="w-full pl-10 pr-14 py-2 bg-[#f4f4f0] rounded-lg text-xs text-[#222222] placeholder:text-[#434343]/70 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#E46E2E]/20 border border-transparent focus:border-[#E46E2E] transition-all"
        />
        <kbd className="absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 bg-[#efeeea] rounded text-[11px] text-[#434343] font-semibold select-none border border-[#E5E5E0]">
          ⌘K
        </kbd>
      </div>

      {/* Filters Row */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Status Dropdown */}
        <div className="relative">
          <select
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            className="appearance-none bg-[#f4f4f0] pl-3 pr-8 py-2 rounded-lg text-xs text-[#222222] cursor-pointer hover:bg-[#efeeea] border border-transparent hover:border-[#E5E5E0] transition-colors focus:outline-none focus:ring-1 focus:ring-[#E46E2E]"
          >
            {TICKET_FILTER_OPTIONS.statuses.map((s) => (
              <option key={s} value={s}>
                {s === 'All Statuses' ? 'Status: All Statuses' : s}
              </option>
            ))}
          </select>
          <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[18px] text-[#434343] pointer-events-none">
            expand_more
          </span>
        </div>

        {/* Priority Dropdown */}
        <div className="relative">
          <select
            value={priorityFilter}
            onChange={(e) => onPriorityFilterChange(e.target.value)}
            className="appearance-none bg-[#f4f4f0] pl-3 pr-8 py-2 rounded-lg text-xs text-[#222222] cursor-pointer hover:bg-[#efeeea] border border-transparent hover:border-[#E5E5E0] transition-colors focus:outline-none focus:ring-1 focus:ring-[#E46E2E]"
          >
            {TICKET_FILTER_OPTIONS.priorities.map((p) => (
              <option key={p} value={p}>
                {p === 'All Priorities' ? 'Priority: All Priorities' : p}
              </option>
            ))}
          </select>
          <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[18px] text-[#434343] pointer-events-none">
            expand_more
          </span>
        </div>

        {/* Category Dropdown */}
        <div className="relative hidden sm:block">
          <select
            value={categoryFilter}
            onChange={(e) => onCategoryFilterChange(e.target.value)}
            className="appearance-none bg-[#f4f4f0] pl-3 pr-8 py-2 rounded-lg text-xs text-[#222222] cursor-pointer hover:bg-[#efeeea] border border-transparent hover:border-[#E5E5E0] transition-colors focus:outline-none focus:ring-1 focus:ring-[#E46E2E]"
          >
            {TICKET_FILTER_OPTIONS.categories.map((c) => (
              <option key={c} value={c}>
                {c === 'All Categories' ? 'Category: All Categories' : c}
              </option>
            ))}
          </select>
          <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[18px] text-[#434343] pointer-events-none">
            expand_more
          </span>
        </div>

        {/* Assigned Agent Dropdown */}
        <div className="relative hidden md:block">
          <select
            value={agentFilter}
            onChange={(e) => onAgentFilterChange(e.target.value)}
            className="appearance-none bg-[#f4f4f0] pl-3 pr-8 py-2 rounded-lg text-xs text-[#222222] cursor-pointer hover:bg-[#efeeea] border border-transparent hover:border-[#E5E5E0] transition-colors focus:outline-none focus:ring-1 focus:ring-[#E46E2E]"
          >
            {TICKET_FILTER_OPTIONS.agents.map((a) => (
              <option key={a} value={a}>
                {a === 'All Agents' ? 'Agent: All Agents' : a}
              </option>
            ))}
          </select>
          <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[18px] text-[#434343] pointer-events-none">
            expand_more
          </span>
        </div>

        {/* Timeframe Dropdown */}
        <div className="relative hidden lg:block">
          <select
            value={timeframeFilter}
            onChange={(e) => onTimeframeFilterChange(e.target.value)}
            className="appearance-none bg-[#f4f4f0] pl-3 pr-8 py-2 rounded-lg text-xs text-[#222222] cursor-pointer hover:bg-[#efeeea] border border-transparent hover:border-[#E5E5E0] transition-colors focus:outline-none focus:ring-1 focus:ring-[#E46E2E]"
          >
            {TICKET_FILTER_OPTIONS.timeframes.map((tf) => (
              <option key={tf} value={tf}>
                {tf}
              </option>
            ))}
          </select>
          <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[18px] text-[#434343] pointer-events-none">
            expand_more
          </span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-2 pt-2 xl:pt-0 shrink-0">
        <button
          type="button"
          onClick={onExportCsv}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#efeeea] hover:bg-[#e3e2df] transition-colors text-xs font-semibold text-[#222222] border border-[#E5E5E0] cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]">download</span>
          <span>Export CSV</span>
        </button>

        <button
          type="button"
          onClick={onCreateTicket}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#E46E2E] hover:bg-[#D25E1F] transition-all text-xs font-semibold text-white shadow-xs cursor-pointer focus:ring-2 focus:ring-offset-1 focus:ring-[#E46E2E]"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          <span>Create Ticket</span>
        </button>
      </div>
    </div>
  )
}
