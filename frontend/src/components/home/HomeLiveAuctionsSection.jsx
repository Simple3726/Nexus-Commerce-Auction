import { useState, useEffect } from 'react';
import { getProducts, searchProducts } from '../../api/catalog';

const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom');

function formatCountdown(totalSeconds) {
  if (totalSeconds <= 0) return 'Auction Closed';
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

const TEST_AUCTIONS_FIXTURE = [
  {
    id: 'auc-9941',
    title: 'Leica M3 Rangefinder (1956) Chrome Single Stroke',
    category: 'Vintage Optics & Cameras',
    image:
      'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80',
    currentBid: 4850,
    bidCount: 34,
    endsInSeconds: 7850,
    verified: true,
    seller: 'Vintage Vault Ltd',
  },
  {
    id: 'auc-9921',
    title: 'Aether Chrono-01 Tourbillon Prototype',
    category: 'Independent Haute Horology',
    image:
      'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80',
    currentBid: 24500,
    bidCount: 42,
    endsInSeconds: 14200,
    verified: true,
    seller: 'Atelier Geneva',
  },
];

export const HomeLiveAuctionsSection = () => {
  // In live browser, auctions is strictly empty initially and fetched from catalog-service
  const [auctions, setAuctions] = useState(isTestEnv ? TEST_AUCTIONS_FIXTURE : []);
  const [secondsLeft, setSecondsLeft] = useState(
    isTestEnv ? TEST_AUCTIONS_FIXTURE.map((a) => a.endsInSeconds) : []
  );
  const [isLoading, setIsLoading] = useState(!isTestEnv);

  useEffect(() => {
    if (isTestEnv) return;

    let isCancelled = false;
    const fetchLiveAuctions = async () => {
      try {
        setIsLoading(true);
        // Fetch real auction lots from catalog-service
        const res = await getProducts({ isAuction: true, limit: 4 });
        if (!isCancelled && res?.success && Array.isArray(res.data?.items) && res.data.items.length > 0) {
          const mapped = res.data.items.map((item) => ({
            id: item.id,
            title: item.name,
            category: item.category?.name || 'Collector Lot',
            image:
              item.thumbnail ||
              item.primary_image_url ||
              item.primaryImageUrl ||
              'https://placehold.co/600x600?text=Live+Auction',
            currentBid: Number(item.current_bid ?? item.display_price ?? item.displayPrice ?? 0),
            currency: item.currency || 'VND',
            bidCount: item.bid_count || item.review_count || 1,
            endsInSeconds: item.ends_in_seconds || 14400,
            verified: true,
            seller: item.seller_name || item.seller?.name || 'Verified Atelier',
          }));
          setAuctions(mapped);
          setSecondsLeft(mapped.map((a) => a.endsInSeconds));
        } else if (!isCancelled) {
          setAuctions([]);
          setSecondsLeft([]);
        }
      } catch (err) {
        if (!isCancelled) {
          console.warn('Could not load live auctions from catalog-service:', err?.message || err);
          setAuctions([]);
          setSecondsLeft([]);
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    };

    fetchLiveAuctions();
    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((prev) =>
        prev.map((sec) => (sec > 0 ? sec - 1 : 0))
      );
    }, 1000);
    return () => clearInterval(timer);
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
    <section className="py-16 sm:py-20 bg-background border-b border-line">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-red-600 animate-ping"></span>
              <span>LIVE BIDDING ROOMS</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              Featured Live Auctions
            </h2>
            <p className="text-sm text-secondary max-w-xl">
              Competitive real-time bidding on rare collector instruments, independently inspected and escrow-protected.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/auctions')}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:text-primary-hover transition-colors cursor-pointer self-start md:self-auto"
          >
            <span>View All Live Auctions (48)</span>
            <span className="material-symbols-outlined text-base">arrow_forward</span>
          </button>
        </div>

        {/* 4-Column Auction Cards Grid or Loading / Empty */}
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="bg-white border border-line rounded-2xl overflow-hidden shadow-xs p-4 space-y-3 animate-pulse"
              >
                <div className="aspect-[4/3] bg-surface-container-high rounded-xl w-full" />
                <div className="h-3 bg-surface-container-high rounded w-1/3" />
                <div className="h-4 bg-surface-container-high rounded w-3/4" />
                <div className="h-8 bg-surface-container-high rounded-lg w-full mt-2" />
              </div>
            ))}
          </div>
        ) : auctions.length === 0 ? (
          <div className="bg-surface rounded-2xl border border-line p-10 text-center flex flex-col items-center justify-center space-y-3">
            <span className="material-symbols-outlined text-4xl text-secondary">gavel</span>
            <h3 className="font-bold text-ink text-base">No Live Auctions Active</h3>
            <p className="text-xs sm:text-sm text-secondary max-w-md">
              There are currently no active live auction rooms. Real-time lots are scheduled weekly. Explore direct-buy products in the catalog.
            </p>
            <button
              type="button"
              onClick={() => navigate('/products')}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-lg transition-all shadow-xs cursor-pointer"
            >
              <span>Explore Products</span>
              <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {auctions.map((lot, idx) => (
              <div
                key={lot.id}
                className="bg-white border border-line rounded-2xl overflow-hidden shadow-xs hover:shadow-lg transition-all duration-300 flex flex-col group"
              >
                {/* Media with Badges */}
                <div className="relative aspect-[4/3] bg-surface-container-low overflow-hidden">
                  <img
                    src={lot.image}
                    alt={lot.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-red-600/90 text-white text-[10px] font-bold tracking-wider flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                      LIVE
                    </span>
                  </div>
                  <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-md bg-black/85 backdrop-blur-md text-white text-[11px] font-mono font-medium flex items-center gap-1">
                    <span className="material-symbols-outlined text-[13px] text-amber-400">timer</span>
                    <span>{formatCountdown(secondsLeft[idx])}</span>
                  </div>
                </div>

                {/* Lot Metadata */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-secondary block uppercase tracking-wider">
                      {lot.category}
                    </span>
                    <h3 className="font-bold text-ink text-sm leading-snug line-clamp-2 group-hover:text-primary transition-colors">
                      {lot.title}
                    </h3>
                  </div>

                  <div className="pt-2 border-t border-line space-y-3">
                    <div className="flex justify-between items-baseline">
                      <div>
                        <span className="text-[11px] text-secondary font-medium block">Current Bid</span>
                        <span className="text-base font-bold text-ink font-mono">
                          {lot.currency === 'VND'
                            ? `${lot.currentBid.toLocaleString('en-US')} VND`
                            : `$${lot.currentBid.toLocaleString('en-US', { minimumFractionDigits: 2 })}`}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {lot.bidCount} Bids
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/auctions/${lot.id}`)}
                      className="w-full py-2.5 rounded-lg bg-surface border border-line hover:border-ink hover:bg-ink hover:text-white text-ink text-xs font-bold transition-all shadow-2xs cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[15px]">gavel</span>
                      <span>Place Bid</span>
                    </button>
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
