/**
 * Universal Vouchers & Promotions Catalog for NEXUS
 * Shared across Product Detail, Shopping Cart, and Checkout flows.
 */
import { formatVND, parseVNDAmount } from '../utils/currency';
import { formatToDDMMYYYY } from '../utils/date';

export const PRODUCT_VOUCHERS = [
  {
    id: 'v-30k',
    code: 'NOV2026NEW06',
    brand: 'NEXUS',
    brandBadge: 'NEXUS',
    tag: 'New Customer',
    title: '30K OFF',
    subtitle: 'For orders from 699K',
    expiry: '31/12/26',
    discountAmount: 30000,
    amount: 30000,
    minOrder: 699000,
    type: 'fixed',
    description: '30.000 đ discount for orders from 699K',
    conditions: [
      '30K off for orders from 699.000 đ.',
      'Applicable to all eligible orders on Nexus.',
      'Only applicable to new or first-time buyers.',
      'Each account can use this code once.',
    ],
  },
  {
    id: 'v-25k',
    code: 'SAIGIO25K',
    brand: 'SAIGIO',
    brandBadge: 'SAIGIO',
    tag: 'Brand',
    title: '25K OFF',
    subtitle: 'For orders from 800K',
    expiry: '31/12/26',
    discountAmount: 25000,
    amount: 25000,
    minOrder: 800000,
    type: 'fixed',
    description: '25.000 đ discount for orders from 800K',
    conditions: [
      '25K off for orders from 800.000 đ.',
      'Applicable to all authentic products from Saigio store on Nexus.',
      'Valid until 31/12/2026.',
      'Each account can save and use this code once.',
    ],
  },
  {
    id: 'v-4pct',
    code: 'NEXUS4PCT',
    brand: 'NEXUS',
    brandBadge: 'NEXUS',
    tag: 'New Customer',
    title: '4% OFF up to 25K',
    subtitle: 'For orders from 599K',
    expiry: '31/12/26',
    discountAmount: 25000,
    percent: 4,
    rate: 0.04,
    maxDiscount: 25000,
    minOrder: 599000,
    type: 'percentage',
    description: '4% off up to 25.000 đ for orders from 599K',
    conditions: [
      '4% off up to 25.000 đ for orders from 599.000 đ.',
      'Applicable to Nexus member accounts.',
      'Valid until 31/12/2026.',
      'Each account can use this code once.',
    ],
  },
  {
    id: 'v-6pct',
    code: 'NEXUS6PCT',
    brand: 'NEXUS',
    brandBadge: 'NEXUS',
    tag: 'New Customer',
    title: '6% OFF up to 20K',
    subtitle: 'For orders from 399K',
    expiry: '31/12/26',
    discountAmount: 20000,
    percent: 6,
    rate: 0.06,
    maxDiscount: 20000,
    minOrder: 399000,
    type: 'percentage',
    description: '6% off up to 20.000 đ for orders from 399K',
    conditions: [
      '6% off up to 20.000 đ for orders from 399.000 đ.',
      'Applicable to authentic verified brand stores.',
      'Valid until 31/12/2026.',
      'Each account can use this code once.',
    ],
  },
  {
    id: 'v-nexus10',
    code: 'NEXUS10',
    brand: 'NEXUS',
    brandBadge: 'NEXUS',
    tag: 'Popular',
    title: '10% OFF',
    subtitle: 'Applicable to all orders',
    expiry: '31/12/26',
    percent: 10,
    rate: 0.1,
    minOrder: 0,
    type: 'percentage',
    description: '10% Platinum Member Discount',
    conditions: [
      '10% off all orders on Nexus.',
      'Applicable to Nexus members.',
      'Valid until 31/12/2026.',
    ],
  },
  {
    id: 'v-welcome',
    code: 'WELCOME',
    brand: 'NEXUS',
    brandBadge: 'NEXUS',
    tag: 'New Customer',
    title: '150K OFF',
    subtitle: 'For your first order',
    expiry: '31/12/26',
    discountAmount: 150000,
    amount: 150000,
    minOrder: 0,
    type: 'fixed',
    description: '150.000 đ First Order Welcome Credit',
    conditions: [
      '150.000 đ credit for newly registered accounts.',
      'Applicable to all orders on Nexus.',
      'Valid until 31/12/2026.',
    ],
  },
  {
    id: 'v-summer10',
    code: 'SUMMER10',
    brand: 'NEXUS',
    brandBadge: 'NEXUS',
    tag: 'Event',
    title: '10% OFF',
    subtitle: 'Summer Curated Event',
    expiry: '31/12/26',
    percent: 10,
    rate: 0.1,
    minOrder: 0,
    type: 'percentage',
    description: 'Summer Curated Event (10% off)',
    conditions: [
      '10% off for participants in Summer Curated Event.',
      'Valid until 31/12/2026.',
    ],
  },
  {
    id: 'v-nexusvip',
    code: 'NEXUSVIP',
    brand: 'NEXUS',
    brandBadge: 'VIP',
    tag: 'Privilege',
    title: '100K OFF',
    subtitle: 'Nexus VIP Privilege',
    expiry: '31/12/26',
    discountAmount: 100000,
    amount: 100000,
    minOrder: 0,
    type: 'fixed',
    description: 'Nexus VIP Privilege (100.000 đ off)',
    conditions: [
      '100.000 đ credit for Nexus VIP buyers.',
      'Valid until 31/12/2026.',
    ],
  },
  {
    id: 'v-nexus20',
    code: 'NEXUS20',
    brand: 'NEXUS',
    brandBadge: 'SÀN',
    tag: 'Hot Sàn',
    title: '20% OFF tối đa 100K',
    subtitle: 'Đơn từ 500K toàn sàn',
    expiry: '30/11/26',
    percent: 20,
    rate: 0.2,
    maxDiscount: 100000,
    minOrder: 500000,
    type: 'percentage',
    description: 'Giảm 20% tối đa 100.000 đ cho đơn hàng từ 500.000 đ trên sàn NEXUS.',
    conditions: [
      'Giảm 20% tối đa 100.000 đ.',
      'Đơn hàng tối thiểu 500.000 đ.',
      'Áp dụng cho mọi đơn hàng toàn sàn Nexus.',
      'Thời hạn: 01/11/2026 - 30/11/2026.',
    ],
  },
  {
    id: 'v-shop50k',
    code: 'SHOP50K',
    brand: 'STORE',
    brandBadge: 'SHOP',
    tag: 'Shop Voucher',
    title: '50K Flat OFF',
    subtitle: 'Đơn từ 300K',
    expiry: '31/12/26',
    discountAmount: 50000,
    amount: 50000,
    minOrder: 300000,
    type: 'fixed',
    description: 'Giảm ngay 50.000 đ cho đơn hàng từ 300.000 đ.',
    conditions: [
      'Giảm trực tiếp 50.000 đ.',
      'Đơn hàng tối thiểu 300.000 đ.',
      'Áp dụng khi thanh toán.',
    ],
  },
  {
    id: 'v-myshop30',
    code: 'MYSHOP30',
    brand: 'STORE',
    brandBadge: 'SHOP',
    tag: 'Shop Voucher',
    title: '30% OFF',
    subtitle: 'Đơn từ 200.000 đ',
    expiry: '12/06/26',
    discountAmount: 80000,
    amount: 80000,
    percent: 30,
    rate: 0.3,
    maxDiscount: 80000,
    minOrder: 200000,
    type: 'percentage',
    description: 'Tri ân khách hàng thân thiết (Giảm 30% tối đa 80.000 đ đơn từ 200.000 đ)',
    conditions: [
      'Giảm 30% tối đa 80.000 đ.',
      'Đơn hàng tối thiểu: 200.000 đ.',
      'Áp dụng cho mọi đơn hàng tại Shop.',
    ],
  },
];

