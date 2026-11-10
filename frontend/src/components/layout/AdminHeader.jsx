import { useState, useEffect, useRef } from 'react'
import { getAuthUser } from '../../utils/auth'
import { authApi, clearAuthCookies } from '../../api/auth'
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
          { label: 'Tất Cả Sản Phẩm', path: '/admin/products', id: 'products' },
          { label: 'Hàng Chờ Duyệt', path: '/admin/products?status=draft', id: 'products_draft' },
          { label: 'Sản Phẩm Bán Thường', path: '/admin/products?type=fixed', id: 'products_fixed' },
        ],
        subSection: {
          title: 'Ngành Hàng',
          links: [
            { label: 'Cây Phân Cấp Danh Mục', path: '/admin/categories', id: 'categories' },
            { label: 'Bản Đồ Danh Mục Toàn Sàn', path: '/admin/categories', id: 'categories_map' },
          ],
        },
      },
      {
        title: 'Đơn Hàng & Vận Chuyển',
        links: [
          { label: 'Quản Lý Đơn Hàng', path: '/admin/orders', id: 'orders' },
          { label: 'Đơn Đang Giao Vận', path: '/admin/orders?status=shipping', id: 'orders_shipping' },
          { label: 'Lịch Sử Giao Dịch', path: '/admin/transactions', id: 'transactions' },
        ],
        subSection: {
          title: 'Dòng Tiền Ký Quỹ',
          links: [
            { label: 'Ký Quỹ Đảm Bảo Escrow', path: '/admin/commerce', id: 'commerce' },
            { label: 'Thanh Toán & Quyết Toán', path: '/admin/transactions', id: 'settlements' },
          ],
        },
      },
      {
        title: 'Đấu Giá Trực Tiếp',
        links: [
          { label: 'Phiên Đấu Giá Live', path: '/admin/auctions', id: 'auctions' },
          { label: 'Phòng Đấu Đang Mở', path: '/admin/auctions?status=live', id: 'auctions_live' },
          { label: 'Lịch Sử Đặt Giá & Thắng Lô', path: '/admin/auctions', id: 'auctions_history' },
        ],
      },
      {
        title: 'Khuyến Mãi & Tiếp Thị',
        links: [
          { label: 'Voucher & Mã Giảm Giá', path: '/admin/promotions', id: 'promotions' },
          { label: 'Chiến Dịch Đang Chạy', path: '/admin/promotions?status=active', id: 'promotions_active' },
          { label: 'Báo Cáo Tác Động GMV', path: '/admin/promotions', id: 'promotions_gmv' },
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
          { label: 'Danh Sách Người Dùng', path: '/admin/users', id: 'users' },
          { label: 'Người Mua (Buyer)', path: '/admin/users?role=buyer', id: 'users_buyer' },
          { label: 'Người Bán (Seller)', path: '/admin/users?role=seller', id: 'users_seller' },
          { label: 'Nhân Sự Hệ Thống', path: '/admin/users?role=staff', id: 'users_staff' },
        ],
        subSection: {
          title: 'Định Danh & KYC',
          links: [
            { label: 'Hồ Sơ Chờ Duyệt KYC', path: '/admin/users?status=pending', id: 'users_pending' },
            { label: 'Duyệt Cửa Hàng (Store Approvals)', path: '/admin/store-approvals', id: 'store-approvals' },
            { label: 'Xác Thực Giấy Tờ Tùy Thân', path: '/admin/users', id: 'users_kyc' },
          ],
        },
      },
      {
        title: 'Phân Quyền RBAC',
        links: [
          { label: 'Quản Lý Vai Trò', path: '/admin/roles', id: 'roles' },
          { label: 'Ma Trận Quyền Hạn', path: '/admin/roles', id: 'roles_matrix' },
          { label: 'Phân Bổ Quyền Quản Trị', path: '/admin/roles', id: 'roles_assign' },
        ],
      },
      {
        title: 'Tranh Chấp & Khiếu Nại',
        links: [
          { label: 'Trọng Tài Tranh Chấp', path: '/admin/disputes', id: 'disputes' },
          { label: 'Khiếu Nại Chờ Xử Lý', path: '/admin/disputes?status=open', id: 'disputes_open' },
          { label: 'Bồi Hoàn & Đền Bù', path: '/admin/disputes', id: 'disputes_refund' },
        ],
      },
      {
        title: 'Trạng Thái & Bảo Mật',
        links: [
          { label: 'Tài Khoản Đang Hoạt Động', path: '/admin/users?status=active', id: 'users_active' },
          { label: 'Tài Khoản Bị Khóa', path: '/admin/users?status=suspended', id: 'users_suspended' },
          { label: 'Nhật Ký Cảnh Báo Vi Phạm', path: '/admin/event-logs', id: 'users_warnings' },
        ],
      },
    ],
  },
  {
    id: 'system',
    label: 'Hệ Thống & Kiểm Toán',
    title: 'Hệ Thống & Giám Sát',
    icon: 'security',
    primaryLink: '/admin/audit-logs',
    columns: [
      {
        title: 'Dịch Vụ CSKH & Hỗ Trợ',
        links: [
          { label: 'Phiếu Hỗ Trợ (Tickets)', path: '/admin/tickets', id: 'tickets' },
          { label: 'Phiếu Chờ Xử Lý', path: '/admin/tickets?status=open', id: 'tickets_open' },
          { label: 'Cam Kết Thời Gian SLA', path: '/admin/tickets', id: 'tickets_sla' },
        ],
      },
      {
        title: 'Nhật Ký Sự Kiện Realtime',
        links: [
          { label: 'Dòng Sự Kiện Hệ Thống', path: '/admin/event-logs', id: 'event-logs' },
          { label: 'Thao Tác Quản Trị Viên', path: '/admin/event-logs', id: 'event_admin' },
          { label: 'Cảnh Báo Bất Thường', path: '/admin/event-logs', id: 'event_warnings' },
        ],
      },
      {
        title: 'Kiểm Toán & Giám Sát',
        links: [
          { label: 'Nhật Ký Kiểm Toán Toàn Diện', path: '/admin/audit-logs', id: 'audit-logs' },
          { label: 'Lịch Sử Truy Vết Thao Tác', path: '/admin/audit-logs', id: 'audit_trace' },
          { label: 'Báo Cáo An Ninh & Bảo Mật', path: '/admin/audit-logs', id: 'audit_security' },
        ],
      },
      {
        title: 'Vận Hành & Kết Nối',
        links: [
          { label: 'Bảng Điều Khiển Hạ Tầng', path: '/admin', id: 'system_dashboard' },
          { label: 'Cổng Thanh Toán & Webhooks', path: '/admin/commerce', id: 'system_gateways' },
          { label: 'Cấu Hình Tham Số Sàn', path: '/admin', id: 'system_params' },
        ],
      },
    ],
  },
]


