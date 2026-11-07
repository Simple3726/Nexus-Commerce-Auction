import { useState, useEffect, useRef } from 'react'
import { getAuthUser } from '../../utils/auth'
import { authApi, clearAuthCookies } from '../../api/auth'
import { getAccessToken } from '../../api/client'
import { getUserProfile } from '../../api/user'
import { NotificationBell } from '../notifications/NotificationBell'

const NAV_GROUPS = [
  {
    id: 'commerce',
    label: 'Thương mại',
    icon: 'storefront',
    description: 'Sản phẩm, Đơn hàng, Đấu giá & Khuyến mãi',
    sections: [
      {
        title: 'Danh mục & Đấu giá',
        links: [
          { label: 'Sản phẩm', path: '/admin/products', id: 'products', icon: 'inventory_2', desc: 'Quản lý danh mục & kho hàng' },
          { label: 'Danh mục', path: '/admin/categories', id: 'categories', icon: 'category', desc: 'Cấu trúc cây danh mục ngành hàng' },
          { label: 'Đấu giá', path: '/admin/auctions', id: 'auctions', icon: 'gavel', desc: 'Phòng đấu giá trực tuyến & lịch phiên' },
          { label: 'Trung tâm thương mại', path: '/admin/commerce', id: 'commerce', icon: 'storefront', desc: 'Kênh vận hành & đối tác doanh nghiệp' },
        ],
      },
      {
        title: 'Bán hàng & Khuyến mãi',
        links: [
          { label: 'Đơn hàng', path: '/admin/orders', id: 'orders', icon: 'receipt_long', desc: 'Đơn hàng khách mua & vận chuyển' },
          { label: 'Giao dịch', path: '/admin/transactions', id: 'transactions', icon: 'account_balance_wallet', desc: 'Dòng tiền thanh toán & sổ cái ký quỹ' },
          { label: 'Khuyến mãi', path: '/admin/promotions', id: 'promotions', icon: 'confirmation_number', desc: 'Mã giảm giá, ưu đãi & chiến dịch' },
        ],
      },
    ],
  },
  {
    id: 'users',
    label: 'Người dùng & Phân quyền',
    icon: 'group',
    description: 'Định danh, Vai trò RBAC & Giải quyết tranh chấp',
    sections: [
      {
        title: 'Định danh & Kiểm soát truy cập',
        links: [
          { label: 'Người dùng', path: '/admin/users', id: 'users', icon: 'group', desc: 'Danh bạ tài khoản người mua, người bán & nhân sự' },
          { label: 'Duyệt cửa hàng', path: '/admin/store-approvals', id: 'store-approvals', icon: 'verified', desc: 'Hồ sơ KYC đối tác & yêu cầu mở gian hàng' },
          { label: 'Vai trò', path: '/admin/roles', id: 'roles', icon: 'badge', desc: 'Định nghĩa vai trò & ma trận phân quyền' },
          { label: 'Tranh chấp', path: '/admin/disputes', id: 'disputes', icon: 'policy', desc: 'Trọng tài khiếu nại & xử lý tranh chấp' },
        ],
      },
    ],
  },
  {
    id: 'system',
    label: 'Hệ thống & Kiểm toán',
    icon: 'security',
    description: 'Phiếu hỗ trợ, Nhật ký sự kiện & Kiểm toán',
    sections: [
      {
        title: 'Vận hành & Giám sát',
        links: [
          { label: 'Phiếu hỗ trợ', path: '/admin/tickets', id: 'tickets', icon: 'support_agent', desc: 'Yêu cầu hỗ trợ khách hàng & cam kết SLA' },
          { label: 'Nhật ký sự kiện', path: '/admin/event-logs', id: 'event-logs', icon: 'list_alt', desc: 'Giám sát hệ thống & luồng sự kiện' },
          { label: 'Nhật ký kiểm toán', path: '/admin/audit-logs', id: 'audit-logs', icon: 'security', desc: 'Lịch sử truy cập & đối soát bảo mật' },
        ],
      },
    ],
  },
]


