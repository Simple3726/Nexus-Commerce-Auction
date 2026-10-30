import { request } from './client'

/**
 * Notification API client for Nexus E-Commerce & Auction Platform
 */
export const notificationApi = {
  /**
   * Get user notification history with pagination
   * @param {Object} params - { page: 0, size: 20 }
   * @returns {Promise<Array>} List of notification items
   */
  getNotifications: (params = { page: 0, size: 20 }) => {
    return request('/notifications', {
      method: 'GET',
      params,
    })
  },

  /**
   * Get total unread notifications count for badge display
   * @returns {Promise<{ unreadCount: number }>}
   */
  getUnreadCount: () => {
    return request('/notifications/unread-count', {
      method: 'GET',
    })
  },

  /**
   * Mark a single notification as read
   * @param {string} id - Notification UUID
   * @returns {Promise<Object>}
   */
  markAsRead: (id) => {
    return request(`/notifications/${id}/read`, {
      method: 'PATCH',
    })
  },

  /**
   * Mark all notifications of current user as read
   * @returns {Promise<{ markedCount: number }>}
   */
  markAllAsRead: () => {
    return request('/notifications/read-all', {
      method: 'PUT',
    })
  },

  /**
   * Get notification preferences for current user
   * @returns {Promise<Array>}
   */
  getPreferences: () => {
    return request('/notifications/preferences', {
      method: 'GET',
    })
  },

  /**
   * Update notification channel preferences
   * @param {Object} data - { notificationType, emailEnabled, pushEnabled, inAppEnabled }
   * @returns {Promise<Object>}
   */
  updatePreference: (data) => {
    return request('/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(data),
    })
  },

  /**
   * Generate a one-time 60s ticket for WebSocket STOMP authentication
   * @returns {Promise<{ ticket: string, expiresInSeconds: number }>}
   */
  getWsTicket: () => {
    return request('/notifications/ws-ticket', {
      method: 'POST',
    })
  },
}
