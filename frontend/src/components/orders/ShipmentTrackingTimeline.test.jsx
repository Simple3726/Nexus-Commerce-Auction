import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ShipmentTrackingTimeline } from './ShipmentTrackingTimeline';
import * as shippingApi from '../../api/shipping';

describe('ShipmentTrackingTimeline', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps the 4-step progress bar visible when shipment has not been created yet', async () => {
    const trackingSpy = vi.spyOn(shippingApi, 'getBuyerOrderTracking').mockResolvedValueOnce(null);

    render(<ShipmentTrackingTimeline orderId="order-not-shipped" />);

    // Hiển thị ngay, không nháy rồi biến mất sau khi API trả về
    expect(screen.getByText('Tiếp nhận đơn hàng')).toBeInTheDocument();

    await waitFor(() => {
      expect(trackingSpy).toHaveBeenCalled();
    });

    expect(screen.getByText('Đang chờ cấp mã')).toBeInTheDocument();
    expect(screen.getByText('Tiếp nhận đơn hàng')).toBeInTheDocument();
    expect(screen.getByText('Chờ lấy hàng')).toBeInTheDocument();
    expect(screen.getByText('Đang giao hàng')).toBeInTheDocument();
    expect(screen.getByText('Giao thành công')).toBeInTheDocument();
    expect(screen.queryByText('Đang luân chuyển')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sao chép/i })).not.toBeInTheDocument();
  });

  it('renders cancelled banner instead of progress bar for cancelled orders', async () => {
    vi.spyOn(shippingApi, 'getBuyerOrderTracking').mockResolvedValueOnce(null);

    render(<ShipmentTrackingTimeline orderId="order-cancelled" order={{ status: 'CANCELLED' }} />);

    await waitFor(() => {
      expect(screen.getByText('Giao Hàng Nhanh (GHN Express)')).toBeInTheDocument();
    });

    expect(screen.getByText('Đơn hàng đã hủy')).toBeInTheDocument();
    expect(screen.queryByText('Chờ lấy hàng')).not.toBeInTheDocument();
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

    // Check 4 milestones exist and Đang luân chuyển is removed
    expect(screen.getByText('Tiếp nhận đơn hàng')).toBeInTheDocument();
    expect(screen.getByText('Chờ lấy hàng')).toBeInTheDocument();
    expect(screen.getByText('Đang giao hàng')).toBeInTheDocument();
    expect(screen.getByText('Giao thành công')).toBeInTheDocument();
    expect(screen.queryByText('Đang luân chuyển')).not.toBeInTheDocument();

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

  it('keeps Admin overridden order status instead of reverting back to CREATED from remoteShipment', async () => {
    const mockShipment = {
      trackingNumber: 'LYU7Q3',
      status: 'CREATED',
    };

    vi.spyOn(shippingApi, 'getBuyerOrderTracking').mockResolvedValueOnce(mockShipment);

    render(
      <ShipmentTrackingTimeline
        orderId="order-admin-shipped"
        order={{ status: 'SHIPPED', statusLockedByAdmin: true }}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('LYU7Q3')).toBeInTheDocument();
    });

    expect(screen.getByText(/Trạng thái: SHIPPED \(Đang giao hàng\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/Trạng thái: CREATED/i)).not.toBeInTheDocument();
  });

  it('shows delivered label and synced completedAt timestamp instead of expected delivery when admin marks DELIVERED', async () => {
    const completedIso = '2026-11-17T03:30:00Z';
    const mockShipment = {
      trackingNumber: 'LYUFME',
      status: 'CREATED',
      estimatedDeliveryAt: '2026-11-16T16:59:00Z',
    };

    vi.spyOn(shippingApi, 'getBuyerOrderTracking').mockResolvedValueOnce(mockShipment);

    render(
      <ShipmentTrackingTimeline
        orderId="order-admin-delivered"
        order={{
          status: 'DELIVERED',
          statusLockedByAdmin: true,
          completedAt: completedIso,
        }}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('LYUFME')).toBeInTheDocument();
    });

    expect(screen.queryByText('Dự kiến nhận hàng')).not.toBeInTheDocument();
    expect(screen.getAllByText('Đã giao thành công').length).toBeGreaterThanOrEqual(1);
    const expectedFormatted = new Date(completedIso).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    expect(screen.getByText(expectedFormatted)).toBeInTheDocument();
  });

  it('merges order statusHistory (including Admin arbitration notes) with GHN events inside Nhật ký hành trình bưu kiện', async () => {
    const mockShipment = {
      trackingNumber: 'LYUFME',
      status: 'CREATED',
      events: [
        {
          externalStatus: 'ready_to_pick',
          description: 'GHN waybill LYUFME created',
          occurredAt: '2026-11-14T04:45:00Z',
        },
      ],
    };

    vi.spyOn(shippingApi, 'getBuyerOrderTracking').mockResolvedValueOnce(mockShipment);

    render(
      <ShipmentTrackingTimeline
        orderId="order-merged-log"
        order={{
          status: 'DELIVERED',
          statusLockedByAdmin: true,
          completedAt: '2026-11-17T03:13:00Z',
          statusHistory: [
            {
              id: 'h-1',
              fromStatusLabel: 'Đang chuẩn bị hàng – chờ GHN lấy',
              toStatusLabel: 'Đã giao thành công',
              actorRole: 'ADMIN',
              actorRoleLabel: 'CSKH NEXUS',
              note: 'Admin xác nhận đã giao hàng',
              changedAt: '2026-11-17T03:13:00Z',
            },
            {
              id: 'h-2',
              fromStatusLabel: 'Đã giao thành công',
              toStatusLabel: 'Đã giao thành công',
              actorRole: 'ADMIN',
              actorRoleLabel: 'CSKH NEXUS',
              note: 'Cập nhật lại ghi chú',
              changedAt: '2026-11-17T03:14:00Z',
            },
          ],
        }}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('LYUFME')).toBeInTheDocument();
    });

    expect(screen.getByText(/Nhật ký hành trình bưu kiện \(3 mốc cập nhật\)/i)).toBeInTheDocument();
    expect(screen.getByText('Hỗ trợ bởi CSKH NEXUS')).toBeInTheDocument();
    expect(screen.getByText('Cập nhật trạng thái: Đã giao thành công')).toBeInTheDocument();
    expect(screen.getByText('Ghi chú: Admin xác nhận đã giao hàng')).toBeInTheDocument();
    expect(screen.getByText('Đã khởi tạo vận đơn GHN (LYUFME) thành công')).toBeInTheDocument();
  });

  it('does not call getBuyerOrderTracking when order status is PENDING_PAYMENT (SUB-BUG-07)', () => {
    const trackingSpy = vi.spyOn(shippingApi, 'getBuyerOrderTracking').mockResolvedValueOnce(null);

    render(
      <ShipmentTrackingTimeline
        orderId="order-pending-payment"
        order={{ status: 'PENDING_PAYMENT' }}
      />
    );

    expect(screen.getByText('Tiếp nhận đơn hàng')).toBeInTheDocument();
    expect(trackingSpy).not.toHaveBeenCalled();
  });
});

