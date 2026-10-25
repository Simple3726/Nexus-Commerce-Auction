import { useState, useMemo, useEffect, useRef } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import AdminProductTable from '../../components/admin/products/AdminProductTable'
import ProductDetailModal from '../../components/admin/products/ProductDetailModal'
import CreateProductModal from '../../components/admin/products/CreateProductModal'
import DeleteProductModal from '../../components/admin/products/DeleteProductModal'
import { request } from '../../api/client'

export function normalizeAdminProduct(p) {
  const isAuction = Boolean(p.is_auction_enabled ?? p.isAuctionEnabled)
  const priceVal = parseFloat(p.display_price ?? p.displayPrice ?? p.price ?? 0)
  const categoryName = typeof p.category === 'object' && p.category?.name
    ? p.category.name
    : (typeof p.category === 'string' ? p.category : 'Store Category')
  const statusLower = (p.status || 'draft').toLowerCase()

  return {
    id: p.id,
    title: p.title || p.name || 'Untitled Product',
    sku: p.sku || `NX-${(p.id || '').slice(0, 8).toUpperCase()}`,
    image:
      p.image ||
      p.thumbnail ||
      'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=400&q=80',
    seller: p.seller || {
      name: p.seller_id ? `Seller #${p.seller_id.slice(0, 8)}` : 'Platform Seller',
      handle: p.seller_id ? `@${p.seller_id.slice(0, 8)}` : '@seller',
      tier: 'Standard',
      verified: true,
    },
    category: categoryName,
    price: priceVal,
    priceFormatted: new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: p.currency || 'VND',
    }).format(priceVal),
    lotLabel: isAuction ? '(Auction Lot)' : null,
    priceSubText: isAuction ? 'Auction Listing' : 'Direct Purchase',
    status: statusLower,
    statusLabel: statusLower.toUpperCase(),
    type: isAuction ? 'auction' : 'fixed',
    typeLabel: isAuction ? 'Auction' : 'Fixed Price',
    stock: p.stock ?? 10,
    description: p.description || '',
  }
}

