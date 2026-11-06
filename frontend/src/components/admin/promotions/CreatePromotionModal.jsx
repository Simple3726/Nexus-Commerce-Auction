import { useState } from 'react'
import { formatVND, formatPriceInput, parsePriceTyping, parseVNDAmount } from '../../../utils/currency'

function PromotionForm({ promoToEdit, onSavePromotion, onClose }) {
  const [code, setCode] = useState(promoToEdit?.code || '')
  const [name, setName] = useState(promoToEdit?.name || '')
  const [description, setDescription] = useState(promoToEdit?.description || '')

  const [discountType, setDiscountType] = useState(
    promoToEdit?.discountType || 'PERCENTAGE'
  )
  const [discountValue, setDiscountValue] = useState(() => {
    if (promoToEdit?.discountValue !== undefined && promoToEdit?.discountValue !== null) {
      return promoToEdit.discountType === 'FIXED'
        ? formatPriceInput(promoToEdit.discountValue, 'VND')
        : String(promoToEdit.discountValue)
    }
    return promoToEdit?.discountType === 'FIXED' ? '50.000' : '20'
  })

  const [minSpend, setMinSpend] = useState(() => {
    const raw = promoToEdit?.minSpendValue ?? promoToEdit?.min_spend ?? '200000'
    return formatPriceInput(parseVNDAmount(raw) || 200000, 'VND')
  })
  const [maxCap, setMaxCap] = useState(() => {
    const raw = promoToEdit?.maxCapValue ?? promoToEdit?.max_cap ?? (promoToEdit?.maxCap?.toLowerCase().includes('không') ? '' : '50000')
    const parsed = parseVNDAmount(raw)
    return parsed > 0 ? formatPriceInput(parsed, 'VND') : ''
  })
  const [limit, setLimit] = useState(promoToEdit?.limit ? String(promoToEdit.limit) : '1000')
  const [startDate, setStartDate] = useState(promoToEdit?.startDate || new Date().toISOString().slice(0, 10))
  const [endDate, setEndDate] = useState(() => {
    if (promoToEdit?.endDate) return promoToEdit.endDate
    const d = new Date()
    d.setDate(d.getDate() + 30)
    return d.toISOString().slice(0, 10)
  })

  // Generate random code helper
  const handleGenerateCode = () => {
    const randomHex = Math.random().toString(36).substring(2, 6).toUpperCase()
    setCode(`NEXUS_${randomHex}`)
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!code.trim() || !name.trim()) return

    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '_')
    const valNum = discountType === 'PERCENTAGE'
      ? parseFloat(discountValue) || 0
      : parseVNDAmount(discountValue)
    const limitNum = parseInt(String(limit).replace(/\D/g, ''), 10) || 1000
    const minSpendNum = parseVNDAmount(minSpend)
    const maxCapNum = maxCap ? parseVNDAmount(maxCap) || null : null

    const label = discountType === 'PERCENTAGE' ? `${valNum}% OFF` : `${formatVND(valNum)} Flat OFF`

    const newPromo = {
      id: promoToEdit ? promoToEdit.id : `promo-${Date.now()}`,
      code: cleanCode,
      name: name.trim(),
      description: description.trim() || 'Voucher ưu đãi áp dụng toàn sàn Nexus.',
      scope: 'GLOBAL',
      scopeBadge: 'Sitewide',
      discountType,
      discountValue: valNum,
      discountLabel: label,
      minSpend: formatVND(minSpendNum),
      minSpendValue: minSpendNum,
      maxCap: maxCapNum ? formatVND(maxCapNum) : 'Không giới hạn',
      maxCapValue: maxCapNum,
      used: promoToEdit ? promoToEdit.used : 0,
      limit: limitNum,
      usagePct: promoToEdit ? promoToEdit.usagePct : 0.0,
      usageRule: '1 lần/tài khoản',
      dateRange: `${startDate} – ${endDate}`,
      startDate,
      endDate,
      timeStatus: promoToEdit?.status === 'PAUSED' ? 'Đang tạm dừng' : 'Đang hoạt động',
      timeColor: promoToEdit?.status === 'PAUSED' ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium',
      status: promoToEdit ? promoToEdit.status : 'ACTIVE',
      audience: 'all',
      targetAudience: 'Tất cả khách hàng toàn sàn',
      categories: ['Tất cả Danh mục Toàn sàn'],
    }

    onSavePromotion(newPromo, Boolean(promoToEdit))
    onClose()
  }

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1 max-h-[82vh]">
      {/* 1. Tên chiến dịch & Mã voucher */}
      <div>
        <label className="block text-xs font-semibold text-[#222222] mb-1">
          Tên chiến dịch Voucher (Toàn sàn) *
        </label>
        <input
          type="text"
          required
          placeholder="VD: Flash Sale Toàn Sàn NEXUS - Giảm 20%"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full px-3.5 py-2 text-xs bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#E46E2E] text-[#222222]"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-[#222222] mb-1">
          Mã Voucher (Promo Code) *
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            required
            placeholder="VD: NEXUS20"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().trim())}
            className="flex-1 px-3.5 py-2 text-xs font-mono font-bold tracking-wider uppercase bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#E46E2E] text-[#E46E2E]"
          />
          <button
            type="button"
            onClick={handleGenerateCode}
            className="px-3 py-2 text-xs font-semibold text-[#5A5A5A] hover:text-[#222222] bg-[#FAF9F5] hover:bg-[#E5E2DA] border border-[#DDD8CE] rounded-lg transition-colors cursor-pointer flex items-center gap-1"
            title="Tự động tạo mã ngẫu nhiên"
          >
            <span className="material-symbols-outlined text-[16px]">autorenew</span>
            <span>Tạo mã</span>
          </button>
        </div>
      </div>

      {/* 2. Loại giảm giá & Mức giảm */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E5E5E0]">
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Hình thức giảm giá *
          </label>
          <select
            value={discountType}
            onChange={(e) => {
              const nextType = e.target.value
              setDiscountType(nextType)
              if (nextType === 'FIXED') {
                setDiscountValue('50.000')
              } else {
                setDiscountValue('20')
              }
            }}
            className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#E46E2E] text-[#222222]"
          >
            <option value="PERCENTAGE">Giảm theo phần trăm (% OFF)</option>
            <option value="FIXED">Giảm số tiền cố định (VNĐ Flat OFF)</option>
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
              placeholder="Ví dụ: 20"
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="w-full px-3.5 py-2 text-xs font-bold text-[#E46E2E] bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#E46E2E]"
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
              className="w-full px-3.5 py-2 text-xs font-bold text-[#E46E2E] bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#E46E2E]"
            />
          )}
          {discountType === 'FIXED' && parseVNDAmount(discountValue) > 0 && (
            <p className="text-[10px] text-[#737373] mt-0.5">Giảm trực tiếp: {formatVND(discountValue)}</p>
          )}
        </div>
      </div>

      {/* 3. Đơn tối thiểu & Mức giảm tối đa */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Đơn tối thiểu (Min Spend VNĐ)
          </label>
          <input
            type="text"
            inputMode="numeric"
            placeholder="VD: 200.000"
            value={minSpend}
            onChange={(e) => {
              const { displayStr } = parsePriceTyping(e.target.value, 'VND')
              setMinSpend(displayStr)
            }}
            className="w-full px-3.5 py-2 text-xs bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#E46E2E]"
          />
          {parseVNDAmount(minSpend) > 0 && (
            <p className="text-[10px] text-[#737373] mt-0.5">Áp dụng từ: {formatVND(minSpend)}</p>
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
              placeholder="VD: 100.000 (Để trống nếu không giới hạn)"
              value={maxCap}
              onChange={(e) => {
                const { displayStr } = parsePriceTyping(e.target.value, 'VND')
                setMaxCap(displayStr)
              }}
              className="w-full px-3.5 py-2 text-xs bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#E46E2E]"
            />
            {parseVNDAmount(maxCap) > 0 && (
              <p className="text-[10px] text-[#737373] mt-0.5">Tối đa: {formatVND(maxCap)}</p>
            )}
          </div>
        ) : (
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1">
              Phạm vi áp dụng
            </label>
            <div className="px-3.5 py-2 text-xs bg-gray-50 border border-[#E5E5E0] rounded-lg text-[#555] flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">public</span>
              <span>Áp dụng toàn bộ sàn NEXUS</span>
            </div>
          </div>
        )}
      </div>

      {/* 4. Thời hạn hiệu lực & Lượt phát hành */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E5E5E0]">
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Ngày bắt đầu *
          </label>
          <input
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#E46E2E]"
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
            className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#E46E2E]"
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
            placeholder="VD: 1000"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#E46E2E]"
          />
        </div>
      </div>

      {/* Ghi chú */}
      <div>
        <label className="block text-xs font-semibold text-[#222222] mb-1">
          Mô tả điều kiện (Tùy chọn)
        </label>
        <input
          type="text"
          placeholder="VD: Giảm 20% cho mọi đơn hàng mua trên sàn NEXUS"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full px-3.5 py-2 text-xs bg-white border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#E46E2E] text-[#222222]"
        />
      </div>

      {/* Modal Actions */}
      <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#E5E5E0]">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-lg text-xs font-medium text-[#434343] hover:text-[#222222] transition-colors cursor-pointer"
        >
          Hủy bỏ
        </button>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#E46E2E] hover:bg-[#d05c1e] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">
            {promoToEdit ? 'save' : 'add'}
          </span>
          <span>{promoToEdit ? 'Lưu thay đổi' : 'Xác Nhận Tạo Voucher'}</span>
        </button>
      </div>
    </form>
  )
}

export default function CreatePromotionModal({
  isOpen,
  onClose,
  onSavePromotion,
  promoToEdit = null,
}) {
  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
    >
      <div className="w-full max-w-xl max-h-[92vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5] shrink-0">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E]">
              confirmation_number
            </span>
            <h2 className="text-base font-bold text-[#222222]">
              {promoToEdit ? 'Chỉnh sửa Voucher Sàn' : 'Tạo mới Voucher Sàn (Platform Voucher)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <PromotionForm
          key={promoToEdit?.id || 'new-promo'}
          promoToEdit={promoToEdit}
          onSavePromotion={onSavePromotion}
          onClose={onClose}
        />
      </div>
    </div>
  )
}
