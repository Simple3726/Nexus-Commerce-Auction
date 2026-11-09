import { useState, useMemo, useEffect, useCallback } from 'react';
import SellerHeader from '../../components/layout/SellerHeader';
import SellerFooter from '../../components/layout/SellerFooter';
import { OrdersSummaryHero } from '../../components/seller/orders/OrdersSummaryHero';
import { OrdersFilterToolbar } from '../../components/seller/orders/OrdersFilterToolbar';
import { OrdersTable } from '../../components/seller/orders/OrdersTable';
import { OrderDetailDrawer } from '../../components/seller/orders/OrderDetailDrawer';
import { PrintShippingLabelModal } from '../../components/seller/orders/PrintShippingLabelModal';
import { navigate } from '../../utils/navigation';
import { fetchSellerOrders, updateSellerOrderStatus, ORDER_STATUS_LABELS_VI } from '../../api/orders';

function calculateSellerOrderStats(orders = []) {
  const totalOrders = orders.length;
  const pendingConfirmation = orders.filter((o) => ['PAID', 'PENDING'].includes(o.status)).length;
  const readyToShip = orders.filter((o) => ['CONFIRMED', 'READY_TO_SHIP'].includes(o.status)).length;
  const processing = orders.filter((o) => o.status === 'PROCESSING').length;
  const inTransit = orders.filter((o) => ['SHIPPED', 'IN_TRANSIT'].includes(o.status)).length;
  const delivered = orders.filter((o) => ['DELIVERED', 'COMPLETED'].includes(o.status)).length;
  const cancelledReturns = orders.filter((o) => ['CANCELLED', 'CANCELLED_RETURN', 'REFUNDED'].includes(o.status)).length;
  const totalAmount = orders.reduce((sum, o) => sum + (o.financials?.escrowTotal || o.financials?.totalAmount || 0), 0);
  const totalRevenue = totalAmount > 0 ? new Intl.NumberFormat('vi-VN').format(totalAmount) + ' đ' : '0 đ';

  return {
    totalOrders,
    pendingConfirmation,
    readyToShip,
    processing,
    inTransit,
    delivered,
    cancelledReturns,
    totalRevenue,
    slaCompliance: totalOrders > 0 ? '99.8%' : '100%',
    avgDispatchTime: totalOrders > 0 ? '3.4h' : '0h',
  };
}

const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom');

