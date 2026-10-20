import { useState } from 'react'

export default function ArbitrateDisputeModal({
  isOpen,
  onClose,
  dispute,
  onConfirmRuling,
}) {
  const [resolutionType, setResolutionType] = useState('refund_buyer')
  const [trustPenalty, setTrustPenalty] = useState('10')
  const [adminNotes, setAdminNotes] = useState('')

  if (!isOpen || !dispute) return null

  const handleSubmit = (e) => {
    e.preventDefault()
    onConfirmRuling({
      disputeId: dispute.id,
      resolutionType,
      trustPenalty,
      adminNotes,
    })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity animate-in fade-in"
        onClick={onClose}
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
                Issue Arbitration Ruling
              </h3>
              <p className="text-xs text-[#434343]">
                Dispute Ref: <span className="font-mono font-semibold">#{dispute.id}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#434343] hover:text-[#222222] hover:bg-[#E5E2E1] rounded-lg transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {/* Asset & Escrow summary */}
          <div className="p-3 bg-[#FAF9F5] rounded-xl border border-[#E5E5E0] flex items-center justify-between">
            <div>
              <p className="text-[11px] text-[#434343]">Reference</p>
              <p className="font-semibold text-[#222222] line-clamp-1">
                {dispute.item.title}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-[#434343]">Vault Escrow</p>
              <p className="font-bold text-[#DC2626] font-mono">
                {dispute.item.escrowAmount}
              </p>
            </div>
          </div>

          {/* Ruling Options */}
          <div>
            <label className="block text-xs font-bold text-[#222222] uppercase tracking-wider mb-2">
              Arbitration Outcome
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
                    Full Refund to Buyer ({dispute.buyer.name})
                  </span>
                  <p className="text-[11px] text-[#434343] mt-0.5">
                    Release escrow vault back to buyer wallet. Mark item return required.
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
                    Release Escrow to Seller ({dispute.seller.name})
                  </span>
                  <p className="text-[11px] text-[#434343] mt-0.5">
                    Evidence confirms delivery/authenticity. Dismiss claim as unsubstantiated.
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
                    Suppress Review &amp; Penalize Bad Faith Party
                  </span>
                  <p className="text-[11px] text-[#434343] mt-0.5">
                    Remove slanderous ratings and apply Trust Score deduction penalty.
                  </p>
                </div>
              </label>
            </div>
          </div>

          {/* Trust Score Penalty */}
          <div>
            <label className="block font-semibold text-[#222222] mb-1">
              Trust Score Penalty Applied:
            </label>
            <select
              value={trustPenalty}
              onChange={(e) => setTrustPenalty(e.target.value)}
              className="w-full bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg p-2 text-xs text-[#222222] focus:outline-none focus:border-[#E46E2E]"
            >
              <option value="0">0 Points (No Penalty)</option>
              <option value="5">-5 Points (Minor Infraction)</option>
              <option value="10">-10 Points (Standard Breach)</option>
              <option value="25">-25 Points (Severe Non-Compliance)</option>
              <option value="ban">Account Suspension / Permanent Ban</option>
            </select>
          </div>

          {/* Admin Justification Notes */}
          <div>
            <label className="block font-semibold text-[#222222] mb-1">
              Arbitrator Formal Justification Notes:
            </label>
            <textarea
              rows={3}
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              placeholder="Provide reason for audit log (e.g. Serial verification certificate validated with manufacturer)..."
              className="w-full bg-[#FAF9F5] border border-[#E5E5E0] rounded-lg p-2.5 text-xs text-[#222222] focus:outline-none focus:border-[#E46E2E] transition-colors"
            />
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-[#E5E5E0] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-[#E5E5E0] text-[#434343] hover:text-[#222222] hover:bg-[#FAF9F5] rounded-lg font-medium transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#E46E2E] hover:bg-[#D35F20] text-white rounded-lg font-semibold shadow-sm transition-colors cursor-pointer"
            >
              Confirm Final Ruling
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
