import { render, screen, waitFor, act } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NotificationProvider, useNotifications } from './NotificationContext'
import { notificationApi } from '../api/notification'
import * as clientModule from '../api/client'
import * as authModule from '../utils/auth'

const stompClientInstances = []

vi.mock('@stomp/stompjs', () => ({
  Client: class MockStompClient {
    constructor(config) {
      Object.assign(this, config)
      this.connectHeaders = {}
      stompClientInstances.push(this)
    }
    activate() {}
    deactivate() {}
    subscribe() {}
  },
}))

function TestUnreadConsumer() {
  const { unreadCount, fetchUnreadCount, markAllAsRead, markAsRead, addNotification } = useNotifications()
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
            id: 'notif-user-1795341610243-ns3t',
            title: 'New Alert',
            content: 'Hello',
            isRead: false,
            silent: true,
          })
        }
      >
        Add Unread
      </button>
      <button type="button" onClick={() => markAsRead('notif-user-1795341610243-ns3t')}>
        Mark Local Read
      </button>
      <button type="button" onClick={() => markAsRead('e245f2a1-bf8a-45a1-b697-d986677d45fc')}>
        Mark UUID Read
      </button>
    </div>
  )
}

describe('NotificationContext - fetchUnreadCount state updates', () => {
  beforeEach(() => {
    stompClientInstances.length = 0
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

  it('fetches a fresh ws-ticket on reconnect and clears stale connectHeaders on failure (REG-03)', async () => {
    vi.spyOn(notificationApi, 'getUnreadCount').mockResolvedValue({ unreadCount: 0 })
    const wsTicketSpy = vi
      .spyOn(notificationApi, 'getWsTicket')
      .mockResolvedValueOnce({ ticket: 'ticket-connect-1' })
      .mockResolvedValueOnce({ ticket: 'ticket-reconnect-2' })
      .mockRejectedValueOnce(new Error('503 Service Unavailable'))

    render(
      <NotificationProvider>
        <TestUnreadConsumer />
      </NotificationProvider>
    )

    await waitFor(() => {
      expect(stompClientInstances.length).toBe(1)
    })

    const stompClient = stompClientInstances[0]
    await stompClient.beforeConnect()
    expect(wsTicketSpy).toHaveBeenCalledTimes(1)
    expect(stompClient.connectHeaders).toEqual({
      Authorization: 'Bearer ticket-connect-1',
    })

    // Simulated STOMP reconnect must request a brand-new single-use ticket
    await stompClient.beforeConnect()
    expect(wsTicketSpy).toHaveBeenCalledTimes(2)
    expect(stompClient.connectHeaders).toEqual({
      Authorization: 'Bearer ticket-reconnect-2',
    })

    // If reconnect ticket fetch fails, stale Authorization header must not remain
    await stompClient.beforeConnect()
    expect(wsTicketSpy).toHaveBeenCalledTimes(3)
    expect(stompClient.connectHeaders).toEqual({})
  })

  it('skips PATCH /notifications/{id}/read for client-generated notif-user-* IDs but calls API for real UUIDs (SCRUM-190-FE-05)', async () => {
    vi.spyOn(notificationApi, 'getUnreadCount').mockResolvedValue({ unreadCount: 0 })
    const markReadSpy = vi.spyOn(notificationApi, 'markAsRead').mockResolvedValue({})

    render(
      <NotificationProvider>
        <TestUnreadConsumer />
      </NotificationProvider>
    )

    await act(async () => {
      screen.getByText('Add Unread').click()
    })
    expect(screen.getByTestId('unread-count')).toHaveTextContent('1')

    await act(async () => {
      screen.getByText('Mark Local Read').click()
    })
    expect(markReadSpy).not.toHaveBeenCalled()
    expect(screen.getByTestId('unread-count')).toHaveTextContent('0')

    await act(async () => {
      screen.getByText('Mark UUID Read').click()
    })
    expect(markReadSpy).toHaveBeenCalledWith('e245f2a1-bf8a-45a1-b697-d986677d45fc')
  })
})

