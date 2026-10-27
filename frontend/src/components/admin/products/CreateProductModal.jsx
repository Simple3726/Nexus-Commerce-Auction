import { useState, useMemo } from 'react'

export default function CreateProductModal({
  isOpen,
  onClose,
  onSave,
  initialCategory,
  productToEdit,
}) {
  const categoryOptions = useMemo(() => {
    const defaults = [
      'Electronics & Studio Audio',
      'Audio & Headphones',
      'Noise Cancelling Over-Ear',
      'Studio In-Ear Monitors',
      'Computing & Laptops',
      'Gaming Laptops & Rigs',
      'Mechanical Keyboards & Peripherals',
      'Antiques & Rare Collectibles',
      'Vintage Cameras & Optics',
      '35mm Mechanical Rangefinders',
      'Horology & Luxury Watches',
      'Automatic Chronographs',
      'Seasonal Clearance & Overstock',
      'Collectibles & Optics',
      'Computing & Peripherals',
      'Fashion & Leather Goods',
      'Collectibles & Streetwear',
      'Electronics & Drones',
    ]
    try {
      const saved = localStorage.getItem('nexus_admin_categories')
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed)) {
          const names = []
          const collectNames = (nodes) => {
            nodes.forEach((n) => {
              if (n.name) names.push(n.name)
              if (n.children && n.children.length > 0) collectNames(n.children)
            })
          }
          collectNames(parsed)
          if (names.length > 0) {
            return Array.from(new Set([...names, ...defaults]))
          }
        }
      }
    } catch {
      // ignore
    }
    return defaults
  }, [])

  const [formData, setFormData] = useState(() => ({
    title: productToEdit?.title || '',
    sku: productToEdit?.sku || `SKU-${Math.floor(10000 + Math.random() * 90000)}`,
    category: productToEdit?.category || initialCategory || 'Electronics & Studio Audio',
    type: productToEdit?.type || 'fixed',
    price: productToEdit?.price != null ? String(productToEdit.price) : '',
    stock: productToEdit?.stock != null ? String(productToEdit.stock) : '1',
    sellerName: productToEdit?.seller?.name || 'Nexus Global Partner',
    sellerHandle: productToEdit?.seller?.handle || '@nexus_partner',
    sellerTier: productToEdit?.seller?.tier || 'Merchant',
    image:
      productToEdit?.image ||
      'https://lh3.googleusercontent.com/aida-public/AB6AXuAvxuxGyuYWjeIOa9QSsFsNXZ9-hxyGvwjCpt41MydRpV0U_Sjy2k5sF4aSVqcmuQCHLmjZYiyLHqnMCdhbV-DrfOUXdiOiLk_vr3KufUo5a-IZR8fi1WSmIkIJaIwDcP_9pTnPUVP7g1-PDsQ_fXBJqKOpUcYANtj8yFQ_I2GdVnqDF_a2wI3AcGgdi4Ccjiw5uJtABFV7r-fCFDrLK3pywgcNNIjEBjsB3o-lgormEkHjkoBDZzse',
    description: productToEdit?.description || '',
  }))

  if (!isOpen) return null

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!formData.title.trim()) return

    const priceNum = parseFloat(formData.price) || 0
    const newProduct = {
      ...(productToEdit || {}),
      id: productToEdit?.id || `prod-${Date.now()}`,
      title: formData.title,
      sku: formData.sku,
      image: formData.image,
      seller: {
        ...(productToEdit?.seller || {}),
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
          ? (productToEdit?.lotLabel ? `Current Bid • ${productToEdit.lotLabel}` : 'Starting Bid • 1 Lot')
          : `${formData.stock} in stock`,
      status: productToEdit?.status || 'active',
      statusLabel: productToEdit?.statusLabel || 'ACTIVE',
      type: formData.type,
      typeLabel: formData.type === 'auction' ? 'Auction' : 'Fixed Price',
      stock: parseInt(formData.stock, 10) || 1,
      description: formData.description || 'Enterprise catalog listing',
    }

    onSave(newProduct, Boolean(productToEdit))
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
              {productToEdit ? 'edit_note' : 'add_circle'}
            </span>
            <h2 className="text-base font-bold text-[#222222]">
              {productToEdit ? 'Edit Catalog Product' : 'Register New Catalog Product'}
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
                {formData.category && !categoryOptions.includes(formData.category) && (
                  <option value={formData.category}>{formData.category}</option>
                )}
                {categoryOptions.map((catName) => (
                  <option key={catName} value={catName}>
                    {catName}
                  </option>
                ))}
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
              {productToEdit ? 'Save Changes' : 'Save Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
