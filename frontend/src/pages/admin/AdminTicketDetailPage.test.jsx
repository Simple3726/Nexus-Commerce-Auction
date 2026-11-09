import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import AdminTicketDetailPage from './AdminTicketDetailPage'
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
  tags: ['#escrow-hold', '#3ds-timeout', '#vip-collector', '#lot-409'],

  timelineMessages: [
    {
      id: 'msg-1',
      type: 'customer',
      author: {
        name: 'Jonathan Vance',
        role: 'COLLECTOR VIP',
        id: '#USR-84920',
        clientSince: 'Client since May 2021',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
      },
      timeAgo: '8 minutes ago',
      content: [
        'Hello Support, I was attempting to complete payment for Auction Lot #409 (Leica M3 Rangefinder) for $4,850.00. The 3D Secure verification modal froze at 99%, but my banking app immediately debited the funds ($4,850.00).',
        'However, the NEXUS checkout screen shows "Payment Failed - Session Expired" and the lot is still listed as awaiting payment. Can you please check the escrow transaction log and confirm my payment so the seller doesn\'t cancel the win? Screenshot attached.',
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
      text: 'Escrow Webhook received with status PENDING_CONFIRMATION from Stripe at 14:23:05 UTC. Auth ID: auth_3ds_881920',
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
      text: 'Checked Stripe dashboard. Funds are indeed pre-authorized in escrow holding account vault_escrow_882. Payment intent pi_3N4x99 needs manual capture or re-sync webhook to mark the order as funded. Pinging @DavidNguyen from Escrow Engineering to flush the lock.',
      timeAgo: 'Logged 5m ago',
    },
    {
      id: 'msg-4',
      type: 'agent',
      author: {
        name: 'Elena Rostova',
        role: 'Tier 1 Support Agent',
        desk: 'NEXUS Escrow Desk',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
      },
      statusText: 'Delivered',
      timeAgo: '2 minutes ago',
      content: [
        'Hello Mr. Vance, thank you for reaching out promptly.',
        'We have located your transaction in our escrow holding vault ($4,850.00 is safely bonded and protected). Our engineering team is currently synchronizing the 3D Secure receipt with Auction Lot #409. Your winning bid is 100% secured and the seller has been notified not to release or cancel the lot.',
        'We will update you with the finalized Order ID and escrow release receipt within 15 minutes.',
      ],
    },
  ],

  quickTemplates: [
    {
      id: 'macro-1',
      label: 'VIP Payment Assurance (Applied)',
      text: "Hi Jonathan, Escrow Engineering has manually settled transaction auth_3ds_881920. Lot #409 is now officially marked as 'Paid & Escrow Verified'. You will receive the shipping authorization notice shortly.",
    },
  ],

  customer360: {
    name: 'Jonathan Vance',
    email: 'j.vance@vancetech.io',
    phone: '+1 (555) 234-8901',
    tier: 'VIP TIER',
    trustScore: 98,
    kycLevel: 'KYC Level 2 Complete • Bonded Identity',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
    stats: [
      { label: 'Lifetime Spent', value: '$148,500.00' },
      { label: 'Completed Orders', value: '42 Lots' },
      { label: 'Won Auctions', value: '18 Successful' },
      { label: 'Open Disputes', value: '1 (This Ticket)' },
    ],
  },

  lotContext: {
    lotNumber: 'Lot #409',
    itemTitle: 'Leica M3 Rangefinder (1956)',
    itemMeta: 'Single Stroke • Serial #821092',
    price: '$4,850.00 USD',
    escrowStatus: 'Bonded in Vault',
    sellerEntity: 'Vintage Vault Ltd',
    merchantStatus: 'Merchant VIP (#USR-2018)',
    image: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=600&q=80',
  },

  slaPerformance: {
    overallRate: '99.4% On-Track',
    milestones: [
      {
        label: 'First Response SLA',
        sub: 'Met in 4m 12s (Target: ≤ 15m)',
        icon: 'check_circle',
        color: 'text-emerald-600',
      },
      {
        label: 'Next Resolution SLA',
        sub: '1h 45m remaining (Target: ≤ 2h 00m)',
        icon: 'timelapse',
        color: 'text-[#E46E2E]',
      },
    ],
  },
}

