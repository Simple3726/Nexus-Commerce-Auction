import { useState } from 'react'
import Icon from '../../common/Icon'
import { formatVND, formatPriceInput, parsePriceTyping, parseVNDAmount } from '../../../utils/currency'

function SellerPromotionForm({ onClose, promoToEdit, onSavePromotion }) {
  const isEdit = Boolean(promoToEdit)

  const [name, setName] = useState(promoToEdit?.name || '')
  const [code, setCode] = useState(promoToEdit?.code || '')
  const [description, setDescription] = useState(promoToEdit?.description || '')
  const [discountType, setDiscountType] = useState(promoToEdit?.discountType || 'PERCENTAGE')
  const [discountValue, setDiscountValue] = useState(() => {
    if (promoToEdit?.discountValue !== undefined && promoToEdit?.discountValue !== null) {
      return promoToEdit.discountType === 'FIXED_AMOUNT'
        ? formatPriceInput(promoToEdit.discountValue, 'VND')
        : String(promoToEdit.discountValue)
    }
    return promoToEdit?.discountType === 'FIXED_AMOUNT' ? '50.000' : '15'
  })
  const [minOrderValue, setMinOrderValue] = useState(() => {
    const val = promoToEdit?.minOrderValue ?? 200000
    return formatPriceInput(val, 'VND')
  })
  const [maxDiscountAmount, setMaxDiscountAmount] = useState(() => {
    if (promoToEdit?.maxDiscountAmount) {
      return formatPriceInput(promoToEdit.maxDiscountAmount, 'VND')
    }
    return ''
  })
  const [usageLimitTotal, setUsageLimitTotal] = useState(
    String(promoToEdit?.usageLimitTotal ?? promoToEdit?.limit ?? 200)
  )
  const [startDate, setStartDate] = useState(
    promoToEdit?.startTime?.slice(0, 10) || new Date().toISOString().slice(0, 10)
  )
  const [endDate, setEndDate] = useState(() => {
    if (promoToEdit?.endTime) return promoToEdit.endTime.slice(0, 10)
    const endD = new Date()
    endD.setDate(endD.getDate() + 30)
    return endD.toISOString().slice(0, 10)
  })
  const [errorMsg, setErrorMsg] = useState('')

  // Generate random promotion code (e.g. SHOPA1B2)
  const handleGenerateCode = () => {
    const prefix = 'SHOP'
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase()
    setCode(`${prefix}${rand}`)
  }

  const numVal = discountType === 'PERCENTAGE'
    ? parseFloat(discountValue) || 0
    : parseVNDAmount(discountValue)
  const isHighDiscountWarning = discountType === 'PERCENTAGE' && numVal > 50

  const numericMinOrder = parseVNDAmount(minOrderValue)
  const numericMaxCap = maxDiscountAmount ? parseVNDAmount(maxDiscountAmount) : null

  const handleSubmit = (e) => {
    e.preventDefault()
    setErrorMsg('')

    if (!name.trim()) {
      setErrorMsg('Vui lòng nhập tên voucher.')
      return
    }
    if (!code.trim()) {
      setErrorMsg('Vui lòng nhập hoặc tạo mã voucher.')
      return
    }

    const payload = {
      id: promoToEdit?.id,
      name: name.trim(),
      code: code.trim().toUpperCase(),
      description: description.trim() || 'Voucher ưu đãi mua sắm tại gian hàng.',
      scopeType: 'SHOP_ALL',
      discountType,
      discountValue: numVal,
      minOrderValue: numericMinOrder,
      maxDiscountAmount: discountType === 'PERCENTAGE' && numericMaxCap ? numericMaxCap : null,
      usageLimitTotal: parseInt(String(usageLimitTotal).replace(/\D/g, ''), 10) || 100,
      usageLimitPerUser: 1,
      isPublic: true,
      status: promoToEdit?.status || 'ACTIVE',
      startTime: `${startDate}T00:00:00Z`,
      endTime: `${endDate}T23:59:59Z`,
      dateRange: `${startDate} đến ${endDate}`,
      targetProducts: [],
    }

    onSavePromotion(payload, isEdit)
  }

  return (
    <div className="bg-white rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-[#E5E2DA] overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-[#E5E2DA] flex items-center justify-between bg-[#FAF9F5]">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-orange-100 text-[#E46E2E] flex items-center justify-center font-bold">
            <Icon name="local_offer" className="size-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#222222]">
              {isEdit ? 'Chỉnh Sửa Voucher Gian Hàng' : 'Tạo Voucher Khuyến Mãi Gian Hàng'}
            </h2>
            <p className="text-xs text-[#737373]">
              Áp dụng giảm trực tiếp theo mã trên tổng đơn hàng của Shop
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
      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-center gap-2">
            <Icon name="error" className="size-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 1. Tên & Mã voucher */}
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Tên chương trình voucher *
          </label>
          <input
            type="text"
            required
            placeholder="VD: Tri ân khách hàng - Giảm 15%"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2 text-xs bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E] text-[#222222]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Mã Voucher (Code) *
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              required
              placeholder="VD: SHOP50K"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().trim())}
              className="flex-1 px-3.5 py-2 text-xs font-mono font-bold tracking-wider uppercase bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E] text-[#E46E2E]"
            />
            <button
              type="button"
              onClick={handleGenerateCode}
              className="px-3 py-2 text-xs font-semibold text-[#5A5A5A] hover:text-[#222222] bg-[#F4F1EA] hover:bg-[#E5E2DA] border border-[#DDD8CE] rounded-lg transition-colors cursor-pointer flex items-center gap-1"
              title="Tự động tạo mã ngẫu nhiên"
            >
              <Icon name="autorenew" className="size-4" />
              <span>Tạo mã</span>
            </button>
          </div>
        </div>

        {/* 2. Loại giảm giá & Mức giảm */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E5E2DA]">
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1">
              Hình thức giảm giá *
            </label>
            <select
              value={discountType}
              onChange={(e) => {
                const nextType = e.target.value
                setDiscountType(nextType)
                if (nextType === 'FIXED_AMOUNT') {
                  setDiscountValue('50.000')
                } else {
                  setDiscountValue('15')
                }
              }}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E] text-[#222222]"
            >
              <option value="PERCENTAGE">Giảm theo phần trăm (% OFF)</option>
              <option value="FIXED_AMOUNT">Giảm số tiền cố định (VNĐ Flat OFF)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1">
              Mức giảm {discountType === 'PERCENTAGE' ? '(%)' : '(VNĐ)'} *
            </label>
            {discountType === 'PERCENTAGE' ? (
              <input
                type="number"
                min="1"
                max="100"
                required
                placeholder="Ví dụ: 15"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                className="w-full px-3.5 py-2 text-xs font-bold text-[#E46E2E] bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E]"
              />
            ) : (
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="Ví dụ: 50.000"
                value={discountValue}
                onChange={(e) => {
                  const { displayStr } = parsePriceTyping(e.target.value, 'VND')
                  setDiscountValue(displayStr)
                }}
                className="w-full px-3.5 py-2 text-xs font-bold text-[#E46E2E] bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E]"
              />
            )}
            {discountType === 'FIXED_AMOUNT' && numVal > 0 && (
              <p className="text-[10px] text-[#737373] mt-0.5">Giảm trực tiếp: {formatVND(numVal)}</p>
            )}
          </div>
        </div>

        {/* Cảnh báo giảm giá sâu */}
        {isHighDiscountWarning && (
          <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs flex items-center gap-2">
            <Icon name="warning" className="size-4 shrink-0 text-amber-600" />
            <span>
              <strong>Lưu ý:</strong> Mức giảm vượt quá <strong>50%</strong>. Hãy đảm bảo bạn đã tính toán chi phí hợp lý.
            </span>
          </div>
        )}

        {/* 3. Đơn tối thiểu & Mức trần tối đa */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1">
              Đơn tối thiểu (Min Spend VNĐ)
            </label>
            <input
              type="text"
              inputMode="numeric"
              placeholder="VD: 200.000"
              value={minOrderValue}
              onChange={(e) => {
                const { displayStr } = parsePriceTyping(e.target.value, 'VND')
                setMinOrderValue(displayStr)
              }}
              className="w-full px-3.5 py-2 text-xs bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E]"
            />
            {numericMinOrder > 0 && (
              <p className="text-[10px] text-[#737373] mt-0.5">Áp dụng từ: {formatVND(numericMinOrder)}</p>
            )}
          </div>

          {discountType === 'PERCENTAGE' ? (
            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Giảm tối đa (Max Cap VNĐ)
              </label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="VD: 80.000 (Để trống nếu không giới hạn)"
                value={maxDiscountAmount}
                onChange={(e) => {
                  const { displayStr } = parsePriceTyping(e.target.value, 'VND')
                  setMaxDiscountAmount(displayStr)
                }}
                className="w-full px-3.5 py-2 text-xs bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E]"
              />
              {numericMaxCap > 0 && (
                <p className="text-[10px] text-[#737373] mt-0.5">Tối đa: {formatVND(numericMaxCap)}</p>
              )}
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Phạm vi áp dụng
              </label>
              <div className="px-3.5 py-2 text-xs bg-gray-50 border border-[#E5E2DA] rounded-lg text-[#555] flex items-center gap-1.5">
                <Icon name="storefront" className="size-4 text-[#E46E2E]" />
                <span>Toàn bộ sản phẩm của Shop</span>
              </div>
            </div>
          )}
        </div>

        {/* 4. Thời hạn hiệu lực & Lượt dùng */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E5E2DA]">
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1">
              Ngày bắt đầu *
            </label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1">
              Ngày kết thúc *
            </label>
            <input
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1">
              Tổng lượt phát hành *
            </label>
            <input
              type="number"
              min="1"
              required
              placeholder="VD: 200"
              value={usageLimitTotal}
              onChange={(e) => setUsageLimitTotal(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E]"
            />
          </div>
        </div>

        {/* Mô tả tóm tắt */}
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Ghi chú điều kiện (Tùy chọn)
          </label>
          <input
            type="text"
            placeholder="VD: Áp dụng cho mọi đơn hàng mua tại Shop"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2 text-xs bg-white border border-[#E5E2DA] rounded-lg focus:outline-none focus:border-[#E46E2E] text-[#222222]"
          />
        </div>
      </form>

      {/* Footer actions */}
      <div className="px-6 py-4 border-t border-[#E5E2DA] bg-[#FAF9F5] flex items-center justify-between">
        <span className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
          <Icon name="check_circle" className="size-3.5" />
          <span>Tạo xong kích hoạt ngay (không cần chờ duyệt)</span>
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-[#5A5A5A] hover:text-[#222222] bg-white border border-[#E5E2DA] rounded-xl transition-colors cursor-pointer"
          >
            Hủy Bỏ
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="px-5 py-2 text-xs font-bold text-white bg-[#E46E2E] hover:bg-[#CE5E20] rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <Icon name="check" className="size-4" />
            <span>{isEdit ? 'Lưu Thay Đổi' : 'Xác Nhận Tạo Voucher'}</span>
          </button>
        </div>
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
