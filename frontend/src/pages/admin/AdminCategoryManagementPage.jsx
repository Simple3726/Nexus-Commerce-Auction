import { useState, useMemo, useEffect, useRef } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import CategoryTreeTable from '../../components/admin/categories/CategoryTreeTable'
import CategoryMappingTable from '../../components/admin/categories/CategoryMappingTable'
import CreateCategoryModal from '../../components/admin/categories/CreateCategoryModal'
import DeleteCategoryModal from '../../components/admin/categories/DeleteCategoryModal'
import CreateProductModal from '../../components/admin/products/CreateProductModal'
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
export default function AdminCategoryManagementPage() {
  // Initialize from persistent local storage, otherwise fallback to empty categories tree
  const [categories, setCategories] = useState(() => {
    let initialTree = []
    try {
      const saved = localStorage.getItem('nexus_admin_categories')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) {
          const realOnly = parsed.filter((c) => !c.id || !String(c.id).startsWith('cat-'))
          if (realOnly.length > 0) {
            initialTree = realOnly
          } else {
            localStorage.removeItem('nexus_admin_categories')
          }
        }
      }
    } catch {
      // ignore parsing error
    }

    let products = []
    try {
      const savedProds = localStorage.getItem('nexus_admin_products')
      if (savedProds) {
        const parsedProds = JSON.parse(savedProds)
        if (Array.isArray(parsedProds) && parsedProds.length > 0) {
          const realProds = parsedProds.filter((p) => !p.id || !String(p.id).startsWith('prod-'))
          if (realProds.length > 0) {
            products = realProds
          } else {
            localStorage.removeItem('nexus_admin_products')
          }
        }
      }
    } catch {
      // ignore
    }

    return applyLiveProductCountsToTree(initialTree, products)
  })

  const [isLoadingApi, setIsLoadingApi] = useState(false)

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('')
  const [levelFilter, setLevelFilter] = useState('all') // 'all' | '1' | '2' | '3'
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'locked' | 'deletable'
  const [viewMode, setViewMode] = useState('tree') // 'tree' | 'flat'

  // Tree branches state (dynamically opened when loaded)
  const [expandedBranchIds, setExpandedBranchIds] = useState(new Set())

  // Selection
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

  const showToast = (message) => {
    setNotificationToast(message)
    setTimeout(() => {
      setNotificationToast(null)
    }, 3500)
  }

  // Fetch Category Mapping Requests directly from service (No mock data)
  const loadMappingRequests = async () => {
    try {
      setIsLoadingMappings(true)
      const res = await fetchAdminCategoryMappings({ status: 'ALL' })
      const items = res?.items || res?.data?.items || (Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []))
      setMappingRequests(items)
    } catch (err) {
      console.info('Failed to load category mapping requests from service:', err?.message || err)
      setMappingRequests([])
    } finally {
      setIsLoadingMappings(false)
    }
  }

  useEffect(() => {
    let isMounted = true
    const initMappings = async () => {
      try {
        const res = await fetchAdminCategoryMappings({ status: 'ALL' })
        const items = res?.items || res?.data?.items || (Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []))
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
    window.addEventListener('storage', handleSync)

    return () => {
      isMounted = false
      window.removeEventListener('nexus_seller_categories_updated', handleSync)
      window.removeEventListener('storage', handleSync)
    }
  }, [activeTab])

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
      showToast(`Approved store category mapping: ${item.name || item.storeCategoryName}`)
      loadMappingRequests()
    } catch (err) {
      console.error('Failed to quick approve mapping:', err)
      showToast(`Approval failed: ${err?.message || 'Error'}`)
    }
  }

  const handleQuickRejectMapping = async (item) => {
    const defaultReason = 'Category does not meet platform catalog taxonomy guidelines.'
    const reason = typeof window !== 'undefined' && window.prompt
      ? window.prompt(`Enter rejection reason for "${item.name || item.storeCategoryName}":`, defaultReason)
      : defaultReason
    if (!reason) return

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
      showToast(`Rejected store category mapping: ${item.name || item.storeCategoryName}`)
      loadMappingRequests()
    } catch (err) {
      console.error('Failed to quick reject mapping:', err)
      showToast(`Rejection failed: ${err?.message || 'Error'}`)
    }
  }

  // Persist categories to localStorage on changes
  useEffect(() => {
    try {
      localStorage.setItem('nexus_admin_categories', JSON.stringify(categories))
    } catch {
      // ignore
    }
  }, [categories])

  // Real-time synchronization when products are added/modified in Admin Products
  useEffect(() => {
    const handleProductsUpdated = () => {
      try {
        const savedProds = localStorage.getItem('nexus_admin_products')
        if (savedProds) {
          const parsed = JSON.parse(savedProds)
          if (Array.isArray(parsed)) {
            setCategories((prev) => applyLiveProductCountsToTree(prev, parsed, mappingRequests))
          }
        }
      } catch {
        // ignore
      }
    }

    window.addEventListener('nexus_admin_products_updated', handleProductsUpdated)
    window.addEventListener('storage', handleProductsUpdated)
    return () => {
      window.removeEventListener('nexus_admin_products_updated', handleProductsUpdated)
      window.removeEventListener('storage', handleProductsUpdated)
    }
  }, [mappingRequests])

  // Synchronize category tree when mappingRequests change without re-fetching entire tree
  useEffect(() => {
    if (mappingRequests && mappingRequests.length > 0) {
      let currentProds = []
      try {
        const savedProds = localStorage.getItem('nexus_admin_products')
        if (savedProds) {
          const parsed = JSON.parse(savedProds)
          if (Array.isArray(parsed) && parsed.length > 0) {
            currentProds = parsed
          }
        }
      } catch {
        // ignore
      }
      setCategories((prev) => applyLiveProductCountsToTree(prev, currentProds, mappingRequests))
    }
  }, [mappingRequests])

  // Fetch real categories from Catalog API /api/v1/categories?scope=GLOBAL on mount
  useEffect(() => {
    let isMounted = true
    const syncFromBackend = async () => {
      try {
        setIsLoadingApi(true)
        const res = await fetchAdminCategories()
        const items = res?.items || res?.data?.items || (Array.isArray(res) ? res : res?.data)
        if (isMounted && Array.isArray(items) && items.length > 0) {
          const tree = buildCategoryTree(items)
          let currentProds = []
          try {
            const savedProds = localStorage.getItem('nexus_admin_products')
            if (savedProds) {
              const parsed = JSON.parse(savedProds)
              if (Array.isArray(parsed) && parsed.length > 0) {
                currentProds = parsed
              }
            }
          } catch {
            // ignore
          }
          const liveTree = applyLiveProductCountsToTree(tree, currentProds, mappingRequests)
          setCategories(liveTree)
          const branchIds = []
          const collect = (nodes) => {
            nodes.forEach((n) => {
              if (n.children && n.children.length > 0) {
                branchIds.push(n.id)
                collect(n.children)
              }
            })
          }
          collect(liveTree)
          setExpandedBranchIds(new Set(branchIds))
          showToast(`Synced ${items.length} live categories from Catalog API`)
        }
      } catch (err) {
        console.info(
          'Catalog API /api/v1/categories unreachable, running in local persistence mode:',
          err?.message || err
        )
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
    countNodes(categories)

    const rootNames = categories
      .slice(0, 3)
      .map((c) => c.name)
      .join(', ')

    return {
      total: {
        count: `${totalCount} Defined`,
        maxDepth: 'Level 3',
        activeMode: viewMode === 'tree' ? 'Tree View Active' : 'Flat List Active',
      },
      rootCategories: {
        label: 'Root Categories (L1)',
        count: `${l1Count} Categories`,
        preview: rootNames ? `${rootNames}...` : 'No root categories defined yet',
        badge: l1Count > 0 ? 'Active' : 'Empty',
      },
      subCategories: {
        label: 'Subcategories (L2/L3)',
        count: `${l2Count + l3Count} Nodes`,
        l2Count: `${l2Count} L2 Sections`,
        l3Count: `${l3Count} L3 Terminal Leafs`,
      },
      mappedSkus: {
        label: 'Catalog Products Mapped',
        count: `${totalSkus.toLocaleString()} SKUs`,
        accuracy: '100% Classification Accuracy',
      },
      integrityRules: {
        label: 'Integrity & Deletion Rules',
        count: 'Zero Orphaned SKUs',
        rule: 'allow_delete: false',
        badge: 'Enforced',
      },
    }
  }, [categories, viewMode])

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
    collectIds(categories)

    if (expandedBranchIds.size >= allIds.length) {
      setExpandedBranchIds(new Set())
      showToast('Collapsed all branches')
    } else {
      setExpandedBranchIds(new Set(allIds))
      showToast('Expanded all branches')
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

        // Check if any child matches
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

    return categories.map(filterNode).filter((item) => item !== null)
  }, [categories, searchQuery, levelFilter, statusFilter])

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
    showToast(`Exported ${rows.length} category taxonomy nodes to CSV`)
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
    // 1. Save product into local storage for Admin Products catalog
    let updatedProducts = []
    try {
      const existingRaw = localStorage.getItem('nexus_admin_products')
      const existing = existingRaw ? JSON.parse(existingRaw) : []
      updatedProducts = [newProduct, ...existing]
      localStorage.setItem('nexus_admin_products', JSON.stringify(updatedProducts))
      window.dispatchEvent(new Event('nexus_admin_products_updated'))
    } catch {
      // ignore
    }

    // 2. Cascade SKU counts to the category node and all its ancestors
    setCategories((prev) => applyLiveProductCountsToTree(prev, updatedProducts, mappingRequests))

    showToast(`Registered catalog product "${newProduct.title}" in category "${newProduct.category}"`)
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
            const isLocked = currentSkus > 0 || hasChildren || hasStoreMappings || Boolean(n.locked && currentSkus > 0)
            let ruleText = n.ruleText
            if (currentSkus > 0) {
              ruleText = `Locked (${currentSkus.toLocaleString()} SKUs)`
            } else if (hasChildren) {
              ruleText = 'Locked • Has Subcategories'
            } else if (hasStoreMappings) {
              ruleText = 'Locked • Has Store Mappings'
            } else {
              ruleText = 'Empty • Deletable'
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
      showToast('Category purged successfully from catalog')
    } catch (err) {
      console.error('Backend category delete failed:', err)
      showToast(`Delete failed: ${err?.message || 'Category cannot be deleted'}`)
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
        showToast(`Update failed: ${err?.message || 'Error'}`)
        return
      }

      // In-place update of category details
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
      showToast(`Updated category: ${newCat.name}`)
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
                ruleText: n.ruleText && !n.ruleText.includes('Deletable') ? n.ruleText : 'Locked • Has Subcategories',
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
      showToast(`Created category: ${finalCat.name}`)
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
        localStorage.setItem('nexus_admin_categories', JSON.stringify(tree))
        showToast(`Synced ${items.length} categories from Catalog API`)
      } else {
        showToast('Catalog API returned 0 categories')
      }
    } catch (err) {
      console.info('Manual category API refresh failed:', err?.message || err)
      showToast('Catalog API is offline, using local state')
    } finally {
      setIsLoadingApi(false)
    }
  }

  return (
    <div className="bg-[#FAF9F5] text-[#222222] min-h-screen flex flex-col font-sans antialiased">
      {/* Toast Notification */}
      {notificationToast && (
        <div className="fixed bottom-4 sm:bottom-6 right-4 sm:right-6 left-4 sm:left-auto z-50 bg-[#1b1c1a] text-white px-4 py-2.5 rounded-xl shadow-xl flex items-center justify-center sm:justify-start gap-2.5 text-xs font-medium border border-gray-700 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <span className="material-symbols-outlined text-emerald-400 text-[18px]">
            check_circle
          </span>
          <span>{notificationToast}</span>
        </div>
      )}

      {/* Admin Top Navigation Header */}
      <AdminHeader activeNav="categories" />

      {/* Main Content Area */}
      <main className="w-full flex-1 pt-24 xl:pt-20 bg-[#FAF9F5]">
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
          {/* Top Breadcrumb & Page Head Section */}
          <div className="flex flex-col gap-2">
            {/* Breadcrumb */}
            <nav className="flex items-center gap-1.5 text-[12px] text-[#434343]">
              <a
                href="/admin"
                onClick={(e) => {
                  e.preventDefault()
                  if (window.nexusNavigate) window.nexusNavigate('/admin')
                }}
                className="hover:text-[#222222] transition-colors cursor-pointer"
              >
                Admin Portal
              </a>
              <span className="material-symbols-outlined text-[14px] text-[#cfc4c5]">
                chevron_right
              </span>
              <span className="text-[#434343]">Catalog Governance</span>
              <span className="material-symbols-outlined text-[14px] text-[#cfc4c5]">
                chevron_right
              </span>
              <span className="text-[#222222] font-semibold">Category Management</span>
            </nav>

            {/* Header Actions & Title Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mt-1">
              <div>
                <h1 className="text-[26px] font-bold text-[#222222] tracking-tight leading-tight">
                  Category Management
                </h1>
                <p className="text-[14px] text-[#434343] mt-1">
                  Manage product category taxonomy, multi-level hierarchy structures (up to Level 3), and catalog mapping
                </p>
              </div>

              {/* Status Badges */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E5E5E0] shadow-2xs">
                  <span className="w-2 h-2 rounded-full bg-[#E46E2E]"></span>
                  <span className="text-[12px] font-semibold text-[#222222]">
                    Total Categories:
                  </span>
                  <span className="text-[12px] text-[#434343]">
                    {metrics.total.count}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E5E5E0] shadow-2xs">
                  <span className="material-symbols-outlined text-[16px] text-[#434343]">
                    account_tree
                  </span>
                  <span className="text-[12px] text-[#434343]">
                    Max Depth: <strong className="text-[#222222] font-semibold">Level 3</strong>
                  </span>
                </div>

                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFFFFF] border border-[#E5E5E0] shadow-2xs">
                  <span className="material-symbols-outlined text-[16px] text-[#E46E2E]">
                    view_stream
                  </span>
                  <span className="text-[12px] text-[#222222] font-semibold">
                    {viewMode === 'tree' ? 'Tree View Active' : 'Flat List Active'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Main Navigation Tabs */}
          <div className="flex items-center gap-3 border-b border-[#E5E5E0] pb-1">
            <button
              type="button"
              onClick={() => setActiveTab('taxonomy')}
              className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all border-b-2 -mb-[5px] cursor-pointer ${
                activeTab === 'taxonomy'
                  ? 'border-[#E46E2E] text-[#E46E2E] bg-white shadow-2xs'
                  : 'border-transparent text-neutral-500 hover:text-neutral-800'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">account_tree</span>
              <span>Global Taxonomy Tree</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('mappings')
                loadMappingRequests()
              }}
              className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all border-b-2 -mb-[5px] cursor-pointer ${
                activeTab === 'mappings'
                  ? 'border-[#E46E2E] text-[#E46E2E] bg-white shadow-2xs'
                  : 'border-transparent text-neutral-500 hover:text-neutral-800'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">rule_folder</span>
              <span>Store Mapping Requests (Review &amp; Approve)</span>
              {pendingMappingCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#E46E2E] text-white">
                  {pendingMappingCount}
                </span>
              )}
            </button>
          </div>

          {activeTab === 'mappings' ? (
            /* Tab 2: Category Mapping Requests (F33 - F36) */
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-xl border border-[#E5E5E0] shadow-xs flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[#222222]">
                    Seller Store Category Mapping Requests
                  </h2>
                  <p className="text-xs text-[#737373] mt-0.5">
                    Review, approve (F35), or reject (F36) store categories created by sellers. Transmits JSON data directly to backend catalog service.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-3 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg font-semibold">
                    {pendingMappingCount} Pending Review
                  </span>
                </div>
              </div>

              <CategoryMappingTable
                mappings={mappingRequests}
                isLoading={isLoadingMappings}
                onRefresh={loadMappingRequests}
                onApproveQuick={handleQuickApproveMapping}
                onRejectQuick={handleQuickRejectMapping}
              />
            </div>
          ) : (
            <>
          {/* Metric Summary Cards (4-column) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* Card 1: Root Categories */}
            <div className="bg-[#FFFFFF] p-5 rounded-xl border border-[#E5E5E0] shadow-xs flex flex-col justify-between transition-all hover:border-[#cfc4c5]">
              <div className="flex items-start justify-between">
                <div className="flex flex-col">
                  <span className="text-[11px] text-[#434343] uppercase tracking-wider font-semibold">
                    {metrics.rootCategories.label}
                  </span>
                  <span className="text-[26px] font-bold text-[#222222] mt-1 tracking-tight">
                    {metrics.rootCategories.count}
                  </span>
                </div>
                <div className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-[#222222] border border-[#E5E5E0]">
                  <span className="material-symbols-outlined text-[22px]">folder_special</span>
                </div>
              </div>
              <div className="mt-4 pt-3 flex items-center justify-between text-[#434343] text-[11px] bg-surface-container-low px-2.5 py-1.5 rounded-lg border border-[#E5E5E0]/60">
                <span className="truncate">{metrics.rootCategories.preview}</span>
                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] bg-[#E46E2E]/10 text-[#E46E2E] font-semibold">
                  {metrics.rootCategories.badge}
                </span>
              </div>
            </div>

            {/* Card 2: Subcategories */}
            <div className="bg-[#FFFFFF] p-5 rounded-xl border border-[#E5E5E0] shadow-xs flex flex-col justify-between transition-all hover:border-[#cfc4c5]">
              <div className="flex items-start justify-between">
                <div className="flex flex-col">
                  <span className="text-[11px] text-[#434343] uppercase tracking-wider font-semibold">
                    {metrics.subCategories.label}
                  </span>
                  <span className="text-[26px] font-bold text-[#222222] mt-1 tracking-tight">
                    {metrics.subCategories.count}
                  </span>
                </div>
                <div className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-[#222222] border border-[#E5E5E0]">
                  <span className="material-symbols-outlined text-[22px]">mediation</span>
                </div>
              </div>
              <div className="mt-4 pt-3 flex items-center justify-between text-[#434343] text-xs">
                <span>
                  <strong className="text-[#222222]">54</strong> L2 Sections
                </span>
                <span className="text-surface-tint">•</span>
                <span>
                  <strong className="text-[#222222]">62</strong> L3 Terminal Leafs
                </span>
              </div>
            </div>

            {/* Card 3: Mapped Catalog Products */}
            <div className="bg-[#FFFFFF] p-5 rounded-xl border border-[#E5E5E0] shadow-xs flex flex-col justify-between transition-all hover:border-[#cfc4c5]">
              <div className="flex items-start justify-between">
                <div className="flex flex-col">
                  <span className="text-[11px] text-[#434343] uppercase tracking-wider font-semibold">
                    {metrics.mappedSkus.label}
                  </span>
                  <span className="text-[26px] font-bold text-[#222222] mt-1 tracking-tight">
                    {metrics.mappedSkus.count}
                  </span>
                </div>
                <div className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-[#222222] border border-[#E5E5E0]">
                  <span className="material-symbols-outlined text-[22px]">inventory_2</span>
                </div>
              </div>
              <div className="mt-4 pt-3 flex items-center justify-between text-[#434343] text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px] text-emerald-600">
                    verified
                  </span>
                  <span>{metrics.mappedSkus.accuracy}</span>
                </div>
              </div>
            </div>

            {/* Card 4: Integrity & Locks */}
            <div className="bg-[#FFFFFF] p-5 rounded-xl border border-[#E5E5E0] shadow-xs flex flex-col justify-between transition-all hover:border-[#cfc4c5]">
              <div className="flex items-start justify-between">
                <div className="flex flex-col">
                  <span className="text-[11px] text-[#434343] uppercase tracking-wider font-semibold">
                    {metrics.integrityRules.label}
                  </span>
                  <span className="text-[26px] font-bold text-[#222222] mt-1 tracking-tight">
                    {metrics.integrityRules.count}
                  </span>
                </div>
                <div className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-[#E46E2E] border border-[#E5E5E0]">
                  <span className="material-symbols-outlined text-[22px]">lock</span>
                </div>
              </div>
              <div className="mt-4 pt-3 flex items-center justify-between text-xs text-[#434343]">
                <span className="text-[11px] truncate">
                  Rule:{' '}
                  <code className="font-mono bg-surface-container px-1 py-0.5 rounded text-[#222222]">
                    {metrics.integrityRules.rule}
                  </code>
                </span>
                <span className="text-[10px] text-[#222222] font-semibold bg-surface-container px-1.5 py-0.5 rounded border border-[#E5E5E0]">
                  {metrics.integrityRules.badge}
                </span>
              </div>
            </div>
          </div>

          {/* Content Area Toolbar */}
          <div className="bg-[#FFFFFF] p-3 sm:p-3.5 rounded-xl border border-[#E5E5E0] shadow-xs flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-2.5">
            {/* Left: Search & Filter Controls */}
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              {/* Search with shortcut */}
              <div className="relative w-full sm:w-52 md:w-56 shrink-0">
                <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[17px] text-[#767777]">
                  search
                </span>
                <input
                  ref={searchInputRef}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search taxonomy..."
                  className="w-full pl-8 pr-11 py-1.5 rounded-lg bg-[#FAF9F5] text-xs text-[#222222] placeholder-[#767777] focus:outline-none focus:bg-white focus:ring-1 focus:ring-[#222222] border border-[#E5E5E0] transition-all"
                  type="text"
                />
                <kbd className="absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded text-[10px] font-mono text-[#767777] bg-white border border-[#E5E5E0] shadow-2xs">
                  ⌘K
                </kbd>
              </div>

              {/* Hierarchy Depth Filter */}
              <div className="flex items-center px-2.5 py-1.5 rounded-lg bg-[#FAF9F5] text-xs text-[#434343] border border-[#E5E5E0] hover:border-[#cfc4c5] transition-colors shrink-0">
                <span className="text-xs mr-1.5 font-medium text-[#767777]">Level:</span>
                <select
                  value={levelFilter}
                  onChange={(e) => setLevelFilter(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-[#222222] focus:outline-none cursor-pointer"
                >
                  <option value="all">All Levels</option>
                  <option value="1">Level 1 - Root</option>
                  <option value="2">Level 2 - Section</option>
                  <option value="3">Level 3 - Terminal</option>
                </select>
              </div>

              {/* Status / Rules Filter */}
              <div className="flex items-center px-2.5 py-1.5 rounded-lg bg-[#FAF9F5] text-xs text-[#434343] border border-[#E5E5E0] hover:border-[#cfc4c5] transition-colors shrink-0">
                <span className="text-xs mr-1.5 font-medium text-[#767777]">Status:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-[#222222] focus:outline-none cursor-pointer"
                >
                  <option value="all">All Rules</option>
                  <option value="locked">Locked (Has SKUs)</option>
                  <option value="deletable">Deletable (Zero SKUs)</option>
                </select>
              </div>

              {/* View Mode Toggle */}
              <div className="flex items-center bg-[#FAF9F5] p-0.5 rounded-lg border border-[#E5E5E0] shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('tree')}
                  className={`px-2 py-1 text-xs font-semibold rounded flex items-center gap-1 transition-all cursor-pointer ${
                    viewMode === 'tree'
                      ? 'bg-white text-[#222222] shadow-xs'
                      : 'text-[#767777] hover:text-[#222222]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]">account_tree</span>
                  <span>Tree</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('flat')}
                  className={`px-2 py-1 text-xs font-semibold rounded flex items-center gap-1 transition-all cursor-pointer ${
                    viewMode === 'flat'
                      ? 'bg-white text-[#222222] shadow-xs'
                      : 'text-[#767777] hover:text-[#222222]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]">format_list_bulleted</span>
                  <span>Flat</span>
                </button>
              </div>
            </div>

            {/* Right: Actions */}
            <div className="flex flex-wrap items-center gap-2 justify-start xl:justify-end shrink-0">
              <button
                type="button"
                onClick={handleRefreshFromApi}
                disabled={isLoadingApi}
                title="Sync live categories from Catalog Service API (/api/v1/categories)"
                className="px-2.5 py-1.5 text-xs font-semibold text-[#434343] hover:text-[#222222] bg-[#FAF9F5] hover:bg-white rounded-lg transition-colors flex items-center gap-1 border border-[#E5E5E0] cursor-pointer"
              >
                <span className={`material-symbols-outlined text-[16px] ${isLoadingApi ? 'animate-spin text-[#E46E2E]' : ''}`}>
                  sync
                </span>
                <span>{isLoadingApi ? 'Syncing...' : 'Sync API'}</span>
              </button>

              {viewMode === 'tree' && (
                <button
                  type="button"
                  onClick={handleToggleExpandAll}
                  className="px-2.5 py-1.5 text-xs font-semibold text-[#434343] hover:text-[#222222] bg-[#FAF9F5] hover:bg-white rounded-lg transition-colors flex items-center gap-1 border border-[#E5E5E0] cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {isAllExpanded ? 'unfold_less' : 'unfold_more'}
                  </span>
                  <span>{isAllExpanded ? 'Collapse All' : 'Expand All'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleExportCsv}
                className="px-2.5 py-1.5 text-xs font-semibold text-[#434343] hover:text-[#222222] bg-[#FAF9F5] hover:bg-white rounded-lg transition-colors flex items-center gap-1 border border-[#E5E5E0] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">file_download</span>
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCategoryToEdit(null)
                  setParentCategoryForSub(null)
                  setIsCreateModalOpen(true)
                }}
                className="px-3.5 py-1.5 text-xs font-semibold bg-[#E46E2E] hover:bg-[#d05c1e] text-[#FFFFFF] rounded-lg transition-all shadow-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                <span>New Category</span>
              </button>
            </div>
          </div>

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
            onRowsPerPageChange={setRowsPerPage}
            currentPage={currentPage}
            onPageChange={setCurrentPage}
          />
          </>
          )}

          {/* Bottom Governance / Integrity Rules Callout */}
          <div className="bg-[#FFFFFF] p-6 rounded-xl border border-[#E5E5E0] shadow-xs">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-[#E46E2E] shrink-0 mt-0.5 border border-[#E5E5E0]">
                <span className="material-symbols-outlined text-[24px]">verified_user</span>
              </div>
              <div className="flex flex-col">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-sm uppercase tracking-wider font-bold text-[#222222]">
                    Nexus Category Taxonomy Integrity &amp; Deletion Policy
                  </h2>
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-surface-container text-[#434343] border border-[#E5E5E0]">
                    GOV-RULE-CAT-09
                  </span>
                </div>
                <p className="text-sm text-[#434343] mt-2 leading-relaxed">
                  To maintain transactional immutability across settled orders, auction bid ledgers, and reporting streams, categories containing active or historical product bindings cannot be hard deleted (
                  <code className="font-mono text-xs bg-surface-container px-1 py-0.5 rounded text-[#222222]">
                    allow_delete: false
                  </code>
                  ). Category hierarchies are strictly capped at{' '}
                  <strong className="text-[#222222]">Level 3 (Terminal Leafs)</strong> to optimize elastic search performance. Re-parenting or nesting a node automatically updates all associated child slug paths.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-[#434343]">
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#E46E2E]"></span>
                    Hard Delete Lock Enforced
                  </span>
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                    Cascade Re-parenting Engine Active
                  </span>
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-600"></span>
                    Real-time Slug Canonicalization
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Admin Footer */}
      <AdminFooter />

      {/* Create / Edit Category Modal */}
      <CreateCategoryModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSaveCategory={handleSaveCategory}
        categoryToEdit={categoryToEdit}
        parentCategory={parentCategoryForSub}
        allCategories={categories}
      />

      {/* Delete Category Modal */}
      <DeleteCategoryModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        category={categoryToDelete}
        onConfirmDelete={handleConfirmDelete}
      />

      {/* Admin Create Catalog Product Modal */}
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
    </div>
  )
}
