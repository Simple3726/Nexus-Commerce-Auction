import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi } from 'vitest';
import LiveBiddingCockpit from './LiveBiddingCockpit';
import { mockAuctionDetail } from '../../data/mockAuctionDetail';

describe('LiveBiddingCockpit component', () => {
  it('renders current highest bid and reserve met badge', () => {
    render(<LiveBiddingCockpit auction={mockAuctionDetail} />);

    expect(screen.getByText('Current Highest Bid')).toBeInTheDocument();
    expect(screen.getByText('Reserve Met')).toBeInTheDocument();
    expect(screen.getByText(/Next Minimum Bid/i)).toBeInTheDocument();
  });

  it('renders anti-sniping warning and timer elements', () => {
    render(<LiveBiddingCockpit auction={mockAuctionDetail} />);

    expect(screen.getAllByText(/Anti-sniping/i).length).toBeGreaterThan(0);
    expect(screen.getByText('Time Remaining')).toBeInTheDocument();
    expect(screen.getByText('Hours')).toBeInTheDocument();
    expect(screen.getByText('Minutes')).toBeInTheDocument();
    expect(screen.getByText('Seconds')).toBeInTheDocument();
  });

  it('triggers onPlaceBid callback when user places a bid', async () => {
    const handlePlaceBid = vi.fn();
    const user = userEvent.setup();

    render(
      <LiveBiddingCockpit
        auction={mockAuctionDetail}
        onPlaceBid={handlePlaceBid}
      />
    );

    const placeBidButton = screen.getByRole('button', { name: /Place Bid/i });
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
          ...mockAuctionDetail,
          endsInSeconds: 45, // critical period
        }}
        onPlaceBid={handlePlaceBid}
      />
    );

    expect(screen.getByText(/60 giây quyết định/i)).toBeInTheDocument();

    const placeBidButton = screen.getByRole('button', { name: /Place Bid/i });
    await user.click(placeBidButton);

    expect(screen.getByText(/Cảnh báo gia hạn Anti-sniping/i)).toBeInTheDocument();
  });
});