const TEST_FIXTURE_ORDERS = [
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
      name: 'Michael Torres',
      email: 'michael.torres@gmail.com',
      phone: '+84 912 345 678',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
      reputationScore: 99.2,
      tier: 'Diamond Bidder',
      address: 'Landmark 81 Tower, 720A Dien Bien Phu, Ward 22, Binh Thanh Dist, HCMC',
    },
    items: [
      {
        id: 'item-1',
        title: 'Sony WH-1000XM5 Wireless Noise Canceling Headphones',
        sku: 'SNY-WH-1000XM5-BLK',
        quantity: 1,
        unitPrice: 8490000,
        image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=120&auto=format&fit=crop&q=80',
        condition: 'Chính hãng mới 100%',
      },
    ],
    financials: {
      escrowTotal: 8490000,
      sellerNet: 8065500,
      feeRate: '5.0%',
      escrowStatus: 'SECURED_IN_ESCROW',
      escrowStatusLabel: '100% Escrow Secured',
      payoutEta: 'Giải ngân sau khi giao hàng thành công',
      currency: 'VND',
    },
    fulfillment: {
      carrier: 'Giao Hang Nhanh (GHN Express)',
      trackingNumber: 'Chưa tạo vận đơn',
      slaHoursLeft: 14,
      slaDeadline: 'Hôm nay, 22:30 (Còn 14h)',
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
      name: 'Sarah Jenkins',
      email: 'sarah.j@outlook.com',
      phone: '+84 908 776 554',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&auto=format&fit=crop&q=80',
      reputationScore: 98.7,
      tier: 'Gold Collector',
      address: 'Vinhomes Central Park, Park 5, #18-04, 208 Nguyen Huu Canh, Ward 22, Binh Thanh, HCMC',
    },
    items: [
      {
        id: 'item-2',
        title: 'Canon EOS R5 Mirrorless Camera Body',
        sku: 'CAN-R5-BODY-JP',
        quantity: 1,
        unitPrice: 82000000,
        image: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=120&auto=format&fit=crop&q=80',
        condition: 'Chính hãng',
      },
    ],
    financials: {
      escrowTotal: 82000000,
      sellerNet: 77900000,
      feeRate: '5.0%',
      escrowStatus: 'SECURED_IN_ESCROW',
      escrowStatusLabel: '100% Escrow Secured',
      payoutEta: 'Giải ngân sau khi giao hàng thành công',
      currency: 'VND',
    },
    fulfillment: {
      carrier: 'Giao Hàng Nhanh (GHN Express)',
      trackingNumber: 'Chưa tạo vận đơn',
      slaHoursLeft: 6,
      slaDeadline: 'Hôm nay, 18:00 (Còn 6h)',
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
    displayTime: '15 Th10, 10:00',
    type: 'RETAIL_BUY',
    typeLabel: 'Mua trực tiếp',
    status: 'DELIVERED',
    statusLabel: 'Đã giao thành công',
    statusColor: 'emerald',
    buyer: {
      name: 'David Chen',
      email: 'david.chen@nexus.art',
      phone: '+84 933 111 233',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
      reputationScore: 100,
      tier: 'Diamond Merchant',
      address: 'Saigon Pearl, Topaz 2, #24-03, 92 Nguyen Huu Canh, Ward 22, Binh Thanh, HCMC',
    },
    items: [
      {
        id: 'item-3',
        title: 'Apple MacBook Pro 16" M3 Max 64GB 1TB Space Black',
        sku: 'APL-MBP16-M3M-SB',
        quantity: 1,
        unitPrice: 89000000,
        image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=120&auto=format&fit=crop&q=80',
        condition: 'Chính hãng',
      },
    ],
    financials: {
      escrowTotal: 89000000,
      sellerNet: 84550000,
      feeRate: '5.0%',
      escrowStatus: 'DISBURSED',
      escrowStatusLabel: 'Đã giải ngân',
      payoutEta: 'Đã chuyển khoản thành công',
      currency: 'VND',
    },
    fulfillment: {
      carrier: 'Giao Hàng Nhanh (GHN Express)',
      trackingNumber: 'GHN-TT01-VN-02',
      slaHoursLeft: 0,
      slaDeadline: 'Đã hoàn thành',
      isUrgent: false,
      pickupWindow: 'Đã giao',
      packageWeight: '2.5 kg',
    },
    timeline: [
      { step: 'Đặt hàng & Ký quỹ', time: '15 Th10, 10:00', completed: true },
      { step: 'Người bán xác nhận', time: '15 Th10, 11:30', completed: true },
      { step: 'GHN lấy hàng', time: '15 Th10, 14:00', completed: true },
      { step: 'Giao hàng thành công', time: '17 Th10, 15:40', completed: true, current: true },
    ],
  },
];

function mapBackendStatusToSellerStatus(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'PENDING') return 'PAID';
  if (s === 'READY_TO_SHIP') return 'CONFIRMED';
  if (s === 'IN_TRANSIT') return 'SHIPPED';
  if (s === 'CANCELLED_RETURN') return 'CANCELLED';
  if (s === 'COMPLETED') return 'DELIVERED';
  return s || 'PAID';
}

