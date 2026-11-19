import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import AdminTicketDetailPage from './AdminTicketDetailPage'
import * as adminTicketsApi from '../../api/adminTickets'
import * as authUtils from '../../utils/auth'

vi.mock('../../api/adminTickets', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    fetchAdminTicketById: vi.fn(),
    assignAdminTicket: vi.fn(),
    updateAdminTicketStatus: vi.fn(),
    replyToAdminTicket: vi.fn(),
  }
})

const MOCK_TICKET_DETAIL = {
  id: '#TCK-9428',
  rawId: 'TCK-9428',
  title: '#TCK-9428: Payment Gateway Error: 3D Secure timeout during checkout',
  status: 'OPEN',
  priority: 'High Priority',
  category: 'Payment & Escrow',
  breachCountdown: 'Breach in 07m 42s',
  slaPercentage: 82,
  slaEscalationTier: 'Tier-1 Escalation SLA',
  slaWindowText: 'Critical Window Active',
  submittedVia: 'Submitted via Web Portal',
  submittedAt: 'Oct 24, 2026 at 14:22 UTC',
  refCode: '#TX-994182',
  engineStatus: 'Stripe 3DS2 Engine',
  assignedSpecialist: {
    name: 'Sarah Jenkins',
    role: 'Escrow Operations',
    initials: 'SJ',
  },
  queueRouting: 'Payment & Escrow Operations',
  tags: ['#escrow-hold', '#3ds-timeout', '#vip-collector'],

  timelineMessages: [
    {
      id: 'msg-1',
      type: 'customer',
      author: {
        name: 'Minh Tuấn',
        role: 'COLLECTOR VIP',
        id: '#USR-84920',
        clientSince: 'Client since May 2021',
      },
      timeAgo: '8 minutes ago',
      content: [
        'Hello Support, I was attempting to complete payment for Order #TX-994182.',
      ],
      attachment: {
        name: 'checkout_error_3ds_timeout.png',
        size: '1.2 MB • PNG Image',
        icon: 'image',
      },
    },
    {
      id: 'msg-2',
      type: 'system',
      title: 'System Audit Event:',
      text: 'Escrow Webhook received with status PENDING_CONFIRMATION.',
      timeAgo: '6m ago',
    },
    {
      id: 'msg-3',
      type: 'internal_note',
      author: {
        name: 'Sarah Jenkins',
        role: 'Senior Escrow Specialist',
        initials: 'SJ',
      },
      badge: 'Staff Only Note',
      text: 'Checked Stripe dashboard.',
      timeAgo: 'Logged 5m ago',
    },
    {
      id: 'msg-4',
      type: 'agent',
      author: {
        name: 'Elena Rostova',
        role: 'Tier 1 Support Agent',
        desk: 'NEXUS Escrow Desk',
      },
      statusText: 'Delivered',
      timeAgo: '2 minutes ago',
      content: [
        'Hello, thank you for reaching out promptly.',
      ],
    },
  ],

  quickTemplates: [
    {
      id: 'macro-1',
      label: 'VIP Payment Assurance',
      text: 'Payment settled and verified.',
    },
  ],

  customer360: {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Minh Tuấn',
    email: 'tuan.minh@example.com',
    phone: '0901234567',
    tier: 'VIP TIER',
    trustScore: 98,
    kycLevel: 'KYC Level 2 Complete • Bonded Identity',
    stats: [
      { label: 'Lifetime Spent', value: '$148,500.00' },
      { label: 'Completed Orders', value: '42 Lots' },
    ],
  },

  lotContext: {
    lotNumber: '#TX-994182',
    itemTitle: 'Order #TX-994182',
    itemMeta: 'Single Stroke',
    price: '$4,850.00 USD',
    escrowStatus: 'Bonded in Vault',
    sellerEntity: 'Vintage Vault Ltd',
    merchantStatus: 'Merchant VIP',
  },

  slaPerformance: {
    overallRate: '99.4% On-Track',
    milestones: [
      {
        label: 'First Response SLA',
        sub: 'Met in 4m 12s',
        icon: 'check_circle',
        color: 'text-emerald-600',
      },
    ],
  },
}

