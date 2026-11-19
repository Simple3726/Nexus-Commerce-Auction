import { describe, it, expect, beforeEach } from 'vitest';
import {
  findVoucherByCode,
  calculateVoucherDiscount,
  calculateShippingDiscount,
  isShippingVoucher,
  getAllActiveVouchers,
  PRODUCT_VOUCHERS,
} from './vouchers';

describe('Tiện ích Mã giảm giá - Khuyến mãi Toàn sàn & Cửa hàng', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('mặc định không chứa dữ liệu voucher giả cứng khi chưa có khuyến mãi nào', () => {
    expect(PRODUCT_VOUCHERS).toEqual([]);
    expect(getAllActiveVouchers()).toEqual([]);
    expect(findVoucherByCode('NEXUS20')).toBeNull();
  });

  it('tính toán chính xác voucher phần trăm có giới hạn giảm tối đa (maxCap) và đơn tối thiểu', () => {
    const adminPromo = {
      id: 'promo-nexus20',
      code: 'NEXUS20',
      name: 'Ưu đãi toàn sàn giảm 20%',
      discountType: 'PERCENTAGE',
      discountValue: 20,
      minSpendValue: 500000,
      maxCapValue: 100000,
      status: 'ACTIVE',
    };
    localStorage.setItem('nexus_admin_promotions_v1', JSON.stringify([adminPromo]));

    const voucher = findVoucherByCode('NEXUS20');
    expect(voucher).not.toBeNull();
    expect(voucher.code).toBe('NEXUS20');
    expect(voucher.percent).toBe(20);
    expect(voucher.maxDiscount).toBe(100000);
    expect(voucher.minOrder).toBe(500000);

    // Chưa đạt đơn tối thiểu (400k < 500k) -> 0
    expect(calculateVoucherDiscount(voucher, 400000)).toBe(0);

    // Đạt đơn tối thiểu (600k * 20% = 120k > trần 100k) -> giới hạn 100k
    expect(calculateVoucherDiscount(voucher, 600000)).toBe(100000);

    // Đơn 4.500.000 đ -> vẫn giới hạn đúng 100.000 đ
    expect(calculateVoucherDiscount(voucher, 4500000)).toBe(100000);
  });

  it('tìm và tính toán giảm giá cho voucher giảm tiền cố định của Cửa hàng', () => {
    const sellerPromo = {
      id: 'promo-shop50k',
      code: 'SHOP50K',
      name: 'Giảm trực tiếp 50.000 đ',
      discount_type: 'FIXED',
      discount_value: 50000,
      min_order_value: 300000,
      status: 'ACTIVE',
    };
    localStorage.setItem('nexus_seller_promotions_v1', JSON.stringify([sellerPromo]));

    const voucher = findVoucherByCode('shop50k');
    expect(voucher).not.toBeNull();
    expect(voucher.code).toBe('SHOP50K');
    expect(voucher.type).toBe('fixed');
    expect(voucher.minOrder).toBe(300000);

    expect(calculateVoucherDiscount(voucher, 250000)).toBe(0);
    expect(calculateVoucherDiscount(voucher, 500000)).toBe(50000);
  });

  it('getAllActiveVouchers tổng hợp đầy đủ khuyến mãi đang hoạt động của cả Seller và Admin', () => {
    localStorage.setItem(
      'nexus_seller_promotions_v1',
      JSON.stringify([
        {
          id: 'sel-1',
          code: 'SHOPNEW10',
          name: 'Ưu đãi cửa hàng 10%',
          discount_type: 'PERCENTAGE',
          discount_value: 10,
          status: 'ACTIVE',
        },
      ])
    );
    localStorage.setItem(
      'nexus_admin_promotions_v1',
      JSON.stringify([
        {
          id: 'adm-1',
          code: 'ADMINFLAT70K',
          name: 'Khuyến mãi toàn sàn giảm 70K',
          discountType: 'FIXED',
          discountValue: 70000,
          minSpendValue: 400000,
          status: 'ACTIVE',
        },
      ])
    );

    const all = getAllActiveVouchers();
    expect(all).toHaveLength(2);
    expect(all.some((v) => v.code === 'SHOPNEW10')).toBe(true);
    expect(all.some((v) => v.code === 'ADMINFLAT70K')).toBe(true);
  });

  it('xử lý riêng biệt mã giảm phí vận chuyển (chỉ giảm tiền ship, không giảm vào tiền sản phẩm)', () => {
    const freeshipVoucher = {
      code: 'FREESHIPMAX',
      name: 'Miễn phí vận chuyển tối đa 50K',
      discountType: 'FREE_SHIPPING',
      scope: 'SHIPPING',
      discountValue: 50000,
      minSpendValue: 1000000,
      status: 'ACTIVE',
    };
    localStorage.setItem('nexus_admin_promotions_v1', JSON.stringify([freeshipVoucher]));

    const voucher = findVoucherByCode('FREESHIPMAX');
    expect(voucher).not.toBeNull();
    expect(isShippingVoucher(voucher)).toBe(true);

    // Tuyệt đối không giảm vào tiền sản phẩm (luôn trả về 0 cho subtotal)
    expect(calculateVoucherDiscount(voucher, 4243500)).toBe(0);

    // Giảm phí vận chuyển: khi phí ship là 22.000 đ và mã giảm tối đa 50.000 đ
    // -> Giảm đúng 22.000 đ (không vượt quá cước ship)
    expect(calculateShippingDiscount(voucher, 22000)).toBe(22000);

    // Khi phí ship là 65.000 đ -> Giảm tối đa 50.000 đ
    expect(calculateShippingDiscount(voucher, 65000)).toBe(50000);

    // Khi phí ship là 0 đ -> Giảm 0 đ
    expect(calculateShippingDiscount(voucher, 0)).toBe(0);
  });

  it('áp dụng đồng thời cả 2 mã: 1 mã giảm phí vận chuyển và 1 mã giảm giá sản phẩm', () => {
    const freeship = {
      code: 'FREESHIPMAX',
      discountType: 'FREE_SHIPPING',
      scope: 'SHIPPING',
      discountValue: 50000,
      status: 'ACTIVE',
    };
    const productPromo = {
      code: 'NEXUS10',
      discountType: 'PERCENTAGE',
      discountValue: 10,
      maxCapValue: 100000,
      status: 'ACTIVE',
    };
    localStorage.setItem('nexus_admin_promotions_v1', JSON.stringify([freeship, productPromo]));

    const shipVoucher = findVoucherByCode('FREESHIPMAX');
    const prodVoucher = findVoucherByCode('NEXUS10');

    expect(isShippingVoucher(shipVoucher)).toBe(true);
    expect(isShippingVoucher(prodVoucher)).toBe(false);

    const subtotal = 4243500;
    const shippingFee = 22000;

    const shipDiscount = calculateShippingDiscount(shipVoucher, shippingFee);
    const prodDiscount = calculateVoucherDiscount(prodVoucher, subtotal);

    expect(shipDiscount).toBe(22000);
    expect(prodDiscount).toBe(100000);

    const finalSubtotal = subtotal - prodDiscount; // 4.143.500 đ
    const finalShipping = shippingFee - shipDiscount; // 0 đ
    const totalAmount = finalSubtotal + finalShipping; // 4.143.500 đ

    expect(finalSubtotal).toBe(4143500);
    expect(finalShipping).toBe(0);
    expect(totalAmount).toBe(4143500);
  });
});

