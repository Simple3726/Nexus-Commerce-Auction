import { useState, useEffect } from 'react'
import Icon from '../../common/Icon'
import { fetchSellerEligibleProducts } from '../../../api/sellerPromotions'
import { formatVND } from '../../../utils/currency'

function SellerPromotionForm({ onClose, promoToEdit, onSavePromotion }) {
  const isEdit = Boolean(promoToEdit)

  // Initialize form state directly from props (no setState in effect)
  const [name, setName] = useState(promoToEdit?.name || '')
  const [code, setCode] = useState(promoToEdit?.code || '')
  const [description, setDescription] = useState(promoToEdit?.description || '')
  const [scopeType, setScopeType] = useState(promoToEdit?.scopeType || 'SHOP_ALL')
  const [discountType, setDiscountType] = useState(promoToEdit?.discountType || 'PERCENTAGE')
  const [discountValue, setDiscountValue] = useState(
    String(promoToEdit?.discountValue ?? (promoToEdit?.discountType === 'FIXED_AMOUNT' ? 50000 : 15))
  )
  const [minOrderValue, setMinOrderValue] = useState(String(promoToEdit?.minOrderValue ?? 200000))
  const [maxDiscountAmount, setMaxDiscountAmount] = useState(
    promoToEdit?.maxDiscountAmount ? String(promoToEdit.maxDiscountAmount) : ''
  )
  const [usageLimitTotal, setUsageLimitTotal] = useState(
    String(promoToEdit?.usageLimitTotal ?? promoToEdit?.limit ?? 200)
  )
  const [usageLimitPerUser, setUsageLimitPerUser] = useState(String(promoToEdit?.usageLimitPerUser ?? 1))
  const [isPublic, setIsPublic] = useState(Boolean(promoToEdit?.isPublic ?? true))
  const [startDate, setStartDate] = useState(
    promoToEdit?.startTime?.slice(0, 10) || new Date().toISOString().slice(0, 10)
  )
  const [endDate, setEndDate] = useState(() => {
    if (promoToEdit?.endTime) return promoToEdit.endTime.slice(0, 10)
    const endD = new Date()
    endD.setDate(endD.getDate() + 30)
    return endD.toISOString().slice(0, 10)
  })

  // Products selection
  const [availableProducts, setAvailableProducts] = useState([])
  const [selectedProducts, setSelectedProducts] = useState(
    Array.isArray(promoToEdit?.targetProducts) ? promoToEdit.targetProducts : []
  )
  const [productSearch, setProductSearch] = useState('')
  const [isLoadingProducts, setIsLoadingProducts] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')

  // Load eligible products
  useEffect(() => {
    let isMounted = true
    fetchSellerEligibleProducts()
      .then((items) => {
        if (isMounted && Array.isArray(items)) {
          setAvailableProducts(items)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (isMounted) setIsLoadingProducts(false)
      })
    return () => {
      isMounted = false
    }
  }, [])

  // Generate random promotion code
  const handleGenerateCode = () => {
    const prefix = 'SHOP'
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase()
    setCode(`${prefix}${rand}`)
  }

  // Toggle product selection
  const handleToggleProduct = (product) => {
    const exists = selectedProducts.some((p) => p.id === product.id)
    if (exists) {
      setSelectedProducts((prev) => prev.filter((p) => p.id !== product.id))
    } else {
      setSelectedProducts((prev) => [...prev, product])
    }
  }

  // Remove single product chip
  const handleRemoveProduct = (productId) => {
    setSelectedProducts((prev) => prev.filter((p) => p.id !== productId))
  }

  // Safety warning calculation (>50% discount)
  const numVal = parseFloat(discountValue) || 0
  const isHighDiscountWarning = discountType === 'PERCENTAGE' && numVal > 50

  const handleSubmit = (e) => {
    e.preventDefault()
    setErrorMsg('')

    if (!name.trim()) {
      setErrorMsg('Vui lòng nhập tên chương trình voucher.')
      return
    }
    if (!code.trim()) {
      setErrorMsg('Vui lòng nhập hoặc tạo mã voucher.')
      return
    }
    if (scopeType === 'SHOP_PRODUCT' && selectedProducts.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất 1 sản phẩm áp dụng cho voucher này.')
      return
    }

    const payload = {
      id: promoToEdit?.id,
      name: name.trim(),
      code: code.trim().toUpperCase(),
      description: description.trim(),
      scopeType,
      discountType,
      discountValue: numVal,
      minOrderValue: parseFloat(minOrderValue) || 0,
      maxDiscountAmount: discountType === 'PERCENTAGE' && maxDiscountAmount ? parseFloat(maxDiscountAmount) : null,
      usageLimitTotal: parseInt(usageLimitTotal, 10) || 100,
      usageLimitPerUser: parseInt(usageLimitPerUser, 10) || 1,
      isPublic,
      status: promoToEdit?.status || 'ACTIVE',
      startTime: `${startDate}T00:00:00Z`,
      endTime: `${endDate}T23:59:59Z`,
      dateRange: `${startDate} đến ${endDate}`,
      targetProducts: selectedProducts,
    }

    onSavePromotion(payload, isEdit)
  }

  const filteredAvailableProducts = availableProducts.filter((p) => {
    if (!productSearch.trim()) return true
    return (
      p.name?.toLowerCase().includes(productSearch.toLowerCase()) ||
      p.sku?.toLowerCase().includes(productSearch.toLowerCase())
    )
  })

  return (
    <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-[#E5E2DA] overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-[#E5E2DA] flex items-center justify-between bg-[#FAF9F5]">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#E46E2E] flex items-center justify-center font-bold">
            <Icon name="local_offer" className="size-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#222222]">
              {isEdit ? 'Chỉnh Sửa Voucher Gian Hàng' : 'Tạo Voucher Khuyến Mãi Mới'}
            </h2>
            <p className="text-sm text-[#737373]">
              Voucher do Shop tự tài trợ, giúp tăng trưởng doanh thu và tri ân khách hàng
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 text-[#737373] hover:text-[#222222] hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
        >
          <Icon name="close" className="size-5" />
        </button>
      </div>

      {/* Form Body */}
      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm flex items-center gap-2">
            <Icon name="error" className="size-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 1. Basic Info */}
        <div className="space-y-3">
          <h3 className="text-base font-bold text-[#737373] uppercase tracking-wider">
            1. Thông Tin Chiến Dịch
          </h3>
          <div>
            <label className="block text-base font-semibold text-[#222222] mb-1">
              Tên chương trình voucher *
            </label>
            <input
              type="text"
              required
              placeholder="VD: Tri ân khách hàng - Giảm 15% mùa hè"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E] text-[#222222]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-base font-semibold text-[#222222] mb-1">
                Mã Voucher (Code) *
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  placeholder="VD: SHOPWELCOME"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().trim())}
                  className="flex-1 px-3.5 py-2 text-sm font-mono font-bold tracking-wider uppercase bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E] text-[#E46E2E]"
                />
                <button
                  type="button"
                  onClick={handleGenerateCode}
                  className="px-2.5 py-2 text-base font-semibold text-[#5A5A5A] hover:text-[#222222] bg-[#F4F1EA] hover:bg-[#E5E2DA] border border-[#DDD8CE] rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                  title="Tự động tạo mã ngẫu nhiên"
                >
                  <Icon name="autorenew" className="size-4" />
                  <span className="hidden sm:inline">Tạo mã</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-base font-semibold text-[#222222] mb-1">
                Chế độ hiển thị
              </label>
              <select
                value={isPublic ? 'true' : 'false'}
                onChange={(e) => setIsPublic(e.target.value === 'true')}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E] text-[#222222]"
              >
                <option value="true">🌐 Công khai (Hiển thị trên Store &amp; Trang sản phẩm)</option>
                <option value="false">🔒 Riêng tư (Chỉ khách nhập đúng mã mới áp dụng)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-base font-semibold text-[#222222] mb-1">
              Mô tả điều kiện (Tùy chọn)
            </label>
            <textarea
              rows={2}
              placeholder="Mô tả tóm tắt điều kiện để hiển thị cho người mua..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E] text-[#222222]"
            />
          </div>
        </div>

        {/* 2. Scope Configuration (SHOP_ALL vs SHOP_PRODUCT) */}
        <div className="space-y-3 pt-2 border-t border-[#E5E2DA]">
          <h3 className="text-base font-bold text-[#737373] uppercase tracking-wider">
            2. Phạm Vi Áp Dụng
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label
              className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                scopeType === 'SHOP_ALL'
                  ? 'border-[#E46E2E] bg-orange-50/50 shadow-xs'
                  : 'border-[#E5E2DA] hover:border-[#D1CDC3] bg-white'
              }`}
            >
              <input
                type="radio"
                name="scopeType"
                value="SHOP_ALL"
                checked={scopeType === 'SHOP_ALL'}
                onChange={() => setScopeType('SHOP_ALL')}
                className="mt-0.5 accent-[#E46E2E]"
              />
              <div>
                <div className="text-base font-bold text-[#222222] flex items-center gap-1.5">
                  <Icon name="storefront" className="size-4 text-[#E46E2E]" />
                  <span>Toàn bộ Cửa hàng</span>
                </div>
                <p className="text-[13px] text-[#737373] mt-0.5">
                  Áp dụng cho mọi sản phẩm đang được bày bán trong gian hàng của bạn.
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                scopeType === 'SHOP_PRODUCT'
                  ? 'border-[#E46E2E] bg-orange-50/50 shadow-xs'
                  : 'border-[#E5E2DA] hover:border-[#D1CDC3] bg-white'
              }`}
            >
              <input
                type="radio"
                name="scopeType"
                value="SHOP_PRODUCT"
                checked={scopeType === 'SHOP_PRODUCT'}
                onChange={() => setScopeType('SHOP_PRODUCT')}
                className="mt-0.5 accent-[#E46E2E]"
              />
              <div>
                <div className="text-base font-bold text-[#222222] flex items-center gap-1.5">
                  <Icon name="inventory_2" className="size-4 text-[#E46E2E]" />
                  <span>Sản phẩm cụ thể</span>
                </div>
                <p className="text-[13px] text-[#737373] mt-0.5">
                  Chỉ áp dụng cho các sản phẩm mục tiêu do bạn lựa chọn.
                </p>
              </div>
            </label>
          </div>

          {/* Product Selector when SHOP_PRODUCT */}
          {scopeType === 'SHOP_PRODUCT' && (
            <div className="p-3.5 bg-orange-50/30 border border-orange-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-base font-bold text-orange-950">
                  Chọn sản phẩm áp dụng ({selectedProducts.length} đã chọn)
                </span>
                <span className="text-[13px] text-[#737373]">
                  {availableProducts.length} sản phẩm khả dụng
                </span>
              </div>

              {/* Selected Products Chips */}
              {selectedProducts.length > 0 && (
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1 bg-white border border-orange-200 rounded-lg">
                  {selectedProducts.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-sm font-medium bg-orange-100 text-[#CE5E20] rounded-md"
                    >
                      <span className="truncate max-w-[180px]">{p.name}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveProduct(p.id)}
                        className="hover:text-red-700 transition-colors cursor-pointer"
                      >
                        <Icon name="close" className="size-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {/* Search input for products */}
              <div className="relative">
                <Icon name="search" className="size-4 absolute left-3 top-2.5 text-[#737373]" />
                <input
                  type="text"
                  placeholder="Tìm theo tên sản phẩm hoặc SKU..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E]"
                />
              </div>

              {/* Product List Picker */}
              <div className="max-h-40 overflow-y-auto border border-[#E5E2DA] rounded-lg bg-white divide-y divide-gray-100">
                {isLoadingProducts ? (
                  <div className="p-4 text-center text-sm text-[#737373]">Đang tải danh sách sản phẩm...</div>
                ) : filteredAvailableProducts.length === 0 ? (
                  <div className="p-4 text-center text-sm text-[#737373]">Không tìm thấy sản phẩm phù hợp.</div>
                ) : (
                  filteredAvailableProducts.map((prod) => {
                    const isSelected = selectedProducts.some((p) => p.id === prod.id)
                    return (
                      <div
                        key={prod.id}
                        onClick={() => handleToggleProduct(prod)}
                        className={`flex items-center justify-between p-2.5 text-sm hover:bg-orange-50/50 cursor-pointer transition-colors ${
                          isSelected ? 'bg-orange-50/80' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {}}
                            className="accent-[#E46E2E] rounded cursor-pointer"
                          />
                          <img
                            src={prod.image}
                            alt={prod.name}
                            className="w-7 h-7 rounded object-cover border border-gray-200"
                          />
                          <div className="truncate">
                            <p className="font-medium text-[#222222] truncate">{prod.name}</p>
                            <p className="text-sm text-[#737373]">{prod.sku} • Kho: {prod.stock}</p>
                          </div>
                        </div>
                        <span className="font-semibold text-[#E46E2E] shrink-0 ml-2">
                          {formatVND(prod.price)}
                        </span>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* 3. Discount Setup & Safety Guardrail */}
        <div className="space-y-3 pt-2 border-t border-[#E5E2DA]">
          <h3 className="text-base font-bold text-[#737373] uppercase tracking-wider">
            3. Thiết Lập Mức Giảm &amp; Ngưỡng Đơn Hàng (VNĐ)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-base font-semibold text-[#222222] mb-1">
                Hình thức giảm giá *
              </label>
              <select
                value={discountType}
                onChange={(e) => {
                  const nextType = e.target.value
                  setDiscountType(nextType)
                  if (nextType === 'FIXED_AMOUNT' && discountValue === '15') {
                    setDiscountValue('50000')
                  } else if (nextType === 'PERCENTAGE' && discountValue === '50000') {
                    setDiscountValue('15')
                  }
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E] text-[#222222]"
              >
                <option value="PERCENTAGE">Giảm theo phần trăm (% OFF)</option>
                <option value="FIXED_AMOUNT">Giảm số tiền cố định (VNĐ Flat OFF)</option>
              </select>
            </div>

            <div>
              <label className="block text-base font-semibold text-[#222222] mb-1">
                Mức giảm {discountType === 'PERCENTAGE' ? '(%)' : '(VNĐ)'} *
              </label>
              <input
                type="number"
                min="1"
                required
                placeholder={discountType === 'PERCENTAGE' ? 'e.g. 15' : 'e.g. 50000'}
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="w-full px-3.5 py-2 text-base font-bold text-[#E46E2E] bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E]"
              />
            </div>
          </div>

          {/* High discount safety alert */}
          {isHighDiscountWarning && (
            <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-sm flex items-center gap-2">
              <Icon name="warning" className="size-4 shrink-0 text-amber-600" />
              <span>
                <strong>Cảnh báo an toàn:</strong> Mức giảm vượt quá <strong>50%</strong>. Hãy đảm bảo bạn đã tính toán kỹ để tránh rủi ro lỗ chi phí hàng bán!
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-base font-semibold text-[#222222] mb-1">
                Đơn tối thiểu (Min Spend VNĐ)
              </label>
              <input
                type="number"
                min="0"
                step="1000"
                placeholder="e.g. 200000"
                value={minOrderValue}
                onChange={(e) => setMinOrderValue(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E]"
              />
            </div>

            {discountType === 'PERCENTAGE' && (
              <div>
                <label className="block text-base font-semibold text-[#222222] mb-1">
                  Giảm tối đa (Max Cap VNĐ)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  placeholder="e.g. 100000 (Để trống nếu không giới hạn)"
                  value={maxDiscountAmount}
                  onChange={(e) => setMaxDiscountAmount(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E]"
                />
              </div>
            )}
          </div>
        </div>

        {/* 4. Limits & Validity Period */}
        <div className="space-y-3 pt-2 border-t border-[#E5E2DA]">
          <h3 className="text-base font-bold text-[#737373] uppercase tracking-wider">
            4. Giới Hạn &amp; Thời Hạn Hiệu Lực
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-base font-semibold text-[#222222] mb-1">
                Tổng lượt dùng tối đa *
              </label>
              <input
                type="number"
                min="1"
                required
                placeholder="e.g. 200"
                value={usageLimitTotal}
                onChange={(e) => setUsageLimitTotal(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E]"
              />
            </div>

            <div>
              <label className="block text-base font-semibold text-[#222222] mb-1">
                Lượt dùng tối đa mỗi khách *
              </label>
              <input
                type="number"
                min="1"
                required
                placeholder="e.g. 1"
                value={usageLimitPerUser}
                onChange={(e) => setUsageLimitPerUser(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-base font-semibold text-[#222222] mb-1">
                Ngày bắt đầu *
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E]"
              />
            </div>

            <div>
              <label className="block text-base font-semibold text-[#222222] mb-1">
                Ngày kết thúc *
              </label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E]"
              />
            </div>
          </div>
        </div>
      </form>

      {/* Footer actions */}
      <div className="px-6 py-4 border-t border-[#E5E2DA] bg-[#FAF9F5] flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-base font-semibold text-[#5A5A5A] hover:text-[#222222] bg-white border border-[#E5E2DA] rounded-xl transition-colors cursor-pointer"
        >
          Hủy Bỏ
        </button>
        <button
          type="button"
          onClick={handleSubmit}
          className="px-5 py-2 text-base font-bold text-white bg-[#E46E2E] hover:bg-[#CE5E20] rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
        >
          <Icon name="check" className="size-4" />
          <span>{isEdit ? 'Lưu Thay Đổi' : 'Xác Nhận Tạo Voucher'}</span>
        </button>
      </div>
    </div>
  )
}

export default function CreateSellerPromotionModal({
  isOpen,
  onClose,
  promoToEdit,
  onSavePromotion,
}) {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <SellerPromotionForm
        key={promoToEdit?.id || 'new-seller-promo'}
        onClose={onClose}
        promoToEdit={promoToEdit}
        onSavePromotion={onSavePromotion}
      />
    </div>
  )
}
