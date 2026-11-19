/**
 * Tiện ích xử lý & tính toán Mã giảm giá (Voucher / Khuyến mãi) trên sàn NEXUS
 * Đồng bộ giữa Chi tiết sản phẩm, Giỏ hàng và Thanh toán.
 * Không chứa dữ liệu giả (mock data) cứng — lấy động từ khuyến mãi của Người bán & Quản trị viên.
 */
import { formatVND, parseVNDAmount } from './currency';
import { formatToDDMMYYYY } from './date';

export const DEFAULT_STORE_VOUCHERS = [];

export const PRODUCT_VOUCHERS = [];
const SAVED_VOUCHERS_KEY = 'nexus_saved_voucher_codes';

export function getSavedVoucherCodes() {
  if (typeof window === 'undefined') return [];
  try {
    const saved = JSON.parse(window.localStorage.getItem(SAVED_VOUCHERS_KEY) || '[]');
    return Array.isArray(saved)
      ? [...new Set(saved.map((code) => String(code || '').trim().toUpperCase()).filter(Boolean))]
      : [];
  } catch {
    return [];
  }
}

export function saveVoucherCode(code) {
  const clean = String(code || '').trim().toUpperCase();
  const saved = clean ? [...new Set([...getSavedVoucherCodes(), clean])] : getSavedVoucherCodes();
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(SAVED_VOUCHERS_KEY, JSON.stringify(saved));
    window.dispatchEvent(new CustomEvent('nexus_vouchers_updated', { detail: saved }));
  }
  return saved;
}

export function removeSavedVoucherCode(code) {
  const clean = String(code || '').trim().toUpperCase();
  const saved = getSavedVoucherCodes().filter((savedCode) => savedCode !== clean);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(SAVED_VOUCHERS_KEY, JSON.stringify(saved));
    window.dispatchEvent(new CustomEvent('nexus_vouchers_updated', { detail: saved }));
  }
  return saved;
}

/**
 * Kiểm tra xem một voucher có phải là mã giảm phí vận chuyển (Freeship) hay không.
 */
export function isShippingVoucher(voucher) {
  if (!voucher) return false;
  const scope = String(voucher.scope || voucher.scopeType || voucher.scope_type || '').toUpperCase();
  const type = String(voucher.type || voucher.discountType || voucher.discount_type || '').toUpperCase();
  const tag = String(voucher.tag || '').toLowerCase();
  const code = String(voucher.code || '').toUpperCase();
  return (
    scope === 'SHIPPING' ||
    type.includes('SHIP') ||
    type === 'FREE_SHIPPING' ||
    tag === 'freeship' ||
    tag.includes('vận chuyển') ||
    code.startsWith('FREESHIP') ||
    Boolean(voucher.isShipping)
  );
}

/**
 * Tính số tiền giảm giá cước vận chuyển (chỉ trừ vào phí vận chuyển, không trừ vào tiền hàng).
 * Số tiền giảm không bao giờ vượt quá cước vận chuyển thực tế.
 */
export function calculateShippingDiscount(voucher, shippingFee = 0) {
  if (!voucher || !isShippingVoucher(voucher)) return 0;
  const numShipping = Math.max(0, Number(shippingFee) || 0);
  if (numShipping <= 0) return 0;

  const type = String(voucher.type || voucher.discountType || '').toLowerCase();
  let rawDiscount;
  if (type === 'percentage' || type === 'percent' || voucher.rate || voucher.percent) {
    const percent = voucher.percent || (voucher.rate ? voucher.rate * 100 : 0) || 100;
    rawDiscount = (numShipping * percent) / 100;
  } else {
    rawDiscount =
      voucher.discountAmount ||
      voucher.amount ||
      voucher.discount ||
      Number(voucher.discountValue) ||
      numShipping;
  }

  const maxCap = voucher.maxDiscount ?? voucher.maxDiscountAmount ?? voucher.maxCap ?? null;
  if (maxCap && Number(maxCap) > 0) {
    rawDiscount = Math.min(rawDiscount, Number(maxCap));
  }

  return Math.min(rawDiscount, numShipping);
}

/**
 * Hàm chuẩn hóa chuỗi tiếng Việt thành slug (không dấu, viết thường, gạch nối)
 */
