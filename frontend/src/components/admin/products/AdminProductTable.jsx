export default function AdminProductTable({
  products = [],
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
  onRowsPerPageChange,
}) {
  const isAllSelected =
    products.length > 0 && selectedIds.length === products.length

  return (
    <div className="w-full bg-white rounded-2xl border border-[#E5E5E0] overflow-hidden shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#FAF9F5] border-b border-[#E5E5E0]">
              <th className="py-3.5 pl-4 pr-2 w-10">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Select all products"
                  className="w-4 h-4 rounded border-[#cfc4c5] accent-[#E46E2E] cursor-pointer"
                />
              </th>
              <th className="py-3.5 px-3 text-[12px] font-semibold text-[#434343] uppercase tracking-wider">
                Thông Tin Sản Phẩm
              </th>
              <th className="py-3.5 px-3 text-[12px] font-semibold text-[#434343] uppercase tracking-wider">
                Người Bán
              </th>
              <th className="py-3.5 px-3 text-[12px] font-semibold text-[#434343] uppercase tracking-wider">
                Danh Mục
              </th>
              <th className="py-3.5 px-3 text-[12px] font-semibold text-[#434343] uppercase tracking-wider">
                Giá &amp; Tồn Kho
              </th>
              <th className="py-3.5 px-3 text-[12px] font-semibold text-[#434343] uppercase tracking-wider text-center">
                Trạng Thái
              </th>
              <th className="py-3.5 px-3 text-[12px] font-semibold text-[#434343] uppercase tracking-wider text-center">
                Hình Thức
              </th>
              <th className="py-3.5 pl-3 pr-4 text-[12px] font-semibold text-[#434343] uppercase tracking-wider text-right">
                Thao Tác
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E5E5E0] text-[13px] leading-5">
            {products.length === 0 ? (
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
                        <div className="flex flex-col min-w-0 max-w-[240px]">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onViewDetails(product)}
                              className="font-medium text-[#222222] hover:text-[#E46E2E] transition-colors truncate text-left cursor-pointer"
                              title={product.title}
                            >
                              {product.title}
                            </button>
                            {product.statusNotice && (
                              <span
                                className="material-symbols-outlined text-[15px] text-[#ba1a1a] shrink-0"
                                title={product.statusNotice}
                              >
                                warning
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[11px] text-[#434343]">
                            {product.sku}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Seller Info Column */}
                    <td className="py-3.5 px-3">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-[#222222]">
                            {product.seller?.name}
                          </span>
                          {product.seller?.tier && (
                            <span
                              className={`inline-flex items-center text-[10px] px-1.5 py-0.2 rounded font-medium ${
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
                        <span className="text-[11px] text-[#434343]">
                          {product.seller?.handle}
                          {product.seller?.sub && ` • ${product.seller.sub}`}
                        </span>
                      </div>
                    </td>

                    {/* Category Column */}
                    <td className="py-3.5 px-3">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[12px] bg-[#efeeea] text-[#434343] font-medium whitespace-nowrap">
                        {product.category}
                      </span>
                    </td>

                    {/* Price & Stock Column */}
                    <td className="py-3.5 px-3">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-1">
                          <span className="font-semibold text-[#222222]">
                            {product.priceFormatted}
                          </span>
                          {product.lotLabel && (
                            <span
                              className={`text-[11px] font-medium ${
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
                          className={`text-[11px] ${
                            product.priceSubText.includes('Restocking')
                              ? 'text-[#ba1a1a] font-medium'
                              : product.priceSubText.includes('in stock')
                              ? 'text-[#15803d] font-medium'
                              : 'text-[#434343]'
                          }`}
                        >
                          {product.priceSubText}
                        </span>
                      </div>
                    </td>

                    {/* Status Column */}
                    <td className="py-3.5 px-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          product.status === 'active'
                            ? 'bg-[#e7f7ed] text-[#15803d]'
                            : isDraft
                            ? 'bg-[#efeeea] text-[#5f5e5e]'
                            : 'bg-[#ffdad6] text-[#ba1a1a]'
                        }`}
                        title={product.statusNotice || undefined}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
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
                    <td className="py-3.5 px-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-medium border ${
                          isAuction
                            ? 'bg-[#fff3ec] text-[#c25419] border-[#fbd3bf]'
                            : 'bg-[#f4f4f0] text-[#434343] border-[#E5E5E0]'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[13px]">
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
                          title="View Details"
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
              {products.length > 0 ? 1 : 0} đến {products.length}
            </strong>{' '}
            trong tổng số{' '}
            <strong className="text-[#222222] font-semibold">48,290</strong>{' '}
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
            disabled={currentPage === 1}
            className="px-2.5 py-1 rounded-md text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border border-[#E5E5E0] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer flex items-center gap-0.5"
          >
            <span className="material-symbols-outlined text-[16px]">
              chevron_left
            </span>
            <span>Trước</span>
          </button>
          <button
            type="button"
            className="w-8 h-8 rounded-md bg-[#E46E2E] text-white font-medium flex items-center justify-center shadow-xs cursor-pointer"
          >
            1
          </button>
          <button
            type="button"
            className="w-8 h-8 rounded-md text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border border-[#E5E5E0] flex items-center justify-center transition-colors cursor-pointer"
          >
            2
          </button>
          <button
            type="button"
            className="w-8 h-8 rounded-md text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border border-[#E5E5E0] flex items-center justify-center transition-colors cursor-pointer"
          >
            3
          </button>
          <button
            type="button"
            className="w-8 h-8 rounded-md text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border border-[#E5E5E0] flex items-center justify-center transition-colors cursor-pointer"
          >
            4
          </button>
          <span className="px-1 text-[#434343]">...</span>
          <button
            type="button"
            className="w-9 h-8 rounded-md text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border border-[#E5E5E0] flex items-center justify-center transition-colors cursor-pointer"
          >
            4,829
          </button>
          <button
            type="button"
            className="px-2.5 py-1 rounded-md text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222] border border-[#E5E5E0] transition-colors cursor-pointer flex items-center gap-0.5"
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
