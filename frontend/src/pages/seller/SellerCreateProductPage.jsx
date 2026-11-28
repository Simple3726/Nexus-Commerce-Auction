import { useState, useEffect, useRef, useMemo, lazy, Suspense } from 'react'
import SellerHeader from '../../components/layout/SellerHeader'
import BasicInfoCard from '../../components/seller/create-product/BasicInfoCard'
import InventoryCard from '../../components/seller/create-product/InventoryCard'
import PricingCard from '../../components/seller/create-product/PricingCard'
import ProductStatusCard from '../../components/seller/create-product/ProductStatusCard'
import OrganizationCard from '../../components/seller/create-product/OrganizationCard'

const SellerFooter = lazy(() => import('../../components/layout/SellerFooter'))
const ProductMediaCard = lazy(() => import('../../components/seller/create-product/ProductMediaCard'))
import Icon from '../../components/common/Icon'
import NexusLoader from '../../components/loading/NexusLoader'
import { navigate } from '../../utils/navigation'
import {
  saveSellerProduct,
  updateStoredSellerProduct,
  normalizeCondition,
  getStoredSellerProducts,
  getSellerProducts,
  getProductVariants,
  getFulfillmentInventory,
  getActiveSellerId,
  isUuid,
  getProductPricingCache,
  saveProductPricingCache,
  saveVariantImagesCache,
  getVariantAttributesCache,
  saveVariantAttributesCache,
  extractVariantImagesFromProductImages,
} from '../../api/seller/products'
import { getProductById } from '../../api/catalog'
import { useNotifications } from '../../context/NotificationContext'
import { getStoredSellerCategories, restoreSellerOriginalName } from '../../api/seller/categories'
import {
  extractProductId,
  toSlug,
  toSellerEditProductPath,
  saveSlugMapping,
} from '../../utils/productSlug'

const BRAND_ATTR_ID = 'a1111111-2222-3333-4444-555555555555'
const TYPE_ATTR_ID = 'a2222222-3333-4444-5555-666666666666'

function normalizeOrgAttributes(rawAttrs) {
  const defaultAttrs = [
    { attribute_id: BRAND_ATTR_ID, value: '' },
    { attribute_id: TYPE_ATTR_ID, value: '' },
  ]
  if (!Array.isArray(rawAttrs) || rawAttrs.length === 0) {
    return defaultAttrs
  }
  const map = new Map()
  rawAttrs.forEach((a) => {
    const attrId = a?.attribute_id || a?.attributeId
    if (attrId) {
      map.set(attrId, {
        ...a,
        attribute_id: attrId,
        attributeId: attrId,
        value: a.value ?? '',
      })
    }
  })
  const result = defaultAttrs.map((def) => map.get(def.attribute_id) || def)
  map.forEach((val, key) => {
    if (key !== BRAND_ATTR_ID && key !== TYPE_ATTR_ID) {
      result.push(val)
    }
  })
  return result
}

/**
 * Normalizes product images for the edit form so all unique photos from
 * the product detail response (main images + any additional product images)
 * are preserved with clean URLs.
 */
function normalizeEditProductImages(rawImages = [], fallbackThumbnail = '') {
  const cleanThumb = fallbackThumbnail ? String(fallbackThumbnail).split('#')[0] : ''

  if (Array.isArray(rawImages) && rawImages.length > 0) {
    const { mainImages } = extractVariantImagesFromProductImages(rawImages)
    const seen = new Map()
    const combined = []

    const pushImg = (img, idx) => {
      const rawUrl =
        typeof img === 'string'
          ? img
          : img?.imageUrl || img?.image_url || img?.url || ''
      const cleanUrl = rawUrl ? String(rawUrl).split('#')[0] : ''
      if (!cleanUrl) return

      const isExplicitPrimary = Boolean(
        typeof img === 'object' && (img?.is_primary ?? img?.isPrimary)
      )

      if (seen.has(cleanUrl)) {
        if (isExplicitPrimary) {
          const existingIdx = seen.get(cleanUrl)
          combined[existingIdx].is_primary = true
          combined[existingIdx].isPrimary = true
        }
        return
      }

      seen.set(cleanUrl, combined.length)
      combined.push({
        id: (typeof img === 'object' && img?.id) || `img-${combined.length}`,
        media_id: typeof img === 'object' ? img?.mediaId || img?.media_id : undefined,
        mediaId: typeof img === 'object' ? img?.mediaId || img?.media_id : undefined,
        image_url: cleanUrl,
        imageUrl: cleanUrl,
        url: cleanUrl,
        is_primary: isExplicitPrimary,
        isPrimary: isExplicitPrimary,
        sort_order: Number(
          (typeof img === 'object' ? img?.sortOrder ?? img?.sort_order : undefined) ?? idx
        ),
        sortOrder: Number(
          (typeof img === 'object' ? img?.sortOrder ?? img?.sort_order : undefined) ?? idx
        ),
      })
    }

    const sourceImages = mainImages.length > 0 ? mainImages : rawImages
    sourceImages.forEach((img, idx) => pushImg(img, idx))

    if (combined.length > 0) {
      let primaryIdx = combined.findIndex((i) => i.is_primary)
      if (primaryIdx < 0 && cleanThumb) {
        primaryIdx = combined.findIndex((i) => i.image_url === cleanThumb)
      }
      if (primaryIdx < 0) {
        primaryIdx = 0
      }
      return combined.map((item, idx) => ({
        ...item,
        is_primary: idx === primaryIdx,
        isPrimary: idx === primaryIdx,
        sort_order: idx,
        sortOrder: idx,
      }))
    }
  }

  if (cleanThumb) {
    return [
      {
        id: 'primary-img',
        image_url: cleanThumb,
        imageUrl: cleanThumb,
        url: cleanThumb,
        is_primary: true,
        isPrimary: true,
        sort_order: 0,
        sortOrder: 0,
      },
    ]
  }

  return []
}

/**
 * Clean initial form state for standard E-Commerce & Auction products
 * @see API schema: CreateProductRequest
 */
const INITIAL_FORM = {
  // ── Basic Info ──────────────────────────────────────────────
  name: '',
  description: '',
  condition: 'NEW',

  // ── Pricing ─────────────────────────────────────────────────
  display_price: '',
  compare_at_price: '',
  cost_per_item: '',
  currency: 'VND',
  is_auction_enabled: false,

  // ── Parcel Weight & Dimensions (GHN Shipping) ───────────────
  weight_grams: 500,
  length_cm: 20,
  width_cm: 15,
  height_cm: 10,

  // ── Status ──────────────────────────────────────────────────
  status: 'ACTIVE',

  // ── Organization ────────────────────────────────────────────
  category_id: '',
  category_name: '',
  attributes: [
    { attribute_id: BRAND_ATTR_ID, value: '' },
    { attribute_id: TYPE_ATTR_ID, value: '' },
  ],

  // ── Variants ────────────────────────────────────────────────
  variants: [
    {
      sku: '',
      variant_name: '',
      price: '',
      stock: '',
      initialStock: '',
      status: 'ACTIVE',
      image_url: '',
      images: [],
      attributes: [],
    },
  ],

  // ── Images ──────────────────────────────────────────────────
  images: [],
}

