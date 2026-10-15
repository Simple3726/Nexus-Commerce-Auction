import Icon from '../../common/Icon'
import { SELLER_DASHBOARD_RESPONSE } from '../../../api/seller/dashboard.mock'

const STAR_COLORS = ['#FBBF24', '#FB923C', '#F97316', '#EF4444', '#DC2626']

function KpiSummaryGrid() {
  const summary = SELLER_DASHBOARD_RESPONSE?.data?.summary || {}

  return (
    <section
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch"
      data-purpose="kpi-summary-cards"
    >
      {/* 1. Revenue Card */}
      <div className="bg-white border border-[#A7F3D0] rounded-[16px] p-5 flex flex-col justify-between shadow-[0_8px_24px_-4px_rgba(6,95,70,0.14),0_4px_12px_-2px_rgba(6,95,70,0.08)] hover:shadow-[0_12px_28px_-4px_rgba(6,95,70,0.2)] hover:border-[#6EE7B7] transition-all h-full">
        <div>
          <span className="text-[14px] text-[#5A5A5A] font-normal">Revence</span>
          <div className="text-[34px] sm:text-[36px] xl:text-[40px] font-bold text-[#1A1A1A] tracking-tight leading-none mt-2">
            {summary.totalRevenue || '24.680.000'}
          </div>
          <div className="inline-flex items-center gap-1.5 mt-3 px-3 py-1 rounded-full bg-[#D1FAE5]/60 border border-[#A7F3D0] text-[#065F46] text-xs font-semibold w-fit shadow-[0_2px_8px_rgba(6,95,70,0.12)]">
            <svg
              className="size-3.5 shrink-0"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="14 4 9 9 6 6 2 10" />
              <polyline points="10 4 14 4 14 8" />
            </svg>
            <span>{summary.revenueGrowth || '+12.5%'}</span>
            <span>{summary.revenueComparison || 'from last month'}</span>
          </div>
        </div>

        <div className="pt-3.5 mt-4 border-t border-[#F0F0F0] flex items-center justify-between">
          <div>
            <span className="text-xs text-[#737373] block leading-tight">Direct</span>
            <span className="text-base sm:text-lg font-bold text-[#1A1A1A] leading-tight mt-0.5 block">
              {summary.directRevenue || '16.543.000'}
            </span>
          </div>
          <div>
            <span className="text-xs text-[#737373] block leading-tight">Auction</span>
            <span className="text-base sm:text-lg font-bold text-[#1A1A1A] leading-tight mt-0.5 block">
              {summary.auctionRevenue || '16.543.000'}
            </span>
          </div>
        </div>
      </div>

      {/* 2. Three Stacked Subcards (Product, Active Auction, Order) */}
      <div className="flex flex-col justify-between gap-3 h-full">
        {/* Product Subcard */}
        <div className="bg-[#F0EDE6] border border-[#DBD6CB] rounded-[16px] px-4.5 py-3.5 flex items-center justify-between flex-1 shadow-[inset_0_2px_4px_rgba(0,0,0,0.08),inset_0_1px_2px_rgba(0,0,0,0.05),inset_0_-1px_1px_rgba(255,255,255,0.7)] hover:border-[#CCC5B8] transition-all">
          <div className="flex flex-col justify-center">
            <span className="text-sm font-medium text-[#222222] leading-tight">Product</span>
            <div className="inline-flex items-center gap-1 mt-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#2B6D4C] to-[#409B6A] text-white text-[11px] font-medium w-fit shadow-xs">
              <svg
                className="size-3 shrink-0"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="14 4 9 9 6 6 2 10" />
                <polyline points="10 4 14 4 14 8" />
              </svg>
              <span>{summary.productsGrowth || '+12.5%'}</span>
            </div>
          </div>
          <span className="text-[34px] sm:text-[38px] font-bold text-[#1A1A1A] leading-none">
            {summary.totalProducts || '134'}
          </span>
        </div>

        {/* Active Auction Subcard */}
        <div className="bg-[#F0EDE6] border border-[#DBD6CB] rounded-[16px] px-4.5 py-3.5 flex items-center justify-between flex-1 shadow-[inset_0_2px_4px_rgba(0,0,0,0.08),inset_0_1px_2px_rgba(0,0,0,0.05),inset_0_-1px_1px_rgba(255,255,255,0.7)] hover:border-[#CCC5B8] transition-all">
          <div className="flex flex-col justify-center">
            <span className="text-sm font-medium text-[#222222] leading-tight">Active Auction</span>
            <div className="inline-flex items-center gap-1.5 mt-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#2B6D4C] to-[#409B6A] text-white text-[11px] font-medium w-fit shadow-xs">
              <svg
                className="size-3 shrink-0"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="6.5" cy="6.5" r="4.5" />
                <line x1="10" y1="10" x2="14" y2="14" />
              </svg>
              <span>{summary.auctionsBadge || '6 Ending soon'}</span>
            </div>
          </div>
          <span className="text-[34px] sm:text-[38px] font-bold text-[#1A1A1A] leading-none">
            {summary.activeAuctions || '24'}
          </span>
        </div>

        {/* Order Subcard */}
        <div className="bg-[#F0EDE6] border border-[#DBD6CB] rounded-[16px] px-4.5 py-3.5 flex items-center justify-between flex-1 shadow-[inset_0_2px_4px_rgba(0,0,0,0.08),inset_0_1px_2px_rgba(0,0,0,0.05),inset_0_-1px_1px_rgba(255,255,255,0.7)] hover:border-[#CCC5B8] transition-all">
          <div className="flex flex-col justify-center">
            <span className="text-sm font-medium text-[#222222] leading-tight">Order</span>
            <div className="inline-flex items-center gap-1 mt-1.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#2B6D4C] to-[#409B6A] text-white text-[11px] font-medium w-fit shadow-xs">
              <svg
                className="size-3 shrink-0"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="14 4 9 9 6 6 2 10" />
                <polyline points="10 4 14 4 14 8" />
              </svg>
              <span>{summary.ordersGrowth || '+12.5%'}</span>
            </div>
          </div>
          <span className="text-[34px] sm:text-[38px] font-bold text-[#1A1A1A] leading-none">
            {summary.totalOrders || '134'}
          </span>
        </div>
      </div>

      {/* 3. Selling Rating Card */}
      <div className="bg-white border border-[#FDE68A] rounded-[16px] p-5 flex flex-col justify-between shadow-[0_8px_24px_-4px_rgba(245,158,11,0.14),0_4px_12px_-2px_rgba(245,158,11,0.08)] hover:shadow-[0_12px_28px_-4px_rgba(245,158,11,0.2)] hover:border-[#FCD34D] transition-all h-full">
        <div>
          <span className="text-[14px] text-[#666666] font-normal">Selling Rating</span>
        </div>

        {/* Vertically centered rating & stars */}
        <div className="flex-1 flex items-center gap-3 my-auto py-2">
          <span className="text-[44px] sm:text-[48px] font-bold text-[#1A1A1A] leading-none tracking-tight">
            {summary.sellerRating || '4.8'}
          </span>
          <div className="flex items-center gap-1">
            {STAR_COLORS.map((color, idx) => (
              <Icon
                key={idx}
                name="star"
                className="size-5 sm:size-5.5 text-[22px]"
                fill
                style={{ color, fontSize: '22px' }}
              />
            ))}
          </div>
        </div>

        <div>
          <div className="border-t border-[#F0F0F0] mb-2.5" />
          <div className="space-y-1">
            <div className="text-sm">
              <span className="font-bold text-[#006644] leading-none">
                {summary.ratingPositiveText?.split('•')[0]?.trim() || '98.7% positive'}
              </span>
              <span className="text-[#737373] text-xs ml-1.5">
                • {summary.ratingPositiveText?.split('•')[1]?.trim() || '342 reviews'}
              </span>
            </div>
            <div className="text-sm">
              <span className="font-bold text-[#DC2626] leading-none">
                {summary.ratingNegativeText?.split('•')[0]?.trim() || '1.3% positive'}
              </span>
              <span className="text-[#737373] text-xs ml-1.5">
                • {summary.ratingNegativeText?.split('•')[1]?.trim() || '3 reviews'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Pending Orders Card */}
      <div className="bg-white border border-[#FDE047] rounded-[16px] p-5 flex flex-col justify-between shadow-[0_8px_24px_-4px_rgba(217,119,6,0.14),0_4px_12px_-2px_rgba(217,119,6,0.08)] hover:shadow-[0_12px_28px_-4px_rgba(217,119,6,0.2)] hover:border-[#F59E0B] transition-all h-full">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-[15px] font-normal text-[#5A5A5A]">Pending Orders</span>
            <span className="size-10 rounded-[12px] bg-[#FFFBEB] flex items-center justify-center text-[#D97706]">
              <Icon name="schedule" className="size-5 text-[#D97706]" />
            </span>
          </div>

          <div className="mt-3.5">
            <div className="flex items-center gap-2.5">
              <span className="text-[40px] font-bold text-[#1A1A1A] leading-none tracking-tight">
                {summary.pendingOrders || '23'}
              </span>
              <span className="px-2.5 py-1 rounded-[6px] bg-[#FFFBEB] border border-[#FDE047] text-[#78350F] text-xs font-bold leading-tight">
                {summary.pendingBadge || '8 require action'}
              </span>
            </div>
            <div className="text-[14px] text-[#6B7280] font-normal mt-2">
              {summary.pendingSubtext || '15 in fulfillment pipeline'}
            </div>
          </div>
        </div>

        <div>
          <div className="border-t border-[#F0F0F0] mb-3" />
          <div className="text-[13.5px] text-[#A14309] font-medium leading-none">
            {summary.pendingFooter || 'Fulfillment SLA active'}
          </div>
        </div>
      </div>
    </section>
  )
}

export default KpiSummaryGrid
