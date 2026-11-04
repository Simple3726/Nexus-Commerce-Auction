import { useState } from 'react'
import Icon from '../../common/Icon'
import { resolveCategorySlug } from '../../../api/adminCategories'

const PRESET_REASONS = [
  'Category does not meet platform catalog taxonomy guidelines.',
  'Duplicate request with existing standard global category.',
  'Category name or suggested types require revision from seller.',
  'Proposed hierarchy classification is incompatible with seller store scope.',
]

export default function QuickRejectModal({
  mapping,
  onClose,
  onConfirm,
  isSubmitting = false,
}) {
  const [reason, setReason] = useState(PRESET_REASONS[0])
  const [customError, setCustomError] = useState(null)

  if (!mapping) return null

  const categoryName = mapping.name || mapping.storeCategoryName || 'Store Category'
  const resolvedSlug = resolveCategorySlug(mapping.slug, categoryName)

  const handleConfirm = () => {
    if (!reason.trim()) {
      setCustomError('Please provide a rejection reason to inform the seller.')
      return
    }
    setCustomError(null)
    onConfirm(reason.trim())
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        className="bg-white rounded-2xl border border-[#E5E2DA] shadow-2xl w-full max-w-lg overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reject-modal-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-rose-100 bg-rose-50/60">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 shadow-2xs">
              <Icon name="cancel" className="size-5 text-rose-600" />
            </div>
            <div>
              <h3 id="reject-modal-title" className="text-sm font-bold text-neutral-900">
                Reject Category Mapping Request
              </h3>
              <p className="text-xs text-neutral-500">
                Provide structured feedback to return to the seller
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 text-neutral-400 hover:text-neutral-700 hover:bg-white rounded-lg transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <Icon name="close" className="size-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {customError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
              <Icon name="error" className="size-4 shrink-0 text-rose-600" />
              <span>{customError}</span>
            </div>
          )}

          {/* Category Summary Pill */}
          <div className="p-3 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl flex items-center justify-between gap-3 text-xs">
            <div className="flex flex-col">
              <span className="font-semibold text-neutral-900 text-sm">{categoryName}</span>
              <span className="font-mono text-[11px] text-neutral-500">/store/categories/{resolvedSlug}</span>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
              PENDING REVIEW
            </span>
          </div>

          {/* Quick preset reasons */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-neutral-700">
              Quick Select Preset Reason:
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_REASONS.map((preset, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setReason(preset)}
                  className={`px-2.5 py-1 text-[11px] rounded-lg border transition-all text-left cursor-pointer ${
                    reason === preset
                      ? 'bg-rose-50 border-rose-300 text-rose-800 font-medium shadow-2xs'
                      : 'bg-white border-neutral-200 text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          {/* Detailed Reason Input */}
          <div className="space-y-1">
            <label htmlFor="reject-reason-input" className="block text-xs font-semibold text-neutral-700">
              Rejection Feedback Reason <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="reject-reason-input"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter explanation for seller..."
              className="w-full text-xs p-3 rounded-xl border border-neutral-300 bg-white text-neutral-900 placeholder:text-neutral-400 focus:outline-hidden focus:ring-2 focus:ring-rose-500 focus:border-transparent transition-all shadow-2xs"
            />
            <p className="text-[11px] text-neutral-400">
              This reason will be recorded and transmitted back to the seller partner.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-[#E5E2DA] bg-[#FAF9F5]">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-xl transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleConfirm}
            className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 active:bg-rose-800 rounded-xl shadow-xs transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Icon name="progress_activity" className="size-3.5 animate-spin" />
                <span>Rejecting...</span>
              </>
            ) : (
              <>
                <Icon name="cancel" className="size-3.5" />
                <span>Confirm Rejection</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

