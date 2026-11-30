import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as client from './client'
import {
  fetchAdminRoles,
  createAdminRole,
  normalizeAdminRole,
} from './adminRoles'

describe('Admin Role APIs (SRS 3.1.1.2, UC-US-08..10)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('UC-US-10: fetchAdminRoles calls GET /admin/roles and returns normalized real roles', async () => {
    const rawRolesFromBackend = [
      {
        id: 'a0000000-0000-0000-0000-000000000001',
        name: 'ADMIN',
        role_code: 'ADMIN',
        description: 'System Administrator with full governance access',
        permissions: ['PRODUCT.CREATE', 'ROLE.MANAGE', 'USER.LIST'],
        assigned_users_count: 1234,
      },
      {
        id: 'a0000000-0000-0000-0000-000000000002',
        name: 'BUYER',
        role_code: 'BUYER',
        description: 'Standard Buyer platform account',
        permissions: ['READ_ONLY'],
        assigned_users_count: 0,
      },
    ]

    const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(rawRolesFromBackend)

    const result = await fetchAdminRoles()

    expect(requestSpy).toHaveBeenCalledWith('/admin/roles', { method: 'GET' })
    expect(result).toHaveLength(2)
    expect(result[0].code).toBe('ADMIN')
    expect(result[0].isSystem).toBe(true)
    expect(result[0].canDelete).toBe(false)
    expect(result[0].assignedUsersCount).toBe(1234)
    expect(result[1].code).toBe('BUYER')
    expect(result[1].badgeType).toBe('STANDARD')
    expect(result[1].assignedUsersCount).toBe(0)
  })

  it('fetchAdminRoles returns empty array when backend returns empty without fallback to mock', async () => {
    vi.spyOn(client, 'request').mockResolvedValue([])

    const result = await fetchAdminRoles()

    expect(result).toEqual([])
  })

  it('UC-US-08: createAdminRole sends name, role_code, description, privileges aligned with user-service CreateRoleRequest', async () => {
    const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({
      id: 'b1111111-1111-4111-8111-111111111111',
    })

    const payload = {
      name: 'Auditor & Compliance',
      code: 'AUDITOR',
      description: 'Audits transactions and dispute logs',
      permissions: ['USER.VIEW', 'USER.LIST'],
    }

    const result = await createAdminRole(payload)

    expect(requestSpy).toHaveBeenCalledWith('/admin/roles', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Auditor & Compliance',
        role_code: 'AUDITOR',
        description: 'Audits transactions and dispute logs',
        privileges: ['USER.VIEW', 'USER.LIST'],
      }),
    })
    expect(result.id).toBe('b1111111-1111-4111-8111-111111111111')
  })

  it('UC-US-08 / BR-2: createAdminRole defaults privileges to READ_ONLY if permissions empty', async () => {
    const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({
      id: 'c2222222-2222-4222-8222-222222222222',
    })

    const payload = {
      name: 'Guest Reviewer',
      code: 'GUEST_REVIEWER',
      description: 'Reviewer without elevated privileges',
      permissions: [],
    }

    await createAdminRole(payload)

    expect(requestSpy).toHaveBeenCalledWith('/admin/roles', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Guest Reviewer',
        role_code: 'GUEST_REVIEWER',
        description: 'Reviewer without elevated privileges',
        privileges: ['READ_ONLY'],
      }),
    })
  })

  it('normalizeAdminRole correctly classifies custom roles as deletable', () => {
    const customRole = {
      id: 'd3333333-3333-4333-8333-333333333333',
      name: 'Content Moderator',
      role_code: 'MODERATOR',
      description: 'Moderates listings',
      permissions: ['PRODUCT.VIEW', 'PRODUCT.UPDATE'],
    }

    const normalized = normalizeAdminRole(customRole)

    expect(normalized.code).toBe('MODERATOR')
    expect(normalized.isSystem).toBe(false)
    expect(normalized.canDelete).toBe(true)
    expect(normalized.badgeType).toBe('CUSTOM')
    expect(normalized.privilegeCount).toBe(2)
  })
})
