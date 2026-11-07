import { formatVND } from '../../utils/currency';

export const OrderItemsCard = ({ items = [] }) => {
  const safeItems = Array.isArray(items) ? items : [];

  const handleNavigateProduct = (productId) => {
    if (!productId) return;
    const url = `/products/${productId}`;
    if (window.nexusNavigate) {
      window.nexusNavigate(url);
    } else {
      window.location.assign(url);
    }
  };

  return (
    <div className="bg-white border border-line rounded-xl p-6 shadow-xs space-y-6">
      <div className="flex items-center justify-between pb-3 border-b border-line">
        <h2 className="text-base sm:text-lg font-bold text-ink flex items-center gap-2">
          <span className="material-symbols-outlined text-brand">inventory</span>
          <span>Sản phẩm trong đơn hàng ({safeItems.length})</span>
        </h2>
        <span className="text-xs text-muted">Bảo chứng giao dịch NEXUS Escrow</span>
      </div>

      <div className="space-y-6">
        {safeItems.map((item, index) => {
          const priceValue = item.unitPrice ?? item.price ?? item.subtotal ?? 0;
          const img =
            item.image ||
            item.imageUrl ||
            item.productImageUrl ||
            'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=300&q=80';
          const title = item.title || item.productName || 'Sản phẩm';
          const sku = item.skuCode || item.lotNumber || null;

          return (
            <div
              key={item.id || index}
              className={`flex flex-col sm:flex-row gap-5 ${
                index !== safeItems.length - 1 ? 'pb-6 border-b border-line' : ''
              }`}
            >
              {/* Thumbnail */}
              <div
                onClick={() => item.productId && handleNavigateProduct(item.productId)}
                className={`w-full sm:w-28 sm:h-28 bg-surface border border-line rounded-lg overflow-hidden shrink-0 flex items-center justify-center p-2 group ${
                  item.productId ? 'cursor-pointer hover:border-brand' : ''
                }`}
                title={item.productId ? 'Xem chi tiết sản phẩm' : undefined}
              >
                <img
                  src={img}
                  alt={title}
                  className="w-full h-full object-cover object-center rounded transition-transform duration-200 group-hover:scale-105"
                  loading="lazy"
                />
              </div>

              {/* Item Details */}
              <div className="flex-grow space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    {sku && (
                      <span className="inline-block text-[11px] font-bold text-primary uppercase tracking-wider bg-surface-container px-2 py-0.5 rounded mb-1">
                        SKU: {sku}
                      </span>
                    )}
                    <h3
                      onClick={() => item.productId && handleNavigateProduct(item.productId)}
                      className={`text-sm sm:text-base font-bold text-ink leading-snug ${
                        item.productId ? 'cursor-pointer hover:text-brand hover:underline' : ''
                      }`}
                    >
                      {title}
                    </h3>
                    {(item.variantName || item.subtitle) && (
                      <p className="text-xs text-muted mt-0.5">
                        {item.variantName ? `Phân loại: ${item.variantName}` : item.subtitle}
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm sm:text-base font-bold text-ink tabular-nums text-brand">
                      {formatVND(priceValue)}
                    </div>
                    <div className="text-xs text-muted">Số lượng: x{item.quantity || 1}</div>
                  </div>
                </div>

                {/* Subtotal */}
                <div className="pt-1 flex items-center justify-between text-xs text-muted border-t border-dashed border-line">
                  <span>Thành tiền:</span>
                  <span className="font-semibold text-ink tabular-nums">
                    {formatVND(item.subtotal || priceValue * (item.quantity || 1))}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
