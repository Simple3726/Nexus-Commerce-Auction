import { request, getRefreshToken, clearApiCache } from './client'

/**
 * Store authentication tokens in cookies and sessionStorage matching backend TokenResponse DTO.
 * DTO: TokenResponse(String accessToken, String refreshToken, long expiresIn)
 *
 * @param {Object} tokenData - Token response object ({ accessToken, refreshToken, expiresIn })
 * @param {Object} [options] - Cookie options
 * @param {boolean} [options.remember=true] - Whether to persist cookies with max-age or keep as session cookies
 */
export function setAuthCookies(tokenData, { remember = true } = {}) {
  if (!tokenData) return
  clearApiCache()

  const accessToken = tokenData.accessToken || tokenData.access_token
  const refreshToken = tokenData.refreshToken || tokenData.refresh_token
  const expiresIn = Number(tokenData.expiresIn || tokenData.expires_in) || 3600

  // Always store active tokens in sessionStorage to isolate sessions per browser tab
  if (typeof window !== 'undefined') {
    if (window.sessionStorage) {
      if (accessToken) sessionStorage.setItem('nexus_access_token', accessToken)
      if (refreshToken) sessionStorage.setItem('nexus_refresh_token', refreshToken)
    }
    if (remember && window.localStorage) {
      if (accessToken) localStorage.setItem('nexus_access_token', accessToken)
      if (refreshToken) localStorage.setItem('nexus_refresh_token', refreshToken)
    }

    try {
      let userObj = tokenData.user || null
      if (!userObj && accessToken) {
        const parts = accessToken.split('.')
        if (parts.length >= 2) {
          let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
          while (base64.length % 4 !== 0) base64 += '='
          const decodedStr = decodeURIComponent(
            window.atob(base64)
              .split('')
              .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
              .join('')
          )
          const payload = JSON.parse(decodedStr)
          const jwtEmail = payload.email || ''
          const rawJwtName = payload.fullName || payload.name || payload.alias || ''
          const resolvedJwtName =
            rawJwtName && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(rawJwtName).trim())
              ? String(rawJwtName).trim()
              : (jwtEmail ? String(jwtEmail).split('@')[0] : 'Thành viên')
          userObj = {
            id: payload.userId || payload.user_id || payload.sub || payload.id || null,
            email: jwtEmail,
            role: (payload.role || 'BUYER').toUpperCase().trim(),
            name: resolvedJwtName,
            fullName: payload.fullName || payload.name || resolvedJwtName,
            alias: payload.alias || resolvedJwtName,
          }
        }
      }
      if (userObj) {
        sessionStorage.setItem('nexus_user', JSON.stringify(userObj))
        if (window.localStorage) {
          window.localStorage.setItem('nexus_user', JSON.stringify(userObj))
        }
      }
    } catch {
      // ignore
    }
  }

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
 * Remove authentication session for the current tab.
 * Clears sessionStorage and resets cookies without forcing other active tabs to lose their session.
 */
export function clearAuthCookies() {
  clearApiCache()
  let currentTabUserId = null
  if (typeof window !== 'undefined') {
    try {
      const sess = window.sessionStorage?.getItem('nexus_user')
      if (sess) {
        currentTabUserId = JSON.parse(sess)?.id
      }
    } catch {
      // ignore
    }

    if (window.sessionStorage) {
      sessionStorage.removeItem('nexus_access_token')
      sessionStorage.removeItem('nexus_refresh_token')
      sessionStorage.removeItem('nexus_user')
      sessionStorage.removeItem('nexus_user_profile')
      sessionStorage.removeItem('nexus_workspace_mode')
    }

    if (window.localStorage) {
      const clearLocalAuthKeys = () => {
        window.localStorage.removeItem('nexus_user')
        window.localStorage.removeItem('nexus_workspace_mode')
        window.localStorage.removeItem('nexus_user_profile')
        window.localStorage.removeItem('nexus_access_token')
        window.localStorage.removeItem('nexus_refresh_token')
      }
      try {
        const local = window.localStorage.getItem('nexus_user')
        if (!local) {
          clearLocalAuthKeys()
        } else {
          const parsed = JSON.parse(local)
          if (
            !parsed.id ||
            parsed.id === 'usr-default' ||
            !currentTabUserId ||
            currentTabUserId === 'usr-default' ||
            parsed.id === currentTabUserId
          ) {
            clearLocalAuthKeys()
          }
        }
      } catch {
        clearLocalAuthKeys()
      }
    }
  }

  const isSecure = typeof window !== 'undefined' && window.location.protocol === 'https:'
  const secureAttr = isSecure ? '; Secure' : ''
  if (typeof document !== 'undefined') {
    document.cookie = `access_token=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax${secureAttr}`
    document.cookie = `refresh_token=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax${secureAttr}`
  }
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
  async login({ identifier, password }) {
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
   * Register a new user account (Step 1: sends OTP to email, caches pending in Redis).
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
   * Verify 6-digit registration OTP code (Step 2: persists user into database).
   * Backend expects: { email, otpCode }
   * @param {Object} payload - { email, otpCode }
   */
  verifyRegistration({ email, otpCode }) {
    return request('/auth/register/verify', {
      method: 'POST',
      body: JSON.stringify({ email, otpCode }),
    })
  },

  /**
   * Resend 6-digit registration OTP verification code (60s cooldown limit).
   * Backend expects: { email }
   */
  resendRegistrationOtp({ email }) {
    return request('/auth/register/resend-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    })
  },

  /**
   * Refresh expired access token.
   * Backend expects header: 'X-Refresh-Token: <token>'
   * @param {string} [refreshToken]
   */
  refreshToken(refreshToken) {
    const token = refreshToken || getRefreshToken()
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
    const token = refreshToken || getRefreshToken()
    return request('/auth/logout', {
      method: 'POST',
      headers: token ? { 'X-Refresh-Token': token } : {},
    }).finally(() => {
      clearAuthCookies()
      if (typeof window !== 'undefined') {
        const authKeys = [
          'nexus_user',
          'nexus_user_profile',
          'nexus_access_token',
          'nexus_refresh_token',
          'nexus_workspace_mode',
        ]
        try {
          authKeys.forEach((key) => {
            window.sessionStorage?.removeItem(key)
            window.localStorage?.removeItem(key)
          })
          window.dispatchEvent(new CustomEvent('nexus_cart_updated', { detail: [] }))
        } catch {
          // ignore
        }
      }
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
}

/**
 * Refresh current user session token and synchronize user claims / role from the database.
 * Dispatches 'nexus_auth_changed' and 'nexus_user_updated' events so components re-evaluate permissions.
 *
 * @returns {Promise<boolean>} True if refresh succeeded and active session was updated.
 */
export async function refreshUserSession() {
  try {
    const refreshToken = getRefreshToken()
    if (!refreshToken) {
      return false
    }

    const tokenRes = await authApi.refreshToken(refreshToken)
    const tokenData = tokenRes?.data !== undefined ? tokenRes.data : tokenRes
    if (tokenData && (tokenData.accessToken || tokenData.access_token)) {
      setAuthCookies(tokenData)
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('nexus_auth_changed', { detail: null }))
        window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: null }))
      }
      return true
    }
    return false
  } catch (err) {
    console.warn('[auth] refreshUserSession failed:', err)
    return false
  }
}

export default authApi
