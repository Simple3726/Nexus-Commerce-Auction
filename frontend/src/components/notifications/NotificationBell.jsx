import NotificationPreferencesModal from './NotificationPreferencesModal'
import { useState, useRef, useEffect, useMemo } from 'react'
import { useNotifications } from '../../context/NotificationContext'

function formatRelativeTime(dateString) {
  if (!dateString) return ''
  const date = new Date(dateString)
  const now = new Date()
  const diffMs = now - date
  const diffSec = Math.floor(diffMs / 1000)
  const diffMin = Math.floor(diffSec / 60)
  const diffHour = Math.floor(diffMin / 60)
  const diffDay = Math.floor(diffHour / 24)

  if (diffSec < 60) return 'Vừa xong'
  if (diffMin < 60) return `${diffMin} phút trước`
  if (diffHour < 24) return `${diffHour} giờ trước`
  if (diffDay < 7) return `${diffDay} ngày trước`
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
}

function getTypeBadge(type) {
  switch (type) {
    case 'OUTBID':
      return {
        icon: 'warning',
        color: 'text-amber-600 bg-amber-50 border-amber-200',
      }
    case 'AUCTION_WON':
    case 'STORE_APPROVED':
      return {
        icon: 'emoji_events',
        color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
      }
    case 'AUCTION_CANCELLED':
    case 'STORE_REJECTED':
    case 'PRODUCT_DELETED':
    case 'VOUCHER_DELETED':
    case 'CATEGORY_DELETED':
    case 'ADDRESS_DELETED':
      return {
        icon: 'delete',
        color: 'text-rose-600 bg-rose-50 border-rose-200',
      }
    case 'ORDER_PAID':
    case 'PRODUCT_CREATED':
    case 'PRODUCT_UPDATED':
    case 'VOUCHER_CREATED':
    case 'VOUCHER_UPDATED':
    case 'CATEGORY_UPDATED':
    case 'PROFILE_UPDATED':
    case 'ADDRESS_UPDATED':
      return {
        icon: 'check_circle',
        color: 'text-blue-600 bg-blue-50 border-blue-200',
      }
    case 'PASSWORD_CHANGED':
    case 'PASSWORD_RESET':
      return {
        icon: 'security',
        color: 'text-purple-600 bg-purple-50 border-purple-200',
      }
    case 'REPUTATION_PENALTY':
      return {
        icon: 'gavel',
        color: 'text-rose-600 bg-rose-50 border-rose-200',
      }
    default:
      return {
        icon: 'notifications',
        color: 'text-slate-600 bg-slate-50 border-slate-200',
      }
  }
}

function getScopePill(scope) {
  switch (scope) {
    case 'SELLER':
      return {
        label: 'Kênh Bán',
        cls: 'bg-amber-50 text-amber-700 border-amber-200',
      }
    case 'ADMIN':
      return {
        label: 'Quản trị',
        cls: 'bg-rose-50 text-rose-700 border-rose-200',
      }
    case 'BUYER':
      return {
        label: 'Mua sắm',
        cls: 'bg-blue-50 text-blue-700 border-blue-200',
      }
    case 'SYSTEM':
      return {
        label: 'Hệ thống',
        cls: 'bg-purple-50 text-purple-700 border-purple-200',
      }
    default:
      return null
  }
}

