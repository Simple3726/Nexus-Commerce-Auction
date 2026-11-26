import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import RevenueAnalyticsCard from './RevenueAnalyticsCard'
import KpiSummaryGrid from './KpiSummaryGrid'
import * as ordersApi from '../../../api/orders'
import * as auctionsApi from '../../../api/seller/auctions'
import * as productsApi from '../../../api/seller/products'

describe('Seller Dashboard real stats integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('normalizes snake_case analytics and auction dashboard DTO fields cleanly', () => {
    const normalized = ordersApi.normalizeSellerOrderAnalytics({
      data: {
        total_revenue: 42500000,
        direct_revenue: 17500000,
        auction_revenue: 25000000,
        previous_period_total: 34000000,
        growth_rate: 25.0,
        total_orders: 19,
        pending_orders: 4,
        series: [
          { label: 'Ngày 1', total_revenue: 10000000, direct_revenue: 4000000, auction_revenue: 6000000, previous_revenue: 8000000 },
          { label: 'Ngày 30', total_revenue: 32500000, direct_revenue: 13500000, auction_revenue: 19000000, previous_revenue: 26000000 },
        ],
      },
    })

    expect(normalized.totalRevenue).toBe(42500000)
    expect(normalized.directRevenue).toBe(17500000)
    expect(normalized.auctionRevenue).toBe(25000000)
    expect(normalized.previousPeriodTotal).toBe(34000000)
    expect(normalized.growthRate).toBe(25)
    expect(normalized.totalOrders).toBe(19)
    expect(normalized.pendingOrders).toBe(4)
    expect(normalized.series).toHaveLength(2)
  })

  it('renders RevenueAnalyticsCard with dynamic API data across timeframe switches', async () => {
    const analyticsSpy = vi
      .spyOn(ordersApi, 'fetchSellerOrderAnalytics')
      .mockImplementation(async ({ range }) => {
        if (range === '7d') {
          return {
            range: '7d',
            totalRevenue: 12000000,
            directRevenue: 7000000,
            auctionRevenue: 5000000,
            previousPeriodTotal: 10000000,
            growthRate: 20,
            totalOrders: 6,
            pendingOrders: 1,
            series: [
              { label: 'T2', dayLabel: 'Thứ 2', current: 2000000, previous: 1500000, direct: 2000000, auction: 0 },
              { label: 'CN', dayLabel: 'Chủ nhật', current: 10000000, previous: 8500000, direct: 5000000, auction: 5000000 },
            ],
          }
        }
        return {
          range: '30d',
          totalRevenue: 45000000,
          directRevenue: 15000000,
          auctionRevenue: 30000000,
          previousPeriodTotal: 30000000,
          growthRate: 50,
          totalOrders: 14,
          pendingOrders: 3,
          series: [
            { label: 'Ngày 1', dayLabel: 'Ngày 01', current: 15000000, previous: 10000000, direct: 5000000, auction: 10000000 },
            { label: 'Ngày 30', dayLabel: 'Ngày 30', current: 30000000, previous: 20000000, direct: 10000000, auction: 20000000 },
          ],
        }
      })

    render(<RevenueAnalyticsCard />)

    await waitFor(() => {
      expect(screen.getByTestId('revenue-analytics-total')).toHaveTextContent('45.000.000 đ')
    })
    expect(analyticsSpy).toHaveBeenCalledWith({ range: '30d' })
    expect(screen.getByTestId('revenue-analytics-growth')).toHaveTextContent('+50.0% so với 30 ngày trước')

    fireEvent.click(screen.getByRole('button', { name: '7 ngày' }))

    await waitFor(() => {
      expect(screen.getByTestId('revenue-analytics-total')).toHaveTextContent('12.000.000 đ')
    })
    expect(analyticsSpy).toHaveBeenCalledWith({ range: '7d' })
    expect(screen.getByTestId('revenue-analytics-growth')).toHaveTextContent('+20.0% so với 7 ngày trước')
  })

  it('renders KpiSummaryGrid from /seller/orders/analytics and /seller/dashboard APIs', async () => {
    vi.spyOn(productsApi, 'getStoredSellerProducts').mockReturnValue([])
    vi.spyOn(productsApi, 'getSellerProducts').mockResolvedValue([{ id: 'p-1' }, { id: 'p-2' }, { id: 'p-3' }])
    vi.spyOn(ordersApi, 'fetchSellerOrderAnalytics').mockResolvedValue({
      range: '30d',
      totalRevenue: 68500000,
      directRevenue: 28500000,
      auctionRevenue: 40000000,
      previousPeriodTotal: 50000000,
      growthRate: 37.0,
      totalOrders: 24,
      pendingOrders: 5,
      series: [],
    })
    vi.spyOn(auctionsApi, 'getSellerAuctionDashboard').mockResolvedValue({
      totalAuctions: 11,
      scheduledCount: 2,
      activeCount: 4,
      settledCount: 1,
      completedCount: 4,
      cancelledCount: 0,
      unpaidCount: 0,
      failedCount: 0,
      totalBids: 89,
      completedRevenue: 40000000,
      activeProjectedValue: 55000000,
    })

    render(<KpiSummaryGrid />)

    await waitFor(() => {
      expect(screen.getByTestId('kpi-total-revenue')).toHaveTextContent('68.500.000 đ')
    })
    expect(screen.getByTestId('kpi-direct-revenue')).toHaveTextContent('28.500.000 đ')
    expect(screen.getByTestId('kpi-auction-revenue')).toHaveTextContent('40.000.000 đ')
    expect(screen.getByText('+37.0%')).toBeInTheDocument()
    expect(screen.getByTestId('kpi-live-auctions')).toHaveTextContent('4')
    expect(screen.getByText(/4 đang diễn ra • 89 lượt trả giá/)).toBeInTheDocument()
    expect(screen.getByTestId('kpi-total-orders')).toHaveTextContent('24')
    expect(screen.getByText('30 ngày qua')).toBeInTheDocument()
    expect(screen.queryByText('Toàn thời gian')).not.toBeInTheDocument()
    expect(screen.getByTestId('kpi-pending-orders')).toHaveTextContent('5')
  })
})

