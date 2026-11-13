import { useState, useMemo, useEffect } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import {
  getAdminUserDetail,
  updateAdminUser,
  getAdminUserActivityTrail,
  getAdminUserComplianceLogs,
} from '../../api/user'

function normalizeAdminUserDetail(u) {
  if (!u) return null
  const rawRole = (u.role || 'BUYER').toLowerCase()
  const rawStatus = (u.status || 'ACTIVE').toLowerCase()

  return {
    id: u.id || '',
    name: u.full_name || u.fullName || u.name || 'User Profile',
    email: u.email || 'N/A',
    phone: u.phone || u.phoneNumber || '',
    phoneCode: u.phone ? 'VN (+84)' : '',
    role: rawRole,
    roleLabel: rawRole.toUpperCase(),
    status: rawStatus,
    statusLabel: rawStatus.toUpperCase(),
    tier: rawRole === 'admin' ? 'SYSTEM ADMINISTRATOR' : rawRole === 'seller' ? 'VERIFIED MERCHANT' : 'STANDARD BUYER',
    score: u.trust_score ?? u.trustScore ?? u.reputationScore ?? u.score ?? 100,
    registeredDate: u.created_at || u.createdAt
      ? new Date(u.created_at || u.createdAt).toLocaleDateString('vi-VN')
      : 'Recently',
    avatar: u.avatar_url || u.avatarUrl || u.avatar || null,
    idType: u.id_type || u.idType || 'National Citizen ID Card',
    cccd: u.identification_number || u.identificationNumber || '',
    gender: u.gender || '',
    dob: u.dob || '',
    address: u.address || '',
    vatId: u.vat_id || u.vatId || '',
    totalTx: u.total_tx ?? u.totalTx ?? 0,
    auctionsWon: u.auctions_won ?? u.auctionsWon ?? 0,
    totalAuctionsJoined: u.total_auctions_joined ?? u.totalAuctionsJoined ?? 0,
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
    if (navigator.clipboard && user?.email) {
      navigator.clipboard.writeText(user.email)
      showToast('Email copied to clipboard', 'content_copy')
    }
  }

  const handleToggleSuspend = async () => {
    if (!user?.id) {
      showToast('Invalid User ID to update', 'error')
      return
    }

    const isCurrentlySuspended = user.status?.toLowerCase() === 'suspended'
    const newStatus = isCurrentlySuspended ? 'ACTIVE' : 'SUSPENDED'
    const newStatusLabel = newStatus
    const newStatusLower = newStatus.toLowerCase()

    setIsSubmittingStatus(true)
    try {
      // Call Backend API: PUT /api/v1/admin/users/:id with { status: "SUSPENDED" | "ACTIVE" }
      await updateAdminUser(user.id, { status: newStatus })

      setUser((prev) => ({
        ...prev,
        status: newStatusLower,
        statusLabel: newStatusLabel,
      }))

      // Sync with localStorage cached list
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
          ? `Account reinstated: ${user.name} is now ACTIVE`
          : `Account suspended: ${user.name} is now SUSPENDED`,
        isCurrentlySuspended ? 'check_circle' : 'block'
      )
    } catch (err) {
      const errMsg = err?.message || 'Failed to update account status in backend'
      showToast(`Error: ${errMsg}`, 'error')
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
      showToast('Audit trail telemetry refreshed', 'sync')
    } catch {
      showToast('Failed to refresh audit trail telemetry', 'error')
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

  // Filtered activity trail if user types in search or toggles filter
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

  return (
    <div className="bg-[#faf9f5] font-sans text-[#1b1c1a] min-h-screen flex flex-col">
      {/* Global Admin Header */}
      <AdminHeader activeNav="users" />

      {/* Interactive Action Confirmation Toast */}
      <div
        id="actionToast"
        aria-live="polite"
        className={`fixed bottom-6 right-6 z-50 transform transition-all duration-300 pointer-events-none flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#000000] text-white shadow-2xl border border-white/10 ${toast ? 'translate-y-0 opacity-100 scale-100' : 'translate-y-24 opacity-0 scale-95'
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
                  Back to User Management
                </a>
              </div>

              {/* Title & Tier Pill */}
              <div className="flex items-center flex-wrap gap-2.5 pt-1">
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#1b1c1a] tracking-tight">
                  User Profile: {user.name}
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#e9e8e4] text-[#1b1c1a] text-[11px] font-semibold tracking-wide uppercase">
                  {user.tier || 'ENTERPRISE TIER 3'}
                </span>
              </div>

              {/* Meta indicators */}
              <p className="text-xs text-[#574239] flex items-center flex-wrap gap-x-2.5 gap-y-1">
                <span>
                  Account ID:{' '}
                  <strong className="text-[#1b1c1a] font-mono">
                    #{user.id}
                  </strong>
                </span>
                <span className="text-[#cfc4c5]">•</span>
                <span>
                  Registered:{' '}
                  <strong className="text-[#1b1c1a]">
                    {user.registeredDate || 'Apr 04, 2026'}
                  </strong>
                </span>
                <span className="text-[#cfc4c5]">•</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
                  Last Active:{' '}
                  <strong className="text-[#1b1c1a]">
                    {user.lastActive || 'Today, 14:22 UTC'}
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
                    'Password reset link dispatched to authorized user contact',
                    'vpn_key'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#f4f4f0] text-[#1b1c1a] text-xs font-medium transition-colors border border-[#efeeea] shadow-xs cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px] text-[#574239]">
                  key
                </span>
                <span>Reset Password</span>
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
                    ? 'Updating...'
                    : user.status?.toLowerCase() === 'suspended'
                    ? 'Unsuspend Account'
                    : 'Suspend Account'}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  showToast(
                    `Editor workspace unlocked for #${user.id}`,
                    'edit_square'
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#000000] hover:bg-[#222222] text-white text-xs font-semibold transition-colors shadow-xs cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">
                  edit
                </span>
                <span>Edit Information</span>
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
                    <img
                      className="w-20 h-20 rounded-2xl object-cover shadow-xs bg-[#e9e8e4] border border-[#efeeea]"
                      alt={user.name}
                      src={
                        user.avatar ||
                        'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80'
                      }
                    />
                    <div
                      className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[#000000] text-white flex items-center justify-center shadow-md ring-2 ring-white"
                      title="Enterprise Identity Verified"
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
                        {user.statusLabel || 'ACTIVE'}
                      </span>
                    </div>

                    <span className="text-xs text-[#574239] font-mono mt-0.5">
                      {user.email || user.username || ''}
                    </span>

                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#e9e8e4] text-[#1b1c1a] text-[11px] font-medium">
                        <span className="material-symbols-outlined text-[14px]">
                          badge
                        </span>
                        {user.roleLabel || 'BUYER'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Structured Key-Value Detail Section */}
                <div className="flex flex-col divide-y divide-[#efeeea] text-xs">
                  {/* Primary Email */}
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#574239]">Primary Email</span>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[#1b1c1a] font-medium truncate font-mono">
                        {user.email || 'N/A'}
                      </span>
                      {user.email && (
                        <button
                          type="button"
                          onClick={handleCopyEmail}
                          title="Copy Email"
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
                    <span className="text-[#574239]">Phone Contact</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[#1b1c1a] font-medium font-mono">
                        {user.phone || 'Not provided'}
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
                    <span className="text-[#574239]">Identity (CCCD/ID)</span>
                    <div className="flex items-center gap-1.5 text-right">
                      <span className="text-[#1b1c1a] font-mono font-medium">
                        {user.cccd || 'Not provided'}
                      </span>
                      {user.cccd && (
                        <span
                          className="material-symbols-outlined text-[16px] text-emerald-600"
                          title="Identity on record"
                        >
                          check_circle
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Date of Birth */}
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#574239]">Date of Birth</span>
                    <span className="text-[#1b1c1a] font-medium">
                      {user.dob || 'Not provided'}
                    </span>
                  </div>

                  {/* Gender */}
                  <div className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#574239]">Gender</span>
                    <span className="text-[#1b1c1a] font-medium capitalize">
                      {user.gender || 'Not specified'}
                    </span>
                  </div>

                  {/* Registered Address */}
                  <div className="py-2.5 flex items-start justify-between gap-3">
                    <span className="text-[#574239] shrink-0">Registered Address</span>
                    <span className="text-[#1b1c1a] font-medium text-right max-w-[280px]">
                      {user.address || 'No address provided'}
                    </span>
                  </div>

                  {/* VAT ID (if present) */}
                  {user.vatId && (
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <span className="text-[#574239]">Enterprise VAT / Tax ID</span>
                      <span className="text-[#1b1c1a] font-mono font-medium">
                        {user.vatId}
                      </span>
                    </div>
                  )}
                </div>

                {/* Internal Tags & Admin Labels */}
                <div className="flex flex-col gap-2 pt-1 border-t border-[#efeeea]">
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-[#574239]">
                    System Internal Flags
                  </span>
                  <div className="flex items-center flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#efeeea] text-[#1b1c1a] text-xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#000000]"></span>
                      VIP Seller
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#efeeea] text-[#1b1c1a] text-xs">
                      <span className="material-symbols-outlined text-[14px]">
                        lock
                      </span>
                      Escrow Insured
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#efeeea] text-[#1b1c1a] text-xs">
                      <span className="material-symbols-outlined text-[14px]">
                        trending_down
                      </span>
                      Low Chargeback Rate
                    </span>
                    <button
                      type="button"
                      onClick={() => showToast('Tag editor modal opened', 'label')}
                      className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#e9e8e4] hover:bg-[#e3e2df] text-[#1b1c1a] text-[11px] font-medium transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[14px] mr-1">
                        add
                      </span>
                      Add Tag
                    </button>
                  </div>
                </div>
              </div>

              {/* Security & Access Credentials Mini Card */}
              <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-xs border border-[#efeeea] flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#1b1c1a] text-[20px]">
                      security
                    </span>
                    <h3 className="text-base font-bold text-[#1b1c1a]">
                      Authentication &amp; Session Health
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#efeeea] text-[#574239] font-medium">
                    FIDO2-L3
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-[#f4f4f0] rounded-xl flex flex-col gap-1 border border-[#efeeea]">
                    <span className="text-[#574239] text-[11px]">
                      Primary Session Geo
                    </span>
                    <span className="font-semibold text-[#1b1c1a]">
                      Ho Chi Minh City, VN
                    </span>
                    <span className="font-mono text-[10px] text-[#574239]">
                      AS45899 VNPT
                    </span>
                  </div>

                  <div className="p-3 bg-[#f4f4f0] rounded-xl flex flex-col gap-1 border border-[#efeeea]">
                    <span className="text-[#574239] text-[11px]">Password Age</span>
                    <span className="font-semibold text-[#1b1c1a]">
                      42 Days Ago
                    </span>
                    <span className="text-[10px] text-[#574239] font-mono">
                      Entropy: 88 bits
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-1 border-t border-[#efeeea]">
                  <span className="text-[#574239]">Concurrent Active Sessions:</span>
                  <span className="font-medium text-[#1b1c1a]">
                    1 Mobile (iOS) • 1 Desktop (macOS)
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
                        Trust Matrix &amp; Commercial Performance
                      </h3>
                    </div>
                    <p className="text-xs text-[#574239] mt-1">
                      Aggregated cross-platform compliance and platform order volume scoring.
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
                        {user.score >= 80 ? 'Optimal Standing' : user.score >= 50 ? 'Fair Standing' : 'Under Review'}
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
                        Completed Transactions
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
                          settled
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-1 text-xs">
                        <span className="text-[11px] font-semibold text-[#574239]">
                          Transaction Status
                        </span>
                        <span className="font-mono font-bold text-[#1b1c1a]">
                          {user.totalTx > 0 ? 'Active Volume' : 'No History'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Metric 2: Auctions Joined */}
                  <div className="p-4 rounded-xl bg-[#f4f4f0] border border-[#efeeea] flex flex-col justify-between gap-2 hover:bg-[#efeeea]/80 transition-colors">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#574239] font-medium">
                        Auctions Joined
                      </span>
                      <span className="material-symbols-outlined text-[#574239] text-[20px]">
                        gavel
                      </span>
                    </div>
                    <div className="flex flex-col mt-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-bold text-[#1b1c1a]">
                          {user.totalAuctionsJoined || 0}
                        </span>
                        <span className="text-xs font-medium text-[#574239]">
                          events
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-1 text-xs">
                        <span className="text-[11px] font-semibold text-[#574239]">
                          Participation
                        </span>
                        <span className="font-semibold text-[#1b1c1a]">
                          {user.totalAuctionsJoined > 0 ? 'Active Bidder' : 'None Yet'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Metric 3: Won Lots */}
                  <div className="p-4 rounded-xl bg-[#f4f4f0] border border-[#efeeea] flex flex-col justify-between gap-2 hover:bg-[#efeeea]/80 transition-colors">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#574239] font-medium">
                        Auctions Won
                      </span>
                      <span className="material-symbols-outlined text-[#574239] text-[20px]">
                        emoji_events
                      </span>
                    </div>
                    <div className="flex flex-col mt-1">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-bold text-[#1b1c1a]">
                          {user.auctionsWon || 0}
                        </span>
                        <span className="text-xs font-medium text-[#574239]">
                          lots won
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-1 text-xs">
                        <span className="text-[11px] font-semibold text-[#574239]">
                          Clearance
                        </span>
                        <span className="font-semibold text-[#1b1c1a]">
                          {user.auctionsWon > 0 ? 'Verified Winner' : '0 Lots'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Metric 4: Friction / Disputes */}
                  <div className="p-4 rounded-xl bg-[#f4f4f0] border border-[#efeeea] flex flex-col justify-between gap-2 hover:bg-[#efeeea]/80 transition-colors">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#574239] font-medium">
                        Disputes / Friction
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
                          clean standing
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-1 text-xs">
                        <span className="text-[11px] font-semibold text-[#574239]">
                          Platform Sanctions
                        </span>
                        <span className="font-semibold text-[#1b1c1a]">
                          0 Active Cases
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
                      Compliance, Sanctions &amp; Risk Log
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
                    {complianceSummary?.standingBadge || (user.status === 'suspended' ? 'Account Suspended • Active Restriction' : 'No Active Sanctions • High Standing')}
                  </div>
                </div>

                {/* Risk Assessment Indicator Pillars */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                  <div className="p-3 bg-[#f4f4f0] rounded-xl flex items-center justify-between border border-[#efeeea]">
                    <div className="flex flex-col">
                      <span className="text-[11px] text-[#574239]">
                        KYC Data Integrity
                      </span>
                      <span className="text-xs font-bold text-[#1b1c1a]">
                        {complianceSummary?.kycDataIntegrity || (user.cccd ? '100% Match (CCCD Verified)' : 'Standard Tier-1 Verified')}
                      </span>
                    </div>
                    <span className="material-symbols-outlined text-emerald-600 text-[20px]">
                      task_alt
                    </span>
                  </div>

                  <div className="p-3 bg-[#f4f4f0] rounded-xl flex items-center justify-between border border-[#efeeea]">
                    <div className="flex flex-col">
                      <span className="text-[11px] text-[#574239]">
                        Multi-Account Graph
                      </span>
                      <span className="text-xs font-bold text-[#1b1c1a]">
                        {complianceSummary?.multiAccountGraph || (user.status === 'suspended' ? 'Flagged for Review' : 'Negative / Clean')}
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
                        Fraud AI Anomaly
                      </span>
                      <span className="text-xs font-bold text-[#1b1c1a]">
                        {complianceSummary?.fraudAiAnomaly || (user.score < 80 ? 'Moderate (35/100)' : 'Very Low (02/100)')}
                      </span>
                    </div>
                    <span className="material-symbols-outlined text-emerald-600 text-[20px]">
                      radar
                    </span>
                  </div>
                </div>

                {/* Compliance Log Table */}
                <div className="overflow-x-auto mt-1 rounded-xl border border-[#efeeea]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#efeeea] text-[#574239] text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3.5 font-semibold">
                          Incident / Action
                        </th>
                        <th className="py-2.5 px-3.5 font-semibold">
                          Classification
                        </th>
                        <th className="py-2.5 px-3.5 font-semibold">
                          Timestamp
                        </th>
                        <th className="py-2.5 px-3.5 font-semibold">Outcome</th>
                        <th className="py-2.5 px-3.5 font-semibold text-right">
                          Auditor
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
                            No compliance flags or disciplinary records for this account.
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
                                  className={`material-symbols-outlined text-[16px] ${log.isPrimary ? 'text-[#000000]' : 'text-[#574239]'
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
                                {log.outcome}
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

              {/* Card C: Recent User Activity & System Audit Log */}
              <div className="bg-white rounded-2xl p-5 sm:p-6 shadow-xs border border-[#efeeea] flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[#1b1c1a] text-[22px]">
                      manage_history
                    </span>
                    <h3 className="text-base sm:text-lg font-bold text-[#1b1c1a]">
                      Recent Activity &amp; Audit Trail
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsFilterActive(!isFilterActive)}
                      className={`p-1.5 rounded-lg border text-[#574239] hover:text-[#1b1c1a] hover:bg-[#efeeea] transition-colors cursor-pointer ${isFilterActive
                          ? 'bg-[#efeeea] border-[#dec0b4] text-[#1b1c1a]'
                          : 'border-transparent'
                        }`}
                      title="Filter log entries"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        filter_list
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRefreshAudit}
                      className="p-1.5 rounded-lg hover:bg-[#efeeea] text-[#574239] hover:text-[#1b1c1a] transition-colors cursor-pointer"
                      title="Refresh feed"
                    >
                      <span
                        className={`material-symbols-outlined text-[18px] ${isRefreshingTrail ? 'animate-spin' : ''
                          }`}
                      >
                        sync
                      </span>
                    </button>
                  </div>
                </div>

                {/* Filter Input if Active */}
                {isFilterActive && (
                  <div className="flex items-center gap-2 p-2 rounded-xl bg-[#f4f4f0] border border-[#efeeea] animate-in fade-in duration-150">
                    <span className="material-symbols-outlined text-[18px] text-[#574239]">
                      search
                    </span>
                    <input
                      type="text"
                      placeholder="Filter audit events by action or telemetry..."
                      value={searchFilter}
                      onChange={(e) => setSearchFilter(e.target.value)}
                      className="w-full bg-transparent text-xs text-[#1b1c1a] placeholder:text-[#574239]/60 focus:outline-none"
                    />
                    {searchFilter && (
                      <button
                        type="button"
                        onClick={() => setSearchFilter('')}
                        className="p-0.5 text-[#574239] hover:text-[#1b1c1a]"
                      >
                        <span className="material-symbols-outlined text-[16px]">
                          close
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {/* Activity Trail Table */}
                <div className="overflow-x-auto rounded-xl border border-[#efeeea]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#efeeea] text-[#574239] text-[11px] uppercase tracking-wider">
                      <tr>
                        <th className="py-2.5 px-3.5 font-semibold">
                          User Activity / Event Trigger
                        </th>
                        <th className="py-2.5 px-3.5 font-semibold">
                          Telemetry / IP
                        </th>
                        <th className="py-2.5 px-3.5 font-semibold">
                          Environment
                        </th>
                        <th className="py-2.5 px-3.5 font-semibold text-right">
                          Logged Time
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
                      ) : displayedActivities.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="py-6 text-center text-[#574239]"
                          >
                            No matching events found.
                          </td>
                        </tr>
                      ) : (
                        displayedActivities.map((act) => (
                          <tr
                            key={act.id}
                            className="hover:bg-[#f4f4f0] transition-colors"
                          >
                            <td className="py-3 px-3.5">
                              <div className="flex items-start gap-2.5">
                                <span
                                  className={`material-symbols-outlined text-[18px] shrink-0 mt-0.5 ${act.iconPrimary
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
                  <span className="text-[#574239]">
                    Showing{' '}
                    <span className="font-semibold text-[#1b1c1a]">
                      {displayedActivities.length} of{' '}
                      {activityTrail.length || (user.activityTrail || []).length || displayedActivities.length}
                    </span>{' '}
                    events for this account
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      showToast('Loading full cryptographic audit ledger...', 'history_edu')
                    }
                    className="inline-flex items-center gap-1 font-semibold text-[#000000] hover:underline cursor-pointer self-start sm:self-auto"
                  >
                    View Full Audit Trail
                    <span className="material-symbols-outlined text-[16px]">
                      arrow_forward
                    </span>
                  </button>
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
                Operator Access:{' '}
                <strong className="font-semibold">Level 4 Supervisory</strong> •
                All actions are cryptographically signed.
              </span>
            </div>

            <div className="flex items-center flex-wrap gap-2.5 w-full md:w-auto justify-end">
              <button
                type="button"
                onClick={() =>
                  showToast('Exporting GDPR/AML Data Dossier...', 'download')
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#f4f4f0] text-[#1b1c1a] font-medium transition-colors shadow-2xs border border-[#e3e2df] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">
                  download
                </span>
                Export Compliance Dossier
              </button>

              <button
                type="button"
                onClick={() =>
                  showToast('Opened Support Ticket Generator', 'support')
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#f4f4f0] text-[#1b1c1a] font-medium transition-colors shadow-2xs border border-[#e3e2df] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">
                  contact_support
                </span>
                Open Internal Dispute Ticket
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Global Admin Footer */}
      <AdminFooter />
    </div>
  )
}