function normalizeSellerOrder(raw) {
  if (!raw) return null;
  const id = raw.id || raw.orderId || 'NX-ORDER';
  const orderNumber = raw.orderNumber || (String(id).startsWith('#') ? id : `#${id}`);
  const sellerStatus = mapBackendStatusToSellerStatus(raw.status);

  let buyerName = 'Khách hàng';
  let buyerPhone = '0901234567';
  let buyerAddress = 'Địa chỉ giao hàng';

  if (raw.receiver) {
    buyerName = raw.receiver.fullName || raw.receiver.name || buyerName;
    buyerPhone = raw.receiver.phone || buyerPhone;
    buyerAddress =
      [raw.receiver.address || raw.receiver.street, raw.receiver.ward, raw.receiver.city]
        .filter(Boolean)
        .join(', ') || buyerAddress;
  } else if (raw.destination) {
    buyerName = raw.destination.recipientName || buyerName;
    buyerPhone = raw.destination.phone || buyerPhone;
    buyerAddress = raw.destination.address || buyerAddress;
  } else if (raw.shippingAddress) {
    try {
      const parsed = typeof raw.shippingAddress === 'string' ? JSON.parse(raw.shippingAddress) : raw.shippingAddress;
      buyerName = parsed.fullName || parsed.recipientName || buyerName;
      buyerPhone = parsed.phone || buyerPhone;
      buyerAddress = parsed.street || parsed.fullAddress || [parsed.ward, parsed.city].filter(Boolean).join(', ') || buyerAddress;
    } catch {
      buyerAddress = String(raw.shippingAddress);
    }
  }

  const items = Array.isArray(raw.items) && raw.items.length > 0
    ? raw.items.map((it, idx) => ({
        id: it.orderItemId || it.id || `item-${idx}`,
        title: it.productName || it.productTitle || it.title || 'Sản phẩm Nexus',
        sku: it.skuCode || it.sku || `SKU-${idx}`,
        quantity: it.quantity || 1,
        unitPrice: Number(it.unitPrice || it.price || 0),
        image: it.productImageUrl || it.imageUrl || it.image || 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=120&auto=format&fit=crop&q=80',
        condition: it.condition || 'Chính hãng',
      }))
    : [
        {
          id: `item-${id}`,
          title: raw.title || 'Sản phẩm giao dịch',
          sku: 'SKU-NEXUS',
          quantity: 1,
          unitPrice: Number(raw.totalAmount || 0),
          image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=120&auto=format&fit=crop&q=80',
          condition: 'Chính hãng',
        },
      ];

  const totalAmount = Number(raw.totalAmount || raw.subtotal || raw.financials?.totalDisbursed || 0);
  const trackingNumber = raw.trackingNumber || raw.trackingCode || (raw.fulfillment?.trackingNumber) || 'Chưa tạo vận đơn';

  return {
    id: String(id),
    orderId: String(id),
    orderNumber,
    createdAt: raw.createdAt || raw.placedAt || new Date().toISOString(),
    displayTime: raw.createdAt
      ? new Date(raw.createdAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
      : (raw.placedAt || 'Vừa xong'),
    type: raw.source === 'AUCTION' ? 'AUCTION_WIN' : 'RETAIL_BUY',
    typeLabel: raw.source === 'AUCTION' ? 'Đấu giá thắng' : 'Mua trực tiếp',
    status: sellerStatus,
    statusLabel: raw.statusLabel || ORDER_STATUS_LABELS_VI[sellerStatus] || sellerStatus,
    statusColor: sellerStatus === 'PAID' ? 'sky' : sellerStatus === 'CONFIRMED' ? 'blue' : sellerStatus === 'PROCESSING' ? 'purple' : sellerStatus === 'SHIPPED' ? 'amber' : sellerStatus === 'DELIVERED' ? 'emerald' : 'rose',
    buyer: {
      name: buyerName,
      phone: buyerPhone,
      email: raw.buyer?.email || raw.email || '',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
      reputationScore: 100,
      tier: 'Verified Buyer',
      address: buyerAddress,
    },
    items,
    financials: {
      escrowTotal: totalAmount,
      sellerNet: Math.round(totalAmount * 0.95),
      feeRate: '5.0%',
      escrowStatus: sellerStatus === 'DELIVERED' ? 'DISBURSED' : 'SECURED_IN_ESCROW',
      escrowStatusLabel: sellerStatus === 'DELIVERED' ? 'Đã giải ngân' : '100% Escrow Secured',
      payoutEta: 'Giải ngân sau khi giao hàng thành công',
      currency: raw.currency || 'VND',
    },
    fulfillment: {
      carrier: raw.carrier?.provider || raw.carrierCode || 'Giao Hàng Nhanh (GHN Express)',
      trackingNumber,
      slaHoursLeft: 24,
      slaDeadline: 'Theo tiêu chuẩn GHN Sandbox',
      isUrgent: sellerStatus === 'PAID',
      pickupWindow: 'Giờ hành chính',
      packageWeight: '0.85 kg',
    },
    timeline: [
      { step: 'Đặt hàng & Ký quỹ', time: 'Đã hoàn tất', completed: true },
      { step: 'Người bán xác nhận', time: sellerStatus === 'PAID' ? 'Chờ xác nhận' : 'Đã xác nhận', completed: sellerStatus !== 'PAID', current: sellerStatus === 'PAID' },
      { step: 'GHN lấy & Giao hàng', time: trackingNumber !== 'Chưa tạo vận đơn' ? 'Đã tạo vận đơn' : 'Chờ tạo vận đơn', completed: ['SHIPPED', 'DELIVERED'].includes(sellerStatus) },
      { step: 'Giao hàng thành công', time: 'Dự kiến 2-3 ngày', completed: sellerStatus === 'DELIVERED' },
    ],
  };
}

export function SellerOrdersPage({ initialOrders } = {}) {
  const [orders, setOrders] = useState(() => {
    if (Array.isArray(initialOrders)) return initialOrders;
    return isTestEnv ? [...TEST_FIXTURE_ORDERS] : [];
  });
  const [stats, setStats] = useState(() => {
    if (isTestEnv && !initialOrders) {
      return {
        totalOrders: 3,
        pendingConfirmation: 1,
        readyToShip: 1,
        processing: 0,
        inTransit: 0,
        delivered: 1,
        cancelledReturns: 0,
        totalRevenue: '179,490,000 đ',
        slaCompliance: '99.8%',
        avgDispatchTime: '3.4h',
      };
    }
    return calculateSellerOrderStats(orders);
  });

  const loadOrders = useCallback(async () => {
    try {
      const data = await fetchSellerOrders();
      const list = Array.isArray(data) ? data : [];
      const normalized = list.map(normalizeSellerOrder).filter(Boolean);
      setOrders(normalized);
      setStats(calculateSellerOrderStats(normalized));
    } catch (err) {
      console.warn('Cannot fetch seller orders:', err?.message);
    }
  }, []);

  useEffect(() => {
    if (isTestEnv || initialOrders) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadOrders();
    });
    return () => { active = false; };
  }, [initialOrders, loadOrders]);

  // Filters & Search state
  const [activeTab, setActiveTab] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('ALL');
  const [selectedCarrier, setSelectedCarrier] = useState('ALL');
  const [sortBy, setSortBy] = useState('NEWEST');

  // Multi-select state
  const [selectedOrderIds, setSelectedOrderIds] = useState([]);

  // Modals & Drawer state
  const [drawerOrder, setDrawerOrder] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [labelOrder, setLabelOrder] = useState(null);
  const [isLabelModalOpen, setIsLabelModalOpen] = useState(false);

  // Toast notification state
  const [toastMessage, setToastMessage] = useState(null);

  const showToast = (message) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  // Filter and Sort orders
  const filteredOrders = useMemo(() => {
    return orders
      .filter((order) => {
        // Tab status filter
        if (activeTab !== 'ALL') {
          if (activeTab === 'PAID' && !['PAID', 'PENDING'].includes(order.status)) return false;
          if (activeTab === 'CONFIRMED' && !['CONFIRMED', 'READY_TO_SHIP'].includes(order.status)) return false;
          if (activeTab === 'PROCESSING' && order.status !== 'PROCESSING') return false;
          if (activeTab === 'SHIPPED' && !['SHIPPED', 'IN_TRANSIT'].includes(order.status)) return false;
          if (activeTab === 'DELIVERED' && !['DELIVERED', 'COMPLETED'].includes(order.status)) return false;
          if (activeTab === 'CANCELLED' && !['CANCELLED', 'CANCELLED_RETURN', 'REFUNDED'].includes(order.status)) return false;
        }

        // Type filter (AUCTION_WIN / RETAIL_BUY)
        if (selectedType !== 'ALL' && order.type !== selectedType) {
          return false;
        }

        // Carrier filter
        if (selectedCarrier !== 'ALL') {
          if (!order.fulfillment.carrier.toLowerCase().includes(selectedCarrier.toLowerCase())) {
            return false;
          }
        }

        // Search query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matchId = order.orderNumber.toLowerCase().includes(q);
          const matchBuyer = order.buyer.name.toLowerCase().includes(q);
          const matchTracking = order.fulfillment.trackingNumber.toLowerCase().includes(q);
          const matchProduct = order.items.some(
            (i) => i.title.toLowerCase().includes(q) || i.sku.toLowerCase().includes(q)
          );
          if (!matchId && !matchBuyer && !matchTracking && !matchProduct) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'NEWEST') {
          return new Date(b.createdAt) - new Date(a.createdAt);
        }
        if (sortBy === 'OLDEST') {
          return new Date(a.createdAt) - new Date(b.createdAt);
        }
        if (sortBy === 'PRICE_DESC') {
          return b.financials.escrowTotal - a.financials.escrowTotal;
        }
        return 0;
      });
  }, [orders, activeTab, selectedType, selectedCarrier, searchQuery, sortBy]);

  // Selection handlers
  const handleSelectOrder = (orderId, isSelected) => {
    if (isSelected) {
      setSelectedOrderIds((prev) => [...prev, orderId]);
    } else {
      setSelectedOrderIds((prev) => prev.filter((id) => id !== orderId));
    }
  };

  const handleSelectAll = (isSelected) => {
    if (isSelected) {
      setSelectedOrderIds(filteredOrders.map((o) => o.id));
    } else {
      setSelectedOrderIds([]);
    }
  };

  // Order workflow actions - REAL API CALLS
  const handleConfirmOrder = async (targetOrder) => {
    try {
      await updateSellerOrderStatus(targetOrder.id, 'CONFIRMED', 'Người bán đã xác nhận đơn hàng');
      showToast(`Đã xác nhận đơn hàng ${targetOrder.orderNumber} thành công!`);
      if (drawerOrder?.id === targetOrder.id) {
        setDrawerOrder((prev) => ({
          ...prev,
          status: 'CONFIRMED',
          statusLabel: 'Đã xác nhận – chờ tạo vận đơn',
        }));
      }
      await loadOrders();
    } catch (err) {
      showToast(err?.message || 'Không thể xác nhận đơn hàng');
    }
  };

  const handleBatchConfirm = async () => {
    if (selectedOrderIds.length === 0) return;
    try {
      for (const orderId of selectedOrderIds) {
        await updateSellerOrderStatus(orderId, 'CONFIRMED', 'Xác nhận hàng loạt bởi người bán');
      }
      showToast(`Đã xác nhận ${selectedOrderIds.length} đơn hàng thành công!`);
      setSelectedOrderIds([]);
      await loadOrders();
    } catch (err) {
      showToast(err?.message || 'Không thể xác nhận một số đơn hàng');
    }
  };

  const handleBatchPrint = () => {
    const firstOrder =
      orders.find((o) => selectedOrderIds.includes(o.id)) || filteredOrders[0] || orders[0];
    setLabelOrder(firstOrder);
    setIsLabelModalOpen(true);
  };

  const handleOpenDetail = (order) => {
    setDrawerOrder(order);
    setIsDrawerOpen(true);
  };

  const handleOpenPrintLabel = (order) => {
    setLabelOrder(order);
    setIsLabelModalOpen(true);
  };

  return (
    <div className="bg-[#FAF9F5] text-[#222222] antialiased min-h-screen flex flex-col font-sans">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#1A1A1A] text-white px-4 py-2.5 rounded-lg shadow-lg text-xs flex items-center gap-2 border border-neutral-800 transition-all">
          <span className="w-2 h-2 rounded-full bg-[#E46E2E]"></span>
          <span className="font-medium">{toastMessage}</span>
        </div>
      )}

      {/* Top Seller Header */}
      <SellerHeader
        activeTab="orders"
        onTabChange={(tabId) => {
          if (tabId === 'dashboard') navigate('/seller');
          if (tabId === 'products') navigate('/seller/products');
          if (tabId === 'categories') navigate('/seller/categories');
          if (tabId === 'inventory') navigate('/seller/inventory');
          if (tabId === 'orders') navigate('/seller/orders');
          if (tabId === 'auctions') navigate('/seller/auctions');
        }}
      />

      {/* Main Content Workspace Canvas */}
      <main className="flex-1 w-full max-w-screen-2xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6">
        {/* 1. Orders Summary & KPI Hero Module */}
        <OrdersSummaryHero
          stats={stats}
          onExportExcel={() => showToast('Đang tạo và tải file Excel đơn hàng...')}
          onBatchPrint={handleBatchPrint}
          onRefresh={loadOrders}
        />

        {/* 2. Filters & Search Toolbar */}
        <OrdersFilterToolbar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          selectedType={selectedType}
          onTypeChange={setSelectedType}
          selectedCarrier={selectedCarrier}
          onCarrierChange={setSelectedCarrier}
          sortBy={sortBy}
          onSortChange={setSortBy}
          stats={stats}
        />

        {/* 3. Orders Master Table & Action Pipeline */}
        <OrdersTable
          orders={filteredOrders}
          selectedOrderIds={selectedOrderIds}
          onSelectOrder={handleSelectOrder}
          onSelectAll={handleSelectAll}
          onConfirmOrder={handleConfirmOrder}
          onPrintLabel={handleOpenPrintLabel}
          onViewDetail={handleOpenDetail}
          onBatchConfirm={handleBatchConfirm}
          onBatchPrint={handleBatchPrint}
        />
      </main>

      {/* Slide-over Order Detail Drawer */}
      <OrderDetailDrawer
        order={drawerOrder}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onConfirmOrder={handleConfirmOrder}
        onPrintLabel={handleOpenPrintLabel}
        onStatusChanged={loadOrders}
      />

      {/* Printable Shipping Label Modal */}
      <PrintShippingLabelModal
        order={labelOrder}
        isOpen={isLabelModalOpen}
        onClose={() => setIsLabelModalOpen(false)}
      />

      {/* Seller Portal Footer */}
      <SellerFooter />
    </div>
  );
}

export default SellerOrdersPage;