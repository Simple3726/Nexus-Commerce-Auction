import { useState } from 'react'
import Icon from '../../common/Icon'
import { formatVND } from '../../../utils/currency'
import { navigate } from '../../../utils/navigation'
import { ProductsTableSkeleton } from './SellerProductsSkeleton'

export function ProductsTable({
  products,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onToggleStatus,
  onEditProduct,
  onDeleteProduct,
  onBulkDelete,
  onBulkUpdateStatus,
  onClearFilters,
  isLoading = false,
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

  // Stock status styling
  const getStockBadge = (stock, threshold) => {
    if (stock === 0) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200/80 shadow-2xs">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
          Out of stock (0)
        </span>
      )
    }
    if (stock <= threshold) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200/80 shadow-2xs">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
          Low stock ({stock})
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200/80 shadow-2xs">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        {stock} in stock
      </span>
    )
  }

  return (
    <div className="bg-white border border-[#E5E2DA] rounded-xl shadow-xs overflow-hidden flex flex-col">
      {/* Bulk Selection Action Floating Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-[#1A1A1A] text-white px-4 py-2.5 m-3 rounded-lg border border-neutral-700 shadow-md flex flex-wrap items-center justify-between gap-3 text-xs animate-fadeIn">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-white bg-[#E46E2E] px-2 py-0.5 rounded-full text-[11px] shadow-xs">
              {selectedIds.length}
            </span>
            <span className="font-medium text-neutral-200">products selected</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => onBulkUpdateStatus(selectedIds, 'ACTIVE')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-medium transition-all shadow-xs cursor-pointer active:scale-95"
            >
              Set to Active
            </button>
            <button
              type="button"
              onClick={() => onBulkUpdateStatus(selectedIds, 'DRAFT')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#333333] hover:bg-[#444444] text-white rounded-lg font-medium border border-neutral-600 transition-all shadow-xs cursor-pointer active:scale-95"
            >
              Set to Draft
            </button>
            <button
              type="button"
              onClick={() => onBulkDelete(selectedIds)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg font-medium transition-all shadow-xs cursor-pointer active:scale-95"
            >
              Delete ({selectedIds.length})
            </button>
            <button
              type="button"
              onClick={() => onSelectAll([])}
              className="px-2 py-1 text-neutral-400 hover:text-white underline cursor-pointer text-xs"
            >
              Deselect
            </button>
          </div>
        </div>
      )}

      {/* Main Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs sm:text-sm border-collapse">
          <thead>
            <tr className="border-b border-[#E5E2DA] bg-[#FAF9F5]/80 text-[11px] sm:text-xs font-semibold text-[#666666] uppercase tracking-wider">
              <th className="py-3 px-4 w-10 text-center">
                <input
                  type="checkbox"
                  aria-label="Select all products on page"
                  checked={isAllSelected}
                  onChange={handleSelectAllOnPage}
                  className="rounded border-[#DDD8CE] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer size-4"
                />
              </th>
              <th className="py-3 px-3 min-w-[280px]">Product</th>
              <th className="py-3 px-3">Format</th>
              <th className="py-3 px-3">Price / Current Bid</th>
              <th className="py-3 px-3">Stock</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#EFECE6]">
            {isLoading ? (
              <ProductsTableSkeleton rows={itemsPerPage} />
            ) : paginatedProducts.length === 0 ? (
              <tr>
                <td colSpan="7" className="py-14 px-4 text-center">
                  <div className="flex flex-col items-center justify-center max-w-sm mx-auto">
                    <div className="w-12 h-12 rounded-full bg-[#FAF9F5] border border-[#E5E2DA] flex items-center justify-center text-[#888888] mb-3">
                      <Icon name="inventory_2" className="size-6" />
                    </div>
                    <h3 className="text-base font-bold text-[#222222]">
                      No products found
                    </h3>
                    <p className="text-xs text-[#777777] mt-1 mb-4">
                      Try adjusting your search terms or clearing filters to view all products.
                    </p>
                    {onClearFilters && (
                      <button
                        type="button"
                        onClick={onClearFilters}
                        className="px-4 py-2 text-xs font-semibold bg-[#222222] hover:bg-[#333333] text-white rounded-lg transition cursor-pointer"
                      >
                        Clear all filters
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              paginatedProducts.map((product) => {
                const isSelected = selectedIds.includes(product.id)
                return (
                  <tr
                    key={product.id}
                    className={`transition-colors hover:bg-[#FAF9F5]/70 ${
                      isSelected ? 'bg-orange-50/40' : ''
                    }`}
                  >
                    {/* Checkbox */}
                    <td className="py-3.5 px-4 text-center">
                      <input
                        type="checkbox"
                        aria-label={`Select product ${product.name}`}
                        checked={isSelected}
                        onChange={() => onToggleSelect(product.id)}
                        className="rounded border-[#CCCCCC] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer size-4"
                      />
                    </td>

                    {/* Product Info */}
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={product.thumbnail}
                          alt={product.name}
                          loading="lazy"
                          decoding="async"
                          className="w-12 h-12 object-cover rounded-lg border border-[#E5E2DA] shrink-0 bg-neutral-100 transition-opacity duration-300"
                          onError={(e) => {
                            e.target.onerror = null
                            e.target.src =
                              'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="%23cccccc" stroke-width="1.5"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>'
                          }}
                        />
                        <div className="flex flex-col min-w-0">
                          <span
                            onClick={() => navigate(`/products/${product.id}`)}
                            className="font-semibold text-[#1A1A1A] hover:text-[#E46E2E] line-clamp-1 cursor-pointer transition-colors"
                            title={product.name}
                          >
                            {product.name}
                          </span>
                          <div className="flex items-center gap-2 mt-0.5 text-[11px] text-[#737373]">
                            <span className="font-mono bg-[#FAF9F5] px-1.5 py-0.2 rounded border border-[#E5E2DA]">
                              {product.sku}
                            </span>
                            <span>•</span>
                            <span>{product.category}</span>
                            <span>•</span>
                            <span className="font-medium text-[#444444]">
                              {product.condition}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Type Badge */}
                    <td className="py-3 px-3 whitespace-nowrap">
                      {product.isAuctionEnabled ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-orange-50 text-[#C85A1B] border border-orange-200/80 shadow-2xs">
                          <Icon name="gavel" className="size-3.5" />
                          Live Auction
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#F5F3ED] text-[#444444] border border-[#E5E2DA] shadow-2xs">
                          <Icon name="storefront" className="size-3.5" />
                          Fixed Price
                        </span>
                      )}
                    </td>

                    {/* Price / Bidding */}
                    <td className="py-3 px-3 whitespace-nowrap">
                      {product.isAuctionEnabled ? (
                        <div className="flex flex-col">
                          <span className="font-bold text-[#E46E2E]">
                            {formatVND(product.currentBid || product.displayPrice)}
                          </span>
                          <span className="text-[11px] text-[#888888]">
                            Starting: {formatVND(product.displayPrice)} ({product.bidCount || 0} bids)
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-col">
                          <span className="font-bold text-[#1A1A1A]">
                            {formatVND(product.displayPrice)}
                          </span>
                          {product.compareAtPrice && (
                            <span className="text-[11px] text-[#999999] line-through">
                              {formatVND(product.compareAtPrice)}
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Stock status */}
                    <td className="py-3 px-3 whitespace-nowrap">
                      {getStockBadge(product.stock, product.lowStockThreshold)}
                    </td>

                    {/* Status Pill */}
                    <td className="py-3 px-3 whitespace-nowrap">
                      {product.status === 'ACTIVE' ? (
                        <button
                          type="button"
                          onClick={() => onToggleStatus(product.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200/80 hover:bg-emerald-100/80 transition-all shadow-2xs cursor-pointer active:scale-95"
                          title="Click to set to Draft"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                          Active
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onToggleStatus(product.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-neutral-100 text-neutral-700 border border-neutral-300/80 hover:bg-neutral-200/80 transition-all shadow-2xs cursor-pointer active:scale-95"
                          title="Click to set to Active"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-neutral-500" />
                          Draft
                        </button>
                      )}
                    </td>

                    {/* Action buttons */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {/* View in Storefront */}
                        <button
                          type="button"
                          onClick={() => navigate(`/products/${product.id}`)}
                          className="p-1.5 text-[#666666] hover:text-[#222222] hover:bg-[#FAF9F5] border border-transparent hover:border-[#E5E2DA] rounded-lg transition-colors cursor-pointer"
                          title="View in storefront"
                        >
                          <Icon name="visibility" className="size-4" />
                        </button>

                        {/* Edit Product */}
                        <button
                          type="button"
                          onClick={() => {
                            if (onEditProduct) {
                              onEditProduct(product)
                            } else {
                              navigate(`/seller/product/create?id=${product.id}&mode=edit`)
                            }
                          }}
                          className="p-1.5 text-[#666666] hover:text-[#E46E2E] hover:bg-orange-50 border border-transparent hover:border-orange-200/80 rounded-lg transition-colors cursor-pointer"
                          title="Edit product"
                        >
                          <Icon name="edit" className="size-4" />
                        </button>

                        {/* Delete Product */}
                        <button
                          type="button"
                          onClick={() => onDeleteProduct(product)}
                          className="p-1.5 text-[#888888] hover:text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200/80 rounded-lg transition-colors cursor-pointer"
                          title="Delete product"
                        >
                          <Icon name="delete" className="size-4" />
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

      {/* Pagination Bar */}
      {!isLoading && products.length > 0 && (
        <div className="px-5 py-3 border-t border-[#E5E2DA] bg-[#FAF9F5]/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#666666]">
          <span>
            Showing{' '}
            <span className="font-semibold text-[#222222]">
              {Math.min((currentPage - 1) * itemsPerPage + 1, products.length)}
            </span>{' '}
            -{' '}
            <span className="font-semibold text-[#222222]">
              {Math.min(currentPage * itemsPerPage, products.length)}
            </span>{' '}
            of{' '}
            <span className="font-semibold text-[#222222]">
              {products.length}
            </span>{' '}
            products
          </span>

          <div className="flex items-center gap-1.5 self-center sm:self-auto">
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 border border-[#E5E2DA] rounded-lg bg-white hover:bg-[#FAF9F5] text-xs font-medium text-[#444444] shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              Previous
            </button>

            {Array.from({ length: totalPages }).map((_, i) => {
              const pageNum = i + 1
              return (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => setCurrentPage(pageNum)}
                  className={`w-8 h-8 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    currentPage === pageNum
                      ? 'bg-[#E46E2E] text-white shadow-xs'
                      : 'border border-[#E5E2DA] bg-white hover:bg-[#FAF9F5] text-[#444444] shadow-2xs'
                  }`}
                >
                  {pageNum}
                </button>
              )
            })}

            <button
              type="button"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 border border-[#E5E2DA] rounded-lg bg-white hover:bg-[#FAF9F5] text-xs font-medium text-[#444444] shadow-2xs disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
