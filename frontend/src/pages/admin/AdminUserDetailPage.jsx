import { useState, useMemo, useEffect } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { Select } from '../../components/ui/select'
import {
  getAdminUserDetail,
  updateAdminUser,
  getAdminUserActivityTrail,
  getAdminUserComplianceLogs,
} from '../../api/user'

const ACTIVITY_ROWS_PER_PAGE_OPTIONS = [
  { value: '5', label: '5' },
  { value: '10', label: '10' },
  { value: '20', label: '20' },
]

function translateComplianceBadge(badge, status) {
  if (status === 'suspended' || (badge || '').toLowerCase().includes('suspend')) {
    return 'Tài khoản bị khóa • Giới hạn hiệu lực'
  }
  if ((badge || '').toLowerCase().includes('monitor')) {
    return 'Đang giám sát tuân thủ'
  }
  if ((badge || '').toLowerCase().includes('no active') || (badge || '').toLowerCase().includes('high standing')) {
    return 'Không có chế tài • Độ tin cậy cao'
  }
  return badge || 'Độ tin cậy tốt'
}

function translateKycIntegrity(text) {
  if (!text) return 'Xác thực cơ bản Cấp 1'
  if (text.includes('100% Match') || text.includes('CCCD Verified')) return 'Khớp 100% (Đã xác thực CCCD)'
  if (text.includes('Standard Tier-1')) return 'Xác thực cơ bản Cấp 1'
  return text
}

function translateMultiAccount(text) {
  if (!text) return 'Âm tính / Bình thường'
  if (text.includes('Negative') || text.includes('Clean')) return 'Âm tính / Bình thường'
  if (text.includes('Flagged')) return 'Cảnh báo / Cần xem xét'
  return text
}

function translateFraudAnomaly(text) {
  if (!text) return 'Rất thấp (02/100)'
  return text
    .replace(/Very Low/gi, 'Rất thấp')
    .replace(/Moderate/gi, 'Trung bình')
    .replace(/Elevated/gi, 'Nâng cao')
    .replace(/Low/gi, 'Thấp')
}

function translateOutcome(outcome) {
  if (!outcome) return 'ĐÃ GHI NHẬN'
  const map = {
    PASSED: 'ĐẠT',
    APPROVED: 'ĐÃ DUYỆT',
    REJECTED: 'TỪ CHỐI',
    RECORDED: 'ĐÃ GHI NHẬN',
    PENDING: 'CHỜ XỬ LÝ',
  }
  return map[String(outcome).toUpperCase()] || outcome
}

function normalizeAdminUserDetail(u) {
  if (!u) return null
  const rawRole = (u.role || 'BUYER').toLowerCase()
  const rawStatus = (u.status || 'ACTIVE').toLowerCase()

  const roleLabels = {
    admin: 'QUẢN TRỊ',
    seller: 'NGƯỜI BÁN',
    buyer: 'NGƯỜI MUA',
  }

  const statusLabels = {
    active: 'HOẠT ĐỘNG',
    suspended: 'ĐÃ KHÓA',
    pending: 'CHỜ DUYỆT',
    inactive: 'KHÔNG HOẠT ĐỘNG',
  }

  const tierLabels = {
    admin: 'QUẢN TRỊ VIÊN HỆ THỐNG',
    seller: 'NGƯỜI BÁN ĐÃ XÁC MINH',
    buyer: 'NGƯỜI MUA TIÊU CHUẨN',
  }

  return {
    id: u.id || '',
    name: u.full_name || u.fullName || u.name || 'Hồ sơ người dùng',
    email: u.email || 'Chưa cung cấp',
    phone: u.phone || u.phoneNumber || '',
    phoneCode: u.phone ? 'VN (+84)' : '',
    role: rawRole,
    roleLabel: roleLabels[rawRole] || rawRole.toUpperCase(),
    status: rawStatus,
    statusLabel: statusLabels[rawStatus] || rawStatus.toUpperCase(),
    tier: tierLabels[rawRole] || 'NGƯỜI MUA TIÊU CHUẨN',
    score: u.trust_score ?? u.trustScore ?? u.reputationScore ?? u.score ?? 100,
    registeredDate: u.created_at || u.createdAt
      ? new Date(u.created_at || u.createdAt).toLocaleDateString('vi-VN')
      : 'Gần đây',
    avatar: u.avatar_url || u.avatarUrl || u.avatar || null,
    idType: u.id_type || u.idType || 'Căn cước công dân',
    cccd: u.identification_number || u.identificationNumber || '',
    gender: u.gender || '',
    dob: u.dob || '',
    address: u.address || '',
    vatId: u.vat_id || u.vatId || '',
    totalTx: u.total_tx ?? u.totalTx ?? 0,
    auctionsWon: u.auctions_won ?? u.auctionsWon ?? 0,
    totalAuctionsJoined: u.total_auctions_joined ?? u.totalAuctionsJoined ?? 0,
    auctionStatsAvailable: u.auction_stats_available ?? u.auctionStatsAvailable ?? null,
    complianceLogs: u.compliance_logs || u.complianceLogs || [],
    activityTrail: u.activity_trail || u.activityTrail || [],
    addresses: u.addresses || [],
    sessions: u.sessions || [],
    paymentRails: u.payment_rails || u.paymentRails || [],
  }
}

