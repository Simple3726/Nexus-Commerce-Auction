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
  sendChatMessage,
} from './chat';
import { request } from './client';

vi.mock('./client', () => ({
  request: vi.fn(),
  getAccessToken: vi.fn(() => 'mock-token'),
}));

describe('chat api (BE OpenAPI v1 integration)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('normalizes ConversationPageResponse, MessageCursorPageResponse (DESC -> ASC), SharedItems, and unread count', async () => {
    request
      .mockResolvedValueOnce({
        success: true,
        data: {
          items: [
            {
              conversationId: 'conv-uuid-1',
              channelType: 'COMPLAINT',
              status: 'ACTIVE',
              unreadCount: 3,
              lastMessagePreview: 'Admin đã tham gia',
              lastMessageAt: '2026-11-18T03:00:00Z',
              participants: [
                {
                  userId: 'u1',
                  role: 'BUYER',
                  displayName: 'Nguyễn Văn A',
                  avatarUrl: 'https://cdn/a.png',
                },
                {
                  userId: 'u2',
                  role: 'MODERATOR',
                  displayName: 'Mod Support',
                  avatarUrl: null,
                },
              ],
              complaintSummary: {
                disputeId: 'dsp-1',
                disputeCode: 'DSP-999',
                itemTitle: 'Tai nghe Sony',
                status: 'OPEN',
              },
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        success: true,
        data: {
          items: [
            {
              messageId: 'msg-2',
              conversationId: 'conv-uuid-1',
              senderId: 'u2',
              senderRole: 'SYSTEM',
              messageType: 'SYSTEM',
              content: 'Mod Support đã tham gia',
              createdAt: '2026-11-18T03:05:00Z',
            },
            {
              messageId: 'msg-1',
              conversationId: 'conv-uuid-1',
              senderId: 'u1',
              senderRole: 'BUYER',
              messageType: 'ITEM_SHARE',
              content: 'Kiểm tra giúp mình',
              attachedItemSnapshot: {
                productId: 'prod-1',
                productName: 'Tai nghe Sony',
                imageUrl: 'https://cdn/sony.png',
                price: 5000000,
                currency: 'VND',
              },
              createdAt: '2026-11-18T03:01:00Z',
            },
          ],
          hasMore: false,
        },
      })
      .mockResolvedValueOnce({
        success: true,
        data: [
          {
            itemType: 'PRODUCT',
            itemId: 'prod-1',
            shareCount: 4,
            itemSnapshot: {
              productId: 'prod-1',
              productName: 'Tai nghe Sony',
              imageUrl: 'https://cdn/sony.png',
              price: 5000000,
            },
          },
        ],
      })
      .mockResolvedValueOnce({
        success: true,
        data: {
          items: [
            { conversationId: 'conv-uuid-1', unreadCount: 3 },
            { conversationId: 'conv-uuid-2', unreadCount: 2 },
          ],
        },
      });

    const convs = await getConversations();
    expect(convs).toHaveLength(1);
    expect(convs[0].id).toBe('conv-uuid-1');
    expect(convs[0].participants[0].name).toBe('Nguyễn Văn A');
    expect(convs[0].participants[0].avatar).toBe('https://cdn/a.png');
    expect(convs[0].participants[1].role).toBe(CHAT_PARTICIPANT_ROLES.MODERATOR);
    expect(convs[0].complaint.disputeCode).toBe('DSP-999');
    expect(convs[0].complaint.targetItem.title).toBe('Tai nghe Sony');

    const msgs = await getConversationMessages('conv-uuid-1');
    expect(msgs.map((m) => m.id)).toEqual(['msg-1', 'msg-2']);
    expect(msgs[0].attachedItemSnapshot.title).toBe('Tai nghe Sony');
    expect(msgs[0].attachedItemSnapshot.url).toBe('/products/prod-1');

    const shared = await getConversationSharedItems('conv-uuid-1');
    expect(shared[0].title).toBe('Tai nghe Sony');
    expect(shared[0].mentionCount).toBe(4);

    const unread = await getChatUnreadCount();
    expect(unread).toBe(5);
  });

  it('calls POST /chat/conversations, POST /messages with ITEM_SHARE, and PATCH /read', async () => {
    request
      .mockResolvedValueOnce({
        success: true,
        data: {
          conversationId: 'conv-new',
          channelType: CHAT_CHANNEL_TYPES.COMMERCE,
          status: 'ACTIVE',
          participants: [],
        },
      })
      .mockResolvedValueOnce({
        success: true,
        data: {
          messageId: 'msg-new',
          conversationId: 'conv-new',
          senderId: 'u1',
          senderRole: 'BUYER',
          messageType: 'ITEM_SHARE',
          content: 'Hỏi giá sản phẩm',
          createdAt: '2026-11-18T03:10:00Z',
        },
      })
      .mockResolvedValueOnce({
        success: true,
        data: { conversationId: 'conv-new', unreadCount: 0 },
      });

    const conv = await openOrGetConversation({
      channelType: CHAT_CHANNEL_TYPES.COMMERCE,
      sellerId: 'seller-1',
      attachedItem: { itemType: 'PRODUCT', itemId: 'prod-1' },
    });
    expect(conv.id).toBe('conv-new');

    const msg = await sendChatMessage('conv-new', {
      content: 'Hỏi giá sản phẩm',
      attachedItem: { itemType: 'PRODUCT', itemId: 'prod-1' },
    });
    expect(msg.id).toBe('msg-new');
    expect(request).toHaveBeenNthCalledWith(
      2,
      '/chat/conversations/conv-new/messages',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"messageType":"ITEM_SHARE"'),
      })
    );

    const readRes = await markConversationRead('conv-new', 'msg-new');
    expect(readRes.unreadCount).toBe(0);
  });
});
