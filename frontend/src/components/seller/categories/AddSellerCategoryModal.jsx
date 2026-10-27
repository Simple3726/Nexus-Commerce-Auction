import { useState, useEffect, useRef, useMemo } from 'react'
import Icon from '../../common/Icon'
import {
  DEFAULT_GLOBAL_MAPPING_OPTIONS,
  saveSellerCategory,
  updateSellerCategory,
} from '../../../api/seller/categories'
import { getCategories } from '../../../api/catalog'

function getCategoryIcon(name = '') {
  const lower = (name || '').toLowerCase()
  if (lower.includes('watch') || lower.includes('horology') || lower.includes('timepiece')) {
    return 'watch'
  }
  if (lower.includes('audio') || lower.includes('headphone') || lower.includes('sound') || lower.includes('speaker')) {
    return 'headphones'
  }
  if (lower.includes('keyboard') || lower.includes('peripheral') || lower.includes('mouse')) {
    return 'keyboard'
  }
  if (lower.includes('optic') || lower.includes('camera') || lower.includes('lens')) {
    return 'photo_camera'
  }
  if (lower.includes('real estate') || lower.includes('estate') || lower.includes('apartment') || lower.includes('property')) {
    return 'apartment'
  }
  if (lower.includes('job') || lower.includes('career') || lower.includes('recruit') || lower.includes('employ')) {
    return 'work'
  }
  if (lower.includes('edc') || lower.includes('artifact') || lower.includes('tool') || lower.includes('industrial')) {
    return 'build'
  }
  if (lower.includes('art') || lower.includes('collectible') || lower.includes('sculpture')) {
    return 'palette'
  }
  if (lower.includes('electronic') || lower.includes('computer') || lower.includes('tech')) {
    return 'devices'
  }
  return 'category'
}

