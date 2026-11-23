import { useState, useEffect, useMemo } from 'react';
import { resolveSellerInfo, cacheSellerProfile } from '../../utils/seller';
import { getProductSellerInfo, searchProducts } from '../../api/catalog';
import { getPublicUserProfile } from '../../api/user';
import {
  computeStoreReviewSummary,
  getSellerReviewSummary,
  formatRatingNoRound,
} from '../../api/reviews';
import { isUuid } from '../../utils/productSlug';
import { useChat } from '../../context/ChatContext';
import { CHAT_CHANNEL_TYPES } from '../../api/chat';

const storeReviewStatsCache = new Map();

const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom');

const mapSellerApiResponse = (res, baseSeller, fallbackSellerId) => {
  if (!res) return null;
  const storeInfo = res.store || res.data?.store;
  const sellerInfo = res.seller || res.data?.seller;
  if (!storeInfo && !sellerInfo) return null;

  const realName = storeInfo?.name || sellerInfo?.name || baseSeller.name;
  const avatar = sellerInfo?.avatar || storeInfo?.avatar || baseSeller.avatar;
  const initials =
    realName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('') || 'NX';

  const totalReviews =
    storeInfo?.rating?.totalReviews ??
    storeInfo?.rating?.total_reviews ??
    0;

  const hasExplicitProductsCount =
    storeInfo?.totalProducts != null || storeInfo?.total_products != null;

  const totalProducts =
    storeInfo?.totalProducts ??
    storeInfo?.total_products ??
    baseSeller.productsCount ??
    1;

  const ratingVal =
    storeInfo?.rating?.averageRating ??
    storeInfo?.rating?.average_rating ??
    baseSeller.rating;

  const responseRate =
    storeInfo?.responseRate != null
      ? `${storeInfo.responseRate}%`
      : baseSeller.responseRate || '100%';

  const responseTime =
    storeInfo?.responseTime ||
    baseSeller.responseTime ||
    'Trong 24h';

  const resolvedSellerId = sellerInfo?.id || storeInfo?.id || fallbackSellerId;

  if (resolvedSellerId) {
    cacheSellerProfile(resolvedSellerId, {
      store_name: storeInfo?.name,
      full_name: sellerInfo?.name,
      avatar_url: avatar,
    });
  }

  return {
    name: realName,
    avatar,
    initials,
    sellerId: resolvedSellerId,
    rating: ratingVal,
    reviewCountFormatted: String(totalReviews),
    productsCount: totalProducts,
    hasExplicitProductsCount,
    responseRate,
    responseTime,
    hasExplicitName: true,
  };
};

export const ProductStoreBannerSkeleton = () => (
  <section
    aria-label="Đang tải thông tin gian hàng"
    data-testid="product-store-banner-skeleton"
    className="mt-8 lg:mt-10 mb-6 bg-white border border-[#E5E5E0] rounded-2xl p-4 sm:p-5 lg:p-6 shadow-2xs animate-pulse"
  >
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 lg:gap-8">
      {/* Left Section Skeleton */}
      <div className="flex items-center gap-3.5 sm:gap-4 shrink-0">
        <div
          className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-neutral-200 shrink-0 border border-neutral-100"
          aria-hidden="true"
        />
        <div className="min-w-0 space-y-2">
          <div className="h-5 w-40 sm:w-48 bg-neutral-200 rounded-md" />
          <div className="h-3.5 w-24 bg-neutral-100 rounded-md" />
        </div>
      </div>

      {/* Middle Section: 2x2 Metrics Skeleton */}
      <div className="flex-1 border-t lg:border-t-0 lg:border-l border-line/70 pt-3 lg:pt-0 lg:pl-6 xl:pl-8">
        <div className="grid grid-cols-2 gap-x-8 sm:gap-x-12 xl:gap-x-16 gap-y-2.5">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="flex items-center justify-between gap-3">
              <div className="h-3.5 w-20 bg-neutral-100 rounded" />
              <div className="h-3.5 w-10 bg-neutral-200 rounded" />
            </div>
          ))}
        </div>
      </div>

      {/* Right Section: Action Buttons Skeleton */}
      <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 self-end lg:self-center pt-2 lg:pt-0 border-t lg:border-t-0 border-line/60 w-full sm:w-auto justify-end">
        <div className="h-9 w-28 bg-neutral-200 rounded-xl" />
        <div className="h-9 w-28 bg-neutral-200 rounded-xl" />
      </div>
    </div>
  </section>
);

