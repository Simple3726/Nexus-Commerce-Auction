import { useState, useEffect, useCallback } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import { formatVND } from '../../utils/currency'
import { fetchAdminOrders, fetchAdminOrderAnalytics } from '../../api/orders'
import {
  fetchAdminAuctions,
  isActiveAdminAuction,
  getAdminAuctionSummary,
} from '../../api/adminAuctions'

// Initial state template
const INITIAL_STATS = [
  {
    id: 'revenue',
    title: 'Tổng Doanh Thu Sàn (GMV)',
    value: 0,
    isCurrency: true,
    change: '+0.0%',
    subtext: 'Chưa có phát sinh kỳ này',
    icon: 'payments',
    iconBg: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    trend: 'neutral',
  },
  {
    id: 'orders',
    title: 'Tổng Đơn Hàng Giao Dịch',
    value: 0,
    isCurrency: false,
    unit: 'đơn',
    change: '+0.0%',
    subtext: '0 giao dịch thành công',
    icon: 'shopping_bag',
    iconBg: 'bg-blue-50 text-blue-600 border-blue-100',
    trend: 'neutral',
  },
  {
    id: 'auctions',
    title: 'Phiên Đấu Giá Trực Tiếp',
    value: 0,
    isCurrency: false,
    unit: 'phiên',
    change: '+0.0%',
    subtext: '0 phiên đang mở đấu giá trực tiếp',
    icon: 'gavel',
    iconBg: 'bg-purple-50 text-purple-600 border-purple-100',
    trend: 'neutral',
  },
  {
    id: 'escrow',
    title: 'Quỹ Bảo Vệ Ký Quỹ (Escrow)',
    value: 0,
    isCurrency: true,
    change: 'An toàn 100%',
    subtext: '0 giao dịch đang giữ ký quỹ',
    icon: 'shield_lock',
    iconBg: 'bg-amber-50 text-amber-600 border-amber-100',
    trend: 'neutral',
  },
]

const CATEGORY_COLORS = [
  'bg-emerald-500',
  'bg-[#E46E2E]',
  'bg-blue-500',
  'bg-purple-500',
  'bg-amber-500',
  'bg-slate-400',
]

