import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  CHAT_CHANNEL_TYPES,
  getChatUnreadCount,
  getConversationMessages,
  getConversations,
  getConversationSharedItems,
  markConversationRead,
  openOrGetConversation,
  sendChatMessage,
} from '../api/chat';
import { getAccessToken } from '../api/client';
import { getAuthUser } from '../utils/auth';

const ChatContext = createContext(null);

const checkIsAuthenticated = () => Boolean(getAuthUser() || getAccessToken());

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
  const [sharedItemsByConvId, setSharedItemsByConvId] = useState({});
  const [totalUnread, setTotalUnread] = useState(0);
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [pendingAttachedItem, setPendingAttachedItem] = useState(null);
  const [error, setError] = useState(null);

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
        setError(err?.message || 'Không thể tải danh sách hội thoại.');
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

  const selectConversation = useCallback(
    async (conversationId) => {
      if (!conversationId) return;
      setActiveConversationId(conversationId);
      markConversationAsChatted(conversationId);
      setIsLoadingMessages(true);
      setError(null);
      try {
        const [msgs, items] = await Promise.all([
          getConversationMessages(conversationId),
          getConversationSharedItems(conversationId),
        ]);
        setMessagesByConvId((prev) => ({
          ...prev,
          [conversationId]: Array.isArray(msgs) ? msgs : [],
        }));
        setSharedItemsByConvId((prev) => ({
          ...prev,
          [conversationId]: Array.isArray(items) ? items : [],
        }));
        await markConversationRead(conversationId);
        setConversations((prev) =>
          prev.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c))
        );
        refreshUnreadCount(roleFilter);
      } catch (err) {
        setError(err?.message || 'Không thể tải nội dung đoạn chat.');
      } finally {
        setIsLoadingMessages(false);
      }
    },
    [markConversationAsChatted, refreshUnreadCount, roleFilter]
  );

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
        setError(err?.message || 'Không thể tải danh sách hội thoại.');
      } finally {
        setIsLoadingList(false);
      }
    },
    [activeConversationId, redirectToLogin, selectConversation]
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
      try {
        const conv = await openOrGetConversation({
          channelType,
          sellerId,
          sellerName,
          sellerAvatar,
          storeId,
          disputeId,
          disputeCode,
          complaintInfo,
          attachedItem,
        });

        if (attachedItem) {
          setPendingAttachedItem(attachedItem);
        }

        if (conv?.id) {
          setConversations((prev) => {
            const exists = prev.some((c) => c.id === conv.id);
            return exists
              ? prev.map((c) => (c.id === conv.id ? conv : c))
              : [conv, ...prev];
          });
          await selectConversation(conv.id);
        }
        return conv;
      } catch (err) {
        setError(err?.message || 'Không thể mở cuộc trò chuyện.');
        return null;
      }
    },
    [redirectToLogin, selectConversation]
  );

  const sendMessage = useCallback(
    async ({ content = '', attachedItem = undefined, attachments = [] } = {}) => {
      const targetConvId = activeConversationId;
      const itemToSend = attachedItem !== undefined ? attachedItem : pendingAttachedItem;
      if (!targetConvId || (!content.trim() && !itemToSend && attachments.length === 0)) {
        return null;
      }

      setIsSending(true);
      setError(null);
      try {
        const created = await sendChatMessage(targetConvId, {
          messageType: itemToSend && !content.trim() ? 'PRODUCT_CARD' : 'TEXT',
          content,
          attachments,
          attachedItem: itemToSend,
        });

        setMessagesByConvId((prev) => ({
          ...prev,
          [targetConvId]: [...(prev[targetConvId] || []), created],
        }));

        if (attachedItem === undefined && pendingAttachedItem) {
          setPendingAttachedItem(null);
        }

        const updatedItems = await getConversationSharedItems(targetConvId);
        setSharedItemsByConvId((prev) => ({
          ...prev,
          [targetConvId]: Array.isArray(updatedItems) ? updatedItems : [],
        }));

        await refreshConversations({
          channelType: channelFilter,
          role: roleFilter,
          keyword: searchKeyword,
        });
        return created;
      } catch (err) {
        setError(err?.message || 'Không thể gửi tin nhắn.');
        return null;
      } finally {
        setIsSending(false);
      }
    },
    [
      activeConversationId,
      pendingAttachedItem,
      channelFilter,
      roleFilter,
      searchKeyword,
      refreshConversations,
    ]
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

  const value = useMemo(
    () => ({
      isAuthenticated,
      isOpen,
      isMinimized,
      isLoadingList,
      isLoadingMessages,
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

