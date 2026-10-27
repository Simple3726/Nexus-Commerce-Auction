/**
 * Lightweight HTTP client for frontend API requests.
 * Standardized response and error format aligning with Project Nexus CODING_RULES.
 */

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1'

/**
 * Helper to get cookie value by name
 */
export function getCookie(name) {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'))
  return match ? decodeURIComponent(match[2]) : null
}

/**
 * Shared promise to prevent concurrent duplicate refresh requests
 */
let refreshPromise = null

/**
 * Call backend to refresh access token using refresh_token cookie
 */
async function performTokenRefresh() {
  const refreshToken = getCookie('refresh_token')
  if (!refreshToken) {
    throw new Error('No refresh token available')
  }

  const response = await fetch(`${BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Refresh-Token': refreshToken,
    },
    credentials: 'include',
  })

  const json = await response.json().catch(() => null)
  if (!response.ok || !json) {
    throw new Error(json?.error?.message || 'Token refresh failed')
  }

  const tokenData = json.data !== undefined ? json.data : json
  const accessToken = tokenData.accessToken || tokenData.access_token
  const newRefreshToken = tokenData.refreshToken || tokenData.refresh_token
  const expiresIn = Number(tokenData.expiresIn || tokenData.expires_in) || 3600

  const isSecure = typeof window !== 'undefined' && window.location.protocol === 'https:'
  const secureAttr = isSecure ? '; Secure' : ''

  if (accessToken) {
    document.cookie = `access_token=${accessToken}; path=/; SameSite=Lax; max-age=${expiresIn}${secureAttr}`
  }
  if (newRefreshToken) {
    document.cookie = `refresh_token=${newRefreshToken}; path=/; SameSite=Lax; max-age=${7 * 86400}${secureAttr}`
  }

  return accessToken
}

function isAuthBypassEndpoint(endpoint) {
  return (
    endpoint.includes('/auth/login') ||
    endpoint.includes('/auth/register') ||
    endpoint.includes('/auth/refresh') ||
    endpoint.includes('/auth/logout') ||
    endpoint.includes('/auth/forgot-password') ||
    endpoint.includes('/auth/reset-password')
  )
}

export async function request(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`

  // If token is stored in non-HttpOnly cookie, attach Bearer header as fallback.
  // When backend uses HttpOnly cookie, credentials: 'include' automatically sends it.
  const token = getCookie('access_token')

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  }

  try {
    const response = await fetch(url, {
      credentials: 'include', // Automatically send and receive cookies with requests
      ...options,
      headers,
    })

    // Handle 401 Unauthorized with Auto-Refresh Interceptor
    if (response.status === 401 && !options._retry && !isAuthBypassEndpoint(endpoint)) {
      try {
        if (!refreshPromise) {
          refreshPromise = performTokenRefresh().finally(() => {
            refreshPromise = null
          })
        }
        const newAccessToken = await refreshPromise

        const retryHeaders = {
          ...headers,
          ...(newAccessToken ? { Authorization: `Bearer ${newAccessToken}` } : {}),
        }

        return request(endpoint, {
          ...options,
          headers: retryHeaders,
          _retry: true,
        })
      } catch {
        // Clear invalid cookies
        const isSecure = typeof window !== 'undefined' && window.location.protocol === 'https:'
        const secureAttr = isSecure ? '; Secure' : ''
        document.cookie = `access_token=; path=/; max-age=0; SameSite=Lax${secureAttr}`
        document.cookie = `refresh_token=; path=/; max-age=0; SameSite=Lax${secureAttr}`

        if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
          if (window.nexusNavigate) {
            window.nexusNavigate('/login')
          } else {
            window.location.assign('/login')
          }
        }

        return Promise.reject({
          status: 401,
          code: 'UNAUTHORIZED',
          message: 'Your session has expired. Please sign in again.',
        })
      }
    }

    const data = await response.json().catch(() => null)

    if (!response.ok) {
      const errorObj = {
        status: response.status,
        code: data?.error?.code || 'HTTP_ERROR',
        message: data?.error?.message || data?.message || 'An error occurred, please try again.',
      }
      return Promise.reject(errorObj)
    }

    // Backend format: { success: true, data: ..., message: ... }
    return data?.data !== undefined ? data.data : data
  } catch (error) {
    if (error.code && error.status) {
      throw error
    }
    throw {
      status: 0,
      code: 'NETWORK_ERROR',
      message: error.message || 'Unable to connect to the server.',
    }
  }
}
