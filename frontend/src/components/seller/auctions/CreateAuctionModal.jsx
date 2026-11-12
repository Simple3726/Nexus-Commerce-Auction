import { useState, useEffect } from 'react'
import Icon from '../../common/Icon'
import {
  AUCTION_CATEGORIES,
  formatAuctionCategoryVi,
  createSellerAuction,
  updateSellerAuction,
} from '../../../api/seller/auctions'
import { getSellerProducts, getProductVariants } from '../../../api/seller/products'

function toLocalDateTimeInput(isoOrDate) {
  const d = isoOrDate ? new Date(isoOrDate) : new Date()
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`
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
  const [skuId, setSkuId] = useState(() => editingAuction?.skuId || '')
  const [title, setTitle] = useState(() => editingAuction?.title || '')
  const [category, setCategory] = useState(() => editingAuction?.category || 'Watches')
  const [image, setImage] = useState(
    () =>
      editingAuction?.image ||
      'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=400&q=80'
  )
  const [startingPrice, setStartingPrice] = useState(
    () => editingAuction?.startingPrice ?? 50000000
  )
  const [reservePrice, setReservePrice] = useState(
    () => editingAuction?.reservePrice ?? 70000000
  )
  const [bidIncrement, setBidIncrement] = useState(
    () => editingAuction?.bidIncrement ?? 2000000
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

  const handleSelectProduct = async (productId) => {
    setSelectedProductId(productId)
    setVariants([])
    if (!productId) {
      setSkuId('')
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
      }
      const basePrice = Number(product.displayPrice ?? product.price) || 50000000
      setStartingPrice(basePrice)
      setReservePrice(Math.round(basePrice * 1.2))
      setBidIncrement(Math.max(500000, Math.round(basePrice * 0.05)))

      const directSkuId = product.skuId || product.sku_id
      if (Array.isArray(product.variants) && product.variants.length > 0) {
        setVariants(product.variants)
        setSkuId(product.variants[0].id || directSkuId || '')
      } else {
        if (directSkuId) setSkuId(directSkuId)
        try {
          const loadedVariants = await getProductVariants(product.id)
          if (Array.isArray(loadedVariants) && loadedVariants.length > 0) {
            setVariants(loadedVariants)
            setSkuId(loadedVariants[0].id || directSkuId || '')
          }
        } catch {
          // Cho phép người dùng tự nhập skuId nếu biến thể chưa tải được
        }
      }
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
    if (!isEditMode && !String(skuId || '').trim()) {
      setSubmitError('Vui lòng chọn sản phẩm / biến thể hoặc nhập mã SKU (skuId).')
      return
    }

    const allowedBidderIds = visibilityType === 'RESTRICTED' ? parseAllowedBidderIds() : []
    if (visibilityType === 'RESTRICTED' && allowedBidderIds.length === 0) {
      setSubmitError('Phiên đấu giá riêng tư (RESTRICTED) cần ít nhất một mã người tham gia.')
      return
    }

    const payload = {
      productId: selectedProductId || editingAuction?.productId || skuId.trim(),
      skuId: skuId.trim() || editingAuction?.skuId,
      productName: title.trim(),
      imageUrl: image.trim(),
      category,
      startingPrice: Number(startingPrice),
      bidIncrement: Number(bidIncrement),
      reservePrice: reservePrice !== '' ? Number(reservePrice) : null,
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
      setSubmitError(err?.message || 'Không thể lưu phiên đấu giá. Vui lòng kiểm tra lại thông tin.')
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
            <div className="p-3 bg-amber-50/60 border border-amber-200/80 rounded-xl space-y-2">
              <label
                htmlFor="auction-product-select"
                className="text-xs font-bold text-amber-900 flex items-center gap-1.5"
              >
                <Icon name="inventory_2" className="size-4 text-[#E46E2E]" />
                Chọn sản phẩm có sẵn từ kho
              </label>
              <select
                id="auction-product-select"
                value={selectedProductId}
                onChange={(e) => handleSelectProduct(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition"
              >
                <option value="">-- Chọn từ kho của bạn --</option>
                {inventoryProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title || p.name} ({p.sku || 'Chưa có SKU'}) -{' '}
                    {Number(p.displayPrice ?? p.price ?? 0).toLocaleString('vi-VN')} đ
                  </option>
                ))}
              </select>

              {variants.length > 0 && (
                <div>
                  <label
                    htmlFor="auction-variant-select"
                    className="text-[11px] font-semibold text-amber-900 block mb-1"
                  >
                    Chọn biến thể SKU:
                  </label>
                  <select
                    id="auction-variant-select"
                    value={skuId}
                    onChange={(e) => setSkuId(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition"
                  >
                    {variants.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.variantName || v.sku || v.id} ({v.sku || 'SKU'})
                      </option>
                    ))}
                  </select>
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

          {/* SKU ID & Category */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="auction-sku-id" className="text-xs font-semibold text-[#333333] block mb-1">
                Mã SKU ID (UUID) *
              </label>
              <input
                id="auction-sku-id"
                type="text"
                required
                disabled={isEditMode}
                value={skuId}
                onChange={(e) => setSkuId(e.target.value)}
                placeholder="VD: 30000001-..."
                className="w-full text-xs font-mono px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition disabled:opacity-60"
              />
            </div>
            <div>
              <label htmlFor="auction-category" className="text-xs font-semibold text-[#333333] block mb-1">
                Danh mục
              </label>
              <select
                id="auction-category"
                value={category}
                disabled={isEditMode}
                onChange={(e) => setCategory(e.target.value)}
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

          {/* Starting Price & Reserve Price & Bid Increment */}
          <div className="grid grid-cols-3 gap-3">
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
              <label htmlFor="auction-reserve-price" className="text-xs font-semibold text-[#333333] block mb-1">
                Giá sàn (VNĐ)
              </label>
              <input
                id="auction-reserve-price"
                type="number"
                min={startingPrice}
                step="1000"
                value={reservePrice}
                onChange={(e) => setReservePrice(e.target.value)}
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

          {/* Image URL preview */}
          {!isEditMode && (
            <div>
              <label htmlFor="auction-image-url" className="text-xs font-semibold text-[#333333] block mb-1">
                Đường dẫn ảnh sản phẩm đấu giá
              </label>
              <input
                id="auction-image-url"
                type="url"
                value={image}
                onChange={(e) => setImage(e.target.value)}
                className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] transition"
              />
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
