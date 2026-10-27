import { useState } from 'react'
import Icon from '../../common/Icon'

export function AdjustStockModal({ isOpen, onClose, product, onConfirm }) {
  const [mode, setMode] = useState('ADD') // 'ADD' | 'REMOVE' | 'SET'
  const [quantity, setQuantity] = useState(10)
  const [threshold, setThreshold] = useState(() => product?.lowStockThreshold || 5)
  const [reason, setReason] = useState('New Shipment Received')
  const [notes, setNotes] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (!isOpen || !product) return null

  const currentStock = Number(product.stock) || 0
  const qtyNum = Math.max(0, parseInt(quantity, 10) || 0)

  let calculatedStock = currentStock
  if (mode === 'ADD') {
    calculatedStock = currentStock + qtyNum
  } else if (mode === 'REMOVE') {
    calculatedStock = Math.max(0, currentStock - qtyNum)
  } else if (mode === 'SET') {
    calculatedStock = qtyNum
  }

  const change = calculatedStock - currentStock

  const handleSubmit = async (e) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      await onConfirm({
        productId: product.id,
        newStock: calculatedStock,
        lowStockThreshold: Number(threshold) || 5,
        reason,
        notes,
      })
      onClose()
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white border border-[#E5E2DA] rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E2DA] bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-orange-100 text-[#E46E2E] rounded-lg">
              <Icon name="tune" className="size-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1A1A1A]">Adjust Stock Level</h2>
              <p className="text-xs text-[#666666]">Record stock change with audit reason</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#888888] hover:text-[#1A1A1A] hover:bg-[#EBE8DF] rounded-lg transition-colors cursor-pointer"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Target Product Summary Box */}
          <div className="flex items-center gap-3 p-3 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl">
            <img
              src={
                product.thumbnail ||
                product.images?.[0] ||
                'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=120&q=80'
              }
              alt={product.name}
              className="w-12 h-12 object-cover rounded-lg border border-[#DDD8CE] bg-white shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-xs text-[#1A1A1A] truncate">{product.name}</div>
              <div className="text-[11px] text-[#737373] mt-0.5 font-mono">
                SKU: {product.sku || 'N/A'} • {product.category || 'General'}
              </div>
              <div className="text-[11px] text-[#666666] mt-0.5">
                Current Stock:{' '}
                <span className="font-bold text-[#1A1A1A]">{currentStock} units</span>
              </div>
            </div>
          </div>

          {/* Adjustment Mode Selector */}
          <div>
            <label className="block text-xs font-semibold text-[#333333] mb-1.5">
              Adjustment Type
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setMode('ADD')}
                className={`py-2 px-3 text-xs font-semibold rounded-lg border text-center transition-all cursor-pointer ${
                  mode === 'ADD'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-800 shadow-xs'
                    : 'bg-white border-[#DDD8CE] text-[#555555] hover:bg-[#FAF9F5]'
                }`}
              >
                + Add Units
              </button>
              <button
                type="button"
                onClick={() => setMode('REMOVE')}
                className={`py-2 px-3 text-xs font-semibold rounded-lg border text-center transition-all cursor-pointer ${
                  mode === 'REMOVE'
                    ? 'bg-rose-50 border-rose-500 text-rose-800 shadow-xs'
                    : 'bg-white border-[#DDD8CE] text-[#555555] hover:bg-[#FAF9F5]'
                }`}
              >
                - Deduct Units
              </button>
              <button
                type="button"
                onClick={() => setMode('SET')}
                className={`py-2 px-3 text-xs font-semibold rounded-lg border text-center transition-all cursor-pointer ${
                  mode === 'SET'
                    ? 'bg-orange-50 border-[#E46E2E] text-[#E46E2E] shadow-xs'
                    : 'bg-white border-[#DDD8CE] text-[#555555] hover:bg-[#FAF9F5]'
                }`}
              >
                = Set Exact Count
              </button>
            </div>
          </div>

          {/* Quantity & Threshold inputs */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#333333] mb-1">
                {mode === 'SET' ? 'New Total Units' : 'Quantity to Apply'}
              </label>
              <input
                type="number"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#1A1A1A] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#333333] mb-1">
                Low Stock Threshold
              </label>
              <input
                type="number"
                min="0"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#1A1A1A] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E]"
                title="Trigger warning when stock drops to or below this level"
              />
            </div>
          </div>

          {/* Reason Dropdown */}
          <div>
            <label className="block text-xs font-semibold text-[#333333] mb-1">
              Audit Reason
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#1A1A1A] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E]"
            >
              <option value="New Shipment Received">New Shipment Received (Supplier delivery)</option>
              <option value="Damaged Goods Write-off">Damaged Goods Write-off</option>
              <option value="Inventory Count Audit">Physical Warehouse Count Discrepancy</option>
              <option value="Customer Return Restocked">Customer Return Restocked</option>
              <option value="Promotional Sample / Demo">Promotional Sample / Demo Unit</option>
              <option value="Other Manual Adjustment">Other Manual Adjustment</option>
            </select>
          </div>

          {/* Optional Notes */}
          <div>
            <label className="block text-xs font-semibold text-[#333333] mb-1">
              Internal Warehouse Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Batch #WH-2026-10A, verified by warehouse supervisor..."
              className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#1A1A1A] placeholder-[#999999] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] resize-none"
            />
          </div>

          {/* Resulting Stock Preview Box */}
          <div className="p-3 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl flex items-center justify-between text-xs">
            <span className="text-[#666666]">
              Resulting Stock:{' '}
              <span className="line-through text-[#888888]">{currentStock}</span> →{' '}
              <strong className="text-base font-bold text-[#1A1A1A]">
                {calculatedStock} units
              </strong>
            </span>
            <span
              className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${
                change > 0
                  ? 'bg-emerald-100 text-emerald-800'
                  : change < 0
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-gray-100 text-gray-700'
              }`}
            >
              {change > 0 ? `+${change}` : change} units
            </span>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E5E2DA]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-medium text-[#555555] hover:text-[#1A1A1A] hover:bg-[#FAF9F5] rounded-lg transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition-colors cursor-pointer shadow-xs disabled:opacity-60"
            >
              <Icon name="check" className="size-4" />
              <span>{isSubmitting ? 'Saving...' : 'Confirm Stock Adjustment'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
