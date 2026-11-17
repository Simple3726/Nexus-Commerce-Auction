import { request } from './client';
import { getAuthUser } from '../utils/auth';

export const CHAT_CHANNEL_TYPES = {
  COMMERCE: 'COMMERCE',
  AUCTION: 'AUCTION',
  COMPLAINT: 'COMPLAINT',
};

export const CHAT_PARTICIPANT_ROLES = {
  BUYER: 'BUYER',
  SELLER: 'SELLER',
  ADMIN: 'ADMIN',
};

const STORAGE_KEY = 'nexus_chat_store_v1';

const isBackendUnavailableError = (err) => {
  const status = err?.status;
  return (
    status === 0 ||
    status === 404 ||
    status === 405 ||
    status === 501 ||
    status === 502 ||
    status === 503 ||
    err?.code === 'NETWORK_ERROR'
  );
};

const nowIso = () => new Date().toISOString();

const createSeedStore = () => {
  const currentUser = getAuthUser();
  const meId = currentUser?.id || 'usr-current-buyer';
  const meName = currentUser?.fullName || currentUser?.name || 'Bạn';
  const meAvatar = currentUser?.avatar || null;

  const t1 = new Date(Date.now() - 1000 * 60 * 145).toISOString();
  const t2 = new Date(Date.now() - 1000 * 60 * 130).toISOString();
  const t3 = new Date(Date.now() - 1000 * 60 * 42).toISOString();
  const t4 = new Date(Date.now() - 1000 * 60 * 18).toISOString();

  const prodSony = {
    itemType: 'PRODUCT',
    itemId: 'prod-sony-wh1000xm5',
    title: 'Sony WH-1000XM5 Wireless Noise Cancelling Headphones',
    thumbnail:
      'https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb?auto=format&fit=crop&w=240&q=80',
    price: 7490000,
    currency: 'VND',
    storeId: 'store-nexus-audio',
    url: '/products/prod-sony-wh1000xm5',
  };

  const prodDac = {
    itemType: 'PRODUCT',
    itemId: 'prod-fiio-k7-dac',
    title: 'FiiO K7 Desktop DAC & Headphone Amplifier',
    thumbnail:
      'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=240&q=80',
    price: 5290000,
    currency: 'VND',
    storeId: 'store-nexus-audio',
    url: '/products/prod-fiio-k7-dac',
  };

  const auctionOmega = {
    itemType: 'AUCTION',
    itemId: 'auc-omega-seamaster-1968',
    title: 'Omega Seamaster Automatic Chronometer 1968 (Full Box)',
    thumbnail:
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=240&q=80',
    price: 31500000,
    currency: 'VND',
    storeId: 'store-horizon-horology',
    url: '/auctions/auc-omega-seamaster-1968',
  };

  const conversations = [
    {
      id: 'conv-commerce-nexus-audio',
      channelType: CHAT_CHANNEL_TYPES.COMMERCE,
      status: 'OPEN',
      storeId: 'store-nexus-audio',
      createdAt: t1,
      lastMessageAt: t2,
      unreadCount: 1,
      lastMessagePreview: 'Dạ mẫu WH-1000XM5 bên em còn đủ màu đen và bạc, bảo hành 12 tháng chính hãng ạ.',
      participants: [
        {
          userId: meId,
          role: CHAT_PARTICIPANT_ROLES.BUYER,
          name: meName,
          avatar: meAvatar,
          joinedAt: t1,
          lastReadAt: t1,
        },
        {
          userId: 'seller-nexus-audio',
          role: CHAT_PARTICIPANT_ROLES.SELLER,
          name: 'Nexus Audio Lab',
          avatar: null,
          joinedAt: t1,
          lastReadAt: t2,
        },
      ],
      complaint: null,
      sharedItems: [
        {
          ...prodSony,
          firstSharedAt: t1,
          lastSharedAt: t1,
          sharedBy: meId,
          mentionCount: 1,
        },
        {
          ...prodDac,
          firstSharedAt: t2,
          lastSharedAt: t2,
          sharedBy: 'seller-nexus-audio',
          mentionCount: 1,
        },
      ],
    },
    {
      id: 'conv-auction-omega',
      channelType: CHAT_CHANNEL_TYPES.AUCTION,
      status: 'OPEN',
      storeId: 'store-horizon-horology',
      createdAt: t3,
      lastMessageAt: t3,
      unreadCount: 0,
      lastMessagePreview: 'Chào bạn, lô Omega 1968 có kèm giấy kiểm định máy từ thợ đồng hồ độc lập.',
      participants: [
        {
          userId: meId,
          role: CHAT_PARTICIPANT_ROLES.BUYER,
          name: meName,
          avatar: meAvatar,
          joinedAt: t3,
          lastReadAt: t3,
        },
        {
          userId: 'seller-horizon-horology',
          role: CHAT_PARTICIPANT_ROLES.SELLER,
          name: 'Horizon Horology',
          avatar: null,
          joinedAt: t3,
          lastReadAt: t3,
        },
      ],
      complaint: null,
      sharedItems: [
        {
          ...auctionOmega,
          firstSharedAt: t3,
          lastSharedAt: t3,
          sharedBy: meId,
          mentionCount: 1,
        },
      ],
    },
    {
      id: 'conv-complaint-dsp-8821',
      channelType: CHAT_CHANNEL_TYPES.COMPLAINT,
      status: 'UNDER_REVIEW',
      storeId: 'store-nexus-audio',
      createdAt: t3,
      lastMessageAt: t4,
      unreadCount: 1,
      lastMessagePreview: 'Quản trị viên đã tham gia đối soát vận đơn GHN và tạm giữ khoản ký quỹ.',
      participants: [
        {
          userId: meId,
          role: CHAT_PARTICIPANT_ROLES.BUYER,
          name: meName,
          avatar: meAvatar,
          joinedAt: t3,
          lastReadAt: t3,
        },
        {
          userId: 'seller-nexus-audio',
          role: CHAT_PARTICIPANT_ROLES.SELLER,
          name: 'Nexus Audio Lab',
          avatar: null,
          joinedAt: t3,
          lastReadAt: t4,
        },
        {
          userId: 'admin-mod-01',
          role: CHAT_PARTICIPANT_ROLES.ADMIN,
          name: 'Moderator Elena (Khiếu nại)',
          avatar: null,
          joinedAt: t4,
          lastReadAt: t4,
        },
      ],
      complaint: {
        disputeId: 'dsp-8821-uuid',
        disputeCode: 'DSP-8821',
        orderId: 'ORD-2026-8821',
        complaintType: 'NON_DELIVERY',
        complaintStatus: 'UNDER_REVIEW',
        targetItem: {
          ...prodSony,
          escrowAmount: 7490000,
        },
      },
      sharedItems: [
        {
          ...prodSony,
          firstSharedAt: t3,
          lastSharedAt: t3,
          sharedBy: meId,
          mentionCount: 1,
        },
      ],
    },
  ];

  const messages = {
    'conv-commerce-nexus-audio': [
      {
        id: 'msg-101',
        conversationId: 'conv-commerce-nexus-audio',
        senderId: meId,
        senderRole: CHAT_PARTICIPANT_ROLES.BUYER,
        senderName: meName,
        messageType: 'TEXT',
        content: 'Shop ơi, mẫu tai nghe Sony WH-1000XM5 này còn màu bạc và bảo hành chính hãng không ạ?',
        attachments: [],
        attachedItemSnapshot: prodSony,
        createdAt: t1,
        readAt: t2,
      },
      {
        id: 'msg-102',
        conversationId: 'conv-commerce-nexus-audio',
        senderId: 'seller-nexus-audio',
        senderRole: CHAT_PARTICIPANT_ROLES.SELLER,
        senderName: 'Nexus Audio Lab',
        messageType: 'TEXT',
        content: 'Dạ mẫu WH-1000XM5 bên em còn đủ màu đen và bạc, bảo hành 12 tháng chính hãng ạ. Anh có thể tham khảo thêm DAC FiiO K7 nếu nghe ở bàn làm việc nhé.',
        attachments: [],
        attachedItemSnapshot: prodDac,
        createdAt: t2,
        readAt: null,
      },
    ],
    'conv-auction-omega': [
      {
        id: 'msg-201',
        conversationId: 'conv-auction-omega',
        senderId: meId,
        senderRole: CHAT_PARTICIPANT_ROLES.BUYER,
        senderName: meName,
        messageType: 'TEXT',
        content: 'Cho mình hỏi phiên đấu giá Omega Seamaster 1968 có giấy kiểm định máy zin không?',
        attachments: [],
        attachedItemSnapshot: auctionOmega,
        createdAt: t3,
        readAt: t3,
      },
      {
        id: 'msg-202',
        conversationId: 'conv-auction-omega',
        senderId: 'seller-horizon-horology',
        senderRole: CHAT_PARTICIPANT_ROLES.SELLER,
        senderName: 'Horizon Horology',
        messageType: 'TEXT',
        content: 'Chào bạn, lô Omega 1968 có kèm giấy kiểm định máy từ thợ đồng hồ độc lập và bảo vệ ký quỹ NEXUS.',
        attachments: [],
        attachedItemSnapshot: null,
        createdAt: t3,
        readAt: t3,
      },
    ],
    'conv-complaint-dsp-8821': [
      {
        id: 'msg-301',
        conversationId: 'conv-complaint-dsp-8821',
        senderId: meId,
        senderRole: CHAT_PARTICIPANT_ROLES.BUYER,
        senderName: meName,
        messageType: 'TEXT',
        content: 'Đơn hàng báo đã giao nhưng mình chưa nhận được sản phẩm Sony WH-1000XM5, nhờ shop và admin kiểm tra giúp.',
        attachments: [],
        attachedItemSnapshot: prodSony,
        createdAt: t3,
        readAt: t4,
      },
      {
        id: 'msg-302',
        conversationId: 'conv-complaint-dsp-8821',
        senderId: 'admin-mod-01',
        senderRole: CHAT_PARTICIPANT_ROLES.ADMIN,
        senderName: 'Moderator Elena (Khiếu nại)',
        messageType: 'SYSTEM',
        content: 'Quản trị viên đã tham gia đối soát vận đơn GHN và tạm giữ khoản ký quỹ cho mã khiếu nại DSP-8821.',
        attachments: [],
        attachedItemSnapshot: null,
        createdAt: t4,
        readAt: null,
      },
    ],
  };

  return { conversations, messages };
};