export default function AdminDashboard() {
  const [filterPeriod, setFilterPeriod] = useState('30d')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [stats, setStats] = useState(INITIAL_STATS)
  const [recentOrders, setRecentOrders] = useState([])
  const [liveAuctions, setLiveAuctions] = useState([])
  const [categoryRevenue, setCategoryRevenue] = useState([])

  const loadDashboardData = useCallback(async () => {
    try {
      const [analyticsRes, ordersRes, auctionsRes] = await Promise.allSettled([
        fetchAdminOrderAnalytics(),
        fetchAdminOrders(),
        fetchAdminAuctions(),
      ])

      const analytics = analyticsRes.status === 'fulfilled' ? analyticsRes.value : null
      const orders = ordersRes.status === 'fulfilled' && Array.isArray(ordersRes.value) ? ordersRes.value : []
      const auctions = auctionsRes.status === 'fulfilled' && Array.isArray(auctionsRes.value) ? auctionsRes.value : []

      // Calculate GMV, Escrow, and Orders (prefer aggregated analytics endpoint)
      const totalGmv = analytics
        ? analytics.totalGmv
        : orders.reduce((sum, o) => sum + (Number(o.totalAmount || o.amount) || 0), 0)
      const totalOrdersCount = analytics ? analytics.totalOrders : orders.length
      const activeAuctions = auctions.filter(isActiveAdminAuction)
      const auctionSummary = getAdminAuctionSummary(auctions)
      const escrowOrders = orders.filter((o) =>
        ['PAID', 'CONFIRMED', 'PROCESSING', 'SHIPPED'].includes(String(o.status || '').toUpperCase())
      )
      const escrowAmount = analytics
        ? analytics.escrowLocked
        : escrowOrders.reduce((sum, o) => sum + (Number(o.totalAmount || o.amount) || 0), 0)
      const escrowLockedCount =
        analytics && typeof analytics.escrowLockedCount === 'number'
          ? analytics.escrowLockedCount
          : escrowOrders.length

      if (analytics && Array.isArray(analytics.revenueByCategory)) {
        setCategoryRevenue(
          analytics.revenueByCategory.map((cat, idx) => ({
            ...cat,
            color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
          }))
        )
      } else {
        setCategoryRevenue([])
      }

      setStats([
        {
          id: 'revenue',
          title: 'Tổng Doanh Thu Sàn (GMV)',
          value: totalGmv,
          isCurrency: true,
          change: analytics
            ? `Hoàn tất ${analytics.completionRate ?? 0}%`
            : totalOrdersCount > 0
              ? `+${totalOrdersCount} đơn`
              : '+0.0%',
          subtext: analytics
            ? `Bán lẻ ${formatVND(analytics.directSalesGmv || 0)} • Đấu giá ${formatVND(analytics.auctionGmv || 0)}`
            : totalOrdersCount > 0
              ? `${totalOrdersCount} giao dịch ghi nhận`
              : 'Chưa có phát sinh kỳ này',
          icon: 'payments',
          iconBg: 'bg-emerald-50 text-emerald-600 border-emerald-100',
          trend: totalGmv > 0 ? 'up' : 'neutral',
        },
        {
          id: 'orders',
          title: 'Tổng Đơn Hàng Giao Dịch',
          value: totalOrdersCount,
          isCurrency: false,
          unit: 'đơn',
          change: analytics ? `${analytics.completedOrders ?? 0} hoàn tất` : 'Thành công',
          subtext: analytics
            ? `Đơn TB: ${formatVND(analytics.averageOrderValue || 0)}`
            : `${totalOrdersCount} giao dịch sàn`,
          icon: 'shopping_bag',
          iconBg: 'bg-blue-50 text-blue-600 border-blue-100',
          trend: totalOrdersCount > 0 ? 'up' : 'neutral',
        },
        {
          id: 'auctions',
          title: 'Phiên Đấu Giá Trực Tiếp',
          value: auctionSummary.activeCount,
          isCurrency: false,
          unit: 'phiên',
          change: `${auctionSummary.totalAuctions} tổng phiên`,
          subtext: `${auctionSummary.activeCount} phiên đang đấu giá trực tiếp`,
          icon: 'gavel',
          iconBg: 'bg-purple-50 text-purple-600 border-purple-100',
          trend: auctionSummary.activeCount > 0 ? 'up' : 'neutral',
        },
        {
          id: 'escrow',
          title: 'Quỹ Bảo Vệ Ký Quỹ (Escrow)',
          value: escrowAmount,
          isCurrency: true,
          change: 'An toàn 100%',
          subtext: `${escrowLockedCount} giao dịch đang ký quỹ`,
          icon: 'shield_lock',
          iconBg: 'bg-amber-50 text-amber-600 border-amber-100',
          trend: escrowAmount > 0 ? 'up' : 'neutral',
        },
      ])

      // Map recent 5 orders
      const recentSource = analytics?.recentOrders?.length ? analytics.recentOrders : orders
      if (recentSource.length > 0) {
        setRecentOrders(
          recentSource.slice(0, 5).map((o) => ({
            id: o.orderNumber || o.id || 'ORD-000',
            date: o.createdAt ? new Date(o.createdAt).toLocaleDateString('vi-VN') : 'Gần đây',
            customer:
              o.receiver?.fullName ||
              o.destination?.recipientName ||
              o.shippingAddress?.fullName ||
              o.buyerName ||
              o.customerName ||
              'Khách hàng',
            email:
              o.receiver?.phone ||
              o.destination?.phone ||
              o.shippingAddress?.phone ||
              o.buyerEmail ||
              'Khách hàng NEXUS',
            product:
              o.items?.[0]?.title ||
              o.items?.[0]?.productName ||
              o.items?.[0]?.name ||
              o.productName ||
              'Sản phẩm giao dịch sàn',
            amount: Number(o.totalAmount || o.amount || 0),
            statusLabel: o.statusLabel || o.status || 'Hoàn tất',
          }))
        )
      } else {
        setRecentOrders([])
      }

      // Map live auctions
      if (activeAuctions.length > 0) {
        setLiveAuctions(
          activeAuctions.slice(0, 5).map((a) => ({
            id: a.id,
            title: a.title || a.productName || 'Phiên đấu giá',
            timeLeft: a.timeLeft || a.timeStatus || 'Đang diễn ra',
            currentBid: Number(a.currentBid || a.currentPrice || a.startingPrice || 0),
            totalBids: Number(a.bidCount || a.totalBids || 0),
          }))
        )
      } else {
        setLiveAuctions([])
      }
    } catch (e) {
      console.warn('Failed to load admin dashboard data:', e)
    }
  }, [])

  useEffect(() => {
    let isMounted = true
    Promise.resolve().then(() => {
      if (isMounted) {
        loadDashboardData()
      }
    })
    return () => {
      isMounted = false
    }
  }, [loadDashboardData])

  const handleRefresh = async () => {
    setIsRefreshing(true)
    await loadDashboardData()
    setIsRefreshing(false)
  }

  const navigateTo = (path) => {
    if (window.nexusNavigate) {
      window.nexusNavigate(path)
    } else {
      window.location.href = path
    }
  }

  return (
    <div className="min-h-screen bg-[#FBFBFA] flex flex-col font-['Nimbus_Sans',sans-serif] text-[#222222]">
      {/* Top Standard Admin Navigation Header */}
      <AdminHeader activeNav="dashboard" />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* Page Top Heading & Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 pb-5 border-b border-[#E5E5E0]">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#18181B] tracking-tight flex items-center gap-2.5">
              <span>Tổng Quan Vận Hành Hệ Thống</span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Đồng bộ trực tiếp
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-[#71717A] mt-1">
              Theo dõi doanh thu, giao dịch ký quỹ, phiên đấu giá trực tiếp và tình trạng an toàn toàn sàn giao dịch.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Period selector */}
            <div className="flex items-center bg-[#F4F4F5] p-1 rounded-xl border border-[#E5E5E0] text-xs font-medium">
              <button
                type="button"
                onClick={() => setFilterPeriod('7d')}
                className={`px-3 py-1 rounded-lg transition-colors ${
                  filterPeriod === '7d' ? 'bg-white text-[#18181B] font-semibold shadow-2xs' : 'text-[#71717A] hover:text-[#18181B]'
                }`}
              >
                7 Ngày
              </button>
              <button
                type="button"
                onClick={() => setFilterPeriod('30d')}
                className={`px-3 py-1 rounded-lg transition-colors ${
                  filterPeriod === '30d' ? 'bg-white text-[#18181B] font-semibold shadow-2xs' : 'text-[#71717A] hover:text-[#18181B]'
                }`}
              >
                30 Ngày
              </button>
              <button
                type="button"
                onClick={() => setFilterPeriod('year')}
                className={`px-3 py-1 rounded-lg transition-colors ${
                  filterPeriod === 'year' ? 'bg-white text-[#18181B] font-semibold shadow-2xs' : 'text-[#71717A] hover:text-[#18181B]'
                }`}
              >
                Năm 2026
              </button>
            </div>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E5E5E0] bg-white text-xs font-semibold text-[#3F3F46] hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
            >
              <span className={`material-symbols-outlined text-[18px] ${isRefreshing ? 'animate-spin' : ''}`}>
                refresh
              </span>
              <span>Làm Mới</span>
            </button>
          </div>
        </div>

        {/* 1. Core KPIs Grid (4 Cards - Live Sync with Backend) */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {stats.map((stat) => (
            <div
              key={stat.id}
              className="bg-white border border-[#E5E5E0] rounded-2xl p-4 sm:p-5 shadow-2xs hover:shadow-xs transition-shadow flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <span className="text-[13px] font-semibold text-[#52525B] leading-snug">{stat.title}</span>
                <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${stat.iconBg}`}>
                  <span className="material-symbols-outlined text-[20px]">{stat.icon}</span>
                </div>
              </div>
              <div>
                <div className="text-xl sm:text-2xl font-bold text-[#18181B] tracking-tight tabular-nums whitespace-nowrap">
                  {stat.isCurrency ? formatVND(stat.value) : `${stat.value.toLocaleString()} ${stat.unit || ''}`}
                </div>
                <div className="flex items-center gap-1.5 mt-2 text-xs">
                  <span className="font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 flex items-center gap-0.5 whitespace-nowrap tabular-nums">
                    {stat.change}
                  </span>
                  <span className="text-[#71717A] truncate">{stat.subtext}</span>
                </div>
              </div>
            </div>
          ))}
        </section>

        {/* 2. Main Content Split Grid (2 Columns: 8 cols left / 4 cols right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column (8 cols) */}
          <div className="lg:col-span-8 flex flex-col gap-6">
            {/* Revenue Composition by Category (Empty State) */}
            <section className="bg-white border border-[#E5E5E0] rounded-2xl p-5 shadow-2xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-[#18181B]">Cơ Cấu Doanh Thu Sàn Theo Danh Mục</h2>
                  <p className="text-xs text-[#71717A]">Tỷ trọng đóng góp GMV từ các ngành hàng chủ lực</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('/admin/categories')}
                  className="text-xs font-semibold text-[#E46E2E] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>Xem Danh Mục</span>
                  <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                </button>
              </div>

              {categoryRevenue.length > 0 ? (
                <>
                  <div className="h-3.5 w-full bg-slate-100 rounded-full overflow-hidden flex mb-4">
                    {categoryRevenue.map((cat) => (
                      <div
                        key={cat.name}
                        style={{ width: `${cat.percentage}%` }}
                        className={`${cat.color} h-full transition-all duration-300`}
                        title={`${cat.name}: ${cat.percentage}%`}
                      />
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    {categoryRevenue.map((cat) => (
                      <div key={cat.name} className="flex items-center justify-between p-2.5 rounded-xl bg-[#FBFBFA] border border-[#F4F4F5]">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className={`w-3 h-3 rounded-full shrink-0 ${cat.color}`} />
                          <span className="text-xs font-medium text-[#27272A] truncate">{cat.name}</span>
                        </div>
                        <div className="text-right shrink-0 ml-2">
                          <span className="text-xs font-bold text-[#18181B] block">{formatVND(cat.revenue)}</span>
                          <span className="text-[10px] text-[#71717A] font-semibold">{cat.percentage}% GMV</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="py-8 flex flex-col items-center justify-center text-center border border-dashed border-[#E5E5E0] rounded-xl bg-[#FAFAFA]">
                  <span className="material-symbols-outlined text-[28px] text-[#A1A1AA] mb-1.5">pie_chart</span>
                  <p className="text-xs font-semibold text-[#3F3F46]">Chưa có dữ liệu phân bổ doanh thu</p>
                  <p className="text-[11px] text-[#71717A] mt-0.5">Biểu đồ cơ cấu sẽ xuất hiện tự động khi có giao dịch đơn hàng phát sinh.</p>
                </div>
              )}
            </section>

            {/* Recent Orders & Transactions Table (Clean Empty State) */}
            <section className="bg-white border border-[#E5E5E0] rounded-2xl p-5 shadow-2xs">
              <div className="flex items-center justify-between mb-4 gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#18181B]">Giao Dịch Mới Nhất</h2>
                  <p className="text-[13px] text-[#71717A]">Các đơn hàng vừa phát sinh trên toàn sàn thương mại</p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('/admin/transactions')}
                  className="text-xs font-semibold text-[#E46E2E] hover:underline flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Toàn Bộ Giao Dịch</span>
                  <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
                </button>
              </div>

              {recentOrders.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E5E5E0] text-[11px] font-bold uppercase tracking-wider text-[#574239] bg-[#FAF9F5]">
                        <th className="py-3 pl-3 pr-2.5 rounded-l-lg whitespace-nowrap">MÃ ĐƠN HÀNG</th>
                        <th className="py-3 px-2.5 whitespace-nowrap">KHÁCH HÀNG</th>
                        <th className="py-3 px-2.5 whitespace-nowrap">SẢN PHẨM</th>
                        <th className="py-3 px-2.5 text-right whitespace-nowrap">SỐ TIỀN</th>
                        <th className="py-3 pl-2.5 pr-3 text-center rounded-r-lg whitespace-nowrap">TRẠNG THÁI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F4F4F5] text-[13px]">
                      {recentOrders.map((order) => (
                        <tr key={order.id} className="hover:bg-[#FAF9F5]/80 transition-colors">
                          <td className="py-3.5 pl-3 pr-2.5">
                            <span
                              className="block font-bold text-[13px] text-[#18181B] tabular-nums truncate max-w-[160px]"
                              title={order.id}
                            >
                              {order.id}
                            </span>
                            <span className="block text-xs text-[#71717A] tabular-nums whitespace-nowrap mt-0.5">
                              {order.date}
                            </span>
                          </td>
                          <td className="py-3.5 px-2.5">
                            <span className="font-semibold text-[13px] text-[#18181B] block truncate max-w-[130px]" title={order.customer}>
                              {order.customer}
                            </span>
                            <span className="text-xs text-[#666666] block truncate max-w-[130px]" title={order.email}>
                              {order.email}
                            </span>
                          </td>
                          <td className="py-3.5 px-2.5">
                            <span className="block text-[13px] font-medium text-[#27272A] truncate max-w-[165px]" title={order.product}>
                              {order.product}
                            </span>
                          </td>
                          <td className="py-3.5 px-2.5 text-right font-bold text-sm text-[#18181B] tabular-nums whitespace-nowrap">
                            {formatVND(order.amount)}
                          </td>
                          <td className="py-3.5 pl-2.5 pr-3 text-center whitespace-nowrap">
                            <span
                              className="inline-block px-2.5 py-1 rounded-full text-xs font-semibold border border-slate-200 bg-slate-100 text-slate-700 max-w-[185px] truncate align-middle"
                              title={order.statusLabel}
                            >
                              {order.statusLabel}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-12 flex flex-col items-center justify-center text-center border border-dashed border-[#E5E5E0] rounded-xl bg-[#FAFAFA]">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100/80 border border-slate-200 flex items-center justify-center text-slate-400 mb-2.5">
                    <span className="material-symbols-outlined text-[24px]">receipt_long</span>
                  </div>
                  <h3 className="text-xs font-bold text-[#18181B] mb-0.5">Chưa có giao dịch phát sinh</h3>
                  <p className="text-[11px] text-[#71717A] max-w-sm">
                    Dữ liệu đơn hàng và giao dịch tài chính sẽ tự động hiển thị tại đây khi người mua thực hiện đặt hàng trên sàn.
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* Right Column (4 cols) */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            {/* Quick Actions Panel */}
            <section className="bg-white border border-[#E5E5E0] rounded-2xl p-5 shadow-2xs">
              <h2 className="text-base font-bold text-[#18181B] mb-1">Thao Tác Nhanh Quản Trị</h2>
              <p className="text-[13px] text-[#71717A] mb-3.5">Truy cập nhanh các phân hệ nghiệp vụ chính</p>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => navigateTo('/admin/promotions')}
                  className="flex flex-col items-start p-3 rounded-xl border border-[#E5E5E0] hover:border-[#E46E2E] hover:bg-[#FFF8F5] transition-all text-left cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px] text-[#E46E2E] mb-1">sell</span>
                  <span className="text-[13px] font-bold text-[#18181B]">Tạo Voucher</span>
                  <span className="text-xs text-[#71717A]">Khuyến mãi toàn sàn</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateTo('/admin/disputes')}
                  className="flex flex-col items-start p-3 rounded-xl border border-[#E5E5E0] hover:border-rose-400 hover:bg-rose-50/50 transition-all text-left cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px] text-rose-600 mb-1">gavel</span>
                  <span className="text-[13px] font-bold text-[#18181B]">Xử Lý Tranh Chấp</span>
                  <span className="text-xs text-[#71717A]">Trọng tài hòa giải</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateTo('/admin/auctions')}
                  className="flex flex-col items-start p-3 rounded-xl border border-[#E5E5E0] hover:border-purple-400 hover:bg-purple-50/50 transition-all text-left cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px] text-purple-600 mb-1">local_fire_department</span>
                  <span className="text-[13px] font-bold text-[#18181B]">Phiên Đấu Giá</span>
                  <span className="text-xs text-[#71717A]">Duyệt &amp; giám sát</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigateTo('/admin/users')}
                  className="flex flex-col items-start p-3 rounded-xl border border-[#E5E5E0] hover:border-blue-400 hover:bg-blue-50/50 transition-all text-left cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[20px] text-blue-600 mb-1">badge</span>
                  <span className="text-[13px] font-bold text-[#18181B]">Duyệt Người Dùng</span>
                  <span className="text-xs text-[#71717A]">Xác thực KYC &amp; Role</span>
                </button>
              </div>
            </section>

            {/* Hot Live Auctions Widget (Clean Empty State) */}
            <section className="bg-white border border-[#E5E5E0] rounded-2xl p-5 shadow-2xs">
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-purple-600">gavel</span>
                  <h2 className="text-sm sm:text-base font-bold text-[#18181B]">Đấu Giá Đang Mở</h2>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                  {liveAuctions.length} Phiên
                </span>
              </div>

              {liveAuctions.length > 0 ? (
                <div className="flex flex-col gap-3">
                  {liveAuctions.map((auc) => (
                    <div key={auc.id} className="p-3 rounded-xl bg-[#FBFBFA] border border-[#E5E5E0]">
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <span className="text-xs font-bold text-[#18181B] line-clamp-1" title={auc.title}>
                          {auc.title}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping" />
                          {auc.timeLeft}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs mt-2">
                        <div>
                          <span className="text-[10px] text-[#71717A] block">Giá thầu cao nhất</span>
                          <span className="font-bold text-[#E46E2E]">{formatVND(auc.currentBid)}</span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-[#71717A] block">Lượt đặt giá</span>
                          <span className="font-semibold text-[#18181B]">{auc.totalBids} lượt đặt giá</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 flex flex-col items-center justify-center text-center border border-dashed border-[#E5E5E0] rounded-xl bg-[#FAFAFA]">
                  <div className="w-10 h-10 rounded-xl bg-slate-100/80 border border-slate-200 flex items-center justify-center text-slate-400 mb-2">
                    <span className="material-symbols-outlined text-[20px]">gavel</span>
                  </div>
                  <h3 className="text-xs font-bold text-[#18181B] mb-0.5">Không có phiên đấu giá nào</h3>
                  <p className="text-[11px] text-[#71717A]">
                    Các phiên đấu giá trực tiếp đang mở sẽ xuất hiện tự động tại đây.
                  </p>
                </div>
              )}
            </section>
          </div>
        </div>
      </main>

      {/* Standard Admin Footer */}
      <AdminFooter />
    </div>
  )
}
