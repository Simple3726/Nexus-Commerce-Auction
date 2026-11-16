import { render, screen, waitFor, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NotificationProvider, useNotifications } from './NotificationContext'
import { notificationApi } from '../api/notification'
import * as clientModule from '../api/client'
import * as authModule from '../utils/auth'

vi.mock('@stomp/stompjs', () => ({
  Client: class MockStompClient {
    activate() {}
    deactivate() {}
    subscribe() {}
  },
}))

function TestUnreadConsumer() {
  const { unreadCount, fetchUnreadCount, markAllAsRead, addNotification } = useNotifications()
  return (
    <div>
      <span data-testid="unread-count">{unreadCount}</span>
      <button type="button" onClick={() => fetchUnreadCount()}>
        Refresh Unread
      </button>
      <button type="button" onClick={() => markAllAsRead()}>
        Mark All Read
      </button>
      <button
        type="button"
        onClick={() =>
          addNotification({
            id: 'local-1',
            title: 'New Alert',
            content: 'Hello',
            isRead: false,
            silent: true,
          })
        }
      >
        Add Unread
      </button>
    </div>
  )
}

describe('NotificationContext - fetchUnreadCount state updates', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
    vi.spyOn(clientModule, 'getAccessToken').mockReturnValue('mock-jwt-token')
    vi.spyOn(authModule, 'getAuthUser').mockReturnValue({ id: 'usr-123', role: 'BUYER' })
    vi.spyOn(notificationApi, 'getNotifications').mockResolvedValue([])
    vi.spyOn(notificationApi, 'getWsTicket').mockResolvedValue({ ticket: 't-1' })
    vi.spyOn(notificationApi, 'markAllAsRead').mockResolvedValue({ markedCount: 5 })
  })

  it('updates unreadCount state from GET /notifications/unread-count and handles markAllAsRead', async () => {
    const unreadSpy = vi
      .spyOn(notificationApi, 'getUnreadCount')
      .mockResolvedValueOnce({ unreadCount: 5 })
      .mockResolvedValueOnce({ unreadCount: 9 })

    render(
      <NotificationProvider>
        <TestUnreadConsumer />
      </NotificationProvider>
    )

    await waitFor(() => {
      expect(unreadSpy).toHaveBeenCalledTimes(1)
      expect(screen.getByTestId('unread-count')).toHaveTextContent('5')
    })

    await act(async () => {
      screen.getByText('Refresh Unread').click()
    })

    await waitFor(() => {
      expect(screen.getByTestId('unread-count')).toHaveTextContent('9')
    })

    await act(async () => {
      screen.getByText('Mark All Read').click()
    })

    await waitFor(() => {
      expect(screen.getByTestId('unread-count')).toHaveTextContent('0')
    })

    await act(async () => {
      screen.getByText('Add Unread').click()
    })

    expect(screen.getByTestId('unread-count')).toHaveTextContent('1')
  })
})

