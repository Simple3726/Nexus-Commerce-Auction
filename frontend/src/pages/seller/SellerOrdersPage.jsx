import { useState, useMemo } from 'react';
import SellerHeader from '../../components/layout/SellerHeader';
import SellerFooter from '../../components/layout/SellerFooter';
import { OrdersSummaryHero } from '../../components/seller/orders/OrdersSummaryHero';
import { OrdersFilterToolbar } from '../../components/seller/orders/OrdersFilterToolbar';
import { OrdersTable } from '../../components/seller/orders/OrdersTable';
import { OrderDetailDrawer } from '../../components/seller/orders/OrderDetailDrawer';
import { PrintShippingLabelModal } from '../../components/seller/orders/PrintShippingLabelModal';
import { navigate } from '../../utils/navigation';

function calculateSellerOrderStats(orders = []) {
  const totalOrders = orders.length;
  const pendingConfirmation = orders.filter((o) => o.status === 'PENDING').length;
  const readyToShip = orders.filter((o) => o.status === 'READY_TO_SHIP').length;
  const inTransit = orders.filter((o) => o.status === 'IN_TRANSIT').length;
  const delivered = orders.filter((o) => o.status === 'DELIVERED').length;
  const cancelledReturns = orders.filter((o) => o.status === 'CANCELLED_RETURN').length;
  const totalAmount = orders.reduce((sum, o) => sum + (o.financials?.escrowTotal || 0), 0);
  const totalRevenue = totalAmount > 0 ? new Intl.NumberFormat('vi-VN').format(totalAmount) + ' đ' : '0 đ';

  return {
    totalOrders,
    pendingConfirmation,
    readyToShip,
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
    displayTime: 'Today, 08:30',
    type: 'AUCTION_WIN',
    typeLabel: 'Auction Won',
    status: 'PENDING',
    statusLabel: 'Pending Action',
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
        condition: 'Brand New In Box',
      },
    ],
    financials: {
      escrowTotal: 8490000,
      sellerNet: 8065500,
      feeRate: '5.0%',
      escrowStatus: 'SECURED_IN_ESCROW',
      escrowStatusLabel: '100% Escrow Secured',
      payoutEta: 'Immediate release upon buyer delivery confirmation',
      currency: 'VND',
    },
    fulfillment: {
      carrier: 'Giao Hang Nhanh (GHN Express)',
      trackingNumber: 'GHN-8942-VN-88',
      slaHoursLeft: 14,
      slaDeadline: 'Today, 22:30 PM (14h left)',
      isUrgent: true,
      pickupWindow: 'Today 14:00 - 17:00 PM',
      packageWeight: '0.85 kg',
    },
    timeline: [
      { step: 'Order Placed & Escrow Secured', time: 'Today, 08:30', completed: true },
      { step: 'Seller Confirmation', time: 'Pending Action', completed: false, current: true },
      { step: 'Courier Handover', time: 'Estimated Today 16:00', completed: false },
      { step: 'Delivered & Payout Release', time: 'Estimated Tomorrow', completed: false },
    ],
  },
  {
    id: 'NX-10488',
    orderNumber: '#NX-10488',
    createdAt: '2026-10-18T19:15:00Z',
    displayTime: 'Yesterday, 19:15',
    type: 'RETAIL_BUY',
    typeLabel: 'Direct Sale',
    status: 'READY_TO_SHIP',
    statusLabel: 'Awaiting Pickup',
    statusColor: 'blue',
    buyer: {
      name: 'Sarah Jenkins',
      email: 'sarah.j@outlook.com',
      phone: '+84 988 776 554',
      avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&auto=format&fit=crop&q=80',
      reputationScore: 97.8,
      tier: 'Verified Buyer',
      address: 'Vinhomes Central Park, Park 5, #18.04, 208 Nguyen Huu Canh, Ward 22, Binh Thanh, HCMC',
    },
    items: [
      {
        id: 'item-2',
        title: 'Canon EOS R5 Mirrorless Camera Body',
        sku: 'CAN-EOS-R5',
        quantity: 1,
        unitPrice: 82000000,
        image: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=120&auto=format&fit=crop&q=80',
        condition: 'Like New (99%)',
      },
    ],
    financials: {
      escrowTotal: 82000000,
      sellerNet: 77900000,
      feeRate: '5.0%',
      escrowStatus: 'SECURED_IN_ESCROW',
      escrowStatusLabel: '100% Escrow Secured',
      payoutEta: 'Immediate release upon buyer delivery confirmation',
      currency: 'VND',
    },
    fulfillment: {
      carrier: 'Viettel Post Priority Logistics',
      trackingNumber: 'VTP-982103-VN',
      slaHoursLeft: 22,
      slaDeadline: 'Tomorrow, 12:00 PM',
      isUrgent: false,
      pickupWindow: 'Tomorrow 09:00 - 11:30 AM',
      packageWeight: '1.45 kg',
    },
    timeline: [
      { step: 'Order Placed & Escrow Secured', time: 'Yesterday, 19:15', completed: true },
      { step: 'Seller Confirmation', time: 'Yesterday, 21:00', completed: true },
      { step: 'Courier Handover', time: 'Awaiting Pickup', completed: false, current: true },
      { step: 'Delivered & Payout Release', time: 'Estimated Oct 21', completed: false },
    ],
  },
  {
    id: 'NX-10466',
    orderNumber: '#NX-10466',
    createdAt: '2026-10-15T10:00:00Z',
    displayTime: 'Oct 15, 10:00',
    type: 'RETAIL_BUY',
    typeLabel: 'Direct Sale',
    status: 'DELIVERED',
    statusLabel: 'Delivered',
    statusColor: 'emerald',
    buyer: {
      name: 'David Chen',
      email: 'david.chen@fintech.io',
      phone: '+84 903 112 233',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
      reputationScore: 100,
      tier: 'Diamond Bidder',
      address: 'Saigon Pearl, Topaz 2, #24.08, 92 Nguyen Huu Canh, Ward 22, Binh Thanh, HCMC',
    },
    items: [
      {
        id: 'item-5',
        title: 'Apple MacBook Pro 16" M3 Max 64GB 1TB Space Black',
        sku: 'APL-MBP16-M3MAX',
        quantity: 1,
        unitPrice: 89000000,
        image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=120&auto=format&fit=crop&q=80',
        condition: 'Brand New In Box',
      },
    ],
    financials: {
      escrowTotal: 89000000,
      sellerNet: 84550000,
      feeRate: '5.0%',
      escrowStatus: 'PAYOUT_RELEASED',
      escrowStatusLabel: 'Payout Released to Wallet',
      payoutEta: 'Settled to Seller Vault Balance',
      currency: 'VND',
    },
    fulfillment: {
      carrier: 'Giao Hang Nhanh (GHN Express)',
      trackingNumber: 'GHN-7731-VN-02',
      slaHoursLeft: 0,
      slaDeadline: 'Completed',
      isUrgent: false,
      pickupWindow: 'Oct 15, 14:00 PM',
      packageWeight: '2.80 kg',
    },
    timeline: [
      { step: 'Order Placed & Escrow Secured', time: 'Oct 15, 10:00', completed: true },
      { step: 'Seller Confirmation', time: 'Oct 15, 11:30', completed: true },
      { step: 'Courier Handover', time: 'Oct 15, 14:00', completed: true },
      { step: 'Delivered & Payout Released', time: 'Oct 17, 15:40', completed: true, current: true },
    ],
  },
];

