import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { VoucherDropdownSelector } from './VoucherDropdownSelector';

const SEEDED_PROMOTIONS = [
  {
    id: 'v-nov2026',
    code: 'NOV2026NEW06',
    name: 'Ưu đãi tháng 11',
    title: 'Giảm 30K',
    subtitle: 'Cho đơn hàng từ 699K',
    description: 'Giảm 30.000 đ cho đơn hàng từ 699K',
    type: 'fixed',
    discountType: 'FIXED',
    discount: 30000,
    amount: 30000,
    value: 30000,
    discountValue: 30000,
    minOrder: 699000,
    minOrderAmount: 699000,
    minSpend: 699000,
    status: 'ACTIVE',
    isActive: true,
    expiry: '31/12/2026',
    endDate: '2026-12-31',
    brand: 'NEXUS',
    tag: 'Đơn mới',
    conditions: ['Áp dụng cho đơn hàng từ 699.000 đ.', 'Mỗi khách hàng sử dụng tối đa 1 lần.'],
  },
  {
    id: 'v-saigio25k',
    code: 'SAIGIO25K',
    name: 'Ưu đãi Sài Gòn 25K',
    title: 'Giảm 25K',
    subtitle: 'Cho đơn hàng từ 800K',
    description: 'Giảm 25.000 đ cho đơn hàng từ 800K',
    type: 'fixed',
    discountType: 'FIXED',
    discount: 25000,
    amount: 25000,
    value: 25000,
    discountValue: 25000,
    minOrder: 800000,
    minOrderAmount: 800000,
    minSpend: 800000,
    status: 'ACTIVE',
    isActive: true,
    expiry: '31/12/2026',
    endDate: '2026-12-31',
    brand: 'NEXUS',
    tag: 'Ưu đãi độc quyền',
    conditions: ['Áp dụng cho đơn hàng từ 800.000 đ.'],
  },
  {
    id: 'v-nexus4pct',
    code: 'NEXUS4PCT',
    name: 'Ưu đãi 4%',
    title: 'Giảm 4% tối đa 25K',
    subtitle: 'Cho đơn hàng từ 200K',
    description: 'Giảm 4% tối đa 25.000 đ',
    type: 'percentage',
    discountType: 'PERCENTAGE',
    percent: 4,
    rate: 0.04,
    value: 4,
    discountValue: 4,
    maxDiscount: 25000,
    maxDiscountAmount: 25000,
    minOrder: 200000,
    minOrderAmount: 200000,
    status: 'ACTIVE',
    isActive: true,
    expiry: '31/12/2026',
    endDate: '2026-12-31',
    brand: 'NEXUS',
    tag: 'Toàn sàn',
    conditions: ['Giảm 4% tối đa 25.000 đ cho đơn từ 200.000 đ.'],
  },
  {
    id: 'v-nexus10',
    code: 'NEXUS10',
    name: 'Thành viên Bạch kim',
    title: 'Giảm 10%',
    subtitle: 'Không giới hạn đơn tối thiểu',
    description: 'Giảm 10% dành cho Thành viên Bạch kim',
    type: 'percentage',
    discountType: 'PERCENTAGE',
    percent: 10,
    rate: 0.1,
    value: 10,
    discountValue: 10,
    minOrder: 0,
    minOrderAmount: 0,
    status: 'ACTIVE',
    isActive: true,
    expiry: '31/12/2026',
    endDate: '2026-12-31',
    brand: 'NEXUS',
    tag: 'VIP',
    conditions: ['Ưu đãi 10% dành cho Thành viên Bạch kim.'],
  },
];

