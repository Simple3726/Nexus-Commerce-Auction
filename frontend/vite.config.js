/* global process */
import { Buffer } from 'node:buffer'
import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const STORE_FILE = path.resolve(__dirname, '.category_mappings_store.json')

function loadMappings() {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const data = fs.readFileSync(STORE_FILE, 'utf-8')
      return JSON.parse(data)
    }
  } catch (err) {
    console.error('Failed to read mappings store:', err)
  }
  return []
}

function saveMappings(items) {
  try {
    fs.writeFileSync(STORE_FILE, JSON.stringify(items, null, 2), 'utf-8')
  } catch (err) {
    console.error('Failed to write mappings store:', err)
  }
}

const CATEGORIES_STORE_FILE = path.resolve(__dirname, '.categories_store.json')

function loadCategories() {
  try {
    if (fs.existsSync(CATEGORIES_STORE_FILE)) {
      const data = fs.readFileSync(CATEGORIES_STORE_FILE, 'utf-8')
      const parsed = JSON.parse(data)
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch (err) {
    console.error('Failed to read categories store:', err)
  }
  return []
}


function toSlug(str) {
  if (!str) return ''
  return String(str)
    .toLowerCase()
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function saveCategories(items) {
  try {
    fs.writeFileSync(CATEGORIES_STORE_FILE, JSON.stringify(items, null, 2), 'utf-8')
  } catch (err) {
    console.error('Failed to write categories store:', err)
  }
}

const ADDRESSES_STORE_FILE = path.resolve(__dirname, '.user_addresses_store.json')

function loadAddresses() {
  try {
    if (fs.existsSync(ADDRESSES_STORE_FILE)) {
      const data = fs.readFileSync(ADDRESSES_STORE_FILE, 'utf-8')
      const parsed = JSON.parse(data)
      if (Array.isArray(parsed)) return parsed
    }
  } catch (err) {
    console.error('Failed to read addresses store:', err)
  }
  return []
}

function saveAddresses(items) {
  try {
    fs.writeFileSync(ADDRESSES_STORE_FILE, JSON.stringify(items, null, 2), 'utf-8')
  } catch (err) {
    console.error('Failed to write addresses store:', err)
  }
}

function readRawBodyBuffer(req) {
  if (req._cachedRawBodyBuffer !== undefined) {
    return Promise.resolve(req._cachedRawBodyBuffer)
  }
  return new Promise((resolve) => {
    const chunks = []
    req.on('data', (chunk) => {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
    })
    req.on('end', () => {
      req._cachedRawBodyBuffer = Buffer.concat(chunks)
      resolve(req._cachedRawBodyBuffer)
    })
  })
}

async function readRawBody(req) {
  const buf = await readRawBodyBuffer(req)
  return buf.toString('utf-8')
}

async function readJsonBody(req) {
  const raw = await readRawBody(req)
  try {
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function sendJson(res, statusCode, data) {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(data))
}

const categoryMappingSyncPlugin = () => ({
  name: 'category-mappings-sync',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      const rawUrl = req.url || ''
      const [pathname, search] = rawUrl.split('?')
      const searchParams = new URLSearchParams(search || '')

      const CATALOG_TARGET = process.env.VITE_CATALOG_SERVICE_URL || 'http://localhost:8082'

      // ==========================================
      // Mock API for "+ New Category" button
      // POST /api/v1/admin/categories or /api/v1/categories
      // ==========================================
      if ((pathname === '/api/v1/admin/categories' || pathname === '/api/v1/categories') && req.method === 'POST') {
        const body = await readJsonBody(req)
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          const backendRes = await fetch(`${CATALOG_TARGET}${rawUrl}`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
          })
          if (backendRes.ok) {
            const data = await backendRes.json()
            return sendJson(res, backendRes.status, data)
          }
        } catch {
          // Catalog service offline -> fallback to local mock store
        }

        const categories = loadCategories()
        const parentId = body.parentId || null
        const parentNode = parentId ? categories.find((c) => String(c.id) === String(parentId)) : null
        const calculatedLevel = parentNode ? Math.min((Number(parentNode.level) || 1) + 1, 3) : 1

        const name = (body.name || '').trim() || 'New Category'
        const rawSlug = body.slug ? String(body.slug).replace(/^\/?(?:store\/categories\/)?/, '').replace(/^\/+/, '') : toSlug(name)
        const slug = `/${rawSlug}`

        const id =
          body.id ||
          (typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `00000000-0000-4000-8000-${Date.now().toString(16).padStart(12, '0')}`)

        const newCategory = {
          id,
          name,
          slug,
          parentId,
          scope: body.scope || 'GLOBAL',
          level: calculatedLevel,
          levelLabel: `Level ${calculatedLevel}`,
          type: calculatedLevel === 1 ? 'Parent' : calculatedLevel === 2 ? 'Section' : 'Terminal',
          icon: body.icon || (calculatedLevel === 1 ? 'category' : calculatedLevel === 2 ? 'folder' : 'label'),
          order: body.order || (calculatedLevel === 1 ? `#${categories.filter((c) => !c.parentId).length + 1}` : `${categories.length + 1}`),
          skus: 0,
          skusFormatted: '0',
          skusSubtext: 'empty',
          locked: false,
          ruleText: 'Empty • Deletable',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          children: [],
        }

        const updated = [newCategory, ...categories.filter((c) => c.id !== newCategory.id)]
        saveCategories(updated)

        if (body.scope === 'STORE' || body.globalCategoryId) {
          const mappings = loadMappings()
          const newMapping = {
            id,
            storeCategoryId: id,
            name,
            storeCategoryName: name,
            slug: slug.replace(/^\/+/, ''),
            globalCategoryId: body.globalCategoryId || null,
            globalCategoryName: body.globalCategoryName || 'Global Category',
            description: body.description || '',
            suggestedTypes: body.suggestedTypes || [],
            sellerId: body.sellerId || null,
            sellerName: body.sellerName || 'Verified Seller',
            status: 'PENDING',
            requestedAt: new Date().toISOString(),
            requestReason: body.requestReason || 'New store category creation request',
          }
          const updatedMappings = [newMapping, ...mappings.filter((m) => m.id !== id && m.storeCategoryId !== id)]
          saveMappings(updatedMappings)
        }

        return sendJson(res, 201, {
          success: true,
          message: 'Category created successfully',
          data: newCategory,
        })
      }

      // ==========================================
      // Proxy & Synchronous API for Categories Hierarchy Fetching
      // GET /api/v1/categories or /api/v1/admin/categories
      // ==========================================
      if ((pathname === '/api/v1/categories' || pathname === '/api/v1/admin/categories') && req.method === 'GET') {
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          
          let targetUrl = `${CATALOG_TARGET}${rawUrl}`
          if (!searchParams.has('scope') && !searchParams.has('sellerId')) {
            const sep = rawUrl.includes('?') ? '&' : '?'
            targetUrl = `${CATALOG_TARGET}${rawUrl}${sep}scope=GLOBAL`
          }

          const backendRes = await fetch(targetUrl, {
            method: 'GET',
            headers,
          })

          const data = await backendRes.json().catch(() => null)
          if (data) {
            return sendJson(res, backendRes.status, data)
          }
        } catch {
          // Catalog service offline -> fallback to local mock store
        }

        const categories = loadCategories()
        const parentIdParam = searchParams.get('parentId')
        let filtered = categories
        if (parentIdParam) {
          filtered = categories.filter((c) => String(c.parentId) === String(parentIdParam))
        } else if (searchParams.has('scope') && !parentIdParam) {
          filtered = categories.filter((c) => !c.parentId)
        }

        return sendJson(res, 200, {
          success: true,
          data: {
            items: filtered,
            total: filtered.length,
          },
          items: filtered,
        })
      }

      // ==========================================
      // Mock API for Updating Category
      // PATCH /api/v1/admin/categories/:id
      // ==========================================
      const catPatchMatch = pathname.match(/^\/api\/v1\/admin\/categories\/([^/]+)$/)
      if (catPatchMatch && req.method === 'PATCH') {
        const id = catPatchMatch[1]
        const body = await readJsonBody(req)
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          const backendRes = await fetch(`${CATALOG_TARGET}${rawUrl}`, {
            method: 'PATCH',
            headers,
            body: JSON.stringify(body),
          })
          if (backendRes.ok) {
            const data = await backendRes.json()
            return sendJson(res, backendRes.status, data)
          }
        } catch {
          // offline fallback
        }

        const categories = loadCategories()
        const updated = categories.map((c) => {
          if (String(c.id) === String(id)) {
            return {
              ...c,
              name: (body.name || c.name).trim(),
              updatedAt: new Date().toISOString(),
            }
          }
          return c
        })
        saveCategories(updated)
        return sendJson(res, 200, {
          success: true,
          message: 'Category updated successfully',
          data: updated.find((c) => String(c.id) === String(id)) || { id, name: body.name },
        })
      }

      // ==========================================
      // Mock API for Deleting Category
      // DELETE /api/v1/admin/categories/:id
      // ==========================================
      const catDeleteMatch = pathname.match(/^\/api\/v1\/admin\/categories\/([^/]+)$/)
      if (catDeleteMatch && req.method === 'DELETE') {
        const id = catDeleteMatch[1]
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          const backendRes = await fetch(`${CATALOG_TARGET}${rawUrl}`, {
            method: 'DELETE',
            headers,
          })
          if (backendRes.ok) {
            const data = await backendRes.json()
            return sendJson(res, backendRes.status, data)
          }
        } catch {
          // offline fallback
        }

        const categories = loadCategories()
        const updated = categories.filter((c) => String(c.id) !== String(id))
        saveCategories(updated)
        return sendJson(res, 200, {
          success: true,
          message: 'Category deleted successfully',
          data: { id },
        })
      }

      if (pathname === '/api/v1/admin/category-mappings' && req.method === 'GET') {
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          const backendRes = await fetch(`${CATALOG_TARGET}${rawUrl}`, {
            method: 'GET',
            headers,
          })
          const data = await backendRes.json().catch(() => null)
          return sendJson(res, backendRes.status, data || {})
        } catch {
          // Catalog service offline -> fallback to local store
        }

        const mappings = loadMappings()
        const status = searchParams.get('status')
        const filtered = status && status !== 'ALL'
          ? mappings.filter((m) => String(m.status).toUpperCase() === status.toUpperCase())
          : mappings
        return sendJson(res, 200, {
          success: true,
          data: {
            items: filtered,
            total: filtered.length,
          },
        })
      }

      if (pathname === '/api/v1/admin/category-mappings' && req.method === 'POST') {
        const body = await readJsonBody(req)
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          const backendRes = await fetch(`${CATALOG_TARGET}${rawUrl}`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
          })
          const data = await backendRes.json().catch(() => null)
          if (backendRes.ok) {
            return sendJson(res, backendRes.status, data || {})
          }
        } catch {
          // Catalog service offline -> fallback to local store
        }

        const mappings = loadMappings()
        const newItem = {
          id: body.id || body.storeCategoryId || `cat-${Date.now()}`,
          storeCategoryId: body.id || body.storeCategoryId || `cat-${Date.now()}`,
          name: body.name || body.storeCategoryName || 'Store Category',
          storeCategoryName: body.storeCategoryName || body.name || 'Store Category',
          slug: body.slug ? String(body.slug).replace(/^\/?(?:store\/categories\/)?/, '').replace(/^\/+/, '') : toSlug(body.name || body.storeCategoryName || ''),
          globalCategoryId: body.globalCategoryId || null,
          globalCategoryName: body.globalCategoryName || 'Global Category',
          description: body.description || '',
          suggestedTypes: body.suggestedTypes || [],
          sellerId: body.sellerId || null,
          sellerName: body.sellerName || 'Verified Seller',
          status: (body.status === 'ACTIVE' ? 'PENDING' : body.status) || 'PENDING',
          requestedAt: body.createdAt || body.requestedAt || new Date().toISOString(),
          requestReason: body.reason || body.requestReason || 'New store category creation request',
        }
        const updated = [newItem, ...mappings.filter((m) => m.id !== newItem.id && m.storeCategoryId !== newItem.id)]
        saveMappings(updated)
        return sendJson(res, 201, {
          success: true,
          data: newItem,
        })
      }

      // Approve route
      const approveMatch = pathname.match(/^\/api\/v1\/admin\/category-mappings\/([^/]+)\/approve$/)
      if (approveMatch && req.method === 'POST') {
        const id = approveMatch[1]
        const body = await readJsonBody(req)
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          const backendRes = await fetch(`${CATALOG_TARGET}${rawUrl}`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
          })
          const data = await backendRes.json().catch(() => null)
          if (backendRes.ok) {
            return sendJson(res, backendRes.status, data || {})
          }
        } catch {
          // offline fallback
        }

        const mappings = loadMappings()
        const updated = mappings.map((m) => {
          if (String(m.id) === String(id) || String(m.storeCategoryId) === String(id)) {
            return {
              ...m,
              status: 'APPROVED',
              reviewReason: body.reason || 'Approved by Administrator',
              reviewedAt: new Date().toISOString(),
              reviewedBy: 'Admin',
            }
          }
          return m
        })
        saveMappings(updated)
        return sendJson(res, 200, {
          success: true,
          data: {
            storeCategoryId: id,
            status: 'APPROVED',
            reason: body.reason || 'Approved by Administrator',
          },
        })
      }

      // Reject route
      const rejectMatch = pathname.match(/^\/api\/v1\/admin\/category-mappings\/([^/]+)\/reject$/)
      if (rejectMatch && req.method === 'POST') {
        const id = rejectMatch[1]
        const body = await readJsonBody(req)
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          const backendRes = await fetch(`${CATALOG_TARGET}${rawUrl}`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
          })
          const data = await backendRes.json().catch(() => null)
          return sendJson(res, backendRes.status, data || {})
        } catch {
          // offline fallback
        }

        const mappings = loadMappings()
        const updated = mappings.map((m) => {
          if (String(m.id) === String(id) || String(m.storeCategoryId) === String(id)) {
            return {
              ...m,
              status: 'REJECTED',
              reviewReason: body.reason || 'Rejected by Administrator',
              reviewedAt: new Date().toISOString(),
              reviewedBy: 'Admin',
            }
          }
          return m
        })
        saveMappings(updated)
        return sendJson(res, 200, {
          success: true,
          data: {
            storeCategoryId: id,
            status: 'REJECTED',
            reason: body.reason || 'Rejected by Administrator',
          },
        })
      }

      // Reviews route
      const reviewMatch = pathname.match(/^\/api\/v1\/category-mappings\/([^/]+)\/reviews$/)
      if (reviewMatch && req.method === 'POST') {
        const id = reviewMatch[1]
        const body = await readJsonBody(req)
        const isApprove = String(body.decision).toUpperCase() === 'APPROVE'
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          const backendRes = await fetch(`${CATALOG_TARGET}${rawUrl}`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
          })
          const data = await backendRes.json().catch(() => null)
          return sendJson(res, backendRes.status, data || {})
        } catch {
          // offline fallback
        }

        const mappings = loadMappings()
        const updated = mappings.map((m) => {
          if (String(m.id) === String(id) || String(m.storeCategoryId) === String(id)) {
            return {
              ...m,
              status: isApprove ? 'APPROVED' : 'REJECTED',
              reviewReason: body.reason || (isApprove ? 'Approved' : 'Rejected'),
              reviewedAt: new Date().toISOString(),
              reviewedBy: 'Admin',
            }
          }
          return m
        })
        saveMappings(updated)
        return sendJson(res, 200, {
          success: true,
          data: {
            storeCategoryId: id,
            status: isApprove ? 'APPROVED' : 'REJECTED',
            reason: body.reason,
          },
        })
      }

      // Delete route for store categories & mappings
      const deleteMatch = pathname.match(/^\/api\/v1\/admin\/category-mappings\/([^/]+)$/)
      if (deleteMatch && req.method === 'DELETE') {
        const id = decodeURIComponent(deleteMatch[1])
        const mappings = loadMappings()
        const updated = mappings.filter(
          (m) =>
            String(m.id) !== id &&
            String(m.storeCategoryId) !== id &&
            m.slug !== id
        )
        saveMappings(updated)
        return sendJson(res, 200, {
          success: true,
          message: 'Category mapping deleted successfully',
          data: { id },
        })
      }

      // ==========================================
      // Proxy API for Auction Service (auctions, seller auctions, user bids, admin auctions)
      // Directly forwards to auction-service (port 8084)
      // ==========================================
      const isAuctionPath =
        pathname === '/api/v1/auctions' ||
        pathname.startsWith('/api/v1/auctions/') ||
        pathname === '/api/v1/seller/auctions' ||
        pathname.startsWith('/api/v1/seller/auctions/') ||
        pathname === '/api/v1/admin/auctions' ||
        pathname.startsWith('/api/v1/admin/auctions/') ||
        pathname === '/api/v1/users/me/bids' ||
        pathname.startsWith('/api/v1/users/me/bids/')

      if (isAuctionPath) {
        const AUCTION_TARGET = process.env.VITE_AUCTION_SERVICE_URL || 'http://localhost:8084'
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          let body = undefined
          if (req.method !== 'GET' && req.method !== 'HEAD') {
            const rawBuf = await readRawBodyBuffer(req)
            if (rawBuf.length > 0) {
              body = rawBuf
            }
          }
          const backendRes = await fetch(`${AUCTION_TARGET}${rawUrl}`, {
            method: req.method,
            headers,
            ...(body ? { body } : {}),
          })
          const contentType = backendRes.headers.get('content-type') || ''
          if (contentType.includes('application/json')) {
            const data = await backendRes.json().catch(() => null)
            return sendJson(res, backendRes.status, data || {})
          }
          const text = await backendRes.text().catch(() => '')
          res.statusCode = backendRes.status
          return res.end(text)
        } catch {
          // Graceful fallback when auction-service is offline
          if (req.method === 'GET') {
            if (
              pathname === '/api/v1/auctions' ||
              pathname === '/api/v1/seller/auctions' ||
              pathname === '/api/v1/admin/auctions' ||
              pathname === '/api/v1/users/me/bids'
            ) {
              return sendJson(res, 200, {
                success: true,
                message: 'No auctions found or auction-service unreachable',
                data: {
                  items: [],
                  totalElements: 0,
                  totalPages: 1,
                  page: 0,
                  size: 12,
                },
                items: [],
              })
            }
          }
          return sendJson(res, 503, {
            success: false,
            code: 'AUCTION_SERVICE_UNAVAILABLE',
            message: 'Auction-service is currently unavailable',
          })
        }
      }

      // ==========================================
      // Proxy API for Admin Roles (user-service real data)
      // GET, POST /api/v1/admin/roles
      // ==========================================
      if (pathname === '/api/v1/admin/roles' && req.method === 'GET') {
        const USER_TARGET = process.env.VITE_USER_SERVICE_URL || 'http://localhost:8081'
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          const backendRes = await fetch(`${USER_TARGET}${rawUrl}`, {
            method: 'GET',
            headers,
          })
          if (backendRes.ok) {
            const data = await backendRes.json()
            return sendJson(res, backendRes.status, data)
          }
        } catch {
          // offline fallback -> empty array (no mock store)
        }

        return sendJson(res, 200, {
          success: true,
          message: 'No roles found or user-service unreachable',
          data: [],
          items: [],
        })
      }

            // ==========================================
      // Mock API for /api/v1/auth/login when user-service is offline
      // ==========================================
      if (pathname === '/api/v1/auth/login' && req.method === 'POST') {
        const body = await readJsonBody(req)
        const USER_TARGET = process.env.VITE_USER_SERVICE_URL || 'http://localhost:8081'
        try {
          const backendRes = await fetch(`${USER_TARGET}${rawUrl}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          })
          if (backendRes.ok) {
            const data = await backendRes.json()
            return sendJson(res, backendRes.status, data)
          }
        } catch {
          // offline fallback
        }

        const email = (body.identifier || body.email || 'demo@nexus.com').trim()
        const normalizedEmail = email.includes('@') ? email : `${email}@nexus.com`
        let role = 'BUYER'
        const lower = normalizedEmail.toLowerCase()
        if (lower.includes('admin')) {
          role = 'ADMIN'
        } else if (lower.includes('seller')) {
          role = 'SELLER'
        }

        const userId = lower.includes('admin')
          ? '0c11b6db-53ea-4646-9034-5d327b77553c'
          : '00000000-0000-4000-8000-000000000002'

        const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')
        const header = b64({ alg: 'HS256', typ: 'JWT' })
        const payload = b64({
          sub: userId,
          userId,
          email: normalizedEmail,
          name: normalizedEmail.split('@')[0],
          role,
          exp: Math.floor(Date.now() / 1000) + 86400 * 7,
        })
        const mockToken = `${header}.${payload}.mock_sig`

        return sendJson(res, 200, {
          success: true,
          data: {
            accessToken: mockToken,
            refreshToken: `refresh_${mockToken}`,
            expiresIn: 86400 * 7,
            user: {
              id: userId,
              email: normalizedEmail,
              role,
              name: normalizedEmail.split('@')[0],
            },
          },
        })
      }

      // ==========================================
      // Proxy & Storage for /api/v1/users/addresses (user-service)
      // ==========================================
      if (pathname === '/api/v1/users/addresses' && req.method === 'GET') {
        const USER_TARGET = process.env.VITE_USER_SERVICE_URL || 'http://localhost:8081'
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          if (req.headers['cookie']) headers['Cookie'] = req.headers['cookie']
          const backendRes = await fetch(`${USER_TARGET}${rawUrl}`, { method: 'GET', headers })
          // Always forward the real backend status (401 -> triggers token refresh, 5xx -> real error).
          // Only fall back to the local store when user-service is unreachable.
          const data = await backendRes.json().catch(() => null)
          return sendJson(res, backendRes.status, data || { success: backendRes.ok, data: [] })
        } catch {
          // user-service unreachable -> fallback to local file store
        }
        const addresses = loadAddresses()
        return sendJson(res, 200, {
          success: true,
          data: addresses,
        })
      }

      if (pathname === '/api/v1/users/addresses' && req.method === 'POST') {
        const body = await readJsonBody(req)
        const USER_TARGET = process.env.VITE_USER_SERVICE_URL || 'http://localhost:8081'
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          if (req.headers['cookie']) headers['Cookie'] = req.headers['cookie']
          const backendRes = await fetch(`${USER_TARGET}${rawUrl}`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
          })
          const data = await backendRes.json().catch(() => null)
          return sendJson(res, backendRes.status, data || { success: backendRes.ok })
        } catch {
          // user-service unreachable -> fallback to local file store
        }

        const addresses = loadAddresses()
        const newAddr = {
          id: body.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `addr-${Date.now()}`),
          userId: '00000000-0000-4000-8000-000000000002',
          label: body.label || body.title || 'Home',
          recipientName: body.recipient_name || body.recipientName || 'Recipient',
          phoneNumber: body.phone_number || body.phoneNumber || body.phone || '0901234567',
          province: body.province || body.city || 'Thành phố Hồ Chí Minh',
          ward: body.ward || '',
          streetAddress: body.street_address || body.streetAddress || body.addressLine || '',
          fullAddress: body.full_address || body.fullAddress || '',
          country: body.country || 'Vietnam',
          deliveryNotes: body.delivery_notes || body.deliveryNotes || '',
          latitude: body.latitude ?? null,
          longitude: body.longitude ?? null,
          providerPlaceId: body.provider_place_id || body.providerPlaceId || null,
          mapProvider: body.map_provider || body.mapProvider || 'GOONG',
          isDefault: Boolean(body.is_default ?? body.isDefault),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }

        const updated = newAddr.isDefault
          ? [newAddr, ...addresses.map((a) => ({ ...a, isDefault: false }))]
          : [newAddr, ...addresses]
        saveAddresses(updated)

        return sendJson(res, 201, {
          success: true,
          message: 'Shipping address added successfully',
          data: newAddr,
        })
      }

      if (pathname.startsWith('/api/v1/users/addresses/') && req.method === 'DELETE') {
        const addressId = pathname.replace('/api/v1/users/addresses/', '').trim()
        const USER_TARGET = process.env.VITE_USER_SERVICE_URL || 'http://localhost:8081'
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          if (req.headers['cookie']) headers['Cookie'] = req.headers['cookie']
          const backendRes = await fetch(`${USER_TARGET}${rawUrl}`, { method: 'DELETE', headers })
          const data = await backendRes.json().catch(() => null)
          const addresses = loadAddresses().filter((a) => a.id !== addressId)
          saveAddresses(addresses)
          return sendJson(res, backendRes.status, data || { success: backendRes.ok, message: 'Shipping address removed successfully' })
        } catch {
          // ignore
        }
        const addresses = loadAddresses().filter((a) => a.id !== addressId)
        saveAddresses(addresses)
        return sendJson(res, 200, { success: true, message: 'Shipping address removed successfully' })
      }

      if (pathname === '/api/v1/admin/roles' && req.method === 'POST') {
        const body = await readJsonBody(req)
        const USER_TARGET = process.env.VITE_USER_SERVICE_URL || 'http://localhost:8081'
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          const backendRes = await fetch(`${USER_TARGET}${rawUrl}`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
          })
          const data = await backendRes.json().catch(() => null)
          return sendJson(res, backendRes.status, data || { success: true })
        } catch {
          return sendJson(res, 503, {
            success: false,
            code: 'SERVICE_UNAVAILABLE',
            message: 'User-service is currently unavailable',
          })
        }
      }

      // ==========================================
      // Proxy & Fallback Mock for /api/v1/payments (commerce-service)
      // ==========================================
      if (pathname === '/api/v1/payments' && req.method === 'POST') {
        const body = await readJsonBody(req)
        const COMMERCE_TARGET = process.env.VITE_COMMERCE_SERVICE_URL || 'http://localhost:8083'
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          const backendRes = await fetch(`${COMMERCE_TARGET}${rawUrl}`, {
            method: 'POST',
            headers,
            body: JSON.stringify(body),
          })
          if (backendRes.ok) {
            const data = await backendRes.json()
            return sendJson(res, backendRes.status, data)
          }
        } catch {
          // Commerce service offline -> generate real VNPAY sandbox URL fallback
        }

        // Generate genuine VNPAY Sandbox payment session
        const orderId = body?.orderId || `ord-${Date.now()}`
        const amount = Number(body?.amount) || 4525000
        const provider = (body?.provider || 'VNPAY').toUpperCase()
        const orderNumber = body?.orderNumber || `ORD-${String(orderId).replace(/\D/g, '').slice(-4) || '8829'}`
        const txnRef = `${orderNumber}_${Date.now().toString().slice(-4)}`

        const pad = (n) => String(n).padStart(2, '0')
        const now = new Date(Date.now() + 7 * 3600 * 1000)
        const createDate = now.getUTCFullYear() + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()) + pad(now.getUTCHours()) + pad(now.getUTCMinutes()) + pad(now.getUTCSeconds())
        const exp = new Date(Date.now() + 15 * 60 * 1000 + 7 * 3600 * 1000)
        const expireDate = exp.getUTCFullYear() + pad(exp.getUTCMonth() + 1) + pad(exp.getUTCDate()) + pad(exp.getUTCHours()) + pad(exp.getUTCMinutes()) + pad(exp.getUTCSeconds())

        const tmnCode = (process.env.VNPAY_TMN_CODE || 'BJH2AY8O').trim()
        const secret = (process.env.VNPAY_HASH_SECRET || 'NBQWNRTTJIMUFFWMBJTWTFJVYHJOYXFZ').trim()

        const vnpParams = {
          vnp_Version: '2.1.0',
          vnp_Command: 'pay',
          vnp_TmnCode: tmnCode,
          vnp_Amount: String(Math.round(amount * 100)),
          vnp_CurrCode: 'VND',
          vnp_TxnRef: txnRef,
          vnp_OrderInfo: `Thanh toan don hang ${orderNumber}`,
          vnp_OrderType: 'other',
          vnp_Locale: 'vn',
          vnp_ReturnUrl: 'http://localhost:5173/payment/result',
          vnp_IpAddr: '127.0.0.1',
          vnp_CreateDate: createDate,
          vnp_ExpireDate: expireDate,
        }

        const sortedKeys = Object.keys(vnpParams).sort()
        const queryParts = []
        for (const k of sortedKeys) {
          queryParts.push(encodeURIComponent(k) + '=' + encodeURIComponent(vnpParams[k]).replace(/%20/g, '+'))
        }
        const signData = queryParts.join('&')
        const hash = crypto.createHmac('sha512', secret).update(Buffer.from(signData, 'utf-8')).digest('hex')
        const paymentUrl = `https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?${signData}&vnp_SecureHash=${hash}`

        return sendJson(res, 200, {
          success: true,
          message: 'Payment initiated successfully',
          data: {
            paymentId: `pm-${Date.now()}`,
            orderId,
            provider,
            providerRef: txnRef,
            paymentUrl,
            expiresAt: exp.toISOString(),
            attemptNo: 1,
          },
        })
      }

      if (pathname.startsWith('/api/v1/payments/order/') && req.method === 'GET') {
        const orderIdMatch = pathname.match(/^\/api\/v1\/payments\/order\/([^/]+)\/latest$/)
        if (orderIdMatch) {
          const orderId = orderIdMatch[1]
          const COMMERCE_TARGET = process.env.VITE_COMMERCE_SERVICE_URL || 'http://localhost:8083'
          try {
            const headers = { 'Content-Type': 'application/json' }
            if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
            const backendRes = await fetch(`${COMMERCE_TARGET}${rawUrl}`, { method: 'GET', headers })
            if (backendRes.ok) {
              const data = await backendRes.json()
              return sendJson(res, backendRes.status, data)
            }
          } catch {
            // fallback
          }

          return sendJson(res, 200, {
            success: true,
            data: {
              paymentId: `pm-order-${orderId}`,
              orderId,
              provider: 'VNPAY',
              providerRef: `ORD-${orderId.slice(0, 8)}_A1`,
              amount: 4525000,
              status: 'SUCCEEDED',
              attemptNo: 1,
              createdAt: new Date().toISOString(),
            },
          })
        }
      }

      // ==========================================
      // Proxy & Fallback Mock for /api/v1/admin/disputes (commerce-service)
      // ==========================================
      if (pathname === '/api/v1/admin/disputes' || pathname.startsWith('/api/v1/admin/disputes/')) {
        const COMMERCE_TARGET = process.env.VITE_COMMERCE_SERVICE_URL || 'http://localhost:8083'
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          const backendRes = await fetch(`${COMMERCE_TARGET}${rawUrl}`, {
            method: req.method,
            headers,
            body: req.method !== 'GET' && req.method !== 'HEAD' ? JSON.stringify(await readJsonBody(req)) : undefined,
          })
          if (backendRes.ok) {
            const data = await backendRes.json()
            return sendJson(res, backendRes.status, data)
          }
        } catch {
          // fallback
        }

        if (req.method === 'GET') {
          return sendJson(res, 200, {
            success: true,
            message: 'Dispute list retrieved',
            data: [],
          })
        }

        if (req.method === 'POST') {
          const body = await readJsonBody(req)
          return sendJson(res, 200, {
            success: true,
            message: 'Arbitration ruling recorded successfully',
            data: {
              ...body,
              status: 'RESOLVED',
              updatedAt: new Date().toISOString(),
            },
          })
        }
      }

      // ==========================================
      // Proxy & Graceful Fallback for /api/v1/seller/inventory (fulfillment/catalog-service)
      // ==========================================
      if (pathname.startsWith('/api/v1/seller/inventory')) {
        const FULFILLMENT_TARGET = process.env.VITE_FULFILLMENT_SERVICE_URL || 'http://localhost:8086'
        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']
          const backendRes = await fetch(`${FULFILLMENT_TARGET}${rawUrl}`, {
            method: req.method,
            headers,
            body: req.method !== 'GET' && req.method !== 'HEAD' ? JSON.stringify(await readJsonBody(req)) : undefined,
          })
          if (backendRes.ok) {
            const data = await backendRes.json()
            return sendJson(res, backendRes.status, data)
          }
        } catch {
          // fallback when backend service is not running or endpoint not yet implemented
        }

        if (pathname === '/api/v1/seller/inventory/audit-logs') {
          return sendJson(res, 200, {
            success: true,
            data: { items: [], total: 0, page: 0, size: 10 },
          })
        }

        if (pathname === '/api/v1/seller/inventory/adjust' || pathname === '/api/v1/seller/inventory/batch-adjust') {
          return sendJson(res, 200, {
            success: true,
            message: 'Đã cập nhật tồn kho thành công (fallback mock)',
            data: { success: true },
          })
        }

        if (req.method === 'GET') {
          return sendJson(res, 200, {
            success: true,
            data: { items: [], total: 0 },
          })
        }
      }

      next()
    })
  },
})

// Dev-only: drop the browser Cookie header before proxying. All backends are stateless
// (Bearer token), and localhost cookies shared by other local apps can be huge -> HTTP 431.
function stripCookiePlugin() {
  return {
    name: 'strip-cookie-for-api',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url && (req.url.startsWith('/api') || req.url.startsWith('/ws'))) {
          delete req.headers['cookie']
        }
        next()
      })
    },
  }
}

const DEFAULT_GATEWAY_URL = (process.env.VITE_API_GATEWAY_URL || 'http://localhost:8080').trim()

function autoGatewayPlugin() {
  let gatewayReady = false

  async function probeGateway() {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 1200)
      const res = await fetch(`${DEFAULT_GATEWAY_URL}/healthz`, { signal: controller.signal })
      clearTimeout(timer)
      if (res.ok) {
        if (!gatewayReady) {
          console.info(`[nexus-gateway] Nginx API Gateway active at ${DEFAULT_GATEWAY_URL}`)
        }
        gatewayReady = true
        return true
      }
    } catch {
      // Gateway not reachable yet
    }
    gatewayReady = false
    return false
  }

  return {
    name: 'nexus-auto-api-gateway',
    configureServer(server) {
      if (process.env.VITE_DISABLE_AUTO_GATEWAY === 'true') return

      const composeFile = path.resolve(__dirname, '../infra/docker-compose.local.yml')
      probeGateway().then((isUp) => {
        if (isUp || !fs.existsSync(composeFile)) return
        console.info('[nexus-gateway] Auto-starting Nginx API Gateway container (:8080)...')
        try {
          const child = spawn(
            'docker',
            ['compose', '-f', composeFile, 'up', '-d', 'api-gateway'],
            { stdio: 'ignore', shell: true, windowsHide: true }
          )
          child.on('exit', () => {
            setTimeout(probeGateway, 1000)
            setTimeout(probeGateway, 3000)
          })
          child.on('error', () => {
            // Docker not running; fallback to direct service ports 8081..8086
          })
        } catch {
          // Ignore if docker CLI unavailable
        }
      })

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || ''
        if (!rawUrl.startsWith('/api/') || !gatewayReady) {
          return next()
        }

        try {
          const headers = {
            'Content-Type': req.headers['content-type'] || 'application/json',
          }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          if (req.headers['idempotency-key']) headers['Idempotency-Key'] = req.headers['idempotency-key']
          if (req.headers['x-idempotency-key']) headers['X-Idempotency-Key'] = req.headers['x-idempotency-key']
          if (req.headers['x-user-id']) headers['X-User-Id'] = req.headers['x-user-id']
          if (req.headers['x-refresh-token']) headers['X-Refresh-Token'] = req.headers['x-refresh-token']
          if (req.headers['accept']) headers['Accept'] = req.headers['accept']

          let body = undefined
          if (req.method !== 'GET' && req.method !== 'HEAD') {
            const rawBuf = await readRawBodyBuffer(req)
            if (rawBuf.length > 0) {
              body = rawBuf
            }
          }

          const gwRes = await fetch(`${DEFAULT_GATEWAY_URL}${rawUrl}`, {
            method: req.method,
            headers,
            ...(body ? { body } : {}),
          })

          // If backend service behind gateway is offline (502/504), fall back to Vite offline mock handlers
          if (gwRes.status === 502 || gwRes.status === 504) {
            return next()
          }

          res.statusCode = gwRes.status
          const ct = gwRes.headers.get('content-type')
          if (ct) res.setHeader('Content-Type', ct)
          const gwHeader = gwRes.headers.get('x-nexus-gateway')
          if (gwHeader) res.setHeader('X-Nexus-Gateway', gwHeader)
          const traceHeader = gwRes.headers.get('x-trace-id')
          if (traceHeader) res.setHeader('X-Trace-Id', traceHeader)
          const buf = Buffer.from(await gwRes.arrayBuffer())
          return res.end(buf)
        } catch {
          gatewayReady = false
          return next()
        }
      })
    },
  }
}

// https://vite.dev/config/
const GATEWAY_URL = process.env.VITE_API_GATEWAY_URL ? process.env.VITE_API_GATEWAY_URL.trim() : ''

export default defineConfig({
  plugins: [
    stripCookiePlugin(),
    autoGatewayPlugin(),
    react(),
    tailwindcss(),
    ...(GATEWAY_URL ? [] : [categoryMappingSyncPlugin()]),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
            },
            {
              name: 'vendor-motion',
              test: /node_modules[\\/](motion|framer-motion)[\\/]/,
            },
            {
              name: 'vendor-realtime',
              test: /node_modules[\\/]@stomp[\\/]stompjs[\\/]/,
            },
            {
              name: 'vendor-forms',
              test: /node_modules[\\/]react-hook-form[\\/]/,
            },
          ],
        },
      },
    },
  },
  server: {
    proxy: GATEWAY_URL
      ? {
          '/ws': {
            target: GATEWAY_URL,
            ws: true,
            changeOrigin: true,
          },
          '/api': {
            target: GATEWAY_URL,
            changeOrigin: true,
          },
        }
      : {
          '^/api/v1/products/[^/]+/reviews': {
        target: process.env.VITE_COMMERCE_SERVICE_URL || 'http://localhost:8083',
        changeOrigin: true,
      },
      '/api/v1/reviews': {
        target: process.env.VITE_COMMERCE_SERVICE_URL || 'http://localhost:8083',
        changeOrigin: true,
      },
      '/api/v1/search': {
        target: process.env.VITE_CATALOG_SERVICE_URL || 'http://localhost:8082',
        changeOrigin: true,
      },
      '/api/v1/products': {
        target: process.env.VITE_CATALOG_SERVICE_URL || 'http://localhost:8082',
        changeOrigin: true,
      },
      '/api/v1/categories': {
        target: process.env.VITE_CATALOG_SERVICE_URL || 'http://localhost:8082',
        changeOrigin: true,
      },
      '/api/v1/media': {
        target: process.env.VITE_CATALOG_SERVICE_URL || 'http://localhost:8082',
        changeOrigin: true,
      },
      '/api/v1/seller/products': {
        target: process.env.VITE_CATALOG_SERVICE_URL || 'http://localhost:8082',
        changeOrigin: true,
      },
      '/api/v1/seller/categories': {
        target: process.env.VITE_CATALOG_SERVICE_URL || 'http://localhost:8082',
        changeOrigin: true,
      },
      '/api/v1/admin/categories': {
        target: process.env.VITE_CATALOG_SERVICE_URL || 'http://localhost:8082',
        changeOrigin: true,
      },
      '/api/v1/admin/category-mappings': {
        target: process.env.VITE_CATALOG_SERVICE_URL || 'http://localhost:8082',
        changeOrigin: true,
      },
      '/api/v1/admin/products': {
        target: process.env.VITE_CATALOG_SERVICE_URL || 'http://localhost:8082',
        changeOrigin: true,
      },
      '/api/v1/category-mappings': {
        target: process.env.VITE_CATALOG_SERVICE_URL || 'http://localhost:8082',
        changeOrigin: true,
      },
      '/api/v1/cart': {
        target: process.env.VITE_COMMERCE_SERVICE_URL || 'http://localhost:8083',
        changeOrigin: true,
      },
      '/api/v1/checkout': {
        target: process.env.VITE_COMMERCE_SERVICE_URL || 'http://localhost:8083',
        changeOrigin: true,
      },
      '/api/v1/orders': {
        target: process.env.VITE_COMMERCE_SERVICE_URL || 'http://localhost:8083',
        changeOrigin: true,
      },
      '/api/v1/seller/orders': {
        target: process.env.VITE_COMMERCE_SERVICE_URL || 'http://localhost:8083',
        changeOrigin: true,
      },
      '/api/v1/admin/orders': {
        target: process.env.VITE_COMMERCE_SERVICE_URL || 'http://localhost:8083',
        changeOrigin: true,
      },
      '/api/v1/promotions': {
        target: process.env.VITE_COMMERCE_SERVICE_URL || 'http://localhost:8083',
        changeOrigin: true,
      },
      '/api/v1/seller/promotions': {
        target: process.env.VITE_COMMERCE_SERVICE_URL || 'http://localhost:8083',
        changeOrigin: true,
      },
      '/api/v1/payments': {
        target: process.env.VITE_COMMERCE_SERVICE_URL || 'http://localhost:8083',
        changeOrigin: true,
      },
      '/api/v1/buyer/real-estate': {
        target: process.env.VITE_COMMERCE_SERVICE_URL || 'http://localhost:8083',
        changeOrigin: true,
      },
      '/api/v1/admin/promotions': {
        target: process.env.VITE_COMMERCE_SERVICE_URL || 'http://localhost:8083',
        changeOrigin: true,
      },
      '/api/v1/admin/disputes': {
        target: process.env.VITE_COMMERCE_SERVICE_URL || 'http://localhost:8083',
        changeOrigin: true,
      },
      '/api/v1/auctions': {
        target: process.env.VITE_AUCTION_SERVICE_URL || 'http://localhost:8084',
        changeOrigin: true,
      },
      '/api/v1/seller/auctions': {
        target: process.env.VITE_AUCTION_SERVICE_URL || 'http://localhost:8084',
        changeOrigin: true,
      },
      '/api/v1/seller/dashboard': {
        target: process.env.VITE_AUCTION_SERVICE_URL || 'http://localhost:8084',
        changeOrigin: true,
      },
      '/api/v1/shipping': {
        target: process.env.VITE_FULFILLMENT_SERVICE_URL || 'http://localhost:8086',
        changeOrigin: true,
      },
      '/api/v1/fulfillment': {
        target: process.env.VITE_FULFILLMENT_SERVICE_URL || 'http://localhost:8086',
        changeOrigin: true,
      },
      '/api/v1/seller/inventory': {
        target: process.env.VITE_FULFILLMENT_SERVICE_URL || 'http://localhost:8086',
        changeOrigin: true,
      },
      '/api/v1/notifications': {
        target: process.env.VITE_NOTIFICATION_SERVICE_URL || 'http://localhost:8085',
        changeOrigin: true,
      },
      '/api/v1/chat': {
        target: process.env.VITE_NOTIFICATION_SERVICE_URL || 'http://localhost:8085',
        changeOrigin: true,
      },
      '/api/v1/users/me/bids': {
        target: process.env.VITE_AUCTION_SERVICE_URL || 'http://localhost:8084',
        changeOrigin: true,
      },
      '/api/v1/admin/auctions': {
        target: process.env.VITE_AUCTION_SERVICE_URL || 'http://localhost:8084',
        changeOrigin: true,
      },
      '/ws/auctions': {
        target: process.env.VITE_AUCTION_SERVICE_URL || 'http://localhost:8084',
        ws: true,
        changeOrigin: true,
      },
      '/ws': {
        target: process.env.VITE_NOTIFICATION_WS_URL || 'http://localhost:8085',
        ws: true,
        changeOrigin: true,
      },
      '/api': {
        target: process.env.VITE_USER_SERVICE_URL || 'http://localhost:8081',
        changeOrigin: true,
      },

    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    pool: 'vmThreads',
    testTimeout: 30000,
    hookTimeout: 30000,
  }
})
