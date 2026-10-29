import { useState, useMemo, useEffect } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import UserMetricsOverview from '../../components/admin/users/UserMetricsOverview'
import UserToolbar from '../../components/admin/users/UserToolbar'
import UserTable from '../../components/admin/users/UserTable'
import UserPagination from '../../components/admin/users/UserPagination'
import CreateUserModal from '../../components/admin/users/CreateUserModal'
import UserDetailDrawer from '../../components/admin/users/UserDetailDrawer'
import { request } from '../../api/client'
import { updateAdminUser } from '../../api/user'
import { MOCK_ADMIN_USERS } from '../../data/mockAdminUsers'

function normalizeAdminUser(u) {
  const roleLower = (u.role || 'buyer').toLowerCase()
  const statusLower = (u.status || 'active').toLowerCase()
  const fullName = u.full_name || u.fullName || u.name || 'User'
  const words = fullName.trim().split(/\s+/)
  const initials = u.initials || (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase()

  return {
    id: u.id,
    name: fullName,
    fullName: fullName,
    email: u.email || '',
    phone: u.phone || u.phoneNumber || '',
    role: roleLower,
    roleLabel: roleLower.toUpperCase(),
    status: statusLower,
    statusLabel: statusLower.toUpperCase(),
    score: u.reputation_score ?? u.reputationScore ?? u.score ?? 100,
    tier: u.tier || (roleLower === 'admin' ? 'SYSTEM ADMINISTRATOR' : roleLower === 'seller' ? 'VERIFIED MERCHANT' : 'VERIFIED BUYER'),
    tierSub: u.tierSub || (roleLower === 'admin' ? 'Level 4 Clearance' : roleLower === 'seller' ? 'High Volume Seller' : 'Verified KYC'),
    rating: u.rating || (roleLower === 'seller' ? 4.9 : roleLower === 'admin' ? 5.0 : 4.8),
    registeredDate: u.created_at || u.createdAt
      ? new Date(u.created_at || u.createdAt).toLocaleDateString('vi-VN')
      : u.registeredDate || 'Recently',
    avatar: u.avatar_url || u.avatarUrl || u.avatar || null,
    initials: initials,
    initialsBg: u.initialsBg || 'bg-blue-100 text-blue-700 border-blue-200',
    idType: u.id_type || u.idType || 'National ID',
    securityIcon: u.securityIcon || 'verified',
    securityColor: u.securityColor || 'text-emerald-700',
    auctionsWon: u.auctions_won ?? u.auctionsWon ?? 0,
    totalTx: u.total_tx ?? u.totalTx ?? 0,
    pulse: Boolean(u.pulse),
  }
}

export default function AdminUserManagementPage() {
  const [users, setUsers] = useState(() => {
    try {
      const saved = localStorage.getItem('nexus_admin_users')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length >= MOCK_ADMIN_USERS.length) {
          const realOnly = parsed.filter((u) => !u.id || !String(u.id).startsWith('usr_'))
          if (realOnly.length >= MOCK_ADMIN_USERS.length) return realOnly
        }
      }
    } catch {
      // ignore
    }
    try {
      localStorage.setItem('nexus_admin_users', JSON.stringify(MOCK_ADMIN_USERS))
    } catch {
      // ignore
    }
    return MOCK_ADMIN_USERS
  })

  // Live calculation of user metrics
  const metrics = useMemo(() => {
    const total = users.length
    const active = users.filter((u) => u.status === 'active').length
    const sellerList = users.filter((u) => u.role === 'seller')
    const buyerList = users.filter((u) => u.role === 'buyer')
    const staffList = users.filter((u) => u.role === 'admin' || u.role === 'staff')
    const kycPending = users.filter(
      (u) => u.status === 'pending_kyc' || u.status === 'pending'
    ).length
    const flagged = users.filter(
      (u) => u.status === 'suspended' || u.status === 'flagged'
    ).length

    return {
      totalUsers: {
        total: total.toLocaleString(),
        active: active.toLocaleString(),
        growth: '+0.0%',
        subText: 'vs previous period',
      },
      sellers: {
        total: sellerList.length.toLocaleString(),
        percentage: total > 0 ? `${Math.round((sellerList.length / total) * 100)}%` : '0%',
      },
      buyers: {
        total: buyerList.length.toLocaleString(),
        percentage: total > 0 ? `${Math.round((buyerList.length / total) * 100)}%` : '0%',
      },
      staff: {
        total: staffList.length.toLocaleString(),
        badge: `${staffList.length} Accounts`,
        activeSessions: `${staffList.filter((s) => s.status === 'active').length} active staff`,
      },
      activeNow: {
        total: active.toLocaleString(),
        percentage: total > 0 ? `${Math.round((active / total) * 100)}%` : '0%',
        subText: 'of total platform users',
      },
      kycVerification: {
        total: kycPending.toLocaleString(),
        urgentNotice: kycPending > 0 ? `${kycPending} requires review` : 'All verified',
        subText: 'KYC status',
      },
      flaggedAccounts: {
        total: flagged.toLocaleString(),
        activeDisputes: `${flagged} under review`,
        subText: 'Security flag count',
      },
    }
  }, [users])

  // Live backend sync on mount
  useEffect(() => {
    let isMounted = true
    const loadUsers = async () => {
      try {
        const res = await request('/admin/users?limit=50')
        const items =
          res?.data?.items ||
          res?.items ||
          (Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [])
        if (isMounted && Array.isArray(items) && items.length >= MOCK_ADMIN_USERS.length) {
          const normalized = items.map(normalizeAdminUser)
          setUsers(normalized)
          try {
            localStorage.setItem('nexus_admin_users', JSON.stringify(normalized))
          } catch {
            // ignore
          }
        } else if (isMounted) {
          setUsers(MOCK_ADMIN_USERS)
          try {
            localStorage.setItem('nexus_admin_users', JSON.stringify(MOCK_ADMIN_USERS))
          } catch {
            // ignore
          }
        }
      } catch (err) {
        console.warn('Could not load users from backend, using Supabase mock data:', err?.message || err)
        if (isMounted) {
          setUsers(MOCK_ADMIN_USERS)
          try {
            localStorage.setItem('nexus_admin_users', JSON.stringify(MOCK_ADMIN_USERS))
          } catch {
            // ignore
          }
        }
      }
    }

    loadUsers()
    return () => {
      isMounted = false
    }
  }, [])

  // Filters State
  const [searchQuery, setSearchQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [genderFilter, setGenderFilter] = useState('all')

  // Selection & Pagination State
  const [selectedUserIds, setSelectedUserIds] = useState([])
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  // Modal & Drawer State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [selectedUserForDetail, setSelectedUserForDetail] = useState(null)
  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false)
  const [notificationToast, setNotificationToast] = useState(null)

  const showToast = (message) => {
    setNotificationToast(message)
    setTimeout(() => {
      setNotificationToast(null)
    }, 3500)
  }

  // Filter Logic
  const filteredUsers = useMemo(() => {
    return users.filter((user) => {
      // Search Query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const matchName = user.name.toLowerCase().includes(query)
        const matchEmail = user.email.toLowerCase().includes(query)
        const matchPhone = user.phone.toLowerCase().includes(query)
        const matchId = user.id.toLowerCase().includes(query)
        if (!matchName && !matchEmail && !matchPhone && !matchId) {
          return false
        }
      }

      // Role Filter
      if (roleFilter !== 'all') {
        if (user.role.toLowerCase() !== roleFilter.toLowerCase()) {
          return false
        }
      }

      // Status Filter
      if (statusFilter !== 'all') {
        if (user.status.toLowerCase() !== statusFilter.toLowerCase()) {
          return false
        }
      }

      // Gender Filter
      if (genderFilter !== 'all') {
        if (user.gender && user.gender.toLowerCase() !== genderFilter.toLowerCase()) {
          return false
        }
      }

      return true
    })
  }, [users, searchQuery, roleFilter, statusFilter, genderFilter])

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / rowsPerPage))
  const paginatedUsers = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage
    return filteredUsers.slice(start, start + rowsPerPage)
  }, [filteredUsers, currentPage, rowsPerPage])

  // Selection Handlers
  const handleToggleSelectAll = () => {
    if (selectedUserIds.length === filteredUsers.length) {
      setSelectedUserIds([])
    } else {
      setSelectedUserIds(filteredUsers.map((u) => u.id))
    }
  }

  const handleToggleSelectUser = (userId) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    )
  }

  const handleResetFilters = () => {
    setSearchQuery('')
    setRoleFilter('all')
    setStatusFilter('all')
    setGenderFilter('all')
    setSelectedUserIds([])
  }

  const handleExportCsv = () => {
    const headers = ['ID', 'Name', 'Email', 'Phone', 'Role', 'Status', 'Score', 'Registered']
    const rows = filteredUsers.map((u) => [
      u.id,
      `"${u.name}"`,
      u.email,
      `"${u.phone}"`,
      u.role,
      u.status,
      u.score,
      `"${u.registeredDate}"`,
    ])

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')

    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `nexus_admin_users_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast('Exported users to CSV successfully')
  }

  const handleSaveUser = (newUser) => {
    setUsers((prev) => [newUser, ...prev])
    showToast(`User account created: ${newUser.name}`)
  }

  const handleViewUserDetail = (user) => {
    setSelectedUserForDetail(user)
    setIsDetailDrawerOpen(true)
  }

  const handleEditUser = (user) => {
    handleViewUserDetail(user)
  }

  const handleResetPassword = (user) => {
    showToast(`Password reset link dispatched for ${user.email}`)
  }

  const handleToggleSuspend = async (user) => {
    const isNowSuspended = user.status === 'suspended'
    const newStatus = isNowSuspended ? 'active' : 'suspended'
    const newStatusLabel = isNowSuspended ? 'ACTIVE' : 'SUSPENDED'

    try {
      await updateAdminUser(user.id, { status: newStatusLabel })

      setUsers((prev) => {
        const updated = prev.map((u) =>
          u.id === user.id
            ? { ...u, status: newStatus, statusLabel: newStatusLabel }
            : u
        )
        try {
          localStorage.setItem('nexus_admin_users', JSON.stringify(updated))
        } catch {
          // ignore
        }
        return updated
      })

      if (selectedUserForDetail && selectedUserForDetail.id === user.id) {
        setSelectedUserForDetail((prev) => ({
          ...prev,
          status: newStatus,
          statusLabel: newStatusLabel,
        }))
      }

      showToast(
        isNowSuspended
          ? `Account reinstated for ${user.name}`
          : `Account suspended for ${user.name}`
      )
    } catch (err) {
      showToast(`Failed to update status: ${err?.message || 'Server error'}`)
    }
  }

  const handleApproveKyc = (user) => {
    setUsers((prev) =>
      prev.map((u) =>
        u.id === user.id
          ? {
              ...u,
              status: 'active',
              statusLabel: 'ACTIVE',
              idType: 'Passport (KYC Verified)',
              securityIcon: 'verified',
              securityColor: 'text-emerald-700',
              score: 85,
            }
          : u
      )
    )

    if (selectedUserForDetail && selectedUserForDetail.id === user.id) {
      setSelectedUserForDetail((prev) => ({
        ...prev,
        status: 'active',
        statusLabel: 'ACTIVE',
        idType: 'Passport (KYC Verified)',
        securityIcon: 'verified',
        securityColor: 'text-emerald-700',
        score: 85,
      }))
    }

    showToast(`KYC documentation approved for ${user.name}`)
  }

  return (
    <div className="bg-[#FAF9F5] text-[#1b1c1a] min-h-screen flex flex-col font-sans antialiased">
      {/* Toast Notification */}
      {notificationToast && (
        <div className="fixed bottom-4 sm:bottom-6 right-4 sm:right-6 left-4 sm:left-auto z-50 bg-[#1b1c1a] text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center justify-center sm:justify-start gap-2.5 text-xs font-medium border border-gray-700 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <span className="material-symbols-outlined text-emerald-400 text-[18px]">
            check_circle
          </span>
          <span>{notificationToast}</span>
        </div>
      )}

      {/* Admin Top Navigation Header */}
      <AdminHeader activeNav="users" />

      {/* Main Content Area */}
      <main className="w-full pt-28 xl:pt-20 flex-1 bg-[#FAF9F5]">
        <div className="w-full max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-8">
          {/* Section 1: Page Header & Quick Overview Metric Pills */}
          <UserMetricsOverview metrics={metrics} />

          {/* Section 2: Toolbar & Comprehensive Search/Filter Controls */}
          <UserToolbar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            roleFilter={roleFilter}
            onRoleFilterChange={setRoleFilter}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            genderFilter={genderFilter}
            onGenderFilterChange={setGenderFilter}
            onResetFilters={handleResetFilters}
            onExportCsv={handleExportCsv}
            onCreateUser={() => setIsCreateModalOpen(true)}
          />

          {/* Section 3: User Data Table */}
          <UserTable
            users={paginatedUsers}
            selectedUserIds={selectedUserIds}
            onToggleSelectAll={handleToggleSelectAll}
            onToggleSelectUser={handleToggleSelectUser}
            onViewUserDetail={handleViewUserDetail}
            onEditUser={handleEditUser}
            onResetPassword={handleResetPassword}
            onToggleSuspend={handleToggleSuspend}
            onApproveKyc={handleApproveKyc}
          />

          {/* Section 4: Bottom Pagination Bar */}
          <UserPagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItemsCount={filteredUsers.length}
            displayedCount={paginatedUsers.length}
            selectedCount={selectedUserIds.length}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={(n) => {
              setRowsPerPage(n)
              setCurrentPage(1)
            }}
            onPageChange={setCurrentPage}
          />
        </div>
      </main>

      {/* Admin Footer */}
      <AdminFooter />

      {/* Create User Modal Dialog */}
      <CreateUserModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSaveUser={handleSaveUser}
      />

      {/* User Dossier Detail Drawer */}
      <UserDetailDrawer
        user={selectedUserForDetail}
        isOpen={isDetailDrawerOpen}
        onClose={() => setIsDetailDrawerOpen(false)}
        onResetPassword={handleResetPassword}
        onToggleSuspend={handleToggleSuspend}
        onApproveKyc={handleApproveKyc}
      />
    </div>
  )
}
