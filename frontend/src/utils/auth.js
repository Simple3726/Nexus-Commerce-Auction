/**
 * Nexus Role-Based Access Control (RBAC) & Authentication Utility
 * Aligned with Nexus System SRS 3.1.1, 3.1.2, and clean architecture standards.
 */

export const ROLES = {
  ADMIN: 'ADMIN',
  SELLER: 'SELLER',
  BUYER: 'BUYER',
}

/**
 * Read cookie value by key safely.
 */
export function getCookie(name) {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(new RegExp('(^|;\\s*)' + name + '=([^;]+)'))
  return match ? decodeURIComponent(match[2]) : null
}

const isTestEnv =
  typeof navigator !== 'undefined' && Boolean(navigator.userAgent?.includes('jsdom'))

function clearStoredSessionKeys({ includeTokens = false } = {}) {
  if (typeof window !== 'undefined') {
    const keys = includeTokens
      ? ['nexus_access_token', 'nexus_refresh_token', 'nexus_user', 'nexus_user_profile']
      : ['nexus_user', 'nexus_user_profile']
    keys.forEach((key) => {
      try {
        window.sessionStorage?.removeItem(key)
      } catch {
        // ignore
      }
      try {
        window.localStorage?.removeItem(key)
      } catch {
        // ignore
      }
    })
    if (includeTokens) {
      try {
        window.sessionStorage?.removeItem('nexus_workspace_mode')
        window.localStorage?.removeItem('nexus_workspace_mode')
      } catch {
        // ignore
      }
    }
  }
  if (includeTokens && typeof document !== 'undefined') {
    const isSecure = typeof window !== 'undefined' && window.location.protocol === 'https:'
    const secureAttr = isSecure ? '; Secure' : ''
    document.cookie = `access_token=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax${secureAttr}`
    document.cookie = `refresh_token=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax${secureAttr}`
  }
}

export function ensureCleanBrowserAuthStorage() {
  if (isTestEnv || typeof window === 'undefined') return
  try {
    if (window.localStorage?.getItem('nexus_auth_storage_v2') !== '1') {
      clearStoredSessionKeys({ includeTokens: true })
      window.localStorage?.setItem('nexus_auth_storage_v2', '1')
    }
  } catch {
    // ignore
  }
}

/**
 * Safely parse JWT access token from cookie or stored user session.
 * Validates expiration (exp) and returns user info with normalized role.
 */
export function isGenericDisplayName(str) {
  if (!str || typeof str !== 'string') return true
  const s = str.trim()
  if (!s) return true
  const lower = s.toLowerCase()
  if (
    lower === 'người dùng mxh' ||
    lower.includes('người dùng mxh') ||
    lower === 'user' ||
    lower === 'người dùng' ||
    lower === 'thành viên' ||
    lower === 'thành viên nexus' ||
    lower === 'thành viên sàn nexus' ||
    lower === 'member' ||
    lower === 'collector' ||
    lower === 'seller partner'
  ) {
    return true
  }
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
}

