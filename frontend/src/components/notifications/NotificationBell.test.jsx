import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { NotificationBell } from './NotificationBell'
import * as NotificationContextModule from '../../context/NotificationContext'
import * as auctionApi from '../../api/auction'

describe('NotificationBell Component', () => {
  const mockMarkAsRead = vi.fn()
  const mockMarkAllAsRead = vi.fn()
  const mockFetchNotifications = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders notification bell icon with badge when unreadCount > 0', () => {
    vi.spyOn(NotificationContextModule, 'useNotifications').mockReturnValue({
      notifications: [],
      unreadCount: 3,
      loading: false,
      markAsRead: mockMarkAsRead,
      markAllAsRead: mockMarkAllAsRead,
      fetchNotifications: mockFetchNotifications,
    })

    render(<NotificationBell />)

    expect(screen.getByTitle('Thông báo')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('opens notification dropdown on bell click and displays list', () => {
    vi.spyOn(NotificationContextModule, 'useNotifications').mockReturnValue({
      notifications: [
        {
          id: 'notif-1',
          type: 'OUTBID',
          title: 'Bạn đã bị trả giá cao hơn!',
          content: 'Giá thầu của bạn đã bị vượt qua.',
          isRead: false,
          createdAt: new Date().toISOString(),
        },
      ],
      unreadCount: 1,
      loading: false,
      markAsRead: mockMarkAsRead,
      markAllAsRead: mockMarkAllAsRead,
      fetchNotifications: mockFetchNotifications,
    })

    render(<NotificationBell />)

    const bellBtn = screen.getByTitle('Thông báo')
    fireEvent.click(bellBtn)

    expect(screen.getByText('Bạn đã bị trả giá cao hơn!')).toBeInTheDocument()
    expect(screen.getByText('1 mới')).toBeInTheDocument()
    expect(mockFetchNotifications).toHaveBeenCalled()
  })

  it('calls markAsRead when clicking an unread notification item', () => {
    vi.spyOn(NotificationContextModule, 'useNotifications').mockReturnValue({
      notifications: [
        {
          id: 'notif-123',
          type: 'AUCTION_WON',
          title: 'Chúc mừng bạn trúng đấu giá!',
          content: 'Vui lòng thanh toán.',
          isRead: false,
          createdAt: new Date().toISOString(),
        },
      ],
      unreadCount: 1,
      loading: false,
      markAsRead: mockMarkAsRead,
      markAllAsRead: mockMarkAllAsRead,
      fetchNotifications: mockFetchNotifications,
    })

    render(<NotificationBell />)

    fireEvent.click(screen.getByTitle('Thông báo'))
    const item = screen.getByText('Chúc mừng bạn trúng đấu giá!')
    fireEvent.click(item)

    expect(mockMarkAsRead).toHaveBeenCalledWith('notif-123')
  })

  it('displays accurate category pill and navigates to the specific section when clicking a notification', () => {
    const navigateSpy = vi.fn()
    window.nexusNavigate = navigateSpy

    vi.spyOn(NotificationContextModule, 'useNotifications').mockReturnValue({
      notifications: [
        {
          id: 'notif-outbid-1',
          type: 'OUTBID',
          scope: 'BUYER',
          title: 'Bạn đã bị trả giá cao hơn!',
          content: 'Giá thầu của bạn đã bị vượt qua bởi mức giá mới: 6.890.000 VND.',
          isRead: false,
          meta: { auctionSlug: 'dong-ho-rolex-demo' },
          createdAt: new Date().toISOString(),
        },
        {
          id: 'notif-addr-1',
          type: 'ADDRESS_UPDATED',
          scope: 'SYSTEM',
          title: 'Địa chỉ giao hàng đã được lưu',
          content: 'Địa chỉ mới tại TP. Hồ Chí Minh đã được cập nhật.',
          isRead: true,
          createdAt: new Date().toISOString(),
        },
      ],
      unreadCount: 1,
      loading: false,
      markAsRead: mockMarkAsRead,
      markAllAsRead: mockMarkAllAsRead,
      fetchNotifications: mockFetchNotifications,
    })

    render(<NotificationBell />)

    fireEvent.click(screen.getByTitle('Thông báo'))
    expect(screen.getByText('Đấu giá')).toBeInTheDocument()
    expect(screen.getByText('Tài khoản')).toBeInTheDocument()

    fireEvent.click(screen.getByText('Bạn đã bị trả giá cao hơn!'))
    expect(navigateSpy).toHaveBeenCalledWith('/auctions/dong-ho-rolex-demo')

    fireEvent.click(screen.getByTitle('Thông báo'))
    fireEvent.click(screen.getByText('Địa chỉ giao hàng đã được lưu'))
    expect(navigateSpy).toHaveBeenCalledWith('/profile')

    delete window.nexusNavigate
  })

  it('resolves exact auction room via getMyBids when OUTBID notification has no auctionId', async () => {
    const navigateSpy = vi.fn()
    window.nexusNavigate = navigateSpy

    vi.spyOn(auctionApi, 'getMyBids').mockResolvedValue({
      items: [
        {
          id: 'bid-1',
          auctionId: 'auc-other',
          auctionSlug: 'ban-phim-co-other',
          currentPrice: 2500000,
          status: 'OUTBID',
        },
        {
          id: 'bid-2',
          auctionId: 'auc-target',
          auctionSlug: 'dong-ho-omega-6890',
          currentPrice: 6890000,
          status: 'OUTBID',
        },
      ],
    })

    vi.spyOn(NotificationContextModule, 'useNotifications').mockReturnValue({
      notifications: [
        {
          id: 'notif-outbid-no-id',
          type: 'OUTBID',
          scope: 'BUYER',
          title: 'Bạn đã bị trả giá cao hơn!',
          content: 'Giá thầu của bạn đã bị vượt qua bởi mức giá mới: 6.890.000 VND.',
          isRead: false,
          createdAt: new Date().toISOString(),
        },
      ],
      unreadCount: 1,
      loading: false,
      markAsRead: mockMarkAsRead,
      markAllAsRead: mockMarkAllAsRead,
      fetchNotifications: mockFetchNotifications,
    })

    render(<NotificationBell />)
    fireEvent.click(screen.getByTitle('Thông báo'))
    fireEvent.click(screen.getByText('Bạn đã bị trả giá cao hơn!'))

    await waitFor(() => {
      expect(navigateSpy).toHaveBeenCalledWith('/auctions/dong-ho-omega-6890')
    })

    delete window.nexusNavigate
  })
})
