import { useState } from 'react';
import { submitAuctionInquiry } from '../../api/auction';
import { Button, Badge } from '../ui';
import { useChat } from '../../context/ChatContext';
import { CHAT_CHANNEL_TYPES } from '../../api/chat';

function describeInquiryError(err) {
  if (err?.status === 401 || err?.code === 'UNAUTHORIZED') {
    return 'Vui lòng đăng nhập để gửi câu hỏi cho người bán.';
  }
  if (err?.status === 404) {
    return 'Tính năng gửi câu hỏi hiện chưa khả dụng cho phiên đấu giá này.';
  }
  return err?.message || 'Không thể gửi câu hỏi. Vui lòng thử lại sau.';
}

export const AuctionSellerCard = ({ seller, auctionId, auctionTitle, auctionThumbnail, currentPrice }) => {
  const { openChat } = useChat();
  const [showInquiryModal, setShowInquiryModal] = useState(false);
  const [inquiryText, setInquiryText] = useState('');
  const [isSent, setIsSent] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState(null);

  const quickPrompts = [
    'Yêu cầu thêm dữ liệu đo kiểm máy chuyên sâu',
    'Hỏi về kích thước dây đeo và phụ kiện đi kèm',
    'Làm rõ quy trình vận chuyển bảo hiểm chuyên biệt',
  ];

  const closeModal = () => {
    if (isSending) return;
    setShowInquiryModal(false);
    setSendError(null);
    if (isSent) {
      setIsSent(false);
      setInquiryText('');
    }
  };

  const handleSendInquiry = async (e) => {
    e.preventDefault();
    if (!inquiryText.trim() || isSending) return;

    setIsSending(true);
    setSendError(null);
    try {
      await submitAuctionInquiry(auctionId, inquiryText);
      setIsSent(true);
    } catch (err) {
      setSendError(describeInquiryError(err));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <>
      <div className="relative overflow-hidden rounded-2xl backdrop-blur-xl bg-white/55 border border-white/70 shadow-[0_8px_32px_rgba(34,34,34,0.08)] ring-1 ring-black/5 p-6 sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/60 via-white/20 to-brand/5"
        />

        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
          {/* Seller Info: Avatar, Name, Address, Completed Auctions */}
          <div className="flex items-start sm:items-center gap-4">
            <div className="relative shrink-0">
              <img
                src={
                  seller?.avatar ||
                  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80'
                }
                alt={seller?.name || 'Nhà cung cấp'}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border-2 border-white/80 shadow-sm"
              />
              <span
                className="absolute bottom-0 right-0 w-4 h-4 bg-emerald-600 border-2 border-white rounded-full flex items-center justify-center text-white text-[9px] font-bold"
                title="Đã xác minh danh tính"
              >
                ✓
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-bold text-on-surface">
                  {seller?.name || 'Đối tác đấu giá NEXUS'}
                </h3>
                <Badge
                  variant="outline"
                  className="bg-white/60 border-white/80 text-on-surface text-[11px] font-medium"
                >
                  {seller?.badge || 'Nhà bán uy tín đã xác thực'}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-secondary">
                <span className="inline-flex items-center gap-1 text-on-surface font-medium">
                  <span className="material-symbols-outlined text-[16px] text-amber-500">star</span>
                  <span>{seller?.rating || '5.0'}</span>
                  <span className="text-secondary">({seller?.reviewCount || 0} đánh giá)</span>
                </span>

                <span className="inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[16px] text-brand">location_on</span>
                  <span>{seller?.location || seller?.address || 'TP. Hồ Chí Minh, Việt Nam'}</span>
                </span>

                <span className="inline-flex items-center gap-1 text-on-surface font-medium">
                  <span className="material-symbols-outlined text-[16px] text-brand">gavel</span>
                  <span>{seller?.completedAuctions ?? 0} phiên đấu giá đã hoàn tất</span>
                </span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="shrink-0 flex items-center gap-2 flex-wrap">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                openChat({
                  channelType: CHAT_CHANNEL_TYPES.AUCTION,
                  sellerId: seller?.id || seller?.sellerId || 'seller-auction',
                  sellerName: seller?.name || 'Đối tác đấu giá NEXUS',
                  sellerAvatar: seller?.avatar || null,
                  storeId: seller?.storeId || seller?.id,
                  attachedItem: auctionId
                    ? {
                        itemType: 'AUCTION',
                        itemId: String(auctionId),
                        title: auctionTitle || `Phiên đấu giá #${auctionId}`,
                        thumbnail: auctionThumbnail || null,
                        price: currentPrice ?? null,
                        currency: 'VND',
                        url: `/auctions/${encodeURIComponent(auctionId)}`,
                      }
                    : null,
                })
              }
              className="bg-orange-50 hover:bg-orange-100 border-orange-300 text-[#E46E2E] rounded-xl text-xs sm:text-sm font-semibold shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">forum</span>
              <span>Chat 1-1</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => setShowInquiryModal(true)}
              className="bg-white/70 hover:bg-white border-white/80 text-on-surface rounded-xl text-xs sm:text-sm font-semibold shadow-xs flex items-center gap-2 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px] text-brand">chat</span>
              <span>Hỏi chuyên gia về lô này</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Specialist Inquiry Dialog Modal */}
      {showInquiryModal && (
        <div
          onClick={closeModal}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fade-in"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Trao đổi cùng chuyên gia phụ trách"
            onClick={(e) => e.stopPropagation()}
            className="bg-surface-container-lowest border border-surface-container-high rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-xl relative"
          >
            <button
              type="button"
              aria-label="Đóng"
              onClick={closeModal}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-surface-container text-secondary hover:text-on-surface flex items-center justify-center transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]">close</span>
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-[24px]">support_agent</span>
              </div>
              <div>
                <h3 className="text-lg font-bold text-on-surface">Trao đổi cùng chuyên gia phụ trách</h3>
                <p className="text-xs text-secondary">
                  Gửi câu hỏi trực tiếp tới {seller?.name || 'Đối tác đấu giá NEXUS'}
                </p>
              </div>
            </div>

            {isSent ? (
              <div className="py-8 text-center space-y-3 animate-fade-in">
                <div className="w-12 h-12 bg-emerald-100 text-emerald-800 rounded-full flex items-center justify-center mx-auto">
                  <span className="material-symbols-outlined text-[28px]">check_circle</span>
                </div>
                <h4 className="text-base font-bold text-on-surface">Đã gửi yêu cầu tư vấn</h4>
                <p className="text-xs text-secondary max-w-xs mx-auto">
                  Chuyên gia phụ trách đã nhận được câu hỏi của bạn về lô đấu giá này. Bạn sẽ sớm nhận được phản hồi bảo mật qua trung tâm thông báo.
                </p>
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-5 py-2 bg-brand hover:bg-brand-hover text-white text-xs sm:text-sm font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            ) : (
              <form onSubmit={handleSendInquiry} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-secondary block mb-1.5">
                    Gợi ý chủ đề nhanh:
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {quickPrompts.map((p, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setInquiryText(p)}
                        className="text-[11px] bg-surface-container hover:bg-surface-container-high text-on-surface px-2.5 py-1 rounded-full border border-surface-container-highest transition-colors cursor-pointer text-left"
                      >
                        + {p}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auction-inquiry-text"
                    className="text-xs font-semibold text-secondary block mb-1"
                  >
                    Câu hỏi hoặc yêu cầu kiểm tra tình trạng của bạn:
                  </label>
                  <textarea
                    id="auction-inquiry-text"
                    rows={4}
                    required
                    disabled={isSending}
                    value={inquiryText}
                    onChange={(e) => setInquiryText(e.target.value)}
                    placeholder="Nhập câu hỏi chi tiết về nguồn gốc xuất xứ, tình trạng vỏ, thông số đo kiểm hoặc quy trình giao nhận..."
                    className="w-full p-3 bg-surface-container-low border border-surface-container-high rounded-xl text-xs sm:text-sm text-on-surface placeholder:text-secondary/70 focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand resize-none disabled:opacity-60"
                  />
                </div>

                {sendError && (
                  <div
                    role="alert"
                    className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-1.5"
                  >
                    <span className="material-symbols-outlined text-[16px]">error</span>
                    <span>{sendError}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={isSending}
                    className="px-4 py-2 text-xs sm:text-sm text-secondary hover:text-on-surface transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={isSending || !inquiryText.trim()}
                    className="px-5 py-2.5 bg-brand hover:bg-brand-hover disabled:opacity-60 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    {isSending ? (
                      <>
                        <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                        <span>Đang gửi...</span>
                      </>
                    ) : (
                      <>
                        <span>Gửi câu hỏi</span>
                        <span className="material-symbols-outlined text-[16px]">send</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default AuctionSellerCard;
