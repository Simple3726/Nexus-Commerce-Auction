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
      positiveRating: '97%',
      reviewCount: 148,
      rank: 'Top 14 người bán',
      ordersCount: '993K đơn',
      responseRate: 'Phản hồi nhanh 98%',
      shippingRate: '100% Giao trong 48h',
      returnRate: '142 khách hàng quay lại',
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
    // If product is organic or candle, provide a realistic store name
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

  // Metrics from seller info or default realistic stats
  const rating = product?.seller_info?.rating || matchedUser?.rating || 4.9;
  const positiveRating = product?.seller_info?.positive_rating || '97%';
  const reviewCount = product?.seller_info?.review_count || matchedUser?.totalTx || 148;
  const rank = product?.seller_info?.rank || 'Top 14 người bán';
  const ordersCount = product?.seller_info?.orders_count || '993K đơn';
  const responseRate = product?.seller_info?.response_rate || 'Phản hồi nhanh 98%';
  const shippingRate = product?.seller_info?.shipping_rate || '100% Giao trong 48h';
  const returnRate = product?.seller_info?.return_rate || '142 khách hàng quay lại';

  return {
    sellerId,
    name,
    avatar,
    initials,
    rating,
    positiveRating,
    reviewCount,
    rank,
    ordersCount,
    responseRate,
    shippingRate,
    returnRate,
  };
}

/**
 * Metric Pill with interactive tooltip balloon
 */
const MetricPill = ({ icon, label, shortLabel, tooltipText }) => {
  const [showTooltip, setShowTooltip] = useState(false);

  return (
    <div
      className="relative inline-flex items-center shrink-0"
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <div
        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#FFF4EC] text-[#D8572A] border border-[#FCD6BE] hover:border-[#D8572A]/50 transition-colors cursor-default whitespace-nowrap shadow-2xs"
        title={tooltipText || label}
      >
        {icon && (
          <span className="material-symbols-outlined text-[13px] shrink-0 text-[#D8572A]">
            {icon}
          </span>
        )}
        <span className="hidden sm:inline">{label}</span>
        <span className="inline sm:hidden">{shortLabel || label}</span>
      </div>

      {/* Interactive Tooltip Balloon (matching Image 1) */}
      {showTooltip && (
        <div
          role="tooltip"
          className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2.5 py-1.5 bg-neutral-900/95 text-white text-[11px] font-medium rounded-lg shadow-lg whitespace-nowrap z-30 pointer-events-none animate-in fade-in zoom-in-95 duration-150"
        >
          {tooltipText || label}
          {/* Arrow notch */}
          <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-neutral-900/95" />
        </div>
      )}
    </div>
  );
};

