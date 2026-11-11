import { getStoredAuthUser } from '../api/user';

/**
 * Phân giải thông tin cửa hàng & người bán cho sản phẩm trên sàn.
 */
export function resolveSellerInfo(product) {
  if (!product) {
    return {
      name: 'Gian hàng Chính hãng Nexus',
      avatar: null,
      initials: 'NX',
      sellerId: null,
      rating: 5.0,
      reviewCountFormatted: '0',
      productsCount: 1,
      responseRate: '100%',
      responseTime: 'Trong 24h',
    };
  }

  const explicitName =
    product?.seller?.store_name ||
    product?.seller?.storeName ||
    product?.seller_info?.store_name ||
    product?.seller_info?.storeName ||
    product?.store_name ||
    product?.storeName ||
    product?.seller?.alias ||
    product?.seller_info?.alias ||
    product?.alias ||
    product?.seller?.name ||
    product?.seller?.fullName ||
    product?.seller_info?.name ||
    product?.seller_name ||
    product?.sellerName ||
    product?.storeCategory?.sellerName;

  const sellerId = product?.seller_id || product?.sellerId;

  let cachedSeller = null;
  if (sellerId && typeof window !== 'undefined' && window.localStorage) {
    try {
      const saved = window.localStorage.getItem('nexus_admin_users');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          cachedSeller = parsed.find((u) => u.id === sellerId) || null;
        }
      }
    } catch {
      // ignore
    }
  }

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

  let name = explicitName;
  if (!name && cachedSeller) {
    name = cachedSeller.storeName || cachedSeller.alias || cachedSeller.name || cachedSeller.fullName;
  }
  if (!name && isCurrentAuthSeller) {
    name = authUser.storeName || authUser.alias || authUser.name;
  }
  if (!name && product?.brand) {
    name = product.brand;
  }
  if (!name) {
    name = 'Đối tác Xác thực Nexus';
  }

  const avatar =
    product?.seller?.avatar ||
    product?.seller?.avatarUrl ||
    product?.seller_info?.avatar ||
    product?.seller_avatar ||
    cachedSeller?.avatar ||
    cachedSeller?.avatarUrl ||
    (isCurrentAuthSeller ? authUser.avatar : null) ||
    null;

  const initials =
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('') || 'NX';

  const rawReviews =
    product?.seller_info?.total_reviews ??
    product?.seller_info?.review_count ??
    product?.reviews?.length ??
    0;
  const rating = product?.seller_info?.rating || cachedSeller?.rating || product?.rating || 5.0;
  const reviewCountFormatted =
    product?.seller_info?.review_count_formatted ||
    (rawReviews > 0 ? `${rawReviews}` : '0');
  const productsCount =
    product?.seller_info?.total_listings ||
    product?.seller_info?.total_products ||
    product?.seller?.product_count ||
    1;
  const responseRate = product?.seller_info?.response_rate || '100%';
  const responseTime = product?.seller_info?.response_time || 'Trong 24h';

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
  };
}
