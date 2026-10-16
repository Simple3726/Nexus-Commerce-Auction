import { useState } from 'react'

function PromotionForm({ promoToEdit, onSavePromotion, onClose }) {
  const [code, setCode] = useState(promoToEdit?.code || '')
  const [name, setName] = useState(promoToEdit?.name || '')
  const [description, setDescription] = useState(promoToEdit?.description || '')
  const [scopeBadge, setScopeBadge] = useState(promoToEdit?.scopeBadge || 'Sitewide')
  const [discountType, setDiscountType] = useState(promoToEdit?.discountType || 'percent')
  const [discountValue, setDiscountValue] = useState(
    promoToEdit
      ? promoToEdit.discountLabel.replace(/[^\d.]/g, '') || '20'
      : '20'
  )
  const [minSpend, setMinSpend] = useState(
    promoToEdit
      ? promoToEdit.minSpend.replace(/[^\d.]/g, '') || '80'
      : '80'
  )
  const [maxCap, setMaxCap] = useState(
    promoToEdit
      ? promoToEdit.maxCap.replace(/[^\d.]/g, '') || '50'
      : '50'
  )
  const [limit, setLimit] = useState(promoToEdit?.limit ? String(promoToEdit.limit) : '5000')
  const [audience, setAudience] = useState(promoToEdit?.audience || 'all')
  const [startDate, setStartDate] = useState('2026-06-01')
  const [endDate, setEndDate] = useState('2026-06-30')

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!code.trim() || !name.trim()) return

    const cleanCode = code.trim().toUpperCase().replace(/\s+/g, '_')
    const valNum = parseFloat(discountValue) || 0
    const limitNum = parseInt(limit, 10) || 1000

    let label
    if (discountType === 'percent') {
      label = `${valNum}% OFF`
    } else if (discountType === 'fixed') {
      label = `$${valNum.toFixed(2)} Flat OFF`
    } else if (discountType === 'shipping') {
      label = 'Free Insured Shipping'
    } else {
      label = `${valNum}% OFF Tiered`
    }

    const newPromo = {
      id: promoToEdit ? promoToEdit.id : `promo-${Date.now()}`,
      code: cleanCode,
      name: name.trim(),
      scopeBadge: scopeBadge || 'Sitewide',
      description: description.trim() || 'Custom promotional discount campaign.',
      discountType,
      discountLabel: label,
      maxCap: maxCap ? `Max Cap: $${parseFloat(maxCap).toFixed(2)}` : 'No Cap',
      minSpend: minSpend ? `Min spend: $${parseFloat(minSpend).toFixed(2)}` : 'Min spend: $0.00',
      used: promoToEdit ? promoToEdit.used : 0,
      limit: limitNum,
      usagePct: promoToEdit ? promoToEdit.usagePct : 0.0,
      usageRule: '1 per account • Device fingerprinted',
      dateRange: `${startDate} – ${endDate}`,
      timeStatus: 'Active campaign',
      timeColor: 'text-emerald-700 font-medium',
      status: promoToEdit ? promoToEdit.status : 'ACTIVE',
      audience,
    }

    onSavePromotion(newPromo, Boolean(promoToEdit))
    onClose()
  }

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
      {/* Promo Code & Campaign Name */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Promo Code *
          </label>
          <input
            type="text"
            required
            placeholder="e.g. SUMMER_2026"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            className="w-full font-mono font-bold tracking-wider px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Campaign Name *
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Summer Festival Extravaganza"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
          />
        </div>
      </div>

      {/* Description */}
      <div>
        <label className="block text-xs font-semibold text-[#222222] mb-1">
          Campaign Description
        </label>
        <textarea
          rows={2}
          placeholder="Brief terms and public promotion description..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
        />
      </div>

      {/* Discount Type & Value */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Discount Type *
          </label>
          <select
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222] cursor-pointer"
          >
            <option value="percent">Percentage Off (%)</option>
            <option value="fixed">Fixed Dollar ($)</option>
            <option value="shipping">Free Shipping</option>
            <option value="tiered">Tiered GMV</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Discount Value {discountType === 'percent' ? '(%)' : '($)'} *
          </label>
          <input
            type="number"
            required
            min="0"
            step="any"
            placeholder={discountType === 'percent' ? '20' : '15.00'}
            value={discountValue}
            onChange={(e) => setDiscountValue(e.target.value)}
            className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Scope Badge
          </label>
          <select
            value={scopeBadge}
            onChange={(e) => setScopeBadge(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222] cursor-pointer"
          >
            <option value="Sitewide">Sitewide</option>
            <option value="Audience: New">Audience: New</option>
            <option value="VIP Tier 3+">VIP Tier 3+</option>
            <option value="Category Specific">Category Specific</option>
            <option value="Electronics">Electronics</option>
            <option value="Logistics Subsidized">Logistics Subsidized</option>
          </select>
        </div>
      </div>

      {/* Financial Guardrails (Min spend, Max Cap, Budget Limit) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Min Spend ($)
          </label>
          <input
            type="number"
            min="0"
            placeholder="80.00"
            value={minSpend}
            onChange={(e) => setMinSpend(e.target.value)}
            className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Max Cap ($)
          </label>
          <input
            type="number"
            min="0"
            placeholder="50.00"
            value={maxCap}
            onChange={(e) => setMaxCap(e.target.value)}
            className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Total Voucher Limit
          </label>
          <input
            type="number"
            min="1"
            placeholder="5000"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
          />
        </div>
      </div>

      {/* Target Audience & Dates */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Target Audience
          </label>
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222] cursor-pointer"
          >
            <option value="all">All Audiences</option>
            <option value="first_time">First-Time Buyers</option>
            <option value="vip">VIP Merchants &amp; Curators</option>
            <option value="reengage">Inactive User Win-Back</option>
            <option value="high_ltv">High-LTV Bidders</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            Start Date
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#222222] mb-1">
            End Date
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
          />
        </div>
      </div>

      {/* Abuse Protection Notice */}
      <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-start gap-2">
        <span className="material-symbols-outlined text-[18px] text-emerald-700 shrink-0 mt-0.5">
          verified_user
        </span>
        <div className="leading-relaxed">
          <strong>Protocol MKT-SEC-04 Active:</strong> Device fingerprinting, sybil detection,
          and promotional escrow reserves automatically apply to this campaign.
        </div>
      </div>

      {/* Modal Actions */}
      <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E5E5E0]">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 rounded-lg text-xs font-medium text-[#434343] hover:text-[#222222] transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#E46E2E] hover:bg-[#d05c1e] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[16px]">
            {promoToEdit ? 'save' : 'add'}
          </span>
          <span>{promoToEdit ? 'Save Changes' : 'Create Promotion'}</span>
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
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5] shrink-0">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E]">
              confirmation_number
            </span>
            <h2 className="text-base font-bold text-[#222222]">
              {promoToEdit ? 'Edit Promotional Campaign' : 'Create New Promotion'}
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
