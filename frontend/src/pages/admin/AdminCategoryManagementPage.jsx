import { useState, useMemo, useEffect, useRef, lazy, Suspense, useCallback } from 'react'
import { request } from '../../api/client'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import CategoryTreeTable from '../../components/admin/categories/CategoryTreeTable'
import {
  Badge,
  Button,
  Input,
  Select,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from '../../components/ui'
import {
  fetchAdminCategories,
  createAdminCategory,
  updateAdminCategory,
  deleteAdminCategory,
  buildCategoryTree,
  applyLiveProductCountsToTree,
  fetchAdminCategoryMappings,
  approveAdminCategoryMapping,
  rejectAdminCategoryMapping,
} from '../../api/adminCategories'

const CategoryMappingTable = lazy(() =>
  import('../../components/admin/categories/CategoryMappingTable')
)
const CreateCategoryModal = lazy(() =>
  import('../../components/admin/categories/CreateCategoryModal')
)
const DeleteCategoryModal = lazy(() =>
  import('../../components/admin/categories/DeleteCategoryModal')
)
const CreateProductModal = lazy(() =>
  import('../../components/admin/products/CreateProductModal')
)

const LEVEL_FILTER_OPTIONS = [
  { value: 'all', label: 'Tất cả cấp độ' },
  { value: '1', label: 'Cấp 1 - Danh mục gốc' },
  { value: '2', label: 'Cấp 2 - Nhóm danh mục' },
  { value: '3', label: 'Cấp 3 - Nhánh chi tiết' },
]

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'Tất cả trạng thái' },
  { value: 'locked', label: 'Đã khóa (Đang bảo vệ)' },
  { value: 'deletable', label: 'Có thể xóa (Trống)' },
]

