import { useState, useRef, useEffect } from 'react'
import Icon from '../../common/Icon'
import {
  CURRENCY_SYMBOLS,
  formatPriceInput,
  parsePriceTyping,
} from '../../../utils/currency'

const VARIANT_STATUS_OPTIONS = ['ACTIVE', 'INACTIVE', 'DRAFT']

/**
 * Auto-generate clean, unique SKU string for variants.
 * Format: NX-<PROD_PREFIX>-<VAR_PREFIX>-<RANDOM_CODE>
 */
export function generateSku(productTitle = '', variantName = '', index = 0) {
  const clean = (str) =>
    (str || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
  const titlePart = clean(productTitle).slice(0, 6) || 'PROD'
  const varPart = clean(variantName).slice(0, 4) || `V${index + 1}`
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase()
  return `NX-${titlePart}-${varPart}-${rand}`
}

const EMPTY_VARIANT = {
  sku: '',
  variant_name: '',
  price: '',
  quantity: 1,
  stock: 1,
  color: '',
  size: '',
  status: 'ACTIVE',
  image_url: '',
  images: [],
  attributes: [{ attribute_id: 'a3333333-4444-5555-6666-777777777777', value: '' }],
}

function VariantRow({
  variant,
  index,
  currency = 'USD',
  productTitle = '',
  productImages = [],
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

  const handleAttrChange = (attrIdx, value) => {
    const updatedAttrs = variant.attributes.map((a, i) =>
      i === attrIdx ? { ...a, value } : a
    )
    onChange(index, 'attributes', updatedAttrs)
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

  const currentColor = variant.color !== undefined ? variant.color : (variant.attributes?.[0]?.value || '')
  const currentSize = variant.size !== undefined ? variant.size : ''
  const currentQuantity = variant.quantity !== undefined ? variant.quantity : (variant.stock !== undefined ? variant.stock : '')

  return (
    <div className="bg-[#FAF9F5]/80 border border-[#E5E2DA] rounded-xl p-4 transition-all">
      {/* Top Bar: Title & Status */}
      <div className="flex items-center justify-between mb-3.5">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          <span className="text-xs font-bold text-[#222222]">Variant {index + 1}</span>
          {variant.variant_name && (
            <span className="text-[11px] text-[#737373] font-medium truncate max-w-[150px]">
              — {variant.variant_name}
            </span>
          )}
          {/* Quick info badges */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {currentQuantity !== '' && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 bg-stone-100 text-[#555555] rounded border border-stone-200">
                Qty: {currentQuantity}
              </span>
            )}
            {currentColor && currentColor.toLowerCase() !== 'none' && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 bg-orange-50 text-[#E46E2E] rounded border border-orange-200 flex items-center gap-1">
                <span className="size-1.5 rounded-full bg-[#E46E2E]" />
                {currentColor}
              </span>
            )}
            {currentSize && currentSize.toLowerCase() !== 'none' && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded border border-blue-200">
                Size: {currentSize}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Status custom smooth dropdown */}
          <div className="relative" ref={statusRef}>
            <button
              type="button"
              onClick={() => setStatusDropdownOpen((prev) => !prev)}
              className={`flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-all cursor-pointer shadow-2xs ${
                statusDropdownOpen
                  ? 'border-[#E46E2E] ring-1 ring-[#E46E2E] bg-white text-[#E46E2E]'
                  : variant.status === 'ACTIVE'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : variant.status === 'DRAFT'
                  ? 'border-amber-200 bg-amber-50 text-amber-700'
                  : 'border-[#DDD8CE] bg-white text-[#434343] hover:border-[#E46E2E]/60'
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
              <div className="absolute right-0 top-full mt-1.5 w-32 bg-white border border-[#E5E2DA] rounded-xl shadow-lg z-30 py-1 overflow-hidden animate-in fade-in duration-150">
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
                      className={`w-full flex items-center justify-between px-3 py-1.5 text-[11px] font-medium text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-orange-50 text-[#E46E2E] font-semibold'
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
              className="p-1 text-[#737373] hover:text-red-500 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
              title="Remove variant"
            >
              <Icon name="close" className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Form Inputs Grid (3 cols on lg, 2 cols on sm) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-3.5">
        {/* SKU */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-[11px] font-semibold text-[#222222]">
              SKU <span className="text-red-500">*</span>
            </label>
            <span className="text-[10px] font-medium text-emerald-600 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
              Auto-generated
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              className="flex-1 text-xs text-[#222222] bg-white border border-[#DDD8CE] rounded-lg px-2.5 py-1.5 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] font-mono uppercase placeholder:text-[#9ca3af] shadow-2xs transition-all"
              type="text"
              placeholder="e.g., NX-WHXM5-BLK"
              value={variant.sku}
              onChange={(e) => onChange(index, 'sku', e.target.value)}
            />
            <button
              type="button"
              onClick={() => {
                const newSku = generateSku(productTitle, variant.variant_name || `V${index + 1}`, index)
                onChange(index, 'sku', newSku)
              }}
              className="px-2 py-1.5 bg-[#FAF9F5] hover:bg-orange-50 border border-[#DDD8CE] hover:border-[#E46E2E] rounded-lg text-[#737373] hover:text-[#E46E2E] transition-colors cursor-pointer shrink-0 shadow-2xs flex items-center gap-1 text-[11px] font-medium"
              title="Auto-generate new unique SKU"
            >
              <Icon name="autorenew" className="size-3.5" />
              <span className="hidden sm:inline">Gen SKU</span>
            </button>
          </div>
          <span className="block text-[10px] text-[#737373] mt-0.5">
            Unique identifier • Editable if needed
          </span>
        </div>

        {/* Variant Name */}
        <div>
          <label className="block text-[11px] font-semibold text-[#222222] mb-1">
            Variant Name <span className="text-red-500">*</span>
          </label>
          <input
            className="w-full text-xs text-[#222222] bg-white border border-[#DDD8CE] rounded-lg px-2.5 py-1.5 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] placeholder:text-[#9ca3af] shadow-2xs transition-all"
            type="text"
            placeholder="e.g., Standard Black"
            value={variant.variant_name}
            onChange={(e) => onChange(index, 'variant_name', e.target.value)}
          />
        </div>

        {/* Price */}
        <div>
          <label className="block text-[11px] font-semibold text-[#222222] mb-1">
            Variant Price ({currencySymbol} {currency}) <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <span className="absolute left-2.5 top-1.5 text-xs text-[#737373] font-semibold">
              {currencySymbol}
            </span>
            <input
              className="w-full text-xs font-semibold text-[#222222] bg-white border border-[#DDD8CE] rounded-lg pl-6 pr-2.5 py-1.5 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] shadow-2xs transition-all"
              type="text"
              placeholder={currency === 'VND' ? '350.000' : '0.00'}
              value={priceStr}
              onKeyDown={handleKeyDown}
              onChange={(e) => handlePriceChange(e.target.value)}
              onBlur={(e) => handlePriceBlur(e.target.value)}
            />
          </div>
        </div>

        {/* Quantity (Stock) */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-[11px] font-semibold text-[#222222]">
              Quantity <span className="text-red-500">*</span>
            </label>
            <span className="text-[10px] text-[#737373]">Số lượng tồn kho</span>
          </div>
          <div className="relative">
            <input
              className="w-full text-xs text-[#222222] bg-white border border-[#DDD8CE] rounded-lg px-2.5 py-1.5 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] placeholder:text-[#9ca3af] shadow-2xs transition-all"
              type="number"
              min="0"
              placeholder="e.g., 50"
              value={currentQuantity}
              onChange={(e) => {
                const val = e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0)
                onChange(index, { quantity: val, stock: val })
              }}
            />
          </div>
        </div>

        {/* Color (Có thể None) */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-[11px] font-semibold text-[#222222]">
              Color
            </label>
            <span className="text-[10px] text-[#737373] font-medium bg-[#FAF9F5] px-1.5 py-0.2 rounded border border-[#E5E2DA]">
              Có thể None
            </span>
          </div>
          <div className="relative flex items-center">
            <input
              className="w-full text-xs text-[#222222] bg-white border border-[#DDD8CE] rounded-lg pl-2.5 pr-14 py-1.5 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] placeholder:text-[#9ca3af] shadow-2xs transition-all"
              type="text"
              placeholder="None hoặc nhập màu (e.g., Black...)"
              value={currentColor}
              onChange={(e) => {
                const val = e.target.value
                const updatedAttrs = (variant.attributes || []).map((a, i) =>
                  i === 0 ? { ...a, value: val } : a
                )
                onChange(index, {
                  color: val,
                  attributes: updatedAttrs.length > 0 ? updatedAttrs : [{ attribute_id: 'a3333333-4444-5555-6666-777777777777', value: val }],
                })
              }}
            />
            <button
              type="button"
              onClick={() => {
                const nextVal = currentColor.toLowerCase() === 'none' ? '' : 'None'
                const updatedAttrs = (variant.attributes || []).map((a, i) =>
                  i === 0 ? { ...a, value: nextVal } : a
                )
                onChange(index, {
                  color: nextVal,
                  attributes: updatedAttrs.length > 0 ? updatedAttrs : [{ attribute_id: 'a3333333-4444-5555-6666-777777777777', value: nextVal }],
                })
              }}
              className={`absolute right-1 px-1.5 py-0.5 text-[10px] font-medium rounded border transition-colors cursor-pointer ${
                currentColor.toLowerCase() === 'none'
                  ? 'bg-orange-50 border-[#E46E2E] text-[#E46E2E]'
                  : 'bg-[#FAF9F5] border-[#DDD8CE] text-[#737373] hover:text-[#E46E2E] hover:border-[#E46E2E]'
              }`}
              title="Đặt giá trị None"
            >
              None
            </button>
          </div>
        </div>

        {/* Size (Có thể None) */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-[11px] font-semibold text-[#222222]">
              Size
            </label>
            <span className="text-[10px] text-[#737373] font-medium bg-[#FAF9F5] px-1.5 py-0.2 rounded border border-[#E5E2DA]">
              Có thể None
            </span>
          </div>
          <div className="relative flex items-center">
            <input
              className="w-full text-xs text-[#222222] bg-white border border-[#DDD8CE] rounded-lg pl-2.5 pr-14 py-1.5 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] placeholder:text-[#9ca3af] shadow-2xs transition-all"
              type="text"
              placeholder="None hoặc nhập size (e.g., S, M, L...)"
              value={currentSize}
              onChange={(e) => onChange(index, 'size', e.target.value)}
            />
            <button
              type="button"
              onClick={() => {
                const nextVal = currentSize.toLowerCase() === 'none' ? '' : 'None'
                onChange(index, 'size', nextVal)
              }}
              className={`absolute right-1 px-1.5 py-0.5 text-[10px] font-medium rounded border transition-colors cursor-pointer ${
                currentSize.toLowerCase() === 'none'
                  ? 'bg-orange-50 border-[#E46E2E] text-[#E46E2E]'
                  : 'bg-[#FAF9F5] border-[#DDD8CE] text-[#737373] hover:text-[#E46E2E] hover:border-[#E46E2E]'
              }`}
              title="Đặt giá trị None"
            >
              None
            </button>
          </div>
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
                <div className="absolute right-0 top-full mt-1.5 w-72 bg-white border border-[#E5E2DA] rounded-xl shadow-xl z-30 p-3.5 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E5E2DA]">
                    <span className="text-xs font-semibold text-[#222222]">
                      Select from Product Media
                    </span>
                    <button
                      type="button"
                      onClick={() => setMediaPickerOpen(false)}
                      className="text-[#737373] hover:text-[#222222] p-0.5 rounded hover:bg-[#FAF9F5] transition-colors cursor-pointer"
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
                          className={`relative aspect-square rounded-lg overflow-hidden border transition-all cursor-pointer group hover:border-[#E46E2E] shadow-2xs ${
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
              className="relative group w-18 h-18 rounded-xl overflow-hidden border border-[#E5E2DA] bg-white shadow-2xs shrink-0"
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
            className="w-18 h-18 rounded-xl border-2 border-dashed border-[#DDD8CE] hover:border-[#E46E2E] bg-white hover:bg-orange-50/20 flex flex-col items-center justify-center gap-1 text-[#737373] hover:text-[#E46E2E] transition-all cursor-pointer group shrink-0 shadow-2xs"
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

function InventoryCard({ formData, onChange }) {
  const variants = formData.variants || []
  const currency = formData?.currency || 'USD'
  const productImages = formData?.images || []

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
    const nextIdx = variants.length
    const nextName = `Variant ${nextIdx + 1}`
    const autoSku = generateSku(formData?.name, nextName, nextIdx)
    onChange('variants', [
      ...variants,
      {
        ...EMPTY_VARIANT,
        sku: autoSku,
        variant_name: nextName,
      },
    ])
  }

  const removeVariant = (index) => {
    onChange('variants', variants.filter((_, i) => i !== index))
  }

  return (
    <div className="bg-white rounded-xl border border-[#E5E2DA] p-6 shadow-xs">
      {/* Card Header */}
      <div className="border-b border-[#E5E2DA] pb-4 mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[#222222]">Variants</h2>
          <p className="text-xs text-[#737373] mt-0.5">
            Define SKUs, images, pricing, and options for each product variant
          </p>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#FAF9F5] border border-[#DDD8CE] text-[#434343] shadow-2xs">
          {variants.length} Variant{variants.length !== 1 ? 's' : ''}
        </span>
      </div>

      <div className="flex flex-col gap-3">
        {variants.map((variant, i) => (
          <VariantRow
            key={i}
            variant={variant}
            index={i}
            currency={currency}
            productTitle={formData?.name}
            productImages={productImages}
            onChange={handleVariantChange}
            onRemove={removeVariant}
            canRemove={variants.length > 1}
          />
        ))}
      </div>

      {/* Add Variant Button */}
      <button
        type="button"
        onClick={addVariant}
        className="mt-4 w-full py-2.5 bg-[#FAF9F5] hover:bg-orange-50/20 text-[#434343] hover:text-[#E46E2E] rounded-xl border border-dashed border-[#DDD8CE] hover:border-[#E46E2E] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
      >
        <Icon name="add" className="size-4" />
        Add Another Variant
      </button>
    </div>
  )
}

export default InventoryCard
