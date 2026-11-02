import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as client from './client'
import {
  fetchAdminCategoryMappings,
  getAdminCategoryMappingDetail,
  approveAdminCategoryMapping,
  rejectAdminCategoryMapping,
  createAdminCategory,
  toSlug,
  formatCategorySlug,
  resolveCategorySlug,
} from './adminCategories'

describe('Admin Category Mapping APIs (F33 - F36)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('toSlug and formatCategorySlug correctly sanitize Vietnamese diacritics and path prefixes', () => {
    expect(toSlug('Nice Apple')).toBe('nice-apple')
    expect(toSlug('Cate Test')).toBe('cate-test')
    expect(toSlug('Nến thơm cao cấp & Tinh dầu')).toBe('nen-thom-cao-cap-tinh-dau')
    expect(toSlug('Bàn Phím Cơ Custom')).toBe('ban-phim-co-custom')
    expect(toSlug('Đồng Hồ Chronograph Cổ Điển')).toBe('dong-ho-chronograph-co-dien')

    // formatCategorySlug strips prefix paths and falls back
    expect(formatCategorySlug('/store/categories/nice-apple')).toBe('nice-apple')
    expect(formatCategorySlug('/cate-test')).toBe('cate-test')
    expect(formatCategorySlug('cate-test')).toBe('cate-test')
    expect(formatCategorySlug('Nice Apple')).toBe('nice-apple')
    expect(formatCategorySlug('')).toBe('')

    // resolveCategorySlug resolves English category slug and cleans old mismatch
    expect(resolveCategorySlug('/store/categories/cua-hang-am-thanh-tai-nghe', 'Audio & Acoustics Studio')).toBe('audio-acoustics-studio')
    expect(resolveCategorySlug('/store/categories/dong-ho-co', 'đồng hồ cổ')).toBe('dong-ho-co')
    expect(resolveCategorySlug('', 'Keyboards & Accessories Store')).toBe('keyboards-accessories-store')
  })

  it('F33: fetchAdminCategoryMappings calls GET /admin/category-mappings with correct query parameters and populates missing slug', async () => {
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
    expect(result.items[0].slug).toBe('studio-headphones')
  })

  it('F34: getAdminCategoryMappingDetail calls GET /admin/category-mappings/{id} and resolves slug', async () => {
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
    expect(result.slug).toBe('custom-mechanical-keyboards')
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

  it('fetchAdminCategories fetches roots, Level 2 children, and Level 3 terminals', async () => {
    const requestSpy = vi.spyOn(client, 'request').mockImplementation((url) => {
      if (url === '/categories?scope=GLOBAL&limit=100') {
        return Promise.resolve({ items: [{ id: 'root-1', name: 'Electronics', level: 1 }] })
      }
      if (url === '/categories?scope=GLOBAL&parentId=root-1&limit=100') {
        return Promise.resolve({ items: [{ id: 'l2-1', name: 'Phones', parentId: 'root-1', level: 2 }] })
      }
      if (url === '/categories?scope=GLOBAL&parentId=l2-1&limit=100') {
        return Promise.resolve({ items: [{ id: 'l3-1', name: 'Smartphones', parentId: 'l2-1', level: 3 }] })
      }
      return Promise.resolve({ items: [] })
    })

    const { fetchAdminCategories } = await import('./adminCategories')
    const all = await fetchAdminCategories()
    expect(requestSpy).toHaveBeenCalledWith('/categories?scope=GLOBAL&limit=100', { method: 'GET' })
    expect(requestSpy).toHaveBeenCalledWith('/categories?scope=GLOBAL&parentId=root-1&limit=100', { method: 'GET' })
    expect(requestSpy).toHaveBeenCalledWith('/categories?scope=GLOBAL&parentId=l2-1&limit=100', { method: 'GET' })
    expect(all).toHaveLength(3)
  })

  it('updateAdminCategory sends only name and omits parentId', async () => {
    const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({ id: 'cat-1', name: 'New Name' })
    const { updateAdminCategory } = await import('./adminCategories')
    await updateAdminCategory('cat-1', { name: 'New Name' })

    expect(requestSpy).toHaveBeenCalledWith('/admin/categories/cat-1', {
      method: 'PATCH',
      body: JSON.stringify({ name: 'New Name' }),
    })
  })

  it('applyLiveProductCountsToTree accurately sets ruleText and locked status', async () => {
    const { applyLiveProductCountsToTree } = await import('./adminCategories')
    const tree = [
      {
        id: '1',
        name: 'Empty Cat',
        skus: 0,
        children: [],
        locked: false,
      },
      {
        id: '2',
        name: 'Parent Cat',
        skus: 0,
        locked: false,
        children: [
          {
            id: '2-1',
            name: 'Sub Cat',
            skus: 0,
            children: [],
            locked: false,
          },
        ],
      },
    ]

    const result = applyLiveProductCountsToTree(tree, [])
    expect(result[0].ruleText).toBe('Empty • Deletable')
    expect(result[0].locked).toBe(false)
    expect(result[1].ruleText).toBe('Locked • Has Subcategories')
    expect(result[1].locked).toBe(true)
  })

  it('applyLiveProductCountsToTree locks category when store category mappings exist', async () => {
    const { applyLiveProductCountsToTree } = await import('./adminCategories')
    const tree = [
      {
        id: 'cat-mapped',
        name: 'Mapped Category',
        skus: 0,
        children: [],
        locked: false,
      },
    ]
    const storeMappings = [
      {
        id: 'map-1',
        globalCategoryId: 'cat-mapped',
        storeCategoryName: 'Seller Store Cat',
        status: 'APPROVED',
      },
    ]

    const result = applyLiveProductCountsToTree(tree, [], storeMappings)
    expect(result[0].hasStoreMappings).toBe(true)
    expect(result[0].locked).toBe(true)
    expect(result[0].ruleText).toBe('Locked • Has Store Mappings')
  })

  it('deleteAdminCategory sends DELETE request to /admin/categories/:id', async () => {
    const requestSpy = vi.spyOn(client, 'request').mockResolvedValue({})
    const { deleteAdminCategory } = await import('./adminCategories')
    await deleteAdminCategory('cat-purge-1')

    expect(requestSpy).toHaveBeenCalledWith('/admin/categories/cat-purge-1', {
      method: 'DELETE',
    })
  })

  it('createAdminCategory sends POST /admin/categories with name, parentId, and scope', async () => {
    const newCategoryPayload = {
      name: 'Mechanical Keyboards & Peripherals',
      parentId: '00000000-0000-0000-0000-000000000003',
      scope: 'GLOBAL',
    }
    const mockCreatedResponse = {
      id: '00000000-0000-4000-8000-000000000099',
      name: 'Mechanical Keyboards & Peripherals',
      slug: '/mechanical-keyboards-peripherals',
      parentId: '00000000-0000-0000-0000-000000000003',
      scope: 'GLOBAL',
      level: 2,
      createdAt: '2026-10-28T04:00:00.000Z',
    }

    const requestSpy = vi.spyOn(client, 'request').mockResolvedValue(mockCreatedResponse)

    const result = await createAdminCategory(newCategoryPayload)

    expect(requestSpy).toHaveBeenCalledWith('/admin/categories', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Mechanical Keyboards & Peripherals',
        parentId: '00000000-0000-0000-0000-000000000003',
        scope: 'GLOBAL',
      }),
    })
    expect(result.id).toBe('00000000-0000-4000-8000-000000000099')
    expect(result.name).toBe('Mechanical Keyboards & Peripherals')
  })

  it('createAdminCategory falls back to mock category object when request fails (offline fallback)', async () => {
    vi.spyOn(client, 'request').mockRejectedValue({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Network offline',
    })

    const result = await createAdminCategory({
      name: 'Smart Wearables & Audio',
      parentId: null,
      scope: 'GLOBAL',
    })

    expect(result).toBeDefined()
    expect(result.name).toBe('Smart Wearables & Audio')
    expect(result.scope).toBe('GLOBAL')
    expect(result.parentId).toBeNull()
    expect(result.id).toBeDefined()
    expect(result.slug).toBe('/smart-wearables-audio')
    expect(result.locked).toBe(false)
    expect(result.ruleText).toBe('Empty • Deletable')
  })
})

