import { Badge, Button, Select } from '../../ui'

const ROWS_PER_PAGE_OPTIONS = [
  { value: '10', label: '10 dòng' },
  { value: '20', label: '20 dòng' },
  { value: '50', label: '50 dòng' },
  { value: '100', label: '100 dòng' },
]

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
  const totalPaginatedItems = itemsToPaginate.length
  const totalPages = Math.max(1, Math.ceil(totalPaginatedItems / rowsPerPage))
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages)

  const paginatedNodes = itemsToPaginate.slice(
    (safeCurrentPage - 1) * rowsPerPage,
    safeCurrentPage * rowsPerPage
  )

  const startIndex = totalPaginatedItems === 0 ? 0 : (safeCurrentPage - 1) * rowsPerPage + 1
  const endIndex = Math.min(safeCurrentPage * rowsPerPage, totalPaginatedItems)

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
            aria-label={`Chọn danh mục ${cat.name}`}
            className="w-4 h-4 rounded border-[#cfc4c5] text-[#E46E2E] accent-[#E46E2E] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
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
            {isLevel2 && (
              <span className="text-surface-tint font-mono text-xs select-none" aria-hidden="true">
                ├─
              </span>
            )}
            {isLevel3 && (
              <span className="text-surface-tint font-mono text-xs select-none" aria-hidden="true">
                └─
              </span>
            )}

            {/* Expand / Collapse button for Level 1 and Level 2 */}
            {hasChildren ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => onToggleBranch(cat.id)}
                aria-expanded={isExpanded}
                aria-label={isExpanded ? `Thu gọn nhánh ${cat.name}` : `Mở rộng nhánh ${cat.name}`}
                title={isExpanded ? 'Thu gọn nhánh' : 'Mở rộng nhánh'}
                className="w-6 h-6 text-[#434343] hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {isExpanded ? 'expand_more' : 'chevron_right'}
                </span>
              </Button>
            ) : isLevel1 ? (
              <span
                className="w-6 h-6 flex items-center justify-center text-surface-tint/50 select-none"
                aria-hidden="true"
              >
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
                  : 'w-6 h-6 bg-transparent text-[#525252] border-none'
              }`}
              aria-hidden="true"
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
                <button
                  type="button"
                  onClick={() => onEditCategory(cat)}
                  className={`truncate text-left font-semibold cursor-pointer hover:text-[#E46E2E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E] rounded ${
                    isLevel1
                      ? 'text-[#222222] text-sm'
                      : isLevel2
                      ? 'text-[#222222] text-sm font-medium'
                      : 'text-[#222222] text-[13px] font-normal'
                  }`}
                >
                  {cat.name}
                </button>

                {/* Level badge */}
                <Badge
                  variant={isLevel3 ? 'brand' : 'secondary'}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap ${
                    isLevel1
                      ? 'bg-surface-container text-[#434343]'
                      : isLevel2
                      ? 'bg-surface-container-low text-[#434343]'
                      : 'bg-[#E46E2E]/10 text-[#E46E2E] border-transparent'
                  }`}
                >
                  {isLevel1 ? 'Danh mục gốc' : isLevel2 ? 'Nhóm danh mục' : 'Nhánh chi tiết'}
                </Badge>
              </div>
              <span className="font-mono text-xs text-[#525252] truncate">{cat.slug}</span>
            </div>
          </div>
        </td>

        {/* Depth Badge */}
        <td className="py-3 px-4 whitespace-nowrap">
          <Badge
            variant={isLevel3 ? 'brand' : 'secondary'}
            className={`px-2.5 py-0.5 rounded text-xs font-semibold tabular-nums ${
              isLevel1
                ? 'bg-surface-container text-[#222222]'
                : isLevel2
                ? 'bg-surface-variant text-[#222222]'
                : 'bg-[#E46E2E]/10 text-[#E46E2E] border-transparent'
            }`}
          >
            {`Cấp ${cat.level || 1}`}
          </Badge>
        </td>

        {/* Assigned SKUs */}
        <td className="py-3 px-4 text-right whitespace-nowrap">
          <span
            className={`tabular-nums text-sm font-bold ${
              cat.skus > 0 ? 'text-[#222222]' : 'text-[#525252]'
            }`}
          >
            {typeof cat.skus === 'number'
              ? cat.skus.toLocaleString('vi-VN')
              : cat.skusFormatted || cat.skus || 0}
          </span>
          <span className="text-xs text-[#525252] ml-1">
            {cat.skus > 0 ? 'sản phẩm' : 'trống'}
          </span>
        </td>

        {/* Governance & Deletion Rule */}
        <td className="py-3.5 px-4 whitespace-nowrap">
          {cat.locked ? (
            <Badge
              variant="secondary"
              className="gap-1.5 px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap bg-surface-container text-[#434343] tabular-nums"
            >
              <span className="material-symbols-outlined text-[15px] text-[#434343]" aria-hidden="true">
                lock
              </span>
              <span>
                {cat.skus > 0
                  ? `Đã khóa (${cat.skus.toLocaleString('vi-VN')} SKU)`
                  : cat.hasStoreMappings
                  ? 'Đã khóa • Có ánh xạ gian hàng'
                  : 'Đã khóa • Có danh mục con'}
              </span>
            </Badge>
          ) : (
            <Badge
              variant="success"
              className="gap-1.5 px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap bg-emerald-50 text-emerald-800 border-emerald-200"
            >
              <span className="material-symbols-outlined text-[15px] text-emerald-700" aria-hidden="true">
                lock_open
              </span>
              <span>Trống • Có thể xóa</span>
            </Badge>
          )}
        </td>

        {/* Order */}
        <td className="py-3.5 px-4 text-center whitespace-nowrap">
          <span className="tabular-nums text-sm font-semibold text-[#434343]">{cat.order}</span>
        </td>

        {/* Actions */}
        <td className="py-3 px-4 text-right">
          <div className="flex items-center justify-end gap-1">
            {/* Add Subcategory (available for Level 1 and Level 2) */}
            {!isLevel3 && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => onAddSubcategory(cat)}
                aria-label={`Thêm danh mục con trong ${cat.name}`}
                title={`Thêm danh mục con trong ${cat.name}`}
                className="text-[#434343] hover:text-[#222222] hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  create_new_folder
                </span>
              </Button>
            )}

            {/* Add Product in this Category */}
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => onAddProduct?.(cat)}
              aria-label={`Thêm sản phẩm vào ${cat.name}`}
              title={`Thêm sản phẩm vào ${cat.name}`}
              className="text-[#E46E2E] hover:text-[#D05C1E] hover:bg-orange-50"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                add_box
              </span>
            </Button>

            {/* Edit Category */}
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => onEditCategory(cat)}
              aria-label={`Chỉnh sửa danh mục ${cat.name}`}
              title="Chỉnh sửa danh mục"
              className="text-[#434343] hover:text-[#222222] hover:bg-surface-container"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                edit
              </span>
            </Button>

            {/* Delete Category */}
            {cat.locked ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => onDeleteCategory(cat)}
                aria-label={`Xem lý do không thể xóa ${cat.name}`}
                title="Đã khóa: Được bảo vệ bởi quy tắc toàn vẹn"
                className="text-[#737373] hover:text-amber-700 hover:bg-amber-50"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  delete
                </span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => onDeleteCategory(cat)}
                aria-label={`Xóa danh mục ${cat.name}`}
                title="Xóa danh mục trống"
                className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  delete
                </span>
              </Button>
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
    <div
      className="w-full bg-white rounded-2xl border border-[#E5E5E0] shadow-xs font-nimbus mb-6"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      <div className="overflow-x-auto rounded-t-2xl">
        <table aria-label="Bảng cây phân cấp danh mục toàn sàn" className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#FAF9F5] border-b border-[#E5E5E0] text-[11px] font-bold text-[#434343] uppercase tracking-wider">
              <th scope="col" className="py-3.5 px-4 w-12 text-center">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Chọn tất cả danh mục"
                  className="w-4 h-4 rounded border-[#cfc4c5] text-[#E46E2E] accent-[#E46E2E] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
                />
              </th>
              <th scope="col" className="py-4 px-4 min-w-[340px] whitespace-nowrap">
                Tên Danh Mục &amp; Đường Dẫn
              </th>
              <th scope="col" className="py-4 px-4 min-w-[110px] whitespace-nowrap">
                Cấp Độ
              </th>
              <th scope="col" className="py-4 px-4 min-w-[150px] text-right whitespace-nowrap">
                Sản Phẩm (SKU)
              </th>
              <th scope="col" className="py-4 px-4 min-w-[230px] whitespace-nowrap">
                Trạng Thái &amp; Quy Tắc Xóa
              </th>
              <th scope="col" className="py-4 px-4 min-w-[90px] text-center whitespace-nowrap">
                Thứ Tự
              </th>
              <th scope="col" className="py-4 px-4 min-w-[140px] text-right whitespace-nowrap">
                Thao Tác
              </th>
            </tr>
          </thead>

          {categories.length === 0 ? (
            <tbody>
              <tr>
                <td colSpan={7} className="py-12 text-center text-[#434343]">
                  <div
                    className="flex flex-col items-center justify-center gap-2"
                    role="status"
                    aria-live="polite"
                  >
                    <span className="material-symbols-outlined text-[36px] text-[#737373]" aria-hidden="true">
                      folder_off
                    </span>
                    <p className="text-sm font-medium text-[#222222]">
                      Không tìm thấy danh mục nào phù hợp với bộ lọc.
                    </p>
                  </div>
                </td>
              </tr>
            </tbody>
          ) : (
            <tbody className="divide-y divide-[#E5E5E0] text-sm text-[#222222]">
              {viewMode === 'tree'
                ? renderTreeRows(paginatedNodes)
                : paginatedNodes.map((cat) => renderCategoryRow(cat))}
            </tbody>
          )}
        </table>
      </div>

      {/* Table Footer / Pagination Controls */}
      <nav
        aria-label="Phân trang danh mục"
        className="px-4 py-3.5 bg-white border-t border-[#E5E5E0] rounded-b-2xl flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-[#434343]"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="tabular-nums">
            Hiển thị{' '}
            <strong className="text-[#222222]">
              {startIndex}-{endIndex}
            </strong>{' '}
            trên tổng số{' '}
            <strong className="text-[#222222]">{totalPaginatedItems.toLocaleString('vi-VN')}</strong>{' '}
            {viewMode === 'tree' ? 'danh mục gốc' : 'danh mục'}
          </span>
          {viewMode === 'tree' && totalCategoriesCount !== totalPaginatedItems && (
            <>
              <span className="text-[#737373]" aria-hidden="true">•</span>
              <span className="tabular-nums">
                Tổng cây: <strong className="text-[#222222]">{totalCategoriesCount.toLocaleString('vi-VN')}</strong> mục
              </span>
            </>
          )}
          <span className="text-[#737373]" aria-hidden="true">•</span>
          <span className="tabular-nums">
            Độ sâu: <strong className="text-[#222222]">{maxDepth} cấp</strong>
          </span>
          <span className="text-[#737373]" aria-hidden="true">•</span>
          <span className="tabular-nums">
            Đã chọn: <strong className="text-[#222222]">{selectedCategoryIds.length}</strong> mục
          </span>
          <span className="text-[#737373]" aria-hidden="true">•</span>
          <div className="flex items-center gap-1.5">
            <span>Số dòng:</span>
            <Select
              id="category-rows-per-page-select"
              ariaLabel="Số dòng hiển thị mỗi trang"
              size="sm"
              value={String(rowsPerPage)}
              onValueChange={(val) => onRowsPerPageChange?.(Number(val))}
              options={ROWS_PER_PAGE_OPTIONS}
              searchable={false}
              className="w-28"
              triggerClassName="h-8 bg-[#FAF9F5] border-[#E5E5E0] text-xs font-semibold text-[#222222]"
              contentClassName="bottom-full mb-1.5 mt-0"
            />
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="xs"
            disabled={safeCurrentPage <= 1}
            onClick={() => onPageChange?.(safeCurrentPage - 1)}
            aria-label="Trang trước"
            className="h-8 px-2.5 rounded-md text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border-[#E5E5E0] gap-0.5"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              chevron_left
            </span>
            <span>Trước</span>
          </Button>

          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter(
              (page) =>
                page === 1 ||
                page === totalPages ||
                Math.abs(page - safeCurrentPage) <= 1
            )
            .reduce((acc, page, idx, arr) => {
              if (idx > 0 && page - arr[idx - 1] > 1) {
                acc.push(`ellipsis-${page}`)
              }
              acc.push(page)
              return acc
            }, [])
            .map((item) =>
              typeof item === 'string' ? (
                <span key={item} className="px-1.5 text-[#525252]" aria-hidden="true">
                  ...
                </span>
              ) : (
                <Button
                  key={item}
                  variant={item === safeCurrentPage ? 'brand' : 'outline'}
                  size="xs"
                  onClick={() => onPageChange?.(item)}
                  aria-label={`Trang ${item}`}
                  aria-current={item === safeCurrentPage ? 'page' : undefined}
                  className={`w-8 h-8 p-0 rounded-md font-medium tabular-nums ${
                    item === safeCurrentPage
                      ? 'bg-[#E46E2E] text-white shadow-xs border-[#E46E2E]'
                      : 'text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border-[#E5E5E0]'
                  }`}
                >
                  {item}
                </Button>
              )
            )}

          <Button
            variant="outline"
            size="xs"
            disabled={safeCurrentPage >= totalPages}
            onClick={() => onPageChange?.(safeCurrentPage + 1)}
            aria-label="Trang sau"
            className="h-8 px-2.5 rounded-md text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border-[#E5E5E0] gap-0.5"
          >
            <span>Sau</span>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              chevron_right
            </span>
          </Button>
        </div>
      </nav>
    </div>
  )
}
