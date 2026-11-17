import { useState, useEffect, Fragment } from 'react'
import Icon from '../../common/Icon'
import { formatVND } from '../../../utils/currency'
import { navigate } from '../../../utils/navigation'
import { ManageVariantsModal } from './ManageVariantsModal'
import { ProductReviewsDetailModal } from './ProductReviewsDetailModal'
import { getProductVariants } from '../../../api/seller/products'
import { getProductReviewSummary, formatRatingNoRound } from '../../../api/reviews'
import { isUuid, toSellerEditProductPath } from '../../../utils/productSlug'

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
  const [expandedRowIds, setExpandedRowIds] = useState([])
  const [loadedVariantsMap, setLoadedVariantsMap] = useState({})
  const [managingVariantProduct, setManagingVariantProduct] = useState(null)
  const [reviewSummaryMap, setReviewSummaryMap] = useState({})
  const [reviewDetailProduct, setReviewDetailProduct] = useState(null)
  const [copiedSku, setCopiedSku] = useState(null)
  const itemsPerPage = 8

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
            setLoadedVariantsMap((prev) => ({ ...prev, [id]: vars }))
          }
        } catch {
          // ignore
        }
      }
    }
  }

  const totalPages = Math.ceil(products.length / itemsPerPage) || 1
  const paginatedProducts = products.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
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
    <div className="bg-white border border-[#E5E2DA] rounded-2xl shadow-sm overflow-hidden flex flex-col">
      {/* Bulk Selection Action Floating Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-[#222222] text-white px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm animate-fadeIn">
          <div className="flex items-center gap-2">
            <span>Đã chọn</span>
            <span className="font-semibold text-[#E46E2E]">
              {selectedIds.length}
            </span>
            <span>sản phẩm</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => onBulkUpdateStatus(selectedIds, 'ACTIVE')}
              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-medium transition cursor-pointer"
            >
              Chuyển sang Đang bán
            </button>
            <button
              type="button"
              onClick={() => onBulkUpdateStatus(selectedIds, 'DRAFT')}
              className="px-3 py-1 bg-amber-600 hover:bg-amber-500 text-white rounded-lg font-medium transition cursor-pointer"
            >
              Chuyển sang Bản nháp
            </button>
            <button
              type="button"
              onClick={() => onBulkUpdateStatus(selectedIds, 'INACTIVE')}
              className="px-3 py-1 bg-stone-600 hover:bg-stone-500 text-white rounded-lg font-medium transition cursor-pointer"
            >
              Chuyển sang Ngừng bán
            </button>
            <button
              type="button"
              onClick={() => onBulkDelete(selectedIds)}
              className="px-3 py-1 bg-red-600 hover:bg-red-500 text-white rounded-lg font-medium transition cursor-pointer"
            >
              Xóa ({selectedIds.length})
            </button>
            <button
              type="button"
              onClick={() => onSelectAll([])}
              className="px-2 py-1 text-neutral-400 hover:text-white underline cursor-pointer"
            >
              Bỏ chọn
            </button>
          </div>
        </div>
      )}

      {/* Main Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-[#E5E2DA] bg-[#FAF9F5] text-xs font-semibold text-[#555555] uppercase tracking-wide">
              <th className="py-4 px-4 w-10 text-center">
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả sản phẩm trên trang"
                  checked={isAllSelected}
                  onChange={handleSelectAllOnPage}
                  className="rounded border-[#CCCCCC] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer size-4"
                />
              </th>
              <th className="py-4 px-3 min-w-[300px] whitespace-nowrap">Sản phẩm</th>
              <th className="py-4 px-3 whitespace-nowrap">Hình thức</th>
              <th className="py-4 px-3 whitespace-nowrap">Giá bán / Giá đấu</th>
              <th className="py-4 px-3 whitespace-nowrap">Tồn kho</th>
              <th className="py-4 px-3 whitespace-nowrap">Trạng thái</th>
              <th className="py-4 px-3 whitespace-nowrap">Đánh giá</th>
              <th className="py-4 px-4 text-right whitespace-nowrap">Thao tác</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#EFECE6]">
            {isLoading && paginatedProducts.length === 0 ? (
              <tr>
                <td colSpan="7" className="py-14 px-4 text-center">
                  <div className="flex flex-col items-center justify-center max-w-sm mx-auto">
                    <div className="w-12 h-12 rounded-full bg-orange-50 border border-orange-100 flex items-center justify-center text-[#E46E2E] mb-3">
                      <Icon name="sync" className="size-6 animate-spin" />
                    </div>
                    <h3 className="text-base font-bold text-[#222222]">
                      Đang tải danh sách sản phẩm...
                    </h3>
                    <p className="text-xs text-[#777777] mt-1">
                      Hệ thống đang đồng bộ dữ liệu sản phẩm của shop, vui lòng chờ giây lát.
                    </p>
                  </div>
                </td>
              </tr>
            ) : paginatedProducts.length === 0 ? (
              <tr>
                <td colSpan="8" className="py-14 px-4 text-center">
                  <div className="flex flex-col items-center justify-center max-w-sm mx-auto">
                    <div className="w-12 h-12 rounded-full bg-[#FAF9F5] border border-[#E5E2DA] flex items-center justify-center text-[#888888] mb-3">
                      <Icon name="inventory_2" className="size-6" />
                    </div>
                    <h3 className="text-base font-bold text-[#222222]">
                      Không tìm thấy sản phẩm nào
                    </h3>
                    <p className="text-xs text-[#777777] mt-1 mb-4">
                      Thử thay đổi từ khóa tìm kiếm hoặc xóa bộ lọc để xem toàn bộ danh sách sản phẩm.
                    </p>
                    {onClearFilters && (
                      <button
                        type="button"
                        onClick={onClearFilters}
                        className="px-4 py-2 text-xs font-semibold bg-[#222222] hover:bg-[#333333] text-white rounded-lg transition cursor-pointer"
                      >
                        Xóa tất cả bộ lọc
                      </button>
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
                          <span
                            onClick={() => navigate(`/seller/products/${product.id}`)}
                            className="text-sm font-semibold text-[#1A1A1A] hover:text-[#E46E2E] line-clamp-1 cursor-pointer transition-colors"
                            title={product.name}
                          >
                            {product.name}
                          </span>
                          <div className="flex items-center gap-2 mt-1.5 text-xs text-[#666666] flex-wrap">
                            <span
                              className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-stone-800 bg-[#F4F2EB] hover:bg-[#ECE8DD] px-2.5 py-0.5 rounded-md border border-[#DCD7CA] transition shadow-2xs whitespace-nowrap group/sku"
                              title={copiedSku === product.sku ? 'Đã sao chép!' : 'Mã SKU chính (nhấn để sao chép)'}
                            >
                              <Icon name="tag" className="size-3 text-stone-500 shrink-0" />
                              <span className="select-all tracking-tight">{product.sku}</span>
                              <button
                                type="button"
                                onClick={(e) => handleCopySku(product.sku, e)}
                                className="opacity-60 group-hover/sku:opacity-100 hover:text-[#E46E2E] transition cursor-pointer p-0.5 ml-0.5"
                                title={copiedSku === product.sku ? 'Đã sao chép!' : 'Sao chép mã SKU'}
                              >
                                <Icon
                                  name={copiedSku === product.sku ? 'check' : 'content_copy'}
                                  className={`size-3 ${copiedSku === product.sku ? 'text-emerald-600' : 'text-stone-500 hover:text-[#E46E2E]'}`}
                                />
                              </button>
                            </span>
                            <span className="text-[#CCCCCC]">•</span>
                            <span className="whitespace-nowrap font-medium text-stone-600">{product.category}</span>
                            <span className="text-[#CCCCCC]">•</span>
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
                            <span>•</span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap">
                              {(() => { const count = product.variantCount || (product.variants?.length > 0 ? product.variants.length : 1); return `${count} biến thể`; })()}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleRowExpanded(product.id)}
                              className="text-xs font-semibold text-[#E46E2E] hover:underline inline-flex items-center gap-0.5 cursor-pointer ml-1 whitespace-nowrap"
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

                    {/* Type Badge */}
                    <td className="py-4 px-3 whitespace-nowrap">
                      {product.isAuctionEnabled ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-orange-100 text-[#C85A1B] border border-orange-200">
                          <Icon name="gavel" className="size-3.5" />
                          Đấu giá trực tiếp
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-[#F0EDE6] text-[#444444]">
                          <Icon name="storefront" className="size-3.5" />
                          Giá cố định
                        </span>
                      )}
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
                              const s = v.initialStock ?? v.stock
                              return acc + (s !== undefined && s !== null && s !== '' && !isNaN(Number(s)) ? Number(s) : 10)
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
                        <button
                          type="button"
                          onClick={() => navigate(`/seller/products/${product.id}`)}
                          className="p-1.5 text-[#666666] hover:text-[#222222] hover:bg-[#EBE8DF] rounded-lg transition cursor-pointer"
                          title="Xem chi tiết sản phẩm"
                        >
                          <Icon name="visibility" className="size-4" />
                        </button>

                        {/* Manage Variants Button */}
                        <button
                          type="button"
                          onClick={() => setManagingVariantProduct(product)}
                          className="p-1.5 text-[#666666] hover:text-[#E46E2E] hover:bg-orange-50 rounded-lg transition cursor-pointer"
                          title="Quản lý biến thể"
                        >
                          <Icon name="tune" className="size-4" />
                        </button>

                        {/* Edit Product */}
                        <button
                          type="button"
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
                          className="p-1.5 text-[#666666] hover:text-[#E46E2E] hover:bg-orange-50 rounded-lg transition cursor-pointer"
                          title="Chỉnh sửa sản phẩm"
                        >
                          <Icon name="edit" className="size-4" />
                        </button>

                        {/* Delete Product */}
                        <button
                          type="button"
                          onClick={() => onDeleteProduct(product)}
                          className="p-1.5 text-[#888888] hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                          title="Xóa sản phẩm"
                        >
                          <Icon name="delete" className="size-4" />
                        </button>
                      </div>
                    </td>
                  </tr>

                  {/* Expandable Accordion Sub-table */}
                  {expandedRowIds.includes(product.id) && (
                    <tr className="bg-[#FAF9F5] border-b border-[#E5E2DA]">
                      <td colSpan="8" className="p-4 pl-10 sm:pl-14">
                        <div className="bg-white border border-[#E5E2DA] rounded-xl p-4 shadow-sm">
                          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E5E2DA] flex-wrap gap-2">
                            <div className="flex items-center gap-2.5">
                              <div className="size-6 rounded-md bg-orange-50 text-[#E46E2E] flex items-center justify-center shrink-0 border border-orange-200/60">
                                <Icon name="layers" className="size-3.5" />
                              </div>
                              <span className="text-xs sm:text-sm font-bold text-[#1A1A1A]">
                                Biến thể của &ldquo;{product.name}&rdquo;
                              </span>
                              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-orange-50 text-[#E46E2E] border border-orange-200">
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
                              className="text-xs font-bold text-[#E46E2E] hover:text-[#d05d1f] hover:underline inline-flex items-center gap-1.5 cursor-pointer bg-orange-50/60 hover:bg-orange-100/60 px-3 py-1.5 rounded-lg border border-orange-200/60 transition"
                            >
                              <Icon name="tune" className="size-3.5" />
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
                                      <span className="font-bold text-xs sm:text-[13px] text-[#E46E2E] tabular-nums">
                                        {formatVND(v.price)}
                                      </span>
                                    </td>

                                    {/* Stock */}
                                    <td className="py-3 px-4 whitespace-nowrap">
                                      <div className="text-xs font-semibold text-[#222222]">
                                        <span className="font-bold text-[#1A1A1A]">
                                          {v.stock ?? v.initialStock ?? 10}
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
        <div className="px-5 py-3.5 border-t border-[#E5E2DA] bg-[#FAF9F5] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#666666]">
          <span>
            Hiển thị{' '}
            <span className="font-semibold text-[#222222]">
              {Math.min((currentPage - 1) * itemsPerPage + 1, products.length)}
            </span>{' '}
            -{' '}
            <span className="font-semibold text-[#222222]">
              {Math.min(currentPage * itemsPerPage, products.length)}
            </span>{' '}
            trong tổng số{' '}
            <span className="font-semibold text-[#222222]">
              {products.length}
            </span>{' '}
            sản phẩm
          </span>

          <div className="flex items-center gap-1 self-center sm:self-auto">
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1.5 border border-[#E5E2DA] rounded-lg bg-white hover:bg-[#FAF9F5] disabled:opacity-40 disabled:cursor-not-allowed transition font-medium cursor-pointer"
            >
              Trước
            </button>

            {Array.from({ length: totalPages }).map((_, i) => {
              const pageNum = i + 1
              return (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => setCurrentPage(pageNum)}
                  className={`w-8 h-8 rounded-lg font-semibold transition cursor-pointer ${
                    currentPage === pageNum
                      ? 'bg-[#E46E2E] text-white shadow-xs'
                      : 'border border-[#E5E2DA] bg-white hover:bg-[#FAF9F5] text-[#444444]'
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
              className="px-2.5 py-1.5 border border-[#E5E2DA] rounded-lg bg-white hover:bg-[#FAF9F5] disabled:opacity-40 disabled:cursor-not-allowed transition font-medium cursor-pointer"
            >
              Sau
            </button>
          </div>
        </div>
      )}

      {/* Manage Variants Modal */}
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

      {/* Product Reviews Detail Modal */}
      <ProductReviewsDetailModal
        isOpen={Boolean(reviewDetailProduct)}
        product={reviewDetailProduct}
        initialSummary={
          reviewDetailProduct ? reviewSummaryMap[reviewDetailProduct.id] || null : null
        }
        onClose={() => setReviewDetailProduct(null)}
      />
    </div>
  )
}
