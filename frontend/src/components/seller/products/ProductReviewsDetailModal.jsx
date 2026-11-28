import { useEffect, useState } from 'react'
import Icon from '../../common/Icon'
import {
  getProductReviews,
  getProductReviewSummary,
  replyToProductReview,
  formatRatingNoRound,
} from '../../../api/reviews'
import { isUuid } from '../../../utils/productSlug'

function formatReviewDate(rev) {
  if (rev?.date) return rev.date
  if (rev?.createdAt) {
    const parsed = new Date(rev.createdAt)
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    }
  }
  return 'Chưa rõ ngày'
}

export function ProductReviewsDetailModal({
  isOpen,
  product,
  initialSummary = null,
  onClose,
}) {
  const [summary, setSummary] = useState(initialSummary)
  const [reviews, setReviews] = useState([])
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  })
  const [selectedStar, setSelectedStar] = useState('all')
  const [currentPage, setCurrentPage] = useState(1)
  const [loadedKey, setLoadedKey] = useState(null)
  const [error, setError] = useState(null)
  const [previewImage, setPreviewImage] = useState(null)
  const [replyingReviewId, setReplyingReviewId] = useState(null)
  const [replyDraft, setReplyDraft] = useState('')
  const [submittingReply, setSubmittingReply] = useState(false)
  const [replyError, setReplyError] = useState(null)

  const modalKey = isOpen ? (product?.id || 'open') : 'closed'
  const [prevModalKey, setPrevModalKey] = useState(modalKey)
  if (modalKey !== prevModalKey) {
    setPrevModalKey(modalKey)
    setSelectedStar('all')
    setCurrentPage(1)
    setPreviewImage(null)
    setReplyingReviewId(null)
    setReplyDraft('')
    setReplyError(null)
    setSummary(initialSummary || null)
    setReviews([])
    setPagination({ page: 1, limit: 10, total: 0, totalPages: 1 })
    setLoadedKey(null)
    setError(null)
  }

  const activeFetchKey =
    isOpen && product?.id && isUuid(product.id)
      ? `${product.id}:${selectedStar}:${currentPage}`
      : null
  const loading = Boolean(activeFetchKey && loadedKey !== activeFetchKey)

  const handleOpenReplyForm = (rev) => {
    const reviewId = rev.id || rev.reviewId
    setReplyingReviewId(reviewId)
    setReplyDraft(rev.sellerResponse || '')
    setReplyError(null)
  }

  const handleCancelReply = () => {
    setReplyingReviewId(null)
    setReplyDraft('')
    setReplyError(null)
  }

  const handleSubmitReply = async (reviewId) => {
    const trimmed = replyDraft.trim()
    if (!trimmed) {
      setReplyError('Vui lòng nhập nội dung trả lời.')
      return
    }
    setSubmittingReply(true)
    setReplyError(null)
    try {
      const result = await replyToProductReview(reviewId, trimmed)
      setReviews((prev) =>
        prev.map((item) => {
          const itemId = item.id || item.reviewId
          if (itemId !== reviewId) return item
          return {
            ...item,
            sellerResponse: result?.sellerResponse || trimmed,
            sellerRepliedAt: result?.sellerRepliedAt || new Date().toISOString(),
          }
        })
      )
      setReplyingReviewId(null)
      setReplyDraft('')
    } catch (err) {
      setReplyError(err?.message || 'Không thể gửi phản hồi. Vui lòng thử lại.')
    } finally {
      setSubmittingReply(false)
    }
  }

  useEffect(() => {
    if (!activeFetchKey || !product?.id) return

    let cancelled = false
    const ratingParam = selectedStar === 'all' ? undefined : Number(selectedStar)

    Promise.all([
      getProductReviewSummary(product.id).catch(() => null),
      getProductReviews(product.id, {
        rating: ratingParam,
        page: currentPage,
        limit: 10,
      }),
    ])
      .then(([summaryRes, reviewsRes]) => {
        if (cancelled) return
        setError(null)
        if (summaryRes) {
          setSummary(summaryRes)
        }
        setReviews(reviewsRes?.items || [])
        setPagination(
          reviewsRes?.pagination || {
            page: currentPage,
            limit: 10,
            total: reviewsRes?.items?.length || 0,
            totalPages: 1,
          }
        )
      })
      .catch(() => {
        if (!cancelled) {
          setError('Không thể tải chi tiết đánh giá của sản phẩm này.')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadedKey(activeFetchKey)
        }
      })

    return () => {
      cancelled = true
    }
  }, [activeFetchKey, product?.id, selectedStar, currentPage])

  if (!isOpen || !product) return null

  const avgRating = Number(summary?.averageRating ?? product.rating ?? 0)
  const totalReviews = Number(
    summary?.totalReviews ?? product.review_count ?? product.reviewCount ?? 0
  )
  const distribution = summary?.ratingDistribution || {}

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết đánh giá của ${product.name}`}
    >
      <div
        className="bg-white border border-[#E5E2DA] rounded-2xl shadow-xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5E2DA] bg-[#FAF9F5] flex items-start justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {product.image ? (
              <img
                src={product.image}
                alt={product.name}
                className="w-12 h-12 rounded-xl object-cover border border-[#E5E2DA] shrink-0"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-[#EFECE6] flex items-center justify-center shrink-0">
                <Icon name="inventory_2" className="size-5 text-[#777777]" />
              </div>
            )}
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#222222] truncate">
                Chi tiết đánh giá sản phẩm
              </h3>
              <p className="text-xs text-[#666666] truncate mt-0.5">
                {product.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#666666] hover:text-[#222222] hover:bg-[#EBE8DF] transition cursor-pointer shrink-0"
            aria-label="Đóng"
          >
            <Icon name="close" className="size-5" />
          </button>
        </div>

        {/* Summary & Star Filter */}
        <div className="px-6 py-4 border-b border-[#EFECE6] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2">
              <Icon name="star" className="size-5 text-amber-500" />
              <span className="text-xl font-bold text-[#222222]">
                {formatRatingNoRound(avgRating)}
              </span>
              <span className="text-xs text-[#666666]">/ 5</span>
            </div>
            <div>
              <div className="text-sm font-semibold text-[#222222]">
                {totalReviews} lượt đánh giá
              </div>
              <div className="text-xs text-[#737373]">
                Tổng hợp từ người mua đã nhận hàng
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedStar('all')
                setCurrentPage(1)
              }}
              className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition cursor-pointer ${
                selectedStar === 'all'
                  ? 'bg-[#E46E2E] text-white border-[#E46E2E]'
                  : 'bg-white text-[#555555] border-[#E5E2DA] hover:bg-[#FAF9F5]'
              }`}
            >
              Tất cả ({totalReviews})
            </button>
            {[5, 4, 3, 2, 1].map((star) => {
              const count = Number(distribution?.[star] ?? distribution?.[String(star)] ?? 0)
              return (
                <button
                  key={star}
                  type="button"
                  onClick={() => {
                    setSelectedStar(String(star))
                    setCurrentPage(1)
                  }}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition cursor-pointer inline-flex items-center gap-1 ${
                    selectedStar === String(star)
                      ? 'bg-[#E46E2E] text-white border-[#E46E2E]'
                      : 'bg-white text-[#555555] border-[#E5E2DA] hover:bg-[#FAF9F5]'
                  }`}
                >
                  <span>{star}★</span>
                  {summary?.ratingDistribution && <span>({count})</span>}
                </button>
              )
            })}
          </div>
        </div>

        {/* Review List */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3 bg-[#FAF9F5]/40">
          {loading ? (
            <div className="py-12 text-center text-sm text-[#737373]">
              Đang tải danh sách đánh giá...
            </div>
          ) : error ? (
            <div className="py-10 text-center text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-4">
              {error}
            </div>
          ) : reviews.length === 0 ? (
            <div className="py-12 text-center bg-white border border-[#E5E2DA] rounded-xl px-4">
              <div className="w-11 h-11 rounded-full bg-[#FAF9F5] border border-[#E5E2DA] flex items-center justify-center mx-auto mb-2.5">
                <Icon name="rate_review" className="size-5 text-[#999999]" />
              </div>
              <p className="text-sm font-semibold text-[#222222]">
                Chưa có đánh giá nào
              </p>
              <p className="text-xs text-[#737373] mt-1">
                {selectedStar === 'all'
                  ? 'Sản phẩm này hiện chưa nhận được đánh giá từ người mua.'
                  : `Không có đánh giá ${selectedStar} sao cho sản phẩm này.`}
              </p>
            </div>
          ) : (
            reviews.map((rev, idx) => (
              <div
                key={rev.id || rev.reviewId || idx}
                className="bg-white border border-[#E5E2DA] rounded-xl p-4 space-y-2.5 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-[#EFECE6] text-[#444444] font-bold text-xs flex items-center justify-center shrink-0">
                      {(rev.author || 'N')[0]?.toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-[#222222]">
                          {rev.author || 'Người mua'}
                        </span>
                        {rev.verifiedBuyer && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <Icon name="verified" className="size-3" />
                            Đã mua hàng
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#737373] mt-0.5 flex items-center gap-2 flex-wrap">
                        <span>Ngày đánh giá: {formatReviewDate(rev)}</span>
                        {rev.variant && (
                          <>
                            <span>•</span>
                            <span>Phân loại: {rev.variant}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Star Rating */}
                  <div className="flex items-center gap-1 bg-amber-50/80 border border-amber-200/80 px-2.5 py-1 rounded-lg">
                    {Array.from({ length: 5 }).map((_, starIdx) => (
                      <Icon
                        key={starIdx}
                        name="star"
                        className={`size-3.5 ${
                          starIdx < Number(rev.rating || 0)
                            ? 'text-amber-500'
                            : 'text-[#D8D4CA]'
                        }`}
                      />
                    ))}
                    <span className="text-xs font-bold text-[#222222] ml-1">
                      {rev.rating || 0}/5
                    </span>
                  </div>
                </div>

                {/* Comment */}
                <p className="text-sm text-[#333333] leading-relaxed whitespace-pre-line">
                  {rev.comment?.trim()
                    ? rev.comment
                    : 'Người mua không để lại bình luận.'}
                </p>

                {/* Review Images */}
                {Array.isArray(rev.media) && rev.media.length > 0 && (
                  <div className="pt-1 flex flex-wrap gap-2">
                    {rev.media.map((imgUrl, imgIdx) => (
                      <button
                        key={imgIdx}
                        type="button"
                        onClick={() => setPreviewImage(imgUrl)}
                        className="group relative w-16 h-16 rounded-lg overflow-hidden border border-[#E5E2DA] hover:border-[#E46E2E] transition cursor-pointer"
                        title="Nhấn để phóng to ảnh"
                      >
                        <img
                          src={imgUrl}
                          alt={`Ảnh đánh giá ${imgIdx + 1}`}
                          className="w-full h-full object-cover group-hover:scale-105 transition"
                          loading="lazy"
                          decoding="async"
                        />
                      </button>
                    ))}
                  </div>
                )}

                {/* Existing Seller Reply */}
                {rev.sellerResponse && replyingReviewId !== (rev.id || rev.reviewId) && (
                  <div className="mt-2 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA] p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#E46E2E]">
                        <Icon name="storefront" className="size-3.5" />
                        Phản hồi của Shop
                      </span>
                      <div className="flex items-center gap-2">
                        {rev.sellerRepliedAt && (
                          <span className="text-[11px] text-[#737373]">
                            {new Date(rev.sellerRepliedAt).toLocaleDateString('vi-VN')}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenReplyForm(rev)}
                          className="text-[11px] font-semibold text-[#555555] hover:text-[#E46E2E] hover:underline cursor-pointer"
                        >
                          Chỉnh sửa
                        </button>
                      </div>
                    </div>
                    <p className="text-xs sm:text-sm text-[#333333] leading-relaxed whitespace-pre-line">
                      {rev.sellerResponse}
                    </p>
                  </div>
                )}

                {/* Reply Action / Inline Reply Form */}
                {replyingReviewId === (rev.id || rev.reviewId) ? (
                  <div className="mt-2 rounded-xl bg-[#FAF9F5] border border-[#E46E2E]/40 p-3 space-y-2">
                    <label className="block text-xs font-semibold text-[#222222]">
                      Phản hồi đánh giá của {rev.author || 'người mua'}
                    </label>
                    <textarea
                      rows={3}
                      value={replyDraft}
                      onChange={(e) => {
                        setReplyDraft(e.target.value)
                        if (replyError) setReplyError(null)
                      }}
                      placeholder="Nhập nội dung cảm ơn hoặc giải đáp cho người mua..."
                      className="w-full rounded-lg border border-[#E5E2DA] bg-white px-3 py-2 text-xs sm:text-sm text-[#222222] focus:outline-none focus:border-[#E46E2E]"
                    />
                    {replyError && (
                      <p className="text-xs text-red-600">{replyError}</p>
                    )}
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={handleCancelReply}
                        disabled={submittingReply}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[#E5E2DA] bg-white text-[#555555] hover:bg-[#EFECE6] transition cursor-pointer disabled:opacity-50"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSubmitReply(rev.id || rev.reviewId)}
                        disabled={submittingReply}
                        className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#E46E2E] text-white hover:bg-[#cf5f23] transition cursor-pointer disabled:opacity-50"
                      >
                        {submittingReply ? 'Đang gửi...' : 'Gửi phản hồi'}
                      </button>
                    </div>
                  </div>
                ) : (
                  !rev.sellerResponse && (
                    <div className="pt-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleOpenReplyForm(rev)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#E46E2E] bg-orange-50/70 border border-orange-200 hover:bg-orange-100/70 transition cursor-pointer"
                      >
                        <Icon name="reply" className="size-3.5" />
                        Trả lời bình luận
                      </button>
                    </div>
                  )
                )}
              </div>
            ))
          )}
        </div>

        {/* Footer / Pagination */}
        <div className="px-6 py-3 border-t border-[#E5E2DA] bg-white flex items-center justify-between gap-3">
          <div className="text-xs text-[#666666]">
            {pagination.totalPages > 1
              ? `Trang ${pagination.page || currentPage} / ${pagination.totalPages} (${pagination.total || 0} đánh giá)`
              : `Hiển thị ${reviews.length} đánh giá`}
          </div>

          <div className="flex items-center gap-2">
            {pagination.totalPages > 1 && (
              <>
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1.5 text-xs font-medium border border-[#E5E2DA] rounded-lg bg-white hover:bg-[#FAF9F5] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Trước
                </button>
                <button
                  type="button"
                  disabled={currentPage >= pagination.totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(pagination.totalPages, p + 1))
                  }
                  className="px-2.5 py-1.5 text-xs font-medium border border-[#E5E2DA] rounded-lg bg-white hover:bg-[#FAF9F5] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Sau
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-[#222222] text-white hover:bg-[#333333] transition cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>

      {/* Image Lightbox */}
      {previewImage && (
        <div
          className="fixed inset-0 z-60 bg-black/80 flex items-center justify-center p-4"
          onClick={(e) => {
            e.stopPropagation()
            setPreviewImage(null)
          }}
        >
          <div className="relative max-w-2xl max-h-[85vh]">
            <img
              src={previewImage}
              alt="Xem ảnh đánh giá"
              className="max-w-full max-h-[82vh] rounded-xl object-contain shadow-2xl"
              loading="lazy"
              decoding="async"
            />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setPreviewImage(null)
              }}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-white text-[#222222] shadow-md flex items-center justify-center hover:bg-[#FAF9F5] cursor-pointer"
              aria-label="Đóng ảnh"
            >
              <Icon name="close" className="size-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

