import { useState } from 'react'

export default function CreateProductModal({ isOpen, onClose, onSave }) {
  const [formData, setFormData] = useState({
    title: '',
    sku: 'SKU-89210',
    category: 'Electronics & Studio Audio',
    type: 'fixed',
    price: '',
    stock: '1',
    sellerName: 'Nexus Global Partner',
    sellerHandle: '@nexus_partner',
    sellerTier: 'Merchant',
    image:
      'https://lh3.googleusercontent.com/aida-public/AB6AXuAvxuxGyuYWjeIOa9QSsFsNXZ9-hxyGvwjCpt41MydRpV0U_Sjy2k5sF4aSVqcmuQCHLmjZYiyLHqnMCdhbV-DrfOUXdiOiLk_vr3KufUo5a-IZR8fi1WSmIkIJaIwDcP_9pTnPUVP7g1-PDsQ_fXBJqKOpUcYANtj8yFQ_I2GdVnqDF_a2wI3AcGgdi4Ccjiw5uJtABFV7r-fCFDrLK3pywgcNNIjEBjsB3o-lgormEkHjkoBDZzse',
    description: '',
  })

  if (!isOpen) return null

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!formData.title.trim()) return

    const priceNum = parseFloat(formData.price) || 0
    const newProduct = {
      id: `prod-${Date.now()}`,
      title: formData.title,
      sku: formData.sku,
      image: formData.image,
      seller: {
        name: formData.sellerName,
        handle: formData.sellerHandle,
        verified: true,
        tier: formData.sellerTier,
      },
      category: formData.category,
      price: priceNum,
      priceFormatted: `$${priceNum.toFixed(2)}`,
      priceSubText:
        formData.type === 'auction'
          ? 'Starting Bid • 1 Lot'
          : `${formData.stock} in stock`,
      status: 'active',
      statusLabel: 'ACTIVE',
      type: formData.type,
      typeLabel: formData.type === 'auction' ? 'Auction' : 'Fixed Price',
      stock: parseInt(formData.stock, 10) || 1,
      description: formData.description || 'Enterprise catalog listing',
    }

    onSave(newProduct)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
    >
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E]">
              add_circle
            </span>
            <h2 className="text-base font-bold text-[#222222]">
              Register New Catalog Product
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1">
              Product Title *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Vintage Rangefinder 35mm Camera"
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
                <option>Collectibles &amp; Optics</option>
                <option>Electronics &amp; Studio Audio</option>
                <option>Horology &amp; Luxury Watches</option>
                <option>Computing &amp; Peripherals</option>
                <option>Fashion &amp; Leather Goods</option>
                <option>Collectibles &amp; Streetwear</option>
                <option>Electronics &amp; Drones</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Listing Type
              </label>
              <select
                value={formData.type}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, type: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              >
                <option value="fixed">Fixed Price</option>
                <option value="auction">Auction Lot</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Price / Bid ($) *
              </label>
              <input
                type="number"
                step="0.01"
                required
                placeholder="299.00"
                value={formData.price}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, price: e.target.value }))
                }
                className="w-full px-3.5 py-2 text-xs font-mono bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Stock / Units
              </label>
              <input
                type="number"
                min="0"
                value={formData.stock}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, stock: e.target.value }))
                }
                className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#222222] mb-1">
                Seller Entity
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
                Partner Tier
              </label>
              <select
                value={formData.sellerTier}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    sellerTier: e.target.value,
                  }))
                }
                className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222]"
              >
                <option>Tier 1</option>
                <option>Enterprise</option>
                <option>Escrow Bonded</option>
                <option>Merchant</option>
                <option>Artisan</option>
                <option>OEM</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#222222] mb-1">
              Description / Notes
            </label>
            <textarea
              rows={2}
              placeholder="Add product specifications, provenance notes, or escrow conditions..."
              value={formData.description}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  description: e.target.value,
                }))
              }
              className="w-full px-3.5 py-2 text-xs bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg focus:outline-none focus:border-[#222222] text-[#222222] resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E5E5E0]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-[#434343] hover:text-[#222222] hover:bg-gray-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#E46E2E] hover:bg-[#d46123] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">save</span>
              Save Product
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