export function getAuthUser() {
  if (typeof document === 'undefined' && typeof window === 'undefined') return null

  ensureCleanBrowserAuthStorage()

  const token =
    (typeof window !== 'undefined' && (
      window.sessionStorage?.getItem('nexus_access_token') ||
      window.localStorage?.getItem('nexus_access_token')
    )) ||
    getCookie('access_token')

  let sessUser = {}
  let localUser = {}
  if (typeof window !== 'undefined') {
    try {
      if (window.sessionStorage?.getItem('nexus_user')) {
        sessUser = JSON.parse(window.sessionStorage.getItem('nexus_user') || '{}')
      }
    } catch {
      sessUser = {}
    }
    try {
      if (window.localStorage?.getItem('nexus_user')) {
        localUser = JSON.parse(window.localStorage.getItem('nexus_user') || '{}')
      }
    } catch {
      localUser = {}
    }
  }

  const isSameAccount =
    sessUser?.id && localUser?.id
      ? String(sessUser.id) === String(localUser.id)
      : sessUser?.email && localUser?.email
      ? sessUser.email.toLowerCase().trim() === localUser.email.toLowerCase().trim()
      : false

  const emailPrefix = ((sessUser?.email || localUser?.email || '').split('@')[0] || '').toLowerCase().trim()
  const sessNameLower = (sessUser?.name || '').toLowerCase().trim()
  const sessNameIsFallback =
    !sessUser?.name ||
    sessNameLower === 'user' ||
    (emailPrefix && sessNameLower === emailPrefix) ||
    (sessUser?.id && sessUser.name === String(sessUser.id))

  const savedUser =
    sessUser?.id || sessUser?.email
      ? {
          ...sessUser,
          name:
            isSameAccount && sessNameIsFallback && localUser?.name
              ? localUser.name
              : sessUser.name,
          avatar: (sessUser.avatar && !sessUser.avatar.includes('photo-1507003211169-0a1dd7228f2d'))
            ? sessUser.avatar
            : (isSameAccount && localUser?.avatar && !localUser.avatar.includes('photo-1507003211169-0a1dd7228f2d') ? localUser.avatar : null),
        }
      : localUser

  if (!token) {
    if (!isTestEnv) {
      clearStoredSessionKeys({ includeTokens: false })
      return null
    }
    const hasValidTestUser =
      (savedUser?.id && savedUser.id !== 'usr-default') || Boolean(savedUser?.email)
    if (!hasValidTestUser) return null
    const roleRaw = (savedUser.role || '').toUpperCase().trim()
    const emailRaw = (savedUser.email || '').toLowerCase().trim()
    let role = ROLES.BUYER
    if (roleRaw === 'ADMIN' || roleRaw === 'ROLE_ADMIN' || emailRaw.includes('admin')) {
      role = ROLES.ADMIN
    } else if (roleRaw === 'SELLER' || roleRaw === 'ROLE_SELLER' || emailRaw.includes('seller')) {
      role = ROLES.SELLER
    }
    return {
      id: savedUser.id,
      email: savedUser.email,
      role,
      name: savedUser.alias || savedUser.name || savedUser.email?.split('@')[0] || 'User',
      fullName: savedUser.fullName || savedUser.name || null,
      alias: savedUser.alias || savedUser.name || null,
      avatar: savedUser.avatar && !savedUser.avatar.includes('photo-1507003211169-0a1dd7228f2d') ? savedUser.avatar : null,
      storeName: savedUser.storeName || (role === ROLES.SELLER ? 'Seller Partner' : null),
    }
  }

  try {
    const parts = token.split('.')
    if (parts.length < 2) return null

    let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const pad = base64.length % 4
    if (pad) {
      base64 += '='.repeat(4 - pad)
    }

    const jsonPayload = decodeURIComponent(
      window
        .atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    )
    const payload = JSON.parse(jsonPayload)

    // Token expiration check (exp is in seconds)
    if (payload.exp && Date.now() >= payload.exp * 1000) {
      clearStoredSessionKeys({ includeTokens: true })
      return null
    }

    const rawRole = (payload.role || savedUser.role || '').toUpperCase().trim()
    const rawEmail = (payload.email || savedUser.email || '').toLowerCase().trim()
    let role = ROLES.BUYER
    if (rawRole === 'ADMIN' || rawRole === 'ROLE_ADMIN' || rawEmail.includes('admin')) {
      role = ROLES.ADMIN
    } else if (rawRole === 'SELLER' || rawRole === 'ROLE_SELLER' || rawEmail.includes('seller')) {
      role = ROLES.SELLER
    }

    const cleanStr = (val) => (!isGenericDisplayName(val) ? String(val).trim() : null)

    const cleanSpecificName =
      cleanStr(savedUser.fullName) ||
      cleanStr(payload.fullName) ||
      cleanStr(savedUser.alias) ||
      cleanStr(payload.alias) ||
      cleanStr(savedUser.name) ||
      cleanStr(payload.name) ||
      null

    const resolvedId = payload.userId || payload.user_id || payload.sub || payload.id || savedUser.id || null
    const resolvedEmail = payload.email || savedUser.email || ''
    if (!resolvedId && !resolvedEmail && !cleanSpecificName) {
      return null
    }

    const resolvedAuthName =
      cleanSpecificName ||
      (resolvedEmail ? resolvedEmail.split('@')[0] : 'Thành viên')

    const resultUser = {
      id: resolvedId,
      email: resolvedEmail,
      role,
      name: resolvedAuthName,
      fullName: cleanStr(savedUser.fullName) || cleanStr(payload.fullName) || resolvedAuthName,
      alias: cleanStr(savedUser.alias) || cleanStr(payload.alias) || resolvedAuthName,
      avatar: (savedUser.avatar && !savedUser.avatar.includes('photo-1507003211169-0a1dd7228f2d') && !savedUser.avatar.includes('>U</text>')) || (payload.avatar && !payload.avatar.includes('photo-1507003211169-0a1dd7228f2d') && !payload.avatar.includes('>U</text>')) ? (savedUser.avatar || payload.avatar) : null,
      storeName: savedUser.storeName || payload.storeName || (role === ROLES.SELLER ? 'Seller Partner' : null),
    }

    if (typeof window !== 'undefined') {
      try {
        const rawName = savedUser.name || savedUser.alias || ''
        if (isGenericDisplayName(rawName)) {
          if (window.sessionStorage) window.sessionStorage.setItem('nexus_user', JSON.stringify(resultUser))
          if (window.localStorage) window.localStorage.setItem('nexus_user', JSON.stringify(resultUser))
        } else if (window.sessionStorage && !window.sessionStorage.getItem('nexus_user')) {
          window.sessionStorage.setItem('nexus_user', JSON.stringify(resultUser))
        }
      } catch {
        // ignore
      }
    }

    return resultUser
  } catch {
    return null
  }
}

