import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react'
import { Client } from '@stomp/stompjs'
import { notificationApi } from '../api/notification'
import { getAccessToken } from '../api/client'

const NotificationContext = createContext(null)

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [isConnected, setIsConnected] = useState(false)
  const [latestToast, setLatestToast] = useState(null)

  const stompClientRef = useRef(null)
  const toastTimerRef = useRef(null)

  // Fetch unread count
  const fetchUnreadCount = useCallback(async () => {
    const token = getAccessToken()
    if (!token) {
      setUnreadCount(0)
      return
    }
    try {
      const res = await notificationApi.getUnreadCount()
      if (res && typeof res.unreadCount === 'number') {
        setUnreadCount(res.unreadCount)
      }
    } catch {
      // ignore in offline / unauthenticated states
    }
  }, [])

  // Fetch recent notifications
  const fetchNotifications = useCallback(async (page = 0, size = 20) => {
    const token = getAccessToken()
    if (!token) {
      setNotifications([])
      return
    }
    setLoading(true)
    try {
      const data = await notificationApi.getNotifications({ page, size })
      if (Array.isArray(data)) {
        setNotifications(data)
      }
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }, [])

  // Mark single notification as read
  const markAsRead = useCallback(async (id) => {
    try {
      await notificationApi.markAsRead(id)
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n))
      )
      setUnreadCount((prev) => Math.max(0, prev - 1))
    } catch (err) {
      console.error('Failed to mark notification as read:', err)
    }
  }, [])

  // Mark all notifications as read
  const markAllAsRead = useCallback(async () => {
    try {
      await notificationApi.markAllAsRead()
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, isRead: true, readAt: new Date().toISOString() }))
      )
      setUnreadCount(0)
    } catch (err) {
      console.error('Failed to mark all as read:', err)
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

  // Setup WebSocket connection
  useEffect(() => {
    const token = getAccessToken()
    if (!token) {
      if (stompClientRef.current) {
        stompClientRef.current.deactivate()
        stompClientRef.current = null
      }
      queueMicrotask(() => {
        setIsConnected(false)
        setNotifications([])
        setUnreadCount(0)
      })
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
      reconnectDelay: 5000,
      heartbeatIncoming: 25000,
      heartbeatOutgoing: 25000,
      beforeConnect: async () => {
        try {
          const res = await notificationApi.getWsTicket()
          if (res?.ticket) {
            client.connectHeaders = {
              ticket: res.ticket,
            }
          }
        } catch (err) {
          console.warn('Failed to obtain WebSocket ticket, will retry on next reconnect cycle:', err)
        }
      },
      onConnect: () => {
        setIsConnected(true)
        client.subscribe('/user/queue/notifications', (message) => {
          try {
            const newNotif = JSON.parse(message.body)
            setNotifications((prev) => [newNotif, ...prev.filter((n) => n.id !== newNotif.id)])
            setUnreadCount((prev) => prev + 1)
            showToast(newNotif)

            // Trigger global event for specialized listeners
            window.dispatchEvent(
              new CustomEvent('nexus_notification_received', { detail: newNotif })
            )
          } catch (err) {
            console.error('Error parsing notification message:', err)
          }
        })
      },
      onDisconnect: () => {
        setIsConnected(false)
      },
      onStompError: (frame) => {
        console.warn('STOMP error:', frame?.headers?.message)
      },
      onWebSocketError: (event) => {
        console.warn('WebSocket transport error, STOMP client will auto-reconnect:', event)
      },
    })

    client.activate()
    stompClientRef.current = client

    // Listen for auth state changes
    const handleAuthChanged = () => {
      const newToken = getAccessToken()
      if (!newToken) {
        if (stompClientRef.current) {
          stompClientRef.current.deactivate()
          stompClientRef.current = null
        }
        setIsConnected(false)
        setNotifications([])
        setUnreadCount(0)
      } else {
        fetchUnreadCount()
        fetchNotifications()
      }
    }

    window.addEventListener('nexus_auth_changed', handleAuthChanged)

    return () => {
      window.removeEventListener('nexus_auth_changed', handleAuthChanged)
      if (client) {
        client.deactivate()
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
