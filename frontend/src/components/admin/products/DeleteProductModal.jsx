export default function DeleteProductModal({
  isOpen,
  onClose,
  product,
  onConfirmDelete,
}) {
  if (!isOpen || !product) return null

  const isAuction = product.type === 'auction'

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
    >
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-rose-600">
              delete_forever
            </span>
            <h2 className="text-base font-bold text-[#222222]">
              Confirm Product Deletion
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          <div className="flex items-center gap-3 p-3 bg-[#FAF9F5] rounded-xl border border-[#E5E5E0]">
            <div className="w-12 h-12 rounded-lg bg-[#efeeea] border border-[#E5E5E0] overflow-hidden shrink-0 relative">
              <img
                src={product.image}
                alt={product.title}
                onError={(e) => {
                  const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=200&q=80';
                  if (e.target.src !== placeholder) {
                    e.target.src = placeholder;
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
                <span>•</span>
                <span>{product.category}</span>
                <span>•</span>
                <span className="font-semibold text-[#222222]">{product.priceFormatted}</span>
              </div>
            </div>
          </div>

          <p className="text-xs text-[#434343] leading-relaxed">
            Are you sure you want to permanently delete{' '}
            <strong className="text-[#222222]">{product.title}</strong>?
            This will purge the listing from the catalog and adjust the assigned SKU count for{' '}
            <strong className="text-[#222222]">{product.category}</strong>.
          </p>

          {isAuction && (
            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <span className="material-symbols-outlined text-[16px] text-amber-700 shrink-0 mt-0.5">
                warning
              </span>
              <span>
                This item is an <strong>Auction Lot</strong>. Deleting it will cancel any pending or preliminary bids.
              </span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E5E5E0]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-[#434343] hover:text-[#222222] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirmDelete(product.id)
                onClose()
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">delete</span>
              <span>Permanently Delete</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
