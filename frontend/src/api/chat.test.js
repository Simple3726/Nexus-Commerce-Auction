import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHAT_CHANNEL_TYPES,
  CHAT_PARTICIPANT_ROLES,
  getChatUnreadCount,
  getConversationMessages,
  getConversations,
  getConversationSharedItems,
  markConversationRead,
  openOrGetConversation,
  resetMockChatStore,
  sendChatMessage,
} from './chat';

vi.mock('./client', () => ({
  request: vi.fn().mockRejectedValue({ status: 404, message: 'Not Implemented Yet' }),
}));

describe('chat api (with mock fallback when BE is not deployed)', () => {
  beforeEach(() => {
    resetMockChatStore();
  });

  it('lists seeded conversations across COMMERCE, AUCTION, and COMPLAINT', async () => {
    const all = await getConversations({ channelType: 'ALL' });
    expect(all.length).toBeGreaterThanOrEqual(3);
    expect(all.some((c) => c.channelType === CHAT_CHANNEL_TYPES.COMMERCE)).toBe(true);
    expect(all.some((c) => c.channelType === CHAT_CHANNEL_TYPES.AUCTION)).toBe(true);
    expect(all.some((c) => c.channelType === CHAT_CHANNEL_TYPES.COMPLAINT)).toBe(true);

    const complaints = await getConversations({ channelType: CHAT_CHANNEL_TYPES.COMPLAINT });
    expect(complaints).toHaveLength(1);
    expect(complaints[0].complaint.disputeCode).toBe('DSP-8821');
    expect(complaints[0].complaint.targetItem.title).toContain('Sony WH-1000XM5');
    expect(complaints[0].participants.map((p) => p.role)).toEqual(
      expect.arrayContaining([
        CHAT_PARTICIPANT_ROLES.BUYER,
        CHAT_PARTICIPANT_ROLES.SELLER,
        CHAT_PARTICIPANT_ROLES.ADMIN,
      ])
    );
  });

  it('creates a new COMMERCE conversation, sends a product card message, and tracks sharedItems', async () => {
    const conv = await openOrGetConversation({
      channelType: CHAT_CHANNEL_TYPES.COMMERCE,
      sellerId: 'seller-new-shop',
      sellerName: 'Saigon Vintage Camera',
      storeId: 'store-saigon-cam',
      attachedItem: {
        itemType: 'PRODUCT',
        itemId: 'prod-leica-m6',
        title: 'Leica M6 TTL 0.72',
        price: 68000000,
      },
    });

    expect(conv.id).toBeTruthy();
    expect(conv.channelType).toBe(CHAT_CHANNEL_TYPES.COMMERCE);

    const sent = await sendChatMessage(conv.id, {
      content: 'Máy này view ngắm có bị mốc không shop?',
      attachedItem: {
        itemType: 'PRODUCT',
        itemId: 'prod-leica-m6',
        title: 'Leica M6 TTL 0.72',
        price: 68000000,
      },
    });

    expect(sent.attachedItemSnapshot.title).toBe('Leica M6 TTL 0.72');
    expect(sent.createdAt).toBeTruthy();

    const messages = await getConversationMessages(conv.id);
    expect(messages).toHaveLength(1);

    const sharedItems = await getConversationSharedItems(conv.id);
    expect(sharedItems).toHaveLength(1);
    expect(sharedItems[0].itemId).toBe('prod-leica-m6');
    expect(sharedItems[0].mentionCount).toBe(2);
  });

  it('marks conversation as read and updates unread count', async () => {
    const initialUnread = await getChatUnreadCount();
    expect(initialUnread).toBe(2);

    await markConversationRead('conv-commerce-nexus-audio');
    const afterUnread = await getChatUnreadCount();
    expect(afterUnread).toBe(1);
  });
});

