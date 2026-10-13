import Icon from '../../common/Icon'
import { KPI_SUMMARY_CARDS } from '../../../data/sellerDashboardData'

function getKpiIconName(iconType) {
  switch (iconType) {
    case 'revenue':
      return 'payments'
    case 'orders':
      return 'shopping_bag'
    case 'products':
      return 'inventory_2'
    case 'auctions':
    case 'auction':
    case 'gavel':
      return 'gavel'
    case 'pending-orders':
      return 'schedule'
    case 'rating':
      return 'shield'
    default:
      return iconType
  }
}

function getKpiIconColor(id, customColor) {
  if (customColor) return customColor
  switch (id) {
    case 'total-revenue':
      return 'text-emerald-600' // Màu xanh lá tài chính nổi bật
    case 'orders':
      return 'text-blue-600' // Màu xanh dương đơn hàng
    case 'products':
      return 'text-purple-600' // Màu tím danh mục sản phẩm
    case 'active-auctions':
      return 'text-rose-600' // Màu đỏ cam đấu giá trực tiếp
    case 'pending-orders':
      return 'text-amber-600' // Màu vàng hổ phách cảnh báo
    case 'seller-rating':
      return 'text-yellow-500' // Màu vàng kim đánh giá
    default:
      return 'text-[#E46E2E]'
  }
}

function formatCurrency(text) {
  if (typeof text !== 'string') return text
  // Chuyển đổi $v hoặc $ thành đ (ví dụ: $24,680 -> 24,680 đ, $v -> đ)
  return text
    .replace(/\$v\s*([0-9,.]+)/gi, '$1 đ')
    .replace(/\$\s*([0-9,.]+)/g, '$1 đ')
    .replace(/\$v/gi, 'đ')
    .replace(/\$/g, 'đ')
}

function KpiSummaryGrid() {
  return (
    <section
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4"
      data-purpose="kpi-summary-cards"
    >
      {KPI_SUMMARY_CARDS.map((card) => {
        // Giữ nguyên màu background, chỉ đổi màu của icon
        const bgClass = (card.iconBg || 'bg-neutral-50').replace(/text-\S+/g, '').trim()
        const iconColorClass = card.iconColor || getKpiIconColor(card.id)

        return (
          <div
            key={card.id}
            className="bg-white border border-[#E5E2DA] rounded-lg p-4 flex flex-col justify-between shadow-sm hover:border-[#d7d3c8] transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#737373]">{card.label}</span>
              <span className={`p-1.5 rounded-md ${bgClass}`}>
                <Icon
                  name={getKpiIconName(card.iconType)}
                  className={`size-4 ${iconColorClass}`}
                />
              </span>
            </div>

            <div className="mt-2">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-[#222222] tracking-tight">
                  {formatCurrency(card.value)}
                </span>
                {card.badge && (
                  <span
                    className={`px-2 py-0.5 text-[10px] font-semibold border rounded ${card.badgeStyle}`}
                  >
                    {card.badge}
                  </span>
                )}
                {card.stars && (
                  <div className="flex text-amber-400 gap-0.5 items-center">
                    {Array.from({ length: card.stars }).map((_, i) => (
                      <Icon key={i} name="star" className="size-3 text-amber-400" fill />
                    ))}
                  </div>
                )}
              </div>

              {card.delta && (
                <div className="flex items-center gap-1 mt-1">
                  {card.deltaType === 'positive' ? (
                    <span className="inline-flex items-center text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                      <Icon name="trending_up" className="size-3 mr-0.5" />
                      {card.delta}
                    </span>
                  ) : (
                    <span className="text-[11px] text-emerald-700 font-medium">
                      {card.delta}
                    </span>
                  )}
                  {card.comparisonText && (
                    <span className="text-[11px] text-[#737373]">{card.comparisonText}</span>
                  )}
                </div>
              )}

              {card.subText && (
                <div className="text-[11px] text-[#737373] mt-1">{card.subText}</div>
              )}
            </div>

            {card.footerText && (
              <div
                className={`text-[11px] pt-2.5 mt-2.5 border-t border-[#FAF9F5] flex items-center justify-between ${
                  card.footerColor || (card.hasPing ? 'text-[#E46E2E] font-medium' : 'text-[#737373]')
                }`}
              >
                <span>{formatCurrency(card.footerText)}</span>
                {card.hasPing && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E46E2E] animate-ping"></span>
                )}
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}

export default KpiSummaryGrid