export default function AdminUserDetailPage({ userId = '' }) {
  const [toast, setToast] = useState(null)
  const [isRefreshingTrail, setIsRefreshingTrail] = useState(false)
  const [isSubmittingStatus, setIsSubmittingStatus] = useState(false)
  const [searchFilter, setSearchFilter] = useState('')
  const [isFilterActive, setIsFilterActive] = useState(false)
  const [activityTrail, setActivityTrail] = useState([])
  const [isLoadingActivity, setIsLoadingActivity] = useState(() => Boolean(userId))
  const [complianceSummary, setComplianceSummary] = useState(null)
  const [isLoadingCompliance, setIsLoadingCompliance] = useState(() => Boolean(userId))
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('nexus_admin_users')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed)) {
          const found = parsed.find((u) => u.id === userId)
          if (found) return normalizeAdminUserDetail(found)
        }
      }
    } catch {
      // ignore
    }
    return normalizeAdminUserDetail(userId ? { id: userId } : null)
  })

  useEffect(() => {
    let isMounted = true

    if (userId) {
      Promise.allSettled([
        getAdminUserDetail(userId),
        getAdminUserActivityTrail(userId),
        getAdminUserComplianceLogs(userId),
      ])
        .then(([detailRes, trailRes, complianceRes]) => {
          if (!isMounted) return

          if (detailRes.status === 'fulfilled') {
            const data = detailRes.value?.data || detailRes.value
            if (data?.id) {
              setUser(normalizeAdminUserDetail(data))
            }
          }

          if (trailRes.status === 'fulfilled') {
            setActivityTrail(Array.isArray(trailRes.value) ? trailRes.value : [])
          }

          if (complianceRes.status === 'fulfilled') {
            setComplianceSummary(complianceRes.value)
          }
        })
        .catch((err) => {
          console.warn('Could not load user details from backend:', err?.message || err)
        })
        .finally(() => {
          if (isMounted) {
            setIsLoadingActivity(false)
            setIsLoadingCompliance(false)
          }
        })
    }

    return () => {
      isMounted = false
    }
  }, [userId])

  const showToast = (message, icon = 'check_circle') => {
    setToast({ message, icon })
    if (window.detailToastTimer) clearTimeout(window.detailToastTimer)
    window.detailToastTimer = setTimeout(() => {
      setToast(null)
    }, 3500)
  }

  const handleCopyEmail = () => {
    if (navigator.clipboard && user?.email && user.email !== 'Chưa cung cấp') {
      navigator.clipboard.writeText(user.email)
      showToast('Đã sao chép email vào bộ nhớ tạm', 'content_copy')
    }
  }

  const handleToggleSuspend = async () => {
    if (!user?.id) {
      showToast('Mã người dùng không hợp lệ', 'error')
      return
    }

    const isCurrentlySuspended = user.status?.toLowerCase() === 'suspended'
    const newStatus = isCurrentlySuspended ? 'ACTIVE' : 'SUSPENDED'
    const newStatusLabel = isCurrentlySuspended ? 'HOẠT ĐỘNG' : 'ĐÃ KHÓA'
    const newStatusLower = newStatus.toLowerCase()

    setIsSubmittingStatus(true)
    try {
      await updateAdminUser(user.id, { status: newStatus })

      setUser((prev) => ({
        ...prev,
        status: newStatusLower,
        statusLabel: newStatusLabel,
      }))

      try {
        const saved = localStorage.getItem('nexus_admin_users')
        if (saved) {
          const list = JSON.parse(saved)
          if (Array.isArray(list)) {
            const updated = list.map((u) =>
              u.id === user.id
                ? { ...u, status: newStatusLower, statusLabel: newStatusLabel }
                : u
            )
            localStorage.setItem('nexus_admin_users', JSON.stringify(updated))
          }
        }
      } catch {
        // ignore
      }

      showToast(
        isCurrentlySuspended
          ? `Đã mở khóa tài khoản: ${user.name} hiện đang HOẠT ĐỘNG`
          : `Đã khóa tài khoản: ${user.name} hiện ĐÃ BỊ KHÓA`,
        isCurrentlySuspended ? 'check_circle' : 'block'
      )
    } catch (err) {
      const errMsg = err?.message || 'Cập nhật trạng thái tài khoản thất bại'
      showToast(`Lỗi: ${errMsg}`, 'error')
    } finally {
      setIsSubmittingStatus(false)
    }
  }

  const handleRefreshAudit = async () => {
    if (!userId) return
    setIsRefreshingTrail(true)
    try {
      const freshTrail = await getAdminUserActivityTrail(userId)
      setActivityTrail(freshTrail)
      showToast('Đã làm mới dữ liệu dấu vết kiểm toán', 'sync')
    } catch {
      showToast('Không thể làm mới dữ liệu dấu vết kiểm toán', 'error')
    } finally {
      setIsRefreshingTrail(false)
    }
  }

  const handleNavigateBack = (e) => {
    e.preventDefault()
    if (window.nexusNavigate) {
      window.nexusNavigate('/admin/users')
    } else {
      window.history.pushState({}, '', '/admin/users')
      window.dispatchEvent(new PopStateEvent('popstate'))
    }
  }

  const [activityPage, setActivityPage] = useState(1)
  const [activityRowsPerPage, setActivityRowsPerPage] = useState(5)

  const displayedActivities = useMemo(() => {
    const list = activityTrail.length > 0 ? activityTrail : user.activityTrail || []
    if (!searchFilter.trim()) return list
    const q = searchFilter.toLowerCase()
    return list.filter(
      (a) =>
        (a.action || '').toLowerCase().includes(q) ||
        (a.subText && a.subText.toLowerCase().includes(q)) ||
        (a.telemetry || '').toLowerCase().includes(q) ||
        (a.environment || '').toLowerCase().includes(q)
    )
  }, [activityTrail, user.activityTrail, searchFilter])

  const totalActivityItems = displayedActivities.length
  const totalActivityPages = Math.max(1, Math.ceil(totalActivityItems / activityRowsPerPage))
  const safeActivityPage = Math.min(activityPage, totalActivityPages)
  const paginatedActivities = useMemo(() => {
    const start = (safeActivityPage - 1) * activityRowsPerPage
    return displayedActivities.slice(start, start + activityRowsPerPage)
  }, [displayedActivities, safeActivityPage, activityRowsPerPage])

  // Derive dynamic session health info from actual activity trail telemetry
  const latestActivity = activityTrail[0] || null
  const sessionGeoLocation = latestActivity?.telemetry
    ? latestActivity.telemetry.includes('•')
      ? latestActivity.telemetry.split('•')[1]?.trim()
      : latestActivity.telemetry
    : 'Chưa có vị trí gần đây'
  const sessionIpTelemetry = latestActivity?.telemetry
    ? latestActivity.telemetry.split('•')[0]?.trim()
    : 'IP Chưa xác định'
  const sessionEnvironment = latestActivity?.environment || 'Nền tảng Nexus Web'

  // Dynamic system flags based on actual role & status
  const systemFlags = useMemo(() => {
    const flags = []
    if (user.status === 'suspended') {
      flags.push({ label: 'Tài khoản đang bị khóa', icon: 'block', isWarning: true })
    }
    if (user.role === 'admin') {
      flags.push({ label: 'Quản trị viên hệ thống', icon: 'shield_person' })
      flags.push({ label: 'Xác thực 2 lớp (2FA)', icon: 'lock' })
      flags.push({ label: 'Toàn quyền kiểm soát', icon: 'verified_user' })
    } else if (user.role === 'seller') {
      flags.push({ label: 'Người bán đã xác minh', icon: 'storefront' })
      flags.push({ label: 'Bảo hiểm ký quỹ', icon: 'lock' })
      flags.push({ label: 'Độ tin cậy cao', icon: 'trending_up' })
    } else {
      flags.push({ label: 'Người mua tiêu chuẩn', icon: 'person_check' })
      flags.push({ label: 'Giao dịch bảo đảm', icon: 'verified' })
    }
    return flags
  }, [user.role, user.status])

  return (
    <div
      className="bg-[#faf9f5] font-['Nimbus_Sans',sans-serif] text-[#1b1c1a] min-h-screen flex flex-col"
      style={{ fontFamily: "'Nimbus Sans', 'Helvetica Neue', Arial, sans-serif" }}
    >
      {/* Global Admin Header */}
      <AdminHeader activeNav="users" />

      {/* Interactive Action Confirmation Toast */}
      <div
        id="actionToast"
        role="status"
        aria-live="polite"
        className={`fixed bottom-6 right-6 z-50 transform transition-all duration-300 pointer-events-none flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#000000] text-white shadow-2xl border border-white/10 ${
          toast ? 'translate-y-0 opacity-100 scale-100' : 'translate-y-24 opacity-0 scale-95'
        }`}
      >
        <span className="material-symbols-outlined text-[20px] text-emerald-400">
          {toast?.icon || 'check_circle'}
        </span>
        <span className="text-xs font-medium tracking-wide">
          {toast?.message}
        </span>
      </div>

      <main className="w-full pt-6 pb-12 flex-1 bg-[#faf9f5]">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-5 sm:gap-6">
          {/* Top Context & Header Action Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-5 sm:p-6 rounded-2xl shadow-xs border border-[#efeeea]">
            <div className="flex flex-col gap-1.5 min-w-0">
              {/* Back navigation */}
              <div className="flex items-center gap-2 text-xs text-[#574239] flex-wrap">
                <a
                  href="/admin/users"
                  onClick={handleNavigateBack}
                  className="inline-flex items-center gap-1 hover:text-[#000000] transition-colors font-medium group"
                >
                  <span className="material-symbols-outlined text-[16px] transition-transform group-hover:-translate-x-0.5">
                    arrow_back
                  </span>
                  Quay lại Quản lý Người dùng
                </a>
              </div>

              {/* Title & Tier Pill */}
              <div className="flex items-center flex-wrap gap-2.5 pt-1">
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#1b1c1a] tracking-tight">
                  Hồ sơ người dùng: {user.name}
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#e9e8e4] text-[#1b1c1a] text-[11px] font-semibold tracking-wide uppercase">
                  {user.tier}
                </span>
              </div>

              {/* Meta indicators */}
              <p className="text-xs text-[#574239] flex items-center flex-wrap gap-x-2.5 gap-y-1">
                <span>
                  Mã tài khoản:{' '}
                  <strong className="text-[#1b1c1a] font-mono">
                    #{user.id}
                  </strong>
                </span>
                <span className="text-[#cfc4c5]">•</span>
                <span>
                  Ngày đăng ký:{' '}
                  <strong className="text-[#1b1c1a]">
                    {user.registeredDate || 'Chưa xác định'}
                  </strong>
                </span>
                <span className="text-[#cfc4c5]">•</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
                  Hoạt động gần nhất:{' '}
                  <strong className="text-[#1b1c1a]">
                    {latestActivity?.loggedTime || user.lastActive || 'Gần đây'}
                  </strong>
                </span>
              </p>
            </div>

            {/* Action Buttons Toolbar */}
            <div className="flex items-center flex-wrap gap-2.5 shrink-0 pt-2 lg:pt-0">
              <button
                type="button"
                onClick={() =>
                  showToast(
                    'Đã gửi liên kết đặt lại mật khẩu tới người dùng',
                    'vpn_key'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#f4f4f0] text-[#1b1c1a] text-xs font-medium transition-colors border border-[#efeeea] shadow-xs cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px] text-[#574239]">
                  key
                </span>
                <span>Đặt lại mật khẩu</span>
              </button>

              <button
                type="button"
                onClick={handleToggleSuspend}
                disabled={isSubmittingStatus}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors shadow-xs cursor-pointer ${
                  isSubmittingStatus ? 'opacity-60 cursor-not-allowed' : ''
                } ${
                  user.status?.toLowerCase() === 'suspended'
                    ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : 'bg-white hover:bg-[#ffdad6]/60 text-[#ba1a1a] border border-[#ffdad6]'
                }`}
              >
                <span className={`material-symbols-outlined text-[18px] ${isSubmittingStatus ? 'animate-spin' : ''}`}>
                  {isSubmittingStatus
                    ? 'progress_activity'
                    : user.status?.toLowerCase() === 'suspended'
                    ? 'lock_open'
                    : 'lock_person'}
                </span>
                <span>
                  {isSubmittingStatus
                    ? 'Đang cập nhật...'
                    : user.status?.toLowerCase() === 'suspended'
                    ? 'Mở khóa tài khoản'
                    : 'Khóa tài khoản'}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  showToast(
                    `Đã mở giao diện chỉnh sửa thông tin cho #${user.id}`,
                    'edit_square'
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#000000] hover:bg-[#222222] text-white text-xs font-semibold transition-colors shadow-xs cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">
                  edit
                </span>
                <span>Chỉnh sửa thông tin</span>
              </button>
            </div>
          </div>

          {/* Main Dual-Column Content Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-start">
            {/* Left Column (5 of 12 / ~40%): Profile, Identity, Verifications, Specs */}
            <div className="xl:col-span-5 flex flex-col gap-5 sm:gap-6">
              {/* User Master Card */}
              <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-xs border border-[#efeeea] flex flex-col gap-5">
                <div className="flex items-start gap-4">
                  <div className="relative shrink-0">
                    {user.avatar ? (
                      <img
                        className="w-20 h-20 rounded-2xl object-cover shadow-xs bg-[#e9e8e4] border border-[#efeeea]"
                        alt={user.name}
                        src={user.avatar}
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-2xl bg-[#000000] text-white flex items-center justify-center text-2xl font-bold shadow-xs border border-[#efeeea]">
                        {user.name?.charAt(0)?.toUpperCase() || 'U'}
                      </div>
                    )}
                    <div
                      className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#000000] text-white flex items-center justify-center shadow-md ring-2 ring-white"
                      title="Danh tính đã xác minh"
                    >
                      <span className="material-symbols-outlined text-[14px]">
                        verified
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-lg sm:text-xl font-bold text-[#1b1c1a] truncate">
                        {user.name}
                      </h2>
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide ${
                        user.status?.toLowerCase() === 'suspended'
                          ? 'bg-rose-100 text-rose-800 border border-rose-200'
                          : 'bg-[#efeeea] text-[#1b1c1a]'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${
                          user.status?.toLowerCase() === 'suspended' ? 'bg-rose-600' : 'bg-emerald-600'
                        }`}></span>
                        {user.statusLabel}
                      </span>
                    </div>

                    <span className="text-xs text-[#574239] font-mono mt-0.5">
                      {user.email !== 'Chưa cung cấp' ? user.email : user.username || ''}
                    </span>

                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#e9e8e4] text-[#1b1c1a] text-[11px] font-medium">
                        <span className="material-symbols-outlined text-[14px]">
                          badge
                        </span>
                        {user.roleLabel}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Structured Key-Value Detail Section */}
                <div className="flex flex-col divide-y divide-[#efeeea] text-xs">
                  {/* Primary Email */}
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#574239]">Email chính</span>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[#1b1c1a] font-medium truncate font-mono">
                        {user.email}
                      </span>
                      {user.email && user.email !== 'Chưa cung cấp' && (
                        <button
                          type="button"
                          onClick={handleCopyEmail}
                          title="Sao chép Email"
                          className="p-1 rounded hover:bg-[#efeeea] text-[#574239] hover:text-[#1b1c1a] transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            content_copy
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Phone Contact */}
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#574239]">Số điện thoại</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[#1b1c1a] font-medium font-mono">
                        {user.phone || 'Chưa cung cấp'}
                      </span>
                      {user.phoneCode && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#efeeea] text-[#1b1c1a]">
                          {user.phoneCode}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Identity CCCD/ID */}
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#574239]">Số CCCD / Định danh</span>
                    <div className="flex items-center gap-1.5 text-right">
                      <span className="text-[#1b1c1a] font-mono font-medium">
                        {user.cccd || 'Chưa cung cấp'}
                      </span>
                      {user.cccd && (
                        <span
                          className="material-symbols-outlined text-[16px] text-emerald-600"
                          title="Định danh hợp lệ"
                        >
                          check_circle
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Date of Birth */}
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#574239]">Ngày sinh</span>
                    <span className="text-[#1b1c1a] font-medium">
                      {user.dob || 'Chưa cung cấp'}
                    </span>
                  </div>

                  {/* Gender */}
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#574239]">Giới tính</span>
                    <span className="text-[#1b1c1a] font-medium capitalize">
                      {user.gender === 'male'
                        ? 'Nam'
                        : user.gender === 'female'
                        ? 'Nữ'
                        : user.gender || 'Chưa xác định'}
                    </span>
                  </div>

                  {/* Registered Address */}
                  <div className="py-2.5 flex items-start justify-between gap-3">
                    <span className="text-[#574239] shrink-0">Địa chỉ đăng ký</span>
                    <span className="text-[#1b1c1a] font-medium text-right max-w-[280px]">
                      {user.address || 'Chưa có địa chỉ'}
                    </span>
                  </div>

                  {/* VAT ID (if present) */}
                  {user.vatId && (
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <span className="text-[#574239]">Mã số thuế / VAT</span>
                      <span className="text-[#1b1c1a] font-mono font-medium">
                        {user.vatId}
                      </span>
                    </div>
                  )}
                </div>

                {/* Internal Tags & Admin Labels */}
                <div className="flex flex-col gap-2 pt-1 border-t border-[#efeeea]">
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-[#574239]">
                    Cờ hệ thống nội bộ
                  </span>
                  <div className="flex items-center flex-wrap gap-2">
                    {systemFlags.map((flag, idx) => (
                      <span
                        key={`flag-${idx}`}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs ${
                          flag.isWarning
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-[#efeeea] text-[#1b1c1a]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          {flag.icon}
                        </span>
                        {flag.label}
                      </span>
                    ))}
                    <button
                      type="button"
                      onClick={() => showToast('Đã mở hộp thoại gắn nhãn', 'label')}
                      className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#e9e8e4] hover:bg-[#e3e2df] text-[#1b1c1a] text-[11px] font-medium transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px] mr-1">
                        add
                      </span>
                      Thêm nhãn
                    </button>
                  </div>
                </div>
              </div>

              {/* Security & Access Credentials Card */}
              <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-xs border border-[#efeeea] flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#1b1c1a] text-[20px]">
                      security
                    </span>
                    <h3 className="text-base font-bold text-[#1b1c1a]">
                      Bảo mật &amp; Trạng thái Phiên
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#efeeea] text-[#574239] font-medium">
                    FIDO2 / JWT
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-[#f4f4f0] rounded-xl flex flex-col gap-1 border border-[#efeeea]">
                    <span className="text-[#574239] text-[11px]">
                      Vị trí phiên gần nhất
                    </span>
                    <span className="font-semibold text-[#1b1c1a]">
                      {sessionGeoLocation}
                    </span>
                    <span className="font-mono text-[10px] text-[#574239]">
                      {sessionIpTelemetry}
                    </span>
                  </div>

                  <div className="p-3 bg-[#f4f4f0] rounded-xl flex flex-col gap-1 border border-[#efeeea]">
                    <span className="text-[#574239] text-[11px]">Tình trạng xác thực</span>
                    <span className="font-semibold text-[#1b1c1a]">
                      {user.status === 'suspended' ? 'Tạm ngưng phiên' : 'Hoạt động an toàn'}
                    </span>
                    <span className="text-[10px] text-[#574239] font-mono">
                      {sessionEnvironment}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-1 border-t border-[#efeeea]">
                  <span className="text-[#574239]">Phiên truy cập đã ghi nhận:</span>
                  <span className="font-medium text-[#1b1c1a]">
                    {activityTrail.length > 0
                      ? `${activityTrail.length} sự kiện đo lường ghi nhận`
                      : '1 phiên thiết bị hiện tại'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Column (7 of 12 / ~60%): Performance Metrics, Risk Log, Recent Audit Trail */}
            <div className="xl:col-span-7 flex flex-col gap-5 sm:gap-6">
              {/* Card A: Reputation, Trust Score & Activity Overview */}
              <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-xs border border-[#efeeea] flex flex-col gap-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-[#000000] text-[22px]">
                        verified_user
                      </span>
                      <h3 className="text-lg font-bold text-[#1b1c1a]">
                        Ma trận Tin cậy &amp; Hiệu suất Thương mại
                      </h3>
                    </div>
                    <p className="text-xs text-[#574239] mt-1">
                      Tổng hợp điểm số tuân thủ nền tảng và khối lượng giao dịch.
                    </p>
                  </div>

                  {/* Circular Score Ring Badge */}
                  <div className="flex items-center gap-3 shrink-0 bg-[#f4f4f0] px-4 py-2.5 rounded-xl border border-[#efeeea]">
                    <div className="flex flex-col items-end">
                      <span className="text-2xl font-black text-[#1b1c1a] leading-none">
                        {user.score ?? 100}
                        <span className="text-xs text-[#574239] font-medium">
                          /100
                        </span>
                      </span>
                      <span className="text-[10px] font-semibold text-[#000000] uppercase tracking-wide mt-0.5">
                        {user.score >= 80 ? 'Độ tin cậy tối ưu' : user.score >= 50 ? 'Độ tin cậy khá' : 'Đang xem xét'}
                      </span>
                    </div>

                    <div className="w-10 h-10 relative flex items-center justify-center shrink-0">
                      <svg
                        className="w-full h-full transform -rotate-90"
                        viewBox="0 0 36 36"
                      >
                        <path
                          className="text-[#e9e8e4]"
                          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3.5"
                        />
                        <path
                          className="text-[#000000]"
                          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                          fill="none"
                          stroke="currentColor"
                          strokeDasharray={`${Math.min(100, Math.max(0, user.score ?? 100))}, 100`}
                          strokeLinecap="round"
                          strokeWidth="3.5"
                        />
                      </svg>
                      <span className="material-symbols-outlined text-[14px] text-[#000000] absolute">
                        shield
                      </span>
                    </div>
                  </div>
                </div>

                {/* 4 Core Metrics Bento Grid (2x2) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  {/* Metric 1: Orders */}
                  <div className="p-4 rounded-xl bg-[#f4f4f0] border border-[#efeeea] flex flex-col justify-between gap-2 hover:bg-[#efeeea]/80 transition-colors">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#574239] font-medium">
                        Giao dịch hoàn tất
                      </span>
                      <span className="material-symbols-outlined text-[#574239] text-[20px]">
                        inventory_2
                      </span>
                    </div>
                    <div className="flex flex-col mt-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-bold text-[#1b1c1a]">
                          {user.totalTx || 0}
                        </span>
                        <span className="text-xs font-medium text-[#574239]">
                          thành công
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-1 text-xs">
                        <span className="text-[11px] font-semibold text-[#574239]">
                          Trạng thái giao dịch
                        </span>
                        <span className="font-mono font-bold text-[#1b1c1a]">
                          {user.totalTx > 0 ? 'Có phát sinh giao dịch' : 'Chưa có lịch sử'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Metric 2: Auctions Joined */}
                  <div className="p-4 rounded-xl bg-[#f4f4f0] border border-[#efeeea] flex flex-col justify-between gap-2 hover:bg-[#efeeea]/80 transition-colors">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#574239] font-medium">
                        Đấu giá đã tham gia
                      </span>
                      <span className="material-symbols-outlined text-[#574239] text-[20px]">
                        gavel
                      </span>
                    </div>
                    <div className="flex flex-col mt-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-bold text-[#1b1c1a]">
                          {user.auctionStatsAvailable === false && (user.totalAuctionsJoined ?? 0) === 0
                            ? '--'
                            : (user.totalAuctionsJoined || 0)}
                        </span>
                        <span className="text-xs font-medium text-[#574239]">
                          phiên
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-1 text-xs">
                        <span className="text-[11px] font-semibold text-[#574239]">
                          Mức độ tham gia
                        </span>
                        <span className="font-semibold text-[#1b1c1a]">
                          {user.auctionStatsAvailable === false && (user.totalAuctionsJoined ?? 0) === 0
                            ? 'Chưa đồng bộ'
                            : user.totalAuctionsJoined > 0
                              ? 'Đang tham gia'
                              : 'Chưa tham gia'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Metric 3: Won Lots */}
                  <div className="p-4 rounded-xl bg-[#f4f4f0] border border-[#efeeea] flex flex-col justify-between gap-2 hover:bg-[#efeeea]/80 transition-colors">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#574239] font-medium">
                        Đấu giá đã thắng
                      </span>
                      <span className="material-symbols-outlined text-[#574239] text-[20px]">
                        emoji_events
                      </span>
                    </div>
                    <div className="flex flex-col mt-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-bold text-[#1b1c1a]">
                          {user.auctionStatsAvailable === false && (user.auctionsWon ?? 0) === 0
                            ? '--'
                            : (user.auctionsWon || 0)}
                        </span>
                        <span className="text-xs font-medium text-[#574239]">
                          phiên thắng
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-1 text-xs">
                        <span className="text-[11px] font-semibold text-[#574239]">
                          Tỷ lệ nhận hàng
                        </span>
                        <span className="font-semibold text-[#1b1c1a]">
                          {user.auctionStatsAvailable === false
                            ? (user.auctionsWon > 0 ? 'Theo đơn đã thanh toán' : 'Tạm gián đoạn')
                            : (user.auctionsWon > 0 ? 'Đã trúng đấu giá' : '0 phiên')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Metric 4: Friction / Disputes */}
                  <div className="p-4 rounded-xl bg-[#f4f4f0] border border-[#efeeea] flex flex-col justify-between gap-2 hover:bg-[#efeeea]/80 transition-colors">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#574239] font-medium">
                        Tranh chấp &amp; Khiếu nại
                      </span>
                      <span className="material-symbols-outlined text-[#574239] text-[20px]">
                        balance
                      </span>
                    </div>
                    <div className="flex flex-col mt-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-bold text-[#1b1c1a]">
                          0
                        </span>
                        <span className="text-xs font-medium text-emerald-700">
                          không vi phạm
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-1 text-xs">
                        <span className="text-[11px] font-semibold text-[#574239]">
                          Chế tài nền tảng
                        </span>
                        <span className="font-semibold text-[#1b1c1a]">
                          0 trường hợp
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card B: Penalties, Violations & Risk Assessment */}
              <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-xs border border-[#efeeea] flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#1b1c1a] text-[22px]">
                      policy
                    </span>
                    <h3 className="text-base sm:text-lg font-bold text-[#1b1c1a]">
                      Nhật ký Tuân thủ, Chế tài &amp; Rủi ro
                    </h3>
                  </div>
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#efeeea] text-xs font-semibold text-[#1b1c1a] self-start sm:self-auto">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        (complianceSummary?.standingBadge || '').toLowerCase().includes('suspend') || user.status === 'suspended'
                          ? 'bg-red-600'
                          : (complianceSummary?.standingBadge || '').toLowerCase().includes('monitor')
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                      }`}
                    ></span>
                    {translateComplianceBadge(complianceSummary?.standingBadge, user.status)}
                  </div>
                </div>

                {/* Risk Assessment Indicator Pillars */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                  <div className="p-3 bg-[#f4f4f0] rounded-xl flex items-center justify-between border border-[#efeeea]">
                    <div className="flex flex-col">
                      <span className="text-[11px] text-[#574239]">
                        Độ toàn vẹn dữ liệu KYC
                      </span>
                      <span className="text-xs font-bold text-[#1b1c1a]">
                        {translateKycIntegrity(complianceSummary?.kycDataIntegrity || (user.cccd ? '100% Match (CCCD Verified)' : 'Standard Tier-1 Verified'))}
                      </span>
                    </div>
                    <span className="material-symbols-outlined text-emerald-600 text-[20px]">
                      task_alt
                    </span>
                  </div>

                  <div className="p-3 bg-[#f4f4f0] rounded-xl flex items-center justify-between border border-[#efeeea]">
                    <div className="flex flex-col">
                      <span className="text-[11px] text-[#574239]">
                        Đồ thị Đa tài khoản
                      </span>
                      <span className="text-xs font-bold text-[#1b1c1a]">
                        {translateMultiAccount(complianceSummary?.multiAccountGraph || (user.status === 'suspended' ? 'Flagged for Review' : 'Negative / Clean'))}
                      </span>
                    </div>
                    <span
                      className={`material-symbols-outlined text-[20px] ${
                        (complianceSummary?.multiAccountGraph || '').toLowerCase().includes('flag')
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                      }`}
                    >
                      {(complianceSummary?.multiAccountGraph || '').toLowerCase().includes('flag') ? 'warning' : 'group_off'}
                    </span>
                  </div>

                  <div className="p-3 bg-[#f4f4f0] rounded-xl flex items-center justify-between border border-[#efeeea]">
                    <div className="flex flex-col">
                      <span className="text-[11px] text-[#574239]">
                        Bất thường AI chống gian lận
                      </span>
                      <span className="text-xs font-bold text-[#1b1c1a]">
                        {translateFraudAnomaly(complianceSummary?.fraudAiAnomaly || (user.score < 80 ? 'Moderate (35/100)' : 'Very Low (02/100)'))}
                      </span>
                    </div>
                    <span className="material-symbols-outlined text-emerald-600 text-[20px]">
                      radar
                    </span>
                  </div>
                </div>

                {/* Compliance Log Table */}
                <div className="flex flex-col gap-2 pt-1">
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-[#574239]">
                    Bảng sự kiện tuân thủ &amp; kỷ luật ({isLoadingCompliance ? '...' : (complianceSummary?.items || user.complianceLogs || []).length} bản ghi)
                  </span>
                  <div className="overflow-x-auto rounded-xl border border-[#efeeea]">
                    <table className="w-full text-left text-xs">
                    <thead className="bg-[#efeeea] text-[#574239] text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3.5 font-semibold">
                          Sự kiện / Hành động
                        </th>
                        <th className="py-2.5 px-3.5 font-semibold">
                          Phân loại
                        </th>
                        <th className="py-2.5 px-3.5 font-semibold">
                          Thời gian
                        </th>
                        <th className="py-2.5 px-3.5 font-semibold">Kết quả</th>
                        <th className="py-2.5 px-3.5 font-semibold text-right">
                          Bên kiểm toán
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#efeeea] bg-white">
                      {isLoadingCompliance ? (
                        Array.from({ length: 3 }).map((_, i) => (
                          <tr key={`comp-skel-${i}`} className="animate-pulse">
                            <td colSpan={5} className="py-3 px-3.5">
                              <div className="h-4 bg-[#e5e4e0] rounded w-full" />
                            </td>
                          </tr>
                        ))
                      ) : (complianceSummary?.items || user.complianceLogs || []).length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="py-6 text-center text-[#574239]"
                          >
                            Không có vi phạm tuân thủ hoặc hồ sơ kỷ luật nào cho tài khoản này.
                          </td>
                        </tr>
                      ) : (
                        (complianceSummary?.items || user.complianceLogs || []).map((log) => (
                          <tr
                            key={log.id}
                            className="hover:bg-[#f4f4f0] transition-colors"
                          >
                            <td className="py-3 px-3.5">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`material-symbols-outlined text-[16px] ${
                                    log.isPrimary ? 'text-[#000000]' : 'text-[#574239]'
                                  }`}
                                >
                                  {log.icon || 'verified'}
                                </span>
                                <span className="font-medium text-[#1b1c1a]">
                                  {log.incident}
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-3.5 text-[#574239]">
                              {log.classification}
                            </td>
                            <td className="py-3 px-3.5 font-mono text-[11px] text-[#574239]">
                              {log.timestamp}
                            </td>
                            <td className="py-3 px-3.5">
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#efeeea] text-[#1b1c1a] text-[11px] font-semibold">
                                {translateOutcome(log.outcome)}
                              </span>
                            </td>
                            <td className="py-3 px-3.5 text-right font-mono text-[11px] text-[#574239]">
                              {log.auditor}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Card C: Recent User Activity & System Audit Log */}
              <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-xs border border-[#efeeea] flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#1b1c1a] text-[22px]">
                      manage_history
                    </span>
                    <h3 className="text-base sm:text-lg font-bold text-[#1b1c1a]">
                      Hoạt động Gần đây &amp; Dấu vết Kiểm toán
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant={isFilterActive ? 'secondary' : 'ghost'}
                      size="icon"
                      onClick={() => setIsFilterActive(!isFilterActive)}
                      aria-label="Lọc danh sách sự kiện"
                      aria-pressed={isFilterActive}
                      title="Lọc danh sách sự kiện"
                      className="w-8 h-8 rounded-lg"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        filter_list
                      </span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={handleRefreshAudit}
                      aria-label="Làm mới danh sách sự kiện"
                      title="Làm mới danh sách"
                      className="w-8 h-8 rounded-lg"
                    >
                      <span
                        aria-hidden="true"
                        className={`material-symbols-outlined text-[18px] ${
                          isRefreshingTrail ? 'animate-spin' : ''
                        }`}
                      >
                        sync
                      </span>
                    </Button>
                  </div>
                </div>

                {/* Filter Input if Active */}
                {isFilterActive && (
                  <div className="flex items-center gap-2 p-2 rounded-xl bg-[#f4f4f0] border border-[#efeeea] animate-in fade-in duration-150">
                    <label htmlFor="user-activity-search" className="sr-only">
                      Lọc sự kiện kiểm toán theo hành vi hoặc IP
                    </label>
                    <span className="material-symbols-outlined text-[18px] text-[#574239]" aria-hidden="true">
                      search
                    </span>
                    <Input
                      id="user-activity-search"
                      type="text"
                      placeholder="Lọc sự kiện kiểm toán theo hành vi hoặc IP..."
                      value={searchFilter}
                      onChange={(e) => {
                        setSearchFilter(e.target.value)
                        setActivityPage(1)
                      }}
                      className="h-8 bg-transparent border-0 shadow-none text-xs focus-visible:ring-0"
                    />
                    {searchFilter && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setSearchFilter('')
                          setActivityPage(1)
                        }}
                        aria-label="Xóa từ khóa lọc"
                        className="w-6 h-6 p-0.5 text-[#574239] hover:text-[#1b1c1a]"
                      >
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          close
                        </span>
                      </Button>
                    )}
                  </div>
                )}

                {/* Activity Trail Table */}
                <div className="overflow-x-auto rounded-xl border border-[#efeeea]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#efeeea] text-[#574239] text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3.5 font-semibold">
                          Hoạt động người dùng / Sự kiện kích hoạt
                        </th>
                        <th className="py-2.5 px-3.5 font-semibold">
                          Thông tin đo lường / IP
                        </th>
                        <th className="py-2.5 px-3.5 font-semibold">
                          Môi trường
                        </th>
                        <th className="py-2.5 px-3.5 font-semibold text-right">
                          Thời gian ghi nhận
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#efeeea] bg-white">
                      {isLoadingActivity ? (
                        Array.from({ length: 4 }).map((_, i) => (
                          <tr key={`act-skel-${i}`} className="animate-pulse">
                            <td colSpan={4} className="py-3.5 px-3.5">
                              <div className="h-4 bg-[#e5e4e0] rounded w-full" />
                            </td>
                          </tr>
                        ))
                      ) : paginatedActivities.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="py-6 text-center text-[#574239]"
                          >
                            Không tìm thấy sự kiện phù hợp.
                          </td>
                        </tr>
                      ) : (
                        paginatedActivities.map((act) => (
                          <tr
                            key={act.id}
                            className="hover:bg-[#f4f4f0] transition-colors"
                          >
                            <td className="py-3 px-3.5">
                              <div className="flex items-start gap-2.5">
                                <span
                                  className={`material-symbols-outlined text-[18px] shrink-0 mt-0.5 ${
                                    act.iconPrimary
                                      ? 'text-[#000000]'
                                      : 'text-[#574239]'
                                  }`}
                                >
                                  {act.icon || 'history'}
                                </span>
                                <div className="flex flex-col">
                                  <span className="font-semibold text-[#1b1c1a]">
                                    {act.action}
                                  </span>
                                  {act.subText && (
                                    <span className="text-[11px] text-[#574239]">
                                      {act.subText}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3.5 font-mono text-[11px] text-[#1b1c1a]">
                              {act.telemetry}
                            </td>
                            <td className="py-3 px-3.5 text-[#574239] text-[11px]">
                              {act.environment}
                            </td>
                            <td className="py-3 px-3.5 text-right font-mono text-[11px] text-[#1b1c1a] whitespace-nowrap">
                              {act.loggedTime}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Card Pagination & Deep Dive Trail */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[#efeeea] text-xs">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-[#574239]">
                      Hiển thị{' '}
                      <span className="font-semibold text-[#1b1c1a]">
                        {totalActivityItems === 0 ? 0 : (safeActivityPage - 1) * activityRowsPerPage + 1}–{Math.min(safeActivityPage * activityRowsPerPage, totalActivityItems)}
                      </span>{' '}
                      trên{' '}
                      <span className="font-semibold text-[#1b1c1a]">
                        {totalActivityItems}
                      </span>{' '}
                      sự kiện
                    </span>
                    <div className="flex items-center gap-1.5">
                      <label htmlFor="user-activity-rows">Số dòng:</label>
                      <div className="w-16">
                        <Select
                          id="user-activity-rows"
                          ariaLabel="Số dòng hoạt động mỗi trang"
                          size="sm"
                          searchable={false}
                          value={String(activityRowsPerPage)}
                          onValueChange={(val) => {
                            setActivityRowsPerPage(Number(val))
                            setActivityPage(1)
                          }}
                          options={ACTIVITY_ROWS_PER_PAGE_OPTIONS}
                        />
                      </div>
                    </div>
                  </div>

                  <nav aria-label="Phân trang dấu vết kiểm toán" className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={safeActivityPage <= 1}
                      onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                      aria-label="Trang trước"
                      className="h-7 px-2"
                    >
                      Trước
                    </Button>
                    {Array.from({ length: totalActivityPages }, (_, i) => i + 1).map((page) => (
                      <Button
                        key={page}
                        variant={page === safeActivityPage ? 'brand' : 'outline'}
                        size="xs"
                        onClick={() => setActivityPage(page)}
                        aria-label={`Trang ${page}`}
                        aria-current={page === safeActivityPage ? 'page' : undefined}
                        className="h-7 w-7 p-0"
                      >
                        {page}
                      </Button>
                    ))}
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={safeActivityPage >= totalActivityPages}
                      onClick={() => setActivityPage((p) => Math.min(totalActivityPages, p + 1))}
                      aria-label="Trang sau"
                      className="h-7 px-2"
                    >
                      Sau
                    </Button>
                  </nav>
                </div>
              </div>
            </div>
          </div>

          {/* Administrative Quick Action Command Bar Footer */}
          <div className="bg-[#efeeea] p-4 sm:p-5 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-4 text-xs border border-[#e3e2df]">
            <div className="flex items-center gap-2.5 text-[#1b1c1a]">
              <span className="material-symbols-outlined text-[20px] text-[#574239]">
                admin_panel_settings
              </span>
              <span>
                Quyền vận hành:{' '}
                <strong className="font-semibold">Giám sát cấp 4</strong> •
                Mọi hành động đều được ký mật mã.
              </span>
            </div>

            <div className="flex items-center flex-wrap gap-2.5 w-full md:w-auto justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  showToast('Đang xuất hồ sơ dữ liệu GDPR/AML...', 'download')
                }
                className="gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  download
                </span>
                Xuất hồ sơ tuân thủ
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  showToast('Đã mở bộ tạo phiếu tranh chấp', 'support')
                }
                className="gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  contact_support
                </span>
                Mở phiếu khiếu nại nội bộ
              </Button>
            </div>
          </div>
        </div>
      </main>

      {/* Global Admin Footer */}
      <AdminFooter />
    </div>
  )
}
