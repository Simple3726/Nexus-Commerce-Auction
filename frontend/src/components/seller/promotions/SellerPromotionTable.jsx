import { useState, useMemo } from 'react'
import Icon from '../../common/Icon'
import { formatVND } from '../../../utils/currency'

export default function SellerPromotionTable({
  promotions = [],
  onEdit,
  onView,
  onToggleStatus,
  onDelete,
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [scopeFilter, setScopeFilter] = useState('ALL') // ALL | SHOP_ALL | SHOP_PRODUCT
  const [statusFilter, setStatusFilter] = useState('ALL') // ALL | ACTIVE | PAUSED | EXPIRED
  const [sortBy, setSortBy] = useState('newest') // newest | usage_high | expiring_soon

  // Status counts for tabs
  const tabCounts = useMemo(() => {
    return {
      total: promotions.length,
      active: promotions.filter((p) => p.status === 'ACTIVE').length,
      paused: promotions.filter((p) => p.status === 'PAUSED').length,
      expired: promotions.filter((p) => p.status === 'EXPIRED').length,
    }
  }, [promotions])

  const statusTabs = [
    { id: 'ALL', label: 'Tất cả voucher', count: tabCounts.total },
    { id: 'ACTIVE', label: 'Đang hoạt động', count: tabCounts.active },
    { id: 'PAUSED', label: 'Đang tạm dừng', count: tabCounts.paused },
    { id: 'EXPIRED', label: 'Đã kết thúc', count: tabCounts.expired },
  ]

  // Filtered & sorted promotions
  const filteredPromotions = useMemo(() => {
    return promotions
      .filter((item) => {
        // Search
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase()
          const matchCode = item.code?.toLowerCase().includes(q)
          const matchName = item.name?.toLowerCase().includes(q)
          const matchDesc = item.description?.toLowerCase().includes(q)
          if (!matchCode && !matchName && !matchDesc) return false
        }

        // Scope
        if (scopeFilter !== 'ALL' && item.scopeType !== scopeFilter) {
          return false
        }

        // Status
        if (statusFilter !== 'ALL' && item.status !== statusFilter) {
          return false
        }

        return true
      })
      .sort((a, b) => {
        if (sortBy === 'usage_high') {
          const usedA = a.usedCount || a.used || 0
          const usedB = b.usedCount || b.used || 0
          return usedB - usedA
        }
        if (sortBy === 'expiring_soon') {
          return String(a.endDate || a.dateRange || '').localeCompare(String(b.endDate || b.dateRange || ''))
        }
        return String(b.createdAt || b.id || '').localeCompare(String(a.createdAt || a.id || ''))
      })
  }, [promotions, searchQuery, scopeFilter, statusFilter, sortBy])

  return (
    <div className="bg-white border border-[#E5E2DA] rounded-2xl shadow-sm overflow-hidden">
      {/* Top Status Tabs */}
      <div className="flex items-center overflow-x-auto scrollbar-none border-b border-[#E5E2DA] px-4 pt-2 gap-1 sm:gap-2">
        {statusTabs.map((tab) => {
          const isActive = statusFilter === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={`flex items-center gap-2 px-3.5 py-3 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? 'border-[#E46E2E] text-[#E46E2E]'
                  : 'border-transparent text-[#666666] hover:text-[#1A1A1A] hover:border-[#D1CDC3]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full font-bold transition-all ${
                  isActive
                    ? 'bg-[#E46E2E] text-white shadow-xs'
                    : 'bg-[#FAF9F5] border border-[#E5E2DA] text-[#666666]'
                }`}
              >
                {tab.count}
              </span>
            </button>
          )
        })}
      </div>

      {/* Filter & Search Toolbar */}
      <div className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#FCFBF8] border-b border-[#E5E2DA]">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <Icon name="search" className="size-4 absolute left-3 top-2.5 text-[#888888]" />
          <input
            type="text"
            placeholder="Tìm theo mã voucher hoặc tên chiến dịch..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-white border border-[#E5E2DA] rounded-xl text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2.5 text-[#999999] hover:text-[#444444] cursor-pointer"
            >
              <Icon name="close" className="size-4" />
            </button>
          )}
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[#666666] font-medium hidden sm:inline">Phạm vi:</span>
            <select
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value)}
              className="px-2.5 py-2 text-xs sm:text-sm bg-white border border-[#E5E2DA] rounded-xl text-[#333333] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] cursor-pointer"
            >
              <option value="ALL">Tất cả phạm vi</option>
              <option value="SHOP_ALL">🏪 Toàn bộ Shop</option>
              <option value="SHOP_PRODUCT">📦 Sản phẩm cụ thể</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[#666666] font-medium hidden sm:inline">Sắp xếp:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-2.5 py-2 text-xs sm:text-sm bg-white border border-[#E5E2DA] rounded-xl text-[#333333] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] cursor-pointer"
            >
              <option value="newest">Mới nhất</option>
              <option value="usage_high">Lượt dùng nhiều nhất</option>
              <option value="expiring_soon">Sắp kết thúc</option>
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#E5E2DA] bg-[#FAF9F5] text-xs font-semibold text-[#555555] uppercase tracking-wide">
              <th className="py-4 px-4 font-semibold min-w-[240px] whitespace-nowrap">Mã &amp; Tên Voucher</th>
              <th className="py-4 px-4 font-semibold whitespace-nowrap">Phạm Vi</th>
              <th className="py-4 px-4 font-semibold min-w-[200px] whitespace-nowrap">Mức Giảm &amp; Ngưỡng</th>
              <th className="py-4 px-4 font-semibold whitespace-nowrap">Lượt Dùng</th>
              <th className="py-4 px-4 font-semibold whitespace-nowrap">Thời Gian</th>
              <th className="py-4 px-4 font-semibold whitespace-nowrap">Trạng Thái</th>
              <th className="py-4 px-4 font-semibold text-right whitespace-nowrap">Thao Tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E2DA] text-sm">
            {filteredPromotions.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-[#737373]">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <Icon name="local_offer" className="size-10 text-[#C4BFB5]" />
                    <p className="font-semibold text-sm sm:text-base text-[#1A1A1A]">Chưa có voucher nào phù hợp</p>
                    <p className="text-xs text-[#737373]">Hãy tạo voucher mới để thu hút khách hàng mua sắm tại gian hàng</p>
                  </div>
                </td>
              </tr>
            ) : (
              filteredPromotions.map((p) => {
                const used = p.usedCount || p.used || 0
                const limit = p.usageLimitTotal || p.limit || 1
                const pct = Math.min(100, Math.round((used / limit) * 100))

                return (
                  <tr key={p.id} className="hover:bg-[#FAF9F5] transition-colors">
                    {/* Code & Name */}
                    <td className="py-4 px-4">
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums font-bold text-[13px] px-2.5 py-0.5 rounded-md bg-orange-50 text-[#CE5E20] border border-orange-200 whitespace-nowrap">
                          {p.code}
                        </span>
                        {p.isPublic ? (
                          <span className="px-2 py-0.5 text-xs font-semibold bg-blue-50 text-blue-600 rounded-full border border-blue-100 whitespace-nowrap">
                            Công khai
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 text-xs font-semibold bg-neutral-100 text-neutral-600 rounded-full border border-neutral-200 flex items-center gap-1 whitespace-nowrap">
                            <Icon name="lock" className="size-3" />
                            Riêng tư
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-[#1A1A1A] mt-1.5 line-clamp-1">{p.name}</p>
                    </td>

                    {/* Scope */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      {p.scopeType === 'SHOP_PRODUCT' ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-purple-50 text-purple-700 border border-purple-200">
                          <Icon name="inventory_2" className="size-3.5" />
                          <span>{p.targetProducts?.length || 1} sản phẩm</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                          <Icon name="storefront" className="size-3.5" />
                          <span>Toàn bộ Shop</span>
                        </span>
                      )}
                    </td>

                    {/* Discount & Min Spend */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      <p className="text-[15px] font-bold text-[#E46E2E] tabular-nums">{p.discountLabel}</p>
                      <p className="text-[13px] text-[#555555] mt-0.5 tabular-nums">
                        Đơn tối thiểu: <strong className="text-[#1A1A1A]">{p.minSpend || formatVND(p.minOrderValue)}</strong>
                      </p>
                      {p.maxDiscountAmount && (
                        <p className="text-xs text-[#666666] tabular-nums">
                          Tối đa: {formatVND(p.maxDiscountAmount)}
                        </p>
                      )}
                    </td>

                    {/* Usage Progress */}
                    <td className="py-4 px-4 min-w-[140px]">
                      <div className="flex items-center justify-between text-[13px] mb-1.5 font-medium tabular-nums whitespace-nowrap">
                        <span className="text-[#1A1A1A] font-semibold">{used}</span>
                        <span className="text-[#666666]">/ {limit} ({pct}%)</span>
                      </div>
                      <div className="w-full h-1.5 bg-[#E5E2DA] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            pct >= 100 ? 'bg-red-500' : pct > 75 ? 'bg-amber-500' : 'bg-[#E46E2E]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>

                    {/* Validity Period */}
                    <td className="py-4 px-4 whitespace-nowrap text-[13px] text-[#666666] tabular-nums">
                      <p className="font-medium text-[#1A1A1A]">{p.dateRange}</p>
                      <p className="text-xs text-[#737373] mt-0.5">Tối đa {p.usageLimitPerUser || 1} lượt/khách</p>
                    </td>

                    {/* Status Badge */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {p.status === 'ACTIVE' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                          Hoạt động
                        </span>
                      ) : p.status === 'PAUSED' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          Tạm dừng
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-600 border border-gray-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
                          Đã kết thúc
                        </span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {/* View Details */}
                        <button
                          type="button"
                          onClick={() => onView(p)}
                          className="p-1.5 text-[#666666] hover:text-[#1A1A1A] hover:bg-[#FAF9F5] border border-transparent hover:border-[#E5E2DA] rounded-lg transition-colors cursor-pointer"
                          title="Xem chi tiết voucher"
                        >
                          <Icon name="visibility" className="size-4" />
                        </button>

                        {/* Edit */}
                        <button
                          type="button"
                          onClick={() => onEdit(p)}
                          className="p-1.5 text-[#666666] hover:text-[#E46E2E] hover:bg-orange-50 border border-transparent hover:border-orange-200 rounded-lg transition-colors cursor-pointer"
                          title="Chỉnh sửa voucher"
                        >
                          <Icon name="edit" className="size-4" />
                        </button>

                        {/* Toggle Status (Pause / Resume) */}
                        <button
                          type="button"
                          onClick={() => onToggleStatus(p.id, p.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE')}
                          className="p-1.5 text-[#666666] hover:text-amber-700 hover:bg-amber-50 border border-transparent hover:border-amber-200 rounded-lg transition-colors cursor-pointer"
                          title={p.status === 'ACTIVE' ? 'Tạm dừng voucher' : 'Kích hoạt lại'}
                        >
                          <Icon name={p.status === 'ACTIVE' ? 'pause_circle' : 'play_circle'} className="size-4" />
                        </button>

                        {/* Delete */}
                        <button
                          type="button"
                          onClick={() => onDelete(p.id)}
                          className="p-1.5 text-[#666666] hover:text-red-700 hover:bg-red-50 border border-transparent hover:border-red-200 rounded-lg transition-colors cursor-pointer"
                          title="Xóa voucher"
                        >
                          <Icon name="delete" className="size-4" />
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
    </div>
  )
}
