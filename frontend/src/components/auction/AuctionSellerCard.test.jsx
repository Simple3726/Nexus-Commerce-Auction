import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AuctionSellerCard } from './AuctionSellerCard';
import { CHAT_CHANNEL_TYPES } from '../../api/chat';

const mockOpenChat = vi.fn();

vi.mock('../../context/ChatContext', () => ({
  useChat: () => ({
    openChat: mockOpenChat,
  }),
}));

describe('AuctionSellerCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders seller details and opens unified AUCTION chat with attached auction context', () => {
    const seller = {
      id: 'seller-01',
      name: 'Leica Heritage VN',
      avatar: 'https://example.com/avatar.jpg',
      verified: true,
      rating: 4.9,
      reviewCount: 84,
      completedAuctions: 32,
      location: 'Quận 1, TP.HCM',
    };

    render(
      <AuctionSellerCard
        seller={seller}
        sellerId="seller-01"
        auctionId="auc-101"
        auctionTitle="Leica M3 Double Stroke"
        auctionThumbnail="https://example.com/leica-m3.jpg"
        currentPrice={125000000}
      />
    );

    expect(screen.getByText('Leica Heritage VN')).toBeInTheDocument();
    expect(screen.getByText('4.9')).toBeInTheDocument();
    expect(screen.getByText('(84 đánh giá)')).toBeInTheDocument();
    expect(screen.getByText('32 phiên đấu giá đã hoàn tất')).toBeInTheDocument();
    expect(screen.getByText('Quận 1, TP.HCM')).toBeInTheDocument();

    // Only one unified chat CTA exists (no legacy inquiry modal button)
    const chatButton = screen.getByRole('button', { name: /Hỏi đáp & Chat đấu giá/i });
    expect(chatButton).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hỏi chuyên gia về lô này/i })).not.toBeInTheDocument();

    fireEvent.click(chatButton);

    expect(mockOpenChat).toHaveBeenCalledTimes(1);
    expect(mockOpenChat).toHaveBeenCalledWith(
      expect.objectContaining({
        channelType: CHAT_CHANNEL_TYPES.AUCTION,
        sellerId: 'seller-01',
        sellerName: 'Leica Heritage VN',
        sellerAvatar: 'https://example.com/avatar.jpg',
        attachedItem: expect.objectContaining({
          itemType: 'AUCTION',
          itemId: 'auc-101',
          title: 'Leica M3 Double Stroke',
          thumbnail: 'https://example.com/leica-m3.jpg',
          price: 125000000,
          currency: 'VND',
        }),
      })
    );
  });

  it('disables chat button cleanly when sellerId is unavailable', () => {
    render(<AuctionSellerCard seller={null} auctionId="auc-202" />);

    expect(screen.getByText('Đối tác đấu giá NEXUS')).toBeInTheDocument();
    const chatButton = screen.getByRole('button', { name: /Hỏi đáp & Chat đấu giá/i });
    expect(chatButton).toBeDisabled();

    fireEvent.click(chatButton);
    expect(mockOpenChat).not.toHaveBeenCalled();
  });
});
