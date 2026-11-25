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
 * Helper to get active access token (sessionStorage takes precedence for multi-tab isolation)
 */
export function getAccessToken() {
  if (typeof window !== 'undefined') {
    let token = null
    if (window.sessionStorage) {
      token = sessionStorage.getItem('nexus_access_token')
    }
    if (!token) {
      const cookieToken = getCookie('access_token')
      if (cookieToken) {
        token = cookieToken
        try {
          sessionStorage?.setItem('nexus_access_token', cookieToken)
        } catch {
          // ignore
        }
      }
    }
    if (!token && window.localStorage) {
      token = localStorage.getItem('nexus_access_token')
    }

    // Tự động dọn sạch token rác cũ bị nhúng base64 ảnh đại diện > 4KB gây lỗi HTTP 400 / 431
    if (token && token.length > 4096) {
      console.warn('[client] Detected oversized token (>4KB) with embedded base64. Auto-clearing legacy token.')
      try {
        sessionStorage?.removeItem('nexus_access_token')
        localStorage?.removeItem('nexus_access_token')
        document.cookie = 'access_token=; path=/; max-age=0'
      } catch {
        // ignore
      }
      return null
    }

    return token
  }
  return getCookie('access_token')
}

/**
 * Helper to get active refresh token (sessionStorage takes precedence for multi-tab isolation)
 */
export function getRefreshToken() {
  if (typeof window !== 'undefined') {
    if (window.sessionStorage) {
      const sessionToken = sessionStorage.getItem('nexus_refresh_token')
      if (sessionToken) return sessionToken
    }
    const cookieToken = getCookie('refresh_token')
    if (cookieToken) {
      try {
        sessionStorage?.setItem('nexus_refresh_token', cookieToken)
      } catch {
        // ignore
      }
      return cookieToken
    }
    if (window.localStorage) {
      const localToken = localStorage.getItem('nexus_refresh_token')
      if (localToken) return localToken
    }
    return null
  }
  return getCookie('refresh_token')
}

/**
 * Shared promise to prevent concurrent duplicate refresh requests
 */
let refreshPromise = null

/**
 * Call backend to refresh access token using refresh token (session-first then cookie)
 */
