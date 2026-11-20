import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getProductReviews,
  getProductReviewSummary,
  getProductReviewSummariesBatch,
  getSellerReviewSummary,
  getMyReviews,
  replyToProductReview,
  computeStoreReviewSummary,
  mapBackendReviewToUi,
  formatRatingNoRound,
} from './reviews'
import * as client from './client'
import * as userApi from './user'

describe('Reviews API (commerce-service integration)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('normalizes backend ProductReviewResponse via mapBackendReviewToUi', () => {
    const mapped = mapBackendReviewToUi({
      reviewId: 'rev-001',
      productId: '11111111-1111-4111-8111-111111111111',
      buyerId: 'abcdef12-0000-0000-0000-000000000000',
      rating: 5,
      comment: 'Sản phẩm rất tốt!',
      imageUrls: ['https://example.com/1.jpg'],
      variantName: 'Bản Carbon Black',
      createdAt: '2026-11-14T08:00:00Z',
    })

    expect(mapped.id).toBe('rev-001')
    expect(mapped.author).toBe('Người mua #ABCDEF')
    expect(mapped.rating).toBe(5)
    expect(mapped.comment).toBe('Sản phẩm rất tốt!')
    expect(mapped.media).toEqual(['https://example.com/1.jpg'])
    expect(mapped.variant).toBe('Bản Carbon Black')
    expect(mapped.verifiedBuyer).toBe(true)
  })

  it('fetches paginated product reviews from GET /api/v1/products/{id}/reviews', async () => {
    const prodId = '11111111-1111-4111-8111-111111111111'
    const reqSpy = vi.spyOn(client, 'request').mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            reviewId: 'r-1',
            productId: prodId,
            rating: 5,
            comment: 'Xuất sắc',
            imageUrls: [],
            createdAt: '2026-11-14T08:00:00Z',
          },
        ],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      },
    })

    const res = await getProductReviews(prodId, { rating: 5, page: 1, limit: 10 })

    expect(reqSpy).toHaveBeenCalledWith(
      `/products/${prodId}/reviews?page=1&limit=10&rating=5`,
      expect.objectContaining({ method: 'GET', skipAuthRedirect: true })
    )
    expect(res.items).toHaveLength(1)
    expect(res.items[0].comment).toBe('Xuất sắc')
    expect(res.pagination.total).toBe(1)
  })

  it('fetches product review summary from GET /api/v1/products/{id}/reviews/summary', async () => {
    const prodId = '11111111-1111-4111-8111-111111111111'
    const reqSpy = vi.spyOn(client, 'request').mockResolvedValue({
      success: true,
      data: {
        productId: prodId,
        averageRating: 4.8,
        totalReviews: 12,
        ratingDistribution: { 5: 10, 4: 2 },
      },
    })

    const summary = await getProductReviewSummary(prodId)

    expect(reqSpy).toHaveBeenCalledWith(
      `/products/${prodId}/reviews/summary`,
      expect.objectContaining({ method: 'GET', skipAuthRedirect: true })
    )
    expect(summary).toEqual({
      productId: prodId,
      averageRating: 4.8,
      totalReviews: 12,
      ratingDistribution: { 5: 10, 4: 2 },
    })
  })

  it('fetches my reviews from GET /api/v1/reviews/me', async () => {
    const reqSpy = vi.spyOn(client, 'request').mockResolvedValue({
      success: true,
      data: {
        items: [{ reviewId: 'my-1', rating: 4, comment: 'Ổn áp' }],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      },
    })

    const res = await getMyReviews({ page: 1, limit: 10 })

    expect(reqSpy).toHaveBeenCalledWith(
      '/reviews/me?page=1&limit=10',
      expect.objectContaining({ method: 'GET', skipAuthRedirect: true })
    )
    expect(res.items).toHaveLength(1)
    expect(res.items[0].rating).toBe(4)
  })

  it('computes weighted store averageRating and totalReviews across multiple products', async () => {
    const id1 = '11111111-1111-4111-8111-111111111111'
    const id2 = '22222222-2222-4222-8222-222222222222'

    vi.spyOn(client, 'request').mockImplementation((url) => {
      if (url.includes(id1)) {
        return Promise.resolve({
          data: { productId: id1, averageRating: 5.0, totalReviews: 3 },
        })
      }
      if (url.includes(id2)) {
        return Promise.resolve({
          data: { productId: id2, averageRating: 4.0, totalReviews: 1 },
        })
      }
      return Promise.resolve({ data: null })
    })

    const storeSummary = await computeStoreReviewSummary([id1, id2])

    // (5.0 * 3 + 4.0 * 1) / 4 = 19 / 4 = 4.75 (no rounding)
    expect(storeSummary.totalReviews).toBe(4)
    expect(storeSummary.averageRating).toBe(4.75)
  })

  it('enriches review author with real buyer name via getPublicUserProfile when buyerId is UUID', async () => {
    const prodId = '11111111-1111-4111-8111-111111111111'
    const buyerId = 'db683200-1111-4111-8111-111111111111'

    vi.spyOn(client, 'request').mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            reviewId: 'r-buyer-name',
            productId: prodId,
            buyerId,
            rating: 5,
            comment: 'Rất hài lòng!',
          },
        ],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      },
    })

    const profileSpy = vi.spyOn(userApi, 'getPublicUserProfile').mockResolvedValue({
      id: buyerId,
      full_name: 'Nguyễn Minh Anh',
    })

    const res = await getProductReviews(prodId)

    expect(profileSpy).toHaveBeenCalledWith(buyerId)
    expect(res.items[0].author).toBe('Nguyễn Minh Anh')
  })

  it('truncates rating to the first decimal place without rounding', () => {
    expect(formatRatingNoRound(4.6666)).toBe('4.6')
    expect(formatRatingNoRound(4.99)).toBe('4.9')
    expect(formatRatingNoRound(4)).toBe('4.0')
    expect(formatRatingNoRound(0)).toBe('0.0')
  })

  it('maps sellerReply and sellerRepliedAt in mapBackendReviewToUi', () => {
    const mapped = mapBackendReviewToUi({
      reviewId: 'rev-002',
      productId: '11111111-1111-4111-8111-111111111111',
      buyerId: 'abcdef12-0000-0000-0000-000000000000',
      rating: 5,
      comment: 'Hàng xịn sò',
      sellerReply: 'Cảm ơn bạn đã tin tưởng shop!',
      sellerRepliedAt: '2026-11-15T09:00:00Z',
    })

    expect(mapped.sellerResponse).toBe('Cảm ơn bạn đã tin tưởng shop!')
    expect(mapped.sellerRepliedAt).toBe('2026-11-15T09:00:00Z')
  })

  it('submits seller reply via POST /api/v1/reviews/{reviewId}/reply', async () => {
    const reviewId = 'rev-100'
    const replyText = 'Dạ shop cảm ơn bạn!'
    const reqSpy = vi.spyOn(client, 'request').mockResolvedValue({
      success: true,
      data: {
        reviewId,
        sellerReply: replyText,
        sellerRepliedAt: '2026-11-15T10:00:00Z',
      },
    })

    const result = await replyToProductReview(reviewId, replyText)

    expect(reqSpy).toHaveBeenCalledWith(
      `/reviews/${reviewId}/reply`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ reply: replyText }),
        skipAuthRedirect: true,
      })
    )
    expect(result.sellerResponse).toBe(replyText)
    expect(result.persistedLocally).toBe(false)
  })

  it('validates required fields in replyToProductReview', async () => {
    await expect(replyToProductReview('', 'Reply')).rejects.toThrow('Thiếu mã đánh giá')
    await expect(replyToProductReview('rev-1', '   ')).rejects.toThrow('Vui lòng nhập nội dung')
  })

  it('fetches seller store aggregate review summary via GET /api/v1/reviews/sellers/{sellerId}/summary', async () => {
    const sellerId = '18f6fc85-5060-4e71-bfec-7754443e1922'
    const reqSpy = vi.spyOn(client, 'request').mockResolvedValue({
      success: true,
      data: {
        productId: sellerId,
        averageRating: 4.9,
        totalReviews: 88,
        ratingDistribution: { 5: 80, 4: 8 },
      },
    })

    const summary = await getSellerReviewSummary(sellerId)

    expect(reqSpy).toHaveBeenCalledWith(
      `/reviews/sellers/${sellerId}/summary`,
      expect.objectContaining({ method: 'GET', skipAuthRedirect: true })
    )
    expect(summary).toEqual({
      sellerId,
      averageRating: 4.9,
      totalReviews: 88,
      ratingDistribution: { 5: 80, 4: 8 },
    })
  })

  it('batches multiple product summaries in one request via GET /api/v1/reviews/summary/batch', async () => {
    const id1 = '30000001-0000-4000-8000-000000000001'
    const id2 = '30000001-0000-4000-8000-000000000002'
    const reqSpy = vi.spyOn(client, 'request').mockResolvedValue({
      success: true,
      data: [
        { productId: id1, averageRating: 4.8, totalReviews: 10 },
        { productId: id2, averageRating: 4.5, totalReviews: 4 },
      ],
    })

    const map = await getProductReviewSummariesBatch([id1, id2])

    expect(reqSpy).toHaveBeenCalledWith(
      `/reviews/summary/batch?productIds=${encodeURIComponent(`${id1},${id2}`)}`,
      expect.objectContaining({ method: 'GET', skipAuthRedirect: true })
    )
    expect(map.get(id1)).toMatchObject({ averageRating: 4.8, totalReviews: 10 })
    expect(map.get(id2)).toMatchObject({ averageRating: 4.5, totalReviews: 4 })
  })
})

