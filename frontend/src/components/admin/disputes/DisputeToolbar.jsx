import { useEffect, useRef } from 'react'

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
      <div className="relative flex-1 min-w-[300px]">
        <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#434343] text-[20px]">
          search
        </span>
        <input
          ref={searchInputRef}
          type="text"
          id="disputeSearchInput"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Tìm kiếm khiếu nại theo mã tranh chấp, mã đơn hàng, tài khoản..."
          className="w-full bg-[#FAF9F5] border border-[#E5E5E0] text-[#222222] placeholder-[#434343] text-sm rounded-lg pl-10 pr-12 py-2 focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-colors"
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-medium text-[#434343] bg-[#E2DFDE] px-1.5 py-0.5 rounded pointer-events-none">
          ⌘K
        </span>
      </div>

      {/* Dropdown Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Status Filter */}
        <div className="relative">
          <select
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            className="appearance-none bg-[#FAF9F5] border border-[#E5E5E0] text-[#222222] text-xs font-medium rounded-lg pl-3 pr-8 py-2 focus:outline-none focus:border-[#E46E2E] cursor-pointer"
          >
            <option value="all">Trạng thái: Tất cả</option>
            <option value="open">Đang mở (Open)</option>
            <option value="review">Đang xem xét (Under Review)</option>
            <option value="resolved">Đã giải quyết (Resolved)</option>
            <option value="closed">Đã đóng (Closed)</option>
          </select>
          <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[#434343] text-[16px] pointer-events-none">
            expand_more
          </span>
        </div>

        {/* Dispute Type Filter */}
        <div className="relative">
          <select
            value={typeFilter}
            onChange={(e) => onTypeFilterChange(e.target.value)}
            className="appearance-none bg-[#FAF9F5] border border-[#E5E5E0] text-[#222222] text-xs font-medium rounded-lg pl-3 pr-8 py-2 focus:outline-none focus:border-[#E46E2E] cursor-pointer"
          >
            <option value="all">Phân loại: Tất cả</option>
            <option value="order">Giao dịch / Đơn hàng</option>
            <option value="auction">Đấu giá trực tiếp</option>
            <option value="rating">Cảnh báo đánh giá</option>
            <option value="escrow">Yêu cầu giữ quỹ Escrow</option>
          </select>
          <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[#434343] text-[16px] pointer-events-none">
            expand_more
          </span>
        </div>

        {/* Priority Filter */}
        <div className="relative">
          <select
            value={priorityFilter}
            onChange={(e) => onPriorityFilterChange(e.target.value)}
            className="appearance-none bg-[#FAF9F5] border border-[#E5E5E0] text-[#222222] text-xs font-medium rounded-lg pl-3 pr-8 py-2 focus:outline-none focus:border-[#E46E2E] cursor-pointer"
          >
            <option value="all">Mức ưu tiên: Tất cả</option>
            <option value="high">Ưu tiên cao (&lt; 2h SLA)</option>
            <option value="normal">Mức bình thường</option>
            <option value="freeze">Đóng băng vốn Escrow</option>
          </select>
          <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[#434343] text-[16px] pointer-events-none">
            expand_more
          </span>
        </div>

        {/* Reset Filter Button */}
        <button
          type="button"
          onClick={onResetFilters}
          className="p-2 border border-[#E5E5E0] text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] rounded-lg transition-colors cursor-pointer"
          title="Đặt lại bộ lọc"
          aria-label="Đặt lại bộ lọc"
        >
          <span className="material-symbols-outlined text-[18px]">restart_alt</span>
        </button>
      </div>

      {/* Actions Right */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onExportCsv}
          className="flex items-center gap-1.5 px-3 py-2 border border-[#E5E5E0] text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] text-xs font-medium rounded-lg transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">file_download</span>
          <span>Xuất File CSV</span>
        </button>

        <button
          type="button"
          onClick={onArbitrateHighPriority}
          className="flex items-center gap-1.5 px-4 py-2 bg-[#E46E2E] hover:bg-[#D35F20] text-[#FFFFFF] text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]">gavel</span>
          <span>Phán quyết ưu tiên cao</span>
        </button>
      </div>
    </div>
  )
}
