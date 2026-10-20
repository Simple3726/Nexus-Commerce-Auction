import { useState } from 'react'

const ADMIN_NAV_LINKS = [
  { label: 'Dashboard', path: '/admin', id: 'dashboard', icon: 'dashboard' },
  { label: 'Users', path: '/admin/users', id: 'users', icon: 'group' },
  { label: 'Roles', path: '/admin/roles', id: 'roles', icon: 'admin_panel_settings' },
  { label: 'Products', path: '/admin/products', id: 'products', icon: 'inventory_2' },
  { label: 'Categories', path: '/admin/categories', id: 'categories', icon: 'category' },
  { label: 'Orders', path: '/admin/orders', id: 'orders', icon: 'receipt_long' },
  { label: 'Auctions', path: '/admin/auctions', id: 'auctions', icon: 'gavel' },
  { label: 'Promotions', path: '/admin/promotions', id: 'promotions', icon: 'confirmation_number' },
  { label: 'Disputes', path: '/admin/disputes', id: 'disputes', icon: 'policy' },
  { label: 'Event Logs', path: '/admin/event-logs', id: 'event-logs', icon: 'list_alt' },
  { label: 'Audit Logs', path: '/admin/audit-logs', id: 'audit-logs', icon: 'security' },
  { label: 'Tickets', path: '/admin/tickets', id: 'tickets', icon: 'support_agent' },
]

export default function AdminHeader({ activeNav = 'users' }) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  const handleNavClick = (e, path) => {
    if (window.nexusNavigate && path.startsWith('/')) {
      e.preventDefault()
      window.nexusNavigate(path)
      setIsMobileMenuOpen(false)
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

            {/* Admin Identity Badge */}
            <div className="flex items-center gap-2 sm:gap-2.5 pl-1.5 sm:pl-2 border-l border-[#dec0b4]">
              <div className="w-8 h-8 rounded-full bg-[#000000] flex items-center justify-center text-white shrink-0">
                <span className="material-symbols-outlined text-[18px]">person</span>
              </div>
              <div className="hidden lg:flex flex-col text-left">
                <span className="text-xs font-semibold text-[#1b1c1a] leading-tight">
                  System Admin
                </span>
                <span className="text-[10px] text-[#574239] leading-tight font-mono">
                  Superuser
                </span>
              </div>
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