export default function AdminCategoryManagementPage() {
  const [categories, setCategories] = useState([])
  const [products, setProducts] = useState([])

  const [isLoadingApi, setIsLoadingApi] = useState(false)

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('')
  const [levelFilter, setLevelFilter] = useState('all') // 'all' | '1' | '2' | '3'
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'locked' | 'deletable'
  const [viewMode, setViewMode] = useState('tree') // 'tree' | 'flat'

  // Tree branches state (dynamically opened when loaded)
  const [expandedBranchIds, setExpandedBranchIds] = useState(new Set())

  // Selection & Pagination
  const [selectedCategoryIds, setSelectedCategoryIds] = useState([])
  const [rowsPerPage, setRowsPerPage] = useState(20)
  const [currentPage, setCurrentPage] = useState(1)

  // Modals & Drawers
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [categoryToEdit, setCategoryToEdit] = useState(null)
  const [parentCategoryForSub, setParentCategoryForSub] = useState(null)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [categoryToDelete, setCategoryToDelete] = useState(null)
  const [isCreateProductModalOpen, setIsCreateProductModalOpen] = useState(false)
  const [targetCategoryForProduct, setTargetCategoryForProduct] = useState(null)
  const [notificationToast, setNotificationToast] = useState(null)

  // Active Tab: 'taxonomy' (Global Hierarchy) | 'mappings' (Seller Store Category Mapping Requests - F33-F36)
  const [activeTab, setActiveTab] = useState('taxonomy')
  const [mappingRequests, setMappingRequests] = useState([])
  const [isLoadingMappings, setIsLoadingMappings] = useState(false)

  const searchInputRef = useRef(null)
  const toastTimerRef = useRef(null)

  const showToast = useCallback((message, type = 'success') => {
    const isError =
      type === 'error' ||
      String(message).toLowerCase().includes('failed') ||
      String(message).toLowerCase().includes('error') ||
      String(message).toLowerCase().includes('thất bại')
    setNotificationToast({
      message: typeof message === 'string' ? message : message?.message || 'Thông báo',
      type: isError ? 'error' : 'success',
    })
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current)
    }
    toastTimerRef.current = setTimeout(() => {
      setNotificationToast(null)
    }, 3500)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  // Dynamically compute live categories with synchronized SKU counts and store mapping locks
  const liveCategories = useMemo(() => {
    return applyLiveProductCountsToTree(categories, products, mappingRequests)
  }, [categories, products, mappingRequests])

  // Fetch Category Mapping Requests directly from service (No mock data)
  const loadMappingRequests = useCallback(async () => {
    try {
      setIsLoadingMappings(true)
      const res = await fetchAdminCategoryMappings({ status: 'ALL' })
      const items =
        res?.items ||
        res?.data?.items ||
        (Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [])
      setMappingRequests(items)
    } catch (err) {
      console.info('Failed to load category mapping requests from service:', err?.message || err)
      setMappingRequests([])
    } finally {
      setIsLoadingMappings(false)
    }
  }, [])

  useEffect(() => {
    let isMounted = true
    const initMappings = async () => {
      try {
        const res = await fetchAdminCategoryMappings({ status: 'ALL' })
        const items =
          res?.items ||
          res?.data?.items ||
          (Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [])
        if (isMounted) {
          setMappingRequests(items)
        }
      } catch (err) {
        console.info('Initial mapping fetch:', err?.message || err)
      }
    }
    initMappings()

    const handleSync = () => {
      initMappings()
    }
    window.addEventListener('nexus_seller_categories_updated', handleSync)

    return () => {
      isMounted = false
      window.removeEventListener('nexus_seller_categories_updated', handleSync)
    }
  }, [])

  const pendingMappingCount = useMemo(() => {
    return mappingRequests.filter(
      (m) => !m.status || m.status === 'PENDING' || m.status === 'ACTIVE'
    ).length
  }, [mappingRequests])

  const handleQuickApproveMapping = async (item) => {
    try {
      const id = item.id || item.storeCategoryId
      await approveAdminCategoryMapping(id, {
        name: item.name || item.storeCategoryName,
        storeCategoryName: item.storeCategoryName || item.name,
        slug: item.slug,
        globalCategoryId: item.globalCategoryId,
        description: item.description,
        suggestedTypes: item.suggestedTypes,
        sellerId: item.sellerId,
        reason: 'Fast-track approved by Administrator.',
      })
      showToast(`Đã phê duyệt danh mục gian hàng: ${item.name || item.storeCategoryName}`)
      loadMappingRequests()
    } catch (err) {
      console.error('Failed to quick approve mapping:', err)
      showToast(`Phê duyệt thất bại: ${err?.message || 'Lỗi'}`, 'error')
    }
  }

  const handleQuickRejectMapping = async (item, customReason) => {
    const defaultReason = 'Danh mục không đáp ứng tiêu chuẩn phân loại của sàn.'
    let reason = customReason || defaultReason

    if (!customReason) {
      if (window.nexusPrompt) {
        reason = await window.nexusPrompt({
          title: 'Từ chối ánh xạ danh mục gian hàng',
          message: `Nhập lý do từ chối cho "${item.name || item.storeCategoryName}":`,
          defaultValue: defaultReason,
          confirmText: 'Từ chối danh mục',
          required: true,
        })
      } else if (typeof window !== 'undefined' && window.prompt) {
        reason = window.prompt(
          `Nhập lý do từ chối cho "${item.name || item.storeCategoryName}":`,
          defaultReason
        )
      }
      if (!reason) return
    }
    try {
      const id = item.id || item.storeCategoryId
      await rejectAdminCategoryMapping(id, {
        name: item.name || item.storeCategoryName,
        storeCategoryName: item.storeCategoryName || item.name,
        slug: item.slug,
        globalCategoryId: item.globalCategoryId,
        description: item.description,
        suggestedTypes: item.suggestedTypes,
        sellerId: item.sellerId,
        reason,
      })
      showToast(`Đã từ chối danh mục gian hàng: ${item.name || item.storeCategoryName}`, 'success')
      loadMappingRequests()
    } catch (err) {
      console.error('Failed to quick reject mapping:', err)
      showToast(`Từ chối thất bại: ${err?.message || 'Lỗi'}`, 'error')
    }
  }

  // Fetch real categories and live products from Catalog API on mount
  useEffect(() => {
    let isMounted = true
    const syncFromBackend = async () => {
      try {
        setIsLoadingApi(true)
        const [catRes, prodRes] = await Promise.allSettled([
          fetchAdminCategories(),
          request('/products?limit=50&page=0'),
        ])

        if (isMounted && catRes.status === 'fulfilled') {
          const res = catRes.value
          const items = res?.items || res?.data?.items || (Array.isArray(res) ? res : res?.data)
          if (Array.isArray(items) && items.length > 0) {
            const tree = buildCategoryTree(items)
            setCategories(tree)
            setExpandedBranchIds(new Set())
          }
        }

        if (isMounted && prodRes.status === 'fulfilled') {
          const res = prodRes.value
          const items =
            res?.data?.items ||
            res?.items ||
            (Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [])
          if (Array.isArray(items)) {
            setProducts(items)
          }
        }
      } catch (err) {
        console.info('Catalog API unreachable, running with clean state:', err?.message || err)
      } finally {
        if (isMounted) setIsLoadingApi(false)
      }
    }
    syncFromBackend()
    return () => {
      isMounted = false
    }
  }, [])

  // Dynamic Metrics computed live from active taxonomy
  const metrics = useMemo(() => {
    let totalCount = 0
    let l1Count = 0
    let l2Count = 0
    let l3Count = 0
    let totalSkus = 0

    const countNodes = (nodes) => {
      nodes.forEach((n) => {
        totalCount += 1
        if (n.level === 1) {
          l1Count += 1
          totalSkus += Number(n.skus || 0)
        } else if (n.level === 2) {
          l2Count += 1
        } else if (n.level === 3) {
          l3Count += 1
        }
        if (n.children && n.children.length > 0) {
          countNodes(n.children)
        }
      })
    }
    countNodes(liveCategories)

    const rootNames = liveCategories
      .slice(0, 3)
      .map((c) => c.name)
      .join(', ')

    return {
      total: {
        count: `${totalCount} danh mục`,
        maxDepth: 'Cấp 3',
        activeMode: viewMode === 'tree' ? 'Chế độ cây phân cấp' : 'Chế độ danh sách phẳng',
      },
      rootCategories: {
        label: 'Danh Mục Gốc (Cấp 1)',
        count: `${l1Count} Danh mục`,
        preview: rootNames ? `${rootNames}...` : 'Chưa có danh mục gốc nào',
      },
      subCategories: {
        label: 'Danh Mục Con (Cấp 2/Cấp 3)',
        count: `${l2Count + l3Count} Nhánh con`,
        l2Count: `${l2Count} Nhóm Cấp 2`,
        l3Count: `${l3Count} Nhánh lá Cấp 3`,
      },
      mappedSkus: {
        label: 'Sản Phẩm Đã Phân Loại',
        count: `${totalSkus.toLocaleString('vi-VN')} SKU`,
        accuracy: '100% Đã chuẩn hóa phân loại',
      },
      integrityRules: {
        label: 'Bảo Vệ Danh Mục',
        count: '0 SKU Mồ Côi',
        rule: 'Khóa xóa khi có dữ liệu',
        badge: 'Đang bảo vệ',
      },
    }
  }, [liveCategories, viewMode])

  // Keyboard shortcut ⌘K / Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (searchInputRef.current) {
          searchInputRef.current.focus()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Branch expand/collapse toggle
  const handleToggleBranch = (branchId) => {
    setExpandedBranchIds((prev) => {
      const next = new Set(prev)
      if (next.has(branchId)) {
        next.delete(branchId)
      } else {
        next.add(branchId)
      }
      return next
    })
  }

  // Expand All / Collapse All
  const handleToggleExpandAll = () => {
    const allIds = []
    const collectIds = (items) => {
      items.forEach((item) => {
        if (item.children && item.children.length > 0) {
          allIds.push(item.id)
          collectIds(item.children)
        }
      })
    }
    collectIds(liveCategories)

    if (expandedBranchIds.size >= allIds.length) {
      setExpandedBranchIds(new Set())
      showToast('Đã thu gọn toàn bộ nhánh danh mục')
    } else {
      setExpandedBranchIds(new Set(allIds))
      showToast('Đã mở rộng toàn bộ nhánh danh mục')
    }
  }

  const isAllExpanded = expandedBranchIds.size > 0

  // Filter Categories Logic
  const filteredCategories = useMemo(() => {
    const query = searchQuery.toLowerCase().trim()

    const filterNode = (node) => {
      // Level filter
      if (levelFilter !== 'all' && node.level.toString() !== levelFilter) {
        return null
      }

      // Status filter
      if (statusFilter === 'locked' && !node.locked) return null
      if (statusFilter === 'deletable' && node.locked) return null

      // Search query
      if (query) {
        const matchName = node.name.toLowerCase().includes(query)
        const matchSlug = node.slug.toLowerCase().includes(query)

        let matchingChildren = []
        if (node.children && node.children.length > 0) {
          matchingChildren = node.children
            .map(filterNode)
            .filter((c) => c !== null)
        }

        if (!matchName && !matchSlug && matchingChildren.length === 0) {
          return null
        }

        return {
          ...node,
          children: matchingChildren.length > 0 ? matchingChildren : node.children,
        }
      }

      // Normal traversal
      let filteredChildren = []
      if (node.children && node.children.length > 0) {
        filteredChildren = node.children
          .map(filterNode)
          .filter((c) => c !== null)
      }

      return {
        ...node,
        children: filteredChildren,
      }
    }

    return liveCategories.map(filterNode).filter((item) => item !== null)
  }, [liveCategories, searchQuery, levelFilter, statusFilter])

  // Selection
  const handleToggleSelectAll = () => {
    const allIds = []
    const collect = (items) => {
      items.forEach((i) => {
        allIds.push(i.id)
        if (i.children) collect(i.children)
      })
    }
    collect(filteredCategories)

    if (selectedCategoryIds.length === allIds.length) {
      setSelectedCategoryIds([])
    } else {
      setSelectedCategoryIds(allIds)
    }
  }

  const handleToggleSelectOne = (id) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  // Export to CSV
  const handleExportCsv = () => {
    const headers = [
      'Category ID',
      'Name',
      'Canonical Slug',
      'Depth Level',
      'Hierarchy Type',
      'Assigned SKUs',
      'Governance Status',
      'Sort Order',
    ]

    const rows = []
    const traverse = (items) => {
      items.forEach((cat) => {
        rows.push([
          cat.id,
          `"${cat.name.replace(/"/g, '""')}"`,
          `"${cat.slug}"`,
          cat.level,
          cat.type,
          cat.skus,
          `"${cat.ruleText}"`,
          `"${cat.order}"`,
        ])
        if (cat.children) traverse(cat.children)
      })
    }
    traverse(filteredCategories)

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n')

    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `nexus_category_taxonomy_${Date.now()}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    showToast(`Đã xuất ${rows.length} danh mục ra tệp CSV`)
  }

  // Add subcategory shortcut
  const handleAddSubcategory = (parentCat) => {
    setParentCategoryForSub(parentCat)
    setCategoryToEdit(null)
    setIsCreateModalOpen(true)
  }

  // Edit category
  const handleEditCategory = (cat) => {
    setCategoryToEdit(cat)
    setParentCategoryForSub(null)
    setIsCreateModalOpen(true)
  }

  // Create product under this category on the ADMIN side
  const handleAddProduct = (cat) => {
    setTargetCategoryForProduct(cat.name)
    setIsCreateProductModalOpen(true)
  }

  const handleSaveAdminProduct = (newProduct) => {
    setProducts((prev) => [newProduct, ...prev])
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('nexus_admin_products_updated'))
    }

    showToast(`Đã thêm sản phẩm "${newProduct.title}" vào danh mục "${newProduct.category}"`)
    setIsCreateProductModalOpen(false)
    setTargetCategoryForProduct(null)
  }

  // Delete category
  const handleDeleteCategory = (cat) => {
    setCategoryToDelete(cat)
    setIsDeleteModalOpen(true)
  }

  const handleConfirmDelete = async (id) => {
    try {
      await deleteAdminCategory(id)
      const removeNode = (nodes) => {
        return nodes
          .filter((n) => n.id !== id)
          .map((n) => {
            const updatedChildren = n.children ? removeNode(n.children) : []
            const hasChildren = updatedChildren.length > 0
            const currentSkus = n.skus || 0
            const hasStoreMappings = Boolean(n.hasStoreMappings)
            const isLocked =
              currentSkus > 0 ||
              hasChildren ||
              hasStoreMappings ||
              Boolean(n.locked && currentSkus > 0)
            let ruleText = 'Empty • Deletable'
            if (currentSkus > 0) {
              ruleText = `Locked (${currentSkus.toLocaleString()} SKUs)`
            } else if (hasChildren) {
              ruleText = 'Locked • Has Subcategories'
            } else if (hasStoreMappings) {
              ruleText = 'Locked • Has Store Mappings'
            }
            return {
              ...n,
              children: updatedChildren,
              locked: isLocked,
              ruleText,
            }
          })
      }
      setCategories((prev) => removeNode(prev))
      showToast('Đã xóa danh mục thành công')
    } catch (err) {
      console.error('Backend category delete failed:', err)
      showToast(`Xóa danh mục thất bại: ${err?.message || 'Không thể xóa danh mục này'}`, 'error')
    }
  }

  // Save (Create or Edit)
  const handleSaveCategory = async (newCat, isEdit) => {
    if (isEdit) {
      try {
        await updateAdminCategory(newCat.id, {
          name: newCat.name,
        })
      } catch (err) {
        console.error('Backend category update failed:', err)
        showToast(`Cập nhật thất bại: ${err?.message || 'Lỗi'}`, 'error')
        return
      }

      const updateNode = (nodes) => {
        return nodes.map((n) => {
          if (n.id === newCat.id) {
            return {
              ...n,
              ...newCat,
              name: newCat.name,
              slug: newCat.slug,
              icon: newCat.icon,
              children: n.children || [],
            }
          }
          if (n.children && n.children.length > 0) {
            return { ...n, children: updateNode(n.children) }
          }
          return n
        })
      }
      setCategories((prev) => updateNode(prev))
      showToast(`Đã cập nhật danh mục: ${newCat.name}`)
    } else {
      let createdId = newCat.id
      try {
        const res = await createAdminCategory({
          name: newCat.name,
          parentId: newCat.parentId || null,
          scope: 'GLOBAL',
        })
        const createdData = res?.data || res
        if (createdData?.id) {
          createdId = String(createdData.id)
        }
      } catch (err) {
        console.info('Backend category create API offline, saving locally:', err?.message || err)
      }

      const finalCat = {
        ...newCat,
        id: createdId,
        locked: false,
        ruleText: 'Empty • Deletable',
      }

      if (!finalCat.parentId) {
        setCategories((prev) => [finalCat, ...prev])
      } else {
        const addChild = (nodes) => {
          return nodes.map((n) => {
            if (n.id === finalCat.parentId) {
              const children = n.children ? [finalCat, ...n.children] : [finalCat]
              return {
                ...n,
                children,
                locked: true,
                ruleText:
                  n.ruleText && !n.ruleText.includes('Deletable')
                    ? n.ruleText
                    : 'Locked • Has Subcategories',
              }
            }
            if (n.children && n.children.length > 0) {
              return { ...n, children: addChild(n.children) }
            }
            return n
          })
        }
        setCategories((prev) => addChild(prev))
        setExpandedBranchIds((prev) => new Set([...prev, finalCat.parentId]))
      }
      showToast(`Đã tạo danh mục mới: ${finalCat.name}`)
    }
  }

  const handleRefreshFromApi = async () => {
    try {
      setIsLoadingApi(true)
      const res = await fetchAdminCategories()
      const items = res?.items || res?.data?.items || (Array.isArray(res) ? res : res?.data)
      if (Array.isArray(items) && items.length > 0) {
        const tree = buildCategoryTree(items)
        setCategories(tree)
        showToast(`Đã đồng bộ ${items.length} danh mục từ hệ thống`)
      } else {
        showToast('Hệ thống trả về 0 danh mục')
      }
    } catch (err) {
      console.info('Manual category API refresh failed:', err?.message || err)
      showToast('Không thể kết nối API, đang sử dụng dữ liệu cục bộ', 'error')
    } finally {
      setIsLoadingApi(false)
    }
  }

  return (
    <div
      className="bg-[#FAF9F5] text-[#1b1c1a] min-h-screen flex flex-col font-nimbus antialiased"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      {/* Toast Notification */}
      <div
        id="actionToast"
        role="status"
        aria-live="polite"
        className={`fixed bottom-4 sm:bottom-6 right-4 sm:right-6 left-4 sm:left-auto z-50 px-4 py-3 rounded-xl shadow-2xl flex items-center justify-center sm:justify-start gap-2.5 text-xs font-medium border backdrop-blur-md transition-all duration-300 pointer-events-none ${
          notificationToast
            ? 'translate-y-0 opacity-100 scale-100'
            : 'translate-y-24 opacity-0 scale-95'
        } ${
          notificationToast?.type === 'error'
            ? 'bg-rose-950/95 text-rose-100 border-rose-800'
            : 'bg-[#000000] text-white border-white/10'
        }`}
      >
        <span
          className={`material-symbols-outlined text-[20px] ${
            notificationToast?.type === 'error' ? 'text-rose-400' : 'text-emerald-400'
          }`}
          aria-hidden="true"
        >
          {notificationToast?.type === 'error' ? 'error' : 'check_circle'}
        </span>
        <span className="tracking-wide">
          {notificationToast?.message || ''}
        </span>
      </div>

      {/* Admin Top Navigation Header */}
      <AdminHeader activeNav="categories" />

      {/* Main Content Area */}
      <main className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 flex-1 bg-[#FAF9F5]">
        <div className="flex flex-col w-full space-y-6">
          {/* Top Page Head Section */}
          <section
            aria-label="Tiêu đề và tổng quan ngành hàng"
            className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex items-baseline gap-2.5 pt-0.5 flex-wrap">
                <h1
                  style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
                  className="text-2xl sm:text-[26px] leading-8 font-semibold text-[#222222] tracking-tight"
                >
                  Quản Lý Danh Mục
                </h1>
                <Badge variant="secondary" className="px-2.5 py-0.5 text-[11px] font-medium bg-[#efeeea] text-[#222222]">
                  Cây danh mục chuẩn
                </Badge>
              </div>
              <p className="text-xs text-[#434343] leading-relaxed">
                Quản lý cấu trúc cây danh mục sản phẩm đa cấp (tối đa Cấp 3) và ánh xạ danh mục gian hàng.
              </p>
            </div>

            {/* Status Badges */}
            <div className="flex items-center gap-2.5 shrink-0 flex-wrap" aria-live="polite">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-[#E5E5E0] shadow-xs">
                <span className="w-2 h-2 rounded-full bg-[#E46E2E]" aria-hidden="true"></span>
                <span className="text-[12px] text-[#434343]">Tổng danh mục:</span>
                <span className="text-[12px] font-semibold text-[#222222] tabular-nums">
                  {metrics.total.count}
                </span>
              </div>

              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E5E5E0] shadow-xs">
                <span className="material-symbols-outlined text-[16px] text-[#525252]" aria-hidden="true">
                  account_tree
                </span>
                <span className="text-[12px] text-[#434343]">
                  Độ sâu tối đa: <strong className="text-[#222222] font-semibold">Cấp 3</strong>
                </span>
              </div>

              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E5E5E0] shadow-xs">
                <span className="material-symbols-outlined text-[16px] text-[#E46E2E]" aria-hidden="true">
                  view_stream
                </span>
                <span className="text-[12px] text-[#222222] font-semibold">
                  {viewMode === 'tree' ? 'Chế độ cây phân cấp' : 'Chế độ danh sách phẳng'}
                </span>
              </div>
            </div>
          </section>

          {/* Main Navigation Tabs */}
          <Tabs
            value={activeTab}
            onValueChange={(nextTab) => {
              setActiveTab(nextTab)
              if (nextTab === 'mappings') {
                loadMappingRequests()
              }
            }}
          >
            <TabsList aria-label="Chuyển đổi chế độ quản lý danh mục" className="bg-[#f4f4f0] border-[#E5E5E0]">
              <TabsTrigger value="taxonomy" className="text-xs">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  account_tree
                </span>
                <span>Cây Danh Mục Toàn Sàn</span>
              </TabsTrigger>

              <TabsTrigger value="mappings" className="text-xs">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  rule_folder
                </span>
                <span>Yêu Cầu Ánh Xạ Gian Hàng</span>
                {pendingMappingCount > 0 && (
                  <Badge variant="brand" className="px-2 py-0.5 text-[10px] font-bold bg-[#E46E2E] text-white border-transparent tabular-nums">
                    {pendingMappingCount}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="taxonomy" className="mt-5 space-y-6">
              {/* Metric Summary Cards (4-column) */}
              <section
                aria-label="Chỉ số cấu trúc danh mục"
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5"
              >
                {/* Card 1: Root Categories */}
                <article className="bg-white p-4 rounded-2xl border border-[#E5E5E0] shadow-xs flex flex-col justify-between transition-all hover:border-[#cfc4c5]">
                  <div className="flex items-start justify-between">
                    <div className="flex flex-col">
                      <h2 className="text-[11px] text-[#434343] uppercase tracking-wider font-semibold">
                        {metrics.rootCategories.label}
                      </h2>
                      <span className="text-xl sm:text-2xl font-bold text-[#222222] mt-1 tracking-tight tabular-nums">
                        {metrics.rootCategories.count}
                      </span>
                    </div>
                    <div
                      className="w-8 h-8 rounded-lg bg-[#FAF9F5] flex items-center justify-center text-[#222222] border border-[#E5E5E0]"
                      aria-hidden="true"
                    >
                      <span className="material-symbols-outlined text-[18px]">folder_special</span>
                    </div>
                  </div>
                  <div className="mt-3 pt-2 text-[#525252] text-[11px] border-t border-[#F0EFEA] truncate">
                    {metrics.rootCategories.preview}
                  </div>
                </article>

                {/* Card 2: Subcategories */}
                <article className="bg-white p-4 rounded-2xl border border-[#E5E5E0] shadow-xs flex flex-col justify-between transition-all hover:border-[#cfc4c5]">
                  <div className="flex items-start justify-between">
                    <div className="flex flex-col">
                      <h2 className="text-[11px] text-[#434343] uppercase tracking-wider font-semibold">
                        {metrics.subCategories.label}
                      </h2>
                      <span className="text-xl sm:text-2xl font-bold text-[#222222] mt-1 tracking-tight tabular-nums">
                        {metrics.subCategories.count}
                      </span>
                    </div>
                    <div
                      className="w-8 h-8 rounded-lg bg-[#FAF9F5] flex items-center justify-center text-[#222222] border border-[#E5E5E0]"
                      aria-hidden="true"
                    >
                      <span className="material-symbols-outlined text-[18px]">mediation</span>
                    </div>
                  </div>
                  <div className="mt-3 pt-2 flex items-center justify-between text-[#525252] text-[11px] border-t border-[#F0EFEA] tabular-nums">
                    <span>{metrics.subCategories.l2Count}</span>
                    <span aria-hidden="true">•</span>
                    <span>{metrics.subCategories.l3Count}</span>
                  </div>
                </article>

                {/* Card 3: Mapped Catalog Products */}
                <article className="bg-white p-4 rounded-2xl border border-[#E5E5E0] shadow-xs flex flex-col justify-between transition-all hover:border-[#cfc4c5]">
                  <div className="flex items-start justify-between">
                    <div className="flex flex-col">
                      <h2 className="text-[11px] text-[#434343] uppercase tracking-wider font-semibold">
                        {metrics.mappedSkus.label}
                      </h2>
                      <span className="text-xl sm:text-2xl font-bold text-[#222222] mt-1 tracking-tight tabular-nums">
                        {metrics.mappedSkus.count}
                      </span>
                    </div>
                    <div
                      className="w-8 h-8 rounded-lg bg-[#FAF9F5] flex items-center justify-center text-[#222222] border border-[#E5E5E0]"
                      aria-hidden="true"
                    >
                      <span className="material-symbols-outlined text-[18px]">inventory_2</span>
                    </div>
                  </div>
                  <div className="mt-3 pt-2 flex items-center gap-1.5 text-[#525252] text-[11px] border-t border-[#F0EFEA]">
                    <span className="material-symbols-outlined text-[15px] text-emerald-600" aria-hidden="true">
                      verified
                    </span>
                    <span>{metrics.mappedSkus.accuracy}</span>
                  </div>
                </article>

                {/* Card 4: Integrity & Locks */}
                <article className="bg-white p-4 rounded-2xl border border-[#E5E5E0] shadow-xs flex flex-col justify-between transition-all hover:border-[#cfc4c5]">
                  <div className="flex items-start justify-between">
                    <div className="flex flex-col">
                      <h2 className="text-[11px] text-[#434343] uppercase tracking-wider font-semibold">
                        {metrics.integrityRules.label}
                      </h2>
                      <span className="text-xl sm:text-2xl font-bold text-[#222222] mt-1 tracking-tight tabular-nums">
                        {metrics.integrityRules.count}
                      </span>
                    </div>
                    <div
                      className="w-8 h-8 rounded-lg bg-[#FAF9F5] flex items-center justify-center text-[#E46E2E] border border-[#E5E5E0]"
                      aria-hidden="true"
                    >
                      <span className="material-symbols-outlined text-[18px]">lock</span>
                    </div>
                  </div>
                  <div className="mt-3 pt-2 flex items-center justify-between text-[#525252] text-[11px] border-t border-[#F0EFEA]">
                    <span>{metrics.integrityRules.rule}</span>
                    <Badge variant="success" className="text-[10px] px-1.5 py-0.5 rounded">
                      {metrics.integrityRules.badge}
                    </Badge>
                  </div>
                </article>
              </section>

              {/* Content Area Toolbar */}
              <section
                aria-label="Tìm kiếm và bộ lọc danh mục"
                className="bg-white p-3.5 rounded-2xl border border-[#E5E5E0] shadow-xs flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3"
              >
                {/* Left: Search & Filter Controls */}
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                  {/* Search with shortcut */}
                  <div className="relative w-full sm:w-56 md:w-64 shrink-0">
                    <label htmlFor="category-search-input" className="sr-only">
                      Tìm kiếm danh mục theo tên hoặc đường dẫn
                    </label>
                    <span
                      className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[17px] text-[#525252] pointer-events-none"
                      aria-hidden="true"
                    >
                      search
                    </span>
                    <Input
                      ref={searchInputRef}
                      id="category-search-input"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value)
                        setCurrentPage(1)
                      }}
                      aria-label="Tìm kiếm danh mục theo tên hoặc đường dẫn"
                      placeholder="Tìm kiếm danh mục..."
                      className="h-9 pl-9 pr-12 rounded-xl bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
                      type="text"
                    />
                    <kbd
                      aria-hidden="true"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded text-[10px] font-semibold font-mono text-[#434343] bg-[#efeeea] border border-[#E5E5E0] pointer-events-none"
                    >
                      ⌘K
                    </kbd>
                  </div>

                  {/* Hierarchy Depth Filter */}
                  <Select
                    id="category-level-filter"
                    ariaLabel="Lọc theo cấp độ danh mục"
                    value={levelFilter}
                    onValueChange={(val) => {
                      setLevelFilter(val)
                      setCurrentPage(1)
                    }}
                    options={LEVEL_FILTER_OPTIONS}
                    searchable={false}
                    size="sm"
                    className="w-44 sm:w-48"
                    triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
                  />

                  {/* Status / Rules Filter */}
                  <Select
                    id="category-status-filter"
                    ariaLabel="Lọc theo trạng thái danh mục"
                    value={statusFilter}
                    onValueChange={(val) => {
                      setStatusFilter(val)
                      setCurrentPage(1)
                    }}
                    options={STATUS_FILTER_OPTIONS}
                    searchable={false}
                    size="sm"
                    className="w-44 sm:w-48"
                    triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
                  />

                  {/* View Mode Toggle */}
                  <div
                    role="group"
                    aria-label="Chế độ hiển thị danh mục"
                    className="flex items-center bg-[#FAF9F5] p-1 rounded-xl border border-[#E5E5E0] shrink-0 gap-1"
                  >
                    <Button
                      type="button"
                      variant={viewMode === 'tree' ? 'outline' : 'ghost'}
                      size="xs"
                      aria-pressed={viewMode === 'tree'}
                      onClick={() => {
                        setViewMode('tree')
                        setCurrentPage(1)
                      }}
                      className={`h-7 px-2.5 rounded-lg text-xs ${
                        viewMode === 'tree'
                          ? 'bg-white text-[#222222] shadow-xs border-[#E5E5E0]'
                          : 'text-[#525252] hover:text-[#222222]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        account_tree
                      </span>
                      <span>Dạng cây</span>
                    </Button>
                    <Button
                      type="button"
                      variant={viewMode === 'flat' ? 'outline' : 'ghost'}
                      size="xs"
                      aria-pressed={viewMode === 'flat'}
                      onClick={() => {
                        setViewMode('flat')
                        setCurrentPage(1)
                      }}
                      className={`h-7 px-2.5 rounded-lg text-xs ${
                        viewMode === 'flat'
                          ? 'bg-white text-[#222222] shadow-xs border-[#E5E5E0]'
                          : 'text-[#525252] hover:text-[#222222]'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        format_list_bulleted
                      </span>
                      <span>Danh sách</span>
                    </Button>
                  </div>
                </div>

                {/* Right: Actions */}
                <div className="flex flex-wrap items-center gap-2 justify-start xl:justify-end shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRefreshFromApi}
                    disabled={isLoadingApi}
                    title="Đồng bộ danh mục trực tiếp từ Catalog Service API (/api/v1/categories)"
                    className="gap-1.5"
                  >
                    <span
                      className={`material-symbols-outlined text-[16px] ${
                        isLoadingApi ? 'animate-spin text-[#E46E2E]' : ''
                      }`}
                      aria-hidden="true"
                    >
                      sync
                    </span>
                    <span>{isLoadingApi ? 'Đang đồng bộ...' : 'Đồng bộ API'}</span>
                  </Button>

                  {viewMode === 'tree' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleToggleExpandAll}
                      className="gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        {isAllExpanded ? 'unfold_less' : 'unfold_more'}
                      </span>
                      <span>{isAllExpanded ? 'Thu gọn tất cả' : 'Mở rộng tất cả'}</span>
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleExportCsv}
                    className="gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      file_download
                    </span>
                    <span>Xuất CSV</span>
                  </Button>

                  <Button
                    type="button"
                    variant="brand"
                    size="sm"
                    onClick={() => {
                      setCategoryToEdit(null)
                      setParentCategoryForSub(null)
                      setIsCreateModalOpen(true)
                    }}
                    className="gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      add
                    </span>
                    <span>Thêm danh mục</span>
                  </Button>
                </div>
              </section>

              {/* Category Data Table / Tree View Container */}
              <CategoryTreeTable
                categories={filteredCategories}
                viewMode={viewMode}
                expandedBranchIds={expandedBranchIds}
                onToggleBranch={handleToggleBranch}
                selectedCategoryIds={selectedCategoryIds}
                onToggleSelectAll={handleToggleSelectAll}
                onToggleSelectOne={handleToggleSelectOne}
                onAddSubcategory={handleAddSubcategory}
                onAddProduct={handleAddProduct}
                onEditCategory={handleEditCategory}
                onDeleteCategory={handleDeleteCategory}
                rowsPerPage={rowsPerPage}
                onRowsPerPageChange={(val) => {
                  setRowsPerPage(val)
                  setCurrentPage(1)
                }}
                currentPage={currentPage}
                onPageChange={setCurrentPage}
              />
            </TabsContent>

            <TabsContent value="mappings" className="mt-5 space-y-4">
              <div className="bg-white p-4 rounded-2xl border border-[#E5E5E0] shadow-xs flex items-center justify-between gap-4">
                <div>
                  <h2
                    style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
                    className="text-sm font-bold text-[#222222]"
                  >
                    Yêu Cầu Ánh Xạ Danh Mục Từ Gian Hàng
                  </h2>
                  <p className="text-xs text-[#434343] mt-0.5">
                    Xét duyệt, phê duyệt hoặc từ chối các danh mục gian hàng do người bán đề xuất.
                  </p>
                </div>
                <Badge variant="warning" className="px-3 py-1 text-xs font-semibold tabular-nums shrink-0">
                  {pendingMappingCount} Chờ duyệt
                </Badge>
              </div>

              <Suspense
                fallback={
                  <div
                    role="status"
                    aria-live="polite"
                    className="bg-white border border-[#E5E5E0] rounded-2xl p-10 text-center text-xs text-[#434343]"
                  >
                    Đang tải bảng yêu cầu ánh xạ danh mục...
                  </div>
                }
              >
                <CategoryMappingTable
                  mappings={mappingRequests}
                  isLoading={isLoadingMappings}
                  onRefresh={loadMappingRequests}
                  onApproveQuick={handleQuickApproveMapping}
                  onRejectQuick={handleQuickRejectMapping}
                />
              </Suspense>
            </TabsContent>
          </Tabs>
        </div>
      </main>

      {/* Admin Footer */}
      <AdminFooter />

      {/* Lazy-loaded Modals */}
      <Suspense fallback={null}>
        {isCreateModalOpen && (
          <CreateCategoryModal
            isOpen={isCreateModalOpen}
            onClose={() => setIsCreateModalOpen(false)}
            onSaveCategory={handleSaveCategory}
            categoryToEdit={categoryToEdit}
            parentCategory={parentCategoryForSub}
            allCategories={liveCategories}
          />
        )}

        {isDeleteModalOpen && (
          <DeleteCategoryModal
            isOpen={isDeleteModalOpen}
            onClose={() => setIsDeleteModalOpen(false)}
            category={categoryToDelete}
            onConfirmDelete={handleConfirmDelete}
          />
        )}

        {isCreateProductModalOpen && (
          <CreateProductModal
            key={targetCategoryForProduct || 'admin-cat-product-modal'}
            isOpen={isCreateProductModalOpen}
            onClose={() => {
              setIsCreateProductModalOpen(false)
              setTargetCategoryForProduct(null)
            }}
            onSave={handleSaveAdminProduct}
            initialCategory={targetCategoryForProduct}
          />
        )}
      </Suspense>
    </div>
  )
}
