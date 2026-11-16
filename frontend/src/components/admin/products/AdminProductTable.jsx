export default function AdminProductTable({
  products = [],
  totalCount,
  isLoading = false,
  selectedIds = [],
  onToggleSelectAll,
  onToggleSelectOne,
  onViewDetails,
  onEditProduct,
  onToggleSuspend,
  onAuditProduct,
  onDeleteProduct,
  currentPage = 1,
  rowsPerPage = 10,
  onPageChange,
  onRowsPerPageChange,
}) {
  const totalItems = totalCount ?? products.length
  const totalPages = Math.max(1, Math.ceil(totalItems / rowsPerPage))
  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * rowsPerPage + 1
  const endItem = Math.min(currentPage * rowsPerPage, totalItems)
  const isAllSelected =
    products.length > 0 && products.every((p) => selectedIds.includes(p.id))

  return (
    <div className="w-full bg-white rounded-2xl border border-[#E5E5E0] overflow-hidden shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#FAF9F5] border-b border-[#E5E5E0] text-[11px] font-bold text-[#434343] uppercase tracking-wider">
              <th className="py-4 pl-4 pr-2 w-10">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Chọn tất cả sản phẩm"
                  className="w-4 h-4 rounded border-[#cfc4c5] accent-[#E46E2E] cursor-pointer"
                />
              </th>
              <th className="py-4 px-3 whitespace-nowrap">
                Thông Tin Sản Phẩm
              </th>
              <th className="py-4 px-3 whitespace-nowrap">
                Người Bán
              </th>
              <th className="py-4 px-3 whitespace-nowrap">
                Danh Mục
              </th>
              <th className="py-4 px-3 whitespace-nowrap">
                Giá &amp; Tồn Kho
              </th>
              <th className="py-4 px-3 text-center whitespace-nowrap">
                Trạng Thái
              </th>
              <th className="py-4 px-3 text-center whitespace-nowrap">
                Hình Thức
              </th>
              <th className="py-4 pl-3 pr-4 text-right whitespace-nowrap">
                Thao Tác
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E5E5E0] text-[13px] leading-5">
            {isLoading && products.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#434343]">
                  <div className="flex flex-col items-center justify-center gap-2.5">
                    <div className="w-10 h-10 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E]">
                      <span className="material-symbols-outlined text-[22px] animate-spin">
                        sync
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#1b1c1a]">
                      Đang tải danh sách sản phẩm...
                    </p>
                    <p className="text-xs text-[#737373]">
                      Hệ thống đang đồng bộ sản phẩm toàn sàn, vui lòng chờ giây lát.
                    </p>
                  </div>
                </td>
              </tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#434343]">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <span className="material-symbols-outlined text-[36px] text-gray-400">
                      inventory_2
                    </span>
                    <p className="text-sm font-medium">
                      Không tìm thấy sản phẩm phù hợp với bộ lọc.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              products.map((product) => {
                const isSelected = selectedIds.includes(product.id)
                const isAuction = product.type === 'auction'
                const isInactive = product.status === 'inactive'
                const isDraft = product.status === 'draft'

                return (
                  <tr
                    key={product.id}
                    className={`transition-colors group ${
                      isSelected
                        ? 'bg-[#FAF9F5]'
                        : isInactive
                        ? 'bg-rose-50/20 hover:bg-rose-50/40'
                        : 'hover:bg-[#FAF9F5]/70'
                    }`}
                  >
                    {/* Checkbox Column */}
                    <td className="py-3.5 pl-4 pr-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelectOne(product.id)}
                        aria-label={`Select ${product.title}`}
                        className="w-4 h-4 rounded border-[#cfc4c5] accent-[#E46E2E] cursor-pointer"
                      />
                    </td>

                    {/* Product Details Column */}
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-lg bg-[#efeeea] border border-[#E5E5E0] overflow-hidden shrink-0 relative">
                          <img
                            src={product.image}
                            alt={product.title}
                            onError={(e) => {
                              const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=200&q=80';
                              if (e.target.src !== placeholder) {
                                e.target.src = placeholder;
                              }
                            }}
                            className="w-full h-full object-cover transition-transform group-hover:scale-105"
                          />
                        </div>
                        <div className="flex flex-col min-w-0 max-w-[230px]">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onViewDetails(product)}
                              className="text-sm font-semibold text-[#1b1c1a] hover:text-[#E46E2E] transition-colors truncate text-left cursor-pointer"
                              title={product.title}
                            >
                              {product.title}
                            </button>
                            {product.statusNotice && (
                              <span
                                className="material-symbols-outlined text-[16px] text-[#ba1a1a] shrink-0"
                                title={product.statusNotice}
                              >
                                warning
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-[#666666] tabular-nums whitespace-nowrap mt-0.5">
                            {product.sku}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Seller Info Column */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-[#1b1c1a]">
                            {product.seller?.name}
                          </span>
                          {product.seller?.tier && (
                            <span
                              className={`inline-flex items-center text-[11px] px-2 py-0.5 rounded-md font-medium whitespace-nowrap ${
                                product.seller.tier === 'Escrow Bonded'
                                  ? 'bg-[#e7f7ed] text-[#15803d]'
                                  : product.seller.tier === 'KYC Review'
                                  ? 'bg-[#ffdad6] text-[#ba1a1a]'
                                  : 'bg-[#e2dfde] text-[#1b1c1c]'
                              }`}
                            >
                              {product.seller.tier}
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-[#666666] tabular-nums mt-0.5">
                          {product.seller?.handle}
                          {product.seller?.sub && ` • ${product.seller.sub}`}
                        </span>
                      </div>
                    </td>

                    {/* Category Column */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs bg-[#efeeea] text-[#434343] font-medium whitespace-nowrap">
                        {product.category}
                      </span>
                    </td>

                    {/* Price & Stock Column */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[15px] font-bold text-[#1b1c1a] tabular-nums">
                            {product.priceFormatted}
                          </span>
                          {product.lotLabel && (
                            <span
                              className={`text-xs font-medium whitespace-nowrap ${
                                product.lotLabel.includes('Reserve Met')
                                  ? 'text-[#15803d] font-semibold'
                                  : 'text-[#E46E2E]'
                              }`}
                            >
                              {product.lotLabel}
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-xs mt-0.5 ${
                            product.priceSubText.includes('Restocking')
                              ? 'text-[#ba1a1a] font-medium'
                              : product.priceSubText.includes('in stock')
                              ? 'text-[#15803d] font-medium'
                              : 'text-[#666666]'
                          }`}
                        >
                          {product.priceSubText}
                        </span>
                      </div>
                    </td>

                    {/* Status Column */}
                    <td className="py-3.5 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${
                          product.status === 'active'
                            ? 'bg-[#e7f7ed] text-[#15803d]'
                            : isDraft
                            ? 'bg-[#efeeea] text-[#5f5e5e]'
                            : 'bg-[#ffdad6] text-[#ba1a1a]'
                        }`}
                        title={product.statusNotice || undefined}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            product.status === 'active'
                              ? 'bg-[#16a34a]'
                              : isDraft
                              ? 'bg-[#5f5e5e]'
                              : 'bg-[#ba1a1a]'
                          }`}
                        ></span>
                        {product.statusLabel}
                      </span>
                    </td>

                    {/* Type Column */}
                    <td className="py-3.5 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border whitespace-nowrap ${
                          isAuction
                            ? 'bg-[#fff3ec] text-[#c25419] border-[#fbd3bf]'
                            : 'bg-[#f4f4f0] text-[#434343] border-[#E5E5E0]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]">
                          {isAuction ? 'gavel' : 'sell'}
                        </span>
                        {product.typeLabel}
                      </span>
                    </td>

                    {/* Actions Column */}
                    <td className="py-3.5 pl-3 pr-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onViewDetails(product)}
                          className="w-8 h-8 rounded-md flex items-center justify-center text-[#434343] hover:text-[#222222] hover:bg-[#efeeea] transition-colors cursor-pointer"
                          title="Xem chi tiết"
                        >
                          <span className="material-symbols-outlined text-[17px]">
                            visibility
                          </span>
                        </button>

                        {isInactive && onAuditProduct && (
                          <button
                            type="button"
                            onClick={() => onAuditProduct(product)}
                            className="w-8 h-8 rounded-md flex items-center justify-center text-[#E46E2E] hover:bg-[#fff3ec] transition-colors cursor-pointer"
                            title="Kiểm định / Xác thực lô hàng"
                          >
                            <span className="material-symbols-outlined text-[17px]">
                              verified_user
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onEditProduct(product)}
                          className="w-8 h-8 rounded-md flex items-center justify-center text-[#434343] hover:text-[#222222] hover:bg-[#efeeea] transition-colors cursor-pointer"
                          title="Chỉnh Sửa Sản Phẩm"
                        >
                          <span className="material-symbols-outlined text-[17px]">
                            edit
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onToggleSuspend(product)}
                          className={`w-8 h-8 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                            isInactive
                              ? 'text-emerald-700 hover:bg-emerald-50'
                              : 'text-[#434343] hover:text-[#ba1a1a] hover:bg-[#ffdad6]'
                          }`}
                          title={
                            isInactive
                              ? 'Kích Hoạt / Mở Khóa'
                              : 'Tạm Khóa Sản Phẩm'
                          }
                        >
                          <span className="material-symbols-outlined text-[17px]">
                            {isInactive ? 'lock_open' : 'block'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteProduct?.(product)}
                          className="w-8 h-8 rounded-md flex items-center justify-center text-[#434343] hover:text-[#ba1a1a] hover:bg-[#ffdad6] transition-colors cursor-pointer"
                          title="Xóa Sản Phẩm"
                        >
                          <span className="material-symbols-outlined text-[17px]">
                            delete
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 5. Bottom Pagination Bar */}
      <div className="p-3 sm:p-4 bg-white border-t border-[#E5E5E0] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#434343]">
        <div className="flex items-center gap-2.5 flex-wrap justify-center sm:justify-start">
          <span>
            Hiển thị{' '}
            <strong className="text-[#222222] font-semibold">
              {startItem} đến {endItem}
            </strong>{' '}
            trong tổng số{' '}
            <strong className="text-[#222222] font-semibold">
              {totalItems.toLocaleString('vi-VN')}
            </strong>{' '}
            sản phẩm
          </span>
          <span className="text-[#cfc4c5]">•</span>
          <span>
            Đã chọn:{' '}
            <span className="text-[#222222] font-semibold">
              {selectedIds.length}
            </span>{' '}
            sản phẩm
          </span>
          <span className="text-[#cfc4c5]">•</span>
          <div className="flex items-center gap-1.5">
            <span>Số dòng:</span>
            <select
              value={rowsPerPage}
              onChange={(e) =>
                onRowsPerPageChange &&
                onRowsPerPageChange(Number(e.target.value))
              }
              className="bg-[#FAF9F5] border border-[#E5E5E0] text-[#222222] font-semibold rounded px-1.5 py-0.5 focus:outline-none cursor-pointer"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>

        {/* Page Nav Buttons */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageChange && onPageChange(currentPage - 1)}
            className="px-2.5 py-1 rounded-md text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border border-[#E5E5E0] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer flex items-center gap-0.5"
          >
            <span className="material-symbols-outlined text-[16px]">
              chevron_left
            </span>
            <span>Trước</span>
          </button>
          {Array.from({ length: totalPages }, (_, i) => i + 1)
            .filter(
              (page) =>
                page === 1 ||
                page === totalPages ||
                Math.abs(page - currentPage) <= 1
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
                <span key={item} className="px-1 text-[#434343]">
                  ...
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => onPageChange && onPageChange(item)}
                  className={`w-8 h-8 rounded-md font-medium flex items-center justify-center transition-colors cursor-pointer ${
                    item === currentPage
                      ? 'bg-[#E46E2E] text-white shadow-xs'
                      : 'text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border border-[#E5E5E0]'
                  }`}
                >
                  {item}
                </button>
              )
            )}
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange && onPageChange(currentPage + 1)}
            className="px-2.5 py-1 rounded-md text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border border-[#E5E5E0] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer flex items-center gap-0.5"
          >
            <span>Sau</span>
            <span className="material-symbols-outlined text-[16px]">
              chevron_right
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
