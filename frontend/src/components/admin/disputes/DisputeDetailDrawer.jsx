import { useEffect } from 'react'

export default function DisputeDetailDrawer({
  isOpen,
  onClose,
  dispute,
  onArbitrate,
  onAdjustScore,
  onOverrideEscrow,
}) {
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown)
      document.body.style.overflow = 'hidden'
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = 'unset'
    }
  }, [isOpen, onClose])

  if (!isOpen || !dispute) return null

  const isResolvedOrClosed =
    dispute.status === 'RESOLVED' ||
    dispute.status === 'CLOSED' ||
    dispute.item?.escrowState === 'released' ||
    dispute.item?.escrowState === 'refunded'

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết khiếu nại #${dispute.id}`}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Panel */}
      <div className="relative w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col z-10 border-l border-[#E5E5E0] animate-in slide-in-from-right duration-250">
        {/* Drawer Header */}
        <div className="p-6 border-b border-[#E5E5E0] bg-[#FAF9F5] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#222222] text-white flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]">policy</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-[#222222] font-mono">
                  #{dispute.id}
                </h2>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                    dispute.status === 'OPEN'
                      ? 'bg-[#FEE2E2] text-[#DC2626]'
                      : dispute.status === 'RESOLVED'
                      ? 'bg-[#DCFCE7] text-[#16A34A]'
                      : dispute.status === 'UNDER REVIEW' || dispute.status === 'UNDER_REVIEW'
                      ? 'bg-[#EFF6FF] text-[#2563EB]'
                      : 'bg-[#F4F4F0] text-[#6B7280]'
                  }`}
                >
                  {dispute.statusLabel ||
                    (dispute.status === 'OPEN'
                      ? 'ĐANG MỞ'
                      : dispute.status === 'RESOLVED'
                      ? 'ĐÃ GIẢI QUYẾT'
                      : dispute.status === 'UNDER REVIEW' || dispute.status === 'UNDER_REVIEW'
                      ? 'ĐANG XEM XÉT'
                      : 'ĐÃ ĐÓNG')}
                </span>
              </div>
              <p className="text-xs text-[#434343] mt-0.5">
                Tiếp nhận: {dispute.createdTime} • Phân loại:{' '}
                <span className="font-semibold">{dispute.typeBadge}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#434343] hover:text-[#222222] hover:bg-[#E5E2E1] transition-colors cursor-pointer"
            aria-label="Đóng chi tiết"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Drawer Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Dispute Reason Card */}
          <div className="bg-[#FAF9F5] p-4 rounded-xl border border-[#E5E5E0]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#434343]">
              Tóm tắt nội dung khiếu nại
            </span>
            <h3 className="text-sm font-bold text-[#222222] mt-1">
              {dispute.reason.title}
            </h3>
            <p className="text-xs text-[#434343] mt-2 leading-relaxed">
              {dispute.reason.description}
            </p>
            {dispute.reason.slaCountdown && (
              <div className="mt-3 flex items-center gap-2 text-xs">
                <span className="material-symbols-outlined text-[16px] text-[#DC2626]">
                  timer
                </span>
                <span className="font-semibold text-[#DC2626]">
                  {dispute.reason.slaCountdown}
                </span>
              </div>
            )}
          </div>

          {/* Reference Item & Escrow Vault Card */}
          <div className="p-4 rounded-xl border border-[#E5E5E0] bg-white">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#434343]">
              Sản phẩm &amp; Quỹ ký quỹ Escrow
            </span>
            <div className="flex items-center gap-3 mt-3">
              {dispute.item.image ? (
                <img
                  src={dispute.item.image}
                  alt={dispute.item.title}
                  className="w-14 h-14 rounded-lg object-cover border border-[#E5E5E0] shrink-0"
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <div className="w-14 h-14 rounded-lg bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#434343] shrink-0">
                  <span className="material-symbols-outlined text-[28px]">
                    {dispute.item.icon || 'inventory_2'}
                  </span>
                </div>
              )}
              <div>
                <p className="text-sm font-bold text-[#222222]">
                  {dispute.item.title}
                </p>
                <p className="text-xs text-[#434343]">{dispute.item.category}</p>
                <div className="mt-1">
                  <span className="inline-flex items-center gap-1 text-xs font-bold tabular-nums text-[#222222] bg-[#F4F4F0] px-2.5 py-1 rounded">
                    <span className="material-symbols-outlined text-[14px]">
                      lock_clock
                    </span>
                    {dispute.item.escrowAmount || '0 đ'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Participants Side-by-Side */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Buyer */}
            <div className="p-4 rounded-xl border border-[#E5E5E0] bg-[#FAF9F5]">
              <div className="flex items-center justify-between pb-2 border-b border-[#E5E5E0]">
                <span className="text-[10px] uppercase font-bold text-[#434343] tracking-wider">
                  Người khiếu nại / Người mua
                </span>
                <span className="text-xs font-semibold text-emerald-700">
                  Uy tín: {dispute.buyer.trustScore}/100
                </span>
              </div>
              <div className="flex items-center gap-2.5 mt-3">
                <div
                  className={`w-8 h-8 rounded-full ${dispute.buyer.bg} ${dispute.buyer.textColor} text-xs font-bold flex items-center justify-center shrink-0`}
                >
                  {dispute.buyer.initials}
                </div>
                <div>
                  <p className="text-xs font-bold text-[#222222]">
                    {dispute.buyer.name}
                  </p>
                  <p className="text-[11px] text-[#434343] font-mono">
                    #{dispute.buyer.id}
                  </p>
                </div>
              </div>
            </div>

            {/* Seller */}
            <div className="p-4 rounded-xl border border-[#E5E5E0] bg-[#FAF9F5]">
              <div className="flex items-center justify-between pb-2 border-b border-[#E5E5E0]">
                <span className="text-[10px] uppercase font-bold text-[#434343] tracking-wider">
                  Bên bị khiếu nại / Người bán
                </span>
                <span className="text-xs font-semibold text-emerald-700">
                  Uy tín: {dispute.seller.trustScore}/100
                </span>
              </div>
              <div className="flex items-center gap-2.5 mt-3">
                <div
                  className={`w-8 h-8 rounded-full ${dispute.seller.bg} ${dispute.seller.textColor} text-xs font-bold flex items-center justify-center shrink-0`}
                >
                  {dispute.seller.initials}
                </div>
                <div>
                  <p className="text-xs font-bold text-[#222222]">
                    {dispute.seller.name}
                  </p>
                  <p className="text-[11px] text-[#434343] font-mono">
                    #{dispute.seller.id}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Evidence Dossier Section */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-[#222222]">
                Hồ sơ bằng chứng xác thực
              </span>
              <span className="text-xs text-[#434343]">
                {dispute.evidence?.length || 0} tệp đính kèm
              </span>
            </div>

            <div className="space-y-2">
              {dispute.evidence && dispute.evidence.length > 0 ? (
                dispute.evidence.map((file, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg border border-[#E5E5E0] bg-white flex items-center justify-between hover:border-[#E46E2E] transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#434343]">
                        <span className="material-symbols-outlined text-[18px]">
                          draft
                        </span>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-[#222222]">
                          {file.name}
                        </p>
                        <p className="text-[11px] text-[#434343]">
                          {file.size} • Tải lên bởi {file.uploader}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="p-1.5 hover:bg-[#FAF9F5] text-[#434343] hover:text-[#222222] rounded transition-colors cursor-pointer"
                      title="Tải xuống bằng chứng"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        download
                      </span>
                    </button>
                  </div>
                ))
              ) : (
                <p className="text-xs text-[#6B7280] italic">
                  Chưa có tệp bằng chứng nào được tải lên.
                </p>
              )}
            </div>
          </div>

          {/* Audit Trail Timeline */}
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#222222] mb-3 block">
              Lịch sử phân xử trọng tài
            </span>

            <div className="relative pl-5 border-l-2 border-[#E5E5E0] space-y-4 text-xs">
              {dispute.timeline &&
                dispute.timeline.map((item, idx) => (
                  <div key={idx} className="relative">
                    <span className="absolute -left-[27px] top-0.5 w-3 h-3 rounded-full bg-[#E46E2E] border-2 border-white"></span>
                    <p className="text-[#222222] font-semibold">{item.event}</p>
                    <p className="text-[11px] text-[#434343] mt-0.5">
                      {item.time} • Thực hiện bởi:{' '}
                      <span className="font-mono">{item.actor}</span>
                    </p>
                  </div>
                ))}
            </div>
          </div>
        </div>

        {/* Drawer Action Footer */}
        <div className="p-4 border-t border-[#E5E5E0] bg-[#FAF9F5] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onAdjustScore(dispute)}
              className="px-3 py-2 border border-[#E5E5E0] hover:bg-white text-[#222222] rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">shield</span>
              Đánh giá uy tín
            </button>
            <button
              type="button"
              disabled={isResolvedOrClosed}
              title={
                isResolvedOrClosed
                  ? 'Quỹ ký quỹ Escrow của vụ việc này đã được giải quyết'
                  : 'Mở hộp thoại xác nhận 2 bước để giải ngân hoặc hoàn tiền Escrow'
              }
              onClick={() => onOverrideEscrow(dispute)}
              className="px-3 py-2 border border-[#FEE2E2] hover:bg-[#FEE2E2] text-[#DC2626] rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-[16px]">
                currency_exchange
              </span>
              {isResolvedOrClosed ? 'Đã xử lý Escrow' : 'Giải ngân Escrow'}
            </button>
          </div>

          <button
            type="button"
            disabled={isResolvedOrClosed}
            title={
              isResolvedOrClosed
                ? 'Vụ việc này đã được phán quyết'
                : 'Mở hộp thoại phán quyết trọng tài'
            }
            onClick={() => onArbitrate(dispute)}
            className="px-4 py-2 bg-[#E46E2E] hover:bg-[#D35F20] text-white rounded-lg text-xs font-semibold shadow-sm transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[16px]">gavel</span>
            Phán quyết trọng tài
          </button>
        </div>
      </div>
    </div>
  )
}
