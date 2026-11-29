import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import AdminDashboard from './AdminDashboard'
import Commerce from './Commerce'
import * as ordersApi from '../../api/orders'
import * as auctionsApi from '../../api/adminAuctions'
import * as userApi from '../../api/user'

vi.mock('../../components/layout/AdminHeader', () => ({
  default: () => <header data-testid="admin-header">AdminHeader</header>,
}))

vi.mock('../../components/layout/AdminFooter', () => ({
  default: () => <footer data-testid="admin-footer">AdminFooter</footer>,
}))

describe('AdminDashboard and Commerce analytics integration', () => {
  const sampleAnalytics = {
    totalGmv: 100000000,
    directSalesGmv: 60000000,
    auctionGmv: 40000000,
    escrowLocked: 25000000,
    totalOrders: 10,
    completedOrders: 8,
    completionRate: 80,
    averageOrderValue: 10000000,
    recentOrders: [
      {
        id: 'ord-1',
        orderNumber: 'ORD-2026-001',
        createdAt: '2026-11-10T10:00:00Z',
        receiver: { fullName: 'Nguyễn Văn Khánh', phone: '0909888777' },
        items: [{ title: 'Tai nghe Sony WH-1000XM5', productName: 'Tai nghe Sony WH-1000XM5' }],
        totalAmount: 15000000,
        statusLabel: 'Đã giao thành công',
      },
    ],
    topSellers: [
      { sellerId: 'seller-uuid-1111', orders: 6, revenue: 75000000 },
    ],
    revenueByCategory: [
      { categoryId: 'cat-1', name: 'Âm thanh & Tai nghe', revenue: 60000000, percentage: 60 },
      { categoryId: 'cat-2', name: 'Đồng hồ cao cấp', revenue: 40000000, percentage: 40 },
    ],
  }

  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(ordersApi, 'fetchAdminOrderAnalytics').mockResolvedValue(sampleAnalytics)
    vi.spyOn(ordersApi, 'fetchAdminOrders').mockResolvedValue([])
    vi.spyOn(auctionsApi, 'fetchAdminAuctions').mockResolvedValue([])
    vi.spyOn(userApi, 'getPublicUserProfile').mockResolvedValue({
      id: 'seller-uuid-1111',
      store_name: 'Audio Flagship Store',
      full_name: 'Trần Minh Quân',
      trust_score: 99,
    })
  })

  it('AdminDashboard renders customer, phone, product from GET /admin/orders/analytics recentOrders and KPI metrics in VND', async () => {
    render(<AdminDashboard />)

    await waitFor(() => {
      expect(ordersApi.fetchAdminOrderAnalytics).toHaveBeenCalledTimes(1)
      expect(screen.getByText('Nguyễn Văn Khánh')).toBeInTheDocument()
      expect(screen.getByText('0909888777')).toBeInTheDocument()
      expect(screen.getByText('Tai nghe Sony WH-1000XM5')).toBeInTheDocument()
      expect(screen.getByText('ORD-2026-001')).toBeInTheDocument()
      expect(screen.getByText(/100\.000\.000 đ/)).toBeInTheDocument()
      expect(screen.getByText('Âm thanh & Tai nghe')).toBeInTheDocument()
    })
  })

  it('Commerce renders dynamic channel shares (60% / 40%), completion count, and real top seller names from user profile', async () => {
    render(<Commerce />)

    await waitFor(() => {
      expect(ordersApi.fetchAdminOrderAnalytics).toHaveBeenCalled()
      expect(screen.getByText('60%')).toBeInTheDocument()
      expect(screen.getByText('40%')).toBeInTheDocument()
      expect(screen.getByText('8/10 đơn hàng đã hoàn tất')).toBeInTheDocument()
      expect(screen.getByText('Audio Flagship Store')).toBeInTheDocument()
      expect(screen.getByText('Trần Minh Quân')).toBeInTheDocument()
      expect(screen.getByText('99/100 điểm')).toBeInTheDocument()
      expect(screen.getByText('80%')).toBeInTheDocument()
    })
    expect(screen.queryByText('Gian hàng #seller-u')).not.toBeInTheDocument()
    expect(screen.queryByText('seller-uuid-1111')).not.toBeInTheDocument()
  })

  it('AdminDashboard counts ACTIVE normalized auctions consistently and renders timeStatus in Đấu Giá Đang Mở', async () => {
    const mockNormalizedAuctions = [
      auctionsApi.normalizeAdminAuction({
        id: 'auc-1',
        product_name: 'Rolex Submariner 41mm',
        image_url: 'https://cdn.nexus.com/rolex.jpg',
        seller_name: 'Luxury Watch Store',
        sku_code: 'ROLEX-SUB-01',
        current_price: 250000000,
        bid_count: 5,
        status: 'ACTIVE',
        end_time: new Date(Date.now() + 2 * 3600000).toISOString(),
      }),
      auctionsApi.normalizeAdminAuction({
        id: 'auc-2',
        product_name: 'HiFiMan Susvara',
        current_price: 90000000,
        bid_count: 2,
        status: 'ACTIVE',
        end_time: new Date(Date.now() - 60000).toISOString(), // still persisted ACTIVE
      }),
      auctionsApi.normalizeAdminAuction({
        id: 'auc-3',
        product_name: 'Scheduled Lot',
        current_price: 10000000,
        bid_count: 0,
        status: 'SCHEDULED',
      }),
    ]
    Object.defineProperty(mockNormalizedAuctions, 'meta', {
      value: {
        summary: {
          total_auctions: 12,
          active_count: 3,
          scheduled_count: 4,
          ended_count: 4,
          cancelled_count: 1,
        },
      },
      enumerable: false,
    })

    vi.spyOn(auctionsApi, 'fetchAdminAuctions').mockResolvedValue(mockNormalizedAuctions)

    render(<AdminDashboard />)

    await waitFor(() => {
      expect(screen.getByText('3 phiên')).toBeInTheDocument()
      expect(screen.getByText('12 tổng phiên')).toBeInTheDocument()
      expect(screen.getByText('3 phiên đang đấu giá trực tiếp')).toBeInTheDocument()
      expect(screen.getByText('Rolex Submariner 41mm')).toBeInTheDocument()
      expect(screen.getByText('HiFiMan Susvara')).toBeInTheDocument()
      expect(screen.getByText('Sắp đóng phiên')).toBeInTheDocument()
    })
  })

  it('AdminDashboard uses DB-wide escrowLockedCount from analytics instead of page-1 list length', async () => {
    vi.spyOn(ordersApi, 'fetchAdminOrderAnalytics').mockResolvedValueOnce({
      ...sampleAnalytics,
      escrowLocked: 45000000,
      escrowLockedCount: 17,
    })
    vi.spyOn(ordersApi, 'fetchAdminOrders').mockResolvedValueOnce([
      { id: 'ord-a', status: 'PAID', amount: 1000000 },
      { id: 'ord-b', status: 'DELIVERED', amount: 5000000 },
    ])

    render(<AdminDashboard />)

    await waitFor(() => {
      expect(screen.getByText(/17 giao dịch đang ký quỹ/)).toBeInTheDocument()
      expect(screen.getByText(/45\.000\.000 đ/)).toBeInTheDocument()
    })
  })

  it('AdminDashboard preserves authoritative zero escrowLocked and escrowLockedCount without falling back to page-1 orders', async () => {
    vi.spyOn(ordersApi, 'fetchAdminOrderAnalytics').mockResolvedValueOnce({
      ...sampleAnalytics,
      escrowLocked: 0,
      escrowLockedCount: 0,
    })
    vi.spyOn(ordersApi, 'fetchAdminOrders').mockResolvedValueOnce([
      { id: 'ord-paid', status: 'PAID', amount: 3000000 },
      { id: 'ord-delivered', status: 'DELIVERED', amount: 15000000 },
    ])

    render(<AdminDashboard />)

    await waitFor(() => {
      expect(screen.getByText(/0 giao dịch đang ký quỹ/)).toBeInTheDocument()
      expect(screen.getByText('An toàn 100%')).toBeInTheDocument()
      expect(screen.queryByText(/3\.000\.000 đ/)).not.toBeInTheDocument()
    })
  })

  it('AdminDashboard degraded fallback counts PAID/CONFIRMED/PROCESSING/SHIPPED and excludes DELIVERED/CANCELLED/REFUNDED/PENDING_PAYMENT', async () => {
    vi.spyOn(ordersApi, 'fetchAdminOrderAnalytics').mockRejectedValueOnce(new Error('Analytics unavailable'))
    vi.spyOn(ordersApi, 'fetchAdminOrders').mockResolvedValueOnce([
      { id: 'ord-paid', status: 'PAID', totalAmount: 2000000 },
      { id: 'ord-confirmed', status: 'CONFIRMED', totalAmount: 3000000 },
      { id: 'ord-processing', status: 'PROCESSING', totalAmount: 4000000 },
      { id: 'ord-shipped', status: 'SHIPPED', totalAmount: 5000000 },
      { id: 'ord-delivered', status: 'DELIVERED', totalAmount: 50000000 },
      { id: 'ord-cancelled', status: 'CANCELLED', totalAmount: 10000000 },
      { id: 'ord-refunded', status: 'REFUNDED', totalAmount: 8000000 },
      { id: 'ord-pending', status: 'PENDING_PAYMENT', totalAmount: 6000000 },
    ])

    render(<AdminDashboard />)

    await waitFor(() => {
      expect(screen.getByText(/14\.000\.000 đ/)).toBeInTheDocument()
      expect(screen.getByText(/4 giao dịch ký quỹ \(dữ liệu tạm tính\)/)).toBeInTheDocument()
      expect(screen.getByText('Tạm tính (trang 1)')).toBeInTheDocument()
    })
  })

  it('Commerce displays friendly loading indicators instead of empty-state warnings while fetching analytics', async () => {
    let resolveAnalytics
    vi.spyOn(ordersApi, 'fetchAdminOrderAnalytics').mockImplementationOnce(
      () => new Promise((resolve) => { resolveAnalytics = resolve })
    )

    render(<Commerce />)

    expect(await screen.findByText('Đang tổng hợp doanh số theo danh mục...')).toBeInTheDocument()
    expect(screen.getByText('Đang tải bảng xếp hạng gian hàng...')).toBeInTheDocument()
    expect(screen.queryByText('Chưa có dữ liệu danh mục')).not.toBeInTheDocument()
    expect(screen.queryByText('Chưa có dữ liệu gian hàng')).not.toBeInTheDocument()

    resolveAnalytics(sampleAnalytics)
    expect(await screen.findByText('Audio Flagship Store')).toBeInTheDocument()
    expect(screen.queryByText('Đang tải bảng xếp hạng gian hàng...')).not.toBeInTheDocument()
  })
})

