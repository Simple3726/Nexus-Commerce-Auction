import { Button } from './button'
import { Select } from './select'
import { cn } from './cn'

function buildPageNumbers(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1)
  }

  const pages = [1]
  const start = Math.max(2, currentPage - 1)
  const end = Math.min(totalPages - 1, currentPage + 1)

  if (start > 2) pages.push('ellipsis-start')
  for (let p = start; p <= end; p++) {
    pages.push(p)
  }
  if (end < totalPages - 1) pages.push('ellipsis-end')
  pages.push(totalPages)

  return pages
}

export function PaginationBar({
  currentPage = 1,
  totalPages = 1,
  totalItems = 0,
  pageSize = 10,
  pageSizeOptions = [10, 20, 50],
  onPageChange,
  onPageSizeChange,
  showSummary = true,
  borderless = false,
  itemLabel = 'mục',
  ariaLabel = 'Điều hướng phân trang',
  className,
}) {
  const safeTotalPages = Math.max(1, Number(totalPages) || 1)
  const safeCurrentPage = Math.min(Math.max(1, Number(currentPage) || 1), safeTotalPages)
  const safePageSize = Math.max(1, Number(pageSize) || 10)
  const safeTotalItems = Math.max(0, Number(totalItems) || 0)

  if (!showSummary && safeTotalPages <= 1) {
    return null
  }

  const startCount = safeTotalItems === 0 ? 0 : (safeCurrentPage - 1) * safePageSize + 1
  const endCount = Math.min(safeTotalItems, safeCurrentPage * safePageSize)
  const pageTokens = buildPageNumbers(safeCurrentPage, safeTotalPages)
  const navButtonVariant = borderless ? 'ghost' : 'outline'

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        'flex flex-col sm:flex-row items-center gap-3',
        borderless
          ? 'px-0 py-2 bg-transparent border-0'
          : 'px-4 py-3.5 border-t border-neutral-200/80 bg-[#FAF8F5]/60',
        showSummary ? 'justify-between' : 'justify-center',
        className
      )}
    >
      {showSummary && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-600">
          <span>
            Hiển thị{' '}
            <strong className="font-bold text-neutral-900 tabular-nums">{`${startCount}–${endCount}`}</strong>
            {' trên '}
            <strong className="font-bold text-neutral-900 tabular-nums">{`${safeTotalItems} ${itemLabel}`}</strong>
          </span>

          {typeof onPageSizeChange === 'function' && (
            <div className="flex items-center gap-2">
              <span className="text-neutral-500">Mỗi trang:</span>
              <Select
                value={String(safePageSize)}
                onValueChange={(val) => onPageSizeChange(Number(val))}
                size="sm"
                ariaLabel={`Số ${itemLabel} mỗi trang`}
                searchable={false}
                className="w-[88px]"
                options={pageSizeOptions.map((opt) => ({
                  value: String(opt),
                  label: `${opt}`,
                }))}
              />
            </div>
          )}
        </div>
      )}

      {safeTotalPages > 1 && typeof onPageChange === 'function' && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <Button
            type="button"
            variant={navButtonVariant}
            size="sm"
            disabled={safeCurrentPage <= 1}
            onClick={() => onPageChange(safeCurrentPage - 1)}
            aria-label="Trang trước"
            className={cn('h-8 w-8 p-0', borderless && 'text-neutral-700 hover:bg-neutral-200/50')}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
              chevron_left
            </span>
          </Button>

          <div className="flex items-center gap-1">
            {pageTokens.map((token) => {
              if (typeof token === 'string') {
                return (
                  <span
                    key={token}
                    aria-hidden="true"
                    className="px-1.5 text-xs text-neutral-400 select-none"
                  >
                    ...
                  </span>
                )
              }

              const isCurrent = token === safeCurrentPage
              return (
                <Button
                  key={token}
                  type="button"
                  variant={isCurrent ? 'brand' : navButtonVariant}
                  size="sm"
                  onClick={() => onPageChange(token)}
                  aria-label={`Trang ${token}`}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={cn(
                    'h-8 min-w-8 px-2 text-xs tabular-nums font-semibold',
                    !isCurrent &&
                      (borderless
                        ? 'text-neutral-700 hover:bg-neutral-200/50'
                        : 'bg-white text-neutral-700 hover:bg-neutral-100'),
                    borderless && isCurrent && 'shadow-none'
                  )}
                >
                  {token}
                </Button>
              )
            })}
          </div>

          <Button
            type="button"
            variant={navButtonVariant}
            size="sm"
            disabled={safeCurrentPage >= safeTotalPages}
            onClick={() => onPageChange(safeCurrentPage + 1)}
            aria-label="Trang sau"
            className={cn('h-8 w-8 p-0', borderless && 'text-neutral-700 hover:bg-neutral-200/50')}
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
              chevron_right
            </span>
          </Button>
        </div>
      )}
    </nav>
  )
}
