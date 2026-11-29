import { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { notificationApi } from '../api/notification'
import { getAccessToken } from '../api/client'
import { normalizeNotification } from '../api/notification'
import { getAuthUser, ROLES } from '../utils/auth'
import { store } from '../store'
import { patchOrderRealtime } from '../store/slices/ordersSlice'
import { emitOrderRealtimeEvent } from '../utils/orderRealtimeBus'

const NotificationContext = createContext(null)

const SERVER_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// eslint-disable-next-line react-refresh/only-export-components
export function isServerNotificationId(id) {
  if (!id) return false
  const str = String(id).trim()
  if (str.startsWith('notif-') || str.startsWith('local-') || str.startsWith('mock-')) {
    return false
  }
  return SERVER_UUID_REGEX.test(str)
}

function getCurrentUserId() {
  const user = getAuthUser()
  return user?.id ? String(user.id).trim() : null
}

function getStorageKey(userId) {
  return userId ? `nexus_user_notifications_${userId}` : 'nexus_user_notifications_guest'
}

function getDeletedStorageKey(userId) {
  return userId ? `nexus_deleted_notification_ids_${userId}` : 'nexus_deleted_notification_ids_guest'
}

// Xóa các key localStorage cũ không phân định theo userId
function cleanupLegacyStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem('nexus_user_notifications')
      window.localStorage.removeItem('nexus_deleted_notification_ids')
    }
  } catch {
    // ignore
  }
}
cleanupLegacyStorage()

function getDeletedIds(userId) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const key = getDeletedStorageKey(userId)
      const raw = window.localStorage.getItem(key)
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

function addDeletedIds(idsToAdd, userId) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const current = getDeletedIds(userId)
      idsToAdd.forEach((id) => {
        if (id != null) current.add(String(id))
      })
      window.localStorage.setItem(getDeletedStorageKey(userId), JSON.stringify(Array.from(current)))
    }
  } catch {
    // ignore
  }
}

function loadStoredNotifications(userId) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const deletedIds = getDeletedIds(userId)
      const saved = window.localStorage.getItem(getStorageKey(userId))
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed)) {
          return parsed
            .filter((n) => {
              if (!n || n?.id?.startsWith('notif-0') || deletedIds.has(String(n?.id))) return false
              if (userId && n?.userId && String(n.userId).toLowerCase() !== String(userId).toLowerCase()) {
                return false
              }
              return true
            })
            .map(normalizeNotification)
        }
      }
    }
  } catch {
    // ignore
  }
  return []
}

