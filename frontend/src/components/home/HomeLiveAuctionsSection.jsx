import { useState, useEffect, useMemo } from 'react';
import { getAuctionDiscoveryList } from '../../api/auction';
import { toAuctionPath } from '../../utils/productSlug';
import {
  useDispatch,
  useStore,
  isCacheFresh,
  isTestEnvironment,
  setHomeLiveAuctionsCache,
  CATALOG_TTL_MS,
} from '../../store';

const AUCTION_FILTER_TABS = [
  { id: 'ENDING_SOON', label: 'Sắp kết thúc' },
  { id: 'MOST_BIDS', label: 'Sôi nổi nhất' },
  { id: 'ZERO_START', label: 'Giá khởi điểm 0Đ' },
  { id: 'UPCOMING', label: 'Sắp diễn ra' },
];

function formatCountdownHMS(totalSeconds, isUpcoming = false) {
  if (!totalSeconds || totalSeconds <= 0) {
    return isUpcoming ? 'Sắp mở' : 'Đã kết thúc';
  }
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function mapAuctionItem(item) {
  return {
    id: item.id,
    slug: item.slug ?? null,
    title: item.product_name || item.productName || item.title || 'Phiên đấu giá trực tiếp',
    category: item.category_name || item.category?.name || 'Đấu giá trực tiếp',
    image:
      item.image_url ||
      item.imageUrl ||
      item.thumbnail ||
      'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=800&q=80',
    currentBid: Number(
      item.current_price ?? item.currentPrice ?? item.starting_price ?? item.startingPrice ?? 0
    ),
    startingPrice: Number(item.starting_price ?? item.startingPrice ?? 0),
    currency: item.currency || 'VND',
    bidCount: Number(item.bid_count ?? item.bidCount ?? 0),
    endsInSeconds: Math.max(0, Number(item.ends_in_seconds ?? item.endsInSeconds ?? 0)),
    status: String(item.status || 'LIVE').toUpperCase(),
    seller: item.seller_name || item.seller?.name || 'Đối tác đã xác thực',
  };
}

export const HomeLiveAuctionsSection = () => {
  const dispatch = useDispatch();
  const reduxStore = useStore();
  const cachedAuctions = !isTestEnvironment()
    ? reduxStore?.getState()?.catalog?.homeLiveAuctions
    : null;
  const hasCached = Array.isArray(cachedAuctions);

  const [activeFilter, setActiveFilter] = useState('ENDING_SOON');
  const [liveAuctions, setLiveAuctions] = useState(() => (hasCached ? cachedAuctions : []));
  const [upcomingAuctions, setUpcomingAuctions] = useState([]);
  const [isLoading, setIsLoading] = useState(() => !hasCached);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    let isCancelled = false;
    const catState = reduxStore?.getState()?.catalog;
    const isFresh =
      !isTestEnvironment() &&
      Array.isArray(catState?.homeLiveAuctions) &&
      isCacheFresh(catState?.homeLiveAuctionsFetchedAt, CATALOG_TTL_MS);

    const fetchAuctions = async () => {
      try {
        if (!hasCached && !isFresh) setIsLoading(true);
        const [liveItems, upcomingItems] = await Promise.all([
          isFresh
            ? Promise.resolve(catState.homeLiveAuctions)
            : getAuctionDiscoveryList({ status: 'LIVE', page: 0, size: 12 }),
          getAuctionDiscoveryList({ status: 'UPCOMING', page: 0, size: 8 }).catch(() => []),
        ]);

        if (!isCancelled) {
          if (!isFresh) {
            const mappedLive = Array.isArray(liveItems) ? liveItems.map(mapAuctionItem) : [];
            setLiveAuctions(mappedLive);
            dispatch(setHomeLiveAuctionsCache({ mapped: mappedLive, rawItems: liveItems }));
          }
          const mappedUpcoming = Array.isArray(upcomingItems) ? upcomingItems.map(mapAuctionItem) : [];
          setUpcomingAuctions(mappedUpcoming);
        }
      } catch (err) {
        if (!isCancelled) {
          console.warn('Could not load live auctions from auction-service:', err?.message || err);
          if (!hasCached) setLiveAuctions([]);
        }
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    };

    fetchAuctions();
    return () => {
      isCancelled = true;
    };
  }, [dispatch, reduxStore, hasCached]);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const displayedAuctions = useMemo(() => {
    if (activeFilter === 'UPCOMING') {
      return upcomingAuctions.slice(0, 4);
    }
    const list = [...liveAuctions];
    if (activeFilter === 'MOST_BIDS') {
      list.sort((a, b) => b.bidCount - a.bidCount);
    } else if (activeFilter === 'ZERO_START') {
      const zeroStart = list.filter((a) => a.startingPrice === 0);
      const target = zeroStart.length > 0 ? zeroStart : list.sort((a, b) => a.currentBid - b.currentBid);
      return target.slice(0, 4);
    } else {
      list.sort((a, b) => (a.endsInSeconds || Infinity) - (b.endsInSeconds || Infinity));
    }
    return list.slice(0, 4);
  }, [activeFilter, liveAuctions, upcomingAuctions]);

  const navigate = (path) => {
    if (window.nexusNavigate) {
      window.nexusNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <section className="py-14 sm:py-16 bg-[#F4F1EA]/75 border-b border-[#EAEAEA]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-7">
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#E46E2E]/30 text-[#E46E2E] text-xs font-bold shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-[#E46E2E] animate-ping" />
              <span>ĐẤU GIÁ ĐANG DIỄN RA • LIVE</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#222222] tracking-tight">
              Phiên đấu giá nổi bật
            </h2>
            <p className="text-sm text-[#434343] max-w-xl">
              Cạnh tranh giá trực tiếp theo thời gian thực cho các sản phẩm giá trị cao, được kiểm định độc lập và bảo vệ bởi ký quỹ Nexus.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/auctions')}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-[#E46E2E] hover:text-[#cf5e22] transition-colors cursor-pointer self-start lg:self-auto"
          >
            <span>Xem tất cả phiên đấu giá</span>
            <span className="material-symbols-outlined text-base">arrow_forward</span>
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {AUCTION_FILTER_TABS.map((tab) => {
            const isSelected = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setActiveFilter(tab.id)}
                className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#222222] text-white shadow-xs'
                    : 'bg-white border border-[#EAEAEA] text-[#434343] hover:border-[#222222] hover:text-[#222222]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Auction Cards Grid */}
        {isLoading ? (
          <div
            role="status"
            aria-label="Đang tải phiên đấu giá"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
          >
            {[...Array(4)].map((_, i) => (
              <div
                key={i}
                className="bg-white border border-[#EAEAEA] rounded-2xl overflow-hidden shadow-xs p-4 space-y-3 animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#E6E4DD] rounded-xl w-full" />
                <div className="h-3.5 bg-[#E6E4DD] rounded w-1/3" />
                <div className="h-4 bg-[#E6E4DD] rounded w-3/4" />
                <div className="h-12 bg-[#EFECE6] rounded-xl w-full" />
                <div className="h-9 bg-[#E6E4DD] rounded-xl w-full mt-2" />
              </div>
            ))}
          </div>
        ) : displayedAuctions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#EAEAEA] p-10 text-center flex flex-col items-center justify-center space-y-3">
            <span className="material-symbols-outlined text-4xl text-[#434343]">gavel</span>
            <h3 className="font-bold text-[#222222] text-base">
              {activeFilter === 'UPCOMING'
                ? 'Chưa có phiên đấu giá sắp diễn ra'
                : 'Chưa có phiên đấu giá trực tuyến'}
            </h3>
            <p className="text-xs sm:text-sm text-[#434343] max-w-md">
              Hãy khám phá các phiên đấu giá khác hoặc tham khảo danh mục sản phẩm mua ngay đang mở bán.
            </p>
            <button
              type="button"
              onClick={() => navigate('/products')}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 bg-[#E46E2E] hover:bg-[#cf5e22] text-white text-xs font-bold rounded-lg transition-all shadow-xs cursor-pointer"
            >
              <span>Khám phá sản phẩm</span>
              <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        ) : (
          <div className="flex sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {displayedAuctions.map((lot) => {
              const remaining = Math.max(0, lot.endsInSeconds - elapsedSeconds);
              const isUpcoming = lot.status === 'UPCOMING' || activeFilter === 'UPCOMING';

              return (
                <div
                  key={lot.id}
                  onClick={() => navigate(toAuctionPath(lot))}
                  className="w-[78%] min-w-[260px] sm:w-auto sm:min-w-0 shrink-0 snap-start bg-white border border-[#EAEAEA] hover:border-[#E46E2E]/50 rounded-2xl overflow-hidden shadow-2xs hover:shadow-lg transition-all duration-300 flex flex-col group cursor-pointer"
                >
                  <div className="relative aspect-[4/3] bg-[#FAF9F5] overflow-hidden">
                    <img
                      src={lot.image}
                      alt={lot.title}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute top-2.5 left-2.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-white text-[10px] font-bold tracking-wider flex items-center gap-1 backdrop-blur-md ${
                          isUpcoming ? 'bg-[#222222]/85' : 'bg-[#E46E2E]/95'
                        }`}
                      >
                        {!isUpcoming && <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />}
                        {isUpcoming ? 'SẮP MỞ' : 'LIVE'}
                      </span>
                    </div>
                    <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-[#222222]/85 backdrop-blur-md text-white text-[11px] font-mono font-semibold tabular-nums flex items-center gap-1">
                      <span className="material-symbols-outlined text-[13px] text-[#E46E2E]">timer</span>
                      <span>{formatCountdownHMS(remaining, isUpcoming)}</span>
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold text-[#434343] block uppercase tracking-wider truncate">
                        {lot.category}
                      </span>
                      <h3 className="font-bold text-[#222222] text-sm leading-snug line-clamp-2 group-hover:text-[#E46E2E] transition-colors">
                        {lot.title}
                      </h3>
                    </div>

                    <div className="pt-3 border-t border-[#EAEAEA] space-y-3">
                      <div className="flex justify-between items-baseline gap-2">
                        <div>
                          <span className="text-[11px] text-[#434343] font-medium block">
                            {isUpcoming ? 'Giá khởi điểm' : 'Giá dẫn đầu'}
                          </span>
                          <span className="text-base font-extrabold text-[#222222] tabular-nums">
                            {lot.currency === 'VND'
                              ? `${lot.currentBid.toLocaleString('vi-VN')} ₫`
                              : `$${lot.currentBid.toLocaleString('en-US', { minimumFractionDigits: 2 })}`}
                          </span>
                        </div>
                        <span className="text-[11px] font-semibold text-[#434343] bg-[#FAF9F5] px-2 py-0.5 rounded-md border border-[#EAEAEA] tabular-nums shrink-0">
                          {lot.bidCount} lượt trả giá
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(toAuctionPath(lot));
                        }}
                        className="w-full py-2.5 rounded-xl bg-[#E46E2E] hover:bg-[#cf5e22] text-white text-xs font-bold transition-all shadow-2xs cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-[15px]">gavel</span>
                        <span>Đặt giá ngay</span>
                      </button>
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
