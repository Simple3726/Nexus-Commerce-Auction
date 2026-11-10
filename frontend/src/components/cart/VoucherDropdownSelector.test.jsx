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
});
