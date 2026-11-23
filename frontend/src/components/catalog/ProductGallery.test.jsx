import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProductGallery } from './ProductGallery';

describe('ProductGallery Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const mockProduct = {
    id: 'prod-candle',
    name: 'Nến Thơm Organic Tinh Dầu Bưởi',
    images: [
      { url: 'https://example.com/candle-1.jpg', alt: 'Candle 1' },
      { url: 'https://example.com/candle-2.jpg', alt: 'Candle 2' },
      { url: 'https://example.com/candle-3.jpg', alt: 'Candle 3' },
    ],
  };

  it('renders hero image and thumbnails with prev / next navigation buttons', () => {
    render(<ProductGallery product={mockProduct} />);

    // Prev & Next buttons
    const prevBtn = screen.getByRole('button', { name: /ảnh trước/i });
    const nextBtn = screen.getByRole('button', { name: /ảnh tiếp theo/i });
    expect(prevBtn).toBeInTheDocument();
    expect(nextBtn).toBeInTheDocument();

    // Hero image displayed
    const heroImg = screen.getAllByRole('img', { name: /candle 1/i });
    expect(heroImg.length).toBeGreaterThan(0);
  });

  it('navigates through images when clicking next and prev buttons', () => {
    const handleSelectImage = vi.fn();
    render(<ProductGallery product={mockProduct} onSelectImage={handleSelectImage} />);

    const nextBtn = screen.getByRole('button', { name: /ảnh tiếp theo/i });
    const prevBtn = screen.getByRole('button', { name: /ảnh trước/i });

    // Click next button
    fireEvent.click(nextBtn);
    expect(handleSelectImage).toHaveBeenCalledWith('https://example.com/candle-2.jpg');

    // Click next button again
    fireEvent.click(nextBtn);
    expect(handleSelectImage).toHaveBeenCalledWith('https://example.com/candle-3.jpg');

    // Click prev button
    fireEvent.click(prevBtn);
    expect(handleSelectImage).toHaveBeenCalledWith('https://example.com/candle-2.jpg');
  });

  it('selects image when clicking or hovering on thumbnail', () => {
    const handleSelectImage = vi.fn();
    render(<ProductGallery product={mockProduct} onSelectImage={handleSelectImage} />);

    const thumbnail2 = screen.getByRole('button', { name: /candle 2/i });
    fireEvent.click(thumbnail2);
    expect(handleSelectImage).toHaveBeenCalledWith('https://example.com/candle-2.jpg');

    const thumbnail3 = screen.getByRole('button', { name: /candle 3/i });
    fireEvent.mouseEnter(thumbnail3);
    expect(handleSelectImage).toHaveBeenCalledWith('https://example.com/candle-3.jpg');
  });

  it('handles zoom toggle correctly', () => {
    render(<ProductGallery product={mockProduct} />);

    expect(screen.queryByTitle('Lưu vào danh sách theo dõi')).not.toBeInTheDocument();
    expect(screen.queryByText('Bảo hiểm vận chuyển 100%')).not.toBeInTheDocument();

    const heroImg = screen.getAllByAltText('Candle 1')[0];
    fireEvent.click(heroImg.closest('div'));
    expect(screen.getByText('200%')).toBeInTheDocument();
    expect(screen.getByTitle('Đặt lại mức thu phóng')).toBeInTheDocument();
  });

  it('does not render "Còn hàng" badge when in stock and shows circular gray "Hết hàng" watermark when out of stock', () => {
    const { rerender } = render(<ProductGallery product={mockProduct} isOutOfStock={false} />);
    expect(screen.queryByText('Còn hàng')).not.toBeInTheDocument();
    expect(screen.queryByTestId('out-of-stock-watermark')).not.toBeInTheDocument();

    rerender(<ProductGallery product={mockProduct} isOutOfStock={true} />);
    const watermark = screen.getByTestId('out-of-stock-watermark');
    expect(watermark).toBeInTheDocument();
    expect(screen.getByText('Hết hàng')).toBeInTheDocument();
    expect(screen.queryByText('Còn hàng')).not.toBeInTheDocument();

    // Explicit isOutOfStock={false} from live inventory must not be overridden by stale product.stock === 0
    rerender(<ProductGallery product={{ ...mockProduct, stock: 0 }} isOutOfStock={false} />);
    expect(screen.queryByTestId('out-of-stock-watermark')).not.toBeInTheDocument();
  });
});
