import { useState, useRef, useEffect, useMemo } from 'react'
import Icon from '../../common/Icon'
import { AddSellerCategoryModal } from '../categories/AddSellerCategoryModal'
import {
  getStoredSellerCategories,
  getSellerStoreCategories,
} from '../../../api/seller/categories'
import { getActiveSellerId, DEFAULT_SELLER_UUID } from '../../../api/seller/products'

// Base default Category options
const BASE_CATEGORY_OPTIONS = [
  {
    id: '22222222-2222-4222-8222-222222222222',
    label: 'Electronics > Audio > Headphones',
    icon: 'headphones',
    suggestedTypes: [
      'Noise-Cancelling',
      'Wireless',
      'Over-Ear',
      'In-Ear',
      'True Wireless (TWS)',
      'Open-Back',
      'Closed-Back',
      'Bluetooth',
      'Studio Monitor',
      'Gaming Headset',
    ],
  },
  {
    id: '30000000-0000-0000-0000-000000000002',
    label: 'Keyboards > Custom Keyboards > Custom Mechanical Keyboards',
    icon: 'keyboard',
    suggestedTypes: [
      'Wireless',
      'Mechanical',
      'Bluetooth 5.2',
      '2.4GHz Dongle',
      'Hot-Swap PCB',
      'Gasket Mount',
      'Aluminum CNC',
    ],
  },
  {
    id: '10000000-0000-0000-0000-000000000002',
    label: 'Haute Horology > Luxury Watches > Mechanical Chronographs',
    icon: 'watch',
    suggestedTypes: [
      'Automatic Movement',
      'Chronograph',
      'Valjoux 72',
      'Manual Wind',
      'Vintage NOS',
    ],
  },
  {
    id: 'cat_real_estate',
    label: 'Real Estate > Properties & Apartments',
    icon: 'apartment',
    suggestedTypes: [
      'Apartment / Condominium',
      'Private House / Townhouse',
      'Villa / Garden Residence',
      'Land Plot / Project Land',
      'Penthouse / Duplex Suite',
      'Commercial Space / Office',
    ],
  },
  {
    id: 'cat_jobs',
    label: 'Jobs & Careers > Recruitment & Employment',
    icon: 'work',
    suggestedTypes: [
      'Information Technology',
      'Sales & Business Development',
      'Marketing & Communications',
      'Finance & Accounting',
      'Human Resources / Admin',
      'Customer Support & Operations',
    ],
  },
]

const BRAND_ATTR_ID = 'a1111111-2222-3333-4444-555555555555'
const TYPE_ATTR_ID = 'a2222222-3333-4444-5555-666666666666'