function AddSellerCategoryModalDialog({
  onClose,
  onSaved,
  categoryToEdit = null,
}) {
  const [globalCategories, setGlobalCategories] = useState(DEFAULT_GLOBAL_MAPPING_OPTIONS)
  const [name, setName] = useState(() => categoryToEdit?.name || '')
  const [slug, setSlug] = useState(() => categoryToEdit?.slug || '')
  const [globalCategoryId, setGlobalCategoryId] = useState(
    () => categoryToEdit?.globalCategoryId || DEFAULT_GLOBAL_MAPPING_OPTIONS[0].id
  )
  const [description, setDescription] = useState(() => categoryToEdit?.description || '')
  const [customTypeInput, setCustomTypeInput] = useState('')
  const [types, setTypes] = useState(
    () =>
      categoryToEdit?.suggestedTypes ||
      DEFAULT_GLOBAL_MAPPING_OPTIONS[0].suggestedTypes.slice(0, 4)
  )
  const [error, setError] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Custom Combobox UI states
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [taxonomySearch, setTaxonomySearch] = useState('')
  const dropdownRef = useRef(null)

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  // Close dropdown on Escape key
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape' && dropdownOpen) {
        setDropdownOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [dropdownOpen])

  // Fetch live global categories from Backend Catalog Service: GET /api/v1/categories?scope=GLOBAL
  useEffect(() => {
    let isCancelled = false
    getCategories({ scope: 'GLOBAL' })
      .then((res) => {
        if (!isCancelled && Array.isArray(res?.data) && res.data.length > 0) {
          const validGlobals = res.data.filter(
            (c) => c.id !== 'all' && c.name !== 'All Categories'
          )
          if (validGlobals.length > 0) {
            setGlobalCategories(validGlobals)
            if (!categoryToEdit) {
              setGlobalCategoryId((prev) =>
                !prev || prev === 'all' || prev === DEFAULT_GLOBAL_MAPPING_OPTIONS[0].id
                  ? validGlobals[0].id
                  : prev
              )
            }
          }
        }
      })
      .catch(() => {})
    return () => {
      isCancelled = true
    }
  }, [categoryToEdit])

  // Deduplicate and enrich global categories with icons and clean display labels
  const normalizedGlobalCategories = useMemo(() => {
    const rawList = Array.isArray(globalCategories) && globalCategories.length > 0
      ? globalCategories
      : DEFAULT_GLOBAL_MAPPING_OPTIONS

    const seenNames = new Set()
    const result = []

    for (const cat of rawList) {
      if (!cat || !cat.id) continue
      const rawName = (cat.name || 'General Category').trim()
      const key = rawName.toLowerCase()

      // Deduplicate identical category names (e.g. repeated 'Electronic')
      if (seenNames.has(key)) continue
      seenNames.add(key)

      const defaultMatch = DEFAULT_GLOBAL_MAPPING_OPTIONS.find(
        (d) => d.id === cat.id || d.name.toLowerCase() === key
      )

      result.push({
        ...cat,
        displayName: rawName,
        level: cat.level || defaultMatch?.level || 1,
        icon: getCategoryIcon(rawName),
        suggestedTypes: (Array.isArray(cat.suggestedTypes) && cat.suggestedTypes.length > 0)
          ? cat.suggestedTypes
          : (defaultMatch?.suggestedTypes || []),
      })
    }

    return result.length > 0
      ? result
      : DEFAULT_GLOBAL_MAPPING_OPTIONS.map((d) => ({
          ...d,
          displayName: d.name,
          icon: getCategoryIcon(d.name),
        }))
  }, [globalCategories])

  const filteredTaxonomies = useMemo(() => {
    if (!taxonomySearch.trim()) return normalizedGlobalCategories
    const q = taxonomySearch.toLowerCase().trim()
    return normalizedGlobalCategories.filter((c) =>
      c.displayName.toLowerCase().includes(q)
    )
  }, [normalizedGlobalCategories, taxonomySearch])

  const selectedGlobalCategory = useMemo(() => {
    return (
      normalizedGlobalCategories.find((c) => c.id === globalCategoryId) ||
      normalizedGlobalCategories[0] ||
      DEFAULT_GLOBAL_MAPPING_OPTIONS[0]
    )
  }, [normalizedGlobalCategories, globalCategoryId])

  // Auto-generate slug when name changes (if not in edit mode)
  const handleNameChange = (val) => {
    setName(val)
    if (!categoryToEdit) {
      const generated = val
        .toLowerCase()
        .trim()
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
      setSlug(generated)
    }
  }

  // When global mapping changes, update default suggested types if empty
  const handleGlobalCategoryChange = (gId) => {
    setGlobalCategoryId(gId)
    const found = normalizedGlobalCategories.find((g) => g.id === gId)
      || DEFAULT_GLOBAL_MAPPING_OPTIONS.find((g) => g.id === gId)
    if (found && (!types || types.length === 0)) {
      setTypes(found.suggestedTypes?.slice(0, 4) || [])
    }
  }

  const selectGlobalCategory = (cat) => {
    handleGlobalCategoryChange(cat.id)
    setDropdownOpen(false)
    setTaxonomySearch('')
  }

  const handleAddType = () => {
    const trimmed = customTypeInput.trim()
    if (!trimmed) return
    if (!types.includes(trimmed)) {
      setTypes([...types, trimmed])
    }
    setCustomTypeInput('')
  }

  const handleRemoveType = (typeToRemove) => {
    setTypes(types.filter((t) => t !== typeToRemove))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Please enter a store category name.')
      return
    }

    try {
      setIsSubmitting(true)
      setError(null)

      let result
      const categoryData = {
        name: name.trim(),
        slug: slug.trim(),
        globalCategoryId,
        globalCategoryName: selectedGlobalCategory.displayName || selectedGlobalCategory.name,
        description: description.trim(),
        suggestedTypes: types,
      }

      if (categoryToEdit) {
        result = await updateSellerCategory(categoryToEdit.id, categoryData)
      } else {
        result = await saveSellerCategory(categoryData)
      }

      if (onSaved) onSaved(result)
      onClose()
    } catch (err) {
      console.error('Failed to save store category:', err)
      setError(err?.message || 'Failed to save store category.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="bg-white rounded-2xl border border-[#E5E2DA] shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E2DA] bg-[#FAF9F5]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#E46E2E] flex items-center justify-center">
              <Icon name="category" className="size-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#222222]">
                {categoryToEdit ? 'Edit Store Category' : 'Add New Category'}
              </h3>
              <p className="text-xs text-[#737373]">
                {categoryToEdit
                  ? 'Update category settings and global mapping'
                  : 'Create a custom category for your seller storefront'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#737373] hover:text-[#222222] hover:bg-[#E5E2DA]/60 transition-colors cursor-pointer"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="p-3 text-xs bg-red-50 border border-red-200 text-red-700 rounded-xl flex items-center gap-2">
              <Icon name="error" className="size-4 text-red-500 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Category Name */}
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1.5">
              Category Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="e.g. Vintage Planar Headphones, Custom Mechanical Keyboards..."
              className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:bg-white focus:ring-1 focus:ring-[#E46E2E] transition-all"
              required
              autoFocus
            />
          </div>

          {/* URL Slug Preview */}
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1.5">
              Slug Identifier
            </label>
            <div className="flex items-center px-3 py-2 bg-[#F2EFE9] border border-[#E5E2DA] rounded-xl text-xs font-mono text-[#555555]">
              <span className="text-[#888888] mr-1">/store/categories/</span>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="category-slug"
                className="bg-transparent text-[#222222] font-semibold focus:outline-none flex-1"
              />
            </div>
          </div>

          {/* Global Catalog Mapping */}
          <div className="relative" ref={dropdownRef}>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#222222] flex items-center gap-1.5">
                <span>Global Taxonomy Mapping</span>
                <span className="text-red-500">*</span>
              </label>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 shadow-2xs">
                <Icon name="check" className="size-3 text-emerald-600" />
                Nexus Catalog Standard
              </span>
            </div>

            {/* Custom Luxury Dropdown Trigger */}
            <button
              type="button"
              onClick={() => setDropdownOpen((prev) => !prev)}
              aria-haspopup="listbox"
              aria-expanded={dropdownOpen}
              className={`w-full px-3.5 py-2.5 rounded-xl text-left flex items-center justify-between gap-3 transition-all cursor-pointer shadow-2xs ${
                dropdownOpen
                  ? 'bg-white border-[#E46E2E] ring-2 ring-[#E46E2E]/15 shadow-sm'
                  : 'bg-[#FAF9F5] hover:bg-white border border-[#E5E2DA] hover:border-[#E46E2E]/60'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-8 h-8 rounded-lg bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E] shrink-0">
                  <Icon
                    name={getCategoryIcon(selectedGlobalCategory.displayName || selectedGlobalCategory.name)}
                    className="size-4"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-xs sm:text-sm text-[#222222] truncate">
                    {selectedGlobalCategory.displayName || selectedGlobalCategory.name}
                  </div>
                  <div className="text-[11px] text-[#737373] flex items-center gap-2 mt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                      <span>Level {selectedGlobalCategory.level || 1} • Nexus Catalog Standard</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 text-[#737373]">
                <Icon
                  name="expand_more"
                  className={`size-4 transition-transform duration-200 ${
                    dropdownOpen ? 'rotate-180 text-[#E46E2E]' : ''
                  }`}
                />
              </div>
            </button>

            {/* Floating Dropdown Popover */}
            {dropdownOpen && (
              <div
                role="listbox"
                className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-[#E5E2DA] rounded-xl shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col"
              >
                {/* Search Bar inside Popover */}
                <div className="p-2.5 border-b border-[#E5E2DA] bg-[#FAF9F5]">
                  <div className="relative flex items-center">
                    <Icon name="search" className="size-4 text-[#888888] absolute left-2.5 pointer-events-none" />
                    <input
                      type="text"
                      value={taxonomySearch}
                      onChange={(e) => setTaxonomySearch(e.target.value)}
                      placeholder="Search global category (e.g., Keyboards, Audio, Watches)..."
                      className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-[#E5E2DA] rounded-lg text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]"
                      autoFocus
                    />
                    {taxonomySearch && (
                      <button
                        type="button"
                        onClick={() => setTaxonomySearch('')}
                        className="absolute right-2 text-[#999999] hover:text-[#444444] cursor-pointer"
                      >
                        <Icon name="close" className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Option Items List */}
                <div className="max-h-56 overflow-y-auto p-1.5 space-y-1">
                  {filteredTaxonomies.length === 0 ? (
                    <div className="py-6 text-center text-xs text-[#888888] space-y-1">
                      <Icon name="search_off" className="size-5 mx-auto text-[#aaaaaa]" />
                      <p>No matching global taxonomy found.</p>
                    </div>
                  ) : (
                    filteredTaxonomies.map((cat) => {
                      const isSelected = cat.id === selectedGlobalCategory.id
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => selectGlobalCategory(cat)}
                          className={`w-full flex items-center justify-between gap-3 p-2 rounded-lg text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-orange-50 border border-orange-200/80 text-[#E46E2E]'
                              : 'hover:bg-[#FAF9F5] border border-transparent text-[#222222]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div
                              className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                                isSelected
                                  ? 'bg-[#E46E2E] text-white'
                                  : 'bg-orange-50 border border-orange-100 text-[#E46E2E]'
                              }`}
                            >
                              <Icon name={cat.icon || getCategoryIcon(cat.displayName)} className="size-3.5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div
                                className={`text-xs truncate ${
                                  isSelected ? 'font-bold text-[#E46E2E]' : 'font-medium text-[#222222]'
                                }`}
                              >
                                {cat.displayName}
                              </div>
                              <div className="text-[10px] text-[#888888] flex items-center gap-1.5 mt-0.5">
                                <span className="px-1.5 py-0.2 rounded bg-stone-100 text-[#666666] font-mono">
                                  Level {cat.level || 1}
                                </span>
                                {cat.suggestedTypes?.length > 0 && (
                                  <span className="truncate max-w-[200px]">
                                    {cat.suggestedTypes.slice(0, 3).join(', ')}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {isSelected && (
                            <Icon name="check" className="size-4 text-[#E46E2E] shrink-0" />
                          )}
                        </button>
                      )
                    })
                  )}
                </div>
              </div>
            )}

            {/* Hidden native select for accessibility and test compatibility */}
            <select
              aria-hidden="true"
              tabIndex={-1}
              value={globalCategoryId}
              onChange={(e) => handleGlobalCategoryChange(e.target.value)}
              className="sr-only"
            >
              {normalizedGlobalCategories.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.displayName || g.name}
                </option>
              ))}
            </select>

            <p className="text-[11px] text-[#737373] mt-1.5 flex items-center gap-1">
              <Icon name="info" className="size-3.5 text-[#888888] shrink-0" />
              <span>Maps your store category to the master Nexus catalog taxonomy for global search and buyer filters.</span>
            </p>
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1.5">
              Description <span className="text-[#888888] font-normal">(Optional)</span>
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief description of the product types included in this category..."
              className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:bg-white focus:ring-1 focus:ring-[#E46E2E] transition-all resize-none"
            />
          </div>

          {/* Suggested Product Classification Types */}
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1.5">
              Suggested Types / Attributes
            </label>
            <div className="flex gap-2 mb-2">
              <input
                type="text"
                value={customTypeInput}
                onChange={(e) => setCustomTypeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddType()
                  }
                }}
                placeholder="Add classification type (e.g., Wireless, Over-Ear)..."
                className="flex-1 px-3 py-1.5 text-xs bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl text-[#222222] placeholder:text-[#999999] focus:outline-none focus:border-[#E46E2E] focus:bg-white"
              />
              <button
                type="button"
                onClick={handleAddType}
                className="px-3 py-1.5 text-xs font-semibold bg-[#F2EFE9] hover:bg-[#E5E2DA] text-[#222222] rounded-xl transition-colors cursor-pointer"
              >
                + Add
              </button>
            </div>

            {/* Tags preview */}
            <div className="flex flex-wrap gap-1.5">
              {types.map((type) => (
                <span
                  key={type}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-orange-50 text-[#E46E2E] border border-orange-200 rounded-lg font-medium"
                >
                  <span>{type}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveType(type)}
                    className="hover:text-red-600 cursor-pointer"
                  >
                    <Icon name="close" className="size-3" />
                  </button>
                </span>
              ))}
              {types.length === 0 && (
                <span className="text-xs text-[#999999] italic">
                  No attributes specified yet.
                </span>
              )}
            </div>
          </div>
        </form>

        {/* Modal Footer */}
        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-[#E5E2DA] bg-[#FAF9F5]">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 text-xs font-semibold text-[#555555] hover:text-[#222222] hover:bg-[#E5E2DA]/50 rounded-xl transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="px-5 py-2 text-xs font-semibold bg-[#E46E2E] hover:bg-[#d05c1e] text-white rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Icon name="progress_activity" className="size-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Icon name="check" className="size-4" />
                <span>{categoryToEdit ? 'Save Changes' : 'Create Category'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

export function AddSellerCategoryModal({
  isOpen,
  onClose,
  onSaved,
  categoryToEdit = null,
}) {
  if (!isOpen) return null

  return (
    <AddSellerCategoryModalDialog
      key={categoryToEdit ? categoryToEdit.id : 'create-category'}
      onClose={onClose}
      onSaved={onSaved}
      categoryToEdit={categoryToEdit}
    />
  )
}

export default AddSellerCategoryModal
