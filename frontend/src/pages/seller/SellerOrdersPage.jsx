import { useState, useMemo } from 'react';
import SellerHeader from '../../components/layout/SellerHeader';
import SellerFooter from '../../components/layout/SellerFooter';
import { OrdersSummaryHero } from '../../components/seller/orders/OrdersSummaryHero';
import { OrdersFilterToolbar } from '../../components/seller/orders/OrdersFilterToolbar';
import { OrdersTable } from '../../components/seller/orders/OrdersTable';
import { OrderDetailDrawer } from '../../components/seller/orders/OrderDetailDrawer';
import { PrintShippingLabelModal } from '../../components/seller/orders/PrintShippingLabelModal';
import { MOCK_SELLER_ORDERS, MOCK_SELLER_ORDER_STATS } from '../../data/mockSellerOrders';
import { navigate } from '../../utils/navigation';

export function SellerOrdersPage() {
  const [orders, setOrders] = useState(MOCK_SELLER_ORDERS);
  const [stats, setStats] = useState(MOCK_SELLER_ORDER_STATS);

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
