import { useState, useEffect } from 'react'
import Icon from '../../common/Icon'
import {
  DEFAULT_GLOBAL_MAPPING_OPTIONS,
  saveSellerCategory,
  updateSellerCategory,
} from '../../../api/seller/categories'
import { getCategories } from '../../../api/catalog'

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
    const found = DEFAULT_GLOBAL_MAPPING_OPTIONS.find((g) => g.id === gId)
    if (found && (!types || types.length === 0)) {
      setTypes(found.suggestedTypes.slice(0, 4))
    }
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
      if (categoryToEdit) {
        result = await updateSellerCategory(categoryToEdit.id, {
          name: name.trim(),
          slug: slug.trim(),
          globalCategoryId,
          description: description.trim(),
          suggestedTypes: types,
        })
      } else {
        result = await saveSellerCategory({
          name: name.trim(),
          slug: slug.trim(),
          globalCategoryId,
          description: description.trim(),
          suggestedTypes: types,
        })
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
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#222222]">
                Global Taxonomy Mapping <span className="text-red-500">*</span>
              </label>
              <span className="text-[11px] font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                Nexus Catalog Standard
              </span>
            </div>
            <select
              value={globalCategoryId}
              onChange={(e) => handleGlobalCategoryChange(e.target.value)}
              className="w-full px-3.5 py-2 text-xs sm:text-sm bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl text-[#222222] focus:outline-none focus:border-[#E46E2E] focus:bg-white focus:ring-1 focus:ring-[#E46E2E] cursor-pointer"
            >
              {globalCategories.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} {g.level ? `(Level ${g.level})` : ''}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[#737373] mt-1">
              Maps your store category to the master Nexus catalog taxonomy for global search and buyer filters.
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
