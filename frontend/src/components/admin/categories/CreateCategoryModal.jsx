import { useState, Fragment } from 'react'
import { toSlug } from '../../../api/adminCategories'

const COMMON_ICONS = [
  'category',
  'devices',
  'headphones',
  'laptop_mac',
  'diamond',
  'photo_camera',
  'watch',
  'sell',
  'folder',
  'inventory_2',
  'auto_awesome',
  'palette',
  'menu_book',
  'sports_esports',
]

function CategoryForm({
  categoryToEdit,
  parentCategory,
  allCategories,
  onSaveCategory,
  onClose,
}) {
  const [name, setName] = useState(categoryToEdit?.name || '')
  const [slug, setSlug] = useState(categoryToEdit?.slug || '')
  const [isSlugManual, setIsSlugManual] = useState(Boolean(categoryToEdit))
  const [parentId, setParentId] = useState(
    categoryToEdit ? categoryToEdit.parentId || '' : parentCategory ? parentCategory.id : ''
  )
  const [icon, setIcon] = useState(
    categoryToEdit ? categoryToEdit.icon || 'category' : parentCategory ? 'label' : 'category'
  )
  const [order, setOrder] = useState(
    categoryToEdit?.order ? categoryToEdit.order.replace('#', '') : '1'
  )

  // Recursive category finder helper
  const findCategoryInTree = (items, targetId) => {
    if (!targetId || !Array.isArray(items)) return null
    for (const it of items) {
      if (String(it.id) === String(targetId)) return it
      if (it.children && it.children.length > 0) {
        const found = findCategoryInTree(it.children, targetId)
        if (found) return found
      }
    }
    return null
  }

  const generateSlug = (val, chosenParentId) => {
    const cleanKebab = toSlug(val)
    if (!cleanKebab) return ''

    let basePrefix = ''
    if (chosenParentId) {
      const pCat = findCategoryInTree(allCategories, chosenParentId)
      if (pCat && pCat.slug) {
        basePrefix = pCat.slug.replace(/\/+$/, '')
      }
    }
    return basePrefix ? `${basePrefix}/${cleanKebab}` : `/${cleanKebab}`
  }

  // Auto-generate slug from name if not manually modified
  const handleNameChange = (val) => {
    setName(val)
    if (!isSlugManual) {
      setSlug(generateSlug(val, parentId))
    }
  }

  // Calculate level based on chosen parent
  let calculatedLevel = 1
  if (parentId) {
    const parentNode = findCategoryInTree(allCategories, parentId)
    const pLevel = parentNode?.level ? Number(parentNode.level) : 1
    calculatedLevel = Math.min(pLevel + 1, 3)
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!name.trim()) return

    const finalSlug = slug.trim().startsWith('/') ? slug.trim() : `/${slug.trim()}`

    const newCat = {
      id: categoryToEdit ? categoryToEdit.id : `cat-${Date.now()}`,
      name: name.trim(),
      slug: finalSlug,
      level: calculatedLevel,
      levelLabel: `Level ${calculatedLevel}`,
      type: calculatedLevel === 1 ? 'Parent' : calculatedLevel === 2 ? 'Section' : 'Terminal',
      icon: icon || 'category',
      skus: categoryToEdit ? categoryToEdit.skus : 0,
      skusFormatted: categoryToEdit ? categoryToEdit.skusFormatted : '0',
      skusSubtext: categoryToEdit && categoryToEdit.skus > 0 ? 'products' : 'empty',
      locked: categoryToEdit ? categoryToEdit.locked : false,
      ruleText:
        categoryToEdit && categoryToEdit.skus > 0
          ? `Locked (${categoryToEdit.skusFormatted} SKUs)`
          : 'Empty • Deletable',
      order: calculatedLevel === 1 ? `#${order}` : order,
      parentId: parentId || null,
      children: categoryToEdit ? categoryToEdit.children || [] : [],
    }

    onSaveCategory(newCat, Boolean(categoryToEdit))
    onClose()
  }

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
      {/* Category Name */}
      <div>
        <label className="block text-xs font-semibold text-[#222222] mb-1">
          Category Name *
        </label>
        <input
          type="text"
          required
          placeholder="e.g. Mechanical Keyboards & Peripherals"
          value={name}
          onChange={(e) => handleNameChange(e.target.value)}
          className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
        />
      </div>

      {/* Canonical Slug Path */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs font-semibold text-[#222222]">
            Canonical Slug Path *
          </label>
          <button
            type="button"
            onClick={() => {
              setIsSlugManual(false)
              setSlug(generateSlug(name, parentId))
            }}
            className="text-[11px] text-[#E46E2E] hover:underline cursor-pointer"
          >
            Auto-generate
          </button>
        </div>
        <input
          type="text"
          required
          placeholder="/electronics/computing/keyboards"
          value={slug}
          onChange={(e) => {
            setSlug(e.target.value)
            setIsSlugManual(true)
          }}
          className="w-full font-mono px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
        />
      </div>

      {/* Hierarchy Placement & Level Indicator */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Parent Category
          </label>
          <select
            value={parentId}
            disabled={Boolean(categoryToEdit)}
            onChange={(e) => {
              const newPId = e.target.value
              setParentId(newPId)
              setSlug(generateSlug(name, newPId))
            }}
            className={`w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222] ${
              categoryToEdit ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
            }`}
            title={categoryToEdit ? 'Category parent cannot be moved after creation' : ''}
          >
            <option value="">None (Root Category - Level 1)</option>
            {allCategories.map((root) => {
              const isRootDisabled = Boolean(
                categoryToEdit && String(categoryToEdit.id) === String(root.id)
              )
              return (
                <Fragment key={root.id}>
                  <option value={root.id} disabled={isRootDisabled} className="font-semibold text-[#222222]">
                    [Level 1] {root.name}
                  </option>
                  {root.children &&
                    root.children.map((sub) => {
                      const isSubDisabled = Boolean(
                        categoryToEdit &&
                          (String(categoryToEdit.id) === String(sub.id) ||
                            String(categoryToEdit.id) === String(root.id))
                      )
                      return (
                        <option key={sub.id} value={sub.id} disabled={isSubDisabled} className="text-[#555555]">
                          &nbsp;&nbsp;&nbsp;&nbsp;└─ [Level 2] {sub.name}
                        </option>
                      )
                    })}
                </Fragment>
              )
            })}
          </select>
          {categoryToEdit && (
            <p className="mt-1 text-[11px] text-[#434343]">
              Category hierarchy cannot be changed after creation (Phase 1 Governance).
            </p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Hierarchy Depth Cap
          </label>
          <div className="px-3.5 py-2 bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg text-xs font-semibold flex items-center justify-between text-[#222222]">
            <span>Depth: Level {calculatedLevel}</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                calculatedLevel === 1
                  ? 'bg-surface-container text-[#434343]'
                  : calculatedLevel === 2
                  ? 'bg-blue-50 text-blue-700'
                  : 'bg-[#E46E2E]/10 text-[#E46E2E]'
              }`}
            >
              {calculatedLevel === 1
                ? 'Root'
                : calculatedLevel === 2
                ? 'Section'
                : 'Terminal Leaf'}
            </span>
          </div>
        </div>
      </div>

      {/* Icon Selector */}
      <div>
        <label className="block text-xs font-semibold text-[#222222] mb-1">
          Category Icon
        </label>
        <div className="flex items-center gap-2 mb-2">
          <div className="w-8 h-8 rounded-lg bg-surface-container flex items-center justify-center text-[#222222] shrink-0 border border-[#E5E5E0]">
            <span className="material-symbols-outlined text-[18px]">{icon}</span>
          </div>
          <input
            type="text"
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
            placeholder="icon name (e.g. devices, headphones)"
            className="flex-1 px-3 py-1.5 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
          />
        </div>
        {/* Quick Picker Chips */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {COMMON_ICONS.map((ic) => (
            <button
              key={ic}
              type="button"
              onClick={() => setIcon(ic)}
              className={`p-1.5 rounded-md border text-xs flex items-center justify-center transition-all cursor-pointer ${
                icon === ic
                  ? 'bg-[#E46E2E] text-white border-[#E46E2E]'
                  : 'bg-[#FAF9F5] border-[#E5E5E0] text-[#434343] hover:text-[#222222] hover:bg-white'
              }`}
              title={ic}
            >
              <span className="material-symbols-outlined text-[16px]">{ic}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Display Order */}
      <div>
        <label className="block text-xs font-semibold text-[#222222] mb-1">
          Sort Order Key
        </label>
        <input
          type="text"
          value={order}
          onChange={(e) => setOrder(e.target.value)}
          placeholder="e.g. 1 or 1.1 or 1.1.1"
          className="w-full px-3.5 py-2 text-xs font-mono bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
        />
      </div>

      {/* Governance Notice */}
      <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl text-xs text-amber-800 flex items-start gap-2">
        <span className="material-symbols-outlined text-[18px] text-amber-700 shrink-0 mt-0.5">
          shield
        </span>
        <span className="leading-relaxed">
          Governance Policy: Categories with active SKUs automatically enforce{' '}
          <code className="font-mono font-semibold">allow_delete: false</code> to guarantee
          transactional ledger consistency.
        </span>
      </div>

      {/* Footer Actions */}
      <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E5E5E0]">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-lg text-xs font-medium text-[#434343] hover:text-[#222222] transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#E46E2E] hover:bg-[#d05c1e] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">
            {categoryToEdit ? 'save' : 'add'}
          </span>
          <span>{categoryToEdit ? 'Save Changes' : 'Create Category'}</span>
        </button>
      </div>
    </form>
  )
}

export default function CreateCategoryModal({
  isOpen,
  onClose,
  onSaveCategory,
  categoryToEdit = null,
  parentCategory = null,
  allCategories = [],
}) {
  if (!isOpen) return null

  const formKey = categoryToEdit
    ? `edit-${categoryToEdit.id}`
    : parentCategory
    ? `sub-${parentCategory.id}`
    : 'new'

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5] shrink-0">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E]">
              {categoryToEdit ? 'edit_square' : 'create_new_folder'}
            </span>
            <h2 className="text-base font-bold text-[#222222]">
              {categoryToEdit
                ? 'Edit Category Taxonomy'
                : parentCategory
                ? `Add Subcategory under ${parentCategory.name}`
                : 'Create New Category'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <CategoryForm
          key={formKey}
          categoryToEdit={categoryToEdit}
          parentCategory={parentCategory}
          allCategories={allCategories}
          onSaveCategory={onSaveCategory}
          onClose={onClose}
        />
      </div>
    </div>
  )
}
