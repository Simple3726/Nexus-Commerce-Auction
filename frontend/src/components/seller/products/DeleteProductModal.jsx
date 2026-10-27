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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E5E2DA] space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center text-red-600 shrink-0">
            <Icon name="warning" className="size-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#1A1A1A]">
              {isBulk
                ? `Confirm deleting ${count} products?`
                : 'Confirm deleting product?'}
            </h3>
            <p className="text-xs text-[#666666] mt-0.5">
              This action will permanently remove the product from the marketplace and your seller catalog.
            </p>
          </div>
        </div>

        {productName && (
          <div className="bg-[#FAF9F5] border border-[#E5E2DA] rounded-xl p-3 text-xs text-[#333333]">
            <span className="font-semibold block line-clamp-1">{productName}</span>
            <span className="text-[11px] text-[#737373] mt-0.5 block">
              SKU: {productOrIds.sku}
            </span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-[#555555] bg-[#FAF9F5] hover:bg-[#EBE8DF] border border-[#E5E2DA] rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl transition shadow-xs cursor-pointer"
          >
            Confirm Delete
          </button>
        </div>
      </div>
    </div>
  )
}
