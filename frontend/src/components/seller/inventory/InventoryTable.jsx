import { useState } from 'react'
import Icon from '../../common/Icon'
import { formatVND } from '../../../utils/currency'
import { navigate } from '../../../utils/navigation'

export function InventoryTable({
  products,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onInlineStockChange,
  onOpenAdjustModal,
  onClearFilters,
}) {
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 8

  const totalPages = Math.ceil(products.length / itemsPerPage) || 1
  const paginatedProducts = products.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  )

  const isAllSelected =
    paginatedProducts.length > 0 &&
    paginatedProducts.every((p) => selectedIds.includes(p.id))

  const handleSelectAllOnPage = () => {
    if (isAllSelected) {
      onSelectAll(
        selectedIds.filter((id) => !paginatedProducts.some((p) => p.id === id))
      )
    } else {
      const merged = Array.from(
        new Set([...selectedIds, ...paginatedProducts.map((p) => p.id)])
      )
      onSelectAll(merged)
    }
  }

  const renderStockBadge = (stock, threshold) => {
    if (stock === 0) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
          Hết hàng
        </span>
      )
    }
    if (stock <= threshold) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          Cảnh báo sắp hết
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        Ổn định ({stock})
      </span>
    )
  }

  return (
    <div className="bg-white border border-[#E5E2DA] rounded-xl shadow-xs overflow-hidden">
      {/* Table Container */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[800px]">
          <thead>
            <tr className="border-b border-[#E5E2DA] bg-[#FAF9F5] text-[11px] font-semibold text-[#737373] uppercase tracking-wider">
              <th className="py-3 pl-4 pr-2 w-10">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={handleSelectAllOnPage}
                  aria-label="Chọn tất cả sản phẩm trên trang"
                  className="rounded border-[#DDD8CE] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer"
                />
              </th>
              <th className="py-3 px-3">Sản phẩm / Mã SKU</th>
              <th className="py-3 px-3">Đơn giá</th>
              <th className="py-3 px-3">Trạng thái kho</th>
              <th className="py-3 px-3 text-center">Tồn kho khả dụng</th>
              <th className="py-3 px-3 text-center">Ngưỡng đặt lại</th>
              <th className="py-3 px-3 text-right">Giá trị tồn kho</th>
              <th className="py-3 pr-4 pl-3 text-right">Thao tác</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#F0ECE1] text-xs">
            {paginatedProducts.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-[#737373]">
                  <Icon
                    name="inventory"
                    className="size-10 text-[#CCCCCC] mx-auto mb-2"
                  />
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
                const isSelected = selectedIds.includes(product.id)
                const stock = Number(product.stock) || 0
                const threshold = Number(product.lowStockThreshold) || 5
                const price = Number(product.displayPrice || product.price) || 0
                const valuation = stock * price

                return (
                  <tr
                    key={product.id}
                    className={`hover:bg-[#FFFBF7]/60 transition-colors ${
                      isSelected ? 'bg-orange-50/40' : ''
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="py-3 pl-4 pr-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onToggleSelect(product.id)}
                        aria-label={`Chọn ${product.name}`}
                        className="rounded border-[#DDD8CE] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer"
                      />
                    </td>

                    {/* Product & SKU */}
                    <td className="py-3 px-3">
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
                          className="w-10 h-10 object-cover rounded-lg border border-[#E5E2DA] shrink-0 bg-[#FAF9F5]"
                        />
                        <div className="min-w-0 max-w-[240px]">
                          <div
                            className="font-semibold text-[#1A1A1A] hover:text-[#E46E2E] cursor-pointer truncate transition-colors"
                            onClick={() => navigate(`/seller/product/edit/${product.id}`)}
                            title={product.name}
                          >
                            {product.name}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className="font-mono text-[11px] text-[#737373] bg-[#FAF9F5] px-1.5 py-0.2 rounded border border-[#E5E2DA]">
                              {product.sku || 'CHƯA-CÓ-SKU'}
                            </span>
                            <span className="text-[11px] text-[#888888] truncate">
                              • {product.category || 'Chung'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Unit Price */}
                    <td className="py-3 px-3 font-medium text-[#1A1A1A]">
                      {formatVND(price)}
                    </td>

                    {/* Stock Status Badge */}
                    <td className="py-3 px-3">
                      {renderStockBadge(stock, threshold)}
                    </td>

                    {/* Available Stock Inline Stepper */}
                    <td className="py-3 px-3 text-center">
                      <div className="inline-flex items-center border border-[#DDD8CE] rounded-lg bg-[#FAF9F5] overflow-hidden shadow-2xs">
                        <button
                          type="button"
                          onClick={() => onInlineStockChange(product.id, Math.max(0, stock - 1))}
                          disabled={stock <= 0}
                          aria-label={`Giảm tồn kho cho ${product.name}`}
                          className="px-2 py-1 text-[#666666] hover:bg-white hover:text-[#1A1A1A] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          title="Giảm 1 đơn vị"
                        >
                          <Icon name="remove" className="size-3.5" />
                        </button>

                        <input
                          type="number"
                          min="0"
                          value={stock}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10)
                            if (!isNaN(val) && val >= 0) {
                              onInlineStockChange(product.id, val)
                            }
                          }}
                          aria-label={`Tồn kho hiện tại của ${product.name}`}
                          className="w-12 text-center text-xs font-bold text-[#1A1A1A] bg-transparent py-1 border-x border-[#DDD8CE] focus:bg-white focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />

                        <button
                          type="button"
                          onClick={() => onInlineStockChange(product.id, stock + 1)}
                          aria-label={`Tăng tồn kho cho ${product.name}`}
                          className="px-2 py-1 text-[#666666] hover:bg-white hover:text-[#1A1A1A] transition-colors cursor-pointer"
                          title="Tăng 1 đơn vị"
                        >
                          <Icon name="add" className="size-3.5" />
                        </button>
                      </div>
                    </td>

                    {/* Low Stock Threshold (Reorder point) */}
                    <td className="py-3 px-3 text-center">
                      <span className="inline-flex items-center gap-1 text-xs text-[#666666] bg-[#FAF9F5] px-2 py-0.5 rounded border border-[#E5E2DA]">
                        <Icon name="notifications_active" className="size-3 text-amber-600" />
                        <span>≤ {threshold}</span>
                      </span>
                    </td>

                    {/* Inventory Value */}
                    <td className="py-3 px-3 text-right font-medium text-[#1A1A1A]">
                      {formatVND(valuation)}
                    </td>

                    {/* Action Buttons */}
                    <td className="py-3 pr-4 pl-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenAdjustModal(product)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#E46E2E] bg-orange-50 hover:bg-orange-100 rounded-lg transition-colors cursor-pointer"
                          title="Điều chỉnh tồn kho kèm lý do kiểm kê"
                        >
                          <Icon name="tune" className="size-3.5" />
                          <span>Điều chỉnh</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => navigate(`/seller/product/edit/${product.id}`)}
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
              {products.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}
            </span>{' '}
            đến{' '}
            <span className="font-semibold text-[#1A1A1A]">
              {Math.min(currentPage * itemsPerPage, products.length)}
            </span>{' '}
            trong tổng số <span className="font-semibold text-[#1A1A1A]">{products.length}</span> mã SKU
          </div>

          <div className="flex items-center gap-1.5 self-end sm:self-auto">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="p-1.5 text-xs text-[#444444] bg-white hover:bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Trang trước"
            >
              <Icon name="chevron_left" className="size-4" />
            </button>

            <span className="text-xs font-medium text-[#333333] px-2">
              Trang {currentPage} / {totalPages}
            </span>

            <button
              type="button"
              disabled={currentPage >= totalPages}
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
