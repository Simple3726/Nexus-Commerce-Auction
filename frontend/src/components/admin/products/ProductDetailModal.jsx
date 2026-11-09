export default function ProductDetailModal({ product, isOpen, onClose, onEdit, onDelete }) {
  if (!isOpen || !product) return null

  const isAuction = product.type === 'auction'

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
    >
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-[#E5E5E0] overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E5E0] flex items-center justify-between bg-[#FAF9F5]">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[20px] text-[#222222]">
              inventory_2
            </span>
            <h2 className="text-base font-bold text-[#222222]">
              Product Dossier &amp; Moderation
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
        <div className="p-6 space-y-5">
          {/* Main Visual & Info */}
          <div className="flex flex-col sm:flex-row gap-4 items-start">
            <div className="w-full sm:w-36 h-36 rounded-xl bg-[#efeeea] border border-[#E5E5E0] overflow-hidden shrink-0 relative">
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
              <span
                className={`absolute top-2 left-2 text-[10px] font-semibold px-2 py-0.5 rounded shadow-xs ${
                  isAuction
                    ? 'bg-[#fff3ec] text-[#c25419] border border-[#fbd3bf]'
                    : 'bg-white text-[#222222] border border-[#E5E5E0]'
                }`}
              >
                {product.typeLabel}
              </span>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs px-2 py-0.5 bg-[#FAF9F5] border border-[#E5E5E0] rounded text-[#434343]">
                  {product.sku}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    product.status === 'active'
                      ? 'bg-[#e7f7ed] text-[#15803d]'
                      : product.status === 'draft'
                      ? 'bg-[#efeeea] text-[#5f5e5e]'
                      : 'bg-[#ffdad6] text-[#ba1a1a]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      product.status === 'active'
                        ? 'bg-[#16a34a]'
                        : product.status === 'draft'
                        ? 'bg-[#5f5e5e]'
                        : 'bg-[#ba1a1a]'
                    }`}
                  ></span>
                  {product.statusLabel}
                </span>
              </div>

              <h3 className="text-lg font-bold text-[#222222] mt-1.5 leading-snug">
                {product.title}
              </h3>

              <p className="text-xs text-[#434343] mt-1 line-clamp-2">
                {product.description}
              </p>

              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-xl font-bold text-[#222222]">
                  {product.priceFormatted}
                </span>
                {product.lotLabel && (
                  <span className="text-xs text-[#E46E2E] font-medium">
                    {product.lotLabel}
                  </span>
                )}
                <span className="text-xs text-[#434343]">
                  • {product.priceSubText}
                </span>
              </div>
            </div>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 gap-3 text-xs bg-[#FAF9F5] p-3.5 rounded-xl border border-[#E5E5E0]">
            <div>
              <span className="text-[#434343] block text-[11px]">Category</span>
              <span className="font-medium text-[#222222] mt-0.5 block">
                {product.category}
              </span>
            </div>
            <div>
              <span className="text-[#434343] block text-[11px]">Seller Profile</span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="font-medium text-[#222222]">
                  {product.seller?.name}
                </span>
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#e2dfde] text-[#1b1c1c] font-medium">
                  {product.seller?.tier}
                </span>
              </div>
            </div>
            <div>
              <span className="text-[#434343] block text-[11px]">Seller Handle</span>
              <span className="font-mono text-[#434343] mt-0.5 block">
                {product.seller?.handle}
              </span>
            </div>
            <div>
              <span className="text-[#434343] block text-[11px]">Inventory / Units</span>
              <span className="font-medium text-[#222222] mt-0.5 block">
                {product.stock} {isAuction ? 'Lot Unit' : 'Units in Stock'}
              </span>
            </div>
          </div>

          {/* Governance / Escrow safeguard notice */}
          <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2.5">
            <span className="material-symbols-outlined text-[18px] text-amber-700 shrink-0 mt-0.5">
              shield
            </span>
            <div className="leading-relaxed">
              <span className="font-semibold block">Escrow Safeguard Active</span>
              All buyer transactions for this listing pass through the 48-hour inspection hold before funds disburse to {product.seller?.name}.
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#E5E5E0] bg-[#FAF9F5] flex items-center justify-between">
          <span className="text-[11px] text-[#434343] font-mono">
            Catalog ID: {product.id}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-[#434343] hover:text-[#222222] hover:bg-white border border-transparent hover:border-[#E5E5E0] transition-colors cursor-pointer"
            >
              Close
            </button>
            {onDelete && (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onDelete(product)
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">delete</span>
                Delete
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose()
                if (onEdit) onEdit(product)
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#222222] hover:bg-[#000000] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">edit</span>
              Edit Product
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
