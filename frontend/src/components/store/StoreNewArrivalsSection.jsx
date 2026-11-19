import { ProductCard } from '../catalog/ProductCard';

/**
 * StoreNewArrivalsSection Component (Image 3 reference)
 * Section "HÀNG MỚI VỀ" featuring recently added products in store
 * Uses standard Nexus ProductCard
 */
export const StoreNewArrivalsSection = ({ products = [] }) => {
  if (!products || products.length === 0) return null;

  return (
    <section aria-label="Hàng mới về tại cửa hàng" className="mt-8">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base sm:text-lg font-bold text-on-surface tracking-wide uppercase">
          HÀNG MỚI VỀ
        </h2>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
        {products.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
};
