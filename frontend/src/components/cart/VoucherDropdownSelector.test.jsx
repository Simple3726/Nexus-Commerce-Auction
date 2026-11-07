import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { VoucherDropdownSelector } from './VoucherDropdownSelector';

describe('VoucherDropdownSelector Component Tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it('renders input, toggle button, and apply button in collapsed state by default', () => {
    render(<VoucherDropdownSelector subtotal={1000000} />);

    expect(screen.getByPlaceholderText(/Promo code/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply' })).toBeInTheDocument();
    expect(screen.getByText('Select voucher')).toBeInTheDocument();
    expect(screen.queryByText('Discount Vouchers')).not.toBeInTheDocument();
  });

  it('toggles voucher dropdown list when clicking toggle button or chevron', () => {
    render(<VoucherDropdownSelector subtotal={1000000} />);

    const toggleBtn = screen.getByText('Select voucher');
    fireEvent.click(toggleBtn);

    // Dropdown list appears with title and vouchers
    expect(screen.getByText('Discount Vouchers')).toBeInTheDocument();
    expect(screen.getByText('Close list')).toBeInTheDocument();
    expect(screen.getAllByText('OFFICIAL').length).toBeGreaterThanOrEqual(1);

    // Close dropdown
    const closeBtn = screen.getByTitle('Close list');
    fireEvent.click(closeBtn);
    expect(screen.queryByText('Discount Vouchers')).not.toBeInTheDocument();
  });

  it('opens dropdown when input field receives focus', () => {
    render(<VoucherDropdownSelector subtotal={1000000} />);

    const input = screen.getByPlaceholderText(/Promo code/i);
    fireEvent.focus(input);

    expect(screen.getByText('Discount Vouchers')).toBeInTheDocument();
  });

  it('displays vouchers matching ticket design with brand stubs, tags, titles, and conditions', () => {
    render(<VoucherDropdownSelector subtotal={1000000} />);

    fireEvent.click(screen.getByText('Select voucher'));

    // Check presence of vouchers
    expect(screen.getByText('30K OFF')).toBeInTheDocument();
    expect(screen.getByText('NOV2026NEW06')).toBeInTheDocument();
    expect(screen.getByText('For orders from 699K')).toBeInTheDocument();
    expect(screen.getByText('25K OFF')).toBeInTheDocument();
    expect(screen.getByText('SAIGIO25K')).toBeInTheDocument();
    expect(screen.getByText('For orders from 800K')).toBeInTheDocument();
    expect(screen.getByText('4% OFF up to 25K')).toBeInTheDocument();
    expect(screen.getByText('NEXUS4PCT')).toBeInTheDocument();
    expect(screen.getByText('6% OFF up to 20K')).toBeInTheDocument();
    expect(screen.getByText('NEXUS6PCT')).toBeInTheDocument();
    expect(screen.getAllByText('EXP: 31/12/26').length).toBeGreaterThanOrEqual(4);
  });

  it('allows applying an eligible voucher directly from the dropdown list', () => {
    const handleApply = vi.fn();
    render(
      <VoucherDropdownSelector
        subtotal={1000000}
        onApplyVoucher={handleApply}
      />
    );

    fireEvent.click(screen.getByText('Select voucher'));

    // Click "Apply" on first eligible voucher in the dropdown list (second Apply button in DOM)
    const applyButtons = screen.getAllByRole('button', { name: 'Apply' });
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
    // Subtotal 100.000 đ is below minOrder for SAIGIO 25K (min 800k)
    render(
      <VoucherDropdownSelector
        subtotal={100000}
        onApplyVoucher={handleApply}
      />
    );

    fireEvent.click(screen.getByText('Select voucher'));

    // Disabled buttons show "Ineligible"
    const ineligibleButtons = screen.getAllByRole('button', { name: 'Ineligible' });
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

    fireEvent.click(screen.getByText('Select voucher'));

    const infoButtons = screen.getAllByTitle('View conditions');
    expect(infoButtons.length).toBeGreaterThan(0);
    fireEvent.click(infoButtons[0]);

    // Terms modal appears
    expect(screen.getByText('Terms & Conditions')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Got it' })).toBeInTheDocument();

    // Close modal
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByText('Terms & Conditions')).not.toBeInTheDocument();
  });

  it('renders applied voucher pill with Remove button when showAppliedPill is true', () => {
    const handleRemove = vi.fn();
    render(
      <VoucherDropdownSelector
        subtotal={1000000}
        appliedVoucher={{
          code: 'SAIGIO25K',
          discount: 25000,
          description: '25.000 đ discount for orders from 800K',
        }}
        onRemoveVoucher={handleRemove}
        showAppliedPill={true}
      />
    );

    expect(screen.getByText('SAIGIO25K')).toBeInTheDocument();
    expect(screen.getByText(/25.000 đ discount for orders from 800K/i)).toBeInTheDocument();
    // Ensures visible word 'Remove' is not rendered as text
    expect(screen.queryByText('Remove')).not.toBeInTheDocument();

    const removeBtn = screen.getByRole('button', { name: 'Remove' });
    fireEvent.click(removeBtn);

    expect(handleRemove).toHaveBeenCalledTimes(1);
  });
});
