import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ChatProvider, useChat } from '../../context/ChatContext';
import { ChatWidget } from './ChatWidget';
import { CHAT_CHANNEL_TYPES } from '../../api/chat';

let mockAuthUser = { id: 'usr-current-buyer', fullName: 'Khánh Văn', role: 'BUYER' };

let testConversations = [];
let testMessages = {};
let testSharedItems = {};
let pendingSendResolver = null;

function resetTestFixtures() {
  pendingSendResolver = null;
  testConversations = [
    {
      conversationId: 'conv-commerce-nexus-audio',
      channelType: 'COMMERCE',
      status: 'ACTIVE',
      unreadCount: 1,
      lastMessagePreview: 'Dạ mẫu WH-1000XM5 bên em còn đủ màu đen và bạc ạ.',
      lastMessageAt: '2026-11-18T02:00:00Z',
      participants: [
        { userId: 'usr-current-buyer', role: 'BUYER', displayName: 'Khánh Văn', joinedAt: '2026-11-18T01:00:00Z', lastReadAt: '2026-11-18T01:00:00Z' },
        { userId: 'seller-nexus-audio', role: 'SELLER', displayName: 'Nexus Audio Lab', joinedAt: '2026-11-18T01:00:00Z', lastReadAt: '2026-11-18T02:00:00Z' },
      ],
    },
    {
      conversationId: 'conv-auction-omega',
      channelType: 'AUCTION',
      status: 'ACTIVE',
      unreadCount: 0,
      lastMessagePreview: 'Chào bạn, lô Omega 1968 có kèm giấy kiểm định máy.',
      lastMessageAt: '2026-11-18T02:30:00Z',
      participants: [
        { userId: 'usr-current-buyer', role: 'BUYER', displayName: 'Khánh Văn', joinedAt: '2026-11-18T02:00:00Z', lastReadAt: '2026-11-18T02:30:00Z' },
        { userId: 'seller-horizon-horology', role: 'SELLER', displayName: 'Horizon Horology', joinedAt: '2026-11-18T02:00:00Z', lastReadAt: '2026-11-18T02:30:00Z' },
      ],
    },
    {
      conversationId: 'conv-complaint-dsp8821',
      channelType: 'COMPLAINT',
      status: 'ACTIVE',
      unreadCount: 1,
      lastMessagePreview: 'Quản trị viên đã tham gia hỗ trợ khiếu nại.',
      lastMessageAt: '2026-11-18T03:00:00Z',
      participants: [
        { userId: 'usr-current-buyer', role: 'BUYER', displayName: 'Khánh Văn', joinedAt: '2026-11-18T02:40:00Z', lastReadAt: '2026-11-18T02:40:00Z' },
        { userId: 'seller-nexus-audio', role: 'SELLER', displayName: 'Nexus Audio Lab', joinedAt: '2026-11-18T02:40:00Z', lastReadAt: '2026-11-18T02:45:00Z' },
        { userId: 'admin-mod-01', role: 'ADMIN', displayName: 'Moderator Elena (Khiếu nại)', joinedAt: '2026-11-18T02:50:00Z', lastReadAt: '2026-11-18T03:00:00Z' },
      ],
      complaintSummary: {
        disputeId: 'dsp-8821',
        disputeCode: 'DSP-8821',
        itemTitle: 'Sony WH-1000XM5',
        status: 'OPEN',
      },
    },
  ];
  testMessages = {
    'conv-commerce-nexus-audio': [],
    'conv-auction-omega': [],
    'conv-complaint-dsp8821': [],
  };
  testSharedItems = {
    'conv-commerce-nexus-audio': [],
    'conv-auction-omega': [],
    'conv-complaint-dsp8821': [],
  };
}

