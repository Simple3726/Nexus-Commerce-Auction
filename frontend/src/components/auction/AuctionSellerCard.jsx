import { useState } from 'react';
import { Button, Badge } from '../ui';
import { useChat } from '../../context/ChatContext';
import { CHAT_CHANNEL_TYPES } from '../../api/chat';
import { toAuctionPath } from '../../utils/productSlug';

function getSellerInitials(name = '') {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'NX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const AuctionSellerCard = ({
  seller,
  sellerId: propSellerId,
  auctionId,
  auctionSlug,
  auctionTitle,
  auctionThumbnail,
  currentPrice,
}) => {
  const { openChat } = useChat();
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
  const resolvedSellerId = propSellerId || seller?.id || seller?.sellerId || null;
  const resolvedSellerName = seller?.name || 'Đối tác đấu giá NEXUS';
  const rawAvatar = seller?.avatar || seller?.avatarUrl || seller?.avatar_url || null;
  const resolvedAvatar =
    rawAvatar && !String(rawAvatar).includes('photo-1507003211169-0a1dd7228f2d') && rawAvatar !== failedAvatarUrl
      ? rawAvatar
      : null;

  const handleOpenAuctionChat = () => {
    if (!resolvedSellerId) return;
    openChat({
      channelType: CHAT_CHANNEL_TYPES.AUCTION,
      sellerId: resolvedSellerId,
      sellerName: resolvedSellerName,
      sellerAvatar: seller?.avatar || null,
      storeId: seller?.storeId || resolvedSellerId,
      attachedItem: auctionId
        ? {
            itemType: 'AUCTION',
            itemId: String(auctionId),
            title: auctionTitle || `Phiên đấu giá #${auctionId}`,
            thumbnail: auctionThumbnail || null,
            price: currentPrice ?? null,
            currency: 'VND',
            url: toAuctionPath({ id: auctionId, slug: auctionSlug }),
          }
        : null,
    });
  };

  return (
    <div className="relative overflow-hidden rounded-2xl backdrop-blur-xl bg-white/55 border border-white/70 shadow-[0_8px_32px_rgba(34,34,34,0.08)] ring-1 ring-black/5 p-6 sm:p-7">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/60 via-white/20 to-brand/5"
      />

      <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-5">
        {/* Seller Info: Avatar, Name, Address, Completed Auctions */}
        <div className="flex items-start sm:items-center gap-4">
          <div className="relative shrink-0">
            {resolvedAvatar ? (
              <img
                src={resolvedAvatar}
                alt={resolvedSellerName}
                loading="lazy"
                decoding="async"
                onError={() => setFailedAvatarUrl(resolvedAvatar)}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border-2 border-white/80 shadow-sm bg-white"
              />
            ) : (
              <div
                aria-label={resolvedSellerName}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-brand/15 to-amber-100 border-2 border-white/80 shadow-sm flex items-center justify-center text-sm sm:text-base font-bold text-[#9A3412]"
              >
                {getSellerInitials(resolvedSellerName)}
              </div>
            )}
            <span
              className="absolute bottom-0 right-0 w-4 h-4 bg-emerald-700 border-2 border-white rounded-full flex items-center justify-center text-white text-[9px] font-bold"
              title="Đã xác minh danh tính"
              aria-label="Đã xác minh danh tính"
            >
              ✓
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-bold text-on-surface">
                {resolvedSellerName}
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
                <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-amber-600">star</span>
                <span>{seller?.rating || '5.0'}</span>
                <span className="text-secondary">({seller?.reviewCount || 0} đánh giá)</span>
              </span>

              <span className="inline-flex items-center gap-1">
                <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-[#C2410C]">location_on</span>
                <span>{seller?.location || seller?.address || 'TP. Hồ Chí Minh, Việt Nam'}</span>
              </span>

              <span className="inline-flex items-center gap-1 text-on-surface font-medium">
                <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-[#C2410C]">gavel</span>
                <span>{seller?.completedAuctions ?? 0} phiên đấu giá đã hoàn tất</span>
              </span>
            </div>
          </div>
        </div>

        {/* Single Unified Auction Chat & Q&A Button */}
        <div className="shrink-0 flex items-center gap-2 flex-wrap">
          <Button
            type="button"
            variant="soft"
            disabled={!resolvedSellerId}
            onClick={handleOpenAuctionChat}
            className="text-[#9A3412] border-[#E46E2E]/35 rounded-xl text-xs sm:text-sm font-semibold shadow-xs flex items-center gap-2 cursor-pointer"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">forum</span>
            <span>Hỏi đáp &amp; Chat đấu giá</span>
          </Button>
        </div>
      </div>
    </div>
  );
};

export default AuctionSellerCard;
