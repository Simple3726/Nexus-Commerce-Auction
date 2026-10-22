import { request, getCookie } from './client'

/**
 * Store authentication tokens in cookies matching backend TokenResponse DTO.
 * DTO: TokenResponse(String accessToken, String refreshToken, long expiresIn)
 *
 * @param {Object} tokenData - Token response object ({ accessToken, refreshToken, expiresIn })
 * @param {Object} [options] - Cookie options
 * @param {boolean} [options.remember=true] - Whether to persist cookies with max-age or keep as session cookies
 */
export function setAuthCookies(tokenData, { remember = true } = {}) {
  if (!tokenData) return

  const accessToken = tokenData.accessToken || tokenData.access_token
  const refreshToken = tokenData.refreshToken || tokenData.refresh_token
  const expiresIn = Number(tokenData.expiresIn || tokenData.expires_in) || 3600

  const isSecure = typeof window !== 'undefined' && window.location.protocol === 'https:'
  const secureAttr = isSecure ? '; Secure' : ''

  if (accessToken) {
    const accessMaxAge = remember ? `; max-age=${expiresIn}` : ''
    document.cookie = `access_token=${accessToken}; path=/; SameSite=Lax${accessMaxAge}${secureAttr}`
  }

  if (refreshToken) {
    // Refresh token stays valid longer (default 7 days = 604800s when remember is enabled)
    const refreshMaxAge = remember ? `; max-age=${7 * 86400}` : ''
    document.cookie = `refresh_token=${refreshToken}; path=/; SameSite=Lax${refreshMaxAge}${secureAttr}`
  }
}

/**
 * Remove authentication cookies from browser.
 */
export function clearAuthCookies() {
  const isSecure = typeof window !== 'undefined' && window.location.protocol === 'https:'
  const secureAttr = isSecure ? '; Secure' : ''
  document.cookie = `access_token=; path=/; max-age=0; SameSite=Lax${secureAttr}`
  document.cookie = `refresh_token=; path=/; max-age=0; SameSite=Lax${secureAttr}`
}

/**
 * Authentication API module (user-service).
 * Endpoints follow /api/v1/auth standards.
 */
export const authApi = {
  /**
   * Log in user with credentials.
   * Backend expects: { identifier, password }
   * @param {Object} params - { identifier, password } (identifier: email or phone number)
   * @returns {Promise<{ accessToken: string, refreshToken: string, expiresIn: number }>}
   */
  login({ identifier, password }) {
    return request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier,
        password,
      }),
    })
  },

  /**
   * Log in via third-party OAuth2 provider (Google).
   * Backend expects: { provider: 'GOOGLE', token: '<idToken>' }
   * @param {Object} params - { provider, token, idToken }
   * @returns {Promise<{ accessToken: string, refreshToken: string, expiresIn: number }>}
   */
  socialLogin({ provider = 'GOOGLE', token, idToken }) {
    return request('/auth/social-login', {
      method: 'POST',
      body: JSON.stringify({
        provider: (provider || 'GOOGLE').toUpperCase(),
        token: token || idToken,
      }),
    })
  },

  /**
   * Register a new user account.
   * Backend expects: { fullName, email, phone, password, sellerType }
   * @param {Object} payload
   */
  register(payload) {
    return request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
  },

  /**
   * Refresh expired access token.
   * Backend expects header: 'X-Refresh-Token: <token>'
   * @param {string} [refreshToken]
   */
  refreshToken(refreshToken) {
    const token = refreshToken || (typeof document !== 'undefined' ? getCookie('refresh_token') : null)
    return request('/auth/refresh', {
      method: 'POST',
      headers: token ? { 'X-Refresh-Token': token } : {},
    })
  },

  /**
   * Log out the current user session.
   * Backend expects header: 'X-Refresh-Token: <token>'
   * @param {string} [refreshToken]
   */
  logout(refreshToken) {
    const token = refreshToken || (typeof document !== 'undefined' ? getCookie('refresh_token') : null)
    return request('/auth/logout', {
      method: 'POST',
      headers: token ? { 'X-Refresh-Token': token } : {},
    }).finally(() => {
      clearAuthCookies()
    })
  },

  /**
   * Request password recovery instructions for email.
   * @param {Object} payload - { email }
   */
  forgotPassword({ email }) {
    return request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },

  /**
   * Reset user password with 6-digit OTP code from recovery email.
   * Backend expects: { email, code, newPassword }
   * @param {Object} payload - { email, code, newPassword }
   */
  resetPassword({ email, code, newPassword }) {
    return request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, code, newPassword }),
    })
  },

  /**
   * Resend 6-digit verification code to email (delegates to /auth/forgot-password).
   * @param {Object} payload - { email }
   */
  resendVerificationCode({ email }) {
    return this.forgotPassword({ email })
  },

  // /**
  //  * Authenticate via OAuth2 Identity Provider (Google, etc.)
  //  * Backend endpoint: POST /api/v1/auth/social-login
  //  * @param {Object} payload - { provider: 'GOOGLE', token: string }
  //  */
  // socialLogin({ provider = 'GOOGLE', token }) {
  //   return request('/auth/social-login', {
  //     method: 'POST',
  //     body: JSON.stringify({ provider, token }),
  //   })
  // },
}


export default authApi
