import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getActiveSellerId,
  resolveCategoryId,
  createSellerProduct,
  DEFAULT_CATEGORY_UUID,
  DEFAULT_SELLER_UUID,
} from './products'
import * as authUtils from '../../utils/auth'
import * as clientModule from '../client'

describe('seller/products API security and payload resolution', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
    document.cookie = 'access_token=; path=/; max-age=0'
  })

  describe('getActiveSellerId', () => {
    it('returns DEFAULT_SELLER_UUID when no user is logged in', () => {
      const sellerId = getActiveSellerId()
      expect(sellerId).toBe(DEFAULT_SELLER_UUID)
    })

    it('resolves authenticated seller UUID from getAuthUser', () => {
      const mockUserUuid = '44444444-5555-6666-7777-888888888888'
      vi.spyOn(authUtils, 'getAuthUser').mockReturnValue({
        id: mockUserUuid,
        name: 'Khánh Vân',
        role: 'SELLER',
      })

      const resolved = getActiveSellerId()
      expect(resolved).toBe(mockUserUuid)
    })

    it('resolves sub claim from access_token cookie if available', () => {
      const customSub = '55555555-6666-7777-8888-999999999999'
      const payloadBase64 = btoa(JSON.stringify({ sub: customSub, role: 'SELLER' }))
      document.cookie = `access_token=mockHeader.${payloadBase64}.mockSig; path=/`

      const resolved = getActiveSellerId()
      expect(resolved).toBe(customSub)
    })

    it('falls back to nexus_user in localStorage when cookie is not present', () => {
      const localUuid = '66666666-7777-8888-9999-000000000000'
      window.localStorage.setItem('nexus_user', JSON.stringify({ id: localUuid, name: 'Khánh Vân' }))

      const resolved = getActiveSellerId()
      expect(resolved).toBe(localUuid)
    })
  })

  describe('resolveCategoryId', () => {
    it('returns DEFAULT_CATEGORY_UUID when category is undefined or null', () => {
      expect(resolveCategoryId(null)).toBe(DEFAULT_CATEGORY_UUID)
      expect(resolveCategoryId(undefined)).toBe(DEFAULT_CATEGORY_UUID)
    })

    it('replaces mock fake category c1a2b3c4... with active DB category UUID', () => {
      const fakeUuid = 'c1a2b3c4-d5e6-7f8a-9b0c-1d2e3f4a5b6c'
      expect(resolveCategoryId(fakeUuid)).toBe(DEFAULT_CATEGORY_UUID)
    })

    it('replaces non-UUID strings like cat_real_estate or cat_jobs with active DB category UUID', () => {
      expect(resolveCategoryId('cat_real_estate')).toBe(DEFAULT_CATEGORY_UUID)
      expect(resolveCategoryId('cat_jobs')).toBe(DEFAULT_CATEGORY_UUID)
    })

    it('preserves valid real category UUID', () => {
      const validDbUuid = '11112222-3333-4444-5555-666677778888'
      expect(resolveCategoryId(validDbUuid)).toBe(validDbUuid)
    })
  })

  describe('createSellerProduct payload resolution', () => {
    it('sends correct sellerId and categoryId in request body', async () => {
      const mockSellerId = '44444444-5555-6666-7777-888888888888'
      const mockCategoryId = '11112222-3333-4444-5555-666677778888'
      vi.spyOn(authUtils, 'getAuthUser').mockReturnValue({
        id: mockSellerId,
        name: 'Khánh Vân',
        role: 'SELLER',
      })

      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue({
        id: '99999999-9999-4999-8999-999999999999',
        status: 'ACTIVE',
      })

      const created = await createSellerProduct({
        name: 'Sony WH-1000XM5',
        display_price: 349.0,
        status: 'ACTIVE',
        category_id: mockCategoryId,
      })

      expect(requestSpy).toHaveBeenCalled()
      const postCall = requestSpy.mock.calls[0]
      expect(postCall[0]).toBe('/products')
      const sentPayload = JSON.parse(postCall[1].body)

      expect(sentPayload.sellerId).toBe(mockSellerId)
      expect(sentPayload.categoryId).toBe(mockCategoryId)
      expect(sentPayload.name).toBe('Sony WH-1000XM5')
      expect(sentPayload.currency).toBe('VND')
      expect(sentPayload.images).toEqual([])
      expect(created.id).toBe('99999999-9999-4999-8999-999999999999')
    })

    it('maps images correctly into payload with isPrimary and sortOrder', async () => {
      const mockSellerId = '44444444-5555-6666-7777-888888888888'
      const mockCategoryId = '11112222-3333-4444-5555-666677778888'
      vi.spyOn(authUtils, 'getAuthUser').mockReturnValue({
        id: mockSellerId,
        role: 'SELLER',
      })

      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue({
        id: '99999999-9999-4999-8999-999999999999',
      })

      await createSellerProduct({
        name: 'Product with Media',
        category_id: mockCategoryId,
        images: [
          { url: 'https://example.com/cover.jpg', is_primary: true },
          { imageUrl: 'https://example.com/side.jpg' },
        ],
      })

      const sentPayload = JSON.parse(requestSpy.mock.calls[0][1].body)
      expect(sentPayload.images).toEqual([
        { imageUrl: 'https://example.com/cover.jpg', isPrimary: true, sortOrder: 0 },
        { imageUrl: 'https://example.com/side.jpg', isPrimary: false, sortOrder: 1 },
      ])
    })

    it('does not fallback to DEFAULT_CATEGORY_UUID for a non-seed seller (prevents STORE_CATEGORY_OWNER_MISMATCH)', async () => {
      const mockSellerId = '44444444-5555-6666-7777-888888888888'
      vi.spyOn(authUtils, 'getAuthUser').mockReturnValue({
        id: mockSellerId,
        role: 'SELLER',
      })

      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue({
        id: '99999999-9999-4999-8999-999999999999',
      })

      await createSellerProduct({
        name: 'Product without store category',
        category_id: 'c1a2b3c4-d5e6-7f8a-9b0c-1d2e3f4a5b6c',
      })

      const postCall = requestSpy.mock.calls[0]
      const sentPayload = JSON.parse(postCall[1].body)
      expect(sentPayload.sellerId).toBe(mockSellerId)
      expect(sentPayload.categoryId).toBeNull()
    })

    it('throws error when backend responds with HTTP 403 or 404', async () => {
      vi.spyOn(clientModule, 'request').mockRejectedValue({
        status: 403,
        code: 'UNAUTHORIZED_PRODUCT_ACCESS',
        message: 'SELLER can create Products only for the JWT subject',
      })

      await expect(
        createSellerProduct({
          name: 'Unauthorized Product',
          display_price: 100,
        })
      ).rejects.toEqual(
        expect.objectContaining({
          status: 403,
          code: 'UNAUTHORIZED_PRODUCT_ACCESS',
        })
      )
    })

    it('gracefully saves locally when catalog-service is offline (502 Bad Gateway / ECONNREFUSED)', async () => {
      vi.spyOn(clientModule, 'request').mockRejectedValue({
        status: 502,
        code: 'HTTP_ERROR',
        message: 'Bad Gateway: connect ECONNREFUSED 127.0.0.1:8082',
      })

      const product = await createSellerProduct({
        name: 'Offline Fallback Product',
        display_price: 250,
        status: 'ACTIVE',
      })

      expect(product).toBeDefined()
      expect(product.name).toBe('Offline Fallback Product')
      expect(product.id).toMatch(/^prod-/)
    })
  })
})
