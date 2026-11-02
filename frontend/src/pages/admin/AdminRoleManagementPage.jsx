import { useState, useMemo, useEffect, useRef, lazy, Suspense } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import RoleTable from '../../components/admin/roles/RoleTable'
import { fetchAdminRoles, createAdminRole } from '../../api/adminRoles'

// Lazy loaded modals & drawers for performance optimization
const CreateRoleModal = lazy(() => import('../../components/admin/roles/CreateRoleModal'))
const RolePermissionDrawer = lazy(() => import('../../components/admin/roles/RolePermissionDrawer'))

export default function AdminRoleManagementPage() {
  // State-driven data management directly from user-service
  const [roles, setRoles] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Fetch real roles from user-service on mount
  useEffect(() => {
    let isMounted = true
    fetchAdminRoles()
      .then((loaded) => {
        if (isMounted) {
          setRoles(Array.isArray(loaded) ? loaded : [])
        }
      })
      .catch((err) => {
        console.error('Failed to load admin roles from user-service:', err)
        if (isMounted) {
          setLoadError(err?.message || 'Could not connect to user-service')
          setRoles([])
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [])

  const reloadRoles = async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const loaded = await fetchAdminRoles()
      setRoles(Array.isArray(loaded) ? loaded : [])
    } catch (err) {
      console.error('Failed to reload admin roles:', err)
      setLoadError(err?.message || 'Could not connect to user-service')
      setRoles([])
    } finally {
      setIsLoading(false)
    }
  }

  const metrics = useMemo(() => {
    return {
      totalRoles: roles.length,
      totalPrivileges: roles.reduce((sum, r) => sum + (r.permissions?.length || 0), 0),
      superuserTier: {
        count: `${roles.filter((r) => r.code?.includes('ADMIN') || r.scope === 'system').length} Roles`,
        badge: 'Full Access',
        description: 'Superuser & Platform Admin',
        icon: 'verified_user',
        iconColor: 'text-purple-600',
      },
      commercialRoles: {
        count: `${roles.filter((r) => r.scope === 'commercial' || r.code?.includes('SELLER')).length} Roles`,
        badge: 'Merchant & Buyer',
        description: 'Commercial participant tier',
        icon: 'storefront',
        iconColor: 'text-blue-600',
      },
      operationsRoles: {
        count: `${roles.filter((r) => r.scope === 'operations').length} Roles`,
        badge: 'Support & Ops',
        description: 'Auditor & Support specialists',
        icon: 'support_agent',
        iconColor: 'text-amber-600',
      },
      systemRoles: {
        count: `${roles.filter((r) => r.scope === 'service' || (!r.isSystem && r.scope !== 'commercial')).length} Roles`,
        badge: 'Custom Scopes',
        description: 'Custom tenant access roles',
        icon: 'api',
        iconColor: 'text-brand',
      },
    }
  }, [roles])

  // Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [scopeFilter, setScopeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [isMatrixFilterActive, setIsMatrixFilterActive] = useState(false)

  // Selection & Pagination
  const [selectedRoleIds, setSelectedRoleIds] = useState([])
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [currentPage, setCurrentPage] = useState(1)

  // Modals & Drawers
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [roleToEdit, setRoleToEdit] = useState(null)
  const [isMatrixDrawerOpen, setIsMatrixDrawerOpen] = useState(false)
  const [selectedRoleForMatrix, setSelectedRoleForMatrix] = useState(null)
  const [notificationToast, setNotificationToast] = useState(null)

  const searchInputRef = useRef(null)

  const showToast = (message) => {
    setNotificationToast(message)
    setTimeout(() => {
      setNotificationToast(null)
    }, 3500)
  }

  // Keyboard shortcut ⌘K / Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (searchInputRef.current) {
          searchInputRef.current.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Filter Logic
  const filteredRoles = useMemo(() => {
    return roles.filter((role) => {
      // Search Query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim()
        const matchName = role.name?.toLowerCase().includes(query)
        const matchCode = role.code?.toLowerCase().includes(query)
        const matchDesc = role.description?.toLowerCase().includes(query)
        if (!matchName && !matchCode && !matchDesc) {
          return false
        }
      }

      // Scope Filter
      if (scopeFilter !== 'all') {
        if (role.scope !== scopeFilter) {
          return false
        }
      }

      // Status Filter
      if (statusFilter === 'system') {
        if (!role.isSystem) return false
      } else if (statusFilter === 'custom') {
        if (role.isSystem) return false
      }

      // Matrix Filter
      if (isMatrixFilterActive) {
        if (role.privilegeCount < 5) return false
      }

      return true
    })
  }, [roles, searchQuery, scopeFilter, statusFilter, isMatrixFilterActive])

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredRoles.length / rowsPerPage))
  const paginatedRoles = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage
    return filteredRoles.slice(start, start + rowsPerPage)
  }, [filteredRoles, currentPage, rowsPerPage])

  // Handlers
  const handleToggleSelectRole = (roleId) => {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]
    )
  }

  const handleToggleSelectAll = () => {
    const selectableRoles = paginatedRoles.filter((r) => r.canDelete)
    const allSelected = selectableRoles.every((r) => selectedRoleIds.includes(r.id))
    if (allSelected) {
      setSelectedRoleIds([])
    } else {
      setSelectedRoleIds(selectableRoles.map((r) => r.id))
    }
  }

  const handleOpenCreateModal = () => {
    setRoleToEdit(null)
    setIsCreateModalOpen(true)
  }

  const handleOpenEditModal = (role) => {
    setRoleToEdit(role)
    setIsCreateModalOpen(true)
  }

  const handleSaveRole = async (roleData) => {
    setIsSubmitting(true)
    try {
      await createAdminRole(roleData)
      showToast(
        roleToEdit
          ? `Role "${roleData.name}" has been updated.`
          : `New role "${roleData.name}" created successfully in user-service.`
      )
      setIsCreateModalOpen(false)
      setRoleToEdit(null)
      await reloadRoles()
    } catch (err) {
      showToast(`Error saving role: ${err?.message || 'Server error'}`)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeleteRole = async (role) => {
    if (!role.canDelete) {
      showToast('System core roles cannot be deleted.')
      return
    }
    let ok = true
    if (window.nexusConfirm) {
      ok = await window.nexusConfirm({
        title: 'Delete Role',
        message: `Are you sure you want to delete the role "${role.name}"?`,
        confirmText: 'Delete Role',
        variant: 'danger',
      })
    } else if (typeof window !== 'undefined' && window.confirm) {
      ok = window.confirm(`Are you sure you want to delete the role "${role.name}"?`)
    }
    if (ok) {
      setRoles((prev) => prev.filter((r) => r.id !== role.id))
      setSelectedRoleIds((prev) => prev.filter((id) => id !== role.id))
      showToast(`Role "${role.name}" has been removed from workspace.`)
    }
  }

  const handleViewMatrix = (role) => {
    setSelectedRoleForMatrix(role)
    setIsMatrixDrawerOpen(true)
  }

  const handleExportMatrix = () => {
    const headers = [
      'Role Name',
      'Role Code',
      'Category',
      'Privileges Assigned',
      'Bound Users',
      'System Protected',
    ]
    const csvRows = [
      headers.join(','),
      ...filteredRoles.map((r) =>
        [
          `"${r.name}"`,
          `"${r.code}"`,
          `"${r.badgeType}"`,
          `"${r.privilegeCount}/${r.totalPrivileges}"`,
          `"${r.assignedUsersCount}"`,
          `"${r.isSystem ? 'YES' : 'NO'}"`,
        ].join(',')
      ),
    ]
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `nexus_rbac_roles_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
    showToast('RBAC Privilege Matrix exported successfully as CSV.')
  }

  return (
    <div className="bg-surface-warm font-sans text-charcoal antialiased min-h-screen flex flex-col">
      {/* Toast Notification */}
      {notificationToast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl bg-charcoal text-white shadow-xl border border-white/10 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <span className="material-symbols-outlined text-brand text-[20px]">check_circle</span>
          <span className="text-xs font-medium">{notificationToast}</span>
        </div>
      )}

      {/* 1. Global Top Navigation Bar */}
      <AdminHeader activeNav="roles" />

      {/* Main Content Container (offset for fixed header) */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-12 flex flex-col gap-6">
        {/* 2. Page Header Section & Metric Overview Cards */}
        <div className="flex flex-col gap-5">
          {/* Breadcrumb & Title Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-muted-text mb-1.5 font-medium">
                <a
                  href="/admin"
                  onClick={(e) => {
                    if (window.nexusNavigate) {
                      e.preventDefault()
                      window.nexusNavigate('/admin')
                    }
                  }}
                  className="hover:text-charcoal transition-colors"
                >
                  Admin Portal
                </a>
                <span>/</span>
                <span className="text-muted-text">Access Control</span>
                <span>/</span>
                <span className="text-charcoal font-semibold">Role Management</span>
              </div>
              <h1 className="font-display text-2xl md:text-[28px] font-bold text-charcoal tracking-tight">
                Role Management
              </h1>
              <p className="text-sm text-muted-text mt-1">
                Manage system roles, access control codes, and permission privilege matrices
              </p>
            </div>

            {/* Header Summary Badges / Skeleton */}
            <div className="flex items-center gap-3">
              {isLoading ? (
                <>
                  <div className="w-36 h-12 bg-surface-card border border-border-subtle rounded-lg animate-pulse" />
                  <div className="w-36 h-12 bg-surface-card border border-border-subtle rounded-lg animate-pulse" />
                </>
              ) : (
                <>
                  <div className="px-3.5 py-2 rounded-lg bg-surface-card border border-border-subtle flex items-center gap-2.5 shadow-xs">
                    <span className="material-symbols-outlined text-brand text-[20px]">
                      admin_panel_settings
                    </span>
                    <div className="text-left leading-tight">
                      <span className="text-[11px] text-muted-text block uppercase font-medium">
                        Defined Roles
                      </span>
                      <span className="text-sm font-bold text-charcoal">
                        {roles.length} Active Roles
                      </span>
                    </div>
                  </div>
                  <div className="px-3.5 py-2 rounded-lg bg-surface-card border border-border-subtle flex items-center gap-2.5 shadow-xs">
                    <span className="material-symbols-outlined text-muted-text text-[20px]">
                      vpn_key
                    </span>
                    <div className="text-left leading-tight">
                      <span className="text-[11px] text-muted-text block uppercase font-medium">
                        Total Privileges
                      </span>
                      <span className="text-sm font-bold text-charcoal">
                        {metrics.totalPrivileges} Permissions
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Quick KPI Stats Cards Grid (with Skeleton Loading) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {isLoading ? (
              [...Array(4)].map((_, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-surface-card border border-border-subtle flex flex-col justify-between gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)] animate-pulse h-28"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-3 bg-surface-tinted rounded w-24" />
                    <div className="w-5 h-5 bg-surface-tinted rounded-full" />
                  </div>
                  <div className="flex items-baseline justify-between">
                    <div className="h-6 bg-surface-tinted rounded w-20" />
                    <div className="h-4 bg-surface-tinted rounded w-16" />
                  </div>
                  <div className="h-2.5 bg-surface-tinted rounded w-32" />
                </div>
              ))
            ) : (
              <>
                {/* KPI 1: Superuser */}
                <div className="p-4 rounded-xl bg-surface-card border border-border-subtle flex flex-col justify-between gap-2 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                  <div className="flex items-center justify-between text-muted-text">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Superuser Tier
                    </span>
                    <span
                      className={`material-symbols-outlined text-[18px] ${metrics.superuserTier.iconColor}`}
                    >
                      {metrics.superuserTier.icon}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl font-bold font-display text-charcoal">
                      {metrics.superuserTier.count}
                    </span>
                    <span className="text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">
                      {metrics.superuserTier.badge}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-text">
                    {metrics.superuserTier.description}
                  </span>
                </div>

                {/* KPI 2: Commercial Roles */}
                <div className="p-4 rounded-xl bg-surface-card border border-border-subtle flex flex-col justify-between gap-2 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                  <div className="flex items-center justify-between text-muted-text">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Commercial Roles
                    </span>
                    <span
                      className={`material-symbols-outlined text-[18px] ${metrics.commercialRoles.iconColor}`}
                    >
                      {metrics.commercialRoles.icon}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl font-bold font-display text-charcoal">
                      {metrics.commercialRoles.count}
                    </span>
                    <span className="text-xs font-medium text-muted-text bg-surface-tinted px-2 py-0.5 rounded border border-border-subtle">
                      {metrics.commercialRoles.badge}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-text">
                    {metrics.commercialRoles.description}
                  </span>
                </div>

                {/* KPI 3: Operations & Support */}
                <div className="p-4 rounded-xl bg-surface-card border border-border-subtle flex flex-col justify-between gap-2 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                  <div className="flex items-center justify-between text-muted-text">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Operations & Support
                    </span>
                    <span
                      className={`material-symbols-outlined text-[18px] ${metrics.operationsRoles.iconColor}`}
                    >
                      {metrics.operationsRoles.icon}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl font-bold font-display text-charcoal">
                      {metrics.operationsRoles.count}
                    </span>
                    <span className="text-xs font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-100">
                      {metrics.operationsRoles.badge}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-text">
                    {metrics.operationsRoles.description}
                  </span>
                </div>

                {/* KPI 4: System Integration */}
                <div className="p-4 rounded-xl bg-surface-card border border-border-subtle flex flex-col justify-between gap-2 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                  <div className="flex items-center justify-between text-muted-text">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Custom Roles
                    </span>
                    <span
                      className={`material-symbols-outlined text-[18px] ${metrics.systemRoles.iconColor}`}
                    >
                      {metrics.systemRoles.icon}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl font-bold font-display text-charcoal">
                      {metrics.systemRoles.count}
                    </span>
                    <span className="text-xs font-medium text-brand bg-brand-light px-2 py-0.5 rounded border border-brand-border">
                      {metrics.systemRoles.badge}
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-text">
                    {metrics.systemRoles.description}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Load Error Alert with Retry button */}
        {loadError && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-amber-600 text-[22px]">warning</span>
              <div>
                <p className="text-sm font-semibold text-amber-900">User Service Connection Notice</p>
                <p className="text-xs text-amber-700">{loadError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={reloadRoles}
              className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition-colors cursor-pointer shrink-0"
            >
              Retry Connection
            </button>
          </div>
        )}

        {/* 3. Action Toolbar & Filter Hub */}
        <div className="rounded-xl bg-surface-card border border-border-subtle p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 shadow-xs">
          {/* Left: Search input & Scope filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
            {/* Search Input with ⌘K Badge */}
            <div className="relative flex-1 max-w-md">
              <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-text text-[18px]">
                search
              </span>
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search by role name, code, description..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                className="w-full h-10 pl-10 pr-16 rounded-lg bg-surface-warm border border-border-subtle text-sm text-charcoal placeholder:text-muted-text focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition-all"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-muted-text bg-surface-tinted px-1.5 py-0.5 rounded border border-border-subtle pointer-events-none">
                ⌘K
              </span>
            </div>

            {/* Scope Filter Dropdown */}
            <div className="flex items-center gap-2">
              <select
                value={scopeFilter}
                onChange={(e) => {
                  setScopeFilter(e.target.value)
                  setCurrentPage(1)
                }}
                aria-label="Filter by scope"
                className="h-10 px-3 rounded-lg bg-surface-warm border border-border-subtle text-xs text-charcoal font-medium focus:outline-none focus:border-brand transition-all cursor-pointer"
              >
                <option value="all">All Scopes</option>
                <option value="system">System Core</option>
                <option value="commercial">Commercial</option>
                <option value="operations">Operations & Support</option>
                <option value="service">Services & APIs</option>
              </select>

              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setCurrentPage(1)
                }}
                aria-label="Filter by type"
                className="h-10 px-3 rounded-lg bg-surface-warm border border-border-subtle text-xs text-charcoal font-medium focus:outline-none focus:border-brand transition-all cursor-pointer"
              >
                <option value="all">All Types</option>
                <option value="system">System Protected</option>
                <option value="custom">Custom Roles</option>
              </select>
            </div>
          </div>

          {/* Right: Matrix filter & Primary action button */}
          <div className="flex items-center gap-2.5 shrink-0 flex-wrap sm:flex-nowrap">
            <button
              type="button"
              onClick={() => setIsMatrixFilterActive(!isMatrixFilterActive)}
              className={`h-10 px-3.5 rounded-lg border text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                isMatrixFilterActive
                  ? 'bg-brand/10 border-brand text-brand shadow-xs'
                  : 'bg-surface-warm border-border-subtle text-charcoal hover:bg-surface-tinted'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">
                {isMatrixFilterActive ? 'filter_alt' : 'filter_list'}
              </span>
              <span>Privilege Matrix Filter</span>
            </button>

            <button
              type="button"
              onClick={handleExportMatrix}
              className="h-10 px-3 rounded-lg border border-border-subtle bg-surface-warm hover:bg-surface-tinted text-muted-text hover:text-charcoal transition-colors cursor-pointer flex items-center justify-center"
              title="Export RBAC Matrix (CSV)"
              aria-label="Export CSV"
            >
              <span className="material-symbols-outlined text-[18px]">download</span>
            </button>

            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="h-10 px-4 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold shadow-sm transition-all flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Create Role</span>
            </button>
          </div>
        </div>

        {/* 4. Primary Data Table with Skeleton Loading */}
        <RoleTable
          roles={paginatedRoles}
          selectedRoleIds={selectedRoleIds}
          onToggleSelectRole={handleToggleSelectRole}
          onToggleSelectAll={handleToggleSelectAll}
          onViewMatrix={handleViewMatrix}
          onEditRole={handleOpenEditModal}
          onDeleteRole={handleDeleteRole}
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(n) => {
            setRowsPerPage(n)
            setCurrentPage(1)
          }}
          isLoading={isLoading}
        />

        {/* 5. RBAC Architecture Advisory Card */}
        <div className="p-4 rounded-xl bg-surface-card border border-border-subtle flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-muted-text">
          <div className="flex items-start gap-3">
            <span className="material-symbols-outlined text-purple-600 text-[20px] shrink-0 mt-0.5">
              security
            </span>
            <div>
              <span className="font-bold text-charcoal block mb-0.5">
                Role-Based Access Control Architecture (SRS 3.1.1.2)
              </span>
              <p>
                Platform access scopes are strictly validated across service gateways and user-service.
                System core roles (ADMIN, BUYER, SELLER) are protected from deletion to preserve referential integrity.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-purple-50 text-purple-700 font-semibold border border-purple-200">
              <span className="material-symbols-outlined text-[14px]">lock</span>
              Immutability Enforced
            </span>
          </div>
        </div>
      </main>

      {/* Global Administrative Footer */}
      <AdminFooter />

      {/* Lazy-loaded Modals & Drawers with Suspense */}
      <Suspense fallback={null}>
        {isCreateModalOpen && (
          <CreateRoleModal
            key={roleToEdit ? roleToEdit.id : 'create-new'}
            isOpen={isCreateModalOpen}
            onClose={() => {
              setIsCreateModalOpen(false)
              setRoleToEdit(null)
            }}
            onSave={handleSaveRole}
            roleToEdit={roleToEdit}
            isSubmitting={isSubmitting}
          />
        )}

        {isMatrixDrawerOpen && selectedRoleForMatrix && (
          <RolePermissionDrawer
            isOpen={isMatrixDrawerOpen}
            onClose={() => {
              setIsMatrixDrawerOpen(false)
              setSelectedRoleForMatrix(null)
            }}
            role={selectedRoleForMatrix}
            onEditRole={handleOpenEditModal}
          />
        )}
      </Suspense>
    </div>
  )
}
