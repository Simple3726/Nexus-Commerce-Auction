import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { CheckoutPage } from './CheckoutPage';

describe('CheckoutPage Integration Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders Step 1 with TopNav, shipping info, delivery options, payment methods, and order summary', () => {
    render(<CheckoutPage />);

    // TopNav
    expect(screen.getByText('1. Checkout Details')).toBeInTheDocument();
    expect(screen.getByText('2. QR Payment')).toBeInTheDocument();
    expect(screen.getByText('3. Order Confirmed')).toBeInTheDocument();
    expect(screen.getByText('Back to Cart')).toBeInTheDocument();
    expect(screen.getByText('100% Secure Checkout')).toBeInTheDocument();

    // Shipping & Delivery
    expect(screen.getByText('Shipping Information')).toBeInTheDocument();
    expect(screen.getByText('Primary Residence')).toBeInTheDocument();
    expect(screen.getByText('Standard Insured Delivery')).toBeInTheDocument();

    // Payment Methods
    expect(screen.getByText('VietQR / E-Wallet Instant QR Scan')).toBeInTheDocument();
    expect(screen.getByText('Credit / Debit Card')).toBeInTheDocument();
    expect(screen.getByText('Cash on Delivery (COD)')).toBeInTheDocument();

    // Order Summary
    expect(screen.getByText('Order Summary')).toBeInTheDocument();
    expect(screen.getByText('Leica M11 Rangefinder Camera')).toBeInTheDocument();
    expect(screen.getByText(/Proceed to QR Payment/i)).toBeInTheDocument();
  });

  it('switches payment method to Credit Card and reveals inline card fields', () => {
    render(<CheckoutPage />);

    const cardOption = screen.getByText('Credit / Debit Card');
    fireEvent.click(cardOption);

    expect(screen.getByText('Card Number')).toBeInTheDocument();
    expect(screen.getByText('Expiry Date')).toBeInTheDocument();
    expect(screen.getByText('Security CVC / CVV')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Place Order/i })).toBeInTheDocument();
  });

  it('applies and removes promo vouchers cleanly', () => {
    render(<CheckoutPage />);

    const voucherInput = screen.getByPlaceholderText(/Promo code/i);
    const applyBtn = screen.getByRole('button', { name: 'Apply' });

    // Invalid code
    fireEvent.change(voucherInput, { target: { value: 'INVALID123' } });
    fireEvent.click(applyBtn);
    expect(screen.getByText(/Invalid promo code/i)).toBeInTheDocument();

    // Valid code: NEXUS10
    fireEvent.change(voucherInput, { target: { value: 'NEXUS10' } });
    fireEvent.click(applyBtn);

    expect(screen.getByText('NEXUS10')).toBeInTheDocument();
    expect(screen.getByText(/10% Platinum Member Discount/i)).toBeInTheDocument();
    expect(screen.getByText('Voucher Discount')).toBeInTheDocument();

    // Remove voucher
    const removeBtn = screen.getByRole('button', { name: 'Remove' });
    fireEvent.click(removeBtn);
    expect(screen.queryByText('Voucher Discount')).not.toBeInTheDocument();
  });

  it('navigates from Step 1 to Step 2 (QR Payment) when QR_PAY is selected', () => {
    render(<CheckoutPage />);

    const submitBtn = screen.getByRole('button', { name: /Proceed to QR Payment/i });
    fireEvent.click(submitBtn);

    // Step 2 elements
    expect(screen.getByText(/Waiting for QR payment confirmation/i)).toBeInTheDocument();
    expect(screen.getByText(/Expires in 05:00|Expires in 04:59/i)).toBeInTheDocument();
    expect(screen.getByText('Techcombank (Saigon Corporate Banking Center)')).toBeInTheDocument();
    expect(screen.getByText('19038472910028')).toBeInTheDocument();
    expect(screen.getByText('NEXUS COMMERCE JSC')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download QR Code/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /I Have Completed Payment/i })).toBeInTheDocument();
  });

  it('allows returning from Step 2 back to Step 1 via Change Payment Method', () => {
    render(<CheckoutPage />);

    fireEvent.click(screen.getByRole('button', { name: /Proceed to QR Payment/i }));
    expect(screen.getByText(/Waiting for QR payment confirmation/i)).toBeInTheDocument();

    const backBtn = screen.getByRole('button', { name: /Change Payment Method/i });
    fireEvent.click(backBtn);

    expect(screen.getByText('Shipping Information')).toBeInTheDocument();
    expect(screen.getByText(/Proceed to QR Payment/i)).toBeInTheDocument();
  });

  it('completes QR payment flow with 1.5s verified overlay then transitions to Step 3 Order Success', async () => {
    vi.useFakeTimers();
    render(<CheckoutPage />);

    // Step 1 -> Step 2
    fireEvent.click(screen.getByRole('button', { name: /Proceed to QR Payment/i }));

    // Click "I Have Completed Payment"
    const paidBtn = screen.getByRole('button', { name: /I Have Completed Payment/i });
    fireEvent.click(paidBtn);

    // Micro-State 2B: QR_VERIFIED overlay is displayed
    expect(screen.getByText('QR Payment Verified!')).toBeInTheDocument();
    expect(screen.getByText('Settling transaction in escrow...')).toBeInTheDocument();

    // Fast-forward 1.5s
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    // Step 3: Success Screen
    expect(screen.getByText('Payment Successful! Your Order is Confirmed')).toBeInTheDocument();
    expect(screen.getByText(/Paid via QR Code/i)).toBeInTheDocument();
    expect(screen.getByText('Digital E-Receipt & Delivery QR')).toBeInTheDocument();
    expect(screen.getByText('VERIFIED PAID')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download QR E-Receipt/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue Shopping/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Track My Order/i })).toBeInTheDocument();

    vi.useRealTimers();
  });

  it('places order directly with COD and transitions to Step 3 with COD badge', () => {
    render(<CheckoutPage />);

    const codOption = screen.getByText('Cash on Delivery (COD)');
    fireEvent.click(codOption);

    const placeOrderBtn = screen.getByRole('button', { name: /Place Order/i });
    fireEvent.click(placeOrderBtn);

    expect(screen.getByText('Payment Successful! Your Order is Confirmed')).toBeInTheDocument();
    expect(screen.getByText(/Payment Method: Cash on Delivery/i)).toBeInTheDocument();
    expect(screen.getByText('VERIFIED PAID')).toBeInTheDocument();
  });

  it('copies bank account number and memo to clipboard with Copied! visual feedback', async () => {
    // Mock navigator.clipboard
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockImplementation(() => Promise.resolve()),
      },
    });

    render(<CheckoutPage />);
    fireEvent.click(screen.getByRole('button', { name: /Proceed to QR Payment/i }));

    const copyButtons = screen.getAllByRole('button', { name: /Copy/i });
    expect(copyButtons.length).toBeGreaterThanOrEqual(2);

    // Copy account number
    fireEvent.click(copyButtons[0]);
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('19038472910028');
    expect(screen.getByText('Copied!')).toBeInTheDocument();
  });

  it('resets QR code and timer when clicking Reset QR button', () => {
    render(<CheckoutPage />);
    fireEvent.click(screen.getByRole('button', { name: /Proceed to QR Payment/i }));

    const resetBtn = screen.getByRole('button', { name: /Reset QR/i });
    expect(resetBtn).toBeInTheDocument();
    fireEvent.click(resetBtn);

    expect(screen.getByText(/Mã QR đã được làm mới thành công/i)).toBeInTheDocument();
    expect(screen.getByText(/Expires in 05:00|Expires in 04:59/i)).toBeInTheDocument();
  });
});

