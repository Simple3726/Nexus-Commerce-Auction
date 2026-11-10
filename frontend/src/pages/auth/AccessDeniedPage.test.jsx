import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi } from 'vitest'
import AccessDeniedPage from './AccessDeniedPage'

describe('AccessDeniedPage (403 Forbidden)', () => {
  it('renders 403 Forbidden header, path, and role comparison badges', () => {
    render(
      <AccessDeniedPage
        currentRole="BUYER"
        requiredRole="ADMIN"
        currentPath="/admin/roles"
        userEmail="buyer@example.com"
      />
    )

    expect(screen.getByText(/403 Từ chối truy cập/i)).toBeInTheDocument()
    expect(screen.getByText('Khu vực hạn chế quyền truy cập')).toBeInTheDocument()
    expect(screen.getByText('/admin/roles')).toBeInTheDocument()
    expect(screen.getByText('BUYER')).toBeInTheDocument()
    expect(screen.getByText('ADMIN')).toBeInTheDocument()
    expect(screen.getByText('buyer@example.com')).toBeInTheDocument()
    expect(screen.getByText('Quay lại Sàn giao dịch')).toBeInTheDocument()
    expect(screen.getByText('Đổi tài khoản khác')).toBeInTheDocument()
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
