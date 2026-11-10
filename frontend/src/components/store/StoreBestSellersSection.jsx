import { StoreProductCard } from './StoreProductCard';

/**
 * StoreBestSellersSection Component (Image 2 reference)
 * Section "GỢI Ý CHO BẠN" featuring products with the highest sold count
 */
export const StoreBestSellersSection = ({
  products = [],
  onViewAll,
}) => {
  if (!products || products.length === 0) return null;

  return (
    <section aria-label="Gợi ý sản phẩm bán chạy" className="mt-6">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm sm:text-base font-bold text-neutral-800 tracking-wide uppercase">
          GỢI Ý CHO BẠN
        </h2>
        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="text-xs sm:text-sm font-medium text-[#ee4d2d] hover:text-[#d83f20] flex items-center gap-0.5 cursor-pointer"
          >
            <span>Xem Tất Cả</span>
            <span className="material-symbols-outlined text-[15px]">chevron_right</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3">
        {products.map((product) => (
          <StoreProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
};

