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
    tag: 'KH mới',
    title: 'Giảm 30K',
    subtitle: 'Cho đơn hàng từ 699K',
    expiry: '31/12/26',
    discountAmount: 30000,
    minOrder: 699000,
    type: 'fixed',
    description: 'Giảm 30.000 đ cho đơn hàng từ 699K',
    conditions: [
      'Giảm 30K cho đơn hàng từ 699.000 đ.',
      'Áp dụng cho toàn bộ đơn hàng hợp lệ trên Nexus.',
      'Chỉ áp dụng cho khách hàng mới hoặc lần đầu đặt hàng.',
      'Mỗi tài khoản được sử dụng tối đa 1 lần.',
    ],
  },
  {
    id: 'v-25k',
    code: 'SAIGIO25K',
    brand: 'SAIGIO',
    brandBadge: 'SAIGIO',
    tag: 'Thương hiệu',
    title: 'Giảm 25K',
    subtitle: 'Cho đơn hàng từ 800K',
    expiry: '31/12/26',
    discountAmount: 25000,
    minOrder: 800000,
    type: 'fixed',
    description: 'Giảm 25.000 đ cho đơn hàng từ 800K',
    conditions: [
      'Giảm 25K cho đơn hàng từ 800.000 đ.',
      'Áp dụng cho tất cả các sản phẩm chính hãng của gian hàng Saigio trên Nexus.',
      'Hạn sử dụng đến 31/12/2026.',
      'Mỗi tài khoản được lưu và sử dụng 1 lần.',
    ],
  },
  {
    id: 'v-4pct',
    code: 'NEXUS4PCT',
    brand: 'NEXUS',
    brandBadge: 'NEXUS',
    tag: 'KH mới',
    title: 'Giảm 4% tối đa 25K',
    subtitle: 'Cho đơn hàng từ 599K',
    expiry: '31/12/26',
    discountAmount: 25000,
    percent: 4,
    rate: 0.04,
    maxDiscount: 25000,
    minOrder: 599000,
    type: 'percentage',
    description: 'Giảm 4% tối đa 25.000 đ cho đơn từ 599K',
    conditions: [
      'Giảm 4% tối đa 25.000 đ cho đơn hàng từ 599.000 đ.',
      'Áp dụng cho khách hàng thành viên Nexus.',
      'Hạn sử dụng đến 31/12/2026.',
      'Mỗi tài khoản được sử dụng 1 lần.',
    ],
  },
  {
    id: 'v-6pct',
    code: 'NEXUS6PCT',
    brand: 'NEXUS',
    brandBadge: 'NEXUS',
    tag: 'KH mới',
    title: 'Giảm 6% tối đa 20K',
    subtitle: 'Cho đơn hàng từ 399K',
    expiry: '31/12/26',
    discountAmount: 20000,
    percent: 6,
    rate: 0.06,
    maxDiscount: 20000,
    minOrder: 399000,
    type: 'percentage',
    description: 'Giảm 6% tối đa 20.000 đ cho đơn từ 399K',
    conditions: [
      'Giảm 6% tối đa 20.000 đ cho đơn hàng từ 399.000 đ.',
      'Áp dụng cho các sản phẩm trong gian hàng chính hãng.',
      'Hạn sử dụng đến 31/12/2026.',
      'Mỗi tài khoản được sử dụng 1 lần.',
    ],
  },
  {
    id: 'v-nexus10',
    code: 'NEXUS10',
    brand: 'NEXUS',
    brandBadge: 'NEXUS',
    tag: 'Phổ biến',
    title: 'Giảm 10%',
    subtitle: 'Áp dụng cho mọi đơn hàng',
    expiry: '31/12/26',
    percent: 10,
    rate: 0.1,
    minOrder: 0,
    type: 'percentage',
    description: '10% Platinum Member Discount',
    conditions: [
      'Giảm 10% cho toàn bộ đơn hàng trên sàn Nexus.',
      'Áp dụng cho khách hàng thành viên Nexus.',
      'Hạn sử dụng đến 31/12/2026.',
    ],
  },
  {
    id: 'v-welcome',
    code: 'WELCOME',
    brand: 'NEXUS',
    brandBadge: 'NEXUS',
    tag: 'KH mới',
    title: 'Giảm 150K',
    subtitle: 'Cho đơn hàng đầu tiên',
    expiry: '31/12/26',
    discountAmount: 150000,
    amount: 150000,
    minOrder: 0,
    type: 'fixed',
    description: '150.000 đ First Order Welcome Credit',
    conditions: [
      'Giảm 150.000 đ cho khách hàng đăng ký tài khoản mới.',
      'Áp dụng cho toàn bộ đơn hàng trên sàn Nexus.',
      'Hạn sử dụng đến 31/12/2026.',
    ],
  },
  {
    id: 'v-summer10',
    code: 'SUMMER10',
    brand: 'NEXUS',
    brandBadge: 'NEXUS',
    tag: 'Sự kiện',
    title: 'Giảm 10%',
    subtitle: 'Summer Curated Event',
    expiry: '31/12/26',
    percent: 10,
    rate: 0.1,
    minOrder: 0,
    type: 'percentage',
    description: 'Summer Curated Event (10% off)',
    conditions: [
      'Giảm 10% cho khách hàng tham gia sự kiện Summer Curated.',
      'Hạn sử dụng đến 31/12/2026.',
    ],
  },
  {
    id: 'v-nexusvip',
    code: 'NEXUSVIP',
    brand: 'NEXUS',
    brandBadge: 'VIP',
    tag: 'Đặc quyền',
    title: 'Giảm 100K',
    subtitle: 'Nexus VIP Privilege',
    expiry: '31/12/26',
    discountAmount: 100000,
    amount: 100000,
    minOrder: 0,
    type: 'fixed',
    description: 'Nexus VIP Privilege (100.000 đ off)',
    conditions: [
      'Giảm 100.000 đ cho khách hàng VIP của Nexus.',
      'Hạn sử dụng đến 31/12/2026.',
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
