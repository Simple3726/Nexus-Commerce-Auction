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
    id: `usr-${idx + 1}`,
    full_name: `Người dùng ${idx + 1}`,
    email: `user${idx + 1}@nexus.vn`,
    phone: `0901000${String(idx + 1).padStart(3, '0')}`,
    role: 'BUYER',
    status: 'ACTIVE',
    created_at: '2026-11-10T10:00:00Z',
  }))
}

describe('AdminUserManagementPage UI, WCAG, and pagination', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    window.history.pushState({}, '', '/admin/users')
  })

  it('applies Nimbus Sans font, renders dynamic pagination without hardcoded 14285, and paginates', async () => {
    vi.spyOn(clientModule, 'request').mockResolvedValueOnce({
      data: { items: buildMockUsers(12) },
    })

    const { container } = render(<AdminUserManagementPage />)

    expect((await screen.findAllByText('Người dùng 1')).length).toBeGreaterThanOrEqual(1)
    expect(container.firstElementChild.style.fontFamily).toContain('Nimbus Sans')
    expect(screen.queryByText('14,285')).not.toBeInTheDocument()
    expect(screen.getByText('1 to 10')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Trang 2' }))
    await waitFor(() => {
      expect(screen.getAllByText('Người dùng 11').length).toBeGreaterThanOrEqual(1)
    })
    expect(screen.queryAllByText('Người dùng 1')).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Trang 2' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('navigation', { name: 'Phân trang danh sách người dùng' })).toBeInTheDocument()
  })
})
