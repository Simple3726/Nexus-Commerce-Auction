import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as client from './client'
import {
  normalizeAdminPromotion,
  fetchAdminPromotions,
  createAdminPromotion,
  updateAdminPromotion,
  deleteAdminPromotion,
  toggleAdminPromotionStatus,
} from './adminPromotions'

describe('Admin Promotions API', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  describe('normalizeAdminPromotion', () => {
    it('returns null for nullish input', () => {
      expect(normalizeAdminPromotion(null)).toBeNull()
      expect(normalizeAdminPromotion(undefined)).toBeNull()
    })

    it('normalizes promotion object matching commerce-service schema with VND currency', () => {
      const raw = {
        id: 'promo-11',
        code: 'SUMMER2026',
        name: 'Summer Mega Sale',
        discount_type: 'PERCENTAGE',
        discount_value: 20,
        min_spend: 200000,
        max_cap: 50000,
        used_count: 140,
        total_limit: 1000,
        status: 'ACTIVE',
      }

      const promo = normalizeAdminPromotion(raw)
      expect(promo.id).toBe('promo-11')
      expect(promo.code).toBe('SUMMER2026')
      expect(promo.discountType).toBe('PERCENTAGE')
      expect(promo.discountValue).toBe(20)
      expect(promo.minSpend).toBe('200.000 đ')
      expect(promo.maxCap).toBe('50.000 đ')
      expect(promo.used).toBe(140)
      expect(promo.limit).toBe(1000)
      expect(promo.status).toBe('ACTIVE')
      expect(promo.scope).toBe('GLOBAL')
    })

    it('normalizes shipping voucher with shipping options', () => {
      const raw = {
        id: 'promo-ship-1',
        code: 'FREESHIP',
        name: 'Free Shipping Voucher',
        scope: 'SHIPPING',
        discountType: 'FREE_SHIPPING',
        freeShipType: 'FULL',
        carrier: 'WHITE_GLOVE',
        maxShippingDiscount: 30000,
      }

      const promo = normalizeAdminPromotion(raw)
      expect(promo.scope).toBe('SHIPPING')
      expect(promo.discountType).toBe('FREE_SHIPPING')
      expect(promo.shippingOptions.carrier).toBe('WHITE_GLOVE')
      expect(promo.shippingOptions.freeShipType).toBe('FULL')
      expect(promo.shippingOptions.maxShippingDiscount).toBe(30000)
      expect(promo.discountLabel).toBe('Miễn phí vận chuyển (Free Ship)')
    })

    it('normalizes category-specific voucher with target category IDs', () => {
      const raw = {
        id: 'promo-cat-1',
        code: 'WATCHES15',
        name: 'Watches Discount',
        scope: 'CATEGORY',
        discountType: 'PERCENTAGE',
        discountValue: 15,
        categoryIds: ['cat-001', 'cat-002'],
        categoryNames: ['Haute Horology', 'Smart Watches'],
      }

      const promo = normalizeAdminPromotion(raw)
      expect(promo.scope).toBe('CATEGORY')
      expect(promo.discountValue).toBe(15)
      expect(promo.categoryTargets.categoryIds).toEqual(['cat-001', 'cat-002'])
      expect(promo.categoryTargets.categoryNames).toEqual(['Haute Horology', 'Smart Watches'])
      expect(promo.discountLabel).toBe('15% OFF')
    })
  })

  describe('fetchAdminPromotions', () => {
    it('calls GET /admin/promotions and returns normalized promotions', async () => {
      const mockList = [
        { id: 'promo-1', code: 'FALL10', name: 'Fall 10%' },
        { id: 'promo-2', code: 'VIP25', name: 'VIP 25%' },
      ]

      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(mockList)

      const result = await fetchAdminPromotions()
      expect(requestSpy).toHaveBeenCalledWith('/admin/promotions', { method: 'GET' })
      expect(result).toHaveLength(2)
      expect(result[0].code).toBe('FALL10')
      expect(result[1].code).toBe('VIP25')
    })
  })

  describe('createAdminPromotion', () => {
    it('calls POST /admin/promotions with promotion payload and returns normalized promotion', async () => {
      const payload = {
        code: 'WINTER30',
        name: 'Winter Holiday Special',
        discountType: 'PERCENTAGE',
        discountValue: 30,
        discountLabel: '30% OFF',
        minSpend: 200000,
        maxCap: 50000,
        limit: 1000,
      }

      const mockResponse = {
        data: {
          id: 'promo-new-30',
          code: 'WINTER30',
          name: 'Winter Holiday Special',
          discountType: 'PERCENTAGE',
          discountValue: 30,
          discountLabel: '30% OFF',
          minSpend: 200000,
          maxCap: 50000,
          limit: 1000,
          used: 0,
          status: 'ACTIVE',
        },
      }

      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(mockResponse)

      const result = await createAdminPromotion(payload)

      expect(requestSpy).toHaveBeenCalledWith('/admin/promotions', {
        method: 'POST',
        body: JSON.stringify({
          code: 'WINTER30',
          name: 'Winter Holiday Special',
          description: 'Voucher ưu đãi dành cho khách hàng xác thực.',
          discountType: 'PERCENTAGE',
          discountValue: 30,
          discountLabel: '30% OFF',
          minSpend: '200.000 đ',
          maxCap: '50.000 đ',
          limit: 1000,
          status: 'ACTIVE',
          dateRange: 'Bắt đầu hôm nay • Hạn 30 ngày',
          scope: 'GLOBAL',
          categories: ['Tất cả Danh mục Toàn sàn'],
          categoryIds: [],
          categoryNames: [],
          shippingOptions: {
            carrier: 'ALL',
            freeShipType: 'FULL',
            maxShippingDiscount: 30000,
          },
          targetAudience: 'Tất cả khách hàng xác thực',
          audience: 'all',
        }),
      })

      expect(result.id).toBe('promo-new-30')
      expect(result.code).toBe('WINTER30')
      expect(result.discountValue).toBe(30)
    })
  })

  describe('updateAdminPromotion', () => {
    it('calls PUT /admin/promotions/:id and returns updated normalized promotion', async () => {
      const payload = {
        code: 'WINTER35',
        name: 'Updated Winter Special',
        discountValue: 35,
        status: 'ACTIVE',
      }

      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({ success: true })

      const result = await updateAdminPromotion('promo-123', payload)

      expect(requestSpy).toHaveBeenCalledWith(
        '/admin/promotions/promo-123',
        expect.objectContaining({
          method: 'PUT',
        })
      )
      expect(result.id).toBe('promo-123')
      expect(result.code).toBe('WINTER35')
      expect(result.discountValue).toBe(35)
    })
  })

  describe('deleteAdminPromotion', () => {
    it('calls DELETE /admin/promotions/:id', async () => {
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({ success: true })

      const result = await deleteAdminPromotion('promo-123')

      expect(requestSpy).toHaveBeenCalledWith('/admin/promotions/promo-123', {
        method: 'DELETE',
      })
      expect(result.id).toBe('promo-123')
      expect(result.success).toBe(true)
    })
  })

  describe('toggleAdminPromotionStatus', () => {
    it('calls PATCH /admin/promotions/:id/status with new status', async () => {
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({ success: true })

      const result = await toggleAdminPromotionStatus('promo-123', 'PAUSED')

      expect(requestSpy).toHaveBeenCalledWith('/admin/promotions/promo-123/status', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'PAUSED' }),
      })
      expect(result.status).toBe('PAUSED')
      expect(result.success).toBe(true)
    })
  })
})
