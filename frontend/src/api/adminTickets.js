import { request } from './client'

function cleanTicketId(ticketId) {
  return String(ticketId || '').replace(/^#/, '').trim()
}

function isValidUuid(val) {
  return typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim())
}

function computeInitials(name, fallback = 'US') {
  if (!name || typeof name !== 'string' || !name.trim()) return fallback
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase()
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function formatTicketStatusLabel(status) {
  const key = String(status || 'OPEN').trim().toUpperCase().replace(/\s+/g, '_')
  const map = {
    OPEN: 'Đang mở',
    IN_PROGRESS: 'Đang xử lý',
    PENDING_CUSTOMER: 'Chờ khách hàng',
    ESCALATED: 'Đã chuyển cấp',
    ESCALATED_TIER_2: 'Đã chuyển cấp',
    RESOLVED: 'Đã giải quyết',
    CLOSED: 'Đã đóng',
  }
  return map[key] || status || 'Đang mở'
}

export function formatTicketPriorityLabel(priority) {
  const key = String(priority || 'MEDIUM').trim().toUpperCase().replace(/\s+/g, '_')
  const map = {
    URGENT: 'Khẩn cấp',
    CRITICAL: 'Nghiêm trọng',
    HIGH: 'Ưu tiên cao',
    HIGH_PRIORITY: 'Ưu tiên cao',
    MEDIUM: 'Trung bình',
    NORMAL: 'Tiêu chuẩn',
    LOW: 'Thấp',
  }
  return map[key] || priority || 'Trung bình'
}

export function formatTicketCategoryLabel(category) {
  if (!category) return 'Hỗ trợ chung'
  const key = String(category).trim().toUpperCase().replace(/[\s&-]+/g, '_')
  const map = {
    PAYMENT_WALLET: 'Nạp / Rút ví',
    ACCOUNT_SECURITY: 'Bảo mật tài khoản',
    DISPUTE_ESCROW: 'Khiếu nại & Ký quỹ',
    AUCTION_BIDDING: 'Sự cố trả giá',
    AUCTION_PAYMENT: 'Sự cố thanh toán hoặc ký quỹ',
    AUCTION_SECURITY: 'Sự cố bảo mật đấu giá',
    AUCTION_OTHER: 'Sự cố đấu giá khác',
    BILLING_ESCROW: 'Thanh toán & Ký quỹ',
    PAYMENT_ESCROW: 'Thanh toán & Ký quỹ',
    ESCROW: 'Thanh toán & Ký quỹ',
    AUCTION_ISSUE: 'Sự cố đấu giá',
    AUCTION: 'Sự cố đấu giá',
    ORDER_DELIVERY: 'Giao hàng & Vận chuyển',
    LOGISTICS: 'Giao hàng & Vận chuyển',
    KYC_ONBOARDING: 'Bảo mật & Xác minh KYC',
    KYC: 'Bảo mật & Xác minh KYC',
    AUTHENTICITY: 'Kiểm định chính hãng',
    VAULT: 'Kho ký quỹ',
    FRAUD_REPORT: 'Báo cáo gian lận',
    DISPUTE_INVESTIGATION: 'Điều tra tranh chấp',
    GENERAL: 'Hỗ trợ chung',
    GENERAL_INQUIRY: 'Hỗ trợ chung',
  }
  return map[key] || category
}

function translateRoleBadge(role) {
  if (!role) return 'Khách hàng'
  const raw = String(role).trim()
  const key = raw.toUpperCase()
  const map = {
    'SENIOR SUPPORT OFFICER': 'Chuyên viên hỗ trợ cấp cao',
    'ADMIN INTERNAL STAFF': 'Nội bộ Quản trị viên',
    'COLLECTOR VIP': 'Thành viên VIP',
    SELLER: 'Người bán',
    MERCHANT: 'Người bán',
    BUYER: 'Người mua',
    'VERIFIED BUYER': 'Người mua xác thực',
    ADMIN: 'Quản trị viên',
    STAFF: 'Nhân viên hỗ trợ',
    AGENT: 'Chuyên viên hỗ trợ',
    CUSTOMER: 'Khách hàng',
  }
  return map[key] || raw
}

function formatTicketTime(isoOrString) {
  if (!isoOrString) return 'Vừa xong'
  try {
    const d = new Date(isoOrString)
    if (Number.isNaN(d.getTime())) return String(isoOrString)
    return d.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return String(isoOrString)
  }
}

function normalizeTicketMessage(m, index = 0) {
  if (!m) return null
  const mode = String(m.mode || '').toUpperCase()
  const senderRole = String(m.senderRole || m.author?.role || '').toUpperCase()
  let type = m.type
  if (!type) {
    if (mode === 'INTERNAL') {
      type = 'internal_note'
    } else if (senderRole === 'ADMIN' || senderRole === 'STAFF' || senderRole === 'AGENT') {
      type = 'agent'
    } else if (senderRole === 'SYSTEM') {
      type = 'system'
    } else {
      type = 'customer'
    }
  }

  const rawText = m.message || m.text || (Array.isArray(m.content) ? m.content.join('\n') : '')
  const contentArr = Array.isArray(m.content) && m.content.length > 0
    ? m.content
    : rawText
    ? rawText.split('\n').filter((line) => line.trim().length > 0)
    : []

  const authorName = m.author?.name || m.senderName || (type === 'agent' || type === 'internal_note' ? 'Quản trị viên' : 'Khách hàng')
  const rawRoleStr = m.author?.role || m.senderRole || (type === 'internal_note' ? 'Ghi chú nội bộ' : type === 'agent' ? 'Chuyên viên hỗ trợ' : 'Khách hàng')
  const authorRole = translateRoleBadge(rawRoleStr)
  const rawDesk = m.author?.desk
  const authorDesk =
    rawDesk === 'NEXUS Central Operations'
      ? 'Trung tâm Vận hành Nexus'
      : rawDesk === 'Customer Portal'
      ? 'Cổng hỗ trợ khách hàng'
      : rawDesk || (type === 'agent' ? 'Trung tâm hỗ trợ Nexus' : 'Cổng khách hàng')
  const rawBadge = m.badge === 'Staff Only Note' ? 'Ghi chú nội bộ' : m.badge
  const rawStatusText =
    m.statusText === 'Delivered'
      ? 'Đã gửi'
      : m.statusText === 'Submitted'
      ? 'Đã tiếp nhận'
      : m.statusText
  const rawTimeAgo = m.timeAgo === 'Just now' ? 'Vừa xong' : m.timeAgo || formatTicketTime(m.createdAt)
  const msgTitle =
    m.title === 'System Audit Event:'
      ? 'Sự kiện hệ thống:'
      : m.title || (type === 'system' ? 'Sự kiện hệ thống:' : undefined)

  const rawAttachments = Array.isArray(m.attachments) ? m.attachments : []
  let firstAttachment = m.attachment || null
  if (!firstAttachment && rawAttachments.length > 0) {
    const first = rawAttachments[0]
    firstAttachment = typeof first === 'string'
      ? { name: first, size: 'Tệp đính kèm', icon: 'attach_file' }
      : { name: first?.name || 'Tệp đính kèm', size: first?.size || 'Tệp đính kèm', icon: 'attach_file' }
  }

  return {
    id: String(m.id || `msg-${index}-${Date.now()}`),
    type,
    mode: mode || (type === 'internal_note' ? 'INTERNAL' : 'PUBLIC'),
    senderId: m.senderId || null,
    senderName: authorName,
    senderRole: senderRole || (type === 'agent' || type === 'internal_note' ? 'ADMIN' : 'BUYER'),
    author: {
      name: authorName,
      role: authorRole,
      initials: m.author?.initials || computeInitials(authorName, type === 'agent' ? 'AD' : 'KH'),
      desk: authorDesk,
      id: m.author?.id || (m.senderId ? `#${String(m.senderId).slice(0, 8)}` : ''),
      clientSince: m.author?.clientSince || (type === 'customer' ? 'Thành viên Nexus' : ''),
      avatar: m.author?.avatar || null,
    },
    title: msgTitle,
    text: rawText || null,
    content: contentArr,
    badge: rawBadge ?? (type === 'internal_note' ? 'Ghi chú nội bộ' : null),
    statusText: rawStatusText ?? (type === 'agent' ? 'Đã gửi' : type === 'customer' ? 'Đã tiếp nhận' : null),
    timeAgo: rawTimeAgo,
    createdAt: m.createdAt || null,
    attachments: rawAttachments,
    attachment: firstAttachment,
  }
}

/**
 * Normalizes ticket object into standard UI representation (list & summary).
 */
export function normalizeAdminTicket(t) {
  if (!t) return null

  const id = t.id || `tck-${Date.now()}`
  const ticketNumber =
    t.ticketNumber ||
    t.ticket_number ||
    (/^(#?TCK-|#?NX-TCK-)/i.test(String(id)) ? String(id) : `#TCK-${String(id).slice(-5)}`)
  const rawPriority = (t.priority || 'MEDIUM').toUpperCase()
  const rawStatus = (t.status || 'OPEN').toUpperCase()
  const assignedTo = t.assignedTo || t.assigned_to || 'Unassigned'
  const isUnassigned = !assignedTo || assignedTo.toLowerCase() === 'unassigned'

  const isHighOrCritical = rawPriority === 'HIGH' || rawPriority === 'CRITICAL' || rawPriority === 'URGENT'
  const isLow = rawPriority === 'LOW'

  const user = t.user || {
    name: t.userName || 'Quản trị viên hỗ trợ',
    email: t.userEmail || 'admin@nexus.com',
  }

  const customerName = t.customer?.name || user.name || 'Khách hàng'
  const customerEmail = t.customer?.email || user.email || 'customer@nexus.io'
  const customerId = t.customer?.id || (user.id ? `#USR-${String(user.id).slice(-5)}` : `#USR-${String(id).slice(-5)}`)
  const rawUserRole = String(t.userRole || user.role || '').toUpperCase()
  const rawCustomerRoleBadge = t.customer?.roleBadge
    ? translateRoleBadge(t.customer.roleBadge)
    : customerName.toLowerCase().includes('vip')
    ? 'Thành viên VIP'
    : rawUserRole === 'SELLER'
    ? 'Người bán'
    : rawUserRole === 'ADMIN'
    ? 'Quản trị viên'
    : 'Người mua'
  const customerRoleBadge = rawCustomerRoleBadge
  const customerRoleColor = t.customer?.roleColor || (
    customerRoleBadge.includes('VIP')
      ? 'bg-[#FEFCE8] text-[#CA8A04]'
      : rawUserRole === 'SELLER'
      ? 'bg-orange-50 text-[#E46E2E]'
      : 'bg-[#efeeea] text-[#434343]'
  )

  const agentName = isUnassigned ? 'Chưa phân công' : assignedTo
  const agentInitials = isUnassigned
    ? 'UN'
    : computeInitials(agentName, 'AG')

  const createdAt = t.createdAt || t.created_at || new Date().toISOString()
  const updatedAt = t.updatedAt || t.updated_at || createdAt

  let date = t.date
  if (!date) {
    try {
      const d = new Date(createdAt)
      date = d.toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      date = 'Vừa xong'
    }
  }

  const timeAgo = t.timeAgo || formatTicketTime(createdAt)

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
    : (rawStatus === 'IN_PROGRESS' || rawStatus === 'IN PROGRESS' || rawStatus === 'PENDING_CUSTOMER')
    ? 'bg-[#EFF6FF] text-[#2563EB]'
    : rawStatus === 'RESOLVED'
    ? 'bg-[#F0FDF4] text-[#16A34A]'
    : 'bg-[#efeeea] text-[#434343]'

  return {
    id,
    ticketNumber,
    subject: t.subject || 'Phiếu hỗ trợ',
    priority: rawPriority,
    priorityLabel: formatTicketPriorityLabel(rawPriority),
    status: rawStatus,
    statusLabel: formatTicketStatusLabel(rawStatus),
    category: t.category || 'GENERAL_INQUIRY',
    categoryLabel: formatTicketCategoryLabel(t.category || 'GENERAL_INQUIRY'),
    assignedTo,
    assigneeId: t.assigneeId || null,
    userId: t.userId || user.id || null,
    userRole: rawUserRole || 'BUYER',
    userPhone: t.userPhone || user.phone || '',
    referenceCode: t.referenceCode || '',
    user,
    description: t.description || t.summary || '',
    summary: t.summary || t.description || 'Chi tiết phiếu hỗ trợ và ghi chú từ khách hàng.',
    attachments: Array.isArray(t.attachments) ? t.attachments : [],
    messages: Array.isArray(t.messages) ? t.messages : [],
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
 * Normalizes a TicketResponse into full detail view shape for Admin & Customer detail pages.
 * Preserves pre-shaped fields if passed directly (e.g. in component unit tests).
 */
export function normalizeTicketDetail(t) {
  if (!t) return null

  const rawTicketNum = t.ticketNumber || t.ticket_number || t.rawId || t.id || ''
  const cleanCode = cleanTicketId(rawTicketNum)
  const displayId = t.id && String(t.id).startsWith('#')
    ? t.id
    : cleanCode
    ? `#${cleanCode}`
    : 'N/A'

  const rawStatus = String(t.status || 'OPEN').toUpperCase()
  const rawPriority = String(t.priority || 'MEDIUM')
  const priorityUpper = rawPriority.toUpperCase()
  const isUrgentOrHigh =
    priorityUpper.includes('HIGH') ||
    priorityUpper.includes('URGENT') ||
    priorityUpper.includes('CRITICAL')

  const userObj = t.user || {}
  const userName = t.customer360?.name || userObj.name || t.customer?.name || t.userName || 'Khách hàng'
  const userEmail = t.customer360?.email || userObj.email || t.customer?.email || t.userEmail || 'Chưa cung cấp'
  const userPhone = t.customer360?.phone || t.userPhone || userObj.phone || 'Chưa cung cấp'
  const userRole = String(t.userRole || userObj.role || 'BUYER').toUpperCase()

  const assignedName = t.assignedSpecialist?.name || t.assignedTo || 'Unassigned'
  const isUnassigned = !assignedName || assignedName.toLowerCase() === 'unassigned'

  const rawMessages = Array.isArray(t.timelineMessages) && t.timelineMessages.length > 0
    ? t.timelineMessages
    : Array.isArray(t.messages)
    ? t.messages
    : []

  const timelineMessages = rawMessages
    .map((m, idx) => normalizeTicketMessage(m, idx))
    .filter(Boolean)

  if (timelineMessages.length === 0 && t.description) {
    timelineMessages.push(
      normalizeTicketMessage({
        id: `msg-init-${cleanCode || Date.now()}`,
        type: 'customer',
        senderName: userName,
        senderRole: userRole,
        senderId: t.userId || userObj.id || null,
        message: t.description,
        attachments: Array.isArray(t.attachments) ? t.attachments : [],
        createdAt: t.createdAt,
        statusText: 'Đã tiếp nhận',
      })
    )
  }

  const refCode = t.refCode || t.referenceCode || 'Không có'
  const slaPercent = typeof t.slaPercentage === 'number' ? t.slaPercentage : null

  const defaultTemplates = [
    {
      id: 'tpl-ack',
      label: 'Xác nhận đang kiểm tra hồ sơ',
      text: `Chào ${userName}, chúng tôi đã tiếp nhận phiếu hỗ trợ ${displayId} và đang tiến hành kiểm tra đối soát thông tin liên quan. Chúng tôi sẽ cập nhật lại cho bạn trong thời gian sớm nhất.`,
    },
    {
      id: 'tpl-need-info',
      label: 'Yêu cầu bổ sung chứng từ / mã giao dịch',
      text: `Chào ${userName}, để xử lý nhanh yêu cầu ${displayId}, vui lòng cung cấp thêm ảnh chụp màn hình biên lai hoặc mã giao dịch liên quan giúp bộ phận hỗ trợ xác minh.`,
    },
    {
      id: 'tpl-resolved',
      label: 'Thông báo hoàn tất xử lý',
      text: `Chào ${userName}, yêu cầu ${displayId} đã được kiểm tra và xử lý hoàn tất. Nếu cần hỗ trợ thêm, bạn có thể phản hồi trực tiếp tại đây.`,
    },
  ]

  const categoryLabel = formatTicketCategoryLabel(t.category || 'GENERAL_INQUIRY')
  const statusLabel = formatTicketStatusLabel(rawStatus)
  const priorityLabel = formatTicketPriorityLabel(rawPriority)
  const roleDisplay = translateRoleBadge(userRole)

  return {
    id: displayId,
    rawId: cleanCode || rawTicketNum,
    ticketNumber: rawTicketNum || displayId,
    title: t.title || (t.subject ? `${displayId}: ${t.subject}` : `Phiếu hỗ trợ ${displayId}`),
    subject: t.subject || t.title || 'Phiếu hỗ trợ',
    description: t.description || '',
    status: rawStatus,
    statusLabel,
    priority: rawPriority,
    priorityLabel,
    category: t.category || 'GENERAL_INQUIRY',
    categoryLabel,
    breachCountdown:
      t.breachCountdown ||
      (rawStatus === 'RESOLVED' || rawStatus === 'CLOSED'
        ? 'Đã hoàn tất SLA'
        : isUrgentOrHigh
        ? 'SLA ưu tiên (≤ 1h)'
        : 'Trong hạn SLA'),
    slaPercentage: slaPercent,
    slaEscalationTier: t.slaEscalationTier || (isUrgentOrHigh ? 'Ưu tiên Cấp 1' : 'Hỗ trợ Tiêu chuẩn'),
    slaWindowText:
      t.slaWindowText ||
      (rawStatus === 'RESOLVED' || rawStatus === 'CLOSED' ? 'Đã đóng phiếu' : 'Đang theo dõi SLA'),
    submittedVia: t.submittedVia || 'Cổng hỗ trợ Nexus',
    submittedAt: t.submittedAt || formatTicketTime(t.createdAt),
    refCode,
    referenceCode: t.referenceCode || '',
    engineStatus: t.engineStatus || 'Đã đồng bộ dịch vụ người dùng',
    assignedTo: isUnassigned ? 'Unassigned' : assignedName,
    assigneeId: t.assigneeId || null,
    assignedSpecialist: t.assignedSpecialist || {
      name: isUnassigned ? 'Chưa phân công' : assignedName,
      role: isUnassigned ? 'Đang chờ tiếp nhận' : 'Chuyên viên phụ trách',
      initials: isUnassigned ? 'UN' : computeInitials(assignedName, 'AD'),
    },
    auctionId: t.auctionId || null,
    queueRouting: t.queueRouting || `Hàng đợi: ${categoryLabel}`,
    tags: Array.isArray(t.tags)
      ? t.tags
      : [categoryLabel, priorityLabel].filter(Boolean),
    attachments: Array.isArray(t.attachments) ? t.attachments : [],
    timelineMessages,
    quickTemplates: Array.isArray(t.quickTemplates) && t.quickTemplates.length > 0
      ? t.quickTemplates
      : defaultTemplates,
    customer360: t.customer360 || {
      id: t.userId || userObj.id || null,
      name: userName,
      email: userEmail,
      phone: userPhone,
      role: userRole,
      tier: userRole === 'SELLER' ? 'NGƯỜI BÁN' : userRole === 'ADMIN' ? 'QUẢN TRỊ VIÊN' : 'NGƯỜI MUA',
      trustScore: typeof userObj.trustScore === 'number' ? userObj.trustScore : null,
      kycLevel: userRole === 'SELLER' ? 'Người bán' : 'Thành viên',
      avatar: userObj.avatar || null,
      stats: [
        { label: 'Vai trò', value: roleDisplay },
        { label: 'Mã tham chiếu', value: refCode },
      ],
    },
    lotContext: t.lotContext || {
      lotNumber: refCode,
      image: null,
      itemTitle: t.referenceCode ? `Đối tượng tham chiếu: ${t.referenceCode}` : 'Không có tài sản liên kết',
      itemMeta: categoryLabel,
      price: null,
      escrowStatus: null,
      sellerEntity: userRole === 'SELLER' ? userName : 'Theo đơn hàng / phiên đấu giá',
      merchantStatus: t.userId ? `#${String(t.userId).slice(0, 8)}` : 'Không có',
    },
    slaPerformance: t.slaPerformance || {
      overallRate: null,
      milestones: [
        {
          label: 'Tiếp nhận phiếu',
          sub: formatTicketTime(t.createdAt),
          icon: 'check_circle',
          color: 'text-emerald-600',
        },
        {
          label: 'Cập nhật gần nhất',
          sub: formatTicketTime(t.updatedAt || t.createdAt),
          icon: rawStatus === 'RESOLVED' ? 'task_alt' : 'timelapse',
          color: rawStatus === 'RESOLVED' ? 'text-emerald-600' : 'text-[#E46E2E]',
        },
      ],
    },
    createdAt: t.createdAt || null,
    updatedAt: t.updatedAt || null,
  }
}

/**
 * Fetch all admin tickets from backend.
 * Endpoint: GET /api/v1/admin/tickets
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
 * Fetch single admin ticket detail + conversation messages.
 * Endpoint: GET /api/v1/admin/tickets/{id}
 */
export async function fetchAdminTicketById(ticketId) {
  const cleanId = cleanTicketId(ticketId)
  const res = await request(`/admin/tickets/${encodeURIComponent(cleanId)}`, {
    method: 'GET',
  })
  const raw = res?.data || res
  return normalizeTicketDetail(raw)
}

/**
 * Create a new admin support ticket.
 * Endpoint: POST /api/v1/admin/tickets
 */
export async function createAdminTicket(ticketData) {
  const rawUser = ticketData.user || (
    ticketData.associatedUser
      ? {
          id: ticketData.associatedUser.id,
          name: ticketData.associatedUser.name || ticketData.userSearch || 'Customer',
          email: ticketData.associatedUser.email || undefined,
          phone: ticketData.associatedUser.phone || undefined,
          role: ticketData.associatedUser.role || undefined,
        }
      : ticketData.userSearch?.trim()
      ? {
          name: ticketData.userSearch.trim(),
          email: ticketData.userSearch.includes('@') ? ticketData.userSearch.trim() : undefined,
        }
      : {
          name: 'System Administrator',
          email: 'admin@nexus.com',
        }
  )

  const resolvedUser = rawUser
    ? {
        ...rawUser,
        id: isValidUuid(rawUser.id) ? rawUser.id.trim() : undefined,
      }
    : undefined

  const refCode = (ticketData.referenceCode || ticketData.entitySku || '').trim()

  const payload = {
    subject: (ticketData.subject || '').trim(),
    priority: ticketData.priority ? String(ticketData.priority).toUpperCase() : 'MEDIUM',
    category: ticketData.category ? String(ticketData.category).toUpperCase() : 'GENERAL_INQUIRY',
    assignedTo: ticketData.assignedTo || 'Unassigned',
    description: ticketData.description || '',
    ...(refCode ? { referenceCode: refCode } : {}),
    attachments: Array.isArray(ticketData.attachments) ? ticketData.attachments : [],
    user: resolvedUser,
  }

  const res = await request('/admin/tickets', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

  const rawData = res?.data || res
  return normalizeAdminTicket(rawData)
}

/**
 * Reply (public or internal note) to a ticket as Admin.
 * Endpoint: POST /api/v1/admin/tickets/{id}/reply
 */
export async function replyToAdminTicket(ticketId, replyData) {
  const cleanId = cleanTicketId(ticketId)
  const payload = {
    message: replyData.message || replyData.text || '',
    text: replyData.text || replyData.message || '',
    mode: replyData.mode || 'public',
    senderName: replyData.senderName || undefined,
    senderRole: replyData.senderRole || 'ADMIN',
    attachments: Array.isArray(replyData.attachments) ? replyData.attachments : [],
  }

  const res = await request(`/admin/tickets/${encodeURIComponent(cleanId)}/reply`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const raw = res?.data || res
  return normalizeTicketDetail(raw)
}

/**
 * Assign a ticket to an admin specialist.
 * Endpoint: PATCH /api/v1/admin/tickets/{id}/assign
 */
export async function assignAdminTicket(ticketId, assignData = {}) {
  const cleanId = cleanTicketId(ticketId)
  const payload = {
    ...(isValidUuid(assignData.assigneeId) ? { assigneeId: assignData.assigneeId.trim() } : {}),
    assignedTo: assignData.assignedTo || assignData.assigneeName || 'System Admin',
  }

  const res = await request(`/admin/tickets/${encodeURIComponent(cleanId)}/assign`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
  const raw = res?.data || res
  return normalizeTicketDetail(raw)
}

/**
 * Update ticket status as Admin.
 * Endpoint: PATCH /api/v1/admin/tickets/{id}/status
 */
export async function updateAdminTicketStatus(ticketId, status) {
  const cleanId = cleanTicketId(ticketId)
  const res = await request(`/admin/tickets/${encodeURIComponent(cleanId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
  const raw = res?.data || res
  return normalizeTicketDetail(raw)
}

// =========================================================================
// Buyer / Seller Customer Support Ticket APIs (/api/v1/tickets)
// =========================================================================

/**
 * Fetch support tickets submitted by the authenticated Buyer or Seller.
 * Endpoint: GET /api/v1/tickets
 */
export async function fetchMyTickets(email = '') {
  const query = email ? `?email=${encodeURIComponent(email)}` : ''
  const res = await request(`/tickets${query}`, {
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
 * Fetch single support ticket detail & messages for Buyer or Seller.
 * Endpoint: GET /api/v1/tickets/{id}
 */
export async function fetchCustomerTicketById(ticketId) {
  const cleanId = cleanTicketId(ticketId)
  const res = await request(`/tickets/${encodeURIComponent(cleanId)}`, {
    method: 'GET',
  })
  const raw = res?.data || res
  return normalizeTicketDetail(raw)
}

/**
 * Submit a new support ticket from Buyer or Seller portal.
 * Endpoint: POST /api/v1/tickets
 */
export async function createCustomerTicket(ticketData) {
  const sanitizedUser = ticketData.user
    ? {
        ...ticketData.user,
        id: isValidUuid(ticketData.user.id) ? ticketData.user.id.trim() : undefined,
      }
    : undefined

  const payload = {
    subject: (ticketData.subject || '').trim(),
    priority: ticketData.priority ? String(ticketData.priority).toUpperCase() : 'MEDIUM',
    category: ticketData.category ? String(ticketData.category).toUpperCase() : 'GENERAL',
    description: ticketData.description || '',
    ...(ticketData.referenceCode ? { referenceCode: ticketData.referenceCode.trim() } : {}),
    attachments: Array.isArray(ticketData.attachments) ? ticketData.attachments : [],
    ...(sanitizedUser ? { user: sanitizedUser } : {}),
  }

  const res = await request('/tickets', {
    method: 'POST',
    body: JSON.stringify(payload),
  })

  const raw = res?.data || res
  return normalizeAdminTicket(raw)
}

/**
 * Append a customer reply message to an existing support ticket.
 * Endpoint: POST /api/v1/tickets/{id}/reply
 */
export async function replyToCustomerTicket(ticketId, replyData) {
  const cleanId = cleanTicketId(ticketId)
  const payload = {
    message: replyData.message || replyData.text || '',
    text: replyData.text || replyData.message || '',
    mode: 'public',
    senderName: replyData.senderName || undefined,
    senderRole: replyData.senderRole || undefined,
    attachments: Array.isArray(replyData.attachments) ? replyData.attachments : [],
  }

  const res = await request(`/tickets/${encodeURIComponent(cleanId)}/reply`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  const raw = res?.data || res
  return normalizeTicketDetail(raw)
}
