import { describe, it, expect } from 'vitest'
import { shouldShowAiAssistant } from './utils/aiAssistantVisibility'
import { ROLES } from './utils/auth'

const buyerUser = { id: 'buyer-1', email: 'buyer@nexus.vn', role: ROLES.BUYER }
const sellerUser = { id: 'seller-1', email: 'seller@nexus.vn', role: ROLES.SELLER }
const adminUser = { id: 'admin-1', email: 'admin@nexus.vn', role: ROLES.ADMIN }

describe('shouldShowAiAssistant', () => {
  it('hides on all auth pages for guests and logged-in users', () => {
    const authPaths = [
      '/login',
      '/signin',
      '/signup',
      '/register',
      '/forgot-password',
      '/reset-password',
      '/verify-email',
    ]
    for (const path of authPaths) {
      expect(shouldShowAiAssistant(path, null)).toBe(false)
      expect(shouldShowAiAssistant(path, buyerUser)).toBe(false)
    }
  })

  it('hides on admin, seller, store onboarding, checkout, payment, wallet, account, orders, support, and live auction room pages', () => {
    const hiddenPaths = [
      '/admin',
      '/admin/dashboard',
      '/admin/users',
      '/seller',
      '/seller/products',
      '/seller/register',
      '/dashboard',
      '/register-store',
      '/seller-register',
      '/cart',
      '/checkout',
      '/commerce/checkout',
      '/payment/qr',
      '/payment/result',
      '/wallet',
      '/wallet/top-up-result',
      '/profile',
      '/account',
      '/notifications',
      '/orders',
      '/orders/123',
      '/bids',
      '/support',
      '/support/create',
      '/auctions/abc-123',
      '/live-auction',
      '/live',
    ]
    for (const path of hiddenPaths) {
      expect(shouldShowAiAssistant(path, buyerUser)).toBe(false)
      expect(shouldShowAiAssistant(path, sellerUser)).toBe(false)
    }
  })

  it('always hides for Admin users even on storefront routes', () => {
    expect(shouldShowAiAssistant('/', adminUser)).toBe(false)
    expect(shouldShowAiAssistant('/products', adminUser)).toBe(false)
  })

  it('hides when offline', () => {
    expect(shouldShowAiAssistant('/', buyerUser, true)).toBe(false)
  })

  it('shows on buyer/guest storefront and product discovery pages', () => {
    const visiblePaths = [
      '/',
      '/home',
      '/products',
      '/products/dong-ho-rolex-123',
      '/marketplace',
      '/stores/seller-1',
      '/auctions',
      '/private-sales',
      '/real-estate',
      '/jobs',
    ]
    for (const path of visiblePaths) {
      expect(shouldShowAiAssistant(path, null)).toBe(true)
      expect(shouldShowAiAssistant(path, buyerUser)).toBe(true)
      expect(shouldShowAiAssistant(path, sellerUser)).toBe(true)
    }
  })
})
