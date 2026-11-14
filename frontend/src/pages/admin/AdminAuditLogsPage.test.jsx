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
        id: 'usr-admin-1',
        name: 'Quản Trị Viên An Toàn',
        role: 'ADMIN',
        type: 'ADMIN',
      },
      ip: '10.0.0.15',
      location: 'Hà Nội, VN',
      hashFull: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      hashShort: 'e3b0c44298...b855',
      payload: { targetUserId: 'usr-99', reason: 'Tài khoản gian lận' },
    },
    {
      id: 'AUD-002',
      timestamp: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
      relativeTime: '15 phút trước',
      action: 'ESCROW_RELEASE',
      service: 'commerce-service',
      category: 'payment',
      actor: {
        id: 'usr-admin-2',
        name: 'Trọng Tài Ký Quỹ',
        role: 'ADMIN',
        type: 'ADMIN',
      },
      ip: '10.0.0.22',
      location: 'TP. Hồ Chí Minh, VN',
      hashFull: '98fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855e3b0c442',
      hashShort: '98fc1c149a...c442',
      payload: { orderId: 'ORD-77', amount: 15000000 },
    },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    adminLogsApi.fetchAdminAuditLogs.mockResolvedValue(mockLogs)
  })

  it('renders overview metrics, toolbar and loads audit log items', async () => {
    render(<AdminAuditLogsPage />)

    expect(await screen.findByText('ADMIN_USER_BAN')).toBeInTheDocument()
    expect(screen.getByText('ESCROW_RELEASE')).toBeInTheDocument()
    expect(screen.getByText('Quản Trị Viên An Toàn')).toBeInTheDocument()
    expect(screen.getByText('Trọng Tài Ký Quỹ')).toBeInTheDocument()
    expect(screen.getByText('e3b0c44298...b855')).toBeInTheDocument()
  })

  it('filters logs by search query keyword', async () => {
    render(<AdminAuditLogsPage />)
    await screen.findByText('ADMIN_USER_BAN')

    const searchInput = screen.getByPlaceholderText(/Tìm nhật ký kiểm toán/i)
    fireEvent.change(searchInput, { target: { value: 'ESCROW' } })

    expect(screen.queryByText('ADMIN_USER_BAN')).not.toBeInTheDocument()
    expect(screen.getByText('ESCROW_RELEASE')).toBeInTheDocument()
  })

  it('opens payload inspector modal when clicking inspect button', async () => {
    render(<AdminAuditLogsPage />)
    await screen.findByText('ADMIN_USER_BAN')

    const inspectButtons = screen.getAllByLabelText('Kiểm tra bản ghi')
    expect(inspectButtons.length).toBeGreaterThan(0)
    fireEvent.click(inspectButtons[0])

    expect(await screen.findByText('Trình Kiểm Tra Dữ Liệu Bản Ghi Kiểm Toán')).toBeInTheDocument()
    expect(screen.getByText(/Tài khoản gian lận/i)).toBeInTheDocument()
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

  it('runs cryptographic integrity check and displays integrity certificate modal', async () => {
    render(<AdminAuditLogsPage />)
    await screen.findByText('ADMIN_USER_BAN')

    const verifyBtn = screen.getByRole('button', { name: /Kiểm Tra Toàn Vẹn Sổ Cái/i })
    fireEvent.click(verifyBtn)

    expect(await screen.findByText('Chứng Chỉ Kiểm Tra Toàn Vẹn Sổ Cái')).toBeInTheDocument()
    expect(screen.getByText('Toàn vẹn 100%')).toBeInTheDocument()
    expect(screen.getByText('Sổ cái kiểm toán hoàn toàn nguyên vẹn')).toBeInTheDocument()
    expect(screen.getByText('Bằng Chứng Mật Mã Merkle Root (Hash Chain)')).toBeInTheDocument()

    const closeBtn = screen.getByRole('button', { name: 'Đóng' })
    fireEvent.click(closeBtn)

    await waitFor(() => {
      expect(screen.queryByText('Chứng Chỉ Kiểm Tra Toàn Vẹn Sổ Cái')).not.toBeInTheDocument()
    })
  })
})
