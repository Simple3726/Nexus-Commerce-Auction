import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as client from './client';
import {
  initiatePayment,
  getLatestPaymentByOrderId,
  getPaymentById,
  normalizePaymentDetail,
  isPaymentSuccess,
} from './payments';

vi.mock('./client', () => ({
  request: vi.fn(),
}));

describe('Payments API Module', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('normalizePaymentDetail', () => {
    it('returns null if input is empty or null', () => {
      expect(normalizePaymentDetail(null)).toBeNull();
      expect(normalizePaymentDetail(undefined)).toBeNull();
    });

    it('normalizes raw payment object with camelCase and snake_case fallbacks', () => {
      const raw = {
        payment_id: 'pm-123',
        order_id: 'ord-456',
        provider: 'vnpay',
        amount: '1500000',
        status: 'pending',
        attempt_no: 2,
        failure_code: '07',
      };

      const result = normalizePaymentDetail(raw);
      expect(result.paymentId).toBe('pm-123');
      expect(result.orderId).toBe('ord-456');
      expect(result.provider).toBe('VNPAY');
      expect(result.amount).toBe(1500000);
      expect(result.status).toBe('PENDING');
      expect(result.attemptNo).toBe(2);
      expect(result.failureCode).toBe('07');
    });
  });

  describe('initiatePayment', () => {
    it('throws error when orderId is missing', async () => {
      await expect(initiatePayment({})).rejects.toThrow('orderId is required');
    });

    it('calls POST /payments with orderId and provider', async () => {
      const mockResponse = {
        data: {
          paymentId: 'pay-uuid-001',
          orderId: 'ord-uuid-001',
          provider: 'VNPAY',
          paymentUrl: 'https://sandbox.vnpayment.vn/test',
          expiresAt: '2026-11-05T12:00:00Z',
          attemptNo: 1,
        },
      };

      vi.mocked(client.request).mockResolvedValueOnce(mockResponse);

      const res = await initiatePayment({ orderId: 'ord-uuid-001' });

      expect(client.request).toHaveBeenCalledWith('/payments', {
        method: 'POST',
        body: JSON.stringify({
          orderId: 'ord-uuid-001',
          provider: 'VNPAY',
        }),
      });

      expect(res.paymentId).toBe('pay-uuid-001');
      expect(res.paymentUrl).toBe('https://sandbox.vnpayment.vn/test');
    });
  });

  describe('getLatestPaymentByOrderId', () => {
    it('throws error when orderId is missing', async () => {
      await expect(getLatestPaymentByOrderId('')).rejects.toThrow('orderId is required');
    });

    it('calls GET /payments/order/{orderId}/latest and cleans leading hash', async () => {
      const mockData = {
        id: 'pay-999',
        orderId: 'ord-999',
        amount: 500000,
        status: 'SUCCESS',
      };

      vi.mocked(client.request).mockResolvedValueOnce({ data: mockData });

      const result = await getLatestPaymentByOrderId('#ord-999');

      expect(client.request).toHaveBeenCalledWith('/payments/order/ord-999/latest', {
        method: 'GET',
      });
      expect(result.status).toBe('SUCCESS');
      expect(result.amount).toBe(500000);
    });
  });

  describe('getPaymentById', () => {
    it('throws error when paymentId is missing', async () => {
      await expect(getPaymentById('')).rejects.toThrow('paymentId is required');
    });

    it('calls GET /payments/{paymentId}', async () => {
      const mockData = {
        paymentId: 'pay-123',
        status: 'FAILED',
        failureCode: '99',
      };

      vi.mocked(client.request).mockResolvedValueOnce(mockData);

      const result = await getPaymentById('pay-123');

      expect(client.request).toHaveBeenCalledWith('/payments/pay-123', {
        method: 'GET',
      });
      expect(result.status).toBe('FAILED');
      expect(result.failureCode).toBe('99');
    });
  });

  describe('isPaymentSuccess', () => {
    it('correctly identifies success statuses', () => {
      expect(isPaymentSuccess(null)).toBe(false);
      expect(isPaymentSuccess({ status: 'PENDING' })).toBe(false);
      expect(isPaymentSuccess({ status: 'FAILED' })).toBe(false);
      expect(isPaymentSuccess({ status: 'SUCCESS' })).toBe(true);
      expect(isPaymentSuccess({ status: 'COMPLETED' })).toBe(true);
      expect(isPaymentSuccess({ status: 'PAID' })).toBe(true);
    });
  });
});

