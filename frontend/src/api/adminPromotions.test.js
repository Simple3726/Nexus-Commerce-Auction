import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as client from './client'
import {
  normalizeAdminPromotion,
  fetchAdminPromotions,
  createAdminPromotion,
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

    it('normalizes promotion object matching commerce-service schema', () => {
      const raw = {
        id: 'promo-11',
        code: 'SUMMER2026',
        name: 'Summer Mega Sale',
        discount_type: 'PERCENTAGE',
        discount_value: 20,
        min_spend: 50,
        max_cap: 100,
        used_count: 140,
        total_limit: 1000,
        status: 'ACTIVE',
      }

      const promo = normalizeAdminPromotion(raw)
      expect(promo.id).toBe('promo-11')
      expect(promo.code).toBe('SUMMER2026')
      expect(promo.discountType).toBe('PERCENTAGE')
      expect(promo.discountValue).toBe(20)
      expect(promo.minSpend).toBe('$50.00')
      expect(promo.maxCap).toBe('$100.00')
      expect(promo.used).toBe(140)
      expect(promo.limit).toBe(1000)
      expect(promo.status).toBe('ACTIVE')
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
        minSpend: '$100.00',
        maxCap: '$250.00',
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
          minSpend: '$100.00',
          maxCap: '$250.00',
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
          discountType: 'PERCENTAGE',
          discountValue: 30,
          discountLabel: '30% OFF',
          minSpend: '$100.00',
          maxCap: '$250.00',
          limit: 1000,
          status: 'ACTIVE',
          dateRange: 'Starts Today • Ends in 30 Days',
          scope: 'GLOBAL',
          categories: ['All Global Categories'],
          targetAudience: 'All Verified Customers',
        }),
      })

      expect(result.id).toBe('promo-new-30')
      expect(result.code).toBe('WINTER30')
      expect(result.discountValue).toBe(30)
    })
  })
})
