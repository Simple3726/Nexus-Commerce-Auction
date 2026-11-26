import { useState, useEffect, useRef, useCallback } from 'react'
import { getAuthUser } from '../../utils/auth'
import { authApi, clearAuthCookies } from '../../api/auth'
import { clearApiCache } from '../../api/client'
import { resetReduxStore } from '../../store'
import { NotificationBell } from '../notifications/NotificationBell'

const NAV_GROUPS = [
  {
    id: 'commerce',
    label: 'Thương Mại',
    title: 'Thương Mại & Bán Hàng',
    icon: 'storefront',
    primaryLink: '/admin/commerce',
    columns: [
      {
        title: 'Sản Phẩm & Kho Hàng',
        links: [
          { label: 'Tất Cả Sản Phẩm', path: '/admin/products', id: 'products', icon: 'inventory_2' },
          { label: 'Hàng Chờ Duyệt', path: '/admin/products?status=draft', id: 'products_draft', icon: 'pending_actions' },
          { label: 'Sản Phẩm Bán Thường', path: '/admin/products?type=fixed', id: 'products_fixed', icon: 'sell' },
        ],
        subSection: {
          title: 'Ngành Hàng',
          links: [
            { label: 'Cây Phân Cấp Danh Mục', path: '/admin/categories', id: 'categories', icon: 'account_tree' },
          ],
        },
      },
      {
        title: 'Đơn Hàng & Vận Chuyển',
        links: [
          { label: 'Quản Lý Đơn Hàng', path: '/admin/orders', id: 'orders', icon: 'receipt_long' },
          { label: 'Đơn Đang Giao Vận', path: '/admin/orders?status=shipping', id: 'orders_shipping', icon: 'local_shipping' },
          { label: 'Lịch Sử Giao Dịch', path: '/admin/transactions', id: 'transactions', icon: 'payments' },
        ],
        subSection: {
          title: 'Dòng Tiền Ký Quỹ',
          links: [
            { label: 'Ký Quỹ Đảm Bảo Escrow', path: '/admin/commerce', id: 'commerce', icon: 'shield_lock' },
          ],
        },
      },
      {
        title: 'Đấu Giá Trực Tiếp',
        links: [
          { label: 'Phiên Đấu Giá Live', path: '/admin/auctions', id: 'auctions', icon: 'gavel' },
          { label: 'Phòng Đấu Đang Mở', path: '/admin/auctions?status=live', id: 'auctions_live', icon: 'sensors' },
        ],
      },
      {
        title: 'Khuyến Mãi & Tiếp Thị',
        links: [
          { label: 'Voucher & Mã Giảm Giá', path: '/admin/promotions', id: 'promotions', icon: 'confirmation_number' },
          { label: 'Chiến Dịch Đang Chạy', path: '/admin/promotions?status=active', id: 'promotions_active', icon: 'campaign' },
        ],
      },
    ],
  },
  {
    id: 'users',
    label: 'Người Dùng & Quyền',
    title: 'Người Dùng & Phân Quyền',
    icon: 'group',
    primaryLink: '/admin/users',
    columns: [
      {
        title: 'Hồ Sơ Người Dùng',
        links: [
          { label: 'Danh Sách Người Dùng', path: '/admin/users', id: 'users', icon: 'group' },
          { label: 'Người Mua (Buyer)', path: '/admin/users?role=buyer', id: 'users_buyer', icon: 'person' },
          { label: 'Người Bán (Seller)', path: '/admin/users?role=seller', id: 'users_seller', icon: 'storefront' },
        ],
        subSection: {
          title: 'Định Danh & KYC',
          links: [
            { label: 'Hồ Sơ Chờ Duyệt KYC', path: '/admin/users?status=pending', id: 'users_pending', icon: 'badge' },
            { label: 'Duyệt Cửa Hàng (Store Approvals)', path: '/admin/store-approvals', id: 'store-approvals', icon: 'verified_user' },
          ],
        },
      },
      {
        title: 'Phân Quyền RBAC',
        links: [
          { label: 'Quản Lý Vai Trò & Quyền', path: '/admin/roles', id: 'roles', icon: 'admin_panel_settings' },
        ],
      },
      {
        title: 'Tranh Chấp & Khiếu Nại',
        links: [
          { label: 'Trọng Tài Tranh Chấp', path: '/admin/disputes', id: 'disputes', icon: 'policy' },
          { label: 'Khiếu Nại Chờ Xử Lý', path: '/admin/disputes?status=open', id: 'disputes_open', icon: 'report_problem' },
        ],
      },
      {
        title: 'Trạng Thái Tài Khoản',
        links: [
          { label: 'Tài Khoản Đang Hoạt Động', path: '/admin/users?status=active', id: 'users_active', icon: 'check_circle' },
          { label: 'Tài Khoản Bị Khóa', path: '/admin/users?status=suspended', id: 'users_suspended', icon: 'block' },
        ],
      },
    ],
  },
  {
    id: 'system',
    label: 'Hệ Thống & Kiểm Toán',
    title: 'Hệ Thống & Kiểm Toán',
    icon: 'security',
    primaryLink: '/admin/audit-logs',
    columns: [
      {
        title: 'Dịch Vụ CSKH & Hỗ Trợ',
        links: [
          { label: 'Phiếu Hỗ Trợ (Tickets)', path: '/admin/tickets', id: 'tickets', icon: 'support_agent' },
          { label: 'Phiếu Chờ Xử Lý', path: '/admin/tickets?status=open', id: 'tickets_open', icon: 'pending_actions' },
          { label: 'Tạo Phiếu Hỗ Trợ Mới', path: '/admin/tickets/create', id: 'tickets_create', icon: 'add_task' },
        ],
      },
      {
        title: 'Nhật Ký Sự Kiện Realtime',
        links: [
          { label: 'Dòng Sự Kiện Hệ Thống', path: '/admin/event-logs', id: 'event-logs', icon: 'dataset' },
          { label: 'Cảnh Báo Bất Thường', path: '/admin/event-logs?severity=WARN', id: 'event_warnings', icon: 'warning' },
        ],
      },
      {
        title: 'Kiểm Toán & Giám Sát',
        links: [
          { label: 'Nhật Ký Kiểm Toán Toàn Diện', path: '/admin/audit-logs', id: 'audit-logs', icon: 'fact_check' },
          { label: 'Kiểm Toán Bảo Mật & Xác Thực', path: '/admin/audit-logs?category=auth', id: 'audit_security', icon: 'shield_lock' },
        ],
      },
    ],
  },
]

