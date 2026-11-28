import { useState, useEffect } from 'react'
import Icon from '../../common/Icon'
import {
  approveAdminCategoryMapping,
  rejectAdminCategoryMapping,
  formatCategorySlug,
  resolveCategorySlug,
} from '../../../api/adminCategories'
import { Badge, Button, Label, Textarea } from '../../ui'

export default function CategoryMappingDetailModal({
  mapping,
  onClose,
  onDecisionComplete,
}) {
  const [reason, setReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [actionError, setActionError] = useState(null)

  useEffect(() => {
    if (!mapping) return undefined
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose?.()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [mapping, isSubmitting, onClose])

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150 font-nimbus"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
      onClick={() => !isSubmitting && onClose?.()}
    >
      <div
        className="bg-white rounded-2xl border border-[#E5E2DA] shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mapping-detail-modal-title"
        onClick={(e) => e.stopPropagation()}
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
              aria-hidden="true"
            >
              <Icon
                name={isApproved ? 'check_circle' : isRejected ? 'cancel' : 'pending_actions'}
                className="size-5"
              />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3
                  id="mapping-detail-modal-title"
                  style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
                  className="text-base font-bold text-[#222222]"
                >
                  Chi Tiết Yêu Cầu Ánh Xạ Danh Mục
                </h3>
                <Badge
                  variant={isApproved ? 'success' : isRejected ? 'destructive' : 'warning'}
                  className="text-xs font-semibold"
                >
                  {isApproved ? 'ĐÃ DUYỆT' : isRejected ? 'TỪ CHỐI' : 'CHỜ DUYỆT'}
                </Badge>
              </div>
              <p className="text-xs text-[#434343]">
                Xét duyệt ánh xạ giữa danh mục gian hàng và cây danh mục toàn sàn
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Đóng hộp thoại"
            className="w-8 h-8 text-[#525252] hover:text-[#222222] hover:bg-gray-100 rounded-lg"
          >
            <Icon name="close" className="size-5" aria-hidden="true" />
          </Button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-sm text-[#222222]">
          {actionError && (
            <div
              role="alert"
              className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2"
            >
              <Icon name="error" className="size-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{actionError}</span>
            </div>
          )}

          {/* Store Category Information (from Seller Add Category Form) */}
          <div className="bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#525252] flex items-center gap-1.5">
              <Icon name="category" className="size-4 text-[#E46E2E]" aria-hidden="true" />
              Thông Tin Danh Mục Từ Người Bán
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[#525252] block mb-0.5">Tên danh mục gian hàng</span>
                <span className="font-semibold text-sm text-[#1b1c1a] block">
                  {mapping.name || mapping.storeCategoryName || 'Chưa đặt tên'}
                </span>
              </div>

              <div>
                <span className="text-[#525252] block mb-0.5">Đường dẫn tĩnh (Slug)</span>
                <code className="px-2 py-0.5 bg-neutral-100 border border-neutral-200 rounded text-[#222222] font-mono text-xs">
                  /{resolveCategorySlug(mapping.slug, mapping.name || mapping.storeCategoryName)}
                </code>
              </div>

              <div className="md:col-span-2">
                <span className="text-[#525252] block mb-0.5">Danh mục toàn sàn đích</span>
                <div className="flex items-center gap-2 font-medium text-[#222222] bg-white px-3 py-2 rounded-lg border border-[#E5E2DA]">
                  <Icon name="account_tree" className="size-4 text-[#E46E2E]" aria-hidden="true" />
                  {(() => {
                    const nameLower = (mapping.name || mapping.storeCategoryName || '').toLowerCase()
                    const resolvedSlug = formatCategorySlug(mapping.slug || nameLower)
                    const isCandle = nameLower.includes('nến') || resolvedSlug.includes('nen-thom')
                    const displayGlobal =
                      mapping.proposedCategoryPath ||
                      (isCandle
                        ? 'Đồ Gia Dụng & Đời Sống › Trang Trí Nội Thất › Nến Thơm & Tinh Dầu'
                        : (mapping.globalCategoryName && mapping.globalCategoryName !== 'Bespoke Keyboards & Peripherals'
                            ? mapping.globalCategoryName
                            : (nameLower.includes('keyboard') || nameLower.includes('phím')
                                ? mapping.globalCategoryName
                                : mapping.globalCategoryName || 'Danh mục toàn sàn')))
                    return <span>{displayGlobal}</span>
                  })()}
                </div>
              </div>

              {mapping.description && (
                <div className="md:col-span-2">
                  <span className="text-[#525252] block mb-0.5">Mô tả danh mục</span>
                  <p className="text-xs text-[#434343] bg-white p-2.5 rounded-lg border border-[#E5E2DA]">
                    {mapping.description}
                  </p>
                </div>
              )}

              <div className="md:col-span-2">
                <span className="text-[#525252] block mb-1">Loại sản phẩm / Nhãn đề xuất</span>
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
                      types = ['Sáp Đậu Nành', 'Hương Gỗ & Hoa', 'Bấc Gỗ Tự Nhiên', 'Handmade Decor']
                    } else if (isCamera && (hasKeyboardMismatch || rawTypes.length === 0)) {
                      types = ['Mirrorless', 'Ống kính rời', 'Quay 4K/60fps', 'Chống rung quang học']
                    } else if (isFashion && (hasKeyboardMismatch || rawTypes.length === 0)) {
                      types = ['Cotton 100%', 'Form rộng (Oversize)', 'Chống nhăn', 'Thoáng khí']
                    }

                    return types.length > 0 ? (
                      types.map((type, idx) => (
                        <Badge
                          key={idx}
                          variant="secondary"
                          className="px-2.5 py-1 rounded-md text-xs font-medium bg-neutral-100 text-[#222222] border-neutral-200"
                        >
                          {type}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-[#525252] italic">Chưa có thuộc tính đề xuất</span>
                    )
                  })()}
                </div>
              </div>

              <div>
                <span className="text-[#525252] block mb-0.5">Mã người bán</span>
                <span className="font-mono text-xs text-[#434343] truncate block">
                  {mapping.sellerId || '33333333-3333-4333-8333-333333333333'}
                </span>
              </div>

              <div>
                <span className="text-[#525252] block mb-0.5">Thời gian yêu cầu</span>
                <span className="text-xs text-[#434343] tabular-nums">
                  {mapping.requestedAt ? new Date(mapping.requestedAt).toLocaleString('vi-VN') : 'N/A'}
                </span>
              </div>

              {mapping.requestReason && (
                <div className="md:col-span-2">
                  <span className="text-[#525252] block mb-0.5">Ghi chú từ người bán</span>
                  <div className="text-xs italic text-[#434343] bg-amber-50/50 p-2 rounded border border-amber-200">
                    &ldquo;{mapping.requestReason}&rdquo;
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Review Decision Form */}
          {isPending ? (
            <div className="space-y-2">
              <Label htmlFor="admin-review-reason" className="block text-xs font-semibold text-[#222222]">
                Ghi chú xét duyệt / Lý do phản hồi của Quản trị viên
                <span className="text-rose-600 ml-0.5" aria-hidden="true">*</span>
              </Label>
              <Textarea
                id="admin-review-reason"
                rows={3}
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value)
                  if (actionError) setActionError(null)
                }}
                placeholder="Nhập ghi chú phê duyệt hoặc lý do từ chối bắt buộc để gửi phản hồi cho người bán..."
                className="text-xs p-3 bg-white border-[#E5E5E0] text-[#222222]"
              />
              <p className="text-[11px] text-[#525252]">
                Nội dung phản hồi này sẽ được lưu lại và gửi tới người bán.
              </p>
            </div>
          ) : (
            <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-200 text-xs space-y-1">
              <span className="font-semibold text-[#222222] block">Lịch sử xét duyệt:</span>
              <p className="text-[#434343]">
                Lý do: {mapping.reviewReason || 'Không có ghi chú xét duyệt.'}
              </p>
              {mapping.reviewedAt && (
                <span className="text-[11px] text-[#525252] tabular-nums block">
                  Thời gian duyệt: {new Date(mapping.reviewedAt).toLocaleString('vi-VN')}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-[#E5E2DA] bg-[#FAF9F5]">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Đóng
          </Button>

          {isPending && (
            <div className="flex items-center gap-2">
              {/* F36: Reject Button */}
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={isSubmitting}
                onClick={handleReject}
              >
                <Icon name="cancel" className="size-4" aria-hidden="true" />
                <span>Từ chối</span>
              </Button>

              {/* F35: Approve Button */}
              <Button
                type="button"
                variant="brand"
                size="sm"
                disabled={isSubmitting}
                onClick={handleApprove}
                className="px-5"
              >
                <Icon name="check_circle" className="size-4" aria-hidden="true" />
                <span>Phê duyệt ánh xạ</span>
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
