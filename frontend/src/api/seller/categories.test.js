import { describe, it, expect, vi, beforeEach } from 'vitest'
import * as clientModule from '../client'
import * as categoriesApi from './categories'

describe('seller categories API UUID resolution', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.restoreAllMocks()
  })

  it('does not export DEFAULT_SELLER_UUID', () => {
    expect('DEFAULT_SELLER_UUID' in categoriesApi).toBe(false)
  })

  it('uses authenticated seller UUID without hardcoded fallback retries', async () => {
    const sellerUuid = '99999999-8888-4777-8666-555555555555'
    sessionStorage.setItem(
      'nexus_user',
      JSON.stringify({ id: sellerUuid, role: 'SELLER', email: 'shop@nexus.vn' })
    )

    const reqSpy = vi.spyOn(clientModule, 'request').mockImplementation(async (path) => {
      if (path.startsWith('/categories?scope=STORE')) {
        return { items: [] }
      }
      if (path.startsWith('/seller/categories')) {
        return {
          items: [
            {
              id: 'cat-1',
              name: 'Watches',
              slug: 'watches',
              globalCategoryId: '22222222-2222-4222-8222-222222222222',
              status: 'APPROVED',
              sellerId: sellerUuid,
            },
          ],
        }
      }
      return { items: [] }
    })

    const result = await categoriesApi.getSellerStoreCategories()

    const calledPaths = reqSpy.mock.calls.map((c) => c[0])
    expect(calledPaths).toContain(`/categories?scope=STORE&sellerId=${sellerUuid}`)
    expect(calledPaths).toContain('/seller/categories?status=ALL&limit=100')
    expect(
      calledPaths.some((p) => p.includes('18f6fc85-5060-4e71-bfec-7754443e1922'))
    ).toBe(false)
    expect(
      calledPaths.some((p) => p.includes('33333333-3333-4333-8333-333333333333'))
    ).toBe(false)
    expect(result.some((c) => c.id === 'cat-1')).toBe(true)
  })

  it('skips STORE query with hardcoded UUID when no authenticated seller UUID exists', async () => {
    const reqSpy = vi.spyOn(clientModule, 'request').mockImplementation(async () => ({ items: [] }))

    await categoriesApi.getSellerStoreCategories()

    const calledPaths = reqSpy.mock.calls.map((c) => c[0])
    expect(calledPaths.some((p) => p.startsWith('/categories?scope=STORE'))).toBe(false)
    expect(calledPaths).toContain('/seller/categories?status=ALL&limit=100')
  })
})

