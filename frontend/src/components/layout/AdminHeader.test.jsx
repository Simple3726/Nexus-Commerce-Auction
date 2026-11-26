import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import AdminHeader from './AdminHeader'
import AdminPortalShell from './AdminPortalShell'

vi.mock('../notifications/NotificationBell', () => ({
  NotificationBell: () => <div data-testid="notification-bell">Bell</div>,
}))

vi.mock('../../utils/auth', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    getAuthUser: () => ({ name: 'Admin Nexus', email: 'admin@nexus.io', role: 'ADMIN' }),
  }
})

describe('AdminHeader left sidebar navigation', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
    window.history.replaceState({}, '', '/admin/orders?status=shipping')
  })

  it('renders left sidebar with Nimbus Sans font, active link aria-current, and collapse toggle', () => {
    render(<AdminHeader activeNav="orders_shipping" />)

    const sidebar = screen.getByRole('complementary', { name: 'Thanh điều hướng quản trị' })
    expect(sidebar).toHaveAttribute('data-admin-sidebar', 'true')
    expect(sidebar).toHaveClass('font-nimbus')

    const activeLink = screen.getByRole('link', { name: 'Đơn Đang Giao Vận' })
    expect(activeLink).toHaveAttribute('aria-current', 'page')

    const collapseBtn = screen.getByRole('button', { name: 'Thu gọn thanh điều hướng' })
    fireEvent.click(collapseBtn)
    expect(document.documentElement.style.getPropertyValue('--admin-sidebar-width')).toBe('76px')

    const expandBtn = screen.getByRole('button', { name: 'Mở rộng thanh điều hướng' })
    fireEvent.click(expandBtn)
    expect(document.documentElement.style.getPropertyValue('--admin-sidebar-width')).toBe('272px')
  })

  it('opens mobile left navigation drawer and closes on Escape', () => {
    render(<AdminHeader activeNav="dashboard" />)

    fireEvent.click(screen.getByRole('button', { name: 'Mở menu điều hướng quản trị' }))
    const dialog = screen.getByRole('dialog', { name: 'Menu điều hướng quản trị' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Menu điều hướng quản trị' })).not.toBeInTheDocument()
  })

  it('keeps sidebar mounted without duplication across route changes inside AdminPortalShell', () => {
    const { rerender } = render(
      <AdminPortalShell activeNav="dashboard" currentUrl="/admin">
        <div>
          <AdminHeader activeNav="dashboard" />
          <main>Dashboard Content</main>
        </div>
      </AdminPortalShell>
    )

    const initialSidebars = screen.getAllByRole('complementary', { name: 'Thanh điều hướng quản trị' })
    expect(initialSidebars).toHaveLength(1)
    const sidebarInstance = initialSidebars[0]

    rerender(
      <AdminPortalShell activeNav="users" currentUrl="/admin/users">
        <div>
          <AdminHeader activeNav="users" />
          <main>Users Content</main>
        </div>
      </AdminPortalShell>
    )

    const nextSidebars = screen.getAllByRole('complementary', { name: 'Thanh điều hướng quản trị' })
    expect(nextSidebars).toHaveLength(1)
    expect(nextSidebars[0]).toBe(sidebarInstance)
    expect(screen.getByText('Users Content')).toBeInTheDocument()
  })
})
