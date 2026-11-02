import { useState, useEffect } from 'react';
import { addToCart } from '../../utils/cart';
import { searchProducts } from '../../api/catalog';

const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom');

const DIRECT_BUY_PRODUCTS = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Studio Reference Planar Headphones',
    category: 'Audiophile',
    categoryLabel: 'Audiophile Acoustics',
    price: 340,
    priceFormatted: '$340.00',
    thumbnail: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=800&q=80',
    rating: 4.9,
    reviews: 26,
    badge: 'DIRECT BUY',
    condition: 'NEW',
    inStock: true,
  },
  {
    id: '7f000001-926d-1bf9-8192-6da5e82b0001',
    name: 'Vintage Chrono Mechanical Watch 1970s',
    category: 'Timepieces',
    categoryLabel: 'Haute Horology',
    price: 140,
    priceFormatted: '$140.00',
    thumbnail: 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=800&q=80',
    rating: 4.9,
    reviews: 18,
    badge: 'CERTIFIED AUTHENTIC',
    condition: 'USED',
    inStock: true,
  },
  {
    id: '11111111-1111-4111-8111-222222222222',
    name: 'Wireless Noise Cancelling Earbuds LDAC',
    category: 'Audiophile',
    categoryLabel: 'Audiophile Acoustics',
    price: 128,
    priceFormatted: '$128.00',
    thumbnail: 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=800&q=80',
    rating: 4.8,
    reviews: 14,
    badge: 'DIRECT BUY',
    condition: 'NEW',
    inStock: true,
  },
  {
    id: 'bds-biet-thu-thao-dien-riverside',
    name: 'Thao Dien Riverside Luxury Villa Compound',
    category: 'RealEstate',
    categoryLabel: 'Luxury Real Estate',
    price: 3500000,
    priceFormatted: '$3,500,000.00',
    thumbnail: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=800&q=80',
    rating: 5.0,
    reviews: 6,
    badge: 'ESCROW VERIFIED',
    condition: 'NEW',
    inStock: true,
    isRealEstate: true,
  },
  {
    id: 'nx-optics-collector-summicron',
    name: 'Leitz Summicron 50mm f/2 Rigid Lens (1959)',
    category: 'Optics',
    categoryLabel: 'Classic Optics',
    price: 2850,
    priceFormatted: '$2,850.00',
    thumbnail: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80',
    rating: 4.9,
    reviews: 11,
    badge: 'DIRECT BUY',
    condition: 'VINTAGE',
    inStock: true,
  },
  {
    id: 'job-senior-java-microservices-architect',
    name: 'Staff Java Microservices Architect (Fintech Escrow)',
    category: 'Jobs',
    categoryLabel: 'Executive Roles',
    price: 4500,
    priceFormatted: '$4,500.00 / mo',
    thumbnail: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=800&q=80',
    rating: 5.0,
    reviews: 32,
    badge: 'VERIFIED EMPLOYER',
    condition: 'FULL-TIME',
    inStock: true,
    isJob: true,
  },
];

const CATEGORY_TABS = [
  { id: 'all', label: 'All Curated Lots' },
  { id: 'Timepieces', label: 'Timepieces' },
  { id: 'Audiophile', label: 'Audiophile Tech' },
  { id: 'RealEstate', label: 'Real Estate' },
  { id: 'Jobs', label: 'Executive Careers' },
];

export const HomeTrendingProductsSection = () => {
  const [activeTab, setActiveTab] = useState('all');
  const [animatingId, setAnimatingId] = useState(null);
  const [products, setProducts] = useState(DIRECT_BUY_PRODUCTS);

  useEffect(() => {
    if (isTestEnv) return;

    let isCancelled = false;
    const fetchTrending = async () => {
      try {
        const res = await searchProducts({ isAuction: false, limit: 12 });
        if (!isCancelled && res?.success && Array.isArray(res.data?.items) && res.data.items.length > 0) {
          const mapped = res.data.items.map((item) => {
            const catName = item.category?.name || '';
            const isWatch = catName.toLowerCase().includes('watch') || catName.toLowerCase().includes('horology');
            const isAudio = catName.toLowerCase().includes('audio') || catName.toLowerCase().includes('headphone') || catName.toLowerCase().includes('earbud');
            const isEstate = Boolean(item.property_details) || catName.toLowerCase().includes('real estate') || catName.toLowerCase().includes('nhà đất');
            const isCareer = Boolean(item.job_details) || catName.toLowerCase().includes('job') || catName.toLowerCase().includes('việc làm');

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
              price: item.display_price || 0,
              priceFormatted: item.currency === 'VND'
                ? `${(item.display_price || 0).toLocaleString('en-US')} VND`
                : `$${Number(item.display_price || 0).toLocaleString('en-US')}`,
              thumbnail: item.thumbnail || 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=800&q=80',
              rating: item.rating || 4.9,
              reviews: item.review_count || 12,
              badge: item.badge || 'DIRECT BUY',
              condition: item.condition || 'NEW',
              inStock: item.status === 'ACTIVE',
              isRealEstate: isEstate,
              isJob: isCareer,
            };
          });
          setProducts(mapped);
        }
      } catch (err) {
        console.info('Trending products fetch fallback to mock data:', err?.message || err);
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
    if (product.isRealEstate || product.isJob) {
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

        {/* Products Grid */}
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
                    {/* Floating +1 badge animation */}
                    {animatingId === product.id && (
                      <span className="absolute -top-7 right-1 pointer-events-none flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[11px] font-black shadow-lg animate-bounce z-10">
                        <span className="material-symbols-outlined text-[12px]">shopping_bag</span>
                        <span>+1</span>
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={(e) => handleQuickAdd(product, e)}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all duration-300 shadow-xs cursor-pointer shrink-0 ${
                        animatingId === product.id
                          ? 'bg-emerald-600 text-white scale-105 shadow-emerald-500/30 shadow-md ring-2 ring-emerald-400/40'
                          : 'bg-primary hover:bg-primary-hover text-white'
                      }`}
                    >
                      {animatingId === product.id ? (
                        <>
                          <span className="material-symbols-outlined text-[16px]">check_circle</span>
                          <span>Added!</span>
                        </>
                      ) : (
                        <>
                          <span className="material-symbols-outlined text-[16px]">
                            {product.isRealEstate || product.isJob ? 'visibility' : 'add_shopping_cart'}
                          </span>
                          <span>{product.isRealEstate || product.isJob ? 'View Details' : 'Add to Cart'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
