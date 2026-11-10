import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as client from './client'
import {
  normalizeAdminDispute,
  fetchAdminDisputes,
  arbitrateAdminDispute,
} from './adminDisputes'

describe('Admin Disputes API', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  describe('normalizeAdminDispute', () => {
    it('returns null for nullish input', () => {
      expect(normalizeAdminDispute(null)).toBeNull()
      expect(normalizeAdminDispute(undefined)).toBeNull()
    })

    it('normalizes dispute object into standard schema', () => {
      const raw = {
        id: 'DSP-9001',
        priority: 'high',
        status: 'RESOLVED',
        resolutionType: 'refund_buyer',
        trustPenalty: '15',
      }

      const dispute = normalizeAdminDispute(raw)
      expect(dispute.id).toBe('DSP-9001')
      expect(dispute.priority).toBe('high')
      expect(dispute.status).toBe('RESOLVED')
      expect(dispute.resolutionType).toBe('refund_buyer')
      expect(dispute.trustPenalty).toBe('15')
    })
  })

  describe('fetchAdminDisputes', () => {
    it('calls GET /admin/disputes and returns list of normalized disputes', async () => {
      const mockList = [
        { id: 'DSP-001', priority: 'high', status: 'OPEN' },
        { id: 'DSP-002', priority: 'medium', status: 'RESOLVED' },
      ]

      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(mockList)

      const result = await fetchAdminDisputes()
      expect(requestSpy).toHaveBeenCalledWith('/admin/disputes', { method: 'GET' })
      expect(result).toHaveLength(2)
      expect(result[0].id).toBe('DSP-001')
    })
  })

  describe('arbitrateAdminDispute', () => {
    it('calls POST /admin/disputes with ruling payload and returns normalized dispute', async () => {
      const rulingPayload = {
        disputeId: 'DSP-8821',
        resolutionType: 'refund_buyer',
        trustPenalty: '25',
        adminNotes: 'Provenance documentation failed verification.',
      }

      const mockResponse = {
        data: {
          id: 'DSP-8821',
          disputeId: 'DSP-8821',
          resolutionType: 'refund_buyer',
          trustPenalty: '25',
          adminNotes: 'Provenance documentation failed verification.',
          status: 'RESOLVED',
        },
      }

      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(mockResponse)

      const result = await arbitrateAdminDispute(rulingPayload)

      expect(requestSpy).toHaveBeenCalledWith('/admin/disputes', {
        method: 'POST',
        body: JSON.stringify({
          id: 'DSP-8821',
          disputeId: 'DSP-8821',
          resolutionType: 'refund_buyer',
          trustPenalty: '25',
          adminNotes: 'Provenance documentation failed verification.',
          status: 'RESOLVED',
        }),
      })

      expect(result.id).toBe('DSP-8821')
      expect(result.status).toBe('RESOLVED')
      expect(result.resolutionType).toBe('refund_buyer')
    })
  })
})
