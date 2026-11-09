import { describe, it, expect, vi, beforeEach } from 'vitest'
import { notificationApi } from './notification'
import * as client from './client'

vi.mock('./client', () => ({
  request: vi.fn(),
  getAccessToken: vi.fn(() => 'mock-token'),
}))

describe('notificationApi client module', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('fetches notifications with default pagination', async () => {
    client.request.mockResolvedValueOnce([{ id: 'notif-1', title: 'Outbid' }])

    const res = await notificationApi.getNotifications()

    expect(client.request).toHaveBeenCalledWith('/notifications', {
      method: 'GET',
      params: { page: 0, size: 20 },
    })
    expect(res).toEqual([{ id: 'notif-1', title: 'Outbid' }])
  })

  it('fetches unread notification count badge', async () => {
    client.request.mockResolvedValueOnce({ unreadCount: 5 })

    const res = await notificationApi.getUnreadCount()

    expect(client.request).toHaveBeenCalledWith('/notifications/unread-count', {
      method: 'GET',
    })
    expect(res).toEqual({ unreadCount: 5 })
  })

  it('marks a single notification as read', async () => {
    client.request.mockResolvedValueOnce({ id: 'notif-1', isRead: true })

    const res = await notificationApi.markAsRead('notif-1')

    expect(client.request).toHaveBeenCalledWith('/notifications/notif-1/read', {
      method: 'PATCH',
    })
    expect(res.isRead).toBe(true)
  })

  it('marks all notifications as read', async () => {
    client.request.mockResolvedValueOnce({ markedCount: 3 })

    const res = await notificationApi.markAllAsRead()

    expect(client.request).toHaveBeenCalledWith('/notifications/read-all', {
      method: 'PUT',
    })
    expect(res.markedCount).toBe(3)
  })

  it('deletes a single notification', async () => {
    client.request.mockResolvedValueOnce({ success: true, id: 'notif-1' })

    const res = await notificationApi.deleteNotification('notif-1')

    expect(client.request).toHaveBeenCalledWith('/notifications/notif-1', {
      method: 'DELETE',
    })
    expect(res.success).toBe(true)
  })

  it('deletes all read notifications', async () => {
    client.request.mockResolvedValueOnce({ deletedCount: 4 })

    const res = await notificationApi.deleteAllRead()

    expect(client.request).toHaveBeenCalledWith('/notifications/read', {
      method: 'DELETE',
    })
    expect(res.deletedCount).toBe(4)
  })

  it('generates a WebSocket ticket', async () => {
    client.request.mockResolvedValueOnce({ ticket: 'ws-ticket-uuid-123', expiresInSeconds: 60 })

    const res = await notificationApi.getWsTicket()

    expect(client.request).toHaveBeenCalledWith('/notifications/ws-ticket', {
      method: 'POST',
    })
    expect(res.ticket).toBe('ws-ticket-uuid-123')
  })
})