describe('AdminTicketDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(authUtils, 'getAuthUser').mockReturnValue({
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      name: 'System Admin',
      role: 'ADMIN',
      email: 'admin@nexus.com',
    })
  })

  it('fetches ticket detail from GET /api/v1/admin/tickets/{id} when ticketId is given without initialTicket', async () => {
    adminTicketsApi.fetchAdminTicketById.mockResolvedValueOnce(
      adminTicketsApi.normalizeTicketDetail({
        ticketNumber: 'TCK-3301',
        subject: 'Yêu cầu đối soát đơn hàng thực tế',
        priority: 'HIGH',
        status: 'OPEN',
        category: 'DISPUTE_ESCROW',
        assignedTo: 'Unassigned',
        referenceCode: '#ORD-7788',
        user: { name: 'Trần Văn Khách', email: 'khach@nexus.vn', role: 'BUYER' },
        description: 'Tôi cần kiểm tra hoàn tiền cho đơn hàng #ORD-7788.',
      })
    )

    render(<AdminTicketDetailPage ticketId="TCK-3301" />)

    await waitFor(() => {
      expect(adminTicketsApi.fetchAdminTicketById).toHaveBeenCalledWith('TCK-3301')
    })

    expect(await screen.findByText(/#TCK-3301: Yêu cầu đối soát đơn hàng thực tế/i)).toBeInTheDocument()
    expect(screen.getAllByText('Trần Văn Khách').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('#ORD-7788').length).toBeGreaterThanOrEqual(1)
  })

  it('renders ticket header, SLA widget, conversation timeline, and context cards', () => {
    render(<AdminTicketDetailPage initialTicket={MOCK_TICKET_DETAIL} />)

    expect(screen.getAllByText(/#TCK-9428/i).length).toBeGreaterThan(0)
    expect(
      screen.getByRole('heading', {
        name: /Payment Gateway Error: 3D Secure timeout during checkout/i,
      })
    ).toBeInTheDocument()

    expect(screen.getByRole('button', { name: /Tiếp nhận xử lý/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Chuyển cấp xử lý/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Đánh dấu hoàn tất/i })).toBeInTheDocument()

    expect(screen.getByText('82%')).toBeInTheDocument()
    expect(screen.getByText('Thành viên VIP')).toBeInTheDocument()
    expect(screen.getByText(/checkout_error_3ds_timeout\.png/i)).toBeInTheDocument()
    expect(screen.getAllByText('Ghi chú nội bộ').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('Đã gửi')).toBeInTheDocument()

    expect(screen.getByText('Thuộc tính phiếu hỗ trợ')).toBeInTheDocument()
    expect(screen.getByText('Hồ sơ khách hàng 360')).toBeInTheDocument()
    expect(screen.getByText('Thông tin giao dịch & Ký quỹ')).toBeInTheDocument()
    expect(screen.getByText('Hiệu suất cam kết SLA')).toBeInTheDocument()
  })

  it('switches between Public Reply and Internal Note and submits reply to POST /admin/tickets/{id}/reply', async () => {
    const user = userEvent.setup()
    adminTicketsApi.replyToAdminTicket.mockResolvedValueOnce({
      ...MOCK_TICKET_DETAIL,
      status: 'IN_PROGRESS',
      timelineMessages: [
        ...MOCK_TICKET_DETAIL.timelineMessages,
        {
          id: 'msg-new',
          type: 'agent',
          author: { name: 'System Admin', role: 'ADMIN', desk: 'Nexus', initials: 'SA' },
          statusText: 'Đã gửi',
          timeAgo: 'Vừa xong',
          content: ['Đã hoàn tất xử lý giao dịch.'],
        },
      ],
    })

    render(<AdminTicketDetailPage initialTicket={MOCK_TICKET_DETAIL} />)

    const internalNoteTab = screen.getByRole('button', { name: /Ghi chú nội bộ/i })
    await user.click(internalNoteTab)
    expect(screen.getByRole('button', { name: /Lưu ghi chú nội bộ/i })).toBeInTheDocument()

    const publicReplyTab = screen.getByRole('button', { name: /Phản hồi công khai/i })
    await user.click(publicReplyTab)

    const textarea = screen.getByPlaceholderText(/Nhập phản hồi gửi tới Minh Tuấn/i)
    await user.type(textarea, 'Đã hoàn tất xử lý giao dịch.')

    const sendBtn = screen.getByRole('button', { name: /Gửi phản hồi & Chuyển đang xử lý/i })
    await user.click(sendBtn)

    await waitFor(() => {
      expect(adminTicketsApi.replyToAdminTicket).toHaveBeenCalledWith('TCK-9428', expect.objectContaining({
        mode: 'public',
        text: 'Đã hoàn tất xử lý giao dịch.',
      }))
    })
  })

  it('calls assignAdminTicket when clicking Assign to Me', async () => {
    const user = userEvent.setup()
    adminTicketsApi.assignAdminTicket.mockResolvedValueOnce(
      adminTicketsApi.normalizeTicketDetail({
        ...MOCK_TICKET_DETAIL,
        assignedTo: 'System Admin',
        assignedSpecialist: { name: 'System Admin', role: 'Chuyên viên phụ trách', initials: 'SA' },
      })
    )

    render(<AdminTicketDetailPage initialTicket={MOCK_TICKET_DETAIL} />)

    const assignBtn = screen.getByRole('button', { name: /Tiếp nhận xử lý/i })
    await user.click(assignBtn)

    await waitFor(() => {
      expect(adminTicketsApi.assignAdminTicket).toHaveBeenCalledWith('TCK-9428', {
        assigneeId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        assignedTo: 'System Admin',
      })
      expect(screen.getAllByText('System Admin').length).toBeGreaterThanOrEqual(1)
    })
  })

  it('calls updateAdminTicketStatus with RESOLVED when clicking Mark as Resolved', async () => {
    const user = userEvent.setup()
    adminTicketsApi.updateAdminTicketStatus.mockResolvedValueOnce({
      ...MOCK_TICKET_DETAIL,
      status: 'RESOLVED',
    })

    render(<AdminTicketDetailPage initialTicket={MOCK_TICKET_DETAIL} />)

    const resolveBtn = screen.getByRole('button', { name: /Đánh dấu hoàn tất/i })
    await user.click(resolveBtn)

    await waitFor(() => {
      expect(adminTicketsApi.updateAdminTicketStatus).toHaveBeenCalledWith('TCK-9428', 'RESOLVED')
      expect(screen.getAllByText(/Đã giải quyết/i).length).toBeGreaterThan(0)
    })
  })

  it('navigates back to ticket list when Back to Tickets is clicked', async () => {
    const user = userEvent.setup()
    const navigateMock = vi.fn()
    window.nexusNavigate = navigateMock

    render(<AdminTicketDetailPage initialTicket={MOCK_TICKET_DETAIL} />)

    const backBtn = screen.getByRole('button', { name: /Quay lại danh sách phiếu/i })
    await user.click(backBtn)

    expect(navigateMock).toHaveBeenCalledWith('/admin/tickets')
    delete window.nexusNavigate
  })
})
