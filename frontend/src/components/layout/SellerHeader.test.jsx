import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import SellerHeader from './SellerHeader'
import * as navigation from '../../utils/navigation'

describe('SellerHeader Component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Reset cookie and localStorage
    document.cookie = 'access_token=; path=/; max-age=0'
    localStorage.clear()
    sessionStorage.clear()
  })

  it('allows switching to Buyer view strictly via the button under the avatar dropdown', () => {
    const navigateSpy = vi.spyOn(navigation, 'navigate').mockImplementation(() => {})
    localStorage.setItem(
      'nexus_user',
      JSON.stringify({
        id: 'seller-1',
        name: 'Khánh Vân',
        role: 'SELLER',
        storeName: 'Đối tác bán hàng',
      })
    )

    render(<SellerHeader />)

    // Top-left Back to Store button should not exist
    expect(screen.queryByRole('button', { name: /quay lại cửa hàng/i })).toBeNull()

    // Open avatar dropdown
    const avatarBtn = screen.getByTitle('Tài khoản người bán')
    fireEvent.click(avatarBtn)

    const switchBtn = screen.getByRole('button', { name: /Chuyển sang Kênh Mua Sắm/i })
    expect(switchBtn).toBeDefined()

    fireEvent.click(switchBtn)
    expect(localStorage.getItem('nexus_workspace_mode')).toBe('BUYER')
    expect(navigateSpy).toHaveBeenCalledWith('/products')
  })

  it('renders "Đăng nhập" button when user is not authenticated', () => {
    const navigateSpy = vi.spyOn(navigation, 'navigate').mockImplementation(() => {})

    render(<SellerHeader />)

    // Should NOT show hardcoded Alexander Wright
    expect(screen.queryByText('Alexander Wright')).toBeNull()

    // Should show Đăng nhập button
    const signInBtn = screen.getByRole('button', { name: /Đăng nhập/i })
    expect(signInBtn).toBeDefined()

    fireEvent.click(signInBtn)
    expect(navigateSpy).toHaveBeenCalledWith('/login')
  })

  it('renders authenticated user profile pill when token exists in cookie', () => {
    // Mock user in localStorage and access_token in document.cookie
    localStorage.setItem(
      'nexus_user',
      JSON.stringify({
        name: 'Nguyễn Ngọc',
        avatar: 'https://example.com/avatar.jpg',
        storeName: 'Aura Official',
      })
    )
    // Create dummy JWT token with base64 payload
    const payload = btoa(JSON.stringify({ name: 'Nguyen Ngoc', role: 'SELLER' }))
    document.cookie = `access_token=header.${payload}.signature; path=/`

    render(<SellerHeader />)

    // Should show Nguyễn Ngọc
    expect(screen.getByText('Nguyễn Ngọc')).toBeDefined()
    expect(screen.getByText('Aura Official')).toBeDefined()
    // Đăng nhập button should not be present
    expect(screen.queryByRole('button', { name: /Đăng nhập/i })).toBeNull()
  })
})
