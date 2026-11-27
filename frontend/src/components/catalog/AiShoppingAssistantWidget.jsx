import { useState, useEffect, useRef, useCallback } from 'react';
import { askAiShoppingAssistant } from '../../api/catalog';
import { formatVND } from '../../utils/currency';
import { saveRecentSearch } from '../../utils/recentSearchHistory';

export const AI_POLICY_CONSENT_STORAGE_KEY = 'nexus_ai_privacy_consent_v1';
export const AI_POLICY_VERSION = 'v1.0';

const readStoredPolicyConsent = () => {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const raw = window.localStorage.getItem(AI_POLICY_CONSENT_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Boolean(parsed?.accepted && parsed?.policyVersion === AI_POLICY_VERSION);
  } catch {
    return false;
  }
};

const writeStoredPolicyConsent = (accepted) => {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (accepted) {
      window.localStorage.setItem(
        AI_POLICY_CONSENT_STORAGE_KEY,
        JSON.stringify({
          accepted: true,
          policyVersion: AI_POLICY_VERSION,
          acceptedAt: new Date().toISOString(),
        })
      );
    } else {
      window.localStorage.removeItem(AI_POLICY_CONSENT_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
};

const INITIAL_ASSISTANT_MESSAGE = {
  id: 'welcome-msg',
  role: 'assistant',
  action: 'WELCOME',
  content:
    'Xin chào! Mình là **Trợ lý Mua sắm AI của NEXUS**.\nBạn đang muốn mua món hàng gì (ví dụ: *"Tôi muốn mua laptop"*, *"Tìm tai nghe chống ồn"*, *"Mua đồng hồ cơ"*)? Mình sẽ hỏi nhanh nhu cầu rồi lọc danh sách chuẩn nhất để bạn bấm tìm ngay trên thanh Search nhé!',
  clarificationOptions: [
    'Tôi muốn mua laptop',
    'Tìm tai nghe chống ồn Studio',
    'Tôi muốn mua đồng hồ cơ',
    'Tìm bàn phím cơ lập trình',
  ],
  suggestedQueries: [],
  products: [],
  relatedProducts: [],
};

export const AiShoppingAssistantWidget = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [hasPolicyConsent, setHasPolicyConsent] = useState(() => readStoredPolicyConsent());
  const [isPolicyChecked, setIsPolicyChecked] = useState(() => readStoredPolicyConsent());
  const [pendingQueryAfterConsent, setPendingQueryAfterConsent] = useState('');
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [requirementState, setRequirementState] = useState(null);
  const [messages, setMessages] = useState([INITIAL_ASSISTANT_MESSAGE]);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    if (messagesEndRef.current?.scrollIntoView) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, []);

  useEffect(() => {
    if (isOpen && hasPolicyConsent) {
      scrollToBottom();
      const timer = setTimeout(() => inputRef.current?.focus(), 120);
      return () => clearTimeout(timer);
    }
  }, [isOpen, hasPolicyConsent, messages.length, scrollToBottom]);

  const handleSendMessage = useCallback(
    async (rawText, overrideState = undefined, consentOverride = undefined) => {
      const effectiveConsent = consentOverride !== undefined ? consentOverride : hasPolicyConsent;
      const text = String(rawText ?? inputValue ?? '').trim();
      if (!text || isLoading) return;

      if (!effectiveConsent) {
        setPendingQueryAfterConsent(text);
        return;
      }

      const activeState = overrideState !== undefined ? overrideState : requirementState;
      const userTurn = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: text,
      };

      const historyPayload = messages
        .filter((m) => m.role === 'user' || m.role === 'assistant')
        .slice(-8)
        .map((m) => ({ role: m.role, content: m.content }));

      setMessages((prev) => [...prev, userTurn]);
      setInputValue('');
      setIsLoading(true);

      try {
        const res = await askAiShoppingAssistant({
          message: text,
          history: historyPayload,
          requirementState: activeState,
          policyAccepted: true,
        });

        if (res?.requirementState) {
          setRequirementState(res.requirementState);
        }

        const assistantTurn = {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          action: res?.action || 'SEARCH',
          content:
            res?.reply ||
            'Mình đã cập nhật danh sách gợi ý bên dưới. Bạn bấm vào mục bất kỳ để tìm trên thanh Search nhé!',
          clarificationOptions: Array.isArray(res?.clarificationOptions)
            ? res.clarificationOptions
            : [],
          suggestedQueries: Array.isArray(res?.suggestedQueries) ? res.suggestedQueries : [],
          products: Array.isArray(res?.products) ? res.products : [],
          relatedProducts: Array.isArray(res?.relatedProducts) ? res.relatedProducts : [],
          searchQuery: res?.searchQuery || null,
          aiProvider: res?.aiProvider || 'FALLBACK_RULE_ENGINE',
        };

        setMessages((prev) => [...prev, assistantTurn]);
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: `assistant-err-${Date.now()}`,
            role: 'assistant',
            action: 'ERROR',
            content: 'Hiện tại Trợ lý AI đang bận, bạn vui lòng thử lại hoặc bấm vào từ khóa gợi ý nhé.',
            clarificationOptions: ['Tôi muốn mua laptop', 'Tìm tai nghe Studio', 'Đồng hồ cơ'],
            suggestedQueries: [],
            products: [],
            relatedProducts: [],
          },
        ]);
      } finally {
        setIsLoading(false);
      }
    },
    [hasPolicyConsent, inputValue, isLoading, messages, requirementState]
  );

  const handleConfirmPolicyConsent = () => {
    if (!isPolicyChecked) return;
    writeStoredPolicyConsent(true);
    setHasPolicyConsent(true);
    if (pendingQueryAfterConsent) {
      const queued = pendingQueryAfterConsent;
      setPendingQueryAfterConsent('');
      handleSendMessage(queued, undefined, true);
    }
  };

  const handleRevokeOrReviewPolicy = () => {
    writeStoredPolicyConsent(false);
    setHasPolicyConsent(false);
    setIsPolicyChecked(false);
  };

  const handleDeclinePolicy = () => {
    writeStoredPolicyConsent(false);
    setHasPolicyConsent(false);
    setIsPolicyChecked(false);
    setPendingQueryAfterConsent('');
    setIsOpen(false);
  };

  // Listen to global open triggers from CatalogHeader ("✨ Trợ lý AI" button) or other pages
  useEffect(() => {
    const handleOpenAssistant = (e) => {
      const latestConsent = readStoredPolicyConsent();
      setHasPolicyConsent(latestConsent);
      setIsPolicyChecked(latestConsent);
      setIsOpen(true);

      const initialQuery = e?.detail?.initialQuery ? String(e.detail.initialQuery).trim() : '';
      if (initialQuery && e?.detail?.autoSend) {
        if (latestConsent) {
          handleSendMessage(initialQuery, undefined, true);
        } else {
          setPendingQueryAfterConsent(initialQuery);
          setInputValue(initialQuery);
        }
      } else if (initialQuery && !inputValue) {
        setInputValue(initialQuery);
      }
    };
    window.addEventListener('nexus_open_ai_assistant', handleOpenAssistant);
    return () => window.removeEventListener('nexus_open_ai_assistant', handleOpenAssistant);
  }, [handleSendMessage, inputValue]);

  /**
   * Pushes the clicked suggestion or product onto the top CatalogHeader search bar
   * and automatically triggers search on ProductListPage for that product + related products.
   */
  const applySelectionToSearchBar = ({
    query,
    minPrice = null,
    maxPrice = null,
    condition = null,
    categoryId = null,
    focusProductId = null,
  }) => {
    const cleanQuery = String(query || '').trim();
    if (!cleanQuery) return;

    saveRecentSearch(cleanQuery, true);

    const params = new URLSearchParams();
    params.set('q', cleanQuery);
    params.set('sort', 'relevance');
    if (minPrice != null && Number(minPrice) > 0) {
      params.set('minPrice', String(minPrice));
    }
    if (maxPrice != null && Number(maxPrice) > 0) {
      params.set('maxPrice', String(maxPrice));
    }
    if (condition && condition !== 'all') {
      params.set('condition', String(condition));
    }
    if (categoryId) {
      params.set('categoryId', String(categoryId));
    }
    if (focusProductId) {
      params.set('aiProductId', String(focusProductId));
    }

    const targetUrl = `/products?${params.toString()}`;

    // 1. Broadcast to CatalogHeader & ProductListPage so the top search input fills immediately
    window.dispatchEvent(
      new CustomEvent('nexus_ai_apply_search', {
        detail: {
          query: cleanQuery,
          minPrice,
          maxPrice,
          condition,
          categoryId,
          focusProductId,
        },
      })
    );

    // 2. Navigate / update URL to trigger authoritative search & related products view
    if (window.location.pathname === '/products' || window.location.pathname === '/marketplace') {
      window.history.pushState({}, '', targetUrl);
      window.dispatchEvent(new PopStateEvent('popstate'));
    } else if (window.nexusNavigate) {
      window.nexusNavigate(targetUrl);
    } else {
      window.history.pushState({}, '', targetUrl);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleResetConversation = () => {
    setRequirementState(null);
    setMessages([INITIAL_ASSISTANT_MESSAGE]);
    setInputValue('');
  };

  const formatSimpleMarkdown = (text = '') => {
    const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={idx} className="font-bold text-[#1b1c1a]">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  return (
    <>
      {/* Floating Quick Trigger Button (Bottom Left on Desktop so it never collides with Seller ChatWidget on Bottom Right) */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => {
            const latestConsent = readStoredPolicyConsent();
            setHasPolicyConsent(latestConsent);
            setIsPolicyChecked(latestConsent);
            setIsOpen(true);
          }}
          data-testid="ai-assistant-floating-trigger"
          aria-label="Mở Trợ lý Mua sắm AI"
          className="fixed bottom-5 left-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-gradient-to-r from-[#E46E2E] to-[#C2410C] text-white text-xs sm:text-sm font-bold shadow-lg hover:shadow-xl hover:scale-[1.02] active:scale-95 transition-all cursor-pointer border border-white/20"
        >
          <span className="material-symbols-outlined text-[18px]">auto_awesome</span>
          <span>Trợ lý Mua sắm AI</span>
        </button>
      )}

      {/* AI Shopping Assistant Drawer / Chatbox */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Trợ lý Mua sắm AI NEXUS"
          data-testid="ai-shopping-assistant-dialog"
          className="fixed bottom-4 left-4 sm:bottom-6 sm:left-6 z-50 w-[calc(100vw-2rem)] sm:w-[420px] max-h-[84vh] bg-[#FAF9F5] border border-[#E5E5E0] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-gradient-to-r from-[#1b1c1a] via-[#2c2520] to-[#E46E2E] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px] text-[#FFD9C2]">
                  auto_awesome
                </span>
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold leading-tight truncate">
                  Trợ lý Mua sắm AI NEXUS
                </h3>
                <p className="text-[11px] text-white/80 truncate">
                  Tư vấn nhu cầu • Bấm chọn đẩy thẳng lên thanh Search
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {hasPolicyConsent && (
                <button
                  type="button"
                  onClick={handleResetConversation}
                  title="Làm mới hội thoại"
                  aria-label="Làm mới hội thoại"
                  className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">refresh</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Đóng Trợ lý AI"
                aria-label="Đóng Trợ lý AI"
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
          </div>

          {!hasPolicyConsent ? (
            /* System Policy Verification & Data Sharing Consent Gate */
            <div
              data-testid="ai-policy-consent-gate"
              className="p-4 sm:p-5 space-y-4 overflow-y-auto text-[#1b1c1a]"
            >
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#FFF5EE] border border-[#F3DFD1]">
                <span className="material-symbols-outlined text-[22px] text-[#E46E2E] shrink-0 mt-0.5">
                  verified_user
                </span>
                <div className="space-y-1">
                  <h4 className="text-xs sm:text-sm font-bold text-[#9A3412]">
                    Xác nhận Chính sách Chia sẻ Dữ liệu Trợ lý A.I
                  </h4>
                  <p className="text-[11px] sm:text-xs text-[#7C2D12] leading-relaxed">
                    Trước khi bắt đầu trò chuyện với Trợ lý Mua sắm A.I, vui lòng xem và xác nhận
                    chính sách xử lý dữ liệu của hệ thống NEXUS:
                  </p>
                </div>
              </div>

              <div className="bg-white border border-[#E5E5E0] rounded-xl p-3.5 space-y-2.5 text-xs leading-relaxed shadow-2xs">
                <div className="flex items-start gap-2">
                  <span className="material-symbols-outlined text-[16px] text-[#E46E2E] shrink-0 mt-0.5">
                    hub
                  </span>
                  <p>
                    <strong>1. Chia sẻ với Nền tảng (Platform):</strong> Nội dung câu hỏi, tiêu chí
                    sản phẩm, ngân sách và ngữ cảnh hội thoại của bạn sẽ được chia sẻ với hệ thống{' '}
                    <strong>NEXUS</strong> để phân tích nhu cầu và truy vấn danh mục sản phẩm.
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="material-symbols-outlined text-[16px] text-[#E46E2E] shrink-0 mt-0.5">
                    share
                  </span>
                  <p>
                    <strong>2. Chia sẻ với Đối tác A.I Bên thứ 3:</strong> Thông tin bạn nhập trong
                    Trợ lý A.I sẽ được chuyển tiếp tới đối tác cung cấp mô hình trí tuệ nhân tạo bên
                    thứ 3 (ví dụ: <strong>Google Gemini API</strong>) để xử lý ngôn ngữ tự nhiên và
                    tạo gợi ý mua sắm.
                  </p>
                </div>
                <div className="flex items-start gap-2">
                  <span className="material-symbols-outlined text-[16px] text-amber-600 shrink-0 mt-0.5">
                    shield_lock
                  </span>
                  <p>
                    <strong>3. Khuyến cáo bảo mật:</strong> Tuyệt đối không nhập mật khẩu, mã OTP,
                    thông tin thẻ thanh toán hoặc dữ liệu định danh nhạy cảm vào khung chat A.I.
                  </p>
                </div>
              </div>

              <label
                htmlFor="nexus-ai-policy-checkbox"
                className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-[#E5E5E0] hover:border-[#E46E2E] cursor-pointer select-none transition-colors"
              >
                <input
                  id="nexus-ai-policy-checkbox"
                  type="checkbox"
                  data-testid="ai-policy-consent-checkbox"
                  checked={isPolicyChecked}
                  onChange={(e) => setIsPolicyChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#D4D4D0] text-[#E46E2E] focus:ring-[#E46E2E] cursor-pointer"
                />
                <span className="text-xs font-medium text-[#1b1c1a] leading-snug">
                  Tôi đã đọc, hiểu rõ và đồng ý rằng khi sử dụng Trợ lý A.I, thông tin hội thoại sẽ
                  được chia sẻ cho nền tảng NEXUS và bên thứ 3 theo chính sách hệ thống.
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  data-testid="ai-policy-decline-btn"
                  onClick={handleDeclinePolicy}
                  className="px-3.5 py-2 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#F4F4F0] text-xs font-semibold text-[#52525B] transition-colors cursor-pointer"
                >
                  Từ chối & Đóng
                </button>
                <button
                  type="button"
                  data-testid="ai-policy-accept-btn"
                  disabled={!isPolicyChecked}
                  onClick={handleConfirmPolicyConsent}
                  className="px-4 py-2 rounded-xl bg-[#E46E2E] hover:bg-[#C2410C] disabled:opacity-45 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                >
                  <span className="material-symbols-outlined text-[16px]">task_alt</span>
                  <span>Đồng ý & Bắt đầu sử dụng</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Policy Consent Active Notice Bar */}
              <div
                data-testid="ai-policy-active-banner"
                className="px-3.5 py-1.5 bg-[#F4F3EE] border-b border-[#E5E5E0] flex items-center justify-between gap-2 text-[10px] text-[#52525B] shrink-0"
              >
                <span className="flex items-center gap-1 truncate">
                  <span className="material-symbols-outlined text-[13px] text-emerald-700">
                    verified_user
                  </span>
                  <span className="truncate">
                    Đã đồng ý chia sẻ thông tin với Nền tảng & Đối tác A.I bên thứ 3
                  </span>
                </span>
                <button
                  type="button"
                  data-testid="ai-policy-review-btn"
                  onClick={handleRevokeOrReviewPolicy}
                  className="font-semibold text-[#C2410C] hover:underline shrink-0 cursor-pointer"
                >
                  Chính sách
                </button>
              </div>

              {/* Active Requirement State Summary Bar */}
              {requirementState &&
                (requirementState.productType ||
                  requirementState.maxPrice ||
                  (requirementState.useCases && requirementState.useCases.length > 0)) && (
                  <div className="px-3.5 py-2 bg-[#FFF5EE] border-b border-[#F3DFD1] flex items-center justify-between gap-2 flex-wrap shrink-0">
                    <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                      <span className="font-bold text-[#9A3412]">Tiêu chí đang lọc:</span>
                      {requirementState.keywords && (
                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#E46E2E]/30 text-[#C2410C] font-semibold">
                          {requirementState.keywords}
                        </span>
                      )}
                      {requirementState.maxPrice && (
                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#E46E2E]/30 text-[#C2410C] font-semibold">
                          ≤ {Math.round(Number(requirementState.maxPrice) / 1_000_000)} triệu
                        </span>
                      )}
                      {requirementState.condition && (
                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#E46E2E]/30 text-[#C2410C] font-semibold">
                          {requirementState.condition}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleResetConversation}
                      className="text-[11px] font-semibold text-[#71717A] hover:text-rose-600 cursor-pointer"
                    >
                      Xóa
                    </button>
                  </div>
                )}

              {/* Conversation Messages Timeline */}
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 max-h-[52vh]">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} gap-2`}
                    >
                      <div
                        className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-line shadow-2xs ${
                          isUser
                            ? 'bg-[#E46E2E] text-white rounded-br-xs font-medium'
                            : 'bg-white border border-[#E5E5E0] text-[#222222] rounded-bl-xs'
                        }`}
                      >
                        {isUser ? msg.content : formatSimpleMarkdown(msg.content)}
                      </div>

                      {/* Clickable Suggested Search Queries List (Pushes to Top Search Bar & Auto-Searches) */}
                      {!isUser &&
                        Array.isArray(msg.suggestedQueries) &&
                        msg.suggestedQueries.length > 0 && (
                          <div className="w-full bg-white border border-[#E5E5E0] rounded-xl p-2.5 space-y-1.5 shadow-2xs">
                            <div className="flex items-center justify-between px-1">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-[#C2410C] flex items-center gap-1">
                                <span className="material-symbols-outlined text-[14px]">
                                  manage_search
                                </span>
                                Danh sách gợi ý (Bấm để tìm trên thanh Search)
                              </span>
                            </div>
                            <div className="space-y-1">
                              {msg.suggestedQueries.map((sug, idx) => (
                                <button
                                  key={`${sug.query}-${idx}`}
                                  type="button"
                                  data-testid={`ai-suggested-query-${idx}`}
                                  onClick={() =>
                                    applySelectionToSearchBar({
                                      query: sug.query,
                                      minPrice: sug.minPrice,
                                      maxPrice: sug.maxPrice,
                                      condition: sug.condition,
                                      categoryId: sug.categoryId,
                                    })
                                  }
                                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#FAF9F5] hover:bg-[#FFF5EE] border border-transparent hover:border-[#E46E2E]/40 text-left transition-all cursor-pointer group"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="material-symbols-outlined text-[16px] text-[#E46E2E] shrink-0">
                                      search
                                    </span>
                                    <span className="text-xs font-semibold text-[#1b1c1a] group-hover:text-[#C2410C] truncate">
                                      {sug.label || sug.query}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {sug.badge && (
                                      <span className="px-1.5 py-0.5 rounded bg-white border border-[#E5E5E0] text-[10px] font-semibold text-[#71717A]">
                                        {sug.badge}
                                      </span>
                                    )}
                                    <span className="material-symbols-outlined text-[15px] text-[#71717A] group-hover:text-[#E46E2E] group-hover:translate-x-0.5 transition-all">
                                      north_east
                                    </span>
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                      {/* Clickable Authoritative Products from PostgreSQL */}
                      {!isUser && Array.isArray(msg.products) && msg.products.length > 0 && (
                        <div className="w-full bg-white border border-[#E5E5E0] rounded-xl p-2.5 space-y-2 shadow-2xs">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#1b1c1a] px-1 flex items-center gap-1">
                            <span className="material-symbols-outlined text-[14px] text-[#E46E2E]">
                              inventory_2
                            </span>
                            Sản phẩm khớp trên sàn (Bấm để đưa lên thanh Search)
                          </span>
                          <div className="space-y-1.5">
                            {msg.products.slice(0, 4).map((prod) => (
                              <button
                                key={prod.id}
                                type="button"
                                data-testid={`ai-matched-product-${prod.id}`}
                                onClick={() =>
                                  applySelectionToSearchBar({
                                    query: prod.name,
                                    focusProductId: prod.id,
                                  })
                                }
                                className="w-full flex items-center gap-2.5 p-2 rounded-xl bg-[#FAF9F5] hover:bg-[#FFF5EE] border border-[#E5E5E0] hover:border-[#E46E2E] text-left transition-all cursor-pointer group"
                              >
                                <div className="w-11 h-11 rounded-lg overflow-hidden bg-white border border-[#E5E5E0] shrink-0 flex items-center justify-center">
                                  {prod.thumbnail ? (
                                    <img
                                      src={prod.thumbnail}
                                      alt={prod.name}
                                      loading="lazy"
                                      decoding="async"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <span className="material-symbols-outlined text-[18px] text-[#888880]">
                                      image
                                    </span>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-bold text-[#1b1c1a] group-hover:text-[#C2410C] truncate">
                                    {prod.name}
                                  </p>
                                  <div className="flex items-center gap-2 mt-0.5">
                                    <span className="text-xs font-bold text-[#E46E2E] tabular-nums">
                                      {formatVND(prod.display_price ?? prod.displayPrice ?? 0)}
                                    </span>
                                    {prod.condition && (
                                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-white border border-[#E5E5E0] text-[#71717A] font-medium">
                                        {prod.condition}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <span
                                  title="Đưa lên thanh Search & xem sản phẩm liên quan"
                                  className="px-2 py-1 rounded-lg bg-white group-hover:bg-[#E46E2E] text-[#1b1c1a] group-hover:text-white border border-[#E5E5E0] text-[10px] font-bold transition-colors shrink-0"
                                >
                                  Tìm & Liên quan
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Quick Clarification / Follow-up Chips */}
                      {!isUser &&
                        Array.isArray(msg.clarificationOptions) &&
                        msg.clarificationOptions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {msg.clarificationOptions.map((chip, idx) => (
                              <button
                                key={`${chip}-${idx}`}
                                type="button"
                                disabled={isLoading}
                                onClick={() => handleSendMessage(chip)}
                                className="px-2.5 py-1.5 rounded-full bg-white hover:bg-[#FFF5EE] border border-[#E5E5E0] hover:border-[#E46E2E] text-[11px] font-semibold text-[#1b1c1a] hover:text-[#C2410C] transition-all cursor-pointer shadow-2xs disabled:opacity-50"
                              >
                                {chip}
                              </button>
                            ))}
                          </div>
                        )}
                    </div>
                  );
                })}

                {isLoading && (
                  <div className="flex items-center gap-2 text-xs text-[#71717A] px-2 py-1">
                    <span className="w-3.5 h-3.5 border-2 border-[#E46E2E]/30 border-t-[#E46E2E] rounded-full animate-spin" />
                    <span>Trợ lý AI đang phân tích nhu cầu & tìm sản phẩm...</span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Input Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage(inputValue);
                }}
                className="p-3 bg-white border-t border-[#E5E5E0] flex items-center gap-2 shrink-0"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  disabled={isLoading}
                  maxLength={500}
                  placeholder="Nhập món hàng hoặc nhu cầu (VD: tôi muốn mua laptop)..."
                  className="flex-1 bg-[#FAF9F5] border border-[#E5E5E0] focus:border-[#E46E2E] rounded-xl px-3 py-2 text-xs text-[#1b1c1a] placeholder:text-[#888880] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isLoading || !inputValue.trim()}
                  aria-label="Gửi tin nhắn cho Trợ lý AI"
                  className="px-3.5 py-2 rounded-xl bg-[#E46E2E] hover:bg-[#C2410C] disabled:opacity-45 text-white text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]">send</span>
                  <span>Hỏi AI</span>
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </>
  );
};

export default AiShoppingAssistantWidget;
