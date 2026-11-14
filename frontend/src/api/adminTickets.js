import { request } from './client'

/**
 * Normalizes ticket object into standard UI representation.
 */
export function normalizeAdminTicket(t) {
  if (!t) return null

  const id = t.id || `tck-${Date.now()}`
  const ticketNumber = t.ticketNumber || t.ticket_number || `#TCK-${String(id).slice(-5)}`
  const rawPriority = (t.priority || 'MEDIUM').toUpperCase()
  const rawStatus = (t.status || 'OPEN').toUpperCase()
  const assignedTo = t.assignedTo || t.assigned_to || 'Unassigned'
  const isUnassigned = !assignedTo || assignedTo.toLowerCase() === 'unassigned'

  const isHighOrCritical = rawPriority === 'HIGH' || rawPriority === 'CRITICAL'
  const isLow = rawPriority === 'LOW'

  const user = t.user || {
    name: t.userName || 'Support Administrator',
    email: t.userEmail || 'admin@nexus.com',
  }

  const customerName = t.customer?.name || user.name || 'Customer User'
  const customerEmail = t.customer?.email || user.email || 'customer@nexus.io'
  const customerId = t.customer?.id || (user.id ? `#USR-${String(user.id).slice(-5)}` : `#USR-${String(id).slice(-5)}`)
  const customerRoleBadge = t.customer?.roleBadge || (customerName.toLowerCase().includes('vip') ? 'Collector VIP' : 'Buyer')
  const customerRoleColor = t.customer?.roleColor || (customerRoleBadge.includes('VIP') ? 'bg-[#FEFCE8] text-[#CA8A04]' : 'bg-[#efeeea] text-[#434343]')

  const agentName = isUnassigned ? 'Unassigned' : assignedTo
  const agentInitials = isUnassigned
    ? 'UN'
    : agentName
        .split(' ')
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'AG'

  const createdAt = t.createdAt || t.created_at || new Date().toISOString()
  const updatedAt = t.updatedAt || t.updated_at || createdAt

  let date = t.date
  if (!date) {
    try {
      const d = new Date(createdAt)
      date = d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      date = 'Just now'
    }
  }

  const timeAgo = t.timeAgo || 'Recent'

  const priorityClass = isHighOrCritical
    ? 'bg-[#FEF2F2] text-[#DC2626]'
    : isLow
    ? 'bg-[#F0FDF4] text-[#16A34A]'
    : 'bg-[#FFF7ED] text-[#EA580C]'

  const dotColor = isHighOrCritical
    ? 'bg-[#DC2626]'
    : isLow
    ? 'bg-[#16A34A]'
    : 'bg-[#EA580C]'

  const statusClass = rawStatus === 'OPEN'
    ? 'bg-[#FEF2F2] text-[#DC2626]'
    : (rawStatus === 'IN_PROGRESS' || rawStatus === 'IN PROGRESS')
    ? 'bg-[#EFF6FF] text-[#2563EB]'
    : rawStatus === 'RESOLVED'
    ? 'bg-[#F0FDF4] text-[#16A34A]'
    : 'bg-[#efeeea] text-[#434343]'

  return {
    id,
    ticketNumber,
    subject: t.subject || 'Support Ticket',
    priority: rawPriority,
    status: rawStatus,
    category: t.category || 'General Inquiry',
    assignedTo,
    user,
    description: t.description || t.summary || '',
    summary: t.summary || t.description || 'Support ticket details and customer inquiry notes.',
    attachments: Array.isArray(t.attachments) ? t.attachments : [],
    createdAt,
    updatedAt,
    date,
    timeAgo,
    urgencyDot: isHighOrCritical,
    priorityClass,
    dotColor,
    statusClass,
    customer: {
      name: customerName,
      email: customerEmail,
      id: customerId,
      roleBadge: customerRoleBadge,
      roleColor: customerRoleColor,
    },
    assignedAgent: {
      name: agentName,
      initials: agentInitials,
      isUnassigned,
    },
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
