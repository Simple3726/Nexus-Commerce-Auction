import { useEffect, useState } from 'react';
import { getAuctionInquiries, normalizeAuctionInquiry, submitAuctionInquiry } from '../../api/auction';
import { Button } from '../ui';

const QUICK_PROMPTS = [
  'Yêu cầu thêm ảnh/video thực tế của vật phẩm',
  'Hỏi về tình trạng, hộp và phụ kiện đi kèm',
  'Làm rõ quy trình vận chuyển và bảo vệ ký quỹ',
];

function formatChatError(err) {
  if (err?.status === 401 || err?.code === 'UNAUTHORIZED') {
    return 'Vui lòng đăng nhập để nhắn tin với người bán.';
  }
  if (err?.status === 404) {
    return 'Tính năng nhắn tin hiện chưa khả dụng cho phiên đấu giá này.';
  }
  return err?.message || 'Không thể gửi tin nhắn. Vui lòng thử lại sau.';
}

export const FloatingAuctionChat = ({ seller, auctionId }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isLoadingInquiries, setIsLoadingInquiries] = useState(false);
  const [error, setError] = useState(null);
  const [inquiries, setInquiries] = useState([]);

  useEffect(() => {
    if (!isOpen || !auctionId) return undefined;
    let cancelled = false;

    const loadInquiries = async () => {
      setIsLoadingInquiries(true);
      try {
        const items = await getAuctionInquiries(auctionId, { size: 30 });
        if (!cancelled) {
          setInquiries(Array.isArray(items) ? items : []);
        }
      } catch {
        // Keep silent if inquiry history fails to load; user can still submit new question
      } finally {
        if (!cancelled) setIsLoadingInquiries(false);
      }
    };

    queueMicrotask(() => {
      if (!cancelled) loadInquiries();
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen, auctionId]);

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = messageText.trim();
    if (!trimmed || isSending) return;

    setIsSending(true);
    setError(null);
    try {
      const res = await submitAuctionInquiry(auctionId, trimmed);
      const created = normalizeAuctionInquiry(res?.data ?? res) || {
        id: `${Date.now()}`,
        question: trimmed,
        answer: null,
        maskedSender: 'Bạn',
        createdAt: new Date().toISOString(),
      };
      setInquiries((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
      setMessageText('');
    } catch (err) {
      setError(formatChatError(err));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {isOpen && (
        <div
          role="dialog"
          aria-label="Hộp thoại nhắn tin với người bán"
          className="w-[calc(100vw-2.5rem)] max-w-sm rounded-2xl backdrop-blur-xl bg-surface-container-lowest/95 border border-surface-container-high shadow-2xl overflow-hidden animate-fade-in"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-surface-container-high flex items-center justify-between gap-3 bg-surface-container-low/60">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={
                  seller?.avatar ||
                  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80'
                }
                alt={seller?.name || 'Người bán'}
                className="w-8 h-8 rounded-full object-cover border border-surface-container-high shrink-0"
                loading="lazy"
                decoding="async"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-on-surface truncate">
                  {seller?.name || 'Đối tác đấu giá NEXUS'}
                </p>
                <p className="text-[11px] text-emerald-700 font-medium">
                  Nhắn tin trực tiếp về lô đấu giá
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Đóng hộp thoại nhắn tin"
              className="w-7 h-7 rounded-full flex items-center justify-center text-secondary hover:text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>
          </div>

          {/* Messages & Quick Prompts */}
          <div className="p-4 max-h-72 overflow-y-auto space-y-3">
            {isLoadingInquiries && inquiries.length === 0 ? (
              <p className="text-xs text-secondary text-center py-4">Đang tải lịch sử hỏi đáp...</p>
            ) : inquiries.length === 0 ? (
              <div className="space-y-2.5">
                <p className="text-xs text-secondary leading-relaxed">
                  Gửi câu hỏi nhanh cho người bán hoặc chuyên gia phụ trách lô đấu giá này:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => {
                        setMessageText(prompt);
                        setError(null);
                      }}
                      className="text-left text-[11px] px-2.5 py-1.5 rounded-xl bg-surface-container-low hover:bg-surface-container border border-surface-container-high text-on-surface transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {inquiries.map((inq) => (
                  <div key={inq.id} className="space-y-1.5">
                    <div className="flex flex-col items-end">
                      <div className="max-w-[85%] rounded-2xl rounded-br-xs bg-brand text-white px-3 py-2 text-xs leading-relaxed">
                        {inq.question}
                      </div>
                      <span className="text-[10px] text-secondary mt-0.5 tabular-nums">
                        {inq.maskedSender || 'Người mua'} •{' '}
                        {inq.createdAt
                          ? new Date(inq.createdAt).toLocaleTimeString('vi-VN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'Vừa xong'}
                      </span>
                    </div>
                    {inq.answer && (
                      <div className="flex flex-col items-start">
                        <div className="max-w-[85%] rounded-2xl rounded-bl-xs bg-surface-container-low border border-surface-container-high text-on-surface px-3 py-2 text-xs leading-relaxed">
                          {inq.answer}
                        </div>
                        <span className="text-[10px] text-emerald-700 mt-0.5">
                          Phản hồi từ người bán
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs"
              >
                {error}
              </div>
            )}
          </div>

          {/* Input Form */}
          <form
            onSubmit={handleSend}
            className="p-3 border-t border-surface-container-high flex items-center gap-2 bg-surface-container-lowest"
          >
            <input
              type="text"
              value={messageText}
              onChange={(e) => {
                setMessageText(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Nhập tin nhắn cho người bán..."
              disabled={isSending}
              className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-surface-container-low border border-surface-container-high text-xs text-on-surface placeholder:text-secondary focus:outline-none focus:border-brand"
            />
            <Button
              type="submit"
              size="icon"
              disabled={isSending || !messageText.trim()}
              aria-label="Gửi tin nhắn"
              className="w-9 h-9 rounded-xl bg-brand hover:bg-brand-hover text-white shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">
                {isSending ? 'progress_activity' : 'send'}
              </span>
            </Button>
          </form>
        </div>
      )}

      {/* Floating Toggle Button at Bottom-Right Screen Corner (Circular Liquid Glass Icon) */}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? 'Thu gọn hộp nhắn tin' : 'Nhắn tin với người bán'}
        aria-expanded={isOpen}
        title={isOpen ? 'Thu gọn hộp nhắn tin' : 'Nhắn tin với người bán'}
        className="relative overflow-hidden w-12 h-12 rounded-full backdrop-blur-xl bg-white/55 hover:bg-white/75 border border-white/75 ring-1 ring-black/5 shadow-[0_8px_32px_rgba(34,34,34,0.12)] text-brand flex items-center justify-center transition-all cursor-pointer"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-br from-white/70 via-white/20 to-brand/10"
        />
        <span className="material-symbols-outlined relative z-10 text-[22px]">
          {isOpen ? 'close' : 'chat'}
        </span>
      </Button>
    </div>
  );
};

export default FloatingAuctionChat;