vi.mock('../../api/client', () => ({
  request: vi.fn(async (endpoint, options = {}) => {
    const method = (options.method || 'GET').toUpperCase();
    if (endpoint.startsWith('/chat/conversations?') && method === 'GET') {
      const qs = new URLSearchParams(endpoint.split('?')[1] || '');
      const channelType = qs.get('channelType');
      const items = testConversations.filter((c) => !channelType || c.channelType === channelType);
      return { success: true, data: { items } };
    }
    if (endpoint === '/chat/conversations' && method === 'POST') {
      const body = JSON.parse(options.body || '{}');
      const newConv = {
        conversationId: 'conv-created-1',
        channelType: body.channelType || 'COMMERCE',
        status: 'ACTIVE',
        unreadCount: 0,
        lastMessagePreview: 'Bắt đầu cuộc trò chuyện mới',
        lastMessageAt: new Date().toISOString(),
        participants: [
          { userId: 'usr-current-buyer', role: 'BUYER', displayName: 'Khánh Văn', joinedAt: new Date().toISOString() },
          { userId: body.targetSellerId || 'seller-1', role: 'SELLER', displayName: 'Nexus Audio Lab', joinedAt: new Date().toISOString() },
        ],
      };
      testConversations = [newConv, ...testConversations];
      testMessages['conv-created-1'] = [];
      testSharedItems['conv-created-1'] = [];
      return { success: true, data: newConv };
    }
    const msgMatch = endpoint.match(/^\/chat\/conversations\/([^/?]+)\/messages/);
    if (msgMatch && method === 'GET') {
      const convId = msgMatch[1];
      const qs = new URLSearchParams(endpoint.split('?')[1] || '');
      const size = Number(qs.get('size') || 10);
      const before = qs.get('before');
      const allDesc = testMessages[convId] || [];
      const startIndex = before ? Math.max(0, Number(before)) : 0;
      const slice = allDesc.slice(startIndex, startIndex + size);
      const hasMore = startIndex + size < allDesc.length;
      return {
        success: true,
        data: {
          items: slice,
          nextCursor: hasMore ? String(startIndex + size) : null,
          hasMore,
          size,
        },
      };
    }
    if (msgMatch && method === 'POST') {
      const convId = msgMatch[1];
      const body = JSON.parse(options.body || '{}');
      if (pendingSendResolver) {
        await new Promise((resolve) => {
          pendingSendResolver.wait = resolve;
        });
      }
      const newMsg = {
        messageId: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        conversationId: convId,
        senderId: 'usr-current-buyer',
        senderRole: 'BUYER',
        messageType: body.messageType || 'TEXT',
        content: body.content || '',
        clientMessageId: body.clientMessageId,
        attachedItemSnapshot: body.attachedItem
          ? {
              itemType: body.attachedItem.itemType || 'PRODUCT',
              itemId: body.attachedItem.itemId,
              productName: 'Loa KEF LS50 Wireless II',
              price: 49900000,
              currency: 'VND',
            }
          : null,
        createdAt: new Date().toISOString(),
      };
      testMessages[convId] = [newMsg, ...(testMessages[convId] || [])];
      return { success: true, data: newMsg };
    }
    const itemsMatch = endpoint.match(/^\/chat\/conversations\/([^/]+)\/items/);
    if (itemsMatch && method === 'GET') {
      return { success: true, data: testSharedItems[itemsMatch[1]] || [] };
    }
    const readMatch = endpoint.match(/^\/chat\/conversations\/([^/]+)\/read/);
    if (readMatch && method === 'PATCH') {
      return { success: true, data: { conversationId: readMatch[1], unreadCount: 0 } };
    }
    return { success: true, data: {} };
  }),
  getAccessToken: vi.fn(() => (mockAuthUser ? 'mock-token' : null)),
  getCookie: vi.fn(() => null),
}));

vi.mock('../../utils/auth', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getAuthUser: vi.fn(() => mockAuthUser),
  };
});

function ChatTriggerHarness() {
  const { openInbox, openChat } = useChat();
  return (
    <div>
      <button type="button" onClick={() => openInbox({ role: 'BUYER' })}>
        Mở Hộp Thư
      </button>
      <button
        type="button"
        onClick={() =>
          openChat({
            channelType: CHAT_CHANNEL_TYPES.COMMERCE,
            sellerId: 'seller-nexus-audio',
            sellerName: 'Nexus Audio Lab',
            attachedItem: {
              itemType: 'PRODUCT',
              itemId: 'prod-kef-ls50',
              title: 'Loa KEF LS50 Wireless II',
              price: 49900000,
            },
          })
        }
      >
        Chat Sản Phẩm Mới
      </button>
      <button
        type="button"
        onClick={() =>
          openChat({
            channelType: CHAT_CHANNEL_TYPES.AUCTION,
            sellerId: 'seller-nexus-audio',
            sellerName: 'Nexus Audio Lab',
            attachedItem: {
              itemType: 'AUCTION',
              itemId: 'auc-sony-r10',
              title: 'Sony MDR-R10 Vintage Lot',
              price: 85000000,
            },
          })
        }
      >
        Chat Đấu Giá Cùng Shop
      </button>
    </div>
  );
}

