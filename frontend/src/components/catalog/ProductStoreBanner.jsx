import { useState, useEffect, useMemo, useRef } from 'react';
import { resolveSellerInfo, cacheSellerProfile } from '../../utils/seller';
import { getPublicUserProfile, getUserReputation } from '../../api/user';
import { searchProducts } from '../../api/catalog';

const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom');

export const METRICS_TTL_MS = 5 * 60 * 1000; // 5 minutes TTL
export const inMemorySellerMetrics = new Map();

/**
 * ProductStoreBanner Component
 * Structured, highly legible seller profile with:
 * - Left: Avatar, Seller name
 * - Middle: 2x2 Clear key-value metrics grid (Ratings, Products, Response Rate, Response Time)
 * - Right: Action buttons (Chat & Đến Gian Hàng) in light blue (#38bdf8 / #0284c7)
 */
export const ProductStoreBanner = ({ product, enableFetchInTest = false }) => {
  const baseSeller = useMemo(() => resolveSellerInfo(product), [
    product?.id,
    product?.seller_id,
    product?.sellerId,
    product?.seller?.store_name,
    product?.seller?.storeName,
    product?.store_name,
    product?.storeName,
    product?.brand,
  ]);
  const [liveSeller, setLiveSeller] = useState(null);
  const [chatToast, setChatToast] = useState(null);

  const shouldSkipEffect = isTestEnv && !enableFetchInTest;
  const sellerId = product?.seller_id || product?.sellerId || baseSeller.sellerId;
  const isNameLoading = !baseSeller.hasExplicitName && Boolean(sellerId) && !liveSeller && !shouldSkipEffect;
  const baseSellerRef = useRef(baseSeller);
  baseSellerRef.current = baseSeller;

  useEffect(() => {
    let isCancelled = false;
    if (!sellerId || shouldSkipEffect) return;

    // 1. Fetch public profile immediately to update store name & avatar ASAP (eliminates 2s delay)
    getPublicUserProfile(sellerId)
      .then((profile) => {
        if (isCancelled || !profile) return;
        cacheSellerProfile(sellerId, profile);

        const realName =
          profile.store_name ||
          profile.storeName ||
          profile.alias ||
          profile.full_name ||
          profile.fullName ||
          baseSellerRef.current.name;

        const avatar = profile.avatar_url || profile.avatarUrl || baseSellerRef.current.avatar;
        const initials =
          realName
            .split(' ')
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase())
            .join('') || 'NX';

        setLiveSeller((prev) => ({
          ...(prev || baseSellerRef.current),
          name: realName,
          avatar,
          initials,
          sellerId,
          hasExplicitName: true,
        }));
      })
      .catch((err) => {
        console.warn('Failed to load seller public profile:', err);
      });

    // 2. Fetch reputation and product count concurrently in the background for stats grid with TTL
    const cachedEntry = inMemorySellerMetrics.get(sellerId);
    const isCacheValid = cachedEntry && (Date.now() - cachedEntry.cachedAt < METRICS_TTL_MS);

    if (isCacheValid) {
      const metrics = cachedEntry.metrics || cachedEntry;
      setLiveSeller((prev) => ({
        ...(prev || baseSellerRef.current),
        ...metrics,
      }));
    } else {
      Promise.all([
        getUserReputation(sellerId).catch(() => null),
        searchProducts({ sellerId, limit: 1 }).catch(() => null),
      ])
        .then(([reputation, productResults]) => {
          if (isCancelled) return;
          const totalReviews = reputation?.total_reviews ?? 0;
          const totalProducts =
            productResults?.pagination?.total ??
            productResults?.total ??
            baseSellerRef.current.productsCount;

          const metrics = {
            rating: reputation?.trust_score
              ? (reputation.trust_score / 20).toFixed(1)
              : baseSellerRef.current.rating,
            reviewCountFormatted: totalReviews > 0 ? String(totalReviews) : '0',
            productsCount: totalProducts,
          };
          inMemorySellerMetrics.set(sellerId, {
            metrics,
            cachedAt: Date.now(),
          });

          setLiveSeller((prev) => ({
            ...(prev || baseSellerRef.current),
            ...metrics,
          }));
        })
        .catch((err) => {
          console.warn('Failed to load seller background metrics:', err);
        });
    }

    return () => {
      isCancelled = true;
    };
  }, [sellerId]);

  const seller = liveSeller || baseSeller;

  const handleChatClick = () => {
    setChatToast(`Đang kết nối trò chuyện với ${seller.name}...`);
    setTimeout(() => {
      setChatToast(null);
    }, 3000);
  };

  const handleVisitStore = () => {
    const targetUrl = seller.sellerId
      ? `/products?sellerId=${encodeURIComponent(seller.sellerId)}`
      : `/products?search=${encodeURIComponent(seller.name)}`;

    if (typeof window !== 'undefined') {
      if (window.nexusNavigate) {
        window.nexusNavigate(targetUrl);
      } else {
        window.history.pushState({}, '', targetUrl);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  };

  return (
    <section
      aria-label="Thông tin gian hàng người bán"
      className="mt-8 lg:mt-10 mb-6 bg-white border border-[#E5E5E0] rounded-2xl p-4 sm:p-5 lg:p-6 shadow-2xs relative"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 lg:gap-8">
        {/* Left Section: Avatar + Seller Name */}
        <div className="flex items-center gap-3.5 sm:gap-4 shrink-0">
          {isNameLoading ? (
            <div className="flex items-center gap-3.5 sm:gap-4" aria-label="Đang tải thông tin gian hàng">
              {/* Avatar Skeleton */}
              <div
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-neutral-200 animate-pulse shrink-0 border border-neutral-100"
                aria-hidden="true"
              />
              {/* Name Skeleton */}
              <div className="min-w-0 space-y-2">
                <div className="h-5 w-40 sm:w-48 bg-neutral-200 rounded-md animate-pulse" />
                <div className="h-3.5 w-24 bg-neutral-100 rounded-md animate-pulse" />
              </div>
            </div>
          ) : (
            <>
              {/* Store Avatar Logo */}
              <div
                onClick={handleVisitStore}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border border-line/70 bg-white text-white font-bold flex items-center justify-center text-sm shadow-2xs overflow-hidden shrink-0 cursor-pointer hover:opacity-90 transition-opacity p-0.5"
                title={`Xem gian hàng ${seller.name}`}
              >
                {seller.avatar ? (
                  <img
                    src={seller.avatar}
                    alt={seller.name}
                    className="w-full h-full object-cover rounded-full"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                      if (e.currentTarget.nextSibling) {
                        e.currentTarget.nextSibling.style.display = 'flex';
                      }
                    }}
                  />
                ) : null}
                <span
                  className={`${seller.avatar ? 'hidden' : 'flex'} items-center justify-center w-full h-full rounded-full text-xs sm:text-sm tracking-wider font-extrabold uppercase bg-[#E46E2E] text-white`}
                >
                  {seller.initials}
                </span>
              </div>

              {/* Seller Name */}
              <div className="min-w-0">
                <h3
                  onClick={handleVisitStore}
                  className="font-bold text-base sm:text-lg text-ink hover:text-[#0284c7] transition-colors cursor-pointer truncate max-w-xs sm:max-w-sm"
                  title={seller.name}
                >
                  {seller.name}
                </h3>
              </div>
            </>
          )}
        </div>

        {/* Middle Section: Clear, easy-to-read 2x2 Metrics Table/Grid */}
        <div className="flex-1 border-t lg:border-t-0 lg:border-l border-line/70 pt-3 lg:pt-0 lg:pl-6 xl:pl-8">
          <div className="grid grid-cols-2 gap-x-8 sm:gap-x-12 xl:gap-x-16 gap-y-2.5 text-xs sm:text-[13px]">
            {/* Metric 1 */}
            <div className="flex items-center justify-between gap-3">
              <span className="text-secondary whitespace-nowrap">Đánh giá</span>
              <span className="font-bold text-[#d0011b] whitespace-nowrap">
                {seller.reviewCountFormatted}
              </span>
            </div>

            {/* Metric 2 */}
            <div className="flex items-center justify-between gap-3">
              <span className="text-secondary whitespace-nowrap">Tỉ lệ phản hồi</span>
              <span className="font-bold text-[#d0011b] whitespace-nowrap">
                {seller.responseRate}
              </span>
            </div>

            {/* Metric 3 */}
            <div className="flex items-center justify-between gap-3">
              <span className="text-secondary whitespace-nowrap">Sản phẩm</span>
              <span className="font-bold text-[#d0011b] whitespace-nowrap">
                {seller.productsCount}
              </span>
            </div>

            {/* Metric 4 */}
            <div className="flex items-center justify-between gap-3">
              <span className="text-secondary whitespace-nowrap">Thời gian phản hồi</span>
              <span className="font-bold text-[#d0011b] whitespace-nowrap">
                {seller.responseTime}
              </span>
            </div>
          </div>
        </div>

        {/* Right Section: Action Buttons in Light Blue (Màu xanh dương nhạt) */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 self-end lg:self-center pt-2 lg:pt-0 border-t lg:border-t-0 border-line/60 w-full sm:w-auto justify-end">
          {/* Chat Button */}
          <button
            type="button"
            onClick={handleChatClick}
            className="flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border border-[#38bdf8] text-[#0284c7] bg-[#f0f9ff]/60 hover:bg-[#e0f2fe] active:scale-[0.98] inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
            aria-label={`Trò chuyện với ${seller.name}`}
          >
            <span className="material-symbols-outlined text-[18px] text-[#0284c7]">chat</span>
            <span>Chat ngay</span>
          </button>

          {/* Đến Gian Hàng Button */}
          <button
            type="button"
            onClick={handleVisitStore}
            className="flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs sm:text-sm font-bold tracking-wider uppercase border border-[#38bdf8] text-[#0284c7] bg-[#f0f9ff]/60 hover:bg-[#e0f2fe] active:scale-[0.98] inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shadow-2xs"
            aria-label={`Xem gian hàng của ${seller.name.replace(/['’]s$/i, '')}`}
          >
            <span className="material-symbols-outlined text-[18px] text-[#0284c7]">storefront</span>
            <span>XEM SHOP</span>
          </button>
        </div>
      </div>

      {/* Chat Toast Feedback */}
      {chatToast && (
        <div className="absolute top-full right-4 mt-2 px-3.5 py-2 bg-neutral-900 text-white text-xs rounded-xl shadow-lg animate-in fade-in slide-in-from-top-1 duration-150 z-30">
          {chatToast}
        </div>
      )}
    </section>
  );
};

export default ProductStoreBanner;
