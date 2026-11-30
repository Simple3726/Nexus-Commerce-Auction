import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import AdminAuditLogsPage from './AdminAuditLogsPage'
import * as adminLogsApi from '../../api/adminLogs'

vi.mock('../../api/adminLogs', () => ({
  fetchAdminAuditLogs: vi.fn(),
  normalizeAdminAuditLog: vi.fn((item) => item),
}))

vi.mock('../../components/layout/AdminHeader', () => ({
  default: () => <header data-testid="mock-admin-header">AdminHeader</header>,
}))

vi.mock('../../components/layout/AdminFooter', () => ({
  default: () => <footer data-testid="mock-admin-footer">AdminFooter</footer>,
}))

describe('AdminAuditLogsPage Component', () => {
  const mockLogs = [
    {
      id: 'AUD-001',
      timestamp: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
      relativeTime: 'Vừa ghi sổ',
      action: 'ADMIN_USER_BAN',
      service: 'user-service',
      category: 'auth',
      actor: {
        id: 'a8965cb3-8e3f-49b9-acd7-b4ecf79b0c2d',
        name: 'Quản Trị Viên An Toàn',
        role: 'ADMIN',
        type: 'ADMIN',
      },
      ip: '10.0.0.15',
      location: 'Hà Nội, VN',
      hashFull: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      hashShort: 'e3b0c44298...b855',
      payload: { targetName: 'Nguyễn Văn A', reason: 'Tài khoản gian lận' },
    },
    {
      id: 'AUD-002',
      timestamp: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
      relativeTime: '15 phút trước',
      action: 'WALLET_ESCROW_CREDIT_SELLER',
      service: 'user-service',
      category: 'financial',
      actor: {
        id: 'b8965cb3-8e3f-49b9-acd7-b4ecf79b0c2e',
        name: 'Trần Thị Minh',
        role: 'SELLER',
        type: 'SELLER',
      },
      ip: '10.0.0.22',
      location: 'Ho Chi Minh City, VN',
      hashFull: '98fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855e3b0c442',
      hashShort: '98fc1c149a...c442',
      payload: { orderId: 'ORD-77', amount: 15000000 },
    },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    adminLogsApi.fetchAdminAuditLogs.mockResolvedValue(mockLogs)
  })

  it('renders overview metrics, Vietnamese action labels, actor names without raw UUIDs', async () => {
    render(<AdminAuditLogsPage />)

    expect(await screen.findByText('Khóa tài khoản người dùng')).toBeInTheDocument()
    expect(screen.getByText('Cộng tiền ký quỹ người bán')).toBeInTheDocument()
    expect(screen.getByText('Quản Trị Viên An Toàn')).toBeInTheDocument()
    expect(screen.getByText('Trần Thị Minh')).toBeInTheDocument()
    expect(screen.getByText('TP. Hồ Chí Minh, VN')).toBeInTheDocument()
    expect(screen.getByText('e3b0c44298...b855')).toBeInTheDocument()
    // Ensure raw UUIDs are NOT rendered in the table cells
    expect(screen.queryByText('a8965cb3-8e3f-49b9-acd7-b4ecf79b0c2d')).not.toBeInTheDocument()
    expect(screen.queryByText('b8965cb3-8e3f-49b9-acd7-b4ecf79b0c2e')).not.toBeInTheDocument()
    // Ensure real hash integrity metric is computed (2/2)
    expect(screen.getByText('2/2')).toBeInTheDocument()
  })

  it('filters logs by search query keyword (Vietnamese label or technical code)', async () => {
    render(<AdminAuditLogsPage />)
    await screen.findByText('ADMIN_USER_BAN')

    const searchInput = screen.getByPlaceholderText(/Tìm nhật ký kiểm toán/i)
    fireEvent.change(searchInput, { target: { value: 'ký quỹ' } })

    expect(screen.queryByText('ADMIN_USER_BAN')).not.toBeInTheDocument()
    expect(screen.getByText('WALLET_ESCROW_CREDIT_SELLER')).toBeInTheDocument()
  })

  it('opens payload inspector modal with Vietnamese details when clicking inspect button', async () => {
    render(<AdminAuditLogsPage />)
    await screen.findByText('ADMIN_USER_BAN')

    const inspectButtons = screen.getAllByLabelText('Kiểm tra bản ghi')
    expect(inspectButtons.length).toBeGreaterThan(0)
    fireEvent.click(inspectButtons[0])

    expect(await screen.findByText('Chi Tiết Bản Ghi Kiểm Toán')).toBeInTheDocument()
    expect(screen.getByText('Tên đối tượng')).toBeInTheDocument()
    expect(screen.getByText('Nguyễn Văn A')).toBeInTheDocument()
    expect(screen.getByText('Lý do thực hiện')).toBeInTheDocument()
    expect(screen.getByText('Tài khoản gian lận')).toBeInTheDocument()
  })

  it('displays error message and allows retry when API fails', async () => {
    adminLogsApi.fetchAdminAuditLogs.mockRejectedValueOnce(new Error('Máy chủ đang bảo trì'))

    render(<AdminAuditLogsPage />)

    expect(await screen.findByText('Máy chủ đang bảo trì')).toBeInTheDocument()
    const retryBtn = screen.getByRole('button', { name: /Thử lại/i })
    expect(retryBtn).toBeInTheDocument()

    adminLogsApi.fetchAdminAuditLogs.mockResolvedValueOnce(mockLogs)
    fireEvent.click(retryBtn)

    await waitFor(() => {
      expect(screen.getByText('ADMIN_USER_BAN')).toBeInTheDocument()
    })
  })

  it('runs cryptographic integrity check and displays Vietnamese integrity modal', async () => {
    render(<AdminAuditLogsPage />)
    await screen.findByText('ADMIN_USER_BAN')

    const verifyBtn = screen.getByRole('button', { name: /Kiểm Tra Toàn Vẹn/i })
    fireEvent.click(verifyBtn)

    expect(await screen.findByText('Kết Quả Kiểm Tra Toàn Vẹn Nhật Ký')).toBeInTheDocument()
    expect(screen.getByText('Toàn vẹn 100%')).toBeInTheDocument()
    expect(screen.getByText('Các bản ghi kiểm toán đều có mã băm hợp lệ')).toBeInTheDocument()
    expect(screen.getByText('Mã băm tổng hợp chuỗi kiểm toán (SHA-256)')).toBeInTheDocument()

    const closeBtn = screen.getByRole('button', { name: 'Đóng' })
    fireEvent.click(closeBtn)

    await waitFor(() => {
      expect(screen.queryByText('Kết Quả Kiểm Tra Toàn Vẹn Nhật Ký')).not.toBeInTheDocument()
    })
  })
})