const readMockStore = () => {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createSeedStore();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = createSeedStore();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.conversations)) {
      const seeded = createSeedStore();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    return parsed;
  } catch {
    return createSeedStore();
  }
};

const writeMockStore = (store) => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota issues
  }
};

export const resetMockChatStore = () => {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(STORAGE_KEY);
  }
};

const unwrapData = (res) => res?.data ?? res;

/**
 * Mở hoặc lấy hội thoại 1-1 theo ngữ cảnh (COMMERCE / AUCTION / COMPLAINT)
 */
export async function openOrGetConversation({
  channelType = CHAT_CHANNEL_TYPES.COMMERCE,
  sellerId,
  sellerName,
  sellerAvatar,
  storeId,
  disputeId,
  disputeCode,
  complaintInfo,
  attachedItem,
}) {
  try {
    const res = await request('/chat/conversations', {
      method: 'POST',
      body: JSON.stringify({
        channelType,
        targetSellerId: sellerId,
        storeId,
        disputeId,
        attachedItem: attachedItem
          ? {
              itemType: attachedItem.itemType,
              itemId: attachedItem.itemId,
              variantId: attachedItem.variantId,
            }
          : undefined,
      }),
    });
    return unwrapData(res);
  } catch (err) {
    if (!isBackendUnavailableError(err)) throw err;

    const store = readMockStore();
    const currentUser = getAuthUser();
    const meId = currentUser?.id || 'usr-current-buyer';
    const meName = currentUser?.fullName || currentUser?.name || 'Bạn';

    let existing = null;
    if (channelType === CHAT_CHANNEL_TYPES.COMPLAINT && (disputeId || disputeCode)) {
      existing = store.conversations.find(
        (c) =>
          c.channelType === CHAT_CHANNEL_TYPES.COMPLAINT &&
          ((disputeId && c.complaint?.disputeId === disputeId) ||
            (disputeCode && c.complaint?.disputeCode === disputeCode))
      );
    } else if (channelType === CHAT_CHANNEL_TYPES.AUCTION && attachedItem?.itemId) {
      existing = store.conversations.find(
        (c) =>
          c.channelType === CHAT_CHANNEL_TYPES.AUCTION &&
          c.sharedItems?.some((item) => item.itemId === attachedItem.itemId) &&
          (!sellerId || c.participants?.some((p) => p.userId === sellerId))
      );
    } else if (sellerId || storeId) {
      existing = store.conversations.find(
        (c) =>
          c.channelType === CHAT_CHANNEL_TYPES.COMMERCE &&
          ((sellerId && c.participants?.some((p) => p.userId === sellerId)) ||
            (storeId && c.storeId === storeId))
      );
    }

    if (existing) {
      return existing;
    }

    const createdTime = nowIso();
    const convId = `conv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const resolvedSellerId = sellerId || storeId || `seller-${Date.now()}`;
    const resolvedSellerName = sellerName || 'Cửa hàng NEXUS';

    const participants = [
      {
        userId: meId,
        role: CHAT_PARTICIPANT_ROLES.BUYER,
        name: meName,
        avatar: currentUser?.avatar || null,
        joinedAt: createdTime,
        lastReadAt: createdTime,
      },
      {
        userId: resolvedSellerId,
        role: CHAT_PARTICIPANT_ROLES.SELLER,
        name: resolvedSellerName,
        avatar: sellerAvatar || null,
        joinedAt: createdTime,
        lastReadAt: null,
      },
    ];

    if (channelType === CHAT_CHANNEL_TYPES.COMPLAINT) {
      participants.push({
        userId: 'admin-mod-01',
        role: CHAT_PARTICIPANT_ROLES.ADMIN,
        name: 'Quản trị viên Khiếu nại',
        avatar: null,
        joinedAt: createdTime,
        lastReadAt: null,
      });
    }

    const normalizedItem = attachedItem
      ? {
          itemType: attachedItem.itemType || 'PRODUCT',
          itemId: attachedItem.itemId || `item-${Date.now()}`,
          title: attachedItem.title || 'Sản phẩm NEXUS',
          thumbnail: attachedItem.thumbnail || null,
          price: attachedItem.price ?? null,
          currency: attachedItem.currency || 'VND',
          storeId: storeId || resolvedSellerId,
          url: attachedItem.url || null,
        }
      : null;

    const newConversation = {
      id: convId,
      channelType,
      status: channelType === CHAT_CHANNEL_TYPES.COMPLAINT ? 'UNDER_REVIEW' : 'OPEN',
      storeId: storeId || resolvedSellerId,
      createdAt: createdTime,
      lastMessageAt: createdTime,
      unreadCount: 0,
      lastMessagePreview:
        channelType === CHAT_CHANNEL_TYPES.COMPLAINT
          ? `Đã mở luồng khiếu nại ${disputeCode || ''}`.trim()
          : 'Bắt đầu cuộc trò chuyện mới',
      participants,
      complaint:
        channelType === CHAT_CHANNEL_TYPES.COMPLAINT
          ? {
              disputeId: disputeId || `dsp-${Date.now()}`,
              disputeCode: disputeCode || `DSP-${Math.floor(1000 + Math.random() * 9000)}`,
              orderId: complaintInfo?.orderId || null,
              complaintType: complaintInfo?.complaintType || 'OTHER',
              complaintStatus: complaintInfo?.complaintStatus || 'OPEN',
              targetItem: normalizedItem || complaintInfo?.targetItem || null,
            }
          : null,
      sharedItems: normalizedItem
        ? [
            {
              ...normalizedItem,
              firstSharedAt: createdTime,
              lastSharedAt: createdTime,
              sharedBy: meId,
              mentionCount: 1,
            },
          ]
        : [],
    };

    store.conversations = [newConversation, ...store.conversations];
    store.messages[convId] = [];
    writeMockStore(store);

    return newConversation;
  }
}

/**
 * Danh sách hội thoại (hỗ trợ lọc theo channelType, role, keyword)
 */
export async function getConversations({
  channelType = 'ALL',
  role = 'ALL',
  keyword = '',
  page = 0,
  size = 20,
} = {}) {
  const params = new URLSearchParams();
  if (channelType && channelType !== 'ALL') params.set('channelType', channelType);
  if (role && role !== 'ALL') params.set('role', role);
  if (keyword?.trim()) params.set('keyword', keyword.trim());
  params.set('page', String(page));
  params.set('size', String(size));

  try {
    const res = await request(`/chat/conversations?${params.toString()}`);
    const data = unwrapData(res);
    return Array.isArray(data) ? data : data?.content || [];
  } catch (err) {
    if (!isBackendUnavailableError(err)) throw err;

    const store = readMockStore();
    const q = keyword.trim().toLowerCase();
    return store.conversations
      .filter((conv) => {
        if (channelType && channelType !== 'ALL' && conv.channelType !== channelType) {
          return false;
        }
        if (!q) return true;
        const partnerHit = conv.participants?.some((p) =>
          p.name?.toLowerCase().includes(q)
        );
        const itemHit = conv.sharedItems?.some((item) =>
          item.title?.toLowerCase().includes(q)
        );
        const complaintHit =
          conv.complaint?.disputeCode?.toLowerCase().includes(q) ||
          conv.complaint?.targetItem?.title?.toLowerCase().includes(q);
        return partnerHit || itemHit || complaintHit;
      })
      .sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
  }
}

/**
 * Lấy lịch sử tin nhắn của một hội thoại
 */
export async function getConversationMessages(conversationId, { before, page = 0, size = 30 } = {}) {
  if (!conversationId) return [];
  const params = new URLSearchParams();
  if (before) params.set('before', before);
  params.set('page', String(page));
  params.set('size', String(size));

  try {
    const res = await request(`/chat/conversations/${conversationId}/messages?${params.toString()}`);
    const data = unwrapData(res);
    return Array.isArray(data) ? data : data?.content || [];
  } catch (err) {
    if (!isBackendUnavailableError(err)) throw err;
    const store = readMockStore();
    return store.messages[conversationId] || [];
  }
}

/**
 * Gửi tin nhắn (hỗ trợ text, attachments và đính kèm sản phẩm/đấu giá)
 */
export async function sendChatMessage(
  conversationId,
  { messageType = 'TEXT', content = '', attachments = [], attachedItem = null, clientMessageId } = {}
) {
  if (!conversationId) throw new Error('Thiếu conversationId');

  try {
    const res = await request(`/chat/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        messageType,
        content,
        attachments,
        attachedItem: attachedItem
          ? {
              itemType: attachedItem.itemType,
              itemId: attachedItem.itemId,
              variantId: attachedItem.variantId,
            }
          : undefined,
        clientMessageId: clientMessageId || `${Date.now()}`,
      }),
    });
    return unwrapData(res);
  } catch (err) {
    if (!isBackendUnavailableError(err)) throw err;

    const store = readMockStore();
    const currentUser = getAuthUser();
    const meId = currentUser?.id || 'usr-current-buyer';
    const meName = currentUser?.fullName || currentUser?.name || 'Bạn';
    const sentAt = nowIso();

    const newMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      conversationId,
      senderId: meId,
      senderRole:
        currentUser?.role === 'SELLER'
          ? CHAT_PARTICIPANT_ROLES.SELLER
          : currentUser?.role === 'ADMIN'
            ? CHAT_PARTICIPANT_ROLES.ADMIN
            : CHAT_PARTICIPANT_ROLES.BUYER,
      senderName: meName,
      messageType,
      content: content.trim(),
      attachments: Array.isArray(attachments) ? attachments : [],
      attachedItemSnapshot: attachedItem
        ? {
            itemType: attachedItem.itemType || 'PRODUCT',
            itemId: attachedItem.itemId,
            title: attachedItem.title,
            thumbnail: attachedItem.thumbnail || null,
            price: attachedItem.price ?? null,
            currency: attachedItem.currency || 'VND',
            storeId: attachedItem.storeId || null,
            url: attachedItem.url || null,
          }
        : null,
      createdAt: sentAt,
      readAt: null,
    };

    const existingList = store.messages[conversationId] || [];
    store.messages[conversationId] = [...existingList, newMessage];

    store.conversations = store.conversations.map((conv) => {
      if (conv.id !== conversationId) return conv;

      let nextSharedItems = Array.isArray(conv.sharedItems) ? [...conv.sharedItems] : [];
      if (newMessage.attachedItemSnapshot) {
        const snap = newMessage.attachedItemSnapshot;
        const idx = nextSharedItems.findIndex(
          (it) => it.itemId === snap.itemId && it.itemType === snap.itemType
        );
        if (idx >= 0) {
          nextSharedItems[idx] = {
            ...nextSharedItems[idx],
            ...snap,
            lastSharedAt: sentAt,
            mentionCount: (nextSharedItems[idx].mentionCount || 1) + 1,
          };
        } else {
          nextSharedItems = [
            {
              ...snap,
              firstSharedAt: sentAt,
              lastSharedAt: sentAt,
              sharedBy: meId,
              mentionCount: 1,
            },
            ...nextSharedItems,
          ];
        }
      }

      return {
        ...conv,
        lastMessageAt: sentAt,
        lastMessagePreview:
          newMessage.content ||
          (newMessage.attachedItemSnapshot
            ? `[Đã gửi] ${newMessage.attachedItemSnapshot.title}`
            : '[Tin nhắn mới]'),
        sharedItems: nextSharedItems,
      };
    });

    writeMockStore(store);
    return newMessage;
  }
}

