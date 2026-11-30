import { render, screen, within } from '@testing-library/react';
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

  it('shows the anti-sniping extension banner only when the server reports a new extension', () => {
    const { rerender } = render(
      <LiveBiddingCockpit
        auction={{ ...testAuction, endsInSeconds: 25, extensionCount: 0, maxExtensions: 2 }}
      />
    );

    expect(screen.getByText(/30 giây quyết định/i)).toBeInTheDocument();
    expect(screen.queryByText(/Cảnh báo gia hạn chống giật thầu/i)).not.toBeInTheDocument();

    // Polling trả về end_time mới + extension_count tăng
    rerender(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          endsInSeconds: 325,
          endsAtMs: Date.now() + 325 * 1000,
          extensionCount: 1,
          maxExtensions: 2,
        }}
      />
    );

    expect(screen.getByText(/Cảnh báo gia hạn chống giật thầu/i)).toBeInTheDocument();
    expect(screen.getByText(/Đã gia hạn \(lần 1\/2\)/)).toBeInTheDocument();
    expect(screen.queryByText(/30 giây quyết định/i)).not.toBeInTheDocument();
  });

  it('does not locally extend the countdown when a bid is placed', async () => {
    const handlePlaceBid = vi.fn();
    const user = userEvent.setup();

    render(
      <LiveBiddingCockpit
        auction={{ ...testAuction, endsInSeconds: 45 }}
        onPlaceBid={handlePlaceBid}
      />
    );

    await user.click(screen.getByRole('button', { name: /Đặt giá thầu/i }));

    expect(handlePlaceBid).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Cảnh báo gia hạn chống giật thầu/i)).not.toBeInTheDocument();
  });

  it('follows the server-provided deadline and uses server minimum next bid', () => {
    render(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          endsAtMs: Date.now() + 3725 * 1000,
          minimumNextBid: 31900000,
        }}
      />
    );

    // ~1 giờ 02 phút
    expect(screen.getByText('01')).toBeInTheDocument();
    expect(screen.getByText('02')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /31\.900\.000/ })).toBeInTheDocument();
  });

  it('disables bidding once the server marks the auction as ended', () => {
    render(
      <LiveBiddingCockpit
        auction={{ ...testAuction, status: 'ENDED', endsInSeconds: 0, endsAtMs: Date.now() - 1000 }}
      />
    );

    expect(screen.getByRole('button', { name: /Phiên đấu giá đã khép lại/i })).toBeDisabled();
  });

  it('renders "Chưa đạt giá sàn" when server indicates reserve is not met', () => {
    render(
      <LiveBiddingCockpit
        auction={{ ...testAuction, reserveMet: false }}
      />
    );
    expect(screen.getByText('Chưa đạt giá sàn')).toBeInTheDocument();
  });

  it('renders Buy Now button and triggers callback upon confirmation', async () => {
    const handleBuyNow = vi.fn();
    const user = userEvent.setup();

    render(
      <LiveBiddingCockpit
        auction={{ ...testAuction, buyNowPrice: 60000000 }}
        onBuyNow={handleBuyNow}
      />
    );

    const buyNowBtn = screen.getByRole('button', { name: /Mua ngay • 60\.000\.000/ });
    expect(buyNowBtn).toBeInTheDocument();

    await user.click(buyNowBtn);

    // Modal confirmation opens
    expect(screen.getByText('Xác nhận Mua ngay')).toBeInTheDocument();
    const confirmBtn = screen.getByRole('button', { name: 'Xác nhận mua ngay' });
    await user.click(confirmBtn);

    expect(handleBuyNow).toHaveBeenCalledTimes(1);
    expect(handleBuyNow).toHaveBeenCalledWith(60000000);
  });

  it('opens 10% first-bid deposit confirmation modal when depositRequired is true and not yet held, then bids after confirm', async () => {
    const handlePlaceBid = vi.fn();
    const user = userEvent.setup();

    render(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          startingPrice: 30000000,
          depositRequired: true,
          depositAmount: 3000000,
          myDepositStatus: 'NONE',
        }}
        walletBalance={{ availableBalance: 40000000, holdBalance: 0 }}
        onPlaceBid={handlePlaceBid}
      />
    );

    const placeBidBtn = screen.getByRole('button', { name: /Đặt giá thầu/i });
    expect(placeBidBtn).toBeEnabled();
    await user.click(placeBidBtn);

    expect(handlePlaceBid).not.toHaveBeenCalled();
    expect(screen.getByText(/Xác nhận giữ cọc 10% & Đặt giá/i)).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: /Xác nhận giữ cọc & Đặt giá/i });
    await user.click(confirmBtn);

    expect(handlePlaceBid).toHaveBeenCalledTimes(1);
    expect(handlePlaceBid).toHaveBeenCalledWith(31750000);
  });

  it('blocks bidding when buyer wallet availableBalance is below 100% bid and offers quick VNPay top-up', async () => {
    const handlePlaceBid = vi.fn();
    const handleQuickTopUp = vi.fn();
    const user = userEvent.setup();

    render(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          startingPrice: 30000000,
          depositRequired: true,
          depositAmount: 3000000,
          myDepositStatus: 'NONE',
        }}
        walletBalance={{ availableBalance: 10000000, holdBalance: 0 }}
        onPlaceBid={handlePlaceBid}
        onQuickTopUp={handleQuickTopUp}
      />
    );

    await user.click(screen.getByRole('button', { name: /Đặt giá thầu/i }));

    expect(handlePlaceBid).not.toHaveBeenCalled();
    expect(screen.getByText(/Số dư Ví NEXUS chưa đủ để đặt giá/i)).toBeInTheDocument();
    expect(screen.getByText(/21\.750\.000 đ/)).toBeInTheDocument();

    const quickTopUpBtn = screen.getByRole('button', { name: /Nạp nhanh qua VNPAY/i });
    await user.click(quickTopUpBtn);
    expect(handleQuickTopUp).toHaveBeenCalledWith(21750000);
  });

  it('disables bidding and displays scheduled notice when auction status is SCHEDULED', () => {
    render(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          status: 'SCHEDULED',
          startingPrice: 30000000,
          depositRequired: true,
          depositAmount: 3000000,
          myDepositStatus: 'NONE',
        }}
      />
    );

    expect(screen.getByText('Chờ bắt đầu')).toBeInTheDocument();
    expect(screen.getByText(/Hệ thống không nhận đặt cọc trước/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Phiên chưa bắt đầu/i })).toBeDisabled();
  });

  it('opens a single unified Buy Now modal including 10% deposit notice when user has not deposited yet (SUB-BUG-03)', async () => {
    const handleBuyNow = vi.fn();
    const user = userEvent.setup();

    render(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          startingPrice: 30000000,
          buyNowPrice: 60000000,
          depositRequired: true,
          depositAmount: 3000000,
          myDepositStatus: 'NONE',
        }}
        walletBalance={{ availableBalance: 70000000, holdBalance: 0 }}
        onBuyNow={handleBuyNow}
      />
    );

    const buyNowBtn = screen.getByRole('button', { name: /Mua ngay • 60\.000\.000/i });
    await user.click(buyNowBtn);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Xác nhận Mua ngay')).toBeInTheDocument();
    expect(screen.queryByText(/Xác nhận giữ cọc 10% & Đặt giá/i)).not.toBeInTheDocument();
    expect(within(dialog).getByText(/Tiền cọc tự động tạm giữ \(10%\):/i)).toBeInTheDocument();
    expect(within(dialog).getByText('3.000.000 đ')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Xác nhận mua ngay' }));
    expect(handleBuyNow).toHaveBeenCalledTimes(1);
    expect(handleBuyNow).toHaveBeenCalledWith(60000000);
  });

  it('freezes countdown at 00:00:00 and updates reserve badge immediately when auction is CANCELLED or SETTLED (SUB-BUG-04)', () => {
    const { rerender } = render(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          status: 'CANCELLED',
          endsInSeconds: 86400,
          endsAtMs: Date.now() + 86400 * 1000,
        }}
      />
    );

    expect(screen.getByText('Đã kết thúc')).toBeInTheDocument();
    expect(screen.getAllByText('00')).toHaveLength(3);

    rerender(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          status: 'SETTLED',
          endedByBuyNow: true,
          reserveMet: false,
          buyNowPrice: 60000000,
          currentHighestBid: 60000000,
          endsInSeconds: 86400,
          endsAtMs: Date.now() + 86400 * 1000,
        }}
      />
    );

    expect(screen.getAllByText('00')).toHaveLength(3);
    expect(screen.getByText('Đã đạt giá sàn')).toBeInTheDocument();
  });

  it('allows clearing and typing a custom bid digit by digit without clamping to minValidBid mid-typing', async () => {
    const handlePlaceBid = vi.fn();
    const user = userEvent.setup();

    render(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          currentHighestBid: 49500000,
          minimumBidIncrement: 500000,
          minimumNextBid: 50000000,
        }}
        onPlaceBid={handlePlaceBid}
      />
    );

    const input = screen.getByLabelText('Số tiền đặt giá');
    expect(input).toHaveValue('50.000.000');

    await user.clear(input);
    expect(input).toHaveValue('');

    await user.type(input, '5');
    expect(input).toHaveValue('5');

    await user.type(input, '5000000');
    expect(input).toHaveValue('55.000.000');

    await user.click(screen.getByRole('button', { name: /Đặt giá thầu/i }));
    expect(handlePlaceBid).toHaveBeenCalledTimes(1);
    expect(handlePlaceBid).toHaveBeenCalledWith(55000000);
  });

  it('blocks submit and preserves manual input (never forces back to minValidBid) on blur or submit click when typed bid is below minValidBid', async () => {
    const handlePlaceBid = vi.fn();
    const user = userEvent.setup();

    render(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          currentHighestBid: 49500000,
          minimumBidIncrement: 500000,
          minimumNextBid: 50000000,
        }}
        onPlaceBid={handlePlaceBid}
      />
    );

    const input = screen.getByLabelText('Số tiền đặt giá');
    await user.clear(input);
    await user.type(input, '10000000{Enter}');

    expect(handlePlaceBid).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/50\.000\.000/);
    expect(input).toHaveValue('10.000.000');

    // On blur (e.g. clicking outside or tabbing), user's manual draft is NEVER forced back to minValidBid
    await user.tab();
    expect(input).toHaveValue('10.000.000');

    // Clicking "Đặt giá thầu" with the mouse also must NOT snap to 50.000.000 or submit an unintended bid
    await user.click(screen.getByRole('button', { name: /Đặt giá thầu/i }));
    expect(handlePlaceBid).not.toHaveBeenCalled();
    expect(input).toHaveValue('10.000.000');

    // User can continue editing their typed number (e.g. append '0' -> 100.000.000) and submit cleanly
    await user.type(input, '0');
    expect(input).toHaveValue('100.000.000');
    await user.click(screen.getByRole('button', { name: /Đặt giá thầu/i }));
    expect(handlePlaceBid).toHaveBeenCalledTimes(1);
    expect(handlePlaceBid).toHaveBeenCalledWith(100000000);
  });

  it('allows explicit reset to minValidBid via helper button and preserves caret when editing mid-string digits', async () => {
    const user = userEvent.setup();

    render(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          currentHighestBid: 49500000,
          minimumBidIncrement: 500000,
          minimumNextBid: 50000000,
        }}
      />
    );

    const input = screen.getByLabelText('Số tiền đặt giá');
    await user.clear(input);
    await user.type(input, '12000000');
    await user.tab();

    expect(input).toHaveValue('12.000.000');
    const resetBtn = screen.getByRole('button', { name: /Đặt về mức tối thiểu/i });
    await user.click(resetBtn);
    expect(input).toHaveValue('50.000.000');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Focus and insert digit in the middle ('5|0.000.000' -> type '5' -> '55|0.000.000')
    await user.click(input);
    input.setSelectionRange(1, 1);
    await user.keyboard('5');
    expect(input).toHaveValue('550.000.000');
    expect(input.selectionStart).toBe(2);
  });

  it('keeps step buttons and quick chips working accurately after manual input', async () => {
    const user = userEvent.setup();

    render(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          currentHighestBid: 49500000,
          minimumBidIncrement: 500000,
          minimumNextBid: 50000000,
        }}
      />
    );

    const input = screen.getByLabelText('Số tiền đặt giá');
    await user.clear(input);
    await user.type(input, '55000000');

    await user.click(screen.getByRole('button', { name: 'Tăng giá đặt' }));
    expect(input).toHaveValue('55.500.000');

    await user.click(screen.getByRole('button', { name: 'Giảm giá đặt' }));
    expect(input).toHaveValue('55.000.000');

    await user.click(screen.getByRole('button', { name: /\+2 bước/i }));
    expect(input).toHaveValue('50.500.000');
  });

  it('syncs minValidBid from WebSocket when idle, but preserves draft while input is focused', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          currentHighestBid: 49500000,
          minimumBidIncrement: 500000,
          minimumNextBid: 50000000,
        }}
      />
    );

    const input = screen.getByLabelText('Số tiền đặt giá');
    expect(input).toHaveValue('50.000.000');

    // Idle sync when WebSocket raises minimumNextBid
    rerender(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          currentHighestBid: 50500000,
          minimumBidIncrement: 500000,
          minimumNextBid: 51000000,
        }}
      />
    );
    expect(input).toHaveValue('51.000.000');

    // Focused typing must not be overwritten by WebSocket update
    await user.clear(input);
    await user.type(input, '55');
    expect(input).toHaveValue('55');

    rerender(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          currentHighestBid: 51500000,
          minimumBidIncrement: 500000,
          minimumNextBid: 52000000,
        }}
      />
    );
    expect(input).toHaveValue('55');
  });

  it('keeps Buy Now available when currentPrice < buyNowPrice < minimumNextBid and submits exact buyNowPrice', async () => {
    const user = userEvent.setup();
    const onBuyNow = vi.fn();
    const deadlockAuction = {
      ...testAuction,
      startingPrice: 1650000,
      currentHighestBid: 2650000,
      minimumBidIncrement: 500000,
      minimumNextBid: 3150000,
      buyNowPrice: 2970000,
      depositRequired: false,
    };

    render(
      <LiveBiddingCockpit
        auction={deadlockAuction}
        onBuyNow={onBuyNow}
        walletBalance={{ availableBalance: 2970000, holdBalance: 0 }}
      />
    );

    const buyNowBtn = screen.getByRole('button', { name: /Mua ngay • 2\.970\.000/i });
    expect(buyNowBtn).toBeEnabled();
    await user.click(buyNowBtn);
    const confirmBtn = await screen.findByRole('button', { name: /Xác nhận mua ngay/i });
    await user.click(confirmBtn);
    expect(onBuyNow).toHaveBeenCalledWith(2970000);
  });

  it('uses effective buyNowPrice for wallet check when submitting higher bid 4,150,000', async () => {
    const user = userEvent.setup();
    const onPlaceBid = vi.fn();
    const deadlockAuction = {
      ...testAuction,
      startingPrice: 1650000,
      currentHighestBid: 2650000,
      minimumBidIncrement: 500000,
      minimumNextBid: 3150000,
      buyNowPrice: 2970000,
      depositRequired: false,
    };

    render(
      <LiveBiddingCockpit
        auction={deadlockAuction}
        onPlaceBid={onPlaceBid}
        walletBalance={{ availableBalance: 2970000, holdBalance: 0 }}
      />
    );

    const input = screen.getByLabelText(/Số tiền đặt giá/i);
    await user.clear(input);
    await user.type(input, '4150000');
    await user.click(screen.getByRole('button', { name: /Đặt giá thầu • 4\.150\.000/i }));

    expect(screen.queryByText(/Số dư Ví NEXUS chưa đủ/i)).not.toBeInTheDocument();
    expect(onPlaceBid).toHaveBeenCalledWith(4150000);
  });

  it('hides Buy Now when buyNowPrice <= currentPrice or below reservePrice', () => {
    const { rerender } = render(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          currentHighestBid: 2970000,
          buyNowPrice: 2970000,
          minimumNextBid: 3470000,
        }}
      />
    );
    expect(screen.queryByRole('button', { name: /Mua ngay/i })).not.toBeInTheDocument();

    rerender(
      <LiveBiddingCockpit
        auction={{
          ...testAuction,
          currentHighestBid: 2650000,
          buyNowPrice: 2970000,
          reservePrice: 3500000,
          minimumNextBid: 3150000,
        }}
      />
    );
    expect(screen.queryByRole('button', { name: /Mua ngay/i })).not.toBeInTheDocument();
  });
});
