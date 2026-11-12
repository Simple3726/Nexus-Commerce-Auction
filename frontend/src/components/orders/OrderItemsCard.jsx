import { formatVND } from '../../utils/currency';
import { toProductPath } from '../../utils/productSlug';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Badge,
  Separator,
} from '../ui';

export const OrderItemsCard = ({ items = [] }) => {
  const safeItems = Array.isArray(items) ? items : [];

  const handleNavigateProduct = (productId, productName) => {
    if (!productId) return;
    const url = toProductPath(productName, productId);
    if (window.nexusNavigate) {
      window.nexusNavigate(url);
    } else {
      window.location.assign(url);
    }
  };

  return (
    <Card className="font-sans">
      <CardHeader className="py-4 px-5 md:px-6">
        <CardTitle className="flex items-center gap-2 font-bold">
          <span className="material-symbols-outlined text-primary">inventory</span>
          <span>Sản phẩm trong đơn hàng ({safeItems.length})</span>
        </CardTitle>
        <Badge variant="secondary" className="w-fit text-[11px]">
          Bảo chứng giao dịch NEXUS Escrow
        </Badge>
      </CardHeader>

      <CardContent className="space-y-5">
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
            <div key={item.id || index} className="space-y-5">
              <div className="flex flex-col sm:flex-row gap-4 sm:gap-5">
                {/* Thumbnail */}
                <div
                  onClick={() => item.productId && handleNavigateProduct(item.productId, title)}
                  className={`w-full sm:w-28 sm:h-28 bg-surface-container-low border border-line rounded-xl overflow-hidden shrink-0 flex items-center justify-center p-2 group ${
                    item.productId ? 'cursor-pointer hover:border-primary' : ''
                  }`}
                  title={item.productId ? 'Xem chi tiết sản phẩm' : undefined}
                >
                  <img
                    src={img}
                    alt={title}
                    className="w-full h-full object-cover object-center rounded-lg transition-transform duration-200 group-hover:scale-105"
                    loading="lazy"
                  />
                </div>

                {/* Item Details */}
                <div className="flex-grow space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      {sku && (
                        <Badge
                          variant="warm"
                          className="rounded-md px-2 py-0.5 text-[10px] uppercase tracking-wider font-bold"
                        >
                          SKU: {sku}
                        </Badge>
                      )}
                      <h3
                        onClick={() => item.productId && handleNavigateProduct(item.productId, title)}
                        className={`text-sm sm:text-base font-bold text-on-surface leading-snug ${
                          item.productId ? 'cursor-pointer hover:text-primary hover:underline' : ''
                        }`}
                      >
                        {title}
                      </h3>
                      {(item.variantName || item.subtitle) && (
                        <p className="text-xs text-secondary">
                          {item.variantName ? `Phân loại: ${item.variantName}` : item.subtitle}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm sm:text-base font-bold tabular-nums text-primary">
                        {formatVND(priceValue)}
                      </div>
                      <div className="text-xs text-secondary">
                        Số lượng: x{item.quantity || 1}
                      </div>
                    </div>
                  </div>

                  <Separator className="border-dashed bg-transparent border-t border-line" />

                  <div className="flex items-center justify-between text-xs text-secondary">
                    <span>Thành tiền:</span>
                    <span className="font-semibold text-on-surface tabular-nums">
                      {formatVND(item.subtotal || priceValue * (item.quantity || 1))}
                    </span>
                  </div>
                </div>
              </div>

              {index !== safeItems.length - 1 && <Separator />}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
};
