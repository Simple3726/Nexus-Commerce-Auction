import { render, screen, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as auctionApi from '../../api/auction';
import * as clientApi from '../../api/client';
import * as ordersApi from '../../api/orders';
import { LiveAuctionRoomPage } from './LiveAuctionRoomPage';

vi.mock('../../components/layout/CatalogHeader', () => ({
  CatalogHeader: () => <header data-testid="catalog-header" />,
}));
vi.mock('../../components/layout/CatalogFooter', () => ({
  CatalogFooter: () => <footer data-testid="catalog-footer" />,
}));
vi.mock('../../components/auction/AuctionMediaViewer', () => ({
  AuctionMediaViewer: ({ bidderCount, viewerCount }) => (
    <div data-testid="media" data-bidder-count={bidderCount} data-viewer-count={viewerCount} />
  ),
}));
vi.mock('../../components/auction/AuctionSpecsAndProvenance', () => ({
  AuctionSpecsAndProvenance: () => <div data-testid="specs" />,
}));

const NOW = Date.UTC(2026, 10, 11, 9, 0, 0);

/** Khớp đúng nguyên giá trị tiền (loại khối "Ước tính giá trị" có thêm "0 đ – ..."). */
const price = (digits) => new RegExp(`^\\s*${digits.replace(/\./g, '\\.')}\\s*đ\\s*$`);

function detail(overrides = {}) {
  return {
    success: true,
    data: {
      id: 'auc-1',
      title: 'Aether Chrono-01',
      status: 'ACTIVE',
      currentHighestBid: 31250000,
      minimumBidIncrement: 500000,
      minimumNextBid: 31750000,
      extensionCount: 0,
      maxExtensions: 2,
      endsInSeconds: 45,
      endsAtMs: NOW + 45 * 1000,
      bids: [],
      inspectionCertificate: null,
      ...overrides,
    },
  };
}

describe('LiveAuctionRoomPage realtime updates', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.spyOn(clientApi, 'getAccessToken').mockReturnValue('mock-buyer-jwt');
  });

  it('polls the server and shows the new price, bids and anti-sniping extension', async () => {
    const detailSpy = vi
      .spyOn(auctionApi, 'getAuctionDetail')
      .mockResolvedValueOnce(detail())
      .mockResolvedValue(
        detail({
          currentHighestBid: 32250000,
          minimumNextBid: 32750000,
          extensionCount: 1,
          endsInSeconds: 160,
          endsAtMs: NOW + 3000 + 160 * 1000,
        })
      );
    vi.spyOn(auctionApi, 'getAuctionBids').mockResolvedValue([
      {
        id: 'b-9',
        bidderName: 'Ph***ng',
        amount: 32250000,
        timestamp: '16:00:01',
        isWinning: true,
        badge: 'Dẫn đầu',
      },
    ]);

    render(<LiveAuctionRoomPage auctionId="auc-1" />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText('Giá cao nhất hiện tại')).toBeInTheDocument();
    expect(screen.getByText(price('31.250.000'))).toBeInTheDocument();
    expect(screen.queryByText(/Cảnh báo gia hạn chống giật thầu/i)).not.toBeInTheDocument();
    expect(detailSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(detailSpy).toHaveBeenCalledTimes(2);
    // Giá mới hiện ở ô "Giá cao nhất hiện tại" và ở sổ cái lượt đặt giá
    expect(screen.getAllByText(price('32.250.000'))).toHaveLength(2);
    expect(screen.queryByText(price('31.250.000'))).not.toBeInTheDocument();
    expect(screen.getByText('Ph***ng')).toBeInTheDocument();
    expect(screen.getByText(/Cảnh báo gia hạn chống giật thầu/i)).toBeInTheDocument();
  });

  it('keeps showing the last known data and warns while the server is unreachable', async () => {
    vi.spyOn(auctionApi, 'getAuctionDetail')
      .mockResolvedValueOnce(detail())
      .mockRejectedValue(new Error('network down'));
    vi.spyOn(auctionApi, 'getAuctionBids').mockResolvedValue([]);

    render(<LiveAuctionRoomPage auctionId="auc-1" />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
      await vi.dynamicImportSettled();
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(screen.getByRole('status')).toHaveTextContent(/Mất kết nối/i);
    expect(screen.getByText(price('31.250.000'))).toBeInTheDocument();
  });

  it('renders the redesigned specs table, transparent bid history, and certificate card', async () => {
    vi.spyOn(auctionApi, 'getAuctionDetail').mockResolvedValue(detail());
    vi.spyOn(auctionApi, 'getAuctionBids').mockResolvedValue([]);

    render(<LiveAuctionRoomPage auctionId="auc-1" />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
      await vi.dynamicImportSettled();
    });

    expect(screen.getByText('Chưa có chứng chỉ kiểm định')).toBeInTheDocument();
    expect(screen.getByText('Thông số kỹ thuật chi tiết')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Lịch sử đặt giá' })).toBeInTheDocument();
    expect(screen.getByText(/Tiêu chuẩn ký quỹ bảo chứng & Đấu giá NEXUS/i)).toBeInTheDocument();
  });

  it('loads and displays settlement summary when auction is closed and supports bid history sorting', async () => {
    vi.useRealTimers();
    vi.spyOn(clientApi, 'getAccessToken').mockReturnValue('mock-buyer-jwt');
    vi.spyOn(auctionApi, 'getAuctionDetail').mockResolvedValue(
      detail({ status: 'SETTLED', currentHighestBid: 35000000 })
    );
    vi.spyOn(auctionApi, 'getAuctionBids').mockResolvedValue([
      {
        id: 'b-10',
        bidderName: 'Ng***an (Bạn)',
        amount: 35000000,
        timestamp: '16:10:00',
        isWinning: true,
      },
    ]);
    const settlementSpy = vi.spyOn(auctionApi, 'getAuctionSettlement').mockResolvedValue({
      success: true,
      data: {
        auctionId: 'auc-1',
        status: 'SETTLED',
        finalPrice: 35000000,
        maskedWinnerName: 'Ng***an',
        isWinner: true,
        bidCount: 5,
        paymentStatus: 'PENDING',
        settledAt: '2026-11-11T10:00:00Z',
        paymentDeadlineAt: '2026-11-12T10:00:00Z',
      },
    });

    const myBidsSpy = vi.spyOn(auctionApi, 'getMyBids').mockResolvedValue({
      items: [
        {
          id: 'my-b-1',
          auctionId: 'auc-1',
          productName: 'Aether Chrono-01',
          amount: 35000000,
          status: 'WON',
          placedAt: '2026-11-11T09:55:00Z',
        },
        {
          id: 'my-bid-other',
          auctionId: 'auc-other',
          productName: 'Sản phẩm khác không thuộc phiên này',
          amount: 12000000,
          status: 'OUTBID',
          placedAt: '2026-11-11T09:40:00Z',
        },
      ],
      page: 0,
      size: 100,
      totalElements: 2,
      totalPages: 1,
    });

    const navSpy = vi.fn();
    window.nexusNavigate = navSpy;
    const ensureSpy = vi.spyOn(ordersApi, 'ensureAuctionOrder').mockResolvedValue({
      id: 'ord-won-123',
      orderNumber: 'ORD-AUC-123',
      status: 'PENDING_PAYMENT',
    });

    render(<LiveAuctionRoomPage auctionId="auc-1" />);

    expect(
      await screen.findByText(/Chúc mừng! Bạn đã thắng phiên đấu giá/i)
    ).toBeInTheDocument();
    expect(settlementSpy).toHaveBeenCalledWith('auc-1');
    const payOrderBtn = screen.getByRole('button', { name: /Xem đơn hàng & Thanh toán/i });
    expect(payOrderBtn).toBeInTheDocument();

    const myBidsTabBtn = screen.getByRole('button', { name: 'Lịch sử đặt giá' });
    await act(async () => {
      myBidsTabBtn.click();
    });

    expect(myBidsSpy).toHaveBeenCalledWith({ page: 0, size: 100 });
    expect(await screen.findByText('Đã thắng')).toBeInTheDocument();
    expect(screen.queryByText('Sản phẩm khác không thuộc phiên này')).not.toBeInTheDocument();

    await act(async () => {
      payOrderBtn.click();
    });

    expect(ensureSpy).toHaveBeenCalledTimes(1);
    expect(navSpy).toHaveBeenCalledWith('/orders/ord-won-123');
    delete window.nexusNavigate;
  });

  it('computes real unique bidderCount and viewerCount instead of falling back to bidCount', async () => {
    vi.useRealTimers();
    vi.spyOn(clientApi, 'getAccessToken').mockReturnValue('mock-buyer-jwt');
    vi.spyOn(auctionApi, 'getAuctionDetail').mockResolvedValue(
      detail({
        status: 'ACTIVE',
        currentHighestBid: 3600000,
        bidCount: 4,
        uniqueBidderCount: 2,
        viewCount: 5,
      })
    );
    vi.spyOn(auctionApi, 'getAuctionBids').mockResolvedValue([
      { id: 'b-4', bidderName: 'L***3 #0003 (Bạn)', baseBidderName: 'L***3 #0003', amount: 3600000, isWinning: true },
      { id: 'b-3', bidderName: 'T***9 #0009', baseBidderName: 'T***9 #0009', amount: 3500000, isWinning: false },
      { id: 'b-2', bidderName: 'L***3 #0003', baseBidderName: 'L***3 #0003', amount: 3400000, isWinning: false },
      { id: 'b-1', bidderName: 'L***3 #0003 (Bạn)', baseBidderName: 'L***3 #0003', amount: 3300000, isWinning: false },
    ]);

    render(<LiveAuctionRoomPage auctionId="auc-1" />);

    const media = await screen.findByTestId('media');
    expect(media).toHaveAttribute('data-bidder-count', '2');
    expect(media).toHaveAttribute('data-viewer-count', '5');
  });

  it('applies Nimbus Sans + WCAG skip link and supports sorting room bid history via Select dropdown', async () => {
    vi.useRealTimers();
    vi.spyOn(auctionApi, 'getAuctionDetail').mockResolvedValue(detail());
    const bidsSpy = vi.spyOn(auctionApi, 'getAuctionBids').mockResolvedValue([
      { id: 'b-1', bidderName: 'An***01', amount: 31250000, timestamp: '10:00:00', isWinning: true },
    ]);

    const { container } = render(<LiveAuctionRoomPage auctionId="auc-1" />);

    expect(await screen.findByTestId('media')).toBeInTheDocument();
    expect(container.firstChild).toHaveClass('font-nimbus');
    expect(screen.getByRole('link', { name: /Chuyển đến nội dung chính/i })).toHaveAttribute(
      'href',
      '#main-content'
    );

    const sortTrigger = screen.getByRole('button', { name: /Mới nhất trước/i });
    expect(sortTrigger).toHaveAttribute('aria-haspopup', 'listbox');
    await act(async () => {
      sortTrigger.click();
    });

    const listbox = await screen.findByRole('listbox', { name: 'Sắp xếp lịch sử đặt giá' });
    const highestOption = within(listbox).getByRole('option', { name: 'Giá cao nhất trước' });
    await act(async () => {
      highestOption.click();
    });

    expect(bidsSpy).toHaveBeenCalledWith('auc-1', { sort: 'AMOUNT_DESC', size: 4 });
  });

  it('surfaces real-time outbid alert when buyer loses the lead on a live snapshot update', async () => {
    vi.spyOn(auctionApi, 'getAuctionDetail')
      .mockResolvedValueOnce(
        detail({
          isLeading: true,
          currentHighestBid: 31250000,
          minimumNextBid: 31750000,
        })
      )
      .mockResolvedValue(
        detail({
          isLeading: false,
          currentHighestBid: 32500000,
          minimumNextBid: 33000000,
        })
      );
    vi.spyOn(auctionApi, 'getAuctionBids').mockResolvedValue([
      {
        id: 'b-outbid',
        bidderName: 'Tr***99',
        amount: 32500000,
        isMine: false,
        isWinning: true,
      },
    ]);

    render(<LiveAuctionRoomPage auctionId="auc-1" />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.queryByText(/Có người vừa đặt giá cao hơn bạn/i)).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(screen.getByText(/Có người vừa đặt giá cao hơn bạn/i)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      /Mức đặt tối thiểu tiếp theo là 33\.000\.000\s*đ/i
    );
    expect(
      screen.getByRole('button', { name: /Đặt giá thầu • 33\.000\.000\s*đ/i })
    ).toBeInTheDocument();
  });

  it('does not call getAuctionSettlement when auction status is CANCELLED (SUB-BUG-02)', async () => {
    vi.useRealTimers();
    vi.spyOn(auctionApi, 'getAuctionDetail').mockResolvedValue(
      detail({ status: 'CANCELLED', endsInSeconds: 3600, endsAtMs: NOW + 3600 * 1000 })
    );
    vi.spyOn(auctionApi, 'getAuctionBids').mockResolvedValue([]);
    const settlementSpy = vi.spyOn(auctionApi, 'getAuctionSettlement').mockResolvedValue({
      success: false,
      data: null,
    });

    render(<LiveAuctionRoomPage auctionId="auc-cancelled" />);

    expect(await screen.findByTestId('media')).toBeInTheDocument();
    expect(settlementSpy).not.toHaveBeenCalled();
  });

  it('loads by SEO slug and uses resolved UUID for bids polling', async () => {
    const resolvedUuid = 'a2120000-0000-4000-8000-000000000005';
    const slug = 'dong-ho-christopher-ward-c60';
    const detailSpy = vi.spyOn(auctionApi, 'getAuctionDetail').mockResolvedValue(
      detail({
        id: resolvedUuid,
        slug,
        title: 'Đồng hồ Christopher Ward C60',
      })
    );
    const bidsSpy = vi.spyOn(auctionApi, 'getAuctionBids').mockResolvedValue([]);

    render(<LiveAuctionRoomPage auctionId={slug} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(detailSpy).toHaveBeenCalledWith(slug);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(detailSpy).toHaveBeenCalledWith(slug);
    expect(bidsSpy).toHaveBeenCalledWith(
      resolvedUuid,
      expect.objectContaining({ noCache: true })
    );
  });

  it('displays authoritative capped Buy Now amount (2,970,000) and settles room when 4,150,000 triggers Buy Now', async () => {
    vi.spyOn(clientApi, 'getAccessToken').mockReturnValue('synthetic-token');

    vi.spyOn(auctionApi, 'getAuctionDetail').mockResolvedValue(
      detail({
        id: 'auc-buynow',
        status: 'ACTIVE',
        startingPrice: 1650000,
        currentHighestBid: 2650000,
        minimumBidIncrement: 500000,
        minimumNextBid: 3150000,
        buyNowPrice: 2970000,
        reservePrice: null,
        depositRequired: false,
        endsInSeconds: 3600,
        endsAtMs: NOW + 3600 * 1000,
      })
    );
    vi.spyOn(auctionApi, 'getAuctionBids').mockResolvedValue([]);
    vi.spyOn(auctionApi, 'placeBid').mockResolvedValue({
      success: true,
      data: {
        bidId: 'bid-buynow-1',
        auctionId: 'auc-buynow',
        amount: 2970000,
        currentPrice: 2970000,
        status: 'SETTLED',
      },
    });

    render(<LiveAuctionRoomPage auctionId="auc-buynow" />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    const buyNowBtn = screen.getByRole('button', { name: /Mua ngay • 2\.970\.000/i });
    await act(async () => {
      buyNowBtn.click();
    });
    const confirmBtn = screen.getByRole('button', { name: /Xác nhận mua ngay/i });
    await act(async () => {
      confirmBtn.click();
    });

    const feedback = screen.getByRole('status');
    expect(feedback).toHaveTextContent(/Mua ngay thành công ở mức 2\.970\.000/i);
    expect(feedback).not.toHaveTextContent(/4\.150\.000/i);
  });
});

