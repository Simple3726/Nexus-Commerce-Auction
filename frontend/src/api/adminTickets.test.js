import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as client from './client'
import {
  normalizeAdminTicket,
  normalizeTicketDetail,
  fetchAdminTickets,
  fetchAdminTicketById,
  createAdminTicket,
  replyToAdminTicket,
  assignAdminTicket,
  updateAdminTicketStatus,
  fetchMyTickets,
  fetchCustomerTicketById,
  createCustomerTicket,
  replyToCustomerTicket,
} from './adminTickets'

describe('Admin & Customer Support Tickets API', () => {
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
        assignedTo: 'Nguyễn Minh Anh',
      }

      const ticket = normalizeAdminTicket(raw)
      expect(ticket.id).toBe('tck-101')
      expect(ticket.ticketNumber).toBe('#TCK-9901')
      expect(ticket.subject).toBe('Escrow dispute investigation')
      expect(ticket.priority).toBe('HIGH')
      expect(ticket.status).toBe('OPEN')
      expect(ticket.assignedTo).toBe('Nguyễn Minh Anh')
      expect(ticket.statusLabel).toBe('Đang mở')
      expect(ticket.priorityLabel).toBe('Ưu tiên cao')
      expect(ticket.categoryLabel).toBe('Điều tra tranh chấp')
      expect(ticket.customer).toBeDefined()
      expect(ticket.customer.name).toBe('Quản trị viên hỗ trợ')
      expect(ticket.assignedAgent).toBeDefined()
      expect(ticket.assignedAgent.name).toBe('Nguyễn Minh Anh')
      expect(ticket.assignedAgent.isUnassigned).toBe(false)
      expect(ticket.priorityClass).toContain('text-[#DC2626]')
      expect(ticket.statusClass).toContain('text-[#DC2626]')
    })
  })

  describe('normalizeTicketDetail', () => {
    it('normalizes backend TicketResponse into detailed view shape without hardcoded mocks', () => {
      const backendDto = {
        id: 'TCK-2048',
        ticketNumber: 'TCK-2048',
        subject: 'Yêu cầu kiểm tra đơn hàng #ORD-901',
        priority: 'URGENT',
        status: 'IN_PROGRESS',
        category: 'ORDER_DELIVERY',
        assignedTo: 'Trần Bảo Ngọc',
        referenceCode: '#ORD-901',
        userId: '11111111-1111-4111-8111-111111111111',
        userRole: 'BUYER',
        userPhone: '0909123456',
        user: {
          id: '11111111-1111-4111-8111-111111111111',
          name: 'Lê Hoàng Nam',
          email: 'nam.le@example.com',
          phone: '0909123456',
          role: 'BUYER',
        },
        description: 'Đơn hàng chưa cập nhật mã vận đơn.',
        messages: [
          {
            id: 'm1',
            type: 'customer',
            senderName: 'Lê Hoàng Nam',
            senderRole: 'BUYER',
            mode: 'PUBLIC',
            message: 'Đơn hàng chưa cập nhật mã vận đơn.',
          },
          {
            id: 'm2',
            type: 'internal_note',
            senderName: 'Trần Bảo Ngọc',
            senderRole: 'ADMIN',
            mode: 'INTERNAL',
            message: 'Đang liên hệ kho kiểm tra.',
          },
        ],
      }

      const detail = normalizeTicketDetail(backendDto)
      expect(detail.id).toBe('#TCK-2048')
      expect(detail.rawId).toBe('TCK-2048')
      expect(detail.status).toBe('IN_PROGRESS')
      expect(detail.assignedSpecialist.name).toBe('Trần Bảo Ngọc')
      expect(detail.customer360.name).toBe('Lê Hoàng Nam')
      expect(detail.customer360.email).toBe('nam.le@example.com')
      expect(detail.lotContext.lotNumber).toBe('#ORD-901')
      expect(detail.timelineMessages).toHaveLength(2)
      expect(detail.timelineMessages[1].type).toBe('internal_note')
    })
  })

  describe('Admin Ticket Endpoints', () => {
    it('fetchAdminTickets calls GET /admin/tickets', async () => {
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

    it('fetchAdminTicketById calls GET /admin/tickets/{id}', async () => {
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({
        data: { id: 'TCK-777', ticketNumber: 'TCK-777', subject: 'Support Case' },
      })

      const result = await fetchAdminTicketById('#TCK-777')
      expect(requestSpy).toHaveBeenCalledWith('/admin/tickets/TCK-777', { method: 'GET' })
      expect(result.rawId).toBe('TCK-777')
    })

    it('createAdminTicket calls POST /admin/tickets with sanitized payload', async () => {
      const payload = {
        subject: 'Counterfeit report on lot #AUC-4018',
        priority: 'CRITICAL',
        category: 'FRAUD_REPORT',
        assignedTo: 'Support Lead',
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
          assignedTo: 'Support Lead',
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
          assignedTo: 'Support Lead',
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

    it('replyToAdminTicket calls POST /admin/tickets/{id}/reply', async () => {
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({
        data: { ticketNumber: 'TCK-500', status: 'IN_PROGRESS', messages: [] },
      })

      await replyToAdminTicket('#TCK-500', {
        mode: 'public',
        text: 'Đã kiểm tra xong giao dịch.',
        senderName: 'Admin Nexus',
      })

      expect(requestSpy).toHaveBeenCalledWith('/admin/tickets/TCK-500/reply', {
        method: 'POST',
        body: JSON.stringify({
          message: 'Đã kiểm tra xong giao dịch.',
          text: 'Đã kiểm tra xong giao dịch.',
          mode: 'public',
          senderName: 'Admin Nexus',
          senderRole: 'ADMIN',
          attachments: [],
        }),
      })
    })

    it('assignAdminTicket calls PATCH /admin/tickets/{id}/assign', async () => {
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({
        data: { ticketNumber: 'TCK-500', assignedTo: 'Admin Nexus', status: 'IN_PROGRESS' },
      })

      const assigneeUuid = '22222222-2222-4222-8222-222222222222'
      await assignAdminTicket('#TCK-500', { assigneeId: assigneeUuid, assignedTo: 'Admin Nexus' })

      expect(requestSpy).toHaveBeenCalledWith('/admin/tickets/TCK-500/assign', {
        method: 'PATCH',
        body: JSON.stringify({
          assigneeId: assigneeUuid,
          assignedTo: 'Admin Nexus',
        }),
      })
    })

    it('updateAdminTicketStatus calls PATCH /admin/tickets/{id}/status', async () => {
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({
        data: { ticketNumber: 'TCK-500', status: 'RESOLVED' },
      })

      const res = await updateAdminTicketStatus('#TCK-500', 'RESOLVED')
      expect(requestSpy).toHaveBeenCalledWith('/admin/tickets/TCK-500/status', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'RESOLVED' }),
      })
      expect(res.status).toBe('RESOLVED')
    })
  })

  describe('Customer (Buyer/Seller) Ticket Endpoints', () => {
    it('fetchMyTickets calls GET /tickets with optional email query', async () => {
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({
        data: [{ id: 'TCK-301', ticketNumber: 'TCK-301', subject: 'My Ticket' }],
      })

      const list = await fetchMyTickets('buyer@nexus.vn')
      expect(requestSpy).toHaveBeenCalledWith('/tickets?email=buyer%40nexus.vn', { method: 'GET' })
      expect(list).toHaveLength(1)
      expect(list[0].ticketNumber).toBe('TCK-301')
    })

    it('fetchCustomerTicketById calls GET /tickets/{id}', async () => {
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({
        data: { ticketNumber: 'TCK-301', subject: 'My Ticket' },
      })

      const detail = await fetchCustomerTicketById('#TCK-301')
      expect(requestSpy).toHaveBeenCalledWith('/tickets/TCK-301', { method: 'GET' })
      expect(detail.rawId).toBe('TCK-301')
    })

    it('createCustomerTicket calls POST /tickets and omits non-UUID user.id', async () => {
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({
        data: { ticketNumber: 'TCK-902', subject: 'Ví chưa cộng tiền', status: 'OPEN' },
      })

      const created = await createCustomerTicket({
        subject: 'Ví chưa cộng tiền',
        category: 'PAYMENT_WALLET',
        priority: 'URGENT',
        referenceCode: '#TX-123',
        description: 'Chuyển khoản thành công nhưng chưa thấy cộng số dư.',
        user: {
          id: 'usr-non-uuid',
          name: 'Nguyễn Văn Buyer',
          email: 'buyer@nexus.vn',
          role: 'BUYER',
        },
      })

      expect(requestSpy).toHaveBeenCalledWith('/tickets', {
        method: 'POST',
        body: JSON.stringify({
          subject: 'Ví chưa cộng tiền',
          priority: 'URGENT',
          category: 'PAYMENT_WALLET',
          description: 'Chuyển khoản thành công nhưng chưa thấy cộng số dư.',
          referenceCode: '#TX-123',
          attachments: [],
          user: {
            name: 'Nguyễn Văn Buyer',
            email: 'buyer@nexus.vn',
            role: 'BUYER',
          },
        }),
      })
      expect(created.ticketNumber).toBe('TCK-902')
    })

    it('replyToCustomerTicket calls POST /tickets/{id}/reply', async () => {
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({
        data: { ticketNumber: 'TCK-301', messages: [{ message: 'Tôi đã gửi biên lai.' }] },
      })

      await replyToCustomerTicket('#TCK-301', {
        message: 'Tôi đã gửi biên lai.',
        senderName: 'Nguyễn Văn Buyer',
        senderRole: 'BUYER',
      })

      expect(requestSpy).toHaveBeenCalledWith('/tickets/TCK-301/reply', {
        method: 'POST',
        body: JSON.stringify({
          message: 'Tôi đã gửi biên lai.',
          text: 'Tôi đã gửi biên lai.',
          mode: 'public',
          senderName: 'Nguyễn Văn Buyer',
          senderRole: 'BUYER',
          attachments: [],
        }),
      })
    })
  })
})
