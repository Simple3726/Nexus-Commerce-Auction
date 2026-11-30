import NotificationPreferencesModal from './NotificationPreferencesModal'
import { useState, useRef, useEffect, useMemo } from 'react'
import { useNotifications } from '../../context/NotificationContext'
import { resolveNotificationNavigation } from '../../api/notification'
import { getMyBids } from '../../api/auction'

function extractAmountFromText(text = '') {
  const match = String(text).match(/(\d{1,3}(?:[.,]\d{3})+|\d{4,})\s*(?:VND|VNĐ|đ)/i)
  if (!match) return null
  const digits = match[1].replace(/[.,]/g, '')
  const num = Number(digits)
  return Number.isFinite(num) && num > 0 ? num : null
}

async function resolveSpecificAuctionUrl(notification) {
  try {
    const res = await getMyBids({ page: 0, size: 30 })
    const items = Array.isArray(res?.items) ? res.items : []
    if (items.length === 0) return '/auctions'

    const type = String(notification?.type || '').toUpperCase()
    const amount = extractAmountFromText(notification?.content || notification?.title || '')

    let matched = null
    if (amount) {
      matched = items.find(
        (b) => Number(b.currentPrice) === amount || Number(b.finalPrice) === amount
      )
    }
    if (!matched && type === 'OUTBID') {
      matched =
        (amount && items.find((b) => b.status === 'OUTBID' && Number(b.currentPrice) >= amount)) ||
        items.find((b) => b.status === 'OUTBID')
    }
    if (!matched && type === 'AUCTION_WON') {
      matched = items.find((b) => b.status === 'WON')
    }
    if (!matched) {
      matched = items.find((b) => b.auctionSlug || b.auctionId)
    }

    const ref = matched?.auctionSlug || matched?.auctionId
    return ref ? `/auctions/${ref}` : '/auctions'
  } catch {
    return '/auctions'
  }
}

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

function getNotificationTag(notif) {
  const type = String(notif?.type || '').toUpperCase()
  const category = String(notif?.category || '').toUpperCase()
  const scope = String(notif?.scope || '').toUpperCase()

  if (category === 'AUCTIONS' || type.includes('AUCTION') || type === 'OUTBID' || type.includes('BID')) {
    return {
      label: 'Đấu giá',
      cls: 'bg-orange-50 text-orange-700 border-orange-200',
    }
  }
  if (category === 'ORDERS' || type.includes('ORDER') || type.includes('SHIPMENT')) {
    return {
      label: scope === 'SELLER' ? 'Đơn bán' : 'Đơn hàng',
      cls: 'bg-blue-50 text-blue-700 border-blue-200',
    }
  }
  if (category === 'ESCROW' || type.includes('WALLET') || type.includes('DEPOSIT') || type.includes('TOPUP')) {
    return {
      label: 'Ví & Ký quỹ',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    }
  }
  if (category === 'SUPPORT' || type.includes('DISPUTE') || type.includes('TICKET')) {
    return {
      label: 'Hỗ trợ',
      cls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    }
  }
  if (scope === 'SELLER') {
    return {
      label: 'Kênh Bán',
      cls: 'bg-amber-50 text-amber-700 border-amber-200',
    }
  }
  if (scope === 'ADMIN') {
    return {
      label: 'Quản trị',
      cls: 'bg-rose-50 text-rose-700 border-rose-200',
    }
  }
  if (scope === 'SYSTEM' || category === 'SYSTEM') {
    return {
      label: 'Tài khoản',
      cls: 'bg-purple-50 text-purple-700 border-purple-200',
    }
  }
  return {
    label: 'Thông báo',
    cls: 'bg-slate-100 text-slate-700 border-slate-200',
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

  const handleItemClick = async (notification) => {
    if (!notification.isRead) {
      markAsRead(notification.id)
    }
    setIsOpen(false)

    let { targetUrl } = resolveNotificationNavigation(notification)
    if (targetUrl === '/auctions') {
      targetUrl = await resolveSpecificAuctionUrl(notification)
    }

    if (targetUrl) {
      if (window.nexusNavigate) {
        window.nexusNavigate(targetUrl)
      } else {
        window.location.assign(targetUrl)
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
          } sm:mt-2 sm:w-[420px] bg-white rounded-2xl shadow-2xl border border-slate-200 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150`}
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
                const tag = getNotificationTag(notif)
                const { targetLabel } = resolveNotificationNavigation(notif)
                return (
                  <div
                    key={notif.id}
                    onClick={() => handleItemClick(notif)}
                    className={`group p-3.5 flex items-start gap-3 transition-colors cursor-pointer hover:bg-slate-50 ${
                      !notif.isRead ? 'bg-orange-50/40' : 'bg-white'
                    }`}
                  >
                    <div className="flex-1 min-w-0 space-y-1">
                      {/* Row 1: Category Pill + Timestamp */}
                      <div className="flex items-center justify-between gap-2">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border shrink-0 leading-none ${tag.cls}`}>
                          {tag.label}
                        </span>
                        <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                          {formatRelativeTime(notif.createdAt)}
                        </span>
                      </div>

                      {/* Row 2: Full Title (no single-line truncation cut-off) */}
                      <h4
                        className={`text-[13px] leading-snug line-clamp-2 ${
                          !notif.isRead
                            ? 'font-bold text-slate-900'
                            : 'font-semibold text-slate-700'
                        }`}
                      >
                        {notif.title}
                      </h4>

                      {/* Row 3: Clear Description */}
                      {notif.content && (
                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                          {notif.content}
                        </p>
                      )}

                      {/* Row 4: Navigation hint (no underline) */}
                      {targetLabel && (
                        <span className="inline-block text-[11px] font-semibold text-primary pt-0.5 no-underline">
                          {targetLabel}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col items-center gap-2 shrink-0 pt-0.5">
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
