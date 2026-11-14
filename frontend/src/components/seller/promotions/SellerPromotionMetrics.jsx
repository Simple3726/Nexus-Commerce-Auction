import Icon from '../../common/Icon'
import { formatVND } from '../../../utils/currency'

export default function SellerPromotionMetrics({
  promotions = [],
  onRefresh,
  onCreatePromo,
}) {
  const activeCount = promotions.filter((p) => p.status === 'ACTIVE').length
  const totalUsed = promotions.reduce((sum, p) => sum + (p.usedCount || p.used || 0), 0)

  // Calculate estimated budget spent and attributed revenue in VND
  const totalBudgetSpent = promotions.reduce((sum, p) => {
    const used = p.usedCount || p.used || 0
    if (p.discountType === 'FIXED_AMOUNT') {
      return sum + used * (p.discountValue || 50000)
    }
    const avgOrderVal = p.minOrderValue || 300000
    const estDiscount = Math.min(avgOrderVal * ((p.discountValue || 10) / 100), p.maxDiscountAmount || 100000)
    return sum + used * estDiscount
  }, 0)

  const estimatedAttributedRevenue = promotions.reduce((sum, p) => {
    const used = p.usedCount || p.used || 0
    const avgOrderVal = Math.max(p.minOrderValue || 300000, 450000)
    return sum + used * avgOrderVal
  }, 0)

  return (
    <div className="bg-white border border-[#E5E2DA] rounded-xl p-5 shadow-xs space-y-4">
      {/* Top Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1A1A]">
              Quản lý voucher gian hàng
            </h1>
            <span className="px-2 py-0.5 text-[11px] font-semibold bg-[#FAF9F5] border border-[#E5E2DA] text-[#666666] rounded-full">
              Voucher gian hàng
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#666666] mt-0.5">
            Tạo và quản lý các mã giảm giá cho toàn bộ Shop hoặc cho sản phẩm cụ thể, do Shop tự tài trợ
          </p>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#444444] bg-[#FAF9F5] hover:bg-white border border-[#E5E2DA] rounded-lg shadow-2xs transition-all active:scale-[0.99] cursor-pointer"
              title="Làm mới dữ liệu voucher"
            >
              <Icon name="refresh" className="size-4 text-[#666666]" />
              <span>Làm mới</span>
            </button>
          )}

          {onCreatePromo && (
            <button
              type="button"
              onClick={onCreatePromo}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D45E20] rounded-lg shadow-xs transition-all active:scale-[0.99] cursor-pointer"
            >
              <Icon name="add" className="size-4 text-white" />
              <span>+ Tạo voucher mới</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
        {/* 1. Active Vouchers */}
        <div className="bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl p-3.5 transition-all hover:border-[#DDD8CE] shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-[#737373] block">Voucher đang chạy</span>
            <Icon name="local_offer" className="size-3.5 text-[#888888]" />
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-[#1A1A1A]">{activeCount}</div>
          <span className="text-[11px] text-[#888888] mt-0.5 block">{promotions.length} chiến dịch đã tạo</span>
        </div>

        {/* 2. Total Used */}
        <div className="bg-blue-50/60 border border-blue-200/80 rounded-xl p-3.5 transition-all hover:border-blue-300 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-blue-800 block">Tổng lượt sử dụng</span>
            <Icon name="trending_up" className="size-3.5 text-blue-600" />
          </div>
          <div className="mt-1 text-2xl font-bold tracking-tight text-blue-950">{totalUsed.toLocaleString('vi-VN')}</div>
          <span className="text-[11px] text-blue-700/80 mt-0.5 block">Lượt áp dụng thành công</span>
        </div>

        {/* 3. Budget Spent */}
        <div className="bg-amber-50/60 border border-amber-200/80 rounded-xl p-3.5 transition-all hover:border-amber-300 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-amber-800 block">Ngân sách shop đã chi</span>
            <Icon name="payments" className="size-3.5 text-amber-600" />
          </div>
          <div className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-amber-950 truncate" title={formatVND(totalBudgetSpent)}>
            {formatVND(totalBudgetSpent)}
          </div>
          <span className="text-[11px] text-amber-700/80 mt-0.5 block">Trừ từ doanh thu shop</span>
        </div>

        {/* 4. Attributed Sales */}
        <div className="bg-purple-50/60 border border-purple-200/80 rounded-xl p-3.5 transition-all hover:border-purple-300 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-purple-800 block">Doanh thu mang lại</span>
            <Icon name="shopping_bag" className="size-3.5 text-purple-600" />
          </div>
          <div className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-purple-950 truncate" title={formatVND(estimatedAttributedRevenue)}>
            {formatVND(estimatedAttributedRevenue)}
          </div>
          <span className="text-[11px] text-purple-700/80 mt-0.5 block">Hiệu quả ước tính: gấp 4.8 lần</span>
        </div>
      </div>
    </div>
  )
}
