import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { CheckoutStepOtpPayment } from './CheckoutStepOtpPayment';

describe('CheckoutStepOtpPayment Component', () => {
  const defaultPricing = {
    totalAmount: 17489,
    subtotal: 15000,
    shippingFee: 2489,
    discount: 0,
  };

  const defaultProps = {
    pricing: defaultPricing,
    onBackToCheckout: vi.fn(),
    onPaymentVerified: vi.fn(),
    isVerified: false,
    orderRef: 'NEXUS ORD8829',
    consigneePhone: '+84 912 345 678',
    consigneeEmail: 'test@nexus.vn',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders order information, payment due, and 6 OTP inputs', () => {
    render(<CheckoutStepOtpPayment {...defaultProps} />);

    expect(screen.getByText('Waiting for OTP payment verification...')).toBeInTheDocument();
    expect(screen.getByText('NEXUS ORD8829')).toBeInTheDocument();
    expect(screen.getByText(/NEXUS Escrow Custody/i)).toBeInTheDocument();
    expect(screen.getByText('Online OTP Payment')).toBeInTheDocument();
    expect(screen.getByText('Nhập mã xác thực OTP (6 chữ số)')).toBeInTheDocument();

    const inputs = screen.getAllByRole('textbox');
    expect(inputs).toHaveLength(6);
  });

  it('allows entering single digits and ignores non-numeric input', () => {
    render(<CheckoutStepOtpPayment {...defaultProps} />);

    const inputs = screen.getAllByRole('textbox');
    
    // Non-numeric ignored
    fireEvent.change(inputs[0], { target: { value: 'a' } });
    expect(inputs[0].value).toBe('');

    // Digit allowed
    fireEvent.change(inputs[0], { target: { value: '5' } });
    expect(inputs[0].value).toBe('5');
  });

  it('pastes a full 6-digit code across all inputs', () => {
    render(<CheckoutStepOtpPayment {...defaultProps} />);

    const inputs = screen.getAllByRole('textbox');
    fireEvent.paste(inputs[0], {
      clipboardData: {
        getData: () => '987654',
      },
    });

    expect(inputs[0].value).toBe('9');
    expect(inputs[1].value).toBe('8');
    expect(inputs[2].value).toBe('7');
    expect(inputs[3].value).toBe('6');
    expect(inputs[4].value).toBe('5');
    expect(inputs[5].value).toBe('4');
  });

  it('validates empty or incomplete OTP when submitted directly', () => {
    render(<CheckoutStepOtpPayment {...defaultProps} />);

    const submitBtn = screen.getByRole('button', { name: /I Have Completed Payment/i });
    fireEvent.click(submitBtn);

    expect(screen.getByText('Vui lòng nhập đầy đủ 6 chữ số mã OTP.')).toBeInTheDocument();
    expect(defaultProps.onPaymentVerified).not.toHaveBeenCalled();

    const inputs = screen.getAllByRole('textbox');
    fireEvent.change(inputs[0], { target: { value: '1' } });
    fireEvent.change(inputs[1], { target: { value: '2' } });

    fireEvent.click(submitBtn);
    expect(screen.getByText('Vui lòng nhập đầy đủ 6 chữ số mã OTP.')).toBeInTheDocument();
    expect(defaultProps.onPaymentVerified).not.toHaveBeenCalled();
  });

  it('automatically triggers verification when 6 digits are entered without clicking submit', () => {
    vi.useFakeTimers();
    render(<CheckoutStepOtpPayment {...defaultProps} />);

    const inputs = screen.getAllByRole('textbox');
    ['1', '2', '3', '4', '5', '6'].forEach((d, idx) => {
      fireEvent.change(inputs[idx], { target: { value: d } });
    });

    // Advance 150ms timeout
    act(() => {
      vi.advanceTimersByTime(200);
    });

    expect(defaultProps.onPaymentVerified).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('triggers onPaymentVerified when 6 digits are submitted via button', () => {
    render(<CheckoutStepOtpPayment {...defaultProps} />);

    const inputs = screen.getAllByRole('textbox');
    ['6', '5', '4', '3', '2', '1'].forEach((d, idx) => {
      fireEvent.change(inputs[idx], { target: { value: d } });
    });

    const submitBtn = screen.getByRole('button', { name: /I Have Completed Payment/i });
    fireEvent.click(submitBtn);

    expect(defaultProps.onPaymentVerified).toHaveBeenCalledTimes(1);
  });

  it('calls onBackToCheckout when clicking Change Payment Method button', () => {
    render(<CheckoutStepOtpPayment {...defaultProps} />);

    const backBtn = screen.getByRole('button', { name: /Change Payment Method/i });
    fireEvent.click(backBtn);

    expect(defaultProps.onBackToCheckout).toHaveBeenCalledTimes(1);
  });

  it('renders verified overlay when isVerified is true', () => {
    render(<CheckoutStepOtpPayment {...defaultProps} isVerified={true} />);

    expect(screen.getByText('OTP Payment Verified!')).toBeInTheDocument();
    expect(screen.getByText('Settling transaction in escrow...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Verifying Payment/i })).toBeDisabled();
  });
});
