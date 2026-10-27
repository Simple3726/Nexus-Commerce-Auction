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

  const token = typeof document !== 'undefined' ? getCookie('access_token') : null

  let savedUser = null
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const item = window.localStorage.getItem('nexus_user')
      if (item) {
        savedUser = JSON.parse(item)
      }
    } catch {
      savedUser = null
    }
  }

  // If neither token nor savedUser exists, user is unauthenticated
  if (!token && !savedUser) {
    return null
  }

  let payload = {}
  if (token) {
    try {
      const parts = token.split('.')
      if (parts.length >= 2) {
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
        payload = JSON.parse(jsonPayload)

        // Token expiration check (exp is in seconds)
        if (payload.exp && Date.now() >= payload.exp * 1000) {
          if (typeof document !== 'undefined') {
            document.cookie = 'access_token=; path=/; max-age=0; SameSite=Lax'
            document.cookie = 'refresh_token=; path=/; max-age=0; SameSite=Lax'
          }
          payload = {}
        }
      }
    } catch {
      payload = {}
    }
  }

  // Verify that we have at least valid payload or valid savedUser
  const hasSavedUser = Boolean(savedUser && (savedUser.id || savedUser.email || savedUser.name))
  const hasValidToken = Boolean(payload && (payload.sub || payload.email || payload.id))

  if (!hasSavedUser && !hasValidToken) {
    return null
  }

  const rawEmail = (payload.email || savedUser?.email || '').trim()
  const explicitRole = (savedUser?.role || payload.role || '').toUpperCase().trim()

  let role = ROLES.BUYER
  if (explicitRole === 'ADMIN' || explicitRole === 'ROLE_ADMIN') {
    role = ROLES.ADMIN
  } else if (explicitRole === 'SELLER' || explicitRole === 'ROLE_SELLER') {
    role = ROLES.SELLER
  } else if (rawEmail.toLowerCase().includes('seller')) {
    role = ROLES.SELLER
  } else if (rawEmail.toLowerCase().includes('admin')) {
    role = ROLES.ADMIN
  }

  const name =
    savedUser?.name ||
    savedUser?.fullName ||
    payload.name ||
    payload.fullName ||
    (rawEmail ? rawEmail.split('@')[0] : 'User')

  return {
    id: payload.sub || payload.id || savedUser?.id || 'usr-default',
    email: rawEmail,
    role,
    name,
    avatar: savedUser?.avatar || payload.avatar || null,
    storeName: savedUser?.storeName || (role === ROLES.SELLER ? 'Seller Partner' : null),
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