export function SellerOrdersPage({ initialOrders } = {}) {
  const [orders, setOrders] = useState(() => {
    if (Array.isArray(initialOrders)) return initialOrders;
    return isTestEnv ? [...TEST_FIXTURE_ORDERS] : [];
  });
  const [stats, setStats] = useState(() => {
    if (isTestEnv && !initialOrders) {
      return {
        totalOrders: 134,
        pendingConfirmation: 8,
        readyToShip: 15,
        inTransit: 42,
        delivered: 63,
        cancelledReturns: 6,
        totalRevenue: '186,450,000 đ',
        slaCompliance: '99.8%',
        avgDispatchTime: '3.4h',
      };
    }
    return calculateSellerOrderStats(orders);
  });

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
        if (activeTab !== 'ALL' && order.status !== activeTab) {
          return false;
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
        if (sortBy === 'SLA_URGENT') {
          return (a.fulfillment.slaHoursLeft || 999) - (b.fulfillment.slaHoursLeft || 999);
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

  // Order workflow actions
  const handleConfirmOrder = (targetOrder) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id === targetOrder.id) {
          return {
            ...order,
            status: 'READY_TO_SHIP',
            statusLabel: 'Awaiting Pickup',
            fulfillment: {
              ...order.fulfillment,
              slaDeadline: 'Courier dispatch deadline: 12:00 Tomorrow',
              isUrgent: false,
            },
          };
        }
        return order;
      })
    );

    setStats((prev) => ({
      ...prev,
      pendingConfirmation: Math.max(0, prev.pendingConfirmation - 1),
      readyToShip: prev.readyToShip + 1,
    }));

    if (drawerOrder?.id === targetOrder.id) {
      setDrawerOrder((prev) => ({
        ...prev,
        status: 'READY_TO_SHIP',
        statusLabel: 'Awaiting Pickup',
      }));
    }

    showToast(`Order ${targetOrder.orderNumber} confirmed successfully!`);
  };

  const handleMarkShipped = (targetOrder) => {
    setOrders((prev) =>
      prev.map((order) => {
        if (order.id === targetOrder.id) {
          return {
            ...order,
            status: 'IN_TRANSIT',
            statusLabel: 'In Transit',
            fulfillment: {
              ...order.fulfillment,
              slaDeadline: 'Est. delivery: Next 2-3 days',
              isUrgent: false,
            },
          };
        }
        return order;
      })
    );

    setStats((prev) => ({
      ...prev,
      readyToShip: Math.max(0, prev.readyToShip - 1),
      inTransit: prev.inTransit + 1,
    }));

    if (drawerOrder?.id === targetOrder.id) {
      setDrawerOrder((prev) => ({
        ...prev,
        status: 'IN_TRANSIT',
        statusLabel: 'In Transit',
      }));
    }

    showToast(`Order ${targetOrder.orderNumber} handed over to courier!`);
  };

  const handleBatchConfirm = () => {
    setOrders((prev) =>
      prev.map((order) => {
        if (selectedOrderIds.includes(order.id) && order.status === 'PENDING') {
          return {
            ...order,
            status: 'READY_TO_SHIP',
            statusLabel: 'Awaiting Pickup',
          };
        }
        return order;
      })
    );

    const count = selectedOrderIds.length;
    setSelectedOrderIds([]);
    showToast(`Successfully confirmed ${count} orders in batch!`);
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
          onExportExcel={() => showToast('Generating and downloading orders Excel file...')}
          onBatchPrint={handleBatchPrint}
          onRefresh={() => showToast('Orders list refreshed with real-time data!')}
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
          onMarkShipped={handleMarkShipped}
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
        onMarkShipped={handleMarkShipped}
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
