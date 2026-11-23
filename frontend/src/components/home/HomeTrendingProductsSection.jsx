import { useState, useEffect } from 'react';
import { getProducts } from '../../api/catalog';
import {
  getProductReviewSummariesBatch,
  getProductReviewSummary,
  formatRatingNoRound,
} from '../../api/reviews';
import { getProductSalesStatsBatch } from '../../api/productSales';
import { isUuid, toProductPath } from '../../utils/productSlug';
import {
  useDispatch,
  useStore,
  isCacheFresh,
  isTestEnvironment,
  setHomeTrendingProductsCache,
  cacheProductReviewSummary,
  CATALOG_TTL_MS,
} from '../../store';

const CATEGORY_TABS = [
  { id: 'all', label: 'Tất cả tuyển chọn' },
  { id: 'Timepieces', label: 'Đồng hồ cao cấp' },
  { id: 'Audiophile', label: 'Âm thanh Hi-End' },
  { id: 'RealEstate', label: 'Bất động sản' },
  { id: 'Jobs', label: 'Tuyển dụng cấp cao' },
];

function translateCondition(cond) {
  const normalized = (cond || '').toUpperCase();
  if (normalized === 'NEW') return 'MỚI 100%';
  if (normalized === 'LIKE_NEW') return 'NHƯ MỚI';
  if (normalized === 'USED') return 'ĐÃ QUA SỬ DỤNG';
  if (normalized === 'MINT') return 'TUYỂN CHỌN';
  return cond || 'MỚI 100%';
}

function translateBadge(badge) {
  if (!badge || badge.toUpperCase() === 'DIRECT BUY') return 'MUA NGAY';
  return badge;
}