export default function AdminHeader({ activeNav = 'users' }) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isAdminMenuOpen, setIsAdminMenuOpen] = useState(false)
  const [openDropdown, setOpenDropdown] = useState(null)
  const [currentUser, setCurrentUser] = useState(() => getAuthUser())
  const menuRef = useRef(null)
  const navContainerRef = useRef(null)

  useEffect(() => {
    const handleAuth = () => setCurrentUser(getAuthUser())
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsAdminMenuOpen(false)
      }
      if (
        navContainerRef.current &&
        !navContainerRef.current.contains(e.target) &&
        !e.target.closest?.('[data-admin-submenu]')
      ) {
        setOpenDropdown(null)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setOpenDropdown(null)
        setIsAdminMenuOpen(false)
        setIsMobileMenuOpen(false)
      }
    }

    window.addEventListener('nexus_auth_changed', handleAuth)
    window.addEventListener('nexus_user_updated', handleAuth)
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('nexus_auth_changed', handleAuth)
      window.removeEventListener('nexus_user_updated', handleAuth)
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const handleNavClick = (e, path) => {
    if (window.nexusNavigate && path.startsWith('/')) {
      e.preventDefault()
      window.nexusNavigate(path)
      setIsMobileMenuOpen(false)
      setIsAdminMenuOpen(false)
      setOpenDropdown(null)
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
        <div className="h-14 w-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          {/* Left: Brand Identity & Mobile Menu Toggle */}
          <div className="flex items-center gap-3 shrink-0">
            {/* Mobile / Tablet Hamburger Toggle */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-1.5 -ml-1 text-[#574239] hover:text-[#1b1c1a] hover:bg-[#FAF9F5] rounded-lg transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]">
                {isMobileMenuOpen ? 'close' : 'menu'}
              </span>
            </button>

            <a
              href="/admin"
              onClick={(e) => handleNavClick(e, '/admin')}
              className="flex items-center gap-2 focus:outline-none group"
            >
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#000000] flex items-center justify-center text-white shadow-xs transition-transform group-hover:scale-105 shrink-0">
                <span className="material-symbols-outlined text-[17px] sm:text-[19px]">
                  shield
                </span>
              </div>
              <span className="text-[16px] sm:text-[18px] font-bold tracking-tight text-[#1b1c1a] whitespace-nowrap">
                NEXUS ADMIN
              </span>
            </a>
          </div>

          {/* Center: Desktop Horizontal Navigation Bar with Categorized Action Groups */}
          <nav
            ref={navContainerRef}
            className="hidden lg:flex items-center relative"
            aria-label="Admin Navigation"
          >
            <div className="flex items-center gap-1.5 p-1.5 bg-[#FAF9F5] border border-[#E5E5E0] rounded-xl shadow-2xs">
              {/* 1. Dashboard Direct Link */}
              <a
                href="/admin"
                onClick={(e) => handleNavClick(e, '/admin')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-all duration-150 border ${
                  activeNav === 'dashboard'
                    ? 'bg-white text-[#E46E2E] font-bold shadow-xs border-[#E5E5E0]'
                    : 'text-[#574239] border-transparent hover:text-[#1b1c1a] hover:bg-white/70'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">dashboard</span>
                <span>Bảng Điều Khiển</span>
              </a>

              {/* Vertical Divider */}
              <div className="h-5 w-px bg-[#E5E5E0] mx-0.5" />

              {/* 2. Categorized Dropdown Groups */}
              {NAV_GROUPS.map((group) => {
                const isGroupActive = group.columns.some((col) =>
                  col.links.some((l) => l.id === activeNav) ||
                  col.subSection?.links.some((l) => l.id === activeNav)
                )
                const isOpen = openDropdown === group.id

                return (
                  <div key={group.id} className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenDropdown(isOpen ? null : group.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-all duration-150 border cursor-pointer ${
                        isOpen || isGroupActive
                          ? 'bg-white text-[#E46E2E] border-[#E46E2E] shadow-xs font-bold'
                          : 'text-[#574239] border-transparent hover:text-[#1b1c1a] hover:bg-white/70'
                      }`}
                      aria-expanded={isOpen}
                      aria-label={`Toggle ${group.label} menu`}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {group.icon}
                      </span>
                      <span>{group.label}</span>
                      <span
                        className={`material-symbols-outlined text-[16px] transition-transform duration-150 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      >
                        expand_more
                      </span>
                    </button>
                  </div>
                )
              })}
            </div>

            {/* Horizontal Mega-Menu Panel (Centered under the navigation bar) */}
            {openDropdown && (() => {
              const activeGroup = NAV_GROUPS.find((g) => g.id === openDropdown)
              if (!activeGroup) return null

              return (
                <div
                  data-admin-submenu
                  role="menu"
                  aria-label={`${activeGroup.label} submenu`}
                  className="absolute left-1/2 -translate-x-1/2 top-[calc(100%+14px)] z-50 w-[860px] bg-white border border-[#E5E5E0] rounded-2xl shadow-2xl p-6 sm:p-7 animate-in fade-in slide-in-from-top-1 duration-150"
                >
                  {/* Top Header Row with Category Name and 'Xem tất cả >' in Red */}
                  <div className="flex items-center justify-between pb-4 border-b border-[#f0eee9]">
                    <h3 className="text-xl font-bold tracking-tight text-[#1b1c1a]">
                      {activeGroup.title || activeGroup.label}
                    </h3>
                    <a
                      href={activeGroup.primaryLink}
                      onClick={(e) => {
                        handleNavClick(e, activeGroup.primaryLink)
                        setOpenDropdown(null)
                      }}
                      className="text-sm font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-0.5 transition-colors cursor-pointer group"
                    >
                      <span>Xem tất cả</span>
                      <span className="material-symbols-outlined text-[16px] transition-transform group-hover:translate-x-0.5">
                        chevron_right
                      </span>
                    </a>
                  </div>

                  {/* 4 Horizontal Columns Grid */}
                  <div className="grid grid-cols-4 gap-7 pt-5">
                    {activeGroup.columns.map((col) => (
                      <div key={col.title} className="flex flex-col gap-4">
                        <div>
                          <a
                            href={col.links[0]?.path || activeGroup.primaryLink}
                            onClick={(e) => {
                              handleNavClick(e, col.links[0]?.path || activeGroup.primaryLink)
                              setOpenDropdown(null)
                            }}
                            className="text-sm font-bold text-[#1b1c1a] hover:text-[#E46E2E] flex items-center gap-1 mb-2.5 transition-colors cursor-pointer group"
                          >
                            <span>{col.title}</span>
                            <span className="material-symbols-outlined text-[14px] text-[#737373] group-hover:text-[#E46E2E] group-hover:translate-x-0.5 transition-all">
                              chevron_right
                            </span>
                          </a>
                          <ul className="space-y-2">
                            {col.links.map((link) => {
                              const isActive = link.id === activeNav
                              return (
                                <li key={link.id}>
                                  <a
                                    href={link.path}
                                    onClick={(e) => {
                                      handleNavClick(e, link.path)
                                      setOpenDropdown(null)
                                    }}
                                    className={`text-sm block transition-all py-0.5 cursor-pointer ${
                                      isActive
                                        ? 'text-[#E46E2E] font-bold translate-x-1'
                                        : 'text-[#574239] hover:text-[#E46E2E] hover:translate-x-1'
                                    }`}
                                  >
                                    {link.label}
                                  </a>
                                </li>
                              )
                            })}
                          </ul>
                        </div>

                        {/* Sub Section in the same column (like 'Linh phụ kiện Laptop > Ram Laptop' in screenshot) */}
                        {col.subSection && (
                          <div className="mt-1 pt-3 border-t border-[#f7f6f2]">
                            <a
                              href={col.subSection.links[0]?.path || activeGroup.primaryLink}
                              onClick={(e) => {
                                handleNavClick(e, col.subSection.links[0]?.path || activeGroup.primaryLink)
                                setOpenDropdown(null)
                              }}
                              className="text-sm font-bold text-[#1b1c1a] hover:text-[#E46E2E] flex items-center gap-1 mb-2.5 transition-colors cursor-pointer group"
                            >
                              <span>{col.subSection.title}</span>
                              <span className="material-symbols-outlined text-[14px] text-[#737373] group-hover:text-[#E46E2E] group-hover:translate-x-0.5 transition-all">
                                chevron_right
                              </span>
                            </a>
                            <ul className="space-y-2">
                              {col.subSection.links.map((subLink) => (
                                <li key={subLink.id}>
                                  <a
                                    href={subLink.path}
                                    onClick={(e) => {
                                      handleNavClick(e, subLink.path)
                                      setOpenDropdown(null)
                                    }}
                                    className="text-sm text-[#574239] hover:text-[#E46E2E] hover:translate-x-1 transition-all block py-0.5 cursor-pointer"
                                  >
                                    {subLink.label}
                                  </a>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )
            })()}
          </nav>

          {/* Right: Operational Status, Alerts, Admin Profile */}
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            {/* System Pulse Status */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-[#f4f4f0] border border-[#e3e2df]">
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
              <span className="text-sm font-semibold text-[#1b1c1a]">
                Hệ thống hoạt động bình thường
              </span>
            </div>

            {/* Notifications Button */}
            <NotificationBell />

            {/* Admin Identity Badge & Account Menu */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setIsAdminMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 sm:gap-2.5 pl-1.5 sm:pl-2 border-l border-[#dec0b4] cursor-pointer hover:opacity-85 transition-opacity"
                title="Admin Account Menu"
              >
                <div className="w-7 h-7 rounded-full bg-[#000000] flex items-center justify-center text-white shrink-0 shadow-xs">
                  <span className="material-symbols-outlined text-[17px]">person</span>
                </div>
                <div className="hidden lg:flex flex-col text-left">
                  <span className="text-sm font-semibold text-[#1b1c1a] leading-tight truncate max-w-[140px]">
                    {currentUser?.name || 'System Admin'}
                  </span>
                  <span className="text-xs text-purple-700 font-bold uppercase tracking-wider font-mono">
                    ADMIN
                  </span>
                </div>
                <span className="material-symbols-outlined text-[17px] text-slate-500 hidden lg:inline">
                  {isAdminMenuOpen ? 'expand_less' : 'expand_more'}
                </span>
              </button>

              {isAdminMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                  <div className="px-4 py-2.5 border-b border-slate-100">
                    <p className="text-sm font-bold text-slate-800 truncate">{currentUser?.name || 'System Admin'}</p>
                    <p className="text-xs text-slate-500 truncate font-mono mt-0.5">{currentUser?.email || 'admin@nexus.io'}</p>
                    <span className="inline-block mt-1 px-2 py-0.5 rounded text-xs font-bold bg-purple-100 text-purple-700 border border-purple-200 uppercase">
                      Quản Trị Viên
                    </span>
                  </div>
                  <a
                    href="/marketplace"
                    onClick={(e) => handleNavClick(e, '/marketplace')}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px] text-slate-500">storefront</span>
                    <span>Xem Sàn Giao Dịch</span>
                  </a>
                  <a
                    href="/profile"
                    onClick={(e) => handleNavClick(e, '/profile')}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px] text-slate-500">account_circle</span>
                    <span>Hồ Sơ Quản Trị</span>
                  </a>
                  <div className="h-px bg-slate-100 my-1"></div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left font-semibold"
                  >
                    <span className="material-symbols-outlined text-[18px] text-rose-500">logout</span>
                    <span>Đăng Xuất</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Slide-Down Navigation Menu */}
        {isMobileMenuOpen && (
          <div className="md:hidden bg-white border-t border-[#efeeea] shadow-lg animate-in slide-in-from-top-2 duration-200 max-h-[calc(100vh-56px)] overflow-y-auto">
            <div className="px-4 py-3 space-y-4">
              {/* System status pill for mobile */}
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#f4f4f0] border border-[#e3e2df] text-sm font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
                <span className="text-[#1b1c1a]">
                  Hệ thống hoạt động bình thường
                </span>
              </div>

              {/* Dashboard */}
              <a
                href="/admin"
                onClick={(e) => handleNavClick(e, '/admin')}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  activeNav === 'dashboard'
                    ? 'bg-orange-50 text-[#E46E2E] font-bold border border-orange-200'
                    : 'text-[#434343] hover:bg-[#FAF9F5]'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">dashboard</span>
                <span>Bảng Điều Khiển</span>
              </a>

              {/* Categorized groups for mobile */}
              {NAV_GROUPS.map((group) => (
                <div key={group.id} className="space-y-1.5 pt-2 border-t border-[#efeeea]">
                  <div className="flex items-center gap-2 px-2 text-[11px] font-bold uppercase tracking-wider text-[#888880]">
                    <span className="material-symbols-outlined text-[15px] text-[#E46E2E]">{group.icon}</span>
                    <span>{group.label}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {group.columns
                      .flatMap((col) => [
                        ...col.links,
                        ...(col.subSection ? col.subSection.links : []),
                      ])
                      .map((link) => {
                      const isActive = link.id === activeNav
                      return (
                        <a
                          key={link.id}
                          href={link.path}
                          onClick={(e) => handleNavClick(e, link.path)}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                            isActive
                              ? 'bg-orange-50 text-[#E46E2E] font-bold border border-orange-200'
                              : 'text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222]'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[17px]">
                            {link.icon}
                          </span>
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
