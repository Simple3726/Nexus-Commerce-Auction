import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import AdminCreateTicketPage from './AdminCreateTicketPage'
import * as adminTicketsApi from '../../api/adminTickets'

vi.mock('../../api/adminTickets', () => ({
  createAdminTicket: vi.fn(),
  fetchAdminTickets: vi.fn().mockResolvedValue([]),
}))
const MOCK_CREATE_TICKET_FORM = {
  category: 'escrow',
  priority: 'high',
  channel: 'web',
  userSearch: 'Jonathan Vance',
  associatedUser: {
    name: 'Jonathan Vance',
    initials: 'JV',
    role: 'VIP Collector',
    tier: 'Tier 3 VIP Collector',
    kycStatus: 'KYC Tier 3',
    id: '#USR-10492',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=300&q=80',
    email: 'jvance@vanceholdings.ch',
    phone: '+41 79 123 4567',
    activeDisputes: 1,
    escrowLockedTotal: '$142,500 USD',
  },
  entitySku: 'LOT-409',
  associatedEntity: {
    sku: 'LOT-409',
    title: 'Patek Philippe Nautilus 5711/1R',
    description: '18K Rose Gold, Factory Sealed, Complete Set with Box & Papers (2023)',
    category: 'Fine Watches & Horology',
    currentBid: '$142,500 USD',
    reserveMet: true,
    seller: {
      name: 'Horology Vault Geneva',
      id: '#SLR-9812',
    },
    escrowStatus: 'HELD_PENDING_SETTLEMENT',
  },
  escrowHoldToggle: true,
  subject: '3D Secure settlement exception on wire transfer',
  description: 'Customer wire transfer was debited but the automated webhook did not clear the pending escrow lock.',
  attachments: [
    {
      id: 'att-1',
      name: 'JPM_Wire_Disbursement_Receipt_Lot409.pdf',
      size: '2.4 MB',
      type: 'pdf',
      hash: 'sha256:8f2a9e...',
    },
  ],
}

const MOCK_ROUTING_INFO = {
  lead: {
    name: 'Marcus Kane',
    role: 'Dispute Resolution Officer',
    initials: 'MK',
    status: 'Online',
  },
  escalationTeam: 'Escrow & Treasury Operations',
}

const MOCK_DISPUTE_POLICIES = [
  'Lot #409 lock freezes disbursement for 72 hours max unless extended by an executive arbitrator.',
  'Both Buyer (#USR-10492) and Seller will receive an instantaneous cryptographically stamped notification via email and portal push.',
  'Failure to respond within 15 minutes initiates automated SMS page to Duty Operations Manager.',
]

const MOCK_USER_TICKETS = [
  {
    id: '#TCK-9902',
    status: 'RESOLVED',
    statusClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    title: 'KYC Tier 3 Identity Verification Approval',
    meta: 'Closed 12 days ago • Marcus Kane',
  },
  {
    id: '#TCK-8421',
    status: 'RESOLVED',
    statusClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    title: 'Courier Transit Insurance declaration Lot #312',
    meta: 'Closed Nov 2025 • Logistics Support',
  },
]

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
  beforeEach(() => {
    vi.clearAllMocks()
    adminTicketsApi.createAdminTicket.mockResolvedValue({
      id: 'TCK-2099',
      ticketNumber: 'TCK-2099',
      subject: '3D Secure settlement exception on wire transfer',
      status: 'OPEN',
      assignedTo: 'Unassigned',
    })
  })

  it('renders the header, title, badges, and primary form sections', () => {
    renderComponent()

    // Title
    expect(
      screen.getByRole('heading', { name: /Tạo phiếu hỗ trợ mới/i, level: 1 })
    ).toBeInTheDocument()

    // Compliance Badges
    expect(screen.getByText(/Nhật ký kiểm toán: Đang bật/i)).toBeInTheDocument()
    expect(screen.getByText(/Giao thức khóa ký quỹ sẵn sàng/i)).toBeInTheDocument()

    // Form Sections
    expect(screen.getByText(/Phân loại phiếu & Danh mục/i)).toBeInTheDocument()
    expect(screen.getByText(/Liên kết tài khoản & Giao dịch/i)).toBeInTheDocument()
    expect(screen.getByText(/Tiêu đề & Mô tả chi tiết/i)).toBeInTheDocument()
    expect(screen.getByText(/Tuân thủ Nhật ký Kiểm toán Bất biến/i)).toBeInTheDocument()

    // Preloaded entity info
    expect(screen.getAllByText('Jonathan Vance').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText(/Tier 3 VIP Collector/i)).toBeInTheDocument()
    expect(screen.getByText('Patek Philippe Nautilus 5711/1R')).toBeInTheDocument()

    // Sidebar
    expect(screen.getByText('Điều phối nội bộ')).toBeInTheDocument()
    expect(screen.getByText('Marcus Kane')).toBeInTheDocument()
    expect(screen.getByText('Chính sách xử lý ký quỹ')).toBeInTheDocument()
    expect(screen.getByText('Lịch sử phiếu hỗ trợ')).toBeInTheDocument()
  })

  it('updates target SLA display when priority is changed', async () => {
    const user = userEvent.setup()
    renderComponent()

    const prioritySelect = screen.getByLabelText(/Mức độ ưu tiên/i)
    expect(prioritySelect).toHaveValue('high')
    expect(screen.getByText(/Mục tiêu phản hồi đầu tiên ≤ 1 giờ/i)).toBeInTheDocument()

    await user.selectOptions(prioritySelect, 'urgent')
    expect(prioritySelect).toHaveValue('urgent')
    expect(screen.getByText(/Mục tiêu phản hồi đầu tiên ≤ 15 phút/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Khẩn cấp|Critical SLA/i).length).toBeGreaterThanOrEqual(1)

    await user.selectOptions(prioritySelect, 'low')
    expect(prioritySelect).toHaveValue('low')
    expect(screen.getByText(/Mục tiêu phản hồi đầu tiên ≤ 24 giờ/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Tiêu chuẩn|Standard SLA/i).length).toBeGreaterThanOrEqual(1)
  })

  it('toggles escrow protection checkbox', async () => {
    const user = userEvent.setup()
    renderComponent()

    const escrowCheckbox = screen.getByLabelText(
      /Áp dụng bảo vệ đóng băng ký quỹ ngay cho giao dịch liên quan/i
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

    const deleteBtn = screen.getByTitle('Gỡ tệp đính kèm')
    await user.click(deleteBtn)

    expect(
      screen.queryByText('JPM_Wire_Disbursement_Receipt_Lot409.pdf')
    ).not.toBeInTheDocument()
    expect(
      screen.getByText(/Đã gỡ tệp đính kèm khỏi bản nháp phiếu/i)
    ).toBeInTheDocument()

    // Save draft
    const saveDraftBtn = screen.getByRole('button', { name: /Lưu bản nháp/i })
    await user.click(saveDraftBtn)
    expect(
      screen.getByText(/Đã lưu bản nháp phiếu hỗ trợ cục bộ/i)
    ).toBeInTheDocument()
  })

  it('submits the form via createAdminTicket and displays real ticket number in toast', async () => {
    const user = userEvent.setup()
    renderComponent()

    const submitBtn = screen.getByRole('button', {
      name: /Tạo & Giao phiếu hỗ trợ/i,
    })
    await user.click(submitBtn)

    await waitFor(() => {
      expect(adminTicketsApi.createAdminTicket).toHaveBeenCalledTimes(1)
      expect(screen.getByText(/TCK-2099/i)).toBeInTheDocument()
    })
  })
})
