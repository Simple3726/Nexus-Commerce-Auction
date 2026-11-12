import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as client from './client'
import {
  normalizeAdminAuditLog,
  normalizeAdminEventLog,
  fetchAdminAuditLogs,
  createAdminAuditLog,
  fetchAdminEventLogs,
} from './adminLogs'

describe('Admin Logs API (Audit & Event Logs)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  describe('normalizeAdminAuditLog', () => {
    it('returns null for nullish input', () => {
      expect(normalizeAdminAuditLog(null)).toBeNull()
      expect(normalizeAdminAuditLog(undefined)).toBeNull()
    })

    it('normalizes full AuditLogResponse object correctly', () => {
      const raw = {
        id: '99000000-0000-0000-0000-000000000001',
        timestamp: '2026-11-12T08:00:00Z',
        relativeTime: '5 phút trước',
        action: 'UPDATE_SYSTEM_SETTINGS',
        service: 'user-service',
        category: 'auth',
        actor: {
          id: 'admin-01',
          name: 'Super Admin',
          role: 'ADMIN',
          type: 'ADMIN',
        },
        ip: '192.168.1.100',
        location: 'Hà Nội, VN',
        targetType: 'SYSTEM_CONFIG',
        targetId: 'CFG-100',
        hashFull: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        hashShort: 'e3b0c44298...b855',
        payload: { changedKey: 'max_login_attempts', value: 5 },
      }

      const normalized = normalizeAdminAuditLog(raw)
      expect(normalized.id).toBe('99000000-0000-0000-0000-000000000001')
      expect(normalized.action).toBe('UPDATE_SYSTEM_SETTINGS')
      expect(normalized.actor.name).toBe('Super Admin')
      expect(normalized.actor.role).toBe('ADMIN')
      expect(normalized.ip).toBe('192.168.1.100')
      expect(normalized.hashFull).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
      expect(normalized.hashShort).toBe('e3b0c44298...b855')
      expect(normalized.payload.changedKey).toBe('max_login_attempts')
    })

    it('handles fallback and generates hashShort when fields are missing', () => {
      const raw = {
        id: 'aud-42',
        action: 'USER_LOGIN',
        actorName: 'Nguyen Van A',
        actorId: 'usr-1',
        actorRole: 'USER',
        ipAddress: '10.0.0.1',
        sha256: 'a1b2c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef0',
      }

      const normalized = normalizeAdminAuditLog(raw, 5)
      expect(normalized.id).toBe('aud-42')
      expect(normalized.actor.name).toBe('Nguyen Van A')
      expect(normalized.actor.id).toBe('usr-1')
      expect(normalized.ip).toBe('10.0.0.1')
      expect(normalized.hashFull).toBe('a1b2c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef0')
      expect(normalized.hashShort).toBe('a1b2c3d4e5...def0')
    })
  })

  describe('normalizeAdminEventLog', () => {
    it('returns null for nullish input', () => {
      expect(normalizeAdminEventLog(null)).toBeNull()
      expect(normalizeAdminEventLog(undefined)).toBeNull()
    })

    it('normalizes EventLogResponse object correctly', () => {
      const raw = {
        id: 'evt-101',
        eventId: 'outbox-uuid-1234',
        timestamp: '2026-11-12T08:15:00Z',
        relativeTime: 'Vừa xong',
        action: 'ORDER_CREATED',
        service: 'commerce-service',
        severity: 'CRITICAL',
        message: 'Order #ORD-999 created successfully',
        operator: {
          id: 'user-88',
          name: 'Jane Doe',
          type: 'BUYER',
        },
        payload: { orderId: 'ORD-999', total: 500000 },
      }

      const normalized = normalizeAdminEventLog(raw)
      expect(normalized.id).toBe('evt-101')
      expect(normalized.eventId).toBe('outbox-uuid-1234')
      expect(normalized.action).toBe('ORDER_CREATED')
      expect(normalized.service).toBe('commerce-service')
      expect(normalized.severity).toBe('CRITICAL')
      expect(normalized.operator.name).toBe('Jane Doe')
      expect(normalized.payload.total).toBe(500000)
    })

    it('defaults unknown severity to INFO', () => {
      const raw = {
        id: 'evt-102',
        severity: 'UNKNOWN_SEVERITY',
      }
      const normalized = normalizeAdminEventLog(raw)
      expect(normalized.severity).toBe('INFO')
    })
  })

  describe('fetchAdminAuditLogs', () => {
    it('calls GET /admin/audit-logs with normalized query parameters', async () => {
      const mockLogs = [
        {
          id: 'aud-1',
          action: 'AUTH_SUCCESS',
          hashFull: '0x1234567890abcdef1234567890abcdef',
        },
      ]
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(mockLogs)

      const result = await fetchAdminAuditLogs({
        category: 'auth',
        action: 'all', // should be excluded from params
        actor: 'admin',
        keyword: 'login test',
        limit: 50,
      })

      expect(requestSpy).toHaveBeenCalledWith('/admin/audit-logs', {
        params: {
          category: 'auth',
          actor: 'admin',
          keyword: 'login test',
          limit: 50,
        },
      })
      expect(result).toHaveLength(1)
      expect(result[0].id).toBe('aud-1')
      expect(result[0].action).toBe('AUTH_SUCCESS')
    })
  })

  describe('createAdminAuditLog', () => {
    it('calls POST /admin/audit-logs and normalizes created audit log', async () => {
      const createdItem = {
        id: 'aud-created-99',
        action: 'MANUAL_OVERRIDE',
        hashFull: '0xdeadbeefdeadbeefdeadbeefdeadbeef',
      }
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(createdItem)

      const payload = {
        action: 'MANUAL_OVERRIDE',
        category: 'rbac',
        actorName: 'Admin Marcus',
      }

      const result = await createAdminAuditLog(payload)

      expect(requestSpy).toHaveBeenCalledWith('/admin/audit-logs', {
        method: 'POST',
        body: JSON.stringify(payload),
      })
      expect(result.id).toBe('aud-created-99')
      expect(result.action).toBe('MANUAL_OVERRIDE')
    })
  })

  describe('fetchAdminEventLogs', () => {
    it('calls GET /admin/event-logs with normalized query parameters', async () => {
      const mockEvents = [
        {
          id: 'evt-200',
          action: 'AUCTION_BID_PLACED',
          service: 'auction-service',
          severity: 'INFO',
        },
      ]
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({ items: mockEvents })

      const result = await fetchAdminEventLogs({
        service: 'auction-service',
        severity: 'INFO',
        action: 'all',
        keyword: 'bid',
        limit: 25,
      })

      expect(requestSpy).toHaveBeenCalledWith('/admin/event-logs', {
        params: {
          service: 'auction-service',
          severity: 'INFO',
          keyword: 'bid',
          limit: 25,
        },
      })
      expect(result).toHaveLength(1)
      expect(result[0].id).toBe('evt-200')
      expect(result[0].service).toBe('auction-service')
    })
  })
})

