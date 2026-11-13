import { useState, useEffect } from 'react';
import { fetchRelatedProductsFor } from '../../utils/relatedProducts';
import { ProductCard } from './ProductCard';

export function RelatedProductsSection({ currentProduct, preloadedProducts }) {
  const hasPreloaded = preloadedProducts !== undefined;
  const [products, setProducts] = useState(() => (hasPreloaded ? preloadedProducts : []));
  const [loading, setLoading] = useState(() => !hasPreloaded && Boolean(currentProduct?.id));

  useEffect(() => {
    if (hasPreloaded || !currentProduct?.id) return;

    let isMounted = true;

    const fetchRelated = async () => {
      setLoading(true);
      try {
        const items = await fetchRelatedProductsFor(currentProduct);
        if (isMounted) {
          setProducts(items);
        }
      } catch (err) {
        console.error('Lỗi khi tải sản phẩm liên quan từ API tìm kiếm:', err);
        if (isMounted) {
          setProducts([]);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchRelated();

    return () => {
      isMounted = false;
    };
  }, [
    hasPreloaded,
    currentProduct,
  ]);

  const displayedProducts = hasPreloaded ? preloadedProducts : products;
  const isSectionLoading = hasPreloaded ? false : loading;

  // If loading finished and no related products returned, hide section cleanly
  if (!isSectionLoading && displayedProducts.length === 0) {
    return null;
  }

  return (
    <section className="mt-12 pt-4 border-t border-line/60" aria-label="Sản phẩm liên quan">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div className="flex items-center gap-2.5">
          <span className="material-symbols-outlined text-[24px] text-[#E46E2E]">recommend</span>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-ink">Sản phẩm liên quan</h2>
            <p className="text-xs text-secondary mt-0.5">
              Gợi ý các sản phẩm cùng danh mục bạn có thể quan tâm
            </p>
          </div>
        </div>

        <a
          href={
            currentProduct?.category?.id
              ? `/products?categoryId=${currentProduct.category.id}`
              : '/products'
          }
          className="text-xs sm:text-sm font-semibold text-[#E46E2E] hover:text-[#ce5e20] flex items-center gap-1 transition-colors cursor-pointer group"
        >
          <span>Xem tất cả</span>
          <span className="material-symbols-outlined text-[16px] group-hover:translate-x-0.5 transition-transform">
            chevron_right
          </span>
        </a>
      </div>

      {/* Skeleton Loading State */}
      {isSectionLoading && (
        <div
          data-testid="related-products-skeleton"
          className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5"
        >
          {[...Array(4)].map((_, idx) => (
            <div
              key={idx}
              className="bg-white border border-line rounded-xl overflow-hidden p-4 space-y-3.5 animate-pulse shadow-2xs"
            >
              <div className="bg-neutral-200/80 aspect-square rounded-lg w-full" />
              <div className="h-3.5 bg-neutral-200/80 rounded w-1/3" />
              <div className="h-4 bg-neutral-200/80 rounded w-4/5" />
              <div className="h-5 bg-neutral-200/80 rounded w-1/2 mt-2" />
            </div>
          ))}
        </div>
      )}

      {/* Loaded Products Grid */}
      {!isSectionLoading && displayedProducts.length > 0 && (
        <div
          data-testid="related-products-grid"
          className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5"
        >
          {displayedProducts.map((item) => (
            <ProductCard key={item.id} product={item} />
          ))}
        </div>
      )}
    </section>
  );
}
