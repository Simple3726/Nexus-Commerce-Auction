import { useState, useEffect, useRef } from 'react'
import { getAuthUser } from '../../utils/auth'
import { authApi, clearAuthCookies } from '../../api/auth'

const ADMIN_NAV_LINKS = [
  { label: 'Dashboard', path: '/admin', id: 'dashboard', icon: 'dashboard' },
  { label: 'Users', path: '/admin/users', id: 'users', icon: 'group' },
  { label: 'Roles', path: '/admin/roles', id: 'roles', icon: 'admin_panel_settings' },
  { label: 'Products', path: '/admin/products', id: 'products', icon: 'inventory_2' },
  { label: 'Categories', path: '/admin/categories', id: 'categories', icon: 'category' },
  { label: 'Auctions', path: '/admin/auctions', id: 'auctions', icon: 'gavel' },
  { label: 'Promotions', path: '/admin/promotions', id: 'promotions', icon: 'confirmation_number' },
  { label: 'Disputes', path: '/admin/disputes', id: 'disputes', icon: 'policy' },
  { label: 'Event Logs', path: '/admin/event-logs', id: 'event-logs', icon: 'list_alt' },
  { label: 'Audit Logs', path: '/admin/audit-logs', id: 'audit-logs', icon: 'security' },
  { label: 'Tickets', path: '/admin/tickets', id: 'tickets', icon: 'support_agent' },
]

