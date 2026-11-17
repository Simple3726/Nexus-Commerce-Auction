import { useEffect } from 'react'
import { Button } from '../../ui'

export default function DeleteProductModal({
  isOpen,
  onClose,
  product,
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

  if (!isOpen || !product) return null

  const isAuction = product.type === 'auction'

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 font-nimbus"
      style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
      aria-modal="true"
      aria-labelledby="delete-product-modal-title"
      role="dialog"
    >
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-rose-600" aria-hidden="true">
              delete_forever
            </span>
            <h2
              id="delete-product-modal-title"
              style={{ fontFamily: "'Nimbus Sans', sans-serif" }}
              className="text-base font-bold text-[#222222]"
            >
              Xác Nhận Xóa Sản Phẩm
            </h2>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="w-8 h-8 text-[#525252] hover:text-[#222222] hover:bg-gray-100 rounded-lg"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
          </Button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center gap-3 p-3 bg-[#FAF9F5] rounded-xl border border-[#E5E5E0]">
            <div className="w-12 h-12 rounded-lg bg-[#efeeea] border border-[#E5E5E0] overflow-hidden shrink-0 relative">
              <img
                src={product.image}
                alt={product.title}
                loading="lazy"
                decoding="async"
                onError={(e) => {
                  const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=200&q=80'
                  if (e.target.src !== placeholder) {
                    e.target.src = placeholder
                  }
                }}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex-1 min-w-0 text-xs">
              <strong className="text-[#222222] block font-semibold truncate text-[13px]">
                {product.title}
              </strong>
              <div className="flex items-center gap-1.5 font-mono text-[11px] text-[#434343] mt-0.5">
                <span>{product.sku}</span>
                <span aria-hidden="true">•</span>
                <span>{product.category}</span>
                <span aria-hidden="true">•</span>
                <span className="font-semibold text-[#222222]">{product.priceFormatted}</span>
              </div>
            </div>
          </div>

          <p className="text-xs text-[#434343] leading-relaxed">
            Bạn có chắc chắn muốn xóa vĩnh viễn{' '}
            <strong className="text-[#222222]">{product.title}</strong>?
            Thao tác này sẽ gỡ bỏ tin đăng khỏi danh mục toàn sàn và cập nhật lại số lượng SKU thuộc ngành hàng{' '}
            <strong className="text-[#222222]">{product.category}</strong>.
          </p>

          {isAuction && (
            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <span className="material-symbols-outlined text-[16px] text-amber-700 shrink-0 mt-0.5" aria-hidden="true">
                warning
              </span>
              <span>
                Sản phẩm này đang là một <strong>Lô đấu giá</strong>. Việc xóa sẽ tự động hủy bỏ mọi lượt đặt giá sơ bộ đang chờ.
              </span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E5E5E0]">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="rounded-lg text-xs font-medium text-[#434343] hover:text-[#222222]"
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                onConfirmDelete(product.id)
                onClose()
              }}
              className="rounded-lg bg-rose-600 hover:bg-rose-700 text-white border-transparent gap-1.5 text-xs font-semibold shadow-xs"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">delete</span>
              <span>Xóa Vĩnh Viễn</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
