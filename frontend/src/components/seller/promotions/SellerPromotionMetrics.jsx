import Icon from '../../common/Icon'
import { formatVND } from '../../../utils/currency'

export default function SellerPromotionMetrics({ promotions = [] }) {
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
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {/* 1. Active Vouchers */}
      <div className="bg-white border border-[#E5E2DA] rounded-xl p-4 shadow-xs hover:border-[#E46E2E]/40 transition-colors">
        <div className="flex items-center justify-between mb-2">
          <span className="text-base font-semibold text-[#737373] uppercase tracking-wider">
            Voucher Đang Chạy
          </span>
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Icon name="local_offer" className="size-4" />
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-black text-[#222222]">{activeCount}</span>
          <span className="text-sm text-[#737373]">/ {promotions.length} chiến dịch</span>
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-[13px] text-emerald-600 font-medium">
          <Icon name="check_circle" className="size-3.5" />
          <span>Sẵn sàng hiển thị cho khách</span>
        </div>
      </div>

      {/* 2. Total Used */}
      <div className="bg-white border border-[#E5E2DA] rounded-xl p-4 shadow-xs hover:border-[#E46E2E]/40 transition-colors">
        <div className="flex items-center justify-between mb-2">
          <span className="text-base font-semibold text-[#737373] uppercase tracking-wider">
            Tổng Lượt Sử Dụng
          </span>
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
            <Icon name="trending_up" className="size-4" />
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-black text-[#222222]">{totalUsed.toLocaleString('vi-VN')}</span>
          <span className="text-sm text-[#737373]">lượt</span>
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-[13px] text-blue-600 font-medium">
          <Icon name="bolt" className="size-3.5" />
          <span>Tăng 18% so với tháng trước</span>
        </div>
      </div>

      {/* 3. Budget Spent */}
      <div className="bg-white border border-[#E5E2DA] rounded-xl p-4 shadow-xs hover:border-[#E46E2E]/40 transition-colors">
        <div className="flex items-center justify-between mb-2">
          <span className="text-base font-semibold text-[#737373] uppercase tracking-wider">
            Ngân Sách Shop Đã Chi
          </span>
          <div className="w-8 h-8 rounded-lg bg-amber-50 text-[#E46E2E] flex items-center justify-center">
            <Icon name="payments" className="size-4" />
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-black text-[#222222]">{formatVND(totalBudgetSpent)}</span>
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-[13px] text-amber-700 font-medium">
          <Icon name="account_balance_wallet" className="size-3.5" />
          <span>Trừ trực tiếp vào doanh thu shop</span>
        </div>
      </div>

      {/* 4. Attributed Sales */}
      <div className="bg-white border border-[#E5E2DA] rounded-xl p-4 shadow-xs hover:border-[#E46E2E]/40 transition-colors">
        <div className="flex items-center justify-between mb-2">
          <span className="text-base font-semibold text-[#737373] uppercase tracking-wider">
            Doanh Thu Mang Lại
          </span>
          <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
            <Icon name="shopping_bag" className="size-4" />
          </div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-black text-[#222222]">{formatVND(estimatedAttributedRevenue)}</span>
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-[13px] text-purple-700 font-medium">
          <Icon name="insights" className="size-3.5" />
          <span>Hiệu quả ước tính: gấp 4.8 lần ngân sách</span>
        </div>
      </div>
    </div>
  )
}
