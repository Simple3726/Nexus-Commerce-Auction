import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import AdminDashboard from './AdminDashboard'
import Commerce from './Commerce'
import * as ordersApi from '../../api/orders'
import * as auctionsApi from '../../api/adminAuctions'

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

  it('Commerce renders dynamic channel shares (60% / 40%), completion count, and top sellers from analytics API', async () => {
    render(<Commerce />)

    await waitFor(() => {
      expect(ordersApi.fetchAdminOrderAnalytics).toHaveBeenCalled()
      expect(screen.getByText('60%')).toBeInTheDocument()
      expect(screen.getByText('40%')).toBeInTheDocument()
      expect(screen.getByText('8/10 đơn hàng đã hoàn tất')).toBeInTheDocument()
      expect(screen.getByText('Gian hàng #seller-u')).toBeInTheDocument()
      expect(screen.getByText('80%')).toBeInTheDocument()
    })
  })
})

