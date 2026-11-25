import { useState, useEffect, useRef } from 'react'
import Icon from '../common/Icon'
import { navigate } from '../../utils/navigation'
import { setWorkspaceMode, ROLES } from '../../utils/auth'
import { getUserProfile, getStoredAuthUser, getValidAvatar } from '../../api/user'
import { authApi, clearAuthCookies } from '../../api/auth'
import { getAccessToken, clearApiCache } from '../../api/client'
import { NotificationBell } from '../notifications/NotificationBell'
import { useChat } from '../../context/ChatContext'
import { resetReduxStore } from '../../store'

const NAVIGATION_TABS = [
  { id: 'dashboard', label: 'Tổng quan', iconType: 'dashboard' },
  { id: 'products', label: 'Sản phẩm', iconType: 'products' },
  { id: 'inventory', label: 'Kho hàng', iconType: 'inventory' },
  { id: 'categories', label: 'Danh mục', iconType: 'categories' },
  { id: 'orders', label: 'Đơn hàng', iconType: 'orders' },
  { id: 'auctions', label: 'Đấu giá', iconType: 'auctions' },
  { id: 'promotions', label: 'Khuyến mãi', iconType: 'promotions' },
  { id: 'wallet', label: 'Ví doanh thu', iconType: 'wallet' },
]

function getTabIconName(iconType) {
  switch (iconType) {
    case 'dashboard':
      return 'dashboard'
    case 'products':
      return 'inventory_2'
    case 'categories':
    case 'category':
      return 'category'
    case 'inventory':
      return 'inventory'
    case 'orders':
      return 'receipt_long'
    case 'auctions':
    case 'gavel':
      return 'gavel'
    case 'promotions':
      return 'local_offer'
    case 'wallet':
      return 'account_balance_wallet'
    case 'reviews':
      return 'star'
    case 'analytics':
      return 'monitoring'
    case 'settings':
      return 'settings'
    default:
      return iconType
  }
}

const SELLER_TAB_ROUTES = {
  dashboard: '/seller',
  products: '/seller/products',
  categories: '/seller/categories',
  inventory: '/seller/inventory',
  orders: '/seller/orders',
  auctions: '/seller/auctions',
  promotions: '/seller/promotions',
  wallet: '/seller/wallet',
}

const SELLER_TAB_PREFETCHERS = {
  dashboard: () => import('../../pages/seller/SellerDashboardPage'),
  products: () => import('../../pages/seller/SellerProductsPage'),
  inventory: () => import('../../pages/seller/SellerInventoryPage'),
  categories: () => import('../../pages/seller/SellerCategoriesPage'),
  orders: () => import('../../pages/seller/SellerOrdersPage'),
  auctions: () => import('../../pages/seller/SellerAuctionsPage'),
  promotions: () => import('../../pages/seller/SellerPromotionManagementPage'),
  wallet: () => import('../../pages/seller/SellerWalletPage'),
}

const prefetchedSellerTabs = new Set()

function prefetchSellerTab(tabId) {
  if (import.meta.env?.MODE === 'test') return
  if (!tabId || prefetchedSellerTabs.has(tabId)) return
  const loader = SELLER_TAB_PREFETCHERS[tabId]
  if (!loader) return
  prefetchedSellerTabs.add(tabId)
  loader().catch(() => {
    prefetchedSellerTabs.delete(tabId)
  })
}