/**
 * ProductStoreBanner Component
 * Structured, highly legible seller profile with:
 * - Left: Avatar, Seller name
 * - Middle: 2x2 Clear key-value metrics grid (Ratings, Products, Response Rate, Response Time)
 * - Right: Action buttons (Chat & Đến Gian Hàng) in light blue (#38bdf8 / #0284c7)
 */
export const ProductStoreBanner = ({
  product,
  productId: propProductId,
  selectedVariant,
  initialSellerData,
  preloadedReviewSummary,
}) => {
  const { openChat } = useChat();
  const baseSeller = useMemo(() => resolveSellerInfo(product), [product]);
  const effectiveId = propProductId || product?.id || product?.productId;
  const sellerId = product?.seller_id || product?.sellerId || baseSeller.sellerId;

  const preloadedSeller = useMemo(
    () => mapSellerApiResponse(initialSellerData, baseSeller, sellerId),
    [initialSellerData, baseSeller, sellerId]
  );

  const targetProductId = isUuid(effectiveId) ? effectiveId : (isUuid(product?.id) ? product.id : null);
  const fallbackSellerId = !targetProductId && sellerId && isUuid(sellerId) ? sellerId : null;
  const fetchTargetKey = targetProductId || fallbackSellerId;
  const shouldFetchSeller =
    !preloadedSeller &&
    Boolean(fetchTargetKey) &&
    (!isTestEnv || (typeof window !== 'undefined' && Boolean(window.__TEST_ENABLE_STORE_BANNER_EFFECT__)));

  const [sellerFetchState, setSellerFetchState] = useState({
    key: null,
    data: null,
    settled: false,
  });
  const [storeStatsState, setStoreStatsState] = useState({
    sellerId: null,
    data: null,
    settled: false,
  });
  const [chatToast, setChatToast] = useState(null);

  const liveSeller =
    sellerFetchState.key === fetchTargetKey ? sellerFetchState.data : null;
  const isFetchSettled =
    sellerFetchState.key === fetchTargetKey && sellerFetchState.settled;

  const resolvedLiveSeller = liveSeller || preloadedSeller;
  const isBannerLoading = shouldFetchSeller && !resolvedLiveSeller && !isFetchSettled;

  useEffect(() => {
    let isCancelled = false;
    if (!shouldFetchSeller || !fetchTargetKey) return;

    // 1. Primary path: Integrate GET /api/v1/products/{productId}/seller
    if (targetProductId) {
      getProductSellerInfo(targetProductId)
        .then((res) => {
          if (isCancelled) return;
          const mapped = res ? mapSellerApiResponse(res, baseSeller, sellerId) : null;
          setSellerFetchState({ key: fetchTargetKey, data: mapped, settled: true });
        })
        .catch((err) => {
          console.warn('Failed to load seller info via /products/{productId}/seller:', err);
          if (!isCancelled) {
            setSellerFetchState({ key: fetchTargetKey, data: null, settled: true });
          }
        });

      return () => {
        isCancelled = true;
      };
    }

    // 2. Fallback path if product ID is not a UUID but sellerId is available
    if (fallbackSellerId) {
      getPublicUserProfile(fallbackSellerId)
        .then((profile) => {
          if (isCancelled) return;
          if (!profile) {
            setSellerFetchState({ key: fetchTargetKey, data: null, settled: true });
            return;
          }
          cacheSellerProfile(fallbackSellerId, profile);

          const realName =
            profile.store_name ||
            profile.storeName ||
            profile.alias ||
            profile.full_name ||
            profile.fullName ||
            baseSeller.name;

          const avatar = profile.avatar_url || profile.avatarUrl || baseSeller.avatar;
          const initials =
            realName
              .split(' ')
              .filter(Boolean)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase())
              .join('') || 'NX';

          setSellerFetchState({
            key: fetchTargetKey,
            settled: true,
            data: {
              name: realName,
              avatar,
              initials,
              sellerId: fallbackSellerId,
              rating: baseSeller.rating,
              reviewCountFormatted: baseSeller.reviewCountFormatted || '0',
              productsCount: baseSeller.productsCount || 1,
              responseRate: baseSeller.responseRate || '100%',
              responseTime: baseSeller.responseTime || 'Trong 24h',
              hasExplicitName: true,
            },
          });
        })
        .catch((err) => {
          console.warn('Failed to load seller public profile fallback:', err);
          if (!isCancelled) {
            setSellerFetchState({ key: fetchTargetKey, data: null, settled: true });
          }
        });
    }

    return () => {
      isCancelled = true;
    };
  }, [shouldFetchSeller, fetchTargetKey, targetProductId, fallbackSellerId, sellerId, baseSeller]);

  const activeSellerId = resolvedLiveSeller?.sellerId || sellerId;
  const canRunReviewEffect =
    !isTestEnv ||
    (typeof window !== 'undefined' && Boolean(window.__TEST_ENABLE_STORE_BANNER_EFFECT__));
  const hasExplicitProductsCount = Boolean(resolvedLiveSeller?.hasExplicitProductsCount);

  useEffect(() => {
    if (!canRunReviewEffect) return;
    if (!activeSellerId || !isUuid(String(activeSellerId))) return;

    if (storeReviewStatsCache.has(activeSellerId)) {
      return;
    }

    let cancelled = false;
    const loadStoreStats = async () => {
      try {
        // Fast path: 1 single aggregate request to GET /api/v1/reviews/sellers/{sellerId}/summary
        const sellerSummary = await getSellerReviewSummary(activeSellerId);
        if (cancelled) return;

        if (sellerSummary) {
          let totalProducts = 0;
          if (!hasExplicitProductsCount) {
            const countRes = await searchProducts({ sellerId: activeSellerId, limit: 1 }).catch(() => null);
            const items = countRes?.data?.items || countRes?.items || [];
            totalProducts = Number(
              countRes?.data?.pagination?.total_items ??
                countRes?.data?.pagination?.totalElements ??
                countRes?.pagination?.total_items ??
                countRes?.pagination?.totalElements ??
                items.length
            );
          }
          const stats = {
            averageRating: sellerSummary.averageRating,
            totalReviews: sellerSummary.totalReviews,
            productsCount: totalProducts,
          };
          storeReviewStatsCache.set(activeSellerId, stats);
          setStoreStatsState({ sellerId: activeSellerId, data: stats, settled: true });
          return;
        }

        // Safe fallback when aggregate endpoint isn't deployed: sample at most 8 products (never 100)
        const res = await searchProducts({ sellerId: activeSellerId, limit: 8 });
        if (cancelled) return;
        const items = res?.data?.items || res?.items || [];
        const totalFromPagination = Number(
          res?.data?.pagination?.total_items ??
            res?.data?.pagination?.totalElements ??
            res?.pagination?.total_items ??
            res?.pagination?.totalElements ??
            items.length
        );
        const productIds = items.map((p) => p?.id).filter(Boolean);
        const summary =
          productIds.length > 0
            ? await computeStoreReviewSummary(productIds, { sellerId: activeSellerId })
            : { averageRating: 0, totalReviews: 0 };
        if (cancelled) return;
        const stats = {
          ...summary,
          productsCount: totalFromPagination || productIds.length,
        };
        storeReviewStatsCache.set(activeSellerId, stats);
        setStoreStatsState({ sellerId: activeSellerId, data: stats, settled: true });
      } catch {
        if (!cancelled) {
          setStoreStatsState({ sellerId: activeSellerId, data: null, settled: true });
        }
      }
    };

    loadStoreStats();

    return () => {
      cancelled = true;
    };
  }, [activeSellerId, canRunReviewEffect, hasExplicitProductsCount]);

  if (isBannerLoading) {
    return <ProductStoreBannerSkeleton />;
  }

  const seller = resolvedLiveSeller || baseSeller;
  const effectiveStoreReviewStats =
    (activeSellerId ? storeReviewStatsCache.get(activeSellerId) : null) ||
    (storeStatsState.sellerId === activeSellerId ? storeStatsState.data : null);
  const effectiveReviewCount =
    effectiveStoreReviewStats && effectiveStoreReviewStats.totalReviews > 0
      ? Number(effectiveStoreReviewStats.totalReviews)
      : Math.max(
          Number(seller.reviewCountFormatted || 0),
          Number(preloadedReviewSummary?.totalReviews || 0)
        );
  const rawAverageRating =
    effectiveStoreReviewStats && effectiveStoreReviewStats.averageRating > 0
      ? effectiveStoreReviewStats.averageRating
      : Number(seller.rating || 0) > 0
      ? seller.rating
      : preloadedReviewSummary?.averageRating || 0;
  const formattedAverageRating = formatRatingNoRound(rawAverageRating);
  const effectiveProductsCount = seller.hasExplicitProductsCount
    ? seller.productsCount
    : effectiveStoreReviewStats?.productsCount > 0
      ? effectiveStoreReviewStats.productsCount
      : seller.productsCount;

  const handleChatClick = () => {
    const productItemId =
      targetProductId ||
      (isUuid(product?.id) ? product.id : null) ||
      (isUuid(product?.productId) ? product.productId : null) ||
      effectiveId;
    const activeVariant =
      selectedVariant || (Array.isArray(product?.variants) ? product.variants[0] : null);
    const resolvedVariantId = isUuid(activeVariant?.id) ? activeVariant.id : null;
    const resolvedVariantName =
      activeVariant?.variantName || activeVariant?.variant_name || activeVariant?.name || null;
    const resolvedPrice =
      activeVariant?.price != null
        ? Number(activeVariant.price)
        : (product?.display_price ??
          product?.displayPrice ??
          product?.price ??
          product?.salePrice ??
          null);
    const baseThumbnail =
      product?.thumbnail ||
      product?.imageUrl ||
      (Array.isArray(product?.images) ? (product.images[0]?.url || product.images[0]) : null);
    const variantThumb =
      (Array.isArray(activeVariant?.images) && activeVariant.images[0]) ||
      activeVariant?.image_url ||
      activeVariant?.thumbnail ||
      baseThumbnail;

    openChat({
      channelType: CHAT_CHANNEL_TYPES.COMMERCE,
      sellerId: seller.sellerId || sellerId,
      sellerName: seller.name,
      sellerAvatar: seller.avatar,
      storeId: seller.sellerId || sellerId,
      attachedItem: productItemId
        ? {
            itemType: 'PRODUCT',
            itemId: String(productItemId),
            variantId: resolvedVariantId,
            variantName: resolvedVariantName,
            title: product?.title || product?.name || 'Sản phẩm NEXUS',
            thumbnail: typeof variantThumb === 'string' ? variantThumb : null,
            price: resolvedPrice,
            currency: 'VND',
            url: `/products/${encodeURIComponent(productItemId)}`,
          }
        : null,
    });

    setChatToast(`Đang kết nối trò chuyện với ${seller.name}...`);
    setTimeout(() => {
      setChatToast(null);
    }, 3000);
  };

  const handleVisitStore = () => {
    const targetUrl = seller.sellerId
      ? `/stores/${encodeURIComponent(seller.sellerId)}`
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
      className="mt-8 lg:mt-10 mb-6 bg-white border border-[#EAE5DC] rounded-2xl p-4 sm:p-6 lg:p-7 shadow-[0_1px_2px_rgba(0,0,0,0.03)] relative"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 lg:gap-8">
        {/* Left Section: Avatar + Seller Name */}
        <div className="flex items-center gap-3.5 sm:gap-4 shrink-0">
          {/* Store Avatar Logo */}
          <div
            onClick={handleVisitStore}
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border border-line/70 bg-white text-white font-bold flex items-center justify-center text-sm shadow-2xs overflow-hidden shrink-0 cursor-pointer hover:opacity-90 transition-opacity p-0.5"
            title={`Xem gian hàng ${seller.name}`}
          >
            {seller.avatar ? (
              <img
                loading="lazy"
decoding="async"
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
        </div>

        {/* Middle Section: Clear, easy-to-read 2x2 Metrics Table/Grid */}
        <div className="flex-1 min-w-0 border-t lg:border-t-0 lg:border-l border-line/70 pt-3 lg:pt-0 lg:pl-6 xl:pl-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 sm:gap-x-12 xl:gap-x-16 gap-y-2.5 text-xs sm:text-[13px]">
            {/* Metric 1 */}
            <div className="flex items-center justify-between gap-3 min-w-0">
              <span className="text-secondary shrink-0">Đánh giá</span>
              <span className="font-bold text-[#d0011b] text-right tabular-nums break-words sm:whitespace-nowrap">
                {formattedAverageRating} ({effectiveReviewCount} đánh giá)
              </span>
            </div>

            {/* Metric 2 */}
            <div className="flex items-center justify-between gap-3 min-w-0">
              <span className="text-secondary shrink-0">Tỉ lệ phản hồi</span>
              <span className="font-bold text-[#d0011b] text-right tabular-nums break-words sm:whitespace-nowrap">
                {seller.responseRate}
              </span>
            </div>

            {/* Metric 3 */}
            <div className="flex items-center justify-between gap-3 min-w-0">
              <span className="text-secondary shrink-0">Sản phẩm</span>
              <span className="font-bold text-[#d0011b] text-right tabular-nums break-words sm:whitespace-nowrap">
                {effectiveProductsCount}
              </span>
            </div>

            {/* Metric 4 */}
            <div className="flex items-center justify-between gap-3 min-w-0">
              <span className="text-secondary shrink-0">Thời gian phản hồi</span>
              <span className="font-bold text-[#d0011b] text-right break-words sm:whitespace-nowrap">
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
