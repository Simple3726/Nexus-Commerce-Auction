import { useState, useMemo, useEffect, useRef, lazy, Suspense, useCallback } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import AdminProductTable from '../../components/admin/products/AdminProductTable'
import DeleteProductModal from '../../components/admin/products/DeleteProductModal'
import { request } from '../../api/client'
import { getPublicUserProfile } from '../../api/user'
import { Badge, Button, Input, Select } from '../../components/ui'

const ProductDetailModal = lazy(() => import('../../components/admin/products/ProductDetailModal'))
const CreateProductModal = lazy(() => import('../../components/admin/products/CreateProductModal'))

const STATUS_DISPLAY = {
  active: 'ĐANG BÁN',
  draft: 'BẢN NHÁP',
  pending: 'CHỜ DUYỆT',
  inactive: 'TẠM NGƯNG',
}

const DEFAULT_CATEGORIES = [
  { value: 'Điện tử', label: 'Điện tử & Công nghệ' },
  { value: 'Đồng hồ', label: 'Đồng hồ cao cấp' },
  { value: 'Sưu tầm', label: 'Đồ sưu tầm' },
  { value: 'Thời trang', label: 'Thời trang & Đồ da' },
  { value: 'Phụ kiện', label: 'Máy tính & Phụ kiện' },
]

const STATUS_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Tất cả trạng thái' },
  { value: 'active', label: 'Đang bán' },
  { value: 'draft', label: 'Chờ duyệt / Bản nháp' },
  { value: 'inactive', label: 'Tạm ngưng / Khóa' },
]

const TYPE_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Tất cả hình thức' },
  { value: 'fixed', label: 'Giá cố định' },
  { value: 'auction', label: 'Lô đấu giá' },
]

function readFiltersFromUrl() {
  if (typeof window === 'undefined') {
    return { status: 'ALL', type: 'ALL', category: 'ALL', search: '' }
  }
  const params = new URLSearchParams(window.location.search)
  const rawStatus = (params.get('status') || '').toLowerCase()
  const rawType = (params.get('type') || '').toLowerCase()
  const rawCategory = params.get('category') || 'ALL'
  const rawSearch = params.get('q') || ''

  let status = 'ALL'
  if (rawStatus === 'draft' || rawStatus === 'pending') status = 'draft'
  else if (rawStatus === 'active') status = 'active'
  else if (rawStatus === 'inactive') status = 'inactive'

  let type = 'ALL'
  if (rawType === 'fixed') type = 'fixed'
  else if (rawType === 'auction') type = 'auction'

  return {
    status,
    type,
    category: rawCategory,
    search: rawSearch,
  }
}

function normalizeAdminProduct(p) {
  const isAuction = Boolean(p.is_auction_enabled ?? p.isAuctionEnabled)
  const priceVal = parseFloat(p.display_price ?? p.displayPrice ?? p.price ?? 0)
  const categoryName = typeof p.category === 'object' && p.category?.name
    ? p.category.name
    : (typeof p.category === 'string' ? p.category : 'Danh mục gian hàng')
  const statusLower = (p.status || 'draft').toLowerCase()
  const sellerId = p.seller_id || p.sellerId || p.seller?.id || null

  return {
    id: p.id,
    sellerId,
    title: p.title || p.name || 'Sản phẩm chưa đặt tên',
    sku: p.sku || `NX-${(p.id || '').slice(0, 8).toUpperCase()}`,
    image:
      p.image ||
      p.thumbnail ||
      'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=400&q=80',
    seller: p.seller || {
      id: sellerId,
      name: sellerId ? `Người bán #${String(sellerId).slice(0, 8)}` : 'Gian hàng trên sàn',
      handle: sellerId ? `@${String(sellerId).slice(0, 8)}` : '@gian_hang',
      tier: 'Tiêu chuẩn',
      verified: true,
    },
    category: categoryName,
    price: priceVal,
    priceFormatted: new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: p.currency || 'VND',
    }).format(priceVal),
    lotLabel: isAuction ? '(Lô đấu giá)' : null,
    priceSubText: isAuction ? 'Niêm yết đấu giá' : 'Mua ngay trực tiếp',
    status: statusLower,
    statusLabel: STATUS_DISPLAY[statusLower] || statusLower.toUpperCase(),
    type: isAuction ? 'auction' : 'fixed',
    typeLabel: isAuction ? 'Đấu giá' : 'Giá cố định',
    stock: p.stock ?? 0,
    description: p.description || '',
  }
}

