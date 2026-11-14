import { useState } from 'react'
import Icon from '../../common/Icon'

export function BatchRestockModal({
  isOpen,
  onClose,
  selectedProducts = [],
  onConfirmBatch,
}) {
  const [delta, setDelta] = useState(20)
  const [reason, setReason] = useState('Nhập kho hàng loạt từ nhà cung cấp')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)

  if (!isOpen) return null

  const targetCount = selectedProducts.length

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (targetCount === 0) return

    setIsSubmitting(true)
    setSubmitError(null)
    try {
      const numericDelta = Number(delta) || 0
      const trimmedReason = reason.trim() || 'Điều chỉnh tồn kho hàng loạt'
      const items = selectedProducts.map((p) => ({
        skuId: p.skuId || p.id,
        delta: numericDelta,
        reason: trimmedReason,
      }))
      await onConfirmBatch({ items, delta: numericDelta, reason: trimmedReason })
      onClose()
    } catch (err) {
      setSubmitError(err?.message || 'Không thể cập nhật tồn kho hàng loạt. Vui lòng thử lại.')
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
            disabled={isSubmitting}
            aria-label="Đóng cửa sổ nhập kho hàng loạt"
            className="p-1.5 text-[#888888] hover:text-[#1A1A1A] hover:bg-[#EBE8DF] rounded-lg transition-colors cursor-pointer disabled:opacity-40"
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
            {targetCount === 0 ? (
              <div className="p-3 bg-[#FAF9F5] border border-dashed border-[#DDD8CE] rounded-lg text-xs text-[#737373] text-center">
                Chưa có mã SKU nào được chọn. Hãy chọn SKU trong bảng để điều chỉnh hàng loạt.
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-2 bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg text-xs">
                {selectedProducts.map((p) => (
                  <span
                    key={p.skuId || p.id}
                    className="px-2 py-0.5 bg-white border border-[#DDD8CE] rounded text-[11px] font-mono text-[#444444] truncate max-w-[180px]"
                    title={`${p.name} (Hiện có: ${p.quantityOnHand ?? p.stock ?? 0})`}
                  >
                    {p.sku || p.name} ({p.quantityOnHand ?? p.stock ?? 0})
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Quick Preset Buttons */}
          <div>
            <label
              htmlFor="batch-adjust-delta"
              className="block text-xs font-semibold text-[#333333] mb-1.5"
            >
              Chênh lệch số lượng (delta) cho mỗi mã SKU
            </label>
            <div className="flex items-center gap-2 mb-2">
              {[10, 25, 50, 100].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDelta(preset)}
                  className={`flex-1 py-1.5 text-xs font-semibold rounded-lg border text-center transition-all cursor-pointer ${
                    Number(delta) === preset
                      ? 'bg-orange-50 border-[#E46E2E] text-[#E46E2E]'
                      : 'bg-[#FAF9F5] border-[#DDD8CE] text-[#555555] hover:bg-white'
                  }`}
                >
                  +{preset}
                </button>
              ))}
            </div>
            <input
              id="batch-adjust-delta"
              type="number"
              value={delta}
              onChange={(e) => setDelta(e.target.value)}
              placeholder="Nhập số lượng tăng (+) hoặc giảm (-)..."
              className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#1A1A1A] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E]"
            />
          </div>

          {/* Reason */}
          <div>
            <label
              htmlFor="batch-adjust-reason"
              className="block text-xs font-semibold text-[#333333] mb-1"
            >
              Lý do kiểm kê
            </label>
            <input
              id="batch-adjust-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              className="w-full px-3 py-2 text-xs bg-[#FAF9F5] border border-[#DDD8CE] rounded-lg text-[#1A1A1A] focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#E46E2E] focus:border-[#E46E2E]"
            />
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

          {/* Footer Actions */}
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
              disabled={isSubmitting || targetCount === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition-colors cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Icon name="check" className="size-4" />
              <span>{isSubmitting ? 'Đang áp dụng...' : `Xác nhận cho ${targetCount} mã SKU`}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
