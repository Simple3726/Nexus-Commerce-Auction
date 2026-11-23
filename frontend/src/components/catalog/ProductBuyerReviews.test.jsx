import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ProductBuyerReviews } from './ProductBuyerReviews';
import * as reviewsApi from '../../api/reviews';

const testReviews = [
  {
    id: 'rev-01',
    author: 'Nguyễn Văn An',
    avatar: 'https://example.com/avatar1.jpg',
    role: 'Người mua đã xác thực',
    date: '2026-10-28 14:22',
    rating: 5,
    variant: 'Hương Bưởi Tự Nhiên, Hũ 200g',
    comment: 'Nến thơm mùi dễ chịu, tự nhiên không bị gắt hóa chất.',
    media: ['https://example.com/photo1.jpg'],
  },
  {
    id: 'rev-02',
    author: 'Trần Thị Mai',
    avatar: 'https://example.com/avatar2.jpg',
    role: 'Người mua đã xác thực',
    date: '2026-10-25 09:15',
    rating: 5,
    variant: 'Tinh Dầu Bưởi 50ml',
    comment: 'Mùi hương thanh mát, đốt trong phòng làm việc rất thư giãn.',
  },
  {
    id: 'rev-03',
    author: 'Lê Hoàng Long',
    date: '2026-10-22 18:40',
    rating: 5,
    comment: 'Sản phẩm chính hãng chất lượng cao.',
  },
  {
    id: 'rev-04',
    author: 'Phạm Minh Tuấn',
    date: '2026-10-20 11:05',
    rating: 5,
    comment: 'Mua làm quà tặng tân gia bạn bè.',
  },
  {
    id: 'rev-05',
    author: 'Hoàng Thùy Linh',
    date: '2026-10-18 20:30',
    rating: 5,
    comment: 'Thơm xuất sắc luôn ạ!',
  },
  {
    id: 'rev-06',
    author: 'Đỗ Quốc Bảo',
    date: '2026-10-15 16:12',
    rating: 5,
    comment: 'Đã mua lần thứ 3 tại shop, chất lượng luôn đồng đều.',
  },
  {
    id: 'rev-07',
    author: 'Vũ Thu Trang',
    date: '2026-10-12 10:45',
    rating: 5,
    comment: 'Mùi bưởi ngọt nhẹ, giảm stress hiệu quả.',
  },
  {
    id: 'rev-08',
    author: 'Trịnh Khánh Vy',
    date: '2026-09-28 15:40',
    rating: 4,
    comment: 'Mùi hương rất dễ chịu nhưng hũ hơi nhỏ một chút.',
  },
  {
    id: 'rev-09',
    author: 'Lâm Gia Huy',
    date: '2026-09-24 12:10',
    rating: 4,
    comment: 'Chất lượng tốt, mùi thơm chuẩn bưởi tự nhiên.',
  },
  {
    id: 'rev-10',
    author: 'Hồ Cẩm Nhung',
    date: '2026-09-20 19:25',
    rating: 4,
    comment: 'Nến cháy đều, không bị lõm tim nến.',
  },
];

