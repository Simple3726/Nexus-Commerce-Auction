import { useState, useEffect, useMemo } from 'react'
import { toSlug } from '../../../api/adminCategories'
import { Badge, Button, Input, Label, Select } from '../../ui'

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

  const parentOptions = useMemo(() => {
    const options = [{ value: '', label: 'Không có (Danh mục gốc - Cấp 1)' }]
    if (!Array.isArray(allCategories)) return options

    allCategories.forEach((root) => {
      const isRootDisabled = Boolean(
        categoryToEdit && String(categoryToEdit.id) === String(root.id)
      )
      options.push({
        value: String(root.id),
        label: `[Cấp 1] ${root.name}`,
        disabled: isRootDisabled,
      })

      if (Array.isArray(root.children)) {
        root.children.forEach((sub) => {
          const isSubDisabled = Boolean(
            categoryToEdit &&
              (String(categoryToEdit.id) === String(sub.id) ||
                String(categoryToEdit.id) === String(root.id))
          )
          options.push({
            value: String(sub.id),
            label: `└─ [Cấp 2] ${sub.name}`,
            description: root.name,
            disabled: isSubDisabled,
          })
        })
      }
    })

    return options
  }, [allCategories, categoryToEdit])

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
        <Label htmlFor="category-name-input" className="text-xs font-semibold text-[#222222] mb-1">
          Tên danh mục *
        </Label>
        <Input
          id="category-name-input"
          type="text"
          required
          placeholder="VD: Bàn phím cơ & Phụ kiện"
          value={name}
          onChange={(e) => handleNameChange(e.target.value)}
          className="h-9 px-3.5 text-xs bg-[#FAF9F5] border-[#E5E5E0] text-[#222222]"
        />
      </div>

      {/* Canonical Slug Path */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <Label htmlFor="category-slug-input" className="text-xs font-semibold text-[#222222]">
            Đường dẫn tĩnh (Slug) *
          </Label>
          <Button
            type="button"
            variant="link"
            size="xs"
            onClick={() => {
              setIsSlugManual(false)
              setSlug(generateSlug(name, parentId))
            }}
            className="text-[11px] text-[#E46E2E]"
          >
            Tự động tạo
          </Button>
        </div>
        <Input
          id="category-slug-input"
          type="text"
          required
          placeholder="/electronics/computing/keyboards"
          value={slug}
          onChange={(e) => {
            setSlug(e.target.value)
            setIsSlugManual(true)
          }}
          className="h-9 font-mono px-3.5 text-xs bg-[#FAF9F5] border-[#E5E5E0] text-[#222222]"
        />
      </div>

      {/* Hierarchy Placement & Level Indicator */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <Label htmlFor="category-parent-select" className="text-xs font-semibold text-[#222222] mb-1">
            Danh mục cha
          </Label>
          <Select
            id="category-parent-select"
            ariaLabel="Danh mục cha"
            value={parentId}
            disabled={Boolean(categoryToEdit)}
            placeholder="Chọn danh mục cha..."
            options={parentOptions}
            searchable={parentOptions.length >= 10}
            size="sm"
            onValueChange={(newPId) => {
              setParentId(newPId)
              setSlug(generateSlug(name, newPId))
            }}
            triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
          />
          {categoryToEdit && (
            <p className="mt-1 text-[11px] text-[#434343]">
              Không thể thay đổi cấu trúc phân cấp sau khi đã tạo danh mục.
            </p>
          )}
        </div>

        <div>
          <span className="block text-xs font-semibold text-[#222222] mb-1">
            Giới hạn độ sâu phân cấp
          </span>
          <div className="h-9 px-3.5 bg-[#FAF9F5] border border-[#E5E5E0] rounded-xl text-xs font-semibold flex items-center justify-between text-[#222222]">
            <span className="tabular-nums">Độ sâu: Cấp {calculatedLevel}</span>
            <Badge
              variant={calculatedLevel === 3 ? 'brand' : calculatedLevel === 2 ? 'info' : 'secondary'}
              className="text-[10px] px-2 py-0.5 uppercase"
            >
              {calculatedLevel === 1
                ? 'Danh mục gốc'
                : calculatedLevel === 2
                ? 'Nhóm danh mục'
                : 'Nhánh chi tiết'}
            </Badge>
          </div>
        </div>
      </div>

      {/* Icon Selector */}
      <div>
        <Label htmlFor="category-icon-input" className="text-xs font-semibold text-[#222222] mb-1">
          Biểu tượng danh mục
        </Label>
        <div className="flex items-center gap-2 mb-2">
          <div
            className="w-9 h-9 rounded-xl bg-surface-container flex items-center justify-center text-[#222222] shrink-0 border border-[#E5E5E0]"
            aria-hidden="true"
          >
            <span className="material-symbols-outlined text-[18px]">{icon}</span>
          </div>
          <Input
            id="category-icon-input"
            type="text"
            value={icon}
            onChange={(e) => setIcon(e.target.value)}
            placeholder="Tên biểu tượng (VD: devices, headphones)"
            className="h-9 flex-1 px-3 text-xs bg-[#FAF9F5] border-[#E5E5E0] text-[#222222]"
          />
        </div>
        {/* Quick Picker Chips */}
        <div className="flex flex-wrap gap-1.5 pt-1" role="group" aria-label="Chọn nhanh biểu tượng">
          {COMMON_ICONS.map((ic) => (
            <Button
              key={ic}
              type="button"
              variant={icon === ic ? 'brand' : 'outline'}
              size="icon-xs"
              onClick={() => setIcon(ic)}
              aria-label={`Chọn biểu tượng ${ic}`}
              aria-pressed={icon === ic}
              title={ic}
              className={
                icon === ic
                  ? 'bg-[#E46E2E] text-white border-[#E46E2E]'
                  : 'bg-[#FAF9F5] border-[#E5E5E0] text-[#434343] hover:text-[#222222] hover:bg-white'
              }
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {ic}
              </span>
            </Button>
          ))}
        </div>
      </div>

      {/* Display Order */}
      <div>
        <Label htmlFor="category-order-input" className="text-xs font-semibold text-[#222222] mb-1">
          Thứ tự hiển thị
        </Label>
        <Input
          id="category-order-input"
          type="text"
          value={order}
          onChange={(e) => setOrder(e.target.value)}
          placeholder="VD: 1 hoặc 1.1 hoặc 1.1.1"
          className="h-9 px-3.5 text-xs font-mono tabular-nums bg-[#FAF9F5] border-[#E5E5E0] text-[#222222]"
        />
      </div>

      {/* Governance Notice */}
      <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl text-xs text-amber-900 flex items-start gap-2">
        <span className="material-symbols-outlined text-[18px] text-amber-700 shrink-0 mt-0.5" aria-hidden="true">
          shield
        </span>
        <span className="leading-relaxed">
          Chính sách quản trị: Các danh mục đang chứa sản phẩm hoặc danh mục con sẽ được tự động bảo vệ để tránh xóa nhầm, đảm bảo an toàn dữ liệu giao dịch.
        </span>
      </div>

      {/* Footer Actions */}
      <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#E5E5E0]">
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Hủy
        </Button>
        <Button type="submit" variant="brand" size="sm" className="px-5">
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            {categoryToEdit ? 'save' : 'add'}
          </span>
          <span>{categoryToEdit ? 'Lưu thay đổi' : 'Tạo danh mục'}</span>
        </Button>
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
  useEffect(() => {
    if (!isOpen) return undefined
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const formKey = categoryToEdit
    ? `edit-${categoryToEdit.id}`
    : parentCategory
    ? `sub-${parentCategory.id}`
    : 'new'

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 font-nimbus"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
      aria-modal="true"
      aria-labelledby="create-category-modal-title"
      role="dialog"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5] shrink-0">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E]" aria-hidden="true">
              {categoryToEdit ? 'edit_square' : 'create_new_folder'}
            </span>
            <h2
              id="create-category-modal-title"
              style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
              className="text-base font-bold text-[#222222]"
            >
              {categoryToEdit
                ? 'Chỉnh Sửa Danh Mục'
                : parentCategory
                ? `Thêm Danh Mục Con trong ${parentCategory.name}`
                : 'Tạo Danh Mục Mới'}
            </h2>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="w-8 h-8 text-[#525252] hover:text-[#222222] hover:bg-gray-100 rounded-lg"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </Button>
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
