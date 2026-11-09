import { useState, useEffect } from 'react';
import { getProducts, MOCK_PRODUCT_LIST } from '../../api/catalog';
import { ProductCard } from './ProductCard';

export function RelatedProductsSection({ currentProduct }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const fetchRelated = async () => {
      setLoading(true);
      try {
        const categoryId = currentProduct?.category?.id;
        const currentId = currentProduct?.id;

        // Try querying products by category first
        let items = [];
        if (categoryId) {
          const res = await getProducts({ categoryId, limit: 12 });
          if (res?.data?.items && Array.isArray(res.data.items)) {
            items = res.data.items.filter((p) => p.id !== currentId);
          }
        }

        // If category returned fewer than 4 items, backfill with general catalog items
        if (items.length < 4) {
          const generalRes = await getProducts({ limit: 12 });
          if (generalRes?.data?.items && Array.isArray(generalRes.data.items)) {
            const extra = generalRes.data.items.filter(
              (p) => p.id !== currentId && !items.some((existing) => existing.id === p.id)
            );
            items = [...items, ...extra];
          }
        }

        // Fallback to mock product list if still empty
        if (items.length === 0 && Array.isArray(MOCK_PRODUCT_LIST?.data?.items)) {
          items = MOCK_PRODUCT_LIST.data.items.filter((p) => p.id !== currentId);
        }

        if (isMounted) {
          setProducts(items.slice(0, 4));
        }
      } catch {
        // Fallback to static mock on error
        if (isMounted) {
          const fallback = (MOCK_PRODUCT_LIST?.data?.items || []).filter(
            (p) => p.id !== currentProduct?.id
          );
          setProducts(fallback.slice(0, 4));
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
  }, [currentProduct?.id, currentProduct?.category?.id]);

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
      {loading && (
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
      {!loading && products.length > 0 && (
        <div
          data-testid="related-products-grid"
          className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5"
        >
          {products.map((item) => (
            <ProductCard key={item.id} product={item} />
          ))}
        </div>
      )}
    </section>
  );
}
