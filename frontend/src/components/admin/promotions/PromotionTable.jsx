export default function PromotionTable({
  promotions = [],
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
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
            <span>ACTIVE</span>
          </span>
        )
      case 'SCHEDULED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-600"></span>
            <span>SCHEDULED</span>
          </span>
        )
      case 'PAUSED':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600"></span>
            <span>PAUSED</span>
          </span>
        )
      case 'EXPIRED':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-neutral-100 text-neutral-600 border border-neutral-200">
            <span className="w-1.5 h-1.5 rounded-full bg-neutral-400"></span>
            <span>EXPIRED</span>
          </span>
        )
    }
  }

  const getScopeBadge = (promo) => {
    const scope = (promo.scope || '').toUpperCase()
    if (scope === 'SHIPPING' || (promo.scopeBadge || '').toLowerCase().includes('ship')) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-cyan-50 text-cyan-800 border border-cyan-200">
          <span className="material-symbols-outlined text-[13px] text-cyan-600">local_shipping</span>
          <span>Vận chuyển (Shipping)</span>
        </span>
      )
    }
    if (scope === 'CATEGORY' || (promo.scopeBadge || '').toLowerCase().includes('cat')) {
      const catCount = promo.categoryTargets?.categoryNames?.length || 1
      const catName = promo.categoryTargets?.categoryNames?.[0] || 'Category Specific'
      return (
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-purple-50 text-purple-800 border border-purple-200"
          title={promo.categoryTargets?.categoryNames?.join(', ') || catName}
        >
          <span className="material-symbols-outlined text-[13px] text-purple-600">category</span>
          <span className="truncate max-w-[130px]">{catCount > 1 ? `${catName} (+${catCount - 1})` : catName}</span>
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-neutral-100 text-[#434343] border border-[#E5E5E0]">
        <span className="material-symbols-outlined text-[13px] text-gray-500">public</span>
        <span>Toàn sàn (Sitewide)</span>
      </span>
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
            <tr className="bg-[#FAF9F5] border-b border-[#E5E5E0] text-[11px] font-semibold uppercase tracking-wider text-[#434343]">
              <th className="py-2.5 pl-4 pr-2 w-10 text-center">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Select all promotions"
                  className="rounded border-[#E5E5E0] text-[#222222] focus:ring-0 cursor-pointer accent-[#E46E2E]"
                />
              </th>
              <th className="py-2.5 px-3 min-w-[280px]">Campaign &amp; Promo Code</th>
              <th className="py-2.5 px-3 min-w-[150px]">Loại / Scope</th>
              <th className="py-2.5 px-3 min-w-[160px]">Discount Value</th>
              <th className="py-2.5 px-3 min-w-[200px]">Usage Limit &amp; Velocity</th>
              <th className="py-2.5 px-3 min-w-[170px]">Validity Period</th>
              <th className="py-2.5 px-3 min-w-[110px]">Status</th>
              <th className="py-2.5 pl-3 pr-4 text-right min-w-[130px]">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E5E5E0] text-xs text-[#434343]">
            {promotions.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#434343]">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-[36px] text-gray-400">
                      confirmation_number
                    </span>
                    <p className="text-sm font-medium">No promotional campaigns match your filter.</p>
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
                    className={`hover:bg-[#FAF9F5]/70 transition-colors ${
                      isSelected ? 'bg-[#E46E2E]/5' : ''
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="py-3 pl-4 pr-2 text-center">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelectOne(promo.id)}
                        aria-label={`Select ${promo.code}`}
                        className="rounded border-[#E5E5E0] text-[#222222] focus:ring-0 cursor-pointer accent-[#E46E2E]"
                      />
                    </td>

                    {/* Campaign & Promo Code */}
                    <td className="py-3 px-3">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <span
                            onClick={() => onViewDetails(promo)}
                            className="font-semibold text-sm text-[#222222] hover:text-[#E46E2E] cursor-pointer transition-colors"
                          >
                            {promo.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-[#FAF9F5] border border-[#E5E5E0] text-[#222222] tracking-wide select-all">
                            {promo.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => onCopyPromoCode(promo.code)}
                            className="text-[#434343] hover:text-[#222222] transition-colors cursor-pointer"
                            title="Copy code"
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              content_copy
                            </span>
                          </button>
                        </div>
                        <p className="text-[11px] text-[#434343] line-clamp-1">{promo.description}</p>
                      </div>
                    </td>

                    {/* Scope Badge */}
                    <td className="py-3 px-3">
                      {getScopeBadge(promo)}
                    </td>

                    {/* Discount Value */}
                    <td className="py-3 px-3">
                      <div className="flex flex-col">
                        <span className="font-bold text-sm text-[#222222]">
                          {promo.discountLabel}
                        </span>
                        <span className="text-[11px] text-[#434343]">{promo.maxCap}</span>
                        <span className="text-[10px] text-[#434343] mt-0.5 bg-[#FAF9F5] w-fit px-1 rounded border border-[#E5E5E0]">
                          {promo.minSpend}
                        </span>
                      </div>
                    </td>

                    {/* Usage Limit & Velocity */}
                    <td className="py-3 px-3">
                      <div className="flex flex-col gap-1 max-w-[190px]">
                        <div className="flex items-center justify-between text-[11px]">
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
                        <span className="text-[10px] text-[#434343] truncate">
                          {promo.usageRule || '1 per account • Device fingerprinted'}
                        </span>
                      </div>
                    </td>

                    {/* Validity Period */}
                    <td className="py-3 px-3">
                      <div className="flex flex-col gap-0.5 text-[11px]">
                        <div className="flex items-center gap-1 text-[#222222] font-medium">
                          <span className="material-symbols-outlined text-[14px] text-[#434343]">
                            calendar_today
                          </span>
                          <span className="truncate">{promo.dateRange}</span>
                        </div>
                        <span className={`text-[10px] ${promo.timeColor || 'text-emerald-700 font-medium'}`}>
                          {promo.timeStatus || 'Active campaign'}
                        </span>
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-3 px-3">{getStatusBadge(promo.status)}</td>

                    {/* Actions */}
                    <td className="py-3 pl-3 pr-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        {/* View Details */}
                        <button
                          type="button"
                          onClick={() => onViewDetails(promo)}
                          className="p-1.5 rounded text-[#434343] hover:text-[#222222] hover:bg-neutral-100 transition-colors cursor-pointer"
                          title="View Campaign Details"
                        >
                          <span className="material-symbols-outlined text-[17px]">visibility</span>
                        </button>

                        {/* Edit */}
                        <button
                          type="button"
                          onClick={() => onEditPromotion(promo)}
                          className="p-1.5 rounded text-[#434343] hover:text-[#222222] hover:bg-neutral-100 transition-colors cursor-pointer"
                          title="Edit Campaign"
                        >
                          <span className="material-symbols-outlined text-[17px]">edit</span>
                        </button>

                        {/* Pause / Resume */}
                        {!isExpired && (
                          <button
                            type="button"
                            onClick={() => onTogglePause(promo)}
                            className="p-1.5 rounded text-[#434343] hover:text-[#222222] hover:bg-neutral-100 transition-colors cursor-pointer"
                            title={isPaused ? 'Resume Promotion' : 'Pause Promotion'}
                          >
                            <span className="material-symbols-outlined text-[17px]">
                              {isPaused ? 'play_circle' : 'pause_circle'}
                            </span>
                          </button>
                        )}

                        {/* Deactivate / Delete */}
                        <button
                          type="button"
                          onClick={() => onDeactivatePromotion(promo)}
                          className="p-1.5 rounded text-[#434343] hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                          title={isExpired ? 'Archive Promotion' : 'Deactivate Campaign'}
                        >
                          <span className="material-symbols-outlined text-[17px]">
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
        <div className="px-4 py-3 border-t border-[#E5E5E0] bg-[#FAF9F5] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#434343]">
          <div className="flex items-center gap-2">
            <span>Hiển thị</span>
            <select
              value={rowsPerPage}
              onChange={(e) => onRowsPerPageChange?.(Number(e.target.value))}
              className="bg-white border border-[#E5E5E0] rounded px-2 py-1 text-xs focus:outline-none"
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
            </select>
            <span>chiến dịch / trang</span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => onPageChange?.(currentPage - 1)}
              className="px-2.5 py-1 rounded bg-white border border-[#E5E5E0] hover:bg-gray-100 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
            >
              Trước
            </button>
            <span className="px-2 font-semibold">Trang {currentPage}</span>
            <button
              type="button"
              onClick={() => onPageChange?.(currentPage + 1)}
              className="px-2.5 py-1 rounded bg-white border border-[#E5E5E0] hover:bg-gray-100 cursor-pointer"
            >
              Sau
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
