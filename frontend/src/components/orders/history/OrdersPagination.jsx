/**
 * OrdersPagination Component
 * Warm Editorial clean pagination bar
 */

export const OrdersPagination = ({
  currentPage = 1,
  totalPages = 4,
  startCount = 1,
  endCount = 4,
  totalCount = 14,
  onPageChange,
}) => {
  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-4 px-2 mb-12 border-t border-surface-container-high">
      {/* Telemetry Count */}
      <div className="text-xs sm:text-sm text-secondary">
        Showing{' '}
        <span className="font-semibold text-on-surface tabular-nums">
          {startCount}
        </span>{' '}
        to{' '}
        <span className="font-semibold text-on-surface tabular-nums">
          {endCount}
        </span>{' '}
        of{' '}
        <span className="font-semibold text-on-surface tabular-nums">
          {totalCount}
        </span>{' '}
        total transactions
      </div>

      {/* Page Stepper Controls */}
      <div className="flex items-center gap-2">
        {/* Previous Button */}
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          className="px-3 py-1.5 rounded-lg border border-surface-container-high bg-surface-container-lowest text-secondary hover:text-on-surface text-xs sm:text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-base">chevron_left</span>
          <span>Previous</span>
        </button>

        {/* Page Numbers */}
        <div className="flex items-center gap-1">
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
            const isActive = page === currentPage;
            return (
              <button
                key={page}
                type="button"
                onClick={() => onPageChange(page)}
                className={`w-8 h-8 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-primary text-white shadow-xs'
                    : 'bg-surface-container-lowest border border-surface-container-high hover:bg-surface-container text-on-surface'
                }`}
              >
                {page}
              </button>
            );
          })}
        </div>

        {/* Next Button */}
        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          className="px-3 py-1.5 rounded-lg border border-surface-container-high bg-surface-container-lowest text-on-surface hover:bg-surface-container text-xs sm:text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 transition-colors cursor-pointer"
        >
          <span>Next</span>
          <span className="material-symbols-outlined text-base">chevron_right</span>
        </button>
      </div>
    </div>
  );
};
