import { Badge, Button, Select } from '../../ui'

const ROWS_PER_PAGE_OPTIONS = [
  { value: '10', label: '10 dòng' },
  { value: '25', label: '25 dòng' },
  { value: '50', label: '50 dòng' },
  { value: '100', label: '100 dòng' },
]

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
    <div
      className="w-full bg-white rounded-2xl border border-[#E5E5E0] shadow-xs font-nimbus"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
    >
      <div className="overflow-x-auto rounded-t-2xl">
        <table aria-label="Bảng danh sách sản phẩm toàn sàn" className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#FAF9F5] border-b border-[#E5E5E0] text-[11px] font-bold text-[#434343] uppercase tracking-wider">
              <th scope="col" className="py-4 pl-4 pr-2 w-10">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Chọn tất cả sản phẩm"
                  className="w-4 h-4 rounded border-[#cfc4c5] accent-[#E46E2E] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
                />
              </th>
              <th scope="col" className="py-4 px-3 whitespace-nowrap">
                Thông Tin Sản Phẩm
              </th>
              <th scope="col" className="py-4 px-3 whitespace-nowrap">
                Người Bán
              </th>
              <th scope="col" className="py-4 px-3 whitespace-nowrap">
                Danh Mục
              </th>
              <th scope="col" className="py-4 px-3 whitespace-nowrap">
                Giá &amp; Tồn Kho
              </th>
              <th scope="col" className="py-4 px-3 text-center whitespace-nowrap">
                Trạng Thái
              </th>
              <th scope="col" className="py-4 px-3 text-center whitespace-nowrap">
                Hình Thức
              </th>
              <th scope="col" className="py-4 pl-3 pr-4 text-right whitespace-nowrap">
                Thao Tác
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E5E5E0] text-[13px] leading-5">
            {isLoading && products.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#434343]">
                  <div className="flex flex-col items-center justify-center gap-2.5" role="status" aria-live="polite">
                    <div className="w-10 h-10 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E]">
                      <span className="material-symbols-outlined text-[22px] animate-spin" aria-hidden="true">
                        sync
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#1b1c1a]">
                      Đang tải danh sách sản phẩm...
                    </p>
                    <p className="text-xs text-[#525252]">
                      Hệ thống đang đồng bộ sản phẩm toàn sàn, vui lòng chờ giây lát.
                    </p>
                  </div>
                </td>
              </tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#434343]">
                  <div className="flex flex-col items-center justify-center gap-2" role="status" aria-live="polite">
                    <span className="material-symbols-outlined text-[36px] text-[#737373]" aria-hidden="true">
                      inventory_2
                    </span>
                    <p className="text-sm font-medium text-[#222222]">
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
                const isDraft = product.status === 'draft' || product.status === 'pending'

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
                        aria-label={`Chọn sản phẩm ${product.title}`}
                        className="w-4 h-4 rounded border-[#cfc4c5] accent-[#E46E2E] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
                      />
                    </td>

                    {/* Product Details Column */}
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-lg bg-[#efeeea] border border-[#E5E5E0] overflow-hidden shrink-0 relative">
                          <img
                            src={product.image}
                            alt={product.title}
                            loading="lazy"
                            decoding="async"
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
                              className="text-sm font-semibold text-[#1b1c1a] hover:text-[#E46E2E] transition-colors truncate text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E] rounded"
                              title={product.title}
                            >
                              {product.title}
                            </button>
                            {product.statusNotice && (
                              <span
                                className="material-symbols-outlined text-[16px] text-[#ba1a1a] shrink-0"
                                title={product.statusNotice}
                                aria-label={product.statusNotice}
                              >
                                warning
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-[#525252] tabular-nums whitespace-nowrap mt-0.5">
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
                            <Badge
                              variant={
                                product.seller.tier === 'Escrow Bonded'
                                  ? 'success'
                                  : product.seller.tier === 'KYC Review'
                                  ? 'destructive'
                                  : 'secondary'
                              }
                              className="rounded-md px-2 py-0.5 font-medium"
                            >
                              {product.seller.tier}
                            </Badge>
                          )}
                        </div>
                        <span className="text-xs text-[#525252] tabular-nums mt-0.5">
                          {product.seller?.handle}
                          {product.seller?.sub && ` • ${product.seller.sub}`}
                        </span>
                      </div>
                    </td>

                    {/* Category Column */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <Badge variant="secondary" className="rounded-md px-2.5 py-1 text-xs font-medium text-[#222222]">
                        {product.category}
                      </Badge>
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
                                  : 'text-[#c25419]'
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
                              : 'text-[#525252]'
                          }`}
                        >
                          {product.priceSubText}
                        </span>
                      </div>
                    </td>

                    {/* Status Column */}
                    <td className="py-3.5 px-3 text-center whitespace-nowrap">
                      <Badge
                        variant={
                          product.status === 'active'
                            ? 'success'
                            : isDraft
                            ? 'secondary'
                            : 'destructive'
                        }
                        className="px-3 py-1 text-xs font-semibold gap-1.5"
                        title={product.statusNotice || undefined}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            product.status === 'active'
                              ? 'bg-[#16a34a]'
                              : isDraft
                              ? 'bg-[#525252]'
                              : 'bg-[#ba1a1a]'
                          }`}
                          aria-hidden="true"
                        ></span>
                        {product.statusLabel}
                      </Badge>
                    </td>

                    {/* Type Column */}
                    <td className="py-3.5 px-3 text-center whitespace-nowrap">
                      <Badge
                        variant={isAuction ? 'warm' : 'secondary'}
                        className="rounded-md px-2.5 py-1 text-xs font-medium gap-1.5"
                      >
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          {isAuction ? 'gavel' : 'sell'}
                        </span>
                        {product.typeLabel}
                      </Badge>
                    </td>

                    {/* Actions Column */}
                    <td className="py-3.5 pl-3 pr-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onViewDetails(product)}
                          className="w-8 h-8 rounded-md text-[#434343] hover:text-[#222222] hover:bg-[#efeeea]"
                          title="Xem chi tiết"
                          aria-label={`Xem chi tiết ${product.title}`}
                        >
                          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                            visibility
                          </span>
                        </Button>

                        {isInactive && onAuditProduct && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => onAuditProduct(product)}
                            className="w-8 h-8 rounded-md text-[#c25419] hover:bg-[#fff3ec]"
                            title="Kiểm định / Xác thực lô hàng"
                            aria-label={`Kiểm định và xác thực ${product.title}`}
                          >
                            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                              verified_user
                            </span>
                          </Button>
                        )}

                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onEditProduct(product)}
                          className="w-8 h-8 rounded-md text-[#434343] hover:text-[#222222] hover:bg-[#efeeea]"
                          title="Chỉnh Sửa Sản Phẩm"
                          aria-label={`Chỉnh sửa ${product.title}`}
                        >
                          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                            edit
                          </span>
                        </Button>

                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onToggleSuspend(product)}
                          className={`w-8 h-8 rounded-md ${
                            isInactive
                              ? 'text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800'
                              : 'text-[#434343] hover:text-[#ba1a1a] hover:bg-[#ffdad6]'
                          }`}
                          title={
                            isInactive
                              ? 'Kích Hoạt / Mở Khóa'
                              : 'Tạm Khóa Sản Phẩm'
                          }
                          aria-label={
                            isInactive
                              ? `Kích hoạt hoặc mở khóa ${product.title}`
                              : `Tạm khóa ${product.title}`
                          }
                        >
                          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                            {isInactive ? 'lock_open' : 'block'}
                          </span>
                        </Button>

                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onDeleteProduct?.(product)}
                          className="w-8 h-8 rounded-md text-[#434343] hover:text-[#ba1a1a] hover:bg-[#ffdad6]"
                          title="Xóa Sản Phẩm"
                          aria-label={`Xóa sản phẩm ${product.title}`}
                        >
                          <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                            delete
                          </span>
                        </Button>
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
      <nav
        aria-label="Phân trang danh sách sản phẩm"
        className="p-3 sm:p-4 bg-white border-t border-[#E5E5E0] rounded-b-2xl flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#434343]"
      >
        <div className="flex items-center gap-2.5 flex-wrap justify-center sm:justify-start" aria-live="polite">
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
          <span className="text-[#737373]" aria-hidden="true">•</span>
          <span>
            Đã chọn:{' '}
            <span className="text-[#222222] font-semibold">
              {selectedIds.length}
            </span>{' '}
            sản phẩm
          </span>
          <span className="text-[#737373]" aria-hidden="true">•</span>
          <div className="flex items-center gap-1.5">
            <span>Số dòng:</span>
            <Select
              id="rows-per-page-select"
              ariaLabel="Số dòng hiển thị mỗi trang"
              size="sm"
              value={String(rowsPerPage)}
              onValueChange={(val) =>
                onRowsPerPageChange && onRowsPerPageChange(Number(val))
              }
              options={ROWS_PER_PAGE_OPTIONS}
              searchable={false}
              className="w-28"
              triggerClassName="h-8 bg-[#FAF9F5] border-[#E5E5E0] text-xs font-semibold text-[#222222]"
              contentClassName="bottom-full mb-1.5 mt-0"
            />
          </div>
        </div>

        {/* Page Nav Buttons */}
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="xs"
            disabled={currentPage <= 1}
            onClick={() => onPageChange && onPageChange(currentPage - 1)}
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
                <span key={item} className="px-1.5 text-[#525252]" aria-hidden="true">
                  ...
                </span>
              ) : (
                <Button
                  key={item}
                  variant={item === currentPage ? 'brand' : 'outline'}
                  size="xs"
                  onClick={() => onPageChange && onPageChange(item)}
                  aria-label={`Trang ${item}`}
                  aria-current={item === currentPage ? 'page' : undefined}
                  className={`w-8 h-8 p-0 rounded-md font-medium ${
                    item === currentPage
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
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange && onPageChange(currentPage + 1)}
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
