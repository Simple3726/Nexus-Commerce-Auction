import { request } from './client'

/**
 * Normalizes backend NotificationResponse into standardized frontend notification shape.
 */
export function normalizeNotification(item) {
  if (!item) return null
  const type = (item.type || 'SYSTEM').toUpperCase()

  let category = item.category || 'SYSTEM'
  let targetUrl = item.targetUrl || null
  let targetLabel = item.targetLabel || null

  if (type.includes('AUCTION') || type === 'OUTBID') {
    category = 'AUCTIONS'
    if (!targetUrl) {
      targetUrl = '/auctions'
      targetLabel = 'Vào phòng đấu giá →'
    }
  } else if (type.includes('ORDER') || type.includes('SHIPMENT')) {
    category = 'ORDERS'
    if (!targetUrl) {
      targetUrl = item.orderId ? `/orders/${item.orderId}` : '/orders'
      targetLabel = 'Xem chi tiết đơn hàng →'
    }
  } else if (type.includes('ESCROW')) {
    category = 'ESCROW'
    if (!targetUrl) {
      targetUrl = item.orderId ? `/orders/${item.orderId}` : '/orders'
      targetLabel = 'Xem chi tiết ký quỹ →'
    }
  } else if (type === 'PASSWORD_CHANGED' || type === 'PASSWORD_RESET') {
    category = 'SYSTEM'
    if (!targetUrl) {
      targetUrl = '/support/create'
      targetLabel = 'Báo cáo hỗ trợ khẩn cấp →'
    }
  } else if (type === 'KYC_VERIFIED' || type === 'REPUTATION_UPDATE' || type.includes('TRUST') || type.includes('PROFILE') || type.includes('ADDRESS')) {
    category = 'SYSTEM'
    if (!targetUrl) {
      targetUrl = '/profile'
      targetLabel = 'Xem hồ sơ cá nhân →'
    }
  } else if (type.includes('PRODUCT')) {
    category = item.category || 'SYSTEM'
    if (!targetUrl) {
      targetUrl = '/seller/products'
      targetLabel = 'Quản lý sản phẩm →'
    }
  } else if (type.includes('VOUCHER') || type.includes('PROMOTION')) {
    category = item.category || 'SYSTEM'
    if (!targetUrl) {
      targetUrl = '/seller/promotions'
      targetLabel = 'Quản lý khuyến mãi →'
    }
  } else if (type.includes('STORE')) {
    category = item.category || 'SYSTEM'
    if (!targetUrl) {
      targetUrl = '/seller'
      targetLabel = 'Vào Kênh Người Bán →'
    }
  }

  return {
    id: String(item.id || `notif-${Date.now()}`),
    userId: item.userId || null,
    type,
    category,
    title: item.title || 'Thông báo hệ thống',
    content: item.content || '',
    isMandatory: Boolean(item.isMandatory),
    isRead: Boolean(item.isRead),
    createdAt: item.createdAt || new Date().toISOString(),
    readAt: item.readAt || null,
    targetUrl,
    targetLabel,
    meta: item.meta || {},
  }
}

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
   * Delete a single notification of current user
   * @param {string} id - Notification UUID
   * @returns {Promise<Object>}
   */
  deleteNotification: (id) => {
    return request(`/notifications/${id}`, {
      method: 'DELETE',
    })
  },

  /**
   * Delete all read notifications of current user
   * @returns {Promise<{ deletedCount: number }>}
   */
  deleteAllRead: () => {
    return request('/notifications/read', {
      method: 'DELETE',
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
