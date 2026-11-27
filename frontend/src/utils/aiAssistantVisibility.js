import { checkRouteAccess, ROLES } from './auth'

/**
 * Determine whether the floating AI Shopping Assistant widget should be shown
 * on the current route. Only visible on buyer/guest storefront & product
 * discovery pages — hidden on auth, admin, seller, checkout, payment, wallet,
 * account, support, order, and live auction room pages.
 */
export function shouldShowAiAssistant(routePath, currentUser, isOffline = false) {
  if (isOffline) return false
  if (currentUser?.role === ROLES.ADMIN) return false

  const rawPath = (routePath || '/').split('?')[0].split('#')[0]
  const normalizedRaw = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath

  // Explicit auth & store-onboarding pages always hide the shopping assistant
  if (
    normalizedRaw === '/login' ||
    normalizedRaw === '/signin' ||
    normalizedRaw === '/signup' ||
    normalizedRaw === '/register' ||
    normalizedRaw === '/forgot-password' ||
    normalizedRaw === '/reset-password' ||
    normalizedRaw === '/verify-email' ||
    normalizedRaw === '/register-store' ||
    normalizedRaw === '/seller-register'
  ) {
    return false
  }

  const access = checkRouteAccess(normalizedRaw, currentUser)
  if (!access.allowed) {
    if (access.reason === 'ALREADY_AUTHENTICATED' && access.redirectTo) {
      return shouldShowAiAssistant(access.redirectTo, currentUser, isOffline)
    }
    return false
  }

  return (
    normalizedRaw === '/' ||
    normalizedRaw === '/home' ||
    normalizedRaw === '/products' ||
    normalizedRaw === '/marketplace' ||
    normalizedRaw === '/product-detail' ||
    normalizedRaw.startsWith('/products/') ||
    normalizedRaw === '/stores' ||
    normalizedRaw === '/store' ||
    normalizedRaw === '/shop' ||
    normalizedRaw.startsWith('/stores/') ||
    normalizedRaw.startsWith('/store/') ||
    normalizedRaw.startsWith('/shop/') ||
    normalizedRaw === '/auctions' ||
    normalizedRaw === '/auction-discovery' ||
    normalizedRaw === '/auctions-discovery' ||
    normalizedRaw === '/private-sales' ||
    normalizedRaw === '/private-treaty' ||
    normalizedRaw === '/real-estate' ||
    normalizedRaw === '/bat-dong-san' ||
    normalizedRaw === '/jobs' ||
    normalizedRaw === '/viec-lam'
  )
}
