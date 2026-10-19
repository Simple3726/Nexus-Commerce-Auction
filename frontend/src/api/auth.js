import { request } from './client'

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
  login({ identifier, password }) {//identifier: email or phone number
    return request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        identifier,
        password,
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
   * @param {string} refreshToken
   */
  refreshToken(refreshToken) {
    return request('/auth/refresh', {
      method: 'POST',
      headers: {
        'X-Refresh-Token': refreshToken,
      },
    })
  },

  /**
   * Log out the current user session.
   * Backend expects header: 'X-Refresh-Token: <token>'
   * @param {string} [refreshToken]
   */
  logout(refreshToken) {
    return request('/auth/logout', {
      method: 'POST',
      headers: refreshToken ? { 'X-Refresh-Token': refreshToken } : {},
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
   * Reset user password with token from recovery email.
   * @param {Object} payload - { token, newPassword }
   */
  resetPassword({ token, newPassword }) {
    return request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
    })
  },

  /**
   * Verify email address with 6-digit verification code.
   * @param {Object} payload - { email, code }
   */
  verifyEmail({ email, code }) {
    return request('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    })
  },

  /**
   * Resend 6-digit verification code to email.
   * @param {Object} payload - { email }
   */
  resendVerificationCode({ email }) {
    return request('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },

  /**
   * Get current authenticated user profile.
   */
  getCurrentUser() {
    return request('/auth/me', {
      method: 'GET',
    })
  },

  /**
   * Authenticate via OAuth2 Identity Provider (Google, etc.)
   * Backend endpoint: POST /api/v1/auth/social-login
   * @param {Object} payload - { provider: 'GOOGLE', token: string }
   */
  socialLogin({ provider = 'GOOGLE', token }) {
    return request('/auth/social-login', {
      method: 'POST',
      body: JSON.stringify({ provider, token }),
    })
  },
}


export default authApi
