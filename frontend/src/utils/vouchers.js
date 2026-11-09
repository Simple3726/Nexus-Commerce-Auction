/**
 * Tiện ích xử lý & tính toán Mã giảm giá (Voucher / Khuyến mãi) trên sàn NEXUS
 * Đồng bộ giữa Chi tiết sản phẩm, Giỏ hàng và Thanh toán.
 * Không chứa dữ liệu giả (mock data) cứng — lấy động từ khuyến mãi của Người bán & Quản trị viên.
 */
import { formatVND, parseVNDAmount } from './currency';
import { formatToDDMMYYYY } from './date';

export const PRODUCT_VOUCHERS = [];

/**
 * Tính số tiền giảm giá chính xác cho một voucher theo tổng tiền hàng tạm tính.
 */
export function calculateVoucherDiscount(voucher, subtotal = 0) {
  if (!voucher) return 0;
  const numSubtotal = Number(subtotal) || 0;

  const minSpend = voucher.minOrder ?? voucher.minSpend ?? voucher.minOrderAmount ?? 0;
  if (minSpend > 0 && numSubtotal < minSpend) {
    return 0;
  }

  const type = String(voucher.type || voucher.discountType || '').toLowerCase();
  if (type === 'percentage' || type === 'percent' || voucher.rate || voucher.percent) {
    const percent =
      voucher.percent || (voucher.rate ? voucher.rate * 100 : 0) || Number(voucher.discountValue) || 0;
    const rawDiscount = (numSubtotal * percent) / 100;
    const maxCap = voucher.maxDiscount ?? voucher.maxDiscountAmount ?? voucher.maxCap ?? null;
    return maxCap ? Math.min(rawDiscount, Number(maxCap)) : rawDiscount;
  }

  // Giảm số tiền cố định
  return voucher.discountAmount || voucher.amount || voucher.discount || Number(voucher.discountValue) || 0;
}

/**
 * Chuẩn hóa đối tượng khuyến mãi thành cấu trúc hiển thị thống nhất bằng tiếng Việt.
 */
export function normalizePromotionToVoucher(match, source = 'ADMIN') {
  if (!match) return null;
  const clean = String(match.code || '').trim().toUpperCase();
  if (!clean) return null;

  const isSeller = source === 'SELLER';
  const rawType = String(match.discount_type || match.discountType || match.type || 'PERCENTAGE').toUpperCase();
  const isPercent = rawType.includes('PERCENT');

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

  return {
    id: match.id || `${isSeller ? 'seller' : 'admin'}-${clean}`,
    code: clean,
    name: match.name || match.description || defaultName,
    brand: match.brand || (isSeller ? 'CỬA HÀNG' : 'NEXUS'),
    brandBadge: match.brandBadge || (isSeller ? 'SHOP' : 'SÀN'),
    tag: match.tag || (isSeller ? 'Voucher Shop' : 'Toàn sàn'),
    title:
      match.title ||
      (isPercent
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
    conditions: Array.isArray(match.conditions) && match.conditions.length > 0
      ? match.conditions
      : [
          `Mã ưu đãi: ${clean}`,
          minOrder > 0 ? `Giá trị đơn hàng tối thiểu: ${formatVND(minOrder)}` : 'Không yêu cầu giá trị đơn tối thiểu',
          isPercent && maxCap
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

  return vouchers;
}