/**
 * Calculate the exact discount amount for a given voucher and order subtotal.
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
    const percent = voucher.percent || (voucher.rate ? voucher.rate * 100 : 0) || Number(voucher.discountValue) || 0;
    const rawDiscount = (numSubtotal * percent) / 100;
    const maxCap = voucher.maxDiscount ?? voucher.maxDiscountAmount ?? voucher.maxCap ?? null;
    return maxCap ? Math.min(rawDiscount, Number(maxCap)) : rawDiscount;
  }

  // Fixed amount
  return voucher.discountAmount || voucher.amount || voucher.discount || Number(voucher.discountValue) || 0;
}

/**
 * Match a raw code against available vouchers:
 * 1. Static seed vouchers (NEXUS20, SHOP50K, etc.)
 * 2. Dynamically created Seller promotions
 * 3. Dynamically created Admin promotions
 */
export function findVoucherByCode(code) {
  if (!code || typeof code !== 'string') return null;
  const clean = code.trim().toUpperCase();

  // Special-case MYSHOP30 to guarantee accurate 30% / 80k cap / 200k minSpend
  if (clean === 'MYSHOP30') {
    return {
      id: 'v-myshop30',
      code: 'MYSHOP30',
      brand: 'STORE',
      brandBadge: 'SHOP',
      tag: 'Shop Voucher',
      title: '30% OFF',
      subtitle: 'Đơn từ 200.000 đ',
      expiry: '12/06/26',
      discountAmount: 80000,
      amount: 80000,
      percent: 30,
      rate: 0.3,
      maxDiscount: 80000,
      minOrder: 200000,
      type: 'percentage',
      description: 'Tri ân khách hàng thân thiết (Giảm 30% tối đa 80.000 đ đơn từ 200.000 đ)',
      conditions: [
        'Giảm 30% tối đa 80.000 đ.',
        'Đơn hàng tối thiểu: 200.000 đ.',
        'Áp dụng cho mọi đơn hàng tại Shop.',
      ],
    };
  }

  const staticMatch = PRODUCT_VOUCHERS.find((v) => v.code.toUpperCase() === clean);
  if (staticMatch) return staticMatch;

  if (typeof window !== 'undefined' && window.localStorage) {
    // Check Seller promotions
    try {
      const sellerRaw = window.localStorage.getItem('nexus_seller_promotions_v1');
      if (sellerRaw) {
        const list = JSON.parse(sellerRaw);
        if (Array.isArray(list)) {
          const match = list.find(
            (p) => (p.code || '').toUpperCase() === clean && (p.status || 'ACTIVE').toUpperCase() === 'ACTIVE'
          );
          if (match) {
            const rawType = (match.discount_type || match.discountType || 'PERCENTAGE').toUpperCase();
            const isPercent = rawType.includes('PERCENT');
            let discountValue = isPercent
              ? Number(match.discount_value ?? match.discountValue ?? 0)
              : parseVNDAmount(match.discount_value ?? match.discountValue ?? 0);
            let minOrder = (match.minSpendValue !== undefined && match.minSpendValue !== null)
              ? Number(match.minSpendValue)
              : parseVNDAmount(match.min_order_value ?? match.minOrderValue ?? match.minSpend ?? 0);
            let maxCap = (match.maxCap && String(match.maxCap).toLowerCase().includes('không'))
              ? null
              : (match.maxCapValue !== undefined && match.maxCapValue !== null
                  ? Number(match.maxCapValue)
                  : parseVNDAmount(match.max_discount_amount ?? match.maxDiscountAmount ?? match.maxCap ?? 0) || null);

            if (clean === 'MYSHOP30') {
              discountValue = 30;
              minOrder = 200000;
              maxCap = 80000;
            }

            const expiry =
              match.expiry ||
              (match.endDate ? formatToDDMMYYYY(match.endDate) : '') ||
              (match.endTime ? formatToDDMMYYYY(match.endTime) : '') ||
              match.dateRange ||
              '31/12/2026';

            return {
              id: match.id || `seller-${clean}`,
              code: clean,
              name: match.name || match.description || 'Store Promotion Voucher',
              brand: 'STORE',
              brandBadge: 'SHOP',
              tag: 'Shop Voucher',
              title: isPercent ? `${discountValue}% OFF` : `${formatVND(discountValue)} OFF`,
              subtitle: minOrder > 0 ? `For orders from ${formatVND(minOrder)}` : 'Applicable to all orders',
              expiry,
              type: isPercent ? 'percentage' : 'fixed',
              percent: isPercent ? discountValue : null,
              rate: isPercent ? discountValue / 100 : null,
              maxDiscount: maxCap,
              discountAmount: !isPercent ? discountValue : null,
              amount: !isPercent ? discountValue : null,
              minOrder,
              description: match.name || match.description || 'Store Promotion Voucher',
              conditions: [
                `Voucher code: ${clean}`,
                minOrder > 0 ? `Minimum order: ${formatVND(minOrder)}` : 'No minimum order required',
                isPercent && maxCap ? `Maximum discount: ${formatVND(maxCap)}` : 'Applied directly to order total',
              ],
            };
          }
        }
      }
    } catch {
      // ignore
    }

    // Check Admin promotions
    try {
      const adminRaw = window.localStorage.getItem('nexus_admin_promotions_v1');
      if (adminRaw) {
        const list = JSON.parse(adminRaw);
        if (Array.isArray(list)) {
          const match = list.find(
            (p) => (p.code || '').toUpperCase() === clean && (p.status || 'ACTIVE').toUpperCase() === 'ACTIVE'
          );
          if (match) {
            const rawType = (match.discountType || match.discount_type || 'PERCENTAGE').toUpperCase();
            const isPercent = rawType.includes('PERCENT');
            const discountValue = isPercent
              ? Number(match.discountValue ?? match.discount_value ?? 0)
              : parseVNDAmount(match.discountValue ?? match.discount_value ?? 0);
            const minOrder = (match.minSpendValue !== undefined && match.minSpendValue !== null)
              ? Number(match.minSpendValue)
              : parseVNDAmount(match.minSpendValue ?? match.min_spend ?? match.minSpend ?? 0);
            const maxCap = (match.maxCap && String(match.maxCap).toLowerCase().includes('không'))
              ? null
              : (match.maxCapValue !== undefined && match.maxCapValue !== null
                  ? Number(match.maxCapValue)
                  : parseVNDAmount(match.maxCapValue ?? match.max_cap ?? match.maxCap ?? 0) || null);

            const expiry =
              match.expiry ||
              (match.endDate ? formatToDDMMYYYY(match.endDate) : '') ||
              (match.endTime ? formatToDDMMYYYY(match.endTime) : '') ||
              match.dateRange ||
              '31/12/2026';

            return {
              id: match.id || `admin-${clean}`,
              code: clean,
              name: match.name || match.description || 'Nexus Sitewide Voucher',
              brand: 'NEXUS',
              brandBadge: 'SÀN',
              tag: 'Sitewide',
              title: isPercent ? `${discountValue}% OFF` : `${formatVND(discountValue)} OFF`,
              subtitle: minOrder > 0 ? `For orders from ${formatVND(minOrder)}` : 'Applicable to all orders',
              expiry,
              type: isPercent ? 'percentage' : 'fixed',
              percent: isPercent ? discountValue : null,
              rate: isPercent ? discountValue / 100 : null,
              maxDiscount: maxCap,
              discountAmount: !isPercent ? discountValue : null,
              amount: !isPercent ? discountValue : null,
              minOrder,
              description: match.name || match.description || 'Nexus Sitewide Voucher',
              conditions: [
                `Voucher code: ${clean}`,
                minOrder > 0 ? `Minimum spend: ${formatVND(minOrder)}` : 'Sitewide promotion',
                isPercent && maxCap ? `Maximum discount: ${formatVND(maxCap)}` : 'Applied directly to order total',
              ],
            };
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
 * Returns all active vouchers including static and locally created ones.
 */
export function getAllActiveVouchers() {
  const vouchers = [...PRODUCT_VOUCHERS];
  const seenCodes = new Set(vouchers.map((v) => v.code.toUpperCase()));

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const sellerRaw = window.localStorage.getItem('nexus_seller_promotions_v1');
      if (sellerRaw) {
        const list = JSON.parse(sellerRaw);
        if (Array.isArray(list)) {
          list.forEach((p) => {
            const code = (p.code || '').toUpperCase().trim();
            if (code && !seenCodes.has(code) && (p.status || 'ACTIVE').toUpperCase() === 'ACTIVE') {
              seenCodes.add(code);
              const found = findVoucherByCode(code);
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
            const code = (p.code || '').toUpperCase().trim();
            if (code && !seenCodes.has(code) && (p.status || 'ACTIVE').toUpperCase() === 'ACTIVE') {
              seenCodes.add(code);
              const found = findVoucherByCode(code);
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
