import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as client from './client'
import {
  normalizeAdminTicket,
  fetchAdminTickets,
  createAdminTicket,
} from './adminTickets'

describe('Admin Tickets API', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  describe('normalizeAdminTicket', () => {
    it('returns null for nullish input', () => {
      expect(normalizeAdminTicket(null)).toBeNull()
      expect(normalizeAdminTicket(undefined)).toBeNull()
    })

    it('normalizes ticket object into standard schema', () => {
      const raw = {
        id: 'tck-101',
        ticketNumber: '#TCK-9901',
        subject: 'Escrow dispute investigation',
        priority: 'HIGH',
        status: 'OPEN',
        category: 'DISPUTE_INVESTIGATION',
        assignedTo: 'Marcus Kane',
      }

      const ticket = normalizeAdminTicket(raw)
      expect(ticket.id).toBe('tck-101')
      expect(ticket.ticketNumber).toBe('#TCK-9901')
      expect(ticket.subject).toBe('Escrow dispute investigation')
      expect(ticket.priority).toBe('HIGH')
      expect(ticket.status).toBe('OPEN')
      expect(ticket.assignedTo).toBe('Marcus Kane')
      expect(ticket.customer).toBeDefined()
      expect(ticket.customer.name).toBe('Support Administrator')
      expect(ticket.assignedAgent).toBeDefined()
      expect(ticket.assignedAgent.name).toBe('Marcus Kane')
      expect(ticket.assignedAgent.initials).toBe('MK')
      expect(ticket.assignedAgent.isUnassigned).toBe(false)
      expect(ticket.priorityClass).toContain('text-[#DC2626]')
      expect(ticket.statusClass).toContain('text-[#DC2626]')
    })
  })

  describe('fetchAdminTickets', () => {
    it('calls GET /admin/tickets and returns list of normalized tickets', async () => {
      const mockList = [
        { id: '1', ticketNumber: '#TCK-001', subject: 'Inquiry 1' },
        { id: '2', ticketNumber: '#TCK-002', subject: 'Inquiry 2' },
      ]

      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(mockList)

      const result = await fetchAdminTickets()
      expect(requestSpy).toHaveBeenCalledWith('/admin/tickets', { method: 'GET' })
      expect(result).toHaveLength(2)
      expect(result[0].ticketNumber).toBe('#TCK-001')
    })
  })

  describe('createAdminTicket', () => {
    it('calls POST /admin/tickets with payload and returns normalized ticket', async () => {
      const payload = {
        subject: 'Counterfeit report on lot #AUC-4018',
        priority: 'CRITICAL',
        category: 'FRAUD_REPORT',
        assignedTo: 'Marcus Kane (Lead Investigator)',
        description: 'Seller provided dubious provenance paperwork.',
      }

      const mockResponse = {
        data: {
          id: 'tck-new-888',
          ticketNumber: '#TCK-10493',
          subject: 'Counterfeit report on lot #AUC-4018',
          priority: 'CRITICAL',
          status: 'OPEN',
          category: 'FRAUD_REPORT',
          assignedTo: 'Marcus Kane (Lead Investigator)',
          description: 'Seller provided dubious provenance paperwork.',
        },
      }

      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(mockResponse)

      const result = await createAdminTicket(payload)

      expect(requestSpy).toHaveBeenCalledWith('/admin/tickets', {
        method: 'POST',
        body: JSON.stringify({
          subject: 'Counterfeit report on lot #AUC-4018',
          priority: 'CRITICAL',
          category: 'FRAUD_REPORT',
          assignedTo: 'Marcus Kane (Lead Investigator)',
          description: 'Seller provided dubious provenance paperwork.',
          attachments: [],
          user: {
            name: 'System Administrator',
            email: 'admin@nexus.com',
          },
        }),
      })

      expect(result.id).toBe('tck-new-888')
      expect(result.ticketNumber).toBe('#TCK-10493')
      expect(result.priority).toBe('CRITICAL')
    })
  })
})
