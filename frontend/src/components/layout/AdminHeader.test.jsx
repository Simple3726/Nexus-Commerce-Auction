import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import AdminHeader from './AdminHeader'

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
})
