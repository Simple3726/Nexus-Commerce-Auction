import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AuctionDiscoveryPage } from './AuctionDiscoveryPage';

vi.mock('../../components/layout/CatalogHeader', () => ({
  CatalogHeader: () => <header data-testid="catalog-header">Catalog Header</header>,
}));

vi.mock('../../components/layout/CatalogFooter', () => ({
  CatalogFooter: () => <footer data-testid="catalog-footer">Catalog Footer</footer>,
}));

describe('AuctionDiscoveryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders hero title, navigation breadcrumbs and catalog layout', async () => {
    render(<AuctionDiscoveryPage />);

    expect(screen.getByTestId('catalog-header')).toBeInTheDocument();
    expect(screen.getByTestId('catalog-footer')).toBeInTheDocument();
    expect(screen.getByText('Khám Phá Các Phiên Đấu Giá Trực Tuyến')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/Aether Chrono-01/i)).toBeInTheDocument();
    });
  });

  it('renders 3 status tabs (Live Now, Upcoming, Ended)', async () => {
    render(<AuctionDiscoveryPage />);

    await waitFor(() => {
      expect(screen.getByText(/Đang diễn ra \(Live Now\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Sắp mở \(Upcoming\)/i)).toBeInTheDocument();
      expect(screen.getByText(/Đã kết thúc \(Ended\)/i)).toBeInTheDocument();
    });
  });

  it('filters auctions when switching to Upcoming and Ended tabs', async () => {
    render(<AuctionDiscoveryPage />);

    // Wait for live lots to appear
    await waitFor(() => {
      expect(screen.getByText(/Aether Chrono-01/i)).toBeInTheDocument();
    });

    // Click on "Sắp mở (Upcoming)" tab
    const upcomingTab = screen.getByRole('button', { name: /Sắp mở/i });
    fireEvent.click(upcomingTab);

    // Should display upcoming lot and hide live lot
    await waitFor(() => {
      expect(screen.getByText(/Audemars Piguet Royal Oak/i)).toBeInTheDocument();
      expect(screen.queryByText(/Aether Chrono-01/i)).not.toBeInTheDocument();
    });

    // Click on "Đã kết thúc (Ended)" tab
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

    const selects = screen.getAllByRole('combobox');
    const priceSelect = selects[1]; // second dropdown is price range

    fireEvent.change(priceSelect, { target: { value: 'UNDER_50M' } });

    await waitFor(() => {
      // Birkin is 125M so it should be filtered out
      expect(screen.queryByText(/Hermès Birkin/i)).not.toBeInTheDocument();
      // Aether Chrono is 31.25M so it should still be in Under 50M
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
});
