import { ProductCard } from '../catalog/ProductCard';
import { checkIsOutOfStock } from '../../utils/productUtils';

/**
 * StoreOutOfStockSection Component (Image 5 reference)
 * Section "HẾT HÀNG" featuring products that are completely out of stock:
 * Specifically checking if total stock is 0, overall stock is 0, or all variant items have stock/quantity === 0
 * Uses standard Nexus ProductCard with "Bán hết" circular watermark
 */
export const StoreOutOfStockSection = ({ products = [] }) => {
  // Filter products that have zero stock across variants or overall
  const outOfStockProducts = products.filter(checkIsOutOfStock);

  if (outOfStockProducts.length === 0) return null;

  return (
    <section aria-label="Sản phẩm đã bán hết" className="mt-8 mb-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base sm:text-lg font-bold text-on-surface tracking-wide uppercase">
          HẾT HÀNG
        </h2>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
        {outOfStockProducts.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
};
