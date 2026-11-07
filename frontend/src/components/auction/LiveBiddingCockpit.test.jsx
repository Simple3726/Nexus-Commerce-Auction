import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import LiveBiddingCockpit from './LiveBiddingCockpit';

const testAuction = {
  id: 'lot-4092',
  lotCode: 'LÔ #4092',
  title: 'Aether Chrono-01 Flying Tourbillon',
  currentHighestBid: 31250000,
  minimumBidIncrement: 500000,
  endsInSeconds: 342,
  antiSnipingThresholdSeconds: 60,
  antiSnipingExtensionSeconds: 120,
  bids: [
    {
      id: 'bid-1',
      bidderName: 'Trần Hoàng Nam',
      bidderLocation: 'Hà Nội',
      amount: 31250000,
      timestamp: '2 phút trước',
      isWinning: true,
      badge: 'Dẫn đầu',
    },
    {
      id: 'bid-2',
      bidderName: 'Lê Minh Tuấn',
      bidderLocation: 'TP. Hồ Chí Minh',
      amount: 30750000,
      timestamp: '5 phút trước',
      isWinning: false,
      badge: 'Bị vượt giá',
    },
  ],
};

describe('LiveBiddingCockpit component', () => {
  it('renders current highest bid and reserve met badge in Vietnamese', () => {
    render(<LiveBiddingCockpit auction={testAuction} />);

    expect(screen.getByText('Giá cao nhất hiện tại')).toBeInTheDocument();
    expect(screen.getByText('Đã đạt giá sàn')).toBeInTheDocument();
    expect(screen.getByText(/Giá đặt tối thiểu tiếp theo/i)).toBeInTheDocument();
  });

  it('renders anti-sniping policy and timer elements in Vietnamese', () => {
    render(<LiveBiddingCockpit auction={testAuction} />);

    expect(screen.getAllByText(/chống giật thầu/i).length).toBeGreaterThan(0);
    expect(screen.getByText('Thời gian còn lại')).toBeInTheDocument();
    expect(screen.getByText('Giờ')).toBeInTheDocument();
    expect(screen.getByText('Phút')).toBeInTheDocument();
    expect(screen.getByText('Giây')).toBeInTheDocument();
  });

  it('triggers onPlaceBid callback when user places a bid', async () => {
    const handlePlaceBid = vi.fn();
    const user = userEvent.setup();

    render(
      <LiveBiddingCockpit
        auction={testAuction}
        onPlaceBid={handlePlaceBid}
      />
    );

    const placeBidButton = screen.getByRole('button', { name: /Đặt giá thầu/i });
    await user.click(placeBidButton);

    expect(handlePlaceBid).toHaveBeenCalledTimes(1);
    expect(handlePlaceBid).toHaveBeenCalledWith(expect.any(Number));
  });

  it('triggers anti-sniping extension banner when bid placed under 60 seconds', async () => {
    const handlePlaceBid = vi.fn();
    const user = userEvent.setup();

    render(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          endsInSeconds: 45,
        }}
        onPlaceBid={handlePlaceBid}
      />
    );

    expect(screen.getByText(/60 giây quyết định/i)).toBeInTheDocument();

    const placeBidButton = screen.getByRole('button', { name: /Đặt giá thầu/i });
    await user.click(placeBidButton);

    expect(screen.getByText(/Cảnh báo gia hạn chống giật thầu/i)).toBeInTheDocument();
  });
});
