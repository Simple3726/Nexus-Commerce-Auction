import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import AdminTicketDetailPage from './AdminTicketDetailPage'
import { MOCK_TICKET_DETAIL } from '../../data/mockTicketDetail'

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

    expect(screen.getAllByText('System Admin').length).toBeGreaterThanOrEqual(2)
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