export default function AdminHeader({ activeNav = 'users' }) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isAdminMenuOpen, setIsAdminMenuOpen] = useState(false)
  const [currentUser, setCurrentUser] = useState(() => getAuthUser())
  const menuRef = useRef(null)

  useEffect(() => {
    const handleAuth = () => setCurrentUser(getAuthUser())
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsAdminMenuOpen(false)
      }
    }
    window.addEventListener('nexus_auth_changed', handleAuth)
    window.addEventListener('nexus_user_updated', handleAuth)
    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      window.removeEventListener('nexus_auth_changed', handleAuth)
      window.removeEventListener('nexus_user_updated', handleAuth)
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  const handleNavClick = (e, path) => {
    if (window.nexusNavigate && path.startsWith('/')) {
      e.preventDefault()
      window.nexusNavigate(path)
      setIsMobileMenuOpen(false)
      setIsAdminMenuOpen(false)
    }
  }

  const handleLogout = async () => {
    try {
      await authApi.logout()
    } catch {
      clearAuthCookies()
    } finally {
      setCurrentUser(null)
      window.dispatchEvent(new CustomEvent('nexus_auth_changed', { detail: null }))
      window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: null }))
      if (window.nexusNavigate) {
        window.nexusNavigate('/login')
      } else {
        window.location.assign('/login')
      }
    }
  }

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 bg-[#ffffff] border-b border-[#efeeea] shadow-xs">
        <div className="h-16 w-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          {/* Left: Brand Identity & Mobile Menu Toggle */}
          <div className="flex items-center gap-3 shrink-0">
            {/* Mobile / Tablet Hamburger Toggle */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="xl:hidden p-2 -ml-1 text-[#574239] hover:text-[#1b1c1a] hover:bg-[#FAF9F5] rounded-lg transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[22px]">
                {isMobileMenuOpen ? 'close' : 'menu'}
              </span>
            </button>

            <a
              href="/admin"
              onClick={(e) => handleNavClick(e, '/admin')}
              className="flex items-center gap-2.5 focus:outline-none group"
            >
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#000000] flex items-center justify-center text-white shadow-sm transition-transform group-hover:scale-105 shrink-0">
                <span className="material-symbols-outlined text-[18px] sm:text-[20px]">
                  shield
                </span>
              </div>
              <span className="text-[17px] sm:text-[19px] font-bold tracking-tight text-[#1b1c1a] whitespace-nowrap">
                NEXUS ADMIN
              </span>
            </a>
          </div>

          {/* Center: Desktop Navigation Bar */}
          <nav
            className="hidden xl:flex items-center h-full gap-5 overflow-x-auto"
            aria-label="Admin Navigation"
          >
            {ADMIN_NAV_LINKS.map((link) => {
              const isActive = link.id === activeNav
              return (
                <a
                  key={link.id}
                  href={link.path}
                  onClick={(e) => handleNavClick(e, link.path)}
                  className={`inline-flex items-center h-full px-1 text-xs whitespace-nowrap transition-colors ${
                    isActive
                      ? 'text-[#E46E2E] border-b-2 border-[#E46E2E] font-semibold'
                      : 'text-[#574239] hover:text-[#1b1c1a] font-medium'
                  }`}
                >
                  {link.label}
                </a>
              )
            })}
          </nav>

          {/* Right: Operational Status, Alerts, Admin Profile */}
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            {/* System Pulse Status (hidden on very small mobile) */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-[#f4f4f0] border border-[#e3e2df]">
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
              <span className="text-xs font-medium text-[#1b1c1a]">
                All Systems Operational
              </span>
            </div>

            {/* Notifications Button */}
            <button
              aria-label="Notifications"
              className="relative p-1.5 text-[#574239] hover:text-[#1b1c1a] hover:bg-[#f4f4f0] rounded-full transition-colors cursor-pointer"
              type="button"
            >
              <span className="material-symbols-outlined text-[20px]">
                notifications
              </span>
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-rose-600"></span>
            </button>

            {/* Admin Identity Badge & Account Menu */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setIsAdminMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 sm:gap-2.5 pl-1.5 sm:pl-2 border-l border-[#dec0b4] cursor-pointer hover:opacity-85 transition-opacity"
                title="Admin Account Menu"
              >
                <div className="w-8 h-8 rounded-full bg-[#000000] flex items-center justify-center text-white shrink-0 shadow-xs">
                  <span className="material-symbols-outlined text-[18px]">person</span>
                </div>
                <div className="hidden lg:flex flex-col text-left">
                  <span className="text-xs font-semibold text-[#1b1c1a] leading-tight truncate max-w-[130px]">
                    {currentUser?.name || 'System Admin'}
                  </span>
                  <span className="text-[10px] text-purple-700 font-bold uppercase tracking-wider font-mono">
                    ADMIN
                  </span>
                </div>
                <span className="material-symbols-outlined text-[16px] text-slate-500 hidden lg:inline">
                  {isAdminMenuOpen ? 'expand_less' : 'expand_more'}
                </span>
              </button>

              {isAdminMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                  <div className="px-3.5 py-2.5 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-800 truncate">{currentUser?.name || 'System Admin'}</p>
                    <p className="text-[11px] text-slate-500 truncate font-mono mt-0.5">{currentUser?.email || 'admin@nexus.io'}</p>
                    <span className="inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-700 border border-purple-200 uppercase">
                      Administrator
                    </span>
                  </div>
                  <a
                    href="/marketplace"
                    onClick={(e) => handleNavClick(e, '/marketplace')}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px] text-slate-500">storefront</span>
                    <span>View Marketplace</span>
                  </a>
                  <a
                    href="/profile"
                    onClick={(e) => handleNavClick(e, '/profile')}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px] text-slate-500">account_circle</span>
                    <span>Admin Profile</span>
                  </a>
                  <div className="h-px bg-slate-100 my-1"></div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left font-medium"
                  >
                    <span className="material-symbols-outlined text-[16px] text-rose-500">logout</span>
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Swipeable Secondary Nav Ribbon for Tablet & Mobile (iPad / iPhone) */}
        <div className="xl:hidden flex items-center h-10 px-4 sm:px-6 bg-[#FAF9F5] border-t border-[#efeeea] overflow-x-auto no-scrollbar gap-4 text-xs">
          {ADMIN_NAV_LINKS.map((link) => {
            const isActive = link.id === activeNav
            return (
              <a
                key={link.id}
                href={link.path}
                onClick={(e) => handleNavClick(e, link.path)}
                className={`whitespace-nowrap px-1 py-1 font-medium transition-colors ${
                  isActive
                    ? 'text-[#E46E2E] border-b-2 border-[#E46E2E] font-semibold'
                    : 'text-[#574239] hover:text-[#1b1c1a]'
                }`}
              >
                {link.label}
              </a>
            )
          })}
        </div>

        {/* Mobile Slide-Down Navigation Menu */}
        {isMobileMenuOpen && (
          <div className="xl:hidden bg-white border-t border-[#efeeea] shadow-lg animate-in slide-in-from-top-2 duration-200">
            <div className="px-4 py-3 space-y-1">
              {/* System status pill for mobile */}
              <div className="md:hidden flex items-center gap-2 px-3 py-2 mb-2 rounded-lg bg-[#f4f4f0] border border-[#e3e2df] text-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
                <span className="font-medium text-[#1b1c1a]">
                  All Systems Operational
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1">
                {ADMIN_NAV_LINKS.map((link) => {
                  const isActive = link.id === activeNav
                  return (
                    <a
                      key={link.id}
                      href={link.path}
                      onClick={(e) => handleNavClick(e, link.path)}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-[#FAF9F5] text-[#E46E2E] font-bold border border-[#E5E5E0]'
                          : 'text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {link.icon}
                      </span>
                      <span>{link.label}</span>
                    </a>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </header>
    </>
  )
}
