import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { SellerOrdersPage } from './SellerOrdersPage';
import * as ordersApi from '../../api/orders';
import * as shippingApi from '../../api/shipping';

const SAMPLE_SELLER_ORDERS = [
  {
    id: 'NX-10492',
    orderNumber: '#NX-10492',
    createdAt: '2026-10-19T08:30:00Z',
    displayTime: 'Hôm nay, 08:30',
    type: 'AUCTION_WIN',
    typeLabel: 'Đấu giá thắng',
    status: 'PAID',
    statusLabel: 'Đã thanh toán – chờ xác nhận',
    statusColor: 'amber',
    buyer: {
      name: 'Nguyễn Minh Tuấn',
      email: 'tuan.nguyen@vnmail.vn',
      phone: '0912 345 678',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
      reputationScore: 99.2,
      tier: 'Người mua đã xác thực',
      address: '720A Điện Biên Phủ, Phường 22, Quận Bình Thạnh, TP. Hồ Chí Minh',
    },
    items: [
      {
        id: 'item-1',
        title: 'Tai nghe chống ồn không dây Sony WH-1000XM5',
        sku: 'SNY-WH-1000XM5-DEN',
        quantity: 1,
        unitPrice: 8490000,
        image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=120&auto=format&fit=crop&q=80',
        condition: 'Chính hãng mới 100%',
      },
    ],
    financials: {
      subtotal: 8490000,
      escrowTotal: 8490000,
      sellerNet: 8490000,
      feeRate: '0%',
      escrowStatus: 'SECURED_IN_ESCROW',
      escrowStatusLabel: 'Đã bảo đảm ký quỹ 100%',
      payoutEta: 'Giải ngân ngay khi giao hàng thành công',
      currency: 'VND',
    },
    fulfillment: {
      carrier: 'Giao Hàng Nhanh (GHN)',
      trackingNumber: 'Chưa tạo vận đơn',
      slaHoursLeft: 14,
      slaDeadline: 'Hôm nay, 22:30 (Còn 14 giờ)',
      isUrgent: true,
      pickupWindow: 'Hôm nay 14:00 - 17:00',
      packageWeight: '0.85 kg',
    },
    timeline: [
      { step: 'Đặt hàng & Ký quỹ', time: 'Hôm nay, 08:30', completed: true },
      { step: 'Người bán xác nhận', time: 'Chờ xử lý', completed: false, current: true },
      { step: 'GHN lấy hàng', time: 'Dự kiến hôm nay', completed: false },
      { step: 'Giao hàng thành công', time: 'Dự kiến ngày mai', completed: false },
    ],
  },
  {
    id: 'NX-10488',
    orderNumber: '#NX-10488',
    createdAt: '2026-10-18T19:15:00Z',
    displayTime: 'Hôm qua, 19:15',
    type: 'RETAIL_BUY',
    typeLabel: 'Mua trực tiếp',
    status: 'CONFIRMED',
    statusLabel: 'Đã xác nhận – chờ tạo vận đơn',
    statusColor: 'blue',
    buyer: {
      name: 'Trần Thu Hà',
      email: 'ha.tran@vnmail.vn',
      phone: '0908 776 554',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&auto=format&fit=crop&q=80',
      reputationScore: 98.7,
      tier: 'Người mua đã xác thực',
      address: '208 Nguyễn Hữu Cảnh, Phường 22, Quận Bình Thạnh, TP. Hồ Chí Minh',
    },
    items: [
      {
        id: 'item-2',
        title: 'Thân máy ảnh không gương lật Canon EOS R5',
        sku: 'CAN-R5-BODY-VN',
        quantity: 1,
        unitPrice: 82000000,
        image: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=120&auto=format&fit=crop&q=80',
        condition: 'Chính hãng',
      },
    ],
    financials: {
      subtotal: 82000000,
      escrowTotal: 82000000,
      sellerNet: 82000000,
      feeRate: '0%',
      escrowStatus: 'SECURED_IN_ESCROW',
      escrowStatusLabel: 'Đã bảo đảm ký quỹ 100%',
      payoutEta: 'Giải ngân ngay khi giao hàng thành công',
      currency: 'VND',
    },
    fulfillment: {
      carrier: 'Giao Hàng Nhanh (GHN)',
      trackingNumber: 'Chưa tạo vận đơn',
      slaHoursLeft: 6,
      slaDeadline: 'Hôm nay, 18:00 (Còn 6 giờ)',
      isUrgent: true,
      pickupWindow: 'Hôm nay 15:00 - 18:00',
      packageWeight: '1.2 kg',
    },
    timeline: [
      { step: 'Đặt hàng & Ký quỹ', time: 'Hôm qua, 19:15', completed: true },
      { step: 'Người bán xác nhận', time: 'Hôm nay, 08:00', completed: true },
      { step: 'GHN lấy hàng', time: 'Chờ tạo vận đơn', completed: false, current: true },
      { step: 'Giao hàng thành công', time: 'Dự kiến 2 ngày', completed: false },
    ],
  },
  {
    id: 'NX-10466',
    orderNumber: '#NX-10466',
    createdAt: '2026-10-15T10:00:00Z',
    displayTime: '15/10, 10:00',
    type: 'RETAIL_BUY',
    typeLabel: 'Mua trực tiếp',
    status: 'DELIVERED',
    statusLabel: 'Đã giao thành công',
    statusColor: 'emerald',
    buyer: {
      name: 'Lê Hoàng Nam',
      email: 'nam.le@vnmail.vn',
      phone: '0933 111 233',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
      reputationScore: 100,
      tier: 'Người mua đã xác thực',
      address: '92 Nguyễn Hữu Cảnh, Phường 22, Quận Bình Thạnh, TP. Hồ Chí Minh',
    },
    items: [
      {
        id: 'item-3',
        title: 'Máy tính xách tay MacBook Pro 16" M3 Max 64GB 1TB',
        sku: 'APL-MBP16-M3M-SB',
        quantity: 1,
        unitPrice: 89000000,
        image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=120&auto=format&fit=crop&q=80',
        condition: 'Chính hãng',
      },
    ],
    financials: {
      subtotal: 89000000,
      escrowTotal: 89000000,
      sellerNet: 89000000,
      feeRate: '0%',
      escrowStatus: 'DISBURSED',
      escrowStatusLabel: 'Đã giải ngân',
      payoutEta: 'Đã chuyển khoản thành công',
      currency: 'VND',
    },
    fulfillment: {
      carrier: 'Giao Hàng Nhanh (GHN)',
      trackingNumber: 'GHN-TT01-VN-02',
      slaHoursLeft: 0,
      slaDeadline: 'Đã hoàn thành',
      isUrgent: false,
      pickupWindow: 'Đã giao',
      packageWeight: '2.5 kg',
    },
    timeline: [
      { step: 'Đặt hàng & Ký quỹ', time: '15/10, 10:00', completed: true },
      { step: 'Người bán xác nhận', time: '15/10, 11:30', completed: true },
      { step: 'GHN lấy hàng', time: '15/10, 14:00', completed: true },
      { step: 'Giao hàng thành công', time: '17/10, 15:40', completed: true, current: true },
    ],
  },
];

