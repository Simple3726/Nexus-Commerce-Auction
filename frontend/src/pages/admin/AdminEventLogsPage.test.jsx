import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import AdminEventLogsPage from './AdminEventLogsPage'
import * as adminLogsApi from '../../api/adminLogs'

vi.mock('../../api/adminLogs', () => ({
  fetchAdminEventLogs: vi.fn(),
  normalizeAdminEventLog: vi.fn((item) => item),
}))

vi.mock('../../components/layout/AdminHeader', () => ({
  default: () => <header data-testid="mock-admin-header">AdminHeader</header>,
}))

vi.mock('../../components/layout/AdminFooter', () => ({
  default: () => <footer data-testid="mock-admin-footer">AdminFooter</footer>,
}))

describe('AdminEventLogsPage Component', () => {
  const now = Date.now()
  const mockEvents = [
    {
      id: 'EVT-001',
      eventId: 'outbox-uuid-1',
      timestamp: new Date(now - 2 * 60 * 1000).toISOString(),
      relativeTime: 'Vừa xong',
      action: 'ORDER_PLACED_EVENT',
      service: 'commerce-service',
      severity: 'CRITICAL',
      message: 'Đơn hàng #ORD-5501 đã được đặt thành công',
      operator: {
        id: 'usr-buyer-10',
        name: 'Nguyen Van B',
        type: 'BUYER',
      },
      payload: { orderId: 'ORD-5501', grandTotal: 2500000 },
    },
    {
      id: 'EVT-002',
      eventId: 'outbox-uuid-2',
      timestamp: new Date(now - 5 * 60 * 1000).toISOString(),
      relativeTime: '5 phút trước',
      action: 'AUCTION_BID_SUBMITTED',
      service: 'auction-service',
      severity: 'SUCCESS',
      message: 'Mức giá đấu 12.000.000 VNĐ được ghi nhận',
      operator: {
        id: 'usr-bidder-2',
        name: 'Tran Thi C',
        type: 'BIDDER',
      },
      payload: { auctionId: 'AUC-88', bidAmount: 12000000 },
    },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    adminLogsApi.fetchAdminEventLogs.mockResolvedValue(mockEvents)
  })

  it('renders overview metrics, toolbar and loads event log items', async () => {
    render(<AdminEventLogsPage />)

    expect(await screen.findByText('Đơn hàng #ORD-5501 đã được đặt thành công')).toBeInTheDocument()
    expect(screen.getByText('Mức giá đấu 12.000.000 VNĐ được ghi nhận')).toBeInTheDocument()
    expect(screen.getByText('Nghiêm trọng')).toBeInTheDocument()
    expect(screen.getByText('Thành công')).toBeInTheDocument()
    const actions = await screen.findAllByText('ORDER_PLACED_EVENT')
    expect(actions.length).toBeGreaterThan(0)
  })

  it('filters event list by search query keyword', async () => {
    render(<AdminEventLogsPage />)
    await screen.findByText('Đơn hàng #ORD-5501 đã được đặt thành công')

    const searchInput = screen.getByPlaceholderText(/Tìm nhật ký sự kiện/i)
    fireEvent.change(searchInput, { target: { value: 'AUCTION' } })

    expect(screen.queryByText('Đơn hàng #ORD-5501 đã được đặt thành công')).not.toBeInTheDocument()
    expect(screen.getByText('Mức giá đấu 12.000.000 VNĐ được ghi nhận')).toBeInTheDocument()
  })

  it('toggles live tailing mode on button click', async () => {
    render(<AdminEventLogsPage />)
    await screen.findByText('Đơn hàng #ORD-5501 đã được đặt thành công')

    const tailBtn = screen.getByText('Đang theo dõi trực tiếp')
    fireEvent.click(tailBtn)

    expect(await screen.findByText('Đã tạm dừng luồng')).toBeInTheDocument()
  })

  it('opens event payload modal when clicking action button', async () => {
    render(<AdminEventLogsPage />)
    await screen.findByText('Đơn hàng #ORD-5501 đã được đặt thành công')

    const actionButtons = screen.getAllByLabelText('Xem chi tiết JSON')
    expect(actionButtons.length).toBeGreaterThan(0)
    fireEvent.click(actionButtons[0])

    expect(await screen.findByText('Chi Tiết Gói Dữ Liệu Sự Kiện')).toBeInTheDocument()
    expect(screen.getAllByText(/ORD-5501/i).length).toBeGreaterThanOrEqual(2)
  })

  it('displays error message and allows retry when API fails', async () => {
    adminLogsApi.fetchAdminEventLogs.mockRejectedValueOnce(new Error('Mất kết nối máy chủ sự kiện'))

    render(<AdminEventLogsPage />)

    expect(await screen.findByText('Mất kết nối máy chủ sự kiện')).toBeInTheDocument()
    const retryBtn = screen.getByRole('button', { name: /Thử lại/i })
    expect(retryBtn).toBeInTheDocument()

    adminLogsApi.fetchAdminEventLogs.mockResolvedValueOnce(mockEvents)
    fireEvent.click(retryBtn)

    await waitFor(() => {
      expect(screen.getByText('Đơn hàng #ORD-5501 đã được đặt thành công')).toBeInTheDocument()
    })
  })

  it('filters events by date range selector', async () => {
    render(<AdminEventLogsPage />)
    await screen.findByText('Đơn hàng #ORD-5501 đã được đặt thành công')

    const dateSelect = screen.getByDisplayValue('Toàn bộ thời gian')
    expect(dateSelect).toBeInTheDocument()

    // Switch to '24 giờ qua'
    fireEvent.change(dateSelect, { target: { value: '24h' } })
    expect(screen.getByText('Đơn hàng #ORD-5501 đã được đặt thành công')).toBeInTheDocument()
  })
})