describe('ChatWidget & ChatContext', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/');
    mockAuthUser = { id: 'usr-current-buyer', fullName: 'Khánh Văn', role: 'BUYER' };
    resetTestFixtures();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('does not render or open chat when user is not logged in', async () => {
    mockAuthUser = null;
    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    fireEvent.click(screen.getByText('Mở Hộp Thư'));
    expect(screen.queryByTestId('nexus-chatbox-dialog')).not.toBeInTheDocument();
  });

  it('renders conversations, filters by Khiếu nại, and shows participants & shared items', async () => {
    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    fireEvent.click(screen.getByText('Mở Hộp Thư'));

    await waitFor(() => {
      expect(screen.getByTestId('nexus-chatbox-dialog')).toBeInTheDocument();
      expect(screen.getAllByText('Nexus Audio Lab').length).toBeGreaterThan(0);
    });

    // Switch to Khiếu nại filter
    fireEvent.click(screen.getByRole('button', { name: 'Khiếu nại' }));
    await waitFor(() => {
      expect(screen.getByText('DSP-8821')).toBeInTheDocument();
    });

    // Click the complaint conversation
    fireEvent.click(screen.getByText('DSP-8821'));

    await waitFor(() => {
      expect(screen.getAllByText(/Khiếu nại DSP-8821/i).length).toBeGreaterThan(0);
      expect(screen.getByText(/Sản phẩm: Sony WH-1000XM5/i)).toBeInTheDocument();
    });

    // Open Participants panel
    fireEvent.click(screen.getByRole('button', { name: /Thành viên/i }));
    expect(screen.getByText('Moderator Elena (Khiếu nại)')).toBeInTheDocument();
    expect(screen.getByText('Quản trị viên')).toBeInTheDocument();

    // Open Shared Items panel
    fireEvent.click(screen.getByRole('button', { name: /SP đã gửi/i }));
    expect(screen.getByText(/Sản phẩm \/ Đấu giá đã gửi trong đoạn chat/i)).toBeInTheDocument();
  });

  it('opens chat from a product with pending draft card and sends message with product attached', async () => {
    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    fireEvent.click(screen.getByText('Chat Sản Phẩm Mới'));

    await waitFor(() => {
      expect(screen.getByText('Loa KEF LS50 Wireless II')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Nhập tin nhắn trao đổi...')).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText('Nhập tin nhắn trao đổi...');
    fireEvent.change(input, { target: { value: 'Loa này có sẵn hàng tại HCM không shop?' } });
    fireEvent.submit(input.closest('form'));

    await waitFor(() => {
      expect(
        screen.getAllByText('Loa này có sẵn hàng tại HCM không shop?').length
      ).toBeGreaterThan(0);
    });
  });

  it('collapses to single round chat icon (no stacked avatar pill), and reopens on click or collapses on outside click', async () => {
    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    fireEvent.click(screen.getByText('Mở Hộp Thư'));

    await waitFor(() => {
      expect(screen.getByTestId('nexus-chatbox-dialog')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Thu gọn hộp thoại chat' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn hộp thoại chat' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Mở hộp thoại chat NEXUS' })).toBeInTheDocument();
      expect(screen.queryByTestId('nexus-chatbox-minimized-avatars')).not.toBeInTheDocument();
      expect(screen.queryByText('Tin nhắn & Trao đổi NEXUS')).not.toBeInTheDocument();
    });

    // Clicking the single chat icon reopens the chat dialog
    fireEvent.click(screen.getByRole('button', { name: 'Mở hộp thoại chat NEXUS' }));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Nhập tin nhắn trao đổi...')).toBeInTheDocument();
    });

    // Clicking outside collapses the chatbox back to the single chat icon
    fireEvent.mouseDown(document.body);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Mở hộp thoại chat NEXUS' })).toBeInTheDocument();
    });
  });

  it('renders chat icon at bottom-right initially without avatars, and loads conversations upon clicking icon', async () => {
    sessionStorage.clear();
    render(
      <ChatProvider>
        <ChatWidget />
      </ChatProvider>
    );

    // Initially when logged in but not chatted yet: only the chat icon is shown
    const triggerBtn = screen.getByRole('button', { name: 'Mở hộp thoại chat NEXUS' });
    expect(triggerBtn).toBeInTheDocument();
    expect(screen.queryByTestId('nexus-chatbox-minimized-avatars')).not.toBeInTheDocument();

    // Clicking the chat icon opens chat and loads conversations
    fireEvent.click(triggerBtn);

    await waitFor(() => {
      expect(screen.getByText('Tin nhắn NEXUS')).toBeInTheDocument();
      expect(screen.getByText('Chọn một cuộc trò chuyện để bắt đầu')).toBeInTheDocument();
    });

    // Select a conversation from the list
    fireEvent.click(screen.getByText('Horizon Horology'));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Nhập tin nhắn trao đổi...')).toBeInTheDocument();
    });

    // Send a message or chat
    const input = screen.getByPlaceholderText('Nhập tin nhắn trao đổi...');
    fireEvent.change(input, { target: { value: 'Xin chào shop!' } });
    fireEvent.submit(input.closest('form'));

    // Collapse chat — keeps single round chat icon at bottom-right
    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn hộp thoại chat' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Mở hộp thoại chat NEXUS' })).toBeInTheDocument();
      expect(screen.queryByTestId('nexus-chatbox-minimized-avatars')).not.toBeInTheDocument();
    });
  });

  it('displays optimistic message immediately with a tiny loading spinner underneath until BE confirms', async () => {
    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    fireEvent.click(screen.getByText('Mở Hộp Thư'));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Nhập tin nhắn trao đổi...')).toBeInTheDocument();
    });

    pendingSendResolver = { wait: null };
    const input = screen.getByPlaceholderText('Nhập tin nhắn trao đổi...');
    fireEvent.change(input, { target: { value: 'Tin nhắn lạc quan hiển thị ngay!' } });
    fireEvent.submit(input.closest('form'));

    // Immediately visible with the tiny loading spinner underneath before server resolves
    await waitFor(() => {
      expect(screen.getAllByText('Tin nhắn lạc quan hiển thị ngay!').length).toBeGreaterThan(0);
      expect(screen.getByTestId('chat-msg-sending-spinner')).toBeInTheDocument();
    });

    // Resolve BE response
    pendingSendResolver.wait();

    await waitFor(() => {
      expect(screen.queryByTestId('chat-msg-sending-spinner')).not.toBeInTheDocument();
      expect(screen.getAllByText('Tin nhắn lạc quan hiển thị ngay!').length).toBeGreaterThan(0);
    });
  });

  it('keeps product only in draft bar until buyer sends a message, and shows tiny loading spinner when sending', async () => {
    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    pendingSendResolver = { wait: null };
    fireEvent.click(screen.getByText('Chat Sản Phẩm Mới'));

    // Product is shown in the draft bar ONLY, not sent into the chat thread yet
    await waitFor(() => {
      expect(screen.getByText(/Đang đính kèm sản phẩm/i)).toBeInTheDocument();
      expect(screen.getByText('Loa KEF LS50 Wireless II')).toBeInTheDocument();
    });
    expect(testMessages['conv-created-1']).toEqual([]);
    expect(screen.queryByTestId('chat-msg-sending-spinner')).not.toBeInTheDocument();

    // Buyer types and submits a message -> product + text appear optimistically with tiny spinner
    const input = screen.getByPlaceholderText('Nhập tin nhắn trao đổi...');
    fireEvent.change(input, { target: { value: 'Loa này còn hàng không shop?' } });
    fireEvent.submit(input.closest('form'));

    await waitFor(() => {
      expect(screen.getAllByText('Loa này còn hàng không shop?').length).toBeGreaterThan(0);
      expect(screen.getByText('Loa KEF LS50 Wireless II')).toBeInTheDocument();
      expect(screen.getByTestId('chat-msg-sending-spinner')).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(typeof pendingSendResolver.wait).toBe('function');
    });
    pendingSendResolver.wait();

    await waitFor(() => {
      expect(screen.queryByTestId('chat-msg-sending-spinner')).not.toBeInTheDocument();
      expect(screen.getByText('Loa KEF LS50 Wireless II')).toBeInTheDocument();
    });
  });

  it('displays Buyer name instead of Seller own store name when logged in as Seller', async () => {
    mockAuthUser = { id: 'seller-nexus-audio', fullName: 'Nexus Audio Lab', role: 'SELLER' };
    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    fireEvent.click(screen.getByText('Mở Hộp Thư'));

    await waitFor(() => {
      expect(screen.getByTestId('nexus-chatbox-dialog')).toBeInTheDocument();
      expect(screen.getAllByText('Khánh Văn').length).toBeGreaterThan(0);
    });
  });

  it('loads only 10 latest messages initially and loads older messages when scrolling up or clicking load more', async () => {
    // Seed 15 messages (newest first in BE DESC order: msg #15 down to msg #1)
    testMessages['conv-commerce-nexus-audio'] = Array.from({ length: 15 }, (_, idx) => {
      const num = 15 - idx;
      return {
        messageId: `msg-hist-${num}`,
        conversationId: 'conv-commerce-nexus-audio',
        senderId: 'usr-current-buyer',
        senderRole: 'BUYER',
        messageType: 'TEXT',
        content: `Tin nhắn lịch sử số ${num}`,
        createdAt: new Date(Date.UTC(2026, 10, 18, 1, num, 0)).toISOString(),
      };
    });

    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    fireEvent.click(screen.getByText('Mở Hộp Thư'));

    // Initially only messages 6..15 (10 latest) are rendered; messages 1..5 are not yet loaded
    await waitFor(() => {
      expect(screen.getByText('Tin nhắn lịch sử số 15')).toBeInTheDocument();
      expect(screen.getByText('Tin nhắn lịch sử số 6')).toBeInTheDocument();
      expect(screen.queryByText('Tin nhắn lịch sử số 5')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Tải thêm tin nhắn cũ hơn' })).toBeInTheDocument();
    });

    // Click load more (or scroll to top) to fetch messages 1..5
    fireEvent.click(screen.getByRole('button', { name: 'Tải thêm tin nhắn cũ hơn' }));

    await waitFor(() => {
      expect(screen.getByText('Tin nhắn lịch sử số 1')).toBeInTheDocument();
      expect(screen.getByText('Tin nhắn lịch sử số 5')).toBeInTheDocument();
      expect(screen.getByText('Tin nhắn lịch sử số 15')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Tải thêm tin nhắn cũ hơn' })
      ).not.toBeInTheDocument();
    });
  });

  it('keeps COMMERCE and AUCTION conversations strictly separated even for the same store', async () => {
    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    // Open AUCTION chat with seller-nexus-audio (which already has a COMMERCE conversation in fixtures)
    fireEvent.click(screen.getByText('Chat Đấu Giá Cùng Shop'));

    await waitFor(() => {
      expect(screen.getByTestId('nexus-chatbox-dialog')).toBeInTheDocument();
      expect(screen.getByText('Sony MDR-R10 Vintage Lot')).toBeInTheDocument();
    });

    // Both conversations for Nexus Audio Lab should appear separately in the left inbox rail
    const storeEntries = screen.getAllByText('Nexus Audio Lab');
    expect(storeEntries.length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Dạ mẫu WH-1000XM5 bên em còn đủ màu đen và bạc ạ.')).toBeInTheDocument();
  });

  it('shows bright unread count badge on collapsed avatar dock even when unread messages belong to another conversation', async () => {
    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    // Open inbox (fixtures have 1 unread in conv-commerce and 1 unread in conv-complaint = 2 total)
    fireEvent.click(screen.getByText('Mở Hộp Thư'));

    await waitFor(() => {
      expect(screen.getByText('Horizon Horology')).toBeInTheDocument();
    });

    // Select a conversation with 0 unread (Horizon Horology), then collapse to avatar dock
    fireEvent.click(screen.getByText('Horizon Horology'));
    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn hộp thoại chat' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Mở hộp thoại chat NEXUS' })).toBeInTheDocument();
      const badge = screen.getByTestId('nexus-chatbox-unread-badge');
      expect(badge).toBeInTheDocument();
      expect(badge).toHaveTextContent('2');
    });
  });

  it('hides minimized floating chat FAB on /admin/* routes so it never overlaps Admin Drawer action buttons (SCRUM-190-FE-02)', async () => {
    window.history.pushState({}, '', '/admin/disputes');
    try {
      render(
        <ChatProvider>
          <ChatWidget />
        </ChatProvider>
      );
      expect(screen.queryByRole('button', { name: 'Mở hộp thoại chat NEXUS' })).not.toBeInTheDocument();
      expect(screen.queryByTestId('nexus-chatbox-minimized-avatars')).not.toBeInTheDocument();
    } finally {
      window.history.pushState({}, '', '/');
    }
  });

  it('hides minimized floating chat FAB on /seller/* routes because SellerHeader already has chat trigger', async () => {
    window.history.pushState({}, '', '/seller/products');
    try {
      render(
        <ChatProvider>
          <ChatWidget />
        </ChatProvider>
      );
      expect(screen.queryByRole('button', { name: 'Mở hộp thoại chat NEXUS' })).not.toBeInTheDocument();
      expect(screen.queryByTestId('nexus-chatbox-minimized-avatars')).not.toBeInTheDocument();
    } finally {
      window.history.pushState({}, '', '/');
    }
  });

  it('hides floating chat button on auth routes (/login, /signup, /forgot-password, /reset-password, /verify-email)', async () => {
    try {
      for (const authPath of ['/login', '/signup', '/forgot-password', '/reset-password', '/verify-email']) {
        window.history.pushState({}, '', authPath);
        const { unmount } = render(
          <ChatProvider>
            <ChatWidget />
          </ChatProvider>
        );
        expect(screen.queryByRole('button', { name: 'Mở hộp thoại chat NEXUS' })).not.toBeInTheDocument();
        expect(screen.queryByTestId('nexus-chatbox-dialog')).not.toBeInTheDocument();
        unmount();
      }
    } finally {
      window.history.pushState({}, '', '/');
    }
  });

  it('orders concurrent messages from Party A and Party B deterministically by seq / createdAt without jumping', async () => {
    const { compareChatMessages } = await import('../../api/chat');
    const unordered = [
      { id: 'm-3', seq: 3, senderId: 'seller-1', content: 'Tin 3', createdAt: '2026-11-25T10:00:01.000000Z' },
      { id: 'm-pending', clientMessageId: 'client-99', _optimisticStatus: 'sending', senderId: 'buyer-1', content: 'Đang gửi', createdAt: '2026-11-25T09:59:59.000Z' },
      { id: 'm-1', seq: 1, senderId: 'buyer-1', content: 'Tin 1', createdAt: '2026-11-25T10:00:00.000500Z' },
      { id: 'm-2', seq: 2, senderId: 'seller-1', content: 'Tin 2', createdAt: '2026-11-25T10:00:00.000100Z' },
    ];
    const sorted = [...unordered].sort(compareChatMessages);
    expect(sorted.map((m) => m.id)).toEqual(['m-1', 'm-2', 'm-3', 'm-pending']);

    // Fallback when seq is absent: sub-millisecond createdAt + id tie-breaker
    const noSeq = [
      { id: 'uuid-b', senderId: 'seller-1', createdAt: '2026-11-25T10:00:00.000500Z' },
      { id: 'uuid-a', senderId: 'buyer-1', createdAt: '2026-11-25T10:00:00.000100Z' },
    ].sort(compareChatMessages);
    expect(noSeq.map((m) => m.id)).toEqual(['uuid-a', 'uuid-b']);
  });

  it('serializes rapid consecutive sendMessage calls per conversation so 5,6,7,8,9 never hit server out of order', async () => {
    pendingSendResolver = {};

    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    fireEvent.click(screen.getByText('Mở Hộp Thư'));
    await waitFor(() => {
      expect(screen.getByPlaceholderText('Nhập tin nhắn trao đổi...')).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText('Nhập tin nhắn trao đổi...');
    const form = input.closest('form');
    for (const num of ['5', '6', '7', '8', '9']) {
      fireEvent.change(input, { target: { value: num } });
      fireEvent.submit(form);
    }

    // While '5' is still in-flight, '6'..'9' are queued and must NOT hit the server yet
    await waitFor(() => {
      expect(typeof pendingSendResolver.wait).toBe('function');
    });
    expect(testMessages['conv-commerce-nexus-audio']).toHaveLength(0);

    // Release each queued request one by one
    for (let i = 0; i < 5; i += 1) {
      await waitFor(() => {
        expect(typeof pendingSendResolver.wait).toBe('function');
      });
      const resolveCurrent = pendingSendResolver.wait;
      pendingSendResolver.wait = null;
      resolveCurrent();
    }

    await waitFor(() => {
      expect(testMessages['conv-commerce-nexus-audio']).toHaveLength(5);
    });
    // testMessages stores newest-first (unshift), so oldest-to-newest is ['5','6','7','8','9']
    const chronological = [...testMessages['conv-commerce-nexus-audio']].reverse().map((m) => m.content);
    expect(chronological).toEqual(['5', '6', '7', '8', '9']);
  });

  it('renders one date divider per calendar day between messages from different days', async () => {
    testMessages['conv-commerce-nexus-audio'] = [
      {
        messageId: 'msg-day2-b',
        conversationId: 'conv-commerce-nexus-audio',
        senderId: 'seller-nexus-audio',
        senderRole: 'SELLER',
        messageType: 'TEXT',
        content: 'Tin ngày 19 thứ hai',
        clientMessageId: 'c-day2-b',
        createdAt: '2026-11-19T09:15:00Z',
      },
      {
        messageId: 'msg-day2-a',
        conversationId: 'conv-commerce-nexus-audio',
        senderId: 'usr-current-buyer',
        senderRole: 'BUYER',
        messageType: 'TEXT',
        content: 'Tin ngày 19 đầu tiên',
        clientMessageId: 'c-day2-a',
        createdAt: '2026-11-19T08:00:00Z',
      },
      {
        messageId: 'msg-day1-a',
        conversationId: 'conv-commerce-nexus-audio',
        senderId: 'usr-current-buyer',
        senderRole: 'BUYER',
        messageType: 'TEXT',
        content: 'Tin ngày 18',
        clientMessageId: 'c-day1-a',
        createdAt: '2026-11-18T10:00:00Z',
      },
    ];

    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    fireEvent.click(screen.getByText('Mở Hộp Thư'));

    await waitFor(() => {
      expect(screen.getByText('Tin ngày 18')).toBeInTheDocument();
      expect(screen.getByText('Tin ngày 19 đầu tiên')).toBeInTheDocument();
      expect(screen.getByText('Tin ngày 19 thứ hai')).toBeInTheDocument();
    });

    const separators = screen.getAllByTestId('chat-date-divider');
    expect(separators).toHaveLength(3);
    expect(screen.getByText('T4 18/11/2026')).toBeInTheDocument();
    expect(screen.getByText('T5 19/11/2026')).toBeInTheDocument();
  });

  it('prevents wheel scroll chaining to outer page when scrolling past top or bottom of chat', async () => {
    const windowWheelSpy = vi.fn();
    window.addEventListener('wheel', windowWheelSpy);

    try {
      render(
        <ChatProvider>
          <ChatTriggerHarness />
          <ChatWidget />
        </ChatProvider>
      );

      fireEvent.click(screen.getByText('Mở Hộp Thư'));
      const dialog = await screen.findByTestId('nexus-chatbox-dialog');

      const wheelEvent = new WheelEvent('wheel', {
        deltaY: 120,
        bubbles: true,
        cancelable: true,
      });
      const notCancelled = dialog.dispatchEvent(wheelEvent);

      expect(notCancelled).toBe(false);
      expect(wheelEvent.defaultPrevented).toBe(true);
      expect(windowWheelSpy).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('wheel', windowWheelSpy);
    }
  });

  it('switches between Tin nhắn and Trợ lý AI tabs inside the unified chat dialog', async () => {
    render(
      <ChatProvider>
        <ChatTriggerHarness />
        <ChatWidget />
      </ChatProvider>
    );

    fireEvent.click(screen.getByText('Mở Hộp Thư'));
    await screen.findByTestId('nexus-chatbox-dialog');

    const messagesTab = screen.getByTestId('chat-hub-tab-messages');
    const aiTab = screen.getByTestId('chat-hub-tab-ai');
    expect(messagesTab).toHaveAttribute('aria-selected', 'true');
    expect(aiTab).toHaveAttribute('aria-selected', 'false');

    fireEvent.click(aiTab);
    expect(aiTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('ai-shopping-assistant-dialog')).toBeInTheDocument();
  });
});
