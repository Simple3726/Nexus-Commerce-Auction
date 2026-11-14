import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ProductsTable } from './ProductsTable'
import {
  getProductReviews,
  getProductReviewSummary,
  replyToProductReview,
} from '../../../api/reviews'

vi.mock('../../../api/reviews', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    getProductReviewSummary: vi.fn(),
    getProductReviews: vi.fn(),
    replyToProductReview: vi.fn(),
  }
})

const SAMPLE_PRODUCT = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Bàn phím cơ Keychron Q1 Pro',
  sku: 'SKU-KEYCHRON-01',
  categoryName: 'Bàn phím cơ',
  condition: 'NEW',
  saleType: 'FIXED_PRICE',
  displayPrice: 4850000,
  stock: 10,
  status: 'ACTIVE',
  image: 'https://example.com/keychron.jpg',
  rating: 0,
  review_count: 0,
}

describe('ProductsTable - Review column and detail modal', () => {
  beforeEach(() => {
    window.__TEST_ENABLE_REVIEWS_EFFECT__ = true
    vi.clearAllMocks()
  })

  afterEach(() => {
    delete window.__TEST_ENABLE_REVIEWS_EFFECT__
  })

  it('displays average rating and review count column and opens review detail modal on click', async () => {
    getProductReviewSummary.mockResolvedValue({
      productId: SAMPLE_PRODUCT.id,
      averageRating: 4.8,
      totalReviews: 2,
      ratingDistribution: { 5: 1, 4: 1, 3: 0, 2: 0, 1: 0 },
    })

    getProductReviews.mockResolvedValue({
      items: [
        {
          id: 'rev-1',
          author: 'Nguyễn Văn A',
          date: '14/11/2026',
          rating: 5,
          comment: 'Gõ rất êm, hoàn thiện CNC chắc chắn.',
          variant: 'Phiên bản Tiêu chuẩn',
          media: ['https://example.com/review-img-1.jpg'],
          verifiedBuyer: true,
        },
        {
          id: 'rev-2',
          author: 'Trần Thị B',
          date: '12/11/2026',
          rating: 4,
          comment: 'Giao hàng nhanh, đóng gói cẩn thận.',
          media: [],
          verifiedBuyer: false,
        },
      ],
      pagination: { page: 1, limit: 10, total: 2, totalPages: 1 },
    })

    render(
      <ProductsTable
        products={[SAMPLE_PRODUCT]}
        selectedIds={[]}
        onToggleSelect={vi.fn()}
        onSelectAll={vi.fn()}
        onDelete={vi.fn()}
        onToggleStatus={vi.fn()}
      />
    )

    expect(screen.getByText('Đánh giá')).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('4.8')).toBeInTheDocument()
      expect(screen.getByText('2 lượt đánh giá')).toBeInTheDocument()
    })

    // Click the review cell button to open detail modal
    fireEvent.click(screen.getByText('2 lượt đánh giá'))

    await waitFor(() => {
      expect(screen.getByText('Chi tiết đánh giá sản phẩm')).toBeInTheDocument()
      expect(screen.getByText('Nguyễn Văn A')).toBeInTheDocument()
      expect(screen.getByText(/14\/11\/2026/)).toBeInTheDocument()
      expect(screen.getByText('5/5')).toBeInTheDocument()
      expect(screen.getByText('Gõ rất êm, hoàn thiện CNC chắc chắn.')).toBeInTheDocument()
      expect(screen.getByAltText('Ảnh đánh giá 1')).toHaveAttribute(
        'src',
        'https://example.com/review-img-1.jpg'
      )
      expect(screen.getByText('Trần Thị B')).toBeInTheDocument()
    })

    // Filter by 5 star
    fireEvent.click(screen.getByRole('button', { name: /5★/ }))
    await waitFor(() => {
      expect(getProductReviews).toHaveBeenCalledWith(SAMPLE_PRODUCT.id, {
        rating: 5,
        page: 1,
        limit: 10,
      })
    })

    // Reply to buyer comment
    replyToProductReview.mockResolvedValue({
      reviewId: 'rev-1',
      sellerResponse: 'Cảm ơn bạn đã ủng hộ shop ạ!',
      sellerRepliedAt: '2026-11-14T10:00:00.000Z',
    })

    const replyButtons = screen.getAllByRole('button', { name: /Trả lời bình luận/i })
    fireEvent.click(replyButtons[0])

    const textarea = screen.getByPlaceholderText(/Nhập nội dung cảm ơn/i)
    fireEvent.change(textarea, { target: { value: 'Cảm ơn bạn đã ủng hộ shop ạ!' } })
    fireEvent.click(screen.getByRole('button', { name: /Gửi phản hồi/i }))

    await waitFor(() => {
      expect(replyToProductReview).toHaveBeenCalledWith('rev-1', 'Cảm ơn bạn đã ủng hộ shop ạ!')
      expect(screen.getByText('Phản hồi của Shop')).toBeInTheDocument()
      expect(screen.getByText('Cảm ơn bạn đã ủng hộ shop ạ!')).toBeInTheDocument()
    })
  })
})

