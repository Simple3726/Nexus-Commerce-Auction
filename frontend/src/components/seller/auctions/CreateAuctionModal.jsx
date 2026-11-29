import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import Icon from '../../common/Icon'
import { Select, DateTimePicker } from '../../ui'
import {
  AUCTION_CATEGORIES,
  formatAuctionCategoryVi,
  createSellerAuction,
  updateSellerAuction,
} from '../../../api/seller/auctions'
import {
  getSellerProducts,
  getProductVariants,
  createSellerProduct,
} from '../../../api/seller/products'
import { getSellerInventory, adjustInventoryStock } from '../../../api/seller/inventory'
import {
  getSellerStoreCategories,
  getStoredSellerCategories,
} from '../../../api/seller/categories'
import { uploadProductImages } from '../../../api/media'
import { isImageFileCandidate } from '../../../utils/imageUpload'
import { navigate } from '../../../utils/navigation'

const INVENTORY_PAGE_SIZE = 15

function generateFriendlySku(category = 'Watches') {
  const catPrefix = String(category || 'AUC')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 3)
    .toUpperCase() || 'AUC'
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase()
  const time = Date.now().toString(36).slice(-3).toUpperCase()
  return `NX-${catPrefix}-${rand}${time}`
}

function toLocalDateTimeInput(isoOrDate) {
  const d = isoOrDate ? new Date(isoOrDate) : new Date()
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`
}

function getProductThumbnail(p) {
  if (!p) return null
  if (p.image) return p.image
  if (p.thumbnail) return p.thumbnail
  if (Array.isArray(p.images) && p.images.length > 0) {
    const first = p.images[0]
    return typeof first === 'string' ? first : first?.url || first?.imageUrl
  }
  return null
}

function defaultWindow() {
  const start = new Date(Date.now() + 15 * 60 * 1000)
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000)
  return {
    startTime: toLocalDateTimeInput(start),
    endTime: toLocalDateTimeInput(end),
  }
}

export function CreateAuctionModal({
  isOpen,
  onClose,
  onCreateAuction,
  onAuctionSaved,
  editingAuction = null,
}) {
  const isEditMode = Boolean(editingAuction?.id)
  const initialDates = defaultWindow()

  const [inventoryProducts, setInventoryProducts] = useState([])
  const [liveStockMap, setLiveStockMap] = useState(() => new Map())
  const [inventoryPage, setInventoryPage] = useState(1)
  const [inventoryTotalCount, setInventoryTotalCount] = useState(0)
  const [hasMoreInventory, setHasMoreInventory] = useState(false)
  const [hasFetchedInventory, setHasFetchedInventory] = useState(false)
  const [isLoadingMoreInventory, setIsLoadingMoreInventory] = useState(false)
  const [visibleItemLimit, setVisibleItemLimit] = useState(INVENTORY_PAGE_SIZE)
  const isLoadingInventory = !isEditMode && !hasFetchedInventory
  const [variants, setVariants] = useState([])
  const [selectedProductId, setSelectedProductId] = useState(
    () => editingAuction?.productId || ''
  )
  const [isProductDropdownOpen, setIsProductDropdownOpen] = useState(false)
  const [productSearchQuery, setProductSearchQuery] = useState('')
  const productDropdownRef = useRef(null)
  const productListScrollRef = useRef(null)
  const loadMoreSentinelRef = useRef(null)
  const searchInputRef = useRef(null)
  const isFetchingMoreRef = useRef(false)

  // Quick Create Product & Stock panel ("Tạo sản phẩm & Nhập kho ngay")
  const [isQuickCreateOpen, setIsQuickCreateOpen] = useState(false)
  const [storeCategories, setStoreCategories] = useState(() => {
    try {
      return getStoredSellerCategories() || []
    } catch {
      return []
    }
  })
  const [quickProductName, setQuickProductName] = useState('')
  const [quickProductSku, setQuickProductSku] = useState(() => generateFriendlySku('Watches'))
  const [quickProductCategoryId, setQuickProductCategoryId] = useState('')
  const [quickProductPrice, setQuickProductPrice] = useState('50000000')
  const [quickProductStock, setQuickProductStock] = useState('1')
  const [quickProductImages, setQuickProductImages] = useState([])
  const [isUploadingQuickImages, setIsUploadingQuickImages] = useState(false)
  const [isQuickDraggingOver, setIsQuickDraggingOver] = useState(false)
  const [isCreatingQuickProduct, setIsCreatingQuickProduct] = useState(false)
  const [quickCreateError, setQuickCreateError] = useState(null)
  const [quickCreateSuccess, setQuickCreateSuccess] = useState(null)
  const [isRestockingSku, setIsRestockingSku] = useState(false)
  const quickFileInputRef = useRef(null)

  const selectedProduct = useMemo(
    () => inventoryProducts.find((p) => String(p.id) === String(selectedProductId)) || null,
    [inventoryProducts, selectedProductId]
  )

  const resolveVariantStock = useCallback(
    (v) => {
      if (!v) return null
      const liveQty =
        (v.id && liveStockMap.get(`sku:${v.id}`)) ??
        (v.sku && liveStockMap.get(`code:${String(v.sku).trim().toUpperCase()}`))
      if (liveQty !== undefined) return liveQty
      const raw = v.quantityAvailable ?? v.availableStock ?? v.stock ?? v.initialStock
      if (raw === undefined || raw === null || raw === '') return null
      const n = Number(raw)
      return Number.isFinite(n) ? Math.max(0, n) : null
    },
    [liveStockMap]
  )

  const resolveProductStock = useCallback(
    (p) => {
      if (!p) return null
      if (Array.isArray(p.variants) && p.variants.length > 0) {
        const varStocks = p.variants.map(resolveVariantStock).filter((val) => val !== null)
        if (varStocks.length > 0) {
          return varStocks.reduce((acc, n) => acc + n, 0)
        }
      }
      const directSkuId = p.skuId || p.sku_id
      const liveQty =
        (directSkuId && liveStockMap.get(`sku:${directSkuId}`)) ??
        (p.id && liveStockMap.get(`prod:${p.id}`)) ??
        (p.sku && liveStockMap.get(`code:${String(p.sku).trim().toUpperCase()}`))
      if (liveQty !== undefined) return liveQty
      const raw = p.quantityAvailable ?? p.availableStock ?? p.available_stock
      if (raw !== undefined && raw !== null && raw !== '') {
        const n = Number(raw)
        return Number.isFinite(n) ? Math.max(0, n) : null
      }
      if (p.stock !== undefined && p.stock !== null && p.stock !== '' && p.stock !== 10) {
        const n = Number(p.stock)
        return Number.isFinite(n) ? Math.max(0, n) : null
      }
      return null
    },
    [liveStockMap, resolveVariantStock]
  )

  const filteredInventoryProducts = useMemo(() => {
    if (!productSearchQuery.trim()) return inventoryProducts
    const q = productSearchQuery.toLowerCase().trim()
    return inventoryProducts.filter((p) => {
      const name = (p.title || p.name || '').toLowerCase()
      const sku = (p.sku || '').toLowerCase()
      const cat = (p.category || '').toLowerCase()
      return name.includes(q) || sku.includes(q) || cat.includes(q)
    })
  }, [inventoryProducts, productSearchQuery])

  const displayedInventoryProducts = useMemo(
    () => filteredInventoryProducts.slice(0, visibleItemLimit),
    [filteredInventoryProducts, visibleItemLimit]
  )

  const hasMoreClientRender = displayedInventoryProducts.length < filteredInventoryProducts.length
  const canLoadMoreProducts = hasMoreClientRender || hasMoreInventory

  useEffect(() => {
    if (!isProductDropdownOpen) return
    const handleClickOutside = (e) => {
      if (productDropdownRef.current && !productDropdownRef.current.contains(e.target)) {
        setIsProductDropdownOpen(false)
      }
    }
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsProductDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isProductDropdownOpen])

  useEffect(() => {
    if (isProductDropdownOpen && searchInputRef.current) {
      searchInputRef.current.focus()
    }
  }, [isProductDropdownOpen])
  // Chỉ giữ SKU thật từ sản phẩm kho hoặc biến thể (không dùng UUID giả ngẫu nhiên khi tạo mới)
  const [skuId, setSkuId] = useState(() => editingAuction?.skuId || '')
  const [skuCode, setSkuCode] = useState(
    () => editingAuction?.skuCode || editingAuction?.sku || ''
  )
  const [title, setTitle] = useState(() => editingAuction?.title || '')
  const [category, setCategory] = useState(() => editingAuction?.category || 'Watches')

  // Quản lý hình ảnh: Import file thay vì nhập link
  const [image, setImage] = useState(
    () =>
      editingAuction?.image ||
      editingAuction?.imageUrl ||
      ''
  )
  const [imageFileName, setImageFileName] = useState(null)
  const [isUploadingImage, setIsUploadingImage] = useState(false)
  const [isDraggingOver, setIsDraggingOver] = useState(false)
  const fileInputRef = useRef(null)

  const [startingPrice, setStartingPrice] = useState(
    () => editingAuction?.startingPrice ?? 50000000
  )
  const [bidIncrement, setBidIncrement] = useState(
    () => editingAuction?.bidIncrement ?? 2000000
  )

  // Advanced Optional Settings
  const [enableBuyNow, setEnableBuyNow] = useState(
    () => Boolean(editingAuction?.buyNowPrice)
  )
  const [buyNowPrice, setBuyNowPrice] = useState(
    () => editingAuction?.buyNowPrice ?? ''
  )
  const [enableReservePrice, setEnableReservePrice] = useState(
    () => Boolean(editingAuction?.reservePrice)
  )
  const [reservePrice, setReservePrice] = useState(
    () => editingAuction?.reservePrice ?? ''
  )
  const depositRequired = true
  const autoDepositAmount =
    Number(startingPrice) > 0 ? Math.round(Number(startingPrice) * 0.1) : 0
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(
    () => Boolean(editingAuction?.buyNowPrice || editingAuction?.reservePrice)
  )
  const [startTime, setStartTime] = useState(() =>
    editingAuction?.startTime
      ? toLocalDateTimeInput(editingAuction.startTime)
      : initialDates.startTime
  )
  const [endTime, setEndTime] = useState(() =>
    editingAuction?.endTime
      ? toLocalDateTimeInput(editingAuction.endTime)
      : initialDates.endTime
  )
  const [visibilityType, setVisibilityType] = useState(
    () => editingAuction?.visibility || 'PUBLIC'
  )
  const [allowedBiddersText, setAllowedBiddersText] = useState(() =>
    Array.isArray(editingAuction?.allowedBidderIds)
      ? editingAuction.allowedBidderIds.join(', ')
      : ''
  )

  // Inspection certificate fields (tùy chọn khi tạo/sửa lô đấu giá)
  const initCert = editingAuction?.inspectionCertificate || {}
  const [certCode, setCertCode] = useState(() => initCert.certificateCode || '')
  const [certInspector, setCertInspector] = useState(() => initCert.inspector || '')
  const [certStatusBadge, setCertStatusBadge] = useState(() => initCert.statusBadge || '')
  const [certSummary, setCertSummary] = useState(() => initCert.summary || '')

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)

  useEffect(() => {
    if (!isOpen || isEditMode) return
    let isMounted = true

    getSellerProducts({
      page: 1,
      limit: INVENTORY_PAGE_SIZE,
      lightweight: true,
      skipInventorySync: true,
    })
      .then((items) => {
        if (!isMounted) return
        const safeItems = Array.isArray(items) ? items : []
        const pag = items?.pagination
        setInventoryProducts(safeItems)
        setInventoryPage(Number(pag?.page ?? 1))
        setInventoryTotalCount(Number(pag?.total ?? safeItems.length))
        setHasMoreInventory(Boolean(pag?.hasNext))
        setVisibleItemLimit(INVENTORY_PAGE_SIZE)
      })
      .catch(() => {
        if (isMounted) {
          setInventoryProducts([])
          setInventoryTotalCount(0)
          setHasMoreInventory(false)
        }
      })
      .finally(() => {
        if (isMounted) setHasFetchedInventory(true)
      })

    // Non-blocking background sync of real available stock from Fulfillment Service
    getSellerInventory({ page: 1, size: 200 })
      .then((invRes) => {
        if (!isMounted) return
        const nextMap = new Map()
        for (const inv of invRes?.items || []) {
          const qty = inv.quantityAvailable ?? inv.stock
          if (qty === undefined || qty === null || Number.isNaN(Number(qty))) continue
          const safeQty = Math.max(0, Number(qty))
          if (inv.skuId) nextMap.set(`sku:${inv.skuId}`, safeQty)
          if (inv.productId) nextMap.set(`prod:${inv.productId}`, safeQty)
          if (inv.sku) nextMap.set(`code:${String(inv.sku).trim().toUpperCase()}`, safeQty)
        }
        if (nextMap.size > 0) {
          setLiveStockMap(nextMap)
        }
      })
      .catch(() => {
        // Keep modal resilient if fulfillment inventory API is unavailable
      })

    return () => {
      isMounted = false
    }
  }, [isOpen, isEditMode])

  const loadMoreInventoryProducts = useCallback(async () => {
    if (hasMoreClientRender) {
      setVisibleItemLimit((prev) => prev + INVENTORY_PAGE_SIZE)
      return
    }
    if (!hasMoreInventory || isFetchingMoreRef.current) return
    isFetchingMoreRef.current = true
    setIsLoadingMoreInventory(true)
    const nextPage = inventoryPage + 1
    try {
      const items = await getSellerProducts({
        page: nextPage,
        limit: INVENTORY_PAGE_SIZE,
        lightweight: true,
        skipInventorySync: true,
      })
      const safeItems = Array.isArray(items) ? items : []
      const pag = items?.pagination
      setInventoryProducts((prev) => {
        const seen = new Set(prev.map((p) => String(p.id)))
        const nextNew = safeItems.filter((p) => p?.id && !seen.has(String(p.id)))
        return [...prev, ...nextNew]
      })
      setInventoryPage(Number(pag?.page ?? nextPage))
      if (pag?.total) setInventoryTotalCount(Number(pag.total))
      setHasMoreInventory(Boolean(pag?.hasNext) && safeItems.length > 0)
      setVisibleItemLimit((prev) => prev + INVENTORY_PAGE_SIZE)
    } catch {
      setHasMoreInventory(false)
    } finally {
      isFetchingMoreRef.current = false
      setIsLoadingMoreInventory(false)
    }
  }, [hasMoreClientRender, hasMoreInventory, inventoryPage])

  // Lazy load more items when scrolling near bottom of dropdown or when sentinel enters view
  useEffect(() => {
    if (!isProductDropdownOpen || !canLoadMoreProducts) return undefined
    const sentinelEl = loadMoreSentinelRef.current
    const scrollRoot = productListScrollRef.current
    if (!sentinelEl || typeof IntersectionObserver === 'undefined') return undefined

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMoreInventoryProducts()
        }
      },
      { root: scrollRoot || null, threshold: 0.1 }
    )
    observer.observe(sentinelEl)
    return () => observer.disconnect()
  }, [isProductDropdownOpen, canLoadMoreProducts, loadMoreInventoryProducts])

  // When searching for a keyword not yet found in loaded pages, progressively fetch next page
  useEffect(() => {
    if (
      !isProductDropdownOpen ||
      !productSearchQuery.trim() ||
      filteredInventoryProducts.length > 0 ||
      !hasMoreInventory ||
      isLoadingMoreInventory
    ) {
      return undefined
    }
    const timer = setTimeout(() => {
      loadMoreInventoryProducts()
    }, 180)
    return () => clearTimeout(timer)
  }, [
    isProductDropdownOpen,
    productSearchQuery,
    filteredInventoryProducts.length,
    hasMoreInventory,
    isLoadingMoreInventory,
    loadMoreInventoryProducts,
  ])

  const handleCategoryChange = (newCat) => {
    setCategory(newCat)
  }

  const openQuickCreatePanel = useCallback(
    async (prefillName = '') => {
      setIsProductDropdownOpen(false)
      setQuickCreateError(null)
      setQuickCreateSuccess(null)
      setQuickProductName(
        (prefillName || productSearchQuery || title || '').trim()
      )
      setQuickProductSku(generateFriendlySku(category))
      setQuickProductPrice(String(Number(startingPrice) > 0 ? Number(startingPrice) : 50000000))
      setQuickProductStock('1')
      setQuickProductImages([])
      if (quickFileInputRef.current) quickFileInputRef.current.value = ''
      setIsQuickCreateOpen(true)

      try {
        const cats = await getSellerStoreCategories()
        if (Array.isArray(cats) && cats.length > 0) {
          setStoreCategories(cats)
          setQuickProductCategoryId((prev) => prev || String(cats[0].id || cats[0].storeCategoryId || ''))
        }
      } catch {
        const cached = getStoredSellerCategories() || []
        if (cached.length > 0 && !quickProductCategoryId) {
          setQuickProductCategoryId(String(cached[0].id || cached[0].storeCategoryId || ''))
        }
      }
    },
    [productSearchQuery, title, category, startingPrice, quickProductCategoryId]
  )

  const handleQuickImageFiles = async (fileList) => {
    const incoming = Array.from(fileList || []).filter(Boolean)
    if (incoming.length === 0) return

    const remainingSlots = Math.max(0, 5 - quickProductImages.length)
    if (remainingSlots === 0) {
      setQuickCreateError('Tối đa 5 hình ảnh cho mỗi sản phẩm.')
      return
    }

    const validFiles = incoming.slice(0, remainingSlots).filter((file) => {
      const isImage = isImageFileCandidate(file)
      const isWithinLimit = file.size <= 25 * 1024 * 1024
      return isImage && isWithinLimit
    })

    if (validFiles.length === 0) {
      setQuickCreateError('Vui lòng chọn tệp ảnh hợp lệ (JPG, PNG, WEBP, GIF, BMP, AVIF, HEIC...).')
      return
    }

    setQuickCreateError(null)
    setIsUploadingQuickImages(true)
    try {
      const uploaded = await uploadProductImages(validFiles)
      const validUploaded = (Array.isArray(uploaded) ? uploaded : [])
        .map((item, idx) => ({
          url: item?.url || '',
          name: item?.originalFilename || validFiles[idx]?.name || `product-${idx + 1}.jpg`,
        }))
        .filter(
          (item) =>
            item.url &&
            !item.url.startsWith('blob:') &&
            !item.url.startsWith('data:')
        )

      if (validUploaded.length === 0) {
        setQuickCreateError('Không thể tải ảnh lên Object Storage (MinIO/S3). Vui lòng thử lại.')
        return
      }

      setQuickProductImages((prev) => [...prev, ...validUploaded].slice(0, 5))
    } catch {
      setQuickCreateError('Không thể tải ảnh lên Object Storage (MinIO/S3). Vui lòng thử lại.')
    } finally {
      setIsUploadingQuickImages(false)
      if (quickFileInputRef.current) quickFileInputRef.current.value = ''
    }
  }

  const handleSetPrimaryQuickImage = (index) => {
    setQuickProductImages((prev) => {
      if (index <= 0 || index >= prev.length) return prev
      const chosen = prev[index]
      return [chosen, ...prev.filter((_, i) => i !== index)]
    })
  }

  const handleRemoveQuickImage = (index) => {
    setQuickProductImages((prev) => prev.filter((_, i) => i !== index))
  }

  const handleQuickCreateProduct = async () => {
    setQuickCreateError(null)
    setQuickCreateSuccess(null)
    const trimmedName = quickProductName.trim()
    const trimmedSku = quickProductSku.trim() || generateFriendlySku(category)
    const numPrice = Math.max(1000, Number(quickProductPrice) || 0)
    const numStock = Math.max(1, parseInt(quickProductStock, 10) || 1)

    if (!trimmedName) {
      setQuickCreateError('Vui lòng nhập tên sản phẩm để tạo trong kho.')
      return
    }
    if (numPrice <= 0) {
      setQuickCreateError('Giá sản phẩm phải lớn hơn 0.')
      return
    }

    const fallbackImg =
      quickProductImages[0]?.url ||
      (image && image.trim()) ||
      'https://images.unsplash.com/photo-1523170335258-f5ed11844a49?auto=format&fit=crop&w=600&q=80'

    const payloadImages =
      quickProductImages.length > 0
        ? quickProductImages.map((img, idx) => ({
            url: img.url,
            isPrimary: idx === 0,
          }))
        : [{ url: fallbackImg, isPrimary: true }]

    setIsCreatingQuickProduct(true)
    try {
      let resolvedCatId =
        quickProductCategoryId ||
        storeCategories[0]?.id ||
        storeCategories[0]?.storeCategoryId ||
        ''
      if (!resolvedCatId) {
        try {
          const cats = await getSellerStoreCategories()
          if (Array.isArray(cats) && cats.length > 0) {
            setStoreCategories(cats)
            resolvedCatId = String(cats[0].id || cats[0].storeCategoryId || '')
            setQuickProductCategoryId(resolvedCatId)
          }
        } catch {
          // Ignore and let createSellerProduct resolve default
        }
      }

      const created = await createSellerProduct({
        name: trimmedName,
        displayPrice: numPrice,
        categoryId: resolvedCatId || undefined,
        status: 'ACTIVE',
        isAuctionEnabled: true,
        stock: numStock,
        images: payloadImages,
        variants: [
          {
            sku: trimmedSku,
            variantName: 'Mặc định',
            price: numPrice,
            stock: numStock,
            initialStock: numStock,
            status: 'ACTIVE',
          },
        ],
      })

      let loadedVariants = Array.isArray(created?.variants) ? created.variants : []
      if (created?.id && (loadedVariants.length === 0 || !loadedVariants[0]?.id)) {
        try {
          const fetchedVars = await getProductVariants(created.id)
          if (Array.isArray(fetchedVars) && fetchedVars.length > 0) {
            loadedVariants = fetchedVars
          }
        } catch {
          // Keep created.variants fallback
        }
      }

      const realSkuId = loadedVariants[0]?.id || created?.skuId || created?.id
      const realSkuCode = loadedVariants[0]?.sku || trimmedSku

      if (realSkuId) {
        try {
          await adjustInventoryStock({
            skuId: realSkuId,
            newStock: numStock,
            reason: 'RESTOCK',
            notes: 'Khởi tạo tồn kho mở phiên đấu giá',
          })
        } catch {
          // Fulfillment may already initialize stock on product creation
        }
      }

      const newInventoryItem = {
        ...created,
        id: created.id,
        skuId: realSkuId,
        sku: realSkuCode,
        name: trimmedName,
        title: trimmedName,
        thumbnail: fallbackImg,
        displayPrice: numPrice,
        price: numPrice,
        stock: numStock,
        quantityAvailable: numStock,
        variants: loadedVariants.map((v) => ({
          ...v,
          id: v.id || realSkuId,
          sku: v.sku || realSkuCode,
          stock: numStock,
          quantityAvailable: numStock,
        })),
      }

      setLiveStockMap((prev) => {
        const next = new Map(prev)
        if (realSkuId) next.set(`sku:${realSkuId}`, numStock)
        if (created?.id) next.set(`prod:${created.id}`, numStock)
        if (realSkuCode) next.set(`code:${realSkuCode.toUpperCase()}`, numStock)
        return next
      })
      setInventoryProducts((prev) => [newInventoryItem, ...prev])
      setInventoryTotalCount((prev) => prev + 1)
      setSelectedProductId(created.id)
      setVariants(newInventoryItem.variants)
      setSkuId(realSkuId)
      setSkuCode(realSkuCode)
      setTitle(trimmedName)
      if (quickProductImages.length > 0) {
        setImage(quickProductImages[0].url)
        setImageFileName(quickProductImages[0].name || trimmedName)
      } else if (!image) {
        setImage(fallbackImg)
        setImageFileName(trimmedName)
      }
      setStartingPrice(numPrice)
      setBidIncrement(Math.max(500000, Math.round(numPrice * 0.05)))
      setIsQuickCreateOpen(false)
      setSubmitError(null)
      setQuickCreateSuccess(
        `Đã tạo sản phẩm "${trimmedName}" (${realSkuCode}) & nhập kho ${numStock} sản phẩm.`
      )
    } catch (err) {
      setQuickCreateError(
        err?.message || 'Không thể tạo nhanh sản phẩm. Vui lòng kiểm tra danh mục cửa hàng hoặc thử lại.'
      )
    } finally {
      setIsCreatingQuickProduct(false)
    }
  }

  const handleQuickRestock = async (targetSkuId, targetProductId) => {
    if (!targetSkuId || isRestockingSku) return
    setIsRestockingSku(true)
    setSubmitError(null)
    try {
      await adjustInventoryStock({
        skuId: targetSkuId,
        newStock: 1,
        reason: 'RESTOCK',
        notes: 'Nhập nhanh tồn kho để mở phiên đấu giá',
      })
      setLiveStockMap((prev) => {
        const next = new Map(prev)
        next.set(`sku:${targetSkuId}`, 1)
        if (targetProductId) next.set(`prod:${targetProductId}`, 1)
        return next
      })
      setInventoryProducts((prev) =>
        prev.map((p) =>
          String(p.id) === String(targetProductId)
            ? {
                ...p,
                stock: 1,
                quantityAvailable: 1,
                variants: Array.isArray(p.variants)
                  ? p.variants.map((v) =>
                      String(v.id) === String(targetSkuId)
                        ? { ...v, stock: 1, quantityAvailable: 1 }
                        : v
                    )
                  : p.variants,
              }
            : p
        )
      )
      setVariants((prev) =>
        prev.map((v) =>
          String(v.id) === String(targetSkuId)
            ? { ...v, stock: 1, quantityAvailable: 1 }
            : v
        )
      )
    } catch (err) {
      setSubmitError(err?.message || 'Không thể cập nhật tồn kho tự động. Vui lòng nhập kho trước.')
    } finally {
      setIsRestockingSku(false)
    }
  }

  const handleSelectProduct = async (productId) => {
    setSelectedProductId(productId)
    setVariants([])
    setSubmitError(null)
    setQuickCreateSuccess(null)
    if (!productId) {
      setSkuId('')
      setSkuCode('')
      return
    }

    const product = inventoryProducts.find((p) => String(p.id) === String(productId))
    if (product) {
      setTitle(product.title || product.name || '')
      if (product.category) {
        setCategory(product.category)
      }
      if (product.image || product.thumbnail) {
        setImage(product.image || product.thumbnail)
        setImageFileName(product.title || product.name || 'Ảnh sản phẩm từ kho')
      }
      const basePrice = Number(product.displayPrice ?? product.price) || 50000000
      setStartingPrice(basePrice)
      setBidIncrement(Math.max(500000, Math.round(basePrice * 0.05)))
      if (enableReservePrice || reservePrice) {
        setReservePrice(Math.round(basePrice * 1.2))
      }
      if (enableBuyNow || buyNowPrice) {
        setBuyNowPrice(Math.round(basePrice * 1.8))
      }

      const directSkuId = product.skuId || product.sku_id
      if (Array.isArray(product.variants) && product.variants.length > 0) {
        setVariants(product.variants)
        const inStockVar = product.variants.find((v) => {
          const st = resolveVariantStock(v)
          return st === null || st > 0
        })
        const primaryVar = inStockVar || product.variants[0]
        setSkuId(primaryVar.id || directSkuId || '')
        setSkuCode(primaryVar.sku || product.sku || '')
      } else {
        setSkuId(directSkuId || '')
        setSkuCode(product.sku || directSkuId || '')
        try {
          const loadedVariants = await getProductVariants(product.id)
          if (Array.isArray(loadedVariants) && loadedVariants.length > 0) {
            setVariants(loadedVariants)
            const inStockVar = loadedVariants.find((v) => {
              const st = resolveVariantStock(v)
              return st === null || st > 0
            })
            const primaryVar = inStockVar || loadedVariants[0]
            setSkuId(primaryVar.id || directSkuId || '')
            setSkuCode(primaryVar.sku || product.sku || '')
          }
        } catch {
          // Giữ SKU hiện tại nếu không tải được biến thể
        }
      }
    }
  }

  // Xử lý import hình ảnh
  const handleFileSelect = async (file) => {
    if (!file) return
    if (!isImageFileCandidate(file)) {
      setSubmitError('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WEBP, GIF, BMP, AVIF, HEIC...).')
      return
    }

    setSubmitError(null)
    setImageFileName(file.name)

    // Đọc ảnh xem trước ngay lập tức bằng FileReader
    const reader = new FileReader()
    reader.onload = (e) => {
      setImage(e.target?.result || '')
    }
    reader.readAsDataURL(file)

    // Tải ảnh lên Media API lưu trữ tập trung
    setIsUploadingImage(true)
    try {
      const uploaded = await uploadProductImages([file])
      const first = Array.isArray(uploaded) ? uploaded[0] : null
      if (first?.url && !first.isLocalFallback && !first.url.startsWith('blob:') && !first.url.startsWith('data:')) {
        setImage(first.url)
      } else {
        setImage('')
        setImageFileName('')
        setSubmitError('Không thể tải ảnh lên Object Storage (MinIO/S3). Vui lòng thử lại.')
      }
    } catch (err) {
      console.warn('Backend Media upload notice:', err)
      setImage('')
      setImageFileName('')
      setSubmitError('Không thể tải ảnh lên Object Storage (MinIO/S3). Vui lòng thử lại.')
    } finally {
      setIsUploadingImage(false)
    }
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    setIsDraggingOver(true)
  }

  const handleDragLeave = (e) => {
    e.preventDefault()
    setIsDraggingOver(false)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDraggingOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) {
      handleFileSelect(file)
    }
  }

  const handleRemoveImage = () => {
    setImage('')
    setImageFileName(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  if (!isOpen) return null

  const selectedProductStock = selectedProduct ? resolveProductStock(selectedProduct) : null
  const activeVariant = variants.find((v) => String(v.id) === String(skuId)) || null
  const activeVariantStock = activeVariant ? resolveVariantStock(activeVariant) : null
  const effectiveSelectedStock =
    activeVariantStock !== null ? activeVariantStock : selectedProductStock
  const isSelectedOutOfStock =
    !isEditMode &&
    Boolean(selectedProductId) &&
    effectiveSelectedStock !== null &&
    effectiveSelectedStock <= 0
  const hasValidRealSku = isEditMode || Boolean(selectedProductId && skuId && skuId.trim())

  const parseAllowedBidderIds = () =>
    allowedBiddersText
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)

  const buildInspectionCertificate = () => {
    const code = certCode.trim()
    const inspector = certInspector.trim()
    const statusBadge = certStatusBadge.trim()
    const summary = certSummary.trim()
    if (!code && !inspector && !statusBadge && !summary) return null
    return {
      ...(code ? { certificateCode: code } : {}),
      ...(inspector ? { inspector } : {}),
      ...(statusBadge ? { statusBadge } : {}),
      ...(summary ? { summary } : {}),
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitError(null)

    const startDate = new Date(startTime)
    const endDate = new Date(endTime)
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setSubmitError('Vui lòng chọn thời gian bắt đầu và kết thúc hợp lệ.')
      return
    }
    if (endDate <= startDate) {
      setSubmitError('Thời gian kết thúc phải sau thời gian bắt đầu.')
      return
    }

    if (!isEditMode && (!selectedProductId || !skuId || !skuId.trim())) {
      setSubmitError(
        'Sản phẩm chưa có SKU thật trong kho. Vui lòng chọn sản phẩm còn hàng từ kho hoặc nhấn "Tạo sản phẩm & Nhập kho ngay".'
      )
      return
    }
    if (isSelectedOutOfStock) {
      setSubmitError(
        'Sản phẩm đã chọn hiện hết hàng trong kho (tồn kho = 0). Vui lòng nhập thêm tối thiểu 1 sản phẩm trước khi mở phiên.'
      )
      return
    }

    const resolvedSkuId = (skuId || editingAuction?.skuId || '').trim()

    const allowedBidderIds = visibilityType === 'RESTRICTED' ? parseAllowedBidderIds() : []
    if (visibilityType === 'RESTRICTED' && allowedBidderIds.length === 0) {
      setSubmitError('Phiên đấu giá riêng tư (RESTRICTED) cần ít nhất một mã người tham gia.')
      return
    }

    const fallbackDefaultImage =
      'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=400&q=80'

    const startNum = Number(startingPrice)
    if (Number.isNaN(startNum) || startNum <= 0) {
      setSubmitError('Giá khởi điểm phải lớn hơn 0.')
      return
    }

    let finalBuyNowPrice = null
    if (enableBuyNow) {
      const bn = Number(buyNowPrice)
      if (Number.isNaN(bn) || bn <= startNum) {
        setSubmitError('Giá mua ngay (Buy Now) phải lớn hơn giá khởi điểm.')
        return
      }
      finalBuyNowPrice = bn
    }

    let finalReservePrice = null
    if (enableReservePrice) {
      const rp = Number(reservePrice)
      if (Number.isNaN(rp) || rp < startNum) {
        setSubmitError('Giá sàn (Reserve Price) phải lớn hơn hoặc bằng giá khởi điểm.')
        return
      }
      if (finalBuyNowPrice !== null && finalBuyNowPrice < rp) {
        setSubmitError('Giá mua ngay không được nhỏ hơn giá sàn.')
        return
      }
      finalReservePrice = rp
    }

    const finalDepositAmount = Math.round(startNum * 0.1)

    const payload = {
      productId: selectedProductId || editingAuction?.productId || resolvedSkuId,
      skuId: resolvedSkuId,
      productName: title.trim(),
      imageUrl: (image && image.trim()) || fallbackDefaultImage,
      category,
      startingPrice: startNum,
      bidIncrement: Number(bidIncrement),
      buyNowPrice: finalBuyNowPrice,
      reservePrice: finalReservePrice,
      depositRequired,
      depositAmount: finalDepositAmount,
      startTime: startDate.toISOString(),
      endTime: endDate.toISOString(),
      visibilityType,
      allowedBidderIds,
      inspectionCertificate: buildInspectionCertificate(),
    }

    setIsSubmitting(true)
    try {
      const saved = isEditMode
        ? await updateSellerAuction(editingAuction.id, payload)
        : await createSellerAuction(payload)

      if (isEditMode) {
        onAuctionSaved?.(saved)
      } else {
        onCreateAuction?.(saved)
      }
      onClose()
    } catch (err) {
      const rawMsg = err?.message || ''
      if (
        rawMsg.includes('FUL_INSUFFICIENT_STOCK') ||
        rawMsg.includes('out of stock') ||
        rawMsg.includes('không đủ tồn kho') ||
        rawMsg.includes('AUC_018')
      ) {
        setSubmitError(
          'Sản phẩm này hiện không đủ tồn kho khả dụng để mở phiên đấu giá (sản phẩm đã hết hàng hoặc đang được giữ bởi đơn hàng khác). Vui lòng thử lại sau.'
        )
      } else {
        setSubmitError(rawMsg || 'Không thể lưu phiên đấu giá. Vui lòng kiểm tra lại thông tin.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEditMode ? 'Chỉnh sửa phiên đấu giá' : 'Tạo phiên đấu giá mới'}
        className="font-nimbus w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-[#E5E2DA] overflow-hidden animate-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E2DA] flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#E46E2E] flex items-center justify-center text-white">
              <Icon name={isEditMode ? 'edit' : 'gavel'} className="size-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#1A1A1A]">
                {isEditMode ? 'Chỉnh sửa cấu hình phiên đấu giá' : 'Tạo phiên đấu giá mới'}
              </h2>
              <p className="text-[11px] text-[#737373]">
                {isEditMode
                  ? 'Chỉ cho phép chỉnh sửa trước giờ mở phiên và khi chưa có lượt đặt giá'
                  : 'Mở phiên trả giá cạnh tranh trực tiếp trên sàn đấu giá NEXUS'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Đóng cửa sổ tạo đấu giá"
            className="p-1 text-[#737373] hover:text-[#1A1A1A] hover:bg-neutral-100 rounded-lg transition cursor-pointer disabled:opacity-40"
          >
            <Icon name="close" className="size-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[78vh] overflow-y-auto">
          {/* Select from Inventory (chỉ khi tạo mới - yêu cầu SKU thật & tồn kho > 0) */}
          {!isEditMode && (
            <div className="p-3.5 bg-gradient-to-b from-amber-50/80 to-orange-50/40 border border-amber-200/90 rounded-2xl space-y-3 shadow-2xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label
                  htmlFor="auction-product-select"
                  className="text-xs font-bold text-amber-950 flex items-center gap-1.5"
                >
                  <Icon name="inventory_2" className="size-4 text-[#E46E2E]" />
                  <span>
                    Chọn sản phẩm có sẵn từ kho (
                    {isLoadingInventory && inventoryProducts.length === 0
                      ? 'Đang tải...'
                      : inventoryTotalCount > inventoryProducts.length
                        ? `${inventoryProducts.length}/${inventoryTotalCount}`
                        : inventoryProducts.length}
                    )
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  {selectedProduct && !isSelectedOutOfStock && (
                    <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Icon name="check_circle" className="size-3 text-emerald-600" />
                      Đã liên kết kho
                    </span>
                  )}
                  {isSelectedOutOfStock && (
                    <span className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Icon name="error" className="size-3 text-rose-600" />
                      Hết hàng trong kho
                    </span>
                  )}
                  {isLoadingInventory && (
                    <span className="text-[11px] font-medium text-amber-800 bg-amber-100/70 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <span className="size-2.5 rounded-full border-2 border-[#E46E2E] border-t-transparent animate-spin" />
                      Đang tải kho
                    </span>
                  )}
                  {!isQuickCreateOpen && (
                    <button
                      type="button"
                      onClick={() => openQuickCreatePanel()}
                      className="text-[11px] font-bold text-[#C2410C] hover:text-[#9A3412] bg-white border border-amber-300 hover:border-[#C2410C] px-2.5 py-1 rounded-full flex items-center gap-1 transition-colors cursor-pointer shadow-2xs"
                    >
                      <Icon name="add_business" className="size-3.5" />
                      <span>Tạo sản phẩm &amp; Nhập kho ngay</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Hidden Synchronized Native Select (preserves accessibility & tests) */}
              <select
                id="auction-product-select"
                value={selectedProductId}
                onChange={(e) => handleSelectProduct(e.target.value)}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
              >
                <option value="">-- Chọn từ kho của bạn --</option>
                {inventoryProducts.map((p) => {
                  const st = resolveProductStock(p)
                  return (
                    <option key={p.id} value={p.id} disabled={st !== null && st <= 0}>
                      {p.title || p.name} ({p.sku || 'Chưa có SKU'}) -{' '}
                      {Number(p.displayPrice ?? p.price ?? 0).toLocaleString('vi-VN')} đ
                      {st !== null && st <= 0 ? ' [Hết hàng trong kho]' : ''}
                    </option>
                  )
                })}
              </select>

              {/* Empty Warehouse Notice */}
              {!isLoadingInventory && inventoryProducts.length === 0 && !isQuickCreateOpen && (
                <div className="p-3 rounded-xl bg-white border border-amber-200 text-xs space-y-2">
                  <div className="flex items-start gap-2 text-amber-950">
                    <Icon name="inventory" className="size-4 text-[#C2410C] shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold">Kho của bạn chưa có sản phẩm khả dụng để mở đấu giá</p>
                      <p className="text-[11px] text-neutral-600 leading-relaxed">
                        Để đảm bảo ký quỹ &amp; giao vận GHN/GHTK, sản phẩm đấu giá bắt buộc phải tồn tại trong Catalog và có tồn kho tối thiểu <strong>1 đơn vị</strong>.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => openQuickCreatePanel()}
                      className="px-3 py-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Icon name="add_circle" className="size-3.5" />
                      <span>Tạo sản phẩm &amp; Nhập kho ngay</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/seller/products/create')}
                      className="px-3 py-1.5 rounded-lg bg-[#FAF9F5] hover:bg-neutral-100 border border-[#E5E2DA] text-[#333333] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Mở trang tạo đầy đủ
                    </button>
                  </div>
                </div>
              )}

              {/* Custom Searchable Inventory Combobox */}
              {(isLoadingInventory || inventoryProducts.length > 0) && (
                <div ref={productDropdownRef} className="relative">
                  {/* Trigger */}
                  <div
                    role="button"
                    aria-haspopup="listbox"
                    aria-expanded={isProductDropdownOpen}
                    tabIndex={0}
                    onClick={() => setIsProductDropdownOpen((prev) => !prev)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setIsProductDropdownOpen((prev) => !prev)
                      }
                    }}
                    className={`w-full min-h-[46px] px-3 py-2 border rounded-xl bg-white transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                      isProductDropdownOpen
                        ? 'border-[#E46E2E] ring-2 ring-[#E46E2E]/15 shadow-sm'
                        : isSelectedOutOfStock
                          ? 'border-rose-300 bg-rose-50/30 shadow-2xs'
                          : selectedProduct
                            ? 'border-amber-300 hover:border-[#E46E2E] shadow-2xs'
                            : 'border-[#E5E2DA] hover:border-[#E46E2E]/70 shadow-2xs'
                    }`}
                  >
                    {selectedProduct ? (
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        {getProductThumbnail(selectedProduct) ? (
                          <img
                            src={getProductThumbnail(selectedProduct)}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="size-8 rounded-lg object-cover border border-neutral-200 shrink-0 bg-neutral-100"
                          />
                        ) : (
                          <div className="size-8 rounded-lg bg-orange-50 text-[#E46E2E] flex items-center justify-center shrink-0 border border-orange-200/50">
                            <Icon name="inventory_2" className="size-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-xs text-[#222222] truncate">
                            {selectedProduct.title || selectedProduct.name}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-neutral-500 mt-0.5 flex-wrap">
                            <span className="font-mono bg-neutral-100 text-neutral-700 px-1.5 py-0.5 rounded text-[10px] font-medium">
                              {selectedProduct.sku || skuCode || 'SKU'}
                            </span>
                            <span>•</span>
                            <span className="font-bold text-[#C2410C]">
                              {Number(selectedProduct.displayPrice ?? selectedProduct.price ?? 0).toLocaleString('vi-VN')} đ
                            </span>
                            {effectiveSelectedStock !== null && (
                              <>
                                <span>•</span>
                                <span
                                  className={`font-semibold ${
                                    effectiveSelectedStock <= 0 ? 'text-rose-700' : 'text-emerald-700'
                                  }`}
                                >
                                  {effectiveSelectedStock <= 0
                                    ? 'Hết hàng trong kho'
                                    : `Còn ${effectiveSelectedStock} trong kho`}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 min-w-0 flex-1 text-neutral-400">
                        <Icon name="search" className="size-4 text-neutral-400 shrink-0" />
                        <span className="truncate text-xs text-neutral-500">
                          {isLoadingInventory && inventoryProducts.length === 0
                            ? 'Đang tải nhanh sản phẩm từ kho...'
                            : 'Chọn sản phẩm còn hàng từ kho của bạn...'}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center gap-1 shrink-0">
                      {selectedProduct && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleSelectProduct('')
                            setIsProductDropdownOpen(false)
                          }}
                          className="p-1 rounded-md text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition"
                          title="Bỏ chọn sản phẩm"
                          aria-label="Bỏ chọn sản phẩm"
                        >
                          <Icon name="close" className="size-3.5" />
                        </button>
                      )}
                      <div className="w-px h-4 bg-neutral-200 mx-0.5" />
                      <Icon
                        name="expand_more"
                        className={`size-4 text-neutral-400 transition-transform duration-200 ${
                          isProductDropdownOpen ? 'rotate-180 text-[#E46E2E]' : ''
                        }`}
                      />
                    </div>
                  </div>

                  {/* Dropdown Menu */}
                  {isProductDropdownOpen && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-white rounded-xl border border-[#E5E2DA] shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                      {/* Search Field */}
                      <div className="p-2 border-b border-neutral-100 bg-[#FAF9F5]">
                        <div className="relative flex items-center">
                          <Icon name="search" className="size-4 text-neutral-400 absolute left-2.5 pointer-events-none" />
                          <input
                            ref={searchInputRef}
                            type="text"
                            value={productSearchQuery}
                            onChange={(e) => {
                              setProductSearchQuery(e.target.value)
                              setVisibleItemLimit(INVENTORY_PAGE_SIZE)
                            }}
                            placeholder="Tìm theo tên sản phẩm hoặc mã SKU..."
                            className="w-full text-xs pl-8 pr-7 py-2 bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition placeholder:text-neutral-400"
                          />
                          {productSearchQuery && (
                            <button
                              type="button"
                              aria-label="Xóa từ khóa tìm sản phẩm"
                              onClick={() => setProductSearchQuery('')}
                              className="absolute right-2 text-neutral-400 hover:text-neutral-600 p-0.5"
                            >
                              <Icon name="close" className="size-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Strict Option: Quick-create product & stock instead of fake UUID */}
                      <button
                        type="button"
                        onClick={() => openQuickCreatePanel(productSearchQuery)}
                        className="w-full px-3 py-2.5 flex items-center gap-2.5 border-b border-neutral-100 transition-colors cursor-pointer group hover:bg-orange-50/60 text-left bg-[#FAF9F5]/60"
                      >
                        <div className="size-8 rounded-lg bg-[#E46E2E]/10 text-[#C2410C] flex items-center justify-center shrink-0">
                          <Icon name="add_circle" className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-xs text-[#C2410C]">
                            + Tạo sản phẩm &amp; Nhập kho ngay
                          </div>
                          <div className="text-[11px] text-neutral-600">
                            Sản phẩm chưa có trong kho? Tạo nhanh vào Catalog &amp; nhập tồn kho = 1 để gắn SKU thật
                          </div>
                        </div>
                        <Icon name="arrow_forward" className="size-4 text-[#C2410C] shrink-0" />
                      </button>

                      {/* Product Items List (Lazy Scrollable Container) */}
                      <div
                        ref={productListScrollRef}
                        role="listbox"
                        aria-label="Danh sách sản phẩm trong kho"
                        onScroll={(e) => {
                          if (!canLoadMoreProducts || isLoadingMoreInventory) return
                          const el = e.currentTarget
                          if (el.scrollTop + el.clientHeight >= el.scrollHeight - 48) {
                            loadMoreInventoryProducts()
                          }
                        }}
                        className="max-h-64 sm:max-h-72 overflow-y-auto divide-y divide-neutral-100"
                      >
                        {isLoadingInventory && inventoryProducts.length === 0 ? (
                          <div className="p-4 space-y-2.5" role="status" aria-live="polite">
                            {[1, 2, 3].map((idx) => (
                              <div key={idx} className="flex items-center gap-2.5 animate-pulse">
                                <div className="size-9 rounded-lg bg-neutral-200 shrink-0" />
                                <div className="flex-1 space-y-1.5">
                                  <div className="h-3 w-3/4 bg-neutral-200 rounded" />
                                  <div className="h-2.5 w-1/2 bg-neutral-100 rounded" />
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : displayedInventoryProducts.length > 0 ? (
                          <>
                            {displayedInventoryProducts.map((p) => {
                              const isSelected = String(p.id) === String(selectedProductId)
                              const img = getProductThumbnail(p)
                              const price = Number(p.displayPrice ?? p.price ?? 0)
                              const itemStock = resolveProductStock(p)
                              const isItemOutOfStock = itemStock !== null && itemStock <= 0
                              return (
                                <div
                                  key={p.id}
                                  role="option"
                                  aria-selected={isSelected}
                                  aria-disabled={isItemOutOfStock}
                                  onClick={() => {
                                    if (isItemOutOfStock) return
                                    handleSelectProduct(p.id)
                                    setIsProductDropdownOpen(false)
                                  }}
                                  className={`px-3 py-2.5 flex items-center justify-between gap-3 transition-colors group ${
                                    isItemOutOfStock
                                      ? 'bg-neutral-50/80 opacity-75 cursor-not-allowed'
                                      : isSelected
                                        ? 'bg-amber-50/80 cursor-pointer'
                                        : 'hover:bg-[#FAF9F5] cursor-pointer'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    {img ? (
                                      <img
                                        src={img}
                                        alt=""
                                        loading="lazy"
                                        decoding="async"
                                        className={`size-9 rounded-lg object-cover border border-neutral-200 shrink-0 bg-neutral-50 ${
                                          isItemOutOfStock ? 'grayscale' : ''
                                        }`}
                                      />
                                    ) : (
                                      <div className="size-9 rounded-lg bg-orange-50 text-[#E46E2E] flex items-center justify-center shrink-0 border border-orange-200/50">
                                        <Icon name="inventory_2" className="size-4" />
                                      </div>
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <div
                                        className={`font-medium text-xs line-clamp-1 transition-colors ${
                                          isItemOutOfStock
                                            ? 'text-neutral-500'
                                            : isSelected
                                              ? 'text-[#C2410C] font-semibold'
                                              : 'text-[#222222] group-hover:text-[#C2410C]'
                                        }`}
                                      >
                                        {p.title || p.name}
                                      </div>
                                      <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 mt-0.5 flex-wrap">
                                        <span className="font-mono bg-neutral-100 text-neutral-700 px-1.5 py-0.2 rounded text-[10px] font-medium">
                                          {p.sku || 'Chưa có SKU'}
                                        </span>
                                        {p.category && (
                                          <>
                                            <span>•</span>
                                            <span className="truncate max-w-[110px]">{p.category}</span>
                                          </>
                                        )}
                                        {itemStock !== null && itemStock > 0 && (
                                          <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-1.5 py-0.2 rounded">
                                            Kho: {itemStock}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    {isItemOutOfStock ? (
                                      <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                                        Hết hàng trong kho
                                      </span>
                                    ) : (
                                      <span className="text-xs font-bold text-[#C2410C] bg-orange-50 px-2 py-0.5 rounded-md border border-orange-200/40 tabular-nums">
                                        {price.toLocaleString('vi-VN')} đ
                                      </span>
                                    )}
                                    {isSelected && !isItemOutOfStock && (
                                      <Icon name="check" className="size-4 text-[#E46E2E]" />
                                    )}
                                  </div>
                                </div>
                              )
                            })}

                            {(canLoadMoreProducts || isLoadingMoreInventory) && (
                              <div
                                ref={loadMoreSentinelRef}
                                className="px-3 py-2.5 flex items-center justify-center bg-[#FAF9F5]/80"
                              >
                                <button
                                  type="button"
                                  disabled={isLoadingMoreInventory}
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    loadMoreInventoryProducts()
                                  }}
                                  className="text-[11px] font-semibold text-[#C2410C] hover:text-[#9A3412] flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                                >
                                  {isLoadingMoreInventory ? (
                                    <>
                                      <span className="size-3 rounded-full border-2 border-[#C2410C] border-t-transparent animate-spin" />
                                      <span>Đang tải thêm sản phẩm...</span>
                                    </>
                                  ) : (
                                    <>
                                      <Icon name="expand_more" className="size-4" />
                                      <span>
                                        Tải thêm sản phẩm từ kho ({displayedInventoryProducts.length}/
                                        {Math.max(inventoryTotalCount, filteredInventoryProducts.length)})
                                      </span>
                                    </>
                                  )}
                                </button>
                              </div>
                            )}
                          </>
                        ) : (
                          <div className="p-5 text-center text-neutral-600 text-xs space-y-2.5">
                            <Icon name="search_off" className="size-7 mx-auto text-neutral-300" />
                            <p>
                              {isLoadingMoreInventory
                                ? 'Đang tìm kiếm trong các trang kho tiếp theo...'
                                : `Không tìm thấy sản phẩm nào trong kho khớp với "${productSearchQuery}".`}
                            </p>
                            {!isLoadingMoreInventory && (
                              <button
                                type="button"
                                onClick={() => openQuickCreatePanel(productSearchQuery)}
                                className="px-3.5 py-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <Icon name="add_circle" className="size-3.5" />
                                <span>Tạo sản phẩm &amp; Nhập kho ngay</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Out-of-stock selected warning & quick restock */}
              {isSelectedOutOfStock && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="flex items-start gap-2">
                    <Icon name="warning" className="size-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>
                      Sản phẩm/SKU này đang <strong>Hết hàng trong kho (tồn kho = 0)</strong>. Cần nhập thêm kho trước khi mở phiên đấu giá.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {skuId && (
                      <button
                        type="button"
                        disabled={isRestockingSku}
                        onClick={() => handleQuickRestock(skuId, selectedProductId)}
                        className="px-3 py-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                      >
                        {isRestockingSku ? 'Đang nhập...' : 'Nhập nhanh +1 vào kho'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate('/seller/inventory')}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-800 hover:bg-rose-100/60 text-[11px] font-semibold cursor-pointer"
                    >
                      Quản lý kho
                    </button>
                  </div>
                </div>
              )}

              {/* Quick Create Success Feedback */}
              {quickCreateSuccess && (
                <div
                  role="status"
                  className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2"
                >
                  <Icon name="check_circle" className="size-4 text-emerald-600 shrink-0" />
                  <span>{quickCreateSuccess}</span>
                </div>
              )}

              {/* Inline Quick Create Product + Initial Stock (= 1) Panel */}
              {isQuickCreateOpen && (
                <div
                  aria-label="Tạo nhanh sản phẩm và nhập kho"
                  className="p-3.5 rounded-xl bg-white border border-amber-300 space-y-3 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-neutral-100 pb-2">
                    <div>
                      <h3 className="text-xs font-bold text-[#1A1A1A] flex items-center gap-1.5">
                        <Icon name="add_business" className="size-4 text-[#C2410C]" />
                        <span>Tạo nhanh sản phẩm &amp; Nhập kho (SKU thật)</span>
                      </h3>
                      <p className="text-[11px] text-neutral-500">
                        Tạo sản phẩm ACTIVE vào Catalog, nhập tồn kho ban đầu và tự gắn vào phiên đấu giá này
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsQuickCreateOpen(false)}
                      aria-label="Đóng tạo nhanh sản phẩm"
                      className="p-1 text-neutral-400 hover:text-neutral-700 rounded cursor-pointer"
                    >
                      <Icon name="close" className="size-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="sm:col-span-2">
                      <label htmlFor="quick-prod-name" className="text-[11px] font-semibold text-[#333333] block mb-1">
                        Tên sản phẩm *
                      </label>
                      <input
                        id="quick-prod-name"
                        type="text"
                        value={quickProductName}
                        onChange={(e) => setQuickProductName(e.target.value)}
                        placeholder="VD: Đồng hồ Rolex Datejust 36mm..."
                        className="w-full text-xs px-2.5 py-1.5 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:border-[#E46E2E]"
                      />
                    </div>

                    <div>
                      <label htmlFor="quick-prod-sku" className="text-[11px] font-semibold text-[#333333] block mb-1">
                        Mã SKU *
                      </label>
                      <input
                        id="quick-prod-sku"
                        type="text"
                        value={quickProductSku}
                        onChange={(e) => setQuickProductSku(e.target.value)}
                        placeholder="VD: NX-WAT-001"
                        className="w-full text-xs font-mono px-2.5 py-1.5 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:border-[#E46E2E]"
                      />
                    </div>

                    <div>
                      <label htmlFor="quick-prod-category" className="text-[11px] font-semibold text-[#333333] block mb-1">
                        Danh mục cửa hàng
                      </label>
                      <Select
                        id="quick-prod-category"
                        ariaLabel="Danh mục cửa hàng"
                        value={quickProductCategoryId}
                        onValueChange={setQuickProductCategoryId}
                        size="sm"
                        triggerClassName="bg-[#FAF9F5] border-[#E5E2DA]"
                        options={
                          storeCategories.length === 0
                            ? [{ value: '', label: 'Tự động theo gian hàng' }]
                            : storeCategories.map((c) => {
                                const cid = String(c.id || c.storeCategoryId)
                                return { value: cid, label: c.name }
                              })
                        }
                      />
                    </div>

                    <div>
                      <label htmlFor="quick-prod-price" className="text-[11px] font-semibold text-[#333333] block mb-1">
                        Giá niêm yết (VNĐ) *
                      </label>
                      <input
                        id="quick-prod-price"
                        type="number"
                        min="1000"
                        step="1000"
                        value={quickProductPrice}
                        onChange={(e) => setQuickProductPrice(e.target.value)}
                        className="w-full text-xs px-2.5 py-1.5 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:border-[#E46E2E]"
                      />
                    </div>

                    <div>
                      <label htmlFor="quick-prod-stock" className="text-[11px] font-semibold text-[#333333] block mb-1">
                        Số lượng nhập kho *
                      </label>
                      <input
                        id="quick-prod-stock"
                        type="number"
                        min="1"
                        step="1"
                        value={quickProductStock}
                        onChange={(e) => setQuickProductStock(e.target.value)}
                        className="w-full text-xs px-2.5 py-1.5 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:border-[#E46E2E]"
                      />
                    </div>

                    {/* Quick Create Product Images */}
                    <div className="sm:col-span-2 pt-0.5">
                      <div className="flex items-center justify-between mb-1">
                        <label
                          htmlFor="quick-prod-images"
                          className="text-[11px] font-semibold text-[#333333]"
                        >
                          Hình ảnh sản phẩm
                        </label>
                        <span className="text-[10px] text-[#737373]">
                          Tối đa 5 ảnh • Ảnh đầu tiên làm ảnh đại diện
                        </span>
                      </div>

                      <input
                        ref={quickFileInputRef}
                        id="quick-prod-images"
                        type="file"
                        accept="image/*"
                        multiple
                        aria-label="Thêm ảnh sản phẩm tạo nhanh"
                        onChange={(e) => {
                          if (e.target.files?.length) {
                            handleQuickImageFiles(e.target.files)
                          }
                        }}
                        className="hidden"
                      />

                      {quickProductImages.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-2 p-2 rounded-lg border border-[#E5E2DA] bg-[#FAF9F5]">
                          {quickProductImages.map((imgItem, idx) => (
                            <div
                              key={`${imgItem.url}-${idx}`}
                              className="relative w-14 h-14 rounded-lg overflow-hidden border border-[#DDD8CE] bg-white group shrink-0"
                            >
                              <img
                                src={imgItem.url}
                                alt={imgItem.name || `Ảnh sản phẩm ${idx + 1}`}
                                className="w-full h-full object-cover"
                                loading="lazy"
                                decoding="async"
                              />
                              {idx === 0 ? (
                                <span className="absolute bottom-0 inset-x-0 bg-[#C2410C]/90 text-white text-[9px] font-bold text-center py-0.5 leading-tight">
                                  Ảnh chính
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSetPrimaryQuickImage(idx)}
                                  title="Đặt làm ảnh chính"
                                  className="absolute bottom-0 inset-x-0 bg-black/65 text-white text-[9px] font-medium text-center py-0.5 leading-tight opacity-0 group-hover:opacity-100 transition cursor-pointer"
                                >
                                  Đặt chính
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRemoveQuickImage(idx)}
                                aria-label={`Xóa ảnh ${imgItem.name || idx + 1}`}
                                className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/70 hover:bg-rose-600 text-white flex items-center justify-center text-[10px] leading-none cursor-pointer"
                              >
                                ×
                              </button>
                            </div>
                          ))}

                          {quickProductImages.length < 5 && (
                            <button
                              type="button"
                              disabled={isUploadingQuickImages}
                              onClick={() => quickFileInputRef.current?.click()}
                              className="w-14 h-14 rounded-lg border border-dashed border-[#D5D0C5] bg-white hover:border-[#E46E2E] hover:bg-[#FAF0E6]/50 text-[#5F5F5A] hover:text-[#C2410C] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition cursor-pointer disabled:opacity-60 shrink-0"
                            >
                              <Icon
                                name={isUploadingQuickImages ? 'sync' : 'add_photo_alternate'}
                                className={`size-4 ${isUploadingQuickImages ? 'animate-spin' : ''}`}
                              />
                              <span>{isUploadingQuickImages ? 'Đang tải' : 'Thêm ảnh'}</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isUploadingQuickImages}
                          onClick={() => quickFileInputRef.current?.click()}
                          onDragOver={(e) => {
                            e.preventDefault()
                            setIsQuickDraggingOver(true)
                          }}
                          onDragLeave={(e) => {
                            e.preventDefault()
                            setIsQuickDraggingOver(false)
                          }}
                          onDrop={(e) => {
                            e.preventDefault()
                            setIsQuickDraggingOver(false)
                            if (e.dataTransfer.files?.length) {
                              handleQuickImageFiles(e.dataTransfer.files)
                            }
                          }}
                          className={`w-full text-left rounded-lg border border-dashed px-3 py-2.5 flex items-center justify-between gap-2.5 cursor-pointer transition disabled:opacity-60 ${
                            isQuickDraggingOver
                              ? 'border-[#E46E2E] bg-orange-50/70'
                              : 'border-[#D5D0C5] bg-[#FAF9F5] hover:border-[#E46E2E] hover:bg-white'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span className="w-8 h-8 rounded-lg bg-white border border-[#E5E2DA] flex items-center justify-center shrink-0 text-[#C2410C]">
                              <Icon
                                name={isUploadingQuickImages ? 'sync' : 'add_photo_alternate'}
                                className={`size-4 ${isUploadingQuickImages ? 'animate-spin' : ''}`}
                              />
                            </span>
                            <span className="min-w-0 block">
                              <span className="text-[11px] font-semibold text-[#1b1c1a] truncate block">
                                {isUploadingQuickImages
                                  ? 'Đang tải ảnh lên máy chủ...'
                                  : 'Chọn hoặc kéo thả ảnh sản phẩm'}
                              </span>
                              <span className="text-[10px] text-[#737373] truncate block">
                                Tự động đồng bộ vào kho Catalog &amp; phiên đấu giá
                              </span>
                            </span>
                          </span>
                          <span className="px-2.5 py-1 rounded-md border border-[#E5E2DA] bg-white text-[11px] font-semibold text-[#333333] shrink-0">
                            Chọn ảnh
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {quickCreateError && (
                    <div role="alert" className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                      {quickCreateError}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => navigate('/seller/products/create')}
                      className="text-[11px] font-semibold text-[#555555] hover:text-[#C2410C] underline cursor-pointer"
                    >
                      Mở trang tạo chi tiết
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsQuickCreateOpen(false)}
                        className="px-3 py-1.5 rounded-lg border border-[#E5E2DA] text-xs font-semibold text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                      >
                        Đóng
                      </button>
                      <button
                        type="button"
                        disabled={isCreatingQuickProduct || isUploadingQuickImages}
                        onClick={handleQuickCreateProduct}
                        className="px-3.5 py-1.5 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                      >
                        <Icon name="check" className="size-3.5" />
                        <span>{isCreatingQuickProduct ? 'Đang tạo & nhập kho...' : 'Lưu & Gắn vào đấu giá'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Variant Selector */}
              {variants.length > 0 && (
                <div className="pt-2 border-t border-amber-200/60">
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="auction-variant-select"
                      className="text-[11px] font-bold text-amber-950 flex items-center gap-1"
                    >
                      <span>Chọn biến thể SKU ({variants.length} phân loại):</span>
                    </label>
                  </div>

                  {/* Hidden Synchronized Native Select */}
                  <select
                    id="auction-variant-select"
                    value={skuId}
                    onChange={(e) => {
                      const vId = e.target.value
                      setSkuId(vId)
                      const matched = variants.find((v) => String(v.id) === String(vId))
                      if (matched) setSkuCode(matched.sku || matched.variantName || vId)
                    }}
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                  >
                    {variants.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.variantName || v.sku || v.id} ({v.sku || 'SKU'})
                      </option>
                    ))}
                  </select>

                  {/* Visual Variant Chips */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {variants.map((v) => {
                      const isSelected = String(v.id) === String(skuId)
                      const varStock = resolveVariantStock(v)
                      const isVarOutOfStock = varStock !== null && varStock <= 0
                      return (
                        <button
                          key={v.id}
                          type="button"
                          disabled={isVarOutOfStock}
                          onClick={() => {
                            if (isVarOutOfStock) return
                            setSkuId(v.id)
                            setSkuCode(v.sku || v.variantName || v.id)
                          }}
                          className={`text-left px-3 py-2 rounded-xl border text-xs transition-all flex items-center justify-between gap-2 ${
                            isVarOutOfStock
                              ? 'bg-neutral-50 border-neutral-200 text-neutral-400 opacity-75 cursor-not-allowed'
                              : isSelected
                                ? 'bg-white border-[#E46E2E] ring-2 ring-[#E46E2E]/15 text-[#E46E2E] font-semibold shadow-2xs cursor-pointer'
                                : 'bg-white border-[#E5E2DA] text-[#333333] hover:border-[#E46E2E]/60 cursor-pointer'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium text-xs">
                              {v.variantName || v.sku || v.id}
                            </div>
                            <div className="text-[10px] font-mono text-neutral-500 mt-0.5 flex items-center gap-1.5">
                              <span>{v.sku || 'SKU'}</span>
                              {isVarOutOfStock && (
                                <span className="text-[9px] font-sans font-bold text-rose-700 bg-rose-50 px-1.5 py-0.2 rounded border border-rose-200">
                                  Hết hàng
                                </span>
                              )}
                            </div>
                          </div>
                          {isSelected && !isVarOutOfStock ? (
                            <Icon name="check_circle" className="size-4 text-[#E46E2E] shrink-0" />
                          ) : (
                            <div className="size-4 rounded-full border border-neutral-300 shrink-0" />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Title */}
          <div>
            <label htmlFor="auction-title" className="text-xs font-semibold text-[#333333] block mb-1">
              Tiêu đề lô đấu giá *
            </label>
            <input
              id="auction-title"
              type="text"
              required
              disabled={isEditMode}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Đồng hồ Rolex Submariner Date 126610LN (Mới 100% 2024)"
              className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition disabled:opacity-60"
            />
          </div>

          {/* SKU ID & Category (Liên kết SKU thật từ kho) */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="auction-sku-id" className="text-xs font-semibold text-[#333333]">
                  Mã SKU ID (Catalog) *
                </label>
                {!isEditMode && !hasValidRealSku && (
                  <button
                    type="button"
                    onClick={() => openQuickCreatePanel()}
                    className="text-[11px] text-[#C2410C] hover:text-[#9A3412] hover:underline flex items-center gap-0.5 cursor-pointer font-semibold"
                  >
                    <Icon name="add_circle" className="size-3" />
                    Tạo SKU thật
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auction-sku-id"
                  type="text"
                  required
                  readOnly={!isEditMode}
                  disabled={isEditMode}
                  value={skuId}
                  onChange={(e) => setSkuId(e.target.value)}
                  placeholder="Chọn sản phẩm từ kho để liên kết SKU..."
                  className={`w-full text-xs font-mono px-3 py-2 pr-24 border rounded-lg focus:outline-none transition disabled:opacity-60 ${
                    hasValidRealSku
                      ? 'border-emerald-200 bg-emerald-50/40 text-[#1A1A1A]'
                      : 'border-amber-300 bg-amber-50/40 text-neutral-600'
                  }`}
                />
                <span
                  className={`absolute right-2 top-1/2 -translate-y-1/2 text-[9px] uppercase font-bold px-1.5 py-0.5 rounded border ${
                    hasValidRealSku
                      ? 'text-emerald-800 bg-emerald-100/90 border-emerald-200'
                      : 'text-amber-800 bg-amber-100/90 border-amber-200'
                  }`}
                >
                  {hasValidRealSku ? 'SKU THẬT' : 'CHƯA CÓ SKU'}
                </span>
              </div>
              {skuCode && (
                <p className="text-[10px] text-[#737373] mt-0.5">
                  Mã SKU kho: <span className="font-mono font-medium text-[#1A1A1A]">{skuCode}</span>
                </p>
              )}
            </div>
            <div>
              <label htmlFor="auction-category" className="text-xs font-semibold text-[#333333] block mb-1">
                Danh mục
              </label>
              <Select
                id="auction-category"
                ariaLabel="Danh mục"
                value={category}
                disabled={isEditMode}
                onValueChange={handleCategoryChange}
                size="sm"
                triggerClassName="bg-[#FAF9F5] border-[#E5E2DA]"
                options={AUCTION_CATEGORIES.filter((c) => c !== 'All Categories').map((c) => ({
                  value: c,
                  label: formatAuctionCategoryVi(c),
                }))}
              />
            </div>
          </div>

          {/* Starting Price & Bid Increment */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="auction-starting-price" className="text-xs font-semibold text-[#333333] block mb-1">
                Giá khởi điểm (VNĐ) *
              </label>
              <input
                id="auction-starting-price"
                type="number"
                min="0"
                step="1000"
                required
                value={startingPrice}
                onChange={(e) => setStartingPrice(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition"
              />
            </div>
            <div>
              <label htmlFor="auction-bid-increment" className="text-xs font-semibold text-[#333333] block mb-1">
                Bước giá (VNĐ) *
              </label>
              <input
                id="auction-bid-increment"
                type="number"
                min="1000"
                step="1000"
                required
                value={bidIncrement}
                onChange={(e) => setBidIncrement(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition"
              />
            </div>
          </div>

          {/* Cài đặt nâng cao (Collapsible: Mua ngay, Giá sàn, Đặt cọc) */}
          <div className="border border-[#E5E2DA] rounded-xl overflow-hidden bg-[#FAF9F5]/70">
            <button
              type="button"
              onClick={() => setIsAdvancedOpen((prev) => !prev)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-neutral-100/60 transition cursor-pointer"
            >
              <div className="flex items-center gap-2 flex-wrap">
                <Icon name="tune" className="size-4 text-[#E46E2E]" />
                <span className="text-xs font-bold text-[#1A1A1A]">
                  Cài đặt nâng cao (Mua ngay, Giá sàn, Đặt cọc)
                </span>
                {(enableBuyNow || enableReservePrice || depositRequired) && (
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-orange-100 text-[#E46E2E] border border-orange-200">
                    {[
                      enableBuyNow && 'Mua ngay',
                      enableReservePrice && 'Giá sàn',
                      depositRequired && 'Đặt cọc 10%',
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </span>
                )}
              </div>
              <Icon
                name={isAdvancedOpen ? 'expand_less' : 'expand_more'}
                className="size-5 text-[#737373]"
              />
            </button>

            {isAdvancedOpen && (
              <div className="p-4 pt-1 space-y-3.5 border-t border-[#EBE8DF] bg-white">
                {/* 1. Mua ngay (Buy Now) */}
                <div className="p-3 bg-[#FAF9F5] border border-[#EBE8DF] rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-xs font-bold text-[#1A1A1A] flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={enableBuyNow}
                          onChange={(e) => {
                            setEnableBuyNow(e.target.checked)
                            if (e.target.checked && !buyNowPrice && startingPrice) {
                              setBuyNowPrice(Math.round(Number(startingPrice) * 1.8))
                            }
                          }}
                          className="size-4 text-[#E46E2E] rounded border-gray-300 focus:ring-[#E46E2E]"
                        />
                        Giá mua ngay (Buy Now)
                      </label>
                      <p className="text-[11px] text-[#737373] mt-0.5">
                        Cho phép người mua chốt phiên lập tức khi đặt giá chạm hoặc vượt mức này.
                      </p>
                    </div>
                  </div>
                  {enableBuyNow && (
                    <div>
                      <label htmlFor="auction-buynow-price" className="text-[11px] font-semibold text-[#333333] block mb-1">
                        Mức giá mua ngay (VNĐ) *
                      </label>
                      <input
                        id="auction-buynow-price"
                        type="number"
                        min={startingPrice}
                        step="1000"
                        required={enableBuyNow}
                        value={buyNowPrice}
                        onChange={(e) => setBuyNowPrice(e.target.value)}
                        placeholder="VD: 100000000"
                        className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E]"
                      />
                      <p className="text-[10px] text-amber-700 mt-1">
                        Yêu cầu: Lớn hơn giá khởi điểm{enableReservePrice && reservePrice ? ' và lớn hơn hoặc bằng giá sàn' : ''}.
                      </p>
                    </div>
                  )}
                </div>

                {/* 2. Giá sàn (Reserve Price) */}
                <div className="p-3 bg-[#FAF9F5] border border-[#EBE8DF] rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-xs font-bold text-[#1A1A1A] flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={enableReservePrice}
                          onChange={(e) => {
                            setEnableReservePrice(e.target.checked)
                            if (e.target.checked && !reservePrice && startingPrice) {
                              setReservePrice(Math.round(Number(startingPrice) * 1.2))
                            }
                          }}
                          className="size-4 text-[#E46E2E] rounded border-gray-300 focus:ring-[#E46E2E]"
                        />
                        Giá sàn bí mật (Reserve Price)
                      </label>
                      <p className="text-[11px] text-[#737373] mt-0.5">
                        Ẩn với người mua. Nếu hết giờ mà mức giá cao nhất chưa đạt giá sàn, phiên sẽ kết thúc không thành công.
                      </p>
                    </div>
                  </div>
                  {enableReservePrice && (
                    <div>
                      <label htmlFor="auction-reserve-price" className="text-[11px] font-semibold text-[#333333] block mb-1">
                        Mức giá sàn tối thiểu (VNĐ) *
                      </label>
                      <input
                        id="auction-reserve-price"
                        type="number"
                        min={startingPrice}
                        step="1000"
                        required={enableReservePrice}
                        value={reservePrice}
                        onChange={(e) => setReservePrice(e.target.value)}
                        placeholder="VD: 60000000"
                        className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E]"
                      />
                      <p className="text-[10px] text-amber-700 mt-1">
                        Yêu cầu: Lớn hơn hoặc bằng giá khởi điểm.
                      </p>
                    </div>
                  )}
                </div>

                {/* 3. Đặt cọc tham gia bắt buộc 10% (Deposit) */}
                <div className="p-3 bg-[#FAF9F5] border border-[#EBE8DF] rounded-xl space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Icon name="lock" className="size-4 text-[#E46E2E]" />
                      <span className="text-xs font-bold text-[#1A1A1A]">
                        Đặt cọc tham gia (Deposit)
                      </span>
                    </div>
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-orange-100 text-[#E46E2E] border border-orange-200">
                      Bắt buộc • Tự động 10%
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2 bg-white border border-[#E5E2DA] rounded-lg">
                    <span className="text-[11px] font-medium text-[#555555]">
                      Mức ký quỹ tự động (10% giá khởi điểm)
                    </span>
                    <span
                      data-testid="auto-deposit-amount"
                      className="text-xs font-bold tabular-nums text-[#E46E2E]"
                    >
                      {autoDepositAmount.toLocaleString('vi-VN')} đ
                    </span>
                  </div>
                  <p className="text-[11px] text-[#737373] leading-relaxed">
                    Hệ thống tự động giữ cọc 10% từ Ví NEXUS khi người mua đặt giá đầu tiên trong phiên đang mở (ACTIVE). Không nhận đặt cọc trước khi phiên đang chờ lịch (SCHEDULED).
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Start Time & End Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="auction-start-time" className="text-xs font-semibold text-[#333333] block mb-1">
                Thời gian bắt đầu *
              </label>
              <DateTimePicker
                id="auction-start-time"
                required
                ariaLabel="Chọn thời gian bắt đầu"
                value={startTime}
                onChange={(nextStart) => {
                  setStartTime(nextStart)
                  const sDate = new Date(nextStart)
                  const eDate = new Date(endTime)
                  if (
                    !Number.isNaN(sDate.getTime()) &&
                    (Number.isNaN(eDate.getTime()) || eDate <= sDate)
                  ) {
                    setEndTime(toLocalDateTimeInput(new Date(sDate.getTime() + 2 * 3600 * 1000)))
                  }
                }}
                presets={[
                  {
                    label: 'Bây giờ',
                    getValue: () => toLocalDateTimeInput(new Date()),
                  },
                  {
                    label: '+15 phút',
                    getValue: () => toLocalDateTimeInput(new Date(Date.now() + 15 * 60 * 1000)),
                  },
                  {
                    label: '+1 giờ',
                    getValue: () => toLocalDateTimeInput(new Date(Date.now() + 60 * 60 * 1000)),
                  },
                ]}
              />
            </div>
            <div>
              <label htmlFor="auction-end-time" className="text-xs font-semibold text-[#333333] block mb-1">
                Thời gian kết thúc *
              </label>
              <DateTimePicker
                id="auction-end-time"
                required
                ariaLabel="Chọn thời gian kết thúc"
                value={endTime}
                min={startTime}
                onChange={setEndTime}
                presets={[
                  {
                    label: '+1 giờ',
                    getValue: () => {
                      const base = startTime ? new Date(startTime) : new Date()
                      const validBase = Number.isNaN(base.getTime()) ? new Date() : base
                      return toLocalDateTimeInput(new Date(validBase.getTime() + 1 * 3600 * 1000))
                    },
                  },
                  {
                    label: '+2 giờ',
                    getValue: () => {
                      const base = startTime ? new Date(startTime) : new Date()
                      const validBase = Number.isNaN(base.getTime()) ? new Date() : base
                      return toLocalDateTimeInput(new Date(validBase.getTime() + 2 * 3600 * 1000))
                    },
                  },
                  {
                    label: '+6 giờ',
                    getValue: () => {
                      const base = startTime ? new Date(startTime) : new Date()
                      const validBase = Number.isNaN(base.getTime()) ? new Date() : base
                      return toLocalDateTimeInput(new Date(validBase.getTime() + 6 * 3600 * 1000))
                    },
                  },
                  {
                    label: '+24 giờ',
                    getValue: () => {
                      const base = startTime ? new Date(startTime) : new Date()
                      const validBase = Number.isNaN(base.getTime()) ? new Date() : base
                      return toLocalDateTimeInput(new Date(validBase.getTime() + 24 * 3600 * 1000))
                    },
                  },
                ]}
              />
            </div>
          </div>

          {/* Visibility & Allowed Bidders */}
          <div className="space-y-2.5 p-3 bg-[#FAF9F5] border border-[#EBE8DF] rounded-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <label htmlFor="auction-visibility" className="text-xs font-bold text-[#1A1A1A] block">
                  Phạm vi hiển thị (Visibility)
                </label>
                <span className="text-[11px] text-[#737373] block leading-snug mt-0.5">
                  Chọn công khai toàn sàn hoặc giới hạn danh sách khách mời riêng
                </span>
              </div>
              <Select
                id="auction-visibility"
                ariaLabel="Phạm vi hiển thị (Visibility)"
                value={visibilityType}
                onValueChange={setVisibilityType}
                size="sm"
                className="w-full sm:w-[205px] shrink-0"
                triggerClassName="bg-white border-[#DDD8CE]"
                options={[
                  { value: 'PUBLIC', label: 'PUBLIC (Công khai)' },
                  { value: 'RESTRICTED', label: 'RESTRICTED (Riêng tư)' },
                ]}
              />
            </div>

            {visibilityType === 'RESTRICTED' && (
              <div>
                <label
                  htmlFor="auction-allowed-bidders"
                  className="text-[11px] font-semibold text-[#333333] block mb-1"
                >
                  Danh sách User ID được phép đặt giá (UUID, cách nhau bởi dấu phẩy) *
                </label>
                <textarea
                  id="auction-allowed-bidders"
                  rows={2}
                  value={allowedBiddersText}
                  onChange={(e) => setAllowedBiddersText(e.target.value)}
                  placeholder="VD: 11111111-1111-1111-1111-111111111111, 22222222-2222-2222-2222-222222222222"
                  className="w-full text-xs font-mono px-3 py-2 border border-[#E5E2DA] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] resize-none"
                />
              </div>
            )}
          </div>

          {/* Inspection Certificate (Tùy chọn) */}
          <div className="space-y-2.5 p-3 bg-[#FAF9F5] border border-[#EBE8DF] rounded-xl">
            <div className="text-xs font-bold text-[#1A1A1A]">
              Chứng chỉ kiểm định (Tùy chọn)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                aria-label="Mã hồ sơ kiểm định"
                value={certCode}
                onChange={(e) => setCertCode(e.target.value)}
                placeholder="Mã hồ sơ (VD: NX-CERT-01)"
                className="text-xs px-2.5 py-1.5 border border-[#E5E2DA] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E]"
              />
              <input
                type="text"
                aria-label="Chuyên gia kiểm định"
                value={certInspector}
                onChange={(e) => setCertInspector(e.target.value)}
                placeholder="Đơn vị / Chuyên gia"
                className="text-xs px-2.5 py-1.5 border border-[#E5E2DA] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E]"
              />
              <input
                type="text"
                aria-label="Kết luận kiểm định"
                value={certStatusBadge}
                onChange={(e) => setCertStatusBadge(e.target.value)}
                placeholder="Kết luận (VD: Đạt chuẩn)"
                className="text-xs px-2.5 py-1.5 border border-[#E5E2DA] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E]"
              />
            </div>
            <input
              type="text"
              aria-label="Tóm tắt kiểm định"
              value={certSummary}
              onChange={(e) => setCertSummary(e.target.value)}
              placeholder="Ghi chú tóm tắt tình trạng kiểm định vật phẩm..."
              className="w-full text-xs px-2.5 py-1.5 border border-[#E5E2DA] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E]"
            />
          </div>

          {/* Image Import (File Upload Dropzone & Preview) */}
          {!isEditMode && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[#333333]">
                  Hình ảnh sản phẩm đấu giá *
                </label>
                <span className="text-[11px] text-[#737373]">
                  Hỗ trợ JPG, PNG, WEBP (Tối đa 10MB)
                </span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                aria-label="Tải ảnh sản phẩm đấu giá"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) handleFileSelect(file)
                }}
                className="hidden"
              />

              {image ? (
                /* Preview Box */
                <div className="relative border border-[#E5E2DA] rounded-xl p-3 bg-[#FAF9F5] flex items-center gap-3.5 group">
                  <div className="relative w-16 h-16 shrink-0 rounded-lg overflow-hidden border border-[#DDD8CE] bg-white shadow-xs">
                    <img
                      src={image}
                      alt="Xem trước ảnh đấu giá"
                      className="w-full h-full object-cover"
                      loading="lazy"
                      decoding="async"
                    />
                    {isUploadingImage && (
                      <div className="absolute inset-0 bg-black/40 flex items-center justify-center text-white">
                        <Icon name="sync" className="size-4 animate-spin" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-bold text-[#1A1A1A] truncate">
                      {imageFileName || 'Hình ảnh sản phẩm đấu giá'}
                    </p>
                    <p className="text-[11px] text-emerald-700 flex items-center gap-1 mt-0.5">
                      <Icon name="check_circle" className="size-3.5 text-emerald-600" />
                      {isUploadingImage ? 'Đang đồng bộ lên máy chủ...' : 'Đã nhập hình ảnh thành công'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1.5 text-xs font-semibold text-[#1A1A1A] bg-white border border-[#E5E2DA] rounded-lg hover:bg-neutral-100 transition cursor-pointer"
                    >
                      Đổi ảnh
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveImage}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                      title="Xóa ảnh"
                      aria-label="Xóa hình ảnh"
                    >
                      <Icon name="delete" className="size-4" />
                    </button>
                  </div>
                </div>
              ) : (
                /* Upload Dropzone */
                <div
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2 group ${
                    isDraggingOver
                      ? 'border-[#E46E2E] bg-orange-50/50 scale-[0.99]'
                      : 'border-[#E5E2DA] hover:border-[#E46E2E] bg-[#FAF9F5] hover:bg-orange-50/20'
                  }`}
                >
                  <div className="w-10 h-10 rounded-full bg-orange-100 text-[#E46E2E] flex items-center justify-center group-hover:scale-110 transition-transform">
                    <Icon name="cloud_upload" className="size-5" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#1A1A1A]">
                      Nhấp để chọn ảnh từ máy tính hoặc kéo thả tệp vào đây
                    </p>
                    <p className="text-[11px] text-[#737373] mt-0.5">
                      Ảnh sẽ tự động hiển thị trong phiên đấu giá trực tuyến
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-1.5"
            >
              <Icon name="error" className="size-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Action Footer */}
          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-[#555555] hover:text-[#1A1A1A] bg-[#FAF9F5] hover:bg-neutral-100 border border-[#E5E2DA] rounded-lg transition cursor-pointer disabled:opacity-40"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-bold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg shadow-sm transition cursor-pointer disabled:opacity-60"
            >
              {isSubmitting
                ? 'Đang lưu...'
                : isEditMode
                ? 'Lưu thay đổi cấu hình'
                : 'Mở phiên đấu giá'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default CreateAuctionModal
