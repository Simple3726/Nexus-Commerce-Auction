import { Button } from '../../ui/button'
import { Select } from '../../ui/select'

const USER_ROWS_PER_PAGE_OPTIONS = [
  { value: '10', label: '10' },
  { value: '25', label: '25' },
  { value: '50', label: '50' },
  { value: '100', label: '100' },
]

export default function UserPagination({
  currentPage = 1,
  totalPages = 1,
  totalItemsCount = 0,
  displayedCount = 0,
  selectedCount = 0,
  rowsPerPage = 10,
  onRowsPerPageChange,
  onPageChange,
}) {
  const numericTotal = Number(totalItemsCount) || 0
  const startItem = numericTotal === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1
  const endItem = numericTotal === 0 ? 0 : Math.min(startItem + displayedCount - 1, numericTotal)

  return (
    <div
      className="bg-white border-t border-[#E5E5E0] px-4 sm:px-6 py-3.5 sm:py-4 flex flex-col md:flex-row items-center justify-between gap-3 sm:gap-4 rounded-b-2xl shadow-2xs font-nimbus"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      {/* Left: Status & Selection Counter */}
      <div className="flex items-center gap-2 sm:gap-3 text-xs text-[#434343] flex-wrap justify-center md:justify-start w-full md:w-auto">
        <span className="text-center sm:text-left tabular-nums">
          Hiển thị <strong className="text-[#222222] font-semibold">{startItem}–{endItem}</strong> /{' '}
          <strong className="text-[#222222] font-semibold">{numericTotal.toLocaleString('vi-VN')}</strong> người dùng
        </span>
        <span className="text-[#cfc4c5] hidden sm:inline" aria-hidden="true">•</span>
        <span className="bg-[#FAF9F5] border border-[#E5E5E0] px-2 py-0.5 rounded text-[11px] font-medium text-[#222222] tabular-nums">
          Đã chọn: {selectedCount}
        </span>
        <span className="text-[#cfc4c5] hidden sm:inline" aria-hidden="true">•</span>
        <div className="flex items-center gap-1.5">
          <label htmlFor="user-rows-per-page">Số dòng:</label>
          <div className="w-20">
            <Select
              id="user-rows-per-page"
              ariaLabel="Số dòng mỗi trang"
              size="sm"
              searchable={false}
              value={String(rowsPerPage)}
              onValueChange={(val) => onRowsPerPageChange?.(Number(val))}
              options={USER_ROWS_PER_PAGE_OPTIONS}
            />
          </div>
        </div>
      </div>

      {/* Right: Mobile Compact Pagination */}
      <div className="flex sm:hidden items-center justify-between w-full pt-2 border-t border-[#E5E5E0]/60">
        <Button
          variant="outline"
          size="xs"
          disabled={currentPage <= 1}
          onClick={() => onPageChange?.(currentPage - 1)}
          aria-label="Trang trước"
          className="h-8 px-3 gap-0.5"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">chevron_left</span>
          Trước
        </Button>

        <span className="text-xs font-semibold text-[#222222] tabular-nums">
          Trang {currentPage} / {totalPages.toLocaleString('vi-VN')}
        </span>

        <Button
          variant="outline"
          size="xs"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange?.(currentPage + 1)}
          aria-label="Trang sau"
          className="h-8 px-3 gap-0.5"
        >
          Sau
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">chevron_right</span>
        </Button>
      </div>

      {/* Right: Tablet & Desktop Full Pagination Controls */}
      <nav aria-label="Phân trang danh sách người dùng" className="hidden sm:flex items-center gap-1">
        <Button
          variant="outline"
          size="xs"
          disabled={currentPage <= 1}
          onClick={() => onPageChange?.(currentPage - 1)}
          aria-label="Trang trước"
          className="h-8 px-2.5 gap-1"
        >
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            chevron_left
          </span>
          Trước
        </Button>

        {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map((p) => (
          <Button
            key={p}
            variant={currentPage === p ? 'brand' : 'outline'}
            size="xs"
            onClick={() => onPageChange?.(p)}
            aria-label={`Trang ${p}`}
            aria-current={currentPage === p ? 'page' : undefined}
            className="w-8 h-8 p-0"
          >
            {p}
          </Button>
        ))}

        {totalPages > 5 && (
          <>
            <span className="px-1 text-xs text-[#434343] select-none" aria-hidden="true">...</span>
            <Button
              variant={currentPage === totalPages ? 'brand' : 'outline'}
              size="xs"
              onClick={() => onPageChange?.(totalPages)}
              aria-label={`Trang ${totalPages}`}
              aria-current={currentPage === totalPages ? 'page' : undefined}
              className="w-8 h-8 p-0"
            >
              {totalPages}
            </Button>
          </>
        )}

        <Button
          variant="outline"
          size="xs"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange?.(currentPage + 1)}
          aria-label="Trang sau"
          className="h-8 px-2.5 gap-1"
        >
          Sau
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            chevron_right
          </span>
        </Button>
      </nav>
    </div>
  )
}