describe('SellerOrdersPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders order management hub title and metric statistics', () => {
    render(<SellerOrdersPage initialOrders={SAMPLE_SELLER_ORDERS} />);

    expect(screen.getByText('Quản lý đơn hàng')).toBeInTheDocument();
    expect(screen.getByText('Tổng đơn hàng')).toBeInTheDocument();
    expect(screen.getAllByText('Chờ xác nhận').length).toBeGreaterThan(0);
    expect(screen.getByText('Doanh thu')).toBeInTheDocument();
  });

  it('renders orders table with order items and buyer information', () => {
    render(<SellerOrdersPage initialOrders={SAMPLE_SELLER_ORDERS} />);

    expect(screen.getByText('#NX-10492')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Minh Tuấn')).toBeInTheDocument();
    expect(screen.getByText('#NX-10488')).toBeInTheDocument();
    expect(screen.getByText('Trần Thu Hà')).toBeInTheDocument();
  });

  it('filters orders by clicking status tabs', () => {
    render(<SellerOrdersPage initialOrders={SAMPLE_SELLER_ORDERS} />);

    const pendingTab = screen.getByRole('button', { name: /Chờ xác nhận/i });
    fireEvent.click(pendingTab);

    expect(screen.getByText('#NX-10492')).toBeInTheDocument();

    const deliveredTab = screen.getByRole('button', { name: /Đã giao/i });
    fireEvent.click(deliveredTab);

    expect(screen.getByText('#NX-10466')).toBeInTheDocument();
  });

  it('filters orders using the search input', () => {
    render(<SellerOrdersPage initialOrders={SAMPLE_SELLER_ORDERS} />);

    const searchInput = screen.getByPlaceholderText(/Tìm theo mã đơn/i);

    fireEvent.change(searchInput, { target: { value: 'Canon' } });

    expect(screen.getByText('#NX-10488')).toBeInTheDocument();
    expect(screen.queryByText('#NX-10492')).not.toBeInTheDocument();
  });

  it('opens and closes the slide-over detail drawer', async () => {
    render(<SellerOrdersPage initialOrders={SAMPLE_SELLER_ORDERS} />);

    const detailButtons = screen.getAllByRole('button', { name: /^Chi tiết$/i });
    fireEvent.click(detailButtons[0]);

    expect(await screen.findByText('Thông tin khách hàng')).toBeInTheDocument();
    expect(screen.getByText('Chi tiết thanh toán')).toBeInTheDocument();

    const closeBtn = screen.getByRole('button', { name: /^Đóng$/i });
    fireEvent.click(closeBtn);
  });

  it('requires confirming a PAID order before enabling GHN waybill creation in detail drawer', async () => {
    render(<SellerOrdersPage initialOrders={SAMPLE_SELLER_ORDERS} />);

    // Open detail drawer for PAID order (#NX-10492)
    const detailButtons = screen.getAllByRole('button', { name: /^Chi tiết$/i });
    fireEvent.click(detailButtons[0]);

    const createBtnPaid = await screen.findByRole('button', { name: /Tạo vận đơn GHN ngay/i });
    expect(createBtnPaid).toBeDisabled();
    expect(
      screen.getByText(/Vui lòng bấm "Xác nhận đơn" ở góc dưới trước khi khởi tạo vận đơn GHN\./i)
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Xác nhận đơn$/i }).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /^Đóng$/i }));

    // Open detail drawer for CONFIRMED order (#NX-10488)
    fireEvent.click(screen.getAllByRole('button', { name: /^Chi tiết$/i })[1]);

    const createBtnConfirmed = await screen.findByRole('button', { name: /Tạo vận đơn GHN ngay/i });
    expect(createBtnConfirmed).toBeEnabled();
  });

  it('persists CONFIRMED status immediately in list and reopened drawer even if background reload is slow', async () => {
    const confirmSpy = vi
      .spyOn(ordersApi, 'updateSellerOrderStatus')
      .mockResolvedValueOnce({ ...SAMPLE_SELLER_ORDERS[0], status: 'CONFIRMED' });
    // Simulate delayed/never-resolving background reload
    vi.spyOn(ordersApi, 'fetchAllSellerOrders').mockImplementation(() => new Promise(() => {}));

    render(<SellerOrdersPage initialOrders={SAMPLE_SELLER_ORDERS} />);

    // Open detail drawer for PAID order (#NX-10492)
    fireEvent.click(screen.getAllByRole('button', { name: /^Chi tiết$/i })[0]);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: /Tạo vận đơn GHN ngay/i })).toBeDisabled();

    // Confirm order inside drawer
    fireEvent.click(within(dialog).getByRole('button', { name: /^Xác nhận đơn$/i }));

    await waitFor(() => {
      expect(confirmSpy).toHaveBeenCalledWith(
        'NX-10492',
        'CONFIRMED',
        'Người bán đã xác nhận đơn hàng'
      );
      expect(within(dialog).getByRole('button', { name: /Tạo vận đơn GHN ngay/i })).toBeEnabled();
      expect(within(dialog).queryByRole('button', { name: /^Xác nhận đơn$/i })).not.toBeInTheDocument();
    });

    // Close drawer and reopen the same order (#NX-10492) immediately
    fireEvent.click(within(dialog).getByRole('button', { name: /^Đóng$/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /^Chi tiết$/i })[0]);

    const reopenedDialog = await screen.findByRole('dialog');
    expect(within(reopenedDialog).getByRole('button', { name: /Tạo vận đơn GHN ngay/i })).toBeEnabled();
    expect(within(reopenedDialog).queryByRole('button', { name: /^Xác nhận đơn$/i })).not.toBeInTheDocument();
  });

  it('creates GHN waybill directly from table button without opening drawer and live-syncs tracking code', async () => {
    const createShipmentSpy = vi
      .spyOn(shippingApi, 'createSellerShipment')
      .mockResolvedValueOnce({ trackingNumber: 'LYC9HG', status: 'CREATED' });
    vi.spyOn(ordersApi, 'fetchAllSellerOrders').mockImplementation(() => new Promise(() => {}));

    render(<SellerOrdersPage initialOrders={SAMPLE_SELLER_ORDERS} />);

    // Click "Tạo vận đơn GHN" directly on the CONFIRMED row (#NX-10488)
    fireEvent.click(screen.getByRole('button', { name: /^Tạo vận đơn GHN$/i }));

    await waitFor(() => {
      expect(createShipmentSpy).toHaveBeenCalledWith('NX-10488');
      expect(screen.getByText('LYC9HG')).toBeInTheDocument();
      expect(screen.getByText('Đang chuẩn bị hàng – chờ GHN lấy')).toBeInTheDocument();
    });

    // Should NOT open the slide-over detail drawer
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^In tem A5$/i }).length).toBeGreaterThanOrEqual(1);
  });

  it('formats raw TO_ADDRESS_CONFLICT JSON error from fulfillment-service into a clean Vietnamese toast', async () => {
    vi.spyOn(shippingApi, 'createSellerShipment').mockRejectedValueOnce(
      new Error(
        'Carrier / fulfillment service error: {"success":false,"error":{"code":"FUL_GHN_API_ERROR","message":"GHN: To address conflict [TO_ADDRESS_CONFLICT]","details":null}}'
      )
    );

    render(<SellerOrdersPage initialOrders={SAMPLE_SELLER_ORDERS} />);

    fireEvent.click(screen.getByRole('button', { name: /^Tạo vận đơn GHN$/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/GHN từ chối tạo vận đơn: Tên đường người nhận không khớp với Phường\/Xã đã chọn/i)
      ).toBeInTheDocument();
    });
    expect(screen.queryByText(/FUL_GHN_API_ERROR/i)).not.toBeInTheDocument();
  });

  it('excludes CANCELLED and PENDING_PAYMENT orders from delivered revenue and exposes Chờ thanh toán tab', () => {
    const ordersWithPendingAndCancelled = [
      ...SAMPLE_SELLER_ORDERS,
      {
        ...SAMPLE_SELLER_ORDERS[0],
        id: 'NX-PENDING-1',
        orderNumber: '#NX-PENDING-1',
        status: 'PENDING_PAYMENT',
        financials: { subtotal: 10000000, escrowTotal: 10000000, sellerNet: 10000000, feeRate: '0%' },
      },
      {
        ...SAMPLE_SELLER_ORDERS[0],
        id: 'NX-CANCEL-1',
        orderNumber: '#NX-CANCEL-1',
        status: 'CANCELLED',
        financials: { subtotal: 50000000, escrowTotal: 50000000, sellerNet: 50000000, feeRate: '0%' },
      },
    ];

    render(<SellerOrdersPage initialOrders={ordersWithPendingAndCancelled} />);

    // Only the DELIVERED order (89.000.000 đ) counts toward Thực nhận (đơn đã giao)
    const revenueLabel = screen.getByText('Thực nhận (đơn đã giao)');
    const revenueCard = revenueLabel.closest('div');
    expect(within(revenueCard).getByText('89.000.000 đ')).toBeInTheDocument();

    const pendingPaymentTab = screen.getByRole('button', { name: /Chờ thanh toán/i });
    fireEvent.click(pendingPaymentTab);
    expect(screen.getByText('#NX-PENDING-1')).toBeInTheDocument();
    expect(screen.queryByText('#NX-10466')).not.toBeInTheDocument();
  });

  it('never flashes Unsplash mock thumbnails before catalog image enrichment completes', async () => {
    const rawOrderWithoutImage = {
      id: 'ord-cart-1',
      orderNumber: 'ORD-20261128-8924C1C4',
      status: 'PROCESSING',
      source: 'CART',
      paymentMethod: 'WALLET',
      subtotal: 270000,
      totalAmount: 308600,
      items: [
        {
          orderItemId: 'item-shirt-1',
          productId: 'prod-shirt-1',
          productName: 'Áo Thun Lạnh Big Size Nam Họa Tiết Thời Trang',
          skuCode: 'SKU-SHIRT-1',
          quantity: 1,
          unitPrice: 270000,
          productImageUrl: null,
        },
      ],
    };

    let resolveEnrich;
    const enrichPromise = new Promise((resolve) => {
      resolveEnrich = resolve;
    });

    vi.spyOn(ordersApi, 'fetchAllSellerOrders').mockResolvedValueOnce([rawOrderWithoutImage]);
    vi.spyOn(ordersApi, 'enrichOrderListWithCatalog').mockReturnValueOnce(enrichPromise);

    render(<SellerOrdersPage />);

    await waitFor(() => {
      expect(screen.getByText('ORD-20261128-8924C1C4')).toBeInTheDocument();
    });

    // While catalog enrichment is in flight, no Unsplash mock thumbnail should be rendered
    const imgsBefore = screen.queryAllByRole('img');
    expect(imgsBefore.some((img) => (img.getAttribute('src') || '').includes('images.unsplash.com'))).toBe(false);

    resolveEnrich([
      {
        ...rawOrderWithoutImage,
        items: [
          {
            ...rawOrderWithoutImage.items[0],
            productImageUrl: 'https://cdn.example.com/shirt-cover.jpg',
          },
        ],
      },
    ]);

    await waitFor(() => {
      const coverImg = screen.getByAltText('Áo Thun Lạnh Big Size Nam Họa Tiết Thời Trang');
      expect(coverImg).toHaveAttribute('src', 'https://cdn.example.com/shirt-cover.jpg');
    });
  });
});
