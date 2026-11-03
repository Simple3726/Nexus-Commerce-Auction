import React, { useState } from 'react';
import { MOCK_ADMIN_USERS } from '../../data/mockAdminUsers';
import { getStoredAuthUser } from '../../api/user';

/**
 * Resolves comprehensive seller and storefront metadata for a catalog product.
 */
export function resolveSellerInfo(product) {
  if (!product) {
    return {
      name: 'Nexus Official Store',
      avatar: null,
      initials: 'NX',
      sellerId: null,
      rating: 4.9,
      reviewCountFormatted: '4,4k',
      productsCount: 142,
      responseRate: '98%',
      responseTime: 'trong vài giờ',
      joinTime: '3 năm trước',
      followersCount: '1.2k',
      onlineStatus: 'Online 6 Giờ Trước',
    };
  }

  const explicitName =
    product?.seller?.store_name ||
    product?.seller?.storeName ||
    product?.seller?.name ||
    product?.seller?.fullName ||
    product?.seller_info?.store_name ||
    product?.seller_info?.storeName ||
    product?.seller_info?.name ||
    product?.seller_name ||
    product?.sellerName ||
    product?.store_name ||
    product?.storeName ||
    product?.storeCategory?.sellerName;

  const sellerId = product?.seller_id || product?.sellerId;

  // 1. Check if matches any mock admin user
  const matchedUser = sellerId
    ? MOCK_ADMIN_USERS?.find((u) => u.id === sellerId)
    : null;

  // 2. Check active auth user (if user is current seller)
  let authUser = null;
  try {
    authUser = getStoredAuthUser();
  } catch {
    // ignore
  }

  const isCurrentAuthSeller =
    authUser &&
    (authUser.id === sellerId ||
      (!sellerId && (authUser.role === 'SELLER' || authUser.role === 'ROLE_SELLER')));

  // Smart resolution of store/seller name
  let name = explicitName;
  if (!name && matchedUser) {
    name = matchedUser.storeName || matchedUser.name || matchedUser.fullName;
  }
  if (!name && isCurrentAuthSeller) {
    name = authUser.storeName || authUser.name;
  }
  if (!name && product?.brand) {
    name = product.brand;
  }
  if (!name) {
    const lowerName = (product?.name || '').toLowerCase();
    if (lowerName.includes('nến') || lowerName.includes('organic') || lowerName.includes('tinh dầu')) {
      name = 'Aroma Organic Studio';
    } else {
      name = 'Nexus Official Store';
    }
  }

  // Avatar resolution
  const avatar =
    product?.seller?.avatar ||
    product?.seller?.avatarUrl ||
    product?.seller_info?.avatar ||
    product?.seller_avatar ||
    matchedUser?.avatar ||
    matchedUser?.avatarUrl ||
    (isCurrentAuthSeller ? authUser.avatar : null) ||
    null;

  // Initials for fallback avatar badge
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || 'NX';

  // Read structured, easy-to-read metrics
  const rating = product?.seller_info?.rating || matchedUser?.rating || 4.9;
  const reviewCountFormatted =
    product?.seller_info?.review_count_formatted ||
    (product?.seller_info?.review_count ? `${product.seller_info.review_count}` : '4,4k');
  const productsCount =
    product?.seller_info?.total_listings ||
    product?.seller_info?.total_products ||
    product?.seller?.product_count ||
    142;
  const responseRate = product?.seller_info?.response_rate || '90%';
  const responseTime = product?.seller_info?.response_time || 'trong vài giờ';
  const joinTime = product?.seller_info?.join_year || '5 năm trước';
  const followersCount = product?.seller_info?.followers || '253';
  const onlineStatus = product?.seller_info?.active_status || 'Online 6 Giờ Trước';

  return {
    sellerId,
    name,
    avatar,
    initials,
    rating,
    reviewCountFormatted,
    productsCount,
    responseRate,
    responseTime,
    joinTime,
    followersCount,
    onlineStatus,
  };
}

/**
 * ProductStoreBanner Component
 * Structured, highly legible seller profile with:
 * - Left: Avatar, Seller name, status, and Mall/Chính hãng badges
 * - Middle: 3x2 Clear key-value metrics grid (Đánh Giá, Sản Phẩm, Tỉ Lệ Phản Hồi, Thời Gian Phản Hồi, Tham Gia, Người Theo Dõi)
 * - Right: Action buttons (Chat & Đến Gian Hàng) in light blue (#38bdf8 / #0284c7)
 */
