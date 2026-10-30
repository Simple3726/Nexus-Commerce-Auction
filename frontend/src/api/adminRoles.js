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
        ? 'Full system governance & supervisor control'
        : isSeller
          ? 'Store catalog & live auction host capabilities'
          : isBuyer
            ? 'Marketplace checkout and competitive live bidding'
            : 'Custom tenant access privilege role'),
    description:
      r.description ||
      (isAdmin
        ? 'System Administrator with full governance access across infrastructure, catalog moderation, and user auditing.'
        : isSeller
          ? 'Merchant / Seller platform account with store catalog creation and auction listing capabilities.'
          : isBuyer
            ? 'Standard Buyer platform account for browsing products and submitting live bids.'
            : `Role ${code} platform account`),
    privilegeCount: permissions.length || (isWildcard ? 13 : 1),
    totalPrivileges: 13, // Total available privileges across User, Role, Product, and Read-Only modules
    isWildcard,
    privilegeSnippet: isWildcard ? 'Full Administrator Governance (*)' : null,
    permissionPills: permissions.length > 0 ? permissions.slice(0, 3) : ['READ_ONLY'],
    assignedUsersCount: r.assignedUsersCount ?? (isAdmin ? 1 : isSeller ? 6 : isBuyer ? 9 : 0),
    assignedUsersUnit:
      r.assignedUsersUnit ||
      (isAdmin ? 'administrator' : isSeller ? 'merchants' : isBuyer ? 'buyers' : 'users'),
    securityNote:
      r.securityNote ||
      (isAdmin ? 'Enforced Hardware 2FA' : isSeller ? 'Tier 1-3 Verified' : 'Default on Sign-Up'),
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