/**
 * ProductStoreBanner Component (Image 1 layout)
 * Displays seller avatar, dynamic seller/store name, LazMall/NexusMall badges,
 * metric tags with tooltips, Chat CTA, and Đến Gian Hàng CTA.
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
      className="mt-8 lg:mt-10 mb-6 bg-white border border-[#E5E5E0] rounded-2xl p-4 sm:p-5 shadow-2xs relative"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left Side: Avatar + Seller Details + Metric Badges */}
        <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
          {/* Store Avatar Logo */}
          <div
            onClick={handleVisitStore}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl border border-line/70 bg-neutral-900 text-white font-bold flex items-center justify-center text-sm shadow-2xs overflow-hidden shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
            title={`Đến gian hàng ${seller.name}`}
          >
            {seller.avatar ? (
              <img
                src={seller.avatar}
                alt={seller.name}
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  e.currentTarget.nextSibling.style.display = 'flex';
                }}
              />
            ) : null}
            <span
              className={`${seller.avatar ? 'hidden' : 'flex'} items-center justify-center w-full h-full text-xs sm:text-sm tracking-wider font-extrabold uppercase bg-neutral-900 text-white`}
            >
              {seller.initials}
            </span>
          </div>

          {/* Seller Name, Badges & Metrics Row */}
          <div className="min-w-0 flex-1 space-y-2">
            {/* Row 1: Name + LazMall/NexusMall Badge + Gian Hàng Chính Hãng */}
            <div className="flex items-center gap-2 flex-wrap">
              <h3
                onClick={handleVisitStore}
                className="font-bold text-base sm:text-lg text-ink hover:text-[#d0011b] transition-colors cursor-pointer truncate max-w-xs sm:max-w-md"
                title={seller.name}
              >
                {seller.name}
              </h3>

              {/* LazMall Badge */}
              <span className="bg-[#d0011b] text-white text-[10px] sm:text-[11px] font-black px-1.5 py-0.5 rounded tracking-tight inline-flex items-center shadow-2xs">
                LazMall
              </span>

              {/* Gian hàng chính hãng Verified Badge */}
              <span className="text-[#d0011b] text-xs font-semibold inline-flex items-center gap-0.5">
                <span className="material-symbols-outlined text-[15px] text-[#d0011b] fill-current">
                  verified
                </span>
                Gian hàng chính hãng
              </span>
            </div>

            {/* Row 2: Metrics Pills Carousel / Row */}
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto scrollbar-none py-0.5 -mx-1 px-1">
              {/* Positive rating badge */}
              <div
                className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#EEF2F6] text-[#2A384C] whitespace-nowrap shrink-0 shadow-2xs"
                title={`${seller.positiveRating} đánh giá tích cực từ người mua`}
              >
                Đánh giá tích cực {seller.positiveRating}
              </div>

              {/* Top Seller Rank */}
              <MetricPill
                icon="emoji_events"
                label={seller.rank}
                shortLabel="Top 14 người b..."
                tooltipText="Top 14 người bán hàng đầu ngành hàng"
              />

              {/* Orders count */}
              <MetricPill
                icon="local_mall"
                label={`${seller.ordersCount} đơn hàng`}
                shortLabel="993K đ..."
                tooltipText="Đã hoàn thành hơn 993,000 đơn hàng thành công"
              />

              {/* Store verified */}
              <MetricPill
                icon="storefront"
                label="Cửa hàng uy tín"
                shortLabel="Cử..."
                tooltipText="Cửa hàng chứng nhận uy tín hoạt động trên 3 năm"
              />

              {/* Authentic Guarantee */}
              <MetricPill
                icon="verified"
                label="Hàng chính hãng"
                shortLabel="H..."
                tooltipText="100% Sản phẩm chính hãng có chứng từ xuất xứ"
              />

              {/* Quick Response */}
              <MetricPill
                icon="chat_bubble"
                label={seller.responseRate}
                shortLabel="Phản hồi nh..."
                tooltipText="Tỷ lệ phản hồi tin nhắn trong vòng 15 phút: 98%"
              />

              {/* Fast Delivery (with explicit tooltip as in Image 1) */}
              <MetricPill
                icon="local_shipping"
                label="Giao hàng nhanh"
                shortLabel="Giao hàng nh..."
                tooltipText={`Giao hàng nhanh: ${seller.shippingRate}`}
              />

              {/* Returning Customers (with explicit tooltip as in Image 1) */}
              <MetricPill
                icon="group"
                label={seller.returnRate}
                shortLabel="142 kh..."
                tooltipText="142 khách hàng quay lại mua hàng thường xuyên"
              />

              {/* Customer Retention */}
              <MetricPill
                icon="grade"
                label="79% Đánh giá 5★"
                shortLabel="79..."
                tooltipText="79% khách hàng đánh giá 5 sao tuyệt đối"
              />
            </div>
          </div>
        </div>

        {/* Right Side: Action Buttons (Chat & Đến Gian Hàng) */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 self-end lg:self-center pt-2 lg:pt-0 border-t lg:border-t-0 border-line/60 w-full sm:w-auto justify-end">
          {/* Chat Button */}
          <button
            type="button"
            onClick={handleChatClick}
            className="flex-1 sm:flex-initial border border-[#d0011b] text-[#d0011b] hover:bg-[#d0011b]/5 active:scale-[0.98] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
            aria-label={`Chat với ${seller.name}`}
          >
            <span className="material-symbols-outlined text-[18px]">chat</span>
            <span>Chat</span>
          </button>

          {/* Đến Gian Hàng Button */}
          <button
            type="button"
            onClick={handleVisitStore}
            className="flex-1 sm:flex-initial border border-[#d0011b] text-[#d0011b] hover:bg-[#d0011b]/5 active:scale-[0.98] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold tracking-wider uppercase inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shadow-2xs"
            aria-label={`Đến gian hàng ${seller.name}`}
          >
            <span className="material-symbols-outlined text-[18px]">storefront</span>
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
