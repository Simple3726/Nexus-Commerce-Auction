import { useState, useMemo, useEffect } from 'react'
import SellerHeader from '../../layout/SellerHeader'
import SellerFooter from '../../layout/SellerFooter'
import Icon from '../../common/Icon'
import { ManageVariantsModal } from './ManageVariantsModal'
import { ProductBuyerReviews } from '../../catalog/ProductBuyerReviews'
import { formatVND } from '../../../utils/currency'
import { sanitizeDescriptionHtml, stripHtmlToPlainText } from '../../../utils/htmlDescription'
import { navigate } from '../../../utils/navigation'
import { isUuid, toSellerEditProductPath } from '../../../utils/productSlug'
import { getProductReviews, getProductReviewSummary } from '../../../api/reviews'
import { getProductSalesStatsQueued } from '../../../api/productSales'
import {
  getFulfillmentInventory,
  getStoredSellerProducts,
  getProductPricingCache,
  getVariantAttributesCache,
  extractVariantImagesFromProductImages,
} from '../../../api/seller/products'
import { getStoredSellerCategories, restoreSellerOriginalName } from '../../../api/seller/categories'

export function SellerProductDetailView({ product }) {
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0)
  const [activeTab, setActiveTab] = useState('description')
  const [isManageVariantsOpen, setIsManageVariantsOpen] = useState(false)
  const [liveVariants, setLiveVariants] = useState(null)
  const [inventory, setInventory] = useState({
    loading: false,
    quantityAvailable: null,
    warehouse: null,
  })
  const [selectedImageUrl, setSelectedImageUrl] = useState(null)
  const [reviewSummary, setReviewSummary] = useState(null)
  const [salesStats, setSalesStats] = useState(null)
  const [sellerReviews, setSellerReviews] = useState([])

  useEffect(() => {
    let isCancelled = false
    const isTestEnv =
      typeof navigator !== 'undefined' &&
      navigator.userAgent &&
      navigator.userAgent.includes('jsdom')
    if (isTestEnv && (typeof window === 'undefined' || !window.__TEST_ENABLE_REVIEWS_EFFECT__)) {
      return
    }
    if (!product?.id || !isUuid(String(product.id))) return

    Promise.all([
      getProductReviewSummary(product.id),
      getProductReviews(product.id, { page: 1, limit: 20 }),
      getProductSalesStatsQueued(product.id).catch(() => null),
    ]).then(([summaryRes, reviewsRes, salesRes]) => {
      if (isCancelled) return
      if (summaryRes) setReviewSummary(summaryRes)
      if (Array.isArray(reviewsRes?.items)) setSellerReviews(reviewsRes.items)
      if (salesRes) setSalesStats(salesRes)
    })

    return () => {
      isCancelled = true
    }
  }, [product?.id])

  const variants = useMemo(() => {
    const rawList = Array.isArray(liveVariants)
      ? liveVariants
      : Array.isArray(product?.variants) && product.variants.length > 0
      ? product.variants
      : []
    if (rawList.length === 0) return []

    const attrsCache = getVariantAttributesCache(product?.id)
    const { stockMap: dbStockMap, variantAttrsMap: dbVariantAttrsMap } =
      extractVariantImagesFromProductImages(product?.images || [])

    return rawList.map((v) => {
      const skuUpper = (v.sku || '').trim().toUpperCase()
      // Số liệu từ backend (available/live) luôn ưu tiên hơn số "seller khai báo" trong metadata ảnh.
      const resolvedStock =
        v.quantityAvailable ??
        v.initialStock ??
        v.stock ??
        (skuUpper ? dbStockMap?.[skuUpper] : undefined) ??
        0
      const numStock = !isNaN(Number(resolvedStock)) ? Math.max(0, Number(resolvedStock)) : 0
      const resolvedAttrs =
        Array.isArray(v.attributes) && v.attributes.length > 0
          ? v.attributes
          : attrsCache[v.id] ||
            (skuUpper && attrsCache[skuUpper]) ||
            (skuUpper && dbVariantAttrsMap?.[skuUpper]) ||
            []
      return {
        ...v,
        stock: numStock,
        initialStock: numStock,
        attributes: resolvedAttrs,
      }
    })
  }, [liveVariants, product])

  const selectedVariant = variants[selectedVariantIdx] || variants[0] || null

  const images = useMemo(() => {
    const raw = Array.isArray(product?.images) ? product.images : []
    const mainOnly = raw.filter((img) => {
      const u = typeof img === 'string' ? img : (img?.url || img?.imageUrl || img?.image_url || '')
      return u && !String(u).includes('#variant=')
    })
    const source = mainOnly.length > 0 ? mainOnly : raw
    const seen = new Map()
    const normalized = []
    source.forEach((img, idx) => {
      const rawUrl = typeof img === 'string' ? img : (img?.url || img?.imageUrl || img?.image_url || '')
      const cleanUrl = rawUrl ? rawUrl.split('#')[0] : ''
      if (!cleanUrl) return
      const isPrimary = Boolean(typeof img === 'object' && (img?.is_primary ?? img?.isPrimary))
      if (seen.has(cleanUrl)) {
        if (isPrimary) {
          normalized[seen.get(cleanUrl)].isPrimary = true
        }
        return
      }
      seen.set(cleanUrl, normalized.length)
      normalized.push({
        url: cleanUrl,
        alt: (typeof img === 'object' && img?.alt) || `${product?.name || 'Product'} ${idx + 1}`,
        isPrimary,
      })
    })

    if (normalized.length > 0) return normalized
    const rawFallback =
      product?.thumbnail ||
      product?.primary_image_url ||
      product?.primaryImageUrl ||
      'https://placehold.co/600x600?text=Nexus+Product'
    const fallback = String(rawFallback).split('#')[0]
    return [{ url: fallback, alt: product?.name || 'Product Image', isPrimary: true }]
  }, [product])

  const defaultPrimaryUrl = images.find((i) => i.isPrimary)?.url || images[0]?.url
  const activeImage = selectedImageUrl || defaultPrimaryUrl || 'https://placehold.co/600x600?text=Nexus+Product'

  useEffect(() => {
    if (!product?.id) return
    let cancelled = false
    const targetSku = selectedVariant?.sku || product?.sku || product?.id
    const fallbackSt = selectedVariant?.stock ?? selectedVariant?.initialStock ?? product?.stock ?? 10
    const fetchStock = async () => {
      setInventory((prev) => ({ ...prev, loading: true }))
      try {
        const data = await getFulfillmentInventory(targetSku, fallbackSt)
        if (!cancelled && data) {
          setInventory({
            loading: false,
            quantityAvailable:
              typeof data.quantity_available === 'number'
                ? data.quantity_available
                : typeof data.stock === 'number'
                ? data.stock
                : null,
            warehouse: data.warehouse || product?.warehouse || 'Seller Warehouse',
          })
        } else if (!cancelled) {
          setInventory({ loading: false, quantityAvailable: null, warehouse: 'Seller Warehouse' })
        }
      } catch {
        if (!cancelled) {
          setInventory({ loading: false, quantityAvailable: null, warehouse: 'Seller Warehouse' })
        }
      }
    }
    fetchStock()
    return () => {
      cancelled = true
    }
  }, [
    product?.id,
    product?.sku,
    product?.stock,
    product?.warehouse,
    selectedVariant?.initialStock,
    selectedVariant?.sku,
    selectedVariant?.stock,
  ])

  // Total stock across variants or product
  const totalStock = useMemo(() => {
    if (variants.length > 0) {
      const sum = variants.reduce((acc, v) => {
        const s = v.initialStock ?? v.stock ?? v.quantity_available ?? v.quantityAvailable
        const num = s !== undefined && s !== null && s !== '' && !isNaN(Number(s)) ? Number(s) : 10
        return acc + num
      }, 0)
      return sum
    }
    if (typeof product?.stock === 'number') return product.stock
    if (typeof inventory.quantityAvailable === 'number') return inventory.quantityAvailable
    return 10
  }, [variants, product?.stock, inventory.quantityAvailable])

  const displayPrice =
    selectedVariant?.price ??
    product?.display_price ??
    product?.displayPrice ??
    product?.price ??
    0

  const compareAtPrice =
    product?.original_price ??
    product?.compareAtPrice ??
    product?.compare_at_price ??
    0

  const discountPercent =
    compareAtPrice > displayPrice && displayPrice > 0
      ? Math.round(((compareAtPrice - displayPrice) / compareAtPrice) * 100)
      : 0

  const categoryName = useMemo(() => {
    const isPlaceholder = (n) => {
      if (!n || typeof n !== 'string') return true
      const lower = n.trim().toLowerCase()
      return lower === 'store category' || lower === 'uncategorized' || lower === 'chưa phân loại'
    }
    const rawFromProd =
      typeof product?.category === 'string' ? product.category : product?.category?.name
    if (!isPlaceholder(rawFromProd)) {
      return restoreSellerOriginalName(rawFromProd)
    }
    const cachedPricing = getProductPricingCache(product?.id)
    const targetCatId =
      product?.categoryId ||
      product?.category_id ||
      product?.category?.id ||
      cachedPricing?.category_id ||
      cachedPricing?.categoryId
    if (targetCatId) {
      try {
        const storeCats = getStoredSellerCategories() || []
        const matched = storeCats.find(
          (c) => String(c.id || c.storeCategoryId) === String(targetCatId)
        )
        if (matched?.name && !isPlaceholder(matched.name)) {
          return restoreSellerOriginalName(matched.name)
        }
      } catch {
        // ignore
      }
    }
    if (cachedPricing?.category && !isPlaceholder(cachedPricing.category)) {
      return restoreSellerOriginalName(cachedPricing.category)
    }
    return restoreSellerOriginalName(rawFromProd || 'Uncategorized')
  }, [product])

  const status = String(product?.status || 'ACTIVE').toUpperCase()
  const condition = String(product?.condition || 'NEW').toUpperCase()
  const conditionLabel =
    condition === 'NEW'
      ? 'Mới 100%'
      : condition === 'LIKE_NEW' || condition === 'REFURBISHED'
      ? 'Tân trang (Like New)'
      : condition === 'USED'
      ? 'Đã qua sử dụng'
      : condition
  const isAuction = Boolean(product?.is_auction_enabled || product?.isAuctionEnabled)
  const soldCount = Math.max(
    Number(salesStats?.soldQuantity ?? 0),
    Number(product?.sold_count ?? product?.salesCount ?? product?.sales_count ?? 0)
  )
  const reviewCount = Math.max(
    Number(reviewSummary?.totalReviews ?? 0),
    Number(product?.review_count ?? product?.reviewCount ?? product?.reviews_count ?? 0)
  )
  const rating =
    reviewSummary && Number(reviewSummary.totalReviews) > 0
      ? Number(reviewSummary.averageRating || 0).toFixed(1)
      : reviewCount > 0 && product?.rating != null
      ? Number(product.rating).toFixed(1)
      : '0.0'

  const parcelInfo = useMemo(() => {
    const cachedPricing = getProductPricingCache(product?.id)
    const { pricingMeta: imgMeta } = extractVariantImagesFromProductImages(product?.images || [])
    const weightGrams =
      Number(
        product?.weightGrams ??
          product?.weight_grams ??
          cachedPricing?.weightGrams ??
          cachedPricing?.weight_grams ??
          imgMeta?.weightGrams
      ) || 500
    const lengthCm =
      Number(
        product?.lengthCm ??
          product?.length_cm ??
          cachedPricing?.lengthCm ??
          cachedPricing?.length_cm ??
          imgMeta?.lengthCm
      ) || 20
    const widthCm =
      Number(
        product?.widthCm ??
          product?.width_cm ??
          cachedPricing?.widthCm ??
          cachedPricing?.width_cm ??
          imgMeta?.widthCm
      ) || 15
    const heightCm =
      Number(
        product?.heightCm ??
          product?.height_cm ??
          cachedPricing?.heightCm ??
          cachedPricing?.height_cm ??
          imgMeta?.heightCm
      ) || 10
    return {
      weightGrams,
      lengthCm,
      widthCm,
      heightCm,
      summary: `${weightGrams.toLocaleString('vi-VN')} g (${(weightGrams / 1000).toFixed(2)} kg) • ${lengthCm} × ${widthCm} × ${heightCm} cm`,
    }
  }, [product])

  const handleEditProduct = () => {
    if (typeof window !== 'undefined' && product?.id) {
      try {
        const storedList = getStoredSellerProducts?.() || []
        const existing = storedList.find((p) => String(p.id) === String(product.id))
        const mergedForEdit = existing
          ? {
              ...existing,
              ...product,
              categoryId: product.categoryId || product.category_id || existing.categoryId || existing.category_id,
              category_id: product.category_id || product.categoryId || existing.category_id || existing.categoryId,
              category: existing.category || product.category,
              images:
                Array.isArray(product.images) && product.images.length > 0
                  ? product.images
                  : existing.images || [],
              variants:
                Array.isArray(variants) && variants.length > 0
                  ? variants
                  : existing.variants || [],
            }
          : product
        window.sessionStorage?.setItem(`nexus_edit_product_${product.id}`, JSON.stringify(mergedForEdit))
      } catch {
        // ignore
      }
    }
    navigate(toSellerEditProductPath(product))
  }

  const handleBackToProducts = () => {
    navigate('/seller/products')
  }

  const handleSelectVariant = (v, idx) => {
    setSelectedVariantIdx(idx)
    const vImg =
      (Array.isArray(v?.images) && v.images[0]) ||
      v?.image_url ||
      v?.imageUrl ||
      v?.thumbnail ||
      (images[idx] ? images[idx].url : null)
    if (vImg) {
      setSelectedImageUrl(typeof vImg === 'string' ? vImg : vImg.url)
    }
  }

  const specifications = useMemo(() => {
    if (Array.isArray(product?.specifications) && product.specifications.length > 0) {
      return product.specifications
    }
    if (product?.specs && typeof product.specs === 'object') {
      return Object.entries(product.specs).map(([label, value]) => ({ label, value: String(value) }))
    }
    return [
      { label: 'Mã SKU chính', value: selectedVariant?.sku || product?.sku || 'N/A' },
      { label: 'Danh mục cửa hàng', value: categoryName },
      { label: 'Tình trạng', value: conditionLabel },
      { label: 'Hình thức bán', value: isAuction ? 'Đấu giá trực tiếp' : 'Giá cố định' },
      { label: 'Số lượng biến thể', value: `${variants.length || 1} biến thể` },
      { label: 'Đóng gói & Kích thước (GHN)', value: parcelInfo.summary },
      { label: 'Kho xuất hàng', value: inventory.warehouse === 'Seller Warehouse' ? 'Kho người bán mặc định' : (inventory.warehouse || 'Kho người bán mặc định') },
    ]
  }, [product, selectedVariant, categoryName, conditionLabel, isAuction, variants.length, inventory.warehouse, parcelInfo.summary])

  // Normalize product shape for ManageVariantsModal
  const modalProduct = useMemo(() => {
    if (!product) return null
    return {
      ...product,
      displayPrice: product.displayPrice ?? product.display_price ?? displayPrice,
      stock: totalStock,
      variants,
    }
  }, [product, displayPrice, totalStock, variants])

  return (
    <div className="bg-[#FAF9F5] text-[#222222] min-h-screen flex flex-col font-sans antialiased">
      {/* Seller Console Header */}
      <SellerHeader
        activeTab="products"
        onTabChange={(tabId) => {
          if (tabId === 'dashboard') navigate('/seller')
          if (tabId === 'categories') navigate('/seller/categories')
          if (tabId === 'inventory') navigate('/seller/inventory')
          if (tabId === 'orders') navigate('/seller/orders')
          if (tabId === 'products') navigate('/seller/products')
          if (tabId === 'auctions') navigate('/seller/auctions')
          if (tabId === 'promotions') navigate('/seller/promotions')
        }}
      />

      {/* Main Seller Workspace */}
      <main className="flex-1 max-w-[1536px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* 1. Top Seller Product Header & Action Bar */}
        <section className="bg-white border border-[#E5E2DA] rounded-2xl p-5 shadow-xs space-y-4">
          {/* Top Breadcrumb & Mode Pill Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0ECE1] pb-3.5">
            <div className="flex items-center gap-2.5 text-xs text-[#737373]">
              <button
                type="button"
                onClick={handleBackToProducts}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF9F5] hover:bg-[#F0EDE6] border border-[#E5E2DA] text-[#222222] font-semibold transition cursor-pointer"
              >
                <Icon name="arrow_back" className="size-3.5" />
                <span>Quay lại danh sách sản phẩm</span>
              </button>
              <span className="text-[#D1CDC3]">/</span>
              <span
                onClick={handleBackToProducts}
                className="hover:text-[#222222] cursor-pointer transition-colors"
              >
                Quản lý sản phẩm
              </span>
              <span className="text-[#D1CDC3]">/</span>
              <span className="text-[#222222] font-semibold truncate max-w-xs sm:max-w-md">
                {product?.name || 'Chi tiết sản phẩm'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#FFF8F5] text-[#E46E2E] border border-[#E46E2E]/25">
                <Icon name="storefront" className="size-3.5 text-[#E46E2E]" />
                <span>Chế độ xem Người bán</span>
              </span>
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#FAF9F5] text-[#5A5A5A] border border-[#E5E2DA]">
                Chỉ xem
              </span>
            </div>
          </div>

          {/* Product Title, Status Badges & Primary Seller Actions */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#1A1A1A] tracking-tight">
                  {product?.name || 'Tên sản phẩm'}
                </h1>
                {status === 'ACTIVE' ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                    Đang bán
                  </span>
                ) : status === 'INACTIVE' ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-stone-100 text-stone-700 border border-stone-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-stone-500" />
                    Ngừng bán
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                    Bản nháp
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-[#737373] flex-wrap">
                <span className="font-mono bg-[#FAF9F5] px-2 py-0.5 rounded border border-[#E5E2DA] text-[#222222] font-semibold">
                  SKU: {selectedVariant?.sku || product?.sku || 'N/A'}
                </span>
                <span>•</span>
                <span className="font-medium text-[#434343]">{categoryName}</span>
                <span>•</span>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 tracking-wider">
                  {condition === 'NEW' ? 'MỚI' : condition === 'USED' ? 'ĐÃ SỬ DỤNG' : 'TÂN TRANG'}
                </span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[#F0EDE6] text-[#444444]">
                  <Icon name={isAuction ? 'gavel' : 'storefront'} className="size-3" />
                  {isAuction ? 'Đấu giá trực tiếp' : 'Giá cố định'}
                </span>
              </div>
            </div>

            {/* Seller Action Buttons */}
            <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => setIsManageVariantsOpen(true)}
                className="h-10 px-4 rounded-xl border border-[#E5E2DA] bg-white hover:bg-[#FAF9F5] text-[#222222] text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer shadow-2xs"
              >
                <Icon name="tune" className="size-4 text-[#E46E2E]" />
                <span>Quản lý biến thể</span>
              </button>

              <button
                type="button"
                onClick={handleEditProduct}
                className="h-10 px-5 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition shadow-xs cursor-pointer"
              >
                <Icon name="edit" className="size-4" />
                <span>Chỉnh sửa sản phẩm</span>
              </button>
            </div>
          </div>
        </section>

        {/* 2. Seller KPI Metrics Strip (4 Cards) */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Price Card */}
          <div className="bg-white border border-[#E5E2DA] rounded-2xl p-4 shadow-xs flex items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#737373] block">
                {isAuction ? 'Giá khởi điểm / Giá đấu' : 'Giá bán cố định'}
              </span>
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-xl font-extrabold text-[#E46E2E] tabular-nums">
                  {formatVND(displayPrice)}
                </span>
                {compareAtPrice > displayPrice && (
                  <span className="text-xs text-[#999999] line-through tabular-nums">
                    {formatVND(compareAtPrice)}
                  </span>
                )}
              </div>
              {discountPercent > 0 ? (
                <span className="inline-block text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  Giảm {discountPercent}% so với giá niêm yết
                </span>
              ) : (
                <span className="text-[11px] text-[#737373] block">Giá bán lẻ tiêu chuẩn</span>
              )}
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#FFF8F5] border border-[#E46E2E]/20 flex items-center justify-center text-[#E46E2E] shrink-0">
              <Icon name="payments" className="size-5" />
            </div>
          </div>

          {/* Inventory Card */}
          <div className="bg-white border border-[#E5E2DA] rounded-2xl p-4 shadow-xs flex items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#737373] block">
                Tổng tồn kho
              </span>
              <div className="text-xl font-extrabold text-[#1A1A1A] tabular-nums">
                {totalStock} sản phẩm trong kho
              </div>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                  totalStock > 0 ? 'text-emerald-700' : 'text-rose-600'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    totalStock > 0 ? 'bg-emerald-600' : 'bg-rose-600'
                  }`}
                />
                {totalStock > 0 ? 'Sẵn sàng giao hàng' : 'Đã hết hàng'}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
              <Icon name="inventory_2" className="size-5" />
            </div>
          </div>

          {/* Variants Card */}
          <div className="bg-white border border-[#E5E2DA] rounded-2xl p-4 shadow-xs flex items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#737373] block">
                Biến thể đã thiết lập
              </span>
              <div className="text-xl font-extrabold text-[#1A1A1A] tabular-nums">
                {variants.length || 1} biến thể
              </div>
              <span className="text-[11px] text-indigo-700 font-semibold block">
                Ma trận SKU đang hoạt động
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700 shrink-0">
              <Icon name="tune" className="size-5" />
            </div>
          </div>

          {/* Performance Card */}
          <div className="bg-white border border-[#E5E2DA] rounded-2xl p-4 shadow-xs flex items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#737373] block">
                Hiệu suất bán hàng
              </span>
              <div className="text-xl font-extrabold text-[#1A1A1A] tabular-nums">
                Đã bán {soldCount}
              </div>
              <span className="text-[11px] text-amber-700 font-semibold flex items-center gap-1">
                <span>★ {rating}</span>
                <span className="text-[#737373] font-normal">
                  ({reviewCount} đánh giá)
                </span>
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 shrink-0">
              <Icon name="star" className="size-5" />
            </div>
          </div>
        </section>

        {/* 3. Balanced 2-Column Seller Inspection Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Column (4 Cols): Media Gallery + Organization Metadata */}
          <div className="lg:col-span-4 flex flex-col gap-5">
            {/* Media Preview Card */}
            <div className="bg-white border border-[#E5E2DA] rounded-2xl p-4 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#434343]">
                  Thư viện ảnh sản phẩm
                </h2>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FAF9F5] border border-[#E5E2DA] text-[#737373]">
                  {images.length} ảnh
                </span>
              </div>

              <div className="w-full aspect-square max-h-[300px] bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl overflow-hidden flex items-center justify-center p-3">
                <img
                  loading="lazy"
decoding="async"
src={activeImage}
                  alt={product?.name || 'Ảnh sản phẩm'}
                  className="w-full h-full object-contain rounded-lg"
                  onError={(e) => {
                    e.target.onerror = null
                    e.target.src = 'https://placehold.co/600x600?text=Nexus+Product'
                  }}
                />
              </div>

              {images.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto py-1">
                  {images.map((img, idx) => {
                    const isSelected = activeImage === img.url
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedImageUrl(img.url)}
                        className={`w-14 h-14 rounded-lg overflow-hidden border p-1 bg-white shrink-0 cursor-pointer transition ${
                          isSelected
                            ? 'border-2 border-[#E46E2E] ring-2 ring-[#E46E2E]/15'
                            : 'border-[#E5E2DA] opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img src={img.url} alt={img.alt} className="w-full h-full object-contain" loading="lazy" decoding="async"/>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Organization & Fulfillment Metadata Card (flex-1 to match right column height) */}
            <div className="bg-white border border-[#E5E2DA] rounded-2xl p-5 shadow-xs flex-1 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#434343] border-b border-[#F0ECE1] pb-2.5">
                  Tóm tắt phân loại &amp; Vận chuyển
                </h2>

                <div className="divide-y divide-[#F0ECE1] text-xs">
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[#737373]">Mã SKU chính</span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F5F3EC] border border-[#DED9CC] text-[#222222] font-mono text-xs font-bold shadow-2xs">
                      <Icon name="tag" className="size-3 text-stone-500 shrink-0" />
                      <span>{selectedVariant?.sku || product?.sku || 'N/A'}</span>
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[#737373]">Danh mục cửa hàng</span>
                    <span className="font-semibold text-[#222222] text-right">{categoryName}</span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[#737373]">Tình trạng</span>
                    <span className="font-semibold text-[#222222]">
                      {conditionLabel}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[#737373]">Hình thức bán</span>
                    <span className="font-semibold text-[#222222]">
                      {isAuction ? 'Đấu giá trực tiếp' : 'Giá cố định'}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[#737373]">Đóng gói &amp; Kích thước (GHN)</span>
                    <span className="font-semibold text-[#E46E2E] text-right">
                      {parcelInfo.summary}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[#737373]">Kho xuất hàng</span>
                    <span className="font-semibold text-[#222222]">
                      {inventory.warehouse === 'Seller Warehouse' ? 'Kho người bán' : (inventory.warehouse || 'Kho người bán')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Seller Partner Role Notice Box */}
              <div className="bg-[#FFF8F5] border border-[#E46E2E]/25 rounded-xl p-3.5 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-[#E46E2E]">
                  <Icon name="info" className="size-4" />
                  <span>Không gian quản lý Đối tác Người bán</span>
                </div>
                <p className="text-[#5A5A5A] leading-relaxed">
                  Bạn đang xem sản phẩm ở chế độ quản lý của Người bán. Tính năng đặt mua được tắt đối với chủ gian hàng.
                </p>
              </div>
            </div>
          </div>

          {/* Right Column (8 Cols): Variants Matrix Table + Description & Specs */}
          <div className="lg:col-span-8 flex flex-col gap-5">
            {/* Variants & Stock Breakdown Card */}
            <div className="bg-white border border-[#E5E2DA] rounded-2xl overflow-hidden shadow-xs">
              <div className="px-5 py-4 bg-[#FAF9F5]/70 border-b border-[#E5E2DA] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-sm font-bold text-[#1A1A1A]">
                    Bảng phân loại &amp; Giá sản phẩm
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-orange-100 text-[#C85A1B] border border-orange-200">
                    {variants.length || 1} biến thể
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setIsManageVariantsOpen(true)}
                  className="text-xs font-bold text-[#E46E2E] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Icon name="tune" className="size-3.5" />
                  <span>Quản lý biến thể</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E2DA] text-[10px] font-bold uppercase tracking-wider text-[#737373] bg-[#FAF9F5]/40">
                      <th className="py-3 px-4">Mã SKU</th>
                      <th className="py-3 px-4">Tên biến thể &amp; Thuộc tính</th>
                      <th className="py-3 px-4">Giá bán (VNĐ)</th>
                      <th className="py-3 px-4">Tồn kho</th>
                      <th className="py-3 px-4 text-right">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0ECE1]">
                    {variants.length > 0 ? (
                      variants.map((v, idx) => {
                        const isSelected = idx === selectedVariantIdx
                        const vStock = v.initialStock ?? v.stock ?? 10
                        const vPrice = v.price ?? displayPrice
                        const vStatus = String(v.status || 'ACTIVE').toUpperCase()
                        const attrText = Array.isArray(v.attributes)
                          ? v.attributes
                              .map((a) => `${a.name || a.attributeName}: ${a.value || a.attributeValue}`)
                              .join(' • ')
                          : typeof v.attributes === 'string'
                          ? v.attributes
                          : ''

                        return (
                          <tr
                            key={v.id || v.sku || idx}
                            onClick={() => handleSelectVariant(v, idx)}
                            className={`transition cursor-pointer ${
                              isSelected ? 'bg-[#FFF8F5]' : 'hover:bg-[#FAF9F5]'
                            }`}
                          >
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    isSelected ? 'bg-[#E46E2E]' : 'bg-transparent'
                                  }`}
                                />
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F5F3EC] border border-[#DED9CC] text-[#222222] font-mono text-xs font-bold tracking-tight shadow-2xs">
                                  <Icon name="tag" className="size-3 text-stone-500 shrink-0" />
                                  <span>{v.sku || `${product?.sku || 'SKU'}-${idx + 1}`}</span>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-[#1A1A1A]">
                                {v.variantName || v.variant_name || v.name || 'Biến thể tiêu chuẩn'}
                              </div>
                              {attrText && (
                                <div className="text-[11px] text-[#737373] mt-0.5">{attrText}</div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 font-bold text-[#1A1A1A] whitespace-nowrap tabular-nums">
                              {formatVND(vPrice)}
                            </td>
                            <td className="py-3.5 px-4 text-[#434343] font-medium whitespace-nowrap tabular-nums">
                              {vStock} sản phẩm
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                                  vStatus === 'ACTIVE'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-stone-100 text-stone-600 border-stone-300'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    vStatus === 'ACTIVE' ? 'bg-emerald-600' : 'bg-stone-400'
                                  }`}
                                />
                                {vStatus === 'ACTIVE' ? 'Đang bán' : 'Ngừng bán'}
                              </span>
                            </td>
                          </tr>
                        )
                      })
                    ) : (
                      <tr className="bg-[#FFF8F5]/50">
                        <td className="py-3.5 px-4 font-mono font-bold text-[#222222]">
                          {product?.sku || 'DEFAULT-SKU'}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-[#1A1A1A]">
                          Biến thể mặc định
                        </td>
                        <td className="py-3.5 px-4 font-bold text-[#1A1A1A] tabular-nums">
                          {formatVND(displayPrice)}
                        </td>
                        <td className="py-3.5 px-4 text-[#434343] font-medium tabular-nums">
                          {totalStock} sản phẩm
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                            Đang bán
                          </span>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Product Description & Specifications Card (flex-1 to match left column height) */}
            <div className="bg-white border border-[#E5E2DA] rounded-2xl overflow-hidden shadow-xs flex-1 flex flex-col">
              <div className="px-5 pt-3 border-b border-[#E5E2DA] bg-[#FAF9F5]/50 flex items-center gap-6">
                <button
                  type="button"
                  onClick={() => setActiveTab('description')}
                  className={`pb-3 text-xs font-bold border-b-2 transition cursor-pointer ${
                    activeTab === 'description'
                      ? 'border-[#E46E2E] text-[#E46E2E]'
                      : 'border-transparent text-[#737373] hover:text-[#222222]'
                  }`}
                >
                  Mô tả sản phẩm
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('specs')}
                  className={`pb-3 text-xs font-bold border-b-2 transition cursor-pointer ${
                    activeTab === 'specs'
                      ? 'border-[#E46E2E] text-[#E46E2E]'
                      : 'border-transparent text-[#737373] hover:text-[#222222]'
                  }`}
                >
                  Thông số kỹ thuật
                </button>
              </div>

              <div className="p-5 flex-1">
                {activeTab === 'description' ? (
                  (() => {
                    const fallbackDescription = `Sản phẩm ${product?.name || 'này'} thuộc danh mục ${categoryName} trên gian hàng của bạn. Nhấn "Chỉnh sửa sản phẩm" ở góc trên để cập nhật mô tả chi tiết, hình ảnh hoặc thông số đóng gói vận chuyển.`
                    const rawDesc = typeof product?.description === 'string' ? product.description : ''
                    const hasHtmlTags = /<[a-z][\s\S]*>/i.test(rawDesc)

                    if (hasHtmlTags) {
                      const cleanHtml = sanitizeDescriptionHtml(rawDesc)
                      if (cleanHtml && stripHtmlToPlainText(cleanHtml)) {
                        return (
                          <div
                            data-testid="seller-product-description-html"
                            className="text-xs sm:text-sm text-[#434343] leading-relaxed space-y-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-[#E46E2E] [&_blockquote]:pl-3 [&_blockquote]:italic [&_b]:font-bold [&_strong]:font-bold [&_pre]:bg-[#FAF9F5] [&_pre]:p-2.5 [&_pre]:rounded-lg [&_pre]:overflow-x-auto [&_pre]:font-mono"
                            dangerouslySetInnerHTML={{ __html: cleanHtml }}
                          />
                        )
                      }
                      return (
                        <div className="text-xs sm:text-sm text-[#434343] leading-relaxed whitespace-pre-line">
                          {fallbackDescription}
                        </div>
                      )
                    }

                    return (
                      <div className="text-xs sm:text-sm text-[#434343] leading-relaxed whitespace-pre-line">
                        {rawDesc.trim() || fallbackDescription}
                      </div>
                    )
                  })()
                ) : (
                  <div className="divide-y divide-[#F0ECE1] text-xs">
                    {specifications.map((spec, idx) => (
                      <div key={idx} className="py-2.5 flex items-center justify-between gap-4">
                        <span className="text-[#737373] font-medium">{spec.label || spec.name}</span>
                        <span className="text-[#222222] font-semibold text-right">{spec.value}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Buyer Reviews Section */}
        <section className="bg-white border border-[#E5E0D5] rounded-2xl p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#F0ECE1]">
            <div className="flex items-center gap-2">
              <Icon name="reviews" className="text-[20px] text-[#E46E2E]" />
              <h2 className="text-sm sm:text-base font-bold text-[#1A1A1A]">
                Đánh giá từ người mua ({reviewCount})
              </h2>
            </div>
            <span className="text-xs font-semibold text-[#E46E2E]">
              ★ {rating} / 5.0
            </span>
          </div>
          <ProductBuyerReviews
            product={product}
            preloadedReviews={sellerReviews}
            preloadedSummary={reviewSummary}
          />
        </section>
      </main>

      {/* Manage Variants Modal */}
      {isManageVariantsOpen && modalProduct && (
        <ManageVariantsModal
          product={modalProduct}
          onClose={() => setIsManageVariantsOpen(false)}
          onVariantsChange={(updatedList) => {
            setLiveVariants(updatedList)
          }}
        />
      )}

      {/* Seller Console Footer */}
      <SellerFooter />
    </div>
  )
}

export default SellerProductDetailView

