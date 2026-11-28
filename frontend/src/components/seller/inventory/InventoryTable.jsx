import { useState } from 'react'
import Icon from '../../common/Icon'
import { formatVND } from '../../../utils/currency'
import { navigate } from '../../../utils/navigation'
import { toSellerEditProductPath } from '../../../utils/productSlug'
import { getAvailableStock } from '../../../api/seller/inventory'

export function InventoryTable({
  products = [],
  selectedIds = [],
  onToggleSelect,
  onSelectAll,
  onInlineStockChange,
  onOpenAdjustModal,
  onClearFilters,
  isLoading = false,
  error = null,
  onRetry,
}) {
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 8

  const totalPages = Math.ceil(products.length / itemsPerPage) || 1
  const safePage = Math.min(currentPage, totalPages)
  const paginatedProducts = products.slice(
    (safePage - 1) * itemsPerPage,
    safePage * itemsPerPage
  )

  const isAllSelected =
    paginatedProducts.length > 0 &&
    paginatedProducts.every((p) => selectedIds.includes(p.skuId || p.id))

  const handleSelectAllOnPage = () => {
    const pageIds = paginatedProducts.map((p) => p.skuId || p.id)
    if (isAllSelected) {
      onSelectAll(selectedIds.filter((id) => !pageIds.includes(id)))
    } else {
      onSelectAll(Array.from(new Set([...selectedIds, ...pageIds])))
    }
  }

  const renderStockBadge = (available, threshold) => {
    if (available === 0) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
          Hết hàng
        </span>
      )
    }
    if (available <= threshold) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
          Cảnh báo sắp hết
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
        Ổn định ({available})
      </span>
    )
  }

  return (
    <div className="bg-white border border-[#E5E2DA] rounded-2xl shadow-sm overflow-hidden">
      {/* Table Container */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[960px] text-sm">
          <thead>
            <tr className="border-b border-[#E5E2DA] bg-[#FAF9F5] text-xs font-semibold text-[#555555] uppercase tracking-wide">
              <th className="py-4 pl-4 pr-2 w-10">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={handleSelectAllOnPage}
                  aria-label="Chọn tất cả sản phẩm trên trang"
                  className="rounded border-[#DDD8CE] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer size-4"
                />
              </th>
              <th className="py-4 px-3 min-w-[260px] whitespace-nowrap">Sản phẩm / Mã SKU</th>
              <th className="py-4 px-3 whitespace-nowrap">Đơn giá</th>
              <th className="py-4 px-3 whitespace-nowrap">Trạng thái kho</th>
              <th className="py-4 px-3 text-center whitespace-nowrap">Tồn thực tế</th>
              <th className="py-4 px-3 text-center whitespace-nowrap">Đang giữ</th>
              <th className="py-4 px-3 text-center whitespace-nowrap">Ngưỡng cảnh báo</th>
              <th className="py-4 px-3 text-right whitespace-nowrap">Giá trị tồn kho</th>
              <th className="py-4 pr-4 pl-3 text-right whitespace-nowrap">Thao tác</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#F0ECE1]">
            {isLoading && paginatedProducts.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-[#737373]">
                  <div className="w-7 h-7 border-2 border-[#E46E2E] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                  <div className="text-xs font-medium text-[#666666]">
                    Đang tải dữ liệu tồn kho từ máy chủ...
                  </div>
                </td>
              </tr>
            ) : error && paginatedProducts.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-[#737373]">
                  <Icon name="cloud_off" className="size-10 text-rose-400 mx-auto mb-2" />
                  <div className="text-sm font-semibold text-[#1A1A1A]">
                    Không thể tải dữ liệu tồn kho
                  </div>
                  <p className="text-xs text-[#888888] mt-1 max-w-md mx-auto">{error}</p>
                  {onRetry && (
                    <button
                      type="button"
                      onClick={onRetry}
                      className="mt-3 px-3.5 py-1.5 text-xs font-medium text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition-colors cursor-pointer"
                    >
                      Thử tải lại
                    </button>
                  )}
                </td>
              </tr>
            ) : paginatedProducts.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-12 text-center text-[#737373]">
                  <Icon name="inventory" className="size-10 text-[#CCCCCC] mx-auto mb-2" />
                  <div className="text-sm font-semibold text-[#1A1A1A]">
                    Không tìm thấy dữ liệu tồn kho
                  </div>
                  <p className="text-xs text-[#888888] mt-1 max-w-sm mx-auto">
                    Không có mặt hàng nào khớp với bộ lọc hoặc từ khóa tìm kiếm hiện tại.
                  </p>
                  {onClearFilters && (
                    <button
                      type="button"
                      onClick={onClearFilters}
                      className="mt-3 px-3.5 py-1.5 text-xs font-medium text-[#E46E2E] bg-orange-50 hover:bg-orange-100 rounded-lg transition-colors cursor-pointer"
                    >
                      Đặt lại tất cả bộ lọc
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              paginatedProducts.map((product) => {
                const rowId = product.skuId || product.id
                const isSelected = selectedIds.includes(rowId)
                const onHand = Number(product.quantityOnHand ?? product.stock) || 0
                const reserved = Number(product.quantityReserved) || 0
                const available = getAvailableStock(product)
                const threshold = Number(product.lowStockThreshold) || 5
                const price = Number(product.displayPrice || product.price) || 0
                const valuation = onHand * price
                const editTargetId = product.productId || rowId

                return (
                  <tr
                    key={rowId}
                    className={`hover:bg-[#FFFBF7]/60 transition-colors ${
                      isSelected ? 'bg-orange-50/40' : ''
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="py-3 pl-4 pr-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelect(rowId)}
                        aria-label={`Chọn ${product.name}`}
                        className="rounded border-[#DDD8CE] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer"
                      />
                    </td>

                    {/* Product & SKU */}
                    <td className="py-4 px-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={
                            product.thumbnail ||
                            product.images?.[0] ||
                            'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=120&q=80'
                          }
                          alt={product.name}
                          loading="lazy"
                          decoding="async"
                          className="w-12 h-12 object-cover rounded-lg border border-[#E5E2DA] shrink-0 bg-[#FAF9F5]"
                        />
                        <div className="min-w-0 max-w-[260px]">
                          <div
                            className="text-sm font-semibold text-[#1A1A1A] hover:text-[#E46E2E] cursor-pointer truncate transition-colors"
                            onClick={() => navigate(toSellerEditProductPath(product.name, editTargetId))}
                            title={product.name}
                          >
                            {product.name}
                          </div>
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-stone-800 bg-[#F4F2EB] px-2 py-0.5 rounded border border-[#DCD7CA] whitespace-nowrap shadow-2xs">
                              <span className="text-[10px] text-stone-400 font-sans font-bold">SKU:</span>
                              <span>{product.sku || 'CHƯA-CÓ-SKU'}</span>
                            </span>
                            {product.variantName && (
                              <span className="text-xs text-[#666666] truncate">
                                • {product.variantName}
                              </span>
                            )}
                            <span className="text-xs text-[#737373] truncate">
                              • {product.category || 'Chung'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Unit Price */}
                    <td className="py-4 px-3 text-[15px] font-bold text-[#1A1A1A] tabular-nums whitespace-nowrap">
                      {formatVND(price)}
                    </td>

                    {/* Stock Status Badge */}
                    <td className="py-4 px-3 whitespace-nowrap">{renderStockBadge(available, threshold)}</td>

                    {/* Quantity On Hand Inline Stepper */}
                    <td className="py-3 px-3 text-center">
                      <div className="inline-flex items-center border border-[#DDD8CE] rounded-lg bg-[#FAF9F5] overflow-hidden shadow-2xs">
                        <button
                          type="button"
                          onClick={() => onInlineStockChange(rowId, Math.max(0, onHand - 1))}
                          disabled={onHand <= 0}
                          aria-label={`Giảm tồn kho cho ${product.name}`}
                          className="px-2 py-1 text-[#666666] hover:bg-white hover:text-[#1A1A1A] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          title="Giảm 1 đơn vị"
                        >
                          <Icon name="remove" className="size-3.5" />
                        </button>

                        <input
                          type="number"
                          min="0"
                          value={onHand}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10)
                            if (!isNaN(val) && val >= 0) {
                              onInlineStockChange(rowId, val)
                            }
                          }}
                          aria-label={`Tồn kho hiện tại của ${product.name}`}
                          className="w-12 text-center text-xs font-bold text-[#1A1A1A] bg-transparent py-1 border-x border-[#DDD8CE] focus:bg-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />

                        <button
                          type="button"
                          onClick={() => onInlineStockChange(rowId, onHand + 1)}
                          aria-label={`Tăng tồn kho cho ${product.name}`}
                          className="px-2 py-1 text-[#666666] hover:bg-white hover:text-[#1A1A1A] transition-colors cursor-pointer"
                          title="Tăng 1 đơn vị"
                        >
                          <Icon name="add" className="size-3.5" />
                        </button>
                      </div>
                    </td>

                    {/* Quantity Reserved */}
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-flex items-center justify-center min-w-[2.25rem] px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums border ${
                          reserved > 0
                            ? 'bg-sky-50 text-sky-800 border-sky-200'
                            : 'bg-[#FAF9F5] text-[#737373] border-[#E5E2DA]'
                        }`}
                        title="Số lượng đang giữ cho đơn hàng / phiên đấu giá"
                      >
                        {reserved}
                      </span>
                    </td>

                    {/* Low Stock Threshold */}
                    <td className="py-3 px-3 text-center">
                      <span className="inline-flex items-center gap-1 text-xs text-[#666666] bg-[#FAF9F5] px-2 py-0.5 rounded border border-[#E5E2DA] tabular-nums">
                        <Icon name="notifications_active" className="size-3 text-amber-600" />
                        <span>≤ {threshold}</span>
                      </span>
                    </td>

                    {/* Inventory Value */}
                    <td className="py-4 px-3 text-right text-[15px] font-bold text-[#1A1A1A] tabular-nums whitespace-nowrap">
                      {formatVND(valuation)}
                    </td>

                    {/* Action Buttons */}
                    <td className="py-4 pr-4 pl-3 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenAdjustModal(product)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-[13px] font-semibold text-[#E46E2E] bg-orange-50 hover:bg-orange-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          title="Điều chỉnh tồn kho kèm lý do kiểm kê"
                        >
                          <Icon name="tune" className="size-3.5" />
                          <span>Điều chỉnh</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => navigate(toSellerEditProductPath(product.name, editTargetId))}
                          className="p-1 text-[#737373] hover:text-[#1A1A1A] hover:bg-[#FAF9F5] rounded-lg transition-colors cursor-pointer"
                          title="Chỉnh sửa thông tin sản phẩm"
                        >
                          <Icon name="edit" className="size-4" />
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

      {/* Pagination Footer */}
      {products.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-t border-[#E5E2DA] bg-[#FAF9F5]">
          <div className="text-xs text-[#737373]">
            Hiển thị{' '}
            <span className="font-semibold text-[#1A1A1A]">
              {(safePage - 1) * itemsPerPage + 1}
            </span>{' '}
            đến{' '}
            <span className="font-semibold text-[#1A1A1A]">
              {Math.min(safePage * itemsPerPage, products.length)}
            </span>{' '}
            trong tổng số <span className="font-semibold text-[#1A1A1A]">{products.length}</span> mã SKU
          </div>

          <div className="flex items-center gap-1.5 self-end sm:self-auto">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="p-1.5 text-xs text-[#444444] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Trang trước"
            >
              <Icon name="chevron_left" className="size-4" />
            </button>

            <span className="text-xs font-medium text-[#333333] px-2">
              Trang {safePage} / {totalPages}
            </span>

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 text-xs text-[#444444] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Trang tiếp"
            >
              <Icon name="chevron_right" className="size-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
