import { useState, useEffect, useRef } from 'react'
import Icon from '../common/Icon'
import {
  SELLER_PROFILE,
  NAVIGATION_TABS_DATA,
} from '../../api/seller/dashboard.mock'
import { navigate } from '../../utils/navigation'

function getTabIconName(iconType) {
  switch (iconType) {
    case 'dashboard':
      return 'dashboard'
    case 'products':
      return 'inventory_2'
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

function SellerHeader({ activeTab = 'dashboard', onTabChange }) {
  const [currentTab, setCurrentTab] = useState(activeTab)
  const [searchQuery, setSearchQuery] = useState('')
  const [gliderStyle, setGliderStyle] = useState({ left: 0, width: 0, opacity: 0 })
  const tabsRef = useRef({})
  const navRef = useRef(null)

  // Sync currentTab with activeTab prop when parent changes it
  const resolvedTab = activeTab && activeTab !== currentTab ? activeTab : currentTab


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
      } else if (tabId === 'orders') {
        navigate('/seller/orders')
      }
    }
  }

  return (
    <header className="sticky top-0 z-50 bg-[#FAF9F5] border-b border-[#E5E2DA] shadow-sm backdrop-blur-md bg-opacity-95">
      <div className="max-w-[1536px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Main Upper Nav Bar */}
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Brand Logo & Badge */}
          <div className="flex items-center gap-6">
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

            {/* Merchant Account Profile Pill */}
            <button
              className="flex items-center gap-3 p-1.5 pl-2 hover:bg-white rounded-lg border border-transparent hover:border-[#E5E2DA] transition group cursor-pointer"
              type="button"
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#E46E2E] to-amber-500 text-white flex items-center justify-center font-semibold text-xs shadow-sm">
                {SELLER_PROFILE.avatarInitials}
              </div>
              <div className="text-left hidden md:block">
                <div className="text-xs font-semibold text-[#222222] leading-tight">
                  {SELLER_PROFILE.name}
                </div>
                <div className="text-[11px] text-[#737373] leading-tight">
                  {SELLER_PROFILE.storeName}
                </div>
              </div>
              <Icon
                name="expand_more"
                className="size-4 text-[#737373] group-hover:text-[#222222] transition ml-0.5"
              />
            </button>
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

            {NAVIGATION_TABS_DATA.map((item) => {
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
  )
}

export default SellerHeader
