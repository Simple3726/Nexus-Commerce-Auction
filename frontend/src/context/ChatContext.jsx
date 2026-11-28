import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Client } from '@stomp/stompjs';
import {
  CHAT_CHANNEL_TYPES,
  compareChatMessages,
  getChatUnreadCount,
  getConversationMessagesPage,
  getConversations,
  getConversationSharedItems,
  markConversationRead,
  normalizeAttachedItemSnapshot,
  normalizeChatMessage,
  openOrGetConversation,
  sendChatMessage,
  uploadChatAttachments,
} from '../api/chat';
import { notificationApi } from '../api/notification';
import { getAccessToken } from '../api/client';
import { getAuthUser } from '../utils/auth';

const ChatContext = createContext(null);

function upsertChatMessage(existing, incoming) {
  if (!incoming) return existing;
  const list = Array.isArray(existing) ? existing : [];
  const idx = list.findIndex(
    (m) =>
      (incoming.id && m.id === incoming.id) ||
      (incoming.clientMessageId && m.clientMessageId === incoming.clientMessageId)
  );
  if (idx === -1) {
    return [...list, incoming].sort(compareChatMessages);
  }
  const previous = list[idx];
  const next = [...list];
  next[idx] = { ...incoming, _optimisticStatus: undefined, _errorText: undefined };
  if (previous?._optimisticStatus && Array.isArray(previous.attachments)) {
    previous.attachments.forEach((att) => {
      if (att?.fileUrl && att.fileUrl.startsWith('blob:') && typeof URL !== 'undefined') {
        URL.revokeObjectURL(att.fileUrl);
      }
    });
  }
  return next.sort(compareChatMessages);
}

function mergeChatMessages(existing, incomingList) {
  let merged = Array.isArray(existing) ? [...existing] : [];
  (Array.isArray(incomingList) ? incomingList : []).forEach((msg) => {
    merged = upsertChatMessage(merged, msg);
  });
  return merged.sort(compareChatMessages);
}

const checkIsAuthenticated = () => Boolean(getAccessToken());

const SESSION_CHATTED_KEY = 'nexus_session_chatted_conv_ids';

