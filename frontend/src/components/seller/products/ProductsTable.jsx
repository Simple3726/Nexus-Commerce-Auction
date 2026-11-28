/*  */import { Suspense, lazy, useState, useEffect, Fragment } from 'react'
import Icon from '../../common/Icon'
import { Button, Card, Select } from '../../ui'
import { formatVND } from '../../../utils/currency'
import { navigate } from '../../../utils/navigation'
import { getProductVariants, getFulfillmentInventory } from '../../../api/seller/products'
import { getProductReviewSummary, formatRatingNoRound } from '../../../api/reviews'
import { isUuid, toSellerEditProductPath } from '../../../utils/productSlug'

const ManageVariantsModal = lazy(() =>
  import('./ManageVariantsModal').then((m) => ({
    default: m.ManageVariantsModal,
  }))
)
const ProductReviewsDetailModal = lazy(() =>
  import('./ProductReviewsDetailModal').then((m) => ({
    default: m.ProductReviewsDetailModal,
  }))
)

const PAGE_SIZE_OPTIONS = [
  { value: '8', label: '8 / trang' },
  { value: '10', label: '10 / trang' },
  { value: '20', label: '20 / trang' },
  { value: '50', label: '50 / trang' },
]

function buildPageNumbers(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }
  const pages = [1]
  if (current > 3) pages.push('ellipsis-left')
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)
  for (let p = start; p <= end; p += 1) {
    pages.push(p)
  }
  if (current < total - 2) pages.push('ellipsis-right')
  pages.push(total)
  return pages
}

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
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const [expandedRowIds, setExpandedRowIds] = useState([])
  const [loadedVariantsMap, setLoadedVariantsMap] = useState({})
  const [managingVariantProduct, setManagingVariantProduct] = useState(null)
  const [reviewSummaryMap, setReviewSummaryMap] = useState({})
  const [reviewDetailProduct, setReviewDetailProduct] = useState(null)
  const [copiedSku, setCopiedSku] = useState(null)

  const handleCopySku = (sku, e) => {
    e?.stopPropagation?.()
    if (!sku) return
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(sku).catch(() => {})
    }
    setCopiedSku(sku)
    setTimeout(() => {
      setCopiedSku((prev) => (prev === sku ? null : prev))
    }, 2000)
  }

  const toggleRowExpanded = async (id) => {
    const isExpanding = !expandedRowIds.includes(id)
    setExpandedRowIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
    if (isExpanding) {
      const targetProd = products.find((p) => p.id === id)
      if (targetProd && (!Array.isArray(targetProd.variants) || targetProd.variants.length === 0) && !loadedVariantsMap[id]) {
        try {
          const vars = await getProductVariants(id, { productImages: targetProd.images })
          if (Array.isArray(vars) && vars.length > 0) {
            const liveInvResults = await Promise.allSettled(
              vars.map((v) =>
                v.id ? getFulfillmentInventory(v.id) : Promise.resolve(null)
              )
            )
            const syncedVars = vars.map((v, idx) => {
              const res = liveInvResults[idx]
              const qty =
                res?.status === 'fulfilled' && res.value
                  ? res.value.quantity_available ?? res.value.quantityAvailable
                  : undefined
              if (qty !== undefined && qty !== null && !isNaN(Number(qty))) {
                const liveQty = Math.max(0, Number(qty))
                return { ...v, stock: liveQty, initialStock: liveQty, quantityAvailable: liveQty }
              }
              return v
            })
            setLoadedVariantsMap((prev) => ({ ...prev, [id]: syncedVars }))
          }
        } catch {
          // ignore
        }
      }
    }
  }

  const totalPages = Math.ceil(products.length / itemsPerPage) || 1
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages)
  const paginatedProducts = products.slice(
    (safeCurrentPage - 1) * itemsPerPage,
    safeCurrentPage * itemsPerPage
  )

  useEffect(() => {
    const isTestEnv =
      typeof navigator !== 'undefined' &&
      /jsdom/i.test(navigator.userAgent || '') &&
      !(typeof window !== 'undefined' && window.__TEST_ENABLE_REVIEWS_EFFECT__)
    if (isTestEnv) return

    const missingIds = paginatedProducts
      .map((p) => p?.id)
      .filter((id) => id && isUuid(id) && reviewSummaryMap[id] === undefined)

    if (missingIds.length === 0) return

    let cancelled = false
    Promise.all(
      missingIds.map((id) =>
        getProductReviewSummary(id)
          .then((summary) => [id, summary])
          .catch(() => [id, null])
      )
    ).then((entries) => {
      if (cancelled) return
      setReviewSummaryMap((prev) => {
        const next = { ...prev }
        entries.forEach(([id, summary]) => {
          next[id] = summary
        })
        return next
      })
    })

    return () => {
      cancelled = true
    }
  }, [paginatedProducts, reviewSummaryMap])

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
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-100 text-red-700 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" />
          Hết hàng (0)
        </span>
      )
    }
    if (stock <= threshold) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
          Sắp hết ({stock})
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
        Còn {stock} sp
      </span>
    )
  }

  return (
    <Card className="bg-white border-[#E5E2DA] rounded-2xl shadow-sm flex flex-col">
      {/* Bulk Selection Action Floating Bar */}
      {selectedIds.length > 0 && (
        <div
          role="region"
          aria-label="Thao tác hàng loạt sản phẩm đã chọn"
          className="bg-[#222222] text-white px-5 py-3 rounded-t-2xl flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm animate-fadeIn"
        >
          <div className="flex items-center gap-2">
            <span>Đã chọn</span>
            <span className="font-semibold text-[#E46E2E]">
              {selectedIds.length}
            </span>
            <span>sản phẩm</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              type="button"
              size="xs"
              onClick={() => onBulkUpdateStatus(selectedIds, 'ACTIVE')}
              className="bg-emerald-600 hover:bg-emerald-500 text-white"
            >
              Chuyển sang Đang bán
            </Button>
            <Button
              type="button"
              size="xs"
              onClick={() => onBulkUpdateStatus(selectedIds, 'DRAFT')}
              className="bg-amber-600 hover:bg-amber-500 text-white"
            >
              Chuyển sang Bản nháp
            </Button>
            <Button
              type="button"
              size="xs"
              onClick={() => onBulkUpdateStatus(selectedIds, 'INACTIVE')}
              className="bg-stone-600 hover:bg-stone-500 text-white"
            >
              Chuyển sang Ngừng bán
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="xs"
              onClick={() => onBulkDelete(selectedIds)}
              className="bg-red-600 hover:bg-red-500 text-white"
            >
              Xóa ({selectedIds.length})
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => onSelectAll([])}
              className="text-neutral-300 hover:text-white hover:bg-white/10 underline"
            >
              Bỏ chọn
            </Button>
          </div>
        </div>
      )}

      {/* Main Table */}
      <div className="overflow-x-auto">
        <table aria-label="Danh sách sản phẩm của người bán" className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-[#E5E2DA] bg-[#FAF9F5] text-xs font-semibold text-[#52525B] uppercase tracking-wide">
              <th scope="col" className="py-4 px-4 w-10 text-center">
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả sản phẩm trên trang"
                  checked={isAllSelected}
                  onChange={handleSelectAllOnPage}
                  className="rounded border-[#CCCCCC] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer size-4"
                />
              </th>
              <th scope="col" className="py-4 px-3 min-w-[300px] whitespace-nowrap">Sản phẩm</th>
              <th scope="col" className="py-4 px-3 whitespace-nowrap">Giá bán / Giá đấu</th>
              <th scope="col" className="py-4 px-3 whitespace-nowrap">Tồn kho</th>
              <th scope="col" className="py-4 px-3 whitespace-nowrap">Trạng thái</th>
              <th scope="col" className="py-4 px-3 whitespace-nowrap">Đánh giá</th>
              <th scope="col" className="py-4 px-4 text-right whitespace-nowrap">Thao tác</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#EFECE6]">
            {isLoading && paginatedProducts.length === 0 ? (
              <tr>
                <td colSpan="7" className="py-14 px-4 text-center">
                  <div role="status" aria-live="polite" className="flex flex-col items-center justify-center max-w-sm mx-auto">
                    <div className="w-12 h-12 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E] mb-3">
                      <Icon name="sync" aria-hidden="true" className="size-6 animate-spin" />
                    </div>
                    <h2 className="text-base font-bold text-[#222222]">
                      Đang tải danh sách sản phẩm...
                    </h2>
                    <p className="text-xs text-[#52525B] mt-1">
                      Hệ thống đang đồng bộ dữ liệu sản phẩm của shop, vui lòng chờ giây lát.
                    </p>
                  </div>
                </td>
              </tr>
            ) : paginatedProducts.length === 0 ? (
              <tr>
                <td colSpan="7" className="py-14 px-4 text-center">
                  <div className="flex flex-col items-center justify-center max-w-sm mx-auto">
                    <div className="w-12 h-12 rounded-full bg-[#FAF9F5] border border-[#E5E2DA] flex items-center justify-center text-[#52525B] mb-3">
                      <Icon name="inventory_2" aria-hidden="true" className="size-6" />
                    </div>
                    <h2 className="text-base font-bold text-[#222222]">
                      Không tìm thấy sản phẩm nào
                    </h2>
                    <p className="text-xs text-[#52525B] mt-1 mb-4">
                      Thử thay đổi từ khóa tìm kiếm hoặc xóa bộ lọc để xem toàn bộ danh sách sản phẩm.
                    </p>
                    {onClearFilters && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={onClearFilters}
                        className="text-xs font-semibold bg-[#222222] hover:bg-[#333333] text-white"
                      >
                        Xóa tất cả bộ lọc
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              paginatedProducts.map((product) => {
                const isSelected = selectedIds.includes(product.id)
                return (
                  <Fragment key={product.id}>
                    <tr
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
                          src={
                          product.thumbnail ||
                          product.primary_image_url ||
                          product.primaryImageUrl ||
                          (Array.isArray(product.images) && (
                            product.images.find((i) => i.isPrimary || i.is_primary)?.imageUrl ||
                            product.images.find((i) => i.isPrimary || i.is_primary)?.image_url ||
                            product.images.find((i) => i.isPrimary || i.is_primary)?.url ||
                            product.images[0]?.imageUrl ||
                            product.images[0]?.image_url ||
                            product.images[0]?.url
                          )) ||
                          'https://placehold.co/400x400?text=Nexus+Product'
                        }
                          alt={product.name}
                          loading="lazy"
                          decoding="async"
                          className="w-12 h-12 object-cover rounded-lg border border-[#E5E2DA] shrink-0 bg-neutral-100 transition-opacity duration-300"
                          onError={(e) => {
                            e.target.onerror = null
                            e.target.src =
                              'https://placehold.co/400x400?text=Nexus+Product'
                          }}
                        />
                        <div className="flex flex-col min-w-0">
                          <button
                            type="button"
                            onClick={() => navigate(`/seller/products/${product.id}`)}
                            className="text-left text-sm font-semibold text-[#1A1A1A] hover:text-[#E46E2E] line-clamp-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E] rounded"
                            title={product.name}
                          >
                            {product.name}
                          </button>
                          <div className="flex items-center gap-2 mt-1.5 text-xs text-[#52525B] flex-wrap">
                            <span
                              className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-stone-800 bg-[#F4F2EB] hover:bg-[#ECE8DD] px-2.5 py-0.5 rounded-md border border-[#DCD7CA] transition shadow-2xs whitespace-nowrap group/sku"
                              title={copiedSku === product.sku ? 'Đã sao chép!' : 'Mã SKU chính (nhấn để sao chép)'}
                            >
                              <Icon name="tag" aria-hidden="true" className="size-3 text-stone-500 shrink-0" />
                              <span className="select-all tracking-tight">{product.sku}</span>
                              <button
                                type="button"
                                onClick={(e) => handleCopySku(product.sku, e)}
                                aria-label={copiedSku === product.sku ? 'Đã sao chép mã SKU' : `Sao chép mã SKU ${product.sku}`}
                                className="opacity-70 group-hover/sku:opacity-100 hover:text-[#E46E2E] transition cursor-pointer p-0.5 ml-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E] rounded"
                                title={copiedSku === product.sku ? 'Đã sao chép!' : 'Sao chép mã SKU'}
                              >
                                <Icon
                                  name={copiedSku === product.sku ? 'check' : 'content_copy'}
                                  aria-hidden="true"
                                  className={`size-3 ${copiedSku === product.sku ? 'text-emerald-600' : 'text-stone-500 hover:text-[#E46E2E]'}`}
                                />
                              </button>
                            </span>
                            <span className="whitespace-nowrap font-medium text-stone-600">{product.category}</span>
{(() => {
                              const cond = String(product.condition || 'NEW').toUpperCase().trim()
                              if (cond === 'NEW') {
                                return (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs tracking-wide whitespace-nowrap">
                                    MỚI
                                  </span>
                                )
                              }
                              if (cond === 'LIKE_NEW' || cond === 'REFURBISHED') {
                                return (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-300 shadow-2xs tracking-wide whitespace-nowrap">
                                    TÂN TRANG
                                  </span>
                                )
                              }
                              if (cond === 'USED') {
                                return (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs tracking-wide whitespace-nowrap">
                                    ĐÃ SỬ DỤNG
                                  </span>
                                )
                              }
                              return (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-gray-100 text-gray-700 border border-gray-300 whitespace-nowrap">
                                  {product.condition}
                                </span>
                              )
                            })()}
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FAF9F5] text-[#3F3F46] border border-[#DCD7CA] whitespace-nowrap">
                              {(() => { const count = product.variantCount || (product.variants?.length > 0 ? product.variants.length : 1); return `${count} biến thể`; })()}
                            </span>
                            <button
                              type="button"
                              aria-expanded={expandedRowIds.includes(product.id)}
                              onClick={() => toggleRowExpanded(product.id)}
                              className="text-xs font-semibold text-[#B84B14] hover:text-[#8E370D] inline-flex items-center gap-0.5 cursor-pointer ml-1 whitespace-nowrap rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
                            >
                              <Icon
                                name={expandedRowIds.includes(product.id) ? 'expand_less' : 'expand_more'}
                                className="size-3.5"
                              />
                              <span>
                                {expandedRowIds.includes(product.id) ? 'Thu gọn' : 'Xem biến thể'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Price / Bidding */}
                    <td className="py-4 px-3 whitespace-nowrap">
                      {product.isAuctionEnabled ? (
                        <div className="flex flex-col">
                          <span className="text-[15px] font-bold text-[#E46E2E] tabular-nums">
                            {formatVND(product.currentBid || product.displayPrice)}
                          </span>
                          <span className="text-xs text-[#666666] tabular-nums">
                            Khởi điểm: {formatVND(product.displayPrice)} ({product.bidCount || 0} lượt trả giá)
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-col">
                          <span className="text-[15px] font-bold text-[#1A1A1A] tabular-nums">
                            {formatVND(product.displayPrice)}
                          </span>
                          {product.compareAtPrice && (
                            <span className="text-xs text-[#999999] line-through tabular-nums">
                              {formatVND(product.compareAtPrice)}
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Stock status */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {(() => {
                        const varsList =
                          loadedVariantsMap[product.id]?.length > 0
                            ? loadedVariantsMap[product.id]
                            : Array.isArray(product.variants) && product.variants.length > 0
                            ? product.variants
                            : null
                        const effectiveProdStock = varsList
                          ? varsList.reduce((acc, v) => {
                              const s = v.quantityAvailable ?? v.stock ?? v.initialStock
                              return acc + (s !== undefined && s !== null && s !== '' && !isNaN(Number(s)) ? Number(s) : 0)
                            }, 0)
                          : product.stock
                        return getStockBadge(effectiveProdStock, product.lowStockThreshold)
                      })()}
                    </td>

                    {/* Status Pill */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {product.status === 'ACTIVE' ? (
                        <button
                          type="button"
                          onClick={() => onToggleStatus(product.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition cursor-pointer"
                          title="Nhấn để chuyển sang Bản nháp"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                          Đang bán
                        </button>
                      ) : product.status === 'INACTIVE' ? (
                        <button
                          type="button"
                          onClick={() => onToggleStatus(product.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-stone-100 text-stone-700 border border-stone-300 hover:bg-stone-200 transition cursor-pointer"
                          title="Nhấn để chuyển sang Đang bán"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-stone-500" />
                          Ngừng bán
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onToggleStatus(product.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 transition cursor-pointer"
                          title="Nhấn để chuyển sang Đang bán"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          Bản nháp
                        </button>
                      )}
                    </td>

                    {/* Reviews & Average Rating */}
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      {(() => {
                        const summary = reviewSummaryMap[product.id]
                        const avgRating = Number(summary?.averageRating ?? product.rating ?? 0)
                        const totalReviews = Number(
                          summary?.totalReviews ?? product.review_count ?? product.reviewCount ?? 0
                        )
                        return (
                          <button
                            type="button"
                            onClick={() => setReviewDetailProduct(product)}
                            className="group text-left px-2.5 py-1.5 rounded-lg border border-transparent hover:border-[#E5E2DA] hover:bg-[#FAF9F5] transition cursor-pointer"
                            title="Nhấn để xem chi tiết các đánh giá"
                          >
                            <div className="flex items-center gap-1">
                              <Icon name="star" className="size-3.5 text-amber-500" />
                              <span className="text-xs font-bold text-[#222222] group-hover:text-[#E46E2E] transition">
                                {formatRatingNoRound(avgRating)}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#737373] group-hover:underline">
                              {totalReviews} lượt đánh giá
                            </div>
                          </button>
                        )
                      })()}
                    </td>

                    {/* Action buttons */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {/* View in Storefront */}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => navigate(`/seller/products/${product.id}`)}
                          aria-label={`Xem chi tiết sản phẩm ${product.name}`}
                          title="Xem chi tiết sản phẩm"
                          className="text-[#52525B] hover:text-[#222222] hover:bg-[#EBE8DF]"
                        >
                          <Icon name="visibility" aria-hidden="true" className="size-4" />
                        </Button>

                        {/* Manage Variants Button */}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => setManagingVariantProduct(product)}
                          aria-label={`Quản lý biến thể ${product.name}`}
                          title="Quản lý biến thể"
                          className="text-[#52525B] hover:text-[#E46E2E] hover:bg-orange-50"
                        >
                          <Icon name="tune" aria-hidden="true" className="size-4" />
                        </Button>

                        {/* Edit Product */}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => {
                            if (typeof window !== 'undefined') {
                              try {
                                const rawPrev = window.sessionStorage?.getItem(`nexus_edit_product_${product.id}`)
                                const prev = rawPrev ? JSON.parse(rawPrev) : null
                                const mergedToSave = {
                                  ...(prev || {}),
                                  ...product,
                                  images:
                                    Array.isArray(product.images) && product.images.length > (Array.isArray(prev?.images) ? prev.images.length : 0)
                                      ? product.images
                                      : Array.isArray(prev?.images) && prev.images.length > 0
                                      ? prev.images
                                      : product.images || [],
                                }
                                window.sessionStorage?.setItem(`nexus_edit_product_${product.id}`, JSON.stringify(mergedToSave))
                              } catch {
                                // ignore
                              }
                            }
                            if (onEditProduct) {
                              onEditProduct(product)
                            } else {
                              navigate(toSellerEditProductPath(product))
                            }
                          }}
                          aria-label={`Chỉnh sửa sản phẩm ${product.name}`}
                          title="Chỉnh sửa sản phẩm"
                          className="text-[#52525B] hover:text-[#E46E2E] hover:bg-orange-50"
                        >
                          <Icon name="edit" aria-hidden="true" className="size-4" />
                        </Button>

                        {/* Delete Product */}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => onDeleteProduct(product)}
                          aria-label={`Xóa sản phẩm ${product.name}`}
                          title="Xóa sản phẩm"
                          className="text-[#52525B] hover:text-red-600 hover:bg-red-50"
                        >
                          <Icon name="delete" aria-hidden="true" className="size-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>

                  {/* Expandable Accordion Sub-table */}
                  {expandedRowIds.includes(product.id) && (
                    <tr className="bg-[#FAF9F5] border-b border-[#E5E2DA]">
                      <td colSpan="7" className="p-4 pl-10 sm:pl-14">
                        <div className="bg-white border border-[#E5E2DA] rounded-xl p-4 shadow-sm">
                          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E5E2DA] flex-wrap gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="size-6 rounded-md bg-[#FAF9F5] text-[#52525B] flex items-center justify-center shrink-0 border border-[#E5E2DA]">
                                <Icon name="layers" aria-hidden="true" className="size-3.5" />
                              </div>
                              <span className="text-xs sm:text-sm font-bold text-[#1A1A1A]">
                                Biến thể của &ldquo;{product.name}&rdquo;
                              </span>
                              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#FAF9F5] text-[#3F3F46] border border-[#DCD7CA]">
                                {(() => {
                                  const count =
                                    (loadedVariantsMap[product.id]?.length > 0
                                      ? loadedVariantsMap[product.id].length
                                      : product.variants?.length) ||
                                    product.variantCount ||
                                    1
                                  return `${count} biến thể`
                                })()}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => setManagingVariantProduct(product)}
                              className="text-xs font-bold text-[#B84B14] hover:text-[#8E370D] inline-flex items-center gap-1.5 cursor-pointer bg-[#FFF5F0] hover:bg-[#FFEBE0] px-3 py-1.5 rounded-lg border border-[#F3D1BE] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
                            >
                              <Icon name="tune" aria-hidden="true" className="size-3.5" />
                              <span>Quản lý biến thể</span>
                            </button>
                          </div>

                          {/* Sub-table */}
                          <div className="border border-[#E5E2DA] rounded-lg overflow-x-auto">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead>
                                <tr className="bg-[#F8F7F3] border-b border-[#E5E2DA] text-xs font-bold text-[#555555] uppercase tracking-wider">
                                  <th className="py-2.5 px-4 min-w-[200px]">Mã SKU</th>
                                  <th className="py-2.5 px-4 min-w-[220px]">Tên biến thể</th>
                                  <th className="py-2.5 px-4 min-w-[140px]">Giá bán</th>
                                  <th className="py-2.5 px-4 min-w-[130px]">Tồn kho</th>
                                  <th className="py-2.5 px-4 min-w-[120px]">Trạng thái</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#EFECE6] bg-white">
                                {((loadedVariantsMap[product.id]?.length > 0
                                  ? loadedVariantsMap[product.id]
                                  : product.variants && product.variants.length > 0
                                  ? product.variants
                                  : [
                                      {
                                        sku: product.sku,
                                        variantName: 'Tiêu chuẩn',
                                        price: product.displayPrice,
                                        stock: product.stock,
                                        status: product.status,
                                      },
                                    ])
                                ).map((v, vIdx) => (
                                  <tr key={v.id || v.sku || vIdx} className="hover:bg-[#FAF9F5] transition-colors">
                                    {/* SKU */}
                                    <td className="py-3 px-4 whitespace-nowrap">
                                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F5F3EC] hover:bg-[#ECE8DD] border border-[#DED9CC] text-[#222222] font-mono text-xs font-bold tracking-normal shadow-2xs transition group/vsku">
                                        <Icon name="tag" className="size-3.5 text-stone-500 shrink-0" />
                                        <span className="select-all tracking-tight">{v.sku}</span>
                                        <button
                                          type="button"
                                          onClick={(e) => handleCopySku(v.sku, e)}
                                          className="opacity-60 group-hover/vsku:opacity-100 hover:text-[#E46E2E] transition cursor-pointer p-0.5 ml-0.5"
                                          title={copiedSku === v.sku ? 'Đã sao chép!' : 'Sao chép mã SKU'}
                                        >
                                          <Icon
                                            name={copiedSku === v.sku ? 'check' : 'content_copy'}
                                            className={`size-3.5 ${copiedSku === v.sku ? 'text-emerald-600' : 'text-stone-500 hover:text-[#E46E2E]'}`}
                                          />
                                        </button>
                                      </div>
                                    </td>

                                    {/* Variant Name & Attributes */}
                                    <td className="py-3 px-4">
                                      <div className="font-semibold text-xs text-[#1A1A1A]">
                                        {v.variantName || v.variant_name || 'Tiêu chuẩn'}
                                      </div>
                                      {Array.isArray(v.attributes) && v.attributes.length > 0 && (
                                        <div className="text-[11px] text-[#737373] mt-0.5">
                                          {v.attributes
                                            .map((a) => (a.name ? `${a.name}: ${a.value}` : a.value))
                                            .filter(Boolean)
                                            .join(' • ')}
                                        </div>
                                      )}
                                    </td>

                                    {/* Price */}
                                    <td className="py-3 px-4 whitespace-nowrap">
                                      <span className="font-bold text-xs sm:text-[13px] text-[#1A1A1A] tabular-nums">
                                        {formatVND(v.price)}
                                      </span>
                                    </td>

                                    {/* Stock */}
                                    <td className="py-3 px-4 whitespace-nowrap">
                                      <div className="text-xs font-semibold text-[#222222]">
                                        <span className="font-bold text-[#1A1A1A]">
                                          {v.quantityAvailable ?? v.stock ?? v.initialStock ?? 0}
                                        </span>{' '}
                                        <span className="text-[#666666]">sản phẩm</span>
                                      </div>
                                    </td>

                                    {/* Status */}
                                    <td className="py-3 px-4 whitespace-nowrap">
                                      <span
                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                                          v.status === 'ACTIVE'
                                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                            : 'bg-stone-100 text-stone-700 border border-stone-300'
                                        }`}
                                      >
                                        <span
                                          className={`w-1.5 h-1.5 rounded-full ${
                                            v.status === 'ACTIVE'
                                              ? 'bg-emerald-600'
                                              : 'bg-stone-400'
                                          }`}
                                        />
                                        {v.status === 'ACTIVE' ? 'Đang bán' : 'Ngừng bán'}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
      {products.length > 0 && (
        <nav
          aria-label="Phân trang danh sách sản phẩm"
          className="px-5 py-3.5 rounded-b-2xl border-t border-[#E5E2DA] bg-[#FAF9F5] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#52525B]"
        >
          <div className="flex items-center gap-3 flex-wrap">
            <span>
              Hiển thị{' '}
              <span className="font-semibold text-[#222222] tabular-nums">
                {Math.min((safeCurrentPage - 1) * itemsPerPage + 1, products.length)}
              </span>{' '}
              -{' '}
              <span className="font-semibold text-[#222222] tabular-nums">
                {Math.min(safeCurrentPage * itemsPerPage, products.length)}
              </span>{' '}
              trong tổng số{' '}
              <span className="font-semibold text-[#222222] tabular-nums">
                {products.length}
              </span>{' '}
              sản phẩm
            </span>
            <div className="w-32">
              <Select
                id="seller-products-page-size"
                ariaLabel="Số sản phẩm mỗi trang"
                value={String(itemsPerPage)}
                onValueChange={(val) => {
                  const next = Number(val) || 10
                  setItemsPerPage(next)
                  setCurrentPage(1)
                }}
                options={PAGE_SIZE_OPTIONS}
                searchable={false}
                size="sm"
                triggerClassName="bg-white border-[#E5E2DA]"
              />
            </div>
          </div>

          <div className="flex items-center gap-1 self-center sm:self-auto flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={safeCurrentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(1, Math.min(p, totalPages) - 1))}
              className="bg-white border-[#E5E2DA] text-[#3F3F46]"
            >
              Trước
            </Button>

            {buildPageNumbers(safeCurrentPage, totalPages).map((entry) =>
              typeof entry === 'string' ? (
                <span key={entry} aria-hidden="true" className="px-1.5 text-[#52525B]">
                  …
                </span>
              ) : (
                <Button
                  key={entry}
                  type="button"
                  variant={safeCurrentPage === entry ? 'brand' : 'outline'}
                  size="icon-xs"
                  aria-label={`Trang ${entry}`}
                  aria-current={safeCurrentPage === entry ? 'page' : undefined}
                  onClick={() => setCurrentPage(entry)}
                  className={
                    safeCurrentPage === entry
                      ? 'font-semibold shadow-xs'
                      : 'border-[#E5E2DA] bg-white hover:bg-[#FAF9F5] text-[#3F3F46]'
                  }
                >
                  {entry}
                </Button>
              )
            )}

            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={safeCurrentPage === totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, Math.max(1, p) + 1))}
              className="bg-white border-[#E5E2DA] text-[#3F3F46]"
            >
              Sau
            </Button>
          </div>
        </nav>
      )}

      {/* Manage Variants Modal */}
      {managingVariantProduct && (
        <Suspense fallback={<div role="status" aria-live="polite" className="sr-only">Đang tải quản lý biến thể...</div>}>
          <ManageVariantsModal
            isOpen={Boolean(managingVariantProduct)}
            product={managingVariantProduct}
            onClose={() => setManagingVariantProduct(null)}
            onVariantUpdated={() => {
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('nexus_seller_products_updated'))
              }
            }}
          />
        </Suspense>
      )}

      {/* Product Reviews Detail Modal */}
      {reviewDetailProduct && (
        <Suspense fallback={<div role="status" aria-live="polite" className="sr-only">Đang tải đánh giá sản phẩm...</div>}>
          <ProductReviewsDetailModal
            isOpen={Boolean(reviewDetailProduct)}
            product={reviewDetailProduct}
            initialSummary={
              reviewDetailProduct ? reviewSummaryMap[reviewDetailProduct.id] || null : null
            }
            onClose={() => setReviewDetailProduct(null)}
          />
        </Suspense>
      )}
    </Card>
  )
}
