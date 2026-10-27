import { useState, useEffect, useRef } from 'react'
import Icon from '../common/Icon'
import { navigate } from '../../utils/navigation'
import { DEFAULT_USER_AVATAR, getUserProfile, getStoredAuthUser } from '../../api/user'
import { clearAuthCookies } from '../../api/auth'

const NAVIGATION_TABS = [
  { id: 'dashboard', label: 'Dashboard', iconType: 'dashboard' },
  { id: 'products', label: 'Products', iconType: 'products' },
  { id: 'inventory', label: 'Inventory', iconType: 'inventory' },
  { id: 'categories', label: 'Categories', iconType: 'categories' },
  { id: 'orders', label: 'Orders', iconType: 'orders' },
  { id: 'auctions', label: 'Auctions', iconType: 'auctions' },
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
}

function SellerHeader({ activeTab = 'dashboard', onTabChange }) {
  const [currentTab, setCurrentTab] = useState(activeTab)
  const [searchQuery, setSearchQuery] = useState('')
  const [toastNotice, setToastNotice] = useState(null)
  const [gliderStyle, setGliderStyle] = useState({ left: 0, width: 0, opacity: 0 })
  const [syncedUser, setSyncedUser] = useState(null)
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const tabsRef = useRef({})
  const navRef = useRef(null)
  const dropdownRef = useRef(null)

  const currentUser = syncedUser || getStoredAuthUser()

  // Sync currentTab with activeTab prop when parent changes it
  const resolvedTab = activeTab && activeTab !== currentTab ? activeTab : currentTab

  useEffect(() => {
    const handleUserUpdate = (e) => {
      const detail = e?.detail
      if (detail) {
        setSyncedUser((prev) => ({
          ...prev,
          name: detail.name || prev?.name,
          avatar: detail.avatar || prev?.avatar || DEFAULT_USER_AVATAR,
          email: detail.email || prev?.email,
          storeName: prev?.storeName || 'Seller Partner',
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
    window.addEventListener('storage', handleUserUpdate)
    document.addEventListener('mousedown', handleClickOutside)

    if (typeof document !== 'undefined') {
      const match = document.cookie.match(new RegExp('(^| )access_token=([^;]+)'))
      const token = match ? decodeURIComponent(match[2]) : null
      if (token) {
        getUserProfile()
          .then((res) => {
            if (res?.success && res.data) {
              setSyncedUser((prev) => ({
                ...prev,
                name: res.data.fullName,
                email: res.data.email,
                avatar: res.data.avatar || DEFAULT_USER_AVATAR,
                storeName: 'Seller Partner',
              }))
            }
          })
          .catch(() => {})
      }
    }

    return () => {
      window.removeEventListener('nexus_user_updated', handleUserUpdate)
      window.removeEventListener('storage', handleUserUpdate)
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
      }
    }
    updateGlider()
    window.addEventListener('resize', updateGlider)
    return () => {
      window.removeEventListener('resize', updateGlider)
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
      setToastNotice(`${tabLabel} module is coming soon in the next update!`)
      setTimeout(() => setToastNotice(null), 3000)
    }
  }

  const handleGoBack = () => {
    if (typeof window !== 'undefined') {
      if (window.history.length > 1) {
        window.history.back()
      } else {
        navigate('/products')
      }
    }
  }

  const handleLogout = () => {
    setIsDropdownOpen(false)
    clearAuthCookies()
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('nexus_user')
      window.localStorage.removeItem('nexus_user_profile')
      window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: null }))
    }
    setSyncedUser(null)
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
          {/* Brand Logo & Back Button */}
          <div className="flex items-center gap-3 sm:gap-4">
            {/* Back button to return to previous page */}
            <button
              type="button"
              onClick={handleGoBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#434343] hover:text-[#222222] bg-white hover:bg-[#F2EFE9] border border-[#E5E2DA] hover:border-[#D1CDC3] rounded-lg transition-all cursor-pointer shadow-xs group"
              title="Back to Store"
              aria-label="Back to Store"
            >
              <Icon name="arrow_back" className="size-4 text-[#737373] group-hover:text-[#222222] transition-colors" />
              <span className="hidden sm:inline">Back to Store</span>
            </button>

            <div className="h-6 w-[1px] bg-[#E5E2DA] hidden sm:block"></div>

            <a
              aria-label="NEXUS Seller Portal Home"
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
                    Seller
                  </span>
                </span>
                <span className="text-[10px] text-[#737373] font-medium uppercase tracking-wider mt-0.5">
                  Partner Console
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
                placeholder="Search products, orders, auctions..."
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
            <button
              className="relative p-2 text-[#434343] hover:text-[#222222] hover:bg-white rounded-lg border border-transparent hover:border-[#E5E2DA] transition cursor-pointer"
              title="Notifications"
              type="button"
            >
              <Icon name="notifications" className="size-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#E46E2E] rounded-full ring-2 ring-[#FAF9F5]"></span>
            </button>

            {/* Chat / Messages */}
            <button
              className="relative p-2 text-[#434343] hover:text-[#222222] hover:bg-white rounded-lg border border-transparent hover:border-[#E5E2DA] transition cursor-pointer"
              title="Support & Messages"
              type="button"
            >
              <Icon name="chat" className="size-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-emerald-500 rounded-full ring-2 ring-[#FAF9F5]"></span>
            </button>

            <div className="h-6 w-[1px] bg-[#E5E2DA] mx-1"></div>

            {/* Merchant Account Profile / Sign In */}
            {currentUser ? (
              <div className="relative" ref={dropdownRef}>
                <button
                  className="flex items-center gap-3 p-1.5 pl-2 hover:bg-white rounded-lg border border-transparent hover:border-[#E5E2DA] transition group cursor-pointer"
                  type="button"
                  onClick={() => setIsDropdownOpen((prev) => !prev)}
                  title="Seller Account"
                >
                  <img
                    src={currentUser.avatar || DEFAULT_USER_AVATAR}
                    alt={currentUser.name}
                    className="w-8 h-8 rounded-full object-cover ring-1 ring-[#E5E2DA]"
                  />
                  <div className="text-left hidden md:block">
                    <div className="text-xs font-semibold text-[#222222] leading-tight">
                      {currentUser.name}
                    </div>
                    <div className="text-[11px] text-[#737373] leading-tight">
                      {currentUser.storeName || 'Seller Partner'}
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
                  <div className="absolute right-0 mt-2 w-48 bg-white border border-[#E5E2DA] rounded-xl shadow-lg py-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                    <div className="px-3.5 py-2 border-b border-[#F0ECE1]">
                      <p className="text-xs font-semibold text-[#222222] truncate">{currentUser.name}</p>
                      <p className="text-[11px] text-[#737373] truncate">{currentUser.email || 'seller@nexus.io'}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false)
                        navigate('/profile')
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] transition-colors cursor-pointer text-left"
                    >
                      <Icon name="person" className="size-4 text-[#737373]" />
                      <span>My Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false)
                        navigate('/products')
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] transition-colors cursor-pointer text-left"
                    >
                      <Icon name="storefront" className="size-4 text-[#737373]" />
                      <span>Marketplace</span>
                    </button>
                    <div className="h-px bg-[#F0ECE1] my-1"></div>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left font-medium"
                    >
                      <Icon name="logout" className="size-4 text-rose-500" />
                      <span>Sign Out</span>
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
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>

        {/* Navigation Tabs Bar with Sliding Glider Animation */}
        <div className="py-2.5 border-t border-[#E5E2DA] flex justify-center items-center overflow-x-auto scrollbar-none w-full">
          <nav
            ref={navRef}
            aria-label="Seller Portal Navigation"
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
    </header>
    </>
  )
}

export default SellerHeader