const getInitialSessionChattedIds = () => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem(SESSION_CHATTED_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const NOOP_CHAT_CONTEXT = {
  isAuthenticated: false,
  isOpen: false,
  isMinimized: false,
  isLoadingList: false,
  isLoadingMessages: false,
  isLoadingMoreMessages: false,
  hasMoreMessages: false,
  isSending: false,
  conversations: [],
  recentChattedIds: [],
  activeConversation: null,
  activeConversationId: null,
  messages: [],
  sharedItems: [],
  totalUnread: 0,
  channelFilter: 'ALL',
  searchKeyword: '',
  pendingAttachedItem: null,
  error: null,
  setIsOpen: () => {},
  setIsMinimized: () => {},
  markConversationAsChatted: () => {},
  setChannelFilter: () => {},
  setSearchKeyword: () => {},
  setPendingAttachedItem: () => {},
  clearPendingAttachedItem: () => {},
  openInbox: async () => {},
  openChat: async () => null,
  selectConversation: async () => {},
  loadOlderMessages: async () => [],
  sendMessage: async () => null,
  refreshConversations: async () => {},
  closeChat: () => {},
};

export function ChatProvider({ children }) {
  const [isAuthenticated, setIsAuthenticated] = useState(() => checkIsAuthenticated());
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isLoadingList, setIsLoadingList] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [recentChattedIds, setRecentChattedIds] = useState(() => getInitialSessionChattedIds());
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messagesByConvId, setMessagesByConvId] = useState({});
  const [messagePaginationByConvId, setMessagePaginationByConvId] = useState({});
  const [sharedItemsByConvId, setSharedItemsByConvId] = useState({});
  const [totalUnread, setTotalUnread] = useState(0);
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [pendingAttachedItem, setPendingAttachedItem] = useState(null);
  const [error, setError] = useState(null);
  const [isWsConnected, setIsWsConnected] = useState(false);

  const activeConversationIdRef = useRef(activeConversationId);
  const isOpenRef = useRef(isOpen);
  const isMinimizedRef = useRef(isMinimized);
  const conversationsRef = useRef(conversations);
  const messagePaginationRef = useRef(messagePaginationByConvId);
  const resolvingConvPromisesRef = useRef({});
  const stompClientRef = useRef(null);
  const selectSeqRef = useRef(0);
  const sendQueueRef = useRef({});
  const pendingSendCountRef = useRef(0);

  useEffect(() => {
    messagePaginationRef.current = messagePaginationByConvId;
  }, [messagePaginationByConvId]);

  useEffect(() => {
    activeConversationIdRef.current = activeConversationId;
  }, [activeConversationId]);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    isMinimizedRef.current = isMinimized;
  }, [isMinimized]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  const markConversationAsChatted = useCallback((convId) => {
    if (!convId) return;
    setRecentChattedIds((prev) => {
      if (prev.includes(convId)) return prev;
      const next = [...prev, convId];
      if (typeof window !== 'undefined') {
        try {
          sessionStorage.setItem(SESSION_CHATTED_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const syncAuth = () => {
      const authed = checkIsAuthenticated();
      setIsAuthenticated(authed);
      if (!authed) {
        setIsOpen(false);
        setIsMinimized(false);
        setConversations([]);
        setRecentChattedIds([]);
        if (typeof window !== 'undefined') {
          try {
            sessionStorage.removeItem(SESSION_CHATTED_KEY);
          } catch {
            // ignore
          }
        }
        setActiveConversationId(null);
        setMessagesByConvId({});
        setMessagePaginationByConvId({});
        setSharedItemsByConvId({});
        setTotalUnread(0);
        setPendingAttachedItem(null);
        setError(null);
      }
    };
    window.addEventListener('nexus_auth_changed', syncAuth);
    window.addEventListener('nexus_user_updated', syncAuth);
    window.addEventListener('storage', syncAuth);
    return () => {
      window.removeEventListener('nexus_auth_changed', syncAuth);
      window.removeEventListener('nexus_user_updated', syncAuth);
      window.removeEventListener('storage', syncAuth);
    };
  }, []);

  const refreshUnreadCount = useCallback(async (role = roleFilter) => {
    if (!checkIsAuthenticated()) {
      setTotalUnread(0);
      return;
    }
    try {
      const count = await getChatUnreadCount({ role });
      setTotalUnread(Number.isFinite(count) ? count : 0);
    } catch {
      // keep previous count
    }
  }, [roleFilter]);

  const refreshConversations = useCallback(
    async ({ channelType = channelFilter, role = roleFilter, keyword = searchKeyword } = {}) => {
      if (!checkIsAuthenticated()) return;
      setIsLoadingList(true);
      setError(null);
      try {
        const list = await getConversations({ channelType, role, keyword });
        setConversations(Array.isArray(list) ? list : []);
        const unreadSum = (Array.isArray(list) ? list : []).reduce(
          (acc, c) => acc + Number(c.unreadCount || 0),
          0
        );
        if (channelType === 'ALL' && !keyword) {
          setTotalUnread(unreadSum);
        }
      } catch (err) {
        if (err?.status === 401) {
          setError('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
        } else {
          setError(err?.message || 'Không thể tải danh sách hội thoại.');
        }
      } finally {
        setIsLoadingList(false);
      }
    },
    [channelFilter, roleFilter, searchKeyword]
  );

  useEffect(() => {
    let active = true;
    if (isAuthenticated) {
      getChatUnreadCount({ role: 'ALL' })
        .then((count) => {
          if (active) {
            setTotalUnread(Number.isFinite(count) ? count : 0);
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    let active = true;
    if (!isAuthenticated || !isOpen) return undefined;
    getConversations({ channelType: channelFilter, role: roleFilter, keyword: searchKeyword })
      .then((list) => {
        if (!active) return;
        const normalized = Array.isArray(list) ? list : [];
        setConversations(normalized);
        const unreadSum = normalized.reduce((acc, c) => acc + Number(c.unreadCount || 0), 0);
        if (channelFilter === 'ALL' && !searchKeyword) {
          setTotalUnread(unreadSum);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Không thể tải danh sách hội thoại.');
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated, isOpen, channelFilter, roleFilter, searchKeyword]);

  // Real-time STOMP WebSocket subscription for chat messages and read receipts
  useEffect(() => {
    if (!isAuthenticated || typeof window === 'undefined' || typeof WebSocket === 'undefined') {
      if (stompClientRef.current) {
        stompClientRef.current.deactivate();
        stompClientRef.current = null;
      }
      return undefined;
    }

    const token = getAccessToken();
    if (!token) return undefined;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const currentUserId = getAuthUser()?.id;

    const client = new Client({
      brokerURL: wsUrl,
      reconnectDelay: 10000,
      heartbeatIncoming: 4000,
      heartbeatOutgoing: 4000,
      beforeConnect: () => {
        client.connectHeaders = {};
        return notificationApi
          .getWsTicket()
          .then((res) => {
            const ticket = res?.data?.ticket || res?.ticket;
            if (ticket) {
              client.connectHeaders = { Authorization: `Bearer ${ticket}` };
            }
          })
          .catch(() => {
            client.connectHeaders = {};
          });
      },
      onConnect: () => {
        setIsWsConnected(true);
        client.subscribe('/user/queue/chat.messages', (frame) => {
          try {
            const event = JSON.parse(frame.body);
            const convId = event.conversationId;
            if (!convId) return;

            const matchedConv = conversationsRef.current.find((c) => c.id === convId);
            const normalizedMsg = normalizeChatMessage(event, matchedConv?.participants || []);
            if (!normalizedMsg) return;

            setMessagesByConvId((prev) => ({
              ...prev,
              [convId]: upsertChatMessage(prev[convId] || [], normalizedMsg),
            }));

            const isViewingNow =
              isOpenRef.current &&
              !isMinimizedRef.current &&
              activeConversationIdRef.current === convId;
            const isFromMe = currentUserId && normalizedMsg.senderId === currentUserId;

            if (isViewingNow && !isFromMe) {
              markConversationRead(convId, normalizedMsg.id).catch(() => {});
            }

            if (!matchedConv) {
              getConversations({ channelType: 'ALL', role: 'ALL', keyword: '' })
                .then((list) => {
                  const normalizedList = Array.isArray(list) ? list : [];
                  setConversations(normalizedList);
                  const unreadSum = normalizedList.reduce(
                    (acc, c) => acc + Number(c.unreadCount || 0),
                    0
                  );
                  setTotalUnread(unreadSum);
                })
                .catch(() => {});
              return;
            }

            setConversations((prev) => {
              const exists = prev.some((c) => c.id === convId);
              if (!exists) return prev;
              return prev
                .map((c) => {
                  if (c.id !== convId) return c;
                  const nextUnread =
                    isViewingNow || isFromMe ? c.unreadCount : Number(c.unreadCount || 0) + 1;
                  return {
                    ...c,
                    lastMessageAt: normalizedMsg.createdAt || c.lastMessageAt,
                    lastMessagePreview:
                      normalizedMsg.content ||
                      (normalizedMsg.attachedItemSnapshot
                        ? `[Sản phẩm] ${normalizedMsg.attachedItemSnapshot.title}`
                        : normalizedMsg.attachments?.length > 0
                          ? '[Hình ảnh]'
                          : c.lastMessagePreview),
                    unreadCount: nextUnread,
                  };
                })
                .sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
            });

            if (!isViewingNow && !isFromMe) {
              setTotalUnread((prev) => prev + 1);
            }
          } catch {
            // ignore malformed frame
          }
        });

        client.subscribe('/user/queue/chat.read', (frame) => {
          try {
            const event = JSON.parse(frame.body);
            const { conversationId, userId, lastReadAt } = event || {};
            if (!conversationId || !userId) return;
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id !== conversationId) return c;
                return {
                  ...c,
                  participants: (c.participants || []).map((p) =>
                    p.userId === userId ? { ...p, lastReadAt: lastReadAt || p.lastReadAt } : p
                  ),
                };
              })
            );
          } catch {
            // ignore malformed frame
          }
        });
      },
      onDisconnect: () => {
        setIsWsConnected(false);
      },
      onWebSocketClose: () => {
        setIsWsConnected(false);
      },
      onStompError: () => {
        setIsWsConnected(false);
      },
    });

    client.activate();
    stompClientRef.current = client;

    return () => {
      setIsWsConnected(false);
      client.deactivate();
      stompClientRef.current = null;
    };
  }, [isAuthenticated]);

  // Fallback sync when STOMP WebSocket is unavailable (e.g. Redis offline in local dev)
  useEffect(() => {
    if (
      !isAuthenticated ||
      isWsConnected ||
      typeof window === 'undefined' ||
      import.meta.env?.MODE === 'test'
    ) {
      return undefined;
    }

    let cancelled = false;
    const pollMs = isOpen && !isMinimized ? 3000 : 10000;

    const syncNow = async () => {
      if (cancelled || !checkIsAuthenticated()) return;
      try {
        const list = await getConversations({
          channelType: channelFilter,
          role: roleFilter,
          keyword: searchKeyword,
        });
        if (cancelled) return;
        const normalizedList = Array.isArray(list) ? list : [];
        setConversations((prev) => {
          const optimisticOnly = prev.filter((c) => c._isOptimistic);
          return [...optimisticOnly, ...normalizedList];
        });
        if (channelFilter === 'ALL' && !searchKeyword) {
          setTotalUnread(
            normalizedList.reduce((acc, c) => acc + Number(c.unreadCount || 0), 0)
          );
        }

        const currConvId = activeConversationIdRef.current;
        if (
          isOpenRef.current &&
          !isMinimizedRef.current &&
          currConvId &&
          !String(currConvId).startsWith('temp-conv-')
        ) {
          const [msgPage, items] = await Promise.all([
            getConversationMessagesPage(currConvId, { size: 10 }),
            getConversationSharedItems(currConvId),
          ]);
          if (cancelled) return;
          const serverMsgs = Array.isArray(msgPage?.items) ? msgPage.items : [];
          setMessagesByConvId((prev) => ({
            ...prev,
            [currConvId]: mergeChatMessages(prev[currConvId] || [], serverMsgs),
          }));
          setMessagePaginationByConvId((prev) => {
            if (prev[currConvId]?.nextCursor) return prev;
            return {
              ...prev,
              [currConvId]: {
                nextCursor: msgPage?.nextCursor || null,
                hasMore: Boolean(msgPage?.hasMore),
                isLoadingMore: false,
              },
            };
          });
          setSharedItemsByConvId((prev) => ({
            ...prev,
            [currConvId]: Array.isArray(items) ? items : [],
          }));
        }
      } catch {
        // ignore transient polling failures
      }
    };

    const timer = setInterval(syncNow, pollMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isAuthenticated, isWsConnected, isOpen, isMinimized, channelFilter, roleFilter, searchKeyword]);

  const selectConversation = useCallback(
    async (conversationId) => {
      if (!conversationId) return [];
      const requestSeq = ++selectSeqRef.current;
      setActiveConversationId(conversationId);
      markConversationAsChatted(conversationId);
      setIsLoadingMessages(true);
      setError(null);
      try {
        const [msgPage, items] = await Promise.all([
          getConversationMessagesPage(conversationId, { size: 10 }),
          getConversationSharedItems(conversationId),
        ]);
        const normalizedMsgs = Array.isArray(msgPage?.items) ? msgPage.items : [];
        setMessagesByConvId((prev) => ({
          ...prev,
          [conversationId]: mergeChatMessages(prev[conversationId] || [], normalizedMsgs),
        }));
        setMessagePaginationByConvId((prev) => ({
          ...prev,
          [conversationId]: {
            nextCursor: msgPage?.nextCursor || null,
            hasMore: Boolean(msgPage?.hasMore),
            isLoadingMore: false,
          },
        }));
        setSharedItemsByConvId((prev) => ({
          ...prev,
          [conversationId]: Array.isArray(items) ? items : [],
        }));
        if (requestSeq !== selectSeqRef.current) {
          return normalizedMsgs;
        }
        await markConversationRead(conversationId);
        setConversations((prev) =>
          prev.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c))
        );
        refreshUnreadCount(roleFilter);
        return normalizedMsgs;
      } catch (err) {
        if (requestSeq === selectSeqRef.current) {
          setError(err?.message || 'Không thể tải nội dung đoạn chat.');
        }
        return [];
      } finally {
        if (requestSeq === selectSeqRef.current) {
          setIsLoadingMessages(false);
        }
      }
    },
    [markConversationAsChatted, refreshUnreadCount, roleFilter]
  );

  const loadOlderMessages = useCallback(async () => {
    const convId = activeConversationIdRef.current;
    if (!convId || String(convId).startsWith('temp-conv-')) return [];
    const meta = messagePaginationRef.current[convId];
    if (!meta?.hasMore || !meta?.nextCursor || meta?.isLoadingMore) return [];

    setMessagePaginationByConvId((prev) => ({
      ...prev,
      [convId]: { ...prev[convId], isLoadingMore: true },
    }));

    try {
      const msgPage = await getConversationMessagesPage(convId, {
        before: meta.nextCursor,
        size: 10,
      });
      const olderItems = Array.isArray(msgPage?.items) ? msgPage.items : [];
      setMessagesByConvId((prev) => ({
        ...prev,
        [convId]: mergeChatMessages(prev[convId] || [], olderItems),
      }));
      setMessagePaginationByConvId((prev) => ({
        ...prev,
        [convId]: {
          nextCursor: msgPage?.nextCursor || null,
          hasMore: Boolean(msgPage?.hasMore),
          isLoadingMore: false,
        },
      }));
      return olderItems;
    } catch {
      setMessagePaginationByConvId((prev) => ({
        ...prev,
        [convId]: { ...prev[convId], isLoadingMore: false },
      }));
      return [];
    }
  }, []);

  const redirectToLogin = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (window.nexusNavigate) {
      window.nexusNavigate('/login');
    } else {
      window.history.pushState({}, '', '/login');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  }, []);

  const openInbox = useCallback(
    async ({ channelType = 'ALL', role = 'ALL' } = {}) => {
      if (!checkIsAuthenticated()) {
        redirectToLogin();
        return;
      }
      setChannelFilter(channelType);
      setRoleFilter(role);
      setIsMinimized(false);
      setIsOpen(true);
      setIsLoadingList(true);
      setError(null);
      try {
        const list = await getConversations({ channelType, role, keyword: '' });
        const normalized = Array.isArray(list) ? list : [];
        setConversations(normalized);
        if (normalized.length > 0 && !activeConversationId) {
          await selectConversation(normalized[0].id);
        }
      } catch (err) {
        if (err?.status === 401) {
          setIsOpen(false);
          setError('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
          redirectToLogin();
        } else {
          setError(err?.message || 'Không thể tải danh sách hội thoại.');
        }
      } finally {
        setIsLoadingList(false);
      }
    },
    [activeConversationId, redirectToLogin, selectConversation]
  );

  const dispatchMessage = useCallback(
    async ({
      conversationId,
      content = '',
      attachedItem = null,
      attachments = [],
      files = [],
    }) => {
      const targetConvId = conversationId;
      const fileList = Array.from(files || []);
      const trimmedContent = content.trim();
      if (
        !targetConvId ||
        (!trimmedContent && !attachedItem && attachments.length === 0 && fileList.length === 0)
      ) {
        return null;
      }

      const clientMessageId = `client-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const currentUser = getAuthUser();
      const optimisticAttachments = [
        ...attachments,
        ...fileList.map((file, idx) => ({
          attachmentId: `${clientMessageId}-att-${idx}`,
          fileName: file.name,
          fileUrl:
            typeof URL !== 'undefined' && URL.createObjectURL
              ? URL.createObjectURL(file)
              : '',
        })),
      ];
      const resolvedType =
        optimisticAttachments.length > 0
          ? 'IMAGE'
          : attachedItem
            ? 'ITEM_SHARE'
            : 'TEXT';
      const sentAtIso = new Date().toISOString();

      const optimisticMsg = {
        id: clientMessageId,
        messageId: clientMessageId,
        clientMessageId,
        conversationId: targetConvId,
        senderId: currentUser?.id || null,
        senderRole: currentUser?.role || 'BUYER',
        senderName: currentUser?.fullName || currentUser?.name || 'Bạn',
        messageType: resolvedType,
        content: trimmedContent,
        attachments: optimisticAttachments,
        attachedItemSnapshot: attachedItem
          ? normalizeAttachedItemSnapshot(attachedItem)
          : null,
        createdAt: sentAtIso,
        _optimisticStatus: 'sending',
      };

      // 1. Render optimistic message immediately before waiting for network
      setMessagesByConvId((prev) => ({
        ...prev,
        [targetConvId]: [...(prev[targetConvId] || []), optimisticMsg],
      }));
      setConversations((prev) =>
        prev
          .map((c) => {
            if (c.id !== targetConvId) return c;
            return {
              ...c,
              lastMessageAt: sentAtIso,
              lastMessagePreview:
                trimmedContent ||
                (attachedItem
                  ? `[Sản phẩm] ${attachedItem.title || 'Sản phẩm NEXUS'}`
                  : optimisticAttachments.length > 0
                    ? '[Hình ảnh]'
                    : c.lastMessagePreview),
            };
          })
          .sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt))
      );

      pendingSendCountRef.current += 1;
      setIsSending(true);
      setError(null);

      const prevQueue = sendQueueRef.current[targetConvId] || Promise.resolve();
      const sendTask = prevQueue
        .catch(() => {})
        .then(async () => {
          let resolvedConvId = targetConvId;
          try {
            if (resolvingConvPromisesRef.current[targetConvId]) {
              const resolved = await resolvingConvPromisesRef.current[targetConvId];
              if (resolved?.convId) {
                resolvedConvId = resolved.convId;
              } else {
                throw new Error('Không thể khởi tạo cuộc trò chuyện.');
              }
            }

            let uploadedAttachments = [];
            if (fileList.length > 0) {
              uploadedAttachments = await uploadChatAttachments(resolvedConvId, fileList);
            }
            const combinedAttachments = [...attachments, ...uploadedAttachments];

            const created = await sendChatMessage(resolvedConvId, {
              messageType: resolvedType,
              content: trimmedContent,
              attachments: combinedAttachments,
              attachedItem,
              clientMessageId,
            });

            setMessagesByConvId((prev) => ({
              ...prev,
              [resolvedConvId]: upsertChatMessage(prev[resolvedConvId] || [], {
                ...created,
                clientMessageId: created?.clientMessageId || clientMessageId,
              }),
            }));

            const updatedItems = await getConversationSharedItems(resolvedConvId);
            setSharedItemsByConvId((prev) => ({
              ...prev,
              [resolvedConvId]: Array.isArray(updatedItems) ? updatedItems : [],
            }));

            await refreshConversations({
              channelType: channelFilter,
              role: roleFilter,
              keyword: searchKeyword,
            });
            return created;
          } catch (err) {
            setMessagesByConvId((prev) => ({
              ...prev,
              [resolvedConvId]: (prev[resolvedConvId] || []).map((m) =>
                m.clientMessageId === clientMessageId
                  ? {
                      ...m,
                      _optimisticStatus: 'error',
                      _errorText: err?.message || 'Không thể gửi tin nhắn.',
                    }
                  : m
              ),
            }));
            setError(err?.message || 'Không thể gửi tin nhắn.');
            return null;
          } finally {
            pendingSendCountRef.current = Math.max(0, pendingSendCountRef.current - 1);
            if (pendingSendCountRef.current === 0) {
              setIsSending(false);
            }
          }
        });

      sendQueueRef.current[targetConvId] = sendTask;
      return sendTask;
    },
    [channelFilter, refreshConversations, roleFilter, searchKeyword]
  );

  const openChat = useCallback(
    async ({
      channelType = CHAT_CHANNEL_TYPES.COMMERCE,
      sellerId,
      sellerName,
      sellerAvatar,
      storeId,
      disputeId,
      disputeCode,
      complaintInfo,
      attachedItem = null,
    } = {}) => {
      if (!checkIsAuthenticated()) {
        redirectToLogin();
        return null;
      }

      setIsMinimized(false);
      setIsOpen(true);
      setChannelFilter('ALL');
      setError(null);
      setPendingAttachedItem(attachedItem || null);

      const existingConv = (conversationsRef.current || []).find((c) => {
        if (channelType === CHAT_CHANNEL_TYPES.COMPLAINT) {
          return (
            c.channelType === CHAT_CHANNEL_TYPES.COMPLAINT &&
            ((disputeId && c.complaint?.disputeId === disputeId) ||
              (disputeCode && c.complaint?.disputeCode === disputeCode))
          );
        }
        return (
          c.channelType === channelType &&
          sellerId &&
          c.participants?.some((p) => p.userId === sellerId)
        );
      });

      const initialConvId =
        existingConv?.id || `temp-conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const currentUser = getAuthUser();

      if (!existingConv) {
        const optimisticConv = {
          id: initialConvId,
          conversationId: initialConvId,
          channelType,
          status: 'ACTIVE',
          storeId: storeId || sellerId || null,
          participants: [
            ...(currentUser
              ? [
                  {
                    userId: currentUser.id,
                    role: currentUser.role || 'BUYER',
                    name: currentUser.fullName || currentUser.name || 'Bạn',
                    avatar: currentUser.avatar || null,
                  },
                ]
              : []),
            ...(sellerId || sellerName
              ? [
                  {
                    userId: sellerId || 'pending-seller',
                    role: 'SELLER',
                    name: sellerName || 'Cửa hàng NEXUS',
                    avatar: sellerAvatar || null,
                  },
                ]
              : []),
          ],
          lastMessageAt: new Date().toISOString(),
          lastMessagePreview: 'Đang kết nối...',
          unreadCount: 0,
          _isOptimistic: true,
        };
        setConversations((prev) => [optimisticConv, ...prev.filter((c) => c.id !== initialConvId)]);
      }

      setActiveConversationId(initialConvId);
      setIsLoadingMessages(true);

      // Do not pass attachedItem to openOrGetConversation so BE only saves it when buyer actually sends a message about it
      const resolvePromise = (async () => {
        const conv = await openOrGetConversation({
          channelType,
          sellerId,
          sellerName,
          sellerAvatar,
          storeId,
          disputeId,
          disputeCode,
          complaintInfo,
        });
        if (!conv?.id) return null;

        markConversationAsChatted(conv.id);
        const [msgPage, items] = await Promise.all([
          getConversationMessagesPage(conv.id, { size: 10 }),
          getConversationSharedItems(conv.id),
        ]);
        const loadedMsgs = Array.isArray(msgPage?.items) ? msgPage.items : [];
        markConversationRead(conv.id).catch(() => {});

        setConversations((prev) => {
          const withoutTemp = prev.filter((c) => c.id !== initialConvId && c.id !== conv.id);
          return [{ ...conv, unreadCount: 0 }, ...withoutTemp];
        });
        setActiveConversationId((curr) => (curr === initialConvId ? conv.id : curr));
        setMessagePaginationByConvId((prev) => ({
          ...prev,
          [conv.id]: {
            nextCursor: msgPage?.nextCursor || null,
            hasMore: Boolean(msgPage?.hasMore),
            isLoadingMore: false,
          },
        }));
        setSharedItemsByConvId((prev) => ({
          ...prev,
          [conv.id]: Array.isArray(items) ? items : [],
        }));

        setMessagesByConvId((prev) => {
          const tempOptimistic = (prev[initialConvId] || []).filter((m) => m._optimisticStatus);
          let merged = [...loadedMsgs];
          if (initialConvId === conv.id) {
            (prev[conv.id] || [])
              .filter((m) => m._optimisticStatus)
              .forEach((opt) => {
                merged = upsertChatMessage(merged, opt);
              });
          }
          tempOptimistic.forEach((opt) => {
            merged = upsertChatMessage(merged, { ...opt, conversationId: conv.id });
          });
          const nextState = { ...prev, [conv.id]: merged };
          if (initialConvId !== conv.id) {
            delete nextState[initialConvId];
          }
          return nextState;
        });

        return { conv, convId: conv.id };
      })();

      resolvingConvPromisesRef.current[initialConvId] = resolvePromise;

      try {
        const resolved = await resolvePromise;
        delete resolvingConvPromisesRef.current[initialConvId];
        return resolved?.conv || null;
      } catch (err) {
        delete resolvingConvPromisesRef.current[initialConvId];
        if (!existingConv) {
          setConversations((prev) => prev.filter((c) => c.id !== initialConvId));
          setMessagesByConvId((prev) => {
            const next = { ...prev };
            delete next[initialConvId];
            return next;
          });
          setActiveConversationId((curr) => (curr === initialConvId ? null : curr));
        }
        if (err?.status === 401) {
          setIsOpen(false);
          setError('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
          redirectToLogin();
        } else {
          setError(err?.message || 'Không thể mở cuộc trò chuyện.');
        }
        return null;
      } finally {
        setIsLoadingMessages(false);
      }
    },
    [markConversationAsChatted, redirectToLogin]
  );

  const sendMessage = useCallback(
    async ({ content = '', attachedItem = undefined, attachments = [], files = [] } = {}) => {
      const targetConvId = activeConversationId;
      const itemToSend = attachedItem !== undefined ? attachedItem : pendingAttachedItem;
      if (attachedItem === undefined && pendingAttachedItem) {
        setPendingAttachedItem(null);
      }
      return dispatchMessage({
        conversationId: targetConvId,
        content,
        attachedItem: itemToSend,
        attachments,
        files,
      });
    },
    [activeConversationId, dispatchMessage, pendingAttachedItem]
  );

  const closeChat = useCallback(() => {
    setIsOpen(false);
  }, []);

  const clearPendingAttachedItem = useCallback(() => {
    setPendingAttachedItem(null);
  }, []);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const activePagination = messagePaginationByConvId[activeConversationId] || {};

  const value = useMemo(
    () => ({
      isAuthenticated,
      isOpen,
      isMinimized,
      isLoadingList,
      isLoadingMessages,
      isLoadingMoreMessages: Boolean(activePagination.isLoadingMore),
      hasMoreMessages: Boolean(activePagination.hasMore),
      isSending,
      conversations,
      recentChattedIds,
      activeConversation,
      activeConversationId,
      messages: messagesByConvId[activeConversationId] || [],
      sharedItems: sharedItemsByConvId[activeConversationId] || activeConversation?.sharedItems || [],
      totalUnread,
      channelFilter,
      searchKeyword,
      pendingAttachedItem,
      error,
      setIsOpen,
      setIsMinimized,
      markConversationAsChatted,
      setChannelFilter,
      setSearchKeyword,
      setPendingAttachedItem,
      clearPendingAttachedItem,
      openInbox,
      openChat,
      selectConversation,
      loadOlderMessages,
      sendMessage,
      refreshConversations,
      closeChat,
    }),
    [
      isAuthenticated,
      isOpen,
      isMinimized,
      isLoadingList,
      isLoadingMessages,
      activePagination.isLoadingMore,
      activePagination.hasMore,
      isSending,
      conversations,
      recentChattedIds,
      activeConversation,
      activeConversationId,
      messagesByConvId,
      sharedItemsByConvId,
      totalUnread,
      channelFilter,
      searchKeyword,
      pendingAttachedItem,
      error,
      markConversationAsChatted,
      clearPendingAttachedItem,
      openInbox,
      openChat,
      selectConversation,
      loadOlderMessages,
      sendMessage,
      refreshConversations,
      closeChat,
    ]
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

/* eslint-disable react-refresh/only-export-components */
export function useChat() {
  return useContext(ChatContext) || NOOP_CHAT_CONTEXT;
}

export default ChatContext;

