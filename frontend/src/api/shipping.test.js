import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as client from './client';
import {
  getShippingProvinces,
  getShippingWards,
  calculateParcelMetrics,
  CENTRAL_WAREHOUSE,
  FALLBACK_GHN_PROVINCES,
  FALLBACK_GHN_WARDS,
  createSellerShipment,
  getSellerShipment,
  syncSellerShipment,
  getSellerShipmentLabel,
  cancelSellerShipment,
  getBuyerOrderTracking,
} from './shipping';

describe('Shipping API & Calculation Client (frontend/src/api/shipping.js)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('CENTRAL_WAREHOUSE', () => {
    it('defines fixed central warehouse WH_001 in Ho Chi Minh City', () => {
      expect(CENTRAL_WAREHOUSE.code).toBe('WH_001');
      expect(CENTRAL_WAREHOUSE.name).toBe('Kho Trung Tâm Nexus');
      expect(CENTRAL_WAREHOUSE.province).toBe('Hồ Chí Minh');
      expect(CENTRAL_WAREHOUSE.ward).toBe('Phường Sài Gòn');
    });
  });

  describe('calculateParcelMetrics', () => {
    it('calculates total weight and standard dimensions from items', () => {
      const items = [
        { id: 'item-1', quantity: 2 },
        { id: 'item-2', quantity: 1 },
      ];
      // 3 units * 500g = 1500g (1.5 kg)
      const metrics = calculateParcelMetrics(items);
      expect(metrics.totalWeightGrams).toBe(1500);
      expect(metrics.weightKgText).toBe('1.5 kg');
      expect(metrics.lengthCm).toBe(20);
      expect(metrics.widthCm).toBe(15);
      expect(metrics.heightCm).toBe(15);
      expect(metrics.dimensionsText).toBe('20 × 15 × 15 cm');
    });

    it('handles empty item array with safe minimum package defaults', () => {
      const metrics = calculateParcelMetrics([]);
      expect(metrics.totalWeightGrams).toBe(500);
      expect(metrics.weightKgText).toBe('0.5 kg');
    });

    it('calculates exact GHN parcel weight and dimensions when seller configures custom weightGrams and dimensions', () => {
      const items = [
        {
          id: 'item-heavy',
          quantity: 2,
          weightGrams: 1200,
          lengthCm: 35,
          widthCm: 25,
          heightCm: 12,
        },
      ];
      const metrics = calculateParcelMetrics(items);
      expect(metrics.totalWeightGrams).toBe(2400);
      expect(metrics.weightKgText).toBe('2.4 kg');
      expect(metrics.lengthCm).toBe(35);
      expect(metrics.widthCm).toBe(25);
      expect(metrics.heightCm).toBe(24);
      expect(metrics.dimensionsText).toBe('35 × 25 × 24 cm');
    });
  });

  describe('getShippingProvinces', () => {
    it('returns remote provinces from fulfillment-service master-data proxy', async () => {
      const remoteData = [
        { id: 201, name: 'Hồ Chí Minh' },
        { id: 202, name: 'Hà Nội' },
      ];
      vi.spyOn(client, 'request').mockResolvedValue(remoteData);

      const provinces = await getShippingProvinces({ useCache: false });
      expect(provinces).toEqual(remoteData);
      expect(client.request).toHaveBeenCalledWith(
        '/api/v1/shipping/master-data/provinces',
        expect.objectContaining({ method: 'GET' })
      );
    });

    it('falls back to standard 34 provinces if request throws', async () => {
      vi.spyOn(client, 'request').mockRejectedValue(new Error('Network error'));

      const provinces = await getShippingProvinces({ useCache: false });
      expect(provinces).toEqual(FALLBACK_GHN_PROVINCES);
      expect(provinces.length).toBe(34);
    });
  });

  describe('getShippingWards', () => {
    it('returns remote wards for province from fulfillment-service', async () => {
      const remoteWards = [
        { id: 20101, name: 'Phường Sài Gòn' },
        { id: 20102, name: 'Phường Bến Nghé' },
      ];
      vi.spyOn(client, 'request').mockResolvedValue(remoteWards);

      const wards = await getShippingWards(201, { useCache: false });
      expect(wards).toEqual(remoteWards);
      expect(client.request).toHaveBeenCalledWith(
        '/api/v1/shipping/master-data/provinces/201/wards',
        expect.objectContaining({ method: 'GET' })
      );
    });

    it('falls back to mock wards if request fails', async () => {
      vi.spyOn(client, 'request').mockRejectedValue(new Error('Network offline'));

      const wards = await getShippingWards(201, { useCache: false });
      expect(wards).toEqual(FALLBACK_GHN_WARDS[201]);
    });

    it('returns empty array if provinceId is not provided', async () => {
      const wards = await getShippingWards(null);
      expect(wards).toEqual([]);
    });
  });

  describe('Seller Shipment & Buyer Tracking APIs', () => {
    it('creates seller shipment via POST /seller/orders/:id/shipment', async () => {
      const mockResult = { trackingNumber: 'GHN-123', status: 'CREATED' };
      vi.spyOn(client, 'request').mockResolvedValue({ data: mockResult });

      const res = await createSellerShipment('ord-1');
      expect(res).toEqual(mockResult);
      expect(client.request).toHaveBeenCalledWith(
        '/seller/orders/ord-1/shipment',
        expect.objectContaining({ method: 'POST' })
      );
    });

    it('queries seller shipment via GET /seller/orders/:id/shipment', async () => {
      const mockResult = { trackingNumber: 'GHN-123', status: 'PICKING' };
      vi.spyOn(client, 'request').mockResolvedValue({ data: mockResult });

      const res = await getSellerShipment('ord-1');
      expect(res).toEqual(mockResult);
      expect(client.request).toHaveBeenCalledWith(
        '/seller/orders/ord-1/shipment',
        expect.objectContaining({ method: 'GET' })
      );
    });

    it('syncs seller shipment via POST /seller/orders/:id/shipment/sync', async () => {
      const mockResult = { trackingNumber: 'GHN-123', status: 'IN_TRANSIT' };
      vi.spyOn(client, 'request').mockResolvedValue({ data: mockResult });

      const res = await syncSellerShipment('ord-1');
      expect(res).toEqual(mockResult);
      expect(client.request).toHaveBeenCalledWith(
        '/seller/orders/ord-1/shipment/sync',
        expect.objectContaining({ method: 'POST' })
      );
    });

    it('gets print label URL via GET /seller/orders/:id/shipment/label', async () => {
      const mockResult = { url: 'https://dev-online-gateway.ghn.vn/a5/print-order?token=xyz' };
      vi.spyOn(client, 'request').mockResolvedValue({ data: mockResult });

      const res = await getSellerShipmentLabel('ord-1', 'A5');
      expect(res).toEqual(mockResult);
      expect(client.request).toHaveBeenCalledWith(
        '/seller/orders/ord-1/shipment/label?size=A5',
        expect.objectContaining({ method: 'GET' })
      );
    });

    it('cancels seller shipment via POST /seller/orders/:id/shipment/cancel', async () => {
      const mockResult = { status: 'CANCELLED' };
      vi.spyOn(client, 'request').mockResolvedValue({ data: mockResult });

      const res = await cancelSellerShipment('ord-1');
      expect(res).toEqual(mockResult);
      expect(client.request).toHaveBeenCalledWith(
        '/seller/orders/ord-1/shipment/cancel',
        expect.objectContaining({ method: 'POST' })
      );
    });

    it('queries buyer order tracking via GET /orders/:id/tracking', async () => {
      const mockResult = { trackingNumber: 'GHN-123', status: 'DELIVERED', events: [] };
      vi.spyOn(client, 'request').mockResolvedValue({ data: mockResult });

      const res = await getBuyerOrderTracking('ord-1');
      expect(res).toEqual(mockResult);
      expect(client.request).toHaveBeenCalledWith(
        '/orders/ord-1/tracking',
        expect.objectContaining({ method: 'GET' })
      );
    });
  });
});

