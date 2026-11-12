import { useState, useMemo, useEffect } from 'react'
import SellerHeader from '../../components/layout/SellerHeader'
import SellerFooter from '../../components/layout/SellerFooter'
import Icon from '../../components/common/Icon'
import {
  getStoredSellerCategories,
  getSellerStoreCategories,
  deleteSellerCategory,
  getGlobalMappingOptions,
  DEFAULT_GLOBAL_MAPPING_OPTIONS,
  translateViToEn, restoreSellerOriginalName,
  isCandleText,
} from '../../api/seller/categories'
import { getActiveSellerId } from '../../api/seller/products'
import { AddSellerCategoryModal } from '../../components/seller/categories/AddSellerCategoryModal'
import { navigate } from '../../utils/navigation'
import { useNotifications } from '../../context/NotificationContext'

const TAG_TRANSLATION_MAP = {
  'Sáp Đậu Nành': 'Soy Wax',
  'Hương Gỗ & Hoa': 'Woody & Floral',
  'Bấc Gỗ Tự Nhiên': 'Natural Wood Wick',
  'Handmade Decor': 'Handmade Decor',
  'Nến Thơm': 'Scented Candles',
  'Tinh Dầu': 'Essential Oils',
  'Decor': 'Home Decor',
  'Handmade': 'Handmade',
  'Đồ Gia Dụng & Đời Sống › Trang Trí Nội Thất › Nến Thơm & Tinh Dầu': 'Home & Living › Interior Decor › Scented Candles & Essential Oils',
}

