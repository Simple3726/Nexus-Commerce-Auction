import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { VoucherDropdownSelector } from './VoucherDropdownSelector';
import { PRODUCT_VOUCHERS } from '../../data/vouchers';

describe('VoucherDropdownSelector Component Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('renders input, toggle button, and apply button in collapsed state by default', () => {
    render(<VoucherDropdownSelector subtotal={1000000} />);

    expect(screen.getByPlaceholderText(/Promo code/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply' })).toBeInTheDocument();
    expect(screen.getByText('Chọn mã giảm giá')).toBeInTheDocument();
    expect(screen.queryByText('Mã Giảm Giá')).not.toBeInTheDocument();
  });

  it('toggles voucher dropdown list when clicking toggle button or chevron', () => {
    render(<VoucherDropdownSelector subtotal={1000000} />);

    const toggleBtn = screen.getByText('Chọn mã giảm giá');
    fireEvent.click(toggleBtn);

    // Dropdown list appears with title and vouchers
    expect(screen.getByText('Mã Giảm Giá')).toBeInTheDocument();
    expect(screen.getByText('Đóng danh sách')).toBeInTheDocument();
    expect(screen.getAllByText('OFFICIAL').length).toBeGreaterThanOrEqual(1);

    // Close dropdown
    const closeBtn = screen.getByTitle('Đóng danh sách');
    fireEvent.click(closeBtn);
    expect(screen.queryByText('Mã Giảm Giá')).not.toBeInTheDocument();
  });

  it('opens dropdown when input field receives focus', () => {
    render(<VoucherDropdownSelector subtotal={1000000} />);

    const input = screen.getByPlaceholderText(/Promo code/i);
    fireEvent.focus(input);

    expect(screen.getByText('Mã Giảm Giá')).toBeInTheDocument();
  });

  it('displays vouchers matching ticket design with brand stubs, tags, titles, and conditions', () => {
    render(<VoucherDropdownSelector subtotal={1000000} />);

    fireEvent.click(screen.getByText('Chọn mã giảm giá'));

    // Check presence of vouchers from Image 1
    expect(screen.getByText('Giảm 30K')).toBeInTheDocument();
    expect(screen.getByText('Cho đơn hàng từ 699K')).toBeInTheDocument();
    expect(screen.getByText('Giảm 25K')).toBeInTheDocument();
    expect(screen.getByText('Cho đơn hàng từ 800K')).toBeInTheDocument();
    expect(screen.getByText('Giảm 4% tối đa 25K')).toBeInTheDocument();
    expect(screen.getByText('Giảm 6% tối đa 20K')).toBeInTheDocument();
    expect(screen.getAllByText('HSD: 31/12/26').length).toBeGreaterThanOrEqual(4);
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

    // Click "Áp dụng" on first eligible voucher
    const applyButtons = screen.getAllByRole('button', { name: 'Áp dụng' });
    expect(applyButtons.length).toBeGreaterThan(0);
    fireEvent.click(applyButtons[0]);

    expect(handleApply).toHaveBeenCalledWith(
      expect.objectContaining({
        code: expect.any(String),
        discount: expect.any(Number),
      })
    );
  });

  it('disables vouchers that do not meet the minimum order subtotal requirement', () => {
    const handleApply = vi.fn();
    // Subtotal 100.000 đ is below minOrder for SAIGIO 25K (min 800k)
    render(
      <VoucherDropdownSelector
        subtotal={100000}
        onApplyVoucher={handleApply}
      />
    );

    fireEvent.click(screen.getByText('Chọn mã giảm giá'));

    // Disabled buttons show "Chưa đủ ĐK"
    const ineligibleButtons = screen.getAllByRole('button', { name: 'Chưa đủ ĐK' });
    expect(ineligibleButtons.length).toBeGreaterThan(0);
    expect(ineligibleButtons[0]).toBeDisabled();
  });

  it('allows applying a voucher manually by typing its code and clicking Apply', () => {
    const handleApply = vi.fn();
    render(
      <VoucherDropdownSelector
        subtotal={1000000}
        onApplyVoucher={handleApply}
      />
    );

    const input = screen.getByPlaceholderText(/Promo code/i);
    const applyBtn = screen.getByRole('button', { name: 'Apply' });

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

    const input = screen.getByPlaceholderText(/Promo code/i);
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

    const input = screen.getByPlaceholderText(/Promo code/i);
    const applyBtn = screen.getByRole('button', { name: 'Apply' });

    fireEvent.change(input, { target: { value: 'UNKNOWN_CODE' } });
    fireEvent.click(applyBtn);

    expect(handleApply).not.toHaveBeenCalled();
    expect(screen.getByText(/Invalid promo code/i)).toBeInTheDocument();
  });

  it('opens and closes the Terms & Conditions modal when clicking the info (i) icon', () => {
    render(<VoucherDropdownSelector subtotal={1000000} />);

    fireEvent.click(screen.getByText('Chọn mã giảm giá'));

    const infoButtons = screen.getAllByTitle('Xem điều kiện');
    expect(infoButtons.length).toBeGreaterThan(0);
    fireEvent.click(infoButtons[0]);

    // Terms modal appears
    expect(screen.getByText('Điều kiện áp dụng')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đã hiểu' })).toBeInTheDocument();

    // Close modal
    fireEvent.click(screen.getByRole('button', { name: 'Đã hiểu' }));
    expect(screen.queryByText('Điều kiện áp dụng')).not.toBeInTheDocument();
  });

  it('renders applied voucher pill with Remove button when showAppliedPill is true', () => {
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
    expect(screen.getByText(/Giảm 25.000 đ cho đơn hàng từ 800K/i)).toBeInTheDocument();
    // Ensures visible word 'Remove' is not rendered as text
    expect(screen.queryByText('Remove')).not.toBeInTheDocument();

    const removeBtn = screen.getByRole('button', { name: 'Remove' });
    fireEvent.click(removeBtn);

    expect(handleRemove).toHaveBeenCalledTimes(1);
  });
});

