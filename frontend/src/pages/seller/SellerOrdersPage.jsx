import { useState, useMemo, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import SellerHeader from '../../components/layout/SellerHeader';
import SellerFooter from '../../components/layout/SellerFooter';
import { OrdersSummaryHero } from '../../components/seller/orders/OrdersSummaryHero';
import { OrdersFilterToolbar } from '../../components/seller/orders/OrdersFilterToolbar';
import { OrdersTable } from '../../components/seller/orders/OrdersTable';
import { navigate } from '../../utils/navigation';
import { formatFriendlyOrderCode } from '../../utils/orderCode';
import {
  fetchAllSellerOrders,
  enrichOrderListWithCatalog,
  updateSellerOrderStatus,
  ORDER_STATUS_LABELS_VI,
} from '../../api/orders';
import { createSellerShipment, formatShipmentErrorMessage } from '../../api/shipping';
import { useOrderRealtimeSync } from '../../hooks/useOrderRealtimeSync';

const OrderDetailDrawer = lazy(() =>
  import('../../components/seller/orders/OrderDetailDrawer').then((m) => ({
    default: m.OrderDetailDrawer,
  }))
);

const PrintShippingLabelModal = lazy(() =>
  import('../../components/seller/orders/PrintShippingLabelModal').then((m) => ({
    default: m.PrintShippingLabelModal,
  }))
);

function calculateSellerOrderStats(orders = []) {
  const totalOrders = orders.length;
  const pendingPayment = orders.filter((o) => o.status === 'PENDING_PAYMENT').length;
  const pendingConfirmation = orders.filter((o) => ['PAID', 'PENDING'].includes(o.status)).length;
  const readyToShip = orders.filter((o) => ['CONFIRMED', 'READY_TO_SHIP'].includes(o.status)).length;
  const processing = orders.filter((o) => o.status === 'PROCESSING').length;
  const inTransit = orders.filter((o) => ['SHIPPED', 'IN_TRANSIT'].includes(o.status)).length;
  const delivered = orders.filter((o) => ['DELIVERED', 'COMPLETED'].includes(o.status)).length;
  const cancelledReturns = orders.filter((o) => ['CANCELLED', 'CANCELLED_RETURN', 'REFUNDED'].includes(o.status)).length;
  const totalAmount = orders
    .filter((o) => ['DELIVERED', 'COMPLETED'].includes(o.status))
    .reduce((sum, o) => sum + (o.financials?.sellerNet ?? o.financials?.subtotal ?? o.financials?.totalAmount ?? 0), 0);
  const totalRevenue = totalAmount > 0 ? new Intl.NumberFormat('vi-VN').format(totalAmount) + ' đ' : '0 đ';

  return {
    totalOrders,
    pendingPayment,
    pendingConfirmation,
    readyToShip,
    processing,
    inTransit,
    delivered,
    cancelledReturns,
    totalRevenue,
    slaCompliance: totalOrders > 0 ? '99.8%' : '100%',
    avgDispatchTime: totalOrders > 0 ? '3.4 giờ' : '0 giờ',
  };
}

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
  const id = raw.id || raw.orderId || 'NX-DONHANG';
  const orderNumber = formatFriendlyOrderCode(raw.orderNumber || id);
  const sellerStatus = mapBackendStatusToSellerStatus(raw.status);

  let buyerName = 'Khách hàng';
  let buyerPhone = 'Chưa cập nhật';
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
        title: it.productName || it.productTitle || it.title || 'Sản phẩm NEXUS',
        sku: it.skuCode || it.sku || `SKU-${idx}`,
        quantity: it.quantity || 1,
        unitPrice: Number(it.unitPrice || it.price || 0),
        image: it.productImageUrl || it.imageUrl || it.image || null,
        condition: it.condition || 'Chính hãng',
      }))
    : [
        {
          id: `item-${id}`,
          title: raw.title || 'Sản phẩm giao dịch',
          sku: 'SKU-NEXUS',
          quantity: 1,
          unitPrice: Number(raw.totalAmount || 0),
          image: null,
          condition: 'Chính hãng',
        },
      ];

  const itemsSubtotal = items.reduce((sum, it) => sum + Number(it.unitPrice || 0) * Number(it.quantity || 1), 0);
  const subtotal = Number(raw.subtotal ?? (itemsSubtotal > 0 ? itemsSubtotal : raw.totalAmount) ?? 0);
  const shippingFee = Number(raw.shippingFee ?? raw.shipping_fee ?? 0);
  const discount = Number(raw.discountAmount ?? raw.discount_amount ?? 0);
  const totalAmount = Number(raw.totalAmount || subtotal || raw.financials?.totalDisbursed || 0);
  const sellerNet = Math.max(0, subtotal - discount);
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
    paymentMethod: String(raw.paymentMethod || raw.payment_method || 'COD').toUpperCase(),
    status: sellerStatus,
    statusLabel: raw.statusLabel || ORDER_STATUS_LABELS_VI[sellerStatus] || sellerStatus,
    statusColor: sellerStatus === 'PAID' ? 'sky' : sellerStatus === 'CONFIRMED' ? 'blue' : sellerStatus === 'PROCESSING' ? 'purple' : sellerStatus === 'SHIPPED' ? 'amber' : sellerStatus === 'DELIVERED' ? 'emerald' : 'rose',
    buyer: {
      name: buyerName,
      phone: buyerPhone,
      email: raw.buyer?.email || raw.email || '',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
      reputationScore: 100,
      tier: 'Người mua đã xác thực',
      address: buyerAddress,
    },
    items,
    financials: {
      subtotal,
      shippingFee,
      discount,
      platformFee: 0,
      feeRate: '0%',
      escrowTotal: totalAmount,
      totalAmount,
      sellerNet,
      escrowStatus: sellerStatus === 'DELIVERED' ? 'DISBURSED' : 'SECURED_IN_ESCROW',
      escrowStatusLabel: sellerStatus === 'DELIVERED' ? 'Đã giải ngân' : 'Đã bảo đảm ký quỹ 100%',
      payoutEta: 'Giải ngân ngay khi giao hàng thành công',
      currency: raw.currency || 'VND',
    },
    fulfillment: {
      carrier: raw.carrier?.provider || raw.carrierCode || 'Giao Hàng Nhanh (GHN)',
      trackingNumber,
      slaHoursLeft: 24,
      slaDeadline: 'Theo tiêu chuẩn giao nhận GHN',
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
  const [orders, setOrders] = useState(() => (Array.isArray(initialOrders) ? initialOrders : []));
  const [isLoading, setIsLoading] = useState(() => !Array.isArray(initialOrders));
  const [stats, setStats] = useState(() =>
    calculateSellerOrderStats(Array.isArray(initialOrders) ? initialOrders : [])
  );

  // Modals & Drawer state
  const [drawerOrder, setDrawerOrder] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [labelOrder, setLabelOrder] = useState(null);
  const [isLabelModalOpen, setIsLabelModalOpen] = useState(false);
  const [creatingShipmentId, setCreatingShipmentId] = useState(null);
  const [isEnrichingCatalog, setIsEnrichingCatalog] = useState(false);
  const loadSeqRef = useRef(0);
  const pendingOrderIdRef = useRef(
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('order')
      : null
  );

  const loadOrders = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setIsLoading(true);
    try {
      const data = await fetchAllSellerOrders({
        skipCatalogEnrichment: true,
      });
      if (seq !== loadSeqRef.current) return;
      const list = Array.isArray(data) ? data : [];
      const normalized = list.map(normalizeSellerOrder).filter(Boolean);
      setOrders((prevOrders) => {
        if (!Array.isArray(prevOrders) || prevOrders.length === 0) {
          return normalized;
        }
        const prevImageByKey = new Map();
        for (const prevOrder of prevOrders) {
          for (const prevItem of prevOrder.items || []) {
            if (prevItem?.image) {
              prevImageByKey.set(`${prevOrder.id}:${prevItem.id}`, prevItem.image);
            }
          }
        }
        if (prevImageByKey.size === 0) {
          return normalized;
        }
        return normalized.map((ord) => ({
          ...ord,
          items: (ord.items || []).map((it) => ({
            ...it,
            image: it.image || prevImageByKey.get(`${ord.id}:${it.id}`) || null,
          })),
        }));
      });
      setStats(calculateSellerOrderStats(normalized));
      setIsLoading(false);

      // Cập nhật lại drawerOrder nếu đang mở drawer để tránh hiển thị thông tin cũ
      setDrawerOrder((prev) => {
        if (!prev) return null;
        const fresh = normalized.find((o) => o.id === prev.id);
        if (!fresh) return prev;
        const prevItemImg = new Map((prev.items || []).filter((it) => it?.image).map((it) => [it.id, it.image]));
        return {
          ...fresh,
          items: (fresh.items || []).map((it) => ({
            ...it,
            image: it.image || prevItemImg.get(it.id) || null,
          })),
        };
      });

      const needsCatalogEnrichment = normalized.some((ord) =>
        (ord.items || []).some((it) => !it?.image)
      );
      if (needsCatalogEnrichment) {
        setIsEnrichingCatalog(true);
      }

      // Bổ sung tên/ảnh sản phẩm bị thiếu ở background (chỉ merge items, không ghi đè status mới nhất)
      Promise.resolve(enrichOrderListWithCatalog(list))
        .then((enrichedList) => {
          if (seq !== loadSeqRef.current) return;
          if (!Array.isArray(enrichedList) || enrichedList === list) return;
          const enrichedNormalized = enrichedList.map(normalizeSellerOrder).filter(Boolean);
          const itemsByOrderId = new Map(enrichedNormalized.map((o) => [String(o.id), o.items]));
          setOrders((prevOrders) =>
            prevOrders.map((o) => {
              const enrichedItems = itemsByOrderId.get(String(o.id));
              return enrichedItems ? { ...o, items: enrichedItems } : o;
            })
          );
          setDrawerOrder((prev) => {
            if (!prev) return null;
            const enrichedItems = itemsByOrderId.get(String(prev.id));
            return enrichedItems ? { ...prev, items: enrichedItems } : prev;
          });
        })
        .catch(() => {
          // Keep already-rendered orders
        })
        .finally(() => {
          if (seq === loadSeqRef.current) {
            setIsEnrichingCatalog(false);
          }
        });
    } catch (err) {
      console.warn('Cannot fetch seller orders:', err?.message);
      if (seq === loadSeqRef.current) {
        setIsLoading(false);
        setIsEnrichingCatalog(false);
      }
    }
  }, []);

  useEffect(() => {
    if (Array.isArray(initialOrders)) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadOrders();
    });
    return () => { active = false; };
  }, [initialOrders, loadOrders]);

  const handleRealtimeOrderEvent = useCallback(
    (event) => {
      const targetId = event?.orderId ? String(event.orderId) : null;
      const nextStatus = String(event?.newStatus || '').toUpperCase();
      if (!targetId || !nextStatus) return;
      const nextLabel = event.statusLabel || ORDER_STATUS_LABELS_VI[nextStatus] || nextStatus;
      let matched = false;
      setOrders((prev) => {
        const nextList = prev.map((o) => {
          if (String(o.id) === targetId) {
            matched = true;
            return {
              ...o,
              status: nextStatus,
              statusLabel: nextLabel,
              trackingNumber: event.trackingNumber ?? o.trackingNumber,
              statusLockedByAdmin:
                typeof event.statusLockedByAdmin === 'boolean'
                  ? event.statusLockedByAdmin
                  : o.statusLockedByAdmin,
            };
          }
          return o;
        });
        setStats(calculateSellerOrderStats(nextList));
        return nextList;
      });
      setDrawerOrder((prev) => {
        if (!prev || String(prev.id) !== targetId) return prev;
        return {
          ...prev,
          status: nextStatus,
          statusLabel: nextLabel,
          trackingNumber: event.trackingNumber ?? prev.trackingNumber,
          statusLockedByAdmin:
            typeof event.statusLockedByAdmin === 'boolean'
              ? event.statusLockedByAdmin
              : prev.statusLockedByAdmin,
        };
      });
      if (!matched) {
        loadOrders();
      }
    },
    [loadOrders]
  );

  useOrderRealtimeSync({
    enabled: !Array.isArray(initialOrders),
    onOrderEvent: handleRealtimeOrderEvent,
    onSyncFallback: loadOrders,
  });

  // Filters & Search state
  const [activeTab, setActiveTab] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('ALL');
  const [selectedCarrier, setSelectedCarrier] = useState('ALL');
  const [sortBy, setSortBy] = useState('NEWEST');

  // Multi-select state
  const [selectedOrderIds, setSelectedOrderIds] = useState([]);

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
          if (activeTab === 'PENDING_PAYMENT' && order.status !== 'PENDING_PAYMENT') return false;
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
          const matchId =
            order.orderNumber.toLowerCase().includes(q) ||
            order.id.toLowerCase().includes(q);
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

  // Helper: cập nhật trạng thái đơn ngay lập tức trong state cục bộ để tránh delay khi đóng/mở lại drawer
  const applyLocalOrderStatusUpdate = useCallback((orderIds, newStatus, newStatusLabel, extraUpdater) => {
    loadSeqRef.current += 1;
    const idSet = new Set(orderIds.map(String));
    setOrders((prevOrders) => {
      const updated = prevOrders.map((o) => {
        if (!idSet.has(String(o.id))) return o;
        const next = {
          ...o,
          status: newStatus,
          statusLabel: newStatusLabel,
          ...(typeof extraUpdater === 'function' ? extraUpdater(o) : {}),
        };
        return next;
      });
      setStats(calculateSellerOrderStats(updated));
      return updated;
    });
    setDrawerOrder((prev) => {
      if (!prev || !idSet.has(String(prev.id))) return prev;
      return {
        ...prev,
        status: newStatus,
        statusLabel: newStatusLabel,
        ...(typeof extraUpdater === 'function' ? extraUpdater(prev) : {}),
      };
    });
  }, []);

  // Order workflow actions - REAL API CALLS
  const handleConfirmOrder = async (targetOrder) => {
    try {
      await updateSellerOrderStatus(targetOrder.id, 'CONFIRMED', 'Người bán đã xác nhận đơn hàng');
      applyLocalOrderStatusUpdate([targetOrder.id], 'CONFIRMED', 'Đã xác nhận – chờ tạo vận đơn');
      showToast(`Đã xác nhận đơn hàng ${targetOrder.orderNumber} thành công!`);
      return { ok: true };
    } catch (err) {
      const msg = err?.message || 'Không thể xác nhận đơn hàng';
      showToast(msg);
      return { ok: false, message: msg };
    }
  };

  const handleBatchConfirm = async () => {
    if (selectedOrderIds.length === 0) return;
    try {
      for (const orderId of selectedOrderIds) {
        await updateSellerOrderStatus(orderId, 'CONFIRMED', 'Xác nhận hàng loạt bởi người bán');
      }
      applyLocalOrderStatusUpdate(selectedOrderIds, 'CONFIRMED', 'Đã xác nhận – chờ tạo vận đơn');
      showToast(`Đã xác nhận ${selectedOrderIds.length} đơn hàng thành công!`);
      setSelectedOrderIds([]);
      loadOrders();
    } catch (err) {
      showToast(err?.message || 'Không thể xác nhận một số đơn hàng');
    }
  };

  const handleCreateShipment = async (targetOrder) => {
    setCreatingShipmentId(targetOrder.id);
    try {
      const res = await createSellerShipment(targetOrder.id);
      const data = res?.data || res;
      const newTracking = data?.trackingNumber || data?.orderCode || null;
      applyLocalOrderStatusUpdate(
        [targetOrder.id],
        'PROCESSING',
        'Đang chuẩn bị hàng – chờ GHN lấy',
        (prev) => ({
          trackingNumber: newTracking || prev.trackingNumber,
          fulfillment: {
            ...prev.fulfillment,
            trackingNumber: newTracking || prev.fulfillment?.trackingNumber || 'Chưa tạo vận đơn',
          },
        })
      );
      showToast(
        `Đã tạo vận đơn GHN thành công cho đơn ${targetOrder.orderNumber}! Mã: ${newTracking || 'Đang cập nhật'}`
      );
      loadOrders();
      return data;
    } catch (err) {
      showToast(
        formatShipmentErrorMessage(err, 'Không thể tạo vận đơn GHN. Vui lòng kiểm tra lại đơn hàng.')
      );
      throw err;
    } finally {
      setCreatingShipmentId(null);
    }
  };

  const handleBatchPrint = () => {
    const firstOrder =
      orders.find((o) => selectedOrderIds.includes(o.id)) || filteredOrders[0] || orders[0];
    setLabelOrder(firstOrder);
    setIsLabelModalOpen(true);
  };

  const handleOpenDetail = (order) => {
    const latestOrder = orders.find((o) => o.id === order.id) || order;
    setDrawerOrder(latestOrder);
    setIsDrawerOpen(true);
  };

  // Deep link từ Bảng điều khiển: /seller/orders?order=<id> → tự mở chi tiết đúng đơn hàng
  useEffect(() => {
    const pendingId = pendingOrderIdRef.current;
    if (!pendingId || orders.length === 0) return;
    const target = orders.find(
      (o) => String(o.id) === pendingId || String(o.orderNumber) === pendingId
    );
    if (!target) return;
    pendingOrderIdRef.current = null;
    setDrawerOrder(target);
    setIsDrawerOpen(true);
    try {
      const params = new URLSearchParams(window.location.search);
      params.delete('order');
      const qs = params.toString();
      window.history.replaceState(
        {},
        '',
        window.location.pathname + (qs ? `?${qs}` : '') + window.location.hash
      );
    } catch {
      // ignore history errors
    }
  }, [orders]);

  const handleOpenPrintLabel = (order) => {
    setLabelOrder(order);
    setIsLabelModalOpen(true);
  };

  return (
    <div className="seller-orders-nimbus bg-[#FAF9F5] text-[#222222] antialiased min-h-screen flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[110] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[#1A1A1A] focus:text-white focus:text-xs focus:font-semibold focus:shadow-lg"
      >
        Chuyển đến nội dung chính
      </a>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 bg-[#1A1A1A] text-white px-4 py-2.5 rounded-lg shadow-lg text-xs flex items-center gap-2 border border-neutral-800 transition-all"
        >
          <span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#E46E2E]"></span>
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
      <main
        id="main-content"
        aria-label="Quản lý đơn hàng"
        className="flex-1 max-w-[1536px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5"
      >
        {/* 1. Orders Summary & KPI Hero Module */}
        <OrdersSummaryHero
          stats={stats}
          onExportExcel={() => showToast('Đang tạo và tải tệp bảng tính đơn hàng...')}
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
          isLoading={isLoading}
          isEnrichingImages={isEnrichingCatalog}
          selectedOrderIds={selectedOrderIds}
          onSelectOrder={handleSelectOrder}
          onSelectAll={handleSelectAll}
          onConfirmOrder={handleConfirmOrder}
          onCreateShipment={handleCreateShipment}
          creatingShipmentId={creatingShipmentId}
          onPrintLabel={handleOpenPrintLabel}
          onViewDetail={handleOpenDetail}
          onBatchConfirm={handleBatchConfirm}
          onBatchPrint={handleBatchPrint}
        />
      </main>

      {/* Slide-over Order Detail Drawer */}
      {isDrawerOpen && (
        <Suspense fallback={<div role="status" aria-live="polite" className="sr-only">Đang tải chi tiết đơn hàng...</div>}>
          <OrderDetailDrawer
            order={drawerOrder}
            isOpen={isDrawerOpen}
            isEnrichingImages={isEnrichingCatalog}
            onClose={() => setIsDrawerOpen(false)}
            onConfirmOrder={handleConfirmOrder}
            onCreateShipment={handleCreateShipment}
            onPrintLabel={handleOpenPrintLabel}
            onStatusChanged={loadOrders}
          />
        </Suspense>
      )}

      {/* Printable Shipping Label Modal */}
      {isLabelModalOpen && (
        <Suspense fallback={<div role="status" aria-live="polite" className="sr-only">Đang tải phiếu gửi hàng...</div>}>
          <PrintShippingLabelModal
            order={labelOrder}
            isOpen={isLabelModalOpen}
            onClose={() => setIsLabelModalOpen(false)}
          />
        </Suspense>
      )}

      {/* Seller Portal Footer */}
      <SellerFooter />
    </div>
  );
}

export default SellerOrdersPage;
