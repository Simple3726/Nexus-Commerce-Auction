import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as client from './client'
import {
  normalizeSellerPromotion,
  fetchSellerPromotions,
  createSellerPromotion,
  updateSellerPromotion,
  deleteSellerPromotion,
  toggleSellerPromotionStatus,
  fetchSellerEligibleProducts,
} from './sellerPromotions'

describe('Seller Promotions API', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  describe('normalizeSellerPromotion', () => {
    it('returns null for nullish input', () => {
      expect(normalizeSellerPromotion(null)).toBeNull()
      expect(normalizeSellerPromotion(undefined)).toBeNull()
    })

    it('normalizes percentage shop voucher with VND formatting', () => {
      const raw = {
        id: 'promo-sel-10',
        code: 'SHOP15',
        name: 'Shop 15% OFF',
        scope_type: 'SHOP_ALL',
        discount_type: 'PERCENTAGE',
        discount_value: 15,
        min_order_value: 300000,
        max_discount_amount: 100000,
        used_count: 50,
        usage_limit_total: 200,
        is_public: true,
        status: 'ACTIVE',
      }

      const p = normalizeSellerPromotion(raw)
      expect(p.id).toBe('promo-sel-10')
      expect(p.code).toBe('SHOP15')
      expect(p.scopeType).toBe('SHOP_ALL')
      expect(p.discountType).toBe('PERCENTAGE')
      expect(p.discountValue).toBe(15)
      expect(p.minSpend).toBe('300.000 đ')
      expect(p.maxCap).toBe('100.000 đ')
      expect(p.usedCount).toBe(50)
      expect(p.usageLimitTotal).toBe(200)
      expect(p.isPublic).toBe(true)
      expect(p.status).toBe('ACTIVE')
    })

    it('normalizes fixed amount product-specific voucher', () => {
      const raw = {
        id: 'promo-sel-20',
        code: 'TECH50K',
        name: 'Giảm 50.000 đ cho sản phẩm công nghệ',
        scope_type: 'SHOP_PRODUCT',
        discount_type: 'FIXED_AMOUNT',
        discount_value: 50000,
        min_order_value: 500000,
        max_discount_amount: null,
        targetProducts: [{ id: 'prd-01', name: 'Smartwatch Pro' }],
      }

      const p = normalizeSellerPromotion(raw)
      expect(p.scopeType).toBe('SHOP_PRODUCT')
      expect(p.discountType).toBe('FIXED_AMOUNT')
      expect(p.discountValue).toBe(50000)
      expect(p.discountLabel).toBe('50.000 đ Flat OFF')
      expect(p.maxCap).toBe('Không giới hạn')
      expect(p.targetProducts).toHaveLength(1)
      expect(p.targetProducts[0].name).toBe('Smartwatch Pro')
    })
  })

  describe('fetchSellerPromotions', () => {
    it('calls GET /seller/promotions and returns normalized promotions', async () => {
      const mockList = [
        { id: 'sel-1', code: 'CODE1', name: 'Promo 1' },
        { id: 'sel-2', code: 'CODE2', name: 'Promo 2' },
      ]
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(mockList)

      const res = await fetchSellerPromotions()
      expect(requestSpy).toHaveBeenCalledWith('/seller/promotions', { method: 'GET' })
      expect(res).toHaveLength(2)
      expect(res[0].code).toBe('CODE1')
    })
  })

  describe('createSellerPromotion', () => {
    it('calls POST /seller/promotions with proper payload', async () => {
      const payload = {
        code: 'TESTNEW',
        name: 'Test Voucher',
        scopeType: 'SHOP_ALL',
        discountType: 'PERCENTAGE',
        discountValue: 20,
        minOrderValue: 200000,
        maxDiscountAmount: 50000,
        usageLimitTotal: 100,
        usageLimitPerUser: 1,
        isPublic: true,
      }

      const mockResponse = {
        id: 'new-sel-id',
        code: 'TESTNEW',
        name: 'Test Voucher',
        discount_value: 20,
      }
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(mockResponse)

      const res = await createSellerPromotion(payload)
      expect(requestSpy).toHaveBeenCalledWith('/seller/promotions', expect.objectContaining({ method: 'POST' }))
      expect(res.code).toBe('TESTNEW')
    })
  })

  describe('updateSellerPromotion', () => {
    it('calls PUT /seller/promotions/:id', async () => {
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({ success: true })
      const res = await updateSellerPromotion('sel-100', { code: 'UPDATE100', discountValue: 25 })
      expect(requestSpy).toHaveBeenCalledWith('/seller/promotions/sel-100', expect.objectContaining({ method: 'PUT' }))
      expect(res.code).toBe('UPDATE100')
    })
  })

  describe('deleteSellerPromotion', () => {
    it('calls DELETE /seller/promotions/:id', async () => {
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({ success: true })
      const res = await deleteSellerPromotion('sel-100')
      expect(requestSpy).toHaveBeenCalledWith('/seller/promotions/sel-100', { method: 'DELETE' })
      expect(res.success).toBe(true)
      expect(res.id).toBe('sel-100')
    })
  })

  describe('toggleSellerPromotionStatus', () => {
    it('calls PATCH /seller/promotions/:id/status', async () => {
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({ success: true })
      const res = await toggleSellerPromotionStatus('sel-100', 'PAUSED')
      expect(requestSpy).toHaveBeenCalledWith('/seller/promotions/sel-100/status', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'PAUSED' }),
      })
      expect(res.status).toBe('PAUSED')
    })
  })

  describe('fetchSellerEligibleProducts', () => {
    it('returns an array of eligible active products', async () => {
      const products = await fetchSellerEligibleProducts()
      expect(Array.isArray(products)).toBe(true)
      expect(products.length).toBeGreaterThan(0)
      expect(products[0]).toHaveProperty('id')
      expect(products[0]).toHaveProperty('name')
      expect(products[0]).toHaveProperty('price')
    })
  })
})
