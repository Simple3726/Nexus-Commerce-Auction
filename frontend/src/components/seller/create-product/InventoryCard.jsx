import { useState, useRef, useEffect, useMemo } from 'react'
import Icon from '../../common/Icon'
import {
  CURRENCY_SYMBOLS,
  formatPriceInput,
  parsePriceTyping,
} from '../../../utils/currency'
import {
  getCategoryVariantAttributes,
  detectProductType,
  DEFAULT_CATEGORY_VARIANT_ATTRIBUTES,
  KNOWN_ATTRIBUTE_MAP,
  normalizeVariantAttribute,
} from '../../../api/seller/products'
import { uploadProductImages } from '../../../api/media'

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

// Common suggested options per attribute & product type so sellers can pick with 1 click
const ATTRIBUTE_SUGGESTIONS_BY_TYPE = {
  color: {
    laptop: [
      'Silver',
      'Space Gray',
      'Space Black',
      'Midnight',
      'Starlight',
      'Platinum Silver',
      'Graphite',
      'Matte Black',
      'White',
      'Gold',
      'Rose Gold',
      'Abyss Blue',
    ],
    phone: [
      'Black',
      'White',
      'Natural Titanium',
      'Desert Titanium',
      'Black Titanium',
      'White Titanium',
      'Silver',
      'Space Gray',
      'Midnight',
      'Starlight',
      'Sierra Blue',
      'Deep Purple',
      'Gold',
      'Rose Gold',
      'Green',
      'Pink',
    ],
    fashion: [
      'Black',
      'White',
      'Navy Blue',
      'Beige',
      'Cream',
      'Charcoal Gray',
      'Olive Green',
      'Brown',
      'Khaki',
      'Burgundy',
      'Pastel Pink',
      'Sky Blue',
      'Red',
    ],
    shoes: [
      'Black / White',
      'Triple White',
      'Triple Black',
      'University Red',
      'Navy / Gum',
      'Wolf Grey',
      'Sail / Cream',
      'Olive / Cargo',
      'Royal Blue',
      'Brown Leather',
    ],
    audio: [
      'Black',
      'Platinum Silver',
      'White',
      'Midnight Blue',
      'Smoky Pink',
      'Sandstone',
      'Space Gray',
      'Forest Green',
    ],
    watch: [
      'Silver',
      'Space Black',
      'Gold',
      'Rose Gold',
      'Natural Titanium',
      'Midnight',
      'Starlight',
      'Two-Tone Silver/Gold',
      'Black Ceramic',
    ],
    general: [
      'Black',
      'White',
      'Silver',
      'Space Gray',
      'Midnight',
      'Starlight',
      'Natural Titanium',
      'Gold',
      'Rose Gold',
      'Blue',
      'Navy Blue',
      'Red',
      'Green',
      'Beige',
      'Brown',
      'Pink',
    ],
  },
  size: {
    laptop: [
      '13.3 inch',
      '13.6 inch',
      '14 inch',
      '15.3 inch',
      '15.6 inch',
      '16 inch',
      '17.3 inch',
      '18 inch',
    ],
    phone: [
      '6.1 inch',
      '6.3 inch',
      '6.7 inch',
      '6.9 inch',
      'Compact',
      'Standard',
      'Plus / Max',
    ],
    fashion: [
      'XS',
      'S',
      'M',
      'L',
      'XL',
      'XXL',
      '3XL',
      'Free Size',
      'Oversize',
    ],
    shoes: [
      'EU 36',
      'EU 37',
      'EU 38',
      'EU 39',
      'EU 40',
      'EU 41',
      'EU 42',
      'EU 43',
      'EU 44',
      'EU 45',
      'US 7',
      'US 8',
      'US 9',
      'US 10',
      'US 11',
    ],
    watch: [
      '38mm',
      '40mm',
      '41mm',
      '42mm',
      '44mm',
      '45mm',
      '46mm',
      '49mm',
    ],
    audio: [
      'Standard (Over-Ear)',
      'In-Ear (S/M/L Tips)',
      'On-Ear Compact',
      'Full-Size Studio',
    ],
    general: [
      'S',
      'M',
      'L',
      'XL',
      'XXL',
      'Free Size',
      '13.3 inch',
      '14 inch',
      '15.6 inch',
      '16 inch',
      'EU 39',
      'EU 40',
      'EU 41',
      'EU 42',
      '41mm',
      '45mm',
      'Standard',
    ],
  },
  storage: {
    laptop: [
      '8GB / 256GB SSD',
      '8GB / 512GB SSD',
      '16GB / 512GB SSD',
      '16GB / 1TB SSD',
      '24GB / 512GB SSD',
      '32GB / 1TB SSD',
      '32GB / 2TB SSD',
      '64GB / 2TB SSD',
      '256GB SSD',
      '512GB SSD',
      '1TB SSD',
      '2TB SSD',
    ],
    phone: [
      '64GB',
      '128GB',
      '256GB',
      '512GB',
      '1TB',
      '8GB / 128GB',
      '8GB / 256GB',
      '12GB / 256GB',
      '12GB / 512GB',
      '16GB / 512GB',
      '16GB / 1TB',
    ],
    audio: [
      'Standard Edition',
      'USB-C Charging Case',
      'MagSafe Charging Case',
      'ANC Pro Edition',
      'Wireless Hi-Res',
    ],
    fashion: [
      'Single Piece',
      '2-Pack Set',
      '3-Pack Bundle',
      'Standard Fit',
      'Slim Fit',
      'Relaxed Fit',
    ],
    shoes: [
      'Standard Width (D)',
      'Wide Fit (2E)',
      'Regular Box',
      'Special Edition Box',
    ],
    watch: [
      'GPS Only',
      'GPS + Cellular (LTE)',
      'Automatic Movement',
      'Quartz Chronograph',
      'Solar Powered',
    ],
    general: [
      '64GB',
      '128GB',
      '256GB',
      '512GB',
      '1TB',
      '2TB',
      '8GB / 256GB SSD',
      '16GB / 512GB SSD',
      '32GB / 1TB SSD',
      'Standard Edition',
      'Pro Edition',
      'Bundle Pack',
    ],
  },
  ram: {
    general: ['4GB', '8GB', '12GB', '16GB', '18GB', '24GB', '32GB', '36GB', '48GB', '64GB', '128GB'],
  },
  material: {
    general: [
      'Aluminum Alloy',
      'Titanium',
      'Stainless Steel',
      'Carbon Fiber',
      '100% Cotton',
      'Organic Cotton',
      'Denim',
      'Genuine Leather',
      'Vegan Leather',
      'Breathable Mesh',
      'Polyester',
      'Silicone',
    ],
  },
  edition: {
    general: [
      'Standard Edition',
      'Pro Edition',
      'Deluxe Edition',
      'Limited Edition',
      'Collector Edition',
      'Global Version',
      'Official Store Warranty',
    ],
  },
  warranty: {
    general: [
      '6 Months Warranty',
      '12 Months Official Warranty',
      '24 Months Official Warranty',
      'AppleCare+ Included',
      'International Warranty',
    ],
  },
  connectivity: {
    general: [
      'Wi-Fi Only',
      'Wi-Fi + Cellular (5G)',
      'Bluetooth 5.3',
      'Wired USB-C',
      'Tri-Mode (2.4GHz + BT + Wired)',
    ],
  },
}

