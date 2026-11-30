import { request } from './client'

/**
 * Resolves the target route and action label for a notification based on its type,
 * metadata/reference IDs, scope, and Vietnamese title/content fallback keywords.
 */
export function resolveNotificationNavigation(item = {}) {
  const type = String(item.type || 'SYSTEM').toUpperCase()
  const scope = String(item.scope || item.audience || '').toUpperCase()
  const meta = item.meta && typeof item.meta === 'object' ? item.meta : {}
  const explicitUrl = item.targetUrl || item.actionUrl || meta.targetUrl || meta.actionUrl || null
  const explicitLabel = item.targetLabel || meta.targetLabel || null

  const auctionRef =
    item.auctionSlug ||
    meta.auctionSlug ||
    meta.slug ||
    item.auctionId ||
    meta.auctionId ||
    (type.includes('AUCTION') || type === 'OUTBID' ? item.referenceId : null)
  const orderRef =
    item.orderId ||
    meta.orderId ||
    (type.includes('ORDER') || type.includes('SHIPMENT') || type.includes('ESCROW')
      ? item.referenceId
      : null)
  const ticketRef =
    item.ticketId ||
    meta.ticketId ||
    (type.includes('TICKET') ? item.referenceId : null)

  if (explicitUrl) {
    return {
      targetUrl: explicitUrl,
      targetLabel: explicitLabel || 'Xem chi tiết →',
    }
  }

  if (type.includes('AUCTION') || type === 'OUTBID' || type.includes('BID')) {
    if (scope === 'SELLER') {
      return {
        targetUrl: auctionRef ? `/auctions/${auctionRef}` : '/seller/auctions',
        targetLabel: auctionRef ? 'Mở phòng đấu giá →' : 'Quản lý phiên đấu giá →',
      }
    }
    return {
      targetUrl: auctionRef ? `/auctions/${auctionRef}` : '/auctions',
      targetLabel: 'Vào phòng đấu giá →',
    }
  }

  if (type.includes('ORDER') || type.includes('SHIPMENT')) {
    if (scope === 'SELLER') {
      return { targetUrl: '/seller/orders', targetLabel: 'Quản lý đơn hàng bán →' }
    }
    if (scope === 'ADMIN') {
      return { targetUrl: '/admin/orders', targetLabel: 'Quản lý đơn hàng →' }
    }
    return {
      targetUrl: orderRef ? `/orders/${orderRef}` : '/orders',
      targetLabel: 'Xem chi tiết đơn hàng →',
    }
  }

  if (
    type.includes('WALLET') ||
    type.includes('TOPUP') ||
    type.includes('DEPOSIT') ||
    type.includes('WITHDRAW') ||
    type.includes('PAYOUT')
  ) {
    return {
      targetUrl: scope === 'SELLER' ? '/seller/wallet' : '/wallet',
      targetLabel: 'Xem Ví NEXUS →',
    }
  }

  if (type.includes('ESCROW')) {
    return {
      targetUrl: orderRef ? `/orders/${orderRef}` : '/wallet',
      targetLabel: 'Xem chi tiết ký quỹ →',
    }
  }

  if (type.includes('DISPUTE')) {
    return {
      targetUrl: scope === 'ADMIN' ? '/admin/disputes' : orderRef ? `/orders/${orderRef}` : '/orders',
      targetLabel: 'Xem khiếu nại / tranh chấp →',
    }
  }

  if (type.includes('TICKET') || type.includes('SUPPORT')) {
    return {
      targetUrl:
        scope === 'ADMIN'
          ? ticketRef
            ? `/admin/tickets/${ticketRef}`
            : '/admin/tickets'
          : '/support/create',
      targetLabel: 'Xem yêu cầu hỗ trợ →',
    }
  }

  if (type === 'PASSWORD_CHANGED' || type === 'PASSWORD_RESET') {
    return { targetUrl: '/profile', targetLabel: 'Kiểm tra bảo mật tài khoản →' }
  }

  if (
    type === 'KYC_VERIFIED' ||
    type === 'REPUTATION_UPDATE' ||
    type === 'REPUTATION_PENALTY' ||
    type.includes('TRUST') ||
    type.includes('PROFILE') ||
    type.includes('ADDRESS')
  ) {
    return { targetUrl: '/profile', targetLabel: 'Xem hồ sơ & địa chỉ →' }
  }

  if (type.includes('PRODUCT')) {
    return {
      targetUrl: scope === 'ADMIN' ? '/admin/products' : '/seller/products',
      targetLabel: 'Quản lý sản phẩm →',
    }
  }

  if (type.includes('VOUCHER') || type.includes('PROMOTION')) {
    return {
      targetUrl: scope === 'ADMIN' ? '/admin/promotions' : '/seller/promotions',
      targetLabel: 'Quản lý khuyến mãi →',
    }
  }

  if (type.includes('STORE') || type.includes('CATEGORY')) {
    if (scope === 'ADMIN') {
      return {
        targetUrl: type.includes('CATEGORY') ? '/admin/categories' : '/admin/store-approvals',
        targetLabel: 'Xét duyệt yêu cầu →',
      }
    }
    return {
      targetUrl: type.includes('CATEGORY') ? '/seller/categories' : '/seller/dashboard',
      targetLabel: 'Vào Kênh Người Bán →',
    }
  }

  // Fallback keyword inference from Vietnamese title / content when backend sends generic type
  const combinedText = `${item.title || ''} ${item.content || ''}`.toLowerCase()
  if (combinedText.includes('đấu giá') || combinedText.includes('trả giá') || combinedText.includes('giá thầu')) {
    return {
      targetUrl: auctionRef ? `/auctions/${auctionRef}` : '/auctions',
      targetLabel: 'Vào phòng đấu giá →',
    }
  }
  if (combinedText.includes('địa chỉ') || combinedText.includes('hồ sơ') || combinedText.includes('mật khẩu')) {
    return { targetUrl: '/profile', targetLabel: 'Xem hồ sơ & địa chỉ →' }
  }
  if (combinedText.includes('đơn hàng') || combinedText.includes('vận chuyển') || combinedText.includes('giao hàng')) {
    return {
      targetUrl: scope === 'SELLER' ? '/seller/orders' : orderRef ? `/orders/${orderRef}` : '/orders',
      targetLabel: 'Xem đơn hàng →',
    }
  }
  if (combinedText.includes('ví') || combinedText.includes('nạp tiền') || combinedText.includes('đặt cọc') || combinedText.includes('ký quỹ')) {
    return {
      targetUrl: scope === 'SELLER' ? '/seller/wallet' : '/wallet',
      targetLabel: 'Xem Ví NEXUS →',
    }
  }
  if (combinedText.includes('tranh chấp') || combinedText.includes('khiếu nại') || combinedText.includes('hỗ trợ')) {
    return {
      targetUrl: scope === 'ADMIN' ? '/admin/disputes' : '/support/create',
      targetLabel: 'Xem chi tiết hỗ trợ →',
    }
  }
  if (combinedText.includes('voucher') || combinedText.includes('khuyến mãi')) {
    return { targetUrl: '/seller/promotions', targetLabel: 'Quản lý khuyến mãi →' }
  }
  if (combinedText.includes('sản phẩm')) {
    return { targetUrl: scope === 'SELLER' ? '/seller/products' : '/products', targetLabel: 'Xem sản phẩm →' }
  }

  return { targetUrl: '/notifications', targetLabel: 'Xem tất cả thông báo →' }
}

