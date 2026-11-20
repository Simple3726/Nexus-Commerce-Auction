import { Badge, Button, Select } from '../../ui'

const ROWS_PER_PAGE_OPTIONS = [
  { value: '5', label: '5 dòng' },
  { value: '10', label: '10 dòng' },
  { value: '20', label: '20 dòng' },
  { value: '50', label: '50 dòng' },
]

export default function PromotionTable({
  promotions = [],
  totalCount,
  isLoading = false,
  selectedPromoIds = [],
  onToggleSelectAll,
  onToggleSelectOne,
  onCopyPromoCode,
  onViewDetails,
  onEditPromotion,
  onTogglePause,
  onDeactivatePromotion,
  rowsPerPage = 10,
  onRowsPerPageChange,
  currentPage = 1,
  onPageChange,
}) {
  const totalItems = totalCount ?? promotions.length
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage))
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages)
  const startItem = totalItems === 0 ? 0 : (safeCurrentPage - 1) * rowsPerPage + 1
  const endItem = Math.min(safeCurrentPage * rowsPerPage, totalItems)

  const displayedPromotions =
    totalCount !== undefined && promotions.length <= rowsPerPage
      ? promotions
      : promotions.slice((safeCurrentPage - 1) * rowsPerPage, safeCurrentPage * rowsPerPage)

  const isAllSelected =
    displayedPromotions.length > 0 &&
    displayedPromotions.every((p) => selectedPromoIds.includes(p.id))

  const getStatusBadge = (status) => {
    switch (status) {
      case 'ACTIVE':
        return (
          <Badge
            variant="outline"
            className="gap-1.5 px-2.5 py-1 text-xs font-semibold bg-emerald-50 text-emerald-700 border-emerald-200 whitespace-nowrap"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" aria-hidden="true"></span>
            <span>Đang chạy</span>
          </Badge>
        )
      case 'SCHEDULED':
        return (
          <Badge
            variant="outline"
            className="gap-1.5 px-2.5 py-1 text-xs font-semibold bg-sky-50 text-sky-700 border-sky-200 whitespace-nowrap"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-sky-600 shrink-0" aria-hidden="true"></span>
            <span>Đã lên lịch</span>
          </Badge>
        )
      case 'PAUSED':
        return (
          <Badge
            variant="outline"
            className="gap-1.5 px-2.5 py-1 text-xs font-semibold bg-amber-50 text-amber-800 border-amber-200 whitespace-nowrap"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600 shrink-0" aria-hidden="true"></span>
            <span>Tạm dừng</span>
          </Badge>
        )
      case 'EXPIRED':
      default:
        return (
          <Badge
            variant="outline"
            className="gap-1.5 px-2.5 py-1 text-xs font-medium bg-neutral-100 text-[#434343] border-neutral-200 whitespace-nowrap"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-neutral-500 shrink-0" aria-hidden="true"></span>
            <span>Hết hạn</span>
          </Badge>
        )
    }
  }

  const getScopeBadge = (promo) => {
    const scope = (promo.scope || '').toUpperCase()
    if (scope === 'SHIPPING' || (promo.scopeBadge || '').toLowerCase().includes('ship')) {
      return (
        <Badge
          variant="outline"
          className="gap-1 px-2.5 py-1 text-xs font-semibold bg-cyan-50 text-cyan-800 border-cyan-200 whitespace-nowrap"
        >
          <span className="material-symbols-outlined text-[15px] text-cyan-700" aria-hidden="true">
            local_shipping
          </span>
          <span>Vận chuyển</span>
        </Badge>
      )
    }
    if (scope === 'CATEGORY' || (promo.scopeBadge || '').toLowerCase().includes('cat')) {
      const catCount = promo.categoryTargets?.categoryNames?.length || 1
      const catName = promo.categoryTargets?.categoryNames?.[0] || 'Theo danh mục'
      return (
        <Badge
          variant="outline"
          className="gap-1 px-2.5 py-1 text-xs font-semibold bg-purple-50 text-purple-800 border-purple-200 whitespace-nowrap tabular-nums"
          title={promo.categoryTargets?.categoryNames?.join(', ') || catName}
        >
          <span className="material-symbols-outlined text-[15px] text-purple-700" aria-hidden="true">
            category
          </span>
          <span className="truncate max-w-[150px]">
            {catCount > 1 ? `${catName} (+${catCount - 1})` : catName}
          </span>
        </Badge>
      )
    }
    return (
      <Badge
        variant="outline"
        className="gap-1 px-2.5 py-1 text-xs font-medium bg-neutral-100 text-[#434343] border-[#E5E5E0] whitespace-nowrap"
      >
        <span className="material-symbols-outlined text-[15px] text-[#525252]" aria-hidden="true">
          public
        </span>
        <span>Toàn sàn</span>
      </Badge>
    )
  }

  const getProgressBarColor = (status, pct) => {
    if (status === 'EXPIRED') return 'bg-neutral-600'
    if (status === 'PAUSED') return 'bg-amber-500'
    if (status === 'SCHEDULED') return 'bg-sky-500'
    if (pct >= 90) return 'bg-amber-600'
    return 'bg-[#222222]'
  }

  return (
    <div
      className="w-full bg-white rounded-2xl border border-[#E5E5E0] shadow-xs font-nimbus"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      <div className="overflow-x-auto rounded-t-2xl">
        <table aria-label="Bảng danh sách chiến dịch khuyến mãi và voucher" className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#FAF9F5] border-b border-[#E5E5E0] text-[11px] font-bold uppercase tracking-wider text-[#434343]">
              <th scope="col" className="py-3.5 pl-4 pr-2 w-10 text-center">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Chọn tất cả chiến dịch khuyến mãi"
                  className="w-4 h-4 rounded border-[#cfc4c5] accent-[#E46E2E] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
                />
              </th>
              <th scope="col" className="py-4 px-3.5 min-w-[280px] whitespace-nowrap">
                Chiến dịch &amp; Mã khuyến mãi
              </th>
              <th scope="col" className="py-4 px-3.5 min-w-[150px] whitespace-nowrap">
                Phạm vi
              </th>
              <th scope="col" className="py-4 px-3.5 min-w-[160px] whitespace-nowrap">
                Mức ưu đãi
              </th>
              <th scope="col" className="py-4 px-3.5 min-w-[200px] whitespace-nowrap">
                Hạn mức &amp; Tiến độ
              </th>
              <th scope="col" className="py-4 px-3.5 min-w-[170px] whitespace-nowrap">
                Thời hạn hiệu lực
              </th>
              <th scope="col" className="py-4 px-3.5 min-w-[135px] whitespace-nowrap">
                Trạng thái
              </th>
              <th scope="col" className="py-4 pl-3.5 pr-4 text-right min-w-[140px] whitespace-nowrap">
                Thao tác
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E5E5E0] text-sm text-[#434343]">
            {isLoading && displayedPromotions.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#434343]">
                  <div
                    className="flex flex-col items-center justify-center gap-2.5"
                    role="status"
                    aria-live="polite"
                  >
                    <div className="w-10 h-10 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E]">
                      <span className="material-symbols-outlined text-[22px] animate-spin" aria-hidden="true">
                        sync
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#1b1c1a]">
                      Đang tải danh sách khuyến mãi...
                    </p>
                    <p className="text-xs text-[#525252]">
                      Hệ thống đang đồng bộ các chiến dịch khuyến mãi, vui lòng chờ giây lát.
                    </p>
                  </div>
                </td>
              </tr>
            ) : displayedPromotions.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#434343]">
                  <div
                    className="flex flex-col items-center justify-center gap-2"
                    role="status"
                    aria-live="polite"
                  >
                    <span className="material-symbols-outlined text-[36px] text-[#737373]" aria-hidden="true">
                      confirmation_number
                    </span>
                    <p className="text-sm font-medium text-[#222222]">
                      Không có chiến dịch khuyến mãi nào phù hợp với bộ lọc.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              displayedPromotions.map((promo) => {
                const isSelected = selectedPromoIds.includes(promo.id)
                const isPaused = promo.status === 'PAUSED'
                const isExpired = promo.status === 'EXPIRED'
                const usagePct = Math.min(Math.max(Number(promo.usagePct || 0), 0), 100)

                return (
                  <tr
                    key={promo.id}
                    className={`hover:bg-[#FAF9F5]/70 transition-colors ${
                      isSelected ? 'bg-[#E46E2E]/5' : ''
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="py-3.5 pl-4 pr-2 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelectOne?.(promo.id)}
                        aria-label={`Chọn chiến dịch ${promo.code}`}
                        className="w-4 h-4 rounded border-[#cfc4c5] accent-[#E46E2E] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
                      />
                    </td>

                    {/* Campaign & Promo Code */}
                    <td className="py-4 px-3.5">
                      <div className="flex flex-col gap-1.5 min-w-0 max-w-[290px]">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onViewDetails?.(promo)}
                            className="font-semibold text-sm text-left text-[#1b1c1a] hover:text-[#E46E2E] cursor-pointer transition-colors line-clamp-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E] rounded"
                            title={promo.name}
                          >
                            {promo.name}
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                          <code className="font-mono tabular-nums text-[12px] font-semibold px-2 py-0.5 rounded bg-[#FAF9F5] border border-[#E5E5E0] text-[#222222] select-all">
                            {promo.code}
                          </code>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => onCopyPromoCode?.(promo.code)}
                            aria-label={`Sao chép mã ${promo.code}`}
                            title="Sao chép mã"
                            className="text-[#434343] hover:text-[#222222]"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              content_copy
                            </span>
                          </Button>
                        </div>
                        <p className="text-xs text-[#525252] line-clamp-1">{promo.description}</p>
                      </div>
                    </td>

                    {/* Scope Badge */}
                    <td className="py-4 px-3.5 whitespace-nowrap">{getScopeBadge(promo)}</td>

                    {/* Discount Value */}
                    <td className="py-4 px-3.5 whitespace-nowrap">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-bold text-[15px] text-[#1b1c1a] tabular-nums">
                          {promo.discountLabel}
                        </span>
                        <span className="text-xs text-[#525252] tabular-nums">{promo.maxCap}</span>
                        <span className="text-xs text-[#434343] mt-0.5 bg-[#FAF9F5] w-fit px-2 py-0.5 rounded border border-[#E5E5E0] tabular-nums">
                          {promo.minSpend}
                        </span>
                      </div>
                    </td>

                    {/* Usage Limit & Velocity */}
                    <td className="py-4 px-3.5">
                      <div className="flex flex-col gap-1 max-w-[200px]">
                        <div className="flex items-center justify-between text-xs tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-[#222222]">
                            {Number(promo.used || 0).toLocaleString('vi-VN')} /{' '}
                            {Number(promo.limit || 0).toLocaleString('vi-VN')}
                          </span>
                          <span className="text-[#434343] font-medium">{usagePct}%</span>
                        </div>
                        <div
                          className="w-full h-1.5 bg-[#E5E5E0] rounded-full overflow-hidden"
                          role="progressbar"
                          aria-label={`Tiến độ sử dụng mã ${promo.code}`}
                          aria-valuenow={usagePct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${getProgressBarColor(
                              promo.status,
                              usagePct
                            )}`}
                            style={{ width: `${usagePct}%` }}
                          ></div>
                        </div>
                        <span className="text-xs text-[#525252] truncate">
                          {promo.usageRule || '1 lần/tài khoản • Xác thực thiết bị'}
                        </span>
                      </div>
                    </td>

                    {/* Validity Period */}
                    <td className="py-4 px-3.5 whitespace-nowrap">
                      <div className="flex flex-col gap-0.5 text-xs tabular-nums">
                        <div className="flex items-center gap-1.5 text-[#222222] font-medium">
                          <span className="material-symbols-outlined text-[15px] text-[#434343]" aria-hidden="true">
                            calendar_today
                          </span>
                          <span>{promo.dateRange}</span>
                        </div>
                        <span className={`text-xs ${promo.timeColor || 'text-emerald-700 font-medium'}`}>
                          {promo.timeStatus || 'Đang hoạt động'}
                        </span>
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-4 px-3.5 whitespace-nowrap">{getStatusBadge(promo.status)}</td>

                    {/* Actions */}
                    <td className="py-3.5 pl-3.5 pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => onViewDetails?.(promo)}
                          aria-label={`Xem chi tiết chiến dịch ${promo.code}`}
                          title="Xem chi tiết chiến dịch"
                          className="text-[#434343] hover:text-[#222222]"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            visibility
                          </span>
                        </Button>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => onEditPromotion?.(promo)}
                          aria-label={`Chỉnh sửa chiến dịch ${promo.code}`}
                          title="Chỉnh sửa chiến dịch"
                          className="text-[#434343] hover:text-[#222222]"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            edit
                          </span>
                        </Button>

                        {!isExpired && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => onTogglePause?.(promo)}
                            aria-label={
                              isPaused
                                ? `Tiếp tục chạy chiến dịch ${promo.code}`
                                : `Tạm dừng chiến dịch ${promo.code}`
                            }
                            title={isPaused ? 'Tiếp tục chạy khuyến mãi' : 'Tạm dừng khuyến mãi'}
                            className="text-[#434343] hover:text-[#222222]"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              {isPaused ? 'play_circle' : 'pause_circle'}
                            </span>
                          </Button>
                        )}

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => onDeactivatePromotion?.(promo)}
                          aria-label={
                            isExpired
                              ? `Lưu trữ chiến dịch ${promo.code}`
                              : `Ngưng kích hoạt chiến dịch ${promo.code}`
                          }
                          title={isExpired ? 'Lưu trữ khuyến mãi' : 'Ngưng kích hoạt chiến dịch'}
                          className="text-[#434343] hover:text-rose-700 hover:bg-rose-50"
                        >
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            {isExpired ? 'archive' : 'delete'}
                          </span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <nav
        aria-label="Phân trang chiến dịch khuyến mãi"
        className="px-4 py-3.5 bg-white border-t border-[#E5E5E0] rounded-b-2xl flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#434343]"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="tabular-nums">
            Hiển thị{' '}
            <span className="text-[#222222] font-semibold">
              {startItem}-{endItem}
            </span>{' '}
            trong tổng số{' '}
            <span className="text-[#222222] font-semibold">
              {totalItems.toLocaleString('vi-VN')}
            </span>{' '}
            chiến dịch
          </span>
          <span className="text-[#737373]" aria-hidden="true">•</span>
          <span className="tabular-nums">
            Đã chọn:{' '}
            <span className="text-[#222222] font-semibold">{selectedPromoIds.length}</span>{' '}
            chiến dịch
          </span>
          <span className="text-[#737373]" aria-hidden="true">•</span>
          <div className="flex items-center gap-1.5">
            <span>Số dòng:</span>
            <Select
              id="promotion-rows-per-page-select"
              ariaLabel="Số dòng hiển thị mỗi trang"
              size="sm"
              value={String(rowsPerPage)}
              onValueChange={(val) => onRowsPerPageChange?.(Number(val))}
              options={ROWS_PER_PAGE_OPTIONS}
              searchable={false}
              className="w-28"
              triggerClassName="h-8 bg-[#FAF9F5] border-[#E5E5E0] text-xs font-semibold text-[#222222]"
              contentClassName="bottom-full mb-1.5 mt-0"
            />
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="xs"
            disabled={safeCurrentPage <= 1}
            onClick={() => onPageChange?.(safeCurrentPage - 1)}
            aria-label="Trang trước"
            className="h-8 px-2.5 rounded-md text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border-[#E5E5E0] gap-0.5"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              chevron_left
            </span>
            <span>Trước</span>
          </Button>

          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter(
              (page) =>
                page === 1 ||
                page === totalPages ||
                Math.abs(page - safeCurrentPage) <= 1
            )
            .reduce((acc, page, idx, arr) => {
              if (idx > 0 && page - arr[idx - 1] > 1) {
                acc.push(`ellipsis-${page}`)
              }
              acc.push(page)
              return acc
            }, [])
            .map((item) =>
              typeof item === 'string' ? (
                <span key={item} className="px-1.5 text-[#525252]" aria-hidden="true">
                  ...
                </span>
              ) : (
                <Button
                  key={item}
                  variant={item === safeCurrentPage ? 'brand' : 'outline'}
                  size="xs"
                  onClick={() => onPageChange?.(item)}
                  aria-label={`Trang ${item}`}
                  aria-current={item === safeCurrentPage ? 'page' : undefined}
                  className={`w-8 h-8 p-0 rounded-md font-medium tabular-nums ${
                    item === safeCurrentPage
                      ? 'bg-[#E46E2E] text-white shadow-xs border-[#E46E2E]'
                      : 'text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border-[#E5E5E0]'
                  }`}
                >
                  {item}
                </Button>
              )
            )}

          <Button
            variant="outline"
            size="xs"
            disabled={safeCurrentPage >= totalPages}
            onClick={() => onPageChange?.(safeCurrentPage + 1)}
            aria-label="Trang sau"
            className="h-8 px-2.5 rounded-md text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border-[#E5E5E0] gap-0.5"
          >
            <span>Sau</span>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              chevron_right
            </span>
          </Button>
        </div>
      </nav>
    </div>
  )
}