export function NotificationProvider({ children }) {
  const [activeUserId, setActiveUserId] = useState(() => getCurrentUserId())
  const [notifications, setNotifications] = useState(() => loadStoredNotifications(getCurrentUserId()))
  const [serverUnreadCount, setServerUnreadCount] = useState(null)

  const unreadCount = useMemo(() => {
    const localUnread = notifications.filter((n) => !n.isRead).length
    if (serverUnreadCount !== null) {
      return notifications.length > 0 ? Math.max(localUnread, serverUnreadCount) : serverUnreadCount
    }
    return localUnread
  }, [notifications, serverUnreadCount])

  const [loading, setLoading] = useState(false)
  const [isConnected, setIsConnected] = useState(false)
  const [latestToast, setLatestToast] = useState(null)

  const stompClientRef = useRef(null)
  const toastTimerRef = useRef(null)
  const activeUserIdRef = useRef(activeUserId)
  const notificationsRef = useRef(notifications)

  useEffect(() => {
    activeUserIdRef.current = activeUserId
  }, [activeUserId])

  useEffect(() => {
    notificationsRef.current = notifications
  }, [notifications])

  // Keep active user in sync with authentication state changes
  useEffect(() => {
    const handleAuthChange = () => {
      const newUserId = getCurrentUserId()
      if (newUserId !== activeUserIdRef.current) {
        activeUserIdRef.current = newUserId
        setActiveUserId(newUserId)
        setServerUnreadCount(null)
        const reloaded = loadStoredNotifications(newUserId)
        setNotifications(reloaded)
      }
    }

    window.addEventListener('nexus_auth_changed', handleAuthChange)
    window.addEventListener('nexus_user_updated', handleAuthChange)
    window.addEventListener('storage', handleAuthChange)

    return () => {
      window.removeEventListener('nexus_auth_changed', handleAuthChange)
      window.removeEventListener('nexus_user_updated', handleAuthChange)
      window.removeEventListener('storage', handleAuthChange)
    }
  }, [])

  // Sync to scoped localStorage
  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const key = getStorageKey(activeUserId)
        window.localStorage.setItem(key, JSON.stringify(notifications))
      }
    } catch {
      // ignore
    }
  }, [notifications, activeUserId])

  // Fetch unread count from backend API if available
  const fetchUnreadCount = useCallback(async () => {
    const token = getAccessToken()
    if (!token) {
      setServerUnreadCount(0)
      return 0
    }
    try {
      const res = await notificationApi.getUnreadCount()
      const countVal =
        res?.unreadCount ??
        res?.data?.unreadCount ??
        (typeof res === 'number' ? res : null)
      if (countVal !== null && countVal !== undefined && Number.isFinite(Number(countVal))) {
        const parsed = Math.max(0, Number(countVal))
        setServerUnreadCount(parsed)
        return parsed
      }
    } catch {
      // ignore in offline / local development mode
    }
    return null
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
    const currentUid = activeUserIdRef.current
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
      const deletedIds = getDeletedIds(currentUid)
      const mapped = (list || [])
        .map((item) => normalizeNotification({ ...item, userId: item?.userId || currentUid }))
        .filter((item) => {
          if (!item || deletedIds.has(String(item.id))) return false
          if (currentUid && item.userId && String(item.userId).toLowerCase() !== String(currentUid).toLowerCase()) {
            return false
          }
          return true
        })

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
          (n) =>
            !remoteIdSet.has(String(n.id)) &&
            !deletedIds.has(String(n.id)) &&
            (!n.userId || !currentUid || String(n.userId).toLowerCase() === String(currentUid).toLowerCase())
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
    if (isServerNotificationId(id)) {
      try {
        await notificationApi.markAsRead(id)
      } catch {
        // fallback locally
      }
    }
    const target = (notificationsRef.current || []).find((n) => n.id === id)
    const shouldDecrement = Boolean(target && !target.isRead)
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n))
    )
    if (shouldDecrement) {
      setServerUnreadCount((prev) => (prev !== null ? Math.max(0, prev - 1) : prev))
    }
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
    setServerUnreadCount(0)
  }, [])

  // Delete a single notification (calls Backend API only for real server UUIDs + persists deleted ID locally)
  const deleteNotification = useCallback(async (id) => {
    if (!id) return
    const currentUid = activeUserIdRef.current
    const target = (notificationsRef.current || []).find((n) => String(n.id) === String(id))
    const shouldDecrement = Boolean(target && !target.isRead)
    addDeletedIds([id], currentUid)
    setNotifications((prev) => prev.filter((n) => String(n.id) !== String(id)))
    if (shouldDecrement) {
      setServerUnreadCount((prev) => (prev !== null ? Math.max(0, prev - 1) : prev))
    }
    if (isServerNotificationId(id)) {
      try {
        await notificationApi.deleteNotification(id)
      } catch (err) {
        console.warn('Failed to delete notification on server:', err)
      }
    }
  }, [])

  // Clear all read notifications (calls Backend API + persists deleted IDs locally)
  const clearAllRead = useCallback(async () => {
    const currentUid = activeUserIdRef.current
    setNotifications((prev) => {
      const readIds = prev.filter((n) => n.isRead).map((n) => n.id)
      if (readIds.length > 0) {
        addDeletedIds(readIds, currentUid)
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
      const currentUid = activeUserIdRef.current
      // If notification has a specific target userId that doesn't match active user, don't store in current session
      if (notif.userId && currentUid && String(notif.userId).toLowerCase() !== String(currentUid).toLowerCase()) {
        return
      }

      const formatted = normalizeNotification({
        id: notif.id || `notif-user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: notif.userId || currentUid,
        type: notif.type || 'SYSTEM',
        category: notif.category || 'SYSTEM',
        scope: notif.scope || null,
        title: notif.title || 'Thông báo mới',
        content: notif.content || '',
        isRead: Boolean(notif.isRead),
        createdAt: notif.createdAt || new Date().toISOString(),
        targetUrl: notif.targetUrl || null,
        targetLabel: notif.targetLabel || null,
        meta: notif.meta || {},
      })
      setNotifications((prev) => [formatted, ...prev])
      if (!formatted.isRead) {
        setServerUnreadCount((prev) => (prev !== null ? prev + 1 : prev))
      }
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

    // Determine WS Broker URL (supports separate Backend domain like https://api.nexus.vn)
    const resolveWsBaseUrl = () => {
      const explicitWs = import.meta.env.VITE_WS_BASE_URL
      if (explicitWs) return String(explicitWs).replace(/\/+$/, '')
      const apiBase = import.meta.env.VITE_API_BASE_URL
      if (apiBase && /^https?:\/\//i.test(apiBase)) {
        try {
          const parsed = new URL(apiBase)
          const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:'
          return `${wsProto}//${parsed.host}`
        } catch {
          // fallback to window.location.host
        }
      }
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      return `${protocol}//${window.location.host}`
    }
    let isDisposed = false
    const wsUrl = `${resolveWsBaseUrl()}/ws`

    import('@stomp/stompjs')
      .then(({ Client }) => {
        if (isDisposed || !Client) return
        const client = new Client({
          brokerURL: wsUrl,
          reconnectDelay: 10000,
          heartbeatIncoming: 4000,
          heartbeatOutgoing: 4000,
          beforeConnect: () => {
            client.connectHeaders = {}
            return notificationApi
              .getWsTicket()
              .then((res) => {
                if (res && res.ticket) {
                  client.connectHeaders = {
                    Authorization: `Bearer ${res.ticket}`,
                  }
                } else {
                  client.connectHeaders = {}
                }
              })
              .catch(() => {
                client.connectHeaders = {}
                // notification-service offline in local dev
              })
          },
          onConnect: () => {
            setIsConnected(true)
            // User private queue
            client.subscribe('/user/queue/notifications', (message) => {
              try {
                const body = JSON.parse(message.body)
                const currentUid = activeUserIdRef.current
                if (body.userId && currentUid && String(body.userId).toLowerCase() !== String(currentUid).toLowerCase()) {
                  return
                }
                const normalized = normalizeNotification({ ...body, userId: body.userId || currentUid })
                setNotifications((prev) => [normalized, ...prev])
                if (!normalized.isRead) {
                  setServerUnreadCount((prev) => (prev !== null ? prev + 1 : prev))
                }
                showToast(normalized)
              } catch (e) {
                console.error('Failed to parse incoming WS notification:', e)
              }
            })

            // User private queue for live order status updates (no bell notification created)
            client.subscribe('/user/queue/orders', (message) => {
              try {
                const body = JSON.parse(message.body)
                store.dispatch(patchOrderRealtime(body))
                emitOrderRealtimeEvent(body)
              } catch (e) {
                console.error('Failed to parse incoming order WS update:', e)
              }
            })

            // If user is ADMIN, also subscribe to admin broadcast topic
            const authUser = getAuthUser()
            if (authUser?.role === ROLES.ADMIN) {
              client.subscribe('/topic/admin/notifications', (message) => {
                try {
                  const body = JSON.parse(message.body)
                  const normalized = normalizeNotification({
                    ...body,
                    scope: 'ADMIN',
                  })
                  setNotifications((prev) => [normalized, ...prev])
                  if (!normalized.isRead) {
                    setServerUnreadCount((prev) => (prev !== null ? prev + 1 : prev))
                  }
                  showToast(normalized)
                } catch (e) {
                  console.error('Failed to parse incoming admin WS notification:', e)
                }
              })

              client.subscribe('/topic/admin/orders', (message) => {
                try {
                  const body = JSON.parse(message.body)
                  store.dispatch(patchOrderRealtime(body))
                  emitOrderRealtimeEvent(body)
                } catch (e) {
                  console.error('Failed to parse incoming admin order WS update:', e)
                }
              })
            }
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
      })
      .catch(() => {
        // ignore if dynamic import fails in offline environment
      })

    return () => {
      isDisposed = true
      if (stompClientRef.current) {
        stompClientRef.current.deactivate()
        stompClientRef.current = null
      }
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current)
      }
    }
  }, [fetchUnreadCount, fetchNotifications, showToast, activeUserId])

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
