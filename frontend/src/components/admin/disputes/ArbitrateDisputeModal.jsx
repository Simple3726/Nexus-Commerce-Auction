import { useState } from 'react'

export default function ArbitrateDisputeModal({
  isOpen,
  onClose,
  dispute,
  onConfirmRuling,
  isSubmitting = false,
}) {
  const [resolutionType, setResolutionType] = useState('refund_buyer')
  const [trustPenalty, setTrustPenalty] = useState('10')
  const [adminNotes, setAdminNotes] = useState('')

  if (!isOpen || !dispute) return null

  const handleSubmit = (e) => {
    e.preventDefault()
    if (isSubmitting) return

    onConfirmRuling({
      disputeId: dispute.id,
      resolutionType,
      trustPenalty,
      adminNotes: (adminNotes || '').trim(),
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity animate-in fade-in"
        onClick={() => {
          if (!isSubmitting) onClose()
        }}
        aria-hidden="true"
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden z-10 animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-5 border-b border-[#E5E5E0] bg-[#FAF9F5] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E46E2E] text-white flex items-center justify-center shadow-xs">
              <span className="material-symbols-outlined text-[22px]">gavel</span>
            </div>
            <div>
              <h3 className="text-base font-bold text-[#222222]">
                Phán quyết Trọng tài Khiếu nại
              </h3>
              <p className="text-xs text-[#434343]">
                Mã vụ việc: <span className="font-mono font-semibold">#{dispute.id}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="p-1.5 text-[#434343] hover:text-[#222222] hover:bg-[#E5E2E1] rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {/* Asset & Escrow summary */}
          <div className="p-3 bg-[#FAF9F5] rounded-xl border border-[#E5E5E0] flex items-center justify-between">
            <div className="pr-2">
              <p className="text-[11px] text-[#434343]">Sản phẩm khiếu nại</p>
              <p className="font-semibold text-[#222222] line-clamp-1">
                {dispute?.item?.title || 'Sản phẩm giao dịch'}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] text-[#434343]">Quỹ cọc Escrow</p>
              <p className="font-bold text-[#DC2626] font-mono">
                {dispute?.item?.escrowAmount || '$0.00'}
              </p>
            </div>
          </div>

          {/* Ruling Options */}
          <div>
            <label className="block text-xs font-bold text-[#222222] uppercase tracking-wider mb-2">
              Phương án phán quyết (Outcome)
            </label>
            <div className="space-y-2">
              <label
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                  resolutionType === 'refund_buyer'
                    ? 'border-[#E46E2E] bg-[#FFF9F5]'
                    : 'border-[#E5E5E0] bg-white hover:bg-[#FAF9F5]'
                }`}
              >
                <input
                  type="radio"
                  name="resolution"
                  value="refund_buyer"
                  checked={resolutionType === 'refund_buyer'}
                  onChange={(e) => setResolutionType(e.target.value)}
                  className="mt-0.5 text-[#E46E2E] focus:ring-[#E46E2E]"
                />
                <div>
                  <span className="font-bold text-[#222222]">
                    Hoàn tiền toàn bộ cho Người mua ({dispute?.buyer?.name || 'Buyer'})
                  </span>
                  <p className="text-[11px] text-[#434343] mt-0.5">
                    Giải ngân quỹ ký quỹ Escrow về ví người mua. Yêu cầu hoàn trả sản phẩm.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                  resolutionType === 'release_seller'
                    ? 'border-[#E46E2E] bg-[#FFF9F5]'
                    : 'border-[#E5E5E0] bg-white hover:bg-[#FAF9F5]'
                }`}
              >
                <input
                  type="radio"
                  name="resolution"
                  value="release_seller"
                  checked={resolutionType === 'release_seller'}
                  onChange={(e) => setResolutionType(e.target.value)}
                  className="mt-0.5 text-[#E46E2E] focus:ring-[#E46E2E]"
                />
                <div>
                  <span className="font-bold text-[#222222]">
                    Giải ngân tiền cho Người bán ({dispute?.seller?.name || 'Seller'})
                  </span>
                  <p className="text-[11px] text-[#434343] mt-0.5">
                    Chứng cứ chứng minh hàng chuẩn / giao thành công. Bác bỏ khiếu nại của người mua.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                  resolutionType === 'reputation_strike'
                    ? 'border-[#E46E2E] bg-[#FFF9F5]'
                    : 'border-[#E5E5E0] bg-white hover:bg-[#FAF9F5]'
                }`}
              >
                <input
                  type="radio"
                  name="resolution"
                  value="reputation_strike"
                  checked={resolutionType === 'reputation_strike'}
                  onChange={(e) => setResolutionType(e.target.value)}
                  className="mt-0.5 text-[#E46E2E] focus:ring-[#E46E2E]"
                />
                <div>
                  <span className="font-bold text-[#222222]">
                    Cảnh cáo vi phạm &amp; Trừ điểm uy tín (Bad Faith Party)
                  </span>
                  <p className="text-[11px] text-[#434343] mt-0.5">
                    Xóa đánh giá tiêu cực ác ý và áp dụng chế tài trừ điểm Trust Score.
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Trust Score Penalty */}
          <div>
            <label className="block font-semibold text-[#222222] mb-1">
              Mức độ phạt điểm uy tín (Trust Penalty):
            </label>
            <select
              value={trustPenalty}
              onChange={(e) => setTrustPenalty(e.target.value)}
              className="w-full bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg p-2 text-xs text-[#222222] focus:outline-none focus:border-[#E46E2E]"
            >
              <option value="0">0 Điểm (Không phạt điểm)</option>
              <option value="5">-5 Điểm (Vi phạm nhẹ / Chậm trễ)</option>
              <option value="10">-10 Điểm (Vi phạm tiêu chuẩn sàn)</option>
              <option value="25">-25 Điểm (Gian lận nghiêm trọng)</option>
              <option value="ban">Đình chỉ vĩnh viễn (Permanent Ban)</option>
            </select>
          </div>

          {/* Admin Justification Notes */}
          <div>
            <label className="block font-semibold text-[#222222] mb-1">
              Ghi chú căn cứ phán quyết (Audit trail):
            </label>
            <textarea
              rows={3}
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              placeholder="Nhập căn cứ chứng cứ đối chiếu (ví dụ: Chứng thư giám định serial khớp với nhà sản xuất)..."
              className="w-full bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg p-2.5 text-xs text-[#222222] focus:outline-none focus:border-[#E46E2E] transition-colors"
            />
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-[#E5E5E0] flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2 border border-[#E5E5E0] text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] rounded-lg font-medium transition-colors cursor-pointer disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 bg-[#E46E2E] hover:bg-[#D35F20] text-white rounded-lg font-semibold shadow-sm transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-60"
            >
              {isSubmitting && (
                <span className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
              )}
              <span>{isSubmitting ? 'Đang thực thi...' : 'Xác nhận Phán quyết'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
