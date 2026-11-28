import { Button, Select } from '../../ui'

const ROWS_PER_PAGE_OPTIONS = [
  { value: '10', label: '10' },
  { value: '25', label: '25' },
  { value: '50', label: '50' },
  { value: '100', label: '100' },
]

export default function TicketListPagination({
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  rowsPerPage = 10,
  onRowsPerPageChange,
  onPageChange,
  selectedCount = 0,
  currentCount = 0,
}) {
  const safeTotalPages = Math.max(1, totalPages)
  const safePage = Math.min(Math.max(1, currentPage), safeTotalPages)
  const startItem = totalItems === 0 ? 0 : (safePage - 1) * rowsPerPage + 1
  const endItem =
    totalItems === 0 ? 0 : Math.min(safePage * rowsPerPage, totalItems) || currentCount

  return (
    <div className="p-4 bg-[#f4f4f0] rounded-xl border border-[#E5E5E0] flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-[#434343]">
      {/* Summary Counters */}
      <div className="flex flex-wrap items-center gap-2 text-center sm:text-left">
        <span className="tabular-nums">
          Hiển thị <strong className="text-[#222222]">{startItem} - {endItem}</strong> trên tổng số{' '}
          <strong className="text-[#222222]">{totalItems}</strong> phiếu
        </span>
        <span className="text-[#8b7267]/60" aria-hidden="true">|</span>
        <span id="selected-counter" className="tabular-nums">
          Đã chọn: <strong className="text-[#222222]">{selectedCount} phiếu</strong>
        </span>
        <span className="text-[#8b7267]/60" aria-hidden="true">|</span>
        <div className="flex items-center gap-1.5">
          <span>Số dòng mỗi trang:</span>
          <div className="w-[74px]">
            <Select
              ariaLabel="Số dòng mỗi trang"
              value={String(rowsPerPage)}
              onValueChange={(val) =>
                onRowsPerPageChange && onRowsPerPageChange(Number(val))
              }
              options={ROWS_PER_PAGE_OPTIONS}
              size="sm"
              searchable={false}
              triggerClassName="h-7 bg-white border-[#E5E5E0] text-xs font-semibold text-[#222222]"
            />
          </div>
        </div>
      </div>

      {/* Pagination Buttons */}
      <nav
        className="flex items-center gap-1"
        aria-label="Điều hướng phân trang phiếu hỗ trợ"
      >
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={safePage <= 1}
          onClick={() => onPageChange && onPageChange(Math.max(1, safePage - 1))}
          aria-label="Trang trước"
          className="px-2.5 h-8 rounded-lg bg-white border-[#E5E5E0] hover:bg-[#efeeea] font-medium text-[#434343] cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">chevron_left</span>
          <span className="hidden sm:inline">Trước</span>
        </Button>

        {Array.from({ length: safeTotalPages }, (_, i) => i + 1)
          .filter((p) => {
            if (safeTotalPages <= 5) return true
            if (p === 1 || p === safeTotalPages) return true
            return Math.abs(p - safePage) <= 1
          })
          .map((p, idx, arr) => {
            const prev = arr[idx - 1]
            const showEllipsis = prev && p - prev > 1
            return (
              <span key={p} className="flex items-center gap-1">
                {showEllipsis && (
                  <span className="px-1 text-[#434343]" aria-hidden="true">
                    ...
                  </span>
                )}
                <Button
                  type="button"
                  variant={safePage === p ? 'brand' : 'outline'}
                  size="icon-xs"
                  onClick={() => onPageChange && onPageChange(p)}
                  aria-current={safePage === p ? 'page' : undefined}
                  aria-label={`Trang ${p}`}
                  className={`w-8 h-8 rounded-lg font-semibold tabular-nums cursor-pointer ${
                    safePage === p
                      ? 'bg-[#E46E2E] text-white border-[#E46E2E]'
                      : 'bg-white border-[#E5E5E0] hover:bg-[#efeeea] text-[#222222]'
                  }`}
                >
                  {p}
                </Button>
              </span>
            )
          })}

        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={safePage >= safeTotalPages}
          onClick={() =>
            onPageChange && onPageChange(Math.min(safeTotalPages, safePage + 1))
          }
          aria-label="Trang sau"
          className="px-2.5 h-8 rounded-lg bg-white border-[#E5E5E0] hover:bg-[#efeeea] font-medium text-[#434343] cursor-pointer"
        >
          <span className="hidden sm:inline">Sau</span>
          <span className="material-symbols-outlined text-[16px]">chevron_right</span>
        </Button>
      </nav>
    </div>
  )
}
