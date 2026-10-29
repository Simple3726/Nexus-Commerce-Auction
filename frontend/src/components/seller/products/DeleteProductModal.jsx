import Icon from '../../common/Icon'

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-[#E5E2DA] space-y-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
            <Icon name="warning" className="size-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#1A1A1A]">
              {isBulk
                ? `Confirm deleting ${count} products?`
                : 'Confirm deleting product?'}
            </h3>
            <p className="text-xs text-[#666666] mt-1 leading-relaxed">
              This action will permanently remove the product from the marketplace and your seller catalog.
            </p>
          </div>
        </div>

        {productName && (
          <div className="bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg p-3 text-xs text-[#333333]">
            <span className="font-semibold block line-clamp-1">{productName}</span>
            <span className="text-[11px] text-[#737373] mt-0.5 block font-mono">
              SKU: {productOrIds.sku}
            </span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-[#555555] bg-white hover:bg-[#FAF9F5] border border-[#E5E2DA] rounded-lg shadow-2xs transition-all active:scale-95 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-all shadow-xs active:scale-95 cursor-pointer"
          >
            Confirm Delete
          </button>
        </div>
      </div>
    </div>
  )
}