/**
 * Lấy danh sách các sản phẩm / phiên đấu giá đã gửi trong đoạn chat
 */
export async function getConversationSharedItems(conversationId) {
  if (!conversationId) return [];
  try {
    const res = await request(`/chat/conversations/${conversationId}/items`);
    const data = unwrapData(res);
    return Array.isArray(data) ? data : data?.items || [];
  } catch (err) {
    if (!isBackendUnavailableError(err)) throw err;
    const store = readMockStore();
    const conv = store.conversations.find((c) => c.id === conversationId);
    return conv?.sharedItems || [];
  }
}

/**
 * Đánh dấu đã đọc hội thoại
 */
export async function markConversationRead(conversationId, lastReadMessageId = null) {
  if (!conversationId) return null;
  try {
    const res = await request(`/chat/conversations/${conversationId}/read`, {
      method: 'PATCH',
      body: JSON.stringify({ lastReadMessageId }),
    });
    return unwrapData(res);
  } catch (err) {
    if (!isBackendUnavailableError(err)) throw err;
    const store = readMockStore();
    const readTime = nowIso();
    const currentUser = getAuthUser();
    const meId = currentUser?.id || 'usr-current-buyer';

    store.conversations = store.conversations.map((conv) => {
      if (conv.id !== conversationId) return conv;
      return {
        ...conv,
        unreadCount: 0,
        participants: (conv.participants || []).map((p) =>
          p.userId === meId ? { ...p, lastReadAt: readTime } : p
        ),
      };
    });
    writeMockStore(store);
    return { conversationId, readAt: readTime };
  }
}

/**
 * Tổng số tin nhắn chưa đọc
 */
export async function getChatUnreadCount({ role = 'ALL' } = {}) {
  const params = new URLSearchParams();
  if (role && role !== 'ALL') params.set('role', role);

  try {
    const res = await request(`/chat/unread-count?${params.toString()}`);
    const data = unwrapData(res);
    return Number(data?.totalUnread ?? data ?? 0);
  } catch (err) {
    if (!isBackendUnavailableError(err)) throw err;
    const store = readMockStore();
    return store.conversations.reduce((sum, c) => sum + Number(c.unreadCount || 0), 0);
  }
}

