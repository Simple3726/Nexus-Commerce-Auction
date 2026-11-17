import { useEffect, useMemo, useRef, useState } from 'react';
import { CHAT_CHANNEL_TYPES, CHAT_PARTICIPANT_ROLES } from '../../api/chat';
import { useChat } from '../../context/ChatContext';
import { getAuthUser } from '../../utils/auth';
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
};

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
  const seller = participants.find((p) => p.role === CHAT_PARTICIPANT_ROLES.SELLER);
  const other = participants.find((p) => p.userId !== currentUserId);
  return seller || other || participants[0] || { name: 'Hội thoại NEXUS' };
}

export function ChatWidget() {
  const {
    isAuthenticated,
    isOpen,
    isMinimized,
    isLoadingList,
    isLoadingMessages,
    isSending,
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
    sendMessage,
    refreshConversations,
  } = useChat();

  const [draftText, setDraftText] = useState('');
  const [isDockHovered, setIsDockHovered] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [showParticipantsPanel, setShowParticipantsPanel] = useState(false);
  const [showSharedItemsPanel, setShowSharedItemsPanel] = useState(false);
  const [mobileView, setMobileView] = useState('list');
  const containerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const closingTimeoutRef = useRef(null);

  const currentUser = getAuthUser();
  const currentUserId = currentUser?.id || 'usr-current-buyer';

  const recentConversations = useMemo(() => {
    if (!recentChattedIds || recentChattedIds.length === 0) return [];
    return conversations.filter((c) => recentChattedIds.includes(c.id));
  }, [conversations, recentChattedIds]);

  const handleClose = () => {
    if (isClosing) return;
    setIsClosing(true);
    closingTimeoutRef.current = setTimeout(() => {
      setIsMinimized(true);
      setIsClosing(false);
    }, 280);
  };

  useEffect(() => {
    return () => {
      if (closingTimeoutRef.current) {
        clearTimeout(closingTimeoutRef.current);
      }
    };
  }, []);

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
  }, [isOpen, isMinimized, isClosing]);

  useEffect(() => {
    if (activeConversationId) {
      setMobileView('thread');
    }
  }, [activeConversationId]);

  useEffect(() => {
    if (isOpen && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages.length, activeConversationId]);

  if (!isAuthenticated) return null;

  const activeChannelMeta =
    CHANNEL_META[activeConversation?.channelType] || CHANNEL_META[CHAT_CHANNEL_TYPES.COMMERCE];
  const activePartner = activeConversation
    ? getPartnerDisplay(activeConversation, currentUserId)
    : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if ((!draftText.trim() && !pendingAttachedItem) || isSending) return;
    const textToSend = draftText;
    setDraftText('');
    await sendMessage({ content: textToSend });
  };

  if (!isOpen || isMinimized) {
    const avatarListSource = recentConversations.length > 0 ? recentConversations : conversations;
    const visibleStacked = avatarListSource.slice(0, 3);
    const extraCount = Math.max(0, avatarListSource.length - 3);
    const totalUnreadInDock = avatarListSource.reduce(
      (sum, c) => sum + Number(c.unreadCount || 0),
      0
    );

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
      setIsDockHovered(false);
      if (conversations.length === 0) {
        refreshConversations();
      }
    };

    return (
      <div
        ref={containerRef}
        className="fixed bottom-4 right-4 z-50 origin-bottom-right animate-chatbox-dock"
      >
        {conversations.length > 0 ? (
          /* Avatar Dock replaces the round button after conversations are loaded */
          <Card
            role="dialog"
            aria-label="Hộp thoại tin nhắn thu gọn"
            data-testid="nexus-chatbox-dialog"
            onMouseEnter={() => setIsDockHovered(true)}
            onMouseLeave={() => setIsDockHovered(false)}
            className={cn(
              'bg-surface-container-lowest/95 backdrop-blur-xl border border-line rounded-full shadow-lg transition-all overflow-hidden',
              isDockHovered
                ? 'duration-350 ease-[cubic-bezier(0.16,1,0.3,1)] min-w-[240px] max-w-[380px] px-3.5 py-1.5'
                : 'duration-550 ease-[cubic-bezier(0.16,1,0.3,1)] max-w-[96px] px-2.5 py-1.5'
            )}
          >
            {!isDockHovered ? (
              /* Idle compact state: max width = 2 avatars side-by-side, up to 3 overlapping + "+N" */
              <button
                type="button"
                data-testid="nexus-chatbox-minimized-avatars"
                onClick={() => handleOpenChat()}
                title="Mở cuộc trò chuyện gần đây"
                aria-label="Mở rộng hộp thoại chat"
                className="relative flex items-center justify-center w-full cursor-pointer focus:outline-none animate-chatbox-stack"
              >
                <div className="flex items-center -space-x-3">
                  {visibleStacked.map((conv, idx) => {
                    const partner = getPartnerDisplay(conv, currentUserId);
                    return (
                      <div
                        key={conv.id}
                        style={{ zIndex: 3 - idx }}
                        className="w-9 h-9 rounded-full bg-[#E46E2E] text-white font-bold text-[11px] flex items-center justify-center overflow-hidden ring-2 ring-white shadow-2xs shrink-0 transition-transform duration-300 ease-out"
                      >
                        {partner.avatar ? (
                          <img
                            src={partner.avatar}
                            alt={partner.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          (partner.name || 'NX').slice(0, 2).toUpperCase()
                        )}
                      </div>
                    );
                  })}
                  {extraCount > 0 && (
                    <div
                      style={{ zIndex: 0 }}
                      className="w-9 h-9 rounded-full bg-orange-100 text-[#C2571D] font-bold text-[11px] flex items-center justify-center ring-2 ring-white shrink-0 transition-transform duration-300 ease-out"
                    >
                      +{extraCount}
                    </div>
                  )}
                </div>
                {totalUnreadInDock > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E46E2E] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white z-10 transition-transform duration-300 ease-out">
                    {totalUnreadInDock}
                  </span>
                )}
              </button>
            ) : (
              /* Hover expanded horizontal strip: min-width >= 4 avatars, horizontally scrollable */
              <div
                data-testid="nexus-chatbox-minimized-avatars"
                className="flex items-center gap-2.5 overflow-x-auto pb-0.5 animate-chatbox-expand"
              >
                {conversations.map((conv) => {
                  const partner = getPartnerDisplay(conv, currentUserId);
                  const isSelected = conv.id === activeConversationId;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => {
                        handleOpenChat(conv.id);
                        setMobileView('thread');
                      }}
                      title={partner.name}
                      className="group relative shrink-0 cursor-pointer focus:outline-none py-0.5"
                    >
                      <div
                        className={cn(
                          'w-10 h-10 rounded-full bg-[#E46E2E] text-white font-bold text-xs flex items-center justify-center overflow-hidden transition-transform duration-150 group-hover:-translate-y-0.5',
                          isSelected ? 'ring-2 ring-[#E46E2E] ring-offset-2' : 'ring-1 ring-line'
                        )}
                      >
                        {partner.avatar ? (
                          <img
                            src={partner.avatar}
                            alt={partner.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          (partner.name || 'NX').slice(0, 2).toUpperCase()
                        )}
                      </div>
                      {conv.unreadCount > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#E46E2E] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white transition-transform duration-300 ease-out">
                          {conv.unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => handleOpenChat()}
                  aria-label="Mở rộng hộp thoại chat"
                  title="Mở rộng"
                  className="w-9 h-9 rounded-full shrink-0 text-secondary hover:text-[#E46E2E] hover:bg-orange-50 active:scale-90 transition-all duration-300 ease-out cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">open_in_full</span>
                </Button>
              </div>
            )}
          </Card>
        ) : (
          /* Before loading conversations: show the round chat button */
          <button
            type="button"
            data-testid="nexus-chatbox-dialog"
            onClick={() => handleOpenChat()}
            aria-label="Mở hộp thoại chat NEXUS"
            title="Tin nhắn & Trao đổi NEXUS"
            className="relative w-12 h-12 rounded-full bg-[#E46E2E] hover:bg-[#C2571D] active:scale-95 text-white shadow-xl hover:shadow-2xl flex items-center justify-center transition-all duration-300 ease-out cursor-pointer focus:outline-none ring-2 ring-white shrink-0"
          >
            <span className="material-symbols-outlined text-[22px]">forum</span>
            {totalUnread > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E46E2E] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white shadow-2xs">
                {totalUnread > 99 ? '99+' : totalUnread}
              </span>
            )}
          </button>
        )}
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
          'fixed bottom-4 right-4 z-50 w-[820px] max-w-[calc(100vw-2rem)] h-[600px] max-h-[calc(100vh-2rem)] bg-surface-container-lowest border border-surface-container-high rounded-2xl shadow-2xl flex flex-col overflow-hidden origin-bottom-right transition-all',
          isClosing ? 'animate-chatbox-close' : 'animate-chatbox-open'
        )}
      >
      {/* Top Bar */}
      <div className="px-5 py-3.5 bg-[#E46E2E] text-white flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[18px] text-white">forum</span>
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold tracking-tight leading-tight">
              Tin nhắn &amp; Trao đổi NEXUS
            </h2>
            <p className="text-[11px] text-white/85 truncate">
              Sản phẩm · Đấu giá · Khiếu nại đơn hàng
            </p>
          </div>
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

      {/* Main 2-Column Body */}
      <div className="flex-1 min-h-0 flex">
        {/* Left Sidebar: Conversations List */}
        <aside
          className={cn(
            mobileView === 'thread' ? 'hidden md:flex' : 'flex',
            'w-full md:w-[310px] border-r border-line flex-col bg-surface-container-low/70 shrink-0'
          )}
        >
          {/* Search & Channel Filter Tabs */}
          <div className="p-3 border-b border-line space-y-2.5 bg-surface-container-lowest">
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
              <TabsList className="!flex w-full items-center justify-between p-1 rounded-xl gap-1 bg-surface-container-low !overflow-visible">
                {FILTER_TABS.map((tab) => (
                  <TabsTrigger
                    key={tab.id}
                    value={tab.id}
                    className="flex-1 !px-2 !py-1.5 !text-[11px] rounded-lg justify-center text-center data-[state=active]:text-[#E46E2E] data-[state=active]:border-orange-200"
                  >
                    {tab.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>

          {/* Conversation Items */}
          <div className="flex-1 overflow-y-auto divide-y divide-line/60">
            {isLoadingList && conversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-secondary">Đang tải hội thoại...</div>
            ) : conversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-secondary">
                Chưa có cuộc trò chuyện nào.
              </div>
            ) : (
              conversations.map((conv) => {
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
              <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-2 bg-surface-container-low/50 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setMobileView('list')}
                    className="md:hidden w-8 h-8 rounded-lg"
                    aria-label="Quay lại danh sách"
                  >
                    <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                  </Button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs sm:text-sm font-bold text-on-surface truncate">
                        {activePartner?.name}
                      </h3>
                      <Badge
                        variant="outline"
                        className={cn(
                          'inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold shrink-0',
                          activeChannelMeta.badgeClass
                        )}
                      >
                        <span className="material-symbols-outlined text-[12px]">
                          {activeChannelMeta.icon}
                        </span>
                        {activeChannelMeta.label}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-secondary truncate mt-0.5">
                      Bắt đầu: {formatDateTime(activeConversation.createdAt)} ·{' '}
                      {(activeConversation.participants || []).length} người tham gia
                    </p>
                  </div>
                </div>

                {/* Toggle Info & Shared Items */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant={showParticipantsPanel ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => {
                      setShowParticipantsPanel((v) => !v);
                      setShowSharedItemsPanel(false);
                    }}
                    className={cn(
                      'h-7 px-2.5 rounded-lg text-[11px] font-semibold active:scale-[0.98] transition-all cursor-pointer',
                      showParticipantsPanel && 'bg-[#E46E2E] text-white border-[#E46E2E] hover:bg-[#C2571D]'
                    )}
                  >
                    <span className="material-symbols-outlined text-[14px]">group</span>
                    <span className="hidden sm:inline">Thành viên</span>
                  </Button>

                  <Button
                    type="button"
                    variant={showSharedItemsPanel ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => {
                      setShowSharedItemsPanel((v) => !v);
                      setShowParticipantsPanel(false);
                    }}
                    className={cn(
                      'h-7 px-2.5 rounded-lg text-[11px] font-semibold active:scale-[0.98] transition-all cursor-pointer',
                      showSharedItemsPanel && 'bg-[#E46E2E] text-white border-[#E46E2E] hover:bg-[#C2571D]'
                    )}
                  >
                    <span className="material-symbols-outlined text-[14px]">inventory_2</span>
                    <span>SP đã gửi ({sharedItems.length})</span>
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
                className="flex-1 overflow-y-auto p-4 space-y-3.5 relative"
                style={{
                  background:
                    'radial-gradient(circle at 15% 20%, rgba(228, 110, 46, 0.22) 0%, transparent 45%), radial-gradient(circle at 85% 75%, rgba(251, 146, 60, 0.24) 0%, transparent 50%), radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.9) 0%, #F7F2EA 100%)',
                }}
              >
                {isLoadingMessages && messages.length === 0 ? (
                  <div className="text-center text-xs text-secondary py-8">
                    Đang tải tin nhắn...
                  </div>
                ) : messages.length === 0 ? (
                  <div className="text-center text-xs text-secondary py-8">
                    Hãy gửi tin nhắn đầu tiên để bắt đầu trao đổi.
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderId === currentUserId;
                    const isSystem = msg.messageType === 'SYSTEM';
                    const roleMeta = ROLE_META[msg.senderRole] || ROLE_META.BUYER;

                    if (isSystem) {
                      return (
                        <div key={msg.id} className="flex justify-center">
                          <div className="max-w-md px-3.5 py-2 rounded-xl backdrop-blur-md bg-white/40 border border-orange-200/80 text-[11px] text-[#9A3412] text-center shadow-2xs">
                            <span className="font-semibold">{msg.senderName}: </span>
                            <span>{msg.content}</span>
                            <span className="block text-[10px] text-[#C2571D]/80 mt-0.5">
                              {formatDateTime(msg.createdAt)}
                            </span>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={msg.id}
                        className={cn('flex flex-col', isMine ? 'items-end' : 'items-start')}
                      >
                        <div className="flex items-center gap-1.5 mb-1 px-1">
                          <span className="text-[11px] font-semibold text-on-surface">
                            {isMine ? 'Bạn' : msg.senderName}
                          </span>
                          <Badge
                            variant="outline"
                            className={cn('px-1.5 py-0 text-[9px] font-semibold', roleMeta.className)}
                          >
                            {roleMeta.label}
                          </Badge>
                          <span className="text-[10px] text-secondary">
                            {formatDateTime(msg.createdAt)}
                          </span>
                        </div>

                        <LiquidGlassCard
                          draggable={false}
                          shadowIntensity="xs"
                          glowIntensity="none"
                          blurIntensity="xl"
                          borderRadius="16px"
                          className={cn(
                            'max-w-[82%] px-4 py-3 text-xs',
                            isMine
                              ? 'bg-[#E46E2E]/85 text-white'
                              : 'bg-white/20 text-on-surface'
                          )}
                        >
                          <div className="space-y-2">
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

                          {msg.content && (
                            <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                          )}
                          </div>
                        </LiquidGlassCard>
                      </div>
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

              <Separator />

              {/* Message Input Form */}
              <form
                onSubmit={handleSubmit}
                className="p-3 bg-surface-container-lowest flex items-center gap-2 shrink-0"
              >
                <Input
                  type="text"
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder="Nhập tin nhắn trao đổi..."
                  className="flex-1 h-9 px-3.5 text-xs bg-surface-container-low border-line rounded-xl focus:border-[#E46E2E] focus:ring-[#E46E2E]/15"
                />
                <Button
                  type="submit"
                  aria-label="Gửi tin nhắn"
                  disabled={isSending || (!draftText.trim() && !pendingAttachedItem)}
                  className="h-9 px-4 rounded-xl bg-[#E46E2E] hover:bg-[#C2571D] active:scale-[0.98] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]">send</span>
                  <span>{isSending ? 'Đang gửi' : 'Gửi'}</span>
                </Button>
              </form>
            </>
          )}
        </section>
      </div>
      </Card>
    </div>
  );
}

export default ChatWidget;
