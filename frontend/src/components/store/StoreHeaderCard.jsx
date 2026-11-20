import { useState } from 'react';
import { Card } from '../ui/card';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { useChat } from '../../context/ChatContext';
import { CHAT_CHANNEL_TYPES } from '../../api/chat';

/**
 * StoreHeaderCard Component (Image 1 reference)
 * Displays Seller Store Banner with:
 * - Left card: Deep-indigo/navy background, Circular Avatar, Store Name, Online status,
 *   "Yêu Thích" badge, "+ Theo Dõi" and "Chat" buttons
 * - Right card: 8 distinct store metrics in 2 neat columns
 * Synchronized with shadcn UI primitives (Card, Badge, Button)
 */
export const StoreHeaderCard = ({
  store = {},
  onFollowToggle,
  onChatClick,
}) => {
  const [isFollowing, setIsFollowing] = useState(store?.isFollowing || false);
  const [followersCount, setFollowersCount] = useState(store?.metrics?.followersCount || '0');
  const [chatToast, setChatToast] = useState(null);

  const metrics = store?.metrics || {};

  const handleFollow = () => {
    const nextState = !isFollowing;
    setIsFollowing(nextState);
    if (nextState) {
      setFollowersCount((prev) => {
        const num = parseInt(prev, 10);
        return isNaN(num) ? '1' : `${num + 1}`;
      });
    } else {
      setFollowersCount(store?.metrics?.followersCount || '0');
    }
    if (onFollowToggle) {
      onFollowToggle(nextState);
    }
  };

  const { openChat } = useChat();

  const handleChat = () => {
    openChat({
      channelType: CHAT_CHANNEL_TYPES.COMMERCE,
      sellerId: store?.sellerId || store?.id,
      sellerName: store?.name || 'Cửa hàng NEXUS',
      sellerAvatar: store?.avatar || null,
      storeId: store?.id || store?.sellerId,
    });
    setChatToast(`Đang kết nối trò chuyện với ${store?.name || 'Shop'}...`);
    setTimeout(() => {
      setChatToast(null);
    }, 3000);
    if (onChatClick) {
      onChatClick();
    }
  };

  const storeName = store?.name || 'Cửa hàng';
  const avatarUrl = store?.avatar;
  const initials = storeName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || 'CH';

  return (
    <Card className="bg-surface-container-lowest rounded-xl shadow-xs border border-surface-container-high overflow-hidden relative">
      {chatToast && (
        <div
          role="status"
          className="absolute top-3 right-3 z-30 bg-neutral-900/90 text-white text-xs px-3 py-1.5 rounded-full shadow-md backdrop-blur transition-all"
        >
          {chatToast}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-8 p-4 lg:p-6 items-stretch">
        {/* Left Card: Dark gradient banner */}
        <div className="lg:col-span-5 bg-gradient-to-r from-[#21293c] via-[#2c3752] to-[#3a4768] text-white rounded-xl p-5 flex flex-col justify-between shadow-xs relative overflow-hidden">
          {/* Subtle background glow */}
          <div className="absolute -right-8 -bottom-8 w-32 h-32 rounded-full bg-white/5 pointer-events-none blur-xl" />

          <div className="flex items-center gap-4 relative z-10">
            {/* Avatar with white circular border & Yêu Thích badge */}
            <div className="flex flex-col items-center shrink-0">
              <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-full border-2 border-white/90 bg-neutral-800 flex items-center justify-center overflow-hidden shadow-sm">
                {avatarUrl ? (
                  <img
                    loading="lazy"
decoding="async"
src={avatarUrl}
                    alt={storeName}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.target.style.display = 'none';
                    }}
                  />
                ) : (
                  <span className="text-xl sm:text-2xl font-bold tracking-wider text-white">
                    {initials}
                  </span>
                )}
              </div>
              <Badge
                variant="default"
                className="mt-1.5 px-2 py-0.5 bg-[#ee4d2d] text-white text-[10px] font-bold rounded-xs uppercase tracking-tight shadow-2xs border-0"
              >
                Yêu Thích
              </Badge>
            </div>

            {/* Store Name & Online Status */}
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-white truncate drop-shadow-xs">
                {storeName}
              </h1>
              <p className="text-xs text-white/70 mt-1 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block animate-pulse" />
                <span>{store?.statusText || 'Online 1 phút trước'}</span>
              </p>
            </div>
          </div>

          {/* Action Buttons: Theo Dõi & Chat */}
          <div className="grid grid-cols-2 gap-2.5 mt-5 relative z-10">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleFollow}
              className={`flex items-center justify-center gap-1.5 h-8.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all border cursor-pointer ${
                isFollowing
                  ? 'bg-white/20 border-white text-white shadow-inner'
                  : 'bg-transparent border-white/80 hover:bg-white/15 text-white'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">
                {isFollowing ? 'check' : 'add'}
              </span>
              <span>{isFollowing ? 'Đang Theo Dõi' : 'Theo Dõi'}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleChat}
              className="flex items-center justify-center gap-1.5 h-8.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all border border-white/80 bg-transparent hover:bg-white/15 text-white cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">chat</span>
              <span>Chat</span>
            </Button>
          </div>
        </div>

        {/* Right Section: 8 metrics in 2 columns */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-y-3 gap-x-6 lg:gap-x-8 py-1 lg:py-2 text-xs text-secondary self-center">
          {/* Column 1 */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[17px] text-tertiary shrink-0">
                storefront
              </span>
              <span className="text-secondary">Sản Phẩm:</span>
              <span className="font-semibold text-primary text-[13px] ml-auto">
                {metrics?.productsCount ?? 351}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[17px] text-tertiary shrink-0">
                person_add
              </span>
              <span className="text-secondary">Đang Theo:</span>
              <span className="font-semibold text-primary text-[13px] ml-auto">
                {metrics?.followingCount ?? 0}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[17px] text-tertiary shrink-0">
                forum
              </span>
              <span className="text-secondary">Tỉ Lệ Phản Hồi Chat:</span>
              <span className="font-semibold text-primary text-[13px] ml-auto">
                {metrics?.responseRate || '100% (Trong Vài Giờ)'}
              </span>
            </div>

            <div className="flex items-start gap-2">
              <span className="material-symbols-outlined text-[17px] text-tertiary shrink-0 mt-0.5">
                location_on
              </span>
              <span className="text-secondary shrink-0">Địa Chỉ:</span>
              <span className="font-semibold text-primary text-[12px] ml-auto text-right line-clamp-1">
                {metrics?.address || 'Việt Nam'}
              </span>
            </div>
          </div>

          {/* Column 2 */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[17px] text-tertiary shrink-0">
                group
              </span>
              <span className="text-secondary">Người Theo Dõi:</span>
              <span className="font-semibold text-primary text-[13px] ml-auto">
                {followersCount}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[17px] text-tertiary shrink-0">
                star
              </span>
              <span className="text-secondary">Đánh Giá:</span>
              <span className="font-semibold text-primary text-[13px] ml-auto">
                {metrics?.rating || '5.0'} ({metrics?.ratingCount || '0 Đánh Giá'})
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[17px] text-tertiary shrink-0">
                calendar_today
              </span>
              <span className="text-secondary">Tham Gia:</span>
              <span className="font-semibold text-primary text-[13px] ml-auto">
                {metrics?.joinedTime || 'Mới tham gia'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[17px] text-tertiary shrink-0">
                apartment
              </span>
              <span className="text-secondary">Công Ty/HKD:</span>
              <span className="font-semibold text-primary text-[13px] ml-auto">
                {metrics?.businessType || 'Cửa hàng xác thực'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
};
