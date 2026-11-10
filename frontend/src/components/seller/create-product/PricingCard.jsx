import { useState, useEffect, useRef } from 'react'
import Icon from '../../common/Icon'
import {
  CURRENCY_OPTIONS,
  CURRENCY_SYMBOLS,
  formatPriceInput,
  parsePriceTyping,
  formatProfitDisplay,
} from '../../../utils/currency'

function PricingCard({ formData, onChange }) {
  const currency = formData.currency || 'VND'
  const regularPrice = parseFloat(formData.display_price) || 0
  const compareAtPrice = parseFloat(formData.compare_at_price) || 0
  const costPerItem = parseFloat(formData.cost_per_item) || 0
  const currencySymbol = CURRENCY_SYMBOLS[currency] || (currency === 'VND' ? 'đ' : '$')

  const [currencyDropdownOpen, setCurrencyDropdownOpen] = useState(false)
  const currencyRef = useRef(null)

  useEffect(() => {
    function handleClickOutside(event) {
      if (currencyRef.current && !currencyRef.current.contains(event.target)) {
        setCurrencyDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Input string states for smooth typing & formatting
  const [displayPriceStr, setDisplayPriceStr] = useState(() =>
    formData.display_price !== undefined && formData.display_price !== ''
      ? formatPriceInput(formData.display_price, currency)
      : ''
  )
  const [compareAtPriceStr, setCompareAtPriceStr] = useState(() =>
    formData.compare_at_price !== undefined && formData.compare_at_price !== ''
      ? formatPriceInput(formData.compare_at_price, currency)
      : ''
  )
  const [costPerItemStr, setCostPerItemStr] = useState(() =>
    formData.cost_per_item !== undefined && formData.cost_per_item !== ''
      ? formatPriceInput(formData.cost_per_item, currency)
      : ''
  )

  // Adjust state during render when currency or external props change
  const [prevCurrency, setPrevCurrency] = useState(currency)
  const [prevDisplayPrice, setPrevDisplayPrice] = useState(formData.display_price)
  const [prevCompareAtPrice, setPrevCompareAtPrice] = useState(formData.compare_at_price)
  const [prevCostPerItem, setPrevCostPerItem] = useState(formData.cost_per_item)

  if (currency !== prevCurrency) {
    setPrevCurrency(currency)
    setDisplayPriceStr(formatPriceInput(formData.display_price, currency))
    setCompareAtPriceStr(formatPriceInput(formData.compare_at_price, currency))
    setCostPerItemStr(formatPriceInput(formData.cost_per_item, currency))
  } else {
    if (formData.display_price !== prevDisplayPrice) {
      setPrevDisplayPrice(formData.display_price)
      const parsed = parsePriceTyping(displayPriceStr, currency).numericValue
      if (String(parsed) !== String(formData.display_price)) {
        setDisplayPriceStr(formatPriceInput(formData.display_price, currency))
      }
    }
    if (formData.compare_at_price !== prevCompareAtPrice) {
      setPrevCompareAtPrice(formData.compare_at_price)
      const parsed = parsePriceTyping(compareAtPriceStr, currency).numericValue
      if (String(parsed) !== String(formData.compare_at_price)) {
        setCompareAtPriceStr(formatPriceInput(formData.compare_at_price, currency))
      }
    }
    if (formData.cost_per_item !== prevCostPerItem) {
      setPrevCostPerItem(formData.cost_per_item)
      const parsed = parsePriceTyping(costPerItemStr, currency).numericValue
      if (String(parsed) !== String(formData.cost_per_item)) {
        setCostPerItemStr(formatPriceInput(formData.cost_per_item, currency))
      }
    }
  }

  const handlePriceChange = (setter, field, val) => {
    const { displayStr, numericValue } = parsePriceTyping(val, currency)
    setter(displayStr)
    onChange(field, numericValue)
  }

  const handlePriceBlur = (setter, field, val) => {
    if (val !== '') {
      const { numericValue } = parsePriceTyping(val, currency)
      if (numericValue !== '') {
        const formatted = formatPriceInput(numericValue, currency)
        setter(formatted)
        onChange(field, numericValue)
      }
    }
  }

  const handleKeyDown = (e, setter, field) => {
    if (currency === 'VND' && e.key === 'Backspace') {
      const { selectionStart, selectionEnd, value } = e.target
      if (selectionStart === selectionEnd && selectionStart > 0 && value[selectionStart - 1] === '.') {
        e.preventDefault()
        const nextVal = value.slice(0, selectionStart - 2) + value.slice(selectionStart - 1)
        const { displayStr, numericValue } = parsePriceTyping(nextVal, 'VND')
        setter(displayStr)
        onChange(field, numericValue)
        const newPos = Math.max(0, selectionStart - 2)
        setTimeout(() => {
          if (e.target) {
            e.target.setSelectionRange(newPos, newPos)
          }
        }, 0)
      }
    }
  }

  // Calculate discount badge
  const discountPercent =
    compareAtPrice > regularPrice && compareAtPrice > 0
      ? Math.round(((compareAtPrice - regularPrice) / compareAtPrice) * 100)
      : null

  // Calculate profit and margin
  const profit = regularPrice > 0 && costPerItem > 0 ? regularPrice - costPerItem : null
  const marginPercent =
    regularPrice > 0 ? ((profit / regularPrice) * 100).toFixed(1) : null

  // Check if compare-at price is lower than regular price (validation error)
  const isInvalidCompare = regularPrice > 0 && compareAtPrice > 0 && compareAtPrice < regularPrice

  const placeholderRetail = currency === 'VND' ? '350.000' : '349.00'
  const placeholderCompare = currency === 'VND' ? '399.000' : '399.00'
  const placeholderCost = currency === 'VND' ? '210.000' : '210.00'

  // GHN Parcel Weight & Dimensions
  const weightGrams = Math.max(0, parseInt(formData.weight_grams, 10) || 0)
  const lengthCm = Math.max(0, parseInt(formData.length_cm, 10) || 0)
  const widthCm = Math.max(0, parseInt(formData.width_cm, 10) || 0)
  const heightCm = Math.max(0, parseInt(formData.height_cm, 10) || 0)

  const volumetricGrams =
    lengthCm > 0 && widthCm > 0 && heightCm > 0
      ? Math.round((lengthCm * widthCm * heightCm) / 5)
      : 0
  const chargeableGrams = Math.max(weightGrams || 500, volumetricGrams)
  const isHeavyService = chargeableGrams >= 20000

  const WEIGHT_PRESETS = [
    { label: '200g', value: 200 },
    { label: '500g', value: 500 },
    { label: '1kg', value: 1000 },
    { label: '2kg', value: 2000 },
    { label: '5kg', value: 5000 },
    { label: '10kg', value: 10000 },
  ]

  return (
    <div className="bg-white rounded-lg border border-[#E5E2DA] p-6 shadow-xs">
      {/* Card Header with Currency Selector on the Right */}
      <div className="border-b border-[#E5E2DA] pb-4 mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#222222]">
            Định giá &amp; Vận chuyển
          </h2>
          <p className="text-xs text-[#434343] mt-0.5">
            Thiết lập giá bán, giá niêm yết, giá vốn và thông số đóng gói để tính phí vận chuyển Giao Hàng Nhanh (GHN) chính xác.
          </p>
        </div>

        {/* Currency custom smooth dropdown on top right */}
        <div className="relative" ref={currencyRef}>
          <button
            type="button"
            onClick={() => setCurrencyDropdownOpen((prev) => !prev)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
              currencyDropdownOpen
                ? 'bg-white border-[#E46E2E] ring-1 ring-[#E46E2E] shadow-xs'
                : 'bg-[#FAF9F5] border-[#E5E2DA] hover:border-[#E46E2E]/60 text-[#434343]'
            }`}
          >
            <span className="text-[#888888]">Tiền tệ:</span>
            <span className="font-semibold text-[#222222]">
              {currency} ({currencySymbol})
            </span>
            <Icon
              name="expand_more"
              className={`size-3.5 text-[#737373] transition-transform duration-200 shrink-0 ${
                currencyDropdownOpen ? 'rotate-180 text-[#E46E2E]' : ''
              }`}
            />
          </button>

          {currencyDropdownOpen && (
            <div className="absolute right-0 top-full mt-1 w-36 bg-white border border-[#E5E2DA] rounded-lg shadow-lg z-30 py-1 overflow-hidden animate-in fade-in duration-150">
              {CURRENCY_OPTIONS.map((c) => {
                const isSelected = currency === c
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      onChange('currency', c)
                      setCurrencyDropdownOpen(false)
                    }}
                    className={`w-full flex items-center justify-between px-3 py-1.5 text-xs text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-orange-50 text-[#E46E2E] font-medium'
                        : 'text-[#222222] hover:bg-[#FAF9F5] hover:text-[#E46E2E]'
                    }`}
                  >
                    <span>
                      {c} ({CURRENCY_SYMBOLS[c] || '$'})
                    </span>
                    {isSelected && (
                      <Icon name="check" className="size-3.5 text-[#E46E2E] shrink-0 font-bold" />
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Pricing Row: 2 cols for Real Estate, 3 cols for standard physical product */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full">
        {/* 1. Fixed Price */}
        <div>
          <div className="h-7 flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[#222222]">
              Giá bán cố định <span className="text-red-500">*</span>
            </label>
          </div>

          <div className="relative">
            <span className="absolute left-3 top-2 text-sm text-[#434343] font-medium">
              {currencySymbol}
            </span>
            <input
              className="w-full text-sm font-medium text-[#222222] bg-white border border-[#E5E2DA] rounded pl-7 pr-3 py-2 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-colors"
              type="text"
              placeholder={placeholderRetail}
              value={displayPriceStr}
              onKeyDown={(e) => handleKeyDown(e, setDisplayPriceStr, 'display_price')}
              onChange={(e) =>
                handlePriceChange(setDisplayPriceStr, 'display_price', e.target.value)
              }
              onBlur={(e) =>
                handlePriceBlur(setDisplayPriceStr, 'display_price', e.target.value)
              }
            />
          </div>
          <span className="block text-[11px] text-[#737373] mt-1.5 min-h-[16px]">
            Mức giá thực tế người mua thanh toán
          </span>
        </div>

        {/* 2. Original / Discount Price */}
        <div>
          <div className="h-7 flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[#222222]">
              Giá gốc / Niêm yết (Tùy chọn)
            </label>
            {discountPercent ? (
              <span className="text-[10px] bg-[#EBF5FF] text-[#1D4ED8] border border-blue-200 px-1.5 py-0.5 rounded font-semibold leading-none">
                GIẢM {discountPercent}%
              </span>
            ) : isInvalidCompare ? (
              <span className="text-[10px] bg-red-50 text-red-600 border border-red-200 px-1.5 py-0.5 rounded font-medium leading-none">
                Phải cao hơn giá bán cố định
              </span>
            ) : null}
          </div>

          <div className="relative">
            <span className="absolute left-3 top-2 text-sm text-[#434343] font-medium">
              {currencySymbol}
            </span>
            <input
              className={`w-full text-sm font-medium text-[#222222] bg-white border rounded pl-7 pr-3 py-2 outline-none transition-colors ${
                isInvalidCompare
                  ? 'border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-500'
                  : 'border-[#E5E2DA] focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]'
              }`}
              type="text"
              placeholder={placeholderCompare}
              value={compareAtPriceStr}
              onKeyDown={(e) => handleKeyDown(e, setCompareAtPriceStr, 'compare_at_price')}
              onChange={(e) =>
                handlePriceChange(setCompareAtPriceStr, 'compare_at_price', e.target.value)
              }
              onBlur={(e) =>
                handlePriceBlur(setCompareAtPriceStr, 'compare_at_price', e.target.value)
              }
            />
          </div>
          <span className="block text-[11px] text-[#737373] mt-1.5 min-h-[16px]">
            Hiển thị gạch ngang để làm nổi bật ưu đãi giảm giá
          </span>
        </div>

        {/* 3. Cost Per Item */}
        <div>
          <div className="h-7 flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[#222222]">Giá vốn sản phẩm (Tùy chọn)</label>
            {marginPercent !== null && (
              <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded font-semibold leading-none">
                Biên lợi nhuận {marginPercent}%
              </span>
            )}
          </div>

          <div className="relative">
            <span className="absolute left-3 top-2 text-sm text-[#434343] font-medium">
              {currencySymbol}
            </span>
            <input
              className="w-full text-sm font-medium text-[#222222] bg-white border border-[#E5E2DA] rounded pl-7 pr-3 py-2 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-colors"
              type="text"
              placeholder={placeholderCost}
              value={costPerItemStr}
              onKeyDown={(e) => handleKeyDown(e, setCostPerItemStr, 'cost_per_item')}
              onChange={(e) =>
                handlePriceChange(setCostPerItemStr, 'cost_per_item', e.target.value)
              }
              onBlur={(e) =>
                handlePriceBlur(setCostPerItemStr, 'cost_per_item', e.target.value)
              }
            />
          </div>
          <span className="block text-[11px] text-emerald-700 font-medium mt-1.5 min-h-[16px]">
            {profit !== null && !isNaN(profit)
              ? `Lợi nhuận dự kiến: ${formatProfitDisplay(profit, currency)} / sản phẩm`
              : 'Nhập giá vốn để tự động tính biên lợi nhuận'}
          </span>
        </div>
      </div>

      {/* GHN Shipping Weight & Dimensions Section */}
      <div className="mt-6 pt-5 border-t border-[#E5E2DA]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <span className="size-7 rounded-lg bg-orange-50 border border-orange-200 flex items-center justify-center text-[#E46E2E] shrink-0">
              <Icon name="local_shipping" className="size-4" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-[#222222]">
                Đóng gói &amp; Kích thước vận chuyển (Cơ sở tính phí GHN)
              </h3>
              <p className="text-[11px] text-[#737373]">
                Nhập cân nặng thực tế và kích thước kiện hàng sau đóng gói để hệ thống Giao Hàng Nhanh (GHN) báo giá cước chính xác theo từng đơn hàng.
              </p>
            </div>
          </div>

          {/* Quick Weight Preset Pills */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <span className="text-[11px] text-[#737373] mr-0.5">Chọn nhanh:</span>
            {WEIGHT_PRESETS.map((preset) => {
              const isSelected = weightGrams === preset.value
              return (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => onChange('weight_grams', preset.value)}
                  className={`px-2 py-1 rounded text-[11px] font-semibold border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#E46E2E] text-white border-[#E46E2E] shadow-2xs'
                      : 'bg-[#FAF9F5] text-[#434343] border-[#E5E2DA] hover:border-[#E46E2E] hover:text-[#E46E2E]'
                  }`}
                >
                  {preset.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Weight in grams */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="product-weight-grams"
                className="text-xs font-semibold text-[#222222]"
              >
                Cân nặng sau đóng gói <span className="text-red-500">*</span>
              </label>
              <span className="text-[10px] font-semibold text-[#E46E2E] bg-orange-50 border border-orange-200 px-1.5 py-0.5 rounded leading-none">
                {((weightGrams || 0) / 1000).toFixed(2)} kg
              </span>
            </div>
            <div className="relative">
              <input
                id="product-weight-grams"
                type="number"
                min="50"
                max="1600000"
                step="50"
                placeholder="500"
                value={formData.weight_grams ?? 500}
                onChange={(e) => {
                  const val = e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0)
                  onChange('weight_grams', val)
                }}
                onBlur={(e) => {
                  const parsed = parseInt(e.target.value, 10)
                  if (!parsed || parsed < 50) {
                    onChange('weight_grams', 50)
                  }
                }}
                className="w-full text-sm font-medium text-[#222222] bg-white border border-[#E5E2DA] rounded pl-3 pr-14 py-2 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-colors"
              />
              <span className="absolute right-3 top-2 text-xs text-[#737373] font-semibold select-none">
                gram
              </span>
            </div>
            <span className="block text-[11px] text-[#737373] mt-1">
              Tối thiểu 50g (VD: 500g = 0.5kg)
            </span>
          </div>

          {/* Length in cm */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="product-length-cm"
                className="text-xs font-semibold text-[#222222]"
              >
                Chiều dài kiện hàng <span className="text-red-500">*</span>
              </label>
            </div>
            <div className="relative">
              <input
                id="product-length-cm"
                type="number"
                min="1"
                max="200"
                placeholder="20"
                value={formData.length_cm ?? 20}
                onChange={(e) => {
                  const val = e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0)
                  onChange('length_cm', val)
                }}
                onBlur={(e) => {
                  const parsed = parseInt(e.target.value, 10)
                  if (!parsed || parsed < 1) {
                    onChange('length_cm', 1)
                  }
                }}
                className="w-full text-sm font-medium text-[#222222] bg-white border border-[#E5E2DA] rounded pl-3 pr-10 py-2 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-colors"
              />
              <span className="absolute right-3 top-2 text-xs text-[#737373] font-semibold select-none">
                cm
              </span>
            </div>
            <span className="block text-[11px] text-[#737373] mt-1">
              Chiều dài hộp đóng gói (cm)
            </span>
          </div>

          {/* Width in cm */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="product-width-cm"
                className="text-xs font-semibold text-[#222222]"
              >
                Chiều rộng kiện hàng <span className="text-red-500">*</span>
              </label>
            </div>
            <div className="relative">
              <input
                id="product-width-cm"
                type="number"
                min="1"
                max="200"
                placeholder="15"
                value={formData.width_cm ?? 15}
                onChange={(e) => {
                  const val = e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0)
                  onChange('width_cm', val)
                }}
                onBlur={(e) => {
                  const parsed = parseInt(e.target.value, 10)
                  if (!parsed || parsed < 1) {
                    onChange('width_cm', 1)
                  }
                }}
                className="w-full text-sm font-medium text-[#222222] bg-white border border-[#E5E2DA] rounded pl-3 pr-10 py-2 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-colors"
              />
              <span className="absolute right-3 top-2 text-xs text-[#737373] font-semibold select-none">
                cm
              </span>
            </div>
            <span className="block text-[11px] text-[#737373] mt-1">
              Chiều rộng hộp đóng gói (cm)
            </span>
          </div>

          {/* Height in cm */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="product-height-cm"
                className="text-xs font-semibold text-[#222222]"
              >
                Chiều cao kiện hàng <span className="text-red-500">*</span>
              </label>
            </div>
            <div className="relative">
              <input
                id="product-height-cm"
                type="number"
                min="1"
                max="200"
                placeholder="10"
                value={formData.height_cm ?? 10}
                onChange={(e) => {
                  const val = e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0)
                  onChange('height_cm', val)
                }}
                onBlur={(e) => {
                  const parsed = parseInt(e.target.value, 10)
                  if (!parsed || parsed < 1) {
                    onChange('height_cm', 1)
                  }
                }}
                className="w-full text-sm font-medium text-[#222222] bg-white border border-[#E5E2DA] rounded pl-3 pr-10 py-2 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-colors"
              />
              <span className="absolute right-3 top-2 text-xs text-[#737373] font-semibold select-none">
                cm
              </span>
            </div>
            <span className="block text-[11px] text-[#737373] mt-1">
              Chiều cao hộp đóng gói (cm)
            </span>
          </div>
        </div>

        {/* Live GHN Volumetric & Chargeable Weight Summary Strip */}
        <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-[#FAF9F5] border border-[#E5E2DA] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4 text-[#434343]">
            <span>
              Khối lượng thực tế:{' '}
              <strong className="text-[#222222]">
                {(weightGrams || 500).toLocaleString('vi-VN')} g ({((weightGrams || 500) / 1000).toFixed(2)} kg)
              </strong>
            </span>
            <span className="text-[#E5E2DA] hidden sm:inline">|</span>
            <span>
              Khối lượng quy đổi GHN ({lengthCm || 20}×{widthCm || 15}×{heightCm || 10}/5000):{' '}
              <strong className="text-[#222222]">
                {volumetricGrams.toLocaleString('vi-VN')} g ({(volumetricGrams / 1000).toFixed(2)} kg)
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[#555555]">Mức tính cước GHN:</span>
            <span className="px-2 py-0.5 rounded bg-orange-50 text-[#E46E2E] border border-orange-200 font-bold text-xs">
              {(chargeableGrams / 1000).toFixed(2)} kg ({chargeableGrams.toLocaleString('vi-VN')} g)
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-semibold border ${
                isHeavyService
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
              }`}
            >
              {isHeavyService ? 'GHN Hàng nặng (≥ 20kg)' : 'GHN Tiêu chuẩn (< 20kg)'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default PricingCard
