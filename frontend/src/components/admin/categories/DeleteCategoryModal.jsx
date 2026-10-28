export default function DeleteCategoryModal({
  isOpen,
  onClose,
  category,
  onConfirmDelete,
}) {
  if (!isOpen || !category) return null

  const isLocked =
    Boolean(category.locked) ||
    category.skus > 0 ||
    Boolean(category.children && category.children.length > 0) ||
    Boolean(category.hasStoreMappings)

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
    >
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <span
              className={`material-symbols-outlined text-[20px] ${
                isLocked ? 'text-amber-600' : 'text-rose-600'
              }`}
            >
              {isLocked ? 'lock' : 'delete_forever'}
            </span>
            <h2 className="text-base font-bold text-[#222222]">
              {isLocked ? 'Category Protected from Deletion' : 'Confirm Category Deletion'}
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

        {/* Content */}
        <div className="p-6 space-y-4">
          <div className="p-3.5 bg-[#FAF9F5] rounded-xl border border-[#E5E5E0] text-xs">
            <span className="text-[#434343] block">Target Category Taxonomy:</span>
            <strong className="text-[#222222] block mt-0.5 text-sm font-semibold truncate">
              {category.name}
            </strong>
            <div className="flex items-center gap-2 font-mono text-[11px] text-[#434343] mt-1">
              <span>{category.slug}</span>
              <span>•</span>
              <span>{category.levelLabel || `Level ${category.level}`}</span>
              <span>•</span>
              <span>{category.skus} SKUs assigned</span>
            </div>
          </div>

          {isLocked ? (
            <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <span className="material-symbols-outlined text-[16px] text-amber-700">
                  warning
                </span>
                <span>Governance Rule: allow_delete: false</span>
              </div>
              <p className="text-[#434343] leading-relaxed">
                This category cannot be deleted because it{' '}
                {category.hasStoreMappings ? (
                  <>
                    has associated <strong className="text-[#222222]">Seller Store Category Mappings</strong>.
                  </>
                ) : category.skus > 0 && category.children?.length > 0 ? (
                  <>
                    contains <strong className="text-[#222222]">{category.skus} active product SKUs</strong> and{' '}
                    <strong className="text-[#222222]">{category.children.length} child subcategories</strong>.
                  </>
                ) : category.skus > 0 ? (
                  <>
                    contains <strong className="text-[#222222]">{category.skus} active product SKUs</strong>.
                  </>
                ) : (
                  <>
                    contains <strong className="text-[#222222]">{category.children?.length || 0} child subcategories</strong>.
                  </>
                )}
                {' '}
                {category.hasStoreMappings
                  ? 'To protect catalog integrity and audit trails, categories with associated seller store category mappings cannot be deleted.'
                  : 'To delete this taxonomy node, please delete or reassign all child subcategories and products first.'}
              </p>
            </div>
          ) : (
            <p className="text-xs text-[#434343] leading-relaxed">
              Are you sure you want to permanently delete category{' '}
              <strong className="text-[#222222]">{category.name}</strong> ({category.slug})?
              This category currently has <strong className="text-emerald-700">0 SKUs</strong> and can be
              safely purged from the database.
            </p>
          )}

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E5E5E0]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-[#434343] hover:text-[#222222] transition-colors cursor-pointer"
            >
              {isLocked ? 'Close' : 'Cancel'}
            </button>
            {!isLocked && (
              <button
                type="button"
                onClick={() => {
                  onConfirmDelete(category.id)
                  onClose()
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">delete</span>
                <span>Permanently Delete</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