function SellerCreateProductPage() {
  const { addNotification } = useNotifications()
  const [activeTab, setActiveTab] = useState('products')

  const searchParams =
    typeof window !== 'undefined' && window.location?.search
      ? new URLSearchParams(window.location.search)
      : null
  const rawEditParam =
    searchParams?.get('id') ||
    searchParams?.get('editId') ||
    (typeof window !== 'undefined'
      ? decodeURIComponent(
          window.location.pathname.match(/\/seller\/products?\/edit\/([^/?#]+)/)?.[1] || ''
        )
      : '')
  const editId = rawEditParam ? extractProductId(rawEditParam) : ''
  const isEditMode = Boolean(rawEditParam)

  const initialResolvedId = useMemo(() => {
    if (!rawEditParam) return ''
    if (editId && (isUuid(editId) || /^(prod-|bds-|job-)/i.test(editId))) return editId
    if (typeof window !== 'undefined') {
      try {
        const stored = getStoredSellerProducts()
        const storedItem = stored.find(
          (p) =>
            p.id === editId ||
            p.slug === rawEditParam ||
            toSlug(p.name) === rawEditParam ||
            toSlug(p.name) === editId
        )
        if (storedItem?.id) return storedItem.id
      } catch {
        // ignore
      }
    }
    return editId || ''
  }, [rawEditParam, editId])

  const resolvedEditIdRef = useRef(initialResolvedId)
  const initialCategoryId = useRef(null)
  const userModifiedImagesRef = useRef(false)
  const userModifiedOrgAttrsRef = useRef(false)
  const userModifiedVariantsRef = useRef(false)
  const [isLoadingProduct, setIsLoadingProduct] = useState(isEditMode)

  const [formData, setFormData] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const params = new URLSearchParams(window.location.search)
        const rawParam =
          params.get('id') ||
          params.get('editId') ||
          decodeURIComponent(
            window.location.pathname.match(/\/seller\/products?\/edit\/([^/?#]+)/)?.[1] || ''
          )

        if (rawParam) {
          const extracted = extractProductId(rawParam)
          const stored = getStoredSellerProducts()
          const storedItem = stored.find(
            (p) =>
              p.id === extracted ||
              p.slug === rawParam ||
              toSlug(p.name) === rawParam ||
              toSlug(p.name) === extracted
          )
          const targetId = storedItem?.id || extracted
          if (storedItem?.id && !isUuid(rawParam)) {
            saveSlugMapping(rawParam, storedItem.id)
          }
          const sessionProductRaw = window.sessionStorage?.getItem(`nexus_edit_product_${targetId}`)
          const sessionProduct = sessionProductRaw ? JSON.parse(sessionProductRaw) : null
          const cachedPricing = getProductPricingCache(targetId)
          const found =
            storedItem && sessionProduct
              ? {
                  ...storedItem,
                  ...sessionProduct,
                  images:
                    Array.isArray(sessionProduct.images) &&
                    sessionProduct.images.length >= (storedItem.images?.length || 0)
                      ? sessionProduct.images
                      : storedItem.images || [],
                }
              : storedItem || sessionProduct

          const displayPrice =
            cachedPricing?.display_price ??
            cachedPricing?.displayPrice ??
            found?.display_price ??
            found?.displayPrice ??
            found?.price ??
            ''

          const comparePrice =
            cachedPricing?.compare_at_price ??
            cachedPricing?.compareAtPrice ??
            found?.compare_at_price ??
            found?.compareAtPrice ??
            found?.original_price ??
            found?.originalPrice ??
            ''

          const costPrice =
            cachedPricing?.cost_per_item ??
            cachedPricing?.costPerItem ??
            found?.cost_per_item ??
            found?.costPerItem ??
            ''

          const categoryId =
            found?.categoryId ||
            found?.category_id ||
            found?.category?.id ||
            cachedPricing?.category_id ||
            ''

          const categoryName =
            found?.category?.name ||
            found?.categoryName ||
            (typeof found?.category === 'string' ? found.category : '') ||
            cachedPricing?.category_name ||
            ''

          if (found || cachedPricing) {
            const {
              pricingMeta: initImgMeta,
              stockMap: initStockMap,
              variantAttrsMap: initVariantAttrsMap,
            } = extractVariantImagesFromProductImages(found?.images || [])
            const initAttrsCache = getVariantAttributesCache(targetId)
            const rawOrgAttrs =
              (Array.isArray(cachedPricing?.attributes) && cachedPricing.attributes.some((a) => a?.value))
                ? cachedPricing.attributes
                : (Array.isArray(found?.attributes) && found.attributes.some((a) => a?.value))
                ? found.attributes
                : (Array.isArray(initImgMeta?.attributes) && initImgMeta.attributes.some((a) => a?.value))
                ? initImgMeta.attributes
                : cachedPricing?.attributes || found?.attributes || initImgMeta?.attributes || INITIAL_FORM.attributes

            const weightGramsInit =
              cachedPricing?.weight_grams ??
              cachedPricing?.weightGrams ??
              initImgMeta?.weight_grams ??
              found?.weight_grams ??
              found?.weightGrams ??
              500
            const lengthCmInit =
              cachedPricing?.length_cm ??
              cachedPricing?.lengthCm ??
              initImgMeta?.length_cm ??
              found?.length_cm ??
              found?.lengthCm ??
              20
            const widthCmInit =
              cachedPricing?.width_cm ??
              cachedPricing?.widthCm ??
              initImgMeta?.width_cm ??
              found?.width_cm ??
              found?.widthCm ??
              15
            const heightCmInit =
              cachedPricing?.height_cm ??
              cachedPricing?.heightCm ??
              initImgMeta?.height_cm ??
              found?.height_cm ??
              found?.heightCm ??
              10

            return {
              ...INITIAL_FORM,
              name: restoreSellerOriginalName(found?.name || ''),
              description: found?.description || '',
              condition: normalizeCondition(found?.condition || 'NEW'),
              display_price: displayPrice,
              compare_at_price: comparePrice,
              cost_per_item: costPrice,
              weight_grams: weightGramsInit,
              length_cm: lengthCmInit,
              width_cm: widthCmInit,
              height_cm: heightCmInit,
              status: found?.status || 'ACTIVE',
              currency: found?.currency || 'VND',
              is_auction_enabled: Boolean(found?.isAuctionEnabled ?? found?.is_auction_enabled),
              category_id: categoryId,
              category_name: restoreSellerOriginalName(categoryName),
              attributes: normalizeOrgAttributes(rawOrgAttrs),
              images: normalizeEditProductImages(
                found?.images,
                found?.thumbnail || found?.primary_image_url || found?.primaryImageUrl
              ),
              variants: Array.isArray(found?.variants) && found.variants.length > 0
                ? found.variants.map((v) => {
                    const skuUpper = (v.sku || '').trim().toUpperCase()
                    const resolvedVStock =
                      v.quantityAvailable ??
                      v.quantity_available ??
                      v.stock ??
                      v.initialStock ??
                      (skuUpper && initStockMap?.[skuUpper]) ??
                      0
                    const vAttrs =
                      Array.isArray(v.attributes) && v.attributes.length > 0
                        ? v.attributes
                        : initAttrsCache[v.id] ||
                          (skuUpper && initAttrsCache[skuUpper]) ||
                          (skuUpper && initVariantAttrsMap?.[skuUpper]) ||
                          []
                    return {
                      id: v.id,
                      sku: v.sku || '',
                      variant_name: v.variant_name || v.variantName || 'Standard',
                      variantName: v.variant_name || v.variantName || 'Standard',
                      price: v.price ?? displayPrice ?? '',
                      stock: resolvedVStock,
                      initialStock: resolvedVStock,
                      status: v.status || 'ACTIVE',
                      image_url: v.image_url || v.thumbnail || '',
                      images: Array.isArray(v.images) && v.images.length > 0 ? v.images : (v.image_url ? [v.image_url] : []),
                      attributes: (vAttrs || []).map((a) => ({
                        ...a,
                        attribute_id: a.attributeId || a.attribute_id,
                        attributeId: a.attributeId || a.attribute_id,
                        code: a.code || '',
                        name: a.name || '',
                      })),
                    }
                  })
                : [
                    {
                      sku: found?.sku || '',
                      variant_name: 'Standard',
                      price: displayPrice,
                      stock: cachedPricing?.stock ?? found?.stock ?? 10,
                      status: 'ACTIVE',
                      image_url: found?.thumbnail || '',
                      images: [],
                      attributes: [],
                    },
                  ],
            }
          }
        }
      } catch {
        // continue
      }
    }
    return INITIAL_FORM
  })

  // Load product details from Backend API when in edit mode
  useEffect(() => {
    if (!rawEditParam) return

    let isCancelled = false

    async function loadEditProduct() {
      setIsLoadingProduct(true)
      let found = null
      let targetId = resolvedEditIdRef.current || editId
      try {
        const stored = getStoredSellerProducts()
        const storedItem = stored.find(
          (p) =>
            p.id === targetId ||
            p.slug === rawEditParam ||
            toSlug(p.name) === rawEditParam
        )
        if (storedItem) {
          found = { ...storedItem }
          targetId = storedItem.id
          resolvedEditIdRef.current = targetId
          if (!isUuid(rawEditParam)) {
            saveSlugMapping(rawEditParam, targetId)
          }
        }

        // If targetId is still a slug (e.g. direct URL load or page refresh without cache),
        // resolve it to the actual product ID via the seller product list first.
        if (!isUuid(targetId) && !found) {
          try {
            const sellerList = await getSellerProducts({ status: 'ALL' })
            if (Array.isArray(sellerList)) {
              const matched = sellerList.find(
                (p) =>
                  p.id === targetId ||
                  p.slug === rawEditParam ||
                  toSlug(p.name) === rawEditParam
              )
              if (matched && !isCancelled) {
                found = { ...matched }
                targetId = matched.id
                resolvedEditIdRef.current = targetId
                saveSlugMapping(rawEditParam, targetId)
              }
            }
          } catch {
            // ignore
          }
        }

        // Always fetch full product detail from GET /api/v1/products/{id} when targetId is a UUID,
        // because the summary list endpoint (GET /api/v1/seller/products) only returns a single
        // thumbnail and omits the full images array.
        if (isUuid(targetId)) {
          resolvedEditIdRef.current = targetId
          try {
            const detail = await getProductById(targetId)
            if (detail && !isCancelled) {
              if (!isUuid(rawEditParam)) {
                saveSlugMapping(rawEditParam, detail.id || targetId)
              }
              const detailImages =
                Array.isArray(detail.images) && detail.images.length > 0
                  ? detail.images
                  : Array.isArray(found?.images) && found.images.length > 0
                  ? found.images
                  : []
              found = found
                ? {
                    ...found,
                    ...detail,
                    categoryId:
                      detail.categoryId ||
                      detail.category_id ||
                      found.categoryId ||
                      found.category_id,
                    category_id:
                      detail.category_id ||
                      detail.categoryId ||
                      found.category_id ||
                      found.categoryId,
                    category:
                      detail.category &&
                      (typeof detail.category === 'string'
                        ? detail.category !== 'Store Category'
                        : detail.category.name !== 'Store Category')
                        ? detail.category
                        : found.category || detail.category,
                    images: detailImages,
                  }
                : { ...detail, images: detailImages }
            }
          } catch {
            // ignore
          }
        }

        if (found?.id) {
          try {
            const vars = await getProductVariants(found.id, { productImages: found.images })
            if (Array.isArray(vars) && vars.length > 0) {
              const liveInvResults = await Promise.allSettled(
                vars.map((v) =>
                  v.id ? getFulfillmentInventory(v.id) : Promise.resolve(null)
                )
              )
              const liveInvMap = new Map()
              vars.forEach((v, idx) => {
                const res = liveInvResults[idx]
                if (res?.status === 'fulfilled' && res.value) {
                  const qty = res.value.quantity_available ?? res.value.quantityAvailable
                  if (qty !== undefined && qty !== null && !isNaN(Number(qty))) {
                    liveInvMap.set(String(v.id), Math.max(0, Number(qty)))
                  }
                }
              })

              const prevVarMap = new Map()
              if (Array.isArray(found.variants)) {
                found.variants.forEach((pv) => {
                  if (pv.id) prevVarMap.set(String(pv.id), pv)
                  if (pv.sku) prevVarMap.set(String(pv.sku).trim().toUpperCase(), pv)
                })
              }

              found.variants = vars.map((v) => {
                const skuUpper = (v.sku || '').trim().toUpperCase()
                const prevV = (v.id && prevVarMap.get(String(v.id))) || (skuUpper && prevVarMap.get(skuUpper))
                const resolvedImages =
                  Array.isArray(v.images) && v.images.length > 0
                    ? v.images
                    : Array.isArray(prevV?.images) && prevV.images.length > 0
                    ? prevV.images
                    : v.image_url
                    ? [v.image_url]
                    : prevV?.image_url
                    ? [prevV.image_url]
                    : []

                const rawVAttrs =
                  Array.isArray(v.attributes) && v.attributes.length > 0
                    ? v.attributes
                    : Array.isArray(prevV?.attributes) && prevV.attributes.length > 0
                    ? prevV.attributes
                    : []

                const liveQty = v.id ? liveInvMap.get(String(v.id)) : undefined
                const resolvedStock = liveQty ?? v.stock ?? v.initialStock ?? prevV?.stock ?? 0

                return {
                  ...v,
                  images: resolvedImages,
                  image_url: resolvedImages[0] || v.image_url || '',
                  stock: resolvedStock,
                  initialStock: resolvedStock,
                  attributes: (rawVAttrs || []).map((a) => ({
                    ...a,
                    attribute_id: a.attributeId || a.attribute_id,
                    attributeId: a.attributeId || a.attribute_id,
                    code: a.code || '',
                    name: a.name || '',
                  })),
                }
              })
            }
          } catch {
            // ignore
          }
        }

        if (!found || (!found.categoryId && !found.category_id) || found.status === 'DRAFT' || found.status === 'INACTIVE') {
          try {
            const sellerList = await getSellerProducts({ status: 'ALL' })
            if (Array.isArray(sellerList)) {
              const matched = sellerList.find(
                (p) =>
                  p.id === targetId ||
                  p.slug === rawEditParam ||
                  toSlug(p.name) === rawEditParam
              )
              if (matched && !isCancelled) {
                targetId = matched.id
                resolvedEditIdRef.current = targetId
                if (!isUuid(rawEditParam)) {
                  saveSlugMapping(rawEditParam, targetId)
                }
                const preservedImages =
                  Array.isArray(found?.images) && found.images.length > 0
                    ? found.images
                    : Array.isArray(matched.images) && matched.images.length > 0
                    ? matched.images
                    : []
                found = found
                  ? {
                      ...matched,
                      ...found,
                      categoryId:
                        found.categoryId ||
                        found.category_id ||
                        matched.categoryId ||
                        matched.category_id,
                      category_id:
                        found.category_id ||
                        found.categoryId ||
                        matched.category_id ||
                        matched.categoryId,
                      category:
                        found.category &&
                        (typeof found.category === 'string'
                          ? found.category !== 'Store Category'
                          : found.category.name !== 'Store Category')
                          ? found.category
                          : matched.category || found.category,
                      images: preservedImages,
                    }
                  : matched
              }
            }
          } catch {
            // ignore
          }
        }

        const effectiveId = found?.id || targetId
        if (effectiveId) {
          resolvedEditIdRef.current = effectiveId
        }
        if (found?.name && effectiveId && typeof window !== 'undefined') {
          const canonicalEditPath = toSellerEditProductPath(found)
          const currentPathWithSearch = `${window.location.pathname}${window.location.search}`
          if (canonicalEditPath && currentPathWithSearch !== canonicalEditPath) {
            window.history.replaceState({}, '', canonicalEditPath)
          }
        }

        const cachedPricing = getProductPricingCache(effectiveId)
        const { pricingMeta: imgPricingMeta } = extractVariantImagesFromProductImages(found?.images || [])

        if ((found || cachedPricing) && !isCancelled) {
          const displayPrice =
            cachedPricing?.display_price ??
            cachedPricing?.displayPrice ??
            found?.display_price ??
            found?.displayPrice ??
            found?.price ??
            found?.variants?.[0]?.price ??
            ''

          const comparePrice =
            cachedPricing?.compare_at_price ??
            cachedPricing?.compareAtPrice ??
            imgPricingMeta?.compare_at_price ??
            found?.compare_at_price ??
            found?.compareAtPrice ??
            found?.original_price ??
            found?.originalPrice ??
            ''

          const costPrice =
            cachedPricing?.cost_per_item ??
            cachedPricing?.costPerItem ??
            imgPricingMeta?.cost_per_item ??
            found?.cost_per_item ??
            found?.costPerItem ??
            ''

          const weightGramsVal =
            cachedPricing?.weight_grams ??
            cachedPricing?.weightGrams ??
            imgPricingMeta?.weight_grams ??
            found?.weight_grams ??
            found?.weightGrams ??
            null
          const lengthCmVal =
            cachedPricing?.length_cm ??
            cachedPricing?.lengthCm ??
            imgPricingMeta?.length_cm ??
            found?.length_cm ??
            found?.lengthCm ??
            null
          const widthCmVal =
            cachedPricing?.width_cm ??
            cachedPricing?.widthCm ??
            imgPricingMeta?.width_cm ??
            found?.width_cm ??
            found?.widthCm ??
            null
          const heightCmVal =
            cachedPricing?.height_cm ??
            cachedPricing?.heightCm ??
            imgPricingMeta?.height_cm ??
            found?.height_cm ??
            found?.heightCm ??
            null

          const resolvedCategoryId =
            found?.sellerCategoryId ||
            found?.storeCategoryId ||
            found?.categoryId ||
            found?.category_id ||
            found?.category?.id ||
            cachedPricing?.category_id ||
            null

          if (resolvedCategoryId) {
            initialCategoryId.current = resolvedCategoryId
          }

          setFormData((prev) => {
            const normalizedImages = normalizeEditProductImages(
              found?.images,
              found?.thumbnail || found?.primary_image_url || found?.primaryImageUrl
            )
            const rawOrgAttrs =
              (Array.isArray(cachedPricing?.attributes) && cachedPricing.attributes.some((a) => a?.value))
                ? cachedPricing.attributes
                : (Array.isArray(imgPricingMeta?.attributes) && imgPricingMeta.attributes.some((a) => a?.value))
                ? imgPricingMeta.attributes
                : (Array.isArray(found?.attributes) && found.attributes.some((a) => a?.value))
                ? found.attributes
                : prev.attributes

            return {
              ...prev,
              name: restoreSellerOriginalName(found?.name || prev.name),
              description: found?.description || found?.long_description || prev.description,
              condition: normalizeCondition(found?.condition || prev.condition),
              display_price: displayPrice !== '' ? displayPrice : prev.display_price,
              compare_at_price: comparePrice !== '' ? comparePrice : prev.compare_at_price,
              cost_per_item: costPrice !== '' ? costPrice : prev.cost_per_item,
              weight_grams: weightGramsVal ?? prev.weight_grams ?? 500,
              length_cm: lengthCmVal ?? prev.length_cm ?? 20,
              width_cm: widthCmVal ?? prev.width_cm ?? 15,
              height_cm: heightCmVal ?? prev.height_cm ?? 10,
              status: prev.status !== INITIAL_FORM.status ? prev.status : (found?.status || prev.status),
              currency: found?.currency || prev.currency,
              is_auction_enabled: Boolean(found?.isAuctionEnabled ?? found?.is_auction_enabled ?? prev.is_auction_enabled),
              category_id: resolvedCategoryId || prev.category_id,
              category_name: restoreSellerOriginalName(
                found?.category?.name ||
                  (typeof found?.category === 'string' ? found.category : '') ||
                  prev.category_name
              ),
              attributes: userModifiedOrgAttrsRef.current
                ? prev.attributes
                : normalizeOrgAttributes(rawOrgAttrs),
              images: userModifiedImagesRef.current
                ? prev.images
                : normalizedImages.length > 0
                ? normalizedImages
                : prev.images,
              variants: userModifiedVariantsRef.current
                ? prev.variants
                : Array.isArray(found?.variants) && found.variants.length > 0
                ? found.variants.map((v, vIdx) => {
                    const prevVar = prev.variants?.[vIdx]
                    const vAttrs =
                      Array.isArray(v.attributes) && v.attributes.length > 0
                        ? v.attributes
                        : Array.isArray(prevVar?.attributes) && prevVar.attributes.length > 0
                        ? prevVar.attributes
                        : []
                    return {
                      ...v,
                      variant_name: v.variant_name || v.variantName || 'Standard',
                      variantName: v.variant_name || v.variantName || 'Standard',
                      images: Array.isArray(v.images) && v.images.length > 0 ? v.images : (v.image_url ? [v.image_url] : []),
                      image_url: (Array.isArray(v.images) && v.images[0]) || v.image_url || '',
                      attributes: (vAttrs || []).map((a) => ({
                        ...a,
                        attribute_id: a.attributeId || a.attribute_id,
                        attributeId: a.attributeId || a.attribute_id,
                        code: a.code || '',
                        name: a.name || '',
                      })),
                    }
                  })
                : [
                    {
                      sku: found?.sku || prev.variants?.[0]?.sku || '',
                      variant_name: 'Standard',
                      price: displayPrice !== '' ? displayPrice : prev.variants?.[0]?.price || '',
                      stock: cachedPricing?.stock ?? found?.stock ?? prev.variants?.[0]?.stock ?? 10,
                      status: 'ACTIVE',
                      image_url: found?.thumbnail || prev.variants?.[0]?.image_url || '',
                      images: [],
                      attributes: prev.variants?.[0]?.attributes || [],
                    },
                  ],
            }
          })
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingProduct(false)
        }
      }
    }

    loadEditProduct()

    return () => {
      isCancelled = true
    }
  }, [rawEditParam, editId])

  const [toast, setToast] = useState(() => {
    if (typeof window !== 'undefined' && window.location?.search) {
      try {
        const params = new URLSearchParams(window.location.search)
        const catName = params.get('category')
        if (catName) {
          return `Đã chọn danh mục: "${catName}"`
        }
      } catch {
        // ignore
      }
    }
    return null
  })
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleChange = (field, value) => {
    if (field === 'images') {
      userModifiedImagesRef.current = true
    }
    if (field === 'attributes') {
      userModifiedOrgAttrsRef.current = true
    }
    if (field === 'variants') {
      userModifiedVariantsRef.current = true
    }
    setFormData((prev) => {
      const next = { ...prev, [field]: value }
      if (field === 'images' && Array.isArray(prev.images) && Array.isArray(value)) {
        const nextCleanSet = new Set(
          value
            .map((img) => {
              const u = typeof img === 'string' ? img : (img?.image_url || img?.imageUrl || img?.url || '')
              return u ? String(u).split('#')[0] : ''
            })
            .filter(Boolean)
        )
        const removedCleanSet = new Set(
          prev.images
            .map((img) => {
              const u = typeof img === 'string' ? img : (img?.image_url || img?.imageUrl || img?.url || '')
              return u ? String(u).split('#')[0] : ''
            })
            .filter((u) => u && !nextCleanSet.has(u))
        )
        if (removedCleanSet.size > 0 && Array.isArray(prev.variants)) {
          next.variants = prev.variants.map((v) => {
            const vImgs = (Array.isArray(v.images) ? v.images : []).filter((u) => {
              const clean = typeof u === 'string' ? u.split('#')[0] : ''
              return clean && !removedCleanSet.has(clean)
            })
            const vImgUrlClean = v.image_url ? String(v.image_url).split('#')[0] : ''
            const nextImgUrl = removedCleanSet.has(vImgUrlClean) ? (vImgs[0] || '') : (v.image_url || vImgs[0] || '')
            return {
              ...v,
              images: vImgs,
              image_url: nextImgUrl,
            }
          })
        }
      }
      if (field === 'display_price' && Array.isArray(prev.variants) && prev.variants.length === 1) {
        if (!prev.variants[0].price || String(prev.variants[0].price) === String(prev.display_price)) {
          next.variants = [{ ...prev.variants[0], price: value }]
        }
      }
      return next
    })
  }

  const showToast = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3500)
  }

  const handleCancel = () => {
    navigate('/seller/products')
  }

  const validateForm = () => {
    if (!formData.name || !formData.name.trim()) {
      showToast('Vui lòng nhập tên sản phẩm!')
      return false
    }
    const price = parseFloat(formData.display_price)
    if (isNaN(price) || price <= 0) {
      showToast('Vui lòng nhập giá bán hợp lệ lớn hơn 0!')
      return false
    }

    if (Array.isArray(formData.variants) && formData.variants.length > 0) {
      const skus = formData.variants.map((v) => (v.sku || '').trim().toUpperCase()).filter(Boolean)
      const uniqueSkus = new Set(skus)
      if (uniqueSkus.size !== skus.length) {
        showToast('Phát hiện trùng mã SKU giữa các biến thể! Mỗi biến thể phải có một mã SKU duy nhất.')
        return false
      }

      const comboKeys = formData.variants
        .map((v) => {
          const attrs = Array.isArray(v.attributes) ? v.attributes : []
          return attrs
            .filter((a) => a.value)
            .map((a) => `${a.name || a.code || a.attribute_id}:${a.value}`)
            .sort()
            .join(' | ')
        })
        .filter(Boolean)

      const uniqueCombos = new Set(comboKeys)
      if (uniqueCombos.size !== comboKeys.length) {
        showToast(
          'Phát hiện trùng tổ hợp thuộc tính biến thể! Vui lòng chọn thuộc tính khác biệt cho từng biến thể.'
        )
        return false
      }
    }

    // Chặn lưu URL blob: rác khi MinIO offline
    const hasBlobImages = (formData.images || []).some(
      (img) => String(img.image_url || img.imageUrl || img.url || '').startsWith('blob:') || img.is_local_fallback
    )
    const hasBlobVariantImages = (formData.variants || []).some((v) =>
      (v.images || []).some((url) => String(url || '').startsWith('blob:')) ||
      String(v.image_url || '').startsWith('blob:')
    )
    if (hasBlobImages || hasBlobVariantImages) {
      showToast('Ảnh sản phẩm chưa được tải lên máy chủ MinIO/S3 (đang là URL blob tạm thời). Vui lòng kiểm tra dịch vụ lưu trữ và tải lại ảnh!')
      return false
    }

    return true
  }

  const handleSaveDraft = async () => {
    if (!formData.name || !formData.name.trim()) {
      showToast('Vui lòng nhập ít nhất tên sản phẩm để lưu bản nháp!')
      return
    }

    if (!formData.category_id) {
      showToast('Vui lòng chọn hoặc tạo Danh mục Cửa hàng trước khi lưu bản nháp!')
      return
    }

    const hasBlobDraft =
      (formData.images || []).some(
        (img) => String(img.image_url || img.imageUrl || img.url || '').startsWith('blob:') || img.is_local_fallback
      ) ||
      (formData.variants || []).some(
        (v) =>
          (v.images || []).some((url) => String(url || '').startsWith('blob:')) ||
          String(v.image_url || '').startsWith('blob:')
      )
    if (hasBlobDraft) {
      showToast('Ảnh sản phẩm chưa được tải lên máy chủ MinIO/S3 (đang là URL blob tạm thời). Vui lòng kiểm tra dịch vụ lưu trữ và tải lại ảnh!')
      return
    }

    setIsSubmitting(true)
    const price = parseFloat(formData.display_price) || 0
    const primaryImg =
      formData.images?.find((i) => Boolean(i.is_primary ?? i.isPrimary))?.image_url ||
      formData.images?.find((i) => Boolean(i.is_primary ?? i.isPrimary))?.imageUrl ||
      formData.images?.[0]?.image_url ||
      formData.images?.[0]?.imageUrl ||
      formData.variants?.[0]?.image_url ||
      ''

    const matchedStoreCat = (() => {
      try {
        const storeCats = getStoredSellerCategories() || []
        return storeCats.find((c) => String(c.id || c.storeCategoryId) === String(formData.category_id))
      } catch {
        return null
      }
    })()
    const categoryName =
      (formData.category_name && formData.category_name !== 'Store Category' ? formData.category_name : null) ||
      matchedStoreCat?.name ||
      ''

    const totalVariantStock =
      Array.isArray(formData.variants) && formData.variants.length > 0
        ? formData.variants.reduce((sum, v) => {
            const s = v?.stock ?? v?.initialStock
            return sum + (s !== undefined && s !== null && s !== '' ? Math.max(0, parseInt(s, 10) || 0) : 0)
          }, 0)
        : 0

    const weightGrams = Math.max(50, parseInt(formData.weight_grams, 10) || 500)
    const lengthCm = Math.max(1, parseInt(formData.length_cm, 10) || 20)
    const widthCm = Math.max(1, parseInt(formData.width_cm, 10) || 15)
    const heightCm = Math.max(1, parseInt(formData.height_cm, 10) || 10)

    try {
      if (isEditMode) {
        const updates = {
          name: formData.name.trim(),
          description: formData.description || '',
          condition: normalizeCondition(formData.condition || 'NEW'),
          displayPrice: price,
          display_price: price,
          compareAtPrice: parseFloat(formData.compare_at_price) || null,
          compare_at_price: parseFloat(formData.compare_at_price) || null,
          costPerItem: parseFloat(formData.cost_per_item) || null,
          cost_per_item: parseFloat(formData.cost_per_item) || null,
          weightGrams,
          weight_grams: weightGrams,
          lengthCm,
          length_cm: lengthCm,
          widthCm,
          width_cm: widthCm,
          heightCm,
          height_cm: heightCm,
          stock: totalVariantStock,
          status: 'DRAFT',
          ...(formData.category_id ? { categoryId: formData.category_id, category_id: formData.category_id } : {}),
          isAuctionEnabled: Boolean(formData.is_auction_enabled),
          thumbnail: primaryImg,
          images: formData.images || [],
          ...(categoryName ? { category: categoryName, categoryName } : {}),
          attributes: formData.attributes || [],
          variants: formData.variants || [],
        }

        const targetEditId = resolvedEditIdRef.current || editId
        if (formData.name?.trim() && targetEditId) {
          saveSlugMapping(toSlug(formData.name.trim()), targetEditId)
        }
        saveProductPricingCache(targetEditId, updates)
        if (Array.isArray(formData.variants)) {
          saveVariantImagesCache(targetEditId, formData.variants)
          saveVariantAttributesCache(targetEditId, formData.variants)
        }
        if (typeof window !== 'undefined') {
          try {
            window.sessionStorage?.setItem(`nexus_edit_product_${targetEditId}`, JSON.stringify(updates))
          } catch {
            // ignore
          }
        }

        await updateStoredSellerProduct(targetEditId, updates)
      } else {
        await saveSellerProduct({
          name: formData.name.trim(),
          description: formData.description || '',
          categoryId: formData.category_id,
          sellerId: getActiveSellerId(),
          currency: 'VND',
          sku: formData.variants?.[0]?.sku || `NX-DRAFT-${Date.now().toString().slice(-4)}`,
          category: categoryName,
          condition: normalizeCondition(formData.condition || 'NEW'),
          displayPrice: price,
          display_price: price,
          compareAtPrice: parseFloat(formData.compare_at_price) || null,
          compare_at_price: parseFloat(formData.compare_at_price) || null,
          costPerItem: parseFloat(formData.cost_per_item) || null,
          cost_per_item: parseFloat(formData.cost_per_item) || null,
          weightGrams,
          weight_grams: weightGrams,
          lengthCm,
          length_cm: lengthCm,
          widthCm,
          width_cm: widthCm,
          heightCm,
          height_cm: heightCm,
          stock: totalVariantStock,
          lowStockThreshold: 5,
          status: 'DRAFT',
          isAuctionEnabled: Boolean(formData.is_auction_enabled),
          currentBid: formData.is_auction_enabled ? price : null,
          bidCount: 0,
          thumbnail: primaryImg,
          images: formData.images || [],
          attributes: formData.attributes || [],
          variants: formData.variants || [],
          salesCount: 0,
          createdAt: new Date().toISOString(),
          rating: 5.0,
        })
      }

      showToast('Đã lưu bản nháp thành công! Đang chuyển hướng về danh sách sản phẩm...')
      addNotification?.({
        type: isEditMode ? 'PRODUCT_UPDATED' : 'PRODUCT_CREATED',
        category: 'SYSTEM',
        title: isEditMode ? 'Cập nhật bản nháp sản phẩm' : 'Đã lưu bản nháp sản phẩm',
        content: `Sản phẩm "${formData.name.trim()}" đã được lưu ở trạng thái bản nháp (Draft).`,
        targetUrl: '/seller/products',
        targetLabel: 'Quản lý sản phẩm →',
      })
      setTimeout(() => {
        navigate('/seller/products')
      }, 1000)
    } catch (err) {
      console.error('Failed to save product draft via backend API:', err)
      showToast(`Lưu bản nháp thất bại: ${err?.message || 'Không thể lưu vào cơ sở dữ liệu'}`)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handlePublish = async () => {
    if (!validateForm()) return

    if (!formData.category_id) {
      showToast('Vui lòng chọn hoặc tạo Danh mục Cửa hàng trước khi đăng bán!')
      return
    }

    const hasBlobDraft =
      (formData.images || []).some(
        (img) => String(img.image_url || img.imageUrl || img.url || '').startsWith('blob:') || img.is_local_fallback
      ) ||
      (formData.variants || []).some(
        (v) =>
          (v.images || []).some((url) => String(url || '').startsWith('blob:')) ||
          String(v.image_url || '').startsWith('blob:')
      )
    if (hasBlobDraft) {
      showToast('Ảnh sản phẩm chưa được tải lên máy chủ MinIO/S3 (đang là URL blob tạm thời). Vui lòng kiểm tra dịch vụ lưu trữ và tải lại ảnh!')
      return
    }

    setIsSubmitting(true)
    const price = parseFloat(formData.display_price) || 0
    const primaryImg =
      formData.images?.find((i) => Boolean(i.is_primary ?? i.isPrimary))?.image_url ||
      formData.images?.find((i) => Boolean(i.is_primary ?? i.isPrimary))?.imageUrl ||
      formData.images?.[0]?.image_url ||
      formData.images?.[0]?.imageUrl ||
      formData.variants?.[0]?.image_url ||
      ''

    const matchedStoreCat = (() => {
      try {
        const storeCats = getStoredSellerCategories() || []
        return storeCats.find((c) => String(c.id || c.storeCategoryId) === String(formData.category_id))
      } catch {
        return null
      }
    })()
    const categoryName =
      (formData.category_name && formData.category_name !== 'Store Category' ? formData.category_name : null) ||
      matchedStoreCat?.name ||
      ''

    const totalVariantStock =
      Array.isArray(formData.variants) && formData.variants.length > 0
        ? formData.variants.reduce((sum, v) => {
            const s = v?.stock ?? v?.initialStock
            return sum + (s !== undefined && s !== null && s !== '' ? Math.max(0, parseInt(s, 10) || 0) : 0)
          }, 0)
        : 15

    const weightGrams = Math.max(50, parseInt(formData.weight_grams, 10) || 500)
    const lengthCm = Math.max(1, parseInt(formData.length_cm, 10) || 20)
    const widthCm = Math.max(1, parseInt(formData.width_cm, 10) || 15)
    const heightCm = Math.max(1, parseInt(formData.height_cm, 10) || 10)

    try {
      if (isEditMode) {
        const updates = {
          name: formData.name.trim(),
          description: formData.description || '',
          condition: normalizeCondition(formData.condition || 'NEW'),
          displayPrice: price,
          display_price: price,
          compareAtPrice: parseFloat(formData.compare_at_price) || null,
          compare_at_price: parseFloat(formData.compare_at_price) || null,
          costPerItem: parseFloat(formData.cost_per_item) || null,
          cost_per_item: parseFloat(formData.cost_per_item) || null,
          weightGrams,
          weight_grams: weightGrams,
          lengthCm,
          length_cm: lengthCm,
          widthCm,
          width_cm: widthCm,
          heightCm,
          height_cm: heightCm,
          stock: totalVariantStock,
          status: formData.status || 'ACTIVE',
          ...(formData.category_id ? { categoryId: formData.category_id, category_id: formData.category_id } : {}),
          isAuctionEnabled: Boolean(formData.is_auction_enabled),
          thumbnail: primaryImg,
          images: formData.images || [],
          ...(categoryName ? { category: categoryName, categoryName } : {}),
          attributes: formData.attributes || [],
          variants: formData.variants || [],
        }

        const targetEditId = resolvedEditIdRef.current || editId
        if (formData.name?.trim() && targetEditId) {
          saveSlugMapping(toSlug(formData.name.trim()), targetEditId)
        }
        saveProductPricingCache(targetEditId, updates)
        if (Array.isArray(formData.variants)) {
          saveVariantImagesCache(targetEditId, formData.variants)
          saveVariantAttributesCache(targetEditId, formData.variants)
        }
        if (typeof window !== 'undefined') {
          try {
            window.sessionStorage?.setItem(`nexus_edit_product_${targetEditId}`, JSON.stringify(updates))
          } catch {
            // ignore
          }
        }

        await updateStoredSellerProduct(targetEditId, updates)
      } else {
        await saveSellerProduct({
          name: formData.name.trim(),
          description: formData.description || '',
          categoryId: formData.category_id,
          sellerId: getActiveSellerId(),
          currency: 'VND',
          sku: formData.variants?.[0]?.sku || `NX-PROD-${Date.now().toString().slice(-4)}`,
          category: categoryName,
          condition: normalizeCondition(formData.condition || 'NEW'),
          displayPrice: price,
          display_price: price,
          compareAtPrice: parseFloat(formData.compare_at_price) || null,
          compare_at_price: parseFloat(formData.compare_at_price) || null,
          costPerItem: parseFloat(formData.cost_per_item) || null,
          cost_per_item: parseFloat(formData.cost_per_item) || null,
          weightGrams,
          weight_grams: weightGrams,
          lengthCm,
          length_cm: lengthCm,
          widthCm,
          width_cm: widthCm,
          heightCm,
          height_cm: heightCm,
          stock: totalVariantStock,
          lowStockThreshold: 5,
          status: formData.status || 'ACTIVE',
          isAuctionEnabled: Boolean(formData.is_auction_enabled),
          currentBid: formData.is_auction_enabled ? price : null,
          bidCount: 0,
          thumbnail: primaryImg,
          images: formData.images || [],
          attributes: formData.attributes || [],
          variants: formData.variants || [],
          salesCount: 0,
          createdAt: new Date().toISOString(),
          rating: 5.0,
        })
      }

      showToast(
        isEditMode
          ? 'Đã lưu thay đổi sản phẩm thành công! Đang chuyển hướng...'
          : 'Đã lưu và đăng bán sản phẩm thành công! Đang chuyển hướng...'
      )
      addNotification?.({
        type: isEditMode ? 'PRODUCT_UPDATED' : 'PRODUCT_CREATED',
        category: 'SYSTEM',
        title: isEditMode ? 'Đã cập nhật sản phẩm thành công' : 'Đã đăng bán sản phẩm mới',
        content: isEditMode
          ? `Thông tin sản phẩm "${formData.name.trim()}" đã được cập nhật lên gian hàng.`
          : `Sản phẩm "${formData.name.trim()}" đã được tạo và hiển thị trên sàn.`,
        targetUrl: '/seller/products',
        targetLabel: 'Quản lý sản phẩm →',
      })
      setTimeout(() => {
        navigate('/seller/products')
      }, 1000)
    } catch (err) {
      console.error('Failed to publish product via backend API:', err)
      showToast(`Đăng bán thất bại: ${err?.message || 'Không thể lưu vào cơ sở dữ liệu'}`)
    } finally {
      setIsSubmitting(false)
    }
  }

  const pageTitle = isEditMode
    ? `Chỉnh sửa sản phẩm: ${formData.name || 'Sản phẩm'}`
    : 'Tạo sản phẩm mới'

  const pageSubtitle = isEditMode
    ? 'Cập nhật thông tin chi tiết, biến thể, giá bán, tồn kho và kích thước đóng gói vận chuyển'
    : 'Thiết lập thông tin chi tiết, biến thể, giá bán, tồn kho và kích thước đóng gói vận chuyển'

  const breadcrumbCurrent = isEditMode ? 'Chỉnh sửa sản phẩm' : 'Tạo sản phẩm mới'
  const publishButtonLabel = isEditMode ? 'Lưu thay đổi' : 'Lưu & Đăng bán sản phẩm'
  const draftButtonLabel = 'Lưu bản nháp'

  if (isLoadingProduct) {
    return (
      <div className="seller-products-nimbus bg-[#FAF9F5] text-[#222222] antialiased min-h-screen flex flex-col">
        <SellerHeader
          activeTab={activeTab}
          onTabChange={(tabId) => {
            setActiveTab(tabId)
            if (tabId === 'auctions') navigate('/seller/auctions')
            if (tabId === 'categories') navigate('/seller/categories')
            if (tabId === 'products') navigate('/seller/products')
            if (tabId === 'inventory') navigate('/seller/inventory')
          }}
        />
        <main id="main-content" className="flex-1 flex flex-col items-center justify-center p-12">
          <div aria-hidden="true" className="w-10 h-10 border-4 border-[#E46E2E] border-t-transparent rounded-full animate-spin mb-4" />
          <p className="text-sm font-semibold text-[#52525B]">Đang tải thông tin sản phẩm...</p>
        </main>
        <Suspense fallback={null}>
        <SellerFooter />
      </Suspense>
      </div>
    )
  }

  return (
    <div className="seller-products-nimbus bg-[#FAF9F5] text-[#222222] antialiased min-h-screen flex flex-col">
      {/* Centered Loading Overlay while saving / updating */}
      {isSubmitting && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isEditMode ? 'Đang cập nhật sản phẩm' : 'Đang lưu sản phẩm'}
          data-testid="seller-product-submitting-overlay"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-[2px] select-none"
        >
          <div className="bg-white/95 border border-[#E5E2DA] rounded-2xl px-8 py-6 shadow-2xl flex flex-col items-center justify-center">
            <NexusLoader
              showText
              text={isEditMode ? 'Đang cập nhật sản phẩm...' : 'Đang lưu sản phẩm...'}
            />
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 right-6 z-50 bg-[#222222] text-white px-4 py-2.5 rounded-lg shadow-xl text-xs flex items-center gap-2 animate-bounce"
        >
          <span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#E46E2E]" />
          <span>{toast}</span>
        </div>
      )}

      {/* Top Navigation */}
      <SellerHeader
        activeTab={activeTab}
        onTabChange={(tabId) => {
          setActiveTab(tabId)
          if (tabId === 'dashboard') {
            navigate('/seller')
          } else if (tabId === 'products') {
            navigate('/seller/products')
          } else if (tabId === 'categories') {
            navigate('/seller/categories')
          } else if (tabId === 'inventory') {
            navigate('/seller/inventory')
          } else if (tabId === 'orders') {
            navigate('/seller/orders')
          } else if (tabId === 'auctions') {
            navigate('/seller/auctions')
          }
        }}
      />

      {/* Main Content */}
      <main className="flex-1 w-full pb-20">
        {/* Sub-Bar & Breadcrumbs */}
        <div className="w-full bg-white border-b border-[#E5E2DA] px-6 sm:px-8 py-5">
          <div className="max-w-[1440px] mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Left: Breadcrumb + Title */}
            <div className="flex flex-col gap-1.5">
              <nav className="flex items-center gap-2 text-xs font-medium text-[#434343]">
                <button
                  type="button"
                  onClick={() => navigate('/seller/products')}
                  className="hover:text-[#222222] transition-colors flex items-center gap-1 cursor-pointer font-medium"
                >
                  <Icon name="arrow_back" className="size-3.5" />
                  Quay lại danh sách
                </button>
                <span className="text-[#E5E2DA]">/</span>
                <button
                  type="button"
                  onClick={() => navigate('/seller/products')}
                  className="hover:text-[#222222] transition-colors cursor-pointer"
                >
                  Sản phẩm
                </button>
                <span className="text-[#E5E2DA]">/</span>
                <span className="text-[#222222] font-semibold">{breadcrumbCurrent}</span>
              </nav>
              <div className="flex flex-wrap items-baseline gap-3">
                <h1 className="text-2xl font-bold text-[#222222] tracking-tight">{pageTitle}</h1>
                <p className="text-xs text-[#555555] hidden sm:block">{pageSubtitle}</p>
              </div>
            </div>

            {/* Right: Status badges */}
            <div className="flex items-center gap-3 shrink-0">
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                Trạng thái: {formData.status === 'ACTIVE' ? 'Đang bán' : formData.status === 'INACTIVE' ? 'Ngừng bán' : 'Bản nháp'}
              </div>
              <div className="flex items-center gap-1 text-xs text-[#434343] font-medium bg-white px-3 py-1.5 rounded border border-[#E5E2DA] shadow-xs">
                <Icon name="cloud_done" className="size-4 text-emerald-600" />
                <span>Sẵn sàng đăng bán</span>
              </div>
            </div>
          </div>
        </div>

        {/* Form Area */}
        <div className="w-full px-6 sm:px-8 py-6 max-w-[1440px] mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN ~70% */}
            <div className="lg:col-span-8 flex flex-col gap-6">
              {/* 1. Basic Info */}
              <BasicInfoCard formData={formData} onChange={handleChange} />

              {/* 2. Variants (SKU, price, stock, options) */}
              <InventoryCard formData={formData} onChange={handleChange} />

              {/* 3. Pricing & Auction */}
              <PricingCard formData={formData} onChange={handleChange} />
            </div>

            {/* RIGHT COLUMN ~30% */}
            <div className="lg:col-span-4 flex flex-col gap-6">
              {/* 4. Status */}
              <ProductStatusCard formData={formData} onChange={handleChange} />

              {/* 5. Category & Attributes */}
              <OrganizationCard formData={formData} onChange={handleChange} />

              {/* 6. Images */}
              <Suspense fallback={<div className="h-44 rounded-2xl bg-[#F3EFE8]/60 animate-pulse" />}>
                <ProductMediaCard formData={formData} onChange={handleChange} />
              </Suspense>
            </div>
          </div>
        </div>
      </main>

      {/* Sticky Bottom Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-[#E5E2DA] z-40 py-3.5 px-6 sm:px-8 shadow-md">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between">
          {/* Left: hint */}
          <div className="flex items-center gap-2 text-xs text-[#434343]">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            <span className="font-medium text-[#222222] truncate max-w-[200px] sm:max-w-xs">
              {formData.name ? formData.name : 'Sản phẩm chưa đặt tên'}
            </span>
            <span className="text-[#E5E2DA] hidden sm:inline">•</span>
            <span className="hidden sm:inline">Kiểm tra kỹ thông tin trước khi đăng bán</span>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 text-xs font-medium text-[#434343] hover:text-[#222222] hover:bg-stone-100 rounded transition-colors cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleSaveDraft}
              className="px-4 py-2 text-xs font-semibold text-[#222222] bg-white border border-[#222222] rounded hover:bg-stone-50 transition-colors shadow-xs cursor-pointer disabled:opacity-50"
            >
              {draftButtonLabel}
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handlePublish}
              className="px-6 py-2.5 text-xs font-semibold text-white bg-[#E46E2E] rounded-lg hover:brightness-105 transition-all shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <span>{publishButtonLabel}</span>
              <Icon name="arrow_forward" className="size-4" />
            </button>
          </div>
        </div>
      </div>

      <Suspense fallback={null}>
        <SellerFooter />
      </Suspense>
    </div>
  )
}

export default SellerCreateProductPage
