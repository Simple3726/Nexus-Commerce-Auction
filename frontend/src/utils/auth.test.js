import { describe, it, expect, beforeEach } from 'vitest'
import {
  ROLES,
  getDefaultRouteForRole,
  getRouteRequirement,
  checkRouteAccess,
} from './auth'

describe('RBAC Route Authorization Engine', () => {
  describe('getRouteRequirement', () => {
    it('correctly maps public routes', () => {
      expect(getRouteRequirement('/')).toBe('PUBLIC')
      expect(getRouteRequirement('/marketplace')).toBe('PUBLIC')
      expect(getRouteRequirement('/products')).toBe('PUBLIC')
      expect(getRouteRequirement('/products/123')).toBe('PUBLIC')
      expect(getRouteRequirement('/auctions')).toBe('PUBLIC')
      expect(getRouteRequirement('/live-auction')).toBe('PUBLIC')
    })

    it('correctly maps guest-only routes', () => {
      expect(getRouteRequirement('/login')).toBe('GUEST_ONLY')
      expect(getRouteRequirement('/signup')).toBe('GUEST_ONLY')
      expect(getRouteRequirement('/register')).toBe('GUEST_ONLY')
    })

    it('correctly maps admin routes', () => {
      expect(getRouteRequirement('/admin')).toBe('ADMIN')
      expect(getRouteRequirement('/admin/users')).toBe('ADMIN')
      expect(getRouteRequirement('/admin/roles')).toBe('ADMIN')
      expect(getRouteRequirement('/admin/products')).toBe('ADMIN')
      expect(getRouteRequirement('/admin/tickets')).toBe('ADMIN')
    })

    it('correctly maps seller routes', () => {
      expect(getRouteRequirement('/seller')).toBe('SELLER')
      expect(getRouteRequirement('/seller/dashboard')).toBe('SELLER')
      expect(getRouteRequirement('/seller/products/create')).toBe('SELLER')
      expect(getRouteRequirement('/seller/orders')).toBe('SELLER')
      expect(getRouteRequirement('/seller/inventory')).toBe('SELLER')
      expect(getRouteRequirement('/dashboard')).toBe('SELLER')
    })

    it('correctly maps authenticated user routes', () => {
      expect(getRouteRequirement('/profile')).toBe('AUTHENTICATED')
      expect(getRouteRequirement('/account')).toBe('AUTHENTICATED')
      expect(getRouteRequirement('/orders')).toBe('AUTHENTICATED')
      expect(getRouteRequirement('/orders/ORD-123')).toBe('AUTHENTICATED')
      expect(getRouteRequirement('/cart')).toBe('AUTHENTICATED')
      expect(getRouteRequirement('/checkout')).toBe('AUTHENTICATED')
      expect(getRouteRequirement('/support')).toBe('AUTHENTICATED')
      expect(getRouteRequirement('/support/tickets/456')).toBe('AUTHENTICATED')
    })
  })

  describe('getDefaultRouteForRole', () => {
    it('returns /admin/users for ADMIN', () => {
      expect(getDefaultRouteForRole(ROLES.ADMIN)).toBe('/admin/users')
    })

    it('returns /seller/dashboard for SELLER', () => {
      expect(getDefaultRouteForRole(ROLES.SELLER)).toBe('/seller/dashboard')
    })

    it('returns / for BUYER', () => {
      expect(getDefaultRouteForRole(ROLES.BUYER)).toBe('/')
    })
  })

  describe('checkRouteAccess', () => {
    const adminUser = { role: ROLES.ADMIN, email: 'admin@nexus.com' }
    const sellerUser = { role: ROLES.SELLER, email: 'seller@nexus.com' }
    const buyerUser = { role: ROLES.BUYER, email: 'buyer@nexus.com' }

    it('allows anyone to access public routes', () => {
      expect(checkRouteAccess('/marketplace', null).allowed).toBe(true)
      expect(checkRouteAccess('/marketplace', buyerUser).allowed).toBe(true)
      expect(checkRouteAccess('/products/123', sellerUser).allowed).toBe(true)
      expect(checkRouteAccess('/auctions', adminUser).allowed).toBe(true)
    })

    it('redirects unauthenticated users trying to access protected routes', () => {
      const resAdmin = checkRouteAccess('/admin/users', null)
      expect(resAdmin.allowed).toBe(false)
      expect(resAdmin.reason).toBe('UNAUTHENTICATED')
      expect(resAdmin.redirectTo).toContain('/login?redirect=')

      const resSeller = checkRouteAccess('/seller/dashboard', null)
      expect(resSeller.allowed).toBe(false)
      expect(resSeller.reason).toBe('UNAUTHENTICATED')

      const resProfile = checkRouteAccess('/profile', null)
      expect(resProfile.allowed).toBe(false)
      expect(resProfile.reason).toBe('UNAUTHENTICATED')
    })

    it('strictly forbids BUYER and SELLER from entering admin portal', () => {
      const resBuyer = checkRouteAccess('/admin/users', buyerUser)
      expect(resBuyer.allowed).toBe(false)
      expect(resBuyer.reason).toBe('FORBIDDEN')
      expect(resBuyer.requiredRole).toBe(ROLES.ADMIN)

      const resSeller = checkRouteAccess('/admin/roles', sellerUser)
      expect(resSeller.allowed).toBe(false)
      expect(resSeller.reason).toBe('FORBIDDEN')
      expect(resSeller.requiredRole).toBe(ROLES.ADMIN)
    })

    it('allows ADMIN to enter admin portal', () => {
      const resAdmin = checkRouteAccess('/admin/users', adminUser)
      expect(resAdmin.allowed).toBe(true)
      expect(resAdmin.reason).toBe('OK')
    })

    it('forbids BUYER and ADMIN from entering seller hub (strict seller isolation)', () => {
      const resBuyer = checkRouteAccess('/seller/dashboard', buyerUser)
      expect(resBuyer.allowed).toBe(false)
      expect(resBuyer.reason).toBe('FORBIDDEN')
      expect(resBuyer.requiredRole).toBe(ROLES.SELLER)

      const resAdmin = checkRouteAccess('/seller/dashboard', adminUser)
      expect(resAdmin.allowed).toBe(false)
      expect(resAdmin.reason).toBe('FORBIDDEN')
      expect(resAdmin.requiredRole).toBe(ROLES.SELLER)
    })

    it('allows SELLER to enter seller hub', () => {
      const resSeller = checkRouteAccess('/seller/dashboard', sellerUser)
      expect(resSeller.allowed).toBe(true)
      expect(resSeller.reason).toBe('OK')
    })

    it('requires authentication for /cart, /checkout, and /support', () => {
      expect(checkRouteAccess('/cart', null).allowed).toBe(false)
      expect(checkRouteAccess('/checkout', null).allowed).toBe(false)
      expect(checkRouteAccess('/support', null).allowed).toBe(false)

      expect(checkRouteAccess('/cart', buyerUser).allowed).toBe(true)
      expect(checkRouteAccess('/checkout', buyerUser).allowed).toBe(true)
      expect(checkRouteAccess('/support', buyerUser).allowed).toBe(true)
      expect(checkRouteAccess('/support', sellerUser).allowed).toBe(true)
      expect(checkRouteAccess('/support', adminUser).allowed).toBe(true)
    })

    it('redirects already-authenticated users trying to access /login', () => {
      const resAdmin = checkRouteAccess('/login', adminUser)
      expect(resAdmin.allowed).toBe(false)
      expect(resAdmin.reason).toBe('ALREADY_AUTHENTICATED')
      expect(resAdmin.redirectTo).toBe('/admin/users')

      const resSeller = checkRouteAccess('/login', sellerUser)
      expect(resSeller.allowed).toBe(false)
      expect(resSeller.redirectTo).toBe('/seller/dashboard')

      const resBuyer = checkRouteAccess('/login', buyerUser)
      expect(resBuyer.allowed).toBe(false)
      expect(resBuyer.redirectTo).toBe('/')
    })
  })

  describe('getAuthUser', () => {
    beforeEach(() => {
      document.cookie = 'access_token=; path=/; max-age=0'
      document.cookie = 'refresh_token=; path=/; max-age=0'
      window.localStorage.clear()
    })

    it('returns null when neither cookie nor localStorage is present', async () => {
      const { getAuthUser } = await import('./auth')
      expect(getAuthUser()).toBeNull()
    })

    it('falls back to localStorage nexus_user when cookie is absent', async () => {
      const { getAuthUser, ROLES } = await import('./auth')
      window.localStorage.setItem(
        'nexus_user',
        JSON.stringify({
          id: 'usr-123',
          name: 'Khánh Văn',
          email: 'sellermaivankhanh2005@gmail.com',
          role: 'SELLER',
        })
      )
      const user = getAuthUser()
      expect(user).not.toBeNull()
      expect(user.name).toBe('Khánh Văn')
      expect(user.email).toBe('sellermaivankhanh2005@gmail.com')
      expect(user.role).toBe(ROLES.SELLER)
    })

    it('resolves SELLER role for seller emails even if role was not set', async () => {
      const { getAuthUser, ROLES } = await import('./auth')
      window.localStorage.setItem(
        'nexus_user',
        JSON.stringify({
          id: 'usr-999',
          name: 'Khánh Văn',
          email: 'sellermaivankhanh2005@gmail.com',
        })
      )
      const user = getAuthUser()
      expect(user).not.toBeNull()
      expect(user.role).toBe(ROLES.SELLER)
    })
  })
})
