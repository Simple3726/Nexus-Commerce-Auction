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
          Hiển thị <strong className="text-[#222222]">{startItem} - {endItem || currentCount}</strong> trên tổng số{' '}
          <strong className="text-[#222222]">{totalItems}</strong> phiếu
        </span>
        <span className="text-[#8b7267]/60">|</span>
        <span id="selected-counter">
          Đã chọn: <strong className="text-[#222222]">{selectedCount} phiếu</strong>
        </span>
        <span className="text-[#8b7267]/60">|</span>
        <div className="flex items-center gap-1.5">
          <span>Số dòng mỗi trang:</span>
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
          <span className="hidden sm:inline">Trước</span>
        </button>

        {Array.from({ length: totalPages }, (_, i) => i + 1)
          .filter((p) => {
            if (totalPages <= 5) return true
            if (p === 1 || p === totalPages) return true
            return Math.abs(p - currentPage) <= 1
          })
          .map((p, idx, arr) => {
            const prev = arr[idx - 1]
            const showEllipsis = prev && p - prev > 1
            return (
              <span key={p} className="flex items-center gap-1">
                {showEllipsis && <span className="px-1 text-[#434343]">...</span>}
                <button
                  type="button"
                  onClick={() => onPageChange(p)}
                  className={`w-8 h-8 rounded-lg font-semibold flex items-center justify-center shadow-2xs transition-colors ${
                    currentPage === p
                      ? 'bg-[#E46E2E] text-white'
                      : 'bg-white border border-[#E5E5E0] hover:bg-[#efeeea] text-[#222222]'
                  }`}
                >
                  {p}
                </button>
              </span>
            )
          })}

        <button
          type="button"
          disabled={currentPage === totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E5E5E0] hover:bg-[#efeeea] font-medium text-[#434343] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
        >
          <span className="hidden sm:inline">Sau</span>
          <span className="material-symbols-outlined text-[16px]">chevron_right</span>
        </button>
      </div>
    </div>
  )
}
