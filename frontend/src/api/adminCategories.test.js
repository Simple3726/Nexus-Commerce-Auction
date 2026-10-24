import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as client from './client'
import {
  fetchAdminCategoryMappings,
  getAdminCategoryMappingDetail,
  approveAdminCategoryMapping,
  rejectAdminCategoryMapping,
} from './adminCategories'

describe('Admin Category Mapping APIs (F33 - F36)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('F33: fetchAdminCategoryMappings calls GET /admin/category-mappings with correct query parameters', async () => {
    const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({
      items: [
        { id: 'cat-uuid-1', storeCategoryName: 'Studio Headphones', status: 'PENDING' },
      ],
      total: 1,
    })

    const result = await fetchAdminCategoryMappings({ status: 'PENDING', page: 2, limit: 10 })

    expect(requestSpy).toHaveBeenCalledWith(
      '/admin/category-mappings?status=PENDING&page=2&limit=10',
      { method: 'GET' }
    )
    expect(result.items).toHaveLength(1)
  })

  it('F34: getAdminCategoryMappingDetail calls GET /admin/category-mappings/{id}', async () => {
    const storeCategoryId = '7f000001-926d-1bf9-8192-6da5e82b0051'
    const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({
      id: storeCategoryId,
      name: 'Custom Mechanical Keyboards',
      globalCategoryId: 'c2b3c4d5-e6f7-8a9b-0c1d-2e3f4a5b6c7d',
      status: 'PENDING',
    })

    const result = await getAdminCategoryMappingDetail(storeCategoryId)

    expect(requestSpy).toHaveBeenCalledWith(
      `/admin/category-mappings/${storeCategoryId}`,
      { method: 'GET' }
    )
    expect(result.name).toBe('Custom Mechanical Keyboards')
  })

  it('F35: approveAdminCategoryMapping sends complete Add Category form data JSON to service', async () => {
    const storeCategoryId = '7f000001-926d-1bf9-8192-6da5e82b0051'
    const categoryFormData = {
      name: 'Studio Reference Headphones',
      slug: 'studio-reference-headphones',
      globalCategoryId: '22222222-2222-4222-8222-222222222222',
      description: 'High-fidelity planar magnetic headphones for studio mixing.',
      suggestedTypes: ['Open-Back', 'Studio Monitor', 'Planar Magnetic'],
      sellerId: '33333333-3333-4333-8333-333333333333',
      reason: 'Valid category and complies with platform taxonomy guidelines.',
    }

    const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({
      storeCategoryId,
      globalCategoryId: categoryFormData.globalCategoryId,
      status: 'APPROVED',
    })

    const result = await approveAdminCategoryMapping(storeCategoryId, categoryFormData)

    expect(requestSpy).toHaveBeenCalledWith(
      `/admin/category-mappings/${storeCategoryId}/approve`,
      {
        method: 'POST',
        body: JSON.stringify({
          globalCategoryId: '22222222-2222-4222-8222-222222222222',
          reason: 'Valid category and complies with platform taxonomy guidelines.',
          decision: 'APPROVE',
          storeCategoryId,
          name: 'Studio Reference Headphones',
          slug: 'studio-reference-headphones',
          description: 'High-fidelity planar magnetic headphones for studio mixing.',
          suggestedTypes: ['Open-Back', 'Studio Monitor', 'Planar Magnetic'],
          sellerId: '33333333-3333-4333-8333-333333333333',
        }),
      }
    )
    expect(result.status).toBe('APPROVED')
  })

  it('F36: rejectAdminCategoryMapping sends complete Add Category form data JSON to service', async () => {
    const storeCategoryId = '7f000001-926d-1bf9-8192-6da5e82b0052'
    const categoryFormData = {
      name: 'Cheap Unbranded Knickknacks',
      slug: 'cheap-unbranded-knickknacks',
      globalCategoryId: '22222222-2222-4222-8222-222222222222',
      description: 'Generic items not meeting quality criteria.',
      suggestedTypes: ['Low-End', 'Misc'],
      sellerId: '33333333-3333-4333-8333-333333333377',
      reason: 'Rejected: Does not meet platform minimum quality standards.',
    }

    const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({
      storeCategoryId,
      globalCategoryId: categoryFormData.globalCategoryId,
      status: 'REJECTED',
    })

    const result = await rejectAdminCategoryMapping(storeCategoryId, categoryFormData)

    expect(requestSpy).toHaveBeenCalledWith(
      `/admin/category-mappings/${storeCategoryId}/reject`,
      {
        method: 'POST',
        body: JSON.stringify({
          reason: 'Rejected: Does not meet platform minimum quality standards.',
          decision: 'REJECT',
          storeCategoryId,
          globalCategoryId: '22222222-2222-4222-8222-222222222222',
          name: 'Cheap Unbranded Knickknacks',
          slug: 'cheap-unbranded-knickknacks',
          description: 'Generic items not meeting quality criteria.',
          suggestedTypes: ['Low-End', 'Misc'],
          sellerId: '33333333-3333-4333-8333-333333333377',
        }),
      }
    )
    expect(result.status).toBe('REJECTED')
  })
})

