import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { request } from './client'

function makeFakeJwt(payload) {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = btoa(JSON.stringify(payload))
  return `${header}.${body}.sig`
}

describe('API client active user UUID resolution', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('attaches X-User-Id from authenticated JWT claims when valid UUID exists', async () => {
    const sellerUuid = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
    const token = makeFakeJwt({ userId: sellerUuid, role: 'SELLER' })
    sessionStorage.setItem('nexus_access_token', token)

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ ok: true }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await request('/seller/dashboard', { method: 'GET' })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [, options] = fetchMock.mock.calls[0]
    expect(options.headers.Authorization).toBe(`Bearer ${token}`)
    expect(options.headers['X-User-Id']).toBe(sellerUuid)
  })

  it('does not fall back to hardcoded seller/admin/buyer UUIDs when stored user has non-UUID id', async () => {
    sessionStorage.setItem(
      'nexus_user',
      JSON.stringify({ id: 'usr-default', role: 'SELLER', email: 'seller@nexus.vn' })
    )

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ ok: true }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await request('/categories', { method: 'GET', skipAuthRedirect: true })

    const [, options] = fetchMock.mock.calls[0]
    expect(options.headers['X-User-Id']).toBeUndefined()
  })

  it('defaults to credentials: "omit" to prevent sending large cookies that cause HTTP 431', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ ok: true }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await request('/search', { method: 'GET', skipAuthRedirect: true })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [, options] = fetchMock.mock.calls[0]
    expect(options.credentials).toBe('omit')
  })

  it('allows overriding credentials when explicitly provided in options', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ ok: true }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await request('/search', { method: 'GET', credentials: 'include', skipAuthRedirect: true })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [, options] = fetchMock.mock.calls[0]
    expect(options.credentials).toBe('include')
  })
})