function SellerHeader({ activeTab = 'dashboard', onTabChange }) {
  const [currentTab, setCurrentTab] = useState(activeTab)
  const [searchQuery, setSearchQuery] = useState('')
  const [toastNotice, setToastNotice] = useState(null)
  const [gliderStyle, setGliderStyle] = useState({ left: 0, width: 0, opacity: 0 })
  const [syncedUser, setSyncedUser] = useState(null)
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const tabsRef = useRef({})
  const navRef = useRef(null)
  const dropdownRef = useRef(null)
  const hasFetchedProfileRef = useRef(false)
  const { openInbox, totalUnread: chatUnreadCount } = useChat()

  const currentUser = syncedUser || getStoredAuthUser()

  // Sync currentTab with activeTab prop when parent changes it
  const resolvedTab = activeTab && activeTab !== currentTab ? activeTab : currentTab

  useEffect(() => {
    const handleUserUpdate = (e) => {
      const detail = e?.detail
      if (detail) {
        setSyncedUser((prev) => ({
          ...prev,
          name: detail.alias || detail.name || prev?.name,
          fullName: detail.fullName || prev?.fullName,
          alias: detail.alias || prev?.alias,
          avatar: getValidAvatar(detail.avatar || prev?.avatar, detail.storeName || detail.alias || detail.name || prev?.name),
          email: detail.email || prev?.email,
          storeName: detail.storeName || prev?.storeName || 'Đối tác bán hàng',
        }))
      } else {
        setSyncedUser(getStoredAuthUser())
      }
    }

    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false)
      }
    }

    window.addEventListener('nexus_user_updated', handleUserUpdate)
    document.addEventListener('mousedown', handleClickOutside)

    const token = getAccessToken()
    if (token && !hasFetchedProfileRef.current) {
      hasFetchedProfileRef.current = true
      getUserProfile()
        .then((res) => {
          if (res?.success && res.data) {
            setSyncedUser((prev) => ({
              ...prev,
              name: res.data.alias || prev?.name,
              fullName: res.data.fullName || prev?.fullName,
              alias: res.data.alias || prev?.alias,
              email: res.data.email || prev?.email,
              avatar: getValidAvatar(res.data.avatar || prev?.avatar, res.data.storeName || res.data.alias || prev?.name),
              storeName: res.data.storeName || prev?.storeName || 'Đối tác bán hàng',
            }))
          }
        })
        .catch(() => {})
    }

    return () => {
      window.removeEventListener('nexus_user_updated', handleUserUpdate)
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  useEffect(() => {
    const updateGlider = () => {
      const activeEl = tabsRef.current[resolvedTab]
      if (activeEl) {
        setGliderStyle({
          left: activeEl.offsetLeft,
          width: activeEl.offsetWidth,
          opacity: 1,
        })
        if (typeof activeEl.scrollIntoView === 'function') {
          try {
            activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
          } catch {
            // ignore in environments without full scrollIntoView options
          }
        }
      }
    }
    updateGlider()
    window.addEventListener('resize', updateGlider)
    return () => {
      window.removeEventListener('resize', updateGlider)
    }
  }, [resolvedTab])

  // Prefetch sibling seller tab chunks during browser idle time so first tab switch is instant
  useEffect(() => {
    if (typeof window === 'undefined' || import.meta.env?.MODE === 'test') return undefined
    let cancelled = false
    const schedule = window.requestIdleCallback || ((cb) => window.setTimeout(cb, 800))
    const cancelSchedule = window.cancelIdleCallback || window.clearTimeout
    const handle = schedule(() => {
      if (cancelled) return
      NAVIGATION_TABS.forEach((tab, index) => {
        if (tab.id !== resolvedTab) {
          window.setTimeout(() => {
            if (!cancelled) prefetchSellerTab(tab.id)
          }, index * 120)
        }
      })
    })
    return () => {
      cancelled = true
      cancelSchedule(handle)
    }
  }, [resolvedTab])

  const handleTabClick = (tabId, e) => {
    e.preventDefault()
    setCurrentTab(tabId)
    if (onTabChange) {
      onTabChange(tabId)
    } else {
      if (tabId === 'dashboard') {
        navigate('/seller')
      } else if (tabId === 'products') {
        navigate('/seller/products')
      }
    }
    const targetRoute = SELLER_TAB_ROUTES[tabId]
    if (targetRoute) {
      navigate(targetRoute)
    } else {
      const tabLabel = tabId.charAt(0).toUpperCase() + tabId.slice(1)
      setToastNotice(`Tính năng ${tabLabel} sẽ sớm ra mắt trong bản cập nhật tiếp theo!`)
      setTimeout(() => setToastNotice(null), 3000)
    }
  }

const handleLogout = async () => {
    setIsDropdownOpen(false)
    try {
      await authApi.logout()
    } catch {
      clearAuthCookies()
    }
    clearApiCache()
    resetReduxStore()
    setSyncedUser(null)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: null }))
      window.dispatchEvent(new CustomEvent('nexus_auth_changed', { detail: null }))
    }
    navigate('/login')
  }

  return (
    <>
      {toastNotice && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#1b1c1a] text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 text-xs font-medium border border-gray-700 animate-in fade-in duration-150">
          <Icon name="info" className="size-4 text-[#E46E2E]" />
          <span>{toastNotice}</span>
        </div>
      )}
      <header className="sticky top-0 z-50 bg-[#FAF9F5] border-b border-[#E5E2DA] shadow-sm backdrop-blur-md bg-opacity-95">
      <div className="max-w-[1536px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Main Upper Nav Bar */}
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Brand Logo & Mobile Drawer Toggle */}
          <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              aria-label={isMobileMenuOpen ? 'Đóng menu người bán' : 'Mở menu người bán'}
              aria-expanded={isMobileMenuOpen}
              className="lg:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] -ml-2 rounded-lg text-[#434343] hover:text-[#222222] hover:bg-white transition-colors cursor-pointer"
            >
              <Icon name={isMobileMenuOpen ? 'close' : 'menu'} className="size-6" />
            </button>


            <a
              aria-label="Trang chủ Kênh Người Bán NEXUS"
              className="flex items-center gap-2 group cursor-pointer focus:outline-none"
              href="/seller"
              onClick={(e) => {
                e.preventDefault()
                navigate('/seller')
              }}
            >
              <span className="w-8 h-8 rounded-lg bg-[#E46E2E] flex items-center justify-center text-white font-black text-lg tracking-wider shadow-sm">
                N
              </span>
              <div className="flex flex-col">
                <span className="text-lg font-bold tracking-tight text-[#222222] flex items-center leading-none">
                  NEXUS
                  <span className="ml-1.5 px-1.5 py-0.5 text-[10px] uppercase font-semibold bg-[#E46E2E] text-white rounded">
                    Người bán
                  </span>
                </span>
                <span className="text-[10px] text-[#737373] font-medium uppercase tracking-wider mt-0.5">
                  Trung tâm Đối tác
                </span>
              </div>
            </a>
          </div>

          {/* Global Search Bar with Hotkey */}
          <div className="hidden lg:flex flex-1 max-w-md mx-4">
            <div className="relative w-full">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#737373]">
                <Icon name="search" className="size-4 text-[#737373]" />
              </div>
              <input
                className="w-full pl-9 pr-12 py-1.5 text-xs bg-white border border-[#E5E2DA] rounded-lg text-[#222222] placeholder-[#737373] focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition-all"
                placeholder="Tìm sản phẩm, đơn hàng, phiên đấu giá..."
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <div className="absolute inset-y-0 right-0 pr-2.5 flex items-center pointer-events-none">
                <kbd className="border border-[#E5E2DA] bg-[#FAF9F5] text-[#737373] px-1.5 py-0.5 text-[10px] font-mono rounded">
                  ⌘K
                </kbd>
              </div>
            </div>
          </div>

          {/* Right Utilities & Profile Controls */}
          <div className="flex items-center gap-3">
            {/* Notification Bell */}
            <NotificationBell />

            {/* Chat / Messages */}
            <button
              className="relative p-2 text-[#434343] hover:text-[#222222] hover:bg-white rounded-lg border border-transparent hover:border-[#E5E2DA] transition cursor-pointer"
              title="Hỗ trợ & Tin nhắn"
              type="button"
              onClick={() => openInbox({ role: 'SELLER' })}
            >
              <Icon name="chat" className="size-5" />
              {chatUnreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-[#d0011b] text-white text-[10px] font-bold rounded-full flex items-center justify-center ring-2 ring-[#FAF9F5]">
                  {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                </span>
              )}
            </button>

            <div className="h-6 w-[1px] bg-[#E5E2DA] mx-1"></div>

            {/* Merchant Account Profile / Sign In */}
            {currentUser ? (
              <div className="relative" ref={dropdownRef}>
                <button
                  className="flex items-center gap-3 p-1.5 pl-2 hover:bg-white rounded-lg border border-transparent hover:border-[#E5E2DA] transition group cursor-pointer"
                  type="button"
                  onClick={() => setIsDropdownOpen((prev) => !prev)}
                  title="Tài khoản người bán"
                >
                  <img
                    src={getValidAvatar(currentUser?.avatar, currentUser?.storeName || currentUser?.alias || currentUser?.name)}
                    alt={currentUser?.storeName || currentUser?.alias || currentUser?.name}
                    className="w-8 h-8 rounded-full object-cover ring-1 ring-[#E5E2DA]"
                    loading="lazy"
                    decoding="async"
                  />
                  <div className="text-left hidden md:block">
                    <div className="text-xs font-semibold text-[#222222] leading-tight flex items-center gap-1.5">
                      <span>{currentUser.storeName || currentUser.alias || currentUser.name || 'Gian hàng'}</span>
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                        Kênh Người Bán
                      </span>
                    </div>
                    <div className="text-[11px] text-[#737373] leading-tight truncate max-w-[150px]">
                      {currentUser.alias || currentUser.name || 'Đối tác bán hàng'}
                    </div>
                  </div>
                  <Icon
                    name="expand_more"
                    className={`size-4 text-[#737373] group-hover:text-[#222222] transition-transform duration-150 ml-0.5 ${
                      isDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {/* Dropdown Menu */}
                {isDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-64 min-w-[250px] bg-white border border-[#E5E2DA] rounded-xl shadow-lg py-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                    <div className="px-3.5 py-2 border-b border-[#F0ECE1]">
                      <p className="text-xs font-semibold text-[#222222] truncate">
                        {currentUser.storeName || currentUser.alias || currentUser.name}
                      </p>
                      <p className="text-[11px] text-[#737373] truncate">
                        {currentUser.email && currentUser.email !== 'seller@nexus.io'
                          ? currentUser.email
                          : (syncedUser?.email && syncedUser.email !== 'seller@nexus.io'
                              ? syncedUser.email
                              : (currentUser.email || ''))}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false)
                        navigate('/profile')
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] transition-colors cursor-pointer text-left whitespace-nowrap"
                    >
                      <Icon name="person" className="size-4 text-[#737373]" />
                      <span>Hồ sơ của tôi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false)
                        navigate('/seller/wallet')
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] transition-colors cursor-pointer text-left whitespace-nowrap"
                    >
                      <Icon name="account_balance_wallet" className="size-4 text-[#737373]" />
                      <span>Ví doanh thu</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false)
                        setWorkspaceMode(ROLES.BUYER)
                        navigate('/products')
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#E46E2E] font-semibold hover:bg-[#FFF8F5] transition-colors cursor-pointer text-left whitespace-nowrap"
                    >
                      <Icon name="shopping_bag" className="size-4 text-[#E46E2E]" />
                      <span>Chuyển sang Kênh Mua Sắm</span>
                    </button>
                    <div className="h-px bg-[#F0ECE1] my-1"></div>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left font-medium whitespace-nowrap"
                    >
                      <Icon name="logout" className="size-4 text-rose-500" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#E46E2E] hover:bg-[#CE5E20] rounded-lg shadow-sm transition-all cursor-pointer"
              >
                <Icon name="login" className="size-4" />
                <span>Đăng nhập</span>
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs Bar with Sliding Glider Animation (Desktop / Tablet) */}
        <div className="hidden lg:flex py-2.5 border-t border-[#E5E2DA] justify-center items-center overflow-x-auto scrollbar-none w-full">
          <nav
            ref={navRef}
            aria-label="Điều hướng Kênh Người Bán"
            className="relative inline-flex items-center p-1 bg-[#F4F1EA] border border-[#DDD8CE] rounded-full shadow-[inset_0_1px_3px_rgba(0,0,0,0.06)] select-none mx-auto shrink-0 w-max max-w-full"
          >
            {/* Sliding Glider Element with GPU-accelerated translate */}
            <span
              className="absolute top-1 bottom-1 left-0 bg-white border border-[#FDBA74] rounded-full transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.2,0,0,1)] pointer-events-none shadow-[0_4px_14px_-1px_rgba(228,110,46,0.3),0_2px_6px_-1px_rgba(0,0,0,0.06)]"
              style={{
                transform: `translateX(${gliderStyle.left}px)`,
                width: `${gliderStyle.width}px`,
                opacity: gliderStyle.opacity,
                zIndex: 1,
              }}
            />

            {NAVIGATION_TABS.map((item) => {
              const isActive = resolvedTab === item.id
              return (
                <button
                  key={item.id}
                  ref={(el) => (tabsRef.current[item.id] = el)}
                  onClick={(e) => handleTabClick(item.id, e)}
                  onMouseEnter={() => prefetchSellerTab(item.id)}
                  onFocus={() => prefetchSellerTab(item.id)}
                  type="button"
                  className={`relative flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors duration-150 whitespace-nowrap cursor-pointer select-none shrink-0 ${
                    isActive
                      ? 'text-[#E46E2E]'
                      : 'text-[#5A5A5A] hover:text-[#1A1A1A] hover:bg-white/40'
                  }`}
                  style={{ zIndex: 2 }}
                >
                  <Icon
                    name={getTabIconName(item.iconType)}
                    className={`size-4 transition-colors duration-150 ${
                      isActive ? 'text-[#E46E2E]' : 'text-[#737373]'
                    }`}
                  />
                  <span>{item.label}</span>
                  {item.badge && (
                    <span
                      className={`ml-1 px-1.5 py-0.5 text-[10px] font-bold rounded-full transition-colors duration-150 ${
                        isActive
                          ? 'bg-[#E46E2E] text-white shadow-[0_2px_6px_rgba(228,110,46,0.35)]'
                          : 'bg-[#E5E2DA] text-[#666666]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>
        </div>
      </div>

      {/* Mobile Navigation Drawer (< lg) */}
      {isMobileMenuOpen && (
        <div className="lg:hidden bg-white border-t border-[#E5E2DA] shadow-lg max-h-[calc(100vh-64px)] overflow-y-auto">
          <nav aria-label="Menu Kênh Người Bán trên di động" className="px-4 py-3 space-y-1">
            {NAVIGATION_TABS.map((item) => {
              const isActive = resolvedTab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={(e) => {
                    setIsMobileMenuOpen(false)
                    handleTabClick(item.id, e)
                  }}
                  className={`w-full flex items-center justify-between px-3.5 min-h-[44px] rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#FFF5EE] text-[#E46E2E] font-semibold'
                      : 'text-[#434343] hover:bg-[#FAF9F5]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon
                      name={getTabIconName(item.iconType)}
                      className={`size-5 ${isActive ? 'text-[#E46E2E]' : 'text-[#737373]'}`}
                    />
                    <span>{item.label}</span>
                  </span>
                  {item.badge ? (
                    <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-[#E46E2E] text-white">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              )
            })}
            <div className="pt-2 mt-2 border-t border-[#E5E2DA]">
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false)
                  setWorkspaceMode(ROLES.BUYER)
                  navigate('/')
                }}
                className="w-full flex items-center gap-3 px-3.5 min-h-[44px] rounded-xl text-sm font-semibold text-[#E46E2E] hover:bg-[#FFF5EE] transition-colors cursor-pointer"
              >
                <Icon name="shopping_bag" className="size-5" />
                <span>Chuyển sang Kênh Mua Sắm</span>
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
    </>
  )
}

export default SellerHeader

