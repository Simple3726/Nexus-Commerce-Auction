import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import CustomerSupportCreatePage from './CustomerSupportCreatePage'
import { NotificationProvider } from '../../context/NotificationContext'
import * as authUtils from '../../utils/auth'
import * as adminTicketsApi from '../../api/adminTickets'

vi.mock('../../api/adminTickets', () => ({
  createAdminTicket: vi.fn().mockResolvedValue({
    id: 'tck-test-123',
    ticketNumber: '#NX-TCK-99999',
    subject: 'Test Subject',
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

  it('renders Customer Support Portal with Buyer Header & Footer', () => {
    render(
      <NotificationProvider>
        <CustomerSupportCreatePage />
      </NotificationProvider>
    )

    // Should render Buyer CatalogHeader and CatalogFooter, NOT AdminHeader
    expect(screen.getByTestId('catalog-header')).toBeInTheDocument()
    expect(screen.getByTestId('catalog-footer')).toBeInTheDocument()
    expect(screen.queryByTestId('admin-header')).not.toBeInTheDocument()

    // Title and emergency banner
    expect(
      screen.getByRole('heading', { name: /Gửi yêu cầu hỗ trợ & Báo cáo sự cố/i })
    ).toBeInTheDocument()
    expect(screen.getByText(/Customer Support Portal/i)).toBeInTheDocument()
    expect(screen.getAllByText(/1900-888-NEXUS/i).length).toBeGreaterThan(0)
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

  it('submits form successfully and shows confirmation modal', async () => {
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
      expect(screen.getByText(/Phiếu yêu cầu:/i)).toBeInTheDocument()
      expect(adminTicketsApi.createAdminTicket).toHaveBeenCalledTimes(1)
    })
  })
})
