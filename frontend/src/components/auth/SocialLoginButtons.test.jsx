import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import SocialLoginButtons from './SocialLoginButtons'
import * as authApiModule from '../../api/auth'
import * as navigationModule from '../../utils/navigation'

describe('SocialLoginButtons Component', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.sessionStorage?.clear()
  })

  afterEach(() => {
    delete window.FB
    delete window.google
  })

  it('renders Google and Facebook logo buttons in a single row', () => {
    render(<SocialLoginButtons />)

    const googleBtn = screen.getByRole('button', { name: /google/i })
    const fbBtn = screen.getByRole('button', { name: /facebook/i })

    expect(googleBtn).toBeInTheDocument()
    expect(fbBtn).toBeInTheDocument()
  })

  it('displays warning when Facebook SDK is not loaded and user clicks Facebook button', async () => {
    const onErrorMock = vi.fn()
    render(<SocialLoginButtons onError={onErrorMock} />)

    const fbButton = screen.getByRole('button', { name: /facebook/i })
    fireEvent.click(fbButton)

    await waitFor(() => {
      expect(
        screen.getByText(/Trình kết nối Facebook đang tải hoặc bị trình duyệt chặn/i)
      ).toBeInTheDocument()
    })
    expect(onErrorMock).toHaveBeenCalledWith(
      expect.stringContaining('Trình kết nối Facebook đang tải hoặc bị trình duyệt chặn')
    )
  })

  it('successfully triggers FB.login and socialLogin API with FACEBOOK provider', async () => {
    const mockAccessToken = 'mock-fb-access-token-12345'
    const mockTokenResponse = {
      accessToken:
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTYiLCJlbWFpbCI6ImZidXNlckBmYWNlYm9vay5jb20iLCJyb2xlIjoiQlVZRVIsIm5hbWUiOiJGYWNlYm9vayBVc2VyIn0.signature',
      refreshToken: 'mock-refresh-token',
      expiresIn: 1800,
    }

    const socialLoginSpy = vi
      .spyOn(authApiModule.authApi, 'socialLogin')
      .mockResolvedValue(mockTokenResponse)

    const navigateSpy = vi
      .spyOn(navigationModule, 'navigate')
      .mockImplementation(() => {})

    window.FB = {
      init: vi.fn(),
      login: vi.fn((callback) => {
        callback({
          status: 'connected',
          authResponse: {
            accessToken: mockAccessToken,
            expiresIn: 3600,
            signedRequest: 'signed-req',
            userID: 'fb-user-123',
          },
        })
      }),
    }

    render(<SocialLoginButtons />)

    const fbButton = screen.getByRole('button', { name: /facebook/i })
    fireEvent.click(fbButton)

    expect(window.FB.login).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ scope: 'public_profile,email', return_scopes: true })
    )

    await waitFor(() => {
      expect(socialLoginSpy).toHaveBeenCalledWith({
        provider: 'FACEBOOK',
        token: mockAccessToken,
      })
    })

    await waitFor(() => {
      expect(navigateSpy).toHaveBeenCalledWith('/marketplace')
    })
  })

  it('handles Facebook user cancellation gracefully', async () => {
    const onErrorMock = vi.fn()

    window.FB = {
      init: vi.fn(),
      login: vi.fn((callback) => {
        callback({
          status: 'unknown',
          authResponse: null,
        })
      }),
    }

    render(<SocialLoginButtons onError={onErrorMock} />)

    const fbButton = screen.getByRole('button', { name: /facebook/i })
    fireEvent.click(fbButton)

    await waitFor(() => {
      expect(screen.getByText(/Đã hủy đăng nhập Facebook/i)).toBeInTheDocument()
    })
    expect(onErrorMock).toHaveBeenCalledWith('Đã hủy đăng nhập Facebook.')
  })

  it('triggers Google popup with prompt=select_account and logs in on access_token', async () => {
    const mockAccessToken = 'ya29.mock-google-access-token-12345'
    const mockTokenResponse = {
      accessToken:
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJnb29nbGUtMTIzIiwiZW1haWwiOiJnb29nbGV1c2VyQGdtYWlsLmNvbSIsInJvbGUiOiJCVVlFUiIsIm5hbWUiOiJHb29nbGUgVXNlciJ9.signature',
      refreshToken: 'mock-refresh-token',
      expiresIn: 1800,
    }

    const socialLoginSpy = vi
      .spyOn(authApiModule.authApi, 'socialLogin')
      .mockResolvedValue(mockTokenResponse)

    const navigateSpy = vi
      .spyOn(navigationModule, 'navigate')
      .mockImplementation(() => {})

    const requestAccessTokenMock = vi.fn()
    window.google = {
      accounts: {
        oauth2: {
          initTokenClient: vi.fn(({ callback }) => {
            return {
              requestAccessToken: requestAccessTokenMock.mockImplementation(() => {
                callback({ access_token: mockAccessToken })
              }),
            }
          }),
        },
      },
    }

    render(<SocialLoginButtons />)

    const googleButton = screen.getByRole('button', { name: /google/i })
    fireEvent.click(googleButton)

    expect(requestAccessTokenMock).toHaveBeenCalledWith({ prompt: 'select_account' })

    await waitFor(() => {
      expect(socialLoginSpy).toHaveBeenCalledWith({
        provider: 'GOOGLE',
        token: mockAccessToken,
      })
    })

    await waitFor(() => {
      expect(navigateSpy).toHaveBeenCalledWith('/marketplace')
    })
  })

  it('handles Google popup cancellation without automatically logging in', async () => {
    const onErrorMock = vi.fn()
    const socialLoginSpy = vi.spyOn(authApiModule.authApi, 'socialLogin')

    const requestAccessTokenMock = vi.fn()
    window.google = {
      accounts: {
        oauth2: {
          initTokenClient: vi.fn(({ callback }) => {
            return {
              requestAccessToken: requestAccessTokenMock.mockImplementation(() => {
                callback({ error: 'access_denied' })
              }),
            }
          }),
        },
      },
    }

    render(<SocialLoginButtons onError={onErrorMock} />)

    const googleButton = screen.getByRole('button', { name: /google/i })
    fireEvent.click(googleButton)

    expect(requestAccessTokenMock).toHaveBeenCalledWith({ prompt: 'select_account' })
    expect(socialLoginSpy).not.toHaveBeenCalled()
  })
})
