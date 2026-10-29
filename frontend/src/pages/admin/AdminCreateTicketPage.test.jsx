import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect } from 'vitest'
import AdminCreateTicketPage from './AdminCreateTicketPage'
import {
  MOCK_CREATE_TICKET_FORM,
  MOCK_ROUTING_INFO,
  MOCK_DISPUTE_POLICIES,
  MOCK_USER_TICKETS,
} from '../../data/mockAdminTickets'

const renderComponent = () =>
  render(
    <AdminCreateTicketPage
      initialData={MOCK_CREATE_TICKET_FORM}
      routingInfo={MOCK_ROUTING_INFO}
      policies={MOCK_DISPUTE_POLICIES}
      tickets={MOCK_USER_TICKETS}
    />
  )

describe('AdminCreateTicketPage', () => {
  it('renders the header, title, badges, and primary form sections', () => {
    renderComponent()

    // Title and Breadcrumbs
    expect(
      screen.getByRole('heading', { name: /Create New Support Ticket/i, level: 1 })
    ).toBeInTheDocument()
    expect(screen.getByText('Admin Portal')).toBeInTheDocument()
    expect(screen.getByText('Support Operations')).toBeInTheDocument()

    // Compliance Badges
    expect(screen.getByText(/Audit Logging: Active/i)).toBeInTheDocument()
    expect(screen.getByText(/Escrow Lock Protocol Ready/i)).toBeInTheDocument()

    // Form Sections
    expect(screen.getByText(/Ticket & Category Classification/i)).toBeInTheDocument()
    expect(screen.getByText(/User & Transaction Asset Association/i)).toBeInTheDocument()
    expect(screen.getByText(/Subject & Detailed Description/i)).toBeInTheDocument()
    expect(screen.getByText(/Immutable Audit Trail Compliance/i)).toBeInTheDocument()

    // Preloaded entity info
    expect(screen.getAllByText('Jonathan Vance').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText(/Tier 3 VIP Collector/i)).toBeInTheDocument()
    expect(screen.getByText('Patek Philippe Nautilus 5711/1R')).toBeInTheDocument()

    // Sidebar
    expect(screen.getByText('Internal Routing')).toBeInTheDocument()
    expect(screen.getByText('Marcus Kane')).toBeInTheDocument()
    expect(screen.getByText('Escrow Dispute Protocol')).toBeInTheDocument()
    expect(screen.getByText('User Ticket History')).toBeInTheDocument()
  })

  it('updates target SLA display when priority is changed', async () => {
    const user = userEvent.setup()
    renderComponent()

    const prioritySelect = screen.getByLabelText(/Priority Level/i)
    expect(prioritySelect).toHaveValue('high')
    expect(screen.getByText(/Target First Response ≤ 1 hour/i)).toBeInTheDocument()

    await user.selectOptions(prioritySelect, 'urgent')
    expect(prioritySelect).toHaveValue('urgent')
    expect(screen.getByText(/Target First Response ≤ 15 mins/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Critical SLA/i).length).toBeGreaterThanOrEqual(1)

    await user.selectOptions(prioritySelect, 'low')
    expect(prioritySelect).toHaveValue('low')
    expect(screen.getByText(/Target First Response ≤ 24 hours/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Standard SLA/i).length).toBeGreaterThanOrEqual(1)
  })

  it('toggles escrow protection checkbox', async () => {
    const user = userEvent.setup()
    renderComponent()

    const escrowCheckbox = screen.getByLabelText(
      /Apply Escrow Hold Protection immediately/i
    )
    expect(escrowCheckbox).toBeChecked()

    await user.click(escrowCheckbox)
    expect(escrowCheckbox).not.toBeChecked()
  })

  it('allows removing an attachment and saving draft', async () => {
    const user = userEvent.setup()
    renderComponent()

    const attachmentName = screen.getByText(
      'JPM_Wire_Disbursement_Receipt_Lot409.pdf'
    )
    expect(attachmentName).toBeInTheDocument()

    const deleteBtn = screen.getByTitle('Remove attachment')
    await user.click(deleteBtn)

    expect(
      screen.queryByText('JPM_Wire_Disbursement_Receipt_Lot409.pdf')
    ).not.toBeInTheDocument()
    expect(
      screen.getByText(/Attachment removed from ticket draft/i)
    ).toBeInTheDocument()

    // Save draft
    const saveDraftBtn = screen.getByRole('button', { name: /Save Draft/i })
    await user.click(saveDraftBtn)
    expect(
      screen.getByText(/Ticket draft saved locally with cryptographic fingerprint/i)
    ).toBeInTheDocument()
  })

  it('submits the form and displays creation confirmation toast', async () => {
    const user = userEvent.setup()
    renderComponent()

    const submitBtn = screen.getByRole('button', {
      name: /Create & Assign Ticket/i,
    })
    await user.click(submitBtn)

    // Verify submission triggered
    expect(screen.getByText(/Creating\.\.\./i)).toBeInTheDocument()
  })
})
