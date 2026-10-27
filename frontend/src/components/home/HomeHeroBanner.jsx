import { useState, useEffect } from 'react';
import { searchProducts } from '../../api/catalog';

const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom');

const DEFAULT_SPOTLIGHT = {
  title: 'Vintage Chrono Mechanical Watch 1970s',
  category: 'Haute Horology',
  spec: 'Valjoux 72',
  priceFormatted: '$4,850.00 USD',
  bidCountText: '34 Bids Placed',
  timeText: 'Ends in 02h 45m',
  image: 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1200&q=80',
  link: '/auctions',
};

export const HomeHeroBanner = () => {
  const [spotlight, setSpotlight] = useState(DEFAULT_SPOTLIGHT);

  useEffect(() => {
    if (isTestEnv) return;

    let isCancelled = false;
    const fetchSpotlight = async () => {
      try {
        const res = await searchProducts({ isAuction: true, limit: 1 });
        if (!isCancelled && res?.success && res.data?.items?.length > 0) {
          const topLot = res.data.items[0];
          setSpotlight({
            title: topLot.name,
            category: topLot.category?.name || 'Featured Lot',
            spec: topLot.condition || 'Verified',
            priceFormatted: topLot.currency === 'VND'
              ? `${(topLot.display_price || topLot.current_bid || 0).toLocaleString('en-US')} VND`
              : `$${(topLot.display_price || topLot.current_bid || 0).toLocaleString('en-US')}`,
            bidCountText: `${topLot.bid_count || 1} Bids Placed`,
            timeText: 'Live Bidding',
            image: topLot.thumbnail || DEFAULT_SPOTLIGHT.image,
            link: `/auctions/${topLot.id}`,
          });
        }
      } catch (err) {
        console.info('Spotlight fetch fallback to default:', err?.message || err);
      }
    };

    fetchSpotlight();
    return () => {
      isCancelled = true;
    };
  }, []);

  const navigate = (path) => {
    if (window.nexusNavigate) {
      window.nexusNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-surface-container-low via-background to-background pt-12 pb-16 lg:pt-20 lg:pb-24 border-b border-line">
      {/* Subtle luxury background radial glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[450px] bg-gradient-to-tr from-primary/5 via-brand/5 to-transparent blur-3xl pointer-events-none" />

      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          {/* Left Column: Editorial Headline & Actions */}
          <div className="lg:col-span-7 space-y-6 lg:space-y-8 text-center lg:text-left">
            {/* Trust Certification Pill */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-line shadow-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
              <span className="text-xs font-semibold text-secondary tracking-wide uppercase">
                Nexus Escrow Verified • Certified Authentic
              </span>
            </div>

            {/* Main Editorial Headline */}
            <div className="space-y-3">
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-ink tracking-tight leading-[1.12]">
                Where Rare Finds Meet{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-brand to-primary-container">
                  Uncompromising Trust.
                </span>
              </h1>
              <p className="text-base sm:text-lg text-secondary max-w-2xl mx-auto lg:mx-0 leading-relaxed font-normal">
                The trusted marketplace for luxury watches, audio gear, fine optics, and prime real estate. Every transaction backed by secure buyer escrow, 7-day physical inspection, and fully insured delivery.
              </p>
            </div>

            {/* Dual Action CTAs */}
            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 pt-2">
              <button
                type="button"
                onClick={() => navigate('/auctions')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-ink hover:bg-black text-white text-sm font-semibold transition-all shadow-md hover:shadow-lg cursor-pointer group"
              >
                <span className="w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
                <span>Explore Live Auctions</span>
                <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">
                  arrow_forward
                </span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/products')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-white hover:bg-surface-container-low border border-line text-ink text-sm font-semibold transition-all shadow-xs cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px] text-primary">
                  shopping_bag
                </span>
                <span>Direct Buy Catalog</span>
              </button>
            </div>

            {/* Trust Telemetry Metrics */}
            <div className="pt-6 border-t border-line grid grid-cols-2 sm:grid-cols-4 gap-4 text-left">
              <div className="space-y-0.5">
                <span className="text-xl sm:text-2xl font-bold text-ink tracking-tight">$48.5M+</span>
                <p className="text-xs text-secondary">Escrow Protected</p>
              </div>
              <div className="space-y-0.5">
                <span className="text-xl sm:text-2xl font-bold text-ink tracking-tight">100%</span>
                <p className="text-xs text-secondary">100% Authentic</p>
              </div>
              <div className="space-y-0.5">
                <span className="text-xl sm:text-2xl font-bold text-emerald-700 tracking-tight">48 Live</span>
                <p className="text-xs text-secondary">Live Auctions</p>
              </div>
              <div className="space-y-0.5">
                <span className="text-xl sm:text-2xl font-bold text-ink tracking-tight">7-Day</span>
                <p className="text-xs text-secondary">Return Window</p>
              </div>
            </div>
          </div>

          {/* Right Column: Hero Spotlight Feature Card */}
          <div className="lg:col-span-5 relative">
            <div className="relative mx-auto max-w-md bg-white border border-line rounded-2xl p-4 shadow-xl overflow-hidden group hover:border-primary/40 transition-all duration-300">
              {/* Image with Badges */}
              <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-surface-container-low">
                <img
                  src={spotlight.image}
                  alt={spotlight.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute top-3 left-3 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/80 backdrop-blur-md text-white text-xs font-semibold">
                    <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
                    FEATURED LOT
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-md text-ink text-[11px] font-bold">
                    Reserve Met
                  </span>
                </div>
                <div className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-black/85 backdrop-blur-md text-white text-xs font-mono font-medium flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px] text-amber-400">timer</span>
                  <span>{spotlight.timeText}</span>
                </div>
              </div>

              {/* Lot Details */}
              <div className="pt-4 space-y-3">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <span className="text-[11px] font-bold text-primary uppercase tracking-wider">
                      {spotlight.category}
                    </span>
                    <h3 className="font-bold text-ink text-base line-clamp-1">
                      {spotlight.title}
                    </h3>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-surface border border-line text-secondary">
                    {spotlight.spec}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-surface-container-low border border-line flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-secondary block font-medium">Leading Bid</span>
                    <span className="text-lg font-bold text-ink font-mono">{spotlight.priceFormatted}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-secondary block font-medium">Activity</span>
                    <span className="text-xs font-semibold text-emerald-700">{spotlight.bidCountText}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => navigate(spotlight.link || '/auctions')}
                  className="w-full py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-[16px]">gavel</span>
                  <span>Enter Live Auction Room</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
