import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { PaymentCountdownBadge } from './PaymentCountdownBadge';

describe('PaymentCountdownBadge', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders remaining mm:ss countdown and triggers onExpired when reaching zero', () => {
    const now = new Date('2026-11-19T08:00:00Z').getTime();
    vi.setSystemTime(now);
    const onExpired = vi.fn();

    render(
      <PaymentCountdownBadge
        deadlineAt={new Date(now + 125_000).toISOString()}
        onExpired={onExpired}
      />
    );

    expect(screen.getByText(/Sắp hết hạn: 02:05/)).toBeTruthy();
    expect(onExpired).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(125_000);
    });

    expect(screen.getByText(/Đã hết hạn thanh toán/)).toBeTruthy();
    expect(onExpired).toHaveBeenCalledTimes(1);
  });

  it('calls onExpired immediately when deadline is already in the past', () => {
    const now = new Date('2026-11-19T08:00:00Z').getTime();
    vi.setSystemTime(now);
    const onExpired = vi.fn();

    render(
      <PaymentCountdownBadge
        deadlineAt={new Date(now - 5_000).toISOString()}
        onExpired={onExpired}
      />
    );

    expect(screen.getByText(/Đã hết hạn thanh toán/)).toBeTruthy();
    expect(onExpired).toHaveBeenCalledTimes(1);
  });
});
