import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProductBuyerReviews, INITIAL_MOCK_REVIEWS } from './ProductBuyerReviews';

describe('ProductBuyerReviews Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockProduct = {
    id: 'prod-candle',
    name: 'Nến Thơm Organic Tinh Dầu Bưởi',
    rating: 4.4,
  };

  it('renders redesigned header with rating score 4.4 trên 5 and filter tabs', () => {
    render(<ProductBuyerReviews product={mockProduct} />);

    // Rating score
    expect(screen.getByText('4.4')).toBeInTheDocument();
    expect(screen.getByText('trên 5')).toBeInTheDocument();

    // Filter pills
    expect(screen.getByRole('button', { name: /^tất cả$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /5 sao/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /4 sao/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /3 sao/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /2 sao/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /1 sao/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /có bình luận/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /có hình ảnh \/ video/i })).toBeInTheDocument();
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
});

