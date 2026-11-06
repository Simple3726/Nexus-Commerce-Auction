import { describe, it, expect, beforeEach } from 'vitest';
import {
  findVoucherByCode,
  calculateVoucherDiscount,
  getAllActiveVouchers,
  PRODUCT_VOUCHERS,
} from './vouchers';

describe('Vouchers Engine - Platform & Seller Store Vouchers', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('finds and calculates discount for sample platform voucher NEXUS20', () => {
    const voucher = findVoucherByCode('NEXUS20');
    expect(voucher).not.toBeNull();
    expect(voucher.code).toBe('NEXUS20');
    expect(voucher.percent).toBe(20);
    expect(voucher.maxDiscount).toBe(100000);
    expect(voucher.minOrder).toBe(500000);

    // Below minOrder (400k < 500k) -> 0
    expect(calculateVoucherDiscount(voucher, 400000)).toBe(0);

    // Meets minOrder (600k * 20% = 120k > 100k cap) -> capped at 100k
    expect(calculateVoucherDiscount(voucher, 600000)).toBe(100000);

    // Cart subtotal of 4.500.000 đ (4.500k * 20% = 900k, capped at 100k) -> strictly 100.000 đ
    expect(calculateVoucherDiscount(voucher, 4500000)).toBe(100000);
  });

  it('finds and calculates discount for sample shop voucher SHOP50K', () => {
    const voucher = findVoucherByCode('SHOP50K');
    expect(voucher).not.toBeNull();
    expect(voucher.code).toBe('SHOP50K');
    expect(voucher.type).toBe('fixed');
    expect(voucher.minOrder).toBe(300000);

    // Below minOrder (250k < 300k) -> 0
    expect(calculateVoucherDiscount(voucher, 250000)).toBe(0);

    // Meets minOrder (500k >= 300k) -> 50.000 đ
    expect(calculateVoucherDiscount(voucher, 500000)).toBe(50000);
  });

  it('dynamically resolves vouchers created by Seller without admin approval', () => {
    const mockSellerPromotion = {
      id: 'promo-sel-test-888',
      code: 'MYSTORE30',
      name: 'Voucher Shop Tri Ân 30%',
      scope_type: 'SHOP_ALL',
      discount_type: 'PERCENTAGE',
      discount_value: 30,
      min_order_value: 150000,
      max_discount_amount: 80000,
      status: 'ACTIVE',
    };

    localStorage.setItem('nexus_seller_promotions_v1', JSON.stringify([mockSellerPromotion]));

    const found = findVoucherByCode('mystore30');
    expect(found).not.toBeNull();
    expect(found.code).toBe('MYSTORE30');
    expect(found.percent).toBe(30);
    expect(found.maxDiscount).toBe(80000);
    expect(found.minOrder).toBe(150000);

    // Subtotal 100k -> 0
    expect(calculateVoucherDiscount(found, 100000)).toBe(0);
    // Subtotal 200k * 30% = 60k
    expect(calculateVoucherDiscount(found, 200000)).toBe(60000);
    // Subtotal 500k * 30% = 150k capped at 80k
    expect(calculateVoucherDiscount(found, 500000)).toBe(80000);
  });

  it('dynamically resolves vouchers created by Admin for the whole platform', () => {
    const mockAdminPromotion = {
      id: 'promo-adm-test-999',
      code: 'ADMINFLAT70K',
      name: 'Khuyến Mãi Toàn Sàn Giảm 70K',
      scope: 'GLOBAL',
      discountType: 'FIXED',
      discountValue: 70000,
      minSpendValue: 400000,
      status: 'ACTIVE',
    };

    localStorage.setItem('nexus_admin_promotions_v1', JSON.stringify([mockAdminPromotion]));

    const found = findVoucherByCode('adminflat70k');
    expect(found).not.toBeNull();
    expect(found.code).toBe('ADMINFLAT70K');
    expect(found.type).toBe('fixed');
    expect(found.discountAmount).toBe(70000);
    expect(found.minOrder).toBe(400000);

    // Subtotal 350k -> 0
    expect(calculateVoucherDiscount(found, 350000)).toBe(0);
    // Subtotal 600k -> 70.000 đ
    expect(calculateVoucherDiscount(found, 600000)).toBe(70000);
  });

  it('getAllActiveVouchers includes both static and dynamically created vouchers', () => {
    const sellerPromo = {
      id: 'sel-1',
      code: 'SHOPNEW10',
      name: 'Shop New 10%',
      discount_type: 'PERCENTAGE',
      discount_value: 10,
      status: 'ACTIVE',
    };
    localStorage.setItem('nexus_seller_promotions_v1', JSON.stringify([sellerPromo]));

    const all = getAllActiveVouchers();
    expect(all.length).toBeGreaterThan(PRODUCT_VOUCHERS.length);
    expect(all.some((v) => v.code === 'SHOPNEW10')).toBe(true);
  });

  it('guarantees MYSHOP30 discounts strictly 80.000 đ for order of 4.650.000 đ', () => {
    const voucher = findVoucherByCode('MYSHOP30');
    expect(voucher).not.toBeNull();
    expect(voucher.code).toBe('MYSHOP30');
    expect(voucher.percent).toBe(30);
    expect(voucher.maxDiscount).toBe(80000);
    expect(voucher.minOrder).toBe(200000);

    // 4.650.000 * 30% = 1.395.000 đ, capped at 80.000 đ
    const discount = calculateVoucherDiscount(voucher, 4650000);
    expect(discount).toBe(80000);
  });
});

