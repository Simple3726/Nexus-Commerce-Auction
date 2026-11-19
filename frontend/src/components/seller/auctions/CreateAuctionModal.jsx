import { useState, useEffect, useRef, useMemo } from 'react'
import Icon from '../../common/Icon'
import {
  AUCTION_CATEGORIES,
  formatAuctionCategoryVi,
  createSellerAuction,
  updateSellerAuction,
} from '../../../api/seller/auctions'
import { getSellerProducts, getProductVariants } from '../../../api/seller/products'
import { uploadProductImages } from '../../../api/media'

function generateUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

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
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000)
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
  const [variants, setVariants] = useState([])
  const [selectedProductId, setSelectedProductId] = useState(
    () => editingAuction?.productId || ''
  )
  const [isProductDropdownOpen, setIsProductDropdownOpen] = useState(false)
  const [productSearchQuery, setProductSearchQuery] = useState('')
  const productDropdownRef = useRef(null)
  const searchInputRef = useRef(null)

  const selectedProduct = useMemo(
    () => inventoryProducts.find((p) => String(p.id) === String(selectedProductId)) || null,
    [inventoryProducts, selectedProductId]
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
  // Tự sinh mã SKU (UUID & Code) mặc định khi mở form tạo mới
  const [skuId, setSkuId] = useState(() => editingAuction?.skuId || generateUuid())
  const [skuCode, setSkuCode] = useState(
    () => editingAuction?.skuCode || editingAuction?.sku || generateFriendlySku(editingAuction?.category || 'Watches')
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
  const [depositRequired, setDepositRequired] = useState(
    () => Boolean(editingAuction?.depositRequired)
  )
  const [depositAmount, setDepositAmount] = useState(
    () => editingAuction?.depositAmount ?? ''
  )
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(
    () => Boolean(editingAuction?.buyNowPrice || editingAuction?.reservePrice || editingAuction?.depositRequired)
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

    getSellerProducts()
      .then((items) => {
        if (isMounted && Array.isArray(items)) {
          setInventoryProducts(items)
        }
      })
      .catch(() => {
        if (isMounted) setInventoryProducts([])
      })

    return () => {
      isMounted = false
    }
  }, [isOpen, isEditMode])

  const handleRegenerateSku = () => {
    const newSkuId = generateUuid()
    const newCode = generateFriendlySku(category)
    setSkuId(newSkuId)
    setSkuCode(newCode)
  }

  const handleCategoryChange = (newCat) => {
    setCategory(newCat)
    if (!selectedProductId && !isEditMode) {
      setSkuCode(generateFriendlySku(newCat))
    }
  }

  const handleSelectProduct = async (productId) => {
    setSelectedProductId(productId)
    setVariants([])
    if (!productId) {
      handleRegenerateSku()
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
      if (depositRequired || depositAmount) {
        setDepositAmount(Math.round(basePrice * 0.1)) // 10% khởi điểm (< 50%)
      }

      const directSkuId = product.skuId || product.sku_id
      if (Array.isArray(product.variants) && product.variants.length > 0) {
        setVariants(product.variants)
        const primaryVar = product.variants[0]
        setSkuId(primaryVar.id || directSkuId || generateUuid())
        setSkuCode(primaryVar.sku || product.sku || generateFriendlySku(product.category || category))
      } else {
        if (directSkuId) {
          setSkuId(directSkuId)
          setSkuCode(product.sku || directSkuId)
        } else {
          setSkuId(generateUuid())
          setSkuCode(product.sku || generateFriendlySku(product.category || category))
        }
        try {
          const loadedVariants = await getProductVariants(product.id)
          if (Array.isArray(loadedVariants) && loadedVariants.length > 0) {
            setVariants(loadedVariants)
            const primaryVar = loadedVariants[0]
            setSkuId(primaryVar.id || directSkuId || generateUuid())
            setSkuCode(primaryVar.sku || product.sku || generateFriendlySku(product.category || category))
          }
        } catch {
          // Giữ skuId đã tự sinh
        }
      }
    }
  }

  // Xử lý import hình ảnh
  const handleFileSelect = async (file) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setSubmitError('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WEBP).')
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

    const resolvedSkuId = (skuId || generateUuid()).trim()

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

    let finalDepositAmount = null
    if (depositRequired) {
      const da = Number(depositAmount)
      const maxAllowedDeposit = startNum * 0.5
      if (Number.isNaN(da) || da <= 0) {
        setSubmitError('Vui lòng nhập số tiền đặt cọc hợp lệ (> 0 VNĐ).')
        return
      }
      if (da >= maxAllowedDeposit) {
        setSubmitError(
          `Tiền cọc cố định phải nhỏ hơn 50% giá khởi điểm (< ${maxAllowedDeposit.toLocaleString('vi-VN')} đ).`
        )
        return
      }
      finalDepositAmount = da
    }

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
      depositRequired: Boolean(depositRequired),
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
        className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-[#E5E2DA] overflow-hidden animate-in zoom-in-95 duration-200"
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
          {/* Select from Inventory (chỉ khi tạo mới) */}
          {!isEditMode && inventoryProducts.length > 0 && (
            <div className="p-3.5 bg-gradient-to-b from-amber-50/80 to-orange-50/40 border border-amber-200/90 rounded-2xl space-y-3 shadow-2xs">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="auction-product-select"
                  className="text-xs font-bold text-amber-950 flex items-center gap-1.5"
                >
                  <Icon name="inventory_2" className="size-4 text-[#E46E2E]" />
                  <span>Chọn sản phẩm có sẵn từ kho ({inventoryProducts.length})</span>
                </label>
                {selectedProduct && (
                  <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-2 py-0.5 rounded-full flex items-center gap-1">
                    <Icon name="check_circle" className="size-3 text-emerald-600" />
                    Đã liên kết kho
                  </span>
                )}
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
                <option value="">-- Chọn từ kho của bạn (hoặc tạo lô đấu giá mới) --</option>
                {inventoryProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title || p.name} ({p.sku || 'Chưa có SKU'}) -{' '}
                    {Number(p.displayPrice ?? p.price ?? 0).toLocaleString('vi-VN')} đ
                  </option>
                ))}
              </select>

              {/* Custom Searchable Inventory Combobox */}
              <div ref={productDropdownRef} className="relative">
                {/* Trigger */}
                <div
                  role="button"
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
                        <div className="flex items-center gap-2 text-[11px] text-neutral-500 mt-0.5">
                          <span className="font-mono bg-neutral-100 text-neutral-700 px-1.5 py-0.5 rounded text-[10px] font-medium">
                            {selectedProduct.sku || 'Chưa có SKU'}
                          </span>
                          <span>•</span>
                          <span className="font-bold text-[#E46E2E]">
                            {Number(selectedProduct.displayPrice ?? selectedProduct.price ?? 0).toLocaleString('vi-VN')} đ
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 min-w-0 flex-1 text-neutral-400">
                      <Icon name="search" className="size-4 text-neutral-400 shrink-0" />
                      <span className="truncate text-xs text-neutral-500">
                        Chọn từ kho của bạn (hoặc tạo lô đấu giá mới)...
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
                          onChange={(e) => setProductSearchQuery(e.target.value)}
                          placeholder="Tìm theo tên sản phẩm hoặc mã SKU..."
                          className="w-full text-xs pl-8 pr-7 py-2 bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition placeholder:text-neutral-400"
                        />
                        {productSearchQuery && (
                          <button
                            type="button"
                            onClick={() => setProductSearchQuery('')}
                            className="absolute right-2 text-neutral-400 hover:text-neutral-600 p-0.5"
                          >
                            <Icon name="close" className="size-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Default Option: Create standalone lot without warehouse item */}
                    <div
                      onClick={() => {
                        handleSelectProduct('')
                        setIsProductDropdownOpen(false)
                      }}
                      className={`px-3 py-2.5 flex items-center gap-2.5 border-b border-neutral-100 transition-colors cursor-pointer group ${
                        !selectedProductId
                          ? 'bg-amber-50/70 text-[#E46E2E]'
                          : 'hover:bg-[#FAF9F5] text-neutral-700'
                      }`}
                    >
                      <div className="size-8 rounded-lg bg-neutral-100 text-neutral-600 group-hover:text-[#E46E2E] group-hover:bg-amber-100/60 flex items-center justify-center shrink-0 transition-colors">
                        <Icon name="add_circle" className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-xs text-[#222222] group-hover:text-[#E46E2E] transition-colors">
                          Tạo mới hoàn toàn (nhập thủ công)
                        </div>
                        <div className="text-[11px] text-neutral-500">
                          Tự nhập tiêu đề, hình ảnh và giá mà không liên kết sản phẩm kho
                        </div>
                      </div>
                      {!selectedProductId && (
                        <Icon name="check" className="size-4 text-[#E46E2E] shrink-0" />
                      )}
                    </div>

                    {/* Product Items List */}
                    <div className="max-h-64 sm:max-h-72 overflow-y-auto divide-y divide-neutral-100">
                      {filteredInventoryProducts.length > 0 ? (
                        filteredInventoryProducts.map((p) => {
                          const isSelected = String(p.id) === String(selectedProductId)
                          const img = getProductThumbnail(p)
                          const price = Number(p.displayPrice ?? p.price ?? 0)
                          return (
                            <div
                              key={p.id}
                              onClick={() => {
                                handleSelectProduct(p.id)
                                setIsProductDropdownOpen(false)
                              }}
                              className={`px-3 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer group ${
                                isSelected ? 'bg-amber-50/80' : 'hover:bg-[#FAF9F5]'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                {img ? (
                                  <img
                                    src={img}
                                    alt=""
                                    className="size-9 rounded-lg object-cover border border-neutral-200 shrink-0 bg-neutral-50"
                                  />
                                ) : (
                                  <div className="size-9 rounded-lg bg-orange-50 text-[#E46E2E] flex items-center justify-center shrink-0 border border-orange-200/50">
                                    <Icon name="inventory_2" className="size-4" />
                                  </div>
                                )}
                                <div className="min-w-0 flex-1">
                                  <div
                                    className={`font-medium text-xs line-clamp-1 transition-colors ${
                                      isSelected
                                        ? 'text-[#E46E2E] font-semibold'
                                        : 'text-[#222222] group-hover:text-[#E46E2E]'
                                    }`}
                                  >
                                    {p.title || p.name}
                                  </div>
                                  <div className="flex items-center gap-1.5 text-[11px] text-neutral-500 mt-0.5">
                                    <span className="font-mono bg-neutral-100 text-neutral-700 px-1.5 py-0.2 rounded text-[10px] font-medium">
                                      {p.sku || 'Chưa có SKU'}
                                    </span>
                                    {p.category && (
                                      <>
                                        <span>•</span>
                                        <span className="truncate max-w-[120px]">{p.category}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-xs font-bold text-[#E46E2E] bg-orange-50 px-2 py-0.5 rounded-md border border-orange-200/40">
                                  {price.toLocaleString('vi-VN')} đ
                                </span>
                                {isSelected && (
                                  <Icon name="check" className="size-4 text-[#E46E2E]" />
                                )}
                              </div>
                            </div>
                          )
                        })
                      ) : (
                        <div className="p-6 text-center text-neutral-500 text-xs">
                          <Icon name="search_off" className="size-7 mx-auto text-neutral-300 mb-1.5" />
                          Không tìm thấy sản phẩm nào khớp với &quot;{productSearchQuery}&quot;
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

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
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => {
                            setSkuId(v.id)
                            setSkuCode(v.sku || v.variantName || v.id)
                          }}
                          className={`text-left px-3 py-2 rounded-xl border text-xs transition-all flex items-center justify-between gap-2 cursor-pointer ${
                            isSelected
                              ? 'bg-white border-[#E46E2E] ring-2 ring-[#E46E2E]/15 text-[#E46E2E] font-semibold shadow-2xs'
                              : 'bg-white border-[#E5E2DA] text-[#333333] hover:border-[#E46E2E]/60'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium text-xs">
                              {v.variantName || v.sku || v.id}
                            </div>
                            <div className="text-[10px] font-mono text-neutral-500 mt-0.5">
                              {v.sku || 'SKU'}
                            </div>
                          </div>
                          {isSelected ? (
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

          {/* SKU ID & Category (Tự sinh SKU) */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="auction-sku-id" className="text-xs font-semibold text-[#333333]">
                  Mã SKU ID (UUID) *
                </label>
                {!isEditMode && (
                  <button
                    type="button"
                    onClick={handleRegenerateSku}
                    className="text-[11px] text-[#E46E2E] hover:text-[#c45618] hover:underline flex items-center gap-0.5 cursor-pointer font-medium"
                    title="Tạo lại mã SKU ngẫu nhiên mới"
                  >
                    <Icon name="refresh" className="size-3" />
                    Sinh mã khác
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auction-sku-id"
                  type="text"
                  required
                  disabled={isEditMode}
                  value={skuId}
                  onChange={(e) => setSkuId(e.target.value)}
                  placeholder="Mã SKU tự động..."
                  className="w-full text-xs font-mono px-3 py-2 pr-14 border border-[#E5E2DA] rounded-lg bg-orange-50/30 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition disabled:opacity-60"
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] uppercase font-bold text-amber-800 bg-amber-100/90 px-1.5 py-0.5 rounded border border-amber-200">
                  TỰ SINH
                </span>
              </div>
              {skuCode && (
                <p className="text-[10px] text-[#737373] mt-0.5">
                  Mã gợi nhớ: <span className="font-mono font-medium text-[#1A1A1A]">{skuCode}</span>
                </p>
              )}
            </div>
            <div>
              <label htmlFor="auction-category" className="text-xs font-semibold text-[#333333] block mb-1">
                Danh mục
              </label>
              <select
                id="auction-category"
                value={category}
                disabled={isEditMode}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition disabled:opacity-60"
              >
                {AUCTION_CATEGORIES.filter((c) => c !== 'All Categories').map((c) => (
                  <option key={c} value={c}>
                    {formatAuctionCategoryVi(c)}
                  </option>
                ))}
              </select>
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
                      depositRequired && 'Đặt cọc',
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

                {/* 3. Đặt cọc tham gia (Deposit) */}
                <div className="p-3 bg-[#FAF9F5] border border-[#EBE8DF] rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <label className="text-xs font-bold text-[#1A1A1A] flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={depositRequired}
                          onChange={(e) => {
                            setDepositRequired(e.target.checked)
                            if (e.target.checked && !depositAmount && startingPrice) {
                              setDepositAmount(Math.round(Number(startingPrice) * 0.1))
                            }
                          }}
                          className="size-4 text-[#E46E2E] rounded border-gray-300 focus:ring-[#E46E2E]"
                        />
                        Yêu cầu đặt cọc (Deposit)
                      </label>
                      <p className="text-[11px] text-[#737373] mt-0.5">
                        Người tham gia phải đặt cọc trước khi trả giá. Tiền cọc của người thắng không thanh toán trong 24h sẽ được chuyển cho người bán.
                      </p>
                    </div>
                  </div>
                  {depositRequired && (
                    <div>
                      <label htmlFor="auction-deposit-amount" className="text-[11px] font-semibold text-[#333333] block mb-1">
                        Số tiền đặt cọc cố định (VNĐ) *
                      </label>
                      <input
                        id="auction-deposit-amount"
                        type="number"
                        min="1000"
                        step="1000"
                        required={depositRequired}
                        value={depositAmount}
                        onChange={(e) => setDepositAmount(e.target.value)}
                        placeholder="VD: 5000000"
                        className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E]"
                      />
                      <p className="text-[10px] text-amber-700 mt-1">
                        Quy định: Tiền cọc là số tiền cố định &lt; 50% giá khởi điểm (tối đa{' '}
                        {(Number(startingPrice || 0) * 0.5).toLocaleString('vi-VN')} đ).
                      </p>
                    </div>
                  )}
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
              <input
                id="auction-start-time"
                type="datetime-local"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition"
              />
            </div>
            <div>
              <label htmlFor="auction-end-time" className="text-xs font-semibold text-[#333333] block mb-1">
                Thời gian kết thúc *
              </label>
              <input
                id="auction-end-time"
                type="datetime-local"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition"
              />
            </div>
          </div>

          {/* Visibility & Allowed Bidders */}
          <div className="space-y-2.5 p-3 bg-[#FAF9F5] border border-[#EBE8DF] rounded-xl">
            <div className="flex items-center justify-between gap-3">
              <div>
                <label htmlFor="auction-visibility" className="text-xs font-bold text-[#1A1A1A] block">
                  Phạm vi hiển thị (Visibility)
                </label>
                <span className="text-[11px] text-[#737373]">
                  Chọn công khai toàn sàn hoặc giới hạn danh sách khách mời riêng
                </span>
              </div>
              <select
                id="auction-visibility"
                value={visibilityType}
                onChange={(e) => setVisibilityType(e.target.value)}
                className="text-xs px-3 py-1.5 border border-[#DDD8CE] rounded-lg bg-white font-semibold focus:outline-none focus:ring-1 focus:ring-[#E46E2E]"
              >
                <option value="PUBLIC">PUBLIC (Công khai)</option>
                <option value="RESTRICTED">RESTRICTED (Riêng tư)</option>
              </select>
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