/**
 * Normalizes backend NotificationResponse into standardized frontend notification shape.
 */
export function normalizeNotification(item) {
  if (!item) return null
  const type = (item.type || 'SYSTEM').toUpperCase()

  let category = item.category || 'SYSTEM'

  let scope = item.audience || item.scope || null
  if (!scope) {
    if (
      type.includes('PRODUCT') ||
      type.includes('VOUCHER') ||
      type.includes('PROMOTION') ||
      type === 'CATEGORY_MAPPING_REVIEWED' ||
      type === 'STORE_APPROVED' ||
      type === 'STORE_REJECTED' ||
      type === 'AUCTION_ENDED' ||
      item.role === 'SELLER' ||
      item.meta?.role === 'SELLER'
    ) {
      scope = 'SELLER'
    } else if (
      type === 'STORE_REGISTRATION_SUBMITTED' ||
      type === 'CATEGORY_MAPPING_REQUESTED' ||
      item.role === 'ADMIN' ||
      item.meta?.role === 'ADMIN'
    ) {
      scope = 'ADMIN'
    } else if (
      type === 'WELCOME' ||
      type.includes('PASSWORD') ||
      type.includes('OTP') ||
      type.includes('PROFILE') ||
      type.includes('ADDRESS')
    ) {
      scope = 'SYSTEM'
    } else {
      scope = 'BUYER'
    }
  }

  if (type.includes('AUCTION') || type === 'OUTBID' || type.includes('BID')) {
    category = 'AUCTIONS'
  } else if (type.includes('ORDER') || type.includes('SHIPMENT')) {
    category = 'ORDERS'
  } else if (type.includes('ESCROW') || type.includes('WALLET') || type.includes('TOPUP') || type.includes('DEPOSIT') || type.includes('PAYOUT')) {
    category = 'ESCROW'
  } else if (type.includes('DISPUTE') || type.includes('TICKET') || type.includes('SUPPORT')) {
    category = 'SUPPORT'
  } else if (type === 'PASSWORD_CHANGED' || type === 'PASSWORD_RESET' || type === 'KYC_VERIFIED' || type === 'REPUTATION_UPDATE' || type.includes('TRUST') || type.includes('PROFILE') || type.includes('ADDRESS')) {
    category = 'SYSTEM'
  } else if (type.includes('PRODUCT')) {
    category = item.category || 'PRODUCTS'
  } else if (type.includes('VOUCHER') || type.includes('PROMOTION')) {
    category = item.category || 'PROMOTIONS'
  } else if (type.includes('STORE') || type.includes('CATEGORY')) {
    category = item.category || 'STORE'
  }

  const nav = resolveNotificationNavigation({ ...item, type, scope })

  return {
    id: String(item.id || `notif-${Date.now()}`),
    userId: item.userId || null,
    type,
    category,
    scope,
    title: item.title || 'Thông báo hệ thống',
    content: item.content || '',
    isMandatory: Boolean(item.isMandatory),
    isRead: Boolean(item.isRead),
    createdAt: item.createdAt || new Date().toISOString(),
    readAt: item.readAt || null,
    targetUrl: nav.targetUrl,
    targetLabel: nav.targetLabel,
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