export default function AdminProductManagementPage() {
  const [products, setProducts] = useState(() => {
    try {
      const saved = localStorage.getItem('nexus_admin_products')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) {
          const realProds = parsed.filter((p) => !p.id || !String(p.id).startsWith('prod-'))
          if (realProds.length > 0) return realProds
          localStorage.removeItem('nexus_admin_products')
        }
      }
    } catch {
      // ignore
    }
    return []
  })
  const [isLoading, setIsLoading] = useState(false)

  // Dynamic live catalog metrics
  const metrics = useMemo(() => {
    const totalCount = products.length
    const activeCount = products.filter((p) => p.status === 'active').length
    const auctionCount = products.filter((p) => p.type === 'auction').length
    const fixedCount = products.filter((p) => p.type === 'fixed').length
    const pendingCount = products.filter(
      (p) => p.status === 'draft' || p.status === 'pending' || p.status === 'inactive'
    ).length

    return {
      totalCatalog: {
        count: totalCount.toLocaleString(),
        growth: '+0.0%',
        activeCount: `${activeCount.toLocaleString()} Active in market`,
        subText: 'Catalog items',
        progress: totalCount > 0 ? `${Math.round((activeCount / totalCount) * 100)}%` : '0%',
      },
      liveAuctions: {
        count: auctionCount.toLocaleString(),
        lotsLive: 'Lots live',
        escrowReserve: 'Live Escrow Reserve',
        validatedRate: '100% Validated',
        progress: totalCount > 0 ? `${Math.round((auctionCount / totalCount) * 100)}%` : '0%',
      },
      fixedPrice: {
        count: fixedCount.toLocaleString(),
        itemsCount: 'Items',
        coverage: totalCount > 0 ? `${Math.round((fixedCount / totalCount) * 100)}% Instant Buy` : '0% Instant Buy',
        syncTime: 'Live synced',
        progress: totalCount > 0 ? `${Math.round((fixedCount / totalCount) * 100)}%` : '0%',
      },
      moderationQueue: {
        count: pendingCount.toLocaleString(),
        flaggedLots: 'Pending / Draft',
        actionRequired: pendingCount > 0 ? 'Requires Admin Action' : 'All clear',
        sla: 'Live queue',
        progress: totalCount > 0 ? `${Math.round((pendingCount / totalCount) * 100)}%` : '0%',
      },
    }
  }, [products])

  // Live backend sync on mount & real-time update listeners
  useEffect(() => {
    let isMounted = true
    const loadProducts = async () => {
      try {
        setIsLoading(true)
        const res = await request('/products?limit=100')
        const items =
          res?.data?.items ||
          res?.items ||
          (Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [])
        if (isMounted && Array.isArray(items)) {
          const normalized = items.map(normalizeAdminProduct)
          setProducts(normalized)
          try {
            localStorage.setItem('nexus_admin_products', JSON.stringify(normalized))
          } catch {
            // ignore
          }
        }
      } catch (err) {
        console.warn('Could not load products from backend:', err?.message || err)
      } finally {
        if (isMounted) setIsLoading(false)
      }
    }

    loadProducts()

    const handleUpdated = () => {
      loadProducts()
    }
    window.addEventListener('nexus_admin_products_updated', handleUpdated)
    window.addEventListener('nexus_seller_products_updated', handleUpdated)

    return () => {
      isMounted = false
      window.removeEventListener('nexus_admin_products_updated', handleUpdated)
      window.removeEventListener('nexus_seller_products_updated', handleUpdated)
    }
  }, [])

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All Categories')
  const [statusFilter, setStatusFilter] = useState('All Statuses')
  const [typeFilter, setTypeFilter] = useState('All Types')
  const [selectedIds, setSelectedIds] = useState([])
  const [rowsPerPage, setRowsPerPage] = useState(10)

  // Modals & Drawers state
  const [selectedProductForDetail, setSelectedProductForDetail] = useState(null)
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [productToEdit, setProductToEdit] = useState(null)
  const [productToDelete, setProductToDelete] = useState(null)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [toast, setToast] = useState(null)

  const searchInputRef = useRef(null)

  // Global Keyboard Shortcut: ⌘K / Ctrl+K focuses search
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        if (searchInputRef.current) {
          searchInputRef.current.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const showToast = (message, icon = 'check_circle') => {
    setToast({ message, icon })
    if (window.productToastTimer) clearTimeout(window.productToastTimer)
    window.productToastTimer = setTimeout(() => {
      setToast(null)
    }, 3200)
  }

  // Filter products logic
  const filteredProducts = useMemo(() => {
    return products.filter((item) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchTitle = item.title.toLowerCase().includes(q)
        const matchSku = item.sku.toLowerCase().includes(q)
        const matchSeller = item.seller?.name.toLowerCase().includes(q) || item.seller?.handle.toLowerCase().includes(q)
        if (!matchTitle && !matchSku && !matchSeller) return false
      }

      // Category
      if (categoryFilter !== 'All Categories') {
        if (!item.category.toLowerCase().includes(categoryFilter.toLowerCase())) {
          return false
        }
      }

      // Status
      if (statusFilter !== 'All Statuses') {
        if (statusFilter === 'Active' && item.status !== 'active') return false
        if (statusFilter === 'Draft' && item.status !== 'draft') return false
        if (statusFilter === 'Inactive / Suspended' && item.status !== 'inactive')
          return false
      }

      // Type
      if (typeFilter !== 'All Types') {
        if (typeFilter === 'Fixed Price' && item.type !== 'fixed') return false
        if (typeFilter === 'Auction Lot' && item.type !== 'auction') return false
      }

      return true
    })
  }, [products, searchQuery, categoryFilter, statusFilter, typeFilter])

  // Selection handlers
  const handleToggleSelectAll = () => {
    if (selectedIds.length === filteredProducts.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(filteredProducts.map((p) => p.id))
    }
  }

  const handleToggleSelectOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    )
  }

  // Actions
  const handleViewDetails = (product) => {
    setSelectedProductForDetail(product)
    setIsDetailModalOpen(true)
  }

  const handleEditProduct = (product) => {
    setProductToEdit(product)
    setIsCreateModalOpen(true)
  }

  const handleToggleSuspend = (product) => {
    const isNowInactive = product.status === 'active' || product.status === 'draft'
    const newStatus = isNowInactive ? 'inactive' : 'active'
    const newStatusLabel = isNowInactive ? 'INACTIVE' : 'ACTIVE'

    setProducts((prev) =>
      prev.map((p) =>
        p.id === product.id
          ? { ...p, status: newStatus, statusLabel: newStatusLabel }
          : p
      )
    )

    showToast(
      isNowInactive
        ? `Suspended listing ${product.sku} for catalog review`
        : `Reactivated listing ${product.sku}`,
      isNowInactive ? 'block' : 'check_circle'
    )
  }

  const handleAuditProduct = (product) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === product.id
          ? {
              ...p,
              status: 'active',
              statusLabel: 'ACTIVE',
              statusNotice: null,
            }
          : p
      )
    )
    showToast(`Authenticated & Verified Lot ${product.sku}`, 'verified_user')
  }

  const handleSaveProduct = (savedProduct, isEdit) => {
    setProducts((prev) => {
      let updated
      if (isEdit) {
        updated = prev.map((p) => (p.id === savedProduct.id ? savedProduct : p))
      } else {
        updated = [savedProduct, ...prev]
      }
      try {
        localStorage.setItem('nexus_admin_products', JSON.stringify(updated))
        window.dispatchEvent(new Event('nexus_admin_products_updated'))
      } catch {
        // ignore
      }
      return updated
    })
    showToast(
      isEdit
        ? `Updated specifications for "${savedProduct.title}"`
        : `Registered new product: ${savedProduct.title}`,
      isEdit ? 'edit' : 'add_circle'
    )
    setProductToEdit(null)
  }

  const handleDeleteProduct = (product) => {
    setProductToDelete(product)
    setIsDeleteModalOpen(true)
  }

  const handleConfirmDelete = (productId) => {
    setProducts((prev) => {
      const updated = prev.filter((p) => p.id !== productId)
      try {
        localStorage.setItem('nexus_admin_products', JSON.stringify(updated))
        window.dispatchEvent(new Event('nexus_admin_products_updated'))
      } catch {
        // ignore
      }
      return updated
    })
    setSelectedIds((prev) => prev.filter((id) => id !== productId))
    showToast(`Purged product ${productToDelete?.title || productId} from catalog`, 'delete')
  }

  const handleExportCsv = () => {
    const headers = ['ID', 'Title', 'SKU', 'Seller', 'Category', 'Price', 'Type', 'Status', 'Stock']
    const rows = filteredProducts.map((p) => [
      p.id,
      `"${p.title.replace(/"/g, '""')}"`,
      p.sku,
      `"${p.seller?.name || ''}"`,
      `"${p.category}"`,
      p.price,
      p.type,
      p.status,
      p.stock,
    ])

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')

    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `nexus_admin_products_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast('Catalog exported to CSV successfully', 'download')
  }

  return (
    <div className="bg-[#FAF9F5] font-sans text-[#1b1c1a] min-h-screen flex flex-col antialiased">
      {/* Global Admin Header */}
      <AdminHeader activeNav="products" />

      {/* Floating Action Confirmation Toast */}
      <div
        id="actionToast"
        aria-live="polite"
        className={`fixed bottom-6 right-6 z-50 transform transition-all duration-300 pointer-events-none flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#000000] text-white shadow-2xl border border-white/10 ${
          toast ? 'translate-y-0 opacity-100 scale-100' : 'translate-y-24 opacity-0 scale-95'
        }`}
      >
        <span className="material-symbols-outlined text-[20px] text-emerald-400">
          {toast?.icon || 'check_circle'}
        </span>
        <span className="text-xs font-medium tracking-wide">
          {toast?.message}
        </span>
      </div>

      <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-12 flex-1 bg-[#FAF9F5]">
        <div className="flex flex-col w-full space-y-6">
          {/* 1. Breadcrumbs & Top Section */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <nav className="flex items-center gap-1.5 text-xs text-[#434343]">
                <span
                  onClick={() => window.nexusNavigate && window.nexusNavigate('/admin')}
                  className="hover:text-[#222222] transition-colors cursor-pointer"
                >
                  Admin Portal
                </span>
                <span className="material-symbols-outlined text-[14px] text-[#434343]/60">
                  chevron_right
                </span>
                <span className="hover:text-[#222222] transition-colors cursor-pointer">
                  Catalog Governance
                </span>
                <span className="material-symbols-outlined text-[14px] text-[#434343]/60">
                  chevron_right
                </span>
                <span className="text-[#222222] font-semibold">
                  Product Management
                </span>
              </nav>

              <div className="flex items-baseline gap-2.5 pt-0.5">
                <h1 className="text-2xl sm:text-[26px] leading-8 font-semibold text-[#222222] tracking-tight">
                  Product Management
                </h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#efeeea] text-[#434343]">
                  Global Registry
                </span>
              </div>

              <p className="text-xs text-[#434343] leading-relaxed">
                Platform-wide product catalog moderation, status control, and inventory governance.
              </p>
            </div>

            {/* Quick Action Stats Badges */}
            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-[#E5E5E0] shadow-xs">
                <span className="w-2 h-2 rounded-full bg-[#16a34a]"></span>
                <span className="text-[12px] text-[#434343]">Total Listed:</span>
                <span className="text-[12px] font-semibold text-[#222222]">
                  {products.length} Products
                </span>
              </div>

              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-[#E5E5E0] shadow-xs">
                <span className="w-2 h-2 rounded-full bg-[#E46E2E] animate-pulse"></span>
                <span className="text-[12px] text-[#434343]">Pending Review:</span>
                <span className="text-[12px] font-bold text-[#E46E2E]">
                  {products.filter((p) => p.status === 'draft' || p.status === 'inactive').length} Items
                </span>
              </div>
            </div>
          </div>

          {/* 2. Top Summary Metric Cards (4-column grid) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* Card 1: Total Catalog Items */}
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5E5E0] flex flex-col justify-between transition-all hover:border-[#cfc4c5] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#434343] font-medium">
                  Total Catalog Items
                </span>
                <span className="w-7 h-7 rounded-lg bg-[#FAF9F5] flex items-center justify-center text-[#222222]">
                  <span className="material-symbols-outlined text-[18px]">
                    inventory_2
                  </span>
                </span>
              </div>
              <div className="mt-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold tracking-tight text-[#222222]">
                    {metrics.totalCatalog.count}
                  </span>
                  <span className="inline-flex items-center text-[12px] font-medium text-[#16a34a]">
                    <span className="material-symbols-outlined text-[14px]">
                      arrow_upward
                    </span>
                    {metrics.totalCatalog.growth}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[#434343]">
                  <span>{metrics.totalCatalog.activeCount}</span>
                  <span className="text-[#434343]/70">{metrics.totalCatalog.subText}</span>
                </div>
              </div>
              <div className="w-full bg-[#efeeea] h-1 rounded-full mt-3 overflow-hidden">
                <div
                  className="bg-[#222222] h-full rounded-full"
                  style={{ width: metrics.totalCatalog.progress }}
                ></div>
              </div>
            </div>

            {/* Card 2: Live Auction Lots */}
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5E5E0] flex flex-col justify-between transition-all hover:border-[#cfc4c5] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#434343] font-medium">
                  Live Auction Lots
                </span>
                <span className="w-7 h-7 rounded-lg bg-[#FAF9F5] flex items-center justify-center text-[#E46E2E]">
                  <span className="material-symbols-outlined text-[18px]">
                    gavel
                  </span>
                </span>
              </div>
              <div className="mt-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold tracking-tight text-[#222222]">
                    {metrics.liveAuctions.count}
                  </span>
                  <span className="text-[12px] text-[#434343] font-normal">
                    {metrics.liveAuctions.lotsLive}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[#434343]">
                  <span className="text-[#222222] font-semibold">
                    {metrics.liveAuctions.escrowReserve}
                  </span>
                  <span className="text-[#16a34a] font-medium">
                    {metrics.liveAuctions.validatedRate}
                  </span>
                </div>
              </div>
              <div className="w-full bg-[#efeeea] h-1 rounded-full mt-3 overflow-hidden">
                <div
                  className="bg-[#E46E2E] h-full rounded-full"
                  style={{ width: metrics.liveAuctions.progress }}
                ></div>
              </div>
            </div>

            {/* Card 3: Fixed-Price Listings */}
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5E5E0] flex flex-col justify-between transition-all hover:border-[#cfc4c5] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#434343] font-medium">
                  Fixed-Price Listings
                </span>
                <span className="w-7 h-7 rounded-lg bg-[#FAF9F5] flex items-center justify-center text-[#222222]">
                  <span className="material-symbols-outlined text-[18px]">
                    shopping_bag
                  </span>
                </span>
              </div>
              <div className="mt-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold tracking-tight text-[#222222]">
                    {metrics.fixedPrice.count}
                  </span>
                  <span className="text-[12px] text-[#434343] font-normal">
                    {metrics.fixedPrice.itemsCount}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[#434343]">
                  <span>{metrics.fixedPrice.coverage}</span>
                  <span className="text-[#434343]/70">{metrics.fixedPrice.syncTime}</span>
                </div>
              </div>
              <div className="w-full bg-[#efeeea] h-1 rounded-full mt-3 overflow-hidden">
                <div
                  className="bg-[#222222] h-full rounded-full"
                  style={{ width: metrics.fixedPrice.progress }}
                ></div>
              </div>
            </div>

            {/* Card 4: Moderation Queue */}
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5E5E0] flex flex-col justify-between transition-all hover:border-[#cfc4c5] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#434343] font-medium">
                  Moderation Queue
                </span>
                <span className="w-7 h-7 rounded-lg bg-[#ffdad6] flex items-center justify-center text-[#ba1a1a]">
                  <span className="material-symbols-outlined text-[18px]">
                    flip_camera_ios
                  </span>
                </span>
              </div>
              <div className="mt-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold tracking-tight text-[#ba1a1a]">
                    {metrics.moderationQueue.count}
                  </span>
                  <span className="text-[12px] font-semibold text-[#ba1a1a]">
                    {metrics.moderationQueue.flaggedLots}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[#434343]">
                  <span className="font-medium text-[#ba1a1a]">
                    {metrics.moderationQueue.actionRequired}
                  </span>
                  <span className="text-[#434343]/70">{metrics.moderationQueue.sla}</span>
                </div>
              </div>
              <div className="w-full bg-[#efeeea] h-1 rounded-full mt-3 overflow-hidden">
                <div
                  className="bg-[#ba1a1a] h-full rounded-full"
                  style={{ width: metrics.moderationQueue.progress }}
                ></div>
              </div>
            </div>
          </div>

          {/* 3. Main Toolbar & Search Filter Bar */}
          <div className="bg-white rounded-2xl p-3 border border-[#E5E5E0] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 shadow-xs">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[280px]">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#434343]/70 pointer-events-none">
                search
              </span>
              <input
                ref={searchInputRef}
                id="product-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products by name, SKU, or seller ID..."
                className="w-full pl-9 pr-14 py-2 bg-[#FAF9F5] border border-[#E5E5E0] rounded-xl text-xs text-[#222222] placeholder-[#434343]/60 focus:outline-none focus:border-[#222222] transition-colors"
              />
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center pointer-events-none">
                <kbd className="px-1.5 py-0.5 text-[10px] font-semibold font-mono bg-[#efeeea] text-[#434343] rounded border border-[#E5E5E0]">
                  ⌘K
                </kbd>
              </div>
            </div>

            {/* Filters Group */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Category Filter */}
              <div className="relative">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="appearance-none bg-[#FAF9F5] border border-[#E5E5E0] text-[#434343] text-xs pl-3 pr-8 py-2 rounded-xl cursor-pointer hover:border-[#222222] focus:outline-none focus:border-[#222222] transition-colors"
                >
                  <option>All Categories</option>
                  <option>Electronics</option>
                  <option>Horology &amp; Luxury Watches</option>
                  <option>Collectibles</option>
                  <option>Fashion &amp; Leather Goods</option>
                  <option>Computing &amp; Peripherals</option>
                </select>
                <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[16px] text-[#434343] pointer-events-none">
                  expand_more
                </span>
              </div>

              {/* Status Filter */}
              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="appearance-none bg-[#FAF9F5] border border-[#E5E5E0] text-[#434343] text-xs pl-3 pr-8 py-2 rounded-xl cursor-pointer hover:border-[#222222] focus:outline-none focus:border-[#222222] transition-colors"
                >
                  <option>All Statuses</option>
                  <option>Active</option>
                  <option>Draft</option>
                  <option>Inactive / Suspended</option>
                </select>
                <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[16px] text-[#434343] pointer-events-none">
                  expand_more
                </span>
              </div>

              {/* Listing Type Filter */}
              <div className="relative">
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="appearance-none bg-[#FAF9F5] border border-[#E5E5E0] text-[#434343] text-xs pl-3 pr-8 py-2 rounded-xl cursor-pointer hover:border-[#222222] focus:outline-none focus:border-[#222222] transition-colors"
                >
                  <option>All Types</option>
                  <option>Fixed Price</option>
                  <option>Auction Lot</option>
                </select>
                <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[16px] text-[#434343] pointer-events-none">
                  expand_more
                </span>
              </div>

              {/* More Filters button */}
              <button
                type="button"
                onClick={() => showToast('Advanced catalog filters opened', 'tune')}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#FAF9F5] border border-[#E5E5E0] text-[#434343] hover:text-[#222222] hover:border-[#222222] text-xs rounded-xl transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">tune</span>
                <span>More Filters</span>
              </button>
            </div>

            {/* Actions Right */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#FAF9F5] border border-[#E5E5E0] text-[#434343] hover:text-[#222222] hover:border-[#222222] text-xs font-medium rounded-xl transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">
                  download
                </span>
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setProductToEdit(null)
                  setIsCreateModalOpen(true)
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#E46E2E] hover:bg-[#d46123] text-white text-xs font-semibold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
                <span>Add Product</span>
              </button>
            </div>
          </div>

          {/* 4. High-Density Product Data Table */}
          <AdminProductTable
            products={filteredProducts}
            selectedIds={selectedIds}
            onToggleSelectAll={handleToggleSelectAll}
            onToggleSelectOne={handleToggleSelectOne}
            onViewDetails={handleViewDetails}
            onEditProduct={handleEditProduct}
            onToggleSuspend={handleToggleSuspend}
            onAuditProduct={handleAuditProduct}
            onDeleteProduct={handleDeleteProduct}
            currentPage={1}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={setRowsPerPage}
          />

          {/* 6. Quick Catalog Governance Notice / Protocol Footnote */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5E5E0] flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#efeeea] text-[#222222] flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]">
                  policy
                </span>
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-[13px] font-bold text-[#222222] tracking-wide uppercase">
                    NEXUS Catalog Integrity Guidelines &amp; Protocol v4.18
                  </h2>
                  <span className="px-2 py-0.5 text-[10px] font-semibold bg-[#e7f7ed] text-[#15803d] rounded-full">
                    Active Enforcement
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#434343] max-w-4xl">
                  Escrow release triggers strictly enforce verified carrier tracking and 48-hour buyer inspection acceptance. Any lot flagged for counterfeit or unverified authenticity will automatically forfeit seller performance bond and incur a 72-hour freeze on pending payout distributions.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0 self-end md:self-center">
              <a
                href="#escalation-sla"
                onClick={(e) => {
                  e.preventDefault()
                  showToast('Viewing Escalation SLA Terms', 'description')
                }}
                className="text-xs text-[#434343] hover:text-[#222222] underline underline-offset-2 transition-colors cursor-pointer"
              >
                View Escalation SLA
              </a>
              <a
                href="#policy-docs"
                onClick={(e) => {
                  e.preventDefault()
                  showToast('Opening Compliance & Audit Policy Dossier', 'menu_book')
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#E46E2E] hover:underline cursor-pointer"
              >
                <span>Audit Policy Docs</span>
                <span className="material-symbols-outlined text-[14px]">
                  arrow_forward
                </span>
              </a>
            </div>
          </div>
        </div>
      </main>

      {/* Product Detail Modal */}
      <ProductDetailModal
        product={selectedProductForDetail}
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        onEdit={handleEditProduct}
        onDelete={handleDeleteProduct}
      />

      {/* Create / Edit Product Modal */}
      <CreateProductModal
        key={productToEdit ? `edit-${productToEdit.id}` : 'create-new-product'}
        productToEdit={productToEdit}
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false)
          setProductToEdit(null)
        }}
        onSave={handleSaveProduct}
      />

      {/* Delete Product Modal */}
      <DeleteProductModal
        product={productToDelete}
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false)
          setProductToDelete(null)
        }}
        onConfirmDelete={handleConfirmDelete}
      />

      {/* Global Admin Footer */}
      <AdminFooter />
    </div>
  )
}
