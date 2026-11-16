import { useState, useMemo, useEffect, useRef } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import AdminProductTable from '../../components/admin/products/AdminProductTable'
import ProductDetailModal from '../../components/admin/products/ProductDetailModal'
import CreateProductModal from '../../components/admin/products/CreateProductModal'
import DeleteProductModal from '../../components/admin/products/DeleteProductModal'
import { request } from '../../api/client'
import { Badge } from '../../components/ui/badge'
import { Button } from '../../components/ui/button'

const STATUS_DISPLAY = {
  active: 'ĐANG BÁN',
  draft: 'BẢN NHÁP',
  pending: 'CHỜ DUYỆT',
  inactive: 'TẠM NGƯNG',
}

function normalizeAdminProduct(p) {
  const isAuction = Boolean(p.is_auction_enabled ?? p.isAuctionEnabled)
  const priceVal = parseFloat(p.display_price ?? p.displayPrice ?? p.price ?? 0)
  const categoryName = typeof p.category === 'object' && p.category?.name
    ? p.category.name
    : (typeof p.category === 'string' ? p.category : 'Danh mục gian hàng')
  const statusLower = (p.status || 'draft').toLowerCase()

  return {
    id: p.id,
    title: p.title || p.name || 'Sản phẩm chưa đặt tên',
    sku: p.sku || `NX-${(p.id || '').slice(0, 8).toUpperCase()}`,
    image:
      p.image ||
      p.thumbnail ||
      'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=400&q=80',
    seller: p.seller || {
      name: p.seller_id ? `Người bán #${p.seller_id.slice(0, 8)}` : 'Gian hàng trên sàn',
      handle: p.seller_id ? `@${p.seller_id.slice(0, 8)}` : '@gian_hang',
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

        if (isMounted) {
          setProducts(allItems.map(normalizeAdminProduct))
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

  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [selectedIds, setSelectedIds] = useState([])
  const [currentPage, setCurrentPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)

  const [selectedProductForDetail, setSelectedProductForDetail] = useState(null)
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
        if (statusFilter === 'draft' && item.status !== 'draft') return false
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
    <div className="bg-[#FAF9F5] font-sans text-[#1b1c1a] min-h-screen flex flex-col antialiased">
      <AdminHeader activeNav="products" />

      <div
        id="actionToast"
        aria-live="polite"
        className={`fixed bottom-6 right-6 z-50 transform transition-all duration-300 pointer-events-none flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#000000] text-white shadow-2xl border border-white/10 ${toast ? 'translate-y-0 opacity-100 scale-100' : 'translate-y-24 opacity-0 scale-95'
          }`}
      >
        <span className="material-symbols-outlined text-[20px] text-emerald-400">
          {toast?.icon || 'check_circle'}
        </span>
        <span className="text-xs font-medium tracking-wide">
          {toast?.message}
        </span>
      </div>

      <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 flex-1 bg-[#FAF9F5]">
        <div className="flex flex-col w-full space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-baseline gap-2.5 pt-0.5">
                <h1 className="text-2xl sm:text-[26px] leading-8 font-semibold text-[#222222] tracking-tight">
                  Quản Lý Sản Phẩm Toàn Sàn
                </h1>
                <Badge variant="secondary" className="px-2 py-0.5 text-[11px] font-medium bg-[#efeeea] text-[#434343]">
                  Danh mục trung tâm
                </Badge>
              </div>

              <p className="text-xs text-[#434343] leading-relaxed">
                Kiểm duyệt sản phẩm niêm yết trên toàn nền tảng, kiểm soát trạng thái hiển thị và quản trị tồn kho.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-[#E5E5E0] shadow-xs">
                <span className="w-2 h-2 rounded-full bg-[#16a34a]"></span>
                <span className="text-[12px] text-[#434343]">Tổng niêm yết:</span>
                <span className="text-[12px] font-semibold text-[#222222]">
                  {products.length} sản phẩm
                </span>
              </div>

              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-[#E5E5E0] shadow-xs">
                <span className="w-2 h-2 rounded-full bg-[#E46E2E] animate-pulse"></span>
                <span className="text-[12px] text-[#434343]">Chờ kiểm duyệt:</span>
                <span className="text-[12px] font-bold text-[#E46E2E]">
                  {products.filter((p) => p.status === 'draft' || p.status === 'inactive').length} mặt hàng
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5E5E0] flex flex-col justify-between transition-all hover:border-[#cfc4c5] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#434343] font-medium">
                  Tổng Danh Mục Sản Phẩm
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

            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5E5E0] flex flex-col justify-between transition-all hover:border-[#cfc4c5] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#434343] font-medium">
                  Sản Phẩm Đấu Giá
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

            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5E5E0] flex flex-col justify-between transition-all hover:border-[#cfc4c5] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#434343] font-medium">
                  Niêm Yết Giá Cố Định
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

            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-[#E5E5E0] flex flex-col justify-between transition-all hover:border-[#cfc4c5] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#434343] font-medium">
                  Hàng Đợi Kiểm Duyệt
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

          <div className="bg-white rounded-2xl p-3 border border-[#E5E5E0] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 shadow-xs">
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
                placeholder="Tìm sản phẩm theo tên, mã SKU hoặc tên gian hàng..."
                className="w-full pl-9 pr-14 py-2 bg-[#FAF9F5] border border-[#E5E5E0] rounded-xl text-xs text-[#222222] placeholder-[#434343]/60 focus:outline-none focus:border-[#222222] transition-colors"
              />
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center pointer-events-none">
                <kbd className="px-1.5 py-0.5 text-[10px] font-semibold font-mono bg-[#efeeea] text-[#434343] rounded border border-[#E5E5E0]">
                  ⌘K
                </kbd>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="appearance-none bg-[#FAF9F5] border border-[#E5E5E0] text-[#434343] text-xs pl-3 pr-8 py-2 rounded-xl cursor-pointer hover:border-[#222222] focus:outline-none focus:border-[#222222] transition-colors"
                >
                  <option value="ALL">Tất cả danh mục</option>
                  <option value="Điện tử">Điện tử &amp; Công nghệ</option>
                  <option value="Đồng hồ">Đồng hồ cao cấp</option>
                  <option value="Sưu tầm">Đồ sưu tầm</option>
                  <option value="Thời trang">Thời trang &amp; Đồ da</option>
                  <option value="Phụ kiện">Máy tính &amp; Phụ kiện</option>
                </select>
                <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[16px] text-[#434343] pointer-events-none">
                  expand_more
                </span>
              </div>

              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="appearance-none bg-[#FAF9F5] border border-[#E5E5E0] text-[#434343] text-xs pl-3 pr-8 py-2 rounded-xl cursor-pointer hover:border-[#222222] focus:outline-none focus:border-[#222222] transition-colors"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="active">Đang bán</option>
                  <option value="draft">Bản nháp</option>
                  <option value="inactive">Tạm ngưng / Khóa</option>
                </select>
                <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[16px] text-[#434343] pointer-events-none">
                  expand_more
                </span>
              </div>

              <div className="relative">
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="appearance-none bg-[#FAF9F5] border border-[#E5E5E0] text-[#434343] text-xs pl-3 pr-8 py-2 rounded-xl cursor-pointer hover:border-[#222222] focus:outline-none focus:border-[#222222] transition-colors"
                >
                  <option value="ALL">Tất cả hình thức</option>
                  <option value="fixed">Giá cố định</option>
                  <option value="auction">Lô đấu giá</option>
                </select>
                <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[16px] text-[#434343] pointer-events-none">
                  expand_more
                </span>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery('')
                  setCategoryFilter('ALL')
                  setStatusFilter('ALL')
                  setTypeFilter('ALL')
                  showToast('Đã đặt lại bộ lọc danh mục sản phẩm', 'tune')
                }}
                className="gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">tune</span>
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
                <span className="material-symbols-outlined text-[16px]">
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
                <span className="material-symbols-outlined text-[18px]">add</span>
                <span>Thêm Sản Phẩm</span>
              </Button>
            </div>
          </div>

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

      <ProductDetailModal
        product={selectedProductForDetail}
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        onEdit={handleEditProduct}
        onDelete={handleDeleteProduct}
      />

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
