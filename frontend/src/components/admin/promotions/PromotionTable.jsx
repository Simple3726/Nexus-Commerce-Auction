import { Badge } from '../../ui/badge'

export default function PromotionTable({
  promotions = [],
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
  const isAllSelected =
    promotions.length > 0 && selectedPromoIds.length === promotions.length

  const getStatusBadge = (status) => {
    switch (status) {
      case 'ACTIVE':
        return (
          <Badge variant="outline" className="gap-1.5 px-2.5 py-1 text-xs font-semibold bg-emerald-50 text-emerald-700 border-emerald-200 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0"></span>
            <span>Đang chạy</span>
          </Badge>
        )
      case 'SCHEDULED':
        return (
          <Badge variant="outline" className="gap-1.5 px-2.5 py-1 text-xs font-semibold bg-sky-50 text-sky-700 border-sky-200 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-600 shrink-0"></span>
            <span>Đã lên lịch</span>
          </Badge>
        )
      case 'PAUSED':
        return (
          <Badge variant="outline" className="gap-1.5 px-2.5 py-1 text-xs font-semibold bg-amber-50 text-amber-700 border-amber-200 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600 shrink-0"></span>
            <span>Tạm dừng</span>
          </Badge>
        )
      case 'EXPIRED':
      default:
        return (
          <Badge variant="outline" className="gap-1.5 px-2.5 py-1 text-xs font-medium bg-neutral-100 text-neutral-600 border-neutral-200 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-neutral-400 shrink-0"></span>
            <span>Hết hạn</span>
          </Badge>
        )
    }
  }

  const getScopeBadge = (promo) => {
    const scope = (promo.scope || '').toUpperCase()
    if (scope === 'SHIPPING' || (promo.scopeBadge || '').toLowerCase().includes('ship')) {
      return (
        <Badge variant="outline" className="gap-1 px-2.5 py-1 text-xs font-semibold bg-cyan-50 text-cyan-800 border-cyan-200 whitespace-nowrap">
          <span className="material-symbols-outlined text-[15px] text-cyan-600">local_shipping</span>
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
          className="gap-1 px-2.5 py-1 text-xs font-semibold bg-purple-50 text-purple-800 border-purple-200 whitespace-nowrap"
          title={promo.categoryTargets?.categoryNames?.join(', ') || catName}
        >
          <span className="material-symbols-outlined text-[15px] text-purple-600">category</span>
          <span className="truncate max-w-[150px]">{catCount > 1 ? `${catName} (+${catCount - 1})` : catName}</span>
        </Badge>
      )
    }
    return (
      <Badge variant="outline" className="gap-1 px-2.5 py-1 text-xs font-medium bg-neutral-100 text-[#434343] border border-[#E5E5E0] whitespace-nowrap">
        <span className="material-symbols-outlined text-[15px] text-gray-500">public</span>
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
    <div className="bg-white border border-[#E5E5E0] rounded-xl overflow-hidden shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#FAF9F5] border-b border-[#E5E5E0] text-[13px] font-semibold uppercase tracking-wider text-[#434343]">
              <th className="py-3 pl-4 pr-2 w-10 text-center">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Chọn tất cả chiến dịch khuyến mãi"
                  className="rounded border-[#E5E5E0] text-[#222222] focus:ring-0 cursor-pointer accent-[#E46E2E]"
                />
              </th>
              <th className="py-4 px-3.5 min-w-[280px] whitespace-nowrap">Chiến dịch &amp; Mã khuyến mãi</th>
              <th className="py-4 px-3.5 min-w-[150px] whitespace-nowrap">Phạm vi</th>
              <th className="py-4 px-3.5 min-w-[160px] whitespace-nowrap">Mức ưu đãi</th>
              <th className="py-4 px-3.5 min-w-[200px] whitespace-nowrap">Hạn mức &amp; Tiến độ</th>
              <th className="py-4 px-3.5 min-w-[170px] whitespace-nowrap">Thời hạn hiệu lực</th>
              <th className="py-4 px-3.5 min-w-[135px] whitespace-nowrap">Trạng thái</th>
              <th className="py-4 pl-3.5 pr-4 text-right min-w-[130px] whitespace-nowrap">Thao tác</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E5E5E0] text-sm text-[#434343]">
            {isLoading && promotions.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#434343]">
                  <div className="flex flex-col items-center justify-center gap-2.5">
                    <div className="w-10 h-10 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E]">
                      <span className="material-symbols-outlined text-[22px] animate-spin">
                        sync
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#1b1c1a]">
                      Đang tải danh sách khuyến mãi...
                    </p>
                    <p className="text-xs text-[#737373]">
                      Hệ thống đang đồng bộ các chiến dịch khuyến mãi, vui lòng chờ giây lát.
                    </p>
                  </div>
                </td>
              </tr>
            ) : promotions.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#434343]">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-[36px] text-gray-400">
                      confirmation_number
                    </span>
                    <p className="text-base font-medium">Không có chiến dịch khuyến mãi nào phù hợp với bộ lọc.</p>
                  </div>
                </td>
              </tr>
            ) : (
              promotions.map((promo) => {
                const isSelected = selectedPromoIds.includes(promo.id)
                const isPaused = promo.status === 'PAUSED'
                const isExpired = promo.status === 'EXPIRED'

                return (
                  <tr
                    key={promo.id}
                    className={`hover:bg-[#FAF9F5]/70 transition-colors ${isSelected ? 'bg-[#E46E2E]/5' : ''
                      }`}
                  >
                    {/* Checkbox */}
                    <td className="py-3.5 pl-4 pr-2 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelectOne(promo.id)}
                        aria-label={`Chọn ${promo.code}`}
                        className="rounded border-[#E5E5E0] text-[#222222] focus:ring-0 cursor-pointer accent-[#E46E2E]"
                      />
                    </td>

                    {/* Campaign & Promo Code */}
                    <td className="py-4 px-3.5">
                      <div className="flex flex-col gap-1.5 min-w-0 max-w-[290px]">
                        <div className="flex items-center gap-2">
                          <span
                            onClick={() => onViewDetails(promo)}
                            className="font-semibold text-sm text-[#1b1c1a] hover:text-[#E46E2E] cursor-pointer transition-colors line-clamp-1"
                            title={promo.name}
                          >
                            {promo.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          <span className="tabular-nums text-[13px] font-semibold px-2 py-0.5 rounded bg-[#FAF9F5] border border-[#E5E5E0] text-[#222222] select-all">
                            {promo.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => onCopyPromoCode(promo.code)}
                            className="text-[#434343] hover:text-[#222222] transition-colors cursor-pointer"
                            title="Sao chép mã"
                          >
                            <span className="material-symbols-outlined text-[15px]">
                              content_copy
                            </span>
                          </button>
                        </div>
                        <p className="text-[13px] text-[#555555] line-clamp-1">{promo.description}</p>
                      </div>
                    </td>

                    {/* Scope Badge */}
                    <td className="py-4 px-3.5 whitespace-nowrap">
                      {getScopeBadge(promo)}
                    </td>

                    {/* Discount Value */}
                    <td className="py-4 px-3.5 whitespace-nowrap">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-bold text-[15px] text-[#1b1c1a] tabular-nums">
                          {promo.discountLabel}
                        </span>
                        <span className="text-[13px] text-[#555555] tabular-nums">{promo.maxCap}</span>
                        <span className="text-xs text-[#555555] mt-0.5 bg-[#FAF9F5] w-fit px-2 py-0.5 rounded border border-[#E5E5E0] tabular-nums">
                          {promo.minSpend}
                        </span>
                      </div>
                    </td>

                    {/* Usage Limit & Velocity */}
                    <td className="py-4 px-3.5">
                      <div className="flex flex-col gap-1 max-w-[200px]">
                        <div className="flex items-center justify-between text-[13px] tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-[#222222]">
                            {promo.used.toLocaleString()} / {promo.limit.toLocaleString()}
                          </span>
                          <span className="text-[#434343] font-medium">{promo.usagePct}%</span>
                        </div>
                        <div className="w-full h-1.5 bg-[#E5E5E0] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${getProgressBarColor(
                              promo.status,
                              promo.usagePct
                            )}`}
                            style={{ width: `${Math.min(promo.usagePct, 100)}%` }}
                          ></div>
                        </div>
                        <span className="text-xs text-[#555555] truncate">
                          {promo.usageRule || '1 lần/tài khoản • Xác thực thiết bị'}
                        </span>
                      </div>
                    </td>

                    {/* Validity Period */}
                    <td className="py-4 px-3.5 whitespace-nowrap">
                      <div className="flex flex-col gap-0.5 text-[13px] tabular-nums">
                        <div className="flex items-center gap-1.5 text-[#222222] font-medium">
                          <span className="material-symbols-outlined text-[15px] text-[#434343]">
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
                    <td className="py-3.5 pl-3.5 pr-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        {/* View Details */}
                        <button
                          type="button"
                          onClick={() => onViewDetails(promo)}
                          className="p-1.5 rounded text-[#434343] hover:text-[#222222] hover:bg-neutral-100 transition-colors cursor-pointer"
                          title="Xem chi tiết chiến dịch"
                        >
                          <span className="material-symbols-outlined text-[18px]">visibility</span>
                        </button>

                        {/* Edit */}
                        <button
                          type="button"
                          onClick={() => onEditPromotion(promo)}
                          className="p-1.5 rounded text-[#434343] hover:text-[#222222] hover:bg-neutral-100 transition-colors cursor-pointer"
                          title="Chỉnh sửa chiến dịch"
                        >
                          <span className="material-symbols-outlined text-[18px]">edit</span>
                        </button>

                        {/* Pause / Resume */}
                        {!isExpired && (
                          <button
                            type="button"
                            onClick={() => onTogglePause(promo)}
                            className="p-1.5 rounded text-[#434343] hover:text-[#222222] hover:bg-neutral-100 transition-colors cursor-pointer"
                            title={isPaused ? 'Tiếp tục chạy khuyến mãi' : 'Tạm dừng khuyến mãi'}
                          >
                            <span className="material-symbols-outlined text-[18px]">
                              {isPaused ? 'play_circle' : 'pause_circle'}
                            </span>
                          </button>
                        )}

                        {/* Deactivate / Delete */}
                        <button
                          type="button"
                          onClick={() => onDeactivatePromotion(promo)}
                          className="p-1.5 rounded text-[#434343] hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                          title={isExpired ? 'Lưu trữ khuyến mãi' : 'Ngưng kích hoạt chiến dịch'}
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            {isExpired ? 'archive' : 'delete'}
                          </span>
                        </button>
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
      {promotions.length > 0 && (
        <div className="px-4 py-3.5 border-t border-[#E5E5E0] bg-[#FAF9F5] flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-[#434343]">
          <div className="flex items-center gap-2">
            <span>Hiển thị</span>
            <select
              value={rowsPerPage}
              onChange={(e) => onRowsPerPageChange?.(Number(e.target.value))}
              className="bg-white border border-[#E5E5E0] rounded px-2.5 py-1 text-sm focus:outline-none"
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
            </select>
            <span>chiến dịch / trang</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => onPageChange?.(currentPage - 1)}
              className="px-3 py-1 rounded bg-white border border-[#E5E5E0] hover:bg-gray-100 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              Trước
            </button>
            <span className="px-2.5 font-semibold">Trang {currentPage}</span>
            <button
              type="button"
              onClick={() => onPageChange?.(currentPage + 1)}
              className="px-3 py-1 rounded bg-white border border-[#E5E5E0] hover:bg-gray-100 cursor-pointer"
            >
              Sau
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
