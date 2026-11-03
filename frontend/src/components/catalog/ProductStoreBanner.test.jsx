import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProductStoreBanner, resolveSellerInfo } from './ProductStoreBanner';

describe('ProductStoreBanner Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('resolves explicit seller name from product', () => {
    const product = {
      id: 'prod-001',
      name: 'Nến Thơm Organic Tinh Dầu Bưởi',
      seller: {
        name: "Kiehl's",
        avatar: 'https://example.com/kiehls.png',
      },
    };

    const resolved = resolveSellerInfo(product);
    expect(resolved.name).toBe("Kiehl's");
    expect(resolved.avatar).toBe('https://example.com/kiehls.png');
  });

  it('resolves seller name from seller_info', () => {
    const product = {
      id: 'prod-002',
      name: 'Tinh Dầu Thiên Nhiên',
      seller_info: {
        store_name: 'Aroma Natural Official',
      },
    };

    const resolved = resolveSellerInfo(product);
    expect(resolved.name).toBe('Aroma Natural Official');
  });

  it('resolves seller name from matched mock user by seller_id', () => {
    const product = {
      id: 'prod-003',
      name: 'Vintage Watch',
      seller_id: '7a8de2ff-f282-41c0-8396-f44c70b8c68f', // Seller Auto in MOCK_ADMIN_USERS
    };

    const resolved = resolveSellerInfo(product);
    expect(resolved.name).toBe('Seller Auto');
  });

  it('renders store banner with seller name, LazMall badge, verified badge, and metrics', () => {
    const product = {
      id: 'prod-candle',
      name: 'Nến Thơm Organic Tinh Dầu Bưởi',
      seller_name: "Kiehl's",
    };

    render(<ProductStoreBanner product={product} />);

    // Seller Name
    expect(screen.getByText("Kiehl's")).toBeInTheDocument();

    // LazMall Badge
    expect(screen.getByText('LazMall')).toBeInTheDocument();

    // Gian hàng chính hãng
    expect(screen.getByText('Gian hàng chính hãng')).toBeInTheDocument();

    // Action Buttons
    expect(screen.getByRole('button', { name: /Chat với Kiehl's/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đến gian hàng Kiehl's/i })).toBeInTheDocument();

    // Metrics
    expect(screen.getByText(/Đánh giá tích cực/i)).toBeInTheDocument();
    expect(screen.getByText(/Giao hàng nhanh/i)).toBeInTheDocument();
  });

  it('shows tooltip on hover over metric pills', () => {
    const product = {
      id: 'prod-001',
      name: 'Test Product',
      seller_name: 'Test Store',
    };

    render(<ProductStoreBanner product={product} />);

    const fastDeliveryPill = screen.getByText('Giao hàng nhanh').closest('div');
    fireEvent.mouseEnter(fastDeliveryPill);

    const tooltip = screen.getByRole('tooltip');
    expect(tooltip).toBeInTheDocument();
    expect(tooltip).toHaveTextContent(/Giao trong 48h/i);

    fireEvent.mouseLeave(fastDeliveryPill);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('triggers chat toast feedback when clicking Chat button', () => {
    const product = {
      id: 'prod-001',
      seller_name: "Kiehl's",
    };

    render(<ProductStoreBanner product={product} />);

    const chatBtn = screen.getByRole('button', { name: /Chat với Kiehl's/i });
    fireEvent.click(chatBtn);

    expect(screen.getByText(/Đang kết nối hội thoại với Kiehl's/i)).toBeInTheDocument();
  });

  it('triggers navigation when clicking Đến Gian Hàng button', () => {
    const pushStateSpy = vi.spyOn(window.history, 'pushState');
    const product = {
      id: 'prod-001',
      seller_id: 'usr-1234',
      seller_name: 'Organic Studio',
    };

    render(<ProductStoreBanner product={product} />);

    const storeBtn = screen.getByRole('button', { name: /Đến gian hàng Organic Studio/i });
    fireEvent.click(storeBtn);

    expect(pushStateSpy).toHaveBeenCalledWith(
      {},
      '',
      expect.stringContaining('/products?sellerId=usr-1234')
    );
  });
});
