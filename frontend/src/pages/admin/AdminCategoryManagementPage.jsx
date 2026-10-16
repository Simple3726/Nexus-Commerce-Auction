import { useState, useMemo, useEffect, useRef } from 'react'
import AdminHeader from '../../components/layout/AdminHeader'
import AdminFooter from '../../components/layout/AdminFooter'
import CategoryTreeTable from '../../components/admin/categories/CategoryTreeTable'
import CreateCategoryModal from '../../components/admin/categories/CreateCategoryModal'
import DeleteCategoryModal from '../../components/admin/categories/DeleteCategoryModal'
import {
  MOCK_CATEGORY_METRICS,
  MOCK_ADMIN_CATEGORIES,
} from '../../data/mockAdminCategories'

export default function AdminCategoryManagementPage() {
  const [categories, setCategories] = useState(MOCK_ADMIN_CATEGORIES)
  const [metrics] = useState(MOCK_CATEGORY_METRICS)

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('')
  const [levelFilter, setLevelFilter] = useState('all') // 'all' | '1' | '2' | '3'
  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'locked' | 'deletable'
  const [viewMode, setViewMode] = useState('tree') // 'tree' | 'flat'

  // Tree branches state (all opened by default)
  const [expandedBranchIds, setExpandedBranchIds] = useState(
    new Set(['cat-1', 'cat-1-1', 'cat-1-2', 'cat-2', 'cat-2-1', 'cat-2-2'])
  )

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
  const [notificationToast, setNotificationToast] = useState(null)

  const searchInputRef = useRef(null)

  const showToast = (message) => {
    setNotificationToast(message)
    setTimeout(() => {
      setNotificationToast(null)
    }, 3500)
  }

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

  // Delete category
  const handleDeleteCategory = (cat) => {
    setCategoryToDelete(cat)
    setIsDeleteModalOpen(true)
  }

  const handleConfirmDelete = (id) => {
    const removeNode = (nodes) => {
      return nodes
        .filter((n) => n.id !== id)
        .map((n) => ({
          ...n,
          children: n.children ? removeNode(n.children) : [],
        }))
    }
    setCategories((prev) => removeNode(prev))
    showToast('Category taxonomy node purged successfully')
  }

  // Save (Create or Edit)
  const handleSaveCategory = (newCat, isEdit) => {
    if (isEdit) {
      const updateNode = (nodes) => {
        return nodes.map((n) => {
          if (n.id === newCat.id) {
            return { ...n, ...newCat, children: n.children }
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
      // Add as child or root
      if (!newCat.parentId) {
        setCategories((prev) => [newCat, ...prev])
      } else {
        const addChild = (nodes) => {
          return nodes.map((n) => {
            if (n.id === newCat.parentId) {
              const children = n.children ? [newCat, ...n.children] : [newCat]
              return { ...n, children }
            }
            if (n.children && n.children.length > 0) {
              return { ...n, children: addChild(n.children) }
            }
            return n
          })
        }
        setCategories((prev) => addChild(prev))
        // auto-expand parent
        setExpandedBranchIds((prev) => new Set([...prev, newCat.parentId]))
      }
      showToast(`Created category: ${newCat.name}`)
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
          <div className="bg-[#FFFFFF] p-4 rounded-xl border border-[#E5E5E0] shadow-xs flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
            {/* Left: Search with shortcut */}
            <div className="relative flex-1 max-w-md">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#434343]">
                search
              </span>
              <input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search categories by name or slug..."
                className="w-full pl-9 pr-12 py-2 rounded-lg bg-surface-container-low text-xs text-[#222222] placeholder-[#7e7576] focus:outline-none focus:bg-white focus:ring-1 focus:ring-[#222222] border border-[#E5E5E0] transition-all"
                type="text"
              />
              <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded text-[10px] font-mono text-[#434343] bg-white border border-[#E5E5E0] shadow-2xs">
                ⌘K
              </kbd>
            </div>

            {/* Filters & Selectors */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Hierarchy Depth Filter */}
              <div className="flex items-center px-3 py-1.5 rounded-lg bg-surface-container-low text-xs text-[#434343] border border-[#E5E5E0]">
                <span className="text-xs mr-2 font-medium">Level:</span>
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
              <div className="flex items-center px-3 py-1.5 rounded-lg bg-surface-container-low text-xs text-[#434343] border border-[#E5E5E0]">
                <span className="text-xs mr-2 font-medium">Status:</span>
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
              <div className="flex items-center bg-surface-container-low p-1 rounded-lg border border-[#E5E5E0]">
                <button
                  type="button"
                  onClick={() => setViewMode('tree')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded flex items-center gap-1 transition-all cursor-pointer ${
                    viewMode === 'tree'
                      ? 'bg-white text-[#222222] shadow-xs'
                      : 'text-[#434343] hover:text-[#222222]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]">account_tree</span>
                  <span>Tree View</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('flat')}
                  className={`px-2.5 py-1 text-xs font-medium rounded flex items-center gap-1 transition-all cursor-pointer ${
                    viewMode === 'flat'
                      ? 'bg-white text-[#222222] shadow-xs'
                      : 'text-[#434343] hover:text-[#222222]'
                  }`}
                >
                  <span className="material-symbols-outlined text-[14px]">
                    format_list_bulleted
                  </span>
                  <span>Flat List</span>
                </button>
              </div>
            </div>

            {/* Utility & Primary Action */}
            <div className="flex flex-wrap items-center gap-2 justify-end">
              {viewMode === 'tree' && (
                <button
                  type="button"
                  onClick={handleToggleExpandAll}
                  className="px-3 py-2 text-xs font-semibold text-[#434343] hover:text-[#222222] bg-surface-container-low hover:bg-surface-container rounded-lg transition-colors flex items-center gap-1 border border-[#E5E5E0] cursor-pointer"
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
                className="px-3 py-2 text-xs font-semibold text-[#434343] hover:text-[#222222] bg-surface-container-low hover:bg-surface-container rounded-lg transition-colors flex items-center gap-1 border border-[#E5E5E0] cursor-pointer"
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
                className="px-4 py-2 text-xs font-semibold bg-[#E46E2E] hover:bg-[#d05c1e] text-[#FFFFFF] rounded-lg transition-all shadow-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">add</span>
                <span>Create New Category</span>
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
            onEditCategory={handleEditCategory}
            onDeleteCategory={handleDeleteCategory}
            rowsPerPage={rowsPerPage}
            onRowsPerPageChange={setRowsPerPage}
            currentPage={currentPage}
            onPageChange={setCurrentPage}
          />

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
    </div>
  )
}
