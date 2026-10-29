import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { NotificationBell } from './NotificationBell'
import * as NotificationContextModule from '../../context/NotificationContext'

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
})
