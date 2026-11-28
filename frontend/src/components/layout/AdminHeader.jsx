import { useContext, useState, useEffect, useRef } from 'react'
import { getAuthUser } from '../../utils/auth'
import { authApi, clearAuthCookies } from '../../api/auth'
import { clearApiCache } from '../../api/client'
import { resetReduxStore } from '../../store'
import { NotificationBell } from '../notifications/NotificationBell'
import { Badge, Button } from '../ui'
import { AdminPortalShellContext } from './adminPortalContext'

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
          { label: 'Sản Phẩm Bán Thường', path: '/admin/products?type=fixed', id: 'products_fixed', icon: 'shopping_bag' },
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
          { label: 'Lịch Sử Giao Dịch', path: '/admin/transactions', id: 'transactions', icon: 'swap_horiz' },
        ],
        subSection: {
          title: 'Dòng Tiền Ký Quỹ',
          links: [
            { label: 'Doanh Số & Ký Quỹ Escrow', path: '/admin/commerce', id: 'commerce', icon: 'lock' },
            { label: 'Thanh Toán & Quyết Toán', path: '/admin/transactions?status=ESCROW_HELD', id: 'settlements', icon: 'account_balance' },
          ],
        },
      },
      {
        title: 'Đấu Giá Trực Tiếp',
        links: [
          { label: 'Phiên Đấu Giá Live', path: '/admin/auctions', id: 'auctions', icon: 'gavel' },
          { label: 'Phòng Đấu Đang Mở', path: '/admin/auctions?status=live', id: 'auctions_live', icon: 'sensors' },
          { label: 'Lịch Sử Đặt Giá & Thắng Lô', path: '/admin/auctions', id: 'auctions_history', icon: 'history' },
        ],
      },
      {
        title: 'Khuyến Mãi & Tiếp Thị',
        links: [
          { label: 'Voucher & Mã Giảm Giá', path: '/admin/promotions', id: 'promotions', icon: 'sell' },
          { label: 'Chiến Dịch Đang Chạy', path: '/admin/promotions?status=active', id: 'promotions_active', icon: 'campaign' },
          { label: 'Báo Cáo Tác Động GMV', path: '/admin/promotions', id: 'promotions_gmv', icon: 'monitoring' },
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
          { label: 'Danh Sách Người Dùng', path: '/admin/users', id: 'users', icon: 'manage_accounts' },
          { label: 'Người Mua (Buyer)', path: '/admin/users?role=buyer', id: 'users_buyer', icon: 'person' },
          { label: 'Người Bán (Seller)', path: '/admin/users?role=seller', id: 'users_seller', icon: 'store' },
          { label: 'Nhân Sự Hệ Thống', path: '/admin/users?role=staff', id: 'users_staff', icon: 'badge' },
        ],
        subSection: {
          title: 'Định Danh & KYC',
          links: [
            { label: 'Hồ Sơ Chờ Duyệt KYC', path: '/admin/users?status=pending', id: 'users_pending', icon: 'verified_user' },
            { label: 'Duyệt Cửa Hàng (Store Approvals)', path: '/admin/store-approvals', id: 'store-approvals', icon: 'approval' },
            { label: 'Xác Thực Giấy Tờ Tùy Thân', path: '/admin/users', id: 'users_kyc', icon: 'id_card' },
          ],
        },
      },
      {
        title: 'Phân Quyền RBAC',
        links: [
          { label: 'Quản Lý Vai Trò', path: '/admin/roles', id: 'roles', icon: 'admin_panel_settings' },
          { label: 'Phân Bổ Quyền Quản Trị', path: '/admin/roles', id: 'roles_assign', icon: 'key' },
        ],
      },
      {
        title: 'Tranh Chấp & Khiếu Nại',
        links: [
          { label: 'Trọng Tài Tranh Chấp', path: '/admin/disputes', id: 'disputes', icon: 'balance' },
          { label: 'Khiếu Nại Chờ Xử Lý', path: '/admin/disputes?status=open', id: 'disputes_open', icon: 'report_problem' },
          { label: 'Bồi Hoàn & Đền Bù', path: '/admin/disputes', id: 'disputes_refund', icon: 'currency_exchange' },
        ],
      },
      {
        title: 'Trạng Thái & Bảo Mật',
        links: [
          { label: 'Tài Khoản Đang Hoạt Động', path: '/admin/users?status=active', id: 'users_active', icon: 'check_circle' },
          { label: 'Tài Khoản Bị Khóa', path: '/admin/users?status=suspended', id: 'users_suspended', icon: 'block' },
          { label: 'Nhật Ký Cảnh Báo Vi Phạm', path: '/admin/event-logs', id: 'users_warnings', icon: 'warning' },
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
          { label: 'Phiếu Hỗ Trợ (Tickets)', path: '/admin/tickets', id: 'tickets', icon: 'support_agent' },
          { label: 'Phiếu Chờ Xử Lý', path: '/admin/tickets?status=open', id: 'tickets_open', icon: 'mark_email_unread' },
          { label: 'Cam Kết Thời Gian SLA', path: '/admin/tickets', id: 'tickets_sla', icon: 'schedule' },
        ],
      },
      {
        title: 'Nhật Ký Sự Kiện Realtime',
        links: [
          { label: 'Dòng Sự Kiện Hệ Thống', path: '/admin/event-logs', id: 'event-logs', icon: 'stream' },
          { label: 'Thao Tác Quản Trị Viên', path: '/admin/event-logs', id: 'event_admin', icon: 'manage_history' },
          { label: 'Cảnh Báo Bất Thường', path: '/admin/event-logs', id: 'event_warnings', icon: 'notification_important' },
        ],
      },
      {
        title: 'Kiểm Toán & Giám Sát',
        links: [
          { label: 'Nhật Ký Kiểm Toán Toàn Diện', path: '/admin/audit-logs', id: 'audit-logs', icon: 'fact_check' },
          { label: 'Lịch Sử Truy Vết Thao Tác', path: '/admin/audit-logs', id: 'audit_trace', icon: 'timeline' },
          { label: 'Báo Cáo An Ninh & Bảo Mật', path: '/admin/audit-logs', id: 'audit_security', icon: 'shield' },
        ],
      },
      {
        title: 'Vận Hành & Kết Nối',
        links: [
          { label: 'Bảng Điều Khiển Hạ Tầng', path: '/admin', id: 'system_dashboard', icon: 'dns' },
          { label: 'Cổng Thanh Toán & Webhooks', path: '/admin/commerce', id: 'system_gateways', icon: 'webhook' },
          { label: 'Cấu Hình Tham Số Sàn', path: '/admin', id: 'system_params', icon: 'tune' },
        ],
      },
    ],
  },
]

