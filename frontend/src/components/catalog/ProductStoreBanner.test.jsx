import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ProductStoreBanner } from './ProductStoreBanner';
import { resolveSellerInfo } from '../../utils/seller';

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
    window.localStorage.setItem(
      'nexus_admin_users',
      JSON.stringify([{ id: '7a8de2ff-f282-41c0-8396-f44c70b8c68f', name: 'Seller Auto' }])
    );
    const product = {
      id: 'prod-003',
      name: 'Vintage Watch',
      seller_id: '7a8de2ff-f282-41c0-8396-f44c70b8c68f',
    };

    const resolved = resolveSellerInfo(product);
    expect(resolved.name).toBe('Seller Auto');
  });

  it('renders store banner with seller name, light blue action buttons, and 2x2 metrics grid without LazMall, verified Gian hàng chính hãng, Người theo dõi and thời gian hoạt động', () => {
    const product = {
      id: 'prod-candle',
      name: 'Nến Thơm Organic Tinh Dầu Bưởi',
      seller_name: "Kiehl's",
    };

    render(<ProductStoreBanner product={product} />);

    // Seller Name
    expect(screen.getByText("Kiehl's")).toBeInTheDocument();

    // Ensure LazMall and Gian hàng chính hãng are removed
    expect(screen.queryByText('LazMall')).not.toBeInTheDocument();
    expect(screen.queryByText(/Gian hàng chính hãng/i)).not.toBeInTheDocument();

    // Ensure "Người theo dõi" and "thời gian hoạt động" (onlineStatus / Tham Gia) are removed
    expect(screen.queryByText(/Người Theo Dõi/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Online 6 Giờ Trước/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Tham Gia/i)).not.toBeInTheDocument();

    // Action Buttons in Light Blue
    const chatBtn = screen.getByRole('button', { name: /Chat with Kiehl's/i });
    const storeBtn = screen.getByRole('button', { name: /Visit Kiehl's store/i });
    expect(chatBtn).toBeInTheDocument();
    expect(storeBtn).toBeInTheDocument();

    // Check light blue styling
    expect(chatBtn.className).toContain('border-[#38bdf8]');
    expect(chatBtn.className).toContain('text-[#0284c7]');
    expect(storeBtn.className).toContain('border-[#38bdf8]');
    expect(storeBtn.className).toContain('text-[#0284c7]');

    // Highly legible 2x2 metrics grid
    expect(screen.getByText('Ratings')).toBeInTheDocument();
    expect(screen.getByText('Products')).toBeInTheDocument();
    expect(screen.getByText('Response Rate')).toBeInTheDocument();
    expect(screen.getByText('Response Time')).toBeInTheDocument();
  });

  it('triggers chat toast feedback when clicking Chat button', () => {
    const product = {
      id: 'prod-001',
      seller_name: "Kiehl's",
    };

    render(<ProductStoreBanner product={product} />);

    const chatBtn = screen.getByRole('button', { name: /Chat with Kiehl's/i });
    fireEvent.click(chatBtn);

    expect(screen.getByText(/Connecting to chat with Kiehl's/i)).toBeInTheDocument();
  });

  it('triggers navigation when clicking Đến Gian Hàng button', () => {
    const pushStateSpy = vi.spyOn(window.history, 'pushState');
    const product = {
      id: 'prod-001',
      seller_id: 'usr-1234',
      seller_name: 'Organic Studio',
    };

    render(<ProductStoreBanner product={product} />);

    const storeBtn = screen.getByRole('button', { name: /Visit Organic Studio's store/i });
    fireEvent.click(storeBtn);

    expect(pushStateSpy).toHaveBeenCalledWith(
      {},
      '',
      expect.stringContaining('/products?sellerId=usr-1234')
    );
  });
});
