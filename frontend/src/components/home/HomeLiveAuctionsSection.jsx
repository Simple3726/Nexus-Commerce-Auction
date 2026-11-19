import { useState, useEffect } from 'react';
import { getAuctionDiscoveryList } from '../../api/auction';
import {
  useDispatch,
  useStore,
  isCacheFresh,
  isTestEnvironment,
  setHomeLiveAuctionsCache,
  CATALOG_TTL_MS,
} from '../../store';

function formatCountdown(totalSeconds) {
  if (!totalSeconds || totalSeconds <= 0) return 'Đã kết thúc';
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}g ${String(minutes).padStart(2, '0')}p ${String(seconds).padStart(2, '0')}s`;
}

export const HomeLiveAuctionsSection = () => {
  const dispatch = useDispatch();
  const reduxStore = useStore();
  const cachedAuctions = !isTestEnvironment()
    ? reduxStore?.getState()?.catalog?.homeLiveAuctions
    : null;
  const hasCached = Array.isArray(cachedAuctions);

  const [auctions, setAuctions] = useState(() => (hasCached ? cachedAuctions : []));
  const [secondsLeft, setSecondsLeft] = useState(() =>
    hasCached ? cachedAuctions.map((a) => a.endsInSeconds) : []
  );
  const [isLoading, setIsLoading] = useState(() => !hasCached);

  useEffect(() => {
    let isCancelled = false;
    const catState = reduxStore?.getState()?.catalog;
    const isFresh =
      !isTestEnvironment() &&
      Array.isArray(catState?.homeLiveAuctions) &&
      isCacheFresh(catState?.homeLiveAuctionsFetchedAt, CATALOG_TTL_MS);

    if (isFresh) {
      return () => {
        isCancelled = true;
      };
    }

    const fetchLiveAuctions = async () => {
      try {
        if (!hasCached) setIsLoading(true);
        const items = await getAuctionDiscoveryList({ status: 'LIVE', page: 0, size: 4 });
        if (!isCancelled && Array.isArray(items) && items.length > 0) {
          const mapped = items.map((item) => ({
            id: item.id,
            title: item.product_name || item.productName || item.title || 'Phiên đấu giá trực tiếp',
            category: item.category_name || item.category?.name || 'Đấu giá trực tiếp',
            image:
              item.image_url ||
              item.imageUrl ||
              item.thumbnail ||
              'https://placehold.co/600x600?text=NEXUS',
            currentBid: Number(
              item.current_price ?? item.currentPrice ?? item.starting_price ?? item.startingPrice ?? 0
            ),
            currency: item.currency || 'VND',
            bidCount: Number(item.bid_count ?? item.bidCount ?? 0),
            endsInSeconds: Math.max(0, Number(item.ends_in_seconds ?? item.endsInSeconds ?? 0)),
            verified: true,
            seller: item.seller_name || item.seller?.name || 'Đối tác đã xác thực',
          }));
          setAuctions(mapped);
          setSecondsLeft(mapped.map((a) => a.endsInSeconds));
          dispatch(setHomeLiveAuctionsCache({ mapped, rawItems: items }));
        } else if (!isCancelled) {
          setAuctions([]);
          setSecondsLeft([]);
        }
      } catch (err) {
        if (!isCancelled) {
          console.warn('Could not load live auctions from auction-service:', err?.message || err);
          if (!hasCached) {
            setAuctions([]);
            setSecondsLeft([]);
          }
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
  }, [dispatch, reduxStore, hasCached]);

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
              <span>PHÒNG ĐẤU GIÁ TRỰC TUYẾN</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              Phiên đấu giá nổi bật
            </h2>
            <p className="text-sm text-secondary max-w-xl">
              Trả giá cạnh tranh theo thời gian thực cho các vật phẩm sưu tầm quý hiếm, được kiểm định độc lập và bảo vệ bởi ký quỹ.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/auctions')}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:text-primary-hover transition-colors cursor-pointer self-start md:self-auto"
          >
            <span>Xem tất cả phiên đấu giá</span>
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
            <h3 className="font-bold text-ink text-base">Chưa có phiên đấu giá trực tuyến</h3>
            <p className="text-xs sm:text-sm text-secondary max-w-md">
              Hiện chưa có phòng đấu giá nào đang diễn ra. Các phiên đấu giá trực tiếp được lên lịch định kỳ hàng tuần. Hãy khám phá các sản phẩm mua ngay trong danh mục.
            </p>
            <button
              type="button"
              onClick={() => navigate('/products')}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-lg transition-all shadow-xs cursor-pointer"
            >
              <span>Khám phá sản phẩm</span>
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
                      TRỰC TIẾP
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
                        <span className="text-[11px] text-secondary font-medium block">Giá hiện tại</span>
                        <span className="text-base font-bold text-ink font-mono">
                          {lot.currency === 'VND'
                            ? `${lot.currentBid.toLocaleString('vi-VN')} ₫`
                            : `$${lot.currentBid.toLocaleString('en-US', { minimumFractionDigits: 2 })}`}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {lot.bidCount} lượt đặt
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/auctions/${lot.id}`)}
                      className="w-full py-2.5 rounded-lg bg-surface border border-line hover:border-ink hover:bg-ink hover:text-white text-ink text-xs font-bold transition-all shadow-2xs cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <span className="material-symbols-outlined text-[15px]">gavel</span>
                      <span>Đặt giá ngay</span>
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