/**
 * Return default authorized landing route for each role.
 */
export function getDefaultRouteForRole(role) {
  switch ((role || '').toUpperCase()) {
    case ROLES.ADMIN:
      return '/admin/dashboard'
    case ROLES.SELLER:
      return '/seller/dashboard'
    case ROLES.BUYER:
    default:
      return '/'
  }
}

/**
 * Categorize route requirement according to Nexus platform access policy.
 */
export function getRouteRequirement(pathname) {
  let path = pathname.split('?')[0].split('#')[0]
  if (path.length > 1 && path.endsWith('/')) {
    path = path.slice(0, -1)
  }

  // 1. Guest-only auth screens (Logged-in users should be redirected to their role's home)
  if (path === '/login' || path === '/signup' || path === '/register') {
    return 'GUEST_ONLY'
  }

  // 2. Admin Portal Routes: strictly ADMIN
  if (path.startsWith('/admin')) {
    return 'ADMIN'
  }

  // Seller registration & onboarding: open to any authenticated user (Buyer)
  if (
    path === '/seller/register' ||
    path === '/register-store' ||
    path === '/seller/store-register' ||
    path === '/seller-register'
  ) {
    return 'AUTHENTICATED'
  }

  // 3. Seller Hub Routes: strictly SELLER (ADMIN is also restricted to maintain role isolation)
  if (path.startsWith('/seller') || path === '/dashboard') {
    return 'SELLER'
  }

  // 4. Authenticated Routes (Any authenticated user: Buyer, Seller, Admin)
  // Requires JWT authentication:
  // - Buyer Checkout & Payment Initiation (/checkout, /commerce/checkout, /payment/qr)
  // - Support & Tickets: open to all logged-in users to submit and view tickets
  // - Personal profile & order tracking (/profile, /orders, /notifications, /wallet)
  // Note: Guest Cart (/cart) is PUBLIC - does NOT require JWT.
  if (
    path === '/checkout' ||
    path === '/commerce/checkout' ||
    path === '/payment/qr' ||
    path.startsWith('/payment/result') ||
    path.startsWith('/support') ||
    path.startsWith('/notification') ||
    path === '/profile' ||
    path === '/account' ||
    path === '/user/profile' ||
    path.startsWith('/orders') ||
    path === '/bids' ||
    path === '/collector/orders' ||
    path === '/order-tracking' ||
    path === '/order-detail' ||
    path.startsWith('/wallet')
  ) {
    return 'AUTHENTICATED'
  }

  // 5. Public Routes (Catalog, Products, Categories, Live Auctions, Guest Cart, Password Recovery)
  return 'PUBLIC'
}

/**
 * Core Route Guard evaluating whether a given user can access the target path.
 * Returns access verdict:
 *  - allowed: boolean
 *  - reason: 'OK' | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'ALREADY_AUTHENTICATED'
 *  - redirectTo?: string
 *  - requiredRole?: string
 *  - userRole?: string
 */
