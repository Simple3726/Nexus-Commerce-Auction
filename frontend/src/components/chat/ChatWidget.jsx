import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CHAT_CHANNEL_TYPES,
  CHAT_PARTICIPANT_ROLES,
  fetchAuthenticatedAttachmentUrl,
} from '../../api/chat';
import { useChat } from '../../context/ChatContext';
import { getAuthUser } from '../../utils/auth';
import { AiShoppingAssistantWidget } from '../catalog/AiShoppingAssistantWidget';
import {
  Badge,
  Button,
  Card,
  Input,
  LiquidGlassCard,
  Separator,
  Tabs,
  TabsList,
  TabsTrigger,
  cn,
} from '../ui';

const CHANNEL_META = {
  [CHAT_CHANNEL_TYPES.COMMERCE]: {
    label: 'Sản phẩm',
    badgeClass: 'bg-orange-50 text-[#C2571D] border-orange-200',
    icon: 'storefront',
  },
  [CHAT_CHANNEL_TYPES.AUCTION]: {
    label: 'Đấu giá',
    badgeClass: 'bg-orange-50 text-[#E46E2E] border-orange-300',
    icon: 'gavel',
  },
  [CHAT_CHANNEL_TYPES.COMPLAINT]: {
    label: 'Khiếu nại',
    badgeClass: 'bg-orange-100 text-[#9A3412] border-orange-300',
    icon: 'report_problem',
  },
};

const ROLE_META = {
  [CHAT_PARTICIPANT_ROLES.BUYER]: {
    label: 'Người mua',
    className: 'bg-surface-container text-on-surface border-line',
  },
  [CHAT_PARTICIPANT_ROLES.SELLER]: {
    label: 'Người bán',
    className: 'bg-orange-50 text-[#C2571D] border-orange-200',
  },
  [CHAT_PARTICIPANT_ROLES.ADMIN]: {
    label: 'Quản trị viên',
    className: 'bg-orange-100 text-[#9A3412] border-orange-300',
  },
  [CHAT_PARTICIPANT_ROLES.MODERATOR]: {
    label: 'Điều phối viên',
    className: 'bg-orange-100 text-[#9A3412] border-orange-300',
  },
};

const AUTH_ROUTES = new Set([
  '/login',
  '/signin',
  '/signup',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
]);

const FILTER_TABS = [
  { id: 'ALL', label: 'Tất cả' },
  { id: CHAT_CHANNEL_TYPES.COMMERCE, label: 'Sản phẩm' },
  { id: CHAT_CHANNEL_TYPES.AUCTION, label: 'Đấu giá' },
  { id: CHAT_CHANNEL_TYPES.COMPLAINT, label: 'Khiếu nại' },
];

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${hh}:${mm} ${dd}/${mo}/${yyyy}`;
}

function formatShortTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function toLocalDateKey(dateObj) {
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mo = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  return `${yyyy}-${mo}-${dd}`;
}

function getMessageDateKey(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return toLocalDateKey(d);
}

const WEEKDAY_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const CHAT_SESSION_GAP_MS = 15 * 60 * 1000;

function formatDateDividerLabel(iso, todayKey, yesterdayKey) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const key = toLocalDateKey(d);
  if (key === todayKey) return 'Hôm nay';
  if (key === yesterdayKey) return 'Hôm qua';
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${WEEKDAY_VI[d.getDay()]} ${dd}/${mo}/${yyyy}`;
}

