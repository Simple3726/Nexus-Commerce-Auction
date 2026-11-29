import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import AccessDeniedPage from './AccessDeniedPage'

describe('AccessDeniedPage (Restricted Access)', () => {
  it('renders user-friendly header, area label, and role comparison badges without IT jargon', () => {
    render(
      <AccessDeniedPage
        currentRole="BUYER"
        requiredRole="ADMIN"
        currentPath="/admin/roles"
        userEmail="buyer@example.com"
      />
    )

    expect(screen.getByText('Không đủ quyền truy cập')).toBeInTheDocument()
    expect(screen.getByText('Khu vực hạn chế quyền truy cập')).toBeInTheDocument()
    expect(screen.getByText('Trang Quản trị')).toBeInTheDocument()
    expect(screen.getByText('Người mua')).toBeInTheDocument()
    expect(screen.getByText('Quản trị viên')).toBeInTheDocument()
    expect(screen.getByText('buyer@example.com')).toBeInTheDocument()
    expect(screen.getByText('Quay lại Sàn giao dịch')).toBeInTheDocument()
    expect(screen.getByText('Đổi tài khoản khác')).toBeInTheDocument()

    expect(screen.queryByText(/403/)).not.toBeInTheDocument()
    expect(screen.queryByText('/admin/roles')).not.toBeInTheDocument()
    expect(screen.queryByText(/RBAC/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/token/i)).not.toBeInTheDocument()
  })

  it('renders seller sync CTA and friendly copy when buyer opens seller area', async () => {
    render(
      <AccessDeniedPage
        currentRole="BUYER"
        requiredRole="SELLER"
        currentPath="/seller/dashboard"
        userEmail="buyer@example.com"
      />
    )

    expect(screen.getByText('Kênh Người bán')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /Cập nhật quyền truy cập/i })).toBeInTheDocument()
    expect(screen.queryByText('/seller/dashboard')).not.toBeInTheDocument()
    expect(screen.queryByText(/token/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/403/)).not.toBeInTheDocument()
  })

  it('navigates to appropriate home when Return button is clicked', async () => {
    const user = userEvent.setup()
    const navigateMock = vi.fn()
    window.nexusNavigate = navigateMock

    render(
      <AccessDeniedPage
        currentRole="SELLER"
        requiredRole="ADMIN"
        currentPath="/admin/users"
      />
    )

    const returnBtn = screen.getByRole('button', { name: /Quay lại Kênh người bán/i })
    await user.click(returnBtn)

    expect(navigateMock).toHaveBeenCalledWith('/seller/dashboard')
    delete window.nexusNavigate
  })
})
