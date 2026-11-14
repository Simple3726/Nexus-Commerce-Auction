import NotificationPreferencesModal from '../../components/notifications/NotificationPreferencesModal'
import { useState, useMemo, useCallback } from 'react'
import { CatalogHeader } from '../../components/layout/CatalogHeader'
import { CatalogFooter } from '../../components/layout/CatalogFooter'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import SellerHeader from '../../components/layout/SellerHeader'
import SellerFooter from '../../components/layout/SellerFooter'
import { useNotifications } from '../../context/NotificationContext'
import { getAuthUser, ROLES, isSellerWorkspace } from '../../utils/auth'

function formatRelativeTime(dateString) {
  if (!dateString) return ''
  const date = new Date(dateString)
  if (isNaN(date.getTime())) return ''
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
  return date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function getNotificationVisuals(type) {
  switch (type) {
    case 'OUTBID':
      return {
        icon: 'warning',
        label: 'Bị trả giá cao hơn',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
        iconBgClass: 'bg-amber-100 text-amber-700',
      }
    case 'AUCTION_WON':
      return {
        icon: 'emoji_events',
        label: 'Thắng đấu giá',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        iconBgClass: 'bg-emerald-100 text-emerald-700',
      }
    case 'AUCTION_CANCELLED':
      return {
        icon: 'cancel',
        label: 'Phiên đấu giá bị hủy',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        iconBgClass: 'bg-rose-100 text-rose-700',
      }
    case 'ORDER_PAID':
    case 'ORDER_CREATED':
      return {
        icon: 'receipt_long',
        label: 'Đơn hàng',
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
        iconBgClass: 'bg-blue-100 text-blue-700',
      }
    case 'ORDER_SHIPPED':
    case 'ORDER_DELIVERED':
      return {
        icon: 'local_shipping',
        label: 'Vận chuyển',
        badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
        iconBgClass: 'bg-cyan-100 text-cyan-700',
      }
    case 'ESCROW_LOCKED':
      return {
        icon: 'lock',
        label: 'Ký quỹ Escrow',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        iconBgClass: 'bg-indigo-100 text-indigo-700',
      }
    case 'ESCROW_RELEASED':
    case 'ESCROW_REFUND':
      return {
        icon: 'account_balance_wallet',
        label: 'Giải ngân Ký quỹ',
        badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
        iconBgClass: 'bg-teal-100 text-teal-700',
      }
    case 'KYC_VERIFIED':
      return {
        icon: 'verified_user',
        label: 'Xác thực KYC',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        iconBgClass: 'bg-emerald-100 text-emerald-700',
      }
    case 'REPUTATION_UPDATE':
      return {
        icon: 'star',
        label: 'Điểm uy tín',
        badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
        iconBgClass: 'bg-purple-100 text-purple-700',
      }
    case 'PASSWORD_CHANGED':
    case 'PASSWORD_RESET':
      return {
        icon: 'security',
        label: 'Bảo mật tài khoản',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
        iconBgClass: 'bg-slate-200 text-slate-700',
      }
    case 'PRODUCT_CREATED':
    case 'PRODUCT_UPDATED':
      return {
        icon: 'inventory_2',
        label: 'Cập nhật sản phẩm',
        badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
        iconBgClass: 'bg-orange-100 text-orange-700',
      }
    case 'PRODUCT_DELETED':
      return {
        icon: 'delete_forever',
        label: 'Xóa sản phẩm',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        iconBgClass: 'bg-rose-100 text-rose-700',
      }
    case 'VOUCHER_CREATED':
    case 'VOUCHER_UPDATED':
      return {
        icon: 'confirmation_number',
        label: 'Khuyến mãi & Voucher',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        iconBgClass: 'bg-emerald-100 text-emerald-700',
      }
    case 'VOUCHER_DELETED':
      return {
        icon: 'delete',
        label: 'Xóa Voucher',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        iconBgClass: 'bg-rose-100 text-rose-700',
      }
    case 'STORE_APPROVED':
    case 'STORE_SUBMITTED':
      return {
        icon: 'storefront',
        label: 'Hồ sơ Gian hàng',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        iconBgClass: 'bg-emerald-100 text-emerald-700',
      }
    case 'STORE_REJECTED':
      return {
        icon: 'storefront',
        label: 'Từ chối Gian hàng',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        iconBgClass: 'bg-rose-100 text-rose-700',
      }
    case 'CATEGORY_UPDATED':
      return {
        icon: 'category',
        label: 'Danh mục',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        iconBgClass: 'bg-indigo-100 text-indigo-700',
      }
    case 'CATEGORY_DELETED':
      return {
        icon: 'delete',
        label: 'Xóa Danh mục',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        iconBgClass: 'bg-rose-100 text-rose-700',
      }
    case 'PROFILE_UPDATED':
    case 'ADDRESS_UPDATED':
      return {
        icon: 'manage_accounts',
        label: 'Cập nhật Hồ sơ',
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
        iconBgClass: 'bg-blue-100 text-blue-700',
      }
    case 'ADDRESS_DELETED':
      return {
        icon: 'location_off',
        label: 'Xóa Địa chỉ',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
        iconBgClass: 'bg-rose-100 text-rose-700',
      }
    default:
      return {
        icon: 'notifications',
        label: 'Thông báo',
        badgeClass: 'bg-slate-50 text-slate-700 border-slate-200',
        iconBgClass: 'bg-slate-100 text-slate-700',
      }
  }
}

export function NotificationCenterPage() {
  const user = useMemo(() => getAuthUser(), [])
  const {
    notifications = [],
    unreadCount = 0,
    loading = false,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearAllRead,
    fetchNotifications,
  } = useNotifications()

  const [activeTab, setActiveTab] = useState('ALL') // 'ALL' | 'UNREAD' | 'AUCTIONS' | 'ORDERS' | 'ESCROW' | 'SYSTEM'
  const [searchKeyword, setSearchKeyword] = useState('')
  const [sortOrder, setSortOrder] = useState('NEWEST') // 'NEWEST' | 'OLDEST'
  const [isPrefsModalOpen, setIsPrefsModalOpen] = useState(false)
  const [actionFeedback, setActionFeedback] = useState(null)
  const [isProcessingAction, setIsProcessingAction] = useState(false)
  const [fetchError, setFetchError] = useState(null)

  const showFeedback = useCallback((msg) => {
    setActionFeedback(msg)
    setTimeout(() => setActionFeedback(null), 3000)
  }, [])

  // Handle CTA Navigation
  const handleNavigate = useCallback((url) => {
    if (!url) return
    if (window.nexusNavigate) {
      window.nexusNavigate(url)
    } else {
      window.location.assign(url)
    }
  }, [])

  // Handle Refresh
  const handleRefresh = useCallback(async () => {
    setFetchError(null)
    try {
      if (typeof fetchNotifications === 'function') {
        await fetchNotifications()
      }
      showFeedback('Đã đồng bộ thông báo mới nhất')
    } catch (err) {
      setFetchError(err?.message || 'Không thể đồng bộ thông báo từ máy chủ')
    }
  }, [fetchNotifications, showFeedback])

  // Bulk Read All Handler with Double-click Protection
  const handleMarkAllRead = useCallback(async () => {
    if (isProcessingAction || unreadCount === 0) return
    setIsProcessingAction(true)
    try {
      if (typeof markAllAsRead === 'function') {
        await markAllAsRead()
      }
      showFeedback('Đã đánh dấu tất cả thông báo là đã đọc')
    } catch (err) {
      showFeedback(err?.message || 'Thao tác không thành công')
    } finally {
      setIsProcessingAction(false)
    }
  }, [isProcessingAction, unreadCount, markAllAsRead, showFeedback])

  // Clear Read Handler with Double-click Protection
  const handleClearRead = useCallback(async () => {
    if (isProcessingAction) return
    const readCount = notifications.filter((n) => n?.isRead).length
    if (readCount === 0) {
      showFeedback('Không có thông báo đã đọc nào cần dọn dẹp')
      return
    }
    setIsProcessingAction(true)
    try {
      if (typeof clearAllRead === 'function') {
        await clearAllRead()
      }
      showFeedback(`Đã dọn dẹp ${readCount} thông báo đã đọc`)
    } catch (err) {
      showFeedback(err?.message || 'Thao tác không thành công')
    } finally {
      setIsProcessingAction(false)
    }
  }, [isProcessingAction, notifications, clearAllRead, showFeedback])

  // Tab counts
  const counts = useMemo(() => {
    const safeList = Array.isArray(notifications) ? notifications : []
    return {
      all: safeList.length,
      unread: safeList.filter((n) => !n?.isRead).length,
      seller: safeList.filter((n) => n?.scope === 'SELLER' || n?.category === 'PRODUCTS' || n?.category === 'STORE' || n?.category === 'PROMOTIONS').length,
      admin: safeList.filter((n) => n?.scope === 'ADMIN' || n?.category === 'ADMIN').length,
      auctions: safeList.filter((n) => n?.category === 'AUCTIONS' || n?.type?.includes('AUCTION') || n?.type === 'OUTBID').length,
      orders: safeList.filter((n) => n?.category === 'ORDERS' || n?.type?.includes('ORDER')).length,
      escrow: safeList.filter((n) => n?.category === 'ESCROW' || n?.type?.includes('ESCROW')).length,
      system: safeList.filter((n) => n?.category === 'SYSTEM' || n?.type === 'KYC_VERIFIED' || n?.type === 'REPUTATION_UPDATE' || n?.type?.includes('PASSWORD')).length,
    }
  }, [notifications])

  // Filtered & Sorted items
  const filteredNotifications = useMemo(() => {
    let result = Array.isArray(notifications) ? [...notifications] : []

    // Tab filter
    if (activeTab === 'UNREAD') {
      result = result.filter((n) => !n?.isRead)
    } else if (activeTab === 'SELLER') {
      result = result.filter((n) => n?.scope === 'SELLER' || n?.category === 'PRODUCTS' || n?.category === 'STORE' || n?.category === 'PROMOTIONS')
    } else if (activeTab === 'ADMIN') {
      result = result.filter((n) => n?.scope === 'ADMIN' || n?.category === 'ADMIN')
    } else if (activeTab === 'AUCTIONS') {
      result = result.filter((n) => n?.category === 'AUCTIONS' || n?.type?.includes('AUCTION') || n?.type === 'OUTBID')
    } else if (activeTab === 'ORDERS') {
      result = result.filter((n) => n?.category === 'ORDERS' || n?.type?.includes('ORDER'))
    } else if (activeTab === 'ESCROW') {
      result = result.filter((n) => n?.category === 'ESCROW' || n?.type?.includes('ESCROW'))
    } else if (activeTab === 'SYSTEM') {
      result = result.filter((n) => n?.category === 'SYSTEM' || n?.type === 'KYC_VERIFIED' || n?.type === 'REPUTATION_UPDATE' || n?.type?.includes('PASSWORD'))
    }

    // Keyword search
    if (searchKeyword.trim()) {
      const q = searchKeyword.toLowerCase()
      result = result.filter(
        (n) =>
          n?.title?.toLowerCase().includes(q) ||
          n?.content?.toLowerCase().includes(q) ||
          n?.targetUrl?.toLowerCase().includes(q)
      )
    }

    // Sorting
    result.sort((a, b) => {
      const timeA = new Date(a?.createdAt || 0).getTime()
      const timeB = new Date(b?.createdAt || 0).getTime()
      return sortOrder === 'NEWEST' ? timeB - timeA : timeA - timeB
    })

    return result
  }, [notifications, activeTab, searchKeyword, sortOrder])

  // Header and Footer rendering based on authenticated role
  const renderHeader = () => {
    if (user?.role === ROLES.ADMIN) {
      return <AdminHeader />
    }
    if (isSellerWorkspace(user)) {
      return <SellerHeader activeTab="" />
    }
    return <CatalogHeader cartCount={0} />
  }

  const renderFooter = () => {
    if (user?.role === ROLES.ADMIN) {
      return <AdminFooter />
    }
    if (isSellerWorkspace(user)) {
      return <SellerFooter />
    }
    return <CatalogFooter />
  }

  return (
    <div className="min-h-screen bg-[#FDFBF7] text-neutral-800 flex flex-col font-sans selection:bg-[#E46E2E]/20">
      {renderHeader()}

      {/* Floating Action Feedback */}
      {actionFeedback && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#1A1A1A] text-white text-xs px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2 animate-bounce">
          <span className="w-2 h-2 rounded-full bg-[#E46E2E]"></span>
          <span>{actionFeedback}</span>
        </div>
      )}

      <main className="flex-grow max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-neutral-500">
          <button
            type="button"
            onClick={() => handleNavigate('/')}
            className="hover:text-neutral-900 transition-colors cursor-pointer"
          >
            Trang chủ
          </button>
          <span>/</span>
          <span className="text-neutral-900 font-semibold">Trung tâm Thông báo</span>
        </nav>

        {/* Hero Section */}
        <div className="bg-white rounded-2xl border border-neutral-200/80 p-6 sm:p-8 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E46E2E]/10 text-[#E46E2E] text-xs font-semibold">
              <span className="material-symbols-outlined text-sm">notifications_active</span>
              <span>Nexus Live Notification Stream</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
              Trung tâm Thông báo
            </h1>
            <p className="text-sm text-neutral-500 max-w-xl leading-relaxed">
              Theo dõi biến động giá thầu đấu giá, tiến trình xử lý đơn hàng, giải ngân quỹ ký quỹ Escrow và các cảnh báo an toàn tài khoản.
            </p>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 md:gap-4 shrink-0">
            <div className="bg-[#FAF8F5] rounded-xl p-3 border border-neutral-200/60 text-center min-w-[90px]">
              <span className="block text-xl font-bold text-neutral-900">{counts.all}</span>
              <span className="text-[11px] font-medium text-neutral-500">Tổng số</span>
            </div>
            <div className="bg-[#FAF8F5] rounded-xl p-3 border border-neutral-200/60 text-center min-w-[90px]">
              <span className="block text-xl font-bold text-[#E46E2E]">{counts.unread}</span>
              <span className="text-[11px] font-medium text-neutral-500">Chưa đọc</span>
            </div>
            <div className="bg-[#FAF8F5] rounded-xl p-3 border border-neutral-200/60 text-center min-w-[90px]">
              <span className="block text-xl font-bold text-amber-700">{counts.seller}</span>
              <span className="text-[11px] font-medium text-neutral-500">Kênh Bán</span>
            </div>
            <div className="bg-[#FAF8F5] rounded-xl p-3 border border-neutral-200/60 text-center min-w-[90px]">
              <span className="block text-xl font-bold text-blue-700">{counts.auctions}</span>
              <span className="text-[11px] font-medium text-neutral-500">Đấu giá</span>
            </div>
            <div className="bg-[#FAF8F5] rounded-xl p-3 border border-neutral-200/60 text-center min-w-[90px]">
              <span className="block text-xl font-bold text-emerald-700">{counts.escrow}</span>
              <span className="text-[11px] font-medium text-neutral-500">Ký quỹ</span>
            </div>
          </div>
        </div>

        {/* Error Banner State */}
        {fetchError && (
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-xs text-rose-800 flex items-center justify-between gap-3 animate-in fade-in">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-rose-600 text-lg">error</span>
              <span>{fetchError}</span>
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              className="px-3 py-1.5 bg-rose-600 text-white rounded-lg font-semibold hover:bg-rose-700 transition-colors cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Filter Toolbar & Actions */}
        <div className="bg-white rounded-2xl border border-neutral-200/80 p-4 shadow-sm space-y-4">
          {/* Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 sm:pb-0 scrollbar-none border-b border-neutral-100">
            <button
              type="button"
              onClick={() => setActiveTab('ALL')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'ALL'
                  ? 'bg-neutral-900 text-white shadow-sm'
                  : 'text-neutral-600 hover:bg-neutral-100'
              }`}
            >
              Tất cả ({counts.all})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('UNREAD')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'UNREAD'
                  ? 'bg-[#E46E2E] text-white shadow-sm'
                  : 'text-neutral-600 hover:bg-neutral-100'
              }`}
            >
              <span>Chưa đọc</span>
              {counts.unread > 0 && (
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                  activeTab === 'UNREAD' ? 'bg-white text-[#E46E2E]' : 'bg-[#E46E2E] text-white'
                }`}>
                  {counts.unread}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('SELLER')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'SELLER'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-neutral-600 hover:bg-neutral-100'
              }`}
            >
              Cửa hàng & Bán hàng ({counts.seller})
            </button>
            {(counts.admin > 0 || user?.role === ROLES.ADMIN) && (
              <button
                type="button"
                onClick={() => setActiveTab('ADMIN')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  activeTab === 'ADMIN'
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'text-neutral-600 hover:bg-neutral-100'
                }`}
              >
                Quản trị ({counts.admin})
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('AUCTIONS')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'AUCTIONS'
                  ? 'bg-neutral-900 text-white shadow-sm'
                  : 'text-neutral-600 hover:bg-neutral-100'
              }`}
            >
              Đấu giá ({counts.auctions})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ORDERS')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'ORDERS'
                  ? 'bg-neutral-900 text-white shadow-sm'
                  : 'text-neutral-600 hover:bg-neutral-100'
              }`}
            >
              Đơn hàng ({counts.orders})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ESCROW')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'ESCROW'
                  ? 'bg-neutral-900 text-white shadow-sm'
                  : 'text-neutral-600 hover:bg-neutral-100'
              }`}
            >
              Ký quỹ Escrow ({counts.escrow})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('SYSTEM')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'SYSTEM'
                  ? 'bg-neutral-900 text-white shadow-sm'
                  : 'text-neutral-600 hover:bg-neutral-100'
              }`}
            >
              Hệ thống & Bảo mật ({counts.system})
            </button>
          </div>

          {/* Search, Sort and Bulk Operations */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-lg">
                search
              </span>
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="Tìm theo nội dung, mã phiên (#AUC), mã đơn (#NX)..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#FAF8F5] border border-neutral-200 rounded-xl focus:outline-none focus:border-neutral-900 focus:bg-white transition-all text-neutral-900 placeholder:text-neutral-400"
              />
              {searchKeyword && (
                <button
                  type="button"
                  onClick={() => setSearchKeyword('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 text-xs cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Sort & Bulk Action Buttons */}
            <div className="flex items-center gap-2 justify-end">
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
                aria-label="Sắp xếp thông báo"
                className="text-xs bg-[#FAF8F5] border border-neutral-200 rounded-xl px-3 py-2 text-neutral-700 focus:outline-none focus:border-neutral-900 cursor-pointer"
              >
                <option value="NEWEST">Mới nhất trước</option>
                <option value="OLDEST">Cũ nhất trước</option>
              </select>

              <button
                type="button"
                onClick={handleRefresh}
                className="p-2 rounded-xl text-neutral-600 hover:bg-neutral-100 transition-colors cursor-pointer"
                title="Làm mới danh sách"
                disabled={loading}
              >
                <span className={`material-symbols-outlined text-lg ${loading ? 'animate-spin' : ''}`}>
                  refresh
                </span>
              </button>

              <button
                type="button"
                onClick={() => setIsPrefsModalOpen(true)}
                className="p-2 rounded-xl text-neutral-600 hover:bg-neutral-100 transition-colors cursor-pointer"
                title="Cài đặt nhận thông báo"
              >
                <span className="material-symbols-outlined text-lg">tune</span>
              </button>

              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={isProcessingAction}
                  onClick={handleMarkAllRead}
                  className="px-3 py-2 rounded-xl text-xs font-semibold bg-neutral-100 hover:bg-neutral-200 text-neutral-800 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                  title="Đánh dấu tất cả là đã đọc"
                >
                  <span className="material-symbols-outlined text-sm">done_all</span>
                  <span className="hidden sm:inline">
                    {isProcessingAction ? 'Đang cập nhật...' : 'Đọc tất cả'}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={isProcessingAction}
                onClick={handleClearRead}
                className="px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                title="Xóa thông báo đã đọc"
              >
                <span className="material-symbols-outlined text-sm">cleaning_services</span>
                <span className="hidden sm:inline">Dọn thông báo đã đọc</span>
              </button>
            </div>
          </div>
        </div>

        {/* Notifications List with Loading & Empty States */}
        <div className="space-y-3">
          {loading && filteredNotifications.length === 0 ? (
            /* Skeleton Loading State */
            <div className="space-y-3 animate-pulse">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="bg-white rounded-2xl border border-neutral-200/60 p-4 sm:p-5 flex items-start gap-4 shadow-xs"
                >
                  <div className="w-11 h-11 rounded-2xl bg-neutral-200 shrink-0" />
                  <div className="flex-1 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="w-24 h-4 bg-neutral-200 rounded-md" />
                      <div className="w-16 h-3 bg-neutral-200 rounded-md" />
                    </div>
                    <div className="w-3/4 h-4 bg-neutral-200 rounded-md" />
                    <div className="w-full h-3 bg-neutral-200 rounded-md" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredNotifications.length === 0 ? (
            /* Empty State */
            <div className="bg-white rounded-2xl border border-neutral-200/80 p-12 text-center shadow-sm space-y-3">
              <div className="w-16 h-16 rounded-full bg-neutral-100 text-neutral-400 flex items-center justify-center mx-auto">
                <span className="material-symbols-outlined text-3xl">notifications_off</span>
              </div>
              <h3 className="text-base font-bold text-neutral-900">
                Không tìm thấy thông báo nào
              </h3>
              <p className="text-xs text-neutral-500 max-w-sm mx-auto leading-relaxed">
                {searchKeyword
                  ? `Không có kết quả phù hợp với từ khóa "${searchKeyword}". Hãy thử từ khóa khác.`
                  : activeTab === 'UNREAD'
                  ? 'Tuyệt vời! Bạn đã đọc hết toàn bộ thông báo quan trọng.'
                  : 'Hộp thư thông báo của bạn đang hoàn toàn trống trải. Các cập nhật giao dịch sẽ xuất hiện tại đây.'}
              </p>
              {searchKeyword && (
                <button
                  type="button"
                  onClick={() => setSearchKeyword('')}
                  className="text-xs font-semibold text-[#E46E2E] hover:underline cursor-pointer"
                >
                  Xóa bộ lọc tìm kiếm
                </button>
              )}
            </div>
          ) : (
            filteredNotifications.map((item, index) => {
              const visuals = getNotificationVisuals(item?.type)
              return (
                <div
                  key={item?.id || `notif-${index}`}
                  className={`group relative bg-white rounded-2xl border transition-all p-4 sm:p-5 flex items-start gap-4 shadow-sm hover:shadow-md ${
                    !item?.isRead
                      ? 'border-[#E46E2E]/40 bg-gradient-to-r from-orange-50/20 to-white'
                      : 'border-neutral-200/80 hover:border-neutral-300'
                  }`}
                >
                  {/* Category / Visual Icon */}
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${visuals.iconBgClass}`}
                  >
                    <span className="material-symbols-outlined text-xl">
                      {visuals.icon}
                    </span>
                  </div>

                  {/* Main Content Area */}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${visuals.badgeClass}`}
                        >
                          {visuals.label}
                        </span>
                        {item?.scope === 'SELLER' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            Kênh Bán hàng
                          </span>
                        )}
                        {item?.scope === 'ADMIN' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                            Quản trị sàn
                          </span>
                        )}
                        {item?.scope === 'BUYER' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                            Mua sắm
                          </span>
                        )}
                        {!item?.isRead && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E46E2E]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#E46E2E]"></span>
                            Mới
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-neutral-400">
                        {formatRelativeTime(item?.createdAt)}
                      </span>
                    </div>

                    <h4
                      className={`text-sm ${
                        !item?.isRead
                          ? 'font-bold text-neutral-900'
                          : 'font-semibold text-neutral-800'
                      }`}
                    >
                      {item?.title || 'Thông báo hệ thống'}
                    </h4>

                    <p className="text-xs text-neutral-600 leading-relaxed max-w-3xl">
                      {item?.content || ''}
                    </p>

                    {/* Bottom CTA Action Button */}
                    {item?.targetUrl && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (!item?.isRead && typeof markAsRead === 'function') {
                              markAsRead(item.id)
                            }
                            handleNavigate(item.targetUrl)
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#E46E2E] hover:text-[#d05c1e] transition-colors cursor-pointer group-hover:underline"
                        >
                          <span>{item?.targetLabel || 'Xem chi tiết →'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Right Actions: Mark Read / Delete */}
                  <div className="flex flex-col sm:flex-row items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof markAsRead === 'function') {
                          markAsRead(item.id)
                        }
                        showFeedback('Đã cập nhật trạng thái thông báo')
                      }}
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                        item?.isRead
                          ? 'text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100'
                          : 'text-[#E46E2E] hover:bg-orange-50'
                      }`}
                      title={item?.isRead ? 'Đã đọc' : 'Đánh dấu là đã đọc'}
                    >
                      <span className="material-symbols-outlined text-lg">
                        {item?.isRead ? 'check_circle' : 'mark_email_read'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (typeof deleteNotification === 'function') {
                          deleteNotification(item.id)
                        }
                        showFeedback('Đã xóa thông báo khỏi danh sách')
                      }}
                      className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Xóa thông báo"
                    >
                      <span className="material-symbols-outlined text-lg">delete</span>
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </main>

      <NotificationPreferencesModal
        isOpen={isPrefsModalOpen}
        onClose={() => setIsPrefsModalOpen(false)}
      />

      {renderFooter()}
    </div>
  )
}

export default NotificationCenterPage
