import { useState } from 'react'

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

  const handleConfirm = (e) => {
    e.preventDefault()
    setIsSubmitting(true)
    setTimeout(() => {
      setIsSubmitting(false)
      onConfirmAction(order.id, actionType, adminNote)
      onClose()
    }, 400)
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
        onClick={onClose}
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
                  Escrow Vault Settlement Ruling
                </h3>
                <p className="text-xs text-[#574239]">
                  Order {order.orderNumber} • Bound to Smart Contract Ledger
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#574239] hover:text-[#1b1c1a] rounded-lg transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          <form onSubmit={handleConfirm} className="space-y-4 mt-4">
            {/* Amount Banner */}
            <div className="bg-[#faf9f5] p-4 rounded-xl border border-[#e3e2df] flex items-center justify-between">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#574239]">
                  Total Escrow Bonded
                </span>
                <p className="text-xl font-bold text-[#1b1c1a]">
                  ${order.financials?.escrowLocked?.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </p>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                100% Secured
              </span>
            </div>

            {/* Action Selection */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#1b1c1a]">
                Select Arbitration / Escrow Action:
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
                      Release Payout to Seller (Vintage Vault Ltd)
                    </span>
                    <span className="text-[#574239]">
                      Transfers ${order.financials?.netSellerPayout?.toFixed(2)} to seller's settlement account. Deducts platform fee.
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
                      Full Refund to Buyer ({order.buyer?.name})
                    </span>
                    <span className="text-[#574239]">
                      Reverses the transaction and credits 100% of ${order.financials?.totalAmount?.toFixed(2)} back to buyer wallet.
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
                      Freeze Escrow &amp; Open Dispute Investigation
                    </span>
                    <span className="text-[#574239]">
                      Locks funds in vault. Escalates case to Trust &amp; Safety Dispute Tribunal.
                    </span>
                  </div>
                </label>
              </div>
            </div>

            {/* Admin Audit Reason Note */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#1b1c1a]">
                Administrative Reason &amp; Audit Trail Note (Required):
              </label>
              <textarea
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                rows={3}
                required
                placeholder="e.g. Carrier verified delivery signoff; buyer confirmed satisfaction within SLA window."
                className="w-full p-2.5 text-xs text-[#1b1c1a] bg-[#faf9f5] border border-[#e3e2df] rounded-xl focus:outline-none focus:border-purple-600 focus:bg-white transition-colors"
              />
            </div>

            {/* Footer Buttons */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#efeeea]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-[#574239] hover:bg-[#faf9f5] rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !adminNote.trim()}
                className="px-4 py-2 text-xs font-bold text-white bg-purple-700 hover:bg-purple-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition-colors shadow-xs cursor-pointer"
              >
                {isSubmitting ? 'Executing Smart Settlement...' : 'Confirm Escrow Ruling'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
