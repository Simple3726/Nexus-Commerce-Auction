import { request } from './client'

/**
 * Normalizes ticket object into standard UI representation.
 */
export function normalizeAdminTicket(t) {
  if (!t) return null

  const id = t.id || `tck-${Date.now()}`
  const ticketNumber = t.ticketNumber || t.ticket_number || `#TCK-${String(id).slice(-5)}`

  return {
    id,
    ticketNumber,
    subject: t.subject || 'Support Ticket',
    priority: (t.priority || 'MEDIUM').toUpperCase(),
    status: (t.status || 'OPEN').toUpperCase(),
    category: t.category || 'GENERAL_INQUIRY',
    assignedTo: t.assignedTo || t.assigned_to || 'Unassigned',
    user: t.user || {
      name: t.userName || 'Support Administrator',
      email: t.userEmail || 'admin@nexus.com',
    },
    description: t.description || '',
    attachments: Array.isArray(t.attachments) ? t.attachments : [],
    createdAt: t.createdAt || t.created_at || new Date().toISOString(),
    updatedAt: t.updatedAt || t.updated_at || new Date().toISOString(),
  }
}

/**
 * Fetch all admin tickets from backend.
 * Endpoints: GET /api/v1/admin/tickets
 */
export async function fetchAdminTickets() {
  const res = await request('/admin/tickets', {
    method: 'GET',
  })

  const list = Array.isArray(res)
    ? res
    : res?.items || res?.data?.items || (Array.isArray(res?.data) ? res.data : [])

  if (!Array.isArray(list)) {
    return []
  }

  return list.map(normalizeAdminTicket)
}

/**
 * Create a new admin support ticket.
 * Endpoints: POST /api/v1/admin/tickets
 */
export async function createAdminTicket(ticketData) {
  const payload = {
    subject: (ticketData.subject || '').trim(),
    priority: ticketData.priority || 'MEDIUM',
    category: ticketData.category || 'GENERAL_INQUIRY',
    assignedTo: ticketData.assignedTo || 'Marcus Kane (Lead Investigator)',
    description: ticketData.description || '',
    attachments: Array.isArray(ticketData.attachments) ? ticketData.attachments : [],
    user: ticketData.user || {
      name: 'System Administrator',
      email: 'admin@nexus.com',
    },
  }

  const res = await request('/admin/tickets', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

  const rawData = res?.data || res
  return normalizeAdminTicket(rawData)
}
