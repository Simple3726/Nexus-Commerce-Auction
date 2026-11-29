import { useEffect, useState, useRef } from 'react';
import { checkIsOutOfStock } from '../../utils/productUtils';
import { isUuid, toAuctionPath, toProductPath } from '../../utils/productSlug';
import { getProductReviewSummaryQueued, formatRatingNoRound } from '../../api/reviews';
import { getProductSalesStatsQueued, getCachedProductSalesStats } from '../../api/productSales';
import {
  useDispatch,
  useStore,
  upsertProducts,
  cacheProductReviewSummary,
  prefetchProductDetailRedux,
} from '../../store';

const reviewSummaryCache = new Map();
const inFlightSummaryRequests = new Map();

function fetchCachedReviewSummary(productId) {
  if (!productId || !isUuid(String(productId))) return Promise.resolve(null);
  if (reviewSummaryCache.has(productId)) {
    return Promise.resolve(reviewSummaryCache.get(productId));
  }
  if (inFlightSummaryRequests.has(productId)) {
    return inFlightSummaryRequests.get(productId);
  }
  const req = getProductReviewSummaryQueued(productId)
    .then((summary) => {
      reviewSummaryCache.set(productId, summary || null);
      inFlightSummaryRequests.delete(productId);
      return summary || null;
    })
    .catch(() => {
      inFlightSummaryRequests.delete(productId);
      return null;
    });
  inFlightSummaryRequests.set(productId, req);
  return req;
}

function formatSoldValue(rawSold) {
  if (typeof rawSold === 'string' && rawSold.trim()) {
    const numeric = Number(rawSold.replace(/[^\d.]/g, ''));
    if (!Number.isNaN(numeric) && !rawSold.toLowerCase().includes('k')) {
      rawSold = numeric;
    } else {
      return rawSold.replace(/đã bán/gi, '').trim() || '0';
    }
  }
  const count = Math.max(0, Number(rawSold || 0));
  if (count >= 1000) {
    return `${(count / 1000).toFixed(count >= 10000 ? 0 : 1).replace(/\.0$/, '')}k+`;
  }
  return String(count);
}