export function slugify(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Kiểm tra xem tên danh mục có phải là tên chung/sentinel string (áp dụng cho tất cả danh mục) hay không.
 */
export function isGenericCategoryName(name) {
  if (!name || typeof name !== 'string') return true;
  const n = name.trim().toLowerCase();
  return (
    n === 'all global categories' ||
    n === 'all' ||
    n === 'all categories' ||
    n === 'tất cả danh mục toàn sàn' ||
    n === 'tất cả danh mục' ||
    n === 'tất cả' ||
    n === 'toàn sàn' ||
    n === 'global' ||
    n === 'vận chuyển toàn sàn' ||
    n.startsWith('all global')
  );
}

/**
 * Xác định phân loại phạm vi (Scope) của voucher:
 * - SHIPPING: Giảm phí vận chuyển
 * - SHOP: Voucher người bán / gian hàng
 * - CATEGORY: Voucher áp dụng theo danh mục sản phẩm
 * - PRODUCT: Voucher áp dụng theo sản phẩm cụ thể
 * - PLATFORM: Voucher toàn sàn NEXUS
 */
export function getVoucherScope(voucher) {
  if (!voucher) return 'PLATFORM';
  if (isShippingVoucher(voucher)) return 'SHIPPING';

  const rawScope = String(voucher.scope || voucher.scopeType || voucher.scope_type || '').toUpperCase();
  if (rawScope === 'SHIPPING') return 'SHIPPING';
  if (['PRODUCT', 'PRODUCT_SPECIFIC', 'PRODUCTS', 'SHOP_PRODUCT'].includes(rawScope)) return 'PRODUCT';
  if (['CATEGORY', 'CATEGORY_SPECIFIC', 'CATEGORIES'].includes(rawScope)) return 'CATEGORY';
  if (['SHOP', 'SHOP_ALL', 'SELLER', 'STORE'].includes(rawScope)) return 'SHOP';
  if (['GLOBAL', 'PLATFORM', 'ALL'].includes(rawScope)) return 'PLATFORM';

  // Kiểm tra nếu có danh sách productIds cụ thể
  const productIds = getVoucherProductIds(voucher);
  if (productIds.length > 0) return 'PRODUCT';

  // Kiểm tra nếu có cấu hình danh mục hợp lệ (không phải generic)
  const categories = getVoucherCategoryIdentifiers(voucher);
  if (categories.length > 0) return 'CATEGORY';

  // Heuristic mã theo code
  const code = String(voucher.code || '').trim().toUpperCase();
  if (code.startsWith('AUDIO')) return 'CATEGORY';

  // Kiểm tra nếu gắn với người bán / gian hàng
  if (voucher.sellerId || voucher.storeId || voucher.creatorRole === 'SELLER') {
    return 'SHOP';
  }

  return 'PLATFORM';
}

/**
 * Lấy danh sách ID sản phẩm mục tiêu được cấu hình trên voucher
 */
export function getVoucherProductIds(voucher) {
  if (!voucher) return [];
  const list =
    voucher.applicableProductIds ||
    voucher.productIds ||
    voucher.targetProducts ||
    voucher.target_products ||
    [];
  if (Array.isArray(list)) {
    return list
      .map((item) => (typeof item === 'string' ? item : item?.id || item?.productId || item?.product_id))
      .filter(Boolean)
      .map((id) => String(id).trim().toLowerCase());
  }
  return [];
}

/**
 * Lấy danh sách định danh danh mục (slugs / ids / names) được cấu hình trên voucher
 */
export function getVoucherCategoryIdentifiers(voucher) {
  if (!voucher) return [];
  const rawList = [];

  if (Array.isArray(voucher.categories)) {
    rawList.push(...voucher.categories);
  } else if (typeof voucher.categories === 'string' && voucher.categories.trim()) {
    rawList.push(...voucher.categories.split(',').map((s) => s.trim()));
  }

  if (Array.isArray(voucher.categoryIds)) {
    rawList.push(...voucher.categoryIds);
  } else if (voucher.categoryId) {
    rawList.push(voucher.categoryId);
  }

  if (voucher.categorySlug) {
    rawList.push(voucher.categorySlug);
  }
  if (voucher.categoryName) {
    rawList.push(voucher.categoryName);
  }

  const code = String(voucher.code || '').trim().toUpperCase();
  if (code.startsWith('AUDIO') && rawList.length === 0) {
    rawList.push('Thiết bị âm thanh', 'audio', 'thiet-bi-am-thanh');
  }

  return rawList
    .filter(Boolean)
    .filter((cat) => !isGenericCategoryName(cat));
}

/**
 * Lấy tên hiển thị của Shop phát hành voucher
 */
export function getShopDisplayName(voucher) {
  if (!voucher) return 'Gian hàng';
  if (voucher.storeName) return voucher.storeName;
  if (voucher.sellerName) return voucher.sellerName;
  if (voucher.shopName) return voucher.shopName;
  if (voucher.brand && !['NEXUS', 'SÀN', 'ADMIN', 'CỬA HÀNG'].includes(String(voucher.brand).toUpperCase())) {
    return voucher.brand;
  }
  if (voucher.targetAudience) {
    const aud = String(voucher.targetAudience).trim();
    if (!['ALL VERIFIED CUSTOMERS', 'ALL', 'PUBLIC', 'TẤT CẢ KHÁCH HÀNG XÁC THỰC'].includes(aud.toUpperCase())) {
      const cleanAud = aud.replace(/^Khách\s+(?:hàng|mua)\s+/i, '').trim();
      if (cleanAud) return cleanAud;
    }
  }
  const desc = String(voucher.description || voucher.name || '');
  const match = desc.match(/tại\s+(?:Gian hàng\s+)?([^.\n,]+)/i);
  if (match && match[1]) {
    return match[1].trim();
  }
  return 'Gian hàng';
}

/**
 * Lấy tên hiển thị của Danh mục áp dụng trên voucher
 */
export function getCategoryDisplayName(voucher) {
  if (!voucher) return 'danh mục quy định';
  if (voucher.categoryName && !isGenericCategoryName(voucher.categoryName)) return voucher.categoryName;
  const categories = getVoucherCategoryIdentifiers(voucher);
  if (categories.length > 0) {
    const first = categories[0];
    if (typeof first === 'string') {
      const slug = slugify(first);
      if (slug === 'thiet-bi-am-thanh' || slug === 'audio') return 'Thiết bị Âm thanh & Phòng thu';
      if (slug === 'dong-ho' || slug === 'watch') return 'Đồng hồ cao cấp';
      if (slug === 'ban-phim-co' || slug === 'keyboard') return 'Bàn phím cơ & Phụ kiện';
      return first;
    }
  }
  const code = String(voucher.code || '').trim().toUpperCase();
  if (code.startsWith('AUDIO')) return 'Thiết bị Âm thanh & Phòng thu';
  return 'danh mục quy định';
}

/**
 * Kiểm tra xem một sản phẩm trong giỏ/đơn hàng có thuộc gian hàng phát hành voucher không
 */
export function isItemBelongingToShop(item, voucher) {
  if (!item || !voucher) return false;

  const itemSellerId = String(item.sellerId || item.seller_id || '').trim().toLowerCase();
  const itemStoreId = String(item.storeId || item.store_id || '').trim().toLowerCase();
  const voucherSellerId = String(voucher.sellerId || voucher.seller_id || '').trim().toLowerCase();
  const voucherStoreId = String(voucher.storeId || voucher.store_id || '').trim().toLowerCase();

  // Khớp chính xác qua ID gian hàng / người bán
  if (voucherSellerId) {
    if (itemSellerId && itemSellerId === voucherSellerId) return true;
    if (itemStoreId && itemStoreId === voucherSellerId) return true;
  }
  if (voucherStoreId) {
    if (itemStoreId && itemStoreId === voucherStoreId) return true;
    if (itemSellerId && itemSellerId === voucherStoreId) return true;
  }

  // Khớp theo tên gian hàng
  const voucherShopName = slugify(getShopDisplayName(voucher));
  const itemShopName = slugify(
    item.storeName || item.store_name || item.sellerName || item.seller_name || item.shopName || ''
  );

  if (voucherShopName && itemShopName) {
    if (voucherShopName === itemShopName) return true;
    if (voucherShopName.includes(itemShopName) || itemShopName.includes(voucherShopName)) return true;
  }

  return false;
}

/**
 * Kiểm tra xem một sản phẩm trong giỏ/đơn hàng có khớp danh mục quy định trên voucher không
 */
export function isItemMatchingCategory(item, voucher) {
  if (!item || !voucher) return false;

  const categoryIdentifiers = getVoucherCategoryIdentifiers(voucher);
  if (categoryIdentifiers.length === 0) return true;

  const voucherSlugs = new Set();
  const voucherIds = new Set();

  categoryIdentifiers.forEach((raw) => {
    if (!raw) return;
    const str = String(raw).trim();
    voucherIds.add(str.toLowerCase());
    const s = slugify(str);
    if (s) {
      voucherSlugs.add(s);
      if (s === 'audio') voucherSlugs.add('thiet-bi-am-thanh');
      if (s === 'thiet-bi-am-thanh') voucherSlugs.add('audio');
      if (s === 'dong-ho') voucherSlugs.add('watch');
    }
  });

  // Đối chiếu ID danh mục sản phẩm
  const itemCatId = String(item.categoryId || item.category_id || item.category?.id || '').trim().toLowerCase();
  if (itemCatId && voucherIds.has(itemCatId)) {
    return true;
  }

  // Đối chiếu Slug / Tên danh mục của sản phẩm
  const itemRawCategories = [
    item.categorySlug,
    item.category_slug,
    item.categoryName,
    item.category_name,
    typeof item.category === 'string' ? item.category : item.category?.name || item.category?.slug,
    Array.isArray(item.categories) ? item.categories.join(' ') : '',
    item.name,
    item.title,
    item.productName,
  ].filter(Boolean);

  for (const raw of itemRawCategories) {
    const itemSlug = slugify(String(raw));
    if (!itemSlug) continue;

    for (const vSlug of voucherSlugs) {
      if (itemSlug === vSlug || itemSlug.includes(vSlug) || vSlug.includes(itemSlug)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Kiểm tra xem một sản phẩm trong giỏ/đơn hàng có khớp sản phẩm cụ thể quy định trên voucher không
 */
export function isItemMatchingProduct(item, voucher) {
  if (!item || !voucher) return false;
  const targetProductIds = getVoucherProductIds(voucher);
  if (targetProductIds.length === 0) return true;

  const itemPid = String(item.productId || item.product_id || item.id || '').trim().toLowerCase();
  return targetProductIds.some((targetId) => targetId === itemPid);
}

/**
 * Tính số tiền giảm thô cho số tiền hợp lệ
 */
function computeRawDiscountAmount(voucher, eligibleAmount) {
  if (eligibleAmount <= 0) return 0;
  const type = String(voucher.type || voucher.discountType || '').toLowerCase();
  const isPercent = type === 'percentage' || type === 'percent' || voucher.rate || voucher.percent;

  if (isPercent) {
    const percent =
      voucher.percent || (voucher.rate ? voucher.rate * 100 : 0) || Number(voucher.discountValue) || 0;
    const rawDiscount = (eligibleAmount * percent) / 100;
    const maxCap = voucher.maxDiscount ?? voucher.maxDiscountAmount ?? voucher.maxCap ?? null;
    return maxCap ? Math.min(rawDiscount, Number(maxCap), eligibleAmount) : Math.min(rawDiscount, eligibleAmount);
  }

  const fixed =
    voucher.discountAmount || voucher.amount || voucher.discount || Number(voucher.discountValue) || 0;
  return Math.min(Number(fixed) || 0, eligibleAmount);
}

/**
 * Kiểm tra điều kiện áp dụng & tính tiền hợp lệ cho voucher theo phân tách 3 phạm vi:
 * 1. PLATFORM (Voucher Sàn): Áp dụng cho toàn bộ sản phẩm, kiểm tra subtotal >= minOrder.
 * 2. SHOP (Voucher Gian hàng): Chỉ áp dụng cho sản phẩm của shop đó. Kiểm tra có sản phẩm và shopSubtotal >= minOrder.
 * 3. CATEGORY / PRODUCT (Voucher Danh mục / Sản phẩm): Chỉ áp dụng cho sản phẩm khớp danh mục/ID quy định.
 * 4. SHIPPING (Voucher Vận chuyển): Giảm phí vận chuyển.
 *
 * @param {Object} voucher Đối tượng voucher
 * @param {Array} items Danh sách sản phẩm trong đơn hàng
 * @param {number} subtotal Tổng tiền hàng tạm tính của đơn hàng
 * @param {number} shippingFee Cước phí vận chuyển
 * @returns {Object} { isApplicable, reason, scope, eligibleAmount, applicableItems, discount }
 */
export function checkVoucherApplicability(voucher, items = [], subtotal = 0, shippingFee = 0) {
  if (!voucher) {
    return {
      isApplicable: false,
      reason: 'Mã giảm giá không tồn tại',
      scope: 'PLATFORM',
      eligibleAmount: 0,
      applicableItems: [],
      discount: 0,
    };
  }

  const itemList = Array.isArray(items) ? items : [];
  const calcSubtotal =
    subtotal > 0
      ? Number(subtotal)
      : itemList.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0);

  const scope = getVoucherScope(voucher);
  const minSpend = Number(voucher.minOrder ?? voucher.minSpend ?? voucher.minOrderAmount ?? 0);

  // 1. VOUCHER VẬN CHUYỂN (SHIPPING)
  if (scope === 'SHIPPING' || isShippingVoucher(voucher)) {
    if (minSpend > 0 && calcSubtotal < minSpend) {
      return {
        isApplicable: false,
        reason: `Mua thêm ${formatVND(minSpend - calcSubtotal)} để sử dụng mã vận chuyển`,
        scope: 'SHIPPING',
        eligibleAmount: shippingFee,
        applicableItems: itemList,
        discount: 0,
      };
    }
    const discount = calculateShippingDiscount(voucher, shippingFee);
    return {
      isApplicable: true,
      reason: '',
      scope: 'SHIPPING',
      eligibleAmount: shippingFee,
      applicableItems: itemList,
      discount,
    };
  }

  // 2. VOUCHER SHOP (SELLER / STORE)
  if (scope === 'SHOP') {
    const shopDisplayName = getShopDisplayName(voucher);

    if (itemList.length > 0) {
      const shopItems = itemList.filter((item) => isItemBelongingToShop(item, voucher));

      if (shopItems.length === 0) {
        return {
          isApplicable: false,
          reason: `Chỉ áp dụng cho sản phẩm của ${shopDisplayName}`,
          scope: 'SHOP',
          eligibleAmount: 0,
          applicableItems: [],
          discount: 0,
        };
      }

      const shopSubtotal = shopItems.reduce(
        (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1),
        0
      );

      if (minSpend > 0 && shopSubtotal < minSpend) {
        return {
          isApplicable: false,
          reason: `Mua thêm ${formatVND(minSpend - shopSubtotal)} sản phẩm của shop để sử dụng`,
          scope: 'SHOP',
          eligibleAmount: shopSubtotal,
          applicableItems: shopItems,
          discount: 0,
        };
      }

      const discount = computeRawDiscountAmount(voucher, shopSubtotal);
      return {
        isApplicable: true,
        reason: '',
        scope: 'SHOP',
        eligibleAmount: shopSubtotal,
        applicableItems: shopItems,
        discount,
      };
    }

    // Trường hợp không có danh sách items được truyền (chỉ có subtotal đơn)
    if (minSpend > 0 && calcSubtotal < minSpend) {
      return {
        isApplicable: false,
        reason: `Mua thêm ${formatVND(minSpend - calcSubtotal)} sản phẩm của shop để sử dụng`,
        scope: 'SHOP',
        eligibleAmount: calcSubtotal,
        applicableItems: [],
        discount: 0,
      };
    }

    const discount = computeRawDiscountAmount(voucher, calcSubtotal);
    return {
      isApplicable: true,
      reason: '',
      scope: 'SHOP',
      eligibleAmount: calcSubtotal,
      applicableItems: [],
      discount,
    };
  }

  // 3. VOUCHER SẢN PHẨM CỤ THỂ (PRODUCT)
  if (scope === 'PRODUCT') {
    if (itemList.length > 0) {
      const matchedItems = itemList.filter((item) => isItemMatchingProduct(item, voucher));

      if (matchedItems.length === 0) {
        return {
          isApplicable: false,
          reason: 'Không áp dụng cho sản phẩm trong đơn hàng hiện tại',
          scope: 'PRODUCT',
          eligibleAmount: 0,
          applicableItems: [],
          discount: 0,
        };
      }

      const matchedSubtotal = matchedItems.reduce(
        (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1),
        0
      );

      if (minSpend > 0 && matchedSubtotal < minSpend) {
        return {
          isApplicable: false,
          reason: `Mua thêm ${formatVND(minSpend - matchedSubtotal)} sản phẩm đủ điều kiện để sử dụng`,
          scope: 'PRODUCT',
          eligibleAmount: matchedSubtotal,
          applicableItems: matchedItems,
          discount: 0,
        };
      }

      const discount = computeRawDiscountAmount(voucher, matchedSubtotal);
      return {
        isApplicable: true,
        reason: '',
        scope: 'PRODUCT',
        eligibleAmount: matchedSubtotal,
        applicableItems: matchedItems,
        discount,
      };
    }

    return {
      isApplicable: false,
      reason: 'Không áp dụng cho sản phẩm trong đơn hàng hiện tại',
      scope: 'PRODUCT',
      eligibleAmount: 0,
      applicableItems: [],
      discount: 0,
    };
  }

  // 4. VOUCHER DANH MỤC (CATEGORY)
  if (scope === 'CATEGORY') {
    const categoryDisplayName = getCategoryDisplayName(voucher);

    if (itemList.length > 0) {
      const matchedItems = itemList.filter((item) => isItemMatchingCategory(item, voucher));

      if (matchedItems.length === 0) {
        return {
          isApplicable: false,
          reason: `Chỉ áp dụng cho danh mục ${categoryDisplayName}`,
          scope: 'CATEGORY',
          eligibleAmount: 0,
          applicableItems: [],
          discount: 0,
        };
      }

      const matchedSubtotal = matchedItems.reduce(
        (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1),
        0
      );

      if (minSpend > 0 && matchedSubtotal < minSpend) {
        return {
          isApplicable: false,
          reason: `Mua thêm ${formatVND(minSpend - matchedSubtotal)} sản phẩm đủ điều kiện để sử dụng`,
          scope: 'CATEGORY',
          eligibleAmount: matchedSubtotal,
          applicableItems: matchedItems,
          discount: 0,
        };
      }

      const discount = computeRawDiscountAmount(voucher, matchedSubtotal);
      return {
        isApplicable: true,
        reason: '',
        scope: 'CATEGORY',
        eligibleAmount: matchedSubtotal,
        applicableItems: matchedItems,
        discount,
      };
    }

    return {
      isApplicable: false,
      reason: `Chỉ áp dụng cho danh mục ${categoryDisplayName}`,
      scope: 'CATEGORY',
      eligibleAmount: 0,
      applicableItems: [],
      discount: 0,
    };
  }

  // 5. VOUCHER SÀN (PLATFORM / GLOBAL)
  if (minSpend > 0 && calcSubtotal < minSpend) {
    return {
      isApplicable: false,
      reason: `Mua thêm ${formatVND(minSpend - calcSubtotal)} để áp dụng mã này`,
      scope: 'PLATFORM',
      eligibleAmount: calcSubtotal,
      applicableItems: itemList,
      discount: 0,
    };
  }

  const discount = computeRawDiscountAmount(voucher, calcSubtotal);
  return {
    isApplicable: true,
    reason: '',
    scope: 'PLATFORM',
    eligibleAmount: calcSubtotal,
    applicableItems: itemList,
    discount,
  };
}

/**
 * Tính số tiền giảm giá chính xác cho một voucher theo danh sách sản phẩm hoặc tổng tiền hàng tạm tính.
 * - Hỗ trợ cả 2 dạng tham số:
 *   + calculateVoucherDiscount(voucher, subtotal) (tính trên subtotal toàn đơn)
 *   + calculateVoucherDiscount(voucher, items, subtotal) (lọc đúng các sản phẩm thỏa mãn scope)
 */
export function calculateVoucherDiscount(voucher, itemsOrSubtotal = 0, maybeSubtotal = null) {
  if (!voucher) return 0;
  if (isShippingVoucher(voucher)) {
    return 0;
  }

  let items = [];
  let totalSubtotal;

  if (Array.isArray(itemsOrSubtotal)) {
    items = itemsOrSubtotal;
    totalSubtotal =
      maybeSubtotal != null
        ? Number(maybeSubtotal)
        : items.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0);
  } else {
    totalSubtotal = Number(itemsOrSubtotal) || 0;
  }

  const applicability = checkVoucherApplicability(voucher, items, totalSubtotal);
  if (!applicability.isApplicable) {
    return 0;
  }

  return applicability.discount;
}

/**
 * Chuẩn hóa đối tượng khuyến mãi thành cấu trúc hiển thị thống nhất bằng tiếng Việt.
 */
export function normalizePromotionToVoucher(match, source = 'ADMIN') {
  if (!match) return null;
  const clean = String(match.code || '').trim().toUpperCase();
  if (!clean) return null;

  const creatorRole = String(match.creatorRole || match.creator_role || '').toUpperCase();
  const sellerId = match.sellerId || match.seller_id || null;
  const storeId = match.storeId || match.store_id || sellerId || null;
  const isSeller = creatorRole ? creatorRole === 'SELLER' : Boolean(sellerId || storeId) || source === 'SELLER';
  const rawType = String(match.discount_type || match.discountType || match.type || 'PERCENTAGE').toUpperCase();
  const rawScope = String(match.scope || match.scopeType || match.scope_type || '').toUpperCase();
  const isShip = rawType.includes('SHIP') || rawScope === 'SHIPPING' || String(clean).startsWith('FREESHIP');
  const isPercent = !isShip && rawType.includes('PERCENT');

  const discountValue = isPercent
    ? Number(match.discount_value ?? match.discountValue ?? match.percent ?? 0)
    : parseVNDAmount(match.discount_value ?? match.discountValue ?? match.discountAmount ?? match.amount ?? 0);

  const minOrder =
    match.minSpendValue !== undefined && match.minSpendValue !== null
      ? Number(match.minSpendValue)
      : match.minOrder !== undefined && match.minOrder !== null
        ? Number(match.minOrder)
        : parseVNDAmount(match.min_order_value ?? match.minOrderValue ?? match.min_spend ?? match.minSpend ?? 0);

  const maxCap =
    match.maxCap && String(match.maxCap).toLowerCase().includes('không')
      ? null
      : match.maxCapValue !== undefined && match.maxCapValue !== null
        ? Number(match.maxCapValue)
        : match.maxDiscount !== undefined && match.maxDiscount !== null
          ? Number(match.maxDiscount)
          : parseVNDAmount(match.max_discount_amount ?? match.maxDiscountAmount ?? match.max_cap ?? match.maxCap ?? 0) ||
            null;

  const expiry =
    match.expiry ||
    (match.endDate ? formatToDDMMYYYY(match.endDate) : '') ||
    (match.endTime ? formatToDDMMYYYY(match.endTime) : '') ||
    match.dateRange ||
    '31/12/2026';

  const defaultName = isSeller ? 'Mã giảm giá Cửa hàng' : 'Mã giảm giá Toàn sàn Nexus';

  const rawCategories = Array.isArray(match.categories)
    ? match.categories
    : typeof match.categories === 'string' && match.categories.trim()
      ? match.categories.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

  const categories = rawCategories.filter((c) => !isGenericCategoryName(c));
  const categoryIds = Array.isArray(match.categoryIds) ? match.categoryIds : [];

  const targetProducts = match.targetProducts || match.productIds || match.applicableProductIds || [];
  const productIds = Array.isArray(match.productIds)
    ? match.productIds
    : Array.isArray(match.targetProducts)
      ? match.targetProducts.map((p) => (typeof p === 'string' ? p : p?.id || p?.productId)).filter(Boolean)
      : [];

  const resolvedScope = getVoucherScope({
    ...match,
    code: clean,
    scope: rawScope,
    categories,
    categoryIds,
    productIds,
    targetProducts,
    sellerId,
    storeId,
    creatorRole,
  });

  const isCategory = resolvedScope === 'CATEGORY';
  const isProduct = resolvedScope === 'PRODUCT';
  const isShop = resolvedScope === 'SHOP';

  const descShopMatch = isSeller
    ? String(match.description || '').match(/tại\s+(?:Gian hàng\s+)?([^.\n,]+)/i)
    : null;
  const cleanAudienceStoreName =
    isSeller && match.targetAudience
      ? String(match.targetAudience)
          .trim()
          .replace(/^Khách\s+(?:hàng|mua)\s+/i, '')
          .trim()
      : null;

  const storeName =
    match.storeName ||
    match.store_name ||
    match.sellerName ||
    match.seller_name ||
    (isSeller && match.brand && !['NEXUS', 'SÀN', 'ADMIN', 'CỬA HÀNG'].includes(String(match.brand).toUpperCase())
      ? match.brand
      : null) ||
    (descShopMatch && descShopMatch[1] ? descShopMatch[1].trim() : null) ||
    cleanAudienceStoreName;

  return {
    id: match.id || match.couponId || `${isSeller ? 'seller' : 'admin'}-${clean}`,
    code: clean,
    name: match.name || match.description || defaultName,
    creatorRole: isSeller ? 'SELLER' : 'ADMIN',
    sellerId,
    storeId,
    storeName,
    isShipping: isShip,
    scope: resolvedScope,
    scopeType: resolvedScope,
    brand: match.brand || (isSeller ? storeName || 'CỬA HÀNG' : 'NEXUS'),
    brandBadge: match.brandBadge || (isSeller ? 'SHOP' : isShip ? 'FREESHIP' : isCategory ? 'DANH MỤC' : isProduct ? 'SẢN PHẨM' : 'SÀN'),
    tag:
      match.tag ||
      (isShip
        ? 'Freeship'
        : isProduct
          ? 'Sản phẩm'
          : isCategory
            ? 'Theo danh mục'
            : isShop
              ? 'Voucher Shop'
              : 'Toàn sàn'),
    title:
      match.title ||
      (isShip
        ? discountValue > 0
          ? `Miễn phí vận chuyển tối đa ${formatVND(discountValue)}`
          : 'Miễn phí vận chuyển'
        : isPercent
          ? `Giảm ${discountValue}%${maxCap ? ` tối đa ${formatVND(maxCap)}` : ''}`
          : `Giảm ${formatVND(discountValue)}`),
    subtitle:
      match.subtitle ||
      (minOrder > 0 ? `Đơn tối thiểu ${formatVND(minOrder)}` : 'Áp dụng cho mọi đơn hàng'),
    expiry,
    type: isPercent ? 'percentage' : 'fixed',
    percent: isPercent ? discountValue : null,
    rate: isPercent ? discountValue / 100 : null,
    maxDiscount: maxCap,
    discountAmount: !isPercent ? discountValue : null,
    amount: !isPercent ? discountValue : null,
    minOrder,
    description: match.description || match.name || defaultName,
    categories,
    categoryIds,
    categoryName: match.categoryName || (categories.length > 0 ? categories[0] : null),
    categorySlug: match.categorySlug || null,
    targetProducts,
    productIds,
    targetAudience: match.targetAudience || match.audience || null,
    conditions: Array.isArray(match.conditions) && match.conditions.length > 0
      ? match.conditions
      : [
          `Mã ưu đãi: ${clean}`,
          minOrder > 0 ? `Giá trị đơn hàng tối thiểu: ${formatVND(minOrder)}` : 'Không yêu cầu giá trị đơn tối thiểu',
          isShip
            ? `Hỗ trợ phí vận chuyển tối đa ${formatVND(discountValue)}`
            : isPercent && maxCap
              ? `Mức giảm tối đa: ${formatVND(maxCap)}`
              : 'Giảm trực tiếp vào tổng giá trị đơn hàng',
        ],
  };
}

/**
 * Tìm kiếm mã giảm giá theo mã code từ danh sách khuyến mãi đang hoạt động:
 * 1. Khuyến mãi của Người bán (nexus_seller_promotions_v1)
 * 2. Khuyến mãi Toàn sàn của Quản trị viên (nexus_admin_promotions_v1)
 * 3. Danh sách bổ sung truyền vào (nếu có)
 */
export function findVoucherByCode(code, extraVouchers = []) {
  if (!code || typeof code !== 'string') return null;
  const clean = code.trim().toUpperCase();
  if (!clean) return null;

  if (Array.isArray(extraVouchers) && extraVouchers.length > 0) {
    const customMatch = extraVouchers.find((v) => String(v?.code || '').trim().toUpperCase() === clean);
    if (customMatch) {
      return normalizePromotionToVoucher(customMatch, customMatch.brand === 'CỬA HÀNG' ? 'SELLER' : 'ADMIN');
    }
  }

  if (typeof window !== 'undefined' && window.localStorage) {
    // 1. Kiểm tra khuyến mãi của Người bán
    try {
      const sellerRaw = window.localStorage.getItem('nexus_seller_promotions_v1');
      if (sellerRaw) {
        const list = JSON.parse(sellerRaw);
        if (Array.isArray(list)) {
          const match = list.find(
            (p) =>
              String(p?.code || '').trim().toUpperCase() === clean &&
              String(p?.status || 'ACTIVE').toUpperCase() === 'ACTIVE'
          );
          if (match) {
            return normalizePromotionToVoucher(match, 'SELLER');
          }
        }
      }
    } catch {
      // ignore
    }

    // 2. Kiểm tra khuyến mãi Toàn sàn của Admin
    try {
      const adminRaw = window.localStorage.getItem('nexus_admin_promotions_v1');
      if (adminRaw) {
        const list = JSON.parse(adminRaw);
        if (Array.isArray(list)) {
          const match = list.find(
            (p) =>
              String(p?.code || '').trim().toUpperCase() === clean &&
              String(p?.status || 'ACTIVE').toUpperCase() === 'ACTIVE'
          );
          if (match) {
            return normalizePromotionToVoucher(match, 'ADMIN');
          }
        }
      }
    } catch {
      // ignore
    }
  }

  const defaultMatch = DEFAULT_STORE_VOUCHERS.find((v) => v.code === clean);
  if (defaultMatch) return defaultMatch;

  return null;
}

/**
 * Lấy toàn bộ danh sách mã giảm giá đang hoạt động (không bao gồm dữ liệu giả).
 */
export function getAllActiveVouchers(extraVouchers = []) {
  const vouchers = [];
  const seenCodes = new Set();

  if (Array.isArray(extraVouchers)) {
    extraVouchers.forEach((p) => {
      const code = String(p?.code || '').trim().toUpperCase();
      if (code && !seenCodes.has(code) && String(p?.status || 'ACTIVE').toUpperCase() === 'ACTIVE') {
        seenCodes.add(code);
        const normalized = normalizePromotionToVoucher(p, p.brand === 'CỬA HÀNG' ? 'SELLER' : 'ADMIN');
        if (normalized) vouchers.push(normalized);
      }
    });
  }

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const sellerRaw = window.localStorage.getItem('nexus_seller_promotions_v1');
      if (sellerRaw) {
        const list = JSON.parse(sellerRaw);
        if (Array.isArray(list)) {
          list.forEach((p) => {
            const code = String(p?.code || '').trim().toUpperCase();
            if (code && !seenCodes.has(code) && String(p?.status || 'ACTIVE').toUpperCase() === 'ACTIVE') {
              seenCodes.add(code);
              const found = normalizePromotionToVoucher(p, 'SELLER');
              if (found) vouchers.push(found);
            }
          });
        }
      }
    } catch {
      // ignore
    }

    try {
      const adminRaw = window.localStorage.getItem('nexus_admin_promotions_v1');
      if (adminRaw) {
        const list = JSON.parse(adminRaw);
        if (Array.isArray(list)) {
          list.forEach((p) => {
            const code = String(p?.code || '').trim().toUpperCase();
            if (code && !seenCodes.has(code) && String(p?.status || 'ACTIVE').toUpperCase() === 'ACTIVE') {
              seenCodes.add(code);
              const found = normalizePromotionToVoucher(p, 'ADMIN');
              if (found) vouchers.push(found);
            }
          });
        }
      }
    } catch {
      // ignore
    }
  }

  if (typeof window !== 'undefined') {
    const savedCodes = getSavedVoucherCodes();
    DEFAULT_STORE_VOUCHERS.forEach((dv) => {
      if (savedCodes.includes(dv.code) && !seenCodes.has(dv.code)) {
        seenCodes.add(dv.code);
        vouchers.push(dv);
      }
    });
  }

  return vouchers;
}

