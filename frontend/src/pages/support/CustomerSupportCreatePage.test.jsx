import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import CustomerSupportCreatePage from './CustomerSupportCreatePage'
import { NotificationProvider } from '../../context/NotificationContext'
import * as authUtils from '../../utils/auth'
import * as ticketsApi from '../../api/adminTickets'

vi.mock('../../api/adminTickets', () => ({
  createCustomerTicket: vi.fn().mockResolvedValue({
    id: 'TCK-9999',
    ticketNumber: 'TCK-9999',
    subject: 'Báo cáo sự cố bảo mật đăng nhập lạ',
    status: 'OPEN',
    priority: 'URGENT',
    category: 'ACCOUNT_SECURITY',
    assignedTo: 'Unassigned',
    date: '16/11/2026',
  }),
  fetchMyTickets: vi.fn().mockResolvedValue([
    {
      id: 'TCK-1001',
      ticketNumber: 'TCK-1001',
      subject: 'Kiểm tra nạp ví qua VNPAY',
      status: 'IN_PROGRESS',
      priority: 'HIGH',
      category: 'PAYMENT_WALLET',
      assignedTo: 'Admin Hỗ trợ',
      date: '15/11/2026',
    },
  ]),
  fetchCustomerTicketById: vi.fn().mockResolvedValue({
    id: '#TCK-1001',
    rawId: 'TCK-1001',
    ticketNumber: 'TCK-1001',
    subject: 'Kiểm tra nạp ví qua VNPAY',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    category: 'PAYMENT_WALLET',
    submittedAt: '15/11/2026 10:00',
    assignedSpecialist: { name: 'Admin Hỗ trợ', initials: 'AH' },
    timelineMessages: [
      {
        id: 'm1',
        type: 'customer',
        mode: 'PUBLIC',
        senderName: 'Nguyễn Văn Buyer',
        content: ['Tiền đã trừ ngân hàng nhưng ví chưa tăng.'],
        author: { name: 'Nguyễn Văn Buyer', initials: 'NB' },
        timeAgo: '15/11/2026 10:00',
      },
      {
        id: 'm2',
        type: 'internal_note',
        mode: 'INTERNAL',
        senderName: 'Admin Internal',
        text: 'Ghi chú nội bộ chỉ Admin thấy',
        author: { name: 'Admin Internal', initials: 'AI' },
        timeAgo: '15/11/2026 10:05',
      },
      {
        id: 'm3',
        type: 'agent',
        mode: 'PUBLIC',
        senderName: 'Admin Hỗ trợ',
        content: ['Chúng tôi đang đối soát giao dịch VNPAY cho bạn.'],
        author: { name: 'Admin Hỗ trợ', initials: 'AH' },
        timeAgo: '15/11/2026 10:10',
      },
    ],
  }),
  replyToCustomerTicket: vi.fn().mockResolvedValue({
    id: '#TCK-1001',
    rawId: 'TCK-1001',
    ticketNumber: 'TCK-1001',
    subject: 'Kiểm tra nạp ví qua VNPAY',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    category: 'PAYMENT_WALLET',
    submittedAt: '15/11/2026 10:00',
    assignedSpecialist: { name: 'Admin Hỗ trợ', initials: 'AH' },
    timelineMessages: [
      {
        id: 'm1',
        type: 'customer',
        mode: 'PUBLIC',
        content: ['Tiền đã trừ ngân hàng nhưng ví chưa tăng.'],
        author: { name: 'Nguyễn Văn Buyer', initials: 'NB' },
        timeAgo: '15/11/2026 10:00',
      },
      {
        id: 'm3',
        type: 'agent',
        mode: 'PUBLIC',
        content: ['Chúng tôi đang đối soát giao dịch VNPAY cho bạn.'],
        author: { name: 'Admin Hỗ trợ', initials: 'AH' },
        timeAgo: '15/11/2026 10:10',
      },
      {
        id: 'm4',
        type: 'customer',
        mode: 'PUBLIC',
        content: ['Mã giao dịch của tôi là VNP123456.'],
        author: { name: 'Nguyễn Văn Buyer', initials: 'NB' },
        timeAgo: 'Vừa xong',
      },
    ],
  }),
}))

vi.mock('../../components/layout/CatalogHeader', () => ({
  CatalogHeader: () => <header data-testid="catalog-header">Mock Catalog Header</header>,
}))

vi.mock('../../components/layout/CatalogFooter', () => ({
  CatalogFooter: () => <footer data-testid="catalog-footer">Mock Catalog Footer</footer>,
}))

vi.mock('../../components/layout/AdminHeader', () => ({
  default: () => <header data-testid="admin-header">Mock Admin Header</header>,
}))

vi.mock('../../components/layout/AdminFooter', () => ({
  default: () => <footer data-testid="admin-footer">Mock Admin Footer</footer>,
}))

vi.mock('../../components/layout/SellerHeader', () => ({
  default: () => <header data-testid="seller-header">Mock Seller Header</header>,
}))

vi.mock('../../components/layout/SellerFooter', () => ({
  default: () => <footer data-testid="seller-footer">Mock Seller Footer</footer>,
}))