export function NotificationBell({ align = 'right' } = {}) {
  const {
    notifications,
    unreadCount,
    loading,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    fetchNotifications,
  } = useNotifications()

  const [isOpen, setIsOpen] = useState(false)
  const [isPrefsModalOpen, setIsPrefsModalOpen] = useState(false)
  const [filter, setFilter] = useState('ALL') // 'ALL' | 'UNREAD' | 'SELLER' | 'BUYER'
  const dropdownRef = useRef(null)

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false)
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  const handleToggle = () => {
    const nextState = !isOpen
    setIsOpen(nextState)
    if (nextState) {
      fetchNotifications()
    }
  }

  const handleItemClick = (notification) => {
    if (!notification.isRead) {
      markAsRead(notification.id)
    }
    setIsOpen(false)

    const targetPath =
      notification.targetUrl ||
      (notification.type === 'OUTBID' ||
      notification.type === 'AUCTION_WON' ||
      notification.type === 'AUCTION_CANCELLED'
        ? '/auctions'
        : notification.type === 'ORDER_PAID'
          ? (notification.scope === 'SELLER' ? '/seller/orders' : '/orders')
          : null)

    if (targetPath) {
      if (window.nexusNavigate) {
        window.nexusNavigate(targetPath)
      } else {
        window.location.assign(targetPath)
      }
    }
  }

  const sellerCount = useMemo(() => {
    return notifications.filter(
      (n) => n.scope === 'SELLER' || n.category === 'PRODUCTS' || n.category === 'STORE' || n.category === 'PROMOTIONS'
    ).length
  }, [notifications])

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === 'UNREAD') return !n.isRead
      if (filter === 'SELLER') {
        return n.scope === 'SELLER' || n.category === 'PRODUCTS' || n.category === 'STORE' || n.category === 'PROMOTIONS'
      }
      if (filter === 'BUYER') {
        return n.scope === 'BUYER' || n.category === 'AUCTIONS' || n.category === 'ORDERS' || n.category === 'ESCROW'
      }
      return true
    })
  }, [notifications, filter])

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Button */}
      <button
        type="button"
        onClick={handleToggle}
        className="w-10 h-10 flex items-center justify-center rounded-lg text-secondary hover:bg-surface-container-low transition-colors duration-150 relative cursor-pointer"
        title="Thông báo"
        aria-label="Notifications"
      >
        <span className="material-symbols-outlined text-[1.35rem]">notifications</span>

        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 bg-rose-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center shadow-xs ring-2 ring-white animate-pulse">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Notification Dropdown Panel */}
      {isOpen && (
        <div
          className={`fixed inset-x-3 top-16 sm:inset-x-auto sm:top-auto sm:absolute ${
            align === 'left' ? 'sm:left-0' : 'sm:right-0'
          } sm:mt-2 sm:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150`}
        >
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">Thông báo</h3>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-semibold bg-rose-50 text-rose-600 rounded-full border border-rose-200">
                  {unreadCount} mới
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="text-xs text-primary hover:text-primary-hover font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                title="Đánh dấu tất cả đã đọc"
              >
                <span className="material-symbols-outlined text-[15px]">done_all</span>
                <span>Đọc tất cả</span>
              </button>
            )}
          </div>

          {/* Filter Tabs */}
          <div className="flex border-b border-slate-100 px-4 pt-1 gap-3 text-xs font-semibold overflow-x-auto scrollbar-none">
            <button
              type="button"
              onClick={() => setFilter('ALL')}
              className={`pb-2 transition-colors cursor-pointer whitespace-nowrap ${
                filter === 'ALL'
                  ? 'text-primary border-b-2 border-primary font-bold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Tất cả ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('UNREAD')}
              className={`pb-2 transition-colors cursor-pointer whitespace-nowrap ${
                filter === 'UNREAD'
                  ? 'text-primary border-b-2 border-primary font-bold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Chưa đọc ({unreadCount})
            </button>
            {sellerCount > 0 && (
              <button
                type="button"
                onClick={() => setFilter('SELLER')}
                className={`pb-2 transition-colors cursor-pointer whitespace-nowrap ${
                  filter === 'SELLER'
                    ? 'text-amber-700 border-b-2 border-amber-600 font-bold'
                    : 'text-slate-500 hover:text-amber-700'
                }`}
              >
                Cửa hàng ({sellerCount})
              </button>
            )}
          </div>

          {/* Notification List */}
          <div className="max-h-[360px] overflow-y-auto divide-y divide-slate-100">
            {loading && notifications.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                <span className="material-symbols-outlined text-2xl animate-spin mb-1 text-slate-300">
                  sync
                </span>
                <p>Đang tải thông báo...</p>
              </div>
            ) : filteredNotifications.length === 0 ? (
              <div className="py-12 px-4 text-center">
                <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-2">
                  <span className="material-symbols-outlined text-2xl">notifications_off</span>
                </div>
                <p className="text-xs font-medium text-slate-600">Không có thông báo nào</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Bạn sẽ nhận được thông báo về hoạt động tài khoản tại đây.
                </p>
              </div>
            ) : (
              filteredNotifications.map((notif) => {
                const badge = getTypeBadge(notif.type)
                const scopePill = getScopePill(notif.scope)
                return (
                  <div
                    key={notif.id}
                    onClick={() => handleItemClick(notif)}
                    className={`p-3.5 flex items-start gap-3 transition-colors cursor-pointer hover:bg-slate-50 ${
                      !notif.isRead ? 'bg-primary/5' : 'bg-white'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${badge.color}`}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {badge.icon}
                      </span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {scopePill && (
                            <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold border shrink-0 ${scopePill.cls}`}>
                              {scopePill.label}
                            </span>
                          )}
                          <h4
                            className={`text-xs truncate ${
                              !notif.isRead
                                ? 'font-bold text-slate-900'
                                : 'font-semibold text-slate-700'
                            }`}
                          >
                            {notif.title}
                          </h4>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatRelativeTime(notif.createdAt)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 line-clamp-2 leading-relaxed">
                        {notif.content}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 mt-1">
                      {!notif.isRead && (
                        <span
                          className="w-2 h-2 rounded-full bg-primary shrink-0"
                          title="Chưa đọc"
                        ></span>
                      )}
                      {typeof deleteNotification === 'function' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            deleteNotification(notif.id)
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Xóa thông báo"
                          aria-label="Xóa thông báo"
                        >
                          <span className="material-symbols-outlined text-[15px]">delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Footer */}
          <div className="p-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between px-3">
            <button
              type="button"
              onClick={() => {
                setIsOpen(false)
                if (window.nexusNavigate) {
                  window.nexusNavigate('/notifications')
                } else {
                  window.location.assign('/notifications')
                }
              }}
              className="text-xs font-semibold text-primary hover:text-primary-hover transition-colors cursor-pointer"
            >
              Xem tất cả thông báo →
            </button>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false)
                setIsPrefsModalOpen(true)
              }}
              className="text-xs text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
            >
              Cài đặt
            </button>
          </div>
        </div>
      )}

      <NotificationPreferencesModal
        isOpen={isPrefsModalOpen}
        onClose={() => setIsPrefsModalOpen(false)}
      />
    </div>
  )
}
