import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import AdminUserManagementPage from './AdminUserManagementPage'
import * as clientModule from '../../api/client'

vi.mock('../../components/layout/AdminHeader', () => ({
  default: () => <header data-testid="admin-header">AdminHeader</header>,
}))

vi.mock('../../components/layout/AdminFooter', () => ({
  default: () => <footer data-testid="admin-footer">AdminFooter</footer>,
}))

function buildMockUsers(count) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `usr-${String(idx + 1).padStart(4, '0')}-abcdef12`,
    full_name: `Người dùng ${idx + 1}`,
    email: `user${idx + 1}@nexus.vn`,
    phone: `0901000${String(idx + 1).padStart(3, '0')}`,
    role: 'BUYER',
    status: 'ACTIVE',
    trust_score: 92,
    identification_number: idx === 0 ? '079201001234' : null,
    created_at: '2026-11-10T10:00:00Z',
  }))
}

describe('AdminUserManagementPage UI, WCAG, and pagination', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
    window.history.pushState({}, '', '/admin/users')
  })

  it('applies Nimbus Sans font, displays real Vietnamese user data instead of hardcoded mock strings, and paginates', async () => {
    vi.spyOn(clientModule, 'request').mockResolvedValueOnce({
      data: { items: buildMockUsers(12) },
    })

    const { container } = render(<AdminUserManagementPage />)

    expect((await screen.findAllByText('Người dùng 1')).length).toBeGreaterThanOrEqual(1)
    expect(container.firstElementChild.style.fontFamily).toContain('Nimbus Sans')
    expect(screen.queryByText('14,285')).not.toBeInTheDocument()
    expect(screen.getByText('1–10')).toBeInTheDocument()

    // Real trust score, masked CCCD, and localized labels (no hardcoded mock fallbacks)
    expect(screen.getAllByText('Uy tín: 92/100').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('CCCD: ••••1234').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Chưa định danh').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Người mua').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('Đang hoạt động').length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByText('Recently')).not.toBeInTheDocument()
    expect(screen.queryByText('National ID')).not.toBeInTheDocument()
    expect(screen.queryByText('VERIFIED BUYER')).not.toBeInTheDocument()
    expect(screen.queryByText('ACTIVE')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Trang 2' }))
    await waitFor(() => {
      expect(screen.getAllByText('Người dùng 11').length).toBeGreaterThanOrEqual(1)
    })
    expect(screen.queryAllByText('Người dùng 1')).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Trang 2' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('navigation', { name: 'Phân trang danh sách người dùng' })).toBeInTheDocument()
  })
})
