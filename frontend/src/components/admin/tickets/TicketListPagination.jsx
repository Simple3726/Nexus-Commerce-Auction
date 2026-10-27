export default function TicketListPagination({
  currentPage = 1,
  totalPages = 18,
  totalItems = 142,
  rowsPerPage = 10,
  onRowsPerPageChange,
  onPageChange,
  selectedCount = 0,
  currentCount = 8,
}) {
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1
  const endItem = Math.min(currentPage * rowsPerPage, totalItems)

  return (
    <div className="p-4 bg-[#f4f4f0] rounded-xl border border-[#E5E5E0] flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-[#434343]">
      {/* Summary Counters */}
      <div className="flex flex-wrap items-center gap-2 text-center sm:text-left">
        <span>
          Showing <strong className="text-[#222222]">{startItem} to {endItem || currentCount}</strong> of{' '}
          <strong className="text-[#222222]">{totalItems}</strong> tickets
        </span>
        <span className="text-[#8b7267]/60">|</span>
        <span id="selected-counter">
          Selected: <strong className="text-[#222222]">{selectedCount} items</strong>
        </span>
        <span className="text-[#8b7267]/60">|</span>
        <div className="flex items-center gap-1.5">
          <span>Rows per page:</span>
          <select
            value={rowsPerPage}
            onChange={(e) => onRowsPerPageChange && onRowsPerPageChange(Number(e.target.value))}
            className="bg-white border border-[#E5E5E0] px-2 py-1 rounded font-semibold text-[#222222] focus:outline-none cursor-pointer"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </div>
      </div>

      {/* Pagination Buttons */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={currentPage === 1}
          onClick={() => onPageChange(currentPage - 1)}
          className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E5E0] hover:bg-[#efeeea] font-medium text-[#434343] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
        >
          <span className="material-symbols-outlined text-[16px]">chevron_left</span>
          <span className="hidden sm:inline">Previous</span>
        </button>

        <button
          type="button"
          onClick={() => onPageChange(1)}
          className={`w-8 h-8 rounded-lg font-semibold flex items-center justify-center shadow-2xs transition-colors ${
            currentPage === 1
              ? 'bg-[#E46E2E] text-white'
              : 'bg-white border border-[#E5E5E0] hover:bg-[#efeeea] text-[#222222]'
          }`}
        >
          1
        </button>

        <button
          type="button"
          onClick={() => onPageChange(2)}
          className={`w-8 h-8 rounded-lg font-medium flex items-center justify-center transition-colors ${
            currentPage === 2
              ? 'bg-[#E46E2E] text-white'
              : 'bg-white border border-[#E5E5E0] hover:bg-[#efeeea] text-[#222222]'
          }`}
        >
          2
        </button>

        <button
          type="button"
          onClick={() => onPageChange(3)}
          className={`w-8 h-8 rounded-lg font-medium flex items-center justify-center transition-colors ${
            currentPage === 3
              ? 'bg-[#E46E2E] text-white'
              : 'bg-white border border-[#E5E5E0] hover:bg-[#efeeea] text-[#222222]'
          }`}
        >
          3
        </button>

        <button
          type="button"
          onClick={() => onPageChange(4)}
          className={`w-8 h-8 rounded-lg font-medium hidden sm:flex items-center justify-center transition-colors ${
            currentPage === 4
              ? 'bg-[#E46E2E] text-white'
              : 'bg-white border border-[#E5E5E0] hover:bg-[#efeeea] text-[#222222]'
          }`}
        >
          4
        </button>

        <span className="px-1 text-[#434343]">...</span>

        <button
          type="button"
          onClick={() => onPageChange(totalPages)}
          className={`w-8 h-8 rounded-lg font-medium flex items-center justify-center transition-colors ${
            currentPage === totalPages
              ? 'bg-[#E46E2E] text-white'
              : 'bg-white border border-[#E5E5E0] hover:bg-[#efeeea] text-[#222222]'
          }`}
        >
          {totalPages}
        </button>

        <button
          type="button"
          disabled={currentPage === totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E5E0] hover:bg-[#efeeea] font-medium text-[#434343] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
        >
          <span className="hidden sm:inline">Next</span>
          <span className="material-symbols-outlined text-[16px]">chevron_right</span>
        </button>
      </div>
    </div>
  )
}