const ADMIN_ACTIVE_LINK_KEY = 'nexus_admin_active_link'

function readStoredActiveLink() {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage?.getItem(ADMIN_ACTIVE_LINK_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function getCurrentFullUrl() {
  if (typeof window === 'undefined') return ''
  return `${window.location.pathname}${window.location.search}`
}

export default function AdminHeader({ activeNav = 'users' }) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isAdminMenuOpen, setIsAdminMenuOpen] = useState(false)
  const [openDropdown, setOpenDropdown] = useState(null)
  const [gliderStyle, setGliderStyle] = useState({ left: 0, width: 0, opacity: 0 })
  const [currentUser, setCurrentUser] = useState(() => getAuthUser())
  const [clickedLink, setClickedLink] = useState(() => readStoredActiveLink())
  const [currentFullUrl, setCurrentFullUrl] = useState(() => getCurrentFullUrl())

  const menuRef = useRef(null)
  const navContainerRef = useRef(null)
  const submenuRef = useRef(null)
  const tabsRef = useRef({})

  const closeAllMenus = useCallback(() => {
    setOpenDropdown(null)
    setIsAdminMenuOpen(false)
    setIsMobileMenuOpen(false)
  }, [])

  const activeTabId = (() => {
    if (openDropdown) return openDropdown
    if (activeNav === 'dashboard') return 'dashboard'
    const matchedGroup = NAV_GROUPS.find((group) =>
      group.columns.some(
        (col) =>
          col.links.some((l) => l.id === activeNav) ||
          col.subSection?.links.some((l) => l.id === activeNav)
      )
    )
    return matchedGroup ? matchedGroup.id : 'dashboard'
  })()

  useEffect(() => {
    const updateGlider = () => {
      const activeEl = tabsRef.current[activeTabId]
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
  }, [activeTabId])

  useEffect(() => {
    const handleAuth = () => setCurrentUser(getAuthUser())

    const handlePointerOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsAdminMenuOpen(false)
      }
      const inNav = navContainerRef.current && navContainerRef.current.contains(e.target)
      const inSubmenu =
        (submenuRef.current && submenuRef.current.contains(e.target)) ||
        Boolean(e.target?.closest?.('[data-admin-submenu]'))
      if (!inNav && !inSubmenu) {
        setOpenDropdown(null)
      }
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpenDropdown((prev) => {
          if (prev && tabsRef.current[prev]) {
            tabsRef.current[prev].focus()
          }
          return null
        })
        setIsAdminMenuOpen(false)
        setIsMobileMenuOpen(false)
      }
    }

    const handlePopState = () => {
      setCurrentFullUrl(getCurrentFullUrl())
      setClickedLink(readStoredActiveLink())
      closeAllMenus()
    }

    window.addEventListener('popstate', handlePopState)
    window.addEventListener('nexus_auth_changed', handleAuth)
    window.addEventListener('nexus_user_updated', handleAuth)
    document.addEventListener('mousedown', handlePointerOutside)
    document.addEventListener('touchstart', handlePointerOutside, { passive: true })
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('popstate', handlePopState)
      window.removeEventListener('nexus_auth_changed', handleAuth)
      window.removeEventListener('nexus_user_updated', handleAuth)
      document.removeEventListener('mousedown', handlePointerOutside)
      document.removeEventListener('touchstart', handlePointerOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [closeAllMenus])

  const isLinkActive = (link) => {
    if (clickedLink && clickedLink.path === currentFullUrl) {
      return link.id === clickedLink.id
    }
    const allLinks = NAV_GROUPS.flatMap((g) =>
      g.columns.flatMap((c) => [...c.links, ...(c.subSection ? c.subSection.links : [])])
    )
    const exactMatch = allLinks.find((l) => l.path === currentFullUrl)
    if (exactMatch) {
      return link.id === exactMatch.id
    }
    return link.id === activeNav
  }

  const handleNavClick = (e, path, linkId = null) => {
    // Always close dropdowns immediately on any menu item click
    closeAllMenus()

    if (linkId) {
      const next = { id: linkId, path }
      setClickedLink(next)
      try {
        window.sessionStorage?.setItem(ADMIN_ACTIVE_LINK_KEY, JSON.stringify(next))
      } catch {
        // ignore
      }
    }
    setCurrentFullUrl(path)
    if (window.nexusNavigate && path.startsWith('/')) {
      e.preventDefault()
      window.nexusNavigate(path)
    }
  }

  const handleLogout = async () => {
    closeAllMenus()
    try {
      await authApi.logout()
    } catch {
      clearAuthCookies()
    } finally {
      clearApiCache()
      resetReduxStore()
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
      <header
        className="sticky top-0 z-50 bg-[#FAF9F5]/95 border-b border-[#E5E2DA] shadow-xs backdrop-blur-md font-nimbus admin-system-nimbus"
        style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
      >
        <div className="max-w-[1536px] mx-auto px-4 sm:px-6 lg:px-8">
          {/* Row 1: Top Header Bar (Brand Identity & Right Controls) */}
          <div className="flex items-center justify-between h-16 gap-4">
            {/* Left: Brand Identity & Mobile Menu Toggle */}
            <div className="flex items-center gap-3 shrink-0">
              {/* Mobile / Tablet Hamburger Toggle */}
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen((prev) => !prev)}
                aria-label="Mở hoặc đóng menu điều hướng quản trị"
                aria-expanded={isMobileMenuOpen}
                aria-controls="admin-mobile-navigation"
                className="lg:hidden p-1.5 -ml-1 text-[#574239] hover:text-[#1b1c1a] hover:bg-white rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
                  {isMobileMenuOpen ? 'close' : 'menu'}
                </span>
              </button>

              <a
                href="/admin"
                onClick={(e) => handleNavClick(e, '/admin')}
                aria-label="Trang chủ Trung tâm Quản trị NEXUS"
                className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40 group cursor-pointer"
              >
                <span className="w-8 h-8 rounded-lg bg-[#18181B] flex items-center justify-center text-white shadow-xs transition-transform group-hover:scale-105 shrink-0">
                  <span aria-hidden="true" className="material-symbols-outlined text-[19px]">
                    shield
                  </span>
                </span>
                <div className="flex flex-col">
                  <span className="text-lg font-bold tracking-tight text-[#222222] flex items-center leading-none whitespace-nowrap">
                    NEXUS
                    <span className="ml-1.5 px-1.5 py-0.5 text-[10px] uppercase font-semibold bg-[#18181B] text-white rounded">
                      ADMIN
                    </span>
                  </span>
                  <span className="text-[10px] text-[#574239] font-medium uppercase tracking-wider mt-0.5 whitespace-nowrap">
                    Trung tâm Quản trị
                  </span>
                </div>
              </a>
            </div>

            {/* Center: Single-Row Pill Navigation Bar (Desktop) */}
            <div className="hidden lg:flex justify-center items-center flex-1 min-w-0 relative">
              <nav
                ref={navContainerRef}
                aria-label="Điều hướng Quản trị viên"
                className="relative inline-flex items-center p-1 bg-[#F4F1EA] border border-[#DDD8CE] rounded-full shadow-[inset_0_1px_3px_rgba(0,0,0,0.06)] select-none shrink-0 w-max max-w-full"
              >
                {/* Sliding Glider Element */}
                <span
                  aria-hidden="true"
                  className="absolute top-1 bottom-1 left-0 bg-white border border-[#FDBA74] rounded-full transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.2,0,0,1)] pointer-events-none shadow-[0_4px_14px_-1px_rgba(228,110,46,0.3),0_2px_6px_-1px_rgba(0,0,0,0.06)]"
                  style={{
                    transform: `translateX(${gliderStyle.left}px)`,
                    width: `${gliderStyle.width}px`,
                    opacity: gliderStyle.opacity,
                    zIndex: 1,
                  }}
                />

                {/* 1. Dashboard Direct Link */}
                <a
                  href="/admin"
                  ref={(el) => (tabsRef.current['dashboard'] = el)}
                  onClick={(e) => handleNavClick(e, '/admin')}
                  aria-current={activeTabId === 'dashboard' ? 'page' : undefined}
                  className={`relative flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors duration-150 whitespace-nowrap cursor-pointer select-none shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40 ${
                    activeTabId === 'dashboard'
                      ? 'text-[#E46E2E] font-semibold'
                      : 'text-[#434343] hover:text-[#1A1A1A] hover:bg-white/40'
                  }`}
                  style={{ zIndex: 2 }}
                >
                  <span
                    aria-hidden="true"
                    className={`material-symbols-outlined text-[17px] transition-colors duration-150 ${
                      activeTabId === 'dashboard' ? 'text-[#E46E2E]' : 'text-[#574239]'
                    }`}
                  >
                    dashboard
                  </span>
                  <span>Bảng Điều Khiển</span>
                </a>

                {/* 2. Categorized Dropdown Groups */}
                {NAV_GROUPS.map((group) => {
                  const isOpen = openDropdown === group.id
                  const isActive = activeTabId === group.id
                  const submenuId = `admin-megamenu-${group.id}`

                  return (
                    <button
                      key={group.id}
                      ref={(el) => (tabsRef.current[group.id] = el)}
                      type="button"
                      onClick={() => setOpenDropdown((prev) => (prev === group.id ? null : group.id))}
                      className={`relative flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors duration-150 whitespace-nowrap cursor-pointer select-none shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40 ${
                        isActive
                          ? 'text-[#E46E2E] font-semibold'
                          : 'text-[#434343] hover:text-[#1A1A1A] hover:bg-white/40'
                      }`}
                      style={{ zIndex: 2 }}
                      aria-haspopup="menu"
                      aria-expanded={isOpen}
                      aria-controls={isOpen ? submenuId : undefined}
                      aria-label={`Mở menu ${group.label}`}
                    >
                      <span
                        aria-hidden="true"
                        className={`material-symbols-outlined text-[17px] transition-colors duration-150 ${
                          isActive ? 'text-[#E46E2E]' : 'text-[#574239]'
                        }`}
                      >
                        {group.icon}
                      </span>
                      <span>{group.label}</span>
                      <span
                        aria-hidden="true"
                        className={`material-symbols-outlined text-[15px] transition-transform duration-150 ${
                          isOpen ? 'rotate-180' : ''
                        } ${isActive ? 'text-[#E46E2E]' : 'text-[#574239]'}`}
                      >
                        expand_more
                      </span>
                    </button>
                  )
                })}
              </nav>

              {/* Horizontal Mega-Menu Panel (Centered under the navigation bar) */}
              {openDropdown && (() => {
                const activeGroup = NAV_GROUPS.find((g) => g.id === openDropdown)
                if (!activeGroup) return null

                return (
                  <div
                    ref={submenuRef}
                    id={`admin-megamenu-${activeGroup.id}`}
                    data-admin-submenu
                    role="menu"
                    aria-label={`Menu phân hệ ${activeGroup.label}`}
                    className={`absolute left-1/2 -translate-x-1/2 top-[calc(100%+10px)] z-50 max-w-[calc(100vw-2rem)] bg-white border border-[#E5E5E0] rounded-2xl shadow-2xl p-6 sm:p-7 animate-in fade-in slide-in-from-top-1 duration-150 ${
                      activeGroup.columns.length === 3 ? 'w-[720px]' : 'w-[860px]'
                    }`}
                  >
                    {/* Top Header Row with Category Name (Removed redundant 'Xem tất cả >' link) */}
                    <div className="flex items-center justify-between pb-4 border-b border-[#f0eee9]">
                      <div className="flex items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className="material-symbols-outlined text-[20px] text-[#E46E2E]"
                        >
                          {activeGroup.icon}
                        </span>
                        <h3 className="text-lg font-bold tracking-tight text-[#1b1c1a]">
                          {activeGroup.title || activeGroup.label}
                        </h3>
                      </div>
                    </div>

                    {/* Multi-Column Links Grid */}
                    <div
                      className={`grid gap-7 pt-5 ${
                        activeGroup.columns.length === 3
                          ? 'grid-cols-1 md:grid-cols-3'
                          : 'grid-cols-1 md:grid-cols-4'
                      }`}
                    >
                      {activeGroup.columns.map((col) => (
                        <div key={col.title} className="flex flex-col gap-4">
                          <div>
                            <a
                              role="menuitem"
                              href={col.links[0]?.path || activeGroup.primaryLink}
                              onClick={(e) =>
                                handleNavClick(
                                  e,
                                  col.links[0]?.path || activeGroup.primaryLink,
                                  col.links[0]?.id || null
                                )
                              }
                              className="text-sm font-bold text-[#1b1c1a] hover:text-[#E46E2E] flex items-center gap-1 mb-2.5 transition-colors cursor-pointer group rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
                            >
                              <span>{col.title}</span>
                              <span
                                aria-hidden="true"
                                className="material-symbols-outlined text-[14px] text-[#574239] group-hover:text-[#E46E2E] group-hover:translate-x-0.5 transition-all"
                              >
                                chevron_right
                              </span>
                            </a>
                            <ul className="space-y-2" role="none">
                              {col.links.map((link) => {
                                const isActive = isLinkActive(link)
                                return (
                                  <li key={link.id} role="none">
                                    <a
                                      role="menuitem"
                                      href={link.path}
                                      onClick={(e) => handleNavClick(e, link.path, link.id)}
                                      aria-current={isActive ? 'page' : undefined}
                                      className={`text-sm block transition-all py-0.5 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40 ${
                                        isActive
                                          ? 'text-[#E46E2E] font-bold translate-x-1'
                                          : 'text-[#434343] hover:text-[#E46E2E] hover:translate-x-1'
                                      }`}
                                    >
                                      {link.label}
                                    </a>
                                  </li>
                                )
                              })}
                            </ul>
                          </div>

                          {col.subSection && (
                            <div className="mt-1 pt-3 border-t border-[#f7f6f2]">
                              <a
                                role="menuitem"
                                href={col.subSection.links[0]?.path || activeGroup.primaryLink}
                                onClick={(e) =>
                                  handleNavClick(
                                    e,
                                    col.subSection.links[0]?.path || activeGroup.primaryLink,
                                    col.subSection.links[0]?.id || null
                                  )
                                }
                                className="text-sm font-bold text-[#1b1c1a] hover:text-[#E46E2E] flex items-center gap-1 mb-2.5 transition-colors cursor-pointer group rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
                              >
                                <span>{col.subSection.title}</span>
                                <span
                                  aria-hidden="true"
                                  className="material-symbols-outlined text-[14px] text-[#574239] group-hover:text-[#E46E2E] group-hover:translate-x-0.5 transition-all"
                                >
                                  chevron_right
                                </span>
                              </a>
                              <ul className="space-y-2" role="none">
                                {col.subSection.links.map((subLink) => {
                                  const isActive = isLinkActive(subLink)
                                  return (
                                    <li key={subLink.id} role="none">
                                      <a
                                        role="menuitem"
                                        href={subLink.path}
                                        onClick={(e) => handleNavClick(e, subLink.path, subLink.id)}
                                        aria-current={isActive ? 'page' : undefined}
                                        className={`text-sm block transition-all py-0.5 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40 ${
                                          isActive
                                            ? 'text-[#E46E2E] font-bold translate-x-1'
                                            : 'text-[#434343] hover:text-[#E46E2E] hover:translate-x-1'
                                        }`}
                                      >
                                        {subLink.label}
                                      </a>
                                    </li>
                                  )
                                })}
                              </ul>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })()}
            </div>

            {/* Right: Alerts, Admin Profile */}
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              {/* Notifications Button */}
              <NotificationBell />

              <div className="h-6 w-[1px] bg-[#E5E2DA] mx-0.5 hidden sm:block" aria-hidden="true" />

              {/* Admin Identity Badge & Account Menu */}
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setIsAdminMenuOpen((prev) => !prev)}
                  aria-haspopup="menu"
                  aria-expanded={isAdminMenuOpen}
                  aria-label="Menu tài khoản Quản trị viên"
                  className="flex items-center gap-2 sm:gap-2.5 p-1.5 pl-2 hover:bg-white rounded-lg border border-transparent hover:border-[#E5E2DA] transition group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40"
                  title="Tài khoản Quản trị viên"
                >
                  <div className="w-8 h-8 rounded-full bg-[#18181B] flex items-center justify-center text-white shrink-0 ring-1 ring-[#E5E2DA]">
                    <span aria-hidden="true" className="material-symbols-outlined text-[17px]">person</span>
                  </div>
                  <div className="hidden lg:flex flex-col text-left">
                    <span className="text-xs font-semibold text-[#222222] leading-tight truncate max-w-[140px]">
                      {currentUser?.name || 'System Admin'}
                    </span>
                    <span className="text-[11px] text-purple-700 font-bold uppercase tracking-wider font-mono leading-tight">
                      ADMIN
                    </span>
                  </div>
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-[16px] text-[#574239] group-hover:text-[#222222] hidden lg:inline transition-transform duration-150"
                  >
                    {isAdminMenuOpen ? 'expand_less' : 'expand_more'}
                  </span>
                </button>

                {isAdminMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Tùy chọn tài khoản Quản trị viên"
                    className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-xl border border-[#E5E2DA] py-2 z-50 animate-in fade-in slide-in-from-top-1 duration-150"
                  >
                    <div className="px-4 py-3 border-b border-[#F0ECE1]">
                      <p className="text-base font-bold text-[#222222] truncate">{currentUser?.name || 'System Admin'}</p>
                      <p className="text-sm text-[#574239] truncate font-mono mt-0.5">{currentUser?.email || 'admin@nexus.io'}</p>
                      <span className="inline-block mt-1.5 px-2 py-0.5 rounded text-xs font-bold bg-purple-100 text-purple-700 border border-purple-200 uppercase">
                        Quản Trị Viên
                      </span>
                    </div>
                    <a
                      role="menuitem"
                      href="/admin"
                      onClick={(e) => handleNavClick(e, '/admin')}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:bg-[#FAF9F5]"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-[#574239]">dashboard</span>
                      <span>Bảng Điều Khiển Quản Trị</span>
                    </a>
                    <a
                      role="menuitem"
                      href="/admin/audit-logs"
                      onClick={(e) => handleNavClick(e, '/admin/audit-logs', 'audit-logs')}
                      className="flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:bg-[#FAF9F5]"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-[#574239]">security</span>
                      <span>Nhật Ký Kiểm Toán</span>
                    </a>
                    <div className="h-px bg-[#F0ECE1] my-1" role="separator" />
                    <button
                      role="menuitem"
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:bg-rose-50"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[20px] text-rose-500">logout</span>
                      <span>Đăng Xuất</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Slide-Down Navigation Menu */}
        {isMobileMenuOpen && (
          <div
            id="admin-mobile-navigation"
            role="navigation"
            aria-label="Menu điều hướng di động Quản trị viên"
            className="lg:hidden bg-white border-t border-[#E5E2DA] shadow-lg animate-in slide-in-from-top-2 duration-200 max-h-[calc(100vh-64px)] overflow-y-auto"
          >
            <div className="px-4 py-3 space-y-4">
              {/* Dashboard */}
              <a
                href="/admin"
                onClick={(e) => handleNavClick(e, '/admin')}
                aria-current={activeNav === 'dashboard' ? 'page' : undefined}
                className={`flex items-center gap-2 px-3 py-2 min-h-[44px] rounded-lg text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40 ${
                  activeNav === 'dashboard'
                    ? 'bg-orange-50 text-[#E46E2E] font-bold border border-orange-200'
                    : 'text-[#434343] hover:bg-[#FAF9F5]'
                }`}
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]">dashboard</span>
                <span>Bảng Điều Khiển</span>
              </a>

              {/* Categorized groups for mobile */}
              {NAV_GROUPS.map((group) => (
                <div key={group.id} className="space-y-1.5 pt-2 border-t border-[#efeeea]">
                  <div className="flex items-center gap-2 px-2 text-[11px] font-bold uppercase tracking-wider text-[#574239]">
                    <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-[#E46E2E]">{group.icon}</span>
                    <span>{group.label}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {group.columns
                      .flatMap((col) => [
                        ...col.links,
                        ...(col.subSection ? col.subSection.links : []),
                      ])
                      .map((link) => {
                        const isActive = isLinkActive(link)
                        return (
                          <a
                            key={link.id}
                            href={link.path}
                            onClick={(e) => handleNavClick(e, link.path, link.id)}
                            aria-current={isActive ? 'page' : undefined}
                            className={`flex items-center gap-2 px-3 py-2 min-h-[44px] rounded-lg text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/40 ${
                              isActive
                                ? 'bg-orange-50 text-[#E46E2E] font-bold border border-orange-200'
                                : 'text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222]'
                            }`}
                          >
                            {link.icon && (
                              <span aria-hidden="true" className="material-symbols-outlined text-[17px]">
                                {link.icon}
                              </span>
                            )}
                            <span className="truncate">{link.label}</span>
                          </a>
                        )
                      })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </header>
    </>
  )
}
