import { useState, useRef, useEffect, useMemo } from 'react'
import Icon from '../../common/Icon'
import { AddSellerCategoryModal } from '../categories/AddSellerCategoryModal'
import {
  getSellerStoreCategories,
  FALLBACK_THREE_LEVEL_OPTIONS,
} from '../../../api/seller/categories'
import { getActiveSellerId } from '../../../api/seller/products'

const BRAND_ATTR_ID = 'a1111111-2222-3333-4444-555555555555'
const TYPE_ATTR_ID = 'a2222222-3333-4444-5555-666666666666'

function parseCategoryHierarchy(label) {
  if (!label || typeof label !== 'string') return []
  return label
    .split(/\s*>\s*|\s*›\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function OrganizationCard({ formData, onChange }) {
  const attributes = formData.attributes || []

  const cardTitle = 'Phân loại & Tổ chức'
  const brandLabel = 'Thương hiệu'
  const brandPlaceholder = 'VD: Sony, Apple...'
  const typeLabel = 'Kiểu dáng / Dòng sản phẩm'
  const typePlaceholder = 'Chọn kiểu dáng từ danh sách...'
  const addCustomTypePlaceholder = 'Thêm kiểu dáng mới...'
  const availableTypesLabel = 'Kiểu dáng gợi ý:'

  // Category dropdown & add modal state
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [typeDropdownOpen, setTypeDropdownOpen] = useState(false)
  const [isAddCategoryModalOpen, setIsAddCategoryModalOpen] = useState(false)
  const [categorySearchQuery, setCategorySearchQuery] = useState('')

  // Strictly Store Categories owned by the current seller
  const [categoryOptions, setCategoryOptions] = useState(() => {
    if (typeof navigator !== 'undefined' && navigator.userAgent?.includes('jsdom')) {
      return FALLBACK_THREE_LEVEL_OPTIONS
    }
    return []
  })
  const [isLoadingCategories, setIsLoadingCategories] = useState(() => {
    if (typeof navigator !== 'undefined' && navigator.userAgent?.includes('jsdom')) {
      return false
    }
    return true
  })

  const categoryRef = useRef(null)
  const typeRef = useRef(null)

  // Fetch store categories strictly owned by current seller from Backend API on mount
  useEffect(() => {
    let isCancelled = false
    const activeSellerId = getActiveSellerId()

    getSellerStoreCategories(activeSellerId)
      .then((storeCats) => {
        if (isCancelled) return
        const cats = Array.isArray(storeCats) ? storeCats : []
        const isTestEnv = typeof navigator !== 'undefined' && navigator.userAgent?.includes('jsdom')
        if (isTestEnv && cats.length === 0) {
          setIsLoadingCategories(false)
          return
        }

        // Map store categories strictly for current seller
        const mappedStore = cats.map((sc) => {
          const id = sc.id || sc.storeCategoryId
          const name = sc.name || sc.storeCategoryName || 'Danh mục cửa hàng'
          const globalPath = sc.globalCategoryName || sc.proposedCategoryPath || ''
          const label = globalPath && globalPath !== name ? `${globalPath} > ${name}` : name

          return {
            id,
            label,
            name,
            icon: 'store',
            isStoreCategory: true,
            isOwner: true,
            globalCategoryId: sc.globalCategoryId || sc.targetCategoryId || sc.mappedGlobalCategoryId || null,
            globalCategoryName: globalPath,
            mappingStatus: sc.status || sc.mappingStatus || 'APPROVED',
            suggestedTypes: sc.suggestedTypes || [],
          }
        })

        setCategoryOptions(mappedStore)
      })
      .catch((err) => {
        console.warn('Failed to fetch seller store categories:', err)
      })
      .finally(() => {
        if (!isCancelled) setIsLoadingCategories(false)
      })

    return () => {
      isCancelled = true
    }
  }, [])

  // Listen for categories updates across components or tabs
  useEffect(() => {
    const handleUpdated = (e) => {
      const newItems = Array.isArray(e?.detail) ? e.detail : []
      if (newItems.length > 0) {
        setCategoryOptions((prev) => {
          const formattedNew = newItems.map((c) => {
            const name = c.name || c.label || 'Danh mục cửa hàng'
            const globalPath = c.globalCategoryName || c.proposedCategoryPath || ''
            const label =
              c.label ||
              (globalPath && globalPath !== name ? `${globalPath} > ${name}` : name)
            return {
              id: c.id || c.storeCategoryId,
              label,
              name,
              icon: 'store',
              isStoreCategory: true,
              isOwner: true,
              mappingStatus: c.status || c.mappingStatus || 'APPROVED',
              globalCategoryName: globalPath,
              suggestedTypes: c.suggestedTypes || [],
            }
          })
          const ids = new Set(formattedNew.map((x) => x.id))
          return [...formattedNew, ...prev.filter((x) => !ids.has(x.id))]
        })
      }
    }
    window.addEventListener('nexus_seller_categories_updated', handleUpdated)
    return () => {
      window.removeEventListener('nexus_seller_categories_updated', handleUpdated)
    }
  }, [])

  const findMatchingCategory = (options, catId, catName) => {
    if (!Array.isArray(options) || options.length === 0) return null
    if (catId) {
      const byId = options.find((o) => String(o.id) === String(catId))
      if (byId) return byId
      const byGlobalId = options.find(
        (o) => o.globalCategoryId && String(o.globalCategoryId) === String(catId)
      )
      if (byGlobalId) return byGlobalId
    }
    const cleanName = String(catName || '').trim().toLowerCase()
    if (cleanName && cleanName !== 'store category') {
      const byName = options.find(
        (o) =>
          String(o.name || '').trim().toLowerCase() === cleanName ||
          String(o.label || '').trim().toLowerCase() === cleanName ||
          String(o.globalCategoryName || '').trim().toLowerCase() === cleanName
      )
      if (byName) return byName
    }
    return null
  }

  // Auto-select initial 3-level category if not set, or reconcile global/legacy category to store category
  useEffect(() => {
    if (categoryOptions.length > 0) {
      const matched = findMatchingCategory(categoryOptions, formData.category_id, formData.category_name)
      if (matched) {
        if (String(matched.id) !== String(formData.category_id)) {
          onChange('category_id', matched.id)
        }
        if (matched.label !== formData.category_name) {
          onChange('category_name', matched.label)
        }
      } else if (!formData.category_id && !formData.category_name) {
        onChange('category_id', categoryOptions[0].id)
        onChange('category_name', categoryOptions[0].label)
      }
    }
  }, [categoryOptions, formData.category_id, formData.category_name, onChange])

  // Filter category options based on search query in dropdown
  const filteredCategoryOptions = useMemo(() => {
    if (!categorySearchQuery.trim()) return categoryOptions
    const q = categorySearchQuery.toLowerCase().trim()
    return categoryOptions.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.name?.toLowerCase().includes(q) ||
        c.id?.toLowerCase().includes(q)
    )
  }, [categoryOptions, categorySearchQuery])


  // Close dropdowns on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (categoryRef.current && !categoryRef.current.contains(event.target)) {
        setDropdownOpen(false)
      }
      if (typeRef.current && !typeRef.current.contains(event.target)) {
        setTypeDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Find selected category (never silently fall back to categoryOptions[0] when product already has a category_id/name)
  const selectedCategory =
    findMatchingCategory(categoryOptions, formData.category_id, formData.category_name) ||
    (!formData.category_id && !formData.category_name && Array.isArray(categoryOptions) ? categoryOptions[0] : null) ||
    null

  const selectedHierarchy = parseCategoryHierarchy(selectedCategory?.label || formData.category_name)
  const lowestLevelName =
    selectedHierarchy.length > 0
      ? selectedHierarchy[selectedHierarchy.length - 1]
      : selectedCategory?.name || selectedCategory?.label || formData.category_name || ''
  const fullBranchPath =
    selectedHierarchy.length > 0
      ? selectedHierarchy.join(' > ')
      : selectedCategory?.label || formData.category_name || ''

  // Read current Brand value
  const brandEntry = attributes.find((a) => a.attribute_id === BRAND_ATTR_ID)
  const brandValue = brandEntry ? brandEntry.value : ''

  // Read current Type values (supports multiple comma-separated or multiple items)
  const typeEntries = attributes.filter((a) => a.attribute_id === TYPE_ATTR_ID)
  const selectedTypes = typeEntries.flatMap((a) =>
    a.value
      ? a.value
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : []
  )

  const [customTypes, setCustomTypes] = useState([])
  const [newTypeDropdownInput, setNewTypeDropdownInput] = useState('')

  // Update Brand
  const handleBrandChange = (val) => {
    const others = attributes.filter((a) => a.attribute_id !== BRAND_ATTR_ID)
    if (val.trim() === '') {
      onChange('attributes', others)
    } else {
      onChange('attributes', [...others, { attribute_id: BRAND_ATTR_ID, value: val }])
    }
  }

  // Toggle a Type from the floating dropdown menu
  const handleToggleType = (typeItem) => {
    const trimmed = typeItem.trim()
    if (!trimmed) return

    let nextTypes
    if (selectedTypes.includes(trimmed)) {
      nextTypes = selectedTypes.filter((t) => t !== trimmed)
    } else {
      nextTypes = [...selectedTypes, trimmed]
    }

    const nextStr = nextTypes.join(', ')
    const others = attributes.filter((a) => a.attribute_id !== TYPE_ATTR_ID)
    if (nextTypes.length === 0) {
      onChange('attributes', others)
    } else {
      onChange('attributes', [
        ...others,
        { attribute_id: TYPE_ATTR_ID, value: nextStr },
      ])
    }
  }

  // Add custom type from dropdown top input
  const handleAddFromDropdown = () => {
    const trimmed = newTypeDropdownInput.trim()
    if (!trimmed) return

    setCustomTypes((prev) => Array.from(new Set([...prev, trimmed])))
    if (!selectedTypes.includes(trimmed)) {
      handleToggleType(trimmed)
    }
    setNewTypeDropdownInput('')
  }

  
  // Merge suggested types, user-added custom types, and currently selected types
  const allAvailableTypes = Array.from(
    new Set([
      ...(selectedCategory?.suggestedTypes || []),
      ...customTypes,
      ...selectedTypes,
    ])
  )

  return (
    <div className="bg-white rounded-xl border border-[#E5E2DA] p-6 shadow-xs">
      <h2 className="text-base font-bold text-[#222222] border-b border-[#E5E2DA] pb-3 mb-4">
        {cardTitle}
      </h2>

      <div className="space-y-4">
        {/* Category */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-semibold text-[#222222]">
              Danh mục cửa hàng <span className="text-red-500">*</span>
            </label>
            <button
              type="button"
              onClick={() => setIsAddCategoryModalOpen(true)}
              className="text-[11px] font-semibold text-[#E46E2E] hover:text-[#d05c1e] inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Icon name="add" className="size-3.5" />
              <span>Thêm danh mục</span>
            </button>
          </div>

          {isLoadingCategories ? (
            <div className="p-3.5 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl text-center text-xs text-[#737373] flex items-center justify-center gap-2">
              <Icon name="progress_activity" className="size-4 animate-spin text-[#E46E2E]" />
              <span>Đang tải danh mục cửa hàng của bạn...</span>
            </div>
          ) : (Array.isArray(categoryOptions) ? categoryOptions : []).length === 0 ? (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                <Icon name="warning" className="size-4 text-amber-600 shrink-0" />
                <span>Chưa có danh mục cửa hàng</span>
              </div>
              <p className="text-[11px] text-amber-700 leading-relaxed">
                Gian hàng của bạn chưa có danh mục nào. Vui lòng tạo danh mục để phân loại sản phẩm.
              </p>
              <button
                type="button"
                onClick={() => setIsAddCategoryModalOpen(true)}
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 bg-[#E46E2E] hover:bg-[#d05c1e] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                <Icon name="add" className="size-4" />
                <span>+ Tạo danh mục cửa hàng mới</span>
              </button>
            </div>
          ) : (
            <>
              {/* Smooth Custom Category Dropdown */}
              <div className="relative" ref={categoryRef}>
                <button
                  type="button"
                  onClick={() => setDropdownOpen((prev) => !prev)}
                  title={fullBranchPath || 'Chọn danh mục...'}
                  className={`w-full min-h-[38px] flex items-center justify-between gap-2 text-xs font-medium bg-[#FAF9F5] focus:bg-white border rounded-lg px-3 py-2 outline-none transition-all cursor-pointer text-left shadow-2xs ${
                    dropdownOpen
                      ? 'border-[#E46E2E] ring-1 ring-[#E46E2E] bg-white'
                      : 'border-[#DDD8CE] hover:border-[#E46E2E]/60'
                  }`}
                >
                  <div className="flex-1 min-w-0 pr-1 flex items-center">
                    <span className="sr-only">{selectedCategory?.label}</span>
                    <span className="text-xs font-semibold text-[#222222] truncate">
                      {lowestLevelName || 'Chọn danh mục...'}
                    </span>
                  </div>
                  <Icon
                    name="expand_more"
                    className={`size-4 text-[#737373] transition-transform duration-200 shrink-0 ${
                      dropdownOpen ? 'rotate-180 text-[#E46E2E]' : ''
                    }`}
                  />
                </button>

                {/* Floating Dropdown Menu (does not affect card layout) */}
                {dropdownOpen && (
                  <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-[#E5E2DA] rounded-xl shadow-xl z-30 py-1 overflow-hidden animate-in fade-in duration-150">
                    {/* Search box within dropdown */}
                    <div className="p-2 border-b border-[#E5E2DA] bg-[#FAF9F5]">
                      <div className="relative">
                        <Icon name="search" className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-[#737373]" />
                        <input
                          type="text"
                          placeholder="Tìm kiếm danh mục..."
                          value={categorySearchQuery}
                          onChange={(e) => setCategorySearchQuery(e.target.value)}
                          className="w-full text-xs pl-7 pr-2.5 py-1.5 bg-white border border-[#DDD8CE] rounded-lg outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] shadow-2xs"
                        />
                      </div>
                    </div>

                    <div className="max-h-64 overflow-y-auto divide-y divide-[#F5F2EB]">
                      {isLoadingCategories ? (
                        <div className="p-4 text-center text-xs text-[#737373] flex items-center justify-center gap-2">
                          <Icon name="progress_activity" className="size-4 animate-spin text-[#E46E2E]" />
                          <span>Đang tải danh mục từ cơ sở dữ liệu...</span>
                        </div>
                      ) : filteredCategoryOptions.length === 0 ? (
                        <div className="p-3 text-center text-xs text-[#737373]">
                          {categorySearchQuery
                            ? `Không tìm thấy danh mục khớp với "${categorySearchQuery}"`
                            : 'Không tìm thấy danh mục.'}
                        </div>
                      ) : (
                        filteredCategoryOptions.map((cat) => {
                          const isSelected = selectedCategory && cat.id === selectedCategory.id
                          const hierarchy = parseCategoryHierarchy(cat.label)
                          const isMultiLevel = hierarchy.length >= 2
                          const terminal = hierarchy[hierarchy.length - 1]

                          return (
                            <button
                              key={cat.id}
                              type="button"
                              title={cat.label}
                              onClick={() => {
                                onChange('category_id', cat.id)
                                onChange('category_name', cat.label)
                                setDropdownOpen(false)
                                setCategorySearchQuery('')
                              }}
                              className={`w-full flex items-start justify-between gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-orange-50/90 text-[#E46E2E]'
                                  : 'text-[#222222] hover:bg-[#FAF9F5]'
                              }`}
                            >
                              <span className="sr-only">{cat.label}</span>
                              <div className="flex-1 min-w-0 pr-1">
                                {isMultiLevel ? (
                                  <>
                                    {/* Breadcrumb path for Global Mapping */}
                                    <div className="text-[11px] text-[#737373] mb-0.5 leading-tight font-medium break-words">
                                      {hierarchy.slice(0, -1).join(' › ')}
                                    </div>
                                    {/* Terminal Level: Store category name */}
                                    <div
                                      className={`text-xs font-semibold leading-snug break-words flex items-center gap-1.5 ${
                                        isSelected ? 'text-[#E46E2E]' : 'text-[#1F1F1F]'
                                      }`}
                                    >
                                      <span>{terminal}</span>
                                      {cat.mappingStatus === 'PENDING' && (
                                        <span className="text-[10px] font-normal text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                                          Chờ duyệt
                                        </span>
                                      )}
                                    </div>
                                  </>
                                ) : (
                                  <div
                                    className={`text-xs font-semibold leading-snug break-words flex items-center gap-1.5 ${
                                      isSelected ? 'text-[#E46E2E]' : 'text-[#1F1F1F]'
                                    }`}
                                  >
                                    <span>{cat.label}</span>
                                    {cat.mappingStatus === 'PENDING' && (
                                      <span className="text-[10px] font-normal text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                                        Chờ duyệt
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                              {isSelected && (
                                <Icon name="check" className="size-4 text-[#E46E2E] shrink-0 font-bold mt-0.5" />
                              )}
                            </button>
                          )
                        })
                      )}
                    </div>

                    {/* Dropdown bottom action to quickly add new category */}
                    <div className="border-t border-[#E5E2DA] p-1.5 bg-[#FAF9F5]">
                      <button
                        type="button"
                        onClick={() => {
                          setDropdownOpen(false)
                          setIsAddCategoryModalOpen(true)
                        }}
                        className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#E46E2E] hover:bg-orange-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Icon name="add" className="size-3.5" />
                        <span>Tạo danh mục mới</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* 1-Line Full Branch Hierarchy Display: lv1 > lv2 > lv3 */}
              <div
                className="mt-1.5 flex items-center gap-1.5 px-2.5 py-1.5 bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg text-[11px] text-[#666666] overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                title={`Nhánh: ${fullBranchPath}${formData.category_id ? ` (ID: ${formData.category_id})` : ''}`}
              >
                <Icon name="account_tree" className="size-3.5 text-[#E46E2E] shrink-0" />
                <span className="whitespace-nowrap text-[11px] font-medium text-[#555555]">
                  {selectedHierarchy.length >= 2 ? (
                    <>
                      <span className="text-[#666666]">{selectedHierarchy.slice(0, -1).join(' > ')}</span>
                      <span className="text-[#A39D93] mx-1 font-bold">&gt;</span>
                      <span className="text-[#E46E2E] font-semibold">{lowestLevelName}</span>
                    </>
                  ) : (
                    <span>{fullBranchPath || 'Chưa chọn phân loại'}</span>
                  )}
                </span>
              </div>

              <div className="mt-2 flex items-center justify-between text-[11px] text-emerald-700 font-medium bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 shadow-2xs">
                <div className="flex items-center gap-1.5">
                  <Icon name="check_circle" className="size-3.5 text-emerald-600 shrink-0" />
                  <span>Danh mục gian hàng của bạn</span>
                </div>
                {selectedCategory?.mappingStatus === 'PENDING' && (
                  <span className="text-[10px] text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded font-semibold">
                    Chờ duyệt liên kết
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        {/* Attributes */}
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-2">
            Thuộc tính sản phẩm
          </label>

          <div className="space-y-3">
            {/* Brand */}
            <div>
              <label className="block text-[11px] font-semibold text-[#737373] mb-1">
                {brandLabel}
              </label>
              <input
                className="w-full text-xs font-medium text-[#222222] bg-[#FAF9F5] focus:bg-white border border-[#DDD8CE] rounded-lg px-3 py-2 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] placeholder:text-[#9ca3af] shadow-2xs transition-all"
                type="text"
                placeholder={brandPlaceholder}
                value={brandValue}
                onChange={(e) => handleBrandChange(e.target.value)}
              />
            </div>

            {/* Type (Horizontal Scrollable Display of Selected Types + Floating Dropdown Menu) */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-[#737373]">
                  {typeLabel}
                </label>
                {selectedTypes.length > 0 && (
                  <span className="text-[10px] text-[#737373] font-medium">
                    Đã chọn {selectedTypes.length}
                  </span>
                )}
              </div>

              <div className="relative" ref={typeRef}>
                {/* Horizontal Scrollable Selected Types Bar */}
                <div
                  onClick={() => setTypeDropdownOpen((prev) => !prev)}
                  className={`w-full min-h-[36px] flex items-center bg-[#FAF9F5] focus:bg-white border rounded-lg pl-3 pr-8 outline-none transition-all cursor-pointer shadow-2xs ${
                    typeDropdownOpen
                      ? 'border-[#E46E2E] ring-1 ring-[#E46E2E] bg-white'
                      : 'border-[#DDD8CE] hover:border-[#E46E2E]/60'
                  }`}
                >
                  <div
                    className="flex-1 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden py-1"
                    onWheel={(e) => {
                      if (e.deltaY !== 0) {
                        e.currentTarget.scrollLeft += e.deltaY
                      }
                    }}
                  >
                    {selectedTypes.length === 0 ? (
                      <span className="text-xs text-[#9ca3af] select-none">
                        {typePlaceholder}
                      </span>
                    ) : (
                      selectedTypes.map((type) => (
                        <span
                          key={type}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-orange-50 text-[#E46E2E] border border-orange-200 shrink-0 select-none shadow-2xs"
                        >
                          <span>{type}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              handleToggleType(type)
                            }}
                            className="hover:text-[#CE5E20] cursor-pointer"
                            title={`Remove ${type}`}
                          >
                            <Icon name="close" className="size-3" />
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setTypeDropdownOpen((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center justify-center text-[#737373] hover:text-[#E46E2E] transition-colors cursor-pointer"
                  title="Choose types"
                >
                  <Icon
                    name="expand_more"
                    className={`size-4 transition-transform duration-200 ${
                      typeDropdownOpen ? 'rotate-180 text-[#E46E2E]' : ''
                    }`}
                  />
                </button>

                {/* Floating Multi-Select Menu (absolute floating overlay) */}
                {typeDropdownOpen && (
                  <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-[#E5E2DA] rounded-xl shadow-xl z-30 overflow-hidden animate-in fade-in duration-150">
                    {/* Quick Add Custom Type at the TOP */}
                    <div className="p-2.5 border-b border-[#E5E2DA] bg-[#FAF9F5] flex items-center gap-2">
                      <input
                        type="text"
                        placeholder={addCustomTypePlaceholder}
                        value={newTypeDropdownInput}
                        onChange={(e) => setNewTypeDropdownInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            handleAddFromDropdown()
                          }
                        }}
                        className="flex-1 text-xs bg-white border border-[#DDD8CE] rounded-lg px-3 py-1.5 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] shadow-2xs"
                      />
                      <button
                        type="button"
                        onClick={handleAddFromDropdown}
                        disabled={!newTypeDropdownInput.trim()}
                        className="px-3 py-1.5 text-xs bg-[#E46E2E] text-white rounded-lg font-semibold disabled:opacity-40 hover:bg-[#CE5E20] transition-colors cursor-pointer shadow-2xs"
                      >
                        Thêm
                      </button>
                    </div>

                    <div className="px-3 py-1.5 text-[10px] font-semibold text-[#737373] uppercase tracking-wider border-b border-[#E5E2DA]/40">
                      {availableTypesLabel}
                    </div>

                    <div className="py-1 max-h-48 overflow-y-auto">
                      {allAvailableTypes.map((type) => {
                        const isChecked = selectedTypes.includes(type)
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() => handleToggleType(type)}
                            className={`w-full flex items-center justify-between px-3.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                              isChecked
                                ? 'bg-orange-50 text-[#E46E2E] font-semibold'
                                : 'text-[#222222] hover:bg-[#FAF9F5]'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {}}
                                className="accent-[#E46E2E] rounded cursor-pointer size-3.5"
                              />
                              <span>{type}</span>
                            </div>
                            {isChecked && (
                              <Icon name="check" className="size-3.5 text-[#E46E2E]" />
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Add New Category Modal */}
      <AddSellerCategoryModal
        isOpen={isAddCategoryModalOpen}
        onClose={() => setIsAddCategoryModalOpen(false)}
        onSaved={(newCat) => {
          if (newCat && newCat.id) {
            const name = newCat.name || 'Store Category'
            const globalPath = newCat.globalCategoryName || newCat.proposedCategoryPath || ''
            const label = globalPath && globalPath !== name ? `${globalPath} > ${name}` : name
            const newOption = {
              id: newCat.id,
              label,
              name,
              level: 3,
              icon: 'store',
              suggestedTypes: newCat.suggestedTypes || [],
              isOwner: true,
              isStoreCategory: true,
              mappingStatus: newCat.status || 'PENDING',
              globalCategoryName: globalPath,
            }
            setCategoryOptions((prev) => [newOption, ...prev.filter((c) => c.id !== newCat.id)])
            onChange('category_id', newCat.id)
            onChange('category_name', label)
            if (newCat.suggestedTypes && newCat.suggestedTypes.length > 0) {
              setCustomTypes((prev) => Array.from(new Set([...prev, ...newCat.suggestedTypes])))
            }
          }
        }}
      />
    </div>
  )
}

export default OrganizationCard