describe('AdminTicketDetailPage', () => {
  it('renders ticket header, SLA widget, conversation timeline, and context cards', () => {
    render(<AdminTicketDetailPage initialTicket={MOCK_TICKET_DETAIL} />)

    // Header & Title
    expect(screen.getAllByText(/#TCK-9428/i).length).toBeGreaterThan(0)
    expect(
      screen.getByRole('heading', {
        name: /Payment Gateway Error: 3D Secure timeout during checkout/i,
      })
    ).toBeInTheDocument()

    // Action buttons
    expect(screen.getByRole('button', { name: /Assign to Me/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Escalate Tier 2/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Mark as Resolved/i })).toBeInTheDocument()

    // SLA Meter
    expect(screen.getByText('82%')).toBeInTheDocument()
    expect(screen.getByText('Tier-1 Escalation SLA')).toBeInTheDocument()
    expect(screen.getByText('Critical Window Active')).toBeInTheDocument()

    // Messages
    expect(screen.getByText('COLLECTOR VIP')).toBeInTheDocument()
    expect(screen.getByText(/checkout_error_3ds_timeout\.png/i)).toBeInTheDocument()
    expect(screen.getByText(/System Audit Event:/i)).toBeInTheDocument()
    expect(screen.getByText('Staff Only Note')).toBeInTheDocument()
    expect(screen.getByText('Delivered')).toBeInTheDocument()

    // Right Column Context Cards
    expect(screen.getByText('Ticket Properties')).toBeInTheDocument()
    expect(screen.getByText('Customer 360')).toBeInTheDocument()
    expect(screen.getByText('Escrow & Lot Context')).toBeInTheDocument()
    expect(screen.getByText('Leica M3 Rangefinder (1956)')).toBeInTheDocument()
    expect(screen.getByText('SLA Performance')).toBeInTheDocument()
  })

  it('switches between Public Reply and Internal Note mode', async () => {
    const user = userEvent.setup()
    render(<AdminTicketDetailPage initialTicket={MOCK_TICKET_DETAIL} />)

    const internalNoteTab = screen.getByRole('button', { name: /Internal Note/i })
    await user.click(internalNoteTab)

    expect(
      screen.getByRole('button', { name: /Save Staff Note/i })
    ).toBeInTheDocument()

    const publicReplyTab = screen.getByRole('button', { name: /Public Reply/i })
    await user.click(publicReplyTab)

    expect(
      screen.getByRole('button', { name: /Send Reply & Set In Progress/i })
    ).toBeInTheDocument()
  })

  it('assigns ticket to current admin', async () => {
    const user = userEvent.setup()
    render(<AdminTicketDetailPage initialTicket={MOCK_TICKET_DETAIL} />)

    const assignBtn = screen.getByRole('button', { name: /Assign to Me/i })
    await user.click(assignBtn)

    expect(screen.getAllByText('System Admin').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('Superuser Triage')).toBeInTheDocument()
  })

  it('resolves the ticket and updates status badge', async () => {
    const user = userEvent.setup()
    render(<AdminTicketDetailPage initialTicket={MOCK_TICKET_DETAIL} />)

    const resolveBtn = screen.getByRole('button', { name: /Mark as Resolved/i })
    await user.click(resolveBtn)

    expect(screen.getAllByText('RESOLVED').length).toBeGreaterThan(0)
  })

  it('navigates back to ticket list when Back to Tickets is clicked', async () => {
    const user = userEvent.setup()
    const navigateMock = vi.fn()
    window.nexusNavigate = navigateMock

    render(<AdminTicketDetailPage initialTicket={MOCK_TICKET_DETAIL} />)

    const backBtn = screen.getByRole('button', { name: /Back to Tickets/i })
    await user.click(backBtn)

    expect(navigateMock).toHaveBeenCalledWith('/admin/tickets')
    delete window.nexusNavigate
  })
})
