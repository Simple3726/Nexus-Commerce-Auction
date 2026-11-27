import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import AdminTicketListPage from './AdminTicketListPage'
import * as adminTicketsApi from '../../api/adminTickets'
import * as authUtils from '../../utils/auth'

vi.mock('../../api/adminTickets', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    fetchAdminTickets: vi.fn().mockResolvedValue([]),
    assignAdminTicket: vi.fn(),
  }
})
const MOCK_SUPPORT_TICKETS = [
  {
    id: '#TCK-9428',
    date: 'Oct 24, 14:22',
    timeAgo: '8m ago',
    category: 'Payment & Escrow',
    urgencyDot: true,
    subject: 'Payment Gateway Error: 3D Secure timeout during checkout',
    summary:
      'Cardholder was debited while merchant checkout failed at settlement gateway level...',
    customer: {
      name: 'Jonathan Vance',
      roleBadge: 'Collector VIP',
      roleColor: 'bg-[#FEFCE8] text-[#CA8A04]',
      id: '#USR-84920',
      email: 'j.vance@vancetech.io',
    },
    priority: 'High',
    priorityClass: 'bg-[#FEF2F2] text-[#DC2626]',
    dotColor: 'bg-[#DC2626]',
    status: 'OPEN',
    statusClass: 'bg-[#FEF2F2] text-[#DC2626]',
    assignedAgent: {
      name: 'Sarah Jenkins',
      initials: 'SJ',
      isUnassigned: false,
    },
  },
  {
    id: '#TCK-9425',
    date: 'Oct 24, 14:06',
    timeAgo: '24m ago',
    category: 'Live Auction',
    urgencyDot: false,
    subject: 'Auction Settlement Dispute: Lot #412 reserve price inquiry',
    summary:
      'Bidder claims live timer discrepancy during automated hammer fall transition...',
    customer: {
      name: 'Klaus M. Weber',
      roleBadge: 'Merchant',
      roleColor: 'bg-[#efeeea] text-[#434343]',
      id: '#USR-10492',
      email: 'klaus@artweber.de',
    },
    priority: 'Medium',
    priorityClass: 'bg-[#FFF7ED] text-[#EA580C]',
    dotColor: 'bg-[#EA580C]',
    status: 'IN PROGRESS',
    statusClass: 'bg-[#EFF6FF] text-[#2563EB]',
    assignedAgent: {
      name: 'David Nguyen',
      initials: 'DN',
      isUnassigned: false,
    },
  },
  {
    id: '#TCK-9419',
    date: 'Oct 24, 13:30',
    timeAgo: '1h ago',
    category: 'Courier & Logistics',
    urgencyDot: false,
    subject: 'Shipping Tracking Delay: DHL Express stuck at regional hub',
    summary:
      'Package tracking stopped updating at Leipzig hub for over 48 hours for insured artifact...',
    customer: {
      name: 'Amara Okafor',
      roleBadge: 'Verified Buyer',
      roleColor: 'bg-[#F0FDF4] text-[#16A34A]',
      id: '#USR-00412',
      email: 'amara@lagosart.com',
    },
    priority: 'Medium',
    priorityClass: 'bg-[#FFF7ED] text-[#EA580C]',
    dotColor: 'bg-[#EA580C]',
    status: 'PENDING CUSTOMER',
    statusClass: 'bg-[#FEFCE8] text-[#CA8A04]',
    assignedAgent: {
      name: 'Elena Rostova',
      initials: 'ER',
      isUnassigned: false,
    },
  },
  {
    id: '#TCK-9412',
    date: 'Oct 24, 12:45',
    timeAgo: '2h ago',
    category: 'Authenticity',
    urgencyDot: false,
    subject: 'Counterfeit Authenticity Concern: Serial verification request',
    summary:
      'Requested appraisal certificate cross-check with international registry of horology...',
    customer: {
      name: 'Dr. Julian Thorne',
      roleBadge: 'Collector VIP',
      roleColor: 'bg-[#FEFCE8] text-[#CA8A04]',
      id: '#USR-5589',
      email: 'julian@oxfordantiquities.ac.uk',
    },
    priority: 'High',
    priorityClass: 'bg-[#FEF2F2] text-[#DC2626]',
    dotColor: 'bg-[#DC2626]',
    status: 'OPEN',
    statusClass: 'bg-[#FEF2F2] text-[#DC2626]',
    assignedAgent: {
      name: 'Unassigned (Queue)',
      initials: '',
      isUnassigned: true,
    },
  },
  {
    id: '#TCK-9407',
    date: 'Oct 24, 11:20',
    timeAgo: '3h ago',
    category: 'Escrow Vault',
    urgencyDot: false,
    subject: 'Escrow Funds Hold: Buyer request for manual inspection period',
    summary:
      'Requesting 72-hour escrow release extension prior to courier release verification...',
    customer: {
      name: 'Sergei Belov',
      roleBadge: 'Merchant',
      roleColor: 'bg-[#efeeea] text-[#434343]',
      id: '#USR-3199',
      email: 'belov@genevacache.ch',
    },
    priority: 'High',
    priorityClass: 'bg-[#FEF2F2] text-[#DC2626]',
    dotColor: 'bg-[#DC2626]',
    status: 'IN PROGRESS',
    statusClass: 'bg-[#EFF6FF] text-[#2563EB]',
    assignedAgent: {
      name: 'Michael Torres',
      initials: 'MT',
      isUnassigned: false,
    },
  },
  {
    id: '#TCK-9401',
    date: 'Oct 24, 10:14',
    timeAgo: '4h ago',
    category: 'Live Auction',
    urgencyDot: false,
    subject: 'Bid Sniping Cancellation Query: Anti-sniping window extension',
    summary:
      'Inquiry on 2-minute rollover policy rule applied to Lot #108 vintage collection...',
    customer: {
      name: 'Clara Dupont',
      roleBadge: 'Verified Buyer',
      roleColor: 'bg-[#F0FDF4] text-[#16A34A]',
      id: '#USR-2018',
      email: 'dupont.c@luxart.fr',
    },
    priority: 'Low',
    priorityClass: 'bg-[#F3F4F6] text-[#4B5563]',
    dotColor: 'bg-[#4B5563]',
    status: 'RESOLVED',
    statusClass: 'bg-[#F0FDF4] text-[#16A34A]',
    assignedAgent: {
      name: 'Sarah Jenkins',
      initials: 'SJ',
      isUnassigned: false,
    },
  },
  {
    id: '#TCK-9396',
    date: 'Oct 24, 09:18',
    timeAgo: '5h ago',
    category: 'Banking & Settlement',
    urgencyDot: false,
    subject: 'Seller Payout IBAN Routing Verification',
    summary:
      'Cross-border SEPA transfer batch confirmation missing corresponding clearance code...',
    customer: {
      name: 'Hans Zimmerman',
      roleBadge: 'Merchant',
      roleColor: 'bg-[#efeeea] text-[#434343]',
      id: '#USR-9120',
      email: 'hz@zimmerman-vault.at',
    },
    priority: 'Medium',
    priorityClass: 'bg-[#FFF7ED] text-[#EA580C]',
    dotColor: 'bg-[#EA580C]',
    status: 'IN PROGRESS',
    statusClass: 'bg-[#EFF6FF] text-[#2563EB]',
    assignedAgent: {
      name: 'David Nguyen',
      initials: 'DN',
      isUnassigned: false,
    },
  },
  {
    id: '#TCK-9390',
    date: 'Oct 24, 08:32',
    timeAgo: '6h ago',
    category: 'Security & KYC',
    urgencyDot: false,
    subject: 'Account MFA Device Reset following hardware loss',
    summary:
      'Identity verification documents uploaded via secure upload channel. Awaiting manual validation...',
    customer: {
      name: 'Fiona Gallagher',
      roleBadge: 'Verified Buyer',
      roleColor: 'bg-[#F0FDF4] text-[#16A34A]',
      id: '#USR-7822',
      email: 'fiona.g@gallagher-firm.com',
    },
    priority: 'Low',
    priorityClass: 'bg-[#F3F4F6] text-[#4B5563]',
    dotColor: 'bg-[#4B5563]',
    status: 'CLOSED',
    statusClass: 'bg-[#F3F4F6] text-[#6B7280]',
    assignedAgent: {
      name: 'Michael Torres',
      initials: 'MT',
      isUnassigned: false,
    },
  },
]

