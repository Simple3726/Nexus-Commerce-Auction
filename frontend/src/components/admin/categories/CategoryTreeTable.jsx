export default function CategoryTreeTable({
  categories = [],
  viewMode = 'tree', // 'tree' | 'flat'
  expandedBranchIds = new Set(),
  onToggleBranch,
  selectedCategoryIds = [],
  onToggleSelectAll,
  onToggleSelectOne,
  onAddSubcategory,
  onAddProduct,
  onEditCategory,
  onDeleteCategory,
  rowsPerPage = 20,
  onRowsPerPageChange,
  currentPage = 1,
  onPageChange,
}) {
  const isAllSelected =
    categories.length > 0 && selectedCategoryIds.length === categories.length

  // Flatten categories if flat mode is selected
  const flattenTree = (items) => {
    const list = []
    const traverse = (nodes) => {
      nodes.forEach((node) => {
        list.push(node)
        if (node.children && node.children.length > 0) {
          traverse(node.children)
        }
      })
    }
    traverse(items)
    return list
  }

  const flattenedCategories = flattenTree(categories)

  const totalCategoriesCount = flattenedCategories.length
  const maxDepth = flattenedCategories.reduce((max, c) => Math.max(max, c.level || 1), 1)

  const itemsToPaginate = viewMode === 'tree' ? categories : flattenedCategories
  const totalPages = Math.max(1, Math.ceil(itemsToPaginate.length / rowsPerPage))
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages)

  const paginatedNodes = viewMode === 'tree'
    ? categories.slice((safeCurrentPage - 1) * rowsPerPage, safeCurrentPage * rowsPerPage)
    : flattenedCategories.slice((safeCurrentPage - 1) * rowsPerPage, safeCurrentPage * rowsPerPage)

  const startIndex = totalCategoriesCount === 0 ? 0 : (safeCurrentPage - 1) * rowsPerPage + 1
  const endIndex = Math.min(safeCurrentPage * rowsPerPage, totalCategoriesCount)



  const renderCategoryRow = (cat) => {
    const isSelected = selectedCategoryIds.includes(cat.id)
    const hasChildren = cat.children && cat.children.length > 0
    const isExpanded = expandedBranchIds.has(cat.id)
    const isLevel3 = cat.level === 3
    const isLevel2 = cat.level === 2
    const isLevel1 = cat.level === 1

    return (
      <tr
        key={cat.id}
        className={`group transition-colors ${
          isSelected
            ? 'bg-[#E46E2E]/5'
            : isLevel1
            ? 'hover:bg-surface-container-low/40'
            : isLevel2
            ? 'bg-surface-container-lowest hover:bg-surface-container-low/30'
            : 'bg-surface-container-low/20 hover:bg-surface-container-low/50'
        }`}
      >
        {/* Checkbox */}
        <td className="py-3 px-4 text-center">
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => onToggleSelectOne(cat.id)}
            aria-label={`Select ${cat.name}`}
            className="w-4 h-4 rounded text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E] cursor-pointer"
          />
        </td>

        {/* Category Taxonomy & Path */}
        <td className="py-3 px-4">
          <div
            className={`flex items-center gap-2 ${
              isLevel2 ? 'pl-6' : isLevel3 ? 'pl-14' : ''
            }`}
          >
            {/* Tree branch connector lines */}
            {isLevel2 && <span className="text-surface-tint font-mono text-xs select-none">├─</span>}
            {isLevel3 && <span className="text-surface-tint font-mono text-xs select-none">└─</span>}

            {/* Expand / Collapse button for Level 1 and Level 2 */}
            {hasChildren ? (
              <button
                type="button"
                onClick={() => onToggleBranch(cat.id)}
                className="w-6 h-6 flex items-center justify-center rounded hover:bg-surface-container text-[#434343] transition-colors cursor-pointer"
                title={isExpanded ? 'Collapse branch' : 'Expand branch'}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {isExpanded ? 'expand_more' : 'chevron_right'}
                </span>
              </button>
            ) : isLevel1 ? (
              <span className="w-6 h-6 flex items-center justify-center text-surface-tint/50 select-none">
                <span className="material-symbols-outlined text-[18px]">remove</span>
              </span>
            ) : null}

            {/* Icon */}
            <div
              className={`rounded-lg flex items-center justify-center shrink-0 border border-[#E5E5E0] ${
                isLevel1
                  ? 'w-8 h-8 bg-surface-container text-[#222222]'
                  : isLevel2
                  ? 'w-7 h-7 bg-surface-container-low text-[#434343]'
                  : 'w-6 h-6 bg-transparent text-[#7e7576] border-none'
              }`}
            >
              <span
                className={`material-symbols-outlined ${
                  isLevel1 ? 'text-[18px]' : isLevel2 ? 'text-[16px]' : 'text-[15px]'
                }`}
              >
                {cat.icon || 'category'}
              </span>
            </div>

            {/* Title & Badge & Slug */}
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={`truncate font-semibold cursor-pointer hover:text-[#E46E2E] transition-colors ${
                    isLevel1
                      ? 'text-[#222222] text-sm'
                      : isLevel2
                      ? 'text-[#222222] text-sm font-medium'
                      : 'text-[#222222] text-xs font-normal'
                  }`}
                  onClick={() => onEditCategory(cat)}
                >
                  {cat.name}
                </span>

                {/* Level badge */}
                <span
                  className={`inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                    isLevel1
                      ? 'bg-surface-container text-[#434343]'
                      : isLevel2
                      ? 'bg-surface-container-low text-[#434343]'
                      : 'bg-[#E46E2E]/10 text-[#E46E2E]'
                  }`}
                >
                  {cat.type}
                </span>
              </div>
              <span className="font-mono text-[11px] text-[#434343] truncate">{cat.slug}</span>
            </div>
          </div>
        </td>

        {/* Depth Badge */}
        <td className="py-3 px-4">
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
              isLevel1
                ? 'bg-surface-container text-[#222222]'
                : isLevel2
                ? 'bg-surface-variant text-[#222222]'
                : 'bg-[#E46E2E]/10 text-[#E46E2E]'
            }`}
          >
            {cat.levelLabel || `Level ${cat.level}`}
          </span>
        </td>

        {/* Assigned SKUs */}
        <td className="py-3 px-4 text-right">
          <span
            className={`font-mono font-semibold ${
              cat.skus > 0 ? 'text-[#222222]' : 'text-surface-tint'
            }`}
          >
            {typeof cat.skus === 'number'
              ? cat.skus.toLocaleString()
              : cat.skusFormatted || cat.skus || 0}
          </span>
          <span className="text-xs text-[#434343] block">
            {cat.skusSubtext || (cat.skus > 0 ? 'products' : 'empty')}
          </span>
        </td>

        {/* Governance & Deletion Rule */}
        <td className="py-3 px-4">
          {cat.locked ? (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-surface-container text-[#434343]">
              <span className="material-symbols-outlined text-[14px] text-[#434343]">
                lock
              </span>
              <span>
                {cat.ruleText && !cat.ruleText.includes('Deletable')
                  ? cat.ruleText
                  : cat.skus > 0
                  ? `Locked (${cat.skus.toLocaleString()} SKUs)`
                  : 'Locked • Has Subcategories'}
              </span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
              <span className="material-symbols-outlined text-[14px] text-emerald-700">
                lock_open
              </span>
              <span>Empty • Deletable</span>
            </div>
          )}
        </td>

        {/* Order */}
        <td className="py-3 px-4 text-center">
          <span className="font-mono text-xs text-[#434343]">{cat.order}</span>
        </td>

        {/* Actions */}
        <td className="py-3 px-4 text-right">
          <div className="flex items-center justify-end gap-1">
            {/* Add Subcategory (available for Level 1 and Level 2) */}
            {!isLevel3 && (
              <button
                type="button"
                onClick={() => onAddSubcategory(cat)}
                className="p-1 rounded text-[#434343] hover:text-[#222222] hover:bg-surface-container transition-colors cursor-pointer"
                title={`Add Subcategory under ${cat.name}`}
              >
                <span className="material-symbols-outlined text-[17px]">create_new_folder</span>
              </button>
            )}

            {/* Add Product in this Category */}
            <button
              type="button"
              onClick={() => onAddProduct?.(cat)}
              className="p-1 rounded text-[#E46E2E] hover:text-[#D05C1E] hover:bg-orange-50 transition-colors cursor-pointer"
              title={`Add Product in ${cat.name}`}
            >
              <span className="material-symbols-outlined text-[17px]">add_box</span>
            </button>

            {/* Edit Category */}
            <button
              type="button"
              onClick={() => onEditCategory(cat)}
              className="p-1 rounded text-[#434343] hover:text-[#222222] hover:bg-surface-container transition-colors cursor-pointer"
              title="Edit Category"
            >
              <span className="material-symbols-outlined text-[17px]">edit</span>
            </button>

            {/* Delete Category */}
            {cat.locked ? (
              <button
                type="button"
                onClick={() => onDeleteCategory(cat)}
                className="p-1 rounded text-surface-tint/50 hover:text-amber-700 hover:bg-amber-50 transition-colors cursor-pointer"
                title="Locked: Protected by Governance Rule"
              >
                <span className="material-symbols-outlined text-[17px]">delete</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onDeleteCategory(cat)}
                className="p-1 rounded text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                title="Delete Empty Category"
              >
                <span className="material-symbols-outlined text-[17px]">delete</span>
              </button>
            )}
          </div>
        </td>
      </tr>
    )
  }

  // Recursive tree row rendering (all rows live in a single unified <tbody> so columns align perfectly)
  const renderTreeRows = (nodes) => {
    const rows = []
    const traverse = (items) => {
      items.forEach((node) => {
        rows.push(renderCategoryRow(node))
        const isExpanded = expandedBranchIds.has(node.id)
        if (node.children && node.children.length > 0 && isExpanded) {
          traverse(node.children)
        }
      })
    }
    traverse(nodes)
    return rows
  }

  return (
    <div className="bg-[#FFFFFF] rounded-xl shadow-xs border border-[#E5E5E0] overflow-hidden mb-6">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-surface-container-low/70 text-[#434343] font-label-sm text-[12px] uppercase tracking-wider border-b border-[#E5E5E0]">
              <th className="py-3 px-4 w-12 text-center">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Select all categories"
                  className="w-4 h-4 rounded text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E] cursor-pointer"
                />
              </th>
              <th className="py-3 px-4 min-w-[340px]">Category Taxonomy &amp; Path</th>
              <th className="py-3 px-4 w-28">Depth</th>
              <th className="py-3 px-4 w-36 text-right">Assigned SKUs</th>
              <th className="py-3 px-4 w-60">Governance &amp; Deletion Rule</th>
              <th className="py-3 px-4 w-20 text-center">Order</th>
              <th className="py-3 px-4 w-32 text-right">Actions</th>
            </tr>
          </thead>

          {categories.length === 0 ? (
            <tbody>
              <tr>
                <td colSpan={7} className="py-12 text-center text-[#434343]">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-[36px] text-gray-400">
                      folder_off
                    </span>
                    <p className="text-sm font-medium">No categories match your search or filter.</p>
                  </div>
                </td>
              </tr>
            </tbody>
          ) : (
            <tbody className="divide-y divide-surface-container-high font-body-md text-sm text-[#222222]">
              {viewMode === 'tree'
                ? renderTreeRows(paginatedNodes)
                : paginatedNodes.map((cat) => renderCategoryRow(cat))}
            </tbody>
          )}
        </table>
      </div>

      {/* Table Footer / Pagination Controls */}
      <div className="p-4 bg-[#FFFFFF] border-t border-[#E5E5E0] flex flex-col md:flex-row items-center justify-between gap-4 font-label-sm text-sm text-[#434343]">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            Showing <strong className="text-[#222222]">{startIndex} to {endIndex}</strong>{' '}
            of <strong className="text-[#222222]">{totalCategoriesCount}</strong> categories
          </span>
          <span className="text-surface-tint">•</span>
          <span>
            Tree Depth: <strong className="text-[#222222]">{maxDepth} Level{maxDepth !== 1 ? 's' : ''}</strong>
          </span>
          <span className="text-surface-tint">•</span>
          <span>
            Selected:{' '}
            <strong className="text-[#222222]">{selectedCategoryIds.length}</strong> item{selectedCategoryIds.length !== 1 ? 's' : ''}
          </span>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5 text-xs">
            <span>Rows per page:</span>
            <select
              value={rowsPerPage}
              onChange={(e) => onRowsPerPageChange && onRowsPerPageChange(Number(e.target.value))}
              className="bg-surface-container-low px-2 py-1 rounded text-xs font-semibold text-[#222222] focus:outline-none cursor-pointer border border-[#E5E5E0]"
            >
              <option value={20}>20</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safeCurrentPage <= 1}
              onClick={() => onPageChange && onPageChange(safeCurrentPage - 1)}
              className="px-2.5 py-1 rounded text-[#434343] hover:text-[#222222] bg-surface-container-low hover:bg-surface-container transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              title="Previous Page"
            >
              <span className="material-symbols-outlined text-[16px] align-middle">
                chevron_left
              </span>
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => onPageChange && onPageChange(page)}
                className={`px-3 py-1 rounded font-semibold text-xs transition-colors cursor-pointer ${
                  page === safeCurrentPage
                    ? 'bg-[#E46E2E] text-[#FFFFFF] shadow-xs'
                    : 'text-[#434343] hover:text-[#222222] hover:bg-surface-container'
                }`}
              >
                {page}
              </button>
            ))}

            <button
              type="button"
              disabled={safeCurrentPage >= totalPages}
              onClick={() => onPageChange && onPageChange(safeCurrentPage + 1)}
              className="px-2.5 py-1 rounded text-[#434343] hover:text-[#222222] bg-surface-container-low hover:bg-surface-container transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              title="Next Page"
            >
              <span className="material-symbols-outlined text-[16px] align-middle">
                chevron_right
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