function formatSessionDividerLabel(iso, todayKey, yesterdayKey) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const key = toLocalDateKey(d);
  if (key === todayKey) return `${hh}:${mm} Hôm nay`;
  if (key === yesterdayKey) return `${hh}:${mm} Hôm qua`;
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${hh}:${mm} ${dd}/${mo}/${yyyy}`;
}

function formatCurrency(price, currency = 'VND') {
  if (price == null || Number.isNaN(Number(price))) return '';
  return `${Number(price).toLocaleString('vi-VN')} ${currency === 'VND' ? '₫' : currency}`;
}

function navigateToItem(url) {
  if (!url || typeof window === 'undefined') return;
  if (window.nexusNavigate) {
    window.nexusNavigate(url);
  } else {
    window.history.pushState({}, '', url);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
}

function getPartnerDisplay(conv, currentUserId) {
  const participants = conv?.participants || [];
  const others = currentUserId
    ? participants.filter((p) => String(p.userId) !== String(currentUserId))
    : participants;
  const preferredPartner =
    others.find((p) => p.role === CHAT_PARTICIPANT_ROLES.BUYER) ||
    others.find((p) => p.role === CHAT_PARTICIPANT_ROLES.SELLER) ||
    others[0];
  return (
    preferredPartner ||
    participants.find((p) => p.role === CHAT_PARTICIPANT_ROLES.SELLER) ||
    participants[0] || { name: 'Hội thoại NEXUS' }
  );
}

function ChatAttachmentImage({ attachment }) {
  const [src, setSrc] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl = null;
    if (!attachment?.fileUrl) return undefined;

    fetchAuthenticatedAttachmentUrl(attachment.fileUrl)
      .then((resolved) => {
        if (!active) {
          if (resolved && resolved.startsWith('blob:')) URL.revokeObjectURL(resolved);
          return;
        }
        objectUrl = resolved;
        setSrc(resolved);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (objectUrl && objectUrl.startsWith('blob:')) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [attachment?.fileUrl]);

  if (failed) {
    return (
      <div className="w-28 h-20 rounded-lg bg-surface-container flex items-center justify-center text-[10px] text-secondary border border-line">
        Không tải được ảnh
      </div>
    );
  }

  if (!src) {
    return (
      <div className="w-28 h-20 rounded-lg bg-surface-container/60 animate-pulse border border-line/50" />
    );
  }

  return (
    <a href={src} target="_blank" rel="noreferrer" className="block">
      <img
        src={src}
        alt={attachment.fileName || 'Ảnh đính kèm'}
        className="max-w-[180px] max-h-[160px] rounded-lg object-cover border border-white/40 shadow-2xs"
        loading="lazy"
        decoding="async"
      />
    </a>
  );
}

export function ChatWidget() {
  const {
    isAuthenticated,
    isOpen,
    isMinimized,
    isLoadingList,
    isLoadingMessages,
    isLoadingMoreMessages,
    hasMoreMessages,
    conversations,
    recentChattedIds = [],
    activeConversation,
    activeConversationId,
    messages,
    sharedItems,
    channelFilter,
    searchKeyword,
    pendingAttachedItem,
    error,
    totalUnread = 0,
    setIsOpen,
    setIsMinimized,
    setChannelFilter,
    setSearchKeyword,
    clearPendingAttachedItem,
    selectConversation,
    loadOlderMessages,
    sendMessage,
    refreshConversations,
  } = useChat();

  const [draftText, setDraftText] = useState('');
  const [pendingFiles, setPendingFiles] = useState([]);
  const [isClosing, setIsClosing] = useState(false);
  const [activeHubTab, setActiveHubTab] = useState('messages');
  const [pendingAiRequest, setPendingAiRequest] = useState(null);
  const [showParticipantsPanel, setShowParticipantsPanel] = useState(false);
  const [showSharedItemsPanel, setShowSharedItemsPanel] = useState(false);
  const [mobileView, setMobileView] = useState('list');
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [calendarDayKeys] = useState(() => {
    const today = new Date();
    const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    return {
      todayKey: toLocalDateKey(today),
      yesterdayKey: toLocalDateKey(yesterday),
    };
  });
  const containerRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const closingTimeoutRef = useRef(null);
  const fileInputRef = useRef(null);
  const messageInputRef = useRef(null);
  const prependScrollSnapshotRef = useRef(null);
  const lastBottomMsgIdRef = useRef(null);
  const lastConvIdRef = useRef(null);

  const currentUser = getAuthUser();
  const currentUserId = currentUser?.id || null;

  const recentConversations = useMemo(() => {
    if (!recentChattedIds || recentChattedIds.length === 0) return [];
    return conversations.filter((c) => recentChattedIds.includes(c.id));
  }, [conversations, recentChattedIds]);

  const handleClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    closingTimeoutRef.current = setTimeout(() => {
      setIsMinimized(true);
      setIsClosing(false);
    }, 280);
  }, [isClosing, setIsMinimized]);

  useEffect(() => {
    return () => {
      if (closingTimeoutRef.current) {
        clearTimeout(closingTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleOpenAiHub = (e) => {
      if (closingTimeoutRef.current) {
        clearTimeout(closingTimeoutRef.current);
      }
      setIsClosing(false);
      setActiveHubTab('ai');
      setIsOpen(true);
      setIsMinimized(false);
      setPendingAiRequest({
        initialQuery: e?.detail?.initialQuery ? String(e.detail.initialQuery).trim() : '',
        autoSend: Boolean(e?.detail?.autoSend),
        nonce: Date.now(),
      });
    };
    window.addEventListener('nexus_open_ai_assistant', handleOpenAiHub);
    return () => window.removeEventListener('nexus_open_ai_assistant', handleOpenAiHub);
  }, [setIsOpen, setIsMinimized]);

  useEffect(() => {
    if (!isOpen || !containerRef.current) return undefined;
    const dialogEl = containerRef.current;

    const findScrollableAncestor = (startNode) => {
      let node = startNode instanceof Element ? startNode : null;
      while (node && node !== dialogEl) {
        const style = window.getComputedStyle(node);
        const canScrollY =
          (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
          node.scrollHeight > node.clientHeight + 1;
        if (canScrollY) {
          return node;
        }
        node = node.parentElement;
      }
      return null;
    };

    const handleWheelIsolation = (e) => {
      e.stopPropagation();
      const scrollable = findScrollableAncestor(e.target);
      if (!scrollable) {
        e.preventDefault();
        return;
      }
      const deltaY = e.deltaY;
      if (deltaY === 0) return;
      const atTop = scrollable.scrollTop <= 0;
      const atBottom = scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1;
      if ((deltaY < 0 && atTop) || (deltaY > 0 && atBottom)) {
        e.preventDefault();
      }
    };

    dialogEl.addEventListener('wheel', handleWheelIsolation, { passive: false });
    return () => {
      dialogEl.removeEventListener('wheel', handleWheelIsolation);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || isMinimized) return undefined;
    const handlePointerDownOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        handleClose();
      }
    };
    document.addEventListener('mousedown', handlePointerDownOutside);
    return () => {
      document.removeEventListener('mousedown', handlePointerDownOutside);
    };
  }, [isOpen, isMinimized, handleClose]);

  useLayoutEffect(() => {
    const el = messagesContainerRef.current;
    const latestBottomId =
      messages.length > 0
        ? messages[messages.length - 1]?.clientMessageId || messages[messages.length - 1]?.id
        : null;
    const convChanged = lastConvIdRef.current !== activeConversationId;
    const bottomChanged = lastBottomMsgIdRef.current !== latestBottomId;

    if (prependScrollSnapshotRef.current && el && !convChanged) {
      const snap = prependScrollSnapshotRef.current;
      el.scrollTop = el.scrollHeight - snap.scrollHeight + snap.scrollTop;
      prependScrollSnapshotRef.current = null;
    } else if (isOpen && messagesEndRef.current && (convChanged || bottomChanged)) {
      messagesEndRef.current.scrollIntoView({ behavior: convChanged ? 'auto' : 'smooth' });
    }

    lastConvIdRef.current = activeConversationId;
    lastBottomMsgIdRef.current = latestBottomId;
  }, [isOpen, messages, activeConversationId]);

  const handleTriggerLoadOlder = useCallback(async () => {
    if (!hasMoreMessages || isLoadingMoreMessages || isLoadingMessages) return;
    const el = messagesContainerRef.current;
    if (el) {
      prependScrollSnapshotRef.current = {
        scrollHeight: el.scrollHeight,
        scrollTop: el.scrollTop,
      };
    }
    await loadOlderMessages();
  }, [hasMoreMessages, isLoadingMoreMessages, isLoadingMessages, loadOlderMessages]);

  const handleTimelineScroll = (e) => {
    if (e.currentTarget.scrollTop <= 36) {
      handleTriggerLoadOlder();
    }
  };

  useEffect(() => {
    if (isOpen && !isMinimized && activeConversationId && messageInputRef.current) {
      messageInputRef.current.focus({ preventScroll: true });
    }
  }, [isOpen, isMinimized, activeConversationId]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const syncRoute = () => {
      setPathname(window.location.pathname || '/');
    };
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  const activePathname =
    typeof window !== 'undefined' && window.location.pathname
      ? window.location.pathname
      : pathname;
  const normalizedPathname = activePathname.replace(/\/+$/, '') || '/';
  const isAuthRoute = AUTH_ROUTES.has(normalizedPathname);

  if (!isAuthenticated || isAuthRoute) return null;

  const isPortalRoute =
    activePathname.startsWith('/admin') || activePathname.startsWith('/seller');

  const activeChannelMeta =
    CHANNEL_META[activeConversation?.channelType] || CHANNEL_META[CHAT_CHANNEL_TYPES.COMMERCE];
  const activePartner = activeConversation
    ? getPartnerDisplay(activeConversation, currentUserId)
    : null;

  const isConversationClosed =
    activeConversation?.status === 'CLOSED' || activeConversation?.status === 'ARCHIVED';

  const visibleConversations = conversations.filter((conv) => {
    const hasPreview = Boolean(String(conv.lastMessagePreview || '').trim());
    const hasLastMsgTime = Boolean(conv.lastMessageAt);
    const hasUnread = Number(conv.unreadCount || 0) > 0;
    const hasActiveMessages =
      conv.id === activeConversationId && Array.isArray(messages) && messages.length > 0;
    return hasPreview || hasLastMsgTime || hasUnread || hasActiveMessages;
  });

  const handleFilesSelected = (e) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;
    setPendingFiles((prev) => [...prev, ...selected].slice(0, 6));
    e.target.value = '';
  };

  const handleRemovePendingFile = (idx) => {
    setPendingFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (
      (!draftText.trim() && !pendingAttachedItem && pendingFiles.length === 0) ||
      isConversationClosed
    ) {
      return;
    }
    const textToSend = draftText;
    const filesToSend = pendingFiles;
    setDraftText('');
    setPendingFiles([]);
    sendMessage({ content: textToSend, files: filesToSend });
    messageInputRef.current?.focus({ preventScroll: true });
  };

  if (!isOpen || isMinimized) {
    if (isPortalRoute) {
      return null;
    }
    const conversationsUnreadSum = conversations.reduce(
      (sum, c) => sum + Number(c.unreadCount || 0),
      0
    );
    const dockUnreadCount = Math.max(conversationsUnreadSum, Number(totalUnread || 0));

    const handleOpenChat = (convId) => {
      if (convId) {
        selectConversation(convId);
      } else if (activeConversationId) {
        selectConversation(activeConversationId);
      } else if (recentConversations[0]) {
        selectConversation(recentConversations[0].id);
      }
      setIsOpen(true);
      setIsMinimized(false);
      if (conversations.length === 0) {
        refreshConversations();
      }
    };

    return (
      <div
        ref={containerRef}
        className="fixed bottom-4 right-4 z-30 origin-bottom-right animate-chatbox-dock"
      >
        <button
          type="button"
          data-testid="nexus-chatbox-dialog"
          onClick={() => handleOpenChat()}
          aria-label="Mở hộp thoại chat NEXUS"
          title="Tin nhắn & Trao đổi NEXUS"
          className="relative w-12 h-12 rounded-full bg-[#E46E2E] hover:bg-[#C2571D] active:scale-95 text-white shadow-xl hover:shadow-2xl flex items-center justify-center transition-all duration-300 ease-out cursor-pointer focus:outline-none ring-2 ring-white shrink-0"
        >
          <span className="material-symbols-outlined text-[22px]">forum</span>
          {dockUnreadCount > 0 && (
            <span
              data-testid="nexus-chatbox-unread-badge"
              aria-label={`${dockUnreadCount} tin nhắn chưa đọc`}
              className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center ring-2 ring-white shadow-md"
            >
              {dockUnreadCount > 99 ? '99+' : dockUnreadCount}
            </span>
          )}
        </button>
      </div>
    );
  }

  return (
    <div ref={containerRef}>
      <Card
        role="dialog"
        aria-label="Hộp thoại tin nhắn NEXUS"
        data-testid="nexus-chatbox-dialog"
        className={cn(
          'fixed bottom-4 right-4 z-50 max-w-[calc(100vw-2rem)] h-[520px] max-h-[calc(100vh-2rem)] bg-surface-container-lowest border border-surface-container-high rounded-2xl shadow-2xl flex flex-col overflow-hidden origin-bottom-right transition-all duration-200',
          activeHubTab === 'ai' ? 'w-[420px]' : 'w-[660px]',
          isClosing ? 'animate-chatbox-close' : 'animate-chatbox-open'
        )}
      >
      {/* Top Bar */}
      <div className="px-3.5 py-2.5 bg-[#E46E2E] text-white flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[16px] text-white">
              {activeHubTab === 'ai' ? 'auto_awesome' : 'forum'}
            </span>
          </div>
          {activeHubTab === 'messages' && (
            <div className="min-w-0 hidden sm:block">
              <h2 className="text-xs font-bold tracking-tight leading-tight truncate">
                Tin nhắn NEXUS
              </h2>
              <p className="text-[10px] text-white/85 truncate">
                Sản phẩm · Đấu giá · Khiếu nại
              </p>
            </div>
          )}
        </div>

        {/* Unified Hub Switcher: Tin nhắn | Trợ lý AI */}
        <div
          role="tablist"
          aria-label="Chuyển đổi khung chat"
          data-testid="chat-hub-mode-tabs"
          className="inline-flex items-center p-0.5 rounded-full bg-black/15 border border-white/20 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeHubTab === 'messages'}
            data-testid="chat-hub-tab-messages"
            onClick={() => setActiveHubTab('messages')}
            className={cn(
              'px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer',
              activeHubTab === 'messages'
                ? 'bg-white text-[#E46E2E] shadow-xs'
                : 'text-white/90 hover:text-white'
            )}
          >
            <span className="material-symbols-outlined text-[14px]">forum</span>
            <span>Tin nhắn</span>
            {Number(totalUnread || 0) > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[9px] font-bold leading-tight">
                {Number(totalUnread) > 99 ? '99+' : totalUnread}
              </span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeHubTab === 'ai'}
            data-testid="chat-hub-tab-ai"
            onClick={() => setActiveHubTab('ai')}
            className={cn(
              'px-2.5 sm:px-3 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer',
              activeHubTab === 'ai'
                ? 'bg-white text-[#E46E2E] shadow-xs'
                : 'text-white/90 hover:text-white'
            )}
          >
            <span className="material-symbols-outlined text-[14px]">auto_awesome</span>
            <span>Trợ lý AI</span>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handleClose}
            aria-label="Thu gọn hộp thoại chat"
            title="Thu gọn"
            className="w-8 h-8 rounded-full text-white/90 hover:text-white hover:bg-white/15 active:scale-[0.96] transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </Button>
        </div>
      </div>

      {/* Embedded AI Shopping Assistant View */}
      <div className={activeHubTab === 'ai' ? 'flex-1 min-h-0 flex flex-col' : 'hidden'}>
        <AiShoppingAssistantWidget
          embedded
          isActive={activeHubTab === 'ai' && isOpen && !isMinimized}
          externalOpenRequest={pendingAiRequest}
          onExternalOpenHandled={() => setPendingAiRequest(null)}
          onClose={handleClose}
        />
      </div>

      {/* Main 2-Column Body (Regular Chat) */}
      <div className={activeHubTab === 'messages' ? 'flex-1 min-h-0 flex' : 'hidden'}>
        {/* Left Sidebar: Conversations List */}
        <aside
          className={cn(
            mobileView === 'thread' ? 'hidden md:flex' : 'flex',
            'w-full md:w-[262px] border-r border-line flex-col bg-surface-container-low/70 shrink-0'
          )}
        >
          {/* Search & Channel Filter Tabs */}
          <div className="p-2.5 border-b border-line space-y-2 bg-surface-container-lowest">
            <div className="relative">
              <span className="material-symbols-outlined text-[16px] text-secondary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                search
              </span>
              <Input
                type="text"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="Tìm shop, sản phẩm, mã DSP..."
                className="h-8.5 pl-8.5 pr-3 text-xs rounded-xl bg-surface-container-low border-line focus:border-[#E46E2E] focus:ring-[#E46E2E]/15"
              />
            </div>

            <Tabs value={channelFilter} onValueChange={setChannelFilter}>
              <TabsList className="!flex w-full items-center justify-between p-0.5 rounded-xl gap-0.5 bg-surface-container-low !overflow-visible">
                {FILTER_TABS.map((tab) => (
                  <TabsTrigger
                    key={tab.id}
                    value={tab.id}
                    className="flex-1 min-w-0 !px-1.5 !py-1 !text-[10.5px] whitespace-nowrap rounded-lg justify-center text-center data-[state=active]:text-[#E46E2E] data-[state=active]:border-orange-200"
                  >
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>

          {/* Conversation Items */}
          <div className="flex-1 overflow-y-auto overscroll-contain divide-y divide-line/60">
            {isLoadingList && visibleConversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-secondary">Đang tải hội thoại...</div>
            ) : visibleConversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-secondary">
                Chưa có cuộc trò chuyện nào.
              </div>
            ) : (
              visibleConversations.map((conv) => {
                const partner = getPartnerDisplay(conv, currentUserId);
                const meta =
                  CHANNEL_META[conv.channelType] || CHANNEL_META[CHAT_CHANNEL_TYPES.COMMERCE];
                const isSelected = conv.id === activeConversationId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      selectConversation(conv.id);
                      setShowParticipantsPanel(false);
                      setShowSharedItemsPanel(false);
                      setMobileView('thread');
                    }}
                    className={cn(
                      'w-full text-left p-3.5 transition-all duration-150 cursor-pointer flex items-start gap-3',
                      isSelected
                        ? 'bg-orange-50/90 border-l-2 border-l-[#E46E2E]'
                        : 'hover:bg-surface-container-lowest'
                    )}
                  >
                    <div className="w-9 h-9 rounded-full bg-[#E46E2E] text-white font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
                      {partner.avatar ? (
                        <img
                          src={partner.avatar}
                          alt={partner.name}
                          className="w-full h-full object-cover"
                          loading="lazy"
                          decoding="async"
                        />
                      ) : (
                        (partner.name || 'NX').slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-on-surface truncate">
                          {partner.name}
                        </span>
                        <span className="text-[10px] text-secondary shrink-0">
                          {formatShortTime(conv.lastMessageAt)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <Badge
                          variant="outline"
                          className={cn('px-1.5 py-0 text-[10px] font-semibold', meta.badgeClass)}
                        >
                          {meta.label}
                        </Badge>
                        {conv.complaint?.disputeCode && (
                          <span className="text-[10px] font-mono font-bold text-[#C2571D]">
                            {conv.complaint.disputeCode}
                          </span>
                        )}
                        {conv.unreadCount > 0 && (
                          <Badge className="ml-auto px-1.5 py-0 bg-[#E46E2E] text-white text-[10px] font-bold border-0">
                            {conv.unreadCount}
                          </Badge>
                        )}
                      </div>

                      <p className="text-[11px] text-secondary truncate mt-1">
                        {conv.lastMessagePreview}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Main Column: Active Thread */}
        <section
          className={cn(
            mobileView === 'list' ? 'hidden md:flex' : 'flex',
            'flex-1 min-w-0 flex-col bg-surface-container-lowest'
          )}
        >
          {!activeConversation ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-secondary">
              <span className="material-symbols-outlined text-4xl text-neutral-300 mb-2">
                chat_bubble_outline
              </span>
              <p className="text-sm font-semibold text-on-surface">
                Chọn một cuộc trò chuyện để bắt đầu
              </p>
              <p className="text-xs text-secondary mt-1 max-w-xs">
                Hoặc bấm &ldquo;Chat ngay&rdquo; tại bất kỳ sản phẩm, gian hàng hoặc phiên đấu giá nào.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="px-3.5 py-2.5 border-b border-line flex items-center justify-between gap-2 bg-surface-container-low/50 shrink-0">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setMobileView('list')}
                    className="md:hidden w-8 h-8 rounded-lg shrink-0"
                    aria-label="Quay lại danh sách"
                  >
                    <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                  </Button>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-xs sm:text-sm font-bold text-on-surface truncate">
                      {activePartner?.name}
                    </h3>
                    <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                      <Badge
                        variant="outline"
                        className={cn(
                          'inline-flex items-center gap-1 px-1.5 py-0 text-[10px] font-semibold shrink-0',
                          activeChannelMeta.badgeClass
                        )}
                      >
                        <span className="material-symbols-outlined text-[11px]">
                          {activeChannelMeta.icon}
                        </span>
                        {activeChannelMeta.label}
                      </Badge>
                      <p className="text-[10.5px] text-secondary truncate">
                        {formatDateTime(activeConversation.createdAt)} ·{' '}
                        {(activeConversation.participants || []).length} người
                      </p>
                    </div>
                  </div>
                </div>

                {/* Toggle Info & Shared Items */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant={showParticipantsPanel ? 'default' : 'outline'}
                    size="sm"
                    aria-label="Thành viên"
                    title="Thành viên"
                    onClick={() => {
                      setShowParticipantsPanel((v) => !v);
                      setShowSharedItemsPanel(false);
                    }}
                    className={cn(
                      'h-7 px-2 rounded-lg text-[11px] font-semibold active:scale-[0.98] transition-all cursor-pointer',
                      showParticipantsPanel && 'bg-[#E46E2E] text-white border-[#E46E2E] hover:bg-[#C2571D]'
                    )}
                  >
                    <span className="material-symbols-outlined text-[14px]">group</span>
                  </Button>

                  <Button
                    type="button"
                    variant={showSharedItemsPanel ? 'default' : 'outline'}
                    size="sm"
                    aria-label={`SP đã gửi (${sharedItems.length})`}
                    title={`SP đã gửi (${sharedItems.length})`}
                    onClick={() => {
                      setShowSharedItemsPanel((v) => !v);
                      setShowParticipantsPanel(false);
                    }}
                    className={cn(
                      'h-7 px-2 rounded-lg text-[11px] font-semibold active:scale-[0.98] transition-all cursor-pointer',
                      showSharedItemsPanel && 'bg-[#E46E2E] text-white border-[#E46E2E] hover:bg-[#C2571D]'
                    )}
                  >
                    <span className="material-symbols-outlined text-[14px]">inventory_2</span>
                    <span>SP ({sharedItems.length})</span>
                  </Button>
                </div>
              </div>

              {/* Complaint Target Banner (if COMPLAINT) */}
              {activeConversation.channelType === CHAT_CHANNEL_TYPES.COMPLAINT &&
                activeConversation.complaint && (
                  <div className="px-4 py-2.5 bg-orange-50/95 border-b border-orange-200 flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {activeConversation.complaint.targetItem?.thumbnail && (
                        <img
                          src={activeConversation.complaint.targetItem.thumbnail}
                          alt={activeConversation.complaint.targetItem.title}
                          className="w-9 h-9 rounded-lg object-cover border border-orange-200 shrink-0"
                          loading="lazy"
                          decoding="async"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] font-bold text-[#9A3412]">
                            Khiếu nại {activeConversation.complaint.disputeCode}
                          </span>
                          {activeConversation.complaint.orderId && (
                            <Badge
                              variant="outline"
                              className="text-[10px] font-mono text-[#C2571D] bg-orange-100/80 border-orange-200 px-1.5 py-0"
                            >
                              Đơn: {activeConversation.complaint.orderId}
                            </Badge>
                          )}
                          <span className="text-[10px] font-semibold text-[#C2571D] uppercase">
                            · {activeConversation.complaint.complaintType}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-on-surface truncate">
                          Sản phẩm:{' '}
                          {activeConversation.complaint.targetItem?.title || 'Đơn hàng tranh chấp'}
                        </p>
                      </div>
                    </div>
                    {activeConversation.complaint.targetItem?.escrowAmount != null && (
                      <span className="text-[11px] font-bold text-[#9A3412] whitespace-nowrap shrink-0">
                        Ký quỹ: {formatCurrency(activeConversation.complaint.targetItem.escrowAmount)}
                      </span>
                    )}
                  </div>
                )}

              {/* Expandable Panel: Participants & Timestamps */}
              {showParticipantsPanel && (
                <div className="px-4 py-2.5 bg-surface-container-low border-b border-line space-y-1.5 shrink-0">
                  <p className="text-[11px] font-bold text-secondary uppercase tracking-wider">
                    Thành viên &amp; mốc thời gian
                  </p>
                  <div className="space-y-1.5">
                    {(activeConversation.participants || []).map((p) => {
                      const roleMeta = ROLE_META[p.role] || ROLE_META.BUYER;
                      return (
                        <div
                          key={p.userId}
                          className="flex items-center justify-between gap-2 text-xs bg-surface-container-lowest px-3 py-2 rounded-xl border border-line"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold text-on-surface truncate">{p.name}</span>
                            <Badge
                              variant="outline"
                              className={cn('px-1.5 py-0 text-[10px] font-semibold', roleMeta.className)}
                            >
                              {roleMeta.label}
                            </Badge>
                          </div>
                          <div className="text-[10px] text-secondary text-right shrink-0">
                            <div>Tham gia: {formatDateTime(p.joinedAt)}</div>
                            <div>Đọc lúc: {formatDateTime(p.lastReadAt)}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Expandable Panel: Shared Products / Auctions in Conversation */}
              {showSharedItemsPanel && (
                <div className="px-4 py-2.5 bg-orange-50/70 border-b border-orange-200 space-y-2 max-h-48 overflow-y-auto shrink-0">
                  <p className="text-[11px] font-bold text-[#9A3412] uppercase tracking-wider">
                    Sản phẩm / Đấu giá đã gửi trong đoạn chat ({sharedItems.length})
                  </p>
                  {sharedItems.length === 0 ? (
                    <p className="text-xs text-secondary">Chưa có sản phẩm nào được gửi.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {sharedItems.map((item) => (
                        <Card
                          key={`${item.itemType}-${item.itemId}`}
                          onClick={() => navigateToItem(item.url)}
                          className="flex items-center justify-between gap-2.5 bg-surface-container-lowest p-2.5 rounded-xl border border-orange-200/80 hover:border-[#E46E2E] hover:-translate-y-0.5 transition-all duration-150 cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {item.thumbnail && (
                              <img
                                src={item.thumbnail}
                                alt={item.title}
                                className="w-10 h-10 rounded-lg object-cover border border-line shrink-0"
                                loading="lazy"
                                decoding="async"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-on-surface truncate">
                                {item.title}
                              </p>
                              <p className="text-[11px] font-bold text-[#E46E2E]">
                                {formatCurrency(item.price, item.currency)}
                              </p>
                            </div>
                          </div>
                          <div className="text-[10px] text-secondary text-right shrink-0">
                            <div>{item.itemType === 'AUCTION' ? 'Đấu giá' : 'Sản phẩm'}</div>
                            <div>Gửi: {formatDateTime(item.lastSharedAt)}</div>
                          </div>
                        </Card>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Error Notice */}
              {error && (
                <div className="px-4 py-1.5 bg-orange-50 text-[#9A3412] text-xs border-b border-orange-200">
                  {error}
                </div>
              )}

              {/* Messages Timeline */}
              <div
                ref={messagesContainerRef}
                onScroll={handleTimelineScroll}
                className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-1 relative"
                style={{
                  background:
                    'radial-gradient(circle at 15% 20%, rgba(228, 110, 46, 0.22) 0%, transparent 45%), radial-gradient(circle at 85% 75%, rgba(251, 146, 60, 0.24) 0%, transparent 50%), radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.9) 0%, #F7F2EA 100%)',
                }}
              >
                {(isLoadingMoreMessages || hasMoreMessages) && messages.length > 0 && (
                  <div className="flex justify-center pb-1">
                    {isLoadingMoreMessages ? (
                      <div
                        data-testid="chat-load-older-spinner"
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/75 backdrop-blur-xs border border-line text-[11px] text-secondary shadow-2xs"
                      >
                        <span
                          className="inline-block w-3 h-3 rounded-full border-[1.5px] border-[#E46E2E]/30 border-t-[#E46E2E] animate-spin"
                          aria-hidden="true"
                        />
                        <span>Đang tải tin nhắn cũ hơn...</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={handleTriggerLoadOlder}
                        className="px-3 py-1 rounded-full bg-white/75 hover:bg-white backdrop-blur-xs border border-line text-[11px] font-medium text-secondary hover:text-[#E46E2E] transition-colors cursor-pointer shadow-2xs"
                      >
                        Tải thêm tin nhắn cũ hơn
                      </button>
                    )}
                  </div>
                )}

                {isLoadingMessages && messages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-2 text-xs text-secondary py-8">
                    <span
                      className="inline-block w-4 h-4 rounded-full border-2 border-[#E46E2E]/30 border-t-[#E46E2E] animate-spin"
                      aria-hidden="true"
                    />
                    <span>Đang tải tin nhắn...</span>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="text-center text-xs text-secondary py-8">
                    Hãy gửi tin nhắn đầu tiên để bắt đầu trao đổi.
                  </div>
                ) : (
                  messages.map((msg, index) => {
                    const msgKey = msg.clientMessageId || msg.id;
                    const dateKey = getMessageDateKey(msg.createdAt);
                    const prevDateKey =
                      index > 0 ? getMessageDateKey(messages[index - 1]?.createdAt) : '';
                    const showDateDivider = Boolean(dateKey && dateKey !== prevDateKey);
                    const prevTimeMs =
                      index > 0 ? new Date(messages[index - 1]?.createdAt).getTime() : NaN;
                    const currTimeMs = new Date(msg.createdAt).getTime();
                    const showSessionDivider =
                      !showDateDivider &&
                      Number.isFinite(prevTimeMs) &&
                      Number.isFinite(currTimeMs) &&
                      currTimeMs - prevTimeMs >= CHAT_SESSION_GAP_MS;
                    const dateLabel = showDateDivider
                      ? formatDateDividerLabel(
                          msg.createdAt,
                          calendarDayKeys.todayKey,
                          calendarDayKeys.yesterdayKey
                        )
                      : showSessionDivider
                        ? formatSessionDividerLabel(
                            msg.createdAt,
                            calendarDayKeys.todayKey,
                            calendarDayKeys.yesterdayKey
                          )
                        : '';
                    const dateDividerNode =
                      showDateDivider || showSessionDivider ? (
                        <div
                          data-testid="chat-date-divider"
                          className="flex justify-center my-2"
                          role="separator"
                          aria-label={dateLabel}
                        >
                          <span className="px-3 py-0.5 rounded-full bg-neutral-700/35 backdrop-blur-xs text-[11px] font-medium text-white shadow-2xs">
                            {dateLabel}
                          </span>
                        </div>
                      ) : null;

                    const isMine = msg.senderId === currentUserId;
                    const isSystem =
                      msg.messageType === 'SYSTEM' || msg.senderRole === 'SYSTEM';
                    const roleMeta = ROLE_META[msg.senderRole] || ROLE_META.BUYER;
                    const senderParticipant = (activeConversation.participants || []).find(
                      (p) => p.userId === msg.senderId
                    );
                    const displaySenderName =
                      senderParticipant?.name || msg.senderName || roleMeta.label;
                    const isStaffMsg =
                      msg.senderRole !== 'BUYER' && msg.senderRole !== 'SELLER';

                    const prevMsg = index > 0 ? messages[index - 1] : null;
                    const prevIsSystem =
                      prevMsg &&
                      (prevMsg.messageType === 'SYSTEM' || prevMsg.senderRole === 'SYSTEM');
                    const isFirstInGroup =
                      !prevMsg ||
                      showDateDivider ||
                      showSessionDivider ||
                      prevIsSystem ||
                      prevMsg.senderId !== msg.senderId;

                    const nextMsg = index < messages.length - 1 ? messages[index + 1] : null;
                    const nextIsSystem =
                      nextMsg &&
                      (nextMsg.messageType === 'SYSTEM' || nextMsg.senderRole === 'SYSTEM');
                    const nextDateKey = nextMsg ? getMessageDateKey(nextMsg.createdAt) : '';
                    const nextTimeMs = nextMsg ? new Date(nextMsg.createdAt).getTime() : NaN;
                    const nextHasDivider =
                      Boolean(nextMsg) &&
                      (Boolean(nextDateKey && nextDateKey !== dateKey) ||
                        (Number.isFinite(currTimeMs) &&
                          Number.isFinite(nextTimeMs) &&
                          nextTimeMs - currTimeMs >= CHAT_SESSION_GAP_MS));
                    const isLastInGroup =
                      !nextMsg ||
                      nextIsSystem ||
                      nextHasDivider ||
                      nextMsg.senderId !== msg.senderId;

                    if (isSystem) {
                      return (
                        <Fragment key={msgKey}>
                          {dateDividerNode}
                          <div className="flex justify-center py-1.5">
                            <div className="max-w-md px-3.5 py-2 rounded-xl backdrop-blur-md bg-white/40 border border-orange-200/80 text-[11px] text-[#9A3412] text-center shadow-2xs">
                              <span className="font-semibold">{displaySenderName}: </span>
                              <span>{msg.content}</span>
                              <span className="block text-[10px] text-[#C2571D]/80 mt-0.5">
                                {formatDateTime(msg.createdAt)}
                              </span>
                            </div>
                          </div>
                        </Fragment>
                      );
                    }

                    return (
                      <Fragment key={msgKey}>
                        {dateDividerNode}
                        <div
                          className={cn(
                            'flex flex-col',
                            isMine ? 'items-end' : 'items-start',
                            isFirstInGroup && index > 0 && !showDateDivider && !showSessionDivider && 'mt-2.5'
                          )}
                        >
                        {isStaffMsg && isFirstInGroup && (
                          <div className="flex items-center gap-1.5 mb-1 px-1">
                            <span className="text-[11px] font-semibold text-on-surface">
                              {displaySenderName}
                            </span>
                            <Badge
                              variant="outline"
                              className={cn('px-1.5 py-0 text-[9px] font-semibold', roleMeta.className)}
                            >
                              {roleMeta.label}
                            </Badge>
                          </div>
                        )}

                        <div
                          className={cn(
                            'flex items-start max-w-[88%] min-w-0',
                            isMine ? 'justify-end' : 'justify-start'
                          )}
                        >
                          <LiquidGlassCard
                            draggable={false}
                            shadowIntensity="xs"
                            glowIntensity="none"
                            blurIntensity="xl"
                            borderRadius="16px"
                            className={cn(
                              'max-w-full min-w-0 overflow-hidden px-3.5 py-2.5 text-xs transition-opacity duration-150',
                              isMine
                                ? 'bg-[#E46E2E]/85 text-white'
                                : 'bg-white/60 text-on-surface',
                              msg._optimisticStatus === 'sending' && 'opacity-85',
                              msg._optimisticStatus === 'error' && 'ring-1 ring-red-400/70'
                            )}
                          >
                            <div className="space-y-1.5 min-w-0">
                          {msg.attachedItemSnapshot && (
                            <div
                              onClick={() => navigateToItem(msg.attachedItemSnapshot.url)}
                              className={cn(
                                'flex items-center gap-2.5 p-2 rounded-xl border cursor-pointer transition-all duration-150 hover:-translate-y-0.5 backdrop-blur-md',
                                isMine
                                  ? 'bg-white/15 border-white/25 hover:bg-white/25'
                                  : 'bg-white/30 border-white/70 hover:border-[#E46E2E]/60'
                              )}
                            >
                              {msg.attachedItemSnapshot.thumbnail && (
                                <img
                                  src={msg.attachedItemSnapshot.thumbnail}
                                  alt={msg.attachedItemSnapshot.title}
                                  className="w-11 h-11 rounded-lg object-cover shrink-0"
                                  loading="lazy"
                                  decoding="async"
                                />
                              )}
                              <div className="min-w-0 flex-1">
                                <span
                                  className={cn(
                                    'text-[10px] font-semibold uppercase',
                                    isMine ? 'text-orange-100' : 'text-[#E46E2E]'
                                  )}
                                >
                                  {msg.attachedItemSnapshot.itemType === 'AUCTION'
                                    ? 'Phiên đấu giá'
                                    : 'Sản phẩm trao đổi'}
                                </span>
                                <p
                                  className={cn(
                                    'text-xs font-bold truncate',
                                    isMine ? 'text-white' : 'text-on-surface'
                                  )}
                                >
                                  {msg.attachedItemSnapshot.title}
                                </p>
                                {msg.attachedItemSnapshot.variantName && (
                                  <p
                                    className={cn(
                                      'text-[10px] truncate',
                                      isMine ? 'text-white/80' : 'text-secondary'
                                    )}
                                  >
                                    Phân loại: {msg.attachedItemSnapshot.variantName}
                                  </p>
                                )}
                                {msg.attachedItemSnapshot.price != null && (
                                  <p
                                    className={cn(
                                      'text-[11px] font-bold',
                                      isMine ? 'text-white' : 'text-[#E46E2E]'
                                    )}
                                  >
                                    {formatCurrency(
                                      msg.attachedItemSnapshot.price,
                                      msg.attachedItemSnapshot.currency
                                    )}
                                  </p>
                                )}
                              </div>
                            </div>
                          )}

                          {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {msg.attachments.map((att, idx) => (
                                <ChatAttachmentImage
                                  key={att.attachmentId || att.attachmentToken || idx}
                                  attachment={att}
                                />
                              ))}
                            </div>
                          )}

                          {msg.content && (
                            <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                          )}
                          {isLastInGroup && (
                            <div
                              className={cn(
                                'text-[10px] tabular-nums leading-none pt-0.5',
                                isMine ? 'text-white/80 text-right' : 'text-secondary/80 text-left'
                              )}
                              title={formatDateTime(msg.createdAt)}
                            >
                              {formatShortTime(msg.createdAt) || formatDateTime(msg.createdAt)}
                            </div>
                          )}
                          </div>
                        </LiquidGlassCard>
                        </div>

                        {msg._optimisticStatus === 'sending' && (
                          <div
                            data-testid="chat-msg-sending-spinner"
                            aria-label="Đang gửi"
                            title="Đang gửi..."
                            className="mt-1 px-1 flex items-center justify-end"
                          >
                            <span
                              className="inline-block w-2.5 h-2.5 rounded-full border-[1.5px] border-[#E46E2E]/30 border-t-[#E46E2E] animate-spin"
                              aria-hidden="true"
                            />
                          </div>
                        )}

                        {msg._optimisticStatus === 'error' && (
                          <div className="mt-1 px-1 flex items-center gap-1 text-[10px] text-red-600 font-medium">
                            <span className="material-symbols-outlined text-[12px]">error</span>
                            <span>{msg._errorText || 'Gửi thất bại'}</span>
                          </div>
                        )}
                        </div>
                      </Fragment>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Pending Attached Product Draft Bar */}
              {pendingAttachedItem && (
                <div className="px-3.5 py-2 bg-orange-50 border-t border-orange-200 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {pendingAttachedItem.thumbnail && (
                      <img
                        src={pendingAttachedItem.thumbnail}
                        alt={pendingAttachedItem.title}
                        className="w-9 h-9 rounded-lg object-cover border border-orange-200 shrink-0"
                        loading="lazy"
                        decoding="async"
                      />
                    )}
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold text-[#E46E2E] uppercase">
                        Đang đính kèm{' '}
                        {pendingAttachedItem.itemType === 'AUCTION' ? 'lô đấu giá' : 'sản phẩm'}
                      </span>
                      <p className="text-xs font-semibold text-on-surface truncate">
                        {pendingAttachedItem.title}
                      </p>
                      {(pendingAttachedItem.variantName || pendingAttachedItem.price != null) && (
                        <p className="text-[11px] text-secondary truncate">
                          {pendingAttachedItem.variantName && (
                            <span className="mr-1.5">{pendingAttachedItem.variantName} ·</span>
                          )}
                          {pendingAttachedItem.price != null && (
                            <span className="font-bold text-[#E46E2E]">
                              {formatCurrency(
                                pendingAttachedItem.price,
                                pendingAttachedItem.currency
                              )}
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={clearPendingAttachedItem}
                    aria-label="Bỏ đính kèm sản phẩm"
                    className="w-7 h-7 text-secondary hover:text-on-surface cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </Button>
                </div>
              )}

              {/* Pending Image Files Preview Bar */}
              {pendingFiles.length > 0 && (
                <div className="px-3.5 py-2 bg-surface-container-low border-t border-line flex items-center gap-2 overflow-x-auto shrink-0">
                  {pendingFiles.map((file, idx) => (
                    <div
                      key={`${file.name}-${idx}`}
                      className="relative flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container-lowest border border-line text-[11px] shrink-0"
                    >
                      <span className="material-symbols-outlined text-[14px] text-[#E46E2E]">
                        image
                      </span>
                      <span className="max-w-[110px] truncate text-on-surface">{file.name}</span>
                      <button
                        type="button"
                        onClick={() => handleRemovePendingFile(idx)}
                        aria-label={`Bỏ ảnh ${file.name}`}
                        className="text-secondary hover:text-on-surface cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[14px]">close</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <Separator />

              {/* Message Input Form */}
              {isConversationClosed ? (
                <div className="p-3 bg-surface-container-low text-center text-xs text-secondary shrink-0">
                  Hội thoại này đã được đóng, không thể gửi thêm tin nhắn.
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  className="p-3 bg-surface-container-lowest flex items-center gap-2 shrink-0"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.heic,.heif,.avif,.bmp,.gif,.tif,.tiff,.jfif"
                    multiple
                    onChange={handleFilesSelected}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={pendingFiles.length >= 6}
                    onClick={() => fileInputRef.current?.click()}
                    aria-label="Đính kèm hình ảnh"
                    title="Đính kèm hình ảnh (tối đa 6 ảnh)"
                    className="w-9 h-9 rounded-xl text-secondary hover:text-[#E46E2E] hover:bg-orange-50 cursor-pointer shrink-0"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      add_photo_alternate
                    </span>
                  </Button>
                  <Input
                    ref={messageInputRef}
                    type="text"
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Nhập tin nhắn trao đổi..."
                    className="flex-1 h-9 px-3.5 text-xs bg-surface-container-low border-line rounded-xl focus:border-[#E46E2E] focus:ring-[#E46E2E]/15"
                  />
                  <Button
                    type="submit"
                    aria-label="Gửi tin nhắn"
                    disabled={!draftText.trim() && !pendingAttachedItem && pendingFiles.length === 0}
                    className="h-9 px-4 rounded-xl bg-[#E46E2E] hover:bg-[#C2571D] active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
                  >
                    <span className="material-symbols-outlined text-[16px]">send</span>
                    <span>Gửi</span>
                  </Button>
                </form>
              )}
            </>
          )}
        </section>
      </div>
      </Card>
    </div>
  );
}

export default ChatWidget;