export default function AdminHeader({ activeNav }) {
  const currentPath = typeof window !== 'undefined' ? window.location.pathname : ''
  const currentNav =
    activeNav ||
    NAV_GROUPS.flatMap((g) => g.sections.flatMap((s) => s.links)).find((l) => l.path === currentPath)?.id ||
    (currentPath === '/admin' ? 'dashboard' : 'users')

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
      if (navContainerRef.current && !navContainerRef.current.contains(e.target)) {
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
    window.addEventListener('storage', handleAuth)
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)

    const token = getAccessToken()
    if (token) {
      getUserProfile()
        .then((res) => {
          if (res?.success && res.data) {
            setCurrentUser((prev) => ({
              ...(prev || getAuthUser() || {}),
              name: res.data.fullName || prev?.name,
              email: res.data.email || prev?.email,
              avatar: res.data.avatar || prev?.avatar,
            }))
          }
        })
        .catch(() => {})
    }

    return () => {
      window.removeEventListener('nexus_auth_changed', handleAuth)
      window.removeEventListener('nexus_user_updated', handleAuth)
      window.removeEventListener('storage', handleAuth)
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
              aria-label="Mở/đóng menu điều hướng"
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
                NEXUS QUẢN TRỊ
              </span>
            </a>
          </div>

          {/* Center: Desktop Horizontal Navigation Bar with Categorized Action Groups */}
          <nav
            ref={navContainerRef}
            className="hidden lg:flex items-center relative"
            aria-label="Điều hướng quản trị"
          >
            <div className="flex items-center gap-1.5 p-1.5 bg-[#FAF9F5] border border-[#E5E5E0] rounded-xl shadow-2xs">
              {/* 1. Dashboard Direct Link */}
              <a
                href="/admin"
                onClick={(e) => handleNavClick(e, '/admin')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-all duration-150 border ${
                  currentNav === 'dashboard'
                    ? 'bg-white text-[#E46E2E] font-bold shadow-xs border-[#E5E5E0]'
                    : 'text-[#574239] border-transparent hover:text-[#1b1c1a] hover:bg-white/70'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">dashboard</span>
                <span>Tổng quan</span>
              </a>

              {/* Vertical Divider */}
              <div className="h-5 w-px bg-[#E5E5E0] mx-0.5" />

              {/* 2. Categorized Dropdown Groups */}
              {NAV_GROUPS.map((group) => {
                const isGroupActive = group.sections.some((sec) =>
                  sec.links.some((l) => l.id === currentNav)
                )
                const isOpen = openDropdown === group.id
                const isCommerce = group.id === 'commerce'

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
                      aria-label={`Mở menu ${group.label}`}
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

                    {/* Dropdown Panel */}
                    {isOpen && (
                      <div
                        className={`absolute top-[calc(100%+10px)] bg-white rounded-2xl shadow-xl border border-[#E5E5E0] p-4 z-50 animate-in fade-in slide-in-from-top-1 duration-150 ${
                          isCommerce ? 'w-[560px] left-0' : 'w-[340px] left-0'
                        }`}
                      >
                        {/* Group Header */}
                        <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#efeeea]">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-[#E46E2E]" />
                            <span className="text-xs font-bold uppercase tracking-wider text-[#1b1c1a]">
                              {group.label}
                            </span>
                          </div>
                          <span className="text-[11px] text-[#737373]">
                            {group.description}
                          </span>
                        </div>

                        {/* Content Grid */}
                        <div className={`grid gap-4 ${isCommerce ? 'grid-cols-2' : 'grid-cols-1'}`}>
                          {group.sections.map((section) => (
                            <div key={section.title} className="space-y-1.5">
                              {isCommerce && (
                                <div className="text-[11px] font-bold uppercase tracking-wider text-[#888880] px-2 pb-1">
                                  {section.title}
                                </div>
                              )}
                              <div className="space-y-1">
                                {section.links.map((link) => {
                                  const isActive = link.id === currentNav
                                  return (
                                    <a
                                      key={link.id}
                                      href={link.path}
                                      onClick={(e) => {
                                        handleNavClick(e, link.path)
                                        setOpenDropdown(null)
                                      }}
                                      className={`group flex items-start gap-2.5 p-2 rounded-xl transition-all cursor-pointer ${
                                        isActive
                                          ? 'bg-orange-50/80 text-[#E46E2E] font-bold border border-orange-200/60'
                                          : 'text-[#434343] hover:text-[#E46E2E] hover:bg-[#FAF9F5] border border-transparent'
                                      }`}
                                    >
                                      <div
                                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                                          isActive
                                            ? 'bg-orange-100 text-[#E46E2E]'
                                            : 'bg-[#FAF9F5] text-[#737373] group-hover:bg-orange-50 group-hover:text-[#E46E2E]'
                                        }`}
                                      >
                                        <span className="material-symbols-outlined text-[17px]">
                                          {link.icon}
                                        </span>
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <div className="text-xs font-semibold leading-tight truncate">
                                          {link.label}
                                        </div>
                                        <div className="text-[11px] text-[#888880] group-hover:text-[#574239] leading-snug line-clamp-1 mt-0.5">
                                          {link.desc}
                                        </div>
                                      </div>
                                    </a>
                                  )
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </nav>

          {/* Right: Operational Status, Alerts, Admin Profile */}
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            {/* System Pulse Status */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-[#f4f4f0] border border-[#e3e2df]">
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
              <span className="text-sm font-semibold text-[#1b1c1a]">
                Hệ thống hoạt động ổn định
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
                title="Menu tài khoản quản trị"
              >
                <div className="w-7 h-7 rounded-full bg-[#000000] flex items-center justify-center text-white shrink-0 shadow-xs">
                  <span className="material-symbols-outlined text-[17px]">person</span>
                </div>
                <div className="hidden lg:flex flex-col text-left">
                  <span className="text-sm font-semibold text-[#1b1c1a] leading-tight truncate max-w-[140px]">
                    {currentUser?.alias || currentUser?.displayName || currentUser?.name || 'Quản trị viên hệ thống'}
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
                    <p className="text-sm font-bold text-slate-800 truncate">{currentUser?.alias || currentUser?.displayName || currentUser?.name || 'Quản trị viên hệ thống'}</p>
                    {currentUser?.email && (
                      <p className="text-xs text-slate-500 truncate font-mono mt-0.5">{currentUser.email}</p>
                    )}
                    <span className="inline-block mt-1 px-2 py-0.5 rounded text-xs font-bold bg-purple-100 text-purple-700 border border-purple-200 uppercase">
                      Quản trị viên
                    </span>
                  </div>
                  <a
                    href="/admin/users"
                    onClick={(e) => handleNavClick(e, '/admin/users')}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px] text-slate-500">admin_panel_settings</span>
                    <span>Bảng điều khiển quản trị</span>
                  </a>
                  <a
                    href="/marketplace"
                    onClick={(e) => handleNavClick(e, '/marketplace')}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px] text-slate-500">storefront</span>
                    <span>Xem sàn giao dịch</span>
                  </a>
                  <a
                    href="/profile"
                    onClick={(e) => handleNavClick(e, '/profile')}
                    className="flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px] text-slate-500">account_circle</span>
                    <span>Hồ sơ quản trị viên</span>
                  </a>
                  <div className="h-px bg-slate-100 my-1"></div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left font-semibold"
                  >
                    <span className="material-symbols-outlined text-[18px] text-rose-500">logout</span>
                    <span>Đăng xuất</span>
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
                  Hệ thống hoạt động ổn định
                </span>
              </div>

              {/* Dashboard */}
              <a
                href="/admin"
                onClick={(e) => handleNavClick(e, '/admin')}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  currentNav === 'dashboard'
                    ? 'bg-orange-50 text-[#E46E2E] font-bold border border-orange-200'
                    : 'text-[#434343] hover:bg-[#FAF9F5]'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">dashboard</span>
                <span>Tổng quan</span>
              </a>

              {/* Categorized groups for mobile */}
              {NAV_GROUPS.map((group) => (
                <div key={group.id} className="space-y-1.5 pt-2 border-t border-[#efeeea]">
                  <div className="flex items-center gap-2 px-2 text-[11px] font-bold uppercase tracking-wider text-[#888880]">
                    <span className="material-symbols-outlined text-[15px] text-[#E46E2E]">{group.icon}</span>
                    <span>{group.label}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {group.sections.flatMap((sec) => sec.links).map((link) => {
                      const isActive = link.id === currentNav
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
