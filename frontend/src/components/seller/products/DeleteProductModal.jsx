import Icon from '../../common/Icon'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../ui'

export function DeleteProductModal({
  isOpen,
  onClose,
  onConfirm,
  productOrIds,
}) {
  if (!isOpen) return null

  const isBulk = Array.isArray(productOrIds)
  const count = isBulk ? productOrIds.length : 1
  const productName = !isBulk && productOrIds ? productOrIds.name : null

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose?.()}>
      <DialogContent
        size="sm"
        aria-label={isBulk ? `Xác nhận xóa ${count} sản phẩm` : 'Xác nhận xóa sản phẩm'}
        onClose={onClose}
        hideCloseButton
        className="seller-products-nimbus p-6 border-[#E5E2DA] space-y-4"
      >
        <DialogHeader className="pb-0 border-0 pr-0">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
              <Icon name="warning" className="size-5" aria-hidden="true" />
            </div>
            <div>
              <DialogTitle className="text-base font-bold text-[#1A1A1A]">
                {isBulk
                  ? `Xác nhận xóa ${count} sản phẩm?`
                  : 'Xác nhận xóa sản phẩm?'}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#52525B] mt-1 leading-relaxed">
                Thao tác này sẽ xóa vĩnh viễn sản phẩm khỏi sàn giao dịch và danh mục gian hàng của bạn.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {productName && (
          <div className="bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg p-3 text-xs text-[#222222]">
            <span className="font-semibold block line-clamp-1">{productName}</span>
            <span className="text-[11px] text-[#52525B] mt-0.5 block font-mono">
              Mã SKU: {productOrIds.sku}
            </span>
          </div>
        )}

        <DialogFooter className="pt-2 mt-0 border-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="text-xs font-semibold text-[#3F3F46] bg-white hover:bg-[#FAF9F5] border-[#E5E2DA]"
          >
            Hủy
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={onConfirm}
            className="text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white"
          >
            Xác nhận xóa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
