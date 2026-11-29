import { getAccessToken, request } from './client';
import { toAuctionPath } from '../utils/productSlug';
import { normalizeImagesForUpload } from '../utils/imageUpload';

export const CHAT_CHANNEL_TYPES = {
  COMMERCE: 'COMMERCE',
  AUCTION: 'AUCTION',
  COMPLAINT: 'COMPLAINT',
};

export const CHAT_PARTICIPANT_ROLES = {
  BUYER: 'BUYER',
  SELLER: 'SELLER',
  ADMIN: 'ADMIN',
  MODERATOR: 'MODERATOR',
};

const unwrapData = (res) => res?.data ?? res;

export function normalizeParticipant(p) {
  if (!p) return null;
  return {
    ...p,
    name: p.name || p.displayName || 'Người dùng NEXUS',
    avatar: p.avatar || p.avatarUrl || null,
  };
}

export function normalizeAttachedItemSnapshot(
  snap,
  fallbackType = 'PRODUCT',
  fallbackId = null,
  fallbackVariantId = null
) {
  if (!snap) return null;
  const itemType = snap.itemType || (snap.auctionId ? 'AUCTION' : fallbackType || 'PRODUCT');
  const itemId = snap.itemId || snap.productId || snap.auctionId || fallbackId;
  const variantId = snap.variantId || fallbackVariantId || null;
  const title = snap.title || snap.productName || snap.itemTitle || 'Sản phẩm NEXUS';
  const thumbnail = snap.thumbnail || snap.imageUrl || null;
  const price =
    snap.price ?? snap.currentPrice ?? snap.startingPrice ?? snap.buyNowPrice ?? null;
  const currency = snap.currency || 'VND';
  const storeId = snap.storeId || snap.sellerId || null;
  const url =
    snap.url ||
    (itemId
      ? itemType === 'AUCTION'
        ? toAuctionPath({
            id: itemId,
            slug: snap.slug || snap.auctionSlug || snap.auction_slug,
          })
        : `/products/${itemId}`
      : null);

  return {
    ...snap,
    itemType,
    itemId,
    variantId,
    title,
    thumbnail,
    price,
    currency,
    storeId,
    url,
  };
}

export function normalizeSharedItem(item) {
  if (!item) return null;
  const snap = normalizeAttachedItemSnapshot(
    item.itemSnapshot || item,
    item.itemType,
    item.itemId,
    item.variantId
  );
  return {
    ...snap,
    firstSharedAt: item.firstSharedAt || null,
    lastSharedAt: item.lastSharedAt || null,
    sharedBy: item.sharedBy || null,
    firstSharedBy: item.firstSharedBy || null,
    mentionCount: item.mentionCount ?? item.shareCount ?? 1,
  };
}

function normalizeComplaint(conv) {
  if (conv?.complaint) return conv.complaint;
  const raw = conv?.complaintDetail || conv?.complaintSummary;
  if (!raw) return null;
  return {
    disputeId: raw.disputeId || null,
    disputeCode: raw.disputeCode || '',
    orderId: raw.orderId || null,
    complaintType: raw.reasonTitle || raw.complaintType || 'DISPUTE',
    complaintStatus: raw.status || 'OPEN',
    targetItem: raw.itemTitle ? { title: raw.itemTitle } : null,
  };
}

export function normalizeConversation(conv) {
  if (!conv) return null;
  const id = conv.id || conv.conversationId;
  const participants = Array.isArray(conv.participants)
    ? conv.participants.map(normalizeParticipant).filter(Boolean)
    : [];
  const complaint = normalizeComplaint(conv);
  const sharedItems = Array.isArray(conv.sharedItems)
    ? conv.sharedItems.map(normalizeSharedItem).filter(Boolean)
    : [];

  return {
    ...conv,
    id,
    conversationId: id,
    participants,
    complaint,
    sharedItems,
    unreadCount: Number(conv.unreadCount || 0),
  };
}

function parseTimestampMicros(isoOrDate) {
  if (!isoOrDate) return 0;
  const ms = new Date(isoOrDate).getTime();
  if (!Number.isFinite(ms)) return 0;
  // Preserve sub-millisecond digits from ISO strings (e.g. .123456Z) when available
  const match = typeof isoOrDate === 'string' ? isoOrDate.match(/\.(\d{1,9})/) : null;
  if (!match) return ms * 1000;
  const frac = match[1].padEnd(6, '0').slice(3, 6);
  return ms * 1000 + Number(frac);
}

