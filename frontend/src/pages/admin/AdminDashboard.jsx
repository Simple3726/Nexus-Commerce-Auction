import { lazy, Suspense, useState, useEffect, useCallback } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import LazySection from '../../components/common/LazySection'
import { Button, Card, Badge, Skeleton } from '../../components/ui'
import { formatVND } from '../../utils/currency'
import { fetchAdminOrders, fetchAdminOrderAnalytics } from '../../api/orders'
import {
  fetchAdminAuctions,
  isActiveAdminAuction,
  getAdminAuctionSummary,
} from '../../api/adminAuctions'

const DashboardAnalyticsPanels = lazy(() =>
  import('../../components/admin/dashboard/DashboardAnalyticsPanels')
)
const DashboardSidePanels = lazy(() =>
  import('../../components/admin/dashboard/DashboardSidePanels')
)

function DashboardPanelSkeleton({ spanClass = 'lg:col-span-8' }) {
  return (
    <div className={`${spanClass} flex flex-col gap-6`} aria-busy="true" aria-label="Đang tải dữ liệu bảng điều khiển">
      <Card className="bg-white border-[#E5E5E0] rounded-2xl p-5 shadow-2xs space-y-4">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-3.5 w-full rounded-full" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
        </div>
      </Card>
      <Card className="bg-white border-[#E5E5E0] rounded-2xl p-5 shadow-2xs space-y-3">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="h-10 w-full rounded-lg" />
        <Skeleton className="h-10 w-full rounded-lg" />
      </Card>
    </div>
  )
}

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
  const [isLoading, setIsLoading] = useState(true)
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
      const orders =
        ordersRes.status === 'fulfilled' && Array.isArray(ordersRes.value)
          ? ordersRes.value
          : []
      const auctions =
        auctionsRes.status === 'fulfilled' && Array.isArray(auctionsRes.value)
          ? auctionsRes.value
          : []

      // Calculate GMV, Escrow, and Orders (prefer aggregated analytics endpoint)
      const totalGmv = analytics
        ? analytics.totalGmv
        : orders.reduce((sum, o) => sum + (Number(o.totalAmount || o.amount) || 0), 0)
      const totalOrdersCount = analytics ? analytics.totalOrders : orders.length
      const activeAuctions = auctions.filter(isActiveAdminAuction)
      const auctionSummary = getAdminAuctionSummary(auctions)
      const escrowOrders = orders.filter((o) =>
        ['PAID', 'CONFIRMED', 'PROCESSING', 'SHIPPED'].includes(
          String(o.status || '').toUpperCase()
        )
      )
      const hasAuthoritativeEscrowAmount =
        analytics != null &&
        typeof analytics.escrowLocked === 'number' &&
        Number.isFinite(analytics.escrowLocked)
      const hasAuthoritativeEscrowCount =
        analytics != null &&
        typeof analytics.escrowLockedCount === 'number' &&
        Number.isFinite(analytics.escrowLockedCount)
      const escrowAmount = hasAuthoritativeEscrowAmount
        ? analytics.escrowLocked
        : escrowOrders.reduce(
            (sum, o) => sum + (Number(o.totalAmount || o.amount) || 0),
            0
          )
      const escrowLockedCount = hasAuthoritativeEscrowCount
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
            ? `Bán lẻ ${formatVND(analytics.directSalesGmv || 0)} • Đấu giá ${formatVND(
                analytics.auctionGmv || 0
              )}`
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
          change: analytics
            ? `${analytics.completedOrders ?? 0} hoàn tất`
            : 'Thành công',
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
          change: hasAuthoritativeEscrowAmount ? 'An toàn 100%' : 'Tạm tính (trang 1)',
          subtext: hasAuthoritativeEscrowCount
            ? `${escrowLockedCount} giao dịch đang ký quỹ`
            : analytics
            ? `${escrowLockedCount} giao dịch đang ký quỹ`
            : `${escrowLockedCount} giao dịch ký quỹ (dữ liệu tạm tính)`,
          icon: 'shield_lock',
          iconBg: 'bg-amber-50 text-amber-600 border-amber-100',
          trend: escrowAmount > 0 ? 'up' : 'neutral',
        },
      ])

      // Map recent 5 orders
      const recentSource = analytics?.recentOrders?.length
        ? analytics.recentOrders
        : orders
      if (recentSource.length > 0) {
        setRecentOrders(
          recentSource.slice(0, 5).map((o) => ({
            id: o.orderNumber || o.id || 'ORD-000',
            date: o.createdAt
              ? new Date(o.createdAt).toLocaleDateString('vi-VN')
              : 'Gần đây',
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
    } finally {
      setIsLoading(false)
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
    <div
      className="min-h-screen bg-[#FBFBFA] flex flex-col font-nimbus admin-system-nimbus text-[#222222]"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      {/* Top Standard Admin Navigation Header */}
      <AdminHeader activeNav="dashboard" />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* Page Top Heading & Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 pb-5 border-b border-[#E5E5E0]">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#18181B] tracking-tight flex items-center gap-2.5 flex-wrap">
              <span>Tổng Quan Vận Hành Hệ Thống</span>
              <Badge
                variant="success"
                size="sm"
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                Đồng bộ trực tiếp
              </Badge>
            </h1>
            <p className="text-xs sm:text-sm text-[#52525B] mt-1">
              Theo dõi doanh thu, giao dịch ký quỹ, phiên đấu giá trực tiếp và tình trạng an toàn toàn sàn giao dịch.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Period selector */}
            <div
              role="group"
              aria-label="Chọn kỳ thống kê"
              className="flex items-center bg-[#F4F4F5] p-1 rounded-xl border border-[#E5E5E0] text-xs font-medium"
            >
              <button
                type="button"
                aria-pressed={filterPeriod === '7d'}
                onClick={() => setFilterPeriod('7d')}
                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                  filterPeriod === '7d'
                    ? 'bg-white text-[#18181B] font-semibold shadow-2xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                7 Ngày
              </button>
              <button
                type="button"
                aria-pressed={filterPeriod === '30d'}
                onClick={() => setFilterPeriod('30d')}
                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                  filterPeriod === '30d'
                    ? 'bg-white text-[#18181B] font-semibold shadow-2xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                30 Ngày
              </button>
              <button
                type="button"
                aria-pressed={filterPeriod === 'year'}
                onClick={() => setFilterPeriod('year')}
                className={`px-3 py-1 rounded-lg transition-colors cursor-pointer ${
                  filterPeriod === 'year'
                    ? 'bg-white text-[#18181B] font-semibold shadow-2xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                Năm 2026
              </button>
            </div>

            {/* Refresh Button */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl border-[#E5E5E0] bg-white text-xs font-semibold text-[#3F3F46] hover:bg-slate-50 shadow-2xs cursor-pointer"
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  isRefreshing ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              >
                refresh
              </span>
              <span>Làm Mới</span>
            </Button>
          </div>
        </div>

        {/* 1. Core KPIs Grid (4 Cards - Live Sync with Backend) */}
        <section aria-label="Chỉ số tổng quan" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {isLoading
            ? [...Array(4)].map((_, idx) => (
                <Card
                  key={idx}
                  className="bg-white border-[#E5E5E0] rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col justify-between min-h-[136px]"
                  aria-busy="true"
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="w-9 h-9 rounded-xl shrink-0" />
                  </div>
                  <div className="space-y-2.5">
                    <Skeleton className="h-7 w-36" />
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-5 w-16 rounded" />
                      <Skeleton className="h-4 w-28" />
                    </div>
                  </div>
                </Card>
              ))
            : stats.map((stat) => (
                <Card
                  key={stat.id}
                  className="bg-white border-[#E5E5E0] rounded-2xl p-4 sm:p-5 shadow-2xs hover:shadow-xs transition-shadow flex flex-col justify-between"
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <span className="text-[13px] font-semibold text-[#52525B] leading-snug">{stat.title}</span>
                    <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${stat.iconBg}`} aria-hidden="true">
                      <span className="material-symbols-outlined text-[20px]">{stat.icon}</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xl sm:text-2xl font-bold text-[#18181B] tracking-tight tabular-nums whitespace-nowrap">
                      {stat.isCurrency ? formatVND(stat.value) : `${stat.value.toLocaleString()} ${stat.unit || ''}`}
                    </div>
                    <div className="flex items-center gap-1.5 mt-2 text-xs">
                      <span className="font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 flex items-center gap-0.5 whitespace-nowrap tabular-nums">
                        {stat.change}
                      </span>
                      <span className="text-[#52525B] truncate">{stat.subtext}</span>
                    </div>
                  </div>
                </Card>
              ))}
        </section>

        {/* 2. Lazy-loaded Main Content Split Grid (2 Columns: 8 cols left / 4 cols right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <LazySection
            className="lg:col-span-8"
            minHeightClass="min-h-[360px]"
            fallback={<DashboardPanelSkeleton spanClass="w-full" />}
          >
            <Suspense fallback={<DashboardPanelSkeleton spanClass="w-full" />}>
              <DashboardAnalyticsPanels
                categoryRevenue={categoryRevenue}
                recentOrders={recentOrders}
                isLoading={isLoading}
                onNavigate={navigateTo}
              />
            </Suspense>
          </LazySection>

          <LazySection
            className="lg:col-span-4"
            minHeightClass="min-h-[360px]"
            fallback={<DashboardPanelSkeleton spanClass="w-full" />}
          >
            <Suspense fallback={<DashboardPanelSkeleton spanClass="w-full" />}>
              <DashboardSidePanels
                liveAuctions={liveAuctions}
                isLoading={isLoading}
                onNavigate={navigateTo}
              />
            </Suspense>
          </LazySection>
        </div>
      </main>

      {/* Standard Admin Footer */}
      <AdminFooter />
    </div>
  )
}
