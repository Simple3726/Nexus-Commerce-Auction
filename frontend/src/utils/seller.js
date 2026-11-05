import { MOCK_ADMIN_USERS } from '../data/mockAdminUsers';
import { getStoredAuthUser } from '../api/user';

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
      reviewCountFormatted: '4.4k',
      productsCount: 142,
      responseRate: '90%',
      responseTime: 'Within a few hours',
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
    (product?.seller_info?.review_count ? `${product.seller_info.review_count}` : '4.4k');
  const productsCount =
    product?.seller_info?.total_listings ||
    product?.seller_info?.total_products ||
    product?.seller?.product_count ||
    142;
  const responseRate = product?.seller_info?.response_rate || '90%';
  const rawResponseTime = product?.seller_info?.response_time || 'Within a few hours';
  const responseTime =
    rawResponseTime === 'trong vài giờ' ? 'Within a few hours' : rawResponseTime;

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
