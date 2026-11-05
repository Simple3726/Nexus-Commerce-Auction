import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import AdminTicketListPage from './AdminTicketListPage'
import { MOCK_SUPPORT_TICKETS } from '../../data/mockSupportTicketList'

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

    // SLA Banner
    expect(
      screen.getByText('High Priority VIP Escalation Active')
    ).toBeInTheDocument()
    expect(screen.getByText('SLA Guaranteed')).toBeInTheDocument()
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