describe('VoucherDropdownSelector Component Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('nexus_admin_promotions_v1', JSON.stringify(SEEDED_PROMOTIONS));
  });

  it('renders input, toggle button, and apply button in collapsed state by default', () => {
    render(<VoucherDropdownSelector subtotal={1000000} />);

    expect(screen.getByPlaceholderText(/Nhập mã giảm giá/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Áp dụng' })).toBeInTheDocument();
    expect(screen.getByText('Chọn mã giảm giá')).toBeInTheDocument();
    expect(screen.queryByText('Mã giảm giá')).not.toBeInTheDocument();
  });

  it('shows empty state cleanly when no vouchers are available', () => {
    localStorage.removeItem('nexus_admin_promotions_v1');
    render(<VoucherDropdownSelector subtotal={1000000} />);

    fireEvent.click(screen.getByText('Chọn mã giảm giá'));
    expect(screen.getAllByText('Chưa có mã giảm giá khả dụng').length).toBeGreaterThanOrEqual(1);
  });

  it('toggles voucher dropdown list when clicking toggle button or close icon', () => {
    render(<VoucherDropdownSelector subtotal={1000000} />);

    const toggleBtn = screen.getByText('Chọn mã giảm giá');
    fireEvent.click(toggleBtn);

    expect(screen.getByText('Mã giảm giá')).toBeInTheDocument();
    expect(screen.getByText('Đóng danh sách')).toBeInTheDocument();
    expect(screen.getAllByText('CHÍNH HÃNG').length).toBeGreaterThanOrEqual(1);

    const closeBtn = screen.getByTitle('Đóng danh sách');
    fireEvent.click(closeBtn);
    expect(screen.queryByText('Mã giảm giá')).not.toBeInTheDocument();
  });

  it('opens dropdown when input field receives focus', () => {
    render(<VoucherDropdownSelector subtotal={1000000} />);

    const input = screen.getByPlaceholderText(/Nhập mã giảm giá/i);
    fireEvent.focus(input);

    expect(screen.getByText('Mã giảm giá')).toBeInTheDocument();
  });

  it('displays seeded vouchers with brand stubs, codes, titles, and expiry', () => {
    render(<VoucherDropdownSelector subtotal={1000000} />);

    fireEvent.click(screen.getByText('Chọn mã giảm giá'));

    expect(screen.getByText('NOV2026NEW06')).toBeInTheDocument();
    expect(screen.getByText('SAIGIO25K')).toBeInTheDocument();
    expect(screen.getByText('NEXUS4PCT')).toBeInTheDocument();
    expect(screen.getByText('NEXUS10')).toBeInTheDocument();
    expect(screen.getAllByText(/HSD:/i).length).toBeGreaterThanOrEqual(4);
  });

  it('allows applying an eligible voucher directly from the dropdown list', () => {
    const handleApply = vi.fn();
    render(
      <VoucherDropdownSelector
        subtotal={1000000}
        onApplyVoucher={handleApply}
      />
    );

    fireEvent.click(screen.getByText('Chọn mã giảm giá'));

    const applyButtons = screen.getAllByRole('button', { name: 'Áp dụng' });
    expect(applyButtons.length).toBeGreaterThan(1);
    fireEvent.click(applyButtons[1]);

    expect(handleApply).toHaveBeenCalledWith(
      expect.objectContaining({
        code: expect.any(String),
        discount: expect.any(Number),
      })
    );
  });

  it('disables vouchers that do not meet the minimum order subtotal requirement', () => {
    const handleApply = vi.fn();
    render(
      <VoucherDropdownSelector
        subtotal={100000}
        onApplyVoucher={handleApply}
      />
    );

    fireEvent.click(screen.getByText('Chọn mã giảm giá'));

    const ineligibleButtons = screen.getAllByRole('button', { name: 'Chưa đủ điều kiện' });
    expect(ineligibleButtons.length).toBeGreaterThan(0);
    expect(ineligibleButtons[0]).toBeDisabled();
  });

  it('allows applying a voucher manually by typing its code and clicking Áp dụng', () => {
    const handleApply = vi.fn();
    render(
      <VoucherDropdownSelector
        subtotal={1000000}
        onApplyVoucher={handleApply}
      />
    );

    const input = screen.getByPlaceholderText(/Nhập mã giảm giá/i);
    const applyBtn = screen.getAllByRole('button', { name: 'Áp dụng' })[0];

    fireEvent.change(input, { target: { value: 'SAIGIO25K' } });
    fireEvent.click(applyBtn);

    expect(handleApply).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'SAIGIO25K',
        discount: 25000,
      })
    );
  });

  it('allows applying a voucher by pressing the Enter key', () => {
    const handleApply = vi.fn();
    render(
      <VoucherDropdownSelector
        subtotal={1000000}
        onApplyVoucher={handleApply}
      />
    );

    const input = screen.getByPlaceholderText(/Nhập mã giảm giá/i);
    fireEvent.change(input, { target: { value: 'NEXUS10' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    expect(handleApply).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'NEXUS10',
      })
    );
  });

  it('displays error message for invalid voucher codes', () => {
    const handleApply = vi.fn();
    render(
      <VoucherDropdownSelector
        subtotal={1000000}
        onApplyVoucher={handleApply}
      />
    );

    const input = screen.getByPlaceholderText(/Nhập mã giảm giá/i);
    const applyBtn = screen.getAllByRole('button', { name: 'Áp dụng' })[0];

    fireEvent.change(input, { target: { value: 'UNKNOWN_CODE' } });
    fireEvent.click(applyBtn);

    expect(handleApply).not.toHaveBeenCalled();
    expect(screen.getByText(/Mã giảm giá không hợp lệ/i)).toBeInTheDocument();
  });

  it('opens and closes the Terms & Conditions modal when clicking the info (i) icon', () => {
    render(<VoucherDropdownSelector subtotal={1000000} />);

    fireEvent.click(screen.getByText('Chọn mã giảm giá'));

    const infoButtons = screen.getAllByTitle('Xem điều kiện');
    expect(infoButtons.length).toBeGreaterThan(0);
    fireEvent.click(infoButtons[0]);

    expect(screen.getByText('Điều kiện áp dụng')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đã hiểu' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đã hiểu' }));
    expect(screen.queryByText('Điều kiện áp dụng')).not.toBeInTheDocument();
  });

  it('renders applied voucher pill with remove button when showAppliedPill is true', () => {
    const handleRemove = vi.fn();
    render(
      <VoucherDropdownSelector
        subtotal={1000000}
        appliedVoucher={{
          code: 'SAIGIO25K',
          discount: 25000,
          description: 'Giảm 25.000 đ cho đơn hàng từ 800K',
        }}
        onRemoveVoucher={handleRemove}
        showAppliedPill={true}
      />
    );

    expect(screen.getByText('SAIGIO25K')).toBeInTheDocument();
    expect(screen.getByText(/Giảm 25\.000 đ cho đơn hàng từ 800K/i)).toBeInTheDocument();

    const removeBtn = screen.getByRole('button', { name: 'Xóa mã giảm giá' });
    fireEvent.click(removeBtn);

    expect(handleRemove).toHaveBeenCalledTimes(1);
  });

  describe('Phân tách 3 phạm vi Scope của Voucher trong VoucherDropdownSelector', () => {
    const mockOrderItems = [
      {
        id: 'item-keyboard',
        productId: 'prod-keychron-q1',
        name: 'Bàn phím cơ Keychron Q1 Pro',
        sellerId: 'seller-vintage',
        storeName: 'Âm thanh Sài Gòn Vintage',
        categoryId: 'cat-keyboard',
        categorySlug: 'ban-phim-co',
        categoryName: 'Bàn phím cơ',
        price: 4850000,
        quantity: 1,
      },
    ];

    const SCOPED_PROMOTIONS = [
      {
        id: 'v-platform',
        code: 'NEXUS50K',
        name: 'Voucher Sàn 50K',
        title: 'Giảm 50K',
        subtitle: 'Cho đơn hàng từ 1.000.000 đ',
        scope: 'PLATFORM',
        discountType: 'FIXED',
        discountValue: 50000,
        minOrder: 1000000,
        status: 'ACTIVE',
        brand: 'NEXUS',
      },
      {
        id: 'v-shop-other',
        code: 'MVSHOP10',
        name: 'Voucher Shop Mai Văn K',
        title: 'Giảm 10% tối đa 120.000 đ',
        subtitle: 'Đơn tối thiểu 500.000 đ',
        scope: 'SHOP',
        sellerId: 'seller-maivank',
        storeName: 'Mai Văn K...',
        discountType: 'PERCENTAGE',
        percent: 10,
        maxDiscount: 120000,
        minOrder: 500000,
        status: 'ACTIVE',
        brand: 'Mai Văn K...',
      },
      {
        id: 'v-shop-vintage',
        code: 'VINTAGE100K',
        name: 'Voucher Shop Sài Gòn Vintage',
        title: 'Giảm 100K',
        subtitle: 'Đơn tối thiểu 2.000.000 đ',
        scope: 'SHOP',
        sellerId: 'seller-vintage',
        storeName: 'Âm thanh Sài Gòn Vintage',
        discountType: 'FIXED',
        discountValue: 100000,
        minOrder: 2000000,
        status: 'ACTIVE',
        brand: 'Âm thanh Sài Gòn Vintage',
      },
      {
        id: 'v-category-audio',
        code: 'AUDIO12',
        name: 'Ưu đãi Thiết bị âm thanh',
        title: 'Giảm 12%',
        subtitle: 'Chỉ áp dụng Thiết bị âm thanh',
        scope: 'CATEGORY',
        categoryName: 'Thiết bị âm thanh',
        categories: ['Thiết bị âm thanh', 'audio'],
        discountType: 'PERCENTAGE',
        percent: 12,
        minOrder: 300000,
        status: 'ACTIVE',
        brand: 'NEXUS',
      },
    ];

    beforeEach(() => {
      localStorage.setItem('nexus_admin_promotions_v1', JSON.stringify(SCOPED_PROMOTIONS));
    });

    it('1. Voucher Sàn: cho phép áp dụng khi đơn hàng đạt mức đơn tối thiểu', () => {
      const handleApply = vi.fn();
      render(
        <VoucherDropdownSelector
          items={mockOrderItems}
          subtotal={4850000}
          onApplyVoucher={handleApply}
        />
      );

      const input = screen.getByPlaceholderText(/Nhập mã giảm giá/i);
      const applyBtn = screen.getAllByRole('button', { name: 'Áp dụng' })[0];

      fireEvent.change(input, { target: { value: 'NEXUS50K' } });
      fireEvent.click(applyBtn);

      expect(handleApply).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'NEXUS50K',
          discount: 50000,
          scope: 'PLATFORM',
        })
      );
    });

    it('2a. Voucher Shop: vô hiệu hóa khi đơn hàng không chứa sản phẩm của shop đó (sai shop)', () => {
      const handleApply = vi.fn();
      render(
        <VoucherDropdownSelector
          items={mockOrderItems}
          subtotal={4850000}
          onApplyVoucher={handleApply}
        />
      );

      fireEvent.click(screen.getByText('Chọn mã giảm giá'));

      // Thẻ voucher của shop Mai Văn K phải hiển thị dòng cảnh báo
      expect(screen.getAllByText(/Chỉ áp dụng cho sản phẩm của Mai Văn K/i).length).toBeGreaterThanOrEqual(1);

      // Khi người dùng cố tình gõ tay mã MVSHOP10 vào ô input
      const input = screen.getByPlaceholderText(/Nhập mã giảm giá/i);
      const applyBtn = screen.getAllByRole('button', { name: 'Áp dụng' })[0];
      fireEvent.change(input, { target: { value: 'MVSHOP10' } });
      fireEvent.click(applyBtn);

      // Không cho áp dụng và hiển thị thông báo lỗi cụ thể
      expect(handleApply).not.toHaveBeenCalled();
      expect(screen.getAllByText(/Chỉ áp dụng cho sản phẩm của Mai Văn K/i).length).toBeGreaterThanOrEqual(1);
    });

    it('2b. Voucher Shop: áp dụng thành công khi đơn hàng có sản phẩm của đúng shop phát hành', () => {
      const handleApply = vi.fn();
      render(
        <VoucherDropdownSelector
          items={mockOrderItems}
          subtotal={4850000}
          onApplyVoucher={handleApply}
        />
      );

      const input = screen.getByPlaceholderText(/Nhập mã giảm giá/i);
      const applyBtn = screen.getAllByRole('button', { name: 'Áp dụng' })[0];
      fireEvent.change(input, { target: { value: 'VINTAGE100K' } });
      fireEvent.click(applyBtn);

      expect(handleApply).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'VINTAGE100K',
          discount: 100000,
          scope: 'SHOP',
        })
      );
    });

    it('3a. Voucher Danh mục: vô hiệu hóa & báo lỗi khi đơn hàng mua sai danh mục hàng (ví dụ mua Bàn phím cơ nhưng dùng mã AUDIO12)', () => {
      const handleApply = vi.fn();
      render(
        <VoucherDropdownSelector
          items={mockOrderItems}
          subtotal={4850000}
          onApplyVoucher={handleApply}
        />
      );

      fireEvent.click(screen.getByText('Chọn mã giảm giá'));

      // Thẻ voucher AUDIO12 phải hiển thị cảnh báo không khớp danh mục
      expect(screen.getAllByText(/Chỉ áp dụng cho danh mục Thiết bị âm thanh/i).length).toBeGreaterThanOrEqual(1);

      // Khi người dùng cố tình gõ tay mã AUDIO12 vào ô input
      const input = screen.getByPlaceholderText(/Nhập mã giảm giá/i);
      const applyBtn = screen.getAllByRole('button', { name: 'Áp dụng' })[0];
      fireEvent.change(input, { target: { value: 'AUDIO12' } });
      fireEvent.click(applyBtn);

      // Không cho áp dụng và hiển thị lỗi cụ thể
      expect(handleApply).not.toHaveBeenCalled();
      expect(screen.getAllByText(/Chỉ áp dụng cho danh mục Thiết bị âm thanh/i).length).toBeGreaterThanOrEqual(1);
    });

    it('3b. Voucher Danh mục: áp dụng thành công khi đơn hàng chứa sản phẩm đúng danh mục', () => {
      const audioItems = [
        {
          id: 'item-speaker',
          productId: 'prod-speaker-vintage',
          name: 'Loa Marshall Stanmore II',
          sellerId: 'seller-vintage',
          storeName: 'Âm thanh Sài Gòn Vintage',
          categoryId: 'cat-audio',
          categorySlug: 'thiet-bi-am-thanh',
          categoryName: 'Thiết bị âm thanh',
          price: 6500000,
          quantity: 1,
        },
      ];

      const handleApply = vi.fn();
      render(
        <VoucherDropdownSelector
          items={audioItems}
          subtotal={6500000}
          onApplyVoucher={handleApply}
        />
      );

      const input = screen.getByPlaceholderText(/Nhập mã giảm giá/i);
      const applyBtn = screen.getAllByRole('button', { name: 'Áp dụng' })[0];
      fireEvent.change(input, { target: { value: 'AUDIO12' } });
      fireEvent.click(applyBtn);

      // 6.500.000 đ * 12% = 780.000 đ
      expect(handleApply).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'AUDIO12',
          discount: 780000,
          scope: 'CATEGORY',
        })
      );
    });

    it('4. Sắp xếp voucher áp dụng được lên đầu danh sách trước voucher chưa đủ điều kiện', () => {
      // Đặt 2 mã không đủ điều kiện (MVSHOP10, AUDIO12) đứng đầu trong dữ liệu gốc, 2 mã hợp lệ (NEXUS50K, VINTAGE100K) đứng sau
      const unorderedPromotions = [
        SCOPED_PROMOTIONS.find((v) => v.code === 'MVSHOP10'),
        SCOPED_PROMOTIONS.find((v) => v.code === 'AUDIO12'),
        SCOPED_PROMOTIONS.find((v) => v.code === 'NEXUS50K'),
        SCOPED_PROMOTIONS.find((v) => v.code === 'VINTAGE100K'),
      ];
      localStorage.setItem('nexus_admin_promotions_v1', JSON.stringify(unorderedPromotions));

      render(
        <VoucherDropdownSelector
          items={mockOrderItems}
          subtotal={4850000}
          onApplyVoucher={vi.fn()}
        />
      );

      fireEvent.click(screen.getByText('Chọn mã giảm giá'));

      // Lấy thứ tự các nút trong danh sách voucher (Áp dụng vs Chưa đủ điều kiện)
      const listActionButtons = screen
        .getAllByRole('button')
        .filter((btn) => btn.textContent === 'Áp dụng' || btn.textContent === 'Chưa đủ điều kiện');

      // Bỏ nút 'Áp dụng' đầu tiên của thanh input tìm mã -> các nút tiếp theo là từng thẻ voucher
      const cardButtons = listActionButtons.slice(1);
      expect(cardButtons.length).toBe(4);
      // 2 mã áp dụng được (VINTAGE100K giảm 100k, NEXUS50K giảm 50k) phải nằm ở 2 vị trí đầu tiên
      expect(cardButtons[0].textContent).toBe('Áp dụng');
      expect(cardButtons[1].textContent).toBe('Áp dụng');
      // 2 mã không áp dụng được nằm ở cuối
      expect(cardButtons[2].textContent).toBe('Chưa đủ điều kiện');
      expect(cardButtons[3].textContent).toBe('Chưa đủ điều kiện');

      // Kiểm tra VINTAGE100K (100k) nằm trên NEXUS50K (50k), và cả 2 nằm trên MVSHOP10 & AUDIO12
      const htmlText = document.body.textContent;
      expect(htmlText.indexOf('VINTAGE100K')).toBeLessThan(htmlText.indexOf('NEXUS50K'));
      expect(htmlText.indexOf('NEXUS50K')).toBeLessThan(htmlText.indexOf('MVSHOP10'));
      expect(htmlText.indexOf('NEXUS50K')).toBeLessThan(htmlText.indexOf('AUDIO12'));
    });
  });
});
