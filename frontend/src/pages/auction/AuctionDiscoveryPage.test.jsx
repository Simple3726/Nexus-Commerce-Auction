import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import * as auctionApi from '../../api/auction';
import * as clientApi from '../../api/client';
import { AuctionDiscoveryPage } from './AuctionDiscoveryPage';

vi.mock('../../components/layout/CatalogHeader', () => ({
  CatalogHeader: () => <header data-testid="catalog-header">Đầu trang</header>,
}));

vi.mock('../../components/layout/CatalogFooter', () => ({
  CatalogFooter: () => <footer data-testid="catalog-footer">Chân trang</footer>,
}));

const testAuctionDiscoveryItems = [
  {
    id: 'lot-4092',
    lotCode: 'LÔ #4092',
    title: 'Aether Chrono-01 Flying Tourbillon',
    category: 'Đồng hồ cao cấp',
    sellerName: 'Chronos Atelier',
    status: 'LIVE',
    currentBid: 31250000,
    startingPrice: 25000000,
    bidCount: 14,
    endsInSeconds: 1800,
    isReserveMet: true,
    image: 'https://example.com/aether.jpg',
  },
  {
    id: 'lot-4095',
    lotCode: 'LÔ #4095',
    title: 'Hermès Birkin 25 Togo Etoupe',
    category: 'Thời trang xa xỉ',
    sellerName: 'Maison Parisienne',
    status: 'LIVE',
    currentBid: 125000000,
    startingPrice: 100000000,
    bidCount: 22,
    endsInSeconds: 3600,
    isReserveMet: true,
    image: 'https://example.com/birkin.jpg',
  },
  {
    id: 'lot-5010',
    lotCode: 'LÔ #5010',
    title: 'Audemars Piguet Royal Oak Jumbo',
    category: 'Đồng hồ cao cấp',
    sellerName: 'Geneva Vault',
    status: 'UPCOMING',
    startingPrice: 95000000,
    bidCount: 0,
    startsInSeconds: 86400,
    image: 'https://example.com/ap.jpg',
  },
  {
    id: 'lot-3990',
    lotCode: 'LÔ #3990',
    title: 'KAWS OriginalFake Companion',
    category: 'Nghệ thuật đương đại',
    sellerName: 'Tokyo Art House',
    status: 'ENDED',
    currentBid: 42000000,
    startingPrice: 20000000,
    bidCount: 18,
    winningBidder: 'Nguyễn Minh Quân',
    image: 'https://example.com/kaws.jpg',
  },
];

