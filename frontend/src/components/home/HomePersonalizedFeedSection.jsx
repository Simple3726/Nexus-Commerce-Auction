import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { getProducts } from '../../api/catalog';
import { getAuctionDiscoveryList } from '../../api/auction';
import {
  getProductReviewSummariesBatch,
  getProductReviewSummary,
  formatRatingNoRound,
} from '../../api/reviews';
import { getRecentViews } from '../../utils/recentSearchHistory';
import { isUuid, toProductPath } from '../../utils/productSlug';

export const HomePersonalizedFeedSection = () => {
  const [recentViews] = useState(() => getRecentViews());
  const [feedItems, setFeedItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [reviewSummaries, setReviewSummaries] = useState({});
  const [filterMode, setFilterMode] = useState('ALL');
  const recentScrollRef = useRef(null);
  const dragStateRef = useRef({ isDown: false, startX: 0, scrollLeft: 0, moved: false });
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateRecentScrollState = useCallback(() => {
    const el = recentScrollRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(maxScroll > 2 && el.scrollLeft < maxScroll - 2);
  }, []);

  useEffect(() => {
    updateRecentScrollState();
    window.addEventListener('resize', updateRecentScrollState);
    return () => window.removeEventListener('resize', updateRecentScrollState);
  }, [recentViews.length, updateRecentScrollState]);

  const handleScrollRecent = (direction) => {
    const el = recentScrollRef.current;
    if (!el) return;
    const step = Math.max(260, Math.round(el.clientWidth * 0.7));
    const delta = direction === 'left' ? -step : step;
    if (typeof el.scrollBy === 'function') {
      el.scrollBy({ left: delta, behavior: 'smooth' });
    } else {
      el.scrollLeft += delta;
    }
    window.setTimeout(updateRecentScrollState, 180);
  };

  useEffect(() => {
    let isCancelled = false;
    Promise.all([
      getProducts({ limit: 12 }).catch(() => ({ success: false })),
      getAuctionDiscoveryList({ status: 'LIVE', page: 0, size: 8 }).catch(() => []),
    ]).then(([prodRes, aucItems]) => {
      if (isCancelled) return;
      const products =
        prodRes?.success && Array.isArray(prodRes.data?.items)
          ? prodRes.data.items.map((p) => ({
              id: `prod-${p.id}`,
              rawId: p.id,
              kind: 'DIRECT',
              title: p.name,
              category: p.category?.name || 'Mua ngay',
              price: Number(p.display_price ?? p.displayPrice ?? 0),
              rating: Number(p.rating ?? p.averageRating ?? 0),
              reviewCount: Number(p.review_count ?? p.reviewCount ?? 0),
              soldCount: Number(p.sold_count ?? p.soldCount ?? 0),
              currency: p.currency || 'VND',
              image:
                p.thumbnail ||
                p.primary_image_url ||
                p.primaryImageUrl ||
                'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80',
              path: toProductPath(p.name, p.id),
            }))
          : [];

      const uuidIds = products
        .map((p) => p.rawId)
        .filter((id) => id && isUuid(String(id)))
        .map(String);

      if (uuidIds.length > 0) {
        getProductReviewSummariesBatch(uuidIds)
          .then(async (batchMap) => {
            let resolvedMap = batchMap;
            if (!(resolvedMap instanceof Map)) {
              const singleResults = await Promise.allSettled(
                uuidIds.map((id) => getProductReviewSummary(id))
              );
              resolvedMap = new Map();
              uuidIds.forEach((id, idx) => {
                if (singleResults[idx]?.status === 'fulfilled' && singleResults[idx].value) {
                  resolvedMap.set(id, singleResults[idx].value);
                }
              });
            }
            if (isCancelled || !(resolvedMap instanceof Map)) return;
            const nextMap = {};
            resolvedMap.forEach((val, key) => {
              if (val) nextMap[key] = val;
            });
            if (Object.keys(nextMap).length > 0) {
              setReviewSummaries(nextMap);
            }
          })
          .catch(() => {});
      }

      const auctions = Array.isArray(aucItems)
        ? aucItems.map((a) => ({
            id: `auc-${a.id}`,
            rawId: a.id,
            kind: 'AUCTION',
            title: a.product_name || a.productName || a.title || 'Phiên đấu giá trực tiếp',
            category: a.category_name || 'Đấu giá',
            price: Number(a.current_price ?? a.currentPrice ?? a.starting_price ?? 0),
            bidCount: Number(a.bid_count ?? a.bidCount ?? 0),
            currency: a.currency || 'VND',
            image:
              a.image_url ||
              a.imageUrl ||
              'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=600&q=80',
            path: `/auctions/${a.id}`,
          }))
        : [];

      // Trộn xen kẽ sản phẩm mua ngay & phiên đấu giá
      const blended = [];
      const maxLen = Math.max(products.length, auctions.length);
      for (let i = 0; i < maxLen; i += 1) {
        if (products[i]) blended.push(products[i]);
        if (auctions[i]) blended.push(auctions[i]);
      }
      setFeedItems(blended);
    }).finally(() => {
      if (!isCancelled) setIsLoading(false);
    });

    return () => {
      isCancelled = true;
    };
  }, []);

  const filteredItems = useMemo(() => {
    if (filterMode === 'DIRECT') return feedItems.filter((item) => item.kind === 'DIRECT');
    if (filterMode === 'AUCTION') return feedItems.filter((item) => item.kind === 'AUCTION');
    return feedItems;
  }, [feedItems, filterMode]);

  const displayedItems = filteredItems.slice(0, 8);

  const navigate = (path) => {
    if (!path) return;
    if (window.nexusNavigate) {
      window.nexusNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  if (!isLoading && recentViews.length === 0 && feedItems.length === 0) {
    return null;
  }

  return (
    <section className="py-14 sm:py-16 bg-[#FAF9F5] border-b border-[#EAEAEA]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Đã xem gần đây strip */}
        {recentViews.length > 0 && (
          <div className="bg-white border border-[#EAEAEA] rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-[#E46E2E]">history</span>
                <h2 className="text-base font-extrabold text-[#222222]">Đã xem gần đây</h2>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-xs text-[#434343]">{recentViews.length} mục đã lưu</span>
                {recentViews.length > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Cuộn lịch sử sang trái"
                      disabled={!canScrollLeft}
                      onClick={() => handleScrollRecent('left')}
                      className="w-7 h-7 rounded-full border border-[#E5E2DA] bg-[#FAF9F5] hover:bg-white hover:border-[#E46E2E] text-[#222222] hover:text-[#C2410C] flex items-center justify-center transition disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                        chevron_left
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label="Cuộn lịch sử sang phải"
                      disabled={!canScrollRight}
                      onClick={() => handleScrollRecent('right')}
                      className="w-7 h-7 rounded-full border border-[#E5E2DA] bg-[#FAF9F5] hover:bg-white hover:border-[#E46E2E] text-[#222222] hover:text-[#C2410C] flex items-center justify-center transition disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                        chevron_right
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div
              ref={recentScrollRef}
              onScroll={updateRecentScrollState}
              onMouseDown={(e) => {
                const el = recentScrollRef.current;
                if (!el) return;
                dragStateRef.current = {
                  isDown: true,
                  startX: e.clientX,
                  scrollLeft: el.scrollLeft,
                  moved: false,
                };
              }}
              onMouseMove={(e) => {
                const el = recentScrollRef.current;
                const drag = dragStateRef.current;
                if (!el || !drag.isDown) return;
                const dx = e.clientX - drag.startX;
                if (Math.abs(dx) > 6) {
                  drag.moved = true;
                  el.scrollLeft = drag.scrollLeft - dx;
                  updateRecentScrollState();
                }
              }}
              onMouseUp={() => {
                dragStateRef.current.isDown = false;
              }}
              onMouseLeave={() => {
                dragStateRef.current.isDown = false;
              }}
              className="flex items-stretch gap-3 overflow-x-auto pb-2 custom-scrollbar scroll-smooth cursor-grab active:cursor-grabbing select-none"
            >
              {recentViews.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (dragStateRef.current.moved) {
                      dragStateRef.current.moved = false;
                      return;
                    }
                    navigate(toProductPath(item.name, item.id));
                  }}
                  className="min-w-[220px] max-w-[240px] flex items-center gap-3 p-2.5 rounded-xl bg-[#FAF9F5] hover:bg-white border border-[#EAEAEA] hover:border-[#E46E2E] text-left transition-all cursor-pointer shrink-0"
                >
                  <div className="w-12 h-12 rounded-lg overflow-hidden bg-white border border-[#EAEAEA] shrink-0">
                    <img
                      src={
                        item.thumbnail ||
                        'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=200&q=80'
                      }
                      alt={item.name}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#222222] truncate">{item.name}</p>
                    <p className="text-xs font-extrabold text-[#E46E2E] tabular-nums mt-0.5">
                      {Number(item.displayPrice || 0).toLocaleString('vi-VN')} ₫
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Gợi ý cho bạn */}
        {(isLoading || feedItems.length > 0) && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1">
                <span className="text-xs font-bold text-[#E46E2E] tracking-widest uppercase block">
                  Khám phá dành riêng cho bạn
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-[#222222] tracking-tight">
                  Gợi Ý Cho Bạn
                </h2>
              </div>

              <div className="flex items-center gap-2">
                {[
                  { id: 'ALL', label: 'Tất cả gợi ý' },
                  { id: 'DIRECT', label: 'Mua ngay' },
                  { id: 'AUCTION', label: 'Đấu giá' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterMode(tab.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                      filterMode === tab.id
                        ? 'bg-[#222222] text-white'
                        : 'bg-white border border-[#EAEAEA] text-[#434343] hover:border-[#222222]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {isLoading && feedItems.length === 0 ? (
              <div
                role="status"
                aria-label="Đang tải gợi ý cho bạn"
                className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5"
              >
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-[#EAEAEA] rounded-2xl overflow-hidden shadow-2xs p-4 space-y-3 animate-pulse"
                  >
                    <div className="aspect-[4/3] bg-[#E6E4DD] rounded-xl w-full" />
                    <div className="h-3.5 bg-[#E6E4DD] rounded w-1/3" />
                    <div className="h-4 bg-[#E6E4DD] rounded w-3/4" />
                    <div className="h-9 bg-[#E6E4DD] rounded-lg w-full pt-2" />
                  </div>
                ))}
              </div>
            ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
              {displayedItems.map((item) => (
                <div
                  key={item.id}
                  onClick={() => navigate(item.path)}
                  className="bg-white border border-[#EAEAEA] hover:border-[#E46E2E]/50 rounded-2xl overflow-hidden shadow-2xs hover:shadow-md transition-all cursor-pointer flex flex-col group"
                >
                  <div className="relative aspect-[4/3] bg-[#FAF9F5] overflow-hidden">
                    <img
                      src={item.image}
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <span
                      className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md text-[10px] font-bold text-white ${
                        item.kind === 'AUCTION' ? 'bg-[#E46E2E]' : 'bg-[#222222]/85'
                      }`}
                    >
                      {item.kind === 'AUCTION' ? 'ĐẤU GIÁ LIVE' : 'MUA NGAY'}
                    </span>
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2.5">
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-[#434343] uppercase tracking-wider block truncate">
                        {item.category}
                      </span>
                      <h3 className="text-sm font-bold text-[#222222] group-hover:text-[#E46E2E] line-clamp-2 leading-snug">
                        {item.title}
                      </h3>
                    </div>

                    <div className="pt-2 border-t border-[#EAEAEA] flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-[#222222] tabular-nums">
                        {item.currency === 'VND'
                          ? `${item.price.toLocaleString('vi-VN')} ₫`
                          : `$${item.price.toLocaleString('en-US')}`}
                      </span>
                      {item.kind === 'AUCTION' ? (
                        <span className="text-[11px] font-semibold text-[#E46E2E] tabular-nums">
                          {item.bidCount} lượt giá
                        </span>
                      ) : (() => {
                        const summary = reviewSummaries[String(item.rawId)];
                        const avgRating = Number(summary?.averageRating ?? item.rating ?? 0);
                        const reviewCount = Number(summary?.totalReviews ?? item.reviewCount ?? 0);
                        return (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#434343] tabular-nums">
                            <span
                              className={`material-symbols-outlined text-[13px] fill-icon ${
                                avgRating > 0 ? 'text-[#E46E2E]' : 'text-[#434343]/40'
                              }`}
                            >
                              star
                            </span>
                            <span className="font-bold text-[#222222]">
                              {avgRating > 0 ? formatRatingNoRound(avgRating) : '0.0'}
                            </span>
                            <span>({reviewCount})</span>
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            )}

            {filteredItems.length > 0 && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => navigate('/products')}
                  className="px-6 py-2.5 rounded-xl bg-white hover:bg-[#F3EFE6] border border-[#EAEAEA] hover:border-[#E46E2E] text-xs font-bold text-[#222222] hover:text-[#E46E2E] transition-all shadow-2xs cursor-pointer inline-flex items-center gap-1.5"
                >
                  <span>Xem thêm</span>
                  <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                    arrow_forward
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
