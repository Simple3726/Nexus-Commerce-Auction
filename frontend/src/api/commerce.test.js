import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as client from './client';
import {
  isValidUuid,
  buildShippingAddressDto,
  mapPaymentMethodToBackend,
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItemApi,
  initializeCheckout,
  getShippingOptions,
  confirmShipping,
  placeOrder,
  initiatePayment,
  getPaymentById,
  getLatestPaymentByOrderId,
} from './commerce';

describe('Commerce API Client (frontend/src/api/commerce.js)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('isValidUuid & buildShippingAddressDto', () => {
    it('validates UUID v4 format accurately', () => {
      expect(isValidUuid('394af7d7-7564-4b92-a55a-dde406780164')).toBe(true);
      expect(isValidUuid('nx-prod-101')).toBe(false);
    });

    it('builds ShippingAddressDto matching commerce-service validation constraints', () => {
      const dto = buildShippingAddressDto({
        fullName: 'Alexander Vance',
        phone: '+84 912 345 678',
        street: 'Villa 18, Nguyen Van Linh',
        ward: 'Tan Phong Ward',
        city: 'District 7, Ho Chi Minh City',
      });

      expect(dto).toEqual({
        fullName: 'Alexander Vance',
        phone: '+84 912 345 678',
        street: 'Villa 18, Nguyen Van Linh',
        ward: 'Tan Phong Ward',
        district: 'District 7',
        city: 'Ho Chi Minh City',
        country: 'Vietnam',
      });
    });

    it('does not invent a ward when the saved address is incomplete', () => {
      const dto = buildShippingAddressDto({
        fullName: 'Nguyen Van A',
        phone: '0912345678',
        street: 'Hem 25 Duong So 245',
        city: 'Dong Nai',
      });

      expect(dto.ward).toBe('');
      expect(dto.district).toBe('');
    });

    it('maps payment methods accurately including WALLET', () => {
      expect(mapPaymentMethodToBackend('WALLET')).toBe('WALLET');
      expect(mapPaymentMethodToBackend('NEXUS_WALLET')).toBe('WALLET');
      expect(mapPaymentMethodToBackend('ESCROW_WALLET')).toBe('WALLET');
      expect(mapPaymentMethodToBackend('OTP_PAY')).toBe('VNPAY');
      expect(mapPaymentMethodToBackend('VNPAY')).toBe('VNPAY');
      expect(mapPaymentMethodToBackend('QR_PAY')).toBe('QR_PAY');
      expect(mapPaymentMethodToBackend('COD')).toBe('COD');
      expect(mapPaymentMethodToBackend(null)).toBe('COD');
    });
  });

  describe('Cart APIs (/api/v1/cart)', () => {
    it('calls GET /cart and normalizes CartResponse', async () => {
      vi.spyOn(client, 'request').mockResolvedValue({
        data: {
          items: [
            {
              cart_item_id: '394af7d7-7564-4b92-a55a-dde406780164',
              product_id: 'bd2aea79-47e6-43ba-9402-7b42d46bb487',
              qty: 2,
              price: 25000000,
              currency: 'VND',
            },
          ],
          subtotal: 50000000,
          currency: 'VND',
        },
      });

      const cart = await getCart();
      expect(client.request).toHaveBeenCalledWith('/cart', {
        method: 'GET',
        skipAuthRedirect: true,
      });
      expect(cart.subtotal).toBe(50000000);
      expect(cart.items).toHaveLength(1);
      expect(cart.items[0]).toEqual({
        cartItemId: '394af7d7-7564-4b92-a55a-dde406780164',
        productId: 'bd2aea79-47e6-43ba-9402-7b42d46bb487',
        quantity: 2,
        price: 25000000,
        currency: 'VND',
      });
    });

    it('calls POST /cart/items, PATCH /cart/items/:id, and DELETE /cart/items/:id', async () => {
      const reqSpy = vi
        .spyOn(client, 'request')
        .mockResolvedValueOnce({ data: { cart_count: 3 } })
        .mockResolvedValueOnce({ data: { subtotal: 75000000 } })
        .mockResolvedValueOnce({ data: null });

      const added = await addCartItem({
        productId: 'bd2aea79-47e6-43ba-9402-7b42d46bb487',
        sku: 'SKU-001',
        quantity: 2,
      });
      expect(added.cartCount).toBe(3);

      const updated = await updateCartItem('394af7d7-7564-4b92-a55a-dde406780164', 3);
      expect(updated.subtotal).toBe(75000000);

      const removed = await removeCartItemApi('394af7d7-7564-4b92-a55a-dde406780164');
      expect(removed).toBe(true);
      expect(reqSpy).toHaveBeenCalledTimes(3);
    });
  });

  describe('Checkout & Order APIs (/api/v1/checkout & /api/v1/orders)', () => {
    it('initializes checkout, fetches shipping options, confirms shipping, and places order', async () => {
      const checkoutId = '8ae5566d-d23e-4c5c-b9ff-641e846f425e';
      const reqSpy = vi
        .spyOn(client, 'request')
        .mockResolvedValueOnce({
          data: {
            checkoutId,
            status: 'OPEN',
            subtotal: 1000000,
            totalAmount: 1000000,
            items: [
              {
                checkoutItemId: '11111111-1111-1111-1111-111111111111',
                productId: '22222222-2222-2222-2222-222222222222',
                productName: 'Leica M11',
                skuCode: 'LCA-M11',
                quantity: 1,
                unitPrice: 1000000,
                subtotal: 1000000,
              },
            ],
          },
        })
        .mockResolvedValueOnce({
          data: [
            {
              quoteId: 'qt-ghn-01',
              carrierCode: 'GHN',
              carrierName: 'Giao Hàng Nhanh',
              serviceTypeCode: 'STANDARD',
              serviceTypeName: 'Tiêu chuẩn',
              customerShippingFee: 25000,
              estimatedDeliveryDays: 3,
              isDefault: true,
            },
          ],
        })
        .mockResolvedValueOnce({
          data: {
            checkoutId,
            status: 'CONFIRMED',
            subtotal: 1000000,
            shippingFee: 25000,
            discountAmount: 100000,
            totalAmount: 925000,
            carrierCode: 'GHN',
            carrierServiceCode: 'STANDARD',
          },
        })
        .mockResolvedValueOnce({
          data: {
            orderId: '99999999-9999-9999-9999-999999999999',
            orderNumber: 'ORD-2026-9999',
            checkoutId,
            status: 'PENDING_PAYMENT',
            subtotal: 1000000,
            shippingFee: 25000,
            discountAmount: 100000,
            totalAmount: 925000,
            paymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=123',
          },
        });

      const session = await initializeCheckout({ idempotencyKey: 'chk-test-1' });
      expect(session.checkoutId).toBe(checkoutId);
      expect(session.status).toBe('OPEN');

      const address = {
        fullName: 'Alexander Vance',
        phone: '0912345678',
        street: '123 Nguyen Trai',
        ward: 'Ward 2',
        district: 'District 5',
        city: 'Ho Chi Minh City',
      };

      const options = await getShippingOptions(checkoutId, address);
      expect(options).toHaveLength(1);
      expect(options[0].quoteId).toBe('qt-ghn-01');
      expect(options[0].price).toBe(25000);

      const confirmed = await confirmShipping(checkoutId, {
        quoteId: 'qt-ghn-01',
        carrierCode: 'GHN',
        serviceTypeCode: 'STANDARD',
        shippingAddress: address,
        couponCode: 'NEXUS10',
      });
      expect(confirmed.status).toBe('CONFIRMED');
      expect(confirmed.shippingFee).toBe(25000);
      expect(confirmed.totalAmount).toBe(925000);

      const order = await placeOrder({
        checkoutId,
        idempotencyKey: 'ord-test-1',
        shippingAddress: address,
        paymentMethod: 'OTP_PAY',
        note: 'Fragile item',
      });
      expect(order.orderNumber).toBe('ORD-2026-9999');
      expect(order.paymentUrl).toContain('sandbox.vnpayment.vn');
      expect(reqSpy).toHaveBeenCalledTimes(4);
    });

    it('forwards shippingAddressId ONLY when valid UUID and omits raw shippingAddress on placeOrder when null', async () => {
      const validAddrId = '11111111-1111-4111-8111-111111111111';
      const checkoutId = '22222222-2222-4222-8222-222222222222';
      const reqSpy = vi
        .spyOn(client, 'request')
        .mockResolvedValueOnce({ data: [] })
        .mockResolvedValueOnce({ data: [] })
        .mockResolvedValueOnce({ data: { checkoutId, status: 'CONFIRMED', shippingFee: 22000, totalAmount: 122000 } })
        .mockResolvedValueOnce({ data: { orderId: 'ord-1', checkoutId, status: 'PENDING_PAYMENT' } });

      await getShippingOptions(checkoutId, {
        id: validAddrId,
        fullName: 'Buyer',
        phone: '0901234567',
        street: '12 Nguyen Hue',
        ward: 'Phường Sài Gòn',
        city: 'Hồ Chí Minh',
      });
      const quoteBody = JSON.parse(reqSpy.mock.calls[0][1].body);
      expect(quoteBody.shippingAddressId).toBe(validAddrId);

      await getShippingOptions(checkoutId, {
        id: 'profile-default-1',
        fullName: 'Buyer',
        phone: '0901234567',
        street: '12 Nguyen Hue',
        ward: 'Phường Sài Gòn',
        city: 'Hồ Chí Minh',
      });
      const unsavedQuoteBody = JSON.parse(reqSpy.mock.calls[1][1].body);
      expect(unsavedQuoteBody.shippingAddressId).toBeUndefined();

      await confirmShipping(checkoutId, {
        quoteId: 'Q-1',
        carrierCode: 'GHN',
        serviceTypeCode: '2',
        shippingAddress: {
          fullName: 'Buyer',
          phone: '0901234567',
          street: '12 Nguyen Hue',
          ward: 'Phường Sài Gòn',
          city: 'Hồ Chí Minh',
        },
        shippingAddressId: validAddrId,
      });
      const confirmBody = JSON.parse(reqSpy.mock.calls[2][1].body);
      expect(confirmBody.shippingAddressId).toBe(validAddrId);

      await placeOrder({
        checkoutId,
        paymentMethod: 'COD',
        note: 'Checkout authoritative address',
      });
      const orderBody = JSON.parse(reqSpy.mock.calls[3][1].body);
      expect(orderBody.checkoutId).toBe(checkoutId);
      expect(orderBody.shippingAddress).toBeUndefined();
    });
  });

  describe('Payment APIs (/api/v1/payments)', () => {
    it('initiates payment and queries payment status by id or orderId', async () => {
      vi.spyOn(client, 'request')
        .mockResolvedValueOnce({ data: { paymentId: 'pay-1', paymentUrl: 'https://vnpay.vn/pay' } })
        .mockResolvedValueOnce({ data: { paymentId: 'pay-1', status: 'SUCCESS' } })
        .mockResolvedValueOnce({ data: { paymentId: 'pay-1', orderId: 'ord-1', status: 'SUCCESS' } });

      const initRes = await initiatePayment({ orderId: 'ord-1', provider: 'VNPAY' });
      expect(initRes.paymentId).toBe('pay-1');

      const detailRes = await getPaymentById('pay-1');
      expect(detailRes.status).toBe('SUCCESS');

      const latestRes = await getLatestPaymentByOrderId('ord-1');
      expect(latestRes.orderId).toBe('ord-1');
    });
  });

  describe('Selective Checkout API payload', () => {
    it('forwards cartItemIds and selective flag to /checkout/initialize', async () => {
      const requestSpy = vi.spyOn(client, 'request').mockResolvedValueOnce({
        data: {
          checkoutId: 'chk-sel-1',
          status: 'OPEN',
          subtotal: 500000,
          totalAmount: 500000,
          items: [{ productId: 'prod-1', quantity: 1, unitPrice: 500000 }],
        },
      });

      const res = await initializeCheckout({
        cartItemIds: ['item-uuid-1'],
        selective: true,
        idempotencyKey: 'chk-key-sel',
        forceNew: true,
      });

      expect(res.checkoutId).toBe('chk-sel-1');
      const [, options] = requestSpy.mock.calls[0];
      expect(JSON.parse(options.body)).toEqual({
        cartItemIds: ['item-uuid-1'],
        selective: true,
        idempotencyKey: 'chk-key-sel',
      });
    });
  });
});

