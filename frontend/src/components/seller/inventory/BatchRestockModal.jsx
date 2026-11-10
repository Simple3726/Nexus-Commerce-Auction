import { useState } from 'react'
import Icon from '../../common/Icon'

export function BatchRestockModal({
  isOpen,
  onClose,
  selectedProducts = [],
  onConfirmBatch,
}) {
  const [delta, setDelta] = useState(20)
  const [newThreshold, setNewThreshold] = useState('')
  const [reason, setReason] = useState('Nhập kho hàng loạt từ nhà cung cấp')
  const [notes, setNotes] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (!isOpen) return null

  const targetCount = selectedProducts.length

  const handleSubmit = async (e) => {
    e.preventDefault()
    setIsSubmitting(true)
    try {
      await onConfirmBatch({
        delta: Number(delta) || 0,
        newThreshold: newThreshold !== '' ? Number(newThreshold) : undefined,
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
              <Icon name="layers" className="size-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1A1A1A]">Nhập kho &amp; Điều chỉnh hàng loạt</h2>
              <p className="text-xs text-[#666666]">
                Áp dụng cập nhật số lượng đồng loạt cho {targetCount} mã SKU đã chọn
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ nhập kho hàng loạt"
            className="p-1.5 text-[#888888] hover:text-[#1A1A1A] hover:bg-[#EBE8DF] rounded-lg transition-colors cursor-pointer"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Target SKUs Pills */}
          <div>
            <label className="block text-xs font-semibold text-[#333333] mb-1.5">
              Danh sách mã SKU áp dụng ({targetCount})
            </label>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-2 bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg text-xs">
              {selectedProducts.map((p) => (
                <span
                  key={p.id}
                  className="px-2 py-0.5 bg-white border border-[#DDD8CE] rounded text-[11px] font-mono text-[#444444] truncate max-w-[150px]"
                  title={p.name}
                >
                  {p.sku || p.name}
                </span>
              ))}
            </div>
          </div>

          {/* Quick Preset Buttons */}
          <div>
            <label className="block text-xs font-semibold text-[#333333] mb-1.5">
              Số lượng cộng thêm cho mỗi mã SKU
            </label>
            <div className="flex items-center gap-2 mb-2">
              {[10, 25, 50, 100].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDelta(preset)}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg border text-center transition-all cursor-pointer ${
                    delta === preset
                      ? 'bg-orange-50 border-[#E46E2E] text-[#E46E2E]'
                      : 'bg-[#FAF9F5] border-[#DDD8CE] text-[#555555] hover:bg-white'
                  }`}
                >
                  +{preset}
                </button>
              ))}
            </div>
            <input
              type="number"
              value={delta}
              onChange={(e) => setDelta(e.target.value)}
              placeholder="Hoặc tự nhập số lượng thay đổi..."
              className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#1A1A1A] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E]"
            />
          </div>

          {/* Optional Threshold */}
          <div>
            <label className="block text-xs font-semibold text-[#333333] mb-1">
              Cập nhật ngưỡng cảnh báo sắp hết (Tùy chọn)
            </label>
            <input
              type="number"
              min="0"
              value={newThreshold}
              onChange={(e) => setNewThreshold(e.target.value)}
              placeholder="Để trống nếu giữ nguyên ngưỡng hiện tại..."
              className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#1A1A1A] placeholder-[#999999] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E]"
            />
          </div>

          {/* Reason */}
          <div>
            <label className="block text-xs font-semibold text-[#333333] mb-1">
              Lý do kiểm kê
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#1A1A1A] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E]"
            />
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-[#333333] mb-1">
              Ghi chú kho nội bộ
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mã phiếu giao hàng, số hóa đơn nhà cung cấp..."
              className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#1A1A1A] placeholder-[#999999] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E] resize-none"
            />
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E5E2DA]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-medium text-[#555555] hover:text-[#1A1A1A] hover:bg-[#FAF9F5] rounded-lg transition-colors cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition-colors cursor-pointer shadow-xs disabled:opacity-60"
            >
              <Icon name="check" className="size-4" />
              <span>{isSubmitting ? 'Đang áp dụng...' : `Nhập kho cho ${targetCount} mặt hàng`}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
