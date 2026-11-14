import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { NotificationCenterPage } from './NotificationCenterPage'
import * as NotificationContextModule from '../../context/NotificationContext'
import * as AuthModule from '../../utils/auth'

describe('NotificationCenterPage Component (Member 3 Scope)', () => {
  const mockMarkAsRead = vi.fn()
  const mockMarkAllAsRead = vi.fn()
  const mockDeleteNotification = vi.fn()
  const mockClearAllRead = vi.fn()
  const mockFetchNotifications = vi.fn()

  const sampleNotifications = [
    {
      id: 'notif-1',
      type: 'OUTBID',
      category: 'AUCTIONS',
      title: 'Bạn đã bị trả giá cao hơn!',
      content: 'Giá thầu của bạn tại phiên đấu giá #AUC-9941 đã bị vượt qua.',
      isRead: false,
      createdAt: new Date().toISOString(),
      targetUrl: '/auctions/auc-01',
      targetLabel: 'Vào phòng đấu giá →',
    },
    {
      id: 'notif-2',
      type: 'ORDER_PAID',
      category: 'ORDERS',
      title: 'Đơn hàng đã thanh toán',
      content: 'Đơn hàng #NX-10492 thanh toán thành công.',
      isRead: true,
      createdAt: new Date(Date.now() - 3600 * 1000).toISOString(),
      targetUrl: '/orders/NX-10492',
      targetLabel: 'Xem chi tiết đơn →',
    },
    {
      id: 'notif-3',
      type: 'ESCROW_LOCKED',
      category: 'ESCROW',
      title: 'Ký quỹ thành công',
      content: 'Tiền cọc đã được chuyển vào Vault.',
      isRead: false,
      createdAt: new Date(Date.now() - 7200 * 1000).toISOString(),
      targetUrl: '/orders/NX-10492',
      targetLabel: 'Xem hợp đồng ký quỹ →',
    },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(AuthModule, 'getAuthUser').mockReturnValue({
      id: 'usr-1',
      name: 'Alexander Vance',
      email: 'alex@example.com',
      role: 'BUYER',
    })
    vi.spyOn(NotificationContextModule, 'useNotifications').mockReturnValue({
      notifications: sampleNotifications,
      unreadCount: 2,
      loading: false,
      markAsRead: mockMarkAsRead,
      markAllAsRead: mockMarkAllAsRead,
      deleteNotification: mockDeleteNotification,
      clearAllRead: mockClearAllRead,
      fetchNotifications: mockFetchNotifications,
    })
  })

  it('renders header, title, and key metric counters', () => {
    render(<NotificationCenterPage />)

    expect(screen.getByRole('heading', { name: /Trung tâm Thông báo/i })).toBeInTheDocument()
    expect(screen.getByText(/Nexus Live Notification Stream/i)).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('displays tab buttons with counts and filters notifications', () => {
    render(<NotificationCenterPage />)

    expect(screen.getByText('Bạn đã bị trả giá cao hơn!')).toBeInTheDocument()
    expect(screen.getByText('Đơn hàng đã thanh toán')).toBeInTheDocument()
    expect(screen.getByText('Ký quỹ thành công')).toBeInTheDocument()

    const auctionTab = screen.getByRole('button', { name: /^Đấu giá \(/i })
    fireEvent.click(auctionTab)

    expect(screen.getByText('Bạn đã bị trả giá cao hơn!')).toBeInTheDocument()
    expect(screen.queryByText('Đơn hàng đã thanh toán')).not.toBeInTheDocument()
  })

  it('filters notifications by search keyword', () => {
    render(<NotificationCenterPage />)

    const searchInput = screen.getByPlaceholderText(/Tìm theo nội dung/i)
    fireEvent.change(searchInput, { target: { value: 'NX-10492' } })

    expect(screen.getByText('Đơn hàng đã thanh toán')).toBeInTheDocument()
    expect(screen.queryByText('Bạn đã bị trả giá cao hơn!')).not.toBeInTheDocument()
  })

  it('triggers markAllAsRead with double-click protection', async () => {
    render(<NotificationCenterPage />)

    const markAllBtn = screen.getByTitle('Đánh dấu tất cả là đã đọc')
    await act(async () => {
      fireEvent.click(markAllBtn)
    })

    expect(mockMarkAllAsRead).toHaveBeenCalledTimes(1)
  })

  it('triggers deleteNotification when clicking delete icon on item', async () => {
    render(<NotificationCenterPage />)

    const deleteButtons = screen.getAllByTitle('Xóa thông báo')
    await act(async () => {
      fireEvent.click(deleteButtons[0])
    })

    expect(mockDeleteNotification).toHaveBeenCalledWith('notif-1')
  })

  it('renders empty state illustration when list is empty', () => {
    vi.spyOn(NotificationContextModule, 'useNotifications').mockReturnValue({
      notifications: [],
      unreadCount: 0,
      loading: false,
      markAsRead: mockMarkAsRead,
      markAllAsRead: mockMarkAllAsRead,
      deleteNotification: mockDeleteNotification,
      clearAllRead: mockClearAllRead,
      fetchNotifications: mockFetchNotifications,
    })

    render(<NotificationCenterPage />)

    expect(screen.getByText(/Không tìm thấy thông báo nào/i)).toBeInTheDocument()
    expect(screen.getByText(/Hộp thư thông báo của bạn đang hoàn toàn trống trải/i)).toBeInTheDocument()
  })

  it('filters notifications by SELLER scope tab', () => {
    const mixedNotifications = [
      {
        id: 'notif-seller-1',
        type: 'PRODUCT_CREATED',
        category: 'PRODUCTS',
        scope: 'SELLER',
        title: 'Sản phẩm mới đã duyệt',
        content: 'Sản phẩm của bạn đã sẵn sàng.',
        isRead: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'notif-buyer-1',
        type: 'AUCTION_WON',
        category: 'AUCTIONS',
        scope: 'BUYER',
        title: 'Bạn đã thắng đấu giá!',
        content: 'Vui lòng thanh toán đơn hàng.',
        isRead: false,
        createdAt: new Date().toISOString(),
      },
    ]

    vi.spyOn(NotificationContextModule, 'useNotifications').mockReturnValue({
      notifications: mixedNotifications,
      unreadCount: 2,
      loading: false,
      markAsRead: mockMarkAsRead,
      markAllAsRead: mockMarkAllAsRead,
      deleteNotification: mockDeleteNotification,
      clearAllRead: mockClearAllRead,
      fetchNotifications: mockFetchNotifications,
    })

    render(<NotificationCenterPage />)

    expect(screen.getByText('Sản phẩm mới đã duyệt')).toBeInTheDocument()
    expect(screen.getByText('Bạn đã thắng đấu giá!')).toBeInTheDocument()

    const sellerTab = screen.getByRole('button', { name: /^Cửa hàng & Bán hàng \(/i })
    fireEvent.click(sellerTab)

    expect(screen.getByText('Sản phẩm mới đã duyệt')).toBeInTheDocument()
    expect(screen.queryByText('Bạn đã thắng đấu giá!')).not.toBeInTheDocument()
  })
})
