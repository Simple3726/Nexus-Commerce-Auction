import { useState, useEffect } from 'react'
import { ROLES, getDefaultRouteForRole, setWorkspaceMode, getAuthUser } from '../../utils/auth'
import { authApi, clearAuthCookies, refreshUserSession } from '../../api/auth'
import { clearApiCache } from '../../api/client'
import { resetReduxStore } from '../../store'

function getRoleLabel(role) {
  switch (role) {
    case ROLES.ADMIN:
      return 'Quản trị viên'
    case ROLES.SELLER:
      return 'Người bán'
    case 'MODERATOR':
      return 'Điều phối viên'
    case 'GUEST':
      return 'Khách'
    case ROLES.BUYER:
    default:
      return 'Người mua'
  }
}

function getRestrictedAreaLabel(path, targetRole) {
  const normalizedPath = String(path || '').toLowerCase()
  if (normalizedPath.startsWith('/seller') || targetRole === ROLES.SELLER) {
    return 'Kênh Người bán'
  }
  if (normalizedPath.startsWith('/admin') || targetRole === ROLES.ADMIN) {
    return 'Trang Quản trị'
  }
  return 'khu vực này'
}

export default function AccessDeniedPage({
  currentRole = 'BUYER',
  requiredRole = 'ADMIN',
  currentPath = window.location.pathname,
  userEmail = '',
}) {
  const roleName = (currentRole || 'BUYER').toUpperCase()
  const targetRole = (requiredRole || 'ADMIN').toUpperCase()
  const homeRoute = getDefaultRouteForRole(roleName)
  const areaLabel = getRestrictedAreaLabel(currentPath, targetRole)
  const showSellerSync = targetRole === 'SELLER' && roleName === 'BUYER'

  const [isSyncing, setIsSyncing] = useState(
    () => roleName === 'BUYER' && targetRole === 'SELLER'
  )
  const [syncMessage, setSyncMessage] = useState('')
  const [syncSuccess, setSyncSuccess] = useState(false)

  // Auto-sync token if newly approved seller lands on 403
  useEffect(() => {
    let mounted = true
    if (roleName === 'BUYER' && targetRole === 'SELLER') {
      refreshUserSession()
        .then((ok) => {
          if (!mounted) return
          setIsSyncing(false)
          if (ok) {
            const freshUser = getAuthUser()
            if (freshUser && (freshUser.role === ROLES.SELLER || freshUser.role === 'SELLER')) {
              setSyncSuccess(true)
              setWorkspaceMode(ROLES.SELLER)
              setTimeout(() => {
                if (window.nexusNavigate) {
                  window.nexusNavigate(currentPath || '/seller/dashboard')
                } else {
                  window.location.assign(currentPath || '/seller/dashboard')
                }
              }, 400)
            }
          }
        })
        .catch(() => {
          if (mounted) setIsSyncing(false)
        })
    }
    return () => {
      mounted = false
    }
  }, [roleName, targetRole, currentPath])

  const handleManualSync = async (e) => {
    if (e) e.preventDefault()
    setIsSyncing(true)
    setSyncMessage('')
    try {
      const ok = await refreshUserSession()
      const freshUser = getAuthUser()
      if (ok && freshUser && (freshUser.role === ROLES.SELLER || freshUser.role === 'SELLER')) {
        setSyncSuccess(true)
        setSyncMessage('Cập nhật quyền thành công! Đang đưa bạn vào Kênh Người bán...')
        setWorkspaceMode(ROLES.SELLER)
        setTimeout(() => {
          if (window.nexusNavigate) {
            window.nexusNavigate(currentPath || '/seller/dashboard')
          } else {
            window.location.assign(currentPath || '/seller/dashboard')
          }
        }, 500)
      } else {
        setSyncMessage(
          'Tài khoản của bạn hiện chưa được kích hoạt quyền Người bán. Nếu hồ sơ vừa được duyệt, vui lòng đăng xuất rồi đăng nhập lại để cập nhật.'
        )
      }
    } catch {
      setSyncMessage(
        'Không thể cập nhật tự động lúc này. Vui lòng đăng xuất rồi đăng nhập lại.'
      )
    } finally {
      setIsSyncing(false)
    }
  }

  const handleReturnHome = (e) => {
    e.preventDefault()
    if (window.nexusNavigate) {
      window.nexusNavigate(homeRoute)
    } else {
      window.location.assign(homeRoute)
    }
  }

  const handleSwitchAccount = async (e) => {
    e.preventDefault()
    try {
      await authApi.logout()
    } catch {
      clearAuthCookies()
    } finally {
      clearApiCache()
      resetReduxStore()
      window.dispatchEvent(new CustomEvent('nexus_auth_changed', { detail: null }))
      window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: null }))
      if (window.nexusNavigate) {
        window.nexusNavigate('/login')
      } else {
        window.location.assign('/login')
      }
    }
  }

  const getRoleBadgeColor = (role) => {
    switch (role) {
      case ROLES.ADMIN:
        return 'bg-purple-100 text-purple-700 border-purple-200'
      case ROLES.SELLER:
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case ROLES.BUYER:
      default:
        return 'bg-emerald-100 text-emerald-700 border-emerald-200'
    }
  }

  const getRequiredRoleBadgeColor = (role) => {
    switch (role) {
      case ROLES.ADMIN:
        return 'bg-rose-100 text-rose-700 border-rose-200'
      case ROLES.SELLER:
        return 'bg-amber-100 text-amber-700 border-amber-200'
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200'
    }
  }

  return (
    <div className="min-h-screen bg-[#FDFBF7] text-[#1b1c1a] flex flex-col justify-between selection:bg-orange-100 font-sans">
      {/* Top Brand Bar */}
      <header className="w-full border-b border-[#efeeea] bg-white/80 backdrop-blur-md px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#000000] flex items-center justify-center text-white shadow-xs">
            <span className="material-symbols-outlined text-[18px]">gavel</span>
          </div>
          <span className="font-bold tracking-tight text-lg text-[#1b1c1a]">NEXUS</span>
          <span className="text-xs text-[#8a7f79] border-l border-slate-200 pl-2 ml-1">
            Hỗ trợ Truy cập
          </span>
        </div>

        <button
          onClick={handleSwitchAccount}
          className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px] shrink-0">logout</span>
          <span>Đăng xuất</span>
        </button>
      </header>

      {/* Main Forbidden Center Card */}
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-xl w-full bg-white rounded-2xl border border-[#edebe6] shadow-xl p-8 sm:p-10 text-center relative overflow-hidden">
          {/* Subtle Ambient Background Accent */}
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-72 h-32 bg-rose-500/5 blur-3xl pointer-events-none rounded-full" />

          {/* Security Icon Ring */}
          <div className="mx-auto w-20 h-20 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shadow-sm mb-6">
            <span className="material-symbols-outlined text-[38px]">gpp_bad</span>
          </div>

          {/* Status Pill & Heading */}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold tracking-wide mb-3">
            <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse"></span>
            Không đủ quyền truy cập
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1b1c1a] tracking-tight mb-3">
            Khu vực hạn chế quyền truy cập
          </h1>

          <p className="text-sm text-[#6f6762] leading-relaxed mb-6">
            Tài khoản hiện tại của bạn chưa có quyền truy cập vào{' '}
            <span className="font-semibold text-[#1b1c1a]">{areaLabel}</span>.
          </p>

          {/* Role Comparison Card */}
          <div className="bg-[#FAF9F5] border border-[#efeeea] rounded-xl p-4 mb-6 grid grid-cols-2 gap-3 text-left">
            <div className="border-r border-[#efeeea] pr-3">
              <span className="text-[11px] font-semibold text-[#8a7f79] uppercase tracking-wider block mb-1">
                Tài khoản hiện tại
              </span>
              <div className="flex items-center gap-1.5">
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-md text-xs font-bold border ${getRoleBadgeColor(
                    roleName
                  )}`}
                >
                  {getRoleLabel(roleName)}
                </span>
              </div>
              {userEmail && (
                <span className="text-[11px] text-slate-500 truncate block mt-1.5">
                  {userEmail}
                </span>
              )}
            </div>

            <div className="pl-2">
              <span className="text-[11px] font-semibold text-[#8a7f79] uppercase tracking-wider block mb-1">
                Quyền cần có
              </span>
              <div className="flex items-center gap-1.5">
                <span
                  className={`inline-block px-2.5 py-0.5 rounded-md text-xs font-bold border ${getRequiredRoleBadgeColor(
                    targetRole
                  )}`}
                >
                  {getRoleLabel(targetRole)}
                </span>
              </div>
              <span className="text-[11px] text-slate-500 block mt-1.5">
                Dành cho tài khoản được cấp quyền
              </span>
            </div>
          </div>

          {/* Quick Notice if User is awaiting Seller activation */}
          {showSellerSync && (
            <div className="mb-6 p-4 rounded-xl bg-amber-50/80 border border-amber-200/80 text-left">
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-amber-600 text-[20px] mt-0.5 shrink-0">
                  storefront
                </span>
                <div className="text-xs text-amber-900 leading-relaxed">
                  <p className="font-bold text-amber-950 mb-0.5">
                    Hồ sơ mở gian hàng của bạn vừa được phê duyệt?
                  </p>
                  <p className="text-amber-800">
                    Quyền bán hàng của bạn có thể chưa kịp cập nhật trên trình duyệt này. Hãy nhấn{' '}
                    <strong>Cập nhật quyền truy cập</strong> bên dưới để vào Kênh Người bán ngay,
                    hoặc đăng xuất rồi đăng nhập lại.
                  </p>
                </div>
              </div>
              {syncMessage && (
                <div
                  className={`mt-3 p-2.5 rounded-lg text-xs font-medium border ${
                    syncSuccess
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}
                >
                  {syncMessage}
                </div>
              )}
            </div>
          )}

          {/* Action CTAs */}
          <div className="flex flex-col gap-3 w-full">
            {showSellerSync && (
              <button
                type="button"
                onClick={handleManualSync}
                disabled={isSyncing || syncSuccess}
                className="w-full px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-md transition-all duration-150 flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <span className={`material-symbols-outlined text-[18px] shrink-0 ${isSyncing ? 'animate-spin' : ''}`}>
                  {isSyncing ? 'sync' : syncSuccess ? 'check_circle' : 'published_with_changes'}
                </span>
                <span>
                  {isSyncing
                    ? 'Đang cập nhật...'
                    : syncSuccess
                    ? 'Đã kích hoạt Người bán!'
                    : 'Cập nhật quyền truy cập'}
                </span>
              </button>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
              <button
                onClick={handleReturnHome}
                className="w-full px-4 py-2.5 rounded-xl bg-[#E46E2E] hover:bg-[#cf5f22] text-white font-semibold text-sm shadow-md transition-all duration-150 flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px] shrink-0">home</span>
                <span>
                  {roleName === ROLES.ADMIN
                    ? 'Quay lại Trang quản trị'
                    : roleName === ROLES.SELLER
                    ? 'Quay lại Kênh người bán'
                    : 'Quay lại Sàn giao dịch'}
                </span>
              </button>

              <button
                onClick={handleSwitchAccount}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 hover:border-slate-400 bg-white hover:bg-slate-50 text-slate-700 font-medium text-sm transition-all duration-150 flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px] shrink-0">switch_account</span>
                <span>Đổi tài khoản khác</span>
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Minimal Footer */}
      <footer className="w-full border-t border-[#efeeea] py-4 text-center text-xs text-[#8a7f79]">
        NEXUS · Nếu bạn cho rằng đây là nhầm lẫn, vui lòng liên hệ bộ phận hỗ trợ.
      </footer>
    </div>
  )
}
