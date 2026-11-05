import { request } from './client';

/**
 * Normalizes payment detail object from backend API or fallback.
 */
export function normalizePaymentDetail(raw) {
  if (!raw || typeof raw !== 'object' || Object.keys(raw).length === 0) return null;
  return {
    paymentId: raw.paymentId || raw.payment_id || raw.id || null,
    orderId: raw.orderId || raw.order_id || null,
    provider: (raw.provider || 'VNPAY').toUpperCase(),
    providerRef: raw.providerRef || raw.provider_ref || null,
    amount: Number(raw.amount) || 0,
    status: (raw.status || 'PENDING').toUpperCase(),
    attemptNo: raw.attemptNo || raw.attempt_no || 1,
    expiresAt: raw.expiresAt || raw.expires_at || null,
    paidAt: raw.paidAt || raw.paid_at || null,
    failureCode: raw.failureCode || raw.failure_code || null,
    createdAt: raw.createdAt || raw.created_at || new Date().toISOString(),
  };
}

/**
 * 1. Khởi tạo phiên thanh toán mới (POST /api/v1/payments)
 * Lấy paymentUrl từ VNPAY Sandbox cho đơn hàng.
 *
 * @param {Object} params
 * @param {string} params.orderId - UUID đơn hàng cần thanh toán
 * @param {string} [params.provider='VNPAY'] - Cổng thanh toán (mặc định VNPAY)
 * @returns {Promise<{ paymentId: string, orderId: string, provider: string, paymentUrl: string, expiresAt: string }>}
 */
export async function initiatePayment({ orderId, provider = 'VNPAY', amount }) {
  if (!orderId) {
    throw new Error('orderId is required to initiate payment');
  }

  const payload = {
    orderId,
    provider: provider.toUpperCase(),
    ...(amount !== undefined && amount !== null ? { amount: Number(amount) } : {}),
  };

  const res = await request('/payments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  const data = res?.data || res;
  return {
    paymentId: data.paymentId || data.id,
    orderId: data.orderId,
    provider: data.provider || provider,
    providerRef: data.providerRef || data.provider_ref,
    paymentUrl: data.paymentUrl || data.payment_url,
    expiresAt: data.expiresAt || data.expires_at,
    attemptNo: data.attemptNo || 1,
  };
}

/**
 * 2. Lấy phiên thanh toán mới nhất của một đơn hàng (GET /api/v1/payments/order/{orderId}/latest)
 *
 * @param {string} orderId - UUID đơn hàng
 * @returns {Promise<Object>} Chi tiết phiên thanh toán chuẩn hóa
 */
export async function getLatestPaymentByOrderId(orderId) {
  if (!orderId) {
    throw new Error('orderId is required');
  }

  const cleanId = String(orderId).replace(/^#/, '');
  const res = await request(`/payments/order/${cleanId}/latest`, {
    method: 'GET',
  });

  const data = res?.data || res;
  return normalizePaymentDetail(data);
}

/**
 * 3. Tra cứu chi tiết một phiên thanh toán theo ID (GET /api/v1/payments/{paymentId})
 *
 * @param {string} paymentId - UUID phiên thanh toán
 * @returns {Promise<Object>} Chi tiết phiên thanh toán chuẩn hóa
 */
export async function getPaymentById(paymentId) {
  if (!paymentId) {
    throw new Error('paymentId is required');
  }

  const cleanId = String(paymentId).replace(/^#/, '');
  const res = await request(`/payments/${cleanId}`, {
    method: 'GET',
  });

  const data = res?.data || res;
  return normalizePaymentDetail(data);
}

/**
 * Kiểm tra xem phiên thanh toán đã thành công hay chưa.
 *
 * @param {Object} payment
 * @returns {boolean}
 */
export function isPaymentSuccess(payment) {
  if (!payment) return false;
  const status = (payment.status || '').toUpperCase();
  return status === 'SUCCEEDED' || status === 'SUCCESS' || status === 'COMPLETED' || status === 'PAID';
}
