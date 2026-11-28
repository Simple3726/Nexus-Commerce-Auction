import { ProductCard } from '../catalog/ProductCard';
import { Button } from '../ui/button';

/**
 * StoreBestSellersSection Component (Image 2 reference)
 * Section "GỢI Ý CHO BẠN" featuring products with the highest sold count
 * Uses standard Nexus ProductCard and shadcn UI Button
 */
export const StoreBestSellersSection = ({
  products = [],
  onViewAll,
}) => {
  if (!products || products.length === 0) return null;

  return (
    <section aria-label="Gợi ý sản phẩm bán chạy" className="mt-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base sm:text-lg font-bold text-on-surface tracking-wide uppercase">
          GỢI Ý CHO BẠN
        </h2>
        {onViewAll && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onViewAll}
            className="text-primary hover:text-primary-container flex items-center gap-1 font-semibold text-xs sm:text-sm p-0 h-auto cursor-pointer"
          >
            <span>Xem Tất Cả</span>
            <span className="material-symbols-outlined text-[16px]">chevron_right</span>
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
        {products.map((product, idx) => (
          <ProductCard key={product.id} product={product} priority={idx < 6} />
        ))}
      </div>
    </section>
  );
};
