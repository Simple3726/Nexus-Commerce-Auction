import { useEffect } from 'react'
import { Button } from '../../ui'

export default function DeleteCategoryModal({
  isOpen,
  onClose,
  category,
  onConfirmDelete,
}) {
  useEffect(() => {
    if (!isOpen) return undefined
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen || !category) return null

  const isLocked =
    Boolean(category.locked) ||
    category.skus > 0 ||
    Boolean(category.children && category.children.length > 0) ||
    Boolean(category.hasStoreMappings)

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 font-nimbus"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
      aria-modal="true"
      aria-labelledby="delete-category-modal-title"
      role="dialog"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <span
              className={`material-symbols-outlined text-[20px] ${
                isLocked ? 'text-amber-600' : 'text-rose-600'
              }`}
              aria-hidden="true"
            >
              {isLocked ? 'lock' : 'delete_forever'}
            </span>
            <h2
              id="delete-category-modal-title"
              style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
              className="text-base font-bold text-[#222222]"
            >
              {isLocked ? 'Danh Mục Được Bảo Vệ Không Thể Xóa' : 'Xác Nhận Xóa Danh Mục'}
            </h2>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="w-8 h-8 text-[#525252] hover:text-[#222222] hover:bg-gray-100 rounded-lg"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </Button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          <div className="p-3.5 bg-[#FAF9F5] rounded-xl border border-[#E5E5E0] text-xs">
            <span className="text-[#434343] block">Danh mục chỉ định:</span>
            <strong className="text-[#222222] block mt-0.5 text-sm font-semibold truncate">
              {category.name}
            </strong>
            <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] text-[#434343] mt-1">
              <span>{category.slug}</span>
              <span aria-hidden="true">•</span>
              <span>{`Cấp ${category.level}`}</span>
              <span aria-hidden="true">•</span>
              <span>{category.skus} SKU được gán</span>
            </div>
          </div>

          {isLocked ? (
            <div
              role="alert"
              className="p-3.5 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-1"
            >
              <div className="flex items-center gap-1.5 font-bold">
                <span className="material-symbols-outlined text-[16px] text-amber-700" aria-hidden="true">
                  warning
                </span>
                <span>Chính sách bảo vệ danh mục</span>
              </div>
              <p className="text-[#434343] leading-relaxed">
                Danh mục này không thể xóa vì đang{' '}
                {category.hasStoreMappings ? (
                  <>
                    có liên kết với <strong className="text-[#222222]">Ánh Xạ Danh Mục Gian Hàng</strong>.
                  </>
                ) : category.skus > 0 && category.children?.length > 0 ? (
                  <>
                    chứa <strong className="text-[#222222] tabular-nums">{category.skus} sản phẩm (SKU) đang hoạt động</strong> và{' '}
                    <strong className="text-[#222222] tabular-nums">{category.children.length} danh mục con</strong>.
                  </>
                ) : category.skus > 0 ? (
                  <>
                    chứa <strong className="text-[#222222] tabular-nums">{category.skus} sản phẩm (SKU) đang hoạt động</strong>.
                  </>
                ) : (
                  <>
                    chứa <strong className="text-[#222222] tabular-nums">{category.children?.length || 0} danh mục con</strong>.
                  </>
                )}
                {' '}
                {category.hasStoreMappings
                  ? 'Để đảm bảo tính toàn vẹn dữ liệu và nhật ký kiểm toán, các danh mục đã có ánh xạ gian hàng sẽ không thể xóa.'
                  : 'Để xóa danh mục này, vui lòng xóa hoặc chuyển tất cả danh mục con và sản phẩm sang danh mục khác trước.'}
              </p>
            </div>
          ) : (
            <p className="text-xs text-[#434343] leading-relaxed">
              Bạn có chắc chắn muốn xóa vĩnh viễn danh mục{' '}
              <strong className="text-[#222222]">{category.name}</strong> ({category.slug}) không?
              Danh mục này hiện có <strong className="text-emerald-700 tabular-nums">0 SKU</strong> và có thể xóa an toàn khỏi cơ sở dữ liệu.
            </p>
          )}

          {/* Action Buttons */}
          <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#E5E5E0]">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              {isLocked ? 'Đóng' : 'Hủy'}
            </Button>
            {!isLocked && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => {
                  onConfirmDelete(category.id)
                  onClose()
                }}
                className="bg-rose-600 hover:bg-rose-700 text-white border-transparent px-4"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  delete
                </span>
                <span>Xóa vĩnh viễn</span>
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