async function performTokenRefresh() {
  const refreshToken = getRefreshToken()
  if (!refreshToken) {
    throw new Error('No refresh token available')
  }

  const response = await fetch(`${BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Refresh-Token': refreshToken,
    },
    credentials: 'omit',
  })

  const json = await response.json().catch(() => null)
  if (!response.ok || !json) {
    throw new Error(json?.error?.message || 'Token refresh failed')
  }

  const tokenData = json.data !== undefined ? json.data : json
  const accessToken = tokenData.accessToken || tokenData.access_token
  const newRefreshToken = tokenData.refreshToken || tokenData.refresh_token
  const expiresIn = Number(tokenData.expiresIn || tokenData.expires_in) || 3600

  if (typeof window !== 'undefined') {
    if (window.sessionStorage) {
      if (accessToken) sessionStorage.setItem('nexus_access_token', accessToken)
      if (newRefreshToken) sessionStorage.setItem('nexus_refresh_token', newRefreshToken)
    }
    if (window.localStorage) {
      if (localStorage.getItem('nexus_access_token') && accessToken) {
        localStorage.setItem('nexus_access_token', accessToken)
      }
      if (localStorage.getItem('nexus_refresh_token') && newRefreshToken) {
        localStorage.setItem('nexus_refresh_token', newRefreshToken)
      }
    }

    try {
      if (accessToken) {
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
          let currentSess = {}
          try {
            currentSess = JSON.parse(sessionStorage.getItem('nexus_user') || '{}')
          } catch {
            currentSess = {}
          }
          const updatedUser = {
            ...currentSess,
            id: payload.userId || payload.user_id || payload.sub || payload.id || currentSess.id,
            email: payload.email || payload.sub || currentSess.email,
            role: (payload.role || currentSess.role || 'BUYER').toUpperCase().trim(),
            name: payload.name || payload.fullName || currentSess.name || 'User',
          }
          sessionStorage.setItem('nexus_user', JSON.stringify(updatedUser))
          if (window.localStorage && localStorage.getItem('nexus_user')) {
            localStorage.setItem('nexus_user', JSON.stringify(updatedUser))
          }
          window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: updatedUser }))
        }
      }
    } catch {
      // ignore
    }
  }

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
  if (endpoint.includes('/auth/')) return true;
  return (
    endpoint.includes('/auth/login') ||
    endpoint.includes('/auth/register') ||
    endpoint.includes('/auth/refresh') ||
    endpoint.includes('/auth/logout') ||
    endpoint.includes('/auth/forgot-password') ||
    endpoint.includes('/auth/reset-password')
  )
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const GET_CACHE_TTL_MS = 15000
const inFlightGetRequests = new Map()
const inFlightMutationRequests = new Map()
const getResponseCache = new Map()

export function clearApiCache() {
  getResponseCache.clear()
  inFlightMutationRequests.clear()
}

function isRuntimeCacheEnabled() {
  return typeof window !== 'undefined' && import.meta.env?.MODE !== 'test'
}

function resolveActiveUserId(token) {
  if (typeof window === 'undefined') return null
  if (token) {
    try {
      const parts = token.split('.')
      if (parts.length >= 2) {
        let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
        while (base64.length % 4 !== 0) base64 += '='
        const payload = JSON.parse(window.atob(base64))
        const sub = payload.userId || payload.user_id || payload.sub || payload.id
        if (sub && UUID_PATTERN.test(String(sub))) return String(sub)
      }
    } catch {
      // ignore
    }
  }
  try {
    const rawUser =
      window.sessionStorage?.getItem('nexus_user') ||
      window.localStorage?.getItem('nexus_user')
    if (!rawUser) return null
    const parsed = JSON.parse(rawUser)
    const candidateId = parsed?.id || parsed?.userId || parsed?.user_id
    if (candidateId && UUID_PATTERN.test(String(candidateId))) {
      return String(candidateId)
    }
  } catch {
    // ignore
  }
  return null
}

export async function request(endpoint, options = {}) {
  // Normalize endpoint: avoid double prefixing BASE_URL
  let url = endpoint.startsWith('http')
    ? endpoint
    : endpoint.startsWith(BASE_URL)
      ? endpoint
      : `${BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`

  const { params, headers: customHeaders, skipAuthRedirect, noCache, ...fetchOptions } = options
  const method = String(fetchOptions.method || 'GET').toUpperCase()

  // Append query parameters if provided
  if (params && typeof params === 'object') {
    const searchParams = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.append(key, String(value))
      }
    })
    const queryString = searchParams.toString()
    if (queryString) {
      url += (url.includes('?') ? '&' : '?') + queryString
    }
  }

  // Attach Bearer token from tab session (or cookie fallback)
  const isAuthBypass = isAuthBypassEndpoint(endpoint)
  const token = isAuthBypass ? null : getAccessToken()
  const activeUserId = isAuthBypass ? null : resolveActiveUserId(token)

  const isReadOnlyCheckoutPost =
    method === 'POST' &&
    (endpoint.includes('/shipping-options') || endpoint.includes('/checkout/initialize'))

  if (method !== 'GET' && method !== 'HEAD' && !isReadOnlyCheckoutPost) {
    getResponseCache.clear()
  }

  const cacheKey = `${activeUserId || 'anon'}:${url}`
  const canUseGetCache = method === 'GET' && !noCache && !options._retry && !isAuthBypass && isRuntimeCacheEnabled()

  if (canUseGetCache) {
    const cached = getResponseCache.get(cacheKey)
    if (cached && Date.now() - cached.timestamp < GET_CACHE_TTL_MS) {
      return cached.data
    }
    if (inFlightGetRequests.has(cacheKey)) {
      return inFlightGetRequests.get(cacheKey)
    }
  }

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(activeUserId ? { 'X-User-Id': activeUserId } : {}),
    ...customHeaders,
  }

  const runFetch = async () => {
    try {
    const response = await fetch(url, {
      credentials: options.credentials || 'omit', // Default to 'omit' to prevent sending bloated localhost cookies that cause HTTP 431
      ...fetchOptions,
      headers,
    })

    // Handle 401 Unauthorized with Auto-Refresh Interceptor (only when a refresh token exists)
    const refreshToken = getRefreshToken()
    if (response.status === 401 && !options._retry && !isAuthBypassEndpoint(endpoint) && refreshToken) {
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
        // Clear invalid cookies and storage tokens completely
        const isSecure = typeof window !== 'undefined' && window.location.protocol === 'https:'
        const secureAttr = isSecure ? '; Secure' : ''
        if (typeof document !== 'undefined') {
          document.cookie = `access_token=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax${secureAttr}`
          document.cookie = `refresh_token=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax${secureAttr}`
        }

        if (typeof window !== 'undefined') {
          if (window.sessionStorage) {
            sessionStorage.removeItem('nexus_access_token')
            sessionStorage.removeItem('nexus_refresh_token')
            sessionStorage.removeItem('nexus_user')
            sessionStorage.removeItem('nexus_user_profile')
          }
          if (window.localStorage) {
            localStorage.removeItem('nexus_access_token')
            localStorage.removeItem('nexus_refresh_token')
            localStorage.removeItem('nexus_user')
            localStorage.removeItem('nexus_user_profile')
          }
          clearApiCache()
          window.dispatchEvent(new Event('nexus_auth_changed'))
        }

        // Only redirect to /login if NOT on a public page (guests browsing products, auctions, cart are never kicked to /login)
        const currentPath = typeof window !== 'undefined' ? window.location.pathname : ''
        const isPublicPath =
          currentPath === '/' ||
          currentPath === '/home' ||
          currentPath === '/products' ||
          currentPath === '/marketplace' ||
          currentPath === '/cart' ||
          currentPath.startsWith('/products/') ||
          currentPath.startsWith('/auctions') ||
          currentPath.startsWith('/store') ||
          currentPath === '/login' ||
          currentPath === '/signup' ||
          currentPath === '/register'

        if (!skipAuthRedirect && typeof window !== 'undefined' && !isPublicPath) {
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
    const result = data?.data !== undefined ? data.data : data
    if (canUseGetCache) {
      getResponseCache.set(cacheKey, { data: result, timestamp: Date.now() })
    }
    return result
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

  if (canUseGetCache) {
    const promise = runFetch().finally(() => {
      inFlightGetRequests.delete(cacheKey)
    })
    inFlightGetRequests.set(cacheKey, promise)
    return promise
  }

  const isMutatingMethod =
    method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE'
  const canDedupeMutation =
    isMutatingMethod &&
    !isReadOnlyCheckoutPost &&
    !options._retry &&
    !options.allowConcurrent &&
    !isFormData

  if (canDedupeMutation) {
    const bodySignature = typeof options.body === 'string' ? options.body : ''
    const idempotencyKey =
      customHeaders?.['Idempotency-Key'] ||
      customHeaders?.['X-Idempotency-Key'] ||
      options.dedupeKey ||
      ''
    const mutationKey = `${activeUserId || 'anon'}:${method}:${url}:${idempotencyKey || bodySignature}`
    if (inFlightMutationRequests.has(mutationKey)) {
      return inFlightMutationRequests.get(mutationKey)
    }
    const mutationPromise = runFetch().finally(() => {
      inFlightMutationRequests.delete(mutationKey)
    })
    inFlightMutationRequests.set(mutationKey, mutationPromise)
    return mutationPromise
  }

  return runFetch()
}
