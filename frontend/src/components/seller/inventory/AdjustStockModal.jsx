import { useState } from 'react'
import Icon from '../../common/Icon'

export function AdjustStockModal({ isOpen, onClose, product, onConfirm }) {
  const [mode, setMode] = useState('ADD') // 'ADD' | 'REMOVE' | 'SET'
  const [quantity, setQuantity] = useState(10)
  const [reason, setReason] = useState('Nhập lô hàng mới từ nhà cung cấp')
  const [notes, setNotes] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)

  if (!isOpen || !product) return null

  const skuId = product.skuId || product.id
  const currentStock = Number(product.quantityOnHand ?? product.stock) || 0
  const reservedStock = Number(product.quantityReserved) || 0
  const lowStockThreshold = Number(product.lowStockThreshold) || 5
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
    setSubmitError(null)
    try {
      await onConfirm({
        skuId,
        newStock: calculatedStock,
        reason,
        notes,
      })
      onClose()
    } catch (err) {
      setSubmitError(err?.message || 'Không thể lưu điều chỉnh tồn kho. Vui lòng thử lại.')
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
              <h2 className="text-base font-bold text-[#1A1A1A]">Điều chỉnh mức tồn kho</h2>
              <p className="text-xs text-[#666666]">Ghi nhận thay đổi tồn kho kèm lý do kiểm kê</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Đóng cửa sổ điều chỉnh"
            className="p-1.5 text-[#888888] hover:text-[#1A1A1A] hover:bg-[#EBE8DF] rounded-lg transition-colors cursor-pointer disabled:opacity-40"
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
              loading="lazy"
              decoding="async"
            />
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-xs text-[#1A1A1A] truncate">{product.name}</div>
              <div className="text-[11px] text-[#737373] mt-0.5 font-mono">
                SKU: {product.sku || 'Chưa có'} • {product.category || 'Chung'}
              </div>
              <div className="text-[11px] text-[#666666] mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                <span>
                  Tồn thực tế: <strong className="text-[#1A1A1A]">{currentStock}</strong>
                </span>
                <span>
                  Đang giữ: <strong className="text-sky-700">{reservedStock}</strong>
                </span>
                <span>
                  Ngưỡng cảnh báo: <strong className="text-amber-700">≤ {lowStockThreshold}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Adjustment Mode Selector */}
          <div>
            <label className="block text-xs font-semibold text-[#333333] mb-1.5">
              Hình thức điều chỉnh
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
                + Nhập thêm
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
                - Xuất giảm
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
                = Đặt số lượng cụ thể
              </button>
            </div>
          </div>

          {/* Quantity input */}
          <div>
            <label
              htmlFor="adjust-stock-quantity"
              className="block text-xs font-semibold text-[#333333] mb-1"
            >
              {mode === 'SET' ? 'Tổng số lượng mới' : 'Số lượng áp dụng'}
            </label>
            <input
              id="adjust-stock-quantity"
              type="number"
              min="0"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
              className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#1A1A1A] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E]"
            />
          </div>

          {/* Reason Dropdown */}
          <div>
            <label
              htmlFor="adjust-stock-reason"
              className="block text-xs font-semibold text-[#333333] mb-1"
            >
              Lý do kiểm kê
            </label>
            <select
              id="adjust-stock-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#1A1A1A] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E]"
            >
              <option value="Nhập lô hàng mới từ nhà cung cấp">Nhập lô hàng mới từ nhà cung cấp</option>
              <option value="Xuất hủy hàng hư hỏng">Xuất hủy hàng hư hỏng</option>
              <option value="Chênh lệch kiểm kê kho thực tế">Chênh lệch kiểm kê kho thực tế</option>
              <option value="Nhập lại hàng khách hoàn trả">Nhập lại hàng khách hoàn trả</option>
              <option value="Hàng mẫu trưng bày / Khuyến mãi">Hàng mẫu trưng bày / Khuyến mãi</option>
              <option value="Điều chỉnh thủ công khác">Điều chỉnh thủ công khác</option>
            </select>
          </div>

          {/* Optional Notes */}
          <div>
            <label
              htmlFor="adjust-stock-notes"
              className="block text-xs font-semibold text-[#333333] mb-1"
            >
              Ghi chú kho nội bộ (Tùy chọn)
            </label>
            <textarea
              id="adjust-stock-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="VD: Lô nhập #KHO-2026-10A, đã kiểm đếm bởi quản lý kho..."
              className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#1A1A1A] placeholder-[#999999] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] resize-none"
            />
          </div>

          {/* Resulting Stock Preview Box */}
          <div className="p-3 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl flex items-center justify-between text-xs">
            <span className="text-[#666666]">
              Tồn thực tế sau điều chỉnh:{' '}
              <span className="line-through text-[#888888]">{currentStock}</span> →{' '}
              <strong className="text-base font-bold text-[#1A1A1A]">
                {calculatedStock} đơn vị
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
              {change > 0 ? `+${change}` : change} đơn vị
            </span>
          </div>

          {submitError && (
            <div
              role="alert"
              className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-1.5"
            >
              <Icon name="error" className="size-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E5E2DA]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-medium text-[#555555] hover:text-[#1A1A1A] hover:bg-[#FAF9F5] rounded-lg transition-colors cursor-pointer disabled:opacity-40"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition-colors cursor-pointer shadow-xs disabled:opacity-60"
            >
              <Icon name="check" className="size-4" />
              <span>{isSubmitting ? 'Đang lưu...' : 'Xác nhận điều chỉnh kho'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
