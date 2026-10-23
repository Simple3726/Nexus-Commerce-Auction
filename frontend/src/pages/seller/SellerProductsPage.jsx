import { useState, useMemo } from 'react'
import SellerHeader from '../../components/layout/SellerHeader'
import SellerFooter from '../../components/layout/SellerFooter'
import { ProductsSummaryHero } from '../../components/seller/products/ProductsSummaryHero'
import { ProductsFilterToolbar } from '../../components/seller/products/ProductsFilterToolbar'
import { ProductsTable } from '../../components/seller/products/ProductsTable'
import { DeleteProductModal } from '../../components/seller/products/DeleteProductModal'
import {
  getStoredSellerProducts,
  updateStoredSellerProduct,
  deleteStoredSellerProduct,
  resetStoredSellerProducts,
} from '../../api/seller/products.mock'
import { navigate } from '../../utils/navigation'

export function SellerProductsPage() {
  const [products, setProducts] = useState(() => getStoredSellerProducts())
  const [activeTab, setActiveTab] = useState('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All Categories')
  const [sortBy, setSortBy] = useState('NEWEST')
  const [selectedIds, setSelectedIds] = useState([])
  const [toastMessage, setToastMessage] = useState(null)

  // Delete modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletingTarget, setDeletingTarget] = useState(null)

  const showToast = (message) => {
    setToastMessage(message)
    setTimeout(() => {
      setToastMessage(null)
    }, 3200)
  }

  // Calculate live statistics purely with useMemo
  const stats = useMemo(() => {
    const total = products.length
    const active = products.filter((p) => p.status === 'ACTIVE').length
    const draft = products.filter((p) => p.status === 'DRAFT').length
    const inAuction = products.filter((p) => p.isAuctionEnabled).length
    const lowStock = products.filter(
      (p) => p.stock > 0 && p.stock <= p.lowStockThreshold
    ).length
    const outOfStock = products.filter((p) => p.stock === 0).length

    return { total, active, draft, inAuction, lowStock, outOfStock }
  }, [products])

  // Filter & sort products purely with useMemo
  const filteredProducts = useMemo(() => {
    return products
      .filter((product) => {
        // Tab filter
        if (activeTab === 'ACTIVE' && product.status !== 'ACTIVE') return false
        if (activeTab === 'DRAFT' && product.status !== 'DRAFT') return false
        if (activeTab === 'AUCTION' && !product.isAuctionEnabled) return false
        if (
          activeTab === 'LOW_STOCK' &&
          !(product.stock > 0 && product.stock <= product.lowStockThreshold)
        )
          return false
        if (activeTab === 'OUT_OF_STOCK' && product.stock !== 0) return false

        // Category filter
        if (
          selectedCategory !== 'All Categories' &&
          product.category !== selectedCategory
        ) {
          return false
        }

        // Search query filter
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim()
          const matchName = product.name.toLowerCase().includes(q)
          const matchSku = product.sku.toLowerCase().includes(q)
          const matchCategory = product.category.toLowerCase().includes(q)
          if (!matchName && !matchSku && !matchCategory) return false
        }

        return true
      })
      .sort((a, b) => {
        if (sortBy === 'NEWEST') {
          return new Date(b.createdAt) - new Date(a.createdAt)
        }
        if (sortBy === 'PRICE_DESC') {
          return (b.displayPrice || 0) - (a.displayPrice || 0)
        }
        if (sortBy === 'PRICE_ASC') {
          return (a.displayPrice || 0) - (b.displayPrice || 0)
        }
        if (sortBy === 'STOCK_DESC') {
          return (b.stock || 0) - (a.stock || 0)
        }
        if (sortBy === 'STOCK_ASC') {
          return (a.stock || 0) - (b.stock || 0)
        }
        if (sortBy === 'BEST_SELLING') {
          return (b.salesCount || 0) - (a.salesCount || 0)
        }
        return 0
      })
  }, [products, activeTab, selectedCategory, searchQuery, sortBy])

  // Handlers
  const handleToggleSelect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleToggleStatus = (id) => {
    setProducts((prev) =>
      prev.map((item) => {
        if (item.id === id) {
          const newStatus = item.status === 'ACTIVE' ? 'DRAFT' : 'ACTIVE'
          showToast(
            `Updated "${item.name}" to ${
              newStatus === 'ACTIVE' ? 'Active' : 'Draft'
            }`
          )
          updateStoredSellerProduct(id, { status: newStatus })
          return { ...item, status: newStatus }
        }
        return item
      })
    )
  }

  const handleOpenDelete = (product) => {
    setDeletingTarget(product)
    setDeleteModalOpen(true)
  }

  const handleOpenBulkDelete = (ids) => {
    setDeletingTarget(ids)
    setDeleteModalOpen(true)
  }

  const handleConfirmDelete = () => {
    if (Array.isArray(deletingTarget)) {
      setProducts((prev) =>
        prev.filter((p) => !deletingTarget.includes(p.id))
      )
      deleteStoredSellerProduct(deletingTarget)
      setSelectedIds([])
      showToast(`Successfully deleted ${deletingTarget.length} products!`)
    } else if (deletingTarget) {
      setProducts((prev) => prev.filter((p) => p.id !== deletingTarget.id))
      deleteStoredSellerProduct(deletingTarget.id)
      setSelectedIds((prev) => prev.filter((id) => id !== deletingTarget.id))
      showToast(`Successfully deleted "${deletingTarget.name}"!`)
    }
    setDeleteModalOpen(false)
    setDeletingTarget(null)
  }

  const handleBulkUpdateStatus = (ids, targetStatus) => {
    setProducts((prev) =>
      prev.map((p) => {
        if (ids.includes(p.id)) {
          updateStoredSellerProduct(p.id, { status: targetStatus })
          return { ...p, status: targetStatus }
        }
        return p
      })
    )
    setSelectedIds([])
    showToast(
      `Updated ${ids.length} products to ${
        targetStatus === 'ACTIVE' ? 'Active' : 'Draft'
      }!`
    )
  }

  const handleClearFilters = () => {
    setActiveTab('ALL')
    setSearchQuery('')
    setSelectedCategory('All Categories')
    setSortBy('NEWEST')
  }

  const handleRefresh = () => {
    const refreshed = resetStoredSellerProducts()
    setProducts(refreshed)
    setSelectedIds([])
    showToast('Product list refreshed!')
  }

  const handleExport = () => {
    showToast('Product export file (.csv) ready for download!')
  }

  return (
    <div className="bg-[#FAF9F5] text-[#222222] min-h-screen flex flex-col font-sans antialiased">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#222222] text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs flex items-center gap-2 animate-bounce">
          <span className="w-2 h-2 rounded-full bg-[#E46E2E]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Navigation */}
      <SellerHeader
        activeTab="products"
        onTabChange={(tabId) => {
          if (tabId === 'dashboard') navigate('/seller')
          if (tabId === 'categories') navigate('/seller/categories')
          if (tabId === 'orders') navigate('/seller/orders')
          if (tabId === 'products') navigate('/seller/products')
          if (tabId === 'auctions') navigate('/seller/auctions')
        }}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-[1536px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* Hero & Metrics */}
        <ProductsSummaryHero
          stats={stats}
          onRefresh={handleRefresh}
          onExport={handleExport}
        />

        {/* Filter and Search Bar */}
        <ProductsFilterToolbar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          sortBy={sortBy}
          onSortChange={setSortBy}
          stats={stats}
        />

        {/* Products Table with Pagination & Bulk Actions */}
        <ProductsTable
          products={filteredProducts}
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
          onSelectAll={setSelectedIds}
          onToggleStatus={handleToggleStatus}
          onDeleteProduct={handleOpenDelete}
          onBulkDelete={handleOpenBulkDelete}
          onBulkUpdateStatus={handleBulkUpdateStatus}
          onClearFilters={handleClearFilters}
        />
      </main>

      {/* Confirmation Modal */}
      <DeleteProductModal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={handleConfirmDelete}
        productOrIds={deletingTarget}
      />

      {/* Footer */}
      <SellerFooter />
    </div>
  )
}

export default SellerProductsPage
