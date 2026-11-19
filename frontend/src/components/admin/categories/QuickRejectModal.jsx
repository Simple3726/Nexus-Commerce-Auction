import { useState, useEffect } from 'react'
import Icon from '../../common/Icon'
import { resolveCategorySlug } from '../../../api/adminCategories'
import { Badge, Button, Label, Textarea } from '../../ui'

const PRESET_REASONS = [
  'Danh mục không đáp ứng tiêu chuẩn phân loại sản phẩm của sàn.',
  'Trùng lặp với danh mục toàn sàn tiêu chuẩn hiện có.',
  'Tên danh mục hoặc loại sản phẩm đề xuất cần được người bán chỉnh sửa lại.',
  'Phân cấp danh mục đề xuất không tương thích với phạm vi gian hàng.',
]

export default function QuickRejectModal({
  mapping,
  onClose,
  onConfirm,
  isSubmitting = false,
}) {
  const [reason, setReason] = useState(PRESET_REASONS[0])
  const [customError, setCustomError] = useState(null)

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

  const categoryName = mapping.name || mapping.storeCategoryName || 'Danh mục gian hàng'
  const resolvedSlug = resolveCategorySlug(mapping.slug, categoryName)

  const handleConfirm = () => {
    if (!reason.trim()) {
      setCustomError('Vui lòng nhập lý do từ chối để phản hồi cho người bán.')
      return
    }
    setCustomError(null)
    onConfirm(reason.trim())
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150 font-nimbus"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
      onClick={() => !isSubmitting && onClose?.()}
    >
      <div
        className="bg-white rounded-2xl border border-[#E5E2DA] shadow-2xl w-full max-w-lg overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reject-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-rose-100 bg-rose-50/60">
          <div className="flex items-center gap-3">
            <div
              className="size-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 shadow-2xs"
              aria-hidden="true"
            >
              <Icon name="cancel" className="size-5 text-rose-600" />
            </div>
            <div>
              <h3
                id="reject-modal-title"
                style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
                className="text-sm font-bold text-[#222222]"
              >
                Từ Chối Yêu Cầu Ánh Xạ Danh Mục
              </h3>
              <p className="text-xs text-[#434343]">
                Cung cấp phản hồi chi tiết gửi tới người bán
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Đóng hộp thoại"
            className="w-8 h-8 text-[#525252] hover:text-[#222222] hover:bg-white rounded-lg"
          >
            <Icon name="close" className="size-4" aria-hidden="true" />
          </Button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {customError && (
            <div
              role="alert"
              className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2"
            >
              <Icon name="error" className="size-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{customError}</span>
            </div>
          )}

          {/* Category Summary Pill */}
          <div className="p-3 bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl flex items-center justify-between gap-3 text-xs">
            <div className="flex flex-col min-w-0">
              <span className="font-semibold text-[#222222] text-sm truncate">{categoryName}</span>
              <span className="font-mono text-[11px] text-[#525252] truncate">
                /store/categories/{resolvedSlug}
              </span>
            </div>
            <Badge variant="warning" className="text-[10px] font-bold shrink-0">
              CHỜ DUYỆT
            </Badge>
          </div>

          {/* Quick preset reasons */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[#222222]">
              Chọn nhanh lý do mẫu:
            </span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lý do từ chối mẫu">
              {PRESET_REASONS.map((preset, idx) => {
                const isSelected = reason === preset
                return (
                  <Button
                    key={idx}
                    type="button"
                    variant={isSelected ? 'destructive' : 'outline'}
                    size="xs"
                    aria-pressed={isSelected}
                    onClick={() => setReason(preset)}
                    className={`h-auto py-1.5 px-2.5 text-[11px] font-normal whitespace-normal text-left justify-start ${
                      isSelected
                        ? 'bg-rose-50 border-rose-300 text-rose-800 font-medium'
                        : 'bg-white border-[#E5E5E0] text-[#434343] hover:bg-[#FAF9F5] hover:text-[#222222]'
                    }`}
                  >
                    {preset}
                  </Button>
                )
              })}
            </div>
          </div>

          {/* Detailed Reason Input */}
          <div className="space-y-1">
            <Label htmlFor="reject-reason-input" className="text-xs font-semibold text-[#222222]">
              Lý do từ chối <span className="text-rose-600" aria-hidden="true">*</span>
            </Label>
            <Textarea
              id="reject-reason-input"
              rows={3}
              value={reason}
              error={Boolean(customError)}
              onChange={(e) => {
                setReason(e.target.value)
                if (customError) setCustomError(null)
              }}
              placeholder="Nhập lý do giải thích cho người bán..."
              className="text-xs p-3 bg-white border-[#E5E5E0] text-[#222222]"
            />
            <p className="text-[11px] text-[#525252]">
              Lý do này sẽ được lưu lại và gửi trực tiếp cho đối tác bán hàng.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-[#E5E2DA] bg-[#FAF9F5]">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Hủy
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={isSubmitting}
            onClick={handleConfirm}
            className="bg-rose-600 hover:bg-rose-700 text-white border-transparent px-4"
          >
            {isSubmitting ? (
              <>
                <Icon name="progress_activity" className="size-3.5 animate-spin" aria-hidden="true" />
                <span>Đang xử lý...</span>
              </>
            ) : (
              <>
                <Icon name="cancel" className="size-3.5" aria-hidden="true" />
                <span>Xác nhận từ chối</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
