import { useState, useMemo, useEffect, useRef, lazy, Suspense } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import RoleTable from '../../components/admin/roles/RoleTable'
import { fetchAdminRoles, createAdminRole } from '../../api/adminRoles'
import { Button } from '../../components/ui/button'
import { Badge } from '../../components/ui/badge'
import { Card } from '../../components/ui/card'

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
          setLoadError(err?.message || 'Không thể kết nối đến user-service')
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
      setLoadError(err?.message || 'Không thể kết nối đến user-service')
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
        count: `${roles.filter((r) => r.code?.includes('ADMIN') || r.scope === 'system').length} vai trò`,
        badge: 'Toàn Quyền',
        description: 'Quản trị tối cao & Quản trị Sàn',
        icon: 'verified_user',
        iconColor: 'text-purple-600',
      },
      commercialRoles: {
        count: `${roles.filter((r) => r.scope === 'commercial' || r.code?.includes('SELLER')).length} vai trò`,
        badge: 'Thương Mại',
        description: 'Người Bán & Người Mua',
        icon: 'storefront',
        iconColor: 'text-blue-600',
      },
      operationsRoles: {
        count: `${roles.filter((r) => r.scope === 'operations').length} vai trò`,
        badge: 'Vận Hành & CSKH',
        description: 'Kiểm toán & Trọng tài khiếu nại',
        icon: 'support_agent',
        iconColor: 'text-amber-600',
      },
      systemRoles: {
        count: `${roles.filter((r) => r.scope === 'service' || (!r.isSystem && r.scope !== 'commercial')).length} vai trò`,
        badge: 'Tùy Chỉnh',
        description: 'Vai trò phân quyền mở rộng',
        icon: 'api',
        iconColor: 'text-[#E46E2E]',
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

  // Keyboard shortcut Ctrl+K / Cmd+K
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
          ? `Vai trò "${roleData.name}" đã được cập nhật thành công.`
          : `Đã tạo vai trò mới "${roleData.name}" vào hệ thống user-service.`
      )
      setIsCreateModalOpen(false)
      setRoleToEdit(null)
      await reloadRoles()
    } catch (err) {
      showToast(`Lỗi lưu vai trò: ${err?.message || 'Lỗi máy chủ'}`)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeleteRole = async (role) => {
    if (!role.canDelete) {
      showToast('Vai trò cốt lõi hệ thống không thể xóa.')
      return
    }
    let ok = true
    if (window.nexusConfirm) {
      ok = await window.nexusConfirm({
        title: 'Xóa Vai Trò',
        message: `Bạn có chắc chắn muốn xóa vai trò "${role.name}" không?`,
        confirmText: 'Xóa vai trò',
        variant: 'danger',
      })
    } else if (typeof window !== 'undefined' && window.confirm) {
      ok = window.confirm(`Bạn có chắc chắn muốn xóa vai trò "${role.name}" không?`)
    }
    if (ok) {
      setRoles((prev) => prev.filter((r) => r.id !== role.id))
      setSelectedRoleIds((prev) => prev.filter((id) => id !== role.id))
      showToast(`Vai trò "${role.name}" đã được xóa khỏi hệ thống.`)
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
    showToast('Đã xuất ma trận đặc quyền RBAC thành file CSV.')
  }

  return (
    <div className="bg-[#FAF9F5] text-[#1b1c1a] min-h-screen flex flex-col font-sans antialiased">
      {/* Toast Notification */}
      {notificationToast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#1b1c1a] text-white shadow-xl border border-gray-700 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <span className="material-symbols-outlined text-emerald-400 text-[18px]">check_circle</span>
          <span className="text-xs font-medium">{notificationToast}</span>
        </div>
      )}

      {/* 1. Global Top Navigation Bar */}
      <AdminHeader activeNav="roles" />

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1536px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-12 flex flex-col gap-6">
        {/* 2. Page Header Section & Metric Overview Cards */}
        <div className="flex flex-col gap-5">
          {/* Breadcrumb & Title Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#737373] mb-1 font-medium">
                <a
                  href="/admin"
                  onClick={(e) => {
                    if (window.nexusNavigate) {
                      e.preventDefault()
                      window.nexusNavigate('/admin')
                    }
                  }}
                  className="hover:text-[#222222] transition-colors"
                >
                  Quản Trị Sàn
                </a>
                <span>/</span>
                <span className="text-[#737373]">Phân Quyền</span>
                <span>/</span>
                <span className="text-[#222222] font-semibold">Vai Trò Hệ Thống</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-[#222222] tracking-tight flex items-center gap-2.5">
                <span>Quản Lý Vai Trò &amp; Phân Quyền (RBAC)</span>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                  Kiểm Soát Truy Cập
                </span>
              </h1>
              <p className="text-xs text-[#737373] mt-0.5">
                Quản lý các vai trò hệ thống, mã định danh phân quyền và ma trận đặc quyền bảo mật
              </p>
            </div>

            {/* Header Summary Badges */}
            <div className="flex items-center gap-2.5">
              {isLoading ? (
                <>
                  <div className="w-32 h-10 bg-white border border-[#E5E2DA] rounded-xl animate-pulse" />
                  <div className="w-32 h-10 bg-white border border-[#E5E2DA] rounded-xl animate-pulse" />
                </>
              ) : (
                <>
                  <div className="px-3.5 py-2 rounded-xl bg-white border border-[#E5E2DA] flex items-center gap-2.5 shadow-2xs">
                    <span className="material-symbols-outlined text-[#E46E2E] text-[20px]">
                      admin_panel_settings
                    </span>
                    <div className="text-left leading-tight">
                      <span className="text-[11px] text-[#737373] block uppercase font-medium">
                        Vai Trò Kích Hoạt
                      </span>
                      <span className="text-xs font-bold text-[#222222]">
                        {roles.length} vai trò
                      </span>
                    </div>
                  </div>
                  <div className="px-3.5 py-2 rounded-xl bg-white border border-[#E5E2DA] flex items-center gap-2.5 shadow-2xs">
                    <span className="material-symbols-outlined text-[#737373] text-[20px]">
                      vpn_key
                    </span>
                    <div className="text-left leading-tight">
                      <span className="text-[11px] text-[#737373] block uppercase font-medium">
                        Tổng Đặc Quyền
                      </span>
                      <span className="text-xs font-bold text-[#222222]">
                        {metrics.totalPrivileges} đặc quyền
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Quick KPI Stats Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {isLoading ? (
              [...Array(4)].map((_, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-white border border-[#E5E2DA] shadow-xs flex flex-col justify-between gap-3 animate-pulse h-28"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-3 bg-[#E5E2DA] rounded w-24" />
                    <div className="w-5 h-5 bg-[#E5E2DA] rounded-full" />
                  </div>
                  <div className="h-6 bg-[#E5E2DA] rounded w-20" />
                  <div className="h-2.5 bg-[#E5E2DA] rounded w-32" />
                </div>
              ))
            ) : (
              <>
                {/* KPI 1: Superuser */}
                <Card className="p-4 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-[#737373]">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Cấp Quản Trị Tối Cao
                    </span>
                    <span className={`material-symbols-outlined text-[18px] ${metrics.superuserTier.iconColor}`}>
                      {metrics.superuserTier.icon}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl font-black text-[#222222]">
                      {metrics.superuserTier.count}
                    </span>
                    <Badge variant="outline" className="text-purple-700 bg-purple-50 border-purple-200">
                      {metrics.superuserTier.badge}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-[#737373]">
                    {metrics.superuserTier.description}
                  </span>
                </Card>

                {/* KPI 2: Commercial Roles */}
                <Card className="p-4 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-[#737373]">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Khối Thương Mại
                    </span>
                    <span className={`material-symbols-outlined text-[18px] ${metrics.commercialRoles.iconColor}`}>
                      {metrics.commercialRoles.icon}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl font-black text-[#222222]">
                      {metrics.commercialRoles.count}
                    </span>
                    <Badge variant="outline" className="text-blue-700 bg-blue-50 border-blue-200">
                      {metrics.commercialRoles.badge}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-[#737373]">
                    {metrics.commercialRoles.description}
                  </span>
                </Card>

                {/* KPI 3: Operations & Support */}
                <Card className="p-4 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-[#737373]">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Vận Hành &amp; Hỗ Trợ
                    </span>
                    <span className={`material-symbols-outlined text-[18px] ${metrics.operationsRoles.iconColor}`}>
                      {metrics.operationsRoles.icon}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl font-black text-[#222222]">
                      {metrics.operationsRoles.count}
                    </span>
                    <Badge variant="outline" className="text-amber-700 bg-amber-50 border-amber-200">
                      {metrics.operationsRoles.badge}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-[#737373]">
                    {metrics.operationsRoles.description}
                  </span>
                </Card>

                {/* KPI 4: Custom Roles */}
                <Card className="p-4 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between text-[#737373]">
                    <span className="text-xs font-semibold uppercase tracking-wider">
                      Vai Trò Tùy Chỉnh
                    </span>
                    <span className={`material-symbols-outlined text-[18px] ${metrics.systemRoles.iconColor}`}>
                      {metrics.systemRoles.icon}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1">
                    <span className="text-2xl font-black text-[#222222]">
                      {metrics.systemRoles.count}
                    </span>
                    <Badge variant="outline" className="text-[#E46E2E] bg-orange-50 border-orange-200">
                      {metrics.systemRoles.badge}
                    </Badge>
                  </div>
                  <span className="text-[11px] text-[#737373]">
                    {metrics.systemRoles.description}
                  </span>
                </Card>
              </>
            )}
          </div>
        </div>

        {/* Load Error Alert with Retry button */}
        {loadError && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-amber-600 text-[22px]">warning</span>
              <div>
                <p className="text-xs font-bold text-amber-900">Thông Báo Kết Nối Dịch Vụ Người Dùng</p>
                <p className="text-xs text-amber-700">{loadError}</p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={reloadRoles}
              className="bg-white border-amber-300 text-amber-900 hover:bg-amber-100 shrink-0"
            >
              Thử Lại Kết Nối
            </Button>
          </div>
        )}

        {/* 3. Action Toolbar & Filter Hub */}
        <div className="rounded-2xl bg-white border border-[#E5E2DA] p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 shadow-xs">
          {/* Left: Search input & Scope filters */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
            {/* Search Input with Ctrl+K Badge */}
            <div className="relative flex-1 max-w-md">
              <span className="material-symbols-outlined absolute left-3 top-2 text-[#737373] text-[18px]">
                search
              </span>
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Tìm kiếm theo tên vai trò, mã role_code, mô tả..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                className="w-full h-9 pl-9 pr-12 rounded-xl bg-white border border-[#E5E2DA] text-xs text-[#222222] placeholder:text-[#737373] focus:outline-none focus:border-[#E46E2E] transition-all"
              />
              <span className="absolute right-2.5 top-2 text-[10px] font-mono text-[#737373] bg-[#FAF9F5] px-1.5 py-0.5 rounded border border-[#E5E2DA] pointer-events-none">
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
                aria-label="Lọc theo phạm vi"
                className="h-9 px-3 rounded-xl bg-white border border-[#E5E2DA] text-xs text-[#222222] font-semibold focus:outline-none focus:border-[#E46E2E] transition-all cursor-pointer"
              >
                <option value="all">Tất Cả Phạm Vi</option>
                <option value="system">Hệ Thống Cốt Lõi</option>
                <option value="commercial">Thương Mại &amp; Mua Bán</option>
                <option value="operations">Vận Hành &amp; Trọng Tài</option>
                <option value="service">Dịch Vụ &amp; Tích Hợp</option>
              </select>

              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value)
                  setCurrentPage(1)
                }}
                aria-label="Lọc theo loại vai trò"
                className="h-9 px-3 rounded-xl bg-white border border-[#E5E2DA] text-xs text-[#222222] font-semibold focus:outline-none focus:border-[#E46E2E] transition-all cursor-pointer"
              >
                <option value="all">Tất Cả Loại Vai Trò</option>
                <option value="system">Hệ Thống Bảo Vệ</option>
                <option value="custom">Vai Trò Tùy Chỉnh</option>
              </select>
            </div>
          </div>

          {/* Right: Matrix filter & Primary action button */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
            <button
              type="button"
              onClick={() => setIsMatrixFilterActive(!isMatrixFilterActive)}
              className={`h-9 px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                isMatrixFilterActive
                  ? 'bg-orange-50 border-[#E46E2E] text-[#E46E2E] shadow-2xs'
                  : 'bg-white border-[#E5E2DA] text-[#222222] hover:bg-[#F4F1EA]'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                {isMatrixFilterActive ? 'filter_alt' : 'filter_list'}
              </span>
              <span>Lọc Ma Trận Quyền</span>
            </button>

            <button
              type="button"
              onClick={handleExportMatrix}
              className="h-9 px-3 rounded-xl border border-[#E5E2DA] bg-white hover:bg-[#F4F1EA] text-[#737373] hover:text-[#222222] transition-colors cursor-pointer flex items-center justify-center"
              title="Xuất Ma Trận Quyền RBAC (CSV)"
              aria-label="Xuất CSV"
            >
              <span className="material-symbols-outlined text-[18px]">download</span>
            </button>

            <Button
              variant="brand"
              size="sm"
              onClick={handleOpenCreateModal}
              className="gap-1.5 shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]">add</span>
              <span>Tạo Vai Trò Mới</span>
            </Button>
          </div>
        </div>

        {/* 4. Primary Data Table */}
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