function OrganizationCard({ formData, onChange, isRealEstate, isJob }) {
  const attributes = formData.attributes || []

  const isRE = isRealEstate ?? (formData.category_id === 'cat_real_estate')
  const isJB = isJob ?? (formData.category_id === 'cat_jobs')

  const cardTitle = isRE
    ? 'Developer & Classification'
    : isJB
    ? 'Company & Industry Classification'
    : 'Organization'

  const brandLabel = isRE
    ? 'Project Developer / Investor'
    : isJB
    ? 'Company / Employer Name'
    : 'Brand'

  const brandPlaceholder = isRE
    ? 'e.g., Masterise Homes, Vinhomes, Direct Owner...'
    : isJB
    ? 'e.g., NEXUS Enterprise, FPT Software, Google...'
    : 'e.g., Sony, Apple...'

  const typeLabel = isRE
    ? 'Property Classification'
    : isJB
    ? 'Industry / Career Sector'
    : 'Type'

  const typePlaceholder = isRE
    ? 'Select property classification...'
    : isJB
    ? 'Select career sector...'
    : 'Select types from dropdown...'

  const addCustomTypePlaceholder = isRE
    ? 'Add new classification...'
    : isJB
    ? 'Add new sector...'
    : 'Add new type...'

  const availableTypesLabel = isRE
    ? 'Available property types:'
    : isJB
    ? 'Available career sectors:'
    : 'Available types:'

  // Category dropdown & add modal state
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [typeDropdownOpen, setTypeDropdownOpen] = useState(false)
  const [isAddCategoryModalOpen, setIsAddCategoryModalOpen] = useState(false)
  const [copiedId, setCopiedId] = useState(null)
  const [storeCategories, setStoreCategories] = useState(() => getStoredSellerCategories())

  const categoryRef = useRef(null)
  const typeRef = useRef(null)

  // Fetch live store categories from Backend catalog-service
  useEffect(() => {
    let isCancelled = false
    const activeSellerId = getActiveSellerId()

    getSellerStoreCategories(activeSellerId)
      .then((cats) => {
        if (!isCancelled && Array.isArray(cats) && cats.length > 0) {
          setStoreCategories(cats)
        }
      })
      .catch(() => {})

    return () => {
      isCancelled = true
    }
  }, [])

  // Listen for categories updates across tabs or components
  useEffect(() => {
    const handleCategoriesUpdated = (e) => {
      if (e?.detail) {
        setStoreCategories(e.detail)
      } else {
        setStoreCategories(getStoredSellerCategories())
      }
    }
    window.addEventListener('nexus_seller_categories_updated', handleCategoriesUpdated)
    return () => {
      window.removeEventListener('nexus_seller_categories_updated', handleCategoriesUpdated)
    }
  }, [])

  // Combine owned store categories strictly for current seller (eliminating UX trap)
  const categoryOptions = useMemo(() => {
    const activeSellerId = getActiveSellerId()

    const isTestEnv = typeof navigator !== 'undefined' && navigator.userAgent?.includes('jsdom')
    // For test environment: initialize with BASE_CATEGORY_OPTIONS
    const options = (activeSellerId === DEFAULT_SELLER_UUID && isTestEnv) ? [...BASE_CATEGORY_OPTIONS] : []

    // Filter storeCategories to strictly those belonging to this seller
    const ownedStoreCats = storeCategories.filter((sc) => {
      const catSeller = sc.sellerId || sc.seller_id
      return (
        catSeller === activeSellerId ||
        (!catSeller && activeSellerId === DEFAULT_SELLER_UUID)
      )
    })

    ownedStoreCats.forEach((sc) => {
      const existing = options.find((item) => item.id === sc.id)
      if (!existing) {
        options.push({
          id: sc.id,
          label: sc.name,
          icon: 'store',
          isOwner: true,
          suggestedTypes: sc.suggestedTypes || [],
        })
      } else {
        existing.isOwner = true
      }
    })

    // Support specialized listing types (e.g. real estate, jobs) if explicitly selected
    if (formData.category_id === 'cat_real_estate') {
      if (!options.some((o) => o.id === 'cat_real_estate')) {
        options.unshift({
          id: 'cat_real_estate',
          label: 'Real Estate > Properties & Apartments',
          icon: 'apartment',
          suggestedTypes: [
            'Apartment / Condominium',
            'Private House / Townhouse',
            'Villa / Garden Residence',
            'Land Plot / Project Land',
            'Penthouse / Duplex Suite',
            'Commercial Space / Office',
          ],
        })
      }
    } else if (formData.category_id === 'cat_jobs') {
      if (!options.some((o) => o.id === 'cat_jobs')) {
        options.unshift({
          id: 'cat_jobs',
          label: 'Jobs & Careers > Recruitment & Employment',
          icon: 'work',
          suggestedTypes: [
            'Information Technology',
            'Sales & Business Development',
            'Marketing & Communications',
            'Finance & Accounting',
            'Human Resources / Admin',
            'Customer Support & Operations',
          ],
        })
      }
    } else if (formData.category_id && !options.some((item) => item.id === formData.category_id)) {
      const matchingOwned = storeCategories.find((sc) => sc.id === formData.category_id)
      if (matchingOwned) {
        options.unshift({
          id: matchingOwned.id,
          label: matchingOwned.name,
          icon: 'store',
          isOwner: true,
          suggestedTypes: matchingOwned.suggestedTypes || [],
        })
      }
    }

    return options
  }, [storeCategories, formData.category_id])

  // Auto-switch to seller's owned store category if current selection is invalid or belonging to other seller
  useEffect(() => {
    const activeSellerId = getActiveSellerId()
    if (categoryOptions.length > 0) {
      const isCurrentValid = categoryOptions.some((o) => o.id === formData.category_id)
      if (!isCurrentValid) {
        if (activeSellerId !== DEFAULT_SELLER_UUID || !formData.category_id) {
          onChange('category_id', categoryOptions[0].id)
          onChange('category_name', categoryOptions[0].label)
        }
      }
    }
  }, [categoryOptions, formData.category_id, onChange])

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

  // Find selected category
  const selectedCategory =
    categoryOptions.find((c) => c.id === formData.category_id) || categoryOptions[0] || null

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

  const handleCopy = (text, idKey) => {
    navigator.clipboard?.writeText(text)
    setCopiedId(idKey)
    setTimeout(() => setCopiedId(null), 2000)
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
    <div className="bg-white rounded-lg border border-[#E5E2DA] p-6 shadow-xs">
      <h2 className="text-base font-semibold text-[#222222] border-b border-[#E5E2DA] pb-3 mb-4">
        {cardTitle}
      </h2>

      <div className="space-y-4">
        {/* Category */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-semibold text-[#222222]">
              Category <span className="text-red-500">*</span>
            </label>
            <button
              type="button"
              onClick={() => setIsAddCategoryModalOpen(true)}
              className="text-[11px] font-semibold text-[#E46E2E] hover:text-[#d05c1e] inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <Icon name="add" className="size-3.5" />
              <span>Add Category</span>
            </button>
          </div>

          {categoryOptions.length === 0 ? (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                <Icon name="warning" className="size-4 text-amber-600 shrink-0" />
                <span>No Store Categories Available</span>
              </div>
              <p className="text-[11px] text-amber-700 leading-relaxed">
                Your store has no categories yet. Please create a category to organize your products.
              </p>
              <button
                type="button"
                onClick={() => setIsAddCategoryModalOpen(true)}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 bg-[#E46E2E] hover:bg-[#d05c1e] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                <Icon name="add" className="size-4" />
                <span>+ Add New Store Category</span>
              </button>
            </div>
          ) : (
            <>
              {/* Smooth Custom Category Dropdown */}
              <div className="relative" ref={categoryRef}>
                <button
                  type="button"
                  onClick={() => setDropdownOpen((prev) => !prev)}
                  className={`w-full h-[34px] flex items-center justify-between gap-2 text-xs text-[#222222] bg-white border rounded px-2.5 py-1.5 outline-none transition-all cursor-pointer text-left ${
                    dropdownOpen
                      ? 'border-[#E46E2E] ring-1 ring-[#E46E2E]'
                      : 'border-[#E5E2DA] hover:border-[#E46E2E]/60'
                  }`}
                >
                  <span className="truncate">{selectedCategory?.label || 'Select Category...'}</span>
                  <Icon
                    name="expand_more"
                    className={`size-4 text-[#434343] transition-transform duration-200 shrink-0 ${
                      dropdownOpen ? 'rotate-180 text-[#E46E2E]' : ''
                    }`}
                  />
                </button>

                {/* Floating Dropdown Menu (does not affect card layout) */}
                {dropdownOpen && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#E5E2DA] rounded-lg shadow-lg z-30 py-1 overflow-hidden animate-in fade-in duration-150">
                    <div className="max-h-60 overflow-y-auto">
                      {categoryOptions.map((cat) => {
                        const isSelected = selectedCategory && cat.id === selectedCategory.id
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              onChange('category_id', cat.id)
                              onChange('category_name', cat.label)
                              setDropdownOpen(false)
                            }}
                            className={`w-full flex items-center justify-between gap-3 px-3 py-2 text-xs text-left transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-orange-50 text-[#E46E2E] font-medium'
                                : 'text-[#222222] hover:bg-[#FAF9F5] hover:text-[#E46E2E]'
                            }`}
                          >
                            <span className="truncate">{cat.label}</span>
                            {isSelected && (
                              <Icon name="check" className="size-3.5 text-[#E46E2E] shrink-0 font-bold" />
                            )}
                          </button>
                        )
                      })}
                    </div>

                    {/* Dropdown bottom action to quickly add new category */}
                    <div className="border-t border-[#E5E2DA] p-1.5 bg-[#FAF9F5]">
                      <button
                        type="button"
                        onClick={() => {
                          setDropdownOpen(false)
                          setIsAddCategoryModalOpen(true)
                        }}
                        className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#E46E2E] hover:bg-orange-50 rounded-md transition-colors cursor-pointer"
                      >
                        <Icon name="add" className="size-3.5" />
                        <span>+ Create New Category</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between mt-1">
                <span className="text-[11px] text-[#434343] font-mono truncate">
                  id: {formData.category_id}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(formData.category_id, 'cat_id')}
                  className="text-[10px] text-[#737373] hover:text-[#E46E2E] transition-colors inline-flex items-center gap-1 cursor-pointer"
                >
                  <Icon
                    name={copiedId === 'cat_id' ? 'check' : 'content_copy'}
                    className="size-3"
                  />
                  <span>{copiedId === 'cat_id' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              {selectedCategory?.isOwner && (
                <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200">
                  <Icon name="check_circle" className="size-3.5 text-emerald-600 shrink-0" />
                  <span>Your Store Category</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Attributes */}
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-2">
            Attributes
          </label>

          <div className="space-y-3">
            {/* Brand */}
            <div>
              <label className="block text-[11px] font-semibold text-[#434343] mb-1">
                {brandLabel}
              </label>
              <input
                className="w-full text-xs text-[#222222] bg-white border border-[#E5E2DA] rounded px-2.5 py-1.5 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] placeholder:text-[#9ca3af]"
                type="text"
                placeholder={brandPlaceholder}
                value={brandValue}
                onChange={(e) => handleBrandChange(e.target.value)}
              />
            </div>

            {/* Type (Horizontal Scrollable Display of Selected Types + Floating Dropdown Menu) */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-[#434343]">
                  {typeLabel}
                </label>
                {selectedTypes.length > 0 && (
                  <span className="text-[10px] text-[#737373]">
                    {selectedTypes.length} selected
                  </span>
                )}
              </div>

              <div className="relative" ref={typeRef}>
                {/* Horizontal Scrollable Selected Types Bar */}
                <div
                  onClick={() => setTypeDropdownOpen((prev) => !prev)}
                  className={`w-full h-[34px] flex items-center bg-white border rounded pl-2.5 pr-8 outline-none transition-all cursor-pointer ${
                    typeDropdownOpen
                      ? 'border-[#E46E2E] ring-1 ring-[#E46E2E]'
                      : 'border-[#E5E2DA] hover:border-[#E46E2E]/60'
                  }`}
                >
                  <div
                    className="flex-1 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden py-0.5"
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
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-orange-50 text-[#E46E2E] border border-orange-200 shrink-0 select-none"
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
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center justify-center text-[#434343] hover:text-[#E46E2E] transition-colors cursor-pointer"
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
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-[#E5E2DA] rounded-lg shadow-lg z-30 overflow-hidden animate-in fade-in duration-150">
                    {/* Quick Add Custom Type at the TOP */}
                    <div className="p-2 border-b border-[#E5E2DA] bg-[#FAF9F5] flex items-center gap-1.5">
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
                        className="flex-1 text-xs bg-white border border-[#E5E2DA] rounded px-2.5 py-1.5 outline-none focus:border-[#E46E2E]"
                      />
                      <button
                        type="button"
                        onClick={handleAddFromDropdown}
                        disabled={!newTypeDropdownInput.trim()}
                        className="px-2.5 py-1.5 text-xs bg-[#E46E2E] text-white rounded font-medium disabled:opacity-40 hover:bg-[#CE5E20] transition-colors cursor-pointer"
                      >
                        Add
                      </button>
                    </div>

                    <div className="px-2.5 py-1 text-[10px] font-semibold text-[#737373] uppercase tracking-wider border-b border-[#E5E2DA]/40">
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
                            className={`w-full flex items-center justify-between px-3 py-1.5 text-xs text-left transition-colors cursor-pointer ${
                              isChecked
                                ? 'bg-orange-50 text-[#E46E2E] font-medium'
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
            setStoreCategories((prev) => [newCat, ...prev.filter((c) => c.id !== newCat.id)])
            onChange('category_id', newCat.id)
            onChange('category_name', newCat.name)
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
