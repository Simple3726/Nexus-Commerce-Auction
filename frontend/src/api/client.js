/**
 * Lightweight HTTP client for frontend API requests.
 * Standardized response and error format aligning with Project Nexus CODING_RULES.
 */

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1'

/**
 * Helper to get cookie value by name
 */
function getCookie(name) {
  const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'))
  return match ? decodeURIComponent(match[2]) : null
}

export async function request(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`

  // If token is stored in non-HttpOnly cookie, we can attach Bearer header as fallback.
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
