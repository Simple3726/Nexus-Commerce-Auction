import { useState } from 'react'
import Icon from '../../common/Icon'

const QUICK_CANCEL_REASONS = [
  'Phát hiện lỗi kiểm định / hư hỏng sản phẩm trước giờ đấu giá',
  'Người bán cần điều chỉnh thông tin vật phẩm',
  'Hết hàng tồn kho thực tế tại kho',
]

export function CancelAuctionModal({ isOpen, auction, onClose, onConfirmCancel }) {
  const [reason, setReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState(null)

  if (!isOpen || !auction) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    const trimmed = reason.trim()
    if (!trimmed) {
      setSubmitError('Vui lòng nhập lý do hủy phiên đấu giá.')
      return
    }

    setIsSubmitting(true)
    setSubmitError(null)
    try {
      await onConfirmCancel(auction.id, trimmed)
      onClose()
    } catch (err) {
      setSubmitError(err?.message || 'Không thể hủy phiên đấu giá. Vui lòng thử lại.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Hủy phiên đấu giá"
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-[#E5E2DA] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E5E2DA] flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center">
              <Icon name="cancel" className="size-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#1A1A1A]">Hủy phiên đấu giá</h2>
              <p className="text-[11px] text-[#737373]">
                {auction.lotNumber} • {auction.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Đóng cửa sổ hủy phiên"
            className="p-1 text-[#737373] hover:text-[#1A1A1A] rounded-lg cursor-pointer"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
            Chỉ có thể hủy khi phiên chưa có lượt đặt giá nào. Hàng đang tạm giữ sẽ được giải phóng
            lại vào kho.
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-[#555555] block">Gợi ý lý do nhanh:</span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CANCEL_REASONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setReason(item)}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-[#FAF9F5] hover:bg-neutral-100 border border-[#DDD8CE] text-[#333333] text-left cursor-pointer"
                >
                  + {item}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="cancel-auction-reason"
              className="text-xs font-semibold text-[#333333] block mb-1"
            >
              Lý do hủy phiên đấu giá *
            </label>
            <textarea
              id="cancel-auction-reason"
              rows={3}
              required
              disabled={isSubmitting}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Nhập lý do cụ thể để hủy phiên đấu giá..."
              className="w-full text-xs px-3 py-2 border border-[#E5E2DA] rounded-lg bg-[#FAF9F5] focus:bg-white focus:outline-none focus:ring-1 focus:ring-rose-500 resize-none"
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

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E2DA]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-[#555555] bg-[#FAF9F5] hover:bg-neutral-100 border border-[#E5E2DA] rounded-lg cursor-pointer"
            >
              Quay lại
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !reason.trim()}
              className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Đang hủy...' : 'Xác nhận hủy phiên'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