describe('CustomerSupportCreatePage', () => {
  const mockBuyerUser = {
    id: 'usr-buyer-001',
    name: 'Nguyễn Văn Buyer',
    email: 'buyer@nexus.vn',
    role: 'BUYER',
  }

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    vi.spyOn(authUtils, 'getAuthUser').mockReturnValue(mockBuyerUser)
  })

  it('renders Customer Support Portal and fetches buyer ticket history from GET /api/v1/tickets', async () => {
    render(
      <NotificationProvider>
        <CustomerSupportCreatePage />
      </NotificationProvider>
    )

    expect(screen.getByTestId('catalog-header')).toBeInTheDocument()
    expect(screen.getByTestId('catalog-footer')).toBeInTheDocument()
    expect(screen.queryByTestId('admin-header')).not.toBeInTheDocument()

    expect(
      screen.getByRole('heading', { name: /Gửi yêu cầu hỗ trợ & Báo cáo sự cố/i })
    ).toBeInTheDocument()

    await waitFor(() => {
      expect(ticketsApi.fetchMyTickets).toHaveBeenCalledWith('buyer@nexus.vn')
      expect(screen.getByText('Lịch sử phiếu hỗ trợ của bạn')).toBeInTheDocument()
      expect(screen.getByText('TCK-1001')).toBeInTheDocument()
      expect(screen.getByText('Kiểm tra nạp ví qua VNPAY')).toBeInTheDocument()
    })
  })

  it('pre-fills name and email from authenticated user', () => {
    render(
      <NotificationProvider>
        <CustomerSupportCreatePage />
      </NotificationProvider>
    )

    const nameInput = screen.getByLabelText(/Họ và tên/i)
    const emailInput = screen.getByLabelText(/Email liên hệ/i)

    expect(nameInput.value).toBe('Nguyễn Văn Buyer')
    expect(emailInput.value).toBe('buyer@nexus.vn')
  })

  it('displays validation errors when submitting an empty form', async () => {
    render(
      <NotificationProvider>
        <CustomerSupportCreatePage />
      </NotificationProvider>
    )

    const submitBtn = screen.getByRole('button', { name: /Gửi phiếu hỗ trợ/i })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(
        screen.getByText(/Vui lòng nhập tiêu đề ngắn gọn cho sự cố/i)
      ).toBeInTheDocument()
      expect(
        screen.getByText(/Vui lòng mô tả chi tiết sự cố bạn đang gặp phải/i)
      ).toBeInTheDocument()
      expect(
        screen.getByText(/Bạn cần đồng ý với điều khoản hỗ trợ/i)
      ).toBeInTheDocument()
    })
  })

  it('applies quick template on click', () => {
    render(
      <NotificationProvider>
        <CustomerSupportCreatePage />
      </NotificationProvider>
    )

    const templateBtn = screen.getByRole('button', {
      name: /Yêu cầu khóa tài khoản khẩn cấp do nghi ngờ bị xâm nhập/i,
    })
    fireEvent.click(templateBtn)

    const subjectInput = screen.getByLabelText(/Tiêu đề yêu cầu/i)
    const descInput = screen.getByLabelText(/Mô tả chi tiết/i)

    expect(subjectInput.value).toContain('Yêu cầu khóa tài khoản khẩn cấp')
    expect(descInput.value).toContain('thay đổi mật khẩu')
  })

  it('submits form via createCustomerTicket (POST /api/v1/tickets) without writing to localStorage', async () => {
    render(
      <NotificationProvider>
        <CustomerSupportCreatePage />
      </NotificationProvider>
    )

    const subjectInput = screen.getByLabelText(/Tiêu đề yêu cầu/i)
    const descInput = screen.getByLabelText(/Mô tả chi tiết/i)
    const termsCheckbox = screen.getByRole('checkbox')

    fireEvent.change(subjectInput, {
      target: { value: 'Báo cáo sự cố bảo mật đăng nhập lạ' },
    })
    fireEvent.change(descInput, {
      target: {
        value: 'Tôi nhận được thông báo đổi mật khẩu vào lúc 2:00 sáng từ IP lạ, vui lòng kiểm tra ngay.',
      },
    })
    fireEvent.click(termsCheckbox)

    const submitBtn = screen.getByRole('button', { name: /Gửi phiếu hỗ trợ/i })
    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(screen.getByText(/Tiếp nhận thành công/i)).toBeInTheDocument()
      expect(screen.getByText(/Phiếu yêu cầu: TCK-9999/i)).toBeInTheDocument()
      expect(ticketsApi.createCustomerTicket).toHaveBeenCalledTimes(1)
    })

    expect(localStorage.getItem('nexus_customer_tickets')).toBeNull()
  })

  it('opens 2-way ticket conversation, hides internal notes, and sends customer reply', async () => {
    render(
      <NotificationProvider>
        <CustomerSupportCreatePage />
      </NotificationProvider>
    )

    const viewBtn = await screen.findByRole('button', { name: /Xem & Phản hồi/i })
    fireEvent.click(viewBtn)

    await waitFor(() => {
      expect(ticketsApi.fetchCustomerTicketById).toHaveBeenCalledWith('TCK-1001')
      expect(screen.getByText('Chúng tôi đang đối soát giao dịch VNPAY cho bạn.')).toBeInTheDocument()
    })

    // Admin internal note MUST NOT be visible to Buyer/Seller
    expect(screen.queryByText('Ghi chú nội bộ chỉ Admin thấy')).not.toBeInTheDocument()

    const replyInput = screen.getByPlaceholderText(/Nhập nội dung phản hồi/i)
    fireEvent.change(replyInput, { target: { value: 'Mã giao dịch của tôi là VNP123456.' } })

    const sendBtn = screen.getByRole('button', { name: /Gửi phản hồi/i })
    fireEvent.click(sendBtn)

    await waitFor(() => {
      expect(ticketsApi.replyToCustomerTicket).toHaveBeenCalledWith('TCK-1001', {
        message: 'Mã giao dịch của tôi là VNP123456.',
        senderName: 'Nguyễn Văn Buyer',
        senderRole: 'BUYER',
      })
      expect(screen.getByText('Mã giao dịch của tôi là VNP123456.')).toBeInTheDocument()
    })
  })
})
