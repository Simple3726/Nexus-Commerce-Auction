import { useState, useRef, useEffect, useMemo } from 'react'
import Icon from '../../common/Icon'
import {
  CURRENCY_SYMBOLS,
  formatPriceInput,
  parsePriceTyping,
} from '../../../utils/currency'
import { getCategoryVariantAttributes } from '../../../api/seller/products'

const VARIANT_STATUS_OPTIONS = ['ACTIVE', 'INACTIVE', 'DRAFT']

const EMPTY_VARIANT = {
  sku: '',
  variant_name: '',
  price: '',
  stock: '',
  initialStock: '',
  status: 'ACTIVE',
  image_url: '',
  images: [],
  attributes: [],
}

function VariantRow({
  variant,
  index,
  currency = 'USD',
  productImages = [],
  variantAttributes = [],
  duplicateSku = false,
  duplicateCombo = false,
  onChange,
  onRemove,
  canRemove,
}) {
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false)
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false)
  const statusRef = useRef(null)
  const mediaPickerRef = useRef(null)
  const fileInputRef = useRef(null)
  const currencySymbol = CURRENCY_SYMBOLS[currency] || '$'

  const variantImages = Array.isArray(variant.images)
    ? variant.images
    : variant.image_url
    ? [variant.image_url]
    : []

  const [priceStr, setPriceStr] = useState(
    variant.price !== undefined && variant.price !== ''
      ? formatPriceInput(variant.price, currency)
      : ''
  )

  useEffect(() => {
    function handleClickOutside(event) {
      if (statusRef.current && !statusRef.current.contains(event.target)) {
        setStatusDropdownOpen(false)
      }
      if (mediaPickerRef.current && !mediaPickerRef.current.contains(event.target)) {
        setMediaPickerOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Adjust state during render when currency or variant.price changes
  const [prevVariantPrice, setPrevVariantPrice] = useState(variant.price)
  const [prevCurrency, setPrevCurrency] = useState(currency)

  if (currency !== prevCurrency) {
    setPrevCurrency(currency)
    setPriceStr(formatPriceInput(variant.price, currency))
  } else if (variant.price !== prevVariantPrice) {
    setPrevVariantPrice(variant.price)
    const parsed = parsePriceTyping(priceStr, currency).numericValue
    if (parsed !== variant.price) {
      setPriceStr(formatPriceInput(variant.price, currency))
    }
  }

  const handlePriceChange = (val) => {
    const { displayStr, numericValue } = parsePriceTyping(val, currency)
    setPriceStr(displayStr)
    onChange(index, 'price', numericValue)
  }

  const handlePriceBlur = (val) => {
    if (val !== '') {
      const { numericValue } = parsePriceTyping(val, currency)
      if (numericValue !== '') {
        const formatted = formatPriceInput(numericValue, currency)
        setPriceStr(formatted)
        onChange(index, 'price', numericValue)
      }
    }
  }

  const handleKeyDown = (e) => {
    if (currency === 'VND' && e.key === 'Backspace') {
      const { selectionStart, selectionEnd, value } = e.target
      if (selectionStart === selectionEnd && selectionStart > 0 && value[selectionStart - 1] === '.') {
        e.preventDefault()
        const nextVal = value.slice(0, selectionStart - 2) + value.slice(selectionStart - 1)
        const { displayStr, numericValue } = parsePriceTyping(nextVal, 'VND')
        setPriceStr(displayStr)
        onChange(index, 'price', numericValue)
        const newPos = Math.max(0, selectionStart - 2)
        setTimeout(() => {
          if (e.target) {
            e.target.setSelectionRange(newPos, newPos)
          }
        }, 0)
      }
    }
  }

  const handleAttrChange = (attrObj, val) => {
    const currentAttrs = Array.isArray(variant.attributes) ? [...variant.attributes] : []
    const existingIndex = currentAttrs.findIndex(
      (a) => a.attribute_id === attrObj.id || a.code === attrObj.code || a.name === attrObj.name
    )
    if (existingIndex >= 0) {
      currentAttrs[existingIndex] = {
        ...currentAttrs[existingIndex],
        attribute_id: attrObj.id,
        code: attrObj.code,
        name: attrObj.name,
        value: val,
      }
    } else {
      currentAttrs.push({
        attribute_id: attrObj.id,
        code: attrObj.code,
        name: attrObj.name,
        value: val,
      })
    }
    onChange(index, 'attributes', currentAttrs)
  }

  // Atomic state update for variant images to avoid stale closure issues
  const updateImages = (nextImages) => {
    onChange(index, {
      images: nextImages,
      image_url: nextImages[0] || '',
    })
  }

  // Multi-image upload from local device
  const handleImageFiles = (e) => {
    const files = Array.from(e.target.files || [])
    if (files.length > 0) {
      const newUrls = files.map((file) => URL.createObjectURL(file))
      const nextImages = [...variantImages, ...newUrls]
      updateImages(nextImages)
    }
    e.target.value = ''
  }

  // Remove an image from this variant
  const removeVariantImage = (e, imgIdx) => {
    if (e) e.stopPropagation()
    const nextImages = variantImages.filter((_, i) => i !== imgIdx)
    updateImages(nextImages)
  }

  // Set an image as cover (moves it to index 0)
  const setCoverImage = (e, imgIdx) => {
    if (e) e.stopPropagation()
    if (imgIdx === 0) return
    const selected = variantImages[imgIdx]
    const rest = variantImages.filter((_, i) => i !== imgIdx)
    const nextImages = [selected, ...rest]
    updateImages(nextImages)
  }

  // Toggle selection of product media images
  const toggleMediaImage = (imgUrl) => {
    let nextImages
    if (variantImages.includes(imgUrl)) {
      nextImages = variantImages.filter((u) => u !== imgUrl)
    } else {
      nextImages = [...variantImages, imgUrl]
    }
    updateImages(nextImages)
  }

  // Fallback attributes if category has none configured
  const effectiveAttributes = variantAttributes.length > 0
    ? variantAttributes
    : [
        {
          id: 'attr-default-option',
          code: 'option',
          name: 'Tùy chọn / Màu sắc',
          scope: 'VARIANT',
          allowed_values: ['Đen (Black)', 'Bạc (Silver)', 'Trắng (White)', 'Xanh (Blue)'],
        },
      ]

  return (
    <div
      className={`border rounded-xl p-4 transition-all ${
        duplicateSku || duplicateCombo
          ? 'bg-red-50/20 border-red-300 ring-1 ring-red-300'
          : 'bg-[#FAF9F5] border-[#E5E2DA]'
      }`}
    >
      {/* Top Bar: Title & Status */}
      <div className="flex items-center justify-between mb-3.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-[#222222]">Phân loại {index + 1}</span>
          {(variant.variant_name || variant.variantName) && (
            <span className="text-[11px] text-[#737373] font-medium truncate max-w-[200px]">
              — {variant.variant_name || variant.variantName}
            </span>
          )}
          {duplicateSku && (
            <span className="text-[10px] font-bold text-red-600 bg-red-100 px-2 py-0.5 rounded">
              Trùng SKU
            </span>
          )}
          {duplicateCombo && (
            <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded">
              Trùng tổ hợp thuộc tính
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Status custom dropdown */}
          <div className="relative" ref={statusRef}>
            <button
              type="button"
              onClick={() => setStatusDropdownOpen((prev) => !prev)}
              className={`flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-md border transition-all cursor-pointer ${
                statusDropdownOpen
                  ? 'border-[#E46E2E] ring-1 ring-[#E46E2E] bg-white text-[#E46E2E]'
                  : variant.status === 'ACTIVE'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : variant.status === 'DRAFT'
                  ? 'border-amber-200 bg-amber-50 text-amber-700'
                  : 'border-[#E5E2DA] bg-white text-[#434343] hover:border-[#E46E2E]/60'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  variant.status === 'ACTIVE'
                    ? 'bg-emerald-500'
                    : variant.status === 'DRAFT'
                    ? 'bg-amber-500'
                    : 'bg-stone-400'
                }`}
              />
              <span>{variant.status}</span>
              <Icon
                name="expand_more"
                className={`size-3 transition-transform duration-200 shrink-0 ${
                  statusDropdownOpen ? 'rotate-180 text-[#E46E2E]' : 'text-[#737373]'
                }`}
              />
            </button>

            {statusDropdownOpen && (
              <div className="absolute right-0 top-full mt-1 w-28 bg-white border border-[#E5E2DA] rounded-lg shadow-lg z-30 py-1 overflow-hidden animate-in fade-in duration-150">
                {VARIANT_STATUS_OPTIONS.map((s) => {
                  const isSelected = variant.status === s
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        onChange(index, 'status', s)
                        setStatusDropdownOpen(false)
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] font-medium text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-orange-50 text-[#E46E2E]'
                          : 'text-[#222222] hover:bg-[#FAF9F5] hover:text-[#E46E2E]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            s === 'ACTIVE'
                              ? 'bg-emerald-500'
                              : s === 'DRAFT'
                              ? 'bg-amber-500'
                              : 'bg-stone-400'
                          }`}
                        />
                        <span>{s}</span>
                      </div>
                      {isSelected && (
                        <Icon name="check" className="size-3 text-[#E46E2E] font-bold" />
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {canRemove && (
            <button
              type="button"
              onClick={() => onRemove(index)}
              className="p-1 text-[#434343] hover:text-red-500 transition-colors cursor-pointer"
              title="Xóa biến thể này"
            >
              <Icon name="close" className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Form Inputs Grid (4 columns on lg) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-3.5">
        {/* SKU */}
        <div>
          <label className="block text-[11px] font-semibold text-[#222222] mb-1">
            SKU <span className="text-red-500">*</span>
          </label>
          <input
            className={`w-full text-xs text-[#222222] bg-white border rounded px-2.5 py-1.5 outline-none font-mono uppercase placeholder:text-[#9ca3af] transition-colors ${
              duplicateSku
                ? 'border-red-500 ring-1 ring-red-500 bg-red-50/20'
                : !variant.sku?.trim()
                ? 'border-amber-400 focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]'
                : 'border-[#E5E2DA] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]'
            }`}
            type="text"
            placeholder="VD: NX-WHXM5-BLK"
            value={variant.sku || ''}
            onChange={(e) => onChange(index, 'sku', e.target.value)}
          />
          {duplicateSku ? (
            <span className="block text-[10px] text-red-600 font-semibold mt-0.5">
              ⚠️ Trùng SKU với biến thể khác!
            </span>
          ) : !variant.sku?.trim() ? (
            <span className="block text-[10px] text-amber-600 mt-0.5">
              SKU không được để trống
            </span>
          ) : (
            <span className="block text-[10px] text-[#434343] mt-0.5">
              Mã phân loại duy nhất
            </span>
          )}
        </div>

        {/* Variant Name */}
        <div>
          <label className="block text-[11px] font-semibold text-[#222222] mb-1">
            Tên biến thể <span className="text-red-500">*</span>
          </label>
          <input
            className={`w-full text-xs text-[#222222] bg-white border rounded px-2.5 py-1.5 outline-none placeholder:text-[#9ca3af] transition-colors ${
              !(variant.variant_name || variant.variantName)?.trim()
                ? 'border-amber-400 focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]'
                : 'border-[#E5E2DA] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]'
            }`}
            type="text"
            placeholder="VD: Màu Đen, Bản 128GB..."
            value={variant.variant_name || variant.variantName || ''}
            onChange={(e) => {
              onChange(index, {
                variant_name: e.target.value,
                variantName: e.target.value,
              })
            }}
          />
          {!(variant.variant_name || variant.variantName)?.trim() ? (
            <span className="block text-[10px] text-amber-600 mt-0.5">
              Tên biến thể không được để trống
            </span>
          ) : (
            <span className="block text-[10px] text-[#434343] mt-0.5">
              Tên hiển thị cho người mua
            </span>
          )}
        </div>

        {/* Price */}
        <div>
          <label className="block text-[11px] font-semibold text-[#222222] mb-1">
            Giá ({currencySymbol} {currency}) <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <span className="absolute left-2.5 top-1.5 text-xs text-[#434343] font-medium">
              {currencySymbol}
            </span>
            <input
              className={`w-full text-xs font-semibold text-[#222222] bg-white border rounded pl-6 pr-2.5 py-1.5 outline-none transition-colors ${
                variant.price === '' || variant.price === null || isNaN(Number(variant.price))
                  ? 'border-amber-400 focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]'
                  : 'border-[#E5E2DA] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]'
              }`}
              type="text"
              placeholder="0"
              value={priceStr}
              onKeyDown={handleKeyDown}
              onChange={(e) => handlePriceChange(e.target.value)}
              onBlur={(e) => handlePriceBlur(e.target.value)}
            />
          </div>
          {variant.price === '' || variant.price === null || isNaN(Number(variant.price)) ? (
            <span className="block text-[10px] text-amber-600 mt-0.5">
              Giá không được để trống
            </span>
          ) : (
            <span className="block text-[10px] text-[#434343] mt-0.5">
              Giá bán áp dụng riêng
            </span>
          )}
        </div>

        {/* Initial Stock (Số lượng ban đầu) */}
        <div>
          <label className="block text-[11px] font-semibold text-[#222222] mb-1">
            Số lượng ban đầu (Initial Stock) <span className="text-red-500">*</span>
          </label>
          <input
            className="w-full text-xs font-semibold text-[#222222] bg-white border border-[#E5E2DA] rounded px-2.5 py-1.5 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] placeholder:text-[#9ca3af]"
            type="number"
            min="0"
            placeholder="0"
            value={variant.stock ?? variant.initialStock ?? ''}
            onChange={(e) => {
              const val = e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0)
              onChange(index, { stock: val, initialStock: val })
            }}
          />
          <span className="block text-[10px] text-[#434343] mt-0.5">
            Tồn kho khởi tạo nhập kho
          </span>
        </div>
      </div>

      {/* Dynamic Variant Attributes Section */}
      <div className="mb-3.5 pt-3 border-t border-[#E5E2DA]/80">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold text-[#222222] flex items-center gap-1.5">
            <Icon name="tune" className="size-3.5 text-[#E46E2E]" />
            Thuộc tính biến thể (Variant Attributes)
          </span>
          {duplicateCombo && (
            <span className="text-[10px] font-semibold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
              ⚠️ Trùng tổ hợp thuộc tính
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {effectiveAttributes.map((attr) => {
            const current = (variant.attributes || []).find(
              (a) => a.attribute_id === attr.id || a.code === attr.code || a.name === attr.name
            )
            const currentVal = current?.value || ''

            return (
              <div key={attr.id || attr.code}>
                <label className="block text-[11px] font-semibold text-[#444444] mb-1">
                  {attr.name} {attr.is_required && <span className="text-red-500">*</span>}
                </label>
                <input
                  type="text"
                  className={`w-full text-xs text-[#222222] bg-white border rounded px-2.5 py-1.5 outline-none placeholder:text-[#9ca3af] transition-colors ${
                    duplicateCombo
                      ? 'border-amber-400 bg-amber-50/20 focus:border-[#E46E2E]'
                      : 'border-[#E5E2DA] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]'
                  }`}
                  placeholder={`Nhập ${attr.name}...`}
                  value={currentVal}
                  onChange={(e) => handleAttrChange(attr, e.target.value)}
                />
              </div>
            )
          })}
        </div>
      </div>

      {/* Variant Images Section: Multi-Image gallery */}
      <div className="pt-3 border-t border-[#E5E2DA]">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#222222]">Variant Images</span>
            <span className="text-[10px] text-[#737373]">
              ({variantImages.length} photo{variantImages.length !== 1 ? 's' : ''})
            </span>
          </div>

          {/* Quick Option to select from product images */}
          {productImages.length > 0 && (
            <div className="relative" ref={mediaPickerRef}>
              <button
                type="button"
                onClick={() => setMediaPickerOpen((prev) => !prev)}
                className="text-[11px] text-[#E46E2E] hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <Icon name="photo_library" className="size-3.5" />
                <span>{mediaPickerOpen ? 'Close media picker' : 'Pick from media'}</span>
              </button>

              {/* Popover of product images */}
              {mediaPickerOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-72 bg-white border border-[#E5E2DA] rounded-lg shadow-xl z-30 p-3 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E5E2DA]">
                    <span className="text-xs font-semibold text-[#222222]">
                      Select from Product Media
                    </span>
                    <button
                      type="button"
                      onClick={() => setMediaPickerOpen(false)}
                      className="text-[#737373] hover:text-[#222222] p-0.5 cursor-pointer"
                    >
                      <Icon name="close" className="size-3.5" />
                    </button>
                  </div>
                  <p className="text-[10px] text-[#737373] mb-2">
                    Click to add or remove images for this variant:
                  </p>
                  <div className="grid grid-cols-4 gap-1.5 max-h-44 overflow-y-auto">
                    {productImages.map((img, imgIdx) => {
                      const isIncluded = variantImages.includes(img.image_url)
                      return (
                        <button
                          key={imgIdx}
                          type="button"
                          onClick={() => toggleMediaImage(img.image_url)}
                          className={`relative aspect-square rounded-md overflow-hidden border transition-all cursor-pointer group hover:border-[#E46E2E] ${
                            isIncluded
                              ? 'border-[#E46E2E] ring-2 ring-[#E46E2E]/40'
                              : 'border-[#E5E2DA]'
                          }`}
                          title={isIncluded ? 'Click to remove' : 'Click to add'}
                        >
                          <img
                            src={img.image_url}
                            alt=""
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          />
                          {isIncluded && (
                            <div className="absolute inset-0 bg-[#E46E2E]/30 flex items-center justify-center">
                              <span className="bg-[#E46E2E] text-white rounded-full p-0.5 shadow-xs">
                                <Icon name="check" className="size-3 font-bold" />
                              </span>
                            </div>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Hidden Multi-file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handleImageFiles}
        />

        {/* Gallery Thumbnails List + Add Button */}
        <div className="flex flex-wrap items-center gap-3">
          {variantImages.map((imgUrl, imgIdx) => (
            <div
              key={imgIdx}
              className="relative group w-18 h-18 rounded-lg overflow-hidden border border-[#E5E2DA] bg-white shadow-xs shrink-0"
            >
              <img
                src={imgUrl}
                alt={`Variant photo ${imgIdx + 1}`}
                className="w-full h-full object-cover"
              />

              {/* Cover badge on primary image */}
              {imgIdx === 0 && (
                <span className="absolute top-1 left-1 bg-[#222222]/85 text-white text-[8px] font-semibold px-1 py-0.5 rounded leading-none shadow-xs pointer-events-none z-10">
                  Cover
                </span>
              )}

              {/* Delete button (X) */}
              <button
                type="button"
                onClick={(e) => removeVariantImage(e, imgIdx)}
                className="absolute top-1 right-1 size-5 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center transition-all hover:scale-110 cursor-pointer shadow-xs z-20"
                title="Delete this image"
              >
                <Icon name="close" className="size-3 font-bold" />
              </button>

              {/* Set as Cover button for secondary images */}
              {imgIdx > 0 && (
                <button
                  type="button"
                  onClick={(e) => setCoverImage(e, imgIdx)}
                  className="absolute bottom-1 right-1 size-5 rounded-full bg-black/70 hover:bg-[#E46E2E] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all hover:scale-110 cursor-pointer shadow-xs z-20"
                  title="Set as cover image"
                >
                  <Icon name="star" className="size-3 text-amber-300" />
                </button>
              )}
            </div>
          ))}

          {/* Add Photos Button */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-18 h-18 rounded-lg border-2 border-dashed border-[#E5E2DA] hover:border-[#E46E2E] bg-white hover:bg-orange-50/20 flex flex-col items-center justify-center gap-1 text-[#737373] hover:text-[#E46E2E] transition-all cursor-pointer group shrink-0"
            title="Upload one or multiple photos for this variant"
          >
            <Icon
              name="add_photo_alternate"
              className="size-5 group-hover:scale-110 transition-transform text-[#888888] group-hover:text-[#E46E2E]"
            />
            <span className="text-[10px] font-semibold leading-none">
              {variantImages.length === 0 ? 'Add Image' : '+ Add'}
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}

function InventoryCard({ formData, onChange, categoryAttributes }) {
  const variants = useMemo(() => formData.variants || [], [formData.variants])
  const currency = formData?.currency || 'USD'
  const productImages = formData?.images || []
  const categoryId = formData.category_id || formData.categoryId

  // Dynamic Category Variant Attributes
  const [variantAttrs, setVariantAttrs] = useState([])

  useEffect(() => {
    let cancelled = false
    const loadAttrs = async () => {
      if (Array.isArray(categoryAttributes) && categoryAttributes.length > 0) {
        setVariantAttrs(categoryAttributes.filter((a) => (a.scope || 'VARIANT').toUpperCase() === 'VARIANT'))
        return
      }
      const attrs = await getCategoryVariantAttributes(categoryId)
      if (!cancelled && Array.isArray(attrs)) {
        setVariantAttrs(attrs)
      }
    }
    loadAttrs()
    return () => {
      cancelled = true
    }
  }, [categoryId, categoryAttributes])

  // Client-side Validation Checks
  const validation = useMemo(() => {
    // 1. Duplicate SKU check
    const skuMap = {}
    variants.forEach((v) => {
      const s = (v.sku || '').trim().toUpperCase()
      if (s) {
        skuMap[s] = (skuMap[s] || 0) + 1
      }
    })
    const duplicateSkus = new Set(Object.keys(skuMap).filter((s) => skuMap[s] > 1))

    // 2. Duplicate Attribute Combinations check
    const comboMap = {}
    variants.forEach((v) => {
      const attrs = Array.isArray(v.attributes) ? v.attributes : []
      const comboKey = attrs
        .filter((a) => a.value)
        .map((a) => `${a.name || a.code || a.attribute_id}:${a.value}`)
        .sort()
        .join(' | ')
      if (comboKey) {
        comboMap[comboKey] = (comboMap[comboKey] || 0) + 1
      }
    })
    const duplicateCombos = new Set(Object.keys(comboMap).filter((c) => comboMap[c] > 1))

    // 3. Missing required fields
    const missingFields = variants.some(
      (v) =>
        !v.sku?.trim() ||
        !(v.variant_name || v.variantName)?.trim() ||
        v.price === '' ||
        v.price === null ||
        isNaN(Number(v.price))
    )

    return {
      duplicateSkus,
      duplicateCombos,
      hasDuplicateSku: duplicateSkus.size > 0,
      hasDuplicateCombo: duplicateCombos.size > 0,
      missingFields,
    }
  }, [variants])

  // Atomic update handler that supports both single field and batch updates
  const handleVariantChange = (index, fieldOrUpdates, value) => {
    const currentVariants = formData.variants || []
    const updated = currentVariants.map((v, i) => {
      if (i !== index) return v
      if (typeof fieldOrUpdates === 'object' && fieldOrUpdates !== null) {
        return { ...v, ...fieldOrUpdates }
      }
      return { ...v, [fieldOrUpdates]: value }
    })
    onChange('variants', updated)
  }

  const addVariant = () => {
    onChange('variants', [
      ...variants,
      {
        ...EMPTY_VARIANT,
        sku: '',
        variant_name: '',
        price: '',
        stock: '',
        initialStock: '',
      },
    ])
  }

  const removeVariant = (index) => {
    onChange('variants', variants.filter((_, i) => i !== index))
  }

  return (
    <div className="bg-white rounded-lg border border-[#E5E2DA] p-6 shadow-xs">
      {/* Card Header */}
      <div className="border-b border-[#E5E2DA] pb-4 mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#222222]">Variants</h2>
          <p className="text-xs text-[#434343] mt-0.5">
            Phân loại & Biến thể: Cấu hình mã SKU, giá bán riêng, thuộc tính danh mục và số lượng ban đầu
          </p>
        </div>
        <span className="text-xs font-semibold px-2 py-1 rounded bg-[#FAF9F5] border border-[#E5E2DA] text-[#434343]">
          {variants.length} Phân loại
        </span>
      </div>

      {/* Validation Warning Banners */}
      {validation.hasDuplicateSku && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-xs text-red-800 animate-in fade-in">
          <Icon name="error" className="size-4 text-red-600 shrink-0 mt-0.5" />
          <div>
            <strong className="font-bold">Lỗi trùng lặp SKU:</strong> Có ít nhất 2 biến thể đang
            dùng chung mã SKU ({Array.from(validation.duplicateSkus).join(', ')}). Mỗi biến thể phải
            có SKU duy nhất để quản lý tồn kho chính xác.
          </div>
        </div>
      )}

      {validation.hasDuplicateCombo && (
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2.5 text-xs text-amber-800 animate-in fade-in">
          <Icon name="warning" className="size-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong className="font-bold">Cảnh báo trùng bộ thuộc tính:</strong> Phát hiện các dòng
            biến thể chọn cùng một tổ hợp thuộc tính. Vui lòng chọn các giá trị khác nhau (ví dụ: đổi
            Màu sắc hoặc Kích cỡ) cho từng biến thể.
          </div>
        </div>
      )}

      {/* Variants List */}
      <div className="flex flex-col gap-3">
        {variants.map((variant, i) => {
          const s = (variant.sku || '').trim().toUpperCase()
          const isDupSku = Boolean(s && validation.duplicateSkus.has(s))

          const attrs = Array.isArray(variant.attributes) ? variant.attributes : []
          const comboKey = attrs
            .filter((a) => a.value)
            .map((a) => `${a.name || a.code || a.attribute_id}:${a.value}`)
            .sort()
            .join(' | ')
          const isDupCombo = Boolean(comboKey && validation.duplicateCombos.has(comboKey))

          return (
            <VariantRow
              key={i}
              variant={variant}
              index={i}
              currency={currency}
              productImages={productImages}
              variantAttributes={variantAttrs}
              duplicateSku={isDupSku}
              duplicateCombo={isDupCombo}
              onChange={handleVariantChange}
              onRemove={removeVariant}
              canRemove={variants.length > 1}
            />
          )
        })}
      </div>

      {/* Add Variant Button */}
      <button
        type="button"
        onClick={addVariant}
        className="mt-4 w-full py-2.5 bg-[#FAF9F5] hover:bg-[#E5E2DA] text-[#434343] hover:text-[#222222] rounded-lg border border-dashed border-[#E5E2DA] hover:border-[#E46E2E] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
      >
        <Icon name="add" className="size-4" />
        + Thêm biến thể mới (Add Another Variant)
      </button>
    </div>
  )
}

export default InventoryCard