export const ProductCard = ({ product, priority = false }) => {
  const dispatch = useDispatch();
  const reduxStore = useStore();
  const hoverTimerRef = useRef(null);

  const {
    name,
    display_price,
    currency = 'VND',
    thumbnail,
    is_auction_enabled,
    category,
    rating,
    review_count,
  } = product;

  const [fetchedSummary, setFetchedSummary] = useState(() => {
    if (!product?.id) return null;
    const reduxCached = reduxStore?.getState()?.catalog?.reviewSummariesById?.[String(product.id)];
    if (reduxCached) return reduxCached;
    return reviewSummaryCache.has(product.id) ? reviewSummaryCache.get(product.id) : null;
  });

  const [fetchedSalesStats, setFetchedSalesStats] = useState(() =>
    product?.id ? getCachedProductSalesStats(product.id) : null
  );

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) {
        clearTimeout(hoverTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const isTestEnv =
      typeof navigator !== 'undefined' &&
      /jsdom/i.test(navigator.userAgent || '') &&
      !(typeof window !== 'undefined' && window.__TEST_ENABLE_REVIEWS_EFFECT__);
    if (isTestEnv) return;
    if (!product?.id || !isUuid(String(product.id))) return;
    if (Number(review_count || 0) > 0 && Number(rating || 0) > 0) return;

    let cancelled = false;
    fetchCachedReviewSummary(product.id).then((summary) => {
      if (!cancelled && summary) {
        setFetchedSummary(summary);
        dispatch(cacheProductReviewSummary({ productId: product.id, summary }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [dispatch, product?.id, rating, review_count]);

  useEffect(() => {
    const isTestEnv =
      typeof navigator !== 'undefined' &&
      /jsdom/i.test(navigator.userAgent || '') &&
      !(typeof window !== 'undefined' && window.__TEST_ENABLE_REVIEWS_EFFECT__);
    if (isTestEnv) return;
    if (!product?.id || !isUuid(String(product.id))) return;
    const presetSold = Number(
      product?.sold ?? product?.soldCount ?? product?.sold_count ?? product?.totalSold ?? product?.total_sold ?? 0
    );
    if (presetSold > 0) return;

    let cancelled = false;
    getProductSalesStatsQueued(product.id).then((stats) => {
      if (!cancelled && stats) {
        setFetchedSalesStats(stats);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [product?.id, product?.sold, product?.soldCount, product?.sold_count, product?.totalSold, product?.total_sold]);

  // Real review counts and average rating from server or submitted user reviews
  let effectiveReviewCount = Number(
    fetchedSummary?.totalReviews ?? review_count ?? product?.reviewCount ?? 0
  );
  let effectiveRatingNum = Number(
    fetchedSummary?.averageRating ?? rating ?? 0
  );

  if (typeof window !== 'undefined' && product?.id && (!effectiveReviewCount || !effectiveRatingNum)) {
    try {
      const stored = JSON.parse(localStorage.getItem('nexus_product_reviews') || '[]');
      const matched = stored.filter((r) => r.productId === product.id || r.product_id === product.id);
      if (matched.length > 0) {
        if (!effectiveReviewCount) effectiveReviewCount = matched.length;
        if (!effectiveRatingNum) {
          const sum = matched.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
          effectiveRatingNum = sum / matched.length;
        }
      }
    } catch {
      // ignore
    }
  }

  const effectiveRating = effectiveRatingNum > 0 ? formatRatingNoRound(effectiveRatingNum) : '0.0';
  const presetSoldValue =
    product?.sold ??
    product?.soldCount ??
    product?.sold_count ??
    product?.totalSold ??
    product?.total_sold ??
    0;
  const apiSoldQty = Number(fetchedSalesStats?.soldQuantity ?? 0);
  const rawSold =
    typeof presetSoldValue === 'string' && presetSoldValue.trim() && apiSoldQty === 0
      ? presetSoldValue
      : Math.max(apiSoldQty, Number(presetSoldValue || 0));
  const formattedSold = formatSoldValue(rawSold);
  const productDetailPath = toProductPath(product?.name, product?.id);

  const handleMouseEnterCard = () => {
    if (!product?.id || is_auction_enabled) return;
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => {
      dispatch(upsertProducts({ items: [product], isFullDetail: false }));
      dispatch(prefetchProductDetailRedux(product.id));
    }, 120);
  };

  const handleMouseLeaveCard = () => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  const handleNavigate = (e) => {
    e.preventDefault();
    if (product?.id) {
      dispatch(upsertProducts({ items: [product], isFullDetail: false }));
    }
    if (is_auction_enabled) {
      const auctionPath = toAuctionPath({
        id: product?.auctionId || product?.id,
        slug: product?.auctionSlug || product?.auction_slug,
      });
      if (window.nexusNavigate) {
        window.nexusNavigate(auctionPath);
      } else {
        window.history.pushState({}, '', auctionPath);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    } else {
      if (window.nexusNavigate) {
        window.nexusNavigate(productDetailPath);
      } else {
        window.history.pushState({}, '', productDetailPath);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  };

  const isRealEstate =
    category?.id === 'cat_real_estate' ||
    category?.name?.toLowerCase().includes('real estate') ||
    category?.name?.toLowerCase().includes('property') ||
    category?.name?.toLowerCase().includes('bất động sản') ||
    category?.name?.toLowerCase().includes('nhà đất') ||
    Boolean(product?.property_details);

  const isJob =
    category?.id === 'cat_jobs' ||
    category?.name?.toLowerCase().includes('job') ||
    category?.name?.toLowerCase().includes('career') ||
    category?.name?.toLowerCase().includes('recruitment') ||
    category?.name?.toLowerCase().includes('việc làm') ||
    category?.name?.toLowerCase().includes('tuyển dụng') ||
    Boolean(product?.job_details);

  const formatCategoryName = (catName) => {
    if (!catName) return 'Sản phẩm tuyển chọn';
    return catName;
  };

  const categoryDisplayName = isRealEstate
    ? 'Bất động sản & Nhà đất'
    : isJob
    ? 'Việc làm & Tuyển dụng'
    : formatCategoryName(category?.name);

  const formatCardPrice = (price) => {
    if (!price) return '0 VNĐ';
    if (isRealEstate && price >= 1000000000) {
      return `${(price / 1000000000).toLocaleString('en-US', { maximumFractionDigits: 1 })} tỷ VNĐ`;
    }
    if (isJob) {
      return `${(price / 1000000).toLocaleString('en-US', { maximumFractionDigits: 0 })} triệu/tháng`;
    }
    return `${display_price?.toLocaleString('en-US')} ${currency === 'VND' ? 'VNĐ' : currency}`;
  };

  const cardThumbnail =
    thumbnail ||
    product?.primary_image_url ||
    product?.primaryImageUrl ||
    (Array.isArray(product?.images) && (
      product.images.find((i) => i.isPrimary || i.is_primary)?.imageUrl ||
      product.images.find((i) => i.isPrimary || i.is_primary)?.image_url ||
      product.images.find((i) => i.isPrimary || i.is_primary)?.url ||
      product.images[0]?.imageUrl ||
      product.images[0]?.image_url ||
      product.images[0]?.url
    )) ||
    'https://placehold.co/600x600?text=Nexus+Product';

  // Determine out-of-stock state (zero stock overall or all variants zero stock)
  const isOutOfStock = checkIsOutOfStock(product);

  return (
    <article
      onMouseEnter={handleMouseEnterCard}
      onMouseLeave={handleMouseLeaveCard}
      className="bg-surface-container-lowest border border-surface-container-high rounded-xl overflow-hidden flex flex-col justify-between group hover:shadow-lg transition-all duration-200"
    >
      <div>
        {/* Media Thumbnail */}
        <div className="relative bg-surface-container-low aspect-square overflow-hidden cursor-pointer">
          <a href={productDetailPath} onClick={handleNavigate} className="block w-full h-full">
            <img
              src={cardThumbnail}
              alt={name}
              width={400}
              height={400}
              loading={priority ? 'eager' : 'lazy'}
              fetchPriority={priority ? 'high' : 'auto'}
              decoding={priority ? 'sync' : 'async'}
              onError={(e) => {
                const placeholder = '/placeholder-product.svg';
                if (!e.target.src.endsWith(placeholder)) {
                  e.target.src = placeholder;
                }
              }}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          </a>

          {/* Out of Stock Circular Watermark ("Bán hết" watermark as in reference image) */}
          {isOutOfStock && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
              <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-full bg-black/60 flex items-center justify-center text-white font-medium text-xs sm:text-sm shadow-md select-none">
                Bán hết
              </div>
            </div>
          )}

          {/* Top-left Badges (Auction / Real estate / Job only; Mua ngay & Tình trạng omitted) */}
          {(isRealEstate || isJob || is_auction_enabled) && !isOutOfStock && (
            <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap pointer-events-none">
              {isRealEstate ? (
                <span className="px-2.5 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-emerald-700/95 text-white backdrop-blur shadow-xs flex items-center gap-1">
                  <span className="material-symbols-outlined text-[13px]">verified</span>
                  Bất động sản
                </span>
              ) : isJob ? (
                <span className="px-2.5 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-blue-700/95 text-white backdrop-blur shadow-xs flex items-center gap-1">
                  <span className="material-symbols-outlined text-[13px]">work</span>
                  Tuyển dụng
                </span>
              ) : is_auction_enabled ? (
                <span className="px-2.5 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-amber-600/95 text-white backdrop-blur shadow-xs flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                  Đấu giá trực tiếp
                </span>
              ) : null}
            </div>
          )}
        </div>

        {/* Product Information */}
        <div className="p-2.5 sm:p-4 space-y-1 sm:space-y-1.5 min-w-0">
          <span className="text-[0.625rem] sm:text-[0.6875rem] font-medium text-secondary uppercase tracking-wider block truncate">
            {categoryDisplayName}
          </span>
          <a href={productDetailPath} onClick={handleNavigate} className="block min-w-0">
            <h3
              className="text-xs sm:text-[0.9375rem] font-semibold text-on-surface line-clamp-2 sm:line-clamp-1 group-hover:text-primary transition-colors cursor-pointer leading-snug"
              title={name}
            >
              {name}
            </h3>
          </a>

          <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] sm:text-xs pt-0.5">
            <span
              className={`material-symbols-outlined fill text-[0.875rem] sm:text-[1rem] ${
                effectiveRatingNum > 0 ? 'text-primary' : 'text-secondary/50'
              }`}
            >
              star
            </span>
            <span className="font-bold text-on-surface tabular-nums">
              {effectiveRating}
            </span>
            <span className="text-secondary tabular-nums">
              ({effectiveReviewCount})
            </span>
            <span className="text-secondary/50">•</span>
            <span className="text-secondary tabular-nums truncate">
              {isJob ? `${effectiveReviewCount} ứng viên` : `Đã bán ${formattedSold}`}
            </span>
          </div>
        </div>
      </div>

      {/* Pricing & Actions */}
      <div className="p-2.5 sm:p-4 pt-0 space-y-2 sm:space-y-3 min-w-0">
        <a
          href={
            is_auction_enabled
              ? toAuctionPath({
                  id: product?.auctionId || product?.id,
                  slug: product?.auctionSlug || product?.auction_slug,
                })
              : productDetailPath
          }
          onClick={handleNavigate}
          className="block border-t border-surface-container-high pt-2 sm:pt-2.5 space-y-0.5 group/price cursor-pointer"
        >
          <span className="text-[0.625rem] sm:text-[0.6875rem] text-secondary font-medium tracking-wider uppercase block">
            {isRealEstate
              ? 'GIÁ BÁN'
              : isJob
              ? 'MỨC LƯƠNG'
              : is_auction_enabled
              ? 'GIÁ HIỆN TẠI'
              : 'GIÁ MUA NGAY'}
          </span>
          <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2">
            <div className="text-sm sm:text-[1.125rem] font-bold text-on-surface group-hover/price:text-primary tabular-nums transition-colors break-words">
              {formatCardPrice(display_price)}
            </div>
            {(product?.discount_pct || product?.discountPct) && (
              <span className="text-[10px] sm:text-[11px] text-primary bg-primary/10 px-1.5 py-0.5 rounded-sm font-semibold">
                -{product.discount_pct || product.discountPct}%
              </span>
            )}
          </div>
        </a>

        {/* Action Button: Keep for auctions, real estate, jobs */}
        {(is_auction_enabled || isRealEstate || isJob) && (
          <button
            type="button"
            onClick={handleNavigate}
            className={`w-full py-2 sm:py-2.5 px-2.5 sm:px-4 rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 sm:gap-2 shadow-xs transition-colors cursor-pointer ${
              isRealEstate
                ? 'bg-[#E46E2E] hover:bg-[#c95b20] text-white'
                : isJob
                ? 'bg-[#1976D2] hover:bg-[#1565C0] text-white'
                : 'bg-primary-container hover:bg-primary text-on-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[1.15rem]">
              {isRealEstate
                ? 'apartment'
                : isJob
                ? 'work'
                : 'gavel'}
            </span>
            <span>
              {isRealEstate
                ? 'Xem bất động sản'
                : isJob
                ? 'Ứng tuyển ngay'
                : 'Đặt giá ngay'}
            </span>
          </button>
        )}
      </div>
    </article>
  );
};