export const ProductStoreBanner = ({ product }) => {
  const seller = resolveSellerInfo(product);
  const [chatToast, setChatToast] = useState(null);

  const handleChatClick = () => {
    setChatToast(`Đang kết nối hội thoại với ${seller.name}...`);
    setTimeout(() => {
      setChatToast(null);
    }, 3000);
  };

  const handleVisitStore = () => {
    const targetUrl = seller.sellerId
      ? `/products?sellerId=${encodeURIComponent(seller.sellerId)}`
      : `/products?search=${encodeURIComponent(seller.name)}`;

    if (typeof window !== 'undefined') {
      if (window.nexusNavigate) {
        window.nexusNavigate(targetUrl);
      } else {
        window.history.pushState({}, '', targetUrl);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  };

  return (
    <section
      aria-label="Thông tin gian hàng người bán"
      className="mt-8 lg:mt-10 mb-6 bg-white border border-[#E5E5E0] rounded-2xl p-4 sm:p-5 lg:p-6 shadow-2xs relative"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 lg:gap-8">
        {/* Left Section: Avatar + Seller Details + Online Status & Mall Badges */}
        <div className="flex items-center gap-3.5 sm:gap-4 shrink-0">
          {/* Store Avatar Logo */}
          <div
            onClick={handleVisitStore}
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-full border border-line/70 bg-neutral-900 text-white font-bold flex items-center justify-center text-sm shadow-2xs overflow-hidden shrink-0 cursor-pointer hover:opacity-90 transition-opacity p-0.5 bg-white"
            title={`Đến gian hàng ${seller.name}`}
          >
            {seller.avatar ? (
              <img
                src={seller.avatar}
                alt={seller.name}
                className="w-full h-full object-cover rounded-full"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  e.currentTarget.nextSibling.style.display = 'flex';
                }}
              />
            ) : null}
            <span
              className={`${seller.avatar ? 'hidden' : 'flex'} items-center justify-center w-full h-full rounded-full text-xs sm:text-sm tracking-wider font-extrabold uppercase bg-neutral-900 text-white`}
            >
              {seller.initials}
            </span>
          </div>

          {/* Seller Name & Online Info */}
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3
                onClick={handleVisitStore}
                className="font-bold text-base sm:text-lg text-ink hover:text-[#0284c7] transition-colors cursor-pointer truncate max-w-xs sm:max-w-sm"
                title={seller.name}
              >
                {seller.name}
              </h3>

              {/* Mall Badge */}
              <span className="bg-[#d0011b] text-white text-[10px] sm:text-[11px] font-black px-1.5 py-0.5 rounded tracking-tight inline-flex items-center shadow-2xs">
                LazMall
              </span>
            </div>

            {/* Online status / Verified badge */}
            <div className="flex items-center gap-2 text-xs text-secondary flex-wrap">
              <span className="text-neutral-500 font-medium text-xs">
                {seller.onlineStatus}
              </span>
              <span className="text-neutral-300">•</span>
              <span className="text-[#d0011b] font-semibold text-xs inline-flex items-center gap-0.5">
                <span className="material-symbols-outlined text-[14px] text-[#d0011b] fill-current">
                  verified
                </span>
                Gian hàng chính hãng
              </span>
            </div>
          </div>
        </div>

        {/* Middle Section: Clear, easy-to-read Metrics Table/Grid */}
        <div className="flex-1 border-t lg:border-t-0 lg:border-l border-line/70 pt-3 lg:pt-0 lg:pl-6 xl:pl-8">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 sm:gap-x-8 xl:gap-x-12 gap-y-2 text-xs sm:text-[13px]">
            {/* Metric 1 */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-secondary whitespace-nowrap">Đánh Giá</span>
              <span className="font-bold text-[#d0011b] whitespace-nowrap">
                {seller.reviewCountFormatted}
              </span>
            </div>

            {/* Metric 2 */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-secondary whitespace-nowrap">Tỉ Lệ Phản Hồi</span>
              <span className="font-bold text-[#d0011b] whitespace-nowrap">
                {seller.responseRate}
              </span>
            </div>

            {/* Metric 3 */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-secondary whitespace-nowrap">Tham Gia</span>
              <span className="font-bold text-[#d0011b] whitespace-nowrap">
                {seller.joinTime}
              </span>
            </div>

            {/* Metric 4 */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-secondary whitespace-nowrap">Sản Phẩm</span>
              <span className="font-bold text-[#d0011b] whitespace-nowrap">
                {seller.productsCount}
              </span>
            </div>

            {/* Metric 5 */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-secondary whitespace-nowrap">Thời Gian Phản Hồi</span>
              <span className="font-bold text-[#d0011b] whitespace-nowrap">
                {seller.responseTime}
              </span>
            </div>

            {/* Metric 6 */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-secondary whitespace-nowrap">Người Theo Dõi</span>
              <span className="font-bold text-[#d0011b] whitespace-nowrap">
                {seller.followersCount}
              </span>
            </div>
          </div>
        </div>

        {/* Right Section: Action Buttons in Light Blue (Màu xanh dương nhạt) */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 self-end lg:self-center pt-2 lg:pt-0 border-t lg:border-t-0 border-line/60 w-full sm:w-auto justify-end">
          {/* Chat Button */}
          <button
            type="button"
            onClick={handleChatClick}
            className="flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold border border-[#38bdf8] text-[#0284c7] bg-[#f0f9ff]/60 hover:bg-[#e0f2fe] active:scale-[0.98] inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
            aria-label={`Chat với ${seller.name}`}
          >
            <span className="material-symbols-outlined text-[18px] text-[#0284c7]">chat</span>
            <span>Chat</span>
          </button>

          {/* Đến Gian Hàng Button */}
          <button
            type="button"
            onClick={handleVisitStore}
            className="flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs sm:text-sm font-bold tracking-wider uppercase border border-[#38bdf8] text-[#0284c7] bg-[#f0f9ff]/60 hover:bg-[#e0f2fe] active:scale-[0.98] inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shadow-2xs"
            aria-label={`Đến gian hàng ${seller.name}`}
          >
            <span className="material-symbols-outlined text-[18px] text-[#0284c7]">storefront</span>
            <span>ĐẾN GIAN HÀNG</span>
          </button>
        </div>
      </div>

      {/* Chat Toast Feedback */}
      {chatToast && (
        <div className="absolute top-full right-4 mt-2 px-3.5 py-2 bg-neutral-900 text-white text-xs rounded-xl shadow-lg animate-in fade-in slide-in-from-top-1 duration-150 z-30">
          {chatToast}
        </div>
      )}
    </section>
  );
};