const EXTRA_ATTRIBUTE_PRESETS = [
  {
    id: 'a6666666-4444-5555-6666-777777777777',
    code: 'ram',
    name: 'RAM',
    scope: 'VARIANT',
    dataType: 'TEXT',
    isCustom: true,
  },
  {
    id: 'a7777777-4444-5555-6666-777777777777',
    code: 'material',
    name: 'Material',
    scope: 'VARIANT',
    dataType: 'TEXT',
    isCustom: true,
  },
  {
    id: 'a8888888-4444-5555-6666-777777777777',
    code: 'edition',
    name: 'Edition',
    scope: 'VARIANT',
    dataType: 'TEXT',
    isCustom: true,
  },
  {
    id: 'a9999999-1111-4444-8888-777777777701',
    code: 'warranty',
    name: 'Warranty',
    scope: 'VARIANT',
    dataType: 'TEXT',
    isCustom: true,
  },
  {
    id: 'a9999999-2222-4444-8888-777777777702',
    code: 'connectivity',
    name: 'Connectivity',
    scope: 'VARIANT',
    dataType: 'TEXT',
    isCustom: true,
  },
]

function generateCustomAttrUuid(name = '') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  const hex = Array.from(name)
    .reduce((acc, ch) => ((acc << 5) - acc + ch.charCodeAt(0)) | 0, 0)
    .toString(16)
    .replace('-', 'a')
    .padStart(12, '0')
    .slice(0, 12)
  return `a9999999-4444-4555-8666-${hex}`
}

