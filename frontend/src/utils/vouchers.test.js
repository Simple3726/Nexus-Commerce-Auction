import { describe, it, expect, beforeEach } from 'vitest';
import {
  findVoucherByCode,
  calculateVoucherDiscount,
  calculateShippingDiscount,
  isShippingVoucher,
  getAllActiveVouchers,
  PRODUCT_VOUCHERS,
  checkVoucherApplicability,
  normalizePromotionToVoucher,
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

  describe('Phân tách 3 phạm vi Scope của Voucher (checkVoucherApplicability & calculateVoucherDiscount)', () => {
    const sampleItems = [
      {
        id: 'item-keyboard',
        productId: 'prod-keychron-q1',
        productName: 'Bàn phím cơ Keychron Q1 Pro',
        sellerId: 'seller-vintage',
        storeName: 'Âm thanh Sài Gòn Vintage',
        categoryId: 'cat-keyboard',
        categorySlug: 'ban-phim-co',
        categoryName: 'Bàn phím cơ',
        price: 4850000,
        quantity: 1,
      },
      {
        id: 'item-mousepad',
        productId: 'prod-mousepad-desk',
        productName: 'Lót chuột cỡ lớn',
        sellerId: 'seller-maivank',
        storeName: 'Mai Văn K...',
        categoryId: 'cat-accessory',
        categorySlug: 'phu-kien',
        categoryName: 'Phụ kiện',
        price: 200000,
        quantity: 1,
      },
    ];
    const totalSubtotal = 4850000 + 200000; // 5.050.000 đ

    // 1. VOUCHER SÀN (PLATFORM / GLOBAL)
    it('1. Voucher Sàn: áp dụng chung cho toàn bộ sản phẩm và đạt điều kiện khi subtotal >= minOrder', () => {
      const platformVoucher = {
        code: 'PLATFORM50K',
        scope: 'PLATFORM',
        discountType: 'FIXED',
        discountValue: 50000,
        minOrder: 1000000,
      };

      const result = checkVoucherApplicability(platformVoucher, sampleItems, totalSubtotal);
      expect(result.isApplicable).toBe(true);
      expect(result.scope).toBe('PLATFORM');
      expect(result.eligibleAmount).toBe(totalSubtotal);
      expect(result.discount).toBe(50000);

      // Khi subtotal thấp hơn minOrder
      const lowSubtotalResult = checkVoucherApplicability(platformVoucher, sampleItems, 500000);
      expect(lowSubtotalResult.isApplicable).toBe(false);
      expect(lowSubtotalResult.reason).toContain('Mua thêm');
    });

    // 2. VOUCHER SHOP (SELLER / STORE)
    it('2a. Voucher Shop: vô hiệu hóa nút áp dụng và thông báo rõ khi đơn không có sản phẩm của shop đó', () => {
      const otherShopVoucher = {
        code: 'OTHERSHOP20',
        scope: 'SHOP',
        sellerId: 'seller-xyz',
        storeName: 'Shop Công Nghệ Cao',
        discountType: 'PERCENTAGE',
        discountValue: 20,
        minOrder: 100000,
      };

      const result = checkVoucherApplicability(otherShopVoucher, sampleItems, totalSubtotal);
      expect(result.isApplicable).toBe(false);
      expect(result.reason).toBe('Chỉ áp dụng cho sản phẩm của Shop Công Nghệ Cao');
      expect(calculateVoucherDiscount(otherShopVoucher, sampleItems, totalSubtotal)).toBe(0);
    });

    it('2b. Voucher Shop: vô hiệu hóa khi tổng tiền riêng của shop đó chưa đạt minOrder', () => {
      const shopVoucher = {
        code: 'MVSHOP10',
        scope: 'SHOP',
        sellerId: 'seller-maivank',
        storeName: 'Mai Văn K...',
        discountType: 'PERCENTAGE',
        discountValue: 10,
        minOrder: 500000, // Tiền hàng của Mai Văn K trong đơn chỉ có 200.000 đ
      };

      const result = checkVoucherApplicability(shopVoucher, sampleItems, totalSubtotal);
      expect(result.isApplicable).toBe(false);
      expect(result.reason).toContain('sản phẩm của shop để sử dụng');
      expect(result.eligibleAmount).toBe(200000);
      expect(calculateVoucherDiscount(shopVoucher, sampleItems, totalSubtotal)).toBe(0);
    });

    it('2c. Voucher Shop: tính % giảm giá CHỈ trên tổng tiền của sản phẩm thuộc shop đó', () => {
      const vintageShopVoucher = {
        code: 'VINTAGE10',
        scope: 'SHOP',
        sellerId: 'seller-vintage',
        storeName: 'Âm thanh Sài Gòn Vintage',
        discountType: 'PERCENTAGE',
        discountValue: 10,
        minOrder: 1000000,
        maxDiscount: 1000000,
      };

      // Sản phẩm của vintage là 4.850.000 đ -> 10% là 485.000 đ (KHÔNG tính trên 5.050.000 đ)
      const result = checkVoucherApplicability(vintageShopVoucher, sampleItems, totalSubtotal);
      expect(result.isApplicable).toBe(true);
      expect(result.eligibleAmount).toBe(4850000);
      expect(result.discount).toBe(485000);
      expect(calculateVoucherDiscount(vintageShopVoucher, sampleItems, totalSubtotal)).toBe(485000);
    });

    // 3. VOUCHER SẢN PHẨM / DANH MỤC (PRODUCT / CATEGORY)
    it('3a. Voucher Danh mục: vô hiệu hóa khi đơn hàng không chứa sản phẩm khớp danh mục quy định', () => {
      const audioVoucher = {
        code: 'AUDIO12',
        scope: 'CATEGORY',
        categoryName: 'Thiết bị âm thanh',
        categories: ['Thiết bị âm thanh', 'audio'],
        discountType: 'PERCENTAGE',
        discountValue: 12,
        minOrder: 300000,
      };

      // Đơn hàng hiện tại chỉ có Bàn phím cơ và Phụ kiện -> Không khớp
      const result = checkVoucherApplicability(audioVoucher, sampleItems, totalSubtotal);
      expect(result.isApplicable).toBe(false);
      expect(result.reason).toBe('Chỉ áp dụng cho danh mục Thiết bị âm thanh');
      expect(calculateVoucherDiscount(audioVoucher, sampleItems, totalSubtotal)).toBe(0);
    });

    it('3b. Voucher Danh mục: hợp lệ và tính tiền giảm giá khi đơn hàng có sản phẩm khớp danh mục', () => {
      const keyboardVoucher = {
        code: 'KEYBOARD50K',
        scope: 'CATEGORY',
        categoryName: 'Bàn phím cơ',
        categorySlug: 'ban-phim-co',
        discountType: 'FIXED',
        discountValue: 50000,
        minOrder: 1000000,
      };

      const result = checkVoucherApplicability(keyboardVoucher, sampleItems, totalSubtotal);
      expect(result.isApplicable).toBe(true);
      expect(result.eligibleAmount).toBe(4850000);
      expect(result.discount).toBe(50000);
    });

    it('3c. Voucher Sản phẩm cụ thể: đối chiếu productIds quy định', () => {
      const specificVoucher = {
        code: 'EXCLUSIVEQ1',
        scope: 'PRODUCT',
        productIds: ['prod-keychron-q1'],
        discountType: 'PERCENTAGE',
        discountValue: 5,
        maxDiscount: 300000,
      };

      const result = checkVoucherApplicability(specificVoucher, sampleItems, totalSubtotal);
      expect(result.isApplicable).toBe(true);
      expect(result.eligibleAmount).toBe(4850000);
      expect(result.discount).toBe(242500);

      // Voucher cho sản phẩm khác không có trong đơn
      const wrongProductVoucher = {
        code: 'SONYXM5',
        scope: 'PRODUCT',
        productIds: ['prod-sony-xm5'],
        discountType: 'FIXED',
        discountValue: 100000,
      };
      const wrongResult = checkVoucherApplicability(wrongProductVoucher, sampleItems, totalSubtotal);
      expect(wrongResult.isApplicable).toBe(false);
      expect(wrongResult.reason).toBe('Không áp dụng cho sản phẩm trong đơn hàng hiện tại');
    });

    it('3d. Voucher có categories All Global Categories hoặc Tất cả danh mục toàn sàn không bị biến thành voucher danh mục', () => {
      // Backend trả về categories: ['All Global Categories'] hoặc ['Tất cả danh mục toàn sàn']
      const rawPlatformPromotion = {
        code: 'SUMMER_SALE_2026',
        scope: 'GLOBAL',
        categories: ['Tất cả danh mục toàn sàn'],
        discountType: 'PERCENTAGE',
        discountValue: 20,
        minSpendValue: 1000000,
        maxCapValue: 200000,
      };

      const normalized = normalizePromotionToVoucher(rawPlatformPromotion, 'ADMIN');
      expect(normalized.scope).toBe('PLATFORM');
      expect(normalized.tag).toBe('Toàn sàn');

      // Phải áp dụng được cho đơn 1.650.000 đ
      const applicability = checkVoucherApplicability(normalized, [
        {
          id: 'prod-artisan-mousepad',
          name: 'Lót chuột Artisan Hayate Otsu',
          price: 1650000,
          quantity: 1,
          sellerId: '18f6fc85-5060-4e71-bfec-7754443e1922',
        },
      ], 1650000);

      expect(applicability.isApplicable).toBe(true);
      expect(applicability.discount).toBe(200000); // 20% capped at 200k
    });

    it('3e. Voucher Shop có categories All Global Categories vẫn giữ nguyên scope là SHOP', () => {
      const rawShopPromotion = {
        code: 'VINTAGE50K',
        scope: 'SHOP_ALL',
        creatorRole: 'SELLER',
        sellerId: '526a5fc8-6d60-40bb-96ba-eb20d25175ba',
        targetAudience: 'Khách hàng Âm thanh Sài Gòn Vintage',
        categories: ['All Global Categories'],
        discountType: 'FIXED_AMOUNT',
        discountValue: 50000,
        minSpendValue: 1000000,
      };

      const normalized = normalizePromotionToVoucher(rawShopPromotion, 'SELLER');
      expect(normalized.scope).toBe('SHOP');
      expect(normalized.tag).toBe('Voucher Shop');

      // Khi mua sản phẩm của shop khác (Mai Văn Khánh) -> Báo lỗi đúng shop thay vì lỗi All Global Categories
      const result = checkVoucherApplicability(normalized, [
        {
          id: 'prod-artisan-mousepad',
          name: 'Lót chuột Artisan Hayate Otsu',
          price: 1650000,
          quantity: 1,
          sellerId: '18f6fc85-5060-4e71-bfec-7754443e1922',
        },
      ], 1650000);

      expect(result.isApplicable).toBe(false);
      expect(result.reason).toContain('Âm thanh Sài Gòn Vintage');
    });
  });
});