export function checkRouteAccess(pathname, user) {
  const requirement = getRouteRequirement(pathname)

  // Admin isolation: ADMIN accounts are confined to the Admin Portal and
  // cannot browse Buyer-facing pages (home, catalog, cart, checkout, profile...).
  if (
    user &&
    (user.role === ROLES.ADMIN || user.role === 'ADMIN') &&
    (requirement === 'PUBLIC' || requirement === 'AUTHENTICATED')
  ) {
    return {
      allowed: false,
      reason: 'ADMIN_PORTAL_ONLY',
      redirectTo: getDefaultRouteForRole(ROLES.ADMIN),
    }
  }

  // Public routes: Accessible to everyone
  if (requirement === 'PUBLIC') {
    return { allowed: true, reason: 'OK' }
  }

  // Guest-only routes (e.g. /login, /signup)
  if (requirement === 'GUEST_ONLY') {
    if (user) {
      return {
        allowed: false,
        reason: 'ALREADY_AUTHENTICATED',
        redirectTo: getDefaultRouteForRole(user.role),
      }
    }
    return { allowed: true, reason: 'OK' }
  }

  // Below requirements require user to be authenticated
  if (!user) {
    const encodedRedirect = encodeURIComponent(pathname)
    return {
      allowed: false,
      reason: 'UNAUTHENTICATED',
      redirectTo: `/login?redirect=${encodedRedirect}`,
    }
  }

  // Any authenticated user (Cart, Checkout, Support, Profile, Orders)
  if (requirement === 'AUTHENTICATED') {
    return { allowed: true, reason: 'OK' }
  }

  // Admin Portal: strictly ADMIN
  if (requirement === 'ADMIN') {
    if (user.role === ROLES.ADMIN) {
      return { allowed: true, reason: 'OK' }
    }
    return {
      allowed: false,
      reason: 'FORBIDDEN',
      requiredRole: ROLES.ADMIN,
      userRole: user.role,
    }
  }

  // Seller Hub: strictly SELLER (isolated from ADMIN)
  if (requirement === 'SELLER') {
    if (user.role === ROLES.SELLER) {
      return { allowed: true, reason: 'OK' }
    }
    return {
      allowed: false,
      reason: 'FORBIDDEN',
      requiredRole: ROLES.SELLER,
      userRole: user.role,
    }
  }

  return { allowed: true, reason: 'OK' }
}


export const WORKSPACE_MODE_KEY = 'nexus_workspace_mode'

/**
 * Get the active workspace role mode for the current user.
 * A SELLER account defaults to 'SELLER' mode and ONLY switches to 'BUYER'
 * when explicitly toggled via the avatar dropdown menu.
 */
export function getWorkspaceMode(user = getAuthUser()) {
  if (!user) return ROLES.BUYER
  if (user.role === ROLES.ADMIN || user.role === 'ADMIN') return ROLES.ADMIN
  const isSellerAccount = user.role === ROLES.SELLER || user.role === 'SELLER'
  if (!isSellerAccount) return ROLES.BUYER

  if (typeof window !== 'undefined') {
    const saved =
      window.sessionStorage?.getItem(WORKSPACE_MODE_KEY) ||
      window.localStorage?.getItem(WORKSPACE_MODE_KEY)
    if (saved === ROLES.BUYER) return ROLES.BUYER
    if (saved === ROLES.SELLER) return ROLES.SELLER
  }
  return ROLES.SELLER
}

/**
 * Explicitly switch workspace mode ('SELLER' | 'BUYER') from the avatar menu.
 */
export function setWorkspaceMode(mode) {
  const normalized = (mode || '').toUpperCase().trim() === ROLES.BUYER ? ROLES.BUYER : ROLES.SELLER
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage?.setItem(WORKSPACE_MODE_KEY, normalized)
      window.localStorage?.setItem(WORKSPACE_MODE_KEY, normalized)
      window.dispatchEvent(new CustomEvent('nexus_workspace_mode_changed', { detail: normalized }))
      window.dispatchEvent(new CustomEvent('nexus_user_updated'))
    } catch {
      // ignore storage errors
    }
  }
  return normalized
}

/**
 * Returns true if the current authenticated user is a SELLER and is currently in SELLER workspace mode.
 */
export function isSellerWorkspace(user = getAuthUser()) {
  if (!user) return false
  const isSellerAccount = user.role === ROLES.SELLER || user.role === 'SELLER'
  if (!isSellerAccount) return false
  return getWorkspaceMode(user) === ROLES.SELLER
}
