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
   * Get current authenticated user profile.
   */
  getCurrentUser() {
    return request('/auth/me', {
      method: 'GET',
    })
  },
}

export default authApi
