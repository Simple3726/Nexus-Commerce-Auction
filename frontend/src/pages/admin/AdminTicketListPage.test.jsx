import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import AdminTicketListPage from './AdminTicketListPage'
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
  it('renders header, title, queue summary pills, and metrics cards', () => {
    render(<AdminTicketListPage initialTickets={MOCK_SUPPORT_TICKETS} />)

    // Title and breadcrumb
    expect(
      screen.getByRole('heading', { name: 'Support Tickets', level: 1 })
    ).toBeInTheDocument()
    expect(screen.getByText('Support Portal')).toBeInTheDocument()
    expect(screen.getByText('Operations & Queues')).toBeInTheDocument()

    // Header queue stats
    expect(screen.getByText(/Active Queue:/i)).toBeInTheDocument()
    expect(screen.getByText(`${MOCK_SUPPORT_TICKETS.length} Tickets`)).toBeInTheDocument()
    expect(screen.getByText('100% On-Time')).toBeInTheDocument()

    // Metric Cards
    expect(screen.getByText('All Tickets')).toBeInTheDocument()
    expect(screen.getByText('Open & In Progress')).toBeInTheDocument()
    expect(screen.getByText('Avg First Response')).toBeInTheDocument()
    expect(screen.getByText('Resolved Today')).toBeInTheDocument()

    // Table Content
    expect(screen.getByText('#TCK-9428')).toBeInTheDocument()
    expect(screen.getByText('#TCK-9425')).toBeInTheDocument()
    expect(screen.getByText('Jonathan Vance')).toBeInTheDocument()
  })

  it('filters tickets when searching by subject or ticket id', async () => {
    const user = userEvent.setup()
    render(<AdminTicketListPage initialTickets={MOCK_SUPPORT_TICKETS} />)

    const searchInput = screen.getByPlaceholderText(
      /Search tickets by ticket ID, subject, or customer email\.\.\./i
    )
    await user.type(searchInput, '9428')

    expect(screen.getByText('#TCK-9428')).toBeInTheDocument()
    expect(screen.queryByText('#TCK-9425')).not.toBeInTheDocument()
  })

  it('handles row selection and select all checkboxes', async () => {
    const user = userEvent.setup()
    render(<AdminTicketListPage initialTickets={MOCK_SUPPORT_TICKETS} />)

    expect(screen.getByText(/0 items/i)).toBeInTheDocument()

    const selectAllCheckbox = screen.getByRole('checkbox', {
      name: 'Select all tickets',
    })
    await user.click(selectAllCheckbox)

    expect(screen.getByText(/8 items/i)).toBeInTheDocument()

    // Unselect all
    await user.click(selectAllCheckbox)
    expect(screen.getByText(/0 items/i)).toBeInTheDocument()
  })

  it('opens and closes the ticket detail modal', async () => {
    const user = userEvent.setup()
    render(<AdminTicketListPage initialTickets={MOCK_SUPPORT_TICKETS} />)

    const viewButtons = screen.getAllByTitle('View Ticket')
    expect(viewButtons.length).toBeGreaterThan(0)

    // Open modal on first ticket
    await user.click(viewButtons[0])

    expect(screen.getByText('Customer Account')).toBeInTheDocument()
    expect(screen.getByText('Assigned Agent')).toBeInTheDocument()

    // Close modal
    const closeBtn = screen.getByRole('button', { name: 'Close' })
    await user.click(closeBtn)

    expect(screen.queryByText('Customer Account')).not.toBeInTheDocument()
  })

  it('navigates to create ticket page when Create Ticket button is clicked', async () => {
    const user = userEvent.setup()
    const navigateMock = vi.fn()
    window.nexusNavigate = navigateMock

    render(<AdminTicketListPage />)

    const createBtn = screen.getByRole('button', { name: /Create Ticket/i })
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
})
