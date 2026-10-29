/* global process */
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

function readJsonBody(req) {
  return new Promise((resolve) => {
    let body = ''
    req.on('data', (chunk) => {
      body += chunk
    })
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {})
      } catch {
        resolve({})
      }
    })
  })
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

      if (pathname === '/api/v1/admin/category-mappings' && req.method === 'GET') {
        try {
          const headers = { 'Content-Type': 'application/json' }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
          const backendRes = await fetch(`${CATALOG_TARGET}${rawUrl}`, {
            method: 'GET',
            headers,
          })
          if (backendRes.ok) {
            const data = await backendRes.json()
            return sendJson(res, backendRes.status, data)
          }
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
          const headers = { 'Content-Type': 'application/json' }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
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
          // Catalog service offline -> fallback to local store
        }

        const mappings = loadMappings()
        const newItem = {
          id: body.id || body.storeCategoryId || `cat-${Date.now()}`,
          storeCategoryId: body.id || body.storeCategoryId || `cat-${Date.now()}`,
          name: body.name || body.storeCategoryName || 'Store Category',
          storeCategoryName: body.storeCategoryName || body.name || 'Store Category',
          slug: body.slug || (body.name || '').toLowerCase().replace(/[\s_-]+/g, '-'),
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
          const headers = { 'Content-Type': 'application/json' }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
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
          const headers = { 'Content-Type': 'application/json' }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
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
          const headers = { 'Content-Type': 'application/json' }
          if (req.headers['authorization']) headers['Authorization'] = req.headers['authorization']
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

      next()
    })
  },
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), categoryMappingSyncPlugin()],
  server: {
    proxy: {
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
      '/api/v1/notifications': {
        target: process.env.VITE_NOTIFICATION_SERVICE_URL || 'http://localhost:8085',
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
    pool: 'threads',
  },
})
