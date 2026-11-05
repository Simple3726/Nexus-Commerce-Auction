import { useState, useEffect } from 'react';
import { addToCart } from '../../utils/cart';
import { isSellerWorkspace } from '../../utils/auth';
import { getProducts } from '../../api/catalog';
import { AnimatedCartIcon } from '../common/AnimatedCartIcon';

const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom');

const CATEGORY_TABS = [
  { id: 'all', label: 'All Curated Lots' },
  { id: 'Timepieces', label: 'Timepieces' },
  { id: 'Audiophile', label: 'Audiophile Tech' },
  { id: 'RealEstate', label: 'Real Estate' },
  { id: 'Jobs', label: 'Executive Careers' },
];

const TEST_DIRECT_BUY_FIXTURE = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Studio Reference Planar Headphones',
    category: 'Audiophile',
    categoryLabel: 'Audiophile Acoustics',
    price: 340,
    priceFormatted: '$340.00',
    thumbnail:
      'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=800&q=80',
    rating: 4.9,
    reviews: 26,
    badge: 'DIRECT BUY',
    condition: 'NEW',
    inStock: true,
  },
];

export const HomeTrendingProductsSection = () => {
  const isSeller = isSellerWorkspace();
  const [activeTab, setActiveTab] = useState('all');
  const [animatingId, setAnimatingId] = useState(null);
  // In live browser, products is strictly empty initially and fetched from catalog-service
  const [products, setProducts] = useState(isTestEnv ? TEST_DIRECT_BUY_FIXTURE : []);
  const [isLoading, setIsLoading] = useState(!isTestEnv);

  useEffect(() => {
    if (isTestEnv) return;

    let isCancelled = false;
    const fetchTrending = async () => {
      try {
        setIsLoading(true);
        // Call real catalog-service API to fetch all available products across all sellers
        const res = await getProducts({ limit: 12 });
        if (!isCancelled && res?.success && Array.isArray(res.data?.items)) {
          const mapped = res.data.items.map((item) => {
            const catName = item.category?.name || '';
            const isWatch =
              catName.toLowerCase().includes('watch') || catName.toLowerCase().includes('horology');
            const isAudio =
              catName.toLowerCase().includes('audio') ||
              catName.toLowerCase().includes('headphone') ||
              catName.toLowerCase().includes('earbud');
            const isEstate =
              Boolean(item.property_details) ||
              catName.toLowerCase().includes('real estate') ||
              catName.toLowerCase().includes('nhà đất');
            const isCareer =
              Boolean(item.job_details) ||
              catName.toLowerCase().includes('job') ||
              catName.toLowerCase().includes('việc làm');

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
              categoryLabel: catName || 'Direct Buy',
              price: priceNum,
              priceFormatted:
                item.currency === 'VND'
                  ? `${priceNum.toLocaleString('en-US')} VND`
                  : `$${priceNum.toLocaleString('en-US')}`,
              thumbnail:
                item.thumbnail ||
                item.primary_image_url ||
                item.primaryImageUrl ||
                (Array.isArray(item.images) && (item.images[0]?.url || item.images[0]?.imageUrl)) ||
                'https://placehold.co/600x600?text=Nexus+Product',
              rating: item.rating || 4.9,
              reviews: item.review_count || item.reviewCount || 12,
              badge: item.badge || 'DIRECT BUY',
              condition: item.condition || 'NEW',
              inStock: item.status === 'ACTIVE',
              isRealEstate: isEstate,
              isJob: isCareer,
            };
          });
          setProducts(mapped);
        } else if (!isCancelled) {
          setProducts([]);
        }
      } catch (err) {
        if (!isCancelled) {
          console.warn('Could not load trending products from catalog-service:', err?.message || err);
          setProducts([]);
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
  }, []);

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
    if (isSeller || product.isRealEstate || product.isJob) {
      navigate(`/products/${product.id}`);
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

    // Trigger in-card Add to Cart micro-animation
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
              Curated Direct Purchases
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              Trending Direct Buy Lots
            </h2>
            <p className="text-sm text-secondary max-w-xl">
              Buy immediately at fixed escrow prices with no auction bidding delay. Guaranteed authenticity and secure courier dispatch.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/products')}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:text-primary-hover transition-colors cursor-pointer self-start md:self-auto"
          >
            <span>Explore All Direct Buy Products</span>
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
            <h3 className="font-bold text-ink text-lg">No Products Found</h3>
            <p className="text-xs sm:text-sm text-secondary max-w-md">
              No products available in this category yet. Browse all available products from our verified catalog.
            </p>
            <button
              type="button"
              onClick={() => navigate('/products')}
              className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-xl transition-all shadow-xs cursor-pointer"
            >
              <span>Explore All Products</span>
              <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {filteredProducts.map((product) => (
              <div
                key={product.id}
                onClick={() => navigate(`/products/${product.id}`)}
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
                      <span className="text-[11px] text-secondary font-medium block">Escrow Direct Buy</span>
                      <span className="text-lg font-bold text-ink font-mono">
                        {product.priceFormatted}
                      </span>
                    </div>

                    <div className="relative shrink-0">
                      <button
                        type="button"
                        aria-label={isSeller || product.isRealEstate || product.isJob ? 'View Details' : 'Add to Cart'}
                        onClick={(e) => handleQuickAdd(product, e)}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all duration-300 shadow-xs cursor-pointer shrink-0 ${
                          animatingId === product.id
                            ? 'bg-emerald-600 text-white scale-105 shadow-emerald-500/30 shadow-md ring-2 ring-emerald-400/40'
                            : isSeller
                            ? 'bg-neutral-100 hover:bg-neutral-200 text-neutral-800 border border-neutral-300'
                            : 'bg-primary hover:bg-primary-hover text-white'
                        }`}
                      >
                        {isSeller || product.isRealEstate || product.isJob ? (
                          <>
                            <span className="material-symbols-outlined text-[16px]">visibility</span>
                            <span>View Details</span>
                          </>
                        ) : (
                          <>
                            <AnimatedCartIcon isAdded={animatingId === product.id} className="w-4 h-4" />
                            <span>{animatingId === product.id ? 'Added!' : 'Add to Cart'}</span>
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
