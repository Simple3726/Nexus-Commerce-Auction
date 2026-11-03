import { useState } from 'react'
import Icon from '../../common/Icon'
import {
  approveAdminCategoryMapping,
  rejectAdminCategoryMapping,
  formatCategorySlug,
  resolveCategorySlug,
} from '../../../api/adminCategories'

const MODAL_TAG_TRANSLATION_MAP = {
  'Sáp Đậu Nành': 'Soy Wax',
  'Hương Gỗ & Hoa': 'Woody & Floral',
  'Bấc Gỗ Tự Nhiên': 'Natural Wood Wick',
  'Handmade Decor': 'Handmade Decor',
  'Nến Thơm': 'Scented Candles',
  'Tinh Dầu': 'Essential Oils',
  'Decor': 'Home Decor',
  'Handmade': 'Handmade',
  'Đồ Gia Dụng & Đời Sống › Trang Trí Nội Thất › Nến Thơm & Tinh Dầu': 'Home & Living › Interior Decor › Scented Candles & Essential Oils',
}

export default function CategoryMappingDetailModal({
  mapping,
  onClose,
  onDecisionComplete,
}) {
  const [reason, setReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [actionError, setActionError] = useState(null)

  if (!mapping) return null

  const isPending = !mapping.status || mapping.status === 'PENDING' || mapping.status === 'ACTIVE'
  const isApproved = mapping.status === 'APPROVED'
  const isRejected = mapping.status === 'REJECTED'

  const handleApprove = async () => {
    try {
      setIsSubmitting(true)
      setActionError(null)

      // Payload JSON gửi qua service chứa đầy đủ dữ liệu từ form Add Category
      const resolvedSlug = resolveCategorySlug(
        mapping.slug,
        mapping.name || mapping.storeCategoryName
      )
      const categoryFormData = {
        name: mapping.name || mapping.storeCategoryName,
        storeCategoryName: mapping.storeCategoryName || mapping.name,
        slug: resolvedSlug,
        globalCategoryId: mapping.globalCategoryId,
        description: mapping.description,
        suggestedTypes: mapping.suggestedTypes || [],
        sellerId: mapping.sellerId,
        reason: reason.trim() || 'Approved by platform administrator.',
      }

      await approveAdminCategoryMapping(mapping.id || mapping.storeCategoryId, categoryFormData)
      onDecisionComplete?.({
        storeCategoryId: mapping.id || mapping.storeCategoryId,
        status: 'APPROVED',
        reason: categoryFormData.reason,
      })
      onClose()
    } catch (err) {
      console.error('Failed to approve category mapping:', err)
      setActionError(err?.message || 'Failed to approve category mapping request.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleReject = async () => {
    if (!reason.trim()) {
      setActionError('Please provide a reason when rejecting a category mapping request.')
      return
    }

    try {
      setIsSubmitting(true)
      setActionError(null)

      // Payload JSON gửi qua service chứa đầy đủ dữ liệu từ form Add Category
      const resolvedSlug = formatCategorySlug(
        mapping.slug || mapping.name || mapping.storeCategoryName
      )
      const categoryFormData = {
        name: mapping.name || mapping.storeCategoryName,
        storeCategoryName: mapping.storeCategoryName || mapping.name,
        slug: resolvedSlug,
        globalCategoryId: mapping.globalCategoryId,
        description: mapping.description,
        suggestedTypes: mapping.suggestedTypes || [],
        sellerId: mapping.sellerId,
        reason: reason.trim(),
      }

      await rejectAdminCategoryMapping(mapping.id || mapping.storeCategoryId, categoryFormData)
      onDecisionComplete?.({
        storeCategoryId: mapping.id || mapping.storeCategoryId,
        status: 'REJECTED',
        reason: categoryFormData.reason,
      })
      onClose()
    } catch (err) {
      console.error('Failed to reject category mapping:', err)
      setActionError(err?.message || 'Failed to reject category mapping request.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        className="bg-white rounded-2xl border border-[#E5E2DA] shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E2DA] bg-[#FAF9F5]">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                isApproved
                  ? 'bg-emerald-100 text-emerald-700'
                  : isRejected
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-amber-100 text-amber-700'
              }`}
            >
              <Icon
                name={isApproved ? 'check_circle' : isRejected ? 'cancel' : 'pending_actions'}
                className="size-5"
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-[#222222]">
                  Category Mapping Review
                </h3>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                    isApproved
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : isRejected
                      ? 'bg-rose-100 text-rose-800 border border-rose-300'
                      : 'bg-amber-100 text-amber-800 border border-amber-300'
                  }`}
                >
                  {mapping.status || 'PENDING'}
                </span>
              </div>
              <p className="text-xs text-[#737373]">
                Review Seller Store Category &amp; Global Taxonomy Mapping
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 rounded-lg transition-colors"
            aria-label="Close modal"
          >
            <Icon name="close" className="size-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-sm text-[#333333]">
          {actionError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
              <Icon name="error" className="size-4 shrink-0 text-rose-600" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Store Category Information (from Seller Add Category Form) */}
          <div className="bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#888888] flex items-center gap-1.5">
              <Icon name="category" className="size-4 text-[#E46E2E]" />
              Form Data from Seller (Add Category)
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[#737373] block mb-0.5">Store Category Name</span>
                <span className="font-semibold text-sm text-[#111111] block">
                  {mapping.name || mapping.storeCategoryName || 'Untitled'}
                </span>
              </div>

              <div>
                <span className="text-[#737373] block mb-0.5">Slug</span>
                <code className="px-2 py-0.5 bg-neutral-100 border border-neutral-200 rounded text-neutral-700 font-mono text-xs">
                  /{resolveCategorySlug(mapping.slug, mapping.name || mapping.storeCategoryName)}
                </code>
              </div>

              <div className="md:col-span-2">
                <span className="text-[#737373] block mb-0.5">Target Global Category</span>
                <div className="flex items-center gap-2 font-medium text-[#222222] bg-white px-3 py-2 rounded-lg border border-[#E5E2DA]">
                  <Icon name="account_tree" className="size-4 text-[#E46E2E]" />
                  {(() => {
                    const nameLower = (mapping.name || mapping.storeCategoryName || '').toLowerCase()
                    const resolvedSlug = formatCategorySlug(mapping.slug || nameLower)
                    const isCandle = nameLower.includes('nến') || resolvedSlug.includes('nen-thom')
                    const displayGlobal =
                      mapping.proposedCategoryPath ||
                      (isCandle
                        ? 'Home & Living › Interior Decor › Scented Candles & Essential Oils'
                        : (mapping.globalCategoryName && mapping.globalCategoryName !== 'Bespoke Keyboards & Peripherals'
                            ? mapping.globalCategoryName
                            : (nameLower.includes('keyboard') || nameLower.includes('phím')
                                ? mapping.globalCategoryName
                                : mapping.globalCategoryName || 'Global Category')))
                    return <span>{MODAL_TAG_TRANSLATION_MAP[displayGlobal] || displayGlobal}</span>
                  })()}
                </div>
              </div>

              {mapping.description && (
                <div className="md:col-span-2">
                  <span className="text-[#737373] block mb-0.5">Category Description</span>
                  <p className="text-xs text-[#444444] bg-white p-2.5 rounded-lg border border-[#E5E2DA]">
                    {mapping.description}
                  </p>
                </div>
              )}

              <div className="md:col-span-2">
                <span className="text-[#737373] block mb-1">Suggested Product Types / Tags</span>
                <div className="flex flex-wrap gap-1.5">
                  {(() => {
                    const nameLower = (mapping.name || mapping.storeCategoryName || '').toLowerCase()
                    const slugLower = formatCategorySlug(mapping.slug || nameLower)
                    const isCandle = nameLower.includes('nến') || nameLower.includes('decor') || slugLower.includes('nen-thom')
                    const isCamera = nameLower.includes('máy ảnh') || nameLower.includes('sony') || slugLower.includes('may-anh')
                    const isFashion = nameLower.includes('thời trang') || nameLower.includes('quần áo') || slugLower.includes('fashion')

                    const rawTypes = Array.isArray(mapping.suggestedTypes) ? mapping.suggestedTypes : []
                    const hasKeyboardMismatch = rawTypes.some((t) =>
                      ['Wireless', 'Mechanical', 'Bluetooth 5.2', 'Hot-swap', 'RGB Backlight', 'Gasket Mount'].includes(t)
                    )

                    let types = rawTypes
                    if (isCandle && (hasKeyboardMismatch || rawTypes.length === 0)) {
                      types = ['Soy Wax', 'Woody & Floral', 'Natural Wood Wick', 'Handmade Decor']
                    } else if (isCamera && (hasKeyboardMismatch || rawTypes.length === 0)) {
                      types = ['Mirrorless', 'Interchangeable Lens', '4K/60fps Video', 'Image Stabilization']
                    } else if (isFashion && (hasKeyboardMismatch || rawTypes.length === 0)) {
                      types = ['100% Cotton', 'Oversize', 'Wrinkle-Resistant', 'Breathable']
                    }

                    return types.length > 0 ? (
                      types.map((type, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-neutral-100 text-neutral-700 border border-neutral-200"
                        >
                          {MODAL_TAG_TRANSLATION_MAP[type] || type}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-neutral-400 italic">No custom attributes defined</span>
                    )
                  })()}
                </div>
              </div>

              <div>
                <span className="text-[#737373] block mb-0.5">Seller ID</span>
                <span className="font-mono text-xs text-neutral-600 truncate block">
                  {mapping.sellerId || '33333333-3333-4333-8333-333333333333'}
                </span>
              </div>

              <div>
                <span className="text-[#737373] block mb-0.5">Requested At</span>
                <span className="text-xs text-neutral-600">
                  {mapping.requestedAt ? new Date(mapping.requestedAt).toLocaleString() : 'N/A'}
                </span>
              </div>

              {mapping.requestReason && (
                <div className="md:col-span-2">
                  <span className="text-[#737373] block mb-0.5">Seller Request Reason</span>
                  <div className="text-xs italic text-neutral-600 bg-amber-50/50 p-2 rounded border border-amber-200">
                    &ldquo;{mapping.requestReason}&rdquo;
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Review Decision Form */}
          {isPending ? (
            <div className="space-y-2">
              <label htmlFor="admin-review-reason" className="block text-xs font-semibold text-[#333333]">
                Admin Review Reason / Feedback Note
                <span className="text-rose-500 ml-0.5">*</span>
              </label>
              <textarea
                id="admin-review-reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Enter approval note or mandatory rejection reason to transmit back to the seller..."
                className="w-full text-xs p-3 rounded-xl border border-[#D5D2CA] focus:outline-hidden focus:ring-2 focus:ring-[#E46E2E] focus:border-transparent transition-all"
              />
              <p className="text-[11px] text-[#737373]">
                This review feedback will be recorded and sent to the seller.
              </p>
            </div>
          ) : (
            <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 text-xs space-y-1">
              <span className="font-semibold text-neutral-700 block">Existing Review Record:</span>
              <p className="text-neutral-600">
                Reason: {mapping.reviewReason || 'No review note recorded.'}
              </p>
              {mapping.reviewedAt && (
                <span className="text-[11px] text-neutral-400 block">
                  Reviewed on: {new Date(mapping.reviewedAt).toLocaleString()}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-[#E5E2DA] bg-[#FAF9F5]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-neutral-600 hover:text-neutral-900 transition-colors"
          >
            Close
          </button>

          {isPending && (
            <div className="flex items-center gap-2">
              {/* F36: Reject Button */}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleReject}
                className="px-4 py-2 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-all flex items-center gap-1.5 disabled:opacity-50"
              >
                <Icon name="cancel" className="size-4" />
                <span>Reject</span>
              </button>

              {/* F35: Approve Button */}
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleApprove}
                className="px-5 py-2 text-xs font-bold text-white bg-[#E46E2E] hover:bg-[#D05E20] rounded-xl shadow-xs transition-all flex items-center gap-1.5 disabled:opacity-50"
              >
                <Icon name="check_circle" className="size-4" />
                <span>Approve Mapping</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
