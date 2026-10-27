import { useState, useEffect, useRef } from 'react'
import Icon from '../../common/Icon'
import {
  CURRENCY_OPTIONS,
  CURRENCY_SYMBOLS,
  formatPriceInput,
  parsePriceTyping,
  formatProfitDisplay,
} from '../../../utils/currency'

function PricingCard({ formData, onChange, isRealEstate = false }) {
  const currency = formData.currency || (isRealEstate ? 'VND' : 'USD')
  const regularPrice = parseFloat(formData.display_price) || 0
  const compareAtPrice = parseFloat(formData.compare_at_price ?? (currency === 'VND' ? 399000 : 399.0)) || 0
  const costPerItem = parseFloat(formData.cost_per_item ?? (currency === 'VND' ? 210000 : 210.0)) || 0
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
  const [displayPriceStr, setDisplayPriceStr] = useState(
    formData.display_price !== undefined && formData.display_price !== ''
      ? formatPriceInput(formData.display_price, currency)
      : formatPriceInput(currency === 'VND' ? 349000 : 349.0, currency)
  )
  const [compareAtPriceStr, setCompareAtPriceStr] = useState(
    formData.compare_at_price !== undefined && formData.compare_at_price !== ''
      ? formatPriceInput(formData.compare_at_price, currency)
      : formatPriceInput(currency === 'VND' ? 399000 : 399.0, currency)
  )
  const [costPerItemStr, setCostPerItemStr] = useState(
    formData.cost_per_item !== undefined && formData.cost_per_item !== ''
      ? formatPriceInput(formData.cost_per_item, currency)
      : formatPriceInput(currency === 'VND' ? 210000 : 210.0, currency)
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
      if (parsed !== formData.display_price) {
        setDisplayPriceStr(formatPriceInput(formData.display_price, currency))
      }
    }
    if (formData.compare_at_price !== prevCompareAtPrice) {
      setPrevCompareAtPrice(formData.compare_at_price)
      const parsed = parsePriceTyping(compareAtPriceStr, currency).numericValue
      if (parsed !== formData.compare_at_price) {
        setCompareAtPriceStr(formatPriceInput(formData.compare_at_price, currency))
      }
    }
    if (formData.cost_per_item !== prevCostPerItem) {
      setPrevCostPerItem(formData.cost_per_item)
      const parsed = parsePriceTyping(costPerItemStr, currency).numericValue
      if (parsed !== formData.cost_per_item) {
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
      ? (((compareAtPrice - regularPrice) / compareAtPrice) * 100).toFixed(1)
      : null

  // Calculate profit and margin
  const profit = regularPrice - costPerItem
  const marginPercent =
    regularPrice > 0 ? ((profit / regularPrice) * 100).toFixed(1) : null

  // Check if compare-at price is lower than regular price (validation error)
  const isInvalidCompare = compareAtPrice > 0 && compareAtPrice < regularPrice

  const placeholderRetail = currency === 'VND' ? '350.000' : '349.00'
  const placeholderCompare = currency === 'VND' ? '399.000' : '399.00'
  const placeholderCost = currency === 'VND' ? '210.000' : '210.00'

  return (
    <div className="bg-white rounded-lg border border-[#E5E2DA] p-6 shadow-xs">
      {/* Card Header with Currency Selector on the Right */}
      <div className="border-b border-[#E5E2DA] pb-4 mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-[#222222]">
            {isRealEstate ? 'Property Pricing' : 'Pricing'}
          </h2>
          <p className="text-xs text-[#434343] mt-0.5">
            {isRealEstate
              ? 'Configure listed sale or rental price. System formats prices automatically on storefront.'
              : "Set your product's retail price, compare-at price, and cost to automatically calculate profit margins."}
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
            <span className="text-[#888888]">Currency:</span>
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
      <div className={`grid grid-cols-1 ${isRealEstate ? 'sm:grid-cols-2' : 'md:grid-cols-3'} gap-6 w-full`}>
        {/* 1. Regular Retail Price */}
        <div>
          <div className="h-7 flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[#222222]">
              {isRealEstate ? 'Giá niêm yết (Listing Price)' : 'Giá bán lẻ (Retail Price)'} <span className="text-red-500">*</span>
            </label>
          </div>

          <div className="relative">
            <span className="absolute left-3 top-2 text-sm text-[#434343] font-medium">
              {currencySymbol}
            </span>
            <input
              className="w-full text-sm font-medium text-[#222222] bg-white border border-[#E5E2DA] rounded pl-7 pr-3 py-2 outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] transition-colors"
              type="text"
              placeholder={isRealEstate ? '3.850.000.000' : placeholderRetail}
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
            {isRealEstate ? 'Ví dụ: 3.850.000.000 VNĐ' : 'Giá bán chính thức hiển thị cho người mua'}
          </span>
        </div>

        {/* 2. Compare-at Price */}
        <div>
          <div className="h-7 flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[#222222]">
              {isRealEstate ? 'Giá thị trường tham khảo (Tùy chọn)' : 'Giá gốc niêm yết (So sánh giá / Giảm giá)'}
            </label>
            {discountPercent ? (
              <span className="text-[10px] bg-[#EBF5FF] text-[#1D4ED8] border border-blue-200 px-1.5 py-0.5 rounded font-semibold leading-none">
                {discountPercent}% OFF
              </span>
            ) : isInvalidCompare ? (
              <span className="text-[10px] bg-red-50 text-red-600 border border-red-200 px-1.5 py-0.5 rounded font-medium leading-none">
                Phải lớn hơn giá bán lẻ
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
              placeholder={isRealEstate ? '4.200.000.000' : placeholderCompare}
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
            {isRealEstate ? 'Hiển thị giá gạch ngang so sánh giá trị thị trường' : 'Hiển thị giá gạch ngang để khuyến mãi giảm giá'}
          </span>
        </div>

        {/* 3. Cost Per Item (Hidden for Real Estate) */}
        {!isRealEstate && (
          <div>
            <div className="h-7 flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#222222]">Giá vốn / Giá nhập hàng (Cost)</label>
              {marginPercent !== null && (
                <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded font-semibold leading-none">
                  Lợi nhuận {marginPercent}%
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
                ? `Lợi nhuận ước tính: ${formatProfitDisplay(profit, currency)} / sản phẩm`
                : 'Tự động tính lợi nhuận khi nhập giá vốn'}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

export default PricingCard
