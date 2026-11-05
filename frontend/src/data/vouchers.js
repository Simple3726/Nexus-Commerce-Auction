/**
 * Universal Vouchers & Promotions Catalog for NEXUS
 * Shared across Product Detail, Shopping Cart, and Checkout flows.
 */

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
];

/**
 * Calculate the exact discount amount for a given voucher and order subtotal.
 */
export function calculateVoucherDiscount(voucher, subtotal = 0) {
  if (!voucher) return 0;
  const numSubtotal = Number(subtotal) || 0;

  if (voucher.minOrder && numSubtotal < voucher.minOrder) {
    return 0;
  }

  if (voucher.type === 'percentage' || voucher.type === 'PERCENT') {
    const percent = voucher.percent || (voucher.rate ? voucher.rate * 100 : 0);
    const rawDiscount = (numSubtotal * percent) / 100;
    return voucher.maxDiscount ? Math.min(rawDiscount, voucher.maxDiscount) : rawDiscount;
  }

  // Fixed amount
  return voucher.discountAmount || voucher.amount || voucher.discount || 0;
}

/**
 * Match a raw code against available vouchers.
 */
export function findVoucherByCode(code) {
  if (!code || typeof code !== 'string') return null;
  const clean = code.trim().toUpperCase();
  return PRODUCT_VOUCHERS.find((v) => v.code.toUpperCase() === clean) || null;
}
