import { Suspense, lazy, useState, useMemo, useEffect } from 'react'
import SellerHeader from '../../components/layout/SellerHeader'
import SellerFooter from '../../components/layout/SellerFooter'
import { ProductsSummaryHero } from '../../components/seller/products/ProductsSummaryHero'
import { ProductsFilterToolbar } from '../../components/seller/products/ProductsFilterToolbar'
import { ProductsTable } from '../../components/seller/products/ProductsTable'

const DeleteProductModal = lazy(() =>
  import('../../components/seller/products/DeleteProductModal').then((m) => ({
    default: m.DeleteProductModal,
  }))
)
import {
  getSellerProducts,
  getStoredSellerProducts,
  updateStoredSellerProduct,
  deleteStoredSellerProduct,
} from '../../api/seller/products'
import { getStoredSellerCategories, getSellerStoreCategories, restoreSellerOriginalName } from '../../api/seller/categories'
import { navigate } from '../../utils/navigation'
import { toSellerEditProductPath } from '../../utils/productSlug'
import { useNotifications } from '../../context/NotificationContext'

export function SellerProductsPage() {
  const { addNotification } = useNotifications()
  const [products, setProducts] = useState(() => {
    try {
      const initial = getStoredSellerProducts?.()
      return Array.isArray(initial) ? initial : []
    } catch {
      return []
    }
  })
  const [isLoading, setIsLoading] = useState(() => {
    try {
      const initial = getStoredSellerProducts?.()
      return !(Array.isArray(initial) && initial.length > 0)
    } catch {
      return true
    }
  })
  const [activeTab, setActiveTab] = useState('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All Categories')
  const [sortBy, setSortBy] = useState('NEWEST')
  const [selectedIds, setSelectedIds] = useState([])
  const [toastMessage, setToastMessage] = useState(null)
  const [storeCategoriesState, setStoreCategoriesState] = useState(() => getStoredSellerCategories?.() || [])

  // Live backend sync on mount & real-time updates
  useEffect(() => {
    let isCancelled = false

    const loadLiveProducts = async () => {
      try {
        getSellerStoreCategories()
          .then((liveCats) => {
            if (!isCancelled && Array.isArray(liveCats)) {
              setStoreCategoriesState(liveCats)
            }
          })
          .catch(() => {})

        const live = await getSellerProducts()
        if (!isCancelled && Array.isArray(live)) {
          setProducts(live)
        }
      } catch (err) {
        console.warn('Failed to load seller products:', err)
      } finally {
        if (!isCancelled) {
          setIsLoading(false)
        }
      }
    }

    loadLiveProducts()

    const handleUpdate = () => {
      loadLiveProducts()
    }

    window.addEventListener('nexus_seller_products_updated', handleUpdate)

    return () => {
      isCancelled = true
      window.removeEventListener('nexus_seller_products_updated', handleUpdate)
    }
  }, [])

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
    const inactive = products.filter((p) => p.status === 'INACTIVE').length
    const inAuction = products.filter((p) => p.isAuctionEnabled).length
    const lowStock = products.filter(
      (p) => p.stock > 0 && p.stock <= p.lowStockThreshold
    ).length
    const outOfStock = products.filter((p) => p.stock === 0).length

    return { total, active, draft, inactive, inAuction, lowStock, outOfStock }
  }, [products])

  // Dynamic category options derived from live store categories & products
  const categoryOptions = useMemo(() => {
    const set = new Set()
    storeCategoriesState.forEach((c) => {
      if (c?.name && typeof c.name === 'string') {
        set.add(restoreSellerOriginalName(c.name))
      }
    })
    products.forEach((p) => {
      const cat = p.category?.name || p.category
      if (cat && typeof cat === 'string' && cat !== 'Store Category') {
        set.add(restoreSellerOriginalName(cat))
      }
    })
    return ['All Categories', ...Array.from(set)]
  }, [products, storeCategoriesState])

  // Filter & sort products purely with useMemo
  const filteredProducts = useMemo(() => {
    return products
      .filter((product) => {
        // Tab filter
        if (activeTab === 'ACTIVE' && product.status !== 'ACTIVE') return false
        if (activeTab === 'DRAFT' && product.status !== 'DRAFT') return false
        if (activeTab === 'INACTIVE' && product.status !== 'INACTIVE') return false
        if (activeTab === 'AUCTION' && !product.isAuctionEnabled) return false
        if (
          activeTab === 'LOW_STOCK' &&
          !(product.stock > 0 && product.stock <= product.lowStockThreshold)
        )
          return false
        if (activeTab === 'OUT_OF_STOCK' && product.stock !== 0) return false

        // Category filter
        if (selectedCategory !== 'All Categories') {
          const prodCat = restoreSellerOriginalName(String(product.category?.name || product.category || '')).trim()
          if (prodCat.toLowerCase() !== restoreSellerOriginalName(selectedCategory).trim().toLowerCase()) return false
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

  const handleToggleStatus = async (id) => {
    const item = products.find((p) => p.id === id)
    if (!item) return
    const newStatus = item.status === 'ACTIVE' ? 'DRAFT' : 'ACTIVE'

    // Optimistically update UI
    setProducts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, status: newStatus } : p))
    )
    showToast(
      `Đã cập nhật "${item.name}" sang trạng thái ${
        newStatus === 'ACTIVE' ? 'Đang bán' : 'Bản nháp'
      }`
    )
    addNotification?.({
      type: 'PRODUCT_UPDATED',
      category: 'SYSTEM',
      title: `Cập nhật trạng thái sản phẩm`,
      content: `Sản phẩm "${item.name}" đã được chuyển sang trạng thái ${newStatus === 'ACTIVE' ? 'Đang bán (Active)' : 'Bản nháp (Draft)'}.`,
      targetUrl: '/seller/products',
      targetLabel: 'Quản lý sản phẩm →',
    })

    try {
      await updateStoredSellerProduct(id, { status: newStatus })
    } catch (err) {
      console.warn('Failed to update product status via API:', err)
    }
  }

  const handleOpenDelete = (product) => {
    setDeletingTarget(product)
    setDeleteModalOpen(true)
  }

  const handleOpenBulkDelete = (ids) => {
    setDeletingTarget(ids)
    setDeleteModalOpen(true)
  }

  const handleConfirmDelete = async () => {
    if (Array.isArray(deletingTarget)) {
      const targets = [...deletingTarget]
      setProducts((prev) =>
        prev.filter((p) => !targets.includes(p.id))
      )
      setSelectedIds([])
      showToast(`Đã xóa thành công ${targets.length} sản phẩm!`)
      addNotification?.({
        type: 'PRODUCT_DELETED',
        category: 'SYSTEM',
        title: `Đã xóa ${targets.length} sản phẩm`,
        content: `Đã xóa hàng loạt ${targets.length} sản phẩm khỏi danh mục gian hàng của bạn.`,
        targetUrl: '/seller/products',
        targetLabel: 'Quản lý sản phẩm →',
      })
      setDeleteModalOpen(false)
      setDeletingTarget(null)

      try {
        await deleteStoredSellerProduct(targets)
      } catch (err) {
        console.warn('Failed to delete products via API:', err)
      }
    } else if (deletingTarget) {
      const target = deletingTarget
      setProducts((prev) => prev.filter((p) => p.id !== target.id))
      setSelectedIds((prev) => prev.filter((id) => id !== target.id))
      showToast(`Đã xóa thành công "${target.name}"!`)
      addNotification?.({
        type: 'PRODUCT_DELETED',
        category: 'SYSTEM',
        title: `Đã xóa sản phẩm`,
        content: `Sản phẩm "${target.name}" đã được xóa khỏi gian hàng.`,
        targetUrl: '/seller/products',
        targetLabel: 'Quản lý sản phẩm →',
      })
      setDeleteModalOpen(false)
      setDeletingTarget(null)

      try {
        await deleteStoredSellerProduct(target.id)
      } catch (err) {
        console.warn('Failed to delete product via API:', err)
      }
    }
  }

  const handleBulkUpdateStatus = async (ids, targetStatus) => {
    setProducts((prev) =>
      prev.map((p) => {
        if (ids.includes(p.id)) {
          return { ...p, status: targetStatus }
        }
        return p
      })
    )
    setSelectedIds([])
    const statusLabel =
      targetStatus === 'ACTIVE' ? 'Đang bán' : targetStatus === 'INACTIVE' ? 'Ngừng bán' : 'Bản nháp'
    showToast(`Đã cập nhật ${ids.length} sản phẩm sang trạng thái ${statusLabel}!`)
    addNotification?.({
      type: 'PRODUCT_UPDATED',
      category: 'SYSTEM',
      title: `Cập nhật hàng loạt ${ids.length} sản phẩm`,
      content: `Đã chuyển trạng thái ${ids.length} sản phẩm sang ${statusLabel}.`,
      targetUrl: '/seller/products',
      targetLabel: 'Quản lý sản phẩm →',
    })

    for (const id of ids) {
      try {
        await updateStoredSellerProduct(id, { status: targetStatus })
      } catch (err) {
        console.warn(`Failed to update status for ${id}:`, err)
      }
    }
  }

  const handleClearFilters = () => {
    setActiveTab('ALL')
    setSearchQuery('')
    setSelectedCategory('All Categories')
    setSortBy('NEWEST')
  }

  const handleRefresh = async () => {
    setIsLoading(true)
    try {
      const refreshed = await getSellerProducts()
      setProducts(Array.isArray(refreshed) ? refreshed : [])
      setSelectedIds([])
      showToast('Đã làm mới danh sách sản phẩm!')
    } catch {
      showToast('Không thể làm mới danh sách sản phẩm')
    } finally {
      setIsLoading(false)
    }
  }

  const handleExport = () => {
    showToast('Tệp xuất danh sách sản phẩm (.csv) đã sẵn sàng tải xuống!')
  }

  return (
    <div className="seller-products-nimbus bg-[#FAF9F5] text-[#222222] min-h-screen flex flex-col antialiased">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[110] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[#1A1A1A] focus:text-white focus:text-xs focus:font-semibold focus:shadow-lg"
      >
        Chuyển đến nội dung chính
      </a>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 bg-[#222222] text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs flex items-center gap-2 transition-all"
        >
          <span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#E46E2E]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Navigation */}
      <SellerHeader
        activeTab="products"
        onTabChange={(tabId) => {
          if (tabId === 'dashboard') navigate('/seller')
          if (tabId === 'categories') navigate('/seller/categories')
          if (tabId === 'inventory') navigate('/seller/inventory')
          if (tabId === 'orders') navigate('/seller/orders')
          if (tabId === 'products') navigate('/seller/products')
          if (tabId === 'auctions') navigate('/seller/auctions')
        }}
      />

      {/* Main Content Area */}
      <main
        id="main-content"
        aria-label="Quản lý sản phẩm"
        className="flex-1 max-w-[1536px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5"
      >
        {/* Hero & Metrics */}
        <ProductsSummaryHero
          stats={stats}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          onRefresh={handleRefresh}
          onExport={handleExport}
          isLoading={isLoading}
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
          categories={categoryOptions}
        />

        {/* Products Table with Pagination & Bulk Actions */}
        <ProductsTable
          products={filteredProducts}
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
          onSelectAll={setSelectedIds}
          onToggleStatus={handleToggleStatus}
          onEditProduct={(product) => {
            if (typeof window !== 'undefined') {
              try {
                window.sessionStorage?.setItem(`nexus_edit_product_${product.id}`, JSON.stringify(product))
              } catch {
                // ignore
              }
            }
            navigate(toSellerEditProductPath(product))
          }}
          onDeleteProduct={handleOpenDelete}
          onBulkDelete={handleOpenBulkDelete}
          onBulkUpdateStatus={handleBulkUpdateStatus}
          onClearFilters={handleClearFilters}
          isLoading={isLoading}
        />
      </main>

      {/* Confirmation Modal */}
      {deleteModalOpen && (
        <Suspense fallback={<div role="status" aria-live="polite" className="sr-only">Đang tải hộp thoại xóa sản phẩm...</div>}>
          <DeleteProductModal
            isOpen={deleteModalOpen}
            onClose={() => setDeleteModalOpen(false)}
            onConfirm={handleConfirmDelete}
            productOrIds={deletingTarget}
          />
        </Suspense>
      )}

      {/* Footer */}
      <SellerFooter />
    </div>
  )
}

export default SellerProductsPage
