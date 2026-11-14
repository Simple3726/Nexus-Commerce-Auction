import { describe, it, expect, beforeEach } from 'vitest'
import {
  ROLES,
  getDefaultRouteForRole,
  getRouteRequirement,
  checkRouteAccess,
  getAuthUser,
} from './auth'
import { clearAuthCookies } from '../api/auth'

describe('RBAC Route Authorization Engine', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    document.cookie = 'access_token=; path=/; max-age=0'
    document.cookie = 'refresh_token=; path=/; max-age=0'
  })
  describe('getRouteRequirement', () => {
    it('correctly maps public routes', () => {
      expect(getRouteRequirement('/')).toBe('PUBLIC')
      expect(getRouteRequirement('/marketplace')).toBe('PUBLIC')
      expect(getRouteRequirement('/products')).toBe('PUBLIC')
      expect(getRouteRequirement('/products/123')).toBe('PUBLIC')
      expect(getRouteRequirement('/auctions')).toBe('PUBLIC')
      expect(getRouteRequirement('/live-auction')).toBe('PUBLIC')
      expect(getRouteRequirement('/cart')).toBe('PUBLIC')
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
      expect(getRouteRequirement('/checkout')).toBe('AUTHENTICATED')
      expect(getRouteRequirement('/support')).toBe('AUTHENTICATED')
      expect(getRouteRequirement('/support/tickets/456')).toBe('AUTHENTICATED')
      expect(getRouteRequirement('/seller/register')).toBe('AUTHENTICATED')
      expect(getRouteRequirement('/register-store')).toBe('AUTHENTICATED')
      expect(getRouteRequirement('/seller/store-register')).toBe('AUTHENTICATED')
      expect(getRouteRequirement('/seller-register')).toBe('AUTHENTICATED')
    })
  })

  describe('getDefaultRouteForRole', () => {
    it('returns /admin/dashboard for ADMIN', () => {
      expect(getDefaultRouteForRole(ROLES.ADMIN)).toBe('/admin/dashboard')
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
    })

    it('confines ADMIN to the admin portal and redirects away from buyer pages', () => {
      for (const path of ['/', '/auctions', '/products', '/cart', '/checkout', '/profile', '/support']) {
        const res = checkRouteAccess(path, adminUser)
        expect(res.allowed).toBe(false)
        expect(res.reason).toBe('ADMIN_PORTAL_ONLY')
        expect(res.redirectTo).toBe('/admin/dashboard')
      }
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

    it('allows BUYER to access store registration without 403 Forbidden', () => {
      expect(checkRouteAccess('/seller/register', buyerUser).allowed).toBe(true)
      expect(checkRouteAccess('/seller/register', buyerUser).reason).toBe('OK')
      expect(checkRouteAccess('/register-store', buyerUser).allowed).toBe(true)
      expect(checkRouteAccess('/seller/store-register', buyerUser).allowed).toBe(true)
    })

    it('allows guest access for /cart and requires authentication for /checkout and /support', () => {
      expect(checkRouteAccess('/cart', null).allowed).toBe(true)
      expect(checkRouteAccess('/checkout', null).allowed).toBe(false)
      expect(checkRouteAccess('/support', null).allowed).toBe(false)

      expect(checkRouteAccess('/cart', buyerUser).allowed).toBe(true)
      expect(checkRouteAccess('/checkout', buyerUser).allowed).toBe(true)
      expect(checkRouteAccess('/support', buyerUser).allowed).toBe(true)
      expect(checkRouteAccess('/support', sellerUser).allowed).toBe(true)
    })

    it('redirects already-authenticated users trying to access /login', () => {
      const resAdmin = checkRouteAccess('/login', adminUser)
      expect(resAdmin.allowed).toBe(false)
      expect(resAdmin.reason).toBe('ALREADY_AUTHENTICATED')
      expect(resAdmin.redirectTo).toBe('/admin/dashboard')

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

  describe('Multi-Tab Session Isolation & Multi-Account Logout', () => {
    it('prioritizes tab-isolated sessionStorage over localStorage', () => {
      // LocalStorage has a Buyer account
      localStorage.setItem(
        'nexus_user',
        JSON.stringify({ id: 'usr-buyer', name: 'Buyer John', role: 'BUYER' })
      )
      // Current tab sessionStorage has an Admin account
      sessionStorage.setItem(
        'nexus_user',
        JSON.stringify({ id: 'usr-admin', name: 'Super Admin', role: 'ADMIN' })
      )

      const user = getAuthUser()
      expect(user).not.toBeNull()
      expect(user.id).toBe('usr-admin')
      expect(user.role).toBe(ROLES.ADMIN)
      expect(user.name).toBe('Super Admin')
    })

    it('promotes token to tab sessionStorage when only present in cookies', () => {
      const payloadObj = {
        sub: 'usr-tab-1',
        name: 'Seller Partner',
        role: 'SELLER',
        exp: Math.floor(Date.now() / 1000) + 3600,
      }
      const rawBase64 = btoa(unescape(encodeURIComponent(JSON.stringify(payloadObj))))
      const encodedPayload = rawBase64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
      document.cookie = `access_token=header.${encodedPayload}.signature; path=/`

      expect(sessionStorage.getItem('nexus_user')).toBeNull()

      const user = getAuthUser()
      expect(user).not.toBeNull()
      expect(user.id).toBe('usr-tab-1')
      expect(user.role).toBe(ROLES.SELLER)

      // Tab sessionStorage should now be seeded for isolation
      const seeded = JSON.parse(sessionStorage.getItem('nexus_user'))
      expect(seeded.id).toBe('usr-tab-1')
    })

    it('logging out one tab does not erase other tabs or different accounts in localStorage', () => {
      // Tab 1 represents a Buyer session
      sessionStorage.setItem(
        'nexus_user',
        JSON.stringify({ id: 'usr-buyer-1', name: 'Buyer Tab 1', role: 'BUYER' })
      )
      sessionStorage.setItem('nexus_access_token', 'token-buyer-1')

      // LocalStorage has a Seller account from another active tab
      localStorage.setItem(
        'nexus_user',
        JSON.stringify({ id: 'usr-seller-2', name: 'Seller Tab 2', role: 'SELLER' })
      )

      // Tab 1 logs out
      clearAuthCookies()

      // Tab 1 session is cleared
      expect(sessionStorage.getItem('nexus_user')).toBeNull()
      expect(sessionStorage.getItem('nexus_access_token')).toBeNull()

      // Other account in localStorage is preserved and not cross-wiped
      const preservedUser = JSON.parse(localStorage.getItem('nexus_user'))
      expect(preservedUser).not.toBeNull()
      expect(preservedUser.id).toBe('usr-seller-2')
      expect(preservedUser.role).toBe('SELLER')
    })
  })
})