export function SellerCategoriesPage() {
  const { addNotification } = useNotifications()
  const [categories, setCategories] = useState(() => getStoredSellerCategories())
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [globalFilter, setGlobalFilter] = useState('ALL')
  const [globalCategories, setGlobalCategories] = useState([])
  const [toastMessage, setToastMessage] = useState(null)

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [categoryToEdit, setCategoryToEdit] = useState(null)
  const [categoryToDelete, setCategoryToDelete] = useState(null)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)

  const showToast = (message) => {
    setToastMessage(message)
    setTimeout(() => {
      setToastMessage(null)
    }, 3200)
  }

  // Live backend sync on mount & real-time updates
  useEffect(() => {
    let isCancelled = false

    const loadLiveCategories = async () => {
      try {
        const activeSellerId = getActiveSellerId()
        const data = await getSellerStoreCategories(activeSellerId)
        if (!isCancelled && Array.isArray(data)) {
          setCategories(data)
        }
      } catch (err) {
        console.warn('Failed to load store categories:', err)
      }
    }

    loadLiveCategories()

    const loadLiveGlobalCategories = async () => {
      try {
        const liveGlobals = await getGlobalMappingOptions()
        if (!isCancelled && Array.isArray(liveGlobals) && liveGlobals.length > 0) {
          setGlobalCategories(liveGlobals)
        }
      } catch (err) {
        console.warn('Failed to load global categories:', err)
      }
    }
    loadLiveGlobalCategories()

    const handleUpdated = (e) => {
      if (!isCancelled && Array.isArray(e?.detail)) {
        setCategories(e.detail)
      } else {
        loadLiveCategories()
      }
    }

    window.addEventListener('nexus_seller_categories_updated', handleUpdated)
    window.addEventListener('focus', loadLiveCategories)

    return () => {
      isCancelled = true
      window.removeEventListener('nexus_seller_categories_updated', handleUpdated)
      window.removeEventListener('focus', loadLiveCategories)
    }
  }, [])

  const activeGlobalOptions = useMemo(() => {
    const map = new Map()
    globalCategories.forEach((g) => {
      if (g.id && g.name) {
        map.set(g.id, {
          id: g.id,
          name: TAG_TRANSLATION_MAP[g.name] || translateViToEn(g.name),
          rawName: translateViToEn(g.rawName || g.name),
          level: g.level || 1,
          parentId: g.parentId || null,
        })
      }
    })
    return Array.from(map.values())
  }, [globalCategories])

  // Compact root-level Global Categories for the toolbar filter dropdown
  const rootGlobalOptions = useMemo(() => {
    const roots = activeGlobalOptions.filter((g) => !g.parentId && (!g.level || g.level === 1))
    return roots.length > 0 ? roots : activeGlobalOptions
  }, [activeGlobalOptions])

  // Metrics calculation
  const metrics = useMemo(() => {
    const total = categories.length
    const approved = categories.filter((c) => c.status === 'APPROVED').length
    const pending = categories.filter((c) => c.status === 'PENDING').length
    const totalProducts = categories.reduce((sum, c) => sum + (c.productCount || 0), 0)
    const uniqueGlobals = rootGlobalOptions.length || new Set(categories.map((c) => c.globalCategoryId)).size

    return {
      total,
      approved,
      pending,
      totalProducts,
      uniqueGlobals,
    }
  }, [categories, rootGlobalOptions])

  const resolveCategoryGlobalInfo = useMemo(() => {
    return (cat) => {
      const nameLower = (cat.name || cat.storeCategoryName || '').toLowerCase()
      const isCandle = isCandleText(cat.name || cat.storeCategoryName, cat.slug)
      const matchedGlobal =
        activeGlobalOptions.find((g) => g.id === cat.globalCategoryId)?.name ||
        DEFAULT_GLOBAL_MAPPING_OPTIONS.find((g) => g.id === cat.globalCategoryId)?.name

      const validCatGlobalName =
        cat.globalCategoryName &&
        cat.globalCategoryName !== 'Nexus Standard Taxonomy' &&
        cat.globalCategoryName !== 'Global Category' &&
        cat.globalCategoryName !== 'Global Catalog'
          ? cat.globalCategoryName
          : null

      const hasFullBreadcrumb = validCatGlobalName && (validCatGlobalName.includes('>') || validCatGlobalName.includes('›'))

      const inferredFallbackGlobal =
        nameLower.includes('keyboard') || nameLower.includes('phím')
          ? 'Bespoke Keyboards & Peripherals'
          : nameLower.includes('watch') || nameLower.includes('chronograph') || nameLower.includes('đồng hồ')
            ? 'Haute Horology & Timepieces'
            : nameLower.includes('iphone') || nameLower.includes('phone') || nameLower.includes('apple')
              ? 'Electronic > Phone > Apple'
              : 'Precision Audio & Studio Gear'

      const rawDisplay =
        cat.proposedCategoryPath ||
        (isCandle
          ? 'Home & Living › Interior Decor › Scented Candles & Essential Oils'
          : (hasFullBreadcrumb
              ? validCatGlobalName
              : (matchedGlobal ||
                  (validCatGlobalName && validCatGlobalName !== 'Bespoke Keyboards & Peripherals'
                    ? validCatGlobalName
                    : inferredFallbackGlobal))))

      const fullGlobalPath = TAG_TRANSLATION_MAP[rawDisplay] || translateViToEn(rawDisplay)
      const parts = fullGlobalPath.split(/\s*[>›]\s*/).filter(Boolean)
      const displayGlobal =
        parts.length >= 3 && fullGlobalPath.length > 42
          ? `${parts[0]} › ${parts[parts.length - 1]}`
          : parts.join(' › ')
      const isCustomProposed = Boolean(cat.proposedCategoryPath || isCandle)
      return { displayGlobal, fullGlobalPath, isCustomProposed }
    }
  }, [activeGlobalOptions])

  // Filtered categories
  const filteredCategories = useMemo(() => {
    const normalizePath = (str) => (str || '').replace(/›/g, '>').replace(/\s*>\s*/g, ' > ').trim().toLowerCase()

    return categories.filter((cat) => {
      // Status filter
      if (statusFilter !== 'ALL' && cat.status !== statusFilter) return false

      // Global mapping filter
      if (globalFilter !== 'ALL') {
        const { displayGlobal, fullGlobalPath, isCustomProposed } = resolveCategoryGlobalInfo(cat)
        const catNormPath = normalizePath(fullGlobalPath || displayGlobal)

        if (globalFilter.startsWith('CUSTOM:')) {
          const targetCustom = normalizePath(globalFilter.slice('CUSTOM:'.length))
          if (catNormPath !== targetCustom && !catNormPath.startsWith(targetCustom + ' > ')) {
            return false
          }
        } else {
          const selectedOpt = activeGlobalOptions.find((g) => g.id === globalFilter)
          const selectedNorm = normalizePath(selectedOpt?.name)

          if (isCustomProposed) {
            if (!selectedNorm || (catNormPath !== selectedNorm && !catNormPath.startsWith(selectedNorm + ' > '))) {
              return false
            }
          } else {
            let matchesIdOrParent = cat.globalCategoryId === globalFilter
            if (!matchesIdOrParent && cat.globalCategoryId) {
              const catGlobalObj = activeGlobalOptions.find((g) => g.id === cat.globalCategoryId)
              if (catGlobalObj) {
                if (catGlobalObj.parentId === globalFilter) {
                  matchesIdOrParent = true
                } else if (catGlobalObj.parentId) {
                  const parentObj = activeGlobalOptions.find((g) => g.id === catGlobalObj.parentId)
                  if (parentObj && parentObj.parentId === globalFilter) {
                    matchesIdOrParent = true
                  }
                }
              }
            }
            if (!matchesIdOrParent && selectedNorm) {
              if (catNormPath === selectedNorm || catNormPath.startsWith(selectedNorm + ' > ')) {
                matchesIdOrParent = true
              }
            }
            if (!matchesIdOrParent) return false
          }
        }
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const { displayGlobal, fullGlobalPath } = resolveCategoryGlobalInfo(cat)
        const matchName = cat.name.toLowerCase().includes(q)
        const matchSlug = cat.slug.toLowerCase().includes(q)
        const matchGlobal =
          displayGlobal.toLowerCase().includes(q) ||
          (fullGlobalPath && fullGlobalPath.toLowerCase().includes(q))
        const matchDesc = cat.description?.toLowerCase().includes(q)
        return matchName || matchSlug || matchGlobal || matchDesc
      }

      return true
    })
  }, [categories, statusFilter, globalFilter, searchQuery, activeGlobalOptions, resolveCategoryGlobalInfo])

  // Handlers
  const handleOpenAdd = () => {
    setCategoryToEdit(null)
    setIsAddModalOpen(true)
  }

  const handleOpenEdit = (cat) => {
    setCategoryToEdit(cat)
    setIsAddModalOpen(true)
  }

  const handleOpenDelete = (cat) => {
    setCategoryToDelete(cat)
    setIsDeleteModalOpen(true)
  }

  const handleConfirmDelete = async () => {
    if (!categoryToDelete) return
    const idToDelete = categoryToDelete.id || categoryToDelete.storeCategoryId
    const nameToDelete = categoryToDelete.name
    const slugToDelete = categoryToDelete.slug

    try {
      // Optimistically remove from state immediately
      setCategories((prev) =>
        prev.filter(
          (c) =>
            (idToDelete ? String(c.id) !== String(idToDelete) && String(c.storeCategoryId) !== String(idToDelete) : true) &&
            (slugToDelete ? c.slug !== slugToDelete : true) &&
            (nameToDelete ? c.name !== nameToDelete : true)
        )
      )
      setIsDeleteModalOpen(false)
      setCategoryToDelete(null)

      await deleteSellerCategory(idToDelete, categoryToDelete)
      showToast(`Đã xóa danh mục "${nameToDelete}" thành công`)
      addNotification?.({
        type: 'CATEGORY_DELETED',
        category: 'SYSTEM',
        title: 'Đã xóa danh mục gian hàng',
        content: `Danh mục "${nameToDelete}" đã được xóa khỏi gian hàng của bạn.`,
        targetUrl: '/seller/categories',
        targetLabel: 'Quản lý danh mục →',
      })
    } catch (err) {
      console.error('Failed to delete category:', err)
      showToast('Không thể xóa danh mục')
    }
  }

  const handleCategorySaved = (savedCat) => {
    const isEdit = Boolean(categoryToEdit)
    showToast(
      isEdit
        ? `Đã cập nhật danh mục "${savedCat.name}"`
        : `Đã tạo danh mục mới "${savedCat.name}"`
    )
    addNotification?.({
      type: 'CATEGORY_UPDATED',
      category: 'SYSTEM',
      title: isEdit ? 'Đã cập nhật danh mục gian hàng' : 'Đã tạo danh mục gian hàng mới',
      content: isEdit
        ? `Danh mục "${savedCat.name}" đã được cập nhật.`
        : `Danh mục "${savedCat.name}" đã được tạo và gửi ánh xạ danh mục sàn.`,
      targetUrl: '/seller/categories',
      targetLabel: 'Quản lý danh mục →',
    })
  }

  return (
    <div className="bg-[#FAF9F5] text-[#222222] min-h-screen flex flex-col font-sans antialiased">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#1b1c1a] text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-medium border border-gray-700 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <Icon name="check_circle" className="size-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Seller Header */}
      <SellerHeader
        activeTab="categories"
        onTabChange={(tabId) => {
          if (tabId === 'dashboard') navigate('/seller')
          if (tabId === 'products') navigate('/seller/products')
          if (tabId === 'categories') navigate('/seller/categories')
          if (tabId === 'inventory') navigate('/seller/inventory')
          if (tabId === 'orders') navigate('/seller/orders')
          if (tabId === 'auctions') navigate('/seller/auctions')
        }}
      />

      {/* Main Content */}
      <main className="w-full flex-1 pt-6 pb-12">
        <div className="max-w-[1536px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-6">
          {/* Breadcrumb & Title Section */}
          <div className="flex flex-col gap-2">
            <nav className="flex items-center gap-1.5 text-xs text-[#737373]">
              <a
                href="/seller"
                onClick={(e) => {
                  e.preventDefault()
                  if (window.nexusNavigate) window.nexusNavigate('/seller')
                }}
                className="hover:text-[#222222] transition-colors cursor-pointer"
              >
                Trung tâm Người bán
              </a>
              <Icon name="chevron_right" className="size-3.5 text-[#B0AAA0]" />
              <span className="text-[#737373]">Quản lý cửa hàng</span>
              <Icon name="chevron_right" className="size-3.5 text-[#B0AAA0]" />
              <span className="text-[#222222] font-semibold">Danh mục cửa hàng</span>
            </nav>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-1">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#222222] tracking-tight">
                  Danh mục cửa hàng
                </h1>
                <p className="text-xs sm:text-sm text-[#555555] mt-1">
                  Tổ chức sản phẩm trong cửa hàng, liên kết với danh mục hệ thống và thiết lập phân loại riêng
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const [liveCats, liveGlobals] = await Promise.all([
                        getSellerStoreCategories(getActiveSellerId()),
                        getGlobalMappingOptions(),
                      ])
                      if (Array.isArray(liveCats)) setCategories(liveCats)
                      if (Array.isArray(liveGlobals)) setGlobalCategories(liveGlobals)
                      showToast('Đã làm mới danh mục cửa hàng từ hệ thống')
                    } catch {
                      showToast('Không thể làm mới danh mục')
                    }
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-[#434343] hover:text-[#222222] bg-white hover:bg-[#F2EFE9] border border-[#E5E2DA] rounded-xl transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Icon name="sync" className="size-4" />
                  <span>Làm mới</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenAdd}
                  className="px-4 py-2 text-xs font-semibold bg-[#E46E2E] hover:bg-[#d05c1e] text-white rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Icon name="add" className="size-4" />
                  <span>+ Thêm danh mục</span>
                </button>
              </div>
            </div>
          </div>

          {/* Metric Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Card 1: Total Store Categories */}
            <div className="bg-white p-5 rounded-2xl border border-[#E5E2DA] shadow-xs flex flex-col justify-between">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-[#737373] uppercase tracking-wider">
                    Danh mục cửa hàng
                  </span>
                  <div className="text-2xl sm:text-3xl font-bold text-[#222222] mt-1 tracking-tight">
                    {metrics.total}
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E]">
                  <Icon name="category" className="size-5" />
                </div>
              </div>
              <div className="mt-4 pt-3 flex items-center justify-between text-xs text-[#555555] border-t border-[#F2EFE9]">
                <span>Nhánh danh mục đang hoạt động</span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                  Ổn định
                </span>
              </div>
            </div>

            {/* Card 2: Global Mappings */}
            <div className="bg-white p-5 rounded-2xl border border-[#E5E2DA] shadow-xs flex flex-col justify-between">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-[#737373] uppercase tracking-wider">
                    Liên kết danh mục sàn
                  </span>
                  <div className="text-2xl sm:text-3xl font-bold text-[#222222] mt-1 tracking-tight">
                    {metrics.uniqueGlobals} Phân nhánh
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
                  <Icon name="account_tree" className="size-5" />
                </div>
              </div>
              <div className="mt-4 pt-3 flex items-center justify-between text-xs text-[#555555] border-t border-[#F2EFE9]">
                <span>Đồng bộ danh mục Nexus</span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700">
                  Đã ánh xạ 100%
                </span>
              </div>
            </div>

            {/* Card 3: Products Linked */}
            <div className="bg-white p-5 rounded-2xl border border-[#E5E2DA] shadow-xs flex flex-col justify-between">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-[#737373] uppercase tracking-wider">
                    Sản phẩm đã gán
                  </span>
                  <div className="text-2xl sm:text-3xl font-bold text-[#222222] mt-1 tracking-tight">
                    {metrics.totalProducts} Sản phẩm
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600">
                  <Icon name="inventory_2" className="size-5" />
                </div>
              </div>
              <div className="mt-4 pt-3 flex items-center justify-between text-xs text-[#555555] border-t border-[#F2EFE9]">
                <span>SKU đang mở bán theo danh mục</span>
                <span className="text-emerald-600 font-semibold text-[11px] flex items-center gap-1">
                  <Icon name="check_circle" className="size-3.5" />
                  Sẵn sàng bán
                </span>
              </div>
            </div>

            {/* Card 4: Catalog Governance Status */}
            <div className="bg-white p-5 rounded-2xl border border-[#E5E2DA] shadow-xs flex flex-col justify-between">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-[#737373] uppercase tracking-wider">
                    Kiểm duyệt danh mục
                  </span>
                  <div className="text-2xl sm:text-3xl font-bold text-[#222222] mt-1 tracking-tight">
                    {metrics.approved} Đã duyệt
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
                  <Icon name="verified" className="size-5" />
                </div>
              </div>
              <div className="mt-4 pt-3 flex items-center justify-between text-xs text-[#555555] border-t border-[#F2EFE9]">
                <span>{metrics.pending} đang chờ duyệt</span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                  Phạm vi Cửa hàng
                </span>
              </div>
            </div>
          </div>

          {/* Filter Toolbar */}
          <div className="bg-white p-3.5 rounded-2xl border border-[#E5E2DA] shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Left: Search & Filter Controls */}
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              {/* Search input */}
              <div className="relative w-full sm:w-64">
                <Icon
                  name="search"
                  className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[#888888]"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm kiếm danh mục..."
                  className="w-full pl-9 pr-8 py-2 text-xs bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl text-[#222222] placeholder:text-[#999999] focus:outline-none focus:bg-white focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#888888] hover:text-[#222222] p-0.5"
                  >
                    <Icon name="close" className="size-3.5" />
                  </button>
                )}
              </div>

              {/* Status Filter */}
              <div className="flex items-center px-3 py-1.5 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl text-xs text-[#555555]">
                <span className="mr-1.5 text-[#888888] font-medium">Trạng thái:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-transparent font-semibold text-[#222222] focus:outline-none cursor-pointer"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="APPROVED">Đã duyệt ({metrics.approved})</option>
                  <option value="PENDING">Chờ duyệt ({metrics.pending})</option>
                </select>
              </div>

              {/* Global Mapping Taxonomy Filter */}
              <div className="flex items-center px-3 py-1.5 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl text-xs text-[#555555]">
                <span className="mr-1.5 text-[#888888] font-medium">Danh mục sàn:</span>
                <select
                  value={globalFilter}
                  onChange={(e) => setGlobalFilter(e.target.value)}
                  className="bg-transparent font-semibold text-[#222222] focus:outline-none cursor-pointer max-w-[200px] truncate"
                >
                  <option value="ALL">Tất cả danh mục sàn</option>
                  {rootGlobalOptions.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.rawName || g.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Right: Reset Filters if applied */}
            {(searchQuery || statusFilter !== 'ALL' || globalFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setStatusFilter('ALL')
                  setGlobalFilter('ALL')
                }}
                className="text-xs font-medium text-[#E46E2E] hover:text-[#d05c1e] px-2 py-1 transition-colors cursor-pointer self-start md:self-center"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>

          {/* Categories Table */}
          <div className="bg-white rounded-2xl border border-[#E5E2DA] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#FAF9F5] border-b border-[#E5E2DA] text-[11px] font-bold text-[#737373] uppercase tracking-wider">
                    <th className="py-3 px-4 sm:px-6">Danh mục cửa hàng & Đường dẫn</th>
                    <th className="py-3 px-4 sm:px-6">Liên kết Danh mục sàn</th>
                    <th className="py-3 px-4 text-center">Sản phẩm</th>
                    <th className="py-3 px-4 text-center">Trạng thái duyệt</th>
                    <th className="py-3 px-4">Thuộc tính gợi ý</th>
                    <th className="py-3 px-4 sm:px-6 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E2DA]/70 text-xs">
                  {filteredCategories.map((cat) => (
                    <tr
                      key={cat.id}
                      className="hover:bg-[#FAF9F5]/70 transition-colors group"
                    >
                      {/* Name & Slug */}
                      <td className="py-4 px-4 sm:px-6">
                        <div className="flex items-start gap-3">
                          <div className="w-8 h-8 rounded-lg bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E] shrink-0 mt-0.5">
                            <Icon name="folder" className="size-4" />
                          </div>
                          <div>
                            <div className="font-bold text-[#222222] text-sm group-hover:text-[#E46E2E] transition-colors">
                              {restoreSellerOriginalName(cat.name)}
                            </div>
                            <div className="text-[11px] font-mono text-[#737373] mt-0.5">
                              /store/categories/{cat.slug}
                            </div>
                            {cat.description && (
                              <p className="text-[11px] text-[#555555] mt-1 max-w-sm line-clamp-1">
                                {cat.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Global Taxonomy */}
                      <td className="py-4 px-4 sm:px-6">
                        <div className="flex flex-col gap-1">
                          {(() => {
                            const { displayGlobal, isCustomProposed } = resolveCategoryGlobalInfo(cat)
                            const isApproved = cat.status === 'APPROVED'
                            const isRejected = cat.status === 'REJECTED'

                            return (
                              <>
                                <span className="font-medium text-[#222222]">
                                  {displayGlobal}
                                </span>
                                {isApproved ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full w-max font-semibold">
                                    <Icon name={isCustomProposed ? "check_circle" : "check"} className="size-3 text-emerald-600" />
                                    {isCustomProposed ? 'Cây đề xuất đã duyệt' : 'Chuẩn hệ thống Nexus'}
                                  </span>
                                ) : isRejected ? (
                                  <span className="inline-flex items-center gap-1 text-[10px] text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full w-max font-semibold">
                                    <Icon name="cancel" className="size-3 text-rose-600" />
                                    Từ chối cây đề xuất
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[10px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full w-max font-semibold">
                                    <Icon name="pending_actions" className="size-3 text-amber-600" />
                                    Chờ duyệt cây đề xuất
                                  </span>
                                )}
                              </>
                            )
                          })()}
                        </div>
                      </td>

                      {/* Products Count */}
                      <td className="py-4 px-4 text-center">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF9F5] border border-[#E5E2DA] font-semibold text-[#222222]">
                          <Icon name="inventory_2" className="size-3 text-[#737373]" />
                          <span>{cat.productCount || 0}</span>
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-4 px-4 text-center">
                        {cat.status === 'APPROVED' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="size-1.5 rounded-full bg-emerald-500"></span>
                            Đã duyệt
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                            <span className="size-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                            Chờ duyệt
                          </span>
                        )}
                      </td>

                      {/* Suggested Attributes */}
                      <td className="py-4 px-4">
                        {(() => {
                          const nameLower = (cat.name || cat.storeCategoryName || '').toLowerCase()
                          const slugLower = (cat.slug || '').toLowerCase()
                          const isCandle = isCandleText(cat.name || cat.storeCategoryName, cat.slug) || nameLower.includes('decor')
                          const isCamera = nameLower.includes('máy ảnh') || nameLower.includes('sony') || slugLower.includes('may-anh')
                          const isFashion = nameLower.includes('thời trang') || nameLower.includes('quần áo') || slugLower.includes('fashion')

                          const rawTypes = Array.isArray(cat.suggestedTypes) ? cat.suggestedTypes : []
                          const hasKeyboardMismatch = rawTypes.some((t) =>
                            ['Wireless', 'Mechanical', 'Bluetooth 5.2', 'Hot-swap', 'RGB Backlight', 'Gasket Mount', 'Custom Firmware'].includes(t)
                          )

                          let types = rawTypes
                          if (isCandle && (hasKeyboardMismatch || rawTypes.length === 0)) {
                            types = ['Soy Wax', 'Woody & Floral', 'Natural Wood Wick', 'Handmade Decor']
                          } else if (isCamera && (hasKeyboardMismatch || rawTypes.length === 0)) {
                            types = ['Mirrorless', 'Interchangeable Lens', '4K/60fps Video', 'Image Stabilization']
                          } else if (isFashion && (hasKeyboardMismatch || rawTypes.length === 0)) {
                            types = ['100% Cotton', 'Oversize', 'Wrinkle-Resistant', 'Breathable']
                          }

                          return (
                            <div className="flex flex-wrap gap-1 max-w-xs">
                              {types.slice(0, 3).map((t) => {
                                const displayTag = TAG_TRANSLATION_MAP[t] || t
                                return (
                                  <span
                                    key={t}
                                    className="px-2 py-0.5 text-[10px] font-medium bg-[#FAF9F5] border border-[#E5E2DA] rounded text-[#555555]"
                                  >
                                    {displayTag}
                                  </span>
                                )
                              })}
                              {types.length > 3 && (
                                <span className="px-1.5 py-0.5 text-[10px] font-medium bg-[#FAF9F5] text-[#888888] rounded">
                                  +{types.length - 3}
                                </span>
                              )}
                            </div>
                          )
                        })()}
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-4 sm:px-6 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/seller/product/create?categoryId=${encodeURIComponent(
                                  cat.id
                                )}&category=${encodeURIComponent(cat.name)}`
                              )
                            }
                            title={`Thêm sản phẩm vào ${cat.name}`}
                            className="p-1.5 text-[#E46E2E] hover:text-[#d05c1e] hover:bg-orange-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <Icon name="add_box" className="size-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(cat)}
                            title="Chỉnh sửa danh mục"
                            className="p-1.5 text-[#737373] hover:text-[#222222] hover:bg-[#E5E2DA]/60 rounded-lg transition-colors cursor-pointer"
                          >
                            <Icon name="edit" className="size-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDelete(cat)}
                            title="Xóa danh mục"
                            className="p-1.5 text-[#737373] hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <Icon name="delete" className="size-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {filteredCategories.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <div className="w-12 h-12 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E]">
                            <Icon name="search_off" className="size-6" />
                          </div>
                          <h4 className="text-sm font-bold text-[#222222] mt-1">
                            Không tìm thấy danh mục cửa hàng
                          </h4>
                          <p className="text-xs text-[#737373] max-w-sm">
                            {searchQuery || statusFilter !== 'ALL' || globalFilter !== 'ALL'
                              ? 'Không có danh mục nào khớp với bộ lọc hiện tại. Hãy thử thay đổi từ khóa tìm kiếm.'
                              : 'Bạn chưa tạo danh mục nào cho cửa hàng của mình.'}
                          </p>
                          <button
                            type="button"
                            onClick={handleOpenAdd}
                            className="mt-2 px-4 py-2 text-xs font-semibold bg-[#E46E2E] hover:bg-[#d05c1e] text-white rounded-xl shadow-xs transition-all cursor-pointer"
                          >
                            + Thêm danh mục đầu tiên
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Table Footer */}
            <div className="p-4 border-t border-[#E5E2DA] bg-[#FAF9F5] flex items-center justify-between text-xs text-[#737373]">
              <span>
                Đang hiển thị <strong>{filteredCategories.length}</strong> trên tổng số{' '}
                <strong>{categories.length}</strong> danh mục cửa hàng
              </span>
              <span className="text-[11px] text-[#888888]">
                Chuẩn phân loại cửa hàng Nexus v2.4
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* Seller Footer */}
      <SellerFooter />

      {/* Add / Edit Category Modal */}
      <AddSellerCategoryModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSaved={handleCategorySaved}
        categoryToEdit={categoryToEdit}
      />

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && categoryToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl border border-[#E5E2DA] shadow-2xl w-full max-w-md overflow-hidden p-6 animate-in zoom-in-95 duration-200">
            <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-100 text-red-600 flex items-center justify-center mb-4">
              <Icon name="warning" className="size-6" />
            </div>
            <h3 className="text-base font-bold text-[#222222]">
              Xóa danh mục cửa hàng?
            </h3>
            <p className="text-xs text-[#555555] mt-2 leading-relaxed">
              Bạn có chắc chắn muốn xóa danh mục{' '}
              <strong className="text-[#222222] font-semibold">
                "{categoryToDelete.name}"
              </strong>
              ? Các sản phẩm đang gán vào danh mục này có thể cần được chuyển sang danh mục khác.
            </p>
            <div className="flex items-center justify-end gap-2.5 mt-6">
              <button
                type="button"
                onClick={() => {
                  setIsDeleteModalOpen(false)
                  setCategoryToDelete(null)
                }}
                className="px-4 py-2 text-xs font-semibold text-[#555555] hover:text-[#222222] hover:bg-[#E5E2DA]/50 rounded-xl transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                aria-label="Xác nhận xóa danh mục cửa hàng"
                className="px-4 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-xl shadow-xs transition-all cursor-pointer"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default SellerCategoriesPage
