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

describe('AdminHeader mega-menu navigation', () => {
  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
    window.history.replaceState({}, '', '/admin/orders?status=shipping')
  })

  it('renders mega-menu header with Nimbus Sans font, active link aria-current, and dropdown toggle', () => {
    render(<AdminHeader activeNav="orders_shipping" />)

    const header = screen.getByRole('banner')
    expect(header).toHaveClass('font-nimbus', 'admin-system-nimbus')

    const commerceBtn = screen.getByRole('button', { name: 'Mở menu Thương Mại' })
    expect(commerceBtn).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(commerceBtn)
    expect(commerceBtn).toHaveAttribute('aria-expanded', 'true')

    const activeLink = screen.getByRole('menuitem', { name: 'Đơn Đang Giao Vận' })
    expect(activeLink).toHaveAttribute('aria-current', 'page')

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(commerceBtn).toHaveAttribute('aria-expanded', 'false')
  })

  it('opens mobile navigation menu and closes on Escape', () => {
    render(<AdminHeader activeNav="dashboard" />)

    fireEvent.click(screen.getByRole('button', { name: 'Mở hoặc đóng menu điều hướng quản trị' }))
    const mobileNav = screen.getByRole('navigation', { name: 'Menu điều hướng di động Quản trị viên' })
    expect(mobileNav).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('navigation', { name: 'Menu điều hướng di động Quản trị viên' })).not.toBeInTheDocument()
  })

  it('renders 3 streamlined columns in Hệ Thống & Kiểm Toán mega-menu and closes menu when clicking column headers', () => {
    const navigateMock = vi.fn()
    window.nexusNavigate = navigateMock

    render(<AdminHeader activeNav="tickets" />)

    const systemBtn = screen.getByRole('button', { name: 'Mở menu Hệ Thống & Kiểm Toán' })
    fireEvent.click(systemBtn)
    expect(systemBtn).toHaveAttribute('aria-expanded', 'true')

    const submenu = screen.getByRole('menu', { name: 'Menu phân hệ Hệ Thống & Kiểm Toán' })
    expect(submenu.querySelector('.md\\:grid-cols-3')).not.toBeNull()
    expect(screen.queryByText('Vận Hành & Hạ Tầng')).not.toBeInTheDocument()

    const ticketsColHeader = screen.getByRole('menuitem', { name: /Dịch Vụ CSKH & Hỗ Trợ/i })
    const eventLogsColHeader = screen.getByRole('menuitem', { name: /Nhật Ký Sự Kiện Realtime/i })
    const auditLogsColHeader = screen.getByRole('menuitem', { name: /Kiểm Toán & Giám Sát/i })
    expect(ticketsColHeader).toHaveAttribute('href', '/admin/tickets')
    expect(eventLogsColHeader).toHaveAttribute('href', '/admin/event-logs')
    expect(auditLogsColHeader).toHaveAttribute('href', '/admin/audit-logs')

    fireEvent.click(eventLogsColHeader)
    expect(navigateMock).toHaveBeenCalledWith('/admin/event-logs')
    expect(systemBtn).toHaveAttribute('aria-expanded', 'false')

    delete window.nexusNavigate
  })
})
