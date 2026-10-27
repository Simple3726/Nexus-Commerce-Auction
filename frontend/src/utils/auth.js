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

/**
 * Safely parse JWT access token from cookie or stored user session.
 * Validates expiration (exp) and returns user info with normalized role.
 */
export function getAuthUser() {
  if (typeof document === 'undefined' && typeof window === 'undefined') return null

  const token =
    (typeof window !== 'undefined' && window.sessionStorage?.getItem('nexus_access_token')) ||
    getCookie('access_token')

  const savedUser =
    typeof window !== 'undefined' && window.sessionStorage?.getItem('nexus_user')
      ? JSON.parse(window.sessionStorage.getItem('nexus_user') || '{}')
      : typeof window !== 'undefined' && window.localStorage
      ? JSON.parse(window.localStorage.getItem('nexus_user') || '{}')
      : {}

  if (!token) {
    if (!savedUser?.id && !savedUser?.email) return null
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
      name: savedUser.name || savedUser.email?.split('@')[0] || 'User',
      avatar: savedUser.avatar || null,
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
      if (typeof window !== 'undefined' && window.sessionStorage) {
        sessionStorage.removeItem('nexus_access_token')
        sessionStorage.removeItem('nexus_refresh_token')
      }
      document.cookie = 'access_token=; path=/; max-age=0'
      document.cookie = 'refresh_token=; path=/; max-age=0'
      if (!savedUser?.id && !savedUser?.email) return null
    }

    const rawRole = (payload.role || savedUser.role || '').toUpperCase().trim()
    const rawEmail = (payload.email || savedUser.email || '').toLowerCase().trim()
    let role = ROLES.BUYER
    if (rawRole === 'ADMIN' || rawRole === 'ROLE_ADMIN' || rawEmail.includes('admin')) {
      role = ROLES.ADMIN
    } else if (rawRole === 'SELLER' || rawRole === 'ROLE_SELLER' || rawEmail.includes('seller')) {
      role = ROLES.SELLER
    }

    const resultUser = {
      id: payload.userId || payload.user_id || payload.sub || payload.id || savedUser.id || 'usr-default',
      email: payload.email || savedUser.email || '',
      role,
      name: savedUser.name || payload.name || payload.fullName || (payload.email || savedUser.email || '').split('@')[0] || 'User',
      avatar: savedUser.avatar || payload.avatar || null,
      storeName: savedUser.storeName || (role === ROLES.SELLER ? 'Seller Partner' : null),
    }

    if (typeof window !== 'undefined' && window.sessionStorage && !window.sessionStorage.getItem('nexus_user')) {
      try {
        window.sessionStorage.setItem('nexus_user', JSON.stringify(resultUser))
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
      return '/admin/users'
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

  // 3. Seller Hub Routes: strictly SELLER (ADMIN is also restricted to maintain role isolation)
  if (path.startsWith('/seller') || path === '/dashboard') {
    return 'SELLER'
  }

  // 4. Authenticated Routes (Any authenticated user: Buyer, Seller, Admin)
  // - Cart & Checkout: mandatory login
  // - Support & Tickets: open to all logged-in users to submit and view tickets
  // - Personal profile & order tracking
  if (
    path === '/cart' ||
    path === '/checkout' ||
    path.startsWith('/support') ||
    path === '/profile' ||
    path === '/account' ||
    path === '/user/profile' ||
    path.startsWith('/orders') ||
    path === '/bids' ||
    path === '/collector/orders' ||
    path === '/order-tracking' ||
    path === '/order-detail'
  ) {
    return 'AUTHENTICATED'
  }

  // 5. Public Routes (Catalog, Live Auctions, Password Recovery)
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
