import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ShipmentTrackingTimeline } from './ShipmentTrackingTimeline';
import * as shippingApi from '../../api/shipping';

describe('ShipmentTrackingTimeline', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders fallback banner when shipment has not been created yet', async () => {
    vi.spyOn(shippingApi, 'getBuyerOrderTracking').mockResolvedValueOnce(null);

    render(<ShipmentTrackingTimeline orderId="order-not-shipped" />);

    await waitFor(() => {
      expect(screen.getByText('Giao Hàng Nhanh (GHN Express)')).toBeInTheDocument();
    });

    expect(screen.getByText('Đang chuẩn bị kiện hàng')).toBeInTheDocument();
    expect(
      screen.getByText(/Người bán đang đóng gói sản phẩm và chuẩn bị bàn giao cho bưu tá GHN/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/72 Lê Thánh Tôn, Phường Sài Gòn/i)).toBeInTheDocument();
  });

  it('renders active tracking details and 5 milestones when shipment is in transit', async () => {
    const mockShipment = {
      trackingNumber: 'GHN-LADFYR-VN',
      status: 'IN_TRANSIT',
      carrierCode: 'GHN',
      estimatedDeliveryAt: '2026-11-10T17:00:00Z',
      events: [
        {
          externalStatus: 'picked',
          internalStatus: 'PICKING',
          description: 'Bưu tá đã lấy hàng thành công',
          location: 'Kho 72 Lê Thánh Tôn, Phường Sài Gòn, TP. HCM',
          occurredAt: '2026-11-05T10:00:00Z',
        },
        {
          externalStatus: 'storing',
          internalStatus: 'IN_TRANSIT',
          description: 'Nhập kho trung chuyển Tân Bình',
          location: 'Kho Tân Bình, TP. HCM',
          occurredAt: '2026-11-05T14:30:00Z',
        },
      ],
    };

    vi.spyOn(shippingApi, 'getBuyerOrderTracking').mockResolvedValueOnce(mockShipment);

    render(<ShipmentTrackingTimeline orderId="order-in-transit" />);

    await waitFor(() => {
      expect(screen.getByText('GHN-LADFYR-VN')).toBeInTheDocument();
    });

    expect(screen.getByText('GHN Express')).toBeInTheDocument();
    expect(screen.getByText(/Trạng thái: IN_TRANSIT/i)).toBeInTheDocument();

    // Check 5 milestones exist
    expect(screen.getByText('Đã tạo vận đơn')).toBeInTheDocument();
    expect(screen.getByText('Chờ lấy hàng')).toBeInTheDocument();
    expect(screen.getByText('Đang luân chuyển')).toBeInTheDocument();
    expect(screen.getByText('Đang giao hàng')).toBeInTheDocument();
    expect(screen.getByText('Giao thành công')).toBeInTheDocument();

    // Check events log
    expect(screen.getByText('Bưu tá đã lấy hàng thành công')).toBeInTheDocument();
    expect(screen.getByText('Nhập kho trung chuyển Tân Bình')).toBeInTheDocument();
    expect(screen.getByText('Kho Tân Bình, TP. HCM')).toBeInTheDocument();
  });

  it('toggles checkpoint scan log section open and closed', async () => {
    const mockShipment = {
      trackingNumber: 'GHN-TEST-123',
      status: 'DELIVERED',
      events: [
        {
          externalStatus: 'delivered',
          description: 'Giao hàng thành công cho người nhận',
          occurredAt: '2026-11-06T09:15:00Z',
        },
      ],
    };

    vi.spyOn(shippingApi, 'getBuyerOrderTracking').mockResolvedValueOnce(mockShipment);

    render(<ShipmentTrackingTimeline orderId="order-delivered" />);

    await waitFor(() => {
      expect(screen.getByText('Giao hàng thành công cho người nhận')).toBeInTheDocument();
    });

    const toggleBtn = screen.getByRole('button', { name: /Nhật ký hành trình bưu kiện/i });
    fireEvent.click(toggleBtn);

    expect(screen.queryByText('Giao hàng thành công cho người nhận')).not.toBeInTheDocument();

    fireEvent.click(toggleBtn);
    expect(screen.getByText('Giao hàng thành công cho người nhận')).toBeInTheDocument();
  });

  it('copies tracking number when copy button is clicked', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    });

    const mockShipment = {
      trackingNumber: 'GHN-COPY-TEST',
      status: 'CREATED',
    };

    vi.spyOn(shippingApi, 'getBuyerOrderTracking').mockResolvedValueOnce(mockShipment);

    render(<ShipmentTrackingTimeline orderId="order-copy" />);

    await waitFor(() => {
      expect(screen.getByText('GHN-COPY-TEST')).toBeInTheDocument();
    });

    const copyBtn = screen.getByRole('button', { name: /Sao chép/i });
    fireEvent.click(copyBtn);

    expect(writeTextMock).toHaveBeenCalledWith('GHN-COPY-TEST');
    expect(screen.getByText('Đã sao chép!')).toBeInTheDocument();
  });
});

