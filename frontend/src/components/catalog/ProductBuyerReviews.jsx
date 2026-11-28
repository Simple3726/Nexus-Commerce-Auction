import { useState, useMemo, useRef, useEffect } from 'react';
import { getProductReviews, getProductReviewSummary, formatRatingNoRound } from '../../api/reviews';
import { isUuid } from '../../utils/productSlug';

const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom');

export const ProductBuyerReviews = ({ product, preloadedReviews, preloadedSummary }) => {
  const reviewsContainerRef = useRef(null);
  const [selectedFilter, setSelectedFilter] = useState('ALL'); // 'ALL' | 5 | 4 | 3 | 2 | 1 | 'WITH_COMMENT' | 'WITH_MEDIA'
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedMedia, setSelectedMedia] = useState(null);
  const hasPreloadedReviews = Array.isArray(preloadedReviews);
  const hasPreloadedSummary = preloadedSummary !== undefined;
  const [fetchedReviews, setFetchedReviews] = useState([]);
  const [fetchedSummary, setFetchedSummary] = useState(null);

  const apiReviews = useMemo(
    () => (hasPreloadedReviews ? preloadedReviews : fetchedReviews),
    [hasPreloadedReviews, preloadedReviews, fetchedReviews]
  );
  const apiSummary = hasPreloadedSummary ? preloadedSummary : fetchedSummary;

  const PAGE_SIZE = 5;

  useEffect(() => {
    let isCancelled = false;
    if ((hasPreloadedReviews && hasPreloadedSummary) || !product?.id || !isUuid(String(product.id))) return;
    if (isTestEnv && (typeof window === 'undefined' || !window.__TEST_ENABLE_REVIEWS_EFFECT__)) return;

    const loadReviews = async () => {
      try {
        const [reviewsRes, summaryRes] = await Promise.all([
          hasPreloadedReviews
            ? Promise.resolve(null)
            : getProductReviews(product.id, { page: 1, limit: 50 }),
          hasPreloadedSummary
            ? Promise.resolve(null)
            : getProductReviewSummary(product.id),
        ]);
        if (!isCancelled) {
          if (!hasPreloadedReviews) {
            setFetchedReviews(Array.isArray(reviewsRes?.items) ? reviewsRes.items : []);
          }
          if (!hasPreloadedSummary && summaryRes) {
            setFetchedSummary(summaryRes);
          }
        }
      } catch {
        // ignore and keep fallback
      }
    };

    loadReviews();
    return () => {
      isCancelled = true;
    };
  }, [hasPreloadedReviews, hasPreloadedSummary, product?.id]);

  const rawReviews = useMemo(() => {
    let list = [...apiReviews];
    const embedded = Array.isArray(product?.reviews)
      ? product.reviews
      : Array.isArray(product?.buyer_reviews)
      ? product.buyer_reviews
      : Array.isArray(product?.reviews_list)
      ? product.reviews_list
      : [];

    embedded.forEach((item) => {
      const key = item.reviewId || item.id;
      if (!key || !list.some((r) => (r.reviewId || r.id) === key)) {
        list.push(item);
      }
    });

    if (typeof window !== 'undefined' && product?.id) {
      try {
        const stored = JSON.parse(localStorage.getItem('nexus_product_reviews') || '[]');
        const matching = stored.filter((r) => r.productId === product.id || r.product_id === product.id);
        matching.forEach((m) => {
          if (!list.some((item) => (item.reviewId || item.id) === (m.reviewId || m.id))) {
            list.unshift({
              id: m.reviewId || m.id,
              author: m.author || m.buyerName || 'Người mua đã xác thực',
              rating: Number(m.rating) || 5,
              date: m.createdAt ? new Date(m.createdAt).toLocaleDateString('vi-VN') : 'Vừa xong',
              comment: m.comment || '',
              media: m.media || [],
              variant: m.variantName || 'Tiêu chuẩn',
              verifiedBuyer: true,
            });
          }
        });
      } catch {
        // ignore
      }
    }
    return list;
  }, [apiReviews, product]);

  // Calculate filter counts
  const counts = useMemo(() => {
    return {
      all: rawReviews.length,
      five: rawReviews.filter((r) => r.rating === 5).length,
      four: rawReviews.filter((r) => r.rating === 4).length,
      three: rawReviews.filter((r) => r.rating === 3).length,
      two: rawReviews.filter((r) => r.rating === 2).length,
      one: rawReviews.filter((r) => r.rating === 1).length,
      withComment: rawReviews.filter((r) => Boolean(r.comment && r.comment.trim())).length,
      withMedia: rawReviews.filter((r) => Array.isArray(r.media) && r.media.length > 0).length,
    };
  }, [rawReviews]);

  // Filter reviews
  const filteredReviews = useMemo(() => {
    if (selectedFilter === 'ALL') return rawReviews;
    if (selectedFilter === 'WITH_COMMENT') {
      return rawReviews.filter((r) => Boolean(r.comment && r.comment.trim()));
    }
    if (selectedFilter === 'WITH_MEDIA') {
      return rawReviews.filter((r) => Array.isArray(r.media) && r.media.length > 0);
    }
    return rawReviews.filter((r) => r.rating === selectedFilter);
  }, [rawReviews, selectedFilter]);

  // Pagination calculation
  const totalPages = Math.ceil(filteredReviews.length / PAGE_SIZE) || 1;
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const currentReviews = filteredReviews.slice(startIndex, startIndex + PAGE_SIZE);

  const ratingScore =
    apiSummary && apiSummary.totalReviews > 0
      ? formatRatingNoRound(apiSummary.averageRating)
      : product?.rating && Number(product.rating) > 0
      ? formatRatingNoRound(product.rating)
      : rawReviews.length > 0
      ? formatRatingNoRound(rawReviews.reduce((sum, r) => sum + (r.rating || 0), 0) / rawReviews.length)
      : '5.0';

  const handleSelectFilter = (filterKey) => {
    setSelectedFilter(filterKey);
    setCurrentPage(1);
  };

  const handlePageChange = (newPage) => {
    setCurrentPage(newPage);
    if (reviewsContainerRef.current && typeof reviewsContainerRef.current.scrollIntoView === 'function') {
      reviewsContainerRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const filterTabs = [
    { id: 'ALL', label: 'Tất Cả' },
    { id: 5, label: `5 Sao (${counts.five})` },
    { id: 4, label: `4 Sao (${counts.four})` },
    { id: 3, label: `3 Sao (${counts.three})` },
    { id: 2, label: `2 Sao (${counts.two})` },
    { id: 1, label: `1 Sao (${counts.one})` },
    { id: 'WITH_COMMENT', label: `Có Bình Luận (${counts.withComment})` },
    { id: 'WITH_MEDIA', label: `Có Hình Ảnh / Video (${counts.withMedia})` },
  ];

  return (
    <div ref={reviewsContainerRef} className="pt-4 sm:pt-6 space-y-4 sm:space-y-6">
      {/* Redesigned Buyer Review Summary Header */}
      <div className="bg-[#fffbf8] border border-[#f8ece5] rounded-xl p-4 sm:p-6 flex flex-col md:flex-row items-start md:items-center gap-4 sm:gap-6">
        {/* Left Rating Block */}
        <div className="w-full md:w-auto flex flex-col items-center justify-center md:min-w-[180px] shrink-0 text-center">
          <div className="flex items-baseline gap-1 text-[#E46E2E]">
            <span className="text-2xl sm:text-4xl font-bold tabular-nums">
              {ratingScore}
            </span>
            <span className="text-xs sm:text-lg font-medium">trên 5</span>
          </div>

          {/* Star rating representation */}
          <div className="flex items-center gap-0.5 text-[#E46E2E] mt-1.5 sm:mt-2">
            {[1, 2, 3, 4, 5].map((star) => {
              const diff = Number(ratingScore) - star + 1;
              const isFilled = diff >= 0.8;
              const isHalf = diff >= 0.3 && diff < 0.8;
              return (
                <span key={star} className="material-symbols-outlined text-[18px] sm:text-[22px] fill">
                  {isFilled ? 'star' : isHalf ? 'star_half' : 'star'}
                </span>
              );
            })}
          </div>
        </div>

        {/* Right Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5 flex-1">
          {filterTabs.map((tab) => {
            const isActive = selectedFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectFilter(tab.id)}
                className={`px-2.5 py-1.5 sm:px-4 sm:py-2 text-[11px] sm:text-sm rounded transition-all cursor-pointer select-none ${
                  isActive
                    ? 'bg-white border-2 border-[#E46E2E] text-[#E46E2E] font-semibold shadow-2xs'
                    : 'bg-white border border-line hover:border-[#E46E2E]/60 text-ink hover:text-[#E46E2E]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Review List */}
      <div className="space-y-4">
        {currentReviews.length === 0 ? (
          <div className="py-10 sm:py-12 text-center text-secondary bg-surface/50 rounded-xl border border-line">
            <span className="material-symbols-outlined text-3xl sm:text-4xl text-outline-variant mb-2">
              rate_review
            </span>
            <p className="text-xs sm:text-sm font-medium">
              {rawReviews.length === 0
                ? 'Chưa có đánh giá nào cho sản phẩm này.'
                : 'Chưa có đánh giá nào cho bộ lọc này.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-line">
            {currentReviews.map((rev, idx) => (
              <div key={rev.id || rev._id || `rev-${idx}`} className="py-5 first:pt-0 space-y-3">
                {/* Reviewer Header */}
                <div className="flex items-start gap-3">
                  {rev.avatar ? (
                    <img
                      src={rev.avatar}
                      alt={rev.author || 'User'}
                      className="w-10 h-10 rounded-full object-cover border border-line shrink-0"
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[#E46E2E]/10 border border-[#E46E2E]/20 text-[#E46E2E] font-bold text-sm flex items-center justify-center shrink-0">
                      {String(rev.author || 'U').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-bold text-ink">
                        {rev.author || 'Người mua ẩn danh'}
                      </span>
                      {rev.role && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 font-medium bg-emerald-50 px-2 py-0.5 rounded-full">
                          <span className="material-symbols-outlined text-[12px] fill">verified</span>
                          {rev.role}
                        </span>
                      )}
                    </div>

                    {/* Star Rating */}
                    <div className="flex items-center gap-0.5 text-[#E46E2E] mt-1">
                      {[...Array(5)].map((_, idx) => (
                        <span
                          key={idx}
                          className={`material-symbols-outlined text-[15px] ${
                            idx < (rev.rating || 5) ? 'fill' : 'text-line'
                          }`}
                        >
                          star
                        </span>
                      ))}
                    </div>

                    {/* Timestamp & Variant */}
                    <div className="flex items-center gap-2 text-[11px] text-secondary mt-1 flex-wrap">
                      {rev.date && <span>{rev.date}</span>}
                      {rev.variant && (
                        <>
                          {rev.date && <span>|</span>}
                          <span>Phân loại hàng: {rev.variant}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Comment Text */}
                {rev.comment && (
                  <p className="text-xs sm:text-sm text-ink leading-relaxed pl-13">
                    {rev.comment}
                  </p>
                )}

                {/* Media Thumbnails */}
                {Array.isArray(rev.media) && rev.media.length > 0 && (
                  <div className="flex items-center gap-2 pl-13 pt-1 flex-wrap">
                    {rev.media.map((imgUrl, mIdx) => (
                      <button
                        key={mIdx}
                        type="button"
                        onClick={() => setSelectedMedia(imgUrl)}
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-lg overflow-hidden border border-line hover:border-[#E46E2E] transition-all cursor-pointer shrink-0 relative group"
                        title="Xem ảnh phóng to"
                      >
                        <img
                          src={imgUrl}
                          alt={`Review attachment ${mIdx + 1}`}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                          loading="lazy"
                          decoding="async"
                        />
                      </button>
                    ))}
                  </div>
                )}

                {/* Seller Response */}
                {rev.sellerResponse && (
                  <div className="ml-13 mt-2.5 p-3.5 bg-surface rounded-lg border border-line text-xs space-y-1">
                    <div className="font-bold text-ink flex items-center gap-1.5 text-[11px] text-[#E46E2E]">
                      <span className="material-symbols-outlined text-[14px]">storefront</span>
                      <span>Phản Hồi Của Người Bán</span>
                    </div>
                    <p className="text-secondary leading-relaxed">{rev.sellerResponse}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pagination Controls - 5 reviews per page */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-6 pb-2">
          {/* Previous Page Button */}
          <button
            type="button"
            onClick={() => handlePageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage === 1}
            aria-label="Previous page"
            className="w-9 h-9 rounded-md border border-line bg-white hover:border-[#E46E2E] hover:text-[#E46E2E] disabled:opacity-30 disabled:hover:border-line disabled:hover:text-inherit flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]">chevron_left</span>
          </button>

          {/* Page Number Buttons */}
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
            const isActive = pageNum === currentPage;
            return (
              <button
                key={pageNum}
                type="button"
                onClick={() => handlePageChange(pageNum)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-9 h-9 rounded-md text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#E46E2E] text-white shadow-2xs'
                    : 'bg-white border border-line text-ink hover:border-[#E46E2E] hover:text-[#E46E2E]'
                }`}
              >
                {pageNum}
              </button>
            );
          })}

          {/* Next Page Button */}
          <button
            type="button"
            onClick={() => handlePageChange(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage === totalPages}
            aria-label="Next page"
            className="w-9 h-9 rounded-md border border-line bg-white hover:border-[#E46E2E] hover:text-[#E46E2E] disabled:opacity-30 disabled:hover:border-line disabled:hover:text-inherit flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]">chevron_right</span>
          </button>
        </div>
      )}

      {/* Lightbox Modal for Review Media */}
      {selectedMedia && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setSelectedMedia(null)}
        >
          <div
            className="relative max-w-2xl max-h-[85vh] bg-white rounded-xl overflow-hidden p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedMedia(null)}
              className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center transition-colors cursor-pointer z-10"
              title="Đóng"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
            <img
              src={selectedMedia}
              alt="Review attachment preview"
              className="max-h-[80vh] w-auto max-w-full object-contain rounded-lg"
              loading="lazy"
              decoding="async"
            />
          </div>
        </div>
      )}
    </div>
  );
};