describe('AdminTicketListPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.spyOn(authUtils, 'getAuthUser').mockReturnValue({
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      name: 'System Admin',
      role: 'ADMIN',
    })
  })

  it('renders header, title, queue summary pills, and metrics cards', () => {
    render(<AdminTicketListPage initialTickets={MOCK_SUPPORT_TICKETS} />)

    // Title
    expect(
      screen.getByRole('heading', { name: 'Quản lý phiếu hỗ trợ', level: 1 })
    ).toBeInTheDocument()

    // Header queue stats
    expect(screen.getByText(/Hàng đợi hoạt động:/i)).toBeInTheDocument()
    expect(screen.getByText(`${MOCK_SUPPORT_TICKETS.length} phiếu`)).toBeInTheDocument()
    expect(screen.getByText('100% đúng hạn')).toBeInTheDocument()

    // Metric Cards
    expect(screen.getByText('Tổng số phiếu')).toBeInTheDocument()
    expect(screen.getByText('Đang mở & Đang xử lý')).toBeInTheDocument()
    expect(screen.getByText('Phản hồi đầu tiên TB')).toBeInTheDocument()
    expect(screen.getAllByText('Đã giải quyết').length).toBeGreaterThanOrEqual(1)

    // Table Content
    expect(screen.getByText('#TCK-9428')).toBeInTheDocument()
    expect(screen.getByText('#TCK-9425')).toBeInTheDocument()
    expect(screen.getByText('Jonathan Vance')).toBeInTheDocument()
  })

  it('filters tickets when searching by subject or ticket id', async () => {
    const user = userEvent.setup()
    render(<AdminTicketListPage initialTickets={MOCK_SUPPORT_TICKETS} />)

    const searchInput = screen.getByPlaceholderText(
      /Tìm kiếm theo mã phiếu, tiêu đề hoặc email khách hàng\.\.\./i
    )
    await user.type(searchInput, '9428')

    expect(screen.getByText('#TCK-9428')).toBeInTheDocument()
    expect(screen.queryByText('#TCK-9425')).not.toBeInTheDocument()
  })

  it('handles row selection and select all checkboxes', async () => {
    const user = userEvent.setup()
    render(<AdminTicketListPage initialTickets={MOCK_SUPPORT_TICKETS} />)

    const selectedCounter = document.getElementById('selected-counter')
    expect(selectedCounter).toHaveTextContent(/0 phiếu/i)

    const selectAllCheckbox = screen.getByRole('checkbox', {
      name: 'Chọn tất cả phiếu hỗ trợ',
    })
    await user.click(selectAllCheckbox)

    expect(selectedCounter).toHaveTextContent(/8 phiếu/i)

    // Unselect all
    await user.click(selectAllCheckbox)
    expect(selectedCounter).toHaveTextContent(/0 phiếu/i)
  })

  it('opens and closes the ticket detail modal', async () => {
    const user = userEvent.setup()
    render(<AdminTicketListPage initialTickets={MOCK_SUPPORT_TICKETS} />)

    const viewButtons = screen.getAllByTitle('Xem nhanh phiếu')
    expect(viewButtons.length).toBeGreaterThan(0)

    // Open modal on first ticket
    await user.click(viewButtons[0])

    expect(await screen.findByText('Tài khoản khách hàng')).toBeInTheDocument()
    expect(screen.getByText('Thông báo nhật ký kiểm toán')).toBeInTheDocument()

    // Close modal
    const closeBtn = screen.getByRole('button', { name: 'Đóng' })
    await user.click(closeBtn)

    await waitFor(() => {
      expect(screen.queryByText('Tài khoản khách hàng')).not.toBeInTheDocument()
    })
  })

  it('renders AdminHeader left sidebar with active System group expanded, navigates on link click, toggles accordion, and does not render Xem tất cả link', async () => {
    const user = userEvent.setup()
    const navigateMock = vi.fn()
    window.nexusNavigate = navigateMock

    render(<AdminTicketListPage initialTickets={MOCK_SUPPORT_TICKETS} />)

    const sidebarNav = screen.getByRole('navigation', { name: 'Menu quản trị' })
    const systemMenuBtn = within(sidebarNav).getByRole('button', {
      name: /Hệ Thống & Kiểm Toán/i,
    })
    // Active group ("tickets" belongs to "system") starts expanded in the left sidebar
    expect(systemMenuBtn).toHaveAttribute('aria-expanded', 'true')
    expect(screen.queryByText(/Xem tất cả/i)).not.toBeInTheDocument()

    const auditLink = within(sidebarNav).getByRole('link', {
      name: /Nhật Ký Kiểm Toán Toàn Diện/i,
    })
    await user.click(auditLink)
    expect(navigateMock).toHaveBeenCalledWith('/admin/audit-logs')

    // Toggling the group collapses and re-expands its sidebar links
    await user.click(systemMenuBtn)
    expect(systemMenuBtn).toHaveAttribute('aria-expanded', 'false')
    expect(
      within(sidebarNav).queryByRole('link', { name: /Nhật Ký Kiểm Toán Toàn Diện/i })
    ).not.toBeInTheDocument()

    await user.click(systemMenuBtn)
    expect(systemMenuBtn).toHaveAttribute('aria-expanded', 'true')
    expect(
      within(sidebarNav).getByRole('link', { name: /Nhật Ký Kiểm Toán Toàn Diện/i })
    ).toBeInTheDocument()

    delete window.nexusNavigate
  })

  it('navigates to create ticket page when Create Ticket button is clicked', async () => {
    const user = userEvent.setup()
    const navigateMock = vi.fn()
    window.nexusNavigate = navigateMock

    render(<AdminTicketListPage />)

    const createBtn = screen.getByRole('button', { name: /Tạo phiếu mới/i })
    await user.click(createBtn)

    expect(navigateMock).toHaveBeenCalledWith('/admin/tickets/create')
    delete window.nexusNavigate
  })

  it('renders tickets fetched from backend API without crashing', async () => {
    const apiTickets = [
      {
        id: '#TCK-8812',
        ticketNumber: '#TCK-8812',
        subject: 'Disputed Escrow Fund Release',
        priority: 'HIGH',
        status: 'OPEN',
        category: 'PAYMENT_ESCROW',
        assignedTo: 'Marcus Kane',
        user: {
          name: 'Sarah Connor',
          email: 'sconnor@cyberdyne.io',
        },
        description: 'Payment escrow hold timed out prematurely.',
      },
    ]

    render(<AdminTicketListPage initialTickets={apiTickets} />)

    expect(screen.getByText('#TCK-8812')).toBeInTheDocument()
    expect(screen.getByText('Disputed Escrow Fund Release')).toBeInTheDocument()
    expect(screen.getByText('Sarah Connor')).toBeInTheDocument()
    expect(screen.getByText('Marcus Kane')).toBeInTheDocument()
  })

  it('navigates to admin ticket detail when Quick Reply is clicked', async () => {
    const user = userEvent.setup()
    const navigateMock = vi.fn()
    window.nexusNavigate = navigateMock

    render(<AdminTicketListPage initialTickets={[MOCK_SUPPORT_TICKETS[0]]} />)

    const quickReplyBtn = screen.getByTitle('Phản hồi nhanh')
    await user.click(quickReplyBtn)

    expect(navigateMock).toHaveBeenCalledWith('/admin/tickets/TCK-9428')
    delete window.nexusNavigate
  })

  it('calls assignAdminTicket when Reassign is clicked and updates ticket row', async () => {
    const user = userEvent.setup()
    adminTicketsApi.assignAdminTicket.mockResolvedValueOnce({
      id: 'TCK-9412',
      ticketNumber: '#TCK-9412',
      subject: 'Counterfeit Authenticity Concern: Serial verification request',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      assignedTo: 'System Admin',
      user: { name: 'Dr. Julian Thorne', email: 'julian@oxfordantiquities.ac.uk' },
    })

    render(<AdminTicketListPage initialTickets={[MOCK_SUPPORT_TICKETS[3]]} />)

    const reassignBtn = screen.getByTitle('Tiếp nhận / Phân công')
    await user.click(reassignBtn)

    await waitFor(() => {
      expect(adminTicketsApi.assignAdminTicket).toHaveBeenCalledWith('TCK-9412', {
        assigneeId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        assignedTo: 'System Admin',
      })
      expect(screen.getAllByText('System Admin').length).toBeGreaterThanOrEqual(2)
    })
  })

  it('fetches admin tickets only once when initialTickets is omitted (no infinite useEffect loop)', async () => {
    adminTicketsApi.fetchAdminTickets.mockClear()
    adminTicketsApi.fetchAdminTickets.mockResolvedValueOnce([MOCK_SUPPORT_TICKETS[0]])

    render(<AdminTicketListPage />)

    await waitFor(() => {
      expect(screen.getByText('#TCK-9428')).toBeInTheDocument()
    })
    expect(adminTicketsApi.fetchAdminTickets).toHaveBeenCalledTimes(1)
  })
})
