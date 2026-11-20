/**
 * OrdersFilterToolbar Component
 * Filter, search, and sorting controls with active filter chips
 */
import { Button, Input, Select } from '../../ui';

const STATUS_OPTIONS = [
  { value: 'all', label: 'Tất cả trạng thái' },
  { value: 'in_transit', label: 'Đang vận chuyển' },
  { value: 'delivered', label: 'Đã giao hàng' },
  { value: 'pending_payment', label: 'Chờ thanh toán' },
  { value: 'winning', label: 'Đang dẫn đầu' },
  { value: 'outbid', label: 'Bị vượt giá' },
  { value: 'cancelled', label: 'Đã hủy' },
];

const STATUS_LABELS = {
  all: 'Tất cả trạng thái',
  in_transit: 'Đang vận chuyển',
  delivered: 'Đã giao hàng',
  pending_payment: 'Chờ thanh toán',
  winning: 'Đang dẫn đầu',
  outbid: 'Bị vượt giá',
  cancelled: 'Đã hủy',
};

const TIMEFRAME_OPTIONS = [
  { value: 'all', label: 'Tất cả thời gian' },
  { value: '30_days', label: '30 ngày gần nhất' },
  { value: '3_months', label: '3 tháng gần đây' },
  { value: 'this_year', label: 'Trong năm nay' },
];

const TIMEFRAME_LABELS = {
  all: 'Tất cả thời gian',
  all_time: 'Tất cả thời gian',
  '30_days': '30 ngày gần nhất',
  '3_months': '3 tháng gần đây',
  this_year: 'Trong năm nay',
  '2025': 'Năm 2025',
};

const SORT_OPTIONS = [
  { value: 'recent', label: 'Mới nhất trước' },
  { value: 'oldest', label: 'Cũ nhất trước' },
  { value: 'highest_value', label: 'Giá trị cao nhất' },
  { value: 'lowest_value', label: 'Giá trị thấp nhất' },
  { value: 'ending_soon', label: 'Sắp kết thúc' },
];

export const OrdersFilterToolbar = ({
  searchTerm,
  onSearchChange,
  statusFilter,
  onStatusChange,
  timeframeFilter,
  onTimeframeChange,
  sortFilter,
  onSortChange,
  onResetFilters,
}) => {
  const isTimeframeFiltered = Boolean(timeframeFilter && timeframeFilter !== 'all' && timeframeFilter !== 'all_time');
  const isStatusFiltered = Boolean(statusFilter && statusFilter !== 'all');
  const isSearchFiltered = Boolean(searchTerm && searchTerm.trim());
  const hasActiveFilters = isTimeframeFiltered || isStatusFiltered || isSearchFiltered;

  return (
    <section aria-label="Bộ lọc và sắp xếp đơn hàng" className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-4 mb-6 shadow-2xs">
      {/* Top Filter Bar: Search + Dropdowns */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
        {/* Search Input */}
        <div className="relative flex-1">
          <span aria-hidden="true" className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none text-[1.2rem]">
            search
          </span>
          <Input
            type="text"
            aria-label="Tìm kiếm theo mã đơn, mã lô hoặc tên sản phẩm"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm kiếm theo mã đơn, mã lô hoặc tên sản phẩm..."
            className="pl-10 pr-9 py-2 bg-surface border-surface-container-high text-on-surface"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-on-surface cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              title="Xóa tìm kiếm"
              aria-label="Xóa tìm kiếm"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-sm">close</span>
            </button>
          )}
        </div>

        {/* Filter Dropdowns Cluster */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Status filter */}
          <div className="flex items-center gap-2">
            <span className="text-secondary text-xs font-medium whitespace-nowrap">Trạng thái:</span>
            <Select
              id="orders-status-filter"
              value={statusFilter}
              onValueChange={onStatusChange}
              size="sm"
              ariaLabel="Lọc theo trạng thái đơn hàng"
              searchable={false}
              className="w-[175px]"
              options={STATUS_OPTIONS}
            />
          </div>

          {/* Timeframe filter */}
          <div className="flex items-center gap-2">
            <span className="text-secondary text-xs font-medium whitespace-nowrap">Thời gian:</span>
            <Select
              id="orders-timeframe-filter"
              value={timeframeFilter}
              onValueChange={onTimeframeChange}
              size="sm"
              ariaLabel="Lọc theo khoảng thời gian"
              searchable={false}
              className="w-[170px]"
              options={TIMEFRAME_OPTIONS}
            />
          </div>

          {/* Sort filter */}
          <div className="flex items-center gap-2">
            <span className="text-secondary text-xs font-medium whitespace-nowrap">Sắp xếp:</span>
            <Select
              id="orders-sort-filter"
              value={sortFilter}
              onValueChange={onSortChange}
              size="sm"
              ariaLabel="Sắp xếp danh sách đơn hàng"
              searchable={false}
              className="w-[170px]"
              options={SORT_OPTIONS}
            />
          </div>
        </div>
      </div>

      {/* Active Filter Pill Badges */}
      {hasActiveFilters && (
        <div className="flex items-center flex-wrap gap-2 pt-3 mt-3 border-t border-surface-container-high text-xs">
          <span className="text-secondary font-medium">Bộ lọc đang áp dụng:</span>

          {isTimeframeFiltered && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container text-on-surface border border-surface-container-high">
              <span>
                Thời gian:{' '}
                <strong className="font-semibold">
                  {TIMEFRAME_LABELS[timeframeFilter] || timeframeFilter}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => onTimeframeChange('all')}
                className="hover:text-primary transition-colors flex items-center cursor-pointer"
                title="Bỏ lọc thời gian"
              >
                <span className="material-symbols-outlined text-[13px]">close</span>
              </button>
            </span>
          )}

          {isStatusFiltered && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/20">
              <span>
                Trạng thái:{' '}
                <strong className="font-semibold">
                  {STATUS_LABELS[statusFilter] || statusFilter}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => onStatusChange('all')}
                className="hover:text-primary-dark transition-colors flex items-center cursor-pointer"
                title="Bỏ lọc trạng thái"
              >
                <span className="material-symbols-outlined text-[13px]">close</span>
              </button>
            </span>
          )}

          {isSearchFiltered && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container text-on-surface border border-surface-container-high">
              <span>Từ khóa: &ldquo;{searchTerm}&rdquo;</span>
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="hover:text-primary transition-colors flex items-center cursor-pointer"
                title="Xóa từ khóa tìm kiếm"
              >
                <span className="material-symbols-outlined text-[13px]">close</span>
              </button>
            </span>
          )}

          <Button
            type="button"
            variant="link"
            size="sm"
            onClick={onResetFilters}
            className="text-primary text-xs font-semibold ml-1 h-auto px-1.5 py-0.5"
          >
            Đặt lại tất cả bộ lọc
          </Button>
        </div>
      )}
    </section>
  );
};