export function compareChatMessages(a, b) {
  if (!a && !b) return 0;
  if (!a) return -1;
  if (!b) return 1;

  const aPending = Boolean(a._optimisticStatus);
  const bPending = Boolean(b._optimisticStatus);
  if (aPending !== bPending) {
    return aPending ? 1 : -1;
  }

  const aSeq = a.seq != null && Number.isFinite(Number(a.seq)) && Number(a.seq) > 0 ? Number(a.seq) : null;
  const bSeq = b.seq != null && Number.isFinite(Number(b.seq)) && Number(b.seq) > 0 ? Number(b.seq) : null;
  if (aSeq !== null && bSeq !== null && aSeq !== bSeq) {
    return aSeq - bSeq;
  }

  const aTime = parseTimestampMicros(a.createdAt);
  const bTime = parseTimestampMicros(b.createdAt);
  if (aTime !== bTime) {
    return aTime - bTime;
  }

  const aKey = String(a.id || a.messageId || a.clientMessageId || '');
  const bKey = String(b.id || b.messageId || b.clientMessageId || '');
  return aKey.localeCompare(bKey);
}

export function normalizeChatMessage(msg, participants = []) {
  if (!msg) return null;
  const id = msg.id || msg.messageId;
  const seq =
    msg.seq != null && Number.isFinite(Number(msg.seq))
      ? Number(msg.seq)
      : msg.sequenceNumber != null && Number.isFinite(Number(msg.sequenceNumber))
        ? Number(msg.sequenceNumber)
        : null;
  const participant = Array.isArray(participants)
    ? participants.find((p) => p.userId === msg.senderId)
    : null;
  const senderName =
    msg.senderName ||
    participant?.name ||
    participant?.displayName ||
    (msg.senderRole === 'SYSTEM'
      ? 'Hệ thống'
      : msg.senderRole === CHAT_PARTICIPANT_ROLES.SELLER
        ? 'Người bán'
        : msg.senderRole === CHAT_PARTICIPANT_ROLES.ADMIN ||
          msg.senderRole === CHAT_PARTICIPANT_ROLES.MODERATOR
          ? 'Quản trị viên'
          : 'Người dùng');

  return {
    ...msg,
    id,
    messageId: id,
    seq,
    senderName,
    attachments: Array.isArray(msg.attachments) ? msg.attachments : [],
    attachedItemSnapshot: msg.attachedItemSnapshot
      ? normalizeAttachedItemSnapshot(msg.attachedItemSnapshot)
      : null,
  };
}

/**
 * Mở hoặc lấy hội thoại 1-1 theo ngữ cảnh (COMMERCE / AUCTION / COMPLAINT)
 */
export async function openOrGetConversation({
  channelType = CHAT_CHANNEL_TYPES.COMMERCE,
  sellerId,
  disputeId,
  disputeCode,
  attachedItem,
}) {
  const res = await request('/chat/conversations', {
    method: 'POST',
    body: JSON.stringify({
      channelType,
      targetSellerId: sellerId || undefined,
      disputeId: disputeId || disputeCode || undefined,
      attachedItem: attachedItem
        ? {
          itemType: attachedItem.itemType,
          itemId: attachedItem.itemId,
          variantId: attachedItem.variantId || undefined,
        }
        : undefined,
    }),
  });
  return normalizeConversation(unwrapData(res));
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

  const res = await request(`/chat/conversations?${params.toString()}`, { noCache: true });
  const data = unwrapData(res);
  const items = Array.isArray(data) ? data : data?.items || data?.content || [];
  return items.map(normalizeConversation).filter(Boolean);
}

/**
 * Lấy một trang lịch sử tin nhắn kèm cursor phân trang (Backend trả DESC, FE sắp xếp lại ASC)
 */
export async function getConversationMessagesPage(conversationId, { before, size = 10 } = {}) {
  if (!conversationId) return { items: [], nextCursor: null, hasMore: false };
  const params = new URLSearchParams();
  if (before) params.set('before', before);
  params.set('size', String(size));

  const res = await request(
    `/chat/conversations/${conversationId}/messages?${params.toString()}`,
    { noCache: true }
  );
  const data = unwrapData(res);
  const rawItems = Array.isArray(data) ? data : data?.items || data?.content || [];
  const items = rawItems
    .map((m) => normalizeChatMessage(m))
    .filter(Boolean)
    .sort(compareChatMessages);

  return {
    items,
    nextCursor: data?.nextCursor || null,
    hasMore: Boolean(data?.hasMore),
  };
}

