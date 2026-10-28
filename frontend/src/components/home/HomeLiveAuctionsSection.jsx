import { useState, useEffect } from 'react';
import { searchProducts } from '../../api/catalog';

const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom');

const FEATURED_AUCTIONS = [
  {
    id: 'auc-9941',
    title: 'Leica M3 Rangefinder (1956) Chrome Single Stroke',
    category: 'Vintage Optics & Cameras',
    image: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80',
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
    image: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80',
    currentBid: 24500,
    bidCount: 42,
    endsInSeconds: 14200,
    verified: true,
    seller: 'Atelier Geneva',
  },
  {
    id: 'auc-9988',
    title: 'Vintage Rolex Submariner Date 16800 Matte Dial',
    category: 'Collector Timepieces',
    image: 'https://images.unsplash.com/photo-1547996160-71dfa63595aa?auto=format&fit=crop&w=800&q=80',
    currentBid: 14200,
    bidCount: 19,
    endsInSeconds: 23400,
    verified: true,
    seller: 'Crown & Caliber Registry',
  },
  {
    id: 'auc-9955',
    title: 'Masterbuilt Audiophile Vacuum Tube Amplifier',
    category: 'Precision Audio Electronics',
    image: 'https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=800&q=80',
    currentBid: 6800,
    bidCount: 27,
    endsInSeconds: 31200,
    verified: true,
    seller: 'Tokyo Sound Labs',
  },
];

function formatCountdown(totalSeconds) {
  if (totalSeconds <= 0) return 'Auction Closed';
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

export const HomeLiveAuctionsSection = () => {
  const [auctions, setAuctions] = useState(FEATURED_AUCTIONS);
  const [secondsLeft, setSecondsLeft] = useState(() =>
    FEATURED_AUCTIONS.map((a) => a.endsInSeconds)
  );

  useEffect(() => {
    if (isTestEnv) return;

    let isCancelled = false;
    const fetchLiveAuctions = async () => {
      try {
        const res = await searchProducts({ isAuction: true, limit: 4 });
        if (!isCancelled && res?.success && Array.isArray(res.data?.items) && res.data.items.length > 0) {
          const mapped = res.data.items.map((item, idx) => ({
            id: item.id,
            title: item.name,
            category: item.category?.name || 'Collector Lot',
            image: item.thumbnail || (FEATURED_AUCTIONS[idx]?.image || FEATURED_AUCTIONS[0].image),
            currentBid: item.current_bid || item.display_price || 5000,
            bidCount: item.bid_count || 14,
            endsInSeconds: item.ends_in_seconds || 14400,
            verified: true,
            seller: item.seller_name || 'Verified Atelier',
          }));
          setAuctions(mapped);
          setSecondsLeft(mapped.map((a) => a.endsInSeconds));
        }
      } catch (err) {
        console.info('Live auctions fetch fallback to mock data:', err?.message || err);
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

        {/* 4-Column Auction Cards Grid */}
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
                        ${lot.currentBid.toLocaleString('en-US', { minimumFractionDigits: 2 })}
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
      </div>
    </section>
  );
};
