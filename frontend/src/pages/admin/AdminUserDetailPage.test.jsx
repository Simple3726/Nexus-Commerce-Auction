import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import AdminUserDetailPage from './AdminUserDetailPage'
import * as userApi from '../../api/user'

vi.mock('../../components/layout/AdminHeader', () => ({
  default: () => <header data-testid="admin-header">AdminHeader</header>,
}))

vi.mock('../../components/layout/AdminFooter', () => ({
  default: () => <footer data-testid="admin-footer">AdminFooter</footer>,
}))

function buildMockTrail(count) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `act-${idx + 1}`,
    action: `Sự kiện kiểm toán ${idx + 1}`,
    telemetry: `192.168.1.${idx + 1} • TP.HCM`,
    environment: 'Chrome / Windows',
    loggedTime: '17/11/2026 10:00',
  }))
}

describe('AdminUserDetailPage UI, WCAG, and pagination', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('applies Nimbus Sans font, dynamic activity pagination, and WCAG attributes', async () => {
    vi.spyOn(userApi, 'getAdminUserDetail').mockResolvedValueOnce({
      id: 'usr-1',
      fullName: 'Nguyễn Văn A',
      email: 'a@nexus.vn',
      role: 'BUYER',
      status: 'ACTIVE',
    })
    vi.spyOn(userApi, 'getAdminUserActivityTrail').mockResolvedValueOnce(buildMockTrail(7))
    vi.spyOn(userApi, 'getAdminUserComplianceLogs').mockResolvedValueOnce({ items: [] })

    const { container } = render(<AdminUserDetailPage userId="usr-1" />)

    expect(await screen.findByText('Sự kiện kiểm toán 1')).toBeInTheDocument()
    expect(container.firstElementChild.style.fontFamily).toContain('Nimbus Sans')
    expect(screen.getByRole('navigation', { name: 'Phân trang dấu vết kiểm toán' })).toBeInTheDocument()
    expect(screen.getByLabelText('Số dòng hoạt động mỗi trang')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Trang 2' }))
    await waitFor(() => {
      expect(screen.getByText('Sự kiện kiểm toán 6')).toBeInTheDocument()
    })
    expect(screen.queryByText('Sự kiện kiểm toán 1')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Trang 2' })).toHaveAttribute('aria-current', 'page')
  })

  it('distinguishes unavailable auction stats from legitimate zero wins', async () => {
    vi.spyOn(userApi, 'getAdminUserDetail').mockResolvedValueOnce({
      id: 'usr-outage',
      full_name: 'Test Buyer',
      email: 'buyer@example.test',
      role: 'BUYER',
      status: 'ACTIVE',
      auctions_won: 0,
      total_auctions_joined: 0,
      auction_stats_available: false,
    })
    vi.spyOn(userApi, 'getAdminUserActivityTrail').mockResolvedValueOnce([])
    vi.spyOn(userApi, 'getAdminUserComplianceLogs').mockResolvedValueOnce({ items: [] })

    render(<AdminUserDetailPage userId="usr-outage" />)

    expect(await screen.findByText('Tạm gián đoạn')).toBeInTheDocument()
    expect(screen.getByText('Chưa đồng bộ')).toBeInTheDocument()
  })
})
