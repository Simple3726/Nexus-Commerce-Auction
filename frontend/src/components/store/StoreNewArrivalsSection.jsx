import { StoreProductCard } from './StoreProductCard';

/**
 * StoreNewArrivalsSection Component (Image 3 reference)
 * Section "HÀNG MỚI VỀ" featuring recently added products in store
 */
export const StoreNewArrivalsSection = ({ products = [] }) => {
  if (!products || products.length === 0) return null;

  return (
    <section aria-label="Hàng mới về tại cửa hàng" className="mt-8">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm sm:text-base font-bold text-neutral-800 tracking-wide uppercase">
          HÀNG MỚI VỀ
        </h2>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3">
        {products.map((product) => (
          <StoreProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
};