describe('AuctionDiscoveryPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(auctionApi, 'getAuctionDiscoveryList').mockResolvedValue(testAuctionDiscoveryItems);
  });

  it('renders hero title, navigation breadcrumbs and catalog layout', async () => {
    render(<AuctionDiscoveryPage />);

    expect(screen.getByTestId('catalog-header')).toBeInTheDocument();
    expect(await screen.findByTestId('catalog-footer')).toBeInTheDocument();
    expect(screen.getByText('Khám Phá Các Phiên Đấu Giá Trực Tuyến')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/Aether Chrono-01/i)).toBeInTheDocument();
    });
  });

  it('renders 3 Vietnamese status tabs', async () => {
    render(<AuctionDiscoveryPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Đang diễn ra/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Sắp mở/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Đã kết thúc/i })).toBeInTheDocument();
    });
  });

  it('filters auctions when switching to Upcoming and Ended tabs', async () => {
    render(<AuctionDiscoveryPage />);

    await waitFor(() => {
      expect(screen.getByText(/Aether Chrono-01/i)).toBeInTheDocument();
    });

    const upcomingTab = screen.getByRole('button', { name: /Sắp mở/i });
    fireEvent.click(upcomingTab);

    await waitFor(() => {
      expect(screen.getByText(/Audemars Piguet Royal Oak/i)).toBeInTheDocument();
      expect(screen.queryByText(/Aether Chrono-01/i)).not.toBeInTheDocument();
    });

    const endedTab = screen.getByRole('button', { name: /Đã kết thúc/i });
    fireEvent.click(endedTab);

    await waitFor(() => {
      expect(screen.getByText(/KAWS OriginalFake/i)).toBeInTheDocument();
      expect(screen.queryByText(/Audemars Piguet Royal Oak/i)).not.toBeInTheDocument();
    });
  });

  it('filters auctions using search input', async () => {
    render(<AuctionDiscoveryPage />);

    await waitFor(() => {
      expect(screen.getByText(/Aether Chrono-01/i)).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/Tìm theo tên phiên đấu giá/i);
    fireEvent.change(searchInput, { target: { value: 'Birkin' } });

    await waitFor(() => {
      expect(screen.getByText(/Hermès Birkin/i)).toBeInTheDocument();
      expect(screen.queryByText(/Aether Chrono-01/i)).not.toBeInTheDocument();
    });
  });

  it('filters auctions using price range dropdown', async () => {
    render(<AuctionDiscoveryPage />);

    await waitFor(() => {
      expect(screen.getByText(/Hermès Birkin/i)).toBeInTheDocument();
    });

    const priceSelect = screen.getByRole('combobox', { name: 'Lọc theo mức giá' });
    fireEvent.change(priceSelect, { target: { value: 'UNDER_50M' } });

    await waitFor(() => {
      expect(screen.queryByText(/Hermès Birkin/i)).not.toBeInTheDocument();
      expect(screen.getByText(/Aether Chrono-01/i)).toBeInTheDocument();
    });
  });

  it('navigates to individual auction room when clicking CTA button', async () => {
    window.nexusNavigate = vi.fn();
    render(<AuctionDiscoveryPage />);

    await waitFor(() => {
      expect(screen.getByText(/Aether Chrono-01/i)).toBeInTheDocument();
    });

    const joinButtons = screen.getAllByRole('button', { name: /Vào phòng đấu giá/i });
    fireEvent.click(joinButtons[0]);

    expect(window.nexusNavigate).toHaveBeenCalledWith(
      expect.stringContaining('/auctions/')
    );
  });

  it('loads and renders personal bid history when switching to Lịch sử đặt giá cá nhân tab', async () => {
    vi.spyOn(clientApi, 'getAccessToken').mockReturnValue('mock-buyer-token');
    vi.spyOn(auctionApi, 'getMyBids').mockResolvedValue({
      items: [
        {
          id: 'bid-1',
          auctionId: 'lot-4092',
          productName: 'Aether Chrono-01 Flying Tourbillon',
          amount: 31250000,
          currentPrice: 31250000,
          status: 'LEADING',
          auctionStatus: 'LIVE',
          createdAt: '2026-11-14T10:00:00Z',
        },
      ],
      totalPages: 1,
    });

    render(<AuctionDiscoveryPage />);

    const myBidsTab = await screen.findByRole('button', {
      name: /Lịch sử đặt giá cá nhân/i,
    });
    fireEvent.click(myBidsTab);

    await waitFor(() => {
      expect(auctionApi.getMyBids).toHaveBeenCalledWith({
        status: undefined,
        page: 0,
        size: 10,
      });
    });

    expect(
      await screen.findByText(/Aether Chrono-01 Flying Tourbillon/i)
    ).toBeInTheDocument();
  });

  it('paginates discovery auctions dynamically and applies Nimbus Sans + WCAG landmarks', async () => {
    const manyLiveAuctions = Array.from({ length: 11 }, (_, idx) => ({
      id: `lot-pag-${idx + 1}`,
      title: `Phiên Đấu Giá Số ${idx + 1}`,
      category: 'Đồng hồ cao cấp',
      status: 'LIVE',
      currentBid: 10000000 + idx * 1000000,
      bidCount: idx + 1,
      endsInSeconds: 3600 + idx * 60,
      image: `https://example.com/item-${idx + 1}.jpg`,
    }));
    vi.spyOn(auctionApi, 'getAuctionDiscoveryList').mockResolvedValue(manyLiveAuctions);

    const { container } = render(<AuctionDiscoveryPage />);

    expect(await screen.findByText('Phiên Đấu Giá Số 1')).toBeInTheDocument();
    expect(screen.queryByText('Phiên Đấu Giá Số 10')).not.toBeInTheDocument();

    // Nimbus Sans & skip-to-content WCAG link
    expect(container.firstChild).toHaveClass('font-nimbus');
    expect(screen.getByRole('link', { name: /Chuyển đến nội dung chính/i })).toHaveAttribute(
      'href',
      '#main-content'
    );

    // Dynamic pagination navigation to page 2
    const page2Btn = screen.getByRole('button', { name: 'Trang 2' });
    fireEvent.click(page2Btn);

    await waitFor(() => {
      expect(screen.getByText('Phiên Đấu Giá Số 10')).toBeInTheDocument();
      expect(screen.queryByText('Phiên Đấu Giá Số 1')).not.toBeInTheDocument();
    });
  });

  it('offers quick tab jumps when LIVE tab has 0 auctions while UPCOMING has items', async () => {
    vi.spyOn(auctionApi, 'getAuctionDiscoveryList').mockResolvedValue([
      {
        id: 'lot-upcoming-1',
        title: 'Leica M6 Titanium Upcoming',
        category: 'Máy ảnh',
        status: 'UPCOMING',
        startingPrice: 45000000,
        startsInSeconds: 7200,
      },
    ]);

    render(<AuctionDiscoveryPage />);

    const jumpBtn = await screen.findByRole('button', { name: /Xem 1 phiên sắp mở/i });
    fireEvent.click(jumpBtn);

    expect(await screen.findByText('Leica M6 Titanium Upcoming')).toBeInTheDocument();
  });
});
