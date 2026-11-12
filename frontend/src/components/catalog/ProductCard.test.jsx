import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProductCard } from './ProductCard';

describe('ProductCard - Layout & Action Controls', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  it('renders Buy Now product with price stacked below label, displays VND clearly, and omits Add to Cart button', () => {
    const singleProduct = {
      id: 'prod-single',
      name: 'Nến Thơm Organic Tinh Dầu',
      display_price: 250000,
      currency: 'VND',
      is_auction_enabled: false,
      variant_count: 1,
    };

    render(<ProductCard product={singleProduct} />);

    // Label and price are rendered
    expect(screen.getByText(/GIÁ MUA NGAY|BUY NOW PRICE/i)).toBeInTheDocument();
    expect(screen.getByText(/250,000 VNĐ|250,000 VND/i)).toBeInTheDocument();

    // Add to Cart button is omitted
    expect(screen.queryByRole('button', { name: /Add to Cart|Thêm vào giỏ/i })).not.toBeInTheDocument();
  });

  it('renders high-value product price with VND unclipped and navigates to detail on click', () => {
    const highValueProduct = {
      id: 'prod-keyboard',
      name: 'Bàn phím cơ Custom Keychron Q1 Pro Wireless',
      display_price: 4500000,
      currency: 'VND',
      is_auction_enabled: false,
      variant_count: 2,
    };

    render(<ProductCard product={highValueProduct} />);

    expect(screen.getByText(/GIÁ MUA NGAY|BUY NOW PRICE/i)).toBeInTheDocument();
    expect(screen.getByText(/4,500,000 VNĐ|4,500,000 VND/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add to Cart|Thêm vào giỏ/i })).not.toBeInTheDocument();

    // Clicking title navigates to clean pure SEO-friendly product detail URL
    const titleLink = screen.getByRole('heading', { name: /Bàn phím cơ Custom Keychron Q1 Pro Wireless/i });
    fireEvent.click(titleLink);
    expect(window.location.pathname).toBe(
      '/products/ban-phim-co-custom-keychron-q1-pro-wireless'
    );
  });

  it('renders Live Auction product with CURRENT BID and Place Bid button', () => {
    const auctionProduct = {
      id: 'prod-auction',
      name: 'Iphone 15 Pro Max Titanium',
      display_price: 349,
      currency: 'VND',
      is_auction_enabled: true,
    };

    render(<ProductCard product={auctionProduct} />);

    expect(screen.getByText(/GIÁ HIỆN TẠI|CURRENT BID/i)).toBeInTheDocument();
    expect(screen.getByText(/349 VNĐ|349 VND/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đặt giá ngay|Place Bid/i })).toBeInTheDocument();

    // Clicking Place Bid navigates to auction room
    const bidBtn = screen.getByRole('button', { name: /Đặt giá ngay|Place Bid/i });
    fireEvent.click(bidBtn);
    expect(window.location.pathname).toBe('/auctions/prod-auction');
  });

  it('renders circular "Bán hết" watermark overlay when product stock is 0', () => {
    const outOfStockProduct = {
      id: 'prod-oos',
      name: 'MonsGeek MG75 Dual Mode',
      display_price: 558800,
      stock: 0,
    };

    render(<ProductCard product={outOfStockProduct} />);

    expect(screen.getByText('Bán hết')).toBeInTheDocument();
  });

  it('renders circular "Bán hết" watermark overlay when all variants have 0 stock', () => {
    const oosVariantProduct = {
      id: 'prod-oos-vars',
      name: 'Kit GMK67 V2',
      display_price: 1042800,
      variants: [
        { id: 'v1', stock: 0 },
        { id: 'v2', stock: 0 },
      ],
    };

    render(<ProductCard product={oosVariantProduct} />);

    expect(screen.getByText('Bán hết')).toBeInTheDocument();
  });

  it('does NOT render "Bán hết" watermark when product has positive stock', () => {
    const inStockProduct = {
      id: 'prod-in-stock',
      name: 'Kit MonsGeek M1W',
      display_price: 1785000,
      stock: 10,
    };

    render(<ProductCard product={inStockProduct} />);

    expect(screen.queryByText('Bán hết')).not.toBeInTheDocument();
  });
});

