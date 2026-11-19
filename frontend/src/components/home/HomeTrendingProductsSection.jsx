import { useState, useEffect } from 'react';
import { addToCart } from '../../utils/cart';
import { getProducts } from '../../api/catalog';
import { AnimatedCartIcon } from '../common/AnimatedCartIcon';
import { toProductPath } from '../../utils/productSlug';
import {
  useDispatch,
  useStore,
  isCacheFresh,
  isTestEnvironment,
  setHomeTrendingProductsCache,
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
  const [animatingId, setAnimatingId] = useState(null);
  const [products, setProducts] = useState(() => (hasCached ? cachedTrending : []));
  const [isLoading, setIsLoading] = useState(() => !hasCached);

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
        const res = await getProducts({ limit: 12 });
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
              priceFormatted:
                item.currency === 'VND' || !item.currency
                  ? `${priceNum.toLocaleString('vi-VN')} ₫`
                  : `$${priceNum.toLocaleString('en-US')}`,
              thumbnail:
                item.thumbnail ||
                item.primary_image_url ||
                item.primaryImageUrl ||
                (Array.isArray(item.images) && (item.images[0]?.url || item.images[0]?.imageUrl)) ||
                'https://placehold.co/600x600?text=NEXUS',
              rating: item.rating ?? item.averageRating ?? null,
              reviews: item.review_count ?? item.reviewCount ?? 0,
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

  const handleQuickAdd = (product, e) => {
    e.stopPropagation();
    if (product.isRealEstate || product.isJob) {
      navigate(toProductPath(product.name, product.id));
      return;
    }

    addToCart({
      id: product.id,
      name: product.name,
      price: product.price,
      thumbnail: product.thumbnail,
      badge: product.badge,
      quantity: 1,
      isAuction: false,
    });

    setAnimatingId(product.id);
    setTimeout(() => {
      setAnimatingId(null);
    }, 1800);
  };

  return (
    <section className="py-16 sm:py-20 bg-surface-container-lowest border-b border-line relative">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Section Heading & Category Tabs */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2">
            <span className="text-xs font-bold text-primary tracking-widest uppercase block">
              Mua sắm trực tiếp tuyển chọn
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              Sản phẩm nổi bật mua ngay
            </h2>
          </div>

          <button
            type="button"
            onClick={() => navigate('/products')}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:text-primary-hover transition-colors cursor-pointer self-start md:self-auto"
          >
            <span>Xem tất cả sản phẩm mua ngay</span>
            <span className="material-symbols-outlined text-base">arrow_forward</span>
          </button>
        </div>

        {/* Tab Filters */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-ink text-white shadow-xs'
                  : 'bg-surface border border-line text-secondary hover:text-ink hover:border-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Products Grid or Loading Skeleton / Empty State */}
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {[...Array(3)].map((_, i) => (
              <div
                key={i}
                className="bg-white border border-line rounded-2xl overflow-hidden shadow-2xs p-5 space-y-4 animate-pulse"
              >
                <div className="aspect-[4/3] bg-surface-container-high rounded-xl w-full" />
                <div className="h-4 bg-surface-container-high rounded w-1/3" />
                <div className="h-5 bg-surface-container-high rounded w-3/4" />
                <div className="h-10 bg-surface-container-high rounded-lg w-full pt-2" />
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="bg-surface rounded-2xl border border-line p-12 text-center flex flex-col items-center justify-center space-y-3">
            <span className="material-symbols-outlined text-4xl text-secondary">inventory_2</span>
            <h3 className="font-bold text-ink text-lg">Chưa có sản phẩm nào</h3>
            <p className="text-xs sm:text-sm text-secondary max-w-md">
              Hiện chưa có sản phẩm thuộc danh mục này. Vui lòng khám phá toàn bộ danh mục sản phẩm chính hãng đã xác thực.
            </p>
            <button
              type="button"
              onClick={() => navigate('/products')}
              className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
            >
              <span>Khám phá tất cả sản phẩm</span>
              <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {filteredProducts.map((product) => (
              <div
                key={product.id}
                onClick={() => navigate(toProductPath(product.name, product.id))}
                className={`bg-white border rounded-2xl overflow-hidden shadow-2xs hover:shadow-lg transition-all duration-300 flex flex-col group cursor-pointer ${
                  animatingId === product.id
                    ? 'border-emerald-500 ring-2 ring-emerald-500/30 scale-[1.01]'
                    : 'border-line'
                }`}
              >
                {/* Media */}
                <div className="relative aspect-[4/3] bg-surface-container-low overflow-hidden">
                  <img
                    src={product.thumbnail}
                    alt={product.name}
                    onError={(e) => {
                      const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';
                      if (e.target.src !== placeholder) {
                        e.target.src = placeholder;
                      }
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-3 left-3">
                    <span className="px-2.5 py-1 rounded-md bg-white/90 backdrop-blur-md text-ink text-[11px] font-bold shadow-xs">
                      {product.badge}
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-3">
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-black/70 text-white backdrop-blur-md">
                      {product.condition}
                    </span>
                  </div>
                </div>

                {/* Content */}
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-secondary uppercase tracking-wider block">
                      {product.categoryLabel}
                    </span>
                    <h3 className="font-bold text-ink text-base leading-snug group-hover:text-primary transition-colors line-clamp-2">
                      {product.name}
                    </h3>
                  </div>

                  <div className="pt-3 border-t border-line flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] text-secondary font-medium block">Giá mua ngay (Ký quỹ)</span>
                      <span className="text-lg font-bold text-ink font-mono">
                        {product.priceFormatted}
                      </span>
                    </div>

                    <div className="relative shrink-0">
                      <button
                        type="button"
                        aria-label={product.isRealEstate || product.isJob ? 'Xem chi tiết' : 'Thêm vào giỏ'}
                        onClick={(e) => handleQuickAdd(product, e)}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all duration-300 shadow-xs cursor-pointer shrink-0 ${
                          animatingId === product.id
                            ? 'bg-emerald-600 text-white scale-105 shadow-emerald-500/30 shadow-md ring-2 ring-emerald-400/40'
                            : 'bg-primary hover:bg-primary-hover text-white'
                        }`}
                      >
                        {product.isRealEstate || product.isJob ? (
                          <>
                            <span className="material-symbols-outlined text-[16px]">visibility</span>
                            <span>Xem chi tiết</span>
                          </>
                        ) : (
                          <>
                            <AnimatedCartIcon isAdded={animatingId === product.id} className="w-4 h-4" />
                            <span>{animatingId === product.id ? 'Đã thêm!' : 'Thêm vào giỏ'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default HomeTrendingProductsSection;
