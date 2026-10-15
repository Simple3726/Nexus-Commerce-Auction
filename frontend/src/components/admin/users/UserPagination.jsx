import React from 'react'

export default function UserPagination({
  currentPage = 1,
  totalPages = 14285,
  totalItemsCount = '142,850',
  displayedCount = 8,
  selectedCount = 0,
  rowsPerPage = 10,
  onRowsPerPageChange,
  onPageChange,
}) {
  return (
    <div className="bg-white border-t border-[#E5E5E0] px-4 sm:px-6 py-3.5 sm:py-4 flex flex-col md:flex-row items-center justify-between gap-3 sm:gap-4 rounded-b-xl shadow-2xs">
      {/* Left: Status & Selection Counter */}
      <div className="flex items-center gap-2 sm:gap-3 text-xs text-[#434343] flex-wrap justify-center md:justify-start w-full md:w-auto">
        <span className="text-center sm:text-left">
          Showing <strong className="text-[#222222] font-semibold">1 to {displayedCount}</strong> of{' '}
          <strong className="text-[#222222] font-semibold">{totalItemsCount}</strong> users
        </span>
        <span className="text-[#cfc4c5] hidden sm:inline">•</span>
        <span className="bg-[#FAF9F5] border border-[#E5E5E0] px-2 py-0.5 rounded text-[11px] font-medium text-[#222222]">
          Selected: {selectedCount} {selectedCount === 1 ? 'user' : 'users'}
        </span>
        <span className="text-[#cfc4c5] hidden sm:inline">•</span>
        <div className="flex items-center gap-1.5">
          <span>Rows:</span>
          <select
            value={rowsPerPage}
            onChange={(e) => onRowsPerPageChange?.(Number(e.target.value))}
            className="bg-white border border-[#E5E5E0] text-xs font-semibold text-[#222222] rounded px-1.5 sm:px-2 py-1 outline-none cursor-pointer hover:border-[#7e7576] transition-colors"
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
        </div>
      </div>

      {/* Right: Mobile Compact Pagination (iPhone) */}
      <div className="flex sm:hidden items-center justify-between w-full pt-2 border-t border-[#E5E5E0]/60">
        <button
          type="button"
          disabled={currentPage === 1}
          onClick={() => onPageChange?.(currentPage - 1)}
          className="inline-flex items-center justify-center px-3 py-1.5 rounded border border-[#E5E5E0] text-xs font-medium text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px] mr-0.5">chevron_left</span>
          Prev
        </button>

        <span className="text-xs font-semibold text-[#222222]">
          Page {currentPage} of {totalPages.toLocaleString()}
        </span>

        <button
          type="button"
          disabled={currentPage === totalPages}
          onClick={() => onPageChange?.(currentPage + 1)}
          className="inline-flex items-center justify-center px-3 py-1.5 rounded border border-[#E5E5E0] text-xs font-medium text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          Next
          <span className="material-symbols-outlined text-[16px] ml-0.5">chevron_right</span>
        </button>
      </div>

      {/* Right: Tablet & Desktop Full Pagination Controls (iPad / Desktop) */}
      <nav aria-label="Table Pagination" className="hidden sm:flex items-center gap-1">
        <button
          type="button"
          disabled={currentPage === 1}
          onClick={() => onPageChange?.(currentPage - 1)}
          className="inline-flex items-center justify-center px-2.5 py-1.5 rounded border border-[#E5E5E0] text-xs font-medium text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px] mr-1">
            chevron_left
          </span>
          Previous
        </button>

        <button
          type="button"
          onClick={() => onPageChange?.(1)}
          className={`w-8 h-8 rounded text-xs font-bold flex items-center justify-center transition-colors cursor-pointer ${
            currentPage === 1
              ? 'bg-[#E46E2E] text-white'
              : 'text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] border border-transparent hover:border-[#E5E5E0]'
          }`}
        >
          1
        </button>

        <button
          type="button"
          onClick={() => onPageChange?.(2)}
          className={`w-8 h-8 rounded text-xs font-medium flex items-center justify-center transition-colors cursor-pointer ${
            currentPage === 2
              ? 'bg-[#E46E2E] text-white font-bold'
              : 'text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] border border-transparent hover:border-[#E5E5E0]'
          }`}
        >
          2
        </button>

        <button
          type="button"
          onClick={() => onPageChange?.(3)}
          className={`w-8 h-8 rounded text-xs font-medium flex items-center justify-center transition-colors cursor-pointer ${
            currentPage === 3
              ? 'bg-[#E46E2E] text-white font-bold'
              : 'text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] border border-transparent hover:border-[#E5E5E0]'
          }`}
        >
          3
        </button>

        <span className="px-1 text-xs text-[#434343] select-none">...</span>

        <button
          type="button"
          onClick={() => onPageChange?.(totalPages)}
          className={`w-8 h-8 rounded text-xs font-medium flex items-center justify-center transition-colors cursor-pointer ${
            currentPage === totalPages
              ? 'bg-[#E46E2E] text-white font-bold'
              : 'text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] border border-transparent hover:border-[#E5E5E0]'
          }`}
        >
          14,285
        </button>

        <button
          type="button"
          disabled={currentPage === totalPages}
          onClick={() => onPageChange?.(currentPage + 1)}
          className="inline-flex items-center justify-center px-2.5 py-1.5 rounded border border-[#E5E5E0] text-xs font-medium text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          Next
          <span className="material-symbols-outlined text-[16px] ml-1">
            chevron_right
          </span>
        </button>
      </nav>
    </div>
  )
}
