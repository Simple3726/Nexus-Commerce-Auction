import { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { Client } from '@stomp/stompjs'
import { notificationApi } from '../api/notification'
import { getAccessToken } from '../api/client'
import { normalizeNotification } from '../api/notification'

const NotificationContext = createContext(null)

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('nexus_user_notifications')
        if (saved) {
          const parsed = JSON.parse(saved)
          if (Array.isArray(parsed)) return parsed.filter((n) => !n?.id?.startsWith('notif-0'))
        }
      }
    } catch {
      // ignore
    }
    return []
  })

  const unreadCount = useMemo(() => {
    return notifications.filter((n) => !n.isRead).length
  }, [notifications])

  const [loading, setLoading] = useState(false)
  const [isConnected, setIsConnected] = useState(false)
  const [latestToast, setLatestToast] = useState(null)

  const stompClientRef = useRef(null)
  const toastTimerRef = useRef(null)

  // Sync to localStorage
  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('nexus_user_notifications', JSON.stringify(notifications))
      }
    } catch {
      // ignore
    }
  }, [notifications])

  // Fetch unread count from backend API if available
  const fetchUnreadCount = useCallback(async () => {
    const token = getAccessToken()
    if (!token) return
    try {
      await notificationApi.getUnreadCount()
    } catch {
      // ignore in offline / local development mode
    }
  }, [])

  // Fetch recent notifications from real backend API
  const fetchNotifications = useCallback(async (page = 0, size = 50) => {
    const token = getAccessToken()
    if (!token) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const res = await notificationApi.getNotifications({ page, size })
      const list = Array.isArray(res)
        ? res
        : res?.items || res?.data?.items || (Array.isArray(res?.data) ? res.data : [])
      const mapped = (list || []).map(normalizeNotification).filter(Boolean)
      setNotifications(mapped)
    } catch (err) {
      console.warn('Unable to load live notifications from backend API:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  // Mark single notification as read
  const markAsRead = useCallback(async (id) => {
    try {
      await notificationApi.markAsRead(id)
    } catch {
      // fallback locally
    }
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n))
    )
  }, [])

  // Mark all notifications as read
  const markAllAsRead = useCallback(async () => {
    try {
      await notificationApi.markAllAsRead()
    } catch {
      // fallback locally
    }
    setNotifications((prev) =>
      prev.map((n) => ({ ...n, isRead: true, readAt: new Date().toISOString() }))
    )
  }, [])

  // Delete a single notification
  const deleteNotification = useCallback(async (id) => {
    try {
      await notificationApi.deleteNotification(id)
    } catch (err) {
      console.warn('Failed to delete notification on server:', err)
    }
    setNotifications((prev) => prev.filter((n) => n.id !== id))
  }, [])

  // Clear all read notifications
  const clearAllRead = useCallback(async () => {
    try {
      await notificationApi.deleteAllRead()
    } catch (err) {
      console.warn('Failed to clear read notifications on server:', err)
    }
    setNotifications((prev) => prev.filter((n) => !n.isRead))
  }, [])

  // Add a new notification locally
  const addNotification = useCallback((notif) => {
    if (!notif) return
    const formatted = {
      id: notif.id || `notif-user-${Date.now()}`,
      type: notif.type || 'SYSTEM',
      category: notif.category || 'SYSTEM',
      title: notif.title || 'Thông báo mới',
      content: notif.content || '',
      isRead: false,
      createdAt: notif.createdAt || new Date().toISOString(),
      targetUrl: notif.targetUrl || null,
      targetLabel: notif.targetLabel || null,
      meta: notif.meta || {},
    }
    setNotifications((prev) => [formatted, ...prev])
  }, [])

  // Dismiss current floating toast
  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current)
      toastTimerRef.current = null
    }
    setLatestToast(null)
  }, [])

  // Show a toast with auto-dismiss after 6s
  const showToast = useCallback((notification) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current)
    }
    setLatestToast(notification)
    toastTimerRef.current = setTimeout(() => {
      setLatestToast(null)
    }, 6000)
  }, [])

  // Setup WebSocket connection
  useEffect(() => {
    const token = getAccessToken()
    if (!token) {
      if (stompClientRef.current) {
        stompClientRef.current.deactivate()
        stompClientRef.current = null
      }
      return
    }

    // Initial REST sync
    queueMicrotask(() => {
      fetchUnreadCount()
      fetchNotifications()
    })

    // Determine WS Broker URL
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const defaultWsHost = window.location.host
    const wsUrl = `${protocol}//${defaultWsHost}/ws`

    const client = new Client({
      brokerURL: wsUrl,
      reconnectDelay: 10000,
      heartbeatIncoming: 4000,
      heartbeatOutgoing: 4000,
      beforeConnect: () => {
        return notificationApi
          .getWsTicket()
          .then((res) => {
            if (res && res.ticket) {
              client.connectHeaders = {
                Authorization: `Bearer ${res.ticket}`,
              }
            }
          })
          .catch(() => {
            // notification-service offline in local dev
          })
      },
      onConnect: () => {
        setIsConnected(true)
        client.subscribe('/user/queue/notifications', (message) => {
          try {
            const body = JSON.parse(message.body)
            const normalized = normalizeNotification(body)
            setNotifications((prev) => [normalized, ...prev])
            showToast(normalized)
          } catch (e) {
            console.error('Failed to parse incoming WS notification:', e)
          }
        })
      },
      onDisconnect: () => {
        setIsConnected(false)
      },
      onStompError: () => {
        setIsConnected(false)
      },
      onWebSocketClose: () => {
        setIsConnected(false)
      },
    })

    client.activate()
    stompClientRef.current = client

    return () => {
      if (stompClientRef.current) {
        stompClientRef.current.deactivate()
        stompClientRef.current = null
      }
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current)
      }
    }
  }, [fetchUnreadCount, fetchNotifications, showToast])

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        loading,
        isConnected,
        latestToast,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        clearAllRead,
        addNotification,
        dismissToast,
        fetchNotifications,
        fetchUnreadCount,
      }}
    >
      {children}
    </NotificationContext.Provider>
  )
}

const defaultNotificationState = {
  notifications: [],
  unreadCount: 0,
  loading: false,
  isConnected: false,
  latestToast: null,
  markAsRead: () => Promise.resolve(),
  markAllAsRead: () => Promise.resolve(),
  deleteNotification: () => {},
  clearAllRead: () => {},
  addNotification: () => {},
  dismissToast: () => {},
  fetchNotifications: () => Promise.resolve(),
  fetchUnreadCount: () => Promise.resolve(),
}

// eslint-disable-next-line react-refresh/only-export-components
export function useNotifications() {
  const context = useContext(NotificationContext)
  if (!context) {
    return defaultNotificationState
  }
  return context
}
