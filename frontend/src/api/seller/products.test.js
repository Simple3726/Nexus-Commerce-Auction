import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getActiveSellerId,
  resolveCategoryId,
  createSellerProduct,
  createProductVariant,
  getProductVariants,
  updateProductVariant,
  deleteProductVariant,
  formatVariantPayload,
  detectProductType,
  DEFAULT_CATEGORY_UUID,
  DEFAULT_SELLER_UUID,
  getFulfillmentInventory,
} from './products'
import * as authUtils from '../../utils/auth'
import * as clientModule from '../client'

describe('seller/products API security and payload resolution', () => {
  describe('formatVariantPayload', () => {
    it('normalizes variant fields, calculates numbers, and filters empty attributes', () => {
      const payload = formatVariantPayload({
        sku: ' NX-TEST-001 ',
        variantName: ' Black 128GB ',
        price: '7500000',
        initialStock: '20',
        status: 'ACTIVE',
        attributes: [
          { attributeId: 'a3333333-4444-5555-6666-777777777777', value: 'Black' },
          { attributeId: 'a4444444-4444-5555-6666-777777777777', value: 'None' },
        ],
      })
      expect(payload).toEqual({
        sku: 'NX-TEST-001',
        variantName: 'Black 128GB',
        price: 7500000,
        status: 'ACTIVE',
        initialStock: 20,
        attributes: [
          { attributeId: 'a3333333-4444-5555-6666-777777777777', value: 'Black' },
        ],
      })
    })
  })

  describe('detectProductType', () => {
    it('detects smartphone/tablet from title or category and suggests color, storage, ram', () => {
      const res = detectProductType('iPhone 15 Pro Max 256GB', 'Smartphones')
      expect(res.type).toBe('phone')
      expect(res.label).toBe('Smartphone / Tablet')
      const names = res.suggestedAttributes.map((a) => a.name)
      expect(names).toContain('Color')
      expect(names).toContain('Storage')
      expect(names).toContain('RAM')
    })

    it('detects laptop/computer and suggests appropriate specs', () => {
      const res = detectProductType('MacBook Pro M3 14-inch', 'Laptops')
      expect(res.type).toBe('laptop')
      const names = res.suggestedAttributes.map((a) => a.name)
      expect(names).toContain('Color')
      expect(names).toContain('Storage / SSD')
      expect(names).toContain('RAM')
    })

    it('detects footwear/shoes and suggests shoe size and color', () => {
      const res = detectProductType('Nike Air Jordan 1 Retro High OG', 'Shoes')
      expect(res.type).toBe('shoes')
      const names = res.suggestedAttributes.map((a) => a.name)
      expect(names).toContain('Size')
      expect(names).toContain('Color')
    })

    it('detects apparel/fashion and suggests size, color, material', () => {
      const res = detectProductType('Áo hoodie nỉ bông oversized', 'Thời trang nam')
      expect(res.type).toBe('fashion')
      const names = res.suggestedAttributes.map((a) => a.name)
      expect(names).toContain('Size')
      expect(names).toContain('Color')
      expect(names).toContain('Material')
    })

    it('detects audio and sound gear and suggests color and edition', () => {
      const res = detectProductType('Sony WH-1000XM5 Wireless Headphones', 'Audio')
      expect(res.type).toBe('audio')
      const names = res.suggestedAttributes.map((a) => a.name)
      expect(names).toContain('Color')
      expect(names).toContain('Edition / Connectivity')
    })

    it('returns general product fallback for unrecognized titles', () => {
      const res = detectProductType('Random Artisan Wooden Trinket', 'Collectibles')
      expect(res.type).toBe('general')
      const names = res.suggestedAttributes.map((a) => a.name)
      expect(names).toContain('Color')
      expect(names).toContain('Size')
      expect(names).toContain('Capacity / Storage')
    })
  })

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

    it('maps variants properly into createSellerProduct payload', async () => {
      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue({
        id: 'mock-product-123',
      })

      await createSellerProduct({
        name: 'Product with Variants',
        display_price: 500000,
        variants: [
          {
            sku: '  NX-VAR-1  ',
            variant_name: 'Bản Đen 64GB',
            price: '500000',
            status: 'ACTIVE',
            stock: '15',
            attributes: [{ name: 'Color', value: 'Black' }],
          },
          {
            sku: 'NX-VAR-2',
            variantName: 'Bản Trắng 128GB',
            price: 650000,
            status: 'INACTIVE',
            initialStock: 25,
            attributes: [{ name: 'Color', value: 'White' }],
          },
        ],
      })

      const sentPayload = JSON.parse(requestSpy.mock.calls[0][1].body)
      expect(sentPayload.variants).toHaveLength(2)
      expect(sentPayload.variants[0]).toEqual({
        sku: 'NX-VAR-1',
        variantName: 'Bản Đen 64GB',
        price: 500000,
        status: 'ACTIVE',
        initialStock: 15,
        attributes: [{ name: 'Color', value: 'Black' }],
      })
      expect(sentPayload.variants[1]).toEqual({
        sku: 'NX-VAR-2',
        variantName: 'Bản Trắng 128GB',
        price: 650000,
        status: 'INACTIVE',
        initialStock: 25,
        attributes: [{ name: 'Color', value: 'White' }],
      })
    })
  })

  describe('standalone variant APIs', () => {
    it('calls POST /products/:id/variants with normalized payload', async () => {
      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue({
        id: 'var-999',
        sku: 'NX-NEW-VAR',
      })

      const res = await createProductVariant('prod-123', {
        sku: '  NX-NEW-VAR  ',
        variant_name: 'Silver Edition',
        price: '300000',
        stock: '10',
        attributes: [{ name: 'Finish', value: 'Silver' }],
      })

      expect(requestSpy).toHaveBeenCalledWith(
        '/products/prod-123/variants',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            sku: 'NX-NEW-VAR',
            variantName: 'Silver Edition',
            price: 300000,
            status: 'ACTIVE',
            initialStock: 10,
            attributes: [{ name: 'Finish', value: 'Silver' }],
          }),
        })
      )
      expect(res.id).toBe('var-999')
    })

    it('calls GET /products/:id/variants and returns array of variants', async () => {
      vi.spyOn(clientModule, 'request').mockResolvedValue({
        items: [
          { id: 'var-1', sku: 'SKU-1', variantName: 'V1', price: 100 },
          { id: 'var-2', sku: 'SKU-2', variantName: 'V2', price: 200 },
        ],
      })

      const variants = await getProductVariants('prod-123')
      expect(variants).toHaveLength(2)
      expect(variants[0].sku).toBe('SKU-1')
    })

    it('calls PATCH /products/:id/variants/:variantId', async () => {
      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue({
        id: 'var-1',
        status: 'INACTIVE',
      })

      await updateProductVariant('prod-123', 'var-1', {
        status: 'INACTIVE',
        price: '450000',
      })

      expect(requestSpy.mock.calls[0][0]).toBe('/products/prod-123/variants/var-1')
      expect(requestSpy.mock.calls[0][1].method).toBe('PATCH')
      expect(JSON.parse(requestSpy.mock.calls[0][1].body)).toEqual({
        status: 'INACTIVE',
        price: 450000,
      })
    })

    it('calls DELETE /products/:id/variants/:variantId', async () => {
      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue(true)

      const res = await deleteProductVariant('prod-123', 'var-1')
      expect(requestSpy).toHaveBeenCalledWith(
        '/products/prod-123/variants/var-1',
        expect.objectContaining({ method: 'DELETE' })
      )
      expect(res).toBe(true)
    })

    it('queries fulfillment inventory with fallback', async () => {
      vi.spyOn(clientModule, 'request').mockResolvedValue({
        quantity_available: 42,
        warehouse: 'WH_HANOI',
      })

      const inv = await getFulfillmentInventory('var-1')
      expect(inv.quantity_available).toBe(42)
      expect(inv.status).toBe('IN_STOCK')
    })
  })

    it('sends correctly formatted variants with initialStock and attributes in batch creation', async () => {
      const mockSellerId = '44444444-5555-6666-7777-888888888888'
      const mockCategoryId = '11112222-3333-4444-5555-666677778888'
      vi.spyOn(authUtils, 'getAuthUser').mockReturnValue({
        id: mockSellerId,
        role: 'SELLER',
      })

      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue({
        id: '9a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d',
        status: 'DRAFT',
      })

      await createSellerProduct({
        name: 'Tai nghe Sony WH-1000XM5',
        category_id: mockCategoryId,
        displayPrice: 7500000,
        variants: [
          {
            sku: 'NX-SONY-BLK-001',
            variantName: 'Màu Đen (Black)',
            price: 7500000,
            status: 'ACTIVE',
            initialStock: 20,
            attributes: [
              {
                attributeId: 'a3333333-4444-5555-6666-777777777777',
                value: 'Black',
              },
            ],
          },
          {
            sku: 'NX-SONY-SLV-002',
            variant_name: 'Màu Bạc (Silver)',
            price: 7800000,
            status: 'ACTIVE',
            quantity: 15,
            attributes: [
              {
                attribute_id: 'a3333333-4444-5555-6666-777777777777',
                value: 'Silver',
              },
            ],
          },
        ],
      })

      const sentPayload = JSON.parse(requestSpy.mock.calls[0][1].body)
      expect(sentPayload.variants).toEqual([
        {
          sku: 'NX-SONY-BLK-001',
          variantName: 'Màu Đen (Black)',
          price: 7500000,
          status: 'ACTIVE',
          initialStock: 20,
          attributes: [
            {
              attributeId: 'a3333333-4444-5555-6666-777777777777',
              value: 'Black',
            },
          ],
        },
        {
          sku: 'NX-SONY-SLV-002',
          variantName: 'Màu Bạc (Silver)',
          price: 7800000,
          status: 'ACTIVE',
          initialStock: 15,
          attributes: [
            {
              attributeId: 'a3333333-4444-5555-6666-777777777777',
              value: 'Silver',
            },
          ],
        },
      ])
    })

    it('auto-assigns displayPrice to min(variants[].price) if displayPrice is not provided', async () => {
      const mockSellerId = '44444444-5555-6666-7777-888888888888'
      vi.spyOn(authUtils, 'getAuthUser').mockReturnValue({
        id: mockSellerId,
        role: 'SELLER',
      })

      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue({
        id: '9a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d',
      })

      await createSellerProduct({
        name: 'Tai nghe Sony WH-1000XM5',
        variants: [
          { sku: 'NX-V1', variantName: 'Var 1', price: 8000000 },
          { sku: 'NX-V2', variantName: 'Var 2', price: 7200000 },
        ],
      })

      const sentPayload = JSON.parse(requestSpy.mock.calls[0][1].body)
      expect(sentPayload.displayPrice).toBe(7200000)
    })

    it('throws custom error when backend responds with CAT_VARIANT_SKU_DUPLICATE', async () => {
      vi.spyOn(clientModule, 'request').mockRejectedValue({
        status: 409,
        code: 'CAT_VARIANT_SKU_DUPLICATE',
        message: "SKU 'NX-SONY-BLK-001' already exists in the system",
      })

      await expect(
        createSellerProduct({
          name: 'Duplicate SKU Product',
          variants: [{ sku: 'NX-SONY-BLK-001', variantName: 'Black', price: 100 }],
        })
      ).rejects.toEqual(
        expect.objectContaining({
          status: 409,
          code: 'CAT_VARIANT_SKU_DUPLICATE',
        })
      )
    })

    it('throws custom error when backend responds with CAT_VARIANT_COMBINATION_DUPLICATE', async () => {
      vi.spyOn(clientModule, 'request').mockRejectedValue({
        status: 409,
        code: 'CAT_VARIANT_COMBINATION_DUPLICATE',
        message: 'Tổ hợp thuộc tính đã tồn tại',
      })

      await expect(
        createSellerProduct({
          name: 'Duplicate Combo Product',
          variants: [{ sku: 'NX-01', variantName: 'Black', price: 100 }],
        })
      ).rejects.toEqual(
        expect.objectContaining({
          status: 409,
          code: 'CAT_VARIANT_COMBINATION_DUPLICATE',
        })
      )
    })
  })

  describe('Product Variant CRUD APIs (API 2, 3, 4, 5)', () => {
    const mockProductId = '9a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d'
    const mockVariantId = 'f8e7d6c5-b4a3-4210-9f8e-7d6c5b4a3210'

    it('createProductVariant (API 2) sends POST /products/{productId}/variants with correct schema', async () => {
      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue({
        data: {
          id: mockVariantId,
          sku: 'NX-SONY-BLU-003',
          variantName: 'Màu Xanh Midnight',
          price: 8200000,
          status: 'ACTIVE',
          initialStock: 10,
        },
      })

      const res = await createProductVariant(mockProductId, {
        sku: 'NX-SONY-BLU-003',
        variantName: 'Màu Xanh Midnight',
        price: 8200000,
        status: 'ACTIVE',
        initialStock: 10,
        attributes: [
          {
            attributeId: 'a3333333-4444-5555-6666-777777777777',
            value: 'Midnight Blue',
          },
        ],
      })

      expect(requestSpy).toHaveBeenCalledWith(`/products/${mockProductId}/variants`, {
        method: 'POST',
        body: JSON.stringify({
          sku: 'NX-SONY-BLU-003',
          variantName: 'Màu Xanh Midnight',
          price: 8200000,
          status: 'ACTIVE',
          initialStock: 10,
          attributes: [
            {
              attributeId: 'a3333333-4444-5555-6666-777777777777',
              value: 'Midnight Blue',
            },
          ],
        }),
      })
      expect(res.id).toBe(mockVariantId)
    })

    it('getProductVariants (API 3) sends GET /products/{productId}/variants', async () => {
      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue({
        data: [
          {
            id: mockVariantId,
            sku: 'NX-SONY-BLK-001',
            variantName: 'Màu Đen (Black)',
            price: 7500000,
            status: 'ACTIVE',
          },
        ],
      })

      const res = await getProductVariants(mockProductId, 'ACTIVE')
      expect(requestSpy).toHaveBeenCalledWith(`/products/${mockProductId}/variants?status=ACTIVE`, {
        method: 'GET',
      })
      expect(res).toHaveLength(1)
    })

    it('updateProductVariant (API 4) sends PATCH /products/{productId}/variants/{variantId} without stock', async () => {
      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue({
        data: {
          id: mockVariantId,
          variantName: 'Màu Đen Nhám (Matte Black)',
          price: 7600000,
          status: 'ACTIVE',
        },
      })

      await updateProductVariant(mockProductId, mockVariantId, {
        variantName: 'Màu Đen Nhám (Matte Black)',
        price: 7600000,
        status: 'ACTIVE',
        stock: 50, // Should be omitted per specification!
        attributes: [
          {
            attributeId: 'a3333333-4444-5555-6666-777777777777',
            value: 'Matte Black',
          },
        ],
      })

      const patchCall = requestSpy.mock.calls[0]
      expect(patchCall[0]).toBe(`/products/${mockProductId}/variants/${mockVariantId}`)
      const sentPayload = JSON.parse(patchCall[1].body)
      expect(sentPayload.variantName).toBe('Màu Đen Nhám (Matte Black)')
      expect(sentPayload.price).toBe(7600000)
      expect(sentPayload.status).toBe('ACTIVE')
      expect(sentPayload.stock).toBeUndefined()
      expect(sentPayload.initialStock).toBeUndefined()
    })

    it('deleteProductVariant (API 5) sends DELETE /products/{productId}/variants/{variantId}', async () => {
      const requestSpy = vi.spyOn(clientModule, 'request').mockResolvedValue({
        success: true,
      })

      await deleteProductVariant(mockProductId, mockVariantId)
      expect(requestSpy).toHaveBeenCalledWith(`/products/${mockProductId}/variants/${mockVariantId}`, {
        method: 'DELETE',
      })
    })

})