export default function AdminProductManagementPage() {
  const [products, setProducts] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedProductForDetail, setSelectedProductForDetail] = useState(null)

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
        count: totalCount.toLocaleString('vi-VN'),
        growth: '0%',
        activeCount: `${activeCount.toLocaleString('vi-VN')} đang niêm yết`,
        subText: 'Sản phẩm toàn sàn',
        progress: totalCount > 0 ? `${Math.round((activeCount / totalCount) * 100)}%` : '0%',
      },
      liveAuctions: {
        count: auctionCount.toLocaleString('vi-VN'),
        lotsLive: 'lô đấu giá',
        escrowReserve: 'Bảo chứng ký quỹ',
        validatedRate: 'Đã thẩm định 100%',
        progress: totalCount > 0 ? `${Math.round((auctionCount / totalCount) * 100)}%` : '0%',
      },
      fixedPrice: {
        count: fixedCount.toLocaleString('vi-VN'),
        itemsCount: 'mặt hàng',
        coverage: totalCount > 0 ? `${Math.round((fixedCount / totalCount) * 100)}% mua ngay` : '0% mua ngay',
        syncTime: 'Đồng bộ trực tuyến',
        progress: totalCount > 0 ? `${Math.round((fixedCount / totalCount) * 100)}%` : '0%',
      },
      moderationQueue: {
        count: pendingCount.toLocaleString('vi-VN'),
        flaggedLots: 'Chờ duyệt / Nháp',
        actionRequired: pendingCount > 0 ? 'Cần quản trị viên xét duyệt' : 'Hàng đợi sạch',
        sla: 'Cập nhật tức thì',
        progress: totalCount > 0 ? `${Math.round((pendingCount / totalCount) * 100)}%` : '0%',
      },
    }
  }, [products])

  useEffect(() => {
    let isMounted = true
    const extractItems = (res) =>
      res?.data?.items ||
      res?.items ||
      (Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [])

    const loadProducts = async () => {
      if (isMounted) setIsLoading(true)
      try {
        const firstRes = await request('/products?limit=100&page=1')
        const firstItems = extractItems(firstRes)
        const pagination = firstRes?.data?.pagination || firstRes?.pagination
        const totalPages = Number(pagination?.total_pages || 1)

        let allItems = Array.isArray(firstItems) ? [...firstItems] : []
        if (totalPages > 1) {
          const restPages = Array.from({ length: totalPages - 1 }, (_, i) => i + 2)
          const restResponses = await Promise.all(
            restPages.map((p) => request(`/products?limit=100&page=${p}`).catch(() => null))
          )
          for (const res of restResponses) {
            const pageItems = extractItems(res)
            if (Array.isArray(pageItems)) {
              allItems = allItems.concat(pageItems)
            }
          }
        }

        const normalized = allItems.map(normalizeAdminProduct)
        if (isMounted) {
          setProducts(normalized)
          setIsLoading(false)
        }

        // Enrich real store/seller display names in background without blocking initial render
        const sellerIds = Array.from(
          new Set(normalized.map((item) => item.sellerId).filter(Boolean).map(String))
        )
        if (sellerIds.length > 0 && isMounted) {
          const profileMap = new Map()
          await Promise.allSettled(
            sellerIds.map(async (uid) => {
              const profile = await getPublicUserProfile(uid)
              if (profile && typeof profile === 'object') {
                profileMap.set(uid, profile)
              }
            })
          )
          if (isMounted && profileMap.size > 0) {
            const applySellerProfiles = (items) =>
              items.map((item) => {
                const sp = item.sellerId ? profileMap.get(String(item.sellerId)) : null
                if (!sp) return item
                const storeName = String(sp.store_name || sp.storeName || '').trim()
                const ownerName = String(sp.full_name || sp.fullName || sp.alias || '').trim()
                const resolvedName = storeName || ownerName || item.seller?.name
                const resolvedHandle =
                  storeName && ownerName && ownerName !== storeName
                    ? ownerName
                    : sp.alias
                    ? `@${sp.alias}`
                    : `ID: ${String(item.sellerId).slice(0, 8)}`
                return {
                  ...item,
                  seller: {
                    ...item.seller,
                    name: resolvedName,
                    handle: resolvedHandle,
                  },
                }
              })
            setProducts((prev) => applySellerProfiles(prev))
            setSelectedProductForDetail((prev) => {
              if (!prev) return null
              return applySellerProfiles([prev])[0] || prev
            })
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

  const initialUrlFilters = readFiltersFromUrl()
  const [searchQuery, setSearchQuery] = useState(initialUrlFilters.search)
  const [categoryFilter, setCategoryFilter] = useState(initialUrlFilters.category)
  const [statusFilter, setStatusFilter] = useState(initialUrlFilters.status)
  const [typeFilter, setTypeFilter] = useState(initialUrlFilters.type)
  const [selectedIds, setSelectedIds] = useState([])
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  const syncFiltersFromUrl = useCallback(() => {
    const next = readFiltersFromUrl()
    setStatusFilter(next.status)
    setTypeFilter(next.type)
    setCategoryFilter(next.category)
    setSearchQuery(next.search)
    setCurrentPage(1)
  }, [])

  useEffect(() => {
    window.addEventListener('popstate', syncFiltersFromUrl)
    return () => window.removeEventListener('popstate', syncFiltersFromUrl)
  }, [syncFiltersFromUrl])

  const activeNavId =
    statusFilter === 'draft'
      ? 'products_draft'
      : typeFilter === 'fixed'
      ? 'products_fixed'
      : 'products'

  const categoryFilterOptions = useMemo(() => {
    const optionMap = new Map(DEFAULT_CATEGORIES.map((c) => [c.value, c]))
    products.forEach((p) => {
      if (p.category && p.category !== 'Danh mục gian hàng' && !optionMap.has(p.category)) {
        optionMap.set(p.category, { value: p.category, label: p.category })
      }
    })
    return [
      { value: 'ALL', label: 'Tất cả danh mục' },
      ...Array.from(optionMap.values()),
    ]
  }, [products])

  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [productToEdit, setProductToEdit] = useState(null)
  const [productToDelete, setProductToDelete] = useState(null)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [toast, setToast] = useState(null)

  const searchInputRef = useRef(null)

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

  const filteredProducts = useMemo(() => {
    return products.filter((item) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchTitle = item.title.toLowerCase().includes(q)
        const matchSku = item.sku.toLowerCase().includes(q)
        const matchSeller = item.seller?.name?.toLowerCase().includes(q) || item.seller?.handle?.toLowerCase().includes(q)
        if (!matchTitle && !matchSku && !matchSeller) return false
      }

      if (categoryFilter !== 'ALL') {
        if (!item.category.toLowerCase().includes(categoryFilter.toLowerCase())) {
          return false
        }
      }

      if (statusFilter !== 'ALL') {
        if (statusFilter === 'active' && item.status !== 'active') return false
        if (statusFilter === 'draft' && item.status !== 'draft' && item.status !== 'pending') return false
        if (statusFilter === 'inactive' && item.status !== 'inactive') return false
      }

      if (typeFilter !== 'ALL') {
        if (item.type !== typeFilter) return false
      }

      return true
    })
  }, [products, searchQuery, categoryFilter, statusFilter, typeFilter])

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / rowsPerPage))
  const safeCurrentPage = Math.min(currentPage, totalPages)
  const paginatedProducts = useMemo(() => {
    const start = (safeCurrentPage - 1) * rowsPerPage
    return filteredProducts.slice(start, start + rowsPerPage)
  }, [filteredProducts, safeCurrentPage, rowsPerPage])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) setCurrentPage(1)
    })
    return () => {
      active = false
    }
  }, [searchQuery, categoryFilter, statusFilter, typeFilter, rowsPerPage])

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

  const handleViewDetails = (product) => {
    setSelectedProductForDetail(product)
    setIsDetailModalOpen(true)
  }

  const handleEditProduct = (product) => {
    setProductToEdit(product)
    setIsCreateModalOpen(true)
  }

  const handleToggleSuspend = async (product) => {
    if (!product?.id) return
    const isNowInactive = product.status === 'active' || product.status === 'draft'
    const newStatus = isNowInactive ? 'inactive' : 'active'
    const newStatusLabel = isNowInactive ? 'TẠM NGƯNG' : 'ĐANG BÁN'

    try {
      if (isNowInactive) {
        await request(`/admin/products/${product.id}/hide`, {
          method: 'POST',
          body: JSON.stringify({
            reason: 'Tạm ngưng hiển thị bởi Quản trị viên để rà soát danh mục',
          }),
        })
      } else {
        try {
          await request(`/admin/products/${product.id}/unhide`, {
            method: 'POST',
            body: JSON.stringify({
              reason: 'Kích hoạt mở bán lại sản phẩm bởi Quản trị viên',
            }),
          })
        } catch (unhideErr) {
          if (unhideErr?.status === 409) {
            await request(`/products/${product.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ status: 'ACTIVE' }),
            })
          } else {
            throw unhideErr
          }
        }
      }

      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id
            ? { ...p, status: newStatus, statusLabel: newStatusLabel }
            : p
        )
      )

      showToast(
        isNowInactive
          ? `Đã tạm ngưng hiển thị mã ${product.sku} để rà soát danh mục`
          : `Đã kích hoạt mở bán lại sản phẩm ${product.sku}`,
        isNowInactive ? 'block' : 'check_circle'
      )
    } catch (err) {
      showToast(
        `Không thể cập nhật trạng thái sản phẩm: ${err?.message || 'Vui lòng thử lại sau'}`,
        'error'
      )
    }
  }

  const handleAuditProduct = async (product) => {
    if (!product?.id) return
    try {
      try {
        await request(`/admin/products/${product.id}/unhide`, {
          method: 'POST',
          body: JSON.stringify({
            reason: 'Đã thẩm định và phê duyệt sản phẩm bởi Quản trị viên',
          }),
        })
      } catch (unhideErr) {
        if (unhideErr?.status === 409) {
          await request(`/products/${product.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'ACTIVE' }),
          })
        } else {
          throw unhideErr
        }
      }

      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id
            ? {
                ...p,
                status: 'active',
                statusLabel: 'ĐANG BÁN',
                statusNotice: null,
              }
            : p
        )
      )
      showToast(`Đã thẩm định và phê duyệt sản phẩm ${product.sku}`, 'verified_user')
    } catch (err) {
      showToast(
        `Không thể phê duyệt sản phẩm: ${err?.message || 'Vui lòng thử lại sau'}`,
        'error'
      )
    }
  }

  const handleSaveProduct = async (savedProduct, isEdit) => {
    try {
      if (isEdit && savedProduct?.id) {
        await request(`/products/${savedProduct.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: savedProduct.title,
            description: savedProduct.description || '',
            displayPrice: Number(savedProduct.price) || 0,
            currency: 'VND',
            isAuctionEnabled: savedProduct.type === 'auction',
          }),
        })
      }

      setProducts((prev) => {
        if (isEdit) {
          return prev.map((p) => (p.id === savedProduct.id ? savedProduct : p))
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('nexus_admin_products_updated'))
        }
        return [savedProduct, ...prev]
      })
      showToast(
        isEdit
          ? `Đã cập nhật thông số sản phẩm "${savedProduct.title}"`
          : `Đã thêm sản phẩm mới vào danh mục: ${savedProduct.title}`,
        isEdit ? 'edit' : 'add_circle'
      )
      setProductToEdit(null)
    } catch (err) {
      showToast(
        `Không thể lưu thay đổi sản phẩm: ${err?.message || 'Vui lòng thử lại sau'}`,
        'error'
      )
    }
  }

  const handleDeleteProduct = (product) => {
    setProductToDelete(product)
    setIsDeleteModalOpen(true)
  }

  const handleConfirmDelete = async (productId) => {
    if (!productId) return
    try {
      await request(`/products/${productId}`, {
        method: 'DELETE',
      })
      setProducts((prev) => {
        const updated = prev.filter((p) => p.id !== productId)
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('nexus_admin_products_updated'))
        }
        return updated
      })
      setSelectedIds((prev) => prev.filter((id) => id !== productId))
      showToast(`Đã xóa vĩnh viễn sản phẩm ${productToDelete?.title || productId} khỏi danh mục`, 'delete')
    } catch (err) {
      showToast(
        `Không thể xóa sản phẩm: ${err?.message || 'Vui lòng thử lại sau'}`,
        'error'
      )
    }
  }

  const handleExportCsv = () => {
    const headers = ['Mã ID', 'Tên sản phẩm', 'SKU', 'Gian hàng', 'Danh mục', 'Giá bán', 'Hình thức', 'Trạng thái', 'Tồn kho']
    const rows = filteredProducts.map((p) => [
      p.id,
      `"${p.title.replace(/"/g, '""')}"`,
      p.sku,
      `"${p.seller?.name || ''}"`,
      `"${p.category}"`,
      p.price,
      p.typeLabel,
      p.statusLabel,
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
    showToast('Đã xuất danh mục sản phẩm ra tệp CSV thành công', 'download')
  }

  return (
    <div
      className="bg-[#FAF9F5] font-nimbus text-[#1b1c1a] min-h-screen flex flex-col antialiased"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      <AdminHeader activeNav={activeNavId} />

      <div
        id="actionToast"
        role="status"
        aria-live="polite"
        className={`fixed bottom-6 right-6 z-50 transform transition-all duration-300 pointer-events-none flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#000000] text-white shadow-2xl border border-white/10 ${toast ? 'translate-y-0 opacity-100 scale-100' : 'translate-y-24 opacity-0 scale-95'
          }`}
      >
        <span className="material-symbols-outlined text-[20px] text-emerald-400" aria-hidden="true">
          {toast?.icon || 'check_circle'}
        </span>
        <span className="text-xs font-medium tracking-wide">
          {toast?.message}
        </span>
      </div>

      <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 flex-1 bg-[#FAF9F5]">
        <div className="flex flex-col w-full space-y-6">
          <section
            aria-label="Tiêu đề và tổng quan sản phẩm"
            className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex items-baseline gap-2.5 pt-0.5 flex-wrap">
                <h1
                  style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
                  className="text-2xl sm:text-[26px] leading-8 font-semibold text-[#222222] tracking-tight"
                >
                  Quản Lý Sản Phẩm Toàn Sàn
                </h1>
                <Badge variant="secondary" className="px-2.5 py-0.5 text-[11px] font-medium bg-[#efeeea] text-[#222222]">
                  Danh mục trung tâm
                </Badge>
              </div>

              <p className="text-xs text-[#434343] leading-relaxed">
                Kiểm duyệt sản phẩm niêm yết trên toàn nền tảng, kiểm soát trạng thái hiển thị và quản trị tồn kho.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 flex-wrap" aria-live="polite">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-[#E5E5E0] shadow-xs">
                <span className="w-2 h-2 rounded-full bg-[#16a34a]" aria-hidden="true"></span>
                <span className="text-[12px] text-[#434343]">Tổng niêm yết:</span>
                <span className="text-[12px] font-semibold text-[#222222]">
                  {products.length} sản phẩm
                </span>
              </div>

              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-[#E5E5E0] shadow-xs">
                <span className="w-2 h-2 rounded-full bg-[#E46E2E] animate-pulse" aria-hidden="true"></span>
                <span className="text-[12px] text-[#434343]">Chờ kiểm duyệt:</span>
                <span className="text-[12px] font-bold text-[#c25419]">
                  {products.filter((p) => p.status === 'draft' || p.status === 'pending' || p.status === 'inactive').length} mặt hàng
                </span>
              </div>
            </div>
          </section>

          <section
            aria-label="Chỉ số danh mục sản phẩm"
            className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
          >
            <article className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5E5E0] flex flex-col justify-between transition-all hover:border-[#cfc4c5] shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-xs text-[#434343] font-medium">
                  Tổng Danh Mục Sản Phẩm
                </h2>
                <span className="w-7 h-7 rounded-lg bg-[#FAF9F5] flex items-center justify-center text-[#222222]" aria-hidden="true">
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
                  <span className="inline-flex items-center text-[12px] font-medium text-[#15803d]">
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      arrow_upward
                    </span>
                    {metrics.totalCatalog.growth}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[#434343]">
                  <span>{metrics.totalCatalog.activeCount}</span>
                  <span className="text-[#525252]">{metrics.totalCatalog.subText}</span>
                </div>
              </div>
              <div className="w-full bg-[#efeeea] h-1 rounded-full mt-3 overflow-hidden" role="progressbar" aria-label="Tỷ lệ sản phẩm đang bán" aria-valuenow={parseInt(metrics.totalCatalog.progress, 10) || 0} aria-valuemin={0} aria-valuemax={100}>
                <div
                  className="bg-[#222222] h-full rounded-full"
                  style={{ width: metrics.totalCatalog.progress }}
                ></div>
              </div>
            </article>

            <article className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5E5E0] flex flex-col justify-between transition-all hover:border-[#cfc4c5] shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-xs text-[#434343] font-medium">
                  Sản Phẩm Đấu Giá
                </h2>
                <span className="w-7 h-7 rounded-lg bg-[#FAF9F5] flex items-center justify-center text-[#c25419]" aria-hidden="true">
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
                  <span className="text-[#15803d] font-medium">
                    {metrics.liveAuctions.validatedRate}
                  </span>
                </div>
              </div>
              <div className="w-full bg-[#efeeea] h-1 rounded-full mt-3 overflow-hidden" role="progressbar" aria-label="Tỷ lệ sản phẩm đấu giá" aria-valuenow={parseInt(metrics.liveAuctions.progress, 10) || 0} aria-valuemin={0} aria-valuemax={100}>
                <div
                  className="bg-[#E46E2E] h-full rounded-full"
                  style={{ width: metrics.liveAuctions.progress }}
                ></div>
              </div>
            </article>

            <article className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5E5E0] flex flex-col justify-between transition-all hover:border-[#cfc4c5] shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-xs text-[#434343] font-medium">
                  Niêm Yết Giá Cố Định
                </h2>
                <span className="w-7 h-7 rounded-lg bg-[#FAF9F5] flex items-center justify-center text-[#222222]" aria-hidden="true">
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
                  <span className="text-[#525252]">{metrics.fixedPrice.syncTime}</span>
                </div>
              </div>
              <div className="w-full bg-[#efeeea] h-1 rounded-full mt-3 overflow-hidden" role="progressbar" aria-label="Tỷ lệ sản phẩm giá cố định" aria-valuenow={parseInt(metrics.fixedPrice.progress, 10) || 0} aria-valuemin={0} aria-valuemax={100}>
                <div
                  className="bg-[#222222] h-full rounded-full"
                  style={{ width: metrics.fixedPrice.progress }}
                ></div>
              </div>
            </article>

            <article className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5E5E0] flex flex-col justify-between transition-all hover:border-[#cfc4c5] shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-xs text-[#434343] font-medium">
                  Hàng Đợi Kiểm Duyệt
                </h2>
                <span className="w-7 h-7 rounded-lg bg-[#ffdad6] flex items-center justify-center text-[#ba1a1a]" aria-hidden="true">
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
                  <span className="text-[#525252]">{metrics.moderationQueue.sla}</span>
                </div>
              </div>
              <div className="w-full bg-[#efeeea] h-1 rounded-full mt-3 overflow-hidden" role="progressbar" aria-label="Tỷ lệ hàng đợi kiểm duyệt" aria-valuenow={parseInt(metrics.moderationQueue.progress, 10) || 0} aria-valuemin={0} aria-valuemax={100}>
                <div
                  className="bg-[#ba1a1a] h-full rounded-full"
                  style={{ width: metrics.moderationQueue.progress }}
                ></div>
              </div>
            </article>
          </section>

          <section
            aria-label="Tìm kiếm và bộ lọc sản phẩm"
            className="bg-white rounded-2xl p-3 border border-[#E5E5E0] flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 shadow-xs"
          >
            <div className="relative flex-1 w-full sm:min-w-[260px]">
              <label htmlFor="product-search-input" className="sr-only">
                Tìm sản phẩm theo tên, mã SKU hoặc tên gian hàng
              </label>
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#525252] pointer-events-none" aria-hidden="true">
                search
              </span>
              <Input
                ref={searchInputRef}
                id="product-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Tìm sản phẩm theo tên, mã SKU hoặc tên gian hàng"
                placeholder="Tìm sản phẩm theo tên, mã SKU hoặc tên gian hàng..."
                className="h-9 pl-9 pr-4 bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222] placeholder:text-[#525252]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Select
                id="product-category-filter"
                ariaLabel="Lọc theo danh mục"
                value={categoryFilter}
                onValueChange={setCategoryFilter}
                options={categoryFilterOptions}
                size="sm"
                className="w-44 sm:w-48"
                triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
              />

              <Select
                id="product-status-filter"
                ariaLabel="Lọc theo trạng thái"
                value={statusFilter}
                onValueChange={setStatusFilter}
                options={STATUS_FILTER_OPTIONS}
                size="sm"
                className="w-44 sm:w-48"
                triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
              />

              <Select
                id="product-type-filter"
                ariaLabel="Lọc theo hình thức"
                value={typeFilter}
                onValueChange={setTypeFilter}
                options={TYPE_FILTER_OPTIONS}
                size="sm"
                className="w-40 sm:w-44"
                triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
              />

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery('')
                  setCategoryFilter('ALL')
                  setStatusFilter('ALL')
                  setTypeFilter('ALL')
                  if (typeof window !== 'undefined' && window.location.search) {
                    window.history.replaceState({}, '', window.location.pathname)
                  }
                  showToast('Đã đặt lại bộ lọc danh mục sản phẩm', 'tune')
                }}
                className="gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">tune</span>
                <span>Đặt lại lọc</span>
              </Button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                className="gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  download
                </span>
                <span>Xuất CSV</span>
              </Button>

              <Button
                variant="brand"
                size="sm"
                onClick={() => {
                  setProductToEdit(null)
                  setIsCreateModalOpen(true)
                }}
                className="gap-1.5"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
                <span>Thêm Sản Phẩm</span>
              </Button>
            </div>
          </section>

          <AdminProductTable
            products={paginatedProducts}
            totalCount={filteredProducts.length}
            isLoading={isLoading}
            selectedIds={selectedIds}
            onToggleSelectAll={handleToggleSelectAll}
            onToggleSelectOne={handleToggleSelectOne}
            onViewDetails={handleViewDetails}
            onEditProduct={handleEditProduct}
            onToggleSuspend={handleToggleSuspend}
            onAuditProduct={handleAuditProduct}
            onDeleteProduct={handleDeleteProduct}
            currentPage={safeCurrentPage}
            rowsPerPage={rowsPerPage}
            onPageChange={setCurrentPage}
            onRowsPerPageChange={(val) => {
              setRowsPerPage(val)
              setCurrentPage(1)
            }}
          />
        </div>
      </main>

      <Suspense fallback={null}>
        {isDetailModalOpen && (
          <ProductDetailModal
            product={selectedProductForDetail}
            isOpen={isDetailModalOpen}
            onClose={() => setIsDetailModalOpen(false)}
            onEdit={handleEditProduct}
            onDelete={handleDeleteProduct}
          />
        )}

        {isCreateModalOpen && (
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
        )}
      </Suspense>

      <DeleteProductModal
        product={productToDelete}
        isOpen={isDeleteModalOpen}
        onClose={() => {
          setIsDeleteModalOpen(false)
          setProductToDelete(null)
        }}
        onConfirmDelete={handleConfirmDelete}
      />

      <AdminFooter />
    </div>
  )
}
