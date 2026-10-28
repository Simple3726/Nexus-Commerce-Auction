/* global process */
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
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
