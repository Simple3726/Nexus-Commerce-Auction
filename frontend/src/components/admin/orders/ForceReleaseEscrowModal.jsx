import { useState } from 'react'
import { formatVND } from '../../../utils/currency'

export default function ForceReleaseEscrowModal({
  order,
  isOpen,
  onClose,
  onConfirmAction,
}) {
  const [actionType, setActionType] = useState('release') // 'release' | 'refund' | 'freeze'
  const [adminNote, setAdminNote] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (!isOpen || !order) return null

  const totalAmount = Number(order.financials?.totalAmount ?? order.financials?.escrowTotal ?? 0)
  const escrowAmount = Number(order.financials?.escrowLocked ?? totalAmount)
  const netSellerPayout = Number(
    order.financials?.netSellerPayout ?? Math.max(0, totalAmount - Math.round(totalAmount * 0.05))
  )

  const handleConfirm = async (e) => {
    e.preventDefault()
    if (isSubmitting) return
    setIsSubmitting(true)
    try {
      await onConfirmAction(order.id, actionType, adminNote.trim())
      setAdminNote('')
      onClose()
    } catch {
      // Parent handles error toast; keep dialog open for retry
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={() => {
          if (!isSubmitting) onClose()
        }}
      />

      <div className="flex min-h-full items-center justify-center p-4">
        <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#efeeea] p-6 overflow-hidden animate-in zoom-in-95 duration-200">
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-[#efeeea]">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-purple-100 flex items-center justify-center text-purple-700 shrink-0">
                <span className="material-symbols-outlined text-[22px]">account_balance</span>
              </div>
              <div>
                <h3 className="font-bold text-base text-[#1b1c1a]">
                  Phán Quyết Tất Toán Ký Quỹ Escrow
                </h3>
                <p className="text-xs text-[#574239]">
                  Đơn hàng {order.orderNumber} • Sổ cái Ký quỹ NEXUS
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="p-1.5 text-[#574239] hover:text-[#1b1c1a] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          <form onSubmit={handleConfirm} className="space-y-4 mt-4">
            {/* Amount Banner */}
            <div className="bg-[#faf9f5] p-4 rounded-xl border border-[#e3e2df] flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#574239]">
                  Tổng Tiền Ký Quỹ Bảo Chứng
                </span>
                <p className="text-xl font-bold text-[#1b1c1a]">
                  {formatVND(escrowAmount) || '0 đ'}
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                Bảo vệ 100%
              </span>
            </div>

            {/* Action Selection */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#1b1c1a]">
                Chọn hình thức phân xử / tất toán Escrow:
              </label>
              <div className="grid grid-cols-1 gap-2">
                {/* Release to Seller */}
                <label
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    actionType === 'release'
                      ? 'border-purple-600 bg-purple-50/50 shadow-xs'
                      : 'border-[#efeeea] hover:bg-[#faf9f5]'
                  }`}
                >
                  <input
                    type="radio"
                    name="actionType"
                    value="release"
                    checked={actionType === 'release'}
                    onChange={() => setActionType('release')}
                    className="mt-0.5 text-purple-600 focus:ring-purple-500"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-[#1b1c1a] block">
                      Giải ngân thanh toán cho Người bán ({order.seller?.name || 'Người bán'})
                    </span>
                    <span className="text-[#574239]">
                      Chuyển {formatVND(netSellerPayout) || '0 đ'} vào ví người bán (đã khấu trừ 5% phí sàn).
                    </span>
                  </div>
                </label>

                {/* Refund to Buyer */}
                <label
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    actionType === 'refund'
                      ? 'border-purple-600 bg-purple-50/50 shadow-xs'
                      : 'border-[#efeeea] hover:bg-[#faf9f5]'
                  }`}
                >
                  <input
                    type="radio"
                    name="actionType"
                    value="refund"
                    checked={actionType === 'refund'}
                    onChange={() => setActionType('refund')}
                    className="mt-0.5 text-purple-600 focus:ring-purple-500"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-[#1b1c1a] block">
                      Hoàn tiền 100% cho Người mua ({order.buyer?.name || 'Người mua'})
                    </span>
                    <span className="text-[#574239]">
                      Đảo ngược giao dịch và hoàn lại 100% ({formatVND(totalAmount) || '0 đ'}) về ví người mua.
                    </span>
                  </div>
                </label>

                {/* Freeze / Dispute */}
                <label
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                    actionType === 'freeze'
                      ? 'border-rose-600 bg-rose-50/50 shadow-xs'
                      : 'border-[#efeeea] hover:bg-[#faf9f5]'
                  }`}
                >
                  <input
                    type="radio"
                    name="actionType"
                    value="freeze"
                    checked={actionType === 'freeze'}
                    onChange={() => setActionType('freeze')}
                    className="mt-0.5 text-rose-600 focus:ring-rose-500"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-rose-800 block">
                      Đóng băng ký quỹ &amp; Mở điều tra tranh chấp
                    </span>
                    <span className="text-[#574239]">
                      Khóa trạng thái đơn hàng và tạm giữ tiền ký quỹ để trọng tài Admin xác minh thêm.
                    </span>
                  </div>
                </label>
              </div>
            </div>

            {/* Admin Audit Reason Note */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#1b1c1a]">
                Lý do thực hiện &amp; Ghi chú đối soát (Bắt buộc):
              </label>
              <textarea
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                rows={3}
                required
                placeholder="VD: Đã đối soát biên bản giao nhận của GHN; người mua xác nhận đã nhận đủ hàng."
                className="w-full p-2.5 text-xs text-[#1b1c1a] bg-[#faf9f5] border border-[#e3e2df] rounded-xl focus:outline-none focus:border-purple-600 focus:bg-white transition-colors"
              />
            </div>

            {/* Footer Buttons */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#efeeea]">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-[#574239] hover:bg-[#faf9f5] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !adminNote.trim()}
                className="px-4 py-2 text-xs font-bold text-white bg-purple-700 hover:bg-purple-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-colors shadow-xs cursor-pointer"
              >
                {isSubmitting ? 'Đang thực thi tất toán...' : 'Xác Nhận Phán Quyết'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
