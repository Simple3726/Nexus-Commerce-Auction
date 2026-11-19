import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import AdminRoleManagementPage from './AdminRoleManagementPage'
import * as adminRolesApi from '../../api/adminRoles'

vi.mock('../../components/layout/AdminHeader', () => ({
  default: () => <header data-testid="admin-header">AdminHeader</header>,
}))

vi.mock('../../components/layout/AdminFooter', () => ({
  default: () => <footer data-testid="admin-footer">AdminFooter</footer>,
}))

function buildMockRoles(count) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `role-${idx + 1}`,
    name: `Vai trò kiểm thử ${idx + 1}`,
    code: `ROLE_TEST_${idx + 1}`,
    scope: 'commercial',
    badgeType: 'CUSTOM',
    badgeColor: 'orange',
    subtitle: `Mô tả vai trò ${idx + 1}`,
    privilegeCount: 3,
    totalPrivileges: 10,
    assignedUsersCount: idx + 1,
    securityNote: 'Đã xác thực',
    isSystem: false,
    canDelete: true,
    permissions: [],
  }))
}

describe('AdminRoleManagementPage UI, WCAG, and pagination', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    window.history.pushState({}, '', '/admin/roles')
  })

  it('applies Nimbus Sans font, renders dynamic pagination, and navigates pages', async () => {
    vi.spyOn(adminRolesApi, 'fetchAdminRoles').mockResolvedValueOnce(buildMockRoles(12))

    const { container } = render(<AdminRoleManagementPage />)

    expect(await screen.findByText('Vai trò kiểm thử 1')).toBeInTheDocument()
    expect(container.firstElementChild.style.fontFamily).toContain('Nimbus Sans')
    expect(screen.getByRole('navigation', { name: 'Phân trang danh sách vai trò' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Trang 2' }))
    await waitFor(() => {
      expect(screen.getByText('Vai trò kiểm thử 11')).toBeInTheDocument()
    })
    expect(screen.queryByText('Vai trò kiểm thử 1')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Trang 2' })).toHaveAttribute('aria-current', 'page')
  })

  it('provides WCAG labels for search and filter controls', async () => {
    vi.spyOn(adminRolesApi, 'fetchAdminRoles').mockResolvedValueOnce(buildMockRoles(2))

    render(<AdminRoleManagementPage />)

    expect(await screen.findByText('Vai trò kiểm thử 1')).toBeInTheDocument()
    expect(
      screen.getByLabelText('Tìm kiếm theo tên vai trò, mã role_code hoặc mô tả')
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Lọc theo phạm vi')).toBeInTheDocument()
    expect(screen.getByLabelText('Lọc theo loại vai trò')).toBeInTheDocument()
  })
})
