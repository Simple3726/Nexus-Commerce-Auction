import { useState, useEffect } from 'react'
import { formatVND, formatPriceInput, parsePriceTyping, parseVNDAmount } from '../../../utils/currency'
import { formatToDDMMYYYY } from '../../../utils/date'
import VietnameseDateInput from '../../common/VietnameseDateInput'
import { Button, Input, Label, Select } from '../../ui'

const DISCOUNT_TYPE_OPTIONS = [
  { value: 'PERCENTAGE', label: 'Giảm theo phần trăm (%)' },
  { value: 'FIXED', label: 'Giảm số tiền cố định (VNĐ)' },
]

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
    const raw =
      promoToEdit?.maxCapValue ??
      promoToEdit?.max_cap ??
      (promoToEdit?.maxCap?.toLowerCase().includes('không') ? '' : '50000')
    const parsed = parseVNDAmount(raw)
    return parsed > 0 ? formatPriceInput(parsed, 'VND') : ''
  })
  const [limit, setLimit] = useState(promoToEdit?.limit ? String(promoToEdit.limit) : '1000')
  const [startDate, setStartDate] = useState(
    promoToEdit?.startDate || new Date().toISOString().slice(0, 10)
  )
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
    const valNum =
      discountType === 'PERCENTAGE'
        ? parseFloat(discountValue) || 0
        : parseVNDAmount(discountValue)
    const limitNum = parseInt(String(limit).replace(/\D/g, ''), 10) || 1000
    const minSpendNum = parseVNDAmount(minSpend)
    const maxCapNum = maxCap ? parseVNDAmount(maxCap) || null : null

    const label =
      discountType === 'PERCENTAGE' ? `Giảm ${valNum}%` : `Giảm ${formatVND(valNum)}`

    const newPromo = {
      id: promoToEdit ? promoToEdit.id : `promo-${Date.now()}`,
      code: cleanCode,
      name: name.trim(),
      description: description.trim() || 'Voucher ưu đãi áp dụng toàn sàn NEXUS.',
      scope: 'GLOBAL',
      scopeBadge: 'Toàn sàn',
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
      dateRange: `${formatToDDMMYYYY(startDate)} – ${formatToDDMMYYYY(endDate)}`,
      startDate,
      endDate,
      timeStatus: promoToEdit?.status === 'PAUSED' ? 'Đang tạm dừng' : 'Đang hoạt động',
      timeColor:
        promoToEdit?.status === 'PAUSED'
          ? 'text-amber-700 font-medium'
          : 'text-emerald-700 font-medium',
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
        <Label htmlFor="promo-name-input" className="text-xs font-semibold text-[#222222] mb-1">
          Tên chiến dịch Voucher (Toàn sàn) <span className="text-rose-600" aria-hidden="true">*</span>
        </Label>
        <Input
          id="promo-name-input"
          type="text"
          required
          placeholder="VD: Flash Sale Toàn Sàn NEXUS - Giảm 20%"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-9 px-3.5 text-xs bg-[#FAF9F5] border-[#E5E5E0] text-[#222222]"
        />
      </div>

      <div>
        <Label htmlFor="promo-code-input" className="text-xs font-semibold text-[#222222] mb-1">
          Mã Khuyến Mãi <span className="text-rose-600" aria-hidden="true">*</span>
        </Label>
        <div className="flex gap-2">
          <Input
            id="promo-code-input"
            type="text"
            required
            placeholder="VD: NEXUS20"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().trim())}
            className="h-9 flex-1 px-3.5 text-xs font-mono tabular-nums font-bold tracking-wider uppercase bg-[#FAF9F5] border-[#E5E5E0] text-[#E46E2E]"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleGenerateCode}
            aria-label="Tự động tạo mã khuyến mãi ngẫu nhiên"
            title="Tự động tạo mã ngẫu nhiên"
            className="h-9 px-3 text-xs font-semibold text-[#434343] hover:text-[#222222] bg-[#FAF9F5] border-[#E5E5E0] gap-1 shrink-0"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              autorenew
            </span>
            <span>Tạo mã</span>
          </Button>
        </div>
      </div>

      {/* 2. Loại giảm giá & Mức giảm */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E5E5E0]">
        <div>
          <Label htmlFor="promo-discount-type-select" className="text-xs font-semibold text-[#222222] mb-1">
            Hình thức giảm giá <span className="text-rose-600" aria-hidden="true">*</span>
          </Label>
          <Select
            id="promo-discount-type-select"
            ariaLabel="Hình thức giảm giá"
            value={discountType}
            options={DISCOUNT_TYPE_OPTIONS}
            searchable={false}
            size="sm"
            onValueChange={(nextType) => {
              setDiscountType(nextType)
              if (nextType === 'FIXED') {
                setDiscountValue('50.000')
              } else {
                setDiscountValue('20')
              }
            }}
            triggerClassName="bg-[#FAF9F5] border-[#E5E5E0] text-xs text-[#222222]"
          />
        </div>

        <div>
          <Label htmlFor="promo-discount-value-input" className="text-xs font-semibold text-[#222222] mb-1">
            Mức giảm {discountType === 'PERCENTAGE' ? '(%)' : '(VNĐ)'}{' '}
            <span className="text-rose-600" aria-hidden="true">*</span>
          </Label>
          {discountType === 'PERCENTAGE' ? (
            <Input
              id="promo-discount-value-input"
              type="number"
              min="1"
              max="100"
              required
              placeholder="Ví dụ: 20"
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="h-9 px-3.5 text-xs font-bold tabular-nums text-[#E46E2E] bg-[#FAF9F5] border-[#E5E5E0]"
            />
          ) : (
            <Input
              id="promo-discount-value-input"
              type="text"
              inputMode="numeric"
              required
              placeholder="Ví dụ: 50.000"
              value={discountValue}
              onChange={(e) => {
                const { displayStr } = parsePriceTyping(e.target.value, 'VND')
                setDiscountValue(displayStr)
              }}
              className="h-9 px-3.5 text-xs font-bold tabular-nums text-[#E46E2E] bg-[#FAF9F5] border-[#E5E5E0]"
            />
          )}
          {discountType === 'FIXED' && parseVNDAmount(discountValue) > 0 && (
            <p className="text-[11px] text-[#525252] mt-1 tabular-nums">
              Giảm trực tiếp: {formatVND(discountValue)}
            </p>
          )}
        </div>
      </div>

      {/* 3. Đơn tối thiểu & Mức giảm tối đa */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <Label htmlFor="promo-min-spend-input" className="text-xs font-semibold text-[#222222] mb-1">
            Giá trị đơn tối thiểu (VNĐ)
          </Label>
          <Input
            id="promo-min-spend-input"
            type="text"
            inputMode="numeric"
            placeholder="VD: 200.000"
            value={minSpend}
            onChange={(e) => {
              const { displayStr } = parsePriceTyping(e.target.value, 'VND')
              setMinSpend(displayStr)
            }}
            className="h-9 px-3.5 text-xs tabular-nums bg-[#FAF9F5] border-[#E5E5E0] text-[#222222]"
          />
          {parseVNDAmount(minSpend) > 0 && (
            <p className="text-[11px] text-[#525252] mt-1 tabular-nums">
              Áp dụng từ: {formatVND(minSpend)}
            </p>
          )}
        </div>

        {discountType === 'PERCENTAGE' ? (
          <div>
            <Label htmlFor="promo-max-cap-input" className="text-xs font-semibold text-[#222222] mb-1">
              Mức giảm tối đa (VNĐ)
            </Label>
            <Input
              id="promo-max-cap-input"
              type="text"
              inputMode="numeric"
              placeholder="VD: 100.000 (Để trống nếu không giới hạn)"
              value={maxCap}
              onChange={(e) => {
                const { displayStr } = parsePriceTyping(e.target.value, 'VND')
                setMaxCap(displayStr)
              }}
              className="h-9 px-3.5 text-xs tabular-nums bg-[#FAF9F5] border-[#E5E5E0] text-[#222222]"
            />
            {parseVNDAmount(maxCap) > 0 && (
              <p className="text-[11px] text-[#525252] mt-1 tabular-nums">
                Tối đa: {formatVND(maxCap)}
              </p>
            )}
          </div>
        ) : (
          <div>
            <span className="block text-xs font-semibold text-[#222222] mb-1">
              Phạm vi áp dụng
            </span>
            <div className="h-9 px-3.5 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-xl text-[#434343] flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[18px] text-[#E46E2E]" aria-hidden="true">
                public
              </span>
              <span>Áp dụng toàn bộ sàn NEXUS</span>
            </div>
          </div>
        )}
      </div>

      {/* 4. Thời hạn hiệu lực & Lượt phát hành */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E5E5E0]">
        <div>
          <span className="block text-xs font-semibold text-[#222222] mb-1">
            Ngày bắt đầu <span className="text-rose-600" aria-hidden="true">*</span>
          </span>
          <VietnameseDateInput
            required
            value={startDate}
            onChange={setStartDate}
          />
        </div>

        <div>
          <span className="block text-xs font-semibold text-[#222222] mb-1">
            Ngày kết thúc <span className="text-rose-600" aria-hidden="true">*</span>
          </span>
          <VietnameseDateInput
            required
            min={startDate}
            value={endDate}
            onChange={setEndDate}
          />
        </div>

        <div>
          <Label htmlFor="promo-limit-input" className="text-xs font-semibold text-[#222222] mb-1">
            Tổng lượt phát hành <span className="text-rose-600" aria-hidden="true">*</span>
          </Label>
          <Input
            id="promo-limit-input"
            type="number"
            min="1"
            required
            placeholder="VD: 1000"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            className="h-9 px-3 text-xs tabular-nums bg-[#FAF9F5] border-[#E5E5E0] text-[#222222]"
          />
        </div>
      </div>

      {/* Ghi chú */}
      <div>
        <Label htmlFor="promo-description-input" className="text-xs font-semibold text-[#222222] mb-1">
          Mô tả điều kiện (Tùy chọn)
        </Label>
        <Input
          id="promo-description-input"
          type="text"
          placeholder="VD: Giảm 20% cho mọi đơn hàng mua trên sàn NEXUS"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="h-9 px-3.5 text-xs bg-[#FAF9F5] border-[#E5E5E0] text-[#222222]"
        />
      </div>

      {/* Modal Actions */}
      <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#E5E5E0]">
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Hủy bỏ
        </Button>
        <Button type="submit" variant="brand" size="sm" className="px-5">
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            {promoToEdit ? 'save' : 'add'}
          </span>
          <span>{promoToEdit ? 'Lưu thay đổi' : 'Xác Nhận Tạo Voucher'}</span>
        </Button>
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
  useEffect(() => {
    if (!isOpen) return undefined
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 font-nimbus"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
      aria-modal="true"
      aria-labelledby="create-promotion-modal-title"
      role="dialog"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[92vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5] shrink-0">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E]" aria-hidden="true">
              confirmation_number
            </span>
            <h2
              id="create-promotion-modal-title"
              style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
              className="text-base font-bold text-[#222222]"
            >
              {promoToEdit ? 'Chỉnh sửa Voucher Toàn Sàn' : 'Tạo mới Voucher Toàn Sàn'}
            </h2>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="w-8 h-8 text-[#525252] hover:text-[#222222] hover:bg-gray-100 rounded-lg"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </Button>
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
