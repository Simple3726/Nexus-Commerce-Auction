import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { CheckoutPage } from './CheckoutPage';
import * as commerceApi from '../../api/commerce';
import * as userApi from '../../api/user';

describe('CheckoutPage Integration Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders Step 1 with TopNav, shipping info, delivery options, payment methods, and order summary', () => {
    render(<CheckoutPage />);

    // TopNav
    expect(screen.getByText('1. Checkout Details')).toBeInTheDocument();
    expect(screen.getByText('2. OTP Payment')).toBeInTheDocument();
    expect(screen.getByText('3. Order Confirmed')).toBeInTheDocument();
    expect(screen.getByText('Back to Cart')).toBeInTheDocument();
    expect(screen.getByText('100% Secure Checkout')).toBeInTheDocument();

    // Shipping & Delivery
    expect(screen.getByText('Shipping Information')).toBeInTheDocument();
    expect(screen.getByText('Primary Residence')).toBeInTheDocument();
    expect(screen.getByText('Standard Insured Delivery')).toBeInTheDocument();

    // Payment Methods
    expect(screen.getByText('Online Payment (OTP Verification)')).toBeInTheDocument();
    expect(screen.queryByText('Credit / Debit Card')).not.toBeInTheDocument();
    expect(screen.getByText('Cash on Delivery (COD)')).toBeInTheDocument();

    // Order Summary
    expect(screen.getByText('Order Summary')).toBeInTheDocument();
    expect(screen.getByText('Leica M11 Rangefinder Camera')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Payment/i })).toBeInTheDocument();
  });

  it('switches payment method to Cash on Delivery (COD) and updates action button', () => {
    render(<CheckoutPage />);

    const codOption = screen.getByText('Cash on Delivery (COD)');
    fireEvent.click(codOption);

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

  it('navigates from Step 1 to Step 2 (OTP Payment) when OTP_PAY is selected', () => {
    render(<CheckoutPage />);

    const submitBtn = screen.getByRole('button', { name: /Payment/i });
    fireEvent.click(submitBtn);

    // Step 2 elements
    expect(screen.getByText(/Waiting for OTP payment verification/i)).toBeInTheDocument();
    expect(screen.getByText(/Expires in 05:00|Expires in 04:59/i)).toBeInTheDocument();
    expect(screen.getByText('Nhập mã xác thực OTP (6 chữ số)')).toBeInTheDocument();
    expect(screen.getByText(/Thông tin giao dịch \/ Order Info/i)).toBeInTheDocument();
    expect(screen.getByText('Online OTP Payment')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /I Have Completed Payment/i })).toBeInTheDocument();
  });

  it('allows returning from Step 2 back to Step 1 via Change Payment Method', () => {
    render(<CheckoutPage />);

    fireEvent.click(screen.getByRole('button', { name: /Payment/i }));
    expect(screen.getByText(/Waiting for OTP payment verification/i)).toBeInTheDocument();

    const backBtn = screen.getByRole('button', { name: /Change Payment Method/i });
    fireEvent.click(backBtn);

    expect(screen.getByText('Shipping Information')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Payment/i })).toBeInTheDocument();
  });

  it('completes OTP payment flow with 1.5s verified overlay then transitions to Step 3 Order Success', async () => {
    vi.useFakeTimers();
    render(<CheckoutPage />);

    // Step 1 -> Step 2
    fireEvent.click(screen.getByRole('button', { name: /Payment/i }));

    // Enter all 6 digits OTP
    const inputs = screen.getAllByRole('textbox');
    ['1', '2', '3', '4', '5', '6'].forEach((d, idx) => {
      fireEvent.change(inputs[idx], { target: { value: d } });
    });

    // Click payment button to verify
    const paidBtn = screen.getByRole('button', { name: /I Have Completed Payment/i });
    fireEvent.click(paidBtn);

    // Micro-State 2B: OTP_VERIFIED overlay is displayed
    expect(screen.getByText('OTP Payment Verified!')).toBeInTheDocument();
    expect(screen.getByText('Settling transaction in escrow...')).toBeInTheDocument();

    // Fast-forward 1.5s
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    // Step 3: Success Screen
    expect(screen.getByText('Payment Successful! Your Order is Confirmed')).toBeInTheDocument();
    expect(screen.getByText(/Paid via OTP Authentication/i)).toBeInTheDocument();
    expect(screen.getByText('Digital E-Receipt & Delivery QR')).toBeInTheDocument();
    expect(screen.getByText('VERIFIED PAID')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download E-Receipt/i })).toBeInTheDocument();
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

  it('allows entering all 6 digits across OTP input boxes', async () => {
    render(<CheckoutPage />);
    fireEvent.click(screen.getByRole('button', { name: /Payment/i }));

    const digitInputs = screen.getAllByRole('textbox');
    expect(digitInputs).toHaveLength(6);
    ['6', '5', '4', '3', '2', '1'].forEach((d, idx) => {
      fireEvent.change(digitInputs[idx], { target: { value: d } });
    });

    expect(digitInputs[0].value).toBe('6');
    expect(digitInputs[1].value).toBe('5');
    expect(digitInputs[2].value).toBe('4');
    expect(digitInputs[3].value).toBe('3');
    expect(digitInputs[4].value).toBe('2');
    expect(digitInputs[5].value).toBe('1');
  });

  it('renders 5-minute countdown badge on Step 2 next to payment action', () => {
    render(<CheckoutPage />);
    fireEvent.click(screen.getByRole('button', { name: /Payment/i }));

    expect(screen.getByText(/Expires in 05:00|Expires in 04:59/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /I Have Completed Payment/i })).toBeInTheDocument();
  });

  it('integrates with commerce-service checkout initialize and displays pending fulfillment notice when shipping quote API is unavailable', async () => {
    sessionStorage.setItem('nexus_access_token', 'mock-jwt-token');
    vi.spyOn(userApi, 'getAddresses').mockResolvedValue([]);
    vi.spyOn(commerceApi, 'syncLocalCartToBackend').mockResolvedValue({ items: [], subtotal: 0, currency: 'VND' });
    vi.spyOn(commerceApi, 'initializeCheckout').mockResolvedValue({
      checkoutId: '8ae5566d-d23e-4c5c-b9ff-641e846f425e',
      status: 'OPEN',
      subtotal: 500000,
      totalAmount: 500000,
      items: [],
    });
    vi.spyOn(commerceApi, 'getShippingOptions').mockRejectedValue({
      code: 'FULFILLMENT_SERVICE_UNAVAILABLE',
      message: 'No shipping options available from fulfillment service',
    });

    render(<CheckoutPage />);

    await waitFor(() => {
      expect(screen.getByText(/Session #8ae5566d/i)).toBeInTheDocument();
      expect(
        screen.getByText(/Đang chờ API tính phí vận chuyển từ Fulfillment Service/i)
      ).toBeInTheDocument();
    });
  });
});
