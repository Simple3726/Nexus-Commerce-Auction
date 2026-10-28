import { useState, useMemo, useEffect, useRef } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import RoleTable from '../../components/admin/roles/RoleTable'
import CreateRoleModal from '../../components/admin/roles/CreateRoleModal'
import RolePermissionDrawer from '../../components/admin/roles/RolePermissionDrawer'
export default function AdminRoleManagementPage() {
  const [roles, setRoles] = useState([])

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
        count: `${roles.filter((r) => r.scope === 'service').length} Roles`,
        badge: 'M2M Scopes',
        description: 'Service & Integration workers',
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
        const matchName = role.name.toLowerCase().includes(query)
        const matchCode = role.code.toLowerCase().includes(query)
        const matchDesc = role.description.toLowerCase().includes(query)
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
        if (role.privilegeCount < 20) return false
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

  const handleSaveRole = (roleData) => {
    if (roleToEdit) {
      setRoles((prev) =>
        prev.map((r) => (r.id === roleData.id ? { ...r, ...roleData } : r))
      )
      showToast(`Role "${roleData.name}" has been updated successfully.`)
    } else {
      setRoles((prev) => [roleData, ...prev])
      showToast(`New role "${roleData.name}" has been created.`)
    }
  }

  const handleDeleteRole = (role) => {
    if (!role.canDelete) {
      showToast('System core roles cannot be deleted.')
      return
    }
    if (window.confirm(`Are you sure you want to delete the role "${role.name}"?`)) {
      setRoles((prev) => prev.filter((r) => r.id !== role.id))
      setSelectedRoleIds((prev) => prev.filter((id) => id !== role.id))
      showToast(`Role "${role.name}" has been deleted.`)
    }
  }

  const handleViewMatrix = (role) => {
    setSelectedRoleForMatrix(role)
    setIsMatrixDrawerOpen(true)
  }

  const handleExportMatrix = () => {
    const headers = ['Role Name', 'Role Code', 'Category', 'Privileges Assigned', 'Bound Users', 'System Protected']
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
          <span className="material-symbols-outlined text-brand text-[20px]">
            check_circle
          </span>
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

            {/* Header Summary Badges */}
            <div className="flex items-center gap-3">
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
            </div>
          </div>

          {/* Quick KPI Stats Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
                  System Integration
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
          </div>
        </div>

        {/* 3. Main Content Area & Toolbar */}
        <div className="p-4 rounded-xl bg-surface-card border border-border-subtle shadow-[0_1px_3px_rgba(0,0,0,0.02)] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          {/* Left side: Search input with ⌘K shortcut */}
          <div className="flex-1 max-w-md relative flex items-center">
            <span className="material-symbols-outlined absolute left-3.5 text-muted-text text-[20px] pointer-events-none">
              search
            </span>
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search roles by name or role code..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              className="w-full h-10 pl-10 pr-12 rounded-lg bg-surface-warm border border-border-subtle text-charcoal placeholder:text-muted-text/70 text-sm focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand transition-all"
            />
            <kbd className="absolute right-3 px-1.5 py-0.5 rounded text-[10px] font-mono text-muted-text bg-white border border-border-subtle shadow-2xs">
              ⌘K
            </kbd>
          </div>

          {/* Center: Filters */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <select
                value={scopeFilter}
                onChange={(e) => {
                  setScopeFilter(e.target.value)
                  setCurrentPage(1)
                }}
                aria-label="Filter by access scope"
                className="h-10 pl-3 pr-8 rounded-lg bg-surface-card border border-border-subtle text-sm text-charcoal font-medium focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand appearance-none cursor-pointer"
              >
                <option value="all">All Access Scopes</option>
                <option value="admin">System Administration</option>
                <option value="commercial">Commercial & Trading</option>
                <option value="operations">Support & Disputes</option>
              </select>
              <span className="material-symbols-outlined absolute right-2.5 top-2.5 text-muted-text pointer-events-none text-[18px]">
                expand_more
              </span>
            </div>

            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setCurrentPage(1)
                }}
                aria-label="Filter by status"
                className="h-10 pl-3 pr-8 rounded-lg bg-surface-card border border-border-subtle text-sm text-charcoal font-medium focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand appearance-none cursor-pointer"
              >
                <option value="all">Status: All Active</option>
                <option value="system">System Protected (Default)</option>
                <option value="custom">Custom Tenant Roles</option>
              </select>
              <span className="material-symbols-outlined absolute right-2.5 top-2.5 text-muted-text pointer-events-none text-[18px]">
                expand_more
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsMatrixFilterActive((prev) => !prev)}
              className={`h-10 px-3.5 rounded-lg border text-sm font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                isMatrixFilterActive
                  ? 'border-brand bg-brand-light text-brand font-semibold'
                  : 'border-border-subtle bg-surface-warm hover:bg-surface-tinted text-muted-text hover:text-charcoal'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">tune</span>
              <span>Matrix Filter</span>
            </button>
          </div>

          {/* Right side: Action Buttons */}
          <div className="shrink-0 flex items-center gap-3">
            <button
              type="button"
              onClick={handleExportMatrix}
              className="h-10 px-4 rounded-lg border border-border-subtle bg-surface-card hover:bg-surface-tinted text-charcoal text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer shadow-2xs"
            >
              <span className="material-symbols-outlined text-[18px] text-muted-text">
                download
              </span>
              <span>Export Matrix</span>
            </button>

            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="h-10 px-4 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-semibold shadow-sm hover:shadow transition-all flex items-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>+ Create New Role</span>
            </button>
          </div>
        </div>

        {/* 4. Role Data Table Container */}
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
          onRowsPerPageChange={(newVal) => {
            setRowsPerPage(newVal)
            setCurrentPage(1)
          }}
        />

        {/* Quick Permission Matrix Preview Accordion Card */}
        <div className="p-5 rounded-xl bg-surface-card border border-border-subtle shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border-subtle">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-brand-light text-brand flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]">grid_view</span>
              </div>
              <div>
                <h3 className="text-sm font-bold text-charcoal">
                  Quick Privilege Matrix Legend
                </h3>
                <p className="text-xs text-muted-text">
                  Standard permission categories mapped to role assignments
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleViewMatrix(roles[0])}
              className="text-xs font-semibold text-brand hover:text-brand-hover inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <span>Open Full RBAC Matrix View</span>
              <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 pt-4 text-xs">
            <div className="p-3 rounded-lg bg-surface-warm border border-border-subtle flex flex-col gap-1.5">
              <span className="font-semibold text-charcoal flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                System Governance
              </span>
              <p className="text-muted-text text-[11px] leading-tight">
                Config, Audit Logs, Event Traces, User Bans, Security Tokens
              </p>
            </div>
            <div className="p-3 rounded-lg bg-surface-warm border border-border-subtle flex flex-col gap-1.5">
              <span className="font-semibold text-charcoal flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                Catalog & Live Bidding
              </span>
              <p className="text-muted-text text-[11px] leading-tight">
                Lot Creation, Reserve Settings, Anti-sniping timers, Order Fulfillment
              </p>
            </div>
            <div className="p-3 rounded-lg bg-surface-warm border border-border-subtle flex flex-col gap-1.5">
              <span className="font-semibold text-charcoal flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                Dispute Resolution
              </span>
              <p className="text-muted-text text-[11px] leading-tight">
                Escrow Freezes, Evidence Audits, Payout Overrides, Courier Claims
              </p>
            </div>
            <div className="p-3 rounded-lg bg-surface-warm border border-border-subtle flex flex-col gap-1.5">
              <span className="font-semibold text-charcoal flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                Financial Clearing
              </span>
              <p className="text-muted-text text-[11px] leading-tight">
                Vietcombank Gateway, Escrow Vault Reconciliations, VAT Invoicing
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Global Administrative Footer */}
      <AdminFooter />

      {/* Modals & Drawers */}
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
    </div>
  )
}