function getSuggestedOptionsForAttribute(attr, productType = 'general', customOptions = []) {
  const rawCode = (attr?.code || '').toLowerCase()
  const rawName = (attr?.name || '').toLowerCase()

  let bucketKey = 'general'
  if (rawCode.includes('color') || rawName.includes('color') || rawName.includes('màu')) {
    bucketKey = 'color'
  } else if (rawCode.includes('size') || rawName.includes('size') || rawName.includes('kích')) {
    bucketKey = 'size'
  } else if (
    rawCode.includes('storage') ||
    rawCode.includes('capacity') ||
    rawName.includes('storage') ||
    rawName.includes('capacity') ||
    rawName.includes('dung lượng')
  ) {
    bucketKey = 'storage'
  } else if (rawCode === 'ram' || rawName.includes('ram') || rawName.includes('memory')) {
    bucketKey = 'ram'
  } else if (rawCode.includes('material') || rawName.includes('material') || rawName.includes('chất liệu')) {
    bucketKey = 'material'
  } else if (rawCode.includes('edition') || rawName.includes('edition') || rawName.includes('version')) {
    bucketKey = 'edition'
  } else if (rawCode.includes('warranty') || rawName.includes('warranty')) {
    bucketKey = 'warranty'
  } else if (rawCode.includes('connect') || rawName.includes('connect')) {
    bucketKey = 'connectivity'
  }

  const bucket = ATTRIBUTE_SUGGESTIONS_BY_TYPE[bucketKey]
  let baseList
  if (bucket) {
    const typeSpecific = bucket[productType] || []
    const generalFallback = bucket.general || []
    baseList = [...typeSpecific, ...generalFallback]
  } else {
    baseList = ['Standard', 'Pro', 'Plus', 'Custom']
  }

  // Merge custom user-added options first so they appear at the top
  const combined = [...customOptions, ...baseList]
  const seen = new Set()
  return combined.filter((item) => {
    const k = item.trim().toLowerCase()
    if (!k || seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/**
 * Dropdown selector for a single Variant Attribute (Color, Size, Capacity / Storage, etc.)
 * Matches the exact UI/UX of the Type dropdown in OrganizationCard.jsx:
 * - Clickable pill bar showing selected option(s)
 * - Floating menu with `[ Add new <attribute>... ] [ Add ]` at the top
 * - Scrollable checkbox list of common suggested options below
 */
function VariantAttributeDropdown({
  attr,
  value = '',
  productType = 'general',
  customOptions = [],
  duplicateCombo = false,
  onChangeValue,
  onAddCustomOption,
  onRemoveAttribute,
}) {
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [newOptionInput, setNewOptionInput] = useState('')
  const containerRef = useRef(null)

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const selectedValues = useMemo(() => {
    if (!value || typeof value !== 'string') return []
    return value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  }, [value])

  const availableOptions = useMemo(() => {
    const base = getSuggestedOptionsForAttribute(attr, productType, customOptions)
    // Ensure any currently selected value is also visible in the list
    const merged = [...selectedValues, ...base]
    const seen = new Set()
    return merged.filter((opt) => {
      const key = opt.toLowerCase()
      if (!key || seen.has(key)) return false
      seen.add(key)
      return true
    })
  }, [attr, productType, customOptions, selectedValues])

  const handleToggleOption = (option) => {
    const exists = selectedValues.some((v) => v.toLowerCase() === option.toLowerCase())
    let nextValues
    if (exists) {
      nextValues = selectedValues.filter((v) => v.toLowerCase() !== option.toLowerCase())
    } else {
      nextValues = [...selectedValues, option]
    }
    onChangeValue(nextValues.join(', '))
  }

  const handleAddFromInput = () => {
    const trimmed = newOptionInput.trim()
    if (!trimmed) return
    if (onAddCustomOption) {
      onAddCustomOption(attr.code || attr.name, trimmed)
    }
    const exists = selectedValues.some((v) => v.toLowerCase() === trimmed.toLowerCase())
    if (!exists) {
      onChangeValue([...selectedValues, trimmed].join(', '))
    }
    setNewOptionInput('')
  }

  const normalizedAttr = normalizeVariantAttribute(attr)
  const rawDisplayName = normalizedAttr?.name || attr.name || 'Option'
  const ATTR_VI_LABELS = {
    Color: 'Màu sắc',
    Size: 'Kích cỡ',
    'Capacity / Storage': 'Dung lượng / Bộ nhớ',
    'Storage / Option': 'Dung lượng / Tùy chọn',
    'Storage / SSD': 'Ổ cứng / Bộ nhớ',
    Storage: 'Dung lượng',
    Capacity: 'Dung lượng',
    RAM: 'RAM',
    Material: 'Chất liệu',
    Edition: 'Phiên bản',
    Warranty: 'Bảo hành',
    Connectivity: 'Kết nối',
  }
  const attrDisplayName = ATTR_VI_LABELS[rawDisplayName] || rawDisplayName
  const attrPlaceholder = attrDisplayName.toLowerCase()
  const attrLower = attrPlaceholder

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center justify-between mb-1">
        <label className="block text-[11px] font-semibold text-[#444444]">
          {attrDisplayName} {attr.is_required && <span className="text-red-500">*</span>}
        </label>
        <div className="flex items-center gap-1.5">
          {selectedValues.length > 0 && (
            <span className="text-[10px] text-[#737373] font-medium">
              Đã chọn {selectedValues.length}
            </span>
          )}
          {attr.isCustom && onRemoveAttribute && (
            <button
              type="button"
              onClick={() => onRemoveAttribute(attr.name)}
              className="text-[10px] text-gray-400 hover:text-red-500 transition-colors cursor-pointer"
              title={`Xóa thuộc tính "${attr.name}"`}
            >
              <Icon name="close" className="size-3" />
            </button>
          )}
        </div>
      </div>

      {/* Trigger Box (Horizontal Scrollable Selected Pills + Chevron) */}
      <div className="relative">
        <div
          onClick={() => setDropdownOpen((prev) => !prev)}
          className={`w-full min-h-[34px] flex items-center bg-white border rounded-lg pl-2.5 pr-7 outline-none transition-all cursor-pointer ${
            dropdownOpen
              ? 'border-[#E46E2E] ring-1 ring-[#E46E2E]'
              : duplicateCombo
              ? 'border-amber-400 bg-amber-50/20 hover:border-[#E46E2E]'
              : 'border-[#E5E2DA] hover:border-[#E46E2E]/60'
          }`}
        >
          <div
            className="flex-1 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden py-1"
            onWheel={(e) => {
              if (e.deltaY !== 0) {
                e.currentTarget.scrollLeft += e.deltaY
              }
            }}
          >
            {selectedValues.length === 0 ? (
              <span className="text-xs text-[#9ca3af] select-none truncate">
                Chọn {attrPlaceholder} từ danh sách...
              </span>
            ) : (
              selectedValues.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-orange-50 text-[#E46E2E] border border-orange-200 shrink-0 select-none"
                >
                  <span>{item}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleToggleOption(item)
                    }}
                    className="hover:text-[#CE5E20] cursor-pointer flex items-center"
                    title={`Xóa ${item}`}
                  >
                    <Icon name="close" className="size-3" />
                  </button>
                </span>
              ))
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDropdownOpen((prev) => !prev)}
          className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center text-[#737373] hover:text-[#E46E2E] transition-colors cursor-pointer"
          title={`Chọn ${attrDisplayName}`}
        >
          <Icon
            name="expand_more"
            className={`size-4 transition-transform duration-200 ${
              dropdownOpen ? 'rotate-180 text-[#E46E2E]' : ''
            }`}
          />
        </button>

        {/* Floating Dropdown Menu (matches OrganizationCard Type dropdown) */}
        {dropdownOpen && (
          <div className="absolute top-full left-0 right-0 mt-1.5 bg-white border border-[#E5E2DA] rounded-xl shadow-xl z-30 overflow-hidden animate-in fade-in duration-150">
            {/* Top Bar: Add Custom Option */}
            <div className="p-2.5 border-b border-[#E5E2DA] bg-[#FAF9F5] flex items-center gap-2">
              <input
                type="text"
                placeholder={`Thêm ${attrLower} mới...`}
                value={newOptionInput}
                onChange={(e) => setNewOptionInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddFromInput()
                  }
                }}
                className="flex-1 text-xs bg-white border border-[#DDD8CE] rounded-lg px-2.5 py-1.5 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]"
              />
              <button
                type="button"
                onClick={handleAddFromInput}
                disabled={!newOptionInput.trim()}
                className="px-3 py-1.5 text-xs bg-[#E46E2E] text-white rounded-lg font-semibold disabled:opacity-40 hover:bg-[#CE5E20] transition-colors cursor-pointer shrink-0"
              >
                Thêm
              </button>
            </div>

            <div className="px-3 py-1.5 text-[10px] font-semibold text-[#737373] uppercase tracking-wider border-b border-[#E5E2DA]/40">
              TÙY CHỌN {attrDisplayName.toUpperCase()} GỢI Ý:
            </div>

            <div className="py-1 max-h-48 overflow-y-auto">
              {availableOptions.map((option) => {
                const isChecked = selectedValues.some(
                  (v) => v.toLowerCase() === option.toLowerCase()
                )
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => handleToggleOption(option)}
                    className={`w-full flex items-center justify-between px-3.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                      isChecked
                        ? 'bg-orange-50 text-[#E46E2E] font-semibold'
                        : 'text-[#222222] hover:bg-[#FAF9F5]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}}
                        className="accent-[#E46E2E] rounded cursor-pointer size-3.5"
                      />
                      <span>{option}</span>
                    </div>
                    {isChecked && (
                      <Icon name="check" className="size-3.5 text-[#E46E2E]" />
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function VariantRow({
  variant,
  index,
  currency = 'USD',
  productImages = [],
  variantAttributes = [],
  productType = 'general',
  customAttrOptions = {},
  duplicateSku = false,
  duplicateCombo = false,
  onChange,
  onRemove,
  onAddCustomAttribute,
  onAddCustomAttrOption,
  onRemoveAttribute,
  canRemove,
}) {
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false)
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false)
  const [addAttrDropdownOpen, setAddAttrDropdownOpen] = useState(false)
  const [newAttrInput, setNewAttrInput] = useState('')
  const statusRef = useRef(null)
  const mediaPickerRef = useRef(null)
  const addAttrRef = useRef(null)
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
      if (addAttrRef.current && !addAttrRef.current.contains(event.target)) {
        setAddAttrDropdownOpen(false)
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
    const existingIndex = currentAttrs.findIndex((a) => {
      const aId = a.attributeId || a.attribute_id
      if (aId && attrObj.id && String(aId).toLowerCase() === String(attrObj.id).toLowerCase()) return true
      if (a.code && attrObj.code && String(a.code).toLowerCase() === String(attrObj.code).toLowerCase()) return true
      const aName = normalizeVariantAttribute(a)?.name || a.name || ''
      const targetName = normalizeVariantAttribute(attrObj)?.name || attrObj.name || ''
      if (aName && targetName && aName.toLowerCase() === targetName.toLowerCase()) return true
      return false
    })
    if (existingIndex >= 0) {
      currentAttrs[existingIndex] = {
        ...currentAttrs[existingIndex],
        attribute_id: attrObj.id,
        attributeId: attrObj.id,
        code: attrObj.code,
        name: normalizeVariantAttribute(attrObj)?.name || attrObj.name,
        value: val,
      }
    } else {
      currentAttrs.push({
        attribute_id: attrObj.id,
        attributeId: attrObj.id,
        code: attrObj.code,
        name: normalizeVariantAttribute(attrObj)?.name || attrObj.name,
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

  // Multi-image upload from local device (uploads to MinIO storage for persistence)
  const handleImageFiles = async (e) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return

    try {
      const uploaded = await uploadProductImages(files)
      const newUrls = uploaded
        .map((item) => item?.url || item?.imageUrl || item?.image_url)
        .filter(Boolean)
      if (newUrls.length > 0) {
        updateImages([...variantImages, ...newUrls])
        return
      }
    } catch {
      // fallback below
    }

    const fallbackUrls = files.map((file) => URL.createObjectURL(file))
    updateImages([...variantImages, ...fallbackUrls])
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

  const effectiveAttributes =
    variantAttributes.length > 0
      ? variantAttributes
      : DEFAULT_CATEGORY_VARIANT_ATTRIBUTES.general

  const handleCreateCustomAttr = () => {
    const trimmed = newAttrInput.trim()
    if (!trimmed) return
    if (onAddCustomAttribute) {
      onAddCustomAttribute(trimmed)
    }
    setNewAttrInput('')
    setAddAttrDropdownOpen(false)
  }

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
          <span className="text-xs font-semibold text-[#222222]">Biến thể {index + 1}</span>
          {(variant.variant_name || variant.variantName) && (
            <span className="text-[11px] text-[#737373] font-medium truncate max-w-[200px]">
              — {variant.variant_name || variant.variantName}
            </span>
          )}
          {duplicateSku && (
            <span className="text-[10px] font-bold text-red-600 bg-red-100 px-2 py-0.5 rounded">
              Trùng mã SKU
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
              <span>
                {variant.status === 'ACTIVE'
                  ? 'ĐANG BÁN'
                  : variant.status === 'DRAFT'
                  ? 'BẢN NHÁP'
                  : 'NGỪNG BÁN'}
              </span>
              <Icon
                name="expand_more"
                className={`size-3 transition-transform duration-200 shrink-0 ${
                  statusDropdownOpen ? 'rotate-180 text-[#E46E2E]' : 'text-[#737373]'
                }`}
              />
            </button>

            {statusDropdownOpen && (
              <div className="absolute right-0 top-full mt-1 w-32 bg-white border border-[#E5E2DA] rounded-lg shadow-lg z-30 py-1 overflow-hidden animate-in fade-in duration-150">
                {VARIANT_STATUS_OPTIONS.map((s) => {
                  const isSelected = variant.status === s
                  const statusLabel =
                    s === 'ACTIVE' ? 'Đang bán' : s === 'DRAFT' ? 'Bản nháp' : 'Ngừng bán'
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
                        <span>{statusLabel}</span>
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
            Mã SKU <span className="text-red-500">*</span>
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
              ⚠️ Trùng mã SKU với biến thể khác!
            </span>
          ) : !variant.sku?.trim() ? (
            <span className="block text-[10px] text-amber-600 mt-0.5">
              Bắt buộc nhập mã SKU
            </span>
          ) : (
            <span className="block text-[10px] text-[#434343] mt-0.5">
              Mã định danh duy nhất của biến thể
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
            placeholder="VD: Đen, 128GB..."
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
              Bắt buộc nhập tên biến thể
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
            Giá bán ({currencySymbol} {currency}) <span className="text-red-500">*</span>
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
              Bắt buộc nhập giá bán
            </span>
          ) : (
            <span className="block text-[10px] text-[#434343] mt-0.5">
              Giá bán riêng của biến thể này
            </span>
          )}
        </div>

        {/* Initial Stock */}
        <div>
          <label className="block text-[11px] font-semibold text-[#222222] mb-1">
            Tồn kho ban đầu <span className="text-red-500">*</span>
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
            Số lượng tồn kho ban đầu tại kho
          </span>
        </div>
      </div>

      {/* Dynamic Variant Attributes Section */}
      <div className="mb-3.5 pt-3 border-t border-[#E5E2DA]/80">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-[11px] font-semibold text-[#222222] flex items-center gap-1.5">
            <Icon name="tune" className="size-3.5 text-[#E46E2E]" />
            Thuộc tính biến thể
          </span>

          <div className="flex items-center gap-2">
            {duplicateCombo && (
              <span className="text-[10px] font-semibold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
                ⚠️ Trùng tổ hợp thuộc tính
              </span>
            )}

            {/* + Add Other Attribute Dropdown Trigger */}
            <div className="relative" ref={addAttrRef}>
              <button
                type="button"
                onClick={() => setAddAttrDropdownOpen((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#E46E2E] bg-orange-50/80 hover:bg-orange-100/80 border border-orange-200 rounded-md transition-colors cursor-pointer"
              >
                <Icon name="add" className="size-3.5" />
                <span>Thêm thuộc tính khác</span>
              </button>

              {addAttrDropdownOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-64 bg-white border border-[#E5E2DA] rounded-xl shadow-xl z-30 overflow-hidden animate-in fade-in duration-150">
                  <div className="p-2.5 border-b border-[#E5E2DA] bg-[#FAF9F5] flex items-center gap-1.5">
                    <input
                      type="text"
                      placeholder="Tên thuộc tính mới..."
                      value={newAttrInput}
                      onChange={(e) => setNewAttrInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleCreateCustomAttr()
                        }
                      }}
                      className="flex-1 text-xs bg-white border border-[#DDD8CE] rounded-lg px-2.5 py-1.5 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]"
                    />
                    <button
                      type="button"
                      onClick={handleCreateCustomAttr}
                      disabled={!newAttrInput.trim()}
                      className="px-2.5 py-1.5 text-xs bg-[#E46E2E] text-white rounded-lg font-semibold disabled:opacity-40 hover:bg-[#CE5E20] transition-colors cursor-pointer shrink-0"
                    >
                      Thêm
                    </button>
                  </div>

                  <div className="px-3 py-1.5 text-[10px] font-semibold text-[#737373] uppercase tracking-wider border-b border-[#E5E2DA]/40">
                    THUỘC TÍNH BỔ SUNG PHỔ BIẾN:
                  </div>

                  <div className="py-1 max-h-44 overflow-y-auto">
                    {EXTRA_ATTRIBUTE_PRESETS.map((preset) => {
                      const alreadyAdded = effectiveAttributes.some(
                        (a) => a.name.toLowerCase() === preset.name.toLowerCase()
                      )
                      return (
                        <button
                          key={preset.code}
                          type="button"
                          onClick={() => {
                            if (!alreadyAdded && onAddCustomAttribute) {
                              onAddCustomAttribute(preset.name, preset)
                            }
                            setAddAttrDropdownOpen(false)
                          }}
                          className={`w-full flex items-center justify-between px-3.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                            alreadyAdded
                              ? 'bg-orange-50 text-[#E46E2E] font-semibold'
                              : 'text-[#222222] hover:bg-[#FAF9F5]'
                          }`}
                        >
                          <span>{preset.name}</span>
                          {alreadyAdded ? (
                            <Icon name="check" className="size-3.5 text-[#E46E2E]" />
                          ) : (
                            <Icon name="add" className="size-3.5 text-[#737373]" />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {effectiveAttributes.map((attr) => {
            const current = (variant.attributes || []).find((a) => {
              const aId = a.attributeId || a.attribute_id
              if (aId && attr.id && String(aId).toLowerCase() === String(attr.id).toLowerCase()) return true
              if (a.code && attr.code && String(a.code).toLowerCase() === String(attr.code).toLowerCase()) return true
              const aName = normalizeVariantAttribute(a)?.name || a.name || ''
              const targetName = normalizeVariantAttribute(attr)?.name || attr.name || ''
              if (aName && targetName && aName.toLowerCase() === targetName.toLowerCase()) return true
              return false
            })
            const currentVal = current?.value || ''
            const attrKey = (attr.code || attr.name || '').toLowerCase()

            return (
              <VariantAttributeDropdown
                key={attr.id || attr.code || attr.name}
                attr={attr}
                value={currentVal}
                productType={productType}
                customOptions={customAttrOptions[attrKey] || []}
                duplicateCombo={duplicateCombo}
                onChangeValue={(nextVal) => handleAttrChange(attr, nextVal)}
                onAddCustomOption={onAddCustomAttrOption}
                onRemoveAttribute={onRemoveAttribute}
              />
            )
          })}
        </div>
      </div>

      {/* Variant Images Section */}
      <div className="pt-3 border-t border-[#E5E2DA]">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[#222222]">Hình ảnh biến thể</span>
            <span className="text-[10px] text-[#737373]">
              (Tùy chọn · {variantImages.length} ảnh)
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
                <span>{mediaPickerOpen ? 'Đóng thư viện ảnh' : 'Chọn từ thư viện ảnh'}</span>
              </button>

              {/* Popover of product images */}
              {mediaPickerOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-72 bg-white border border-[#E5E2DA] rounded-lg shadow-xl z-30 p-3 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E5E2DA]">
                    <span className="text-xs font-semibold text-[#222222]">
                      Chọn từ Hình ảnh sản phẩm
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
                    Nhấn để thêm hoặc gỡ ảnh cho biến thể này:
                  </p>
                  <div className="grid grid-cols-4 gap-1.5 max-h-44 overflow-y-auto">
                    {productImages.map((img, imgIdx) => {
                      const imgUrl = img.image_url || img.imageUrl || img.url
                      const isIncluded = variantImages.includes(imgUrl)
                      return (
                        <button
                          key={imgIdx}
                          type="button"
                          onClick={() => toggleMediaImage(imgUrl)}
                          className={`relative aspect-square rounded-md overflow-hidden border transition-all cursor-pointer group hover:border-[#E46E2E] ${
                            isIncluded
                              ? 'border-[#E46E2E] ring-2 ring-[#E46E2E]/40'
                              : 'border-[#E5E2DA]'
                          }`}
                          title={isIncluded ? 'Nhấn để gỡ' : 'Nhấn để chọn'}
                        >
                          <img
                            src={imgUrl}
                            alt=""
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            loading="lazy"
                            decoding="async"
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
                alt={`Ảnh biến thể ${imgIdx + 1}`}
                className="w-full h-full object-cover"
                loading="lazy"
                decoding="async"
              />

              {/* Cover badge on primary image */}
              {imgIdx === 0 && (
                <span className="absolute top-1 left-1 bg-[#222222]/85 text-white text-[8px] font-semibold px-1 py-0.5 rounded leading-none shadow-xs pointer-events-none z-10">
                  Ảnh bìa
                </span>
              )}

              {/* Delete button (X) */}
              <button
                type="button"
                onClick={(e) => removeVariantImage(e, imgIdx)}
                className="absolute top-1 right-1 size-5 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center transition-all hover:scale-110 cursor-pointer shadow-xs z-20"
                title="Xóa ảnh này"
              >
                <Icon name="close" className="size-3 font-bold" />
              </button>

              {/* Set as Cover button for secondary images */}
              {imgIdx > 0 && (
                <button
                  type="button"
                  onClick={(e) => setCoverImage(e, imgIdx)}
                  className="absolute bottom-1 right-1 size-5 rounded-full bg-black/70 hover:bg-[#E46E2E] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all hover:scale-110 cursor-pointer shadow-xs z-20"
                  title="Đặt làm ảnh bìa"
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
            title="Tải ảnh lên cho biến thể này"
          >
            <Icon
              name="add_photo_alternate"
              className="size-5 group-hover:scale-110 transition-transform text-[#888888] group-hover:text-[#E46E2E]"
            />
            <span className="text-[10px] font-semibold leading-none">
              {variantImages.length === 0 ? 'Thêm ảnh' : '+ Thêm'}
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
  const productName = formData.name || ''
  const categoryName = formData.category_name || formData.categoryName || ''

  // Detect product type to prioritize relevant suggested options in attribute dropdowns
  const detectedProduct = useMemo(() => {
    return detectProductType(productName, categoryName)
  }, [productName, categoryName])

  // Custom attributes and custom attribute values added by the seller
  const [customAttributes, setCustomAttributes] = useState([])
  const [customAttrOptions, setCustomAttrOptions] = useState({})
  const [removedAttrCodes, setRemovedAttrCodes] = useState(new Set())

  // Dynamic Category Variant Attributes from API / Backend
  const [backendAttrs, setBackendAttrs] = useState([])

  // Auto-restore any truly custom attributes stored on existing variants (excluding standard DB attributes)
  const variantDiscoveredAttributes = useMemo(() => {
    if (!Array.isArray(variants) || variants.length === 0) return []
    const standardNames = new Set([
      'color',
      'size',
      'capacity',
      'storage',
      'capacity / storage',
      'storage / ssd',
      'ram',
      'material',
      'edition',
      'edition / connectivity',
    ])
    const baseList =
      (backendAttrs.length > 0 ? backendAttrs : detectedProduct.suggestedAttributes) || []
    const customFound = []
    variants.forEach((v) => {
      if (Array.isArray(v.attributes)) {
        v.attributes.forEach((attr) => {
          const attrId = attr.attributeId || attr.attribute_id
          const attrName = (attr.name || '').trim()
          const attrLower = attrName.toLowerCase()
          if (!attrName) return
          // Skip if it's a known standard attribute ID or standard name
          if (attrId && KNOWN_ATTRIBUTE_MAP[attrId] && attrId !== 'a9999999-4444-5555-6666-777777777777' && attrId !== 'b9999999-4444-5555-6666-777777777777') {
            return
          }
          if (standardNames.has(attrLower)) return
          if (baseList.some((ba) => ba.id === attrId || ba.name?.toLowerCase() === attrLower || ba.code?.toLowerCase() === (attr.code || '').toLowerCase())) {
            return
          }
          if (!customFound.some((ca) => ca.id === attrId || ca.name?.toLowerCase() === attrLower)) {
            customFound.push({
              id: attrId || generateCustomAttrUuid(attrName),
              code: attr.code || attrLower.replace(/[^a-z0-9]/g, '_'),
              name: attrName,
              scope: 'VARIANT',
              dataType: 'TEXT',
              isRequired: false,
              isCustom: true,
            })
          }
        })
      }
    })
    return customFound
  }, [variants, backendAttrs, detectedProduct])

  useEffect(() => {
    let cancelled = false
    const loadAttrs = async () => {
      if (Array.isArray(categoryAttributes) && categoryAttributes.length > 0) {
        setBackendAttrs(
          categoryAttributes
            .filter((a) => (a.scope || 'VARIANT').toUpperCase() === 'VARIANT')
            .map((a) => normalizeVariantAttribute(a))
        )
        return
      }
      const attrs = await getCategoryVariantAttributes(categoryId)
      if (!cancelled && Array.isArray(attrs)) {
        setBackendAttrs(attrs.map((a) => normalizeVariantAttribute(a)))
      }
    }
    loadAttrs()
    return () => {
      cancelled = true
    }
  }, [categoryId, categoryAttributes])

  // Combine default/backend attributes with seller's custom attributes (deduplicated by ID and canonical code/name)
  const mergedAttributes = useMemo(() => {
    const baseAttrs =
      (backendAttrs.length > 0 ? backendAttrs : detectedProduct.suggestedAttributes) || []

    const allCustom = [...variantDiscoveredAttributes, ...customAttributes]
    const filteredBase = baseAttrs.filter((a) => !removedAttrCodes.has(a.code || a.name))
    const filteredCustom = allCustom.filter((a) => !removedAttrCodes.has(a.code || a.name))

    const all = [...filteredBase, ...filteredCustom]

    const seenIds = new Set()
    const seenKeys = new Set()
    return all.filter((a) => {
      const idKey = a.id ? String(a.id).toLowerCase() : null
      const rawName = (a.name || a.code || '').toLowerCase().trim()
      const rawCode = (a.code || '').toLowerCase().trim()
      // Normalize 'storage' and 'capacity' / 'capacity / storage' into a single canonical key
      const canonicalKey =
        rawCode === 'storage' || rawCode === 'capacity' || rawName === 'storage' || rawName.includes('capacity')
          ? 'capacity_storage'
          : rawName

      if (!canonicalKey) return false
      if (idKey && seenIds.has(idKey)) return false
      if (seenKeys.has(canonicalKey)) return false

      if (idKey) seenIds.add(idKey)
      seenKeys.add(canonicalKey)
      return true
    })
  }, [backendAttrs, detectedProduct, variantDiscoveredAttributes, customAttributes, removedAttrCodes])

  const handleAddCustomAttribute = (attrName, preset = null) => {
    const trimmed = (attrName || '').trim()
    if (!trimmed) return

    const exists = mergedAttributes.some(
      (a) => a.name.toLowerCase() === trimmed.toLowerCase()
    )
    if (exists) return

    const newAttr = preset || {
      id: generateCustomAttrUuid(trimmed),
      code: trimmed.toLowerCase().replace(/[^a-z0-9]/g, '_'),
      name: trimmed,
      scope: 'VARIANT',
      dataType: 'TEXT',
      isCustom: true,
    }

    setCustomAttributes((prev) => [...prev, newAttr])
    setRemovedAttrCodes((prev) => {
      const next = new Set(prev)
      next.delete(newAttr.code)
      next.delete(newAttr.name)
      return next
    })
  }

  const handleAddCustomAttrOption = (attrKey, optionValue) => {
    const key = (attrKey || '').toLowerCase()
    const val = (optionValue || '').trim()
    if (!key || !val) return
    setCustomAttrOptions((prev) => {
      const existing = prev[key] || []
      if (existing.some((o) => o.toLowerCase() === val.toLowerCase())) return prev
      return {
        ...prev,
        [key]: [val, ...existing],
      }
    })
  }

  const handleRemoveAttribute = (attrNameOrCode) => {
    setRemovedAttrCodes((prev) => {
      const next = new Set(prev)
      next.add(attrNameOrCode)
      return next
    })
    setCustomAttributes((prev) =>
      prev.filter((a) => a.name !== attrNameOrCode && a.code !== attrNameOrCode)
    )
  }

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
          <h2 className="text-lg font-semibold text-[#222222]">Phân loại &amp; Biến thể</h2>
          <p className="text-xs text-[#434343] mt-0.5">
            Thiết lập mã SKU, giá bán, thuộc tính phân loại và tồn kho ban đầu cho từng biến thể
          </p>
        </div>
        <span className="text-xs font-semibold px-2 py-1 rounded bg-[#FAF9F5] border border-[#E5E2DA] text-[#434343]">
          {variants.length} biến thể
        </span>
      </div>

      {/* Validation Warning Banners */}
      {validation.hasDuplicateSku && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-xs text-red-800 animate-in fade-in">
          <Icon name="error" className="size-4 text-red-600 shrink-0 mt-0.5" />
          <div>
            <strong className="font-bold">Lỗi trùng mã SKU:</strong> Có ít nhất 2 biến thể đang dùng chung mã SKU ({Array.from(validation.duplicateSkus).join(', ')}). Mỗi biến thể phải có mã SKU duy nhất để quản lý tồn kho chính xác.
          </div>
        </div>
      )}

      {validation.hasDuplicateCombo && (
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2.5 text-xs text-amber-800 animate-in fade-in">
          <Icon name="warning" className="size-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong className="font-bold">Cảnh báo trùng tổ hợp thuộc tính:</strong> Phát hiện các biến thể có cùng tổ hợp thuộc tính. Vui lòng chọn giá trị thuộc tính khác nhau cho từng biến thể.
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
              variantAttributes={mergedAttributes}
              productType={detectedProduct.type || 'general'}
              customAttrOptions={customAttrOptions}
              duplicateSku={isDupSku}
              duplicateCombo={isDupCombo}
              onChange={handleVariantChange}
              onRemove={removeVariant}
              onAddCustomAttribute={handleAddCustomAttribute}
              onAddCustomAttrOption={handleAddCustomAttrOption}
              onRemoveAttribute={handleRemoveAttribute}
              canRemove={variants.length > 1}
            />
          )
        })}
      </div>

      {/* Add Variant Button - Single plus icon */}
      <button
        type="button"
        onClick={addVariant}
        className="mt-4 w-full py-2.5 bg-[#FAF9F5] hover:bg-[#E5E2DA] text-[#434343] hover:text-[#222222] rounded-lg border border-dashed border-[#E5E2DA] hover:border-[#E46E2E] text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
      >
        <Icon name="add" className="size-4" />
        <span>Thêm biến thể mới</span>
      </button>
    </div>
  )
}

export default InventoryCard
