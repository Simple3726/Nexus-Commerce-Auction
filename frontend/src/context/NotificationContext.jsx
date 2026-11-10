import { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { Client } from '@stomp/stompjs'
import { notificationApi } from '../api/notification'
import { getAccessToken } from '../api/client'
import { normalizeNotification } from '../api/notification'

const NotificationContext = createContext(null)

const DELETED_IDS_STORAGE_KEY = 'nexus_deleted_notification_ids'

function getDeletedIds() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(DELETED_IDS_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) return new Set(parsed.map(String))
      }
    }
  } catch {
    // ignore
  }
  return new Set()
}

function addDeletedIds(idsToAdd) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const current = getDeletedIds()
      idsToAdd.forEach((id) => {
        if (id != null) current.add(String(id))
      })
      window.localStorage.setItem(DELETED_IDS_STORAGE_KEY, JSON.stringify(Array.from(current)))
    }
  } catch {
    // ignore
  }
}

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const deletedIds = getDeletedIds()
        const saved = window.localStorage.getItem('nexus_user_notifications')
        if (saved) {
          const parsed = JSON.parse(saved)
          if (Array.isArray(parsed)) {
            return parsed.filter(
              (n) => !n?.id?.startsWith('notif-0') && !deletedIds.has(String(n?.id))
            )
          }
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
      const deletedIds = getDeletedIds()
      const mapped = (list || [])
        .map(normalizeNotification)
        .filter((item) => item && !deletedIds.has(String(item.id)))

      setNotifications((prev) => {
        const prevMap = new Map((prev || []).map((n) => [String(n.id), n]))
        const merged = mapped.map((item) => {
          const existing = prevMap.get(String(item.id))
          if (existing && existing.isRead && !item.isRead) {
            return { ...item, isRead: true, readAt: existing.readAt || item.readAt }
          }
          return item
        })
        const remoteIdSet = new Set(merged.map((n) => String(n.id)))
        const localOnly = (prev || []).filter(
          (n) => !remoteIdSet.has(String(n.id)) && !deletedIds.has(String(n.id))
        )
        return [...localOnly, ...merged].sort(
          (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
        )
      })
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

  // Delete a single notification (calls Backend API + persists deleted ID locally)
  const deleteNotification = useCallback(async (id) => {
    if (!id) return
    addDeletedIds([id])
    setNotifications((prev) => prev.filter((n) => String(n.id) !== String(id)))
    try {
      await notificationApi.deleteNotification(id)
    } catch (err) {
      console.warn('Failed to delete notification on server:', err)
    }
  }, [])

  // Clear all read notifications (calls Backend API + persists deleted IDs locally)
  const clearAllRead = useCallback(async () => {
    setNotifications((prev) => {
      const readIds = prev.filter((n) => n.isRead).map((n) => n.id)
      if (readIds.length > 0) {
        addDeletedIds(readIds)
      }
      return prev.filter((n) => !n.isRead)
    })
    try {
      await notificationApi.deleteAllRead()
    } catch (err) {
      console.warn('Failed to clear read notifications on server:', err)
    }
  }, [])

  // Add a new notification locally and optionally trigger floating toast
  const addNotification = useCallback(
    (notif) => {
      if (!notif) return
      const formatted = normalizeNotification({
        id: notif.id || `notif-user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: notif.type || 'SYSTEM',
        category: notif.category || 'SYSTEM',
        title: notif.title || 'Thông báo mới',
        content: notif.content || '',
        isRead: Boolean(notif.isRead),
        createdAt: notif.createdAt || new Date().toISOString(),
        targetUrl: notif.targetUrl || null,
        targetLabel: notif.targetLabel || null,
        meta: notif.meta || {},
      })
      setNotifications((prev) => [formatted, ...prev])
      if (!notif.silent) {
        showToast(formatted)
      }
    },
    [showToast]
  )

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
