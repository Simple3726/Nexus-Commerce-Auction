import { useState, useMemo, useEffect, useCallback } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import Icon from '../../components/common/Icon'
import { Button, Card, Badge, Select, Skeleton } from '../../components/ui'
import { formatVND } from '../../utils/currency'
import { navigate } from '../../utils/navigation'
import { fetchAdminOrderAnalytics } from '../../api/orders'
import { getPublicUserProfile } from '../../api/user'

const TIME_RANGE_OPTIONS = [
  { value: '7d', label: '7 Ngày Qua' },
  { value: '30d', label: '30 Ngày Gần Nhất' },
  { value: '90d', label: 'Quý Này (90 Ngày)' },
  { value: 'ytd', label: 'Năm 2026 (YTD)' },
]

export default function Commerce() {
  const [timeRange, setTimeRange] = useState('30d')
  const [toastMessage, setToastMessage] = useState(null)
  const [analytics, setAnalytics] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [sellerProfiles, setSellerProfiles] = useState({})

  const loadAnalytics = useCallback(async () => {
    setIsLoading(true)
    try {
      const res = await fetchAdminOrderAnalytics()
      setAnalytics(res)
      setIsLoading(false)

      const sellerIds = Array.isArray(res?.topSellers)
        ? Array.from(new Set(res.topSellers.map((s) => s?.sellerId).filter(Boolean).map(String)))
        : []
      if (sellerIds.length > 0) {
        const entries = await Promise.allSettled(
          sellerIds.map(async (uid) => {
            const profile = await getPublicUserProfile(uid)
            return [uid, profile]
          })
        )
        const nextProfiles = {}
        for (const item of entries) {
          if (item.status === 'fulfilled' && item.value?.[1] && typeof item.value[1] === 'object') {
            nextProfiles[item.value[0]] = item.value[1]
          }
        }
        if (Object.keys(nextProfiles).length > 0) {
          setSellerProfiles((prev) => ({ ...prev, ...nextProfiles }))
        }
      }
    } catch (err) {
      console.warn('Failed to load admin order analytics:', err)
      setIsLoading(false)
    }
  }, [])

  const isInitialLoading = isLoading && !analytics

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) loadAnalytics()
    })
    return () => {
      active = false
    }
  }, [loadAnalytics, timeRange])

  const showToast = (msg) => {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3000)
  }

  // Commerce summary metrics in VND
  const commerceData = useMemo(() => {
    const totalGmv = analytics?.totalGmv ?? 0
    const directSalesGmv = analytics?.directSalesGmv ?? 0
    const auctionGmv = analytics?.auctionGmv ?? 0
    const channelBase =
      directSalesGmv + auctionGmv > 0 ? directSalesGmv + auctionGmv : totalGmv
    const directSharePercent =
      channelBase > 0 ? Number(((directSalesGmv / channelBase) * 100).toFixed(1)) : 0
    const auctionSharePercent =
      channelBase > 0 ? Number(((auctionGmv / channelBase) * 100).toFixed(1)) : 0

    return {
      totalGmv,
      growthGmv: totalGmv > 0 ? '+100%' : '0%',
      totalOrders: analytics?.totalOrders ?? 0,
      completedOrders: analytics?.completedOrders ?? 0,
      growthOrders:
        analytics?.totalOrders > 0 ? `${analytics.completedOrders} hoàn tất` : '0%',
      avgOrderValue: analytics?.averageOrderValue ?? 0,
      directSalesGmv,
      auctionGmv,
      directSharePercent,
      auctionSharePercent,
      escrowLocked: analytics?.escrowLocked ?? 0,
      voucherSavings: 0,
      checkoutConversionRate: analytics?.completionRate ?? 0,
    }
  }, [analytics])

  // Top Sellers on Platform
  const topSellers = useMemo(() => {
    if (!Array.isArray(analytics?.topSellers)) return []
    return analytics.topSellers.map((s) => {
      const uid = s.sellerId ? String(s.sellerId) : ''
      const profile = uid ? sellerProfiles[uid] : null
      const storeName = String(
        profile?.store_name || profile?.storeName || profile?.full_name || profile?.fullName || ''
      ).trim()
      const ownerName = String(profile?.full_name || profile?.fullName || profile?.alias || '').trim()
      const trustScore = profile?.trust_score ?? profile?.trustScore ?? null
      return {
        id: uid,
        name: storeName || (uid ? `Gian hàng #${uid.slice(0, 8)}` : 'Gian hàng trên sàn'),
        subtitle:
          storeName && ownerName && ownerName !== storeName
            ? ownerName
            : uid
            ? `Mã shop: #${uid.slice(0, 8)}`
            : '',
        orders: s.orders,
        trustLabel:
          trustScore !== null && trustScore !== undefined
            ? `${trustScore}/100 điểm`
            : '5.0 / 5.0',
        gmv: s.revenue,
      }
    })
  }, [analytics, sellerProfiles])

  // Top Categories
  const topCategories = useMemo(() => {
    if (!Array.isArray(analytics?.revenueByCategory)) return []
    return analytics.revenueByCategory.map((c) => ({
      name: c.name,
      revenue: c.revenue,
      share: c.percentage,
      growth: `${c.percentage}%`,
    }))
  }, [analytics])

  return (
    <div
      className="min-h-screen bg-[#FAF9F5] flex flex-col font-nimbus admin-system-nimbus"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      <AdminHeader activeNav="commerce" />

      {/* Main Content */}
      <main className="flex-1 max-w-[1536px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12">
        {/* Toast Alert */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 right-6 z-50 bg-[#1b1c1a] text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 text-xs font-medium border border-gray-700 animate-in fade-in duration-150"
          >
            <Icon name="check_circle" className="size-4 text-emerald-400" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#1B1C1A] tracking-tight flex items-center gap-2.5 flex-wrap">
              <span>Điều Hành Thương Mại &amp; Dòng Doanh Số</span>
              <Badge
                variant="neutral"
                size="sm"
                className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200"
              >
                Hệ Thống Thương Mại
              </Badge>
            </h1>
            <p className="text-xs text-[#574239] mt-0.5">
              Bức tranh toàn cảnh về doanh số bán lẻ, đấu giá trực tiếp và sức khỏe giao dịch
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="w-[175px]">
              <Select
                ariaLabel="Chọn khoảng thời gian thống kê"
                value={timeRange}
                onValueChange={setTimeRange}
                options={TIME_RANGE_OPTIONS}
                size="sm"
                searchable={false}
                triggerClassName="h-9 bg-white border-[#E5E2DA] rounded-xl text-xs font-semibold text-[#1B1C1A] shadow-2xs"
              />
            </div>

            <Button
              type="button"
              variant="brand"
              size="sm"
              onClick={() =>
                showToast('Đang kết xuất báo cáo tài chính thương mại định dạng PDF...')
              }
              className="inline-flex items-center gap-1.5 px-3.5 h-9 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#CE5E20] rounded-xl shadow-xs cursor-pointer"
            >
              <Icon name="analytics" className="size-4" />
              <span>Báo Cáo Doanh Thu</span>
            </Button>
          </div>
        </div>

        {/* Top Highlights KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {isInitialLoading ? (
            [...Array(4)].map((_, idx) => (
              <Card
                key={idx}
                className="bg-white border border-[#E5E2DA] rounded-2xl p-4 shadow-xs space-y-3"
                aria-busy="true"
              >
                <div className="flex items-center justify-between">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="w-8 h-8 rounded-lg" />
                </div>
                <Skeleton className="h-7 w-36" />
                <Skeleton className="h-3 w-40" />
              </Card>
            ))
          ) : (
            <>
          {/* 1. Total GMV */}
          <Card className="bg-white border border-[#E5E2DA] rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#574239] uppercase tracking-wider truncate">
                Tổng Doanh Số Sàn (GMV)
              </span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Icon name="payments" className="size-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-[#1B1C1A] tabular-nums tracking-tight">
              {formatVND(commerceData.totalGmv)}
            </div>
            <div className="mt-2 flex items-center gap-1 text-xs text-emerald-700 font-medium">
              <Icon name="trending_up" className="size-3.5 shrink-0" />
              <span className="truncate">{commerceData.growthGmv} so với kỳ trước</span>
            </div>
          </Card>

          {/* 2. Escrow Locked */}
          <Card className="bg-white border border-[#E5E2DA] rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#574239] uppercase tracking-wider truncate">
                Ký Quỹ Escrow Đang Giữ
              </span>
              <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                <Icon name="account_balance" className="size-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-purple-700 tabular-nums tracking-tight">
              {formatVND(commerceData.escrowLocked)}
            </div>
            <div className="mt-2 flex items-center gap-1 text-xs text-purple-700 font-medium">
              <Icon name="auto_graph" className="size-3.5 shrink-0" />
              <span className="truncate">Tiền ký quỹ các đơn hàng đang xử lý</span>
            </div>
          </Card>

          {/* 3. Total Orders */}
          <Card className="bg-white border border-[#E5E2DA] rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#574239] uppercase tracking-wider truncate">
                Tổng Đơn Hàng Hoàn Tất
              </span>
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Icon name="shopping_cart" className="size-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-[#1B1C1A] tabular-nums tracking-tight">
              {commerceData.totalOrders.toLocaleString('vi-VN')}
            </div>
            <div className="mt-2 text-xs text-[#574239] tabular-nums truncate">
              Đơn trung bình (AOV): <strong className="text-[#1B1C1A]">{formatVND(Math.round(commerceData.avgOrderValue))}</strong>
            </div>
          </Card>

          {/* 4. Conversion Rate */}
          <Card className="bg-white border border-[#E5E2DA] rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#574239] uppercase tracking-wider truncate">
                Tỷ Lệ Hoàn Tất Đơn Hàng
              </span>
              <div className="w-8 h-8 rounded-lg bg-orange-50 text-[#E46E2E] flex items-center justify-center shrink-0">
                <Icon name="checklist" className="size-4" />
              </div>
            </div>
            <div className="text-2xl font-bold text-[#E46E2E] tabular-nums tracking-tight">
              {commerceData.checkoutConversionRate}%
            </div>
            <div className="mt-2 text-xs text-emerald-700 font-medium flex items-center gap-1">
              <Icon name="check_circle" className="size-3.5 shrink-0" />
              <span className="truncate">
                {commerceData.totalOrders > 0
                  ? `${commerceData.completedOrders}/${commerceData.totalOrders} đơn hàng đã hoàn tất`
                  : 'Chưa phát sinh dữ liệu chuyển đổi'}
              </span>
            </div>
          </Card>
            </>
          )}
        </div>

        {/* Quick Operational Shortcuts */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <button
            type="button"
            onClick={() => navigate('/admin/transactions')}
            className="p-4 bg-white border border-[#E5E2DA] hover:border-[#E46E2E] rounded-2xl shadow-xs transition-all cursor-pointer group flex items-center gap-3.5 text-left"
          >
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Icon name="account_balance_wallet" className="size-5" />
            </div>
            <div>
              <h3 className="font-bold text-xs text-[#222222] group-hover:text-[#E46E2E] transition-colors">
                Sổ Cái Giao Dịch
              </h3>
              <p className="text-[11px] text-[#52525B]">Quản lý tiền ký quỹ Escrow</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/admin/orders')}
            className="p-4 bg-white border border-[#E5E2DA] hover:border-[#E46E2E] rounded-2xl shadow-xs transition-all cursor-pointer group flex items-center gap-3.5 text-left"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Icon name="receipt_long" className="size-5" />
            </div>
            <div>
              <h3 className="font-bold text-xs text-[#222222] group-hover:text-[#E46E2E] transition-colors">
                Quản Lý Đơn Hàng
              </h3>
              <p className="text-[11px] text-[#52525B]">Theo dõi vận chuyển &amp; giao nhận</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/admin/promotions')}
            className="p-4 bg-white border border-[#E5E2DA] hover:border-[#E46E2E] rounded-2xl shadow-xs transition-all cursor-pointer group flex items-center gap-3.5 text-left"
          >
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Icon name="confirmation_number" className="size-5" />
            </div>
            <div>
              <h3 className="font-bold text-xs text-[#222222] group-hover:text-[#E46E2E] transition-colors">
                Khuyến Mãi &amp; Voucher
              </h3>
              <p className="text-[11px] text-[#52525B]">Freeship &amp; giảm giá danh mục</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/admin/disputes')}
            className="p-4 bg-white border border-[#E5E2DA] hover:border-[#E46E2E] rounded-2xl shadow-xs transition-all cursor-pointer group flex items-center gap-3.5 text-left"
          >
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center group-hover:scale-105 transition-transform">
              <Icon name="policy" className="size-5" />
            </div>
            <div>
              <h3 className="font-bold text-xs text-[#222222] group-hover:text-[#E46E2E] transition-colors">
                Khiếu Nại &amp; Tranh Chấp
              </h3>
              <p className="text-[11px] text-[#52525B]">Trọng tài xử lý hoàn tiền</p>
            </div>
          </button>
        </div>

        {/* Channels Breakdown & Category Performance */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
          {/* 1. Channel Mix (Direct vs Auction) */}
          <Card className="bg-white border border-[#E5E2DA] rounded-2xl p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xs font-bold text-[#52525B] uppercase tracking-wider">
                  Cơ Cấu Kênh Bán Hàng
                </h3>
                <span className="text-[10px] px-2 py-0.5 rounded bg-gray-100 font-semibold text-gray-700">
                  Tỷ Trọng GMV
                </span>
              </div>

              {/* Channel 1: Direct Commerce */}
              <div className="space-y-4">
                {isInitialLoading ? (
                  <>
                    <div className="p-3.5 bg-blue-50/40 border border-blue-100 rounded-xl space-y-2" aria-busy="true">
                      <Skeleton className="h-3.5 w-44" />
                      <Skeleton className="h-5 w-28" />
                    </div>
                    <div className="p-3.5 bg-purple-50/40 border border-purple-100 rounded-xl space-y-2" aria-busy="true">
                      <Skeleton className="h-3.5 w-40" />
                      <Skeleton className="h-5 w-28" />
                    </div>
                  </>
                ) : (
                  <>
                <div className="p-3.5 bg-blue-50/50 border border-blue-200 rounded-xl">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#222222] flex items-center gap-1.5">
                      <Icon name="shopping_bag" className="size-4 text-blue-600" />
                      <span>Thương Mại Trực Tiếp (Bán lẻ)</span>
                    </span>
                    <span className="font-bold text-blue-700 tabular-nums">
                      {commerceData.directSharePercent}%
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-bold text-[#1B1C1A] tabular-nums">
                    {formatVND(commerceData.directSalesGmv)}
                  </div>
                </div>

                {/* Channel 2: Live Auction */}
                <div className="p-3.5 bg-purple-50/50 border border-purple-200 rounded-xl">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#1B1C1A] flex items-center gap-1.5">
                      <Icon name="gavel" className="size-4 text-purple-600" />
                      <span>Sàn Đấu Giá Trực Tuyến</span>
                    </span>
                    <span className="font-bold text-purple-700 tabular-nums">
                      {commerceData.auctionSharePercent}%
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-bold text-[#1B1C1A] tabular-nums">
                    {formatVND(commerceData.auctionGmv)}
                  </div>
                </div>
                  </>
                )}
              </div>
            </div>

            {/* Escrow note */}
            <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-[#574239]">
              <span>Ký quỹ Escrow đang giữ:</span>
              {isInitialLoading ? (
                <Skeleton className="h-4 w-24" />
              ) : (
                <strong className="text-blue-700 font-bold tabular-nums">
                  {formatVND(commerceData.escrowLocked)}
                </strong>
              )}
            </div>
          </Card>

          {/* 2. Top Performing Categories */}
          <Card className="lg:col-span-2 bg-white border border-[#E5E2DA] rounded-2xl p-5 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-bold text-[#574239] uppercase tracking-wider">
                Doanh Số Theo Danh Mục Hàng Hóa
              </h3>
              <span className="text-xs text-[#574239]">Xếp hạng theo doanh thu</span>
            </div>

            <div className="space-y-3.5">
              {isInitialLoading ? (
                <div className="py-10 text-center text-[#574239]" role="status" aria-live="polite">
                  <div className="w-10 h-10 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E] mx-auto mb-2.5">
                    <Icon name="sync" className="size-5 animate-spin" aria-hidden="true" />
                  </div>
                  <p className="font-semibold text-sm text-[#1B1C1A]">
                    Đang tổng hợp doanh số theo danh mục...
                  </p>
                  <p className="text-xs text-[#574239] mt-0.5">
                    Hệ thống đang đồng bộ dữ liệu bán hàng, vui lòng chờ giây lát.
                  </p>
                </div>
              ) : topCategories.length === 0 ? (
                <div className="py-8 text-center text-[#574239]">
                  <Icon name="category" className="size-8 mx-auto text-gray-300 mb-2" />
                  <p className="font-semibold text-sm text-[#1B1C1A]">
                    Chưa có dữ liệu danh mục
                  </p>
                  <p className="text-xs text-[#574239] mt-0.5">
                    Dữ liệu doanh thu các ngành hàng sẽ hiển thị khi phát sinh đơn hàng mới.
                  </p>
                </div>
              ) : (
                topCategories.map((cat, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#1B1C1A]">{cat.name}</span>
                      <span className="font-semibold text-[#1B1C1A] tabular-nums">
                        {formatVND(cat.revenue)}{' '}
                        <span className="text-[11px] text-emerald-700 font-medium">
                          ({cat.growth})
                        </span>
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#E5E2DA] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-orange-500 to-[#E46E2E] rounded-full transition-all duration-300"
                        style={{ width: `${cat.share}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

        {/* Top Sellers Table */}
        <Card className="bg-white border border-[#E5E2DA] rounded-2xl shadow-xs overflow-hidden">
          <div className="p-4 border-b border-[#E5E2DA] bg-[#FAF9F5] flex items-center justify-between">
            <div>
              <h3 className="text-xs font-bold text-[#574239] uppercase tracking-wider">
                Top 5 Gian Hàng Có Doanh Số Cao Nhất
              </h3>
              <p className="text-[11px] text-[#574239] mt-0.5">
                Xếp hạng theo tổng giá trị hàng bán trên sàn
              </p>
            </div>
            <button
              type="button"
              onClick={() => showToast('Đang mở toàn bộ danh sách gian hàng...')}
              className="text-xs font-semibold text-[#E46E2E] hover:underline cursor-pointer"
            >
              Xem tất cả
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5E2DA] bg-[#F4F1EA]/60 text-[11px] font-bold text-[#434343] uppercase tracking-wider">
                  <th scope="col" className="py-3 px-4 whitespace-nowrap">
                    Xếp Hạng &amp; Tên Gian Hàng
                  </th>
                  <th scope="col" className="py-3 px-4 whitespace-nowrap">
                    Số Đơn Hàng
                  </th>
                  <th scope="col" className="py-3 px-4 whitespace-nowrap">
                    Đánh Giá Uy Tín
                  </th>
                  <th scope="col" className="py-3 px-4 text-right whitespace-nowrap">
                    Tổng Doanh Số (GMV)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DA] text-[13px] leading-5">
                {isInitialLoading ? (
                  <tr>
                    <td colSpan={4} className="py-12 text-center text-[#574239]" role="status" aria-live="polite">
                      <div className="w-10 h-10 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E] mx-auto mb-2.5">
                        <Icon name="sync" className="size-5 animate-spin" aria-hidden="true" />
                      </div>
                      <p className="font-semibold text-sm text-[#1B1C1A]">
                        Đang tải bảng xếp hạng gian hàng...
                      </p>
                      <p className="text-xs text-[#574239] mt-0.5">
                        Hệ thống đang tính toán doanh số các gian hàng trên sàn, vui lòng chờ giây lát.
                      </p>
                    </td>
                  </tr>
                ) : topSellers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-12 text-center text-[#574239]">
                      <Icon
                        name="storefront"
                        className="size-8 mx-auto text-gray-300 mb-2"
                      />
                      <p className="font-semibold text-sm text-[#1B1C1A]">
                        Chưa có dữ liệu gian hàng
                      </p>
                      <p className="text-xs text-[#574239] mt-0.5">
                        Bảng xếp hạng các shop có doanh số cao nhất sẽ được cập nhật tự động.
                      </p>
                    </td>
                  </tr>
                ) : (
                  topSellers.map((seller, idx) => (
                    <tr
                      key={seller.id || idx}
                      className="hover:bg-[#FAF9F5] transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <span
                            className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs tabular-nums shrink-0 ${
                              idx === 0
                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                : idx === 1
                                ? 'bg-gray-200 text-gray-800'
                                : idx === 2
                                ? 'bg-orange-100 text-[#CE5E20]'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            #{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#1B1C1A] truncate" title={seller.name}>
                              {seller.name}
                            </p>
                            {seller.subtitle && (
                              <p
                                className="text-[11px] text-[#574239] tabular-nums truncate"
                                title={seller.id}
                              >
                                {seller.subtitle}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#1B1C1A] tabular-nums whitespace-nowrap">
                        {seller.orders} đơn
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-md border border-amber-200 tabular-nums">
                          <Icon
                            name="star"
                            className="size-3.5 text-amber-500 fill-amber-500"
                          />
                          {seller.trustLabel}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-[#1B1C1A] tabular-nums whitespace-nowrap">
                        {formatVND(seller.gmv)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </main>

      <AdminFooter />
    </div>
  )
}
