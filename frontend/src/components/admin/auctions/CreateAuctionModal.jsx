import { useState } from 'react'

export default function CreateAuctionModal({
  isOpen,
  onClose,
  onSave,
  onSaveAuction,
  isSubmitting = false,
}) {
  const [formData, setFormData] = useState({
    title: '',
    sku: 'HOR-ATH-009',
    category: 'Vintage Horology',
    startPrice: '',
    reservePrice: '',
    durationHours: '48',
    sellerName: 'Geneva Vintage Vault',
    sellerId: '#USR-10492',
    sellerBadge: 'VIP',
    image:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuD58PDbNgMiNbXCmPh_pEU7SGc3npvFDy-agDkPtA1XTenNgIYW9yveax5Zh_3e8UjS33jBhw5GPlY6oY6txRy4rULHwOGDpHKhjOvfdKAyJWM6UuouIsz0m8RNLcq6ZLp-kIj6kfZ1SLK3nbSKpah9BSXLGxAgK-giJqE9o1KuNaB8pywnMk99H-TTV_TUJKDSB08We88EhTkxm-J_pGBmvNtFXEUkiW3tIJIp500IgnZCwAlKn5Z8',
  })

  if (!isOpen) return null

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!formData.title.trim()) return

    const startNum = parseFloat(formData.startPrice) || 0
    const reserveNum = parseFloat(formData.reservePrice) || 0

    const newAuction = {
      id: `auc-${Date.now()}`,
      code: `#AUC-${Math.floor(1000 + Math.random() * 9000)}`,
      sku: formData.sku,
      title: formData.title,
      image: formData.image,
      category: formData.category,
      seller: {
        name: formData.sellerName,
        id: formData.sellerId,
        badge: formData.sellerBadge,
        score: '99.5%',
      },
      currentBid: startNum,
      currentBidFormatted: `$${startNum.toFixed(2)}`,
      bidCount: 0,
      startPriceFormatted: `$${startNum.toFixed(2)}`,
      reserveStatus:
        reserveNum > 0 ? `Reserve: $${reserveNum.toFixed(2)}` : 'No Reserve',
      reserveMet: false,
      timeStatus: `Ends in ${formData.durationHours}h`,
      timeIcon: 'timer',
      timeIconColor: 'text-amber-600',
      dateRange: 'Starts Today • Ends in 2 Days',
      status: 'LIVE',
      statusLabel: 'LIVE',
      bidHistory: [],
    }

    const saveFn = onSaveAuction || onSave
    if (saveFn) saveFn(newAuction)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E]">
              gavel
            </span>
            <h2 className="text-base font-bold text-[#222222]">
              Create Admin Auction Lot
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1">
              Auction Lot Title *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Vintage Chronograph Watch 1968"
              value={formData.title}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, title: e.target.value }))
              }
              className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                SKU Identifier
              </label>
              <input
                type="text"
                value={formData.sku}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, sku: e.target.value }))
                }
                className="w-full px-3.5 py-2 text-xs font-mono bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Category
              </label>
              <select
                value={formData.category}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, category: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              >
                <option>Vintage Horology</option>
                <option>Classic Rangefinders &amp; Optics</option>
                <option>Artisan Keyboards &amp; Computing</option>
                <option>Rare Footwear &amp; Apparel</option>
                <option>First Editions &amp; Manuscripts</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Starting Bid ($) *
              </label>
              <input
                type="number"
                step="0.01"
                required
                placeholder="1000.00"
                value={formData.startPrice}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, startPrice: e.target.value }))
                }
                className="w-full px-3.5 py-2 text-xs font-mono bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Reserve Price ($)
              </label>
              <input
                type="number"
                step="0.01"
                placeholder="2500.00"
                value={formData.reservePrice}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    reservePrice: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 text-xs font-mono bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Duration (Hours)
              </label>
              <select
                value={formData.durationHours}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    durationHours: e.target.value,
                  }))
                }
                className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              >
                <option value="24">24 Hours</option>
                <option value="48">48 Hours</option>
                <option value="72">72 Hours</option>
                <option value="168">7 Days</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Seller / Consignor
              </label>
              <input
                type="text"
                value={formData.sellerName}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    sellerName: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Consignor ID
              </label>
              <input
                type="text"
                value={formData.sellerId}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    sellerId: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 text-xs font-mono bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              />
            </div>
          </div>

          <div className="p-3 bg-[#FAF9F5] border border-[#E5E5E0] rounded-xl text-xs text-[#434343] flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">
              timelapse
            </span>
            <span>
              Anti-sniping protection automatically applies (2-minute rollover).
            </span>
          </div>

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
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#E46E2E] hover:bg-[#d46123] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">{isSubmitting ? 'sync' : 'add_circle'}</span>
              {isSubmitting ? 'Publishing...' : 'Publish Live Lot'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