describe('ProductBuyerReviews Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockProduct = {
    id: 'prod-candle',
    name: 'Nến Thơm Organic Tinh Dầu Bưởi',
    rating: 4.4,
    reviews: testReviews,
  };

  it('renders redesigned header with rating score 4.4 trên 5 and filter tabs with real counts', () => {
    render(<ProductBuyerReviews product={mockProduct} />);

    // Rating score
    expect(screen.getByText('4.4')).toBeInTheDocument();
    expect(screen.getByText('trên 5')).toBeInTheDocument();

    // Filter pills with exact counts
    expect(screen.getByRole('button', { name: /^tất cả$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /5 sao \(7\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /4 sao \(3\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /3 sao \(0\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /có bình luận \(10\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /có hình ảnh \/ video \(1\)/i })).toBeInTheDocument();
  });

  it('renders exactly 5 reviews per page on initial load (page 1)', () => {
    render(<ProductBuyerReviews product={mockProduct} />);

    // First 5 reviews should be rendered
    expect(screen.getByText('Nguyễn Văn An')).toBeInTheDocument();
    expect(screen.getByText('Trần Thị Mai')).toBeInTheDocument();
    expect(screen.getByText('Lê Hoàng Long')).toBeInTheDocument();
    expect(screen.getByText('Phạm Minh Tuấn')).toBeInTheDocument();
    expect(screen.getByText('Hoàng Thùy Linh')).toBeInTheDocument();

    // 6th review should NOT be on page 1
    expect(screen.queryByText('Đỗ Quốc Bảo')).not.toBeInTheDocument();
  });

  it('navigates to page 2 and shows the next 5 reviews', () => {
    render(<ProductBuyerReviews product={mockProduct} />);

    // Click page 2 button
    const page2Btn = screen.getByRole('button', { name: '2' });
    fireEvent.click(page2Btn);

    // 6th review should now be in the document
    expect(screen.getByText('Đỗ Quốc Bảo')).toBeInTheDocument();
    expect(screen.getByText('Vũ Thu Trang')).toBeInTheDocument();

    // 1st review should not be on page 2
    expect(screen.queryByText('Nguyễn Văn An')).not.toBeInTheDocument();
  });

  it('filters reviews by star rating and resets to page 1', () => {
    render(<ProductBuyerReviews product={mockProduct} />);

    // Navigate to page 2 first
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    expect(screen.getByText('Đỗ Quốc Bảo')).toBeInTheDocument();

    // Now click '4 Sao' filter
    const fourStarBtn = screen.getByRole('button', { name: /4 sao/i });
    fireEvent.click(fourStarBtn);

    // Reviews from 4 stars
    expect(screen.getByText('Trịnh Khánh Vy')).toBeInTheDocument();
    expect(screen.getByText('Lâm Gia Huy')).toBeInTheDocument();
    expect(screen.getByText('Hồ Cẩm Nhung')).toBeInTheDocument();

    // 5-star review should not be visible
    expect(screen.queryByText('Nguyễn Văn An')).not.toBeInTheDocument();
  });

  it('opens and closes image lightbox when clicking media preview', () => {
    render(<ProductBuyerReviews product={mockProduct} />);

    const mediaBtns = screen.getAllByTitle('Xem ảnh phóng to');
    expect(mediaBtns.length).toBeGreaterThan(0);

    fireEvent.click(mediaBtns[0]);
    expect(screen.getByAltText('Review attachment preview')).toBeInTheDocument();

    const closeBtn = screen.getByTitle('Đóng');
    fireEvent.click(closeBtn);
    expect(screen.queryByAltText('Review attachment preview')).not.toBeInTheDocument();
  });

  it('renders clean empty state when product has no reviews', () => {
    render(<ProductBuyerReviews product={{ id: 'empty-prod', rating: 0 }} />);

    expect(screen.getByText('Chưa có đánh giá nào cho sản phẩm này.')).toBeInTheDocument();
  });

  it('fetches reviews when preloadedSummary is provided without preloadedReviews', async () => {
    window.__TEST_ENABLE_REVIEWS_EFFECT__ = true;
    const getReviewsSpy = vi.spyOn(reviewsApi, 'getProductReviews').mockResolvedValue({
      items: [
        {
          id: 'rev-fetched-1',
          author: 'Seller Demo',
          rating: 5,
          date: '8/11/2026',
          variant: 'Tiêu chuẩn',
          comment: 'Sản phẩm chính hãng, đóng gói cẩn thận!',
          media: [],
        },
      ],
      pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
    });
    const getSummarySpy = vi.spyOn(reviewsApi, 'getProductReviewSummary').mockResolvedValue(null);

    try {
      render(
        <ProductBuyerReviews
          product={{ id: '11111111-1111-4111-8111-111111111111', name: 'Galaxy S24 Ultra' }}
          preloadedSummary={{ totalReviews: 4, averageRating: 4.8 }}
        />
      );

      await waitFor(() => {
        expect(screen.getByText('Seller Demo')).toBeInTheDocument();
      });
      expect(getReviewsSpy).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111', {
        page: 1,
        limit: 50,
      });
      expect(getSummarySpy).not.toHaveBeenCalled();
      expect(screen.getByText('4.8')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /5 sao \(1\)/i })).toBeInTheDocument();
    } finally {
      delete window.__TEST_ENABLE_REVIEWS_EFFECT__;
      getReviewsSpy.mockRestore();
      getSummarySpy.mockRestore();
    }
  });
});