const ADMIN_ACTIVE_LINK_KEY = 'nexus_admin_active_link'
const ADMIN_SIDEBAR_COLLAPSED_KEY = 'nexus_admin_sidebar_collapsed'

function readStoredActiveLink() {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage?.getItem(ADMIN_ACTIVE_LINK_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function readSidebarCollapsed() {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage?.getItem(ADMIN_SIDEBAR_COLLAPSED_KEY) === 'true'
  } catch {
    return false
  }
}

function getCurrentFullUrl() {
  if (typeof window === 'undefined') return ''
  return `${window.location.pathname}${window.location.search}`
}

function getGroupLinks(group) {
  return group.columns.flatMap((col) => [
    ...col.links,
    ...(col.subSection ? col.subSection.links : []),
  ])
}

export default function AdminHeader(props) {
  const isInsideAdminShell = useContext(AdminPortalShellContext)
  if (isInsideAdminShell) return null
  return <AdminHeaderInner {...props} />
}

function AdminHeaderInner({ activeNav = 'users', currentUrl = '' }) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isAdminMenuOpen, setIsAdminMenuOpen] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(readSidebarCollapsed)
  const [currentUser, setCurrentUser] = useState(() => getAuthUser())
  const [clickedLink, setClickedLink] = useState(() => readStoredActiveLink())
  const [internalFullUrl, setInternalFullUrl] = useState(() => getCurrentFullUrl())
  const menuRef = useRef(null)

  const currentFullUrl = currentUrl || internalFullUrl

  const activeGroupId = (() => {
    if (activeNav === 'dashboard') return 'dashboard'
    const matchedGroup = NAV_GROUPS.find((group) =>
      getGroupLinks(group).some((l) => l.id === activeNav || l.path === currentFullUrl)
    )
    return matchedGroup ? matchedGroup.id : 'commerce'
  })()

  const [expandedGroups, setExpandedGroups] = useState(() => ({
    commerce: activeGroupId === 'commerce' || activeGroupId === 'dashboard',
    users: activeGroupId === 'users',
    system: activeGroupId === 'system',
  }))

  useEffect(() => {
    if (typeof document === 'undefined') return
    document.documentElement.style.setProperty(
      '--admin-sidebar-width',
      isCollapsed ? '76px' : '272px'
    )
    try {
      window.localStorage?.setItem(ADMIN_SIDEBAR_COLLAPSED_KEY, String(isCollapsed))
    } catch {
      // ignore
    }
  }, [isCollapsed])

  useEffect(() => {
    const handleAuth = () => setCurrentUser(getAuthUser())
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsAdminMenuOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsAdminMenuOpen(false)
        setIsMobileMenuOpen(false)
      }
    }
    const handlePopState = () => {
      setInternalFullUrl(getCurrentFullUrl())
      setClickedLink(readStoredActiveLink())
    }

    window.addEventListener('popstate', handlePopState)
    window.addEventListener('nexus_auth_changed', handleAuth)
    window.addEventListener('nexus_user_updated', handleAuth)
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('popstate', handlePopState)
      window.removeEventListener('nexus_auth_changed', handleAuth)
      window.removeEventListener('nexus_user_updated', handleAuth)
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const isLinkActive = (link) => {
    if (clickedLink && clickedLink.path === currentFullUrl) {
      return link.id === clickedLink.id
    }
    const allLinks = NAV_GROUPS.flatMap(getGroupLinks)
    const exactMatch = allLinks.find((l) => l.path === currentFullUrl)
    if (exactMatch) {
      return link.id === exactMatch.id
    }
    return link.id === activeNav
  }

  const activeLinkLabel = (() => {
    if (activeNav === 'dashboard') return 'Bảng Điều Khiển'
    const allLinks = NAV_GROUPS.flatMap(getGroupLinks)
    const active = allLinks.find((l) => isLinkActive(l))
    return active?.label || 'Quản Trị Hệ Thống'
  })()

  const handleNavClick = (e, path, linkId = null) => {
    if (linkId) {
      const next = { id: linkId, path }
      setClickedLink(next)
      try {
        window.sessionStorage?.setItem(ADMIN_ACTIVE_LINK_KEY, JSON.stringify(next))
      } catch {
        // ignore
      }
    }
    setInternalFullUrl(path)
    if (window.nexusNavigate && path.startsWith('/')) {
      e.preventDefault()
      window.nexusNavigate(path)
      setIsMobileMenuOpen(false)
      setIsAdminMenuOpen(false)
    }
  }

  const toggleGroup = (groupId) => {
    if (isCollapsed) {
      setIsCollapsed(false)
      setExpandedGroups((prev) => ({ ...prev, [groupId]: true }))
      return
    }
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }))
  }

  const handleLogout = async () => {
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

  const renderSidebarNav = (mobile = false) => (
    <nav aria-label="Menu quản trị" className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5 custom-scrollbar">
      {/* Dashboard Home Link */}
      <a
        href="/admin"
        onClick={(e) => handleNavClick(e, '/admin', 'dashboard')}
        aria-current={activeNav === 'dashboard' ? 'page' : undefined}
        title={isCollapsed && !mobile ? 'Bảng Điều Khiển' : undefined}
        aria-label={isCollapsed && !mobile ? 'Bảng Điều Khiển' : undefined}
        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-semibold transition-all ${
          activeNav === 'dashboard'
            ? 'bg-[#FFF4ED] text-[#E46E2E] border border-[#F8D4BE] shadow-2xs'
            : 'text-[#434343] hover:text-[#1B1C1A] hover:bg-[#F4F1EA]'
        } ${isCollapsed && !mobile ? 'justify-center px-0' : ''}`}
      >
        <span
          className={`material-symbols-outlined text-[20px] shrink-0 ${
            activeNav === 'dashboard' ? 'text-[#E46E2E]' : 'text-[#574239]'
          }`}
          aria-hidden="true"
        >
          dashboard
        </span>
        {(!isCollapsed || mobile) && <span>Bảng Điều Khiển</span>}
      </a>

      {/* Grouped Sections */}
      <div className="pt-2 space-y-1.5">
        {NAV_GROUPS.map((group) => {
          const isGroupOpen = Boolean(expandedGroups[group.id])
          const isGroupActive = activeGroupId === group.id

          return (
            <div key={group.id} className="space-y-1">
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                aria-expanded={isCollapsed && !mobile ? undefined : isGroupOpen}
                title={isCollapsed && !mobile ? group.label : undefined}
                aria-label={isCollapsed && !mobile ? group.label : undefined}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-semibold transition-all cursor-pointer ${
                  isGroupActive
                    ? 'bg-[#F4F1EA] text-[#1B1C1A]'
                    : 'text-[#434343] hover:text-[#1B1C1A] hover:bg-[#F4F1EA]/70'
                } ${isCollapsed && !mobile ? 'justify-center px-0' : ''}`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className={`material-symbols-outlined text-[20px] shrink-0 ${
                      isGroupActive ? 'text-[#E46E2E]' : 'text-[#574239]'
                    }`}
                    aria-hidden="true"
                  >
                    {group.icon}
                  </span>
                  {(!isCollapsed || mobile) && <span className="truncate">{group.label}</span>}
                </span>

                {(!isCollapsed || mobile) && (
                  <span
                    className="material-symbols-outlined text-[18px] text-[#737373] transition-transform duration-150"
                    aria-hidden="true"
                  >
                    {isGroupOpen ? 'expand_less' : 'expand_more'}
                  </span>
                )}
              </button>

              {(!isCollapsed || mobile) && isGroupOpen && (
                <div className="pl-3 ml-3.5 border-l border-[#E5E2DA] space-y-3 py-1.5">
                  {group.columns.map((col) => (
                    <div key={col.title} className="space-y-1">
                      <p className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-[#737373]">
                        {col.title}
                      </p>
                      <div className="space-y-0.5">
                        {col.links.map((link) => {
                          const active = isLinkActive(link)
                          return (
                            <a
                              key={link.id}
                              href={link.path}
                              onClick={(e) => handleNavClick(e, link.path, link.id)}
                              aria-current={active ? 'page' : undefined}
                              className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                                active
                                  ? 'bg-[#FFF4ED] text-[#E46E2E] font-bold'
                                  : 'text-[#574239] hover:text-[#1B1C1A] hover:bg-[#FAF9F5] font-medium'
                              }`}
                            >
                              <span
                                className={`material-symbols-outlined text-[16px] shrink-0 ${
                                  active ? 'text-[#E46E2E]' : 'text-[#8C847C]'
                                }`}
                                aria-hidden="true"
                              >
                                {link.icon || 'chevron_right'}
                              </span>
                              <span className="truncate">{link.label}</span>
                            </a>
                          )
                        })}
                      </div>

                      {col.subSection && (
                        <div className="pt-1.5 space-y-0.5">
                          <p className="px-2.5 text-[10px] font-bold uppercase tracking-wider text-[#8C847C]">
                            {col.subSection.title}
                          </p>
                          {col.subSection.links.map((subLink) => {
                            const active = isLinkActive(subLink)
                            return (
                              <a
                                key={subLink.id}
                                href={subLink.path}
                                onClick={(e) => handleNavClick(e, subLink.path, subLink.id)}
                                aria-current={active ? 'page' : undefined}
                                className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                                  active
                                    ? 'bg-[#FFF4ED] text-[#E46E2E] font-bold'
                                    : 'text-[#574239] hover:text-[#1B1C1A] hover:bg-[#FAF9F5] font-medium'
                                }`}
                              >
                                <span
                                  className={`material-symbols-outlined text-[16px] shrink-0 ${
                                    active ? 'text-[#E46E2E]' : 'text-[#8C847C]'
                                  }`}
                                  aria-hidden="true"
                                >
                                  {subLink.icon || 'chevron_right'}
                                </span>
                                <span className="truncate">{subLink.label}</span>
                              </a>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </nav>
  )

  return (
    <>
      {/* Desktop Fixed Left Sidebar */}
      <aside
        data-admin-sidebar="true"
        aria-label="Thanh điều hướng quản trị"
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 bg-white border-r border-[#E5E2DA] shadow-xs font-nimbus transition-[width] duration-200 ${
          isCollapsed ? 'w-[76px]' : 'w-[272px]'
        }`}
      >
        {/* Brand Header */}
        <div className={`h-14 px-3.5 border-b border-[#E5E2DA] flex items-center shrink-0 ${isCollapsed ? 'justify-center' : 'justify-between gap-2'}`}>
          <a
            href="/admin"
            onClick={(e) => handleNavClick(e, '/admin', 'dashboard')}
            className="flex items-center gap-2.5 cursor-pointer group min-w-0"
            aria-label="NEXUS Admin - Trang chủ quản trị"
          >
            <div className="w-8 h-8 rounded-lg bg-[#18181B] flex items-center justify-center text-white font-bold text-sm tracking-tight shadow-xs group-hover:bg-[#E46E2E] transition-colors shrink-0">
              N
            </div>
            {!isCollapsed && (
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-black tracking-tight text-[#1B1C1A] leading-none">
                    NEXUS
                  </span>
                  <Badge className="bg-[#18181B] text-white text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider border-0">
                    ADMIN
                  </Badge>
                </div>
                <span className="text-[10px] text-[#574239] font-semibold uppercase tracking-wider mt-0.5 truncate">
                  TRUNG TÂM QUẢN TRỊ
                </span>
              </div>
            )}
          </a>

          {!isCollapsed && (
            <div className="flex items-center gap-1 shrink-0">
              <NotificationBell align="left" />
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => setIsCollapsed(true)}
                aria-label="Thu gọn thanh điều hướng"
                aria-expanded="true"
                title="Thu gọn sidebar"
                className="text-[#574239] hover:text-[#1B1C1A] hover:bg-[#FAF9F5] shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  left_panel_close
                </span>
              </Button>
            </div>
          )}
        </div>

        {/* Expand & Notification controls when collapsed */}
        {isCollapsed && (
          <div className="px-3 pt-3 flex flex-col items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              onClick={() => setIsCollapsed(false)}
              aria-label="Mở rộng thanh điều hướng"
              aria-expanded="false"
              title="Mở rộng sidebar"
              className="border-[#E5E2DA] bg-[#FAF9F5] text-[#574239] hover:text-[#1B1C1A]"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                left_panel_open
              </span>
            </Button>
            <NotificationBell align="left" />
          </div>
        )}

        {renderSidebarNav(false)}

        {/* Sidebar Footer: Admin Profile & Quick Account Menu */}
        <div className="p-3 border-t border-[#E5E2DA] bg-[#FAF9F5]/80 shrink-0 relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setIsAdminMenuOpen(!isAdminMenuOpen)}
            aria-expanded={isAdminMenuOpen}
            aria-haspopup="menu"
            aria-label="Tài khoản quản trị viên"
            title={isCollapsed ? `${currentUser?.name || 'Admin Nexus'} (ADMIN)` : undefined}
            className={`w-full flex items-center gap-2.5 p-2 rounded-xl border border-transparent hover:border-[#E5E2DA] hover:bg-white transition-all cursor-pointer group ${
              isCollapsed ? 'justify-center px-0' : 'justify-between'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#18181B] flex items-center justify-center text-white shrink-0 ring-1 ring-[#E5E2DA]">
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">person</span>
              </div>
              {!isCollapsed && (
                <div className="flex flex-col text-left min-w-0">
                  <span className="text-xs font-semibold text-[#1B1C1A] leading-tight truncate">
                    {currentUser?.name || 'System Admin'}
                  </span>
                  <span className="text-[10px] text-purple-700 font-bold uppercase tracking-wider font-mono leading-tight">
                    ADMIN
                  </span>
                </div>
              )}
            </div>
            {!isCollapsed && (
              <span
                className="material-symbols-outlined text-[18px] text-[#737373] group-hover:text-[#1B1C1A] shrink-0 transition-transform duration-150"
                aria-hidden="true"
              >
                {isAdminMenuOpen ? 'expand_more' : 'expand_less'}
              </span>
            )}
          </button>

          {isAdminMenuOpen && (
            <div
              role="menu"
              aria-label="Tùy chọn tài khoản quản trị"
              className={`absolute z-50 w-64 bg-white rounded-xl shadow-xl border border-[#E5E2DA] py-2 animate-in fade-in duration-150 font-nimbus ${
                isCollapsed ? 'left-full bottom-3 ml-2' : 'bottom-full left-3 right-3 mb-2 w-auto'
              }`}
            >
              <div className="px-4 py-3 border-b border-[#F0ECE1]">
                <p className="text-sm font-bold text-[#1B1C1A] truncate">{currentUser?.name || 'System Admin'}</p>
                <p className="text-xs text-[#574239] truncate font-mono mt-0.5">{currentUser?.email || 'admin@nexus.io'}</p>
                <Badge className="mt-1.5 px-2 py-0.5 rounded text-[11px] font-bold bg-purple-100 text-purple-700 border border-purple-200 uppercase">
                  Quản Trị Viên
                </Badge>
              </div>
              <a
                role="menuitem"
                href="/marketplace"
                onClick={(e) => handleNavClick(e, '/marketplace')}
                className="flex items-center gap-3 px-4 py-2.5 text-xs font-medium text-[#434343] hover:text-[#1B1C1A] hover:bg-[#FAF9F5] transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px] text-[#737373]" aria-hidden="true">storefront</span>
                <span>Xem Sàn Giao Dịch</span>
              </a>
              <a
                role="menuitem"
                href="/profile"
                onClick={(e) => handleNavClick(e, '/profile')}
                className="flex items-center gap-3 px-4 py-2.5 text-xs font-medium text-[#434343] hover:text-[#1B1C1A] hover:bg-[#FAF9F5] transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px] text-[#737373]" aria-hidden="true">account_circle</span>
                <span>Hồ Sơ Quản Trị</span>
              </a>
              <div className="h-px bg-[#F0ECE1] my-1"></div>
              <button
                role="menuitem"
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-xs text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer text-left font-semibold"
              >
                <span className="material-symbols-outlined text-[18px] text-rose-600" aria-hidden="true">logout</span>
                <span>Đăng Xuất</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile-only Sticky Top Bar (< lg) */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#FAF9F5]/95 backdrop-blur-md border-b border-[#E5E2DA] font-nimbus">
        <div className="px-4 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setIsMobileMenuOpen(true)}
              className="text-[#434343] hover:text-[#1B1C1A] hover:bg-[#F4F1EA]"
              aria-label="Mở menu điều hướng quản trị"
              aria-expanded={isMobileMenuOpen}
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                menu
              </span>
            </Button>

            <a
              href="/admin"
              onClick={(e) => handleNavClick(e, '/admin', 'dashboard')}
              className="flex items-center gap-2 shrink-0"
            >
              <div className="w-7 h-7 rounded-lg bg-[#18181B] flex items-center justify-center text-white font-bold text-xs">
                N
              </div>
              <span className="text-sm font-black text-[#1B1C1A] truncate">{activeLinkLabel}</span>
            </a>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <NotificationBell />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-label="Mở tài khoản quản trị"
              className="rounded-full"
            >
              <div className="w-7 h-7 rounded-full bg-[#18181B] flex items-center justify-center text-white">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">person</span>
              </div>
            </Button>
          </div>
        </div>
      </header>

      {/* Mobile Slide-Over Left Navigation Drawer */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden font-nimbus"
          role="dialog"
          aria-modal="true"
          aria-label="Menu điều hướng quản trị"
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 left-0 w-80 max-w-[85vw] bg-white shadow-2xl border-r border-[#E5E2DA] flex flex-col animate-in slide-in-from-left duration-200">
            <div className="h-14 px-4 border-b border-[#E5E2DA] flex items-center justify-between bg-[#FAF9F5]">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-[#18181B] flex items-center justify-center text-white font-bold text-xs">
                  N
                </div>
                <span className="text-sm font-black text-[#1B1C1A]">NEXUS ADMIN</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label="Đóng menu điều hướng"
                className="text-[#574239] hover:text-[#1B1C1A]"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
              </Button>
            </div>
            {renderSidebarNav(true)}
          </div>
        </div>
      )}
    </>
  )
}
