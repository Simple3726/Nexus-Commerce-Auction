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

  // Filtered promotions
  const filteredPromotions = useMemo(() => {
    return promotions.filter((item) => {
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
  }, [promotions, searchQuery, scopeFilter, statusFilter])

  return (
    <div className="bg-white border border-[#E5E2DA] rounded-2xl shadow-xs overflow-hidden">
      {/* Table Filter Toolbar */}
      <div className="p-4 border-b border-[#E5E2DA] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-[#FAF9F5]">
        {/* Search Input */}
        <div className="relative flex-1 max-w-md">
          <Icon name="search" className="size-4 absolute left-3 top-2.5 text-[#737373]" />
          <input
            type="text"
            placeholder="Tìm theo mã voucher hoặc tên chiến dịch..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-[#E5E2DA] rounded-xl focus:outline-none focus:border-[#E46E2E] text-[#222222]"
          />
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white border border-[#E5E2DA] rounded-xl focus:outline-none focus:border-[#E46E2E] text-[#222222] cursor-pointer"
          >
            <option value="ALL">Tất cả phạm vi</option>
            <option value="SHOP_ALL">🏪 Toàn bộ Shop</option>
            <option value="SHOP_PRODUCT">📦 Sản phẩm cụ thể</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white border border-[#E5E2DA] rounded-xl focus:outline-none focus:border-[#E46E2E] text-[#222222] cursor-pointer"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="ACTIVE">🟢 Đang hoạt động</option>
            <option value="PAUSED">🟡 Đang tạm dừng</option>
            <option value="EXPIRED">⚪ Đã kết thúc</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#E5E2DA] bg-[#F4F1EA]/60 text-[11px] font-bold text-[#737373] uppercase tracking-wider">
              <th className="py-3 px-4">Mã &amp; Tên Voucher</th>
              <th className="py-3 px-4">Phạm Vi</th>
              <th className="py-3 px-4">Mức Giảm &amp; Ngưỡng</th>
              <th className="py-3 px-4">Lượt Dùng</th>
              <th className="py-3 px-4">Thời Gian</th>
              <th className="py-3 px-4">Trạng Thái</th>
              <th className="py-3 px-4 text-right">Thao Tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E2DA] text-xs">
            {filteredPromotions.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-[#737373]">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <Icon name="local_offer" className="size-8 text-[#D1CDC3]" />
                    <p className="font-semibold text-sm text-[#222222]">Chưa có voucher nào phù hợp</p>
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
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-xs px-2 py-0.5 rounded-md bg-orange-100 text-[#CE5E20] border border-orange-200">
                          {p.code}
                        </span>
                        {p.isPublic ? (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-blue-50 text-blue-600 rounded">
                            Công khai
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-gray-100 text-gray-600 rounded flex items-center gap-0.5">
                            <Icon name="lock" className="size-3" />
                            Riêng tư
                          </span>
                        )}
                      </div>
                      <p className="font-semibold text-[#222222] mt-1 line-clamp-1">{p.name}</p>
                    </td>

                    {/* Scope */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {p.scopeType === 'SHOP_PRODUCT' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-purple-50 text-purple-700 border border-purple-200">
                          <Icon name="inventory_2" className="size-3.5" />
                          <span>{p.targetProducts?.length || 1} sản phẩm</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                          <Icon name="storefront" className="size-3.5" />
                          <span>Toàn bộ Shop</span>
                        </span>
                      )}
                    </td>

                    {/* Discount & Min Spend */}
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-[#E46E2E]">{p.discountLabel}</p>
                      <p className="text-[11px] text-[#737373] mt-0.5">
                        Đơn tối thiểu: <strong>{p.minSpend || formatVND(p.minOrderValue)}</strong>
                      </p>
                      {p.maxDiscountAmount && (
                        <p className="text-[10px] text-[#737373]">
                          Tối đa: {formatVND(p.maxDiscountAmount)}
                        </p>
                      )}
                    </td>

                    {/* Usage Progress */}
                    <td className="py-3.5 px-4 min-w-[130px]">
                      <div className="flex items-center justify-between text-[11px] mb-1 font-medium">
                        <span className="text-[#222222]">{used}</span>
                        <span className="text-[#737373]">/ {limit} ({pct}%)</span>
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
                    <td className="py-3.5 px-4 whitespace-nowrap text-[11px] text-[#737373]">
                      <p className="font-medium text-[#222222]">{p.dateRange}</p>
                      <p className="text-[10px]">Tối đa {p.usageLimitPerUser || 1} lượt/khách</p>
                    </td>

                    {/* Status Badge */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {p.status === 'ACTIVE' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                          Hoạt động
                        </span>
                      ) : p.status === 'PAUSED' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          Tạm dừng
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-600 border border-gray-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
                          Đã hết hạn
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
                          className="p-1.5 text-[#737373] hover:text-[#222222] hover:bg-[#E5E2DA] rounded-lg transition-colors cursor-pointer"
                          title="Xem chi tiết voucher"
                        >
                          <Icon name="visibility" className="size-4" />
                        </button>

                        {/* Edit */}
                        <button
                          type="button"
                          onClick={() => onEdit(p)}
                          className="p-1.5 text-[#737373] hover:text-[#E46E2E] hover:bg-orange-50 rounded-lg transition-colors cursor-pointer"
                          title="Chỉnh sửa voucher"
                        >
                          <Icon name="edit" className="size-4" />
                        </button>

                        {/* Toggle Status (Pause / Resume) */}
                        <button
                          type="button"
                          onClick={() => onToggleStatus(p.id, p.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE')}
                          className="p-1.5 text-[#737373] hover:text-amber-700 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                          title={p.status === 'ACTIVE' ? 'Tạm dừng voucher' : 'Kích hoạt lại'}
                        >
                          <Icon name={p.status === 'ACTIVE' ? 'pause_circle' : 'play_circle'} className="size-4" />
                        </button>

                        {/* Delete */}
                        <button
                          type="button"
                          onClick={() => onDelete(p.id)}
                          className="p-1.5 text-[#737373] hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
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