export const HomeTrendingProductsSection = () => {
  const dispatch = useDispatch();
  const reduxStore = useStore();
  const cachedTrending = !isTestEnvironment()
    ? reduxStore?.getState()?.catalog?.homeTrendingProducts
    : null;
  const hasCached = Array.isArray(cachedTrending);

  const [activeTab, setActiveTab] = useState('all');
  const [products, setProducts] = useState(() => (hasCached ? cachedTrending : []));
  const [isLoading, setIsLoading] = useState(() => !hasCached);
  const [reviewSummaries, setReviewSummaries] = useState(
    () => (!isTestEnvironment() && reduxStore?.getState()?.catalog?.reviewSummariesById) || {}
  );
  const [salesStats, setSalesStats] = useState({});

  useEffect(() => {
    let isCancelled = false;
    const catState = reduxStore?.getState()?.catalog;
    const isFresh =
      !isTestEnvironment() &&
      Array.isArray(catState?.homeTrendingProducts) &&
      isCacheFresh(catState?.homeTrendingFetchedAt, CATALOG_TTL_MS);

    if (isFresh) {
      return () => {
        isCancelled = true;
      };
    }

    const fetchTrending = async () => {
      try {
        if (!hasCached) setIsLoading(true);
        const res = await getProducts({ limit: 15 });
        if (!isCancelled && res?.success && Array.isArray(res.data?.items)) {
          const mapped = res.data.items.map((item) => {
            const catName = item.category?.name || '';
            const lowerCat = catName.toLowerCase();
            const isWatch =
              lowerCat.includes('watch') || lowerCat.includes('horology') || lowerCat.includes('đồng hồ');
            const isAudio =
              lowerCat.includes('audio') ||
              lowerCat.includes('headphone') ||
              lowerCat.includes('earbud') ||
              lowerCat.includes('âm thanh');
            const isEstate =
              Boolean(item.property_details) ||
              lowerCat.includes('real estate') ||
              lowerCat.includes('nhà đất') ||
              lowerCat.includes('bất động sản');
            const isCareer =
              Boolean(item.job_details) ||
              lowerCat.includes('job') ||
              lowerCat.includes('việc làm') ||
              lowerCat.includes('tuyển dụng');

            const priceNum = Number(item.display_price ?? item.displayPrice ?? 0);
            const originalPriceNum = Number(
              item.original_price ?? item.originalPrice ?? item.compare_at_price ?? item.compareAtPrice ?? 0
            );
            const discountPercent =
              originalPriceNum > priceNum && priceNum > 0
                ? Math.round(((originalPriceNum - priceNum) / originalPriceNum) * 100)
                : Number(item.discount_percent ?? item.discountPercent ?? 0);

            return {
              id: item.id,
              name: item.name,
              category: isWatch
                ? 'Timepieces'
                : isAudio
                  ? 'Audiophile'
                  : isEstate
                    ? 'RealEstate'
                    : isCareer
                      ? 'Jobs'
                      : 'Audiophile',
              categoryLabel: catName || 'Mua ngay',
              price: priceNum,
              originalPrice: originalPriceNum > priceNum ? originalPriceNum : 0,
              discountPercent,
              currency: item.currency || 'VND',
              priceFormatted:
                item.currency === 'VND' || !item.currency
                  ? `${priceNum.toLocaleString('vi-VN')} ₫`
                  : `$${priceNum.toLocaleString('en-US')}`,
              originalPriceFormatted:
                originalPriceNum > priceNum
                  ? item.currency === 'VND' || !item.currency
                    ? `${originalPriceNum.toLocaleString('vi-VN')} ₫`
                    : `$${originalPriceNum.toLocaleString('en-US')}`
                  : null,
              thumbnail:
                item.thumbnail ||
                item.primary_image_url ||
                item.primaryImageUrl ||
                (Array.isArray(item.images) && (item.images[0]?.url || item.images[0]?.imageUrl)) ||
                'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80',
              rating:
                item.rating !== undefined && item.rating !== null
                  ? Number(item.rating)
                  : item.averageRating !== undefined && item.averageRating !== null
                    ? Number(item.averageRating)
                    : 0,
              reviewCount: Number(item.review_count ?? item.reviewCount ?? 0),
              soldCount: Number(item.sold_count ?? item.soldCount ?? 0),
              badge: translateBadge(item.badge),
              condition: translateCondition(item.condition),
              inStock: item.status === 'ACTIVE',
              isRealEstate: isEstate,
              isJob: isCareer,
            };
          });
          setProducts(mapped);
          dispatch(setHomeTrendingProductsCache({ mapped, rawItems: res.data.items }));
        } else if (!isCancelled) {
          setProducts([]);
        }
      } catch (err) {
        if (!isCancelled) {
          console.warn('Could not load trending products from catalog-service:', err?.message || err);
          if (!hasCached) setProducts([]);
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    };

    fetchTrending();
    return () => {
      isCancelled = true;
    };
  }, [dispatch, reduxStore, hasCached]);

  // Fetch real per-product review summaries (rating & review count) from commerce-service
  useEffect(() => {
    const productIds = products
      .map((p) => p?.id)
      .filter((id) => id && isUuid(String(id)))
      .map(String);

    const missingIds = productIds.filter((id) => !reviewSummaries[id]);
    if (missingIds.length === 0) return;

    let isCancelled = false;

    const fetchSummaries = async () => {
      try {
        let batchMap = await getProductReviewSummariesBatch(missingIds);
        if (!(batchMap instanceof Map)) {
          const singleResults = await Promise.allSettled(
            missingIds.map((id) => getProductReviewSummary(id))
          );
          batchMap = new Map();
          missingIds.forEach((id, idx) => {
            if (singleResults[idx]?.status === 'fulfilled' && singleResults[idx].value) {
              batchMap.set(id, singleResults[idx].value);
            }
          });
        }

        if (isCancelled || !(batchMap instanceof Map) || batchMap.size === 0) return;

        const updates = {};
        batchMap.forEach((summary, id) => {
          if (summary) {
            updates[id] = summary;
            dispatch(cacheProductReviewSummary({ productId: id, summary }));
          }
        });
        if (Object.keys(updates).length > 0) {
          setReviewSummaries((prev) => ({ ...prev, ...updates }));
        }
      } catch (err) {
        console.warn('Could not load product review summaries:', err?.message || err);
      }
    };

    fetchSummaries();
    return () => {
      isCancelled = true;
    };
  }, [products, reviewSummaries, dispatch]);

  // Fetch real per-product sold quantities from commerce-service
  useEffect(() => {
    if (isTestEnvironment()) return;
    const productIds = products
      .map((p) => p?.id)
      .filter((id) => id && isUuid(String(id)))
      .map(String);

    const missingIds = productIds.filter((id) => !salesStats[id]);
    if (missingIds.length === 0) return;

    let isCancelled = false;
    getProductSalesStatsBatch(missingIds)
      .then((batchMap) => {
        if (isCancelled || !(batchMap instanceof Map) || batchMap.size === 0) return;
        const updates = {};
        batchMap.forEach((stats, id) => {
          if (stats) updates[id] = stats;
        });
        if (Object.keys(updates).length > 0) {
          setSalesStats((prev) => ({ ...prev, ...updates }));
        }
      })
      .catch(() => {});

    return () => {
      isCancelled = true;
    };
  }, [products, salesStats]);

  const filteredProducts =
    activeTab === 'all'
      ? products
      : products.filter((p) => p.category === activeTab);

  const navigate = (path) => {
    if (window.nexusNavigate) {
      window.nexusNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <section className="py-14 sm:py-16 bg-[#FAF9F5] border-b border-[#EAEAEA] relative">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-7">
        {/* Section Heading */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-[#E46E2E] tracking-widest uppercase block">
              Mua Ngay Giá Tốt • Flash Sale &amp; Tuyển Chọn
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#222222] tracking-tight">
              Sản phẩm nổi bật mua ngay
            </h2>
          </div>

          <button
            type="button"
            onClick={() => navigate('/products?sort=popular')}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#E46E2E] hover:text-[#cf5e22] transition-colors cursor-pointer self-start md:self-auto"
          >
            <span>Xem tất cả sản phẩm mua ngay</span>
            <span className="material-symbols-outlined text-base">arrow_forward</span>
          </button>
        </div>

        {/* Tab Filters */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#222222] text-white shadow-xs'
                  : 'bg-white border border-[#EAEAEA] text-[#434343] hover:text-[#222222] hover:border-[#222222]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* 4-to-5 Column Responsive Retail Grid */}
        {isLoading ? (
          <div
            role="status"
            aria-label="Đang tải sản phẩm nổi bật"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5"
          >
            {[...Array(10)].map((_, i) => (
              <div
                key={i}
                className="bg-white border border-[#EAEAEA] rounded-2xl overflow-hidden shadow-2xs p-4 space-y-3 animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#E6E4DD] rounded-xl w-full" />
                <div className="h-3.5 bg-[#E6E4DD] rounded w-1/3" />
                <div className="h-4 bg-[#E6E4DD] rounded w-3/4" />
                <div className="h-9 bg-[#E6E4DD] rounded-lg w-full pt-2" />
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#EAEAEA] p-12 text-center flex flex-col items-center justify-center space-y-3">
            <span className="material-symbols-outlined text-4xl text-[#434343]">inventory_2</span>
            <h3 className="font-bold text-[#222222] text-lg">Chưa có sản phẩm nào</h3>
            <p className="text-xs sm:text-sm text-[#434343] max-w-md">
              Hiện chưa có sản phẩm thuộc danh mục này. Vui lòng khám phá toàn bộ danh mục sản phẩm chính hãng đã xác thực.
            </p>
            <button
              type="button"
              onClick={() => navigate('/products?sort=popular')}
              className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 bg-[#E46E2E] hover:bg-[#cf5e22] text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
            >
              <span>Khám phá tất cả sản phẩm</span>
              <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5">
            {filteredProducts.slice(0, 10).map((product) => {
              const summary = reviewSummaries[String(product.id)];
              const effectiveRatingNum = Number(
                summary?.averageRating ?? product.rating ?? 0
              );
              const effectiveReviewCount = Number(
                summary?.totalReviews ?? product.reviewCount ?? 0
              );
              const formattedRating =
                effectiveRatingNum > 0 ? formatRatingNoRound(effectiveRatingNum) : '0.0';

              return (
              <div
                key={product.id}
                onClick={() => navigate(toProductPath(product.name, product.id))}
                className="bg-white border border-[#EAEAEA] hover:border-[#E46E2E]/40 rounded-2xl overflow-hidden shadow-2xs hover:shadow-md transition-all duration-300 flex flex-col group cursor-pointer"
              >
                {/* Media */}
                <div className="relative aspect-[4/3] bg-[#FAF9F5] overflow-hidden">
                  <img
                    src={product.thumbnail}
                    alt={product.name}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      const placeholder =
                        'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';
                      if (e.target.src !== placeholder) {
                        e.target.src = placeholder;
                      }
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    {product.discountPercent > 0 ? (
                      <span className="px-2 py-0.5 rounded-md bg-[#E46E2E] text-white text-[10px] font-bold shadow-xs tabular-nums">
                        -{product.discountPercent}%
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md bg-white/90 backdrop-blur-md text-[#222222] text-[10px] font-bold shadow-xs">
                        {product.badge}
                      </span>
                    )}
                  </div>
                  <div className="absolute bottom-2.5 left-2.5">
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#222222]/75 text-white backdrop-blur-md">
                      {product.condition}
                    </span>
                  </div>
                </div>

                {/* Content */}
                <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold text-[#434343] uppercase tracking-wider block truncate">
                      {product.categoryLabel}
                    </span>
                    <h3 className="font-bold text-[#222222] text-sm leading-snug group-hover:text-[#E46E2E] transition-colors line-clamp-2 min-h-[2.4rem]">
                      {product.name}
                    </h3>
                  </div>

                  <div className="pt-2.5 border-t border-[#EAEAEA]">
                    <div className="space-y-0.5">
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className="text-base font-extrabold text-[#222222] tabular-nums">
                          {product.priceFormatted}
                        </span>
                        {product.originalPriceFormatted && (
                          <span className="text-[11px] text-[#434343]/70 line-through tabular-nums">
                            {product.originalPriceFormatted}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#434343]">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <span
                            className={`material-symbols-outlined text-[13px] fill-icon ${
                              effectiveRatingNum > 0 ? 'text-[#E46E2E]' : 'text-[#434343]/40'
                            }`}
                          >
                            star
                          </span>
                          <span className="font-bold text-[#222222] tabular-nums">
                            {formattedRating}
                          </span>
                          <span className="text-[#434343]/80 tabular-nums">
                            ({effectiveReviewCount})
                          </span>
                        </span>
                        <span className="tabular-nums">
                          Đã bán {Math.max(Number(salesStats[String(product.id)]?.soldQuantity ?? 0), Number(product.soldCount ?? 0))}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

export default HomeTrendingProductsSection;