/**
 * Lấy lịch sử tin nhắn của một hội thoại (mặc định 10 tin gần nhất)
 */
export async function getConversationMessages(conversationId, { before, size = 10 } = {}) {
  const page = await getConversationMessagesPage(conversationId, { before, size });
  return page.items;
}

/**
 * Gửi tin nhắn (hỗ trợ text, attachments và đính kèm sản phẩm/đấu giá)
 */
export async function sendChatMessage(
  conversationId,
  { messageType = 'TEXT', content = '', attachments = [], attachedItem = null, clientMessageId } = {}
) {
  if (!conversationId) throw new Error('Thiếu conversationId');

  const resolvedMessageType =
    messageType && messageType !== 'TEXT'
      ? messageType
      : attachments?.length > 0
        ? 'IMAGE'
        : attachedItem
          ? 'ITEM_SHARE'
          : 'TEXT';

  const res = await request(`/chat/conversations/${conversationId}/messages`, {
    method: 'POST',
    body: JSON.stringify({
      messageType: resolvedMessageType,
      content: content || undefined,
      attachments:
        Array.isArray(attachments) && attachments.length > 0
          ? attachments.map((att) => ({
            attachmentToken: att.attachmentToken,
            fileName: att.fileName,
          }))
          : undefined,
      attachedItem: attachedItem
        ? {
          itemType: attachedItem.itemType,
          itemId: attachedItem.itemId,
          variantId: attachedItem.variantId || undefined,
        }
        : undefined,
      clientMessageId:
        clientMessageId || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    }),
  });
  return normalizeChatMessage(unwrapData(res));
}

/**
 * Lấy danh sách các sản phẩm / phiên đấu giá đã gửi trong đoạn chat
 */
export async function getConversationSharedItems(conversationId) {
  if (!conversationId) return [];
  const res = await request(`/chat/conversations/${conversationId}/items`, { noCache: true });
  const data = unwrapData(res);
  const items = Array.isArray(data) ? data : data?.items || [];
  return items.map(normalizeSharedItem).filter(Boolean);
}

/**
 * Đánh dấu đã đọc hội thoại
 */
export async function markConversationRead(conversationId, lastReadMessageId = null) {
  if (!conversationId) return null;
  const res = await request(`/chat/conversations/${conversationId}/read`, {
    method: 'PATCH',
    body: JSON.stringify({ lastReadMessageId }),
  });
  return unwrapData(res);
}

/**
 * Tải lên tệp ảnh đính kèm (1..6 ảnh JPEG/PNG/WEBP, <= 10MB)
 */
export async function uploadChatAttachments(conversationId, files) {
  if (!conversationId) throw new Error('Thiếu conversationId');
  const fileList = Array.from(files || []).slice(0, 6);
  if (fileList.length === 0) return [];

  const normalizedFiles = await normalizeImagesForUpload(fileList, {
    maxSizeBytes: 10 * 1024 * 1024,
  });

  const formData = new FormData();
  normalizedFiles.forEach((file) => {
    formData.append('files', file);
  });

  const res = await request(`/chat/conversations/${conversationId}/attachments`, {
    method: 'POST',
    body: formData,
  });
  const data = unwrapData(res);
  return Array.isArray(data) ? data : [];
}

/**
 * Tải ảnh đính kèm có bảo mật Bearer JWT trả về Blob URL
 */
export async function fetchAuthenticatedAttachmentUrl(fileUrl) {
  if (!fileUrl) return null;
  if (fileUrl.startsWith('blob:') || fileUrl.startsWith('data:') || fileUrl.startsWith('http')) {
    if (!fileUrl.includes('/api/v1/chat/')) return fileUrl;
  }

  const token = getAccessToken();
  const response = await fetch(fileUrl, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: 'omit',
  });
  if (!response.ok) {
    throw new Error(`Không thể tải ảnh đính kèm (${response.status})`);
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

/**
 * Tổng số tin nhắn chưa đọc (tính từ danh sách hội thoại)
 */
export async function getChatUnreadCount({ role = 'ALL' } = {}) {
  const list = await getConversations({ channelType: 'ALL', role, page: 0, size: 50 });
  return list.reduce((sum, c) => sum + Number(c.unreadCount || 0), 0);
}
