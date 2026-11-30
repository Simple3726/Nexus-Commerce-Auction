import { request } from './client'

/**
 * Fetch all admin roles with privileges directly from user-service backend.
 * Endpoints: GET /api/v1/admin/roles (SRS 3.1.1.2, UC-US-10)
 */
export async function fetchAdminRoles() {
  const res = await request('/admin/roles', {
    method: 'GET',
  })

  const items = Array.isArray(res)
    ? res
    : res?.items || res?.data?.items || (Array.isArray(res?.data) ? res.data : [])

  if (!Array.isArray(items)) {
    return []
  }

  return items.map(normalizeAdminRole)
}

const SYSTEM_ROLE_DESCRIPTIONS_VI = {
  'system administrator with full governance access':
    'Quản trị viên hệ thống với toàn quyền điều hành hạ tầng, kiểm duyệt danh mục và giám sát người dùng.',
  'merchant / seller platform account':
    'Tài khoản Người bán với quyền tạo sản phẩm, quản lý kho hàng và tổ chức đấu giá trực tiếp.',
  'standard buyer platform account':
    'Tài khoản Người mua tiêu chuẩn dùng để duyệt sản phẩm, đặt hàng và tham gia trả giá.',
}

/**
 * Normalize role object into standard shape expected by UI tables and matrix drawers.
 * Aligns with RoleResponse (com.nexus.user.application.dto.RoleResponse) from user-service.
 */
export function normalizeAdminRole(r) {
  const code = (r.role_code || r.roleCode || r.code || '').toUpperCase()
  const isAdmin = code === 'ADMIN' || code.includes('ADMIN') || r.scope === 'system'
  const isSeller = code === 'SELLER' || code.includes('SELLER')
  const isBuyer = code === 'BUYER' || code.includes('BUYER')

  let badgeType = r.badgeType
  if (!badgeType) {
    if (isAdmin) badgeType = 'SYSTEM CORE'
    else if (isSeller) badgeType = 'COMMERCIAL'
    else if (isBuyer) badgeType = 'STANDARD'
    else badgeType = (r.scope || 'CUSTOM').toUpperCase()
  }

  let badgeColor = r.badgeColor
  if (!badgeColor) {
    if (isAdmin) badgeColor = 'purple'
    else if (isSeller) badgeColor = 'blue'
    else if (isBuyer) badgeColor = 'emerald'
    else badgeColor = 'orange'
  }

  let icon = r.icon
  if (!icon) {
    if (isAdmin) icon = 'admin_panel_settings'
    else if (isSeller) icon = 'store'
    else if (isBuyer) icon = 'shopping_bag'
    else icon = 'gavel'
  }

  const permissions = Array.isArray(r.permissions) ? r.permissions : []
  const isWildcard = Boolean(r.isWildcard ?? isAdmin)

  const isSystem = Boolean(r.isSystem ?? (isAdmin || isSeller || isBuyer))
  const canDelete = Boolean(r.canDelete ?? !isSystem)

  return {
    id: r.id,
    name: r.name || code,
    code,
    role_code: code,
    scope: r.scope || (isAdmin ? 'system' : 'commercial'),
    badgeType,
    badgeColor,
    icon,
    subtitle:
      r.subtitle ||
      (isAdmin
        ? 'Toàn quyền quản trị & giám sát hệ thống'
        : isSeller
          ? 'Quản lý gian hàng & tổ chức phiên đấu giá'
          : isBuyer
            ? 'Mua sắm trực tiếp & tham gia đấu giá'
            : 'Vai trò phân quyền tùy chỉnh'),
    description: (() => {
      const rawDesc = (r.description || '').trim()
      if (rawDesc) {
        const mapped = SYSTEM_ROLE_DESCRIPTIONS_VI[rawDesc.toLowerCase()]
        if (mapped) return mapped
        return rawDesc
      }
      return isAdmin
        ? 'Quản trị viên hệ thống với toàn quyền điều hành hạ tầng, kiểm duyệt danh mục và giám sát người dùng.'
        : isSeller
          ? 'Tài khoản Người bán với quyền tạo sản phẩm, quản lý kho hàng và tổ chức đấu giá trực tiếp.'
          : isBuyer
            ? 'Tài khoản Người mua tiêu chuẩn dùng để duyệt sản phẩm, đặt hàng và tham gia trả giá.'
            : `Vai trò ${code} với phạm vi quyền hạn được cấu hình riêng.`
    })(),
    privilegeCount: permissions.length || (isWildcard ? 13 : 1),
    totalPrivileges: 13, // Total available privileges across User, Role, Product, and Read-Only modules
    isWildcard,
    privilegeSnippet: isWildcard ? 'Toàn quyền quản trị hệ thống (*)' : null,
    permissionPills: permissions.length > 0 ? permissions.slice(0, 3) : ['READ_ONLY'],
    assignedUsersCount: r.assigned_users_count ?? r.assignedUsersCount ?? r.userCount ?? null,
    assignedUsersUnit:
      r.assignedUsersUnit ||
      (isAdmin ? 'quản trị viên' : isSeller ? 'người bán' : isBuyer ? 'người mua' : 'người dùng'),
    securityNote: r.securityNote || null,
    isSystem,
    canDelete,
    permissions,
    created_at: r.created_at || r.createdAt || new Date().toISOString(),
    updated_at: r.updated_at || r.updatedAt || new Date().toISOString(),
  }
}

/**
 * Create a new custom role in user-service backend.
 * Endpoints: POST /api/v1/admin/roles (SRS 3.1.1.2, UC-US-08)
 * Payload aligns with CreateRoleRequest:
 *   - name: String (not blank)
 *   - role_code: String (not blank, unique)
 *   - description: String
 *   - privileges: List<String> (defaults to READ_ONLY if empty)
 */
export async function createAdminRole(roleData) {
  const roleCode = (roleData.code || roleData.role_code || roleData.roleCode || '')
    .toUpperCase()
    .trim()

  const privileges =
    Array.isArray(roleData.permissions) && roleData.permissions.length > 0
      ? roleData.permissions
      : ['READ_ONLY']

  const payload = {
    name: (roleData.name || '').trim(),
    role_code: roleCode,
    description: roleData.description || '',
    privileges,
  }

  const res = await request('/admin/roles', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

  return res?.data || res
}

