import { Suspense, lazy, useState, useEffect, useMemo, useCallback } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { OrderCard } from '../../components/orders/history/OrderCard';
import { fetchOrders, cancelOrder, ORDER_STATUS_TABS, ORDER_STATUS_META } from '../../api/orders';
import { getMyBids } from '../../api/auction';
import { useOrderRealtimeSync } from '../../hooks/useOrderRealtimeSync';
import {
  useDispatch,
  useStore,
  isCacheFresh,
  ORDERS_TTL_MS,
  selectCachedOrdersForTab,
  setOrdersForTab,
  invalidateOrdersCache,
  AUCTION_TTL_MS,
  selectMyBidsCache,
  setMyBidsCacheEntry,
} from '../../store';
import {
  Button,
  Input,
  Tabs,
  TabsList,
  TabsTrigger,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Select,
  PaginationBar,
} from '../../components/ui';

const PersonalBidsHistoryPanel = lazy(() =>
  import('../../components/orders/history/PersonalBidsHistoryPanel').then((m) => ({
    default: m.PersonalBidsHistoryPanel,
  }))
);

const CHANNEL_FILTERS = [
  { id: 'ALL', label: 'Tất cả kênh' },
  { id: 'DIRECT', label: 'Mua trực tiếp' },
  { id: 'AUCTION_WIN', label: 'Đấu giá thắng' },
];

const CANCEL_REASON_OPTIONS = [
  { value: 'Tôi muốn thay đổi thông tin nhận hàng', label: 'Tôi muốn thay đổi thông tin nhận hàng' },
  { value: 'Tôi muốn đổi phương thức thanh toán', label: 'Tôi muốn đổi phương thức thanh toán' },
  { value: 'Tôi tìm thấy sản phẩm giá tốt hơn', label: 'Tôi tìm thấy sản phẩm giá tốt hơn' },
  { value: 'Tôi không có nhu cầu mua nữa', label: 'Tôi không có nhu cầu mua nữa' },
  { value: 'Khác', label: 'Khác' },
];

export const OrdersBidsHistoryPage = () => {
  const dispatch = useDispatch();
  const reduxStore = useStore();
  const [viewMode, setViewMode] = useState(() =>
    typeof window !== 'undefined' && window.location.pathname === '/bids' ? 'BIDS' : 'ORDERS'
  );
  const initialOrdersCache = selectCachedOrdersForTab(reduxStore?.getState(), 'ALL');
  const [orders, setOrders] = useState(() => initialOrdersCache?.items || []);
  const [loading, setLoading] = useState(() => !initialOrdersCache?.hasCached);
  const [error, setError] = useState(null);

  // Personal Bids state (GET /api/v1/users/me/bids)
  const [myBids, setMyBids] = useState([]);
  const [bidsLoading, setBidsLoading] = useState(false);
  const [bidsError, setBidsError] = useState(null);
  const [bidStatusTab, setBidStatusTab] = useState('ALL');
  const [bidPage, setBidPage] = useState(0);
  const [bidTotalPages, setBidTotalPages] = useState(1);

  // Filter & Search states
  const [activeTab, setActiveTab] = useState('ALL');
  const [channelFilter, setChannelFilter] = useState(() => {
    if (typeof window === 'undefined') return 'ALL';
    const param = new URLSearchParams(window.location.search).get('channel');
    return param === 'DIRECT' || param === 'AUCTION_WIN' ? param : 'ALL';
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersPageSize, setOrdersPageSize] = useState(10);

  // Cancel order modal state
  const [cancellingOrder, setCancellingOrder] = useState(null);
  const [cancelReason, setCancelReason] = useState('Tôi muốn thay đổi thông tin nhận hàng');
  const [isSubmittingCancel, setIsSubmittingCancel] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const reloadOrders = useCallback(async (options) => {
    const isSilent = options?.silent === true;
    if (!isSilent) {
      setLoading(true);
      setError(null);
    }
    try {
      const data = await fetchOrders({
        status: activeTab === 'ALL' || activeTab === 'REFUNDED' ? undefined : activeTab,
        limit: 50,
      });
      const rawList = Array.isArray(data) ? data : [];
      const list =
        activeTab === 'REFUNDED'
          ? rawList.filter((o) => o.status === 'REFUNDED' || Boolean(o.refundRequest))
          : rawList;
      setOrders(list);
      if (!isSilent) {
        setError(null);
      }
      dispatch(setOrdersForTab({ tab: activeTab, items: list }));
    } catch (err) {
      console.error('Error fetching orders:', err);
      if (!isSilent) {
        setError(err?.message || 'Không thể tải danh sách đơn hàng. Vui lòng thử lại sau.');
      }
    } finally {
      if (!isSilent) {
        setLoading(false);
      }
    }
  }, [activeTab, dispatch]);

  const silentReloadOrders = useCallback(() => reloadOrders({ silent: true }), [reloadOrders]);

  const handleRealtimeOrderEvent = useCallback(
    (event) => {
      const targetId = event?.orderId ? String(event.orderId) : null;
      const nextStatus = String(event?.newStatus || '').toUpperCase();
      if (!targetId || !nextStatus) return;
      const meta = ORDER_STATUS_META[nextStatus];
      let matched = false;
      setOrders((prev) =>
        prev.map((o) => {
          const oid = o?.id || o?.orderId;
          if (oid && String(oid) === targetId) {
            matched = true;
            return {
              ...o,
              status: nextStatus,
              statusLabel: event.statusLabel || meta?.label || o.statusLabel,
              statusTone: meta?.tone || o.statusTone,
              trackingNumber: event.trackingNumber ?? o.trackingNumber,
              statusLockedByAdmin:
                typeof event.statusLockedByAdmin === 'boolean'
                  ? event.statusLockedByAdmin
                  : o.statusLockedByAdmin,
              updatedAt: event.changedAt || o.updatedAt,
            };
          }
          return o;
        })
      );
      if (!matched) {
        silentReloadOrders();
      }
    },
    [silentReloadOrders]
  );

  useOrderRealtimeSync({
    enabled: viewMode === 'ORDERS',
    onOrderEvent: handleRealtimeOrderEvent,
    onSyncFallback: silentReloadOrders,
  });

  useEffect(() => {
    let active = true;
    const cached = selectCachedOrdersForTab(reduxStore?.getState(), activeTab);

    const loadTabOrders = async () => {
      if (cached?.hasCached) {
        await Promise.resolve();
        if (!active) return;
        setOrders(cached.items);
        setLoading(false);
        setError(null);
        if (isCacheFresh(cached.loadedAt, ORDERS_TTL_MS)) {
          return;
        }
      } else {
        setLoading(true);
      }

      try {
        const data = await fetchOrders({
          status: activeTab === 'ALL' || activeTab === 'REFUNDED' ? undefined : activeTab,
          limit: 50,
        });
        if (active) {
          const rawList = Array.isArray(data) ? data : [];
          const list =
            activeTab === 'REFUNDED'
              ? rawList.filter((o) => o.status === 'REFUNDED' || Boolean(o.refundRequest))
              : rawList;
          setOrders(list);
          setLoading(false);
          setError(null);
          dispatch(setOrdersForTab({ tab: activeTab, items: list }));
        }
      } catch (err) {
        if (active) {
          console.error('Error fetching orders:', err);
          if (!cached?.hasCached) {
            setError(err?.message || 'Không thể tải danh sách đơn hàng. Vui lòng thử lại sau.');
          }
          setLoading(false);
        }
      }
    };

    loadTabOrders();
    return () => {
      active = false;
    };
  }, [activeTab, dispatch, reduxStore]);

  const reloadMyBids = useCallback(async () => {
    setBidsLoading(true);
    setBidsError(null);
    try {
      const data = await getMyBids({
        status: bidStatusTab === 'ALL' ? undefined : bidStatusTab,
        page: bidPage,
        size: 10,
      });
      const items = Array.isArray(data?.items) ? data.items : [];
      const totalPages = Math.max(1, data?.totalPages ?? 1);
      setMyBids(items);
      setBidTotalPages(totalPages);
      dispatch(
        setMyBidsCacheEntry({
          key: `${bidStatusTab}:${bidPage}`,
          items,
          totalPages,
        })
      );
    } catch (err) {
      console.error('Error fetching my bids:', err);
      const msg =
        err?.status === 403
          ? 'Tài khoản hiện tại không có quyền xem lịch sử đặt giá cá nhân.'
          : err?.message || 'Không thể tải lịch sử đặt giá cá nhân.';
      setBidsError(msg);
    } finally {
      setBidsLoading(false);
    }
  }, [bidStatusTab, bidPage, dispatch]);

  useEffect(() => {
    if (viewMode !== 'BIDS') return undefined;
    let active = true;
    const bidCacheKey = `${bidStatusTab}:${bidPage}`;
    const cachedBids = selectMyBidsCache(reduxStore?.getState(), bidCacheKey);

    const fetchMyBids = async () => {
      if (cachedBids?.items) {
        await Promise.resolve();
        if (!active) return;
        setMyBids(cachedBids.items);
        setBidTotalPages(Math.max(1, cachedBids.totalPages ?? 1));
        setBidsLoading(false);
        setBidsError(null);
        if (isCacheFresh(cachedBids.loadedAt, AUCTION_TTL_MS)) {
          return;
        }
      } else {
        setBidsLoading(true);
      }
      setBidsError(null);
      try {
        const data = await getMyBids({
          status: bidStatusTab === 'ALL' ? undefined : bidStatusTab,
          page: bidPage,
          size: 10,
        });
        if (active) {
          const items = Array.isArray(data?.items) ? data.items : [];
          const totalPages = Math.max(1, data?.totalPages ?? 1);
          setMyBids(items);
          setBidTotalPages(totalPages);
          dispatch(
            setMyBidsCacheEntry({
              key: bidCacheKey,
              items,
              totalPages,
            })
          );
        }
      } catch (err) {
        if (active && !cachedBids?.items) {
          console.error('Error fetching my bids:', err);
          const msg =
            err?.status === 403
              ? 'Tài khoản hiện tại không có quyền xem lịch sử đặt giá cá nhân.'
              : err?.message || 'Không thể tải lịch sử đặt giá cá nhân.';
          setBidsError(msg);
        }
      } finally {
        if (active) {
          setBidsLoading(false);
        }
      }
    };

    fetchMyBids();
    return () => {
      active = false;
    };
  }, [viewMode, bidStatusTab, bidPage, dispatch, reduxStore]);

  const handleConfirmCancel = async () => {
    if (!cancellingOrder) return;
    setIsSubmittingCancel(true);
    try {
      await cancelOrder(cancellingOrder.id, cancelReason);
      dispatch(invalidateOrdersCache());
      showToast(`Đã hủy thành công đơn hàng #${cancellingOrder.orderNumber || cancellingOrder.id}`);
      setCancellingOrder(null);
      await reloadOrders();
    } catch (err) {
      showToast(`Lỗi hủy đơn: ${err?.message || 'Không thể hủy đơn hàng này.'}`);
    } finally {
      setIsSubmittingCancel(false);
    }
  };

  // Filter orders by channel + search term (Order Number, GHN Tracking Number, Product Name, SKU)
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      if (channelFilter !== 'ALL') {
        const type = order.orderType || (String(order.source || '').toUpperCase().includes('AUCTION') ? 'AUCTION_WIN' : 'DIRECT');
        if (type !== channelFilter) return false;
      }

      if (!searchTerm.trim()) return true;
      const q = searchTerm.trim().toLowerCase();
      const matchOrderNum = (order.orderNumber || order.id || '').toLowerCase().includes(q);
      const matchTracking = (
        order.trackingNumber ||
        order.carrier?.trackingCode ||
        order.fulfillment?.trackingNumber ||
        ''
      )
        .toLowerCase()
        .includes(q);
      const matchProduct = order.items?.some(
        (item) =>
          (item.title || '').toLowerCase().includes(q) ||
          (item.skuCode || '').toLowerCase().includes(q)
      );
      return matchOrderNum || matchTracking || matchProduct;
    });
  }, [orders, channelFilter, searchTerm]);

  const totalOrdersPages = Math.max(1, Math.ceil(filteredOrders.length / ordersPageSize));
  const safeOrdersPage = Math.min(ordersPage, totalOrdersPages);
  const paginatedOrders = useMemo(() => {
    const start = (safeOrdersPage - 1) * ordersPageSize;
    return filteredOrders.slice(start, start + ordersPageSize);
  }, [filteredOrders, safeOrdersPage, ordersPageSize]);

  return (
    <div className="font-nimbus bg-[#FAF9F5] text-[#222222] min-h-screen flex flex-col selection:bg-[#E46E2E]/20 selection:text-[#E46E2E]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-neutral-900 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Bỏ qua đến nội dung chính
      </a>
      {/* Top Application Bar */}
      <CatalogHeader />

      {/* Main Orders Container */}
      <main id="main-content" className="flex-grow w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
        {/* Toast Alert */}
        {toastMessage && (
          <div role="status" aria-live="polite" className="fixed bottom-6 right-6 z-50 bg-[#222222] text-white px-5 py-3.5 rounded-xl shadow-2xl flex items-center gap-2.5 text-xs font-medium animate-in fade-in slide-in-from-bottom-2">
            <span aria-hidden="true" className="material-symbols-outlined text-[#E46E2E] text-base">check_circle</span>
            <span>{toastMessage}</span>
          </div>
        )}

        {/* 1. Header Hero */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E5E0]">
          <div className="space-y-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#222222] tracking-tight">
              {viewMode === 'BIDS' ? 'Lịch sử đặt giá của tôi' : 'Đơn hàng của tôi'}
            </h1>
            <Tabs value={viewMode} onValueChange={setViewMode} className="w-auto">
              <TabsList className="bg-surface-container-low/95 border-line">
                <TabsTrigger value="ORDERS" className="text-xs font-bold">
                  Đơn hàng
                </TabsTrigger>
                <TabsTrigger value="BIDS" className="text-xs font-bold">
                  Lịch sử đặt giá
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={viewMode === 'BIDS' ? reloadMyBids : reloadOrders}
              disabled={viewMode === 'BIDS' ? bidsLoading : loading}
              className="gap-1.5 shadow-2xs font-semibold"
            >
              <span
                className={`material-symbols-outlined text-[16px] ${
                  (viewMode === 'BIDS' ? bidsLoading : loading) ? 'animate-spin' : ''
                }`}
              >
                refresh
              </span>
              <span>Làm mới</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.preventDefault();
                const target = viewMode === 'BIDS' ? '/auctions' : '/products';
                if (window.nexusNavigate) window.nexusNavigate(target);
                else window.location.assign(target);
              }}
              className="gap-1.5 shadow-2xs font-semibold"
            >
              <span className="material-symbols-outlined text-[16px]">
                {viewMode === 'BIDS' ? 'gavel' : 'storefront'}
              </span>
              <span>{viewMode === 'BIDS' ? 'Khám phá đấu giá' : 'Mua sắm tiếp'}</span>
            </Button>
          </div>
        </div>

        {viewMode === 'BIDS' ? (
          <Suspense
            fallback={
              <div className="py-12 text-center text-xs text-[#71717A]">
                Đang tải lịch sử đặt giá...
              </div>
            }
          >
            <PersonalBidsHistoryPanel
              myBids={myBids}
              bidsLoading={bidsLoading}
              bidsError={bidsError}
              bidStatusTab={bidStatusTab}
              bidPage={bidPage}
              bidTotalPages={bidTotalPages}
              onChangeStatusTab={(val) => {
                setBidStatusTab(val);
                setBidPage(0);
              }}
              onChangePage={setBidPage}
              onReload={reloadMyBids}
              onNavigate={(path) => {
                if (window.nexusNavigate) window.nexusNavigate(path);
                else window.location.assign(path);
              }}
            />
          </Suspense>
        ) : (
          <>

        {/* 2. 8-Lifecycle Status Filter Tabs */}
        <Tabs
          value={activeTab}
          onValueChange={(val) => {
            setActiveTab(val);
            setOrdersPage(1);
          }}
          className="w-full"
        >
          <TabsList className="w-full justify-start overflow-x-auto scrollbar-none pb-1 bg-surface-container-low/95 border-line">
            {ORDER_STATUS_TABS.map((tab) => (
              <TabsTrigger
                key={tab.id}
                value={tab.id}
                className="font-bold text-xs whitespace-nowrap"
              >
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {/* 3. Search Bar & Channel Filter Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-lg">
            <span aria-hidden="true" className="absolute inset-y-0 left-3.5 flex items-center pointer-events-none text-[#71717A]">
              <span className="material-symbols-outlined text-[18px]">search</span>
            </span>
            <Input
              type="text"
              aria-label="Tìm theo mã đơn hàng, mã vận đơn GHN, SKU hoặc tên sản phẩm"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setOrdersPage(1);
              }}
              placeholder="Tìm theo Mã đơn hàng, Mã vận đơn GHN, SKU hoặc Tên sản phẩm..."
              className="pl-10 pr-9 text-xs bg-white"
            />
            {searchTerm && (
              <button
                type="button"
                aria-label="Xóa từ khóa tìm kiếm"
                onClick={() => {
                  setSearchTerm('');
                  setOrdersPage(1);
                }}
                className="absolute inset-y-0 right-3 flex items-center text-[#A1A1AA] hover:text-[#222222] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E] rounded"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[16px]">close</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {CHANNEL_FILTERS.map((ch) => {
              const active = channelFilter === ch.id;
              return (
                <Button
                  key={ch.id}
                  type="button"
                  variant={active ? 'default' : 'outline'}
                  size="sm"
                  aria-pressed={active}
                  onClick={() => {
                    setChannelFilter(ch.id);
                    setOrdersPage(1);
                  }}
                  className={`h-auto px-3 py-1.5 rounded-xl text-xs font-bold ${
                    active ? 'shadow-2xs' : 'bg-white text-[#52525B]'
                  }`}
                >
                  {ch.label}
                </Button>
              );
            })}
          </div>
        </div>

        {/* 4. Orders List or States */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="bg-white border border-[#E5E5E0] rounded-2xl p-6 shadow-xs animate-pulse space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div className="h-4 bg-neutral-200 rounded w-1/4" />
                  <div className="h-6 bg-neutral-200 rounded-full w-24" />
                </div>
                <div className="h-20 bg-neutral-100 rounded-xl" />
                <div className="flex justify-between items-center pt-2">
                  <div className="h-4 bg-neutral-200 rounded w-1/3" />
                  <div className="h-8 bg-neutral-200 rounded-xl w-28" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="bg-white border border-rose-200 rounded-2xl p-10 text-center space-y-3">
            <span className="material-symbols-outlined text-4xl text-rose-500">error_outline</span>
            <h3 className="text-base font-bold text-[#222222]">Không thể tải danh sách đơn hàng</h3>
            <p className="text-xs text-[#71717A] max-w-md mx-auto">{error}</p>
            <Button
              variant="brand"
              size="sm"
              onClick={reloadOrders}
              className="mt-2"
            >
              Thử lại
            </Button>
          </div>
        ) : filteredOrders.length > 0 ? (
          <div className="space-y-5">
            {paginatedOrders.map((order) => (
              <OrderCard
                key={order.id || order.orderNumber}
                order={order}
                onCancelOrder={(ord) => setCancellingOrder(ord)}
                onCopyTracking={(code) => showToast(`Đã sao chép mã vận đơn GHN: ${code}`)}
              />
            ))}
            <div className="rounded-2xl border border-[#E5E5E0] bg-white overflow-hidden">
              <PaginationBar
                currentPage={safeOrdersPage}
                totalPages={totalOrdersPages}
                totalItems={filteredOrders.length}
                pageSize={ordersPageSize}
                pageSizeOptions={[5, 10, 20, 50]}
                onPageChange={setOrdersPage}
                onPageSizeChange={(nextSize) => {
                  setOrdersPageSize(nextSize);
                  setOrdersPage(1);
                }}
                itemLabel="đơn hàng"
                ariaLabel="Phân trang danh sách đơn hàng"
                className="border-t-0"
              />
            </div>
          </div>
        ) : (
          <div className="bg-white border border-[#E5E5E0] rounded-2xl p-12 text-center space-y-4 shadow-xs">
            <div className="w-16 h-16 rounded-full bg-neutral-100 text-[#71717A] flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-3xl">receipt_long</span>
            </div>
            <h3 className="text-base font-bold text-[#222222]">Chưa có đơn hàng nào</h3>
            <p className="text-xs text-[#71717A] max-w-sm mx-auto leading-relaxed">
              {searchTerm || channelFilter !== 'ALL'
                ? 'Không tìm thấy đơn hàng nào phù hợp với bộ lọc hoặc từ khóa tìm kiếm của bạn.'
                : 'Bạn chưa có đơn hàng nào ở mục này. Hãy khám phá và mua sắm các sản phẩm chính hãng ngay!'}
            </p>
            <div className="pt-2">
              <Button
                variant="brand"
                size="sm"
                onClick={(e) => {
                  e.preventDefault();
                  if (window.nexusNavigate) window.nexusNavigate('/products');
                  else window.location.assign('/products');
                }}
                className="gap-1.5 shadow-xs"
              >
                <span className="material-symbols-outlined text-[16px]">shopping_bag</span>
                <span>Khám phá sản phẩm ngay</span>
              </Button>
            </div>
          </div>
        )}
          </>
        )}
      </main>

      {/* Cancel Order Confirmation Modal */}
      <Dialog open={Boolean(cancellingOrder)} onOpenChange={(open) => !open && setCancellingOrder(null)}>
        <DialogContent onClose={() => setCancellingOrder(null)} size="sm" className="space-y-4 font-nimbus">
          <DialogHeader className="pb-3 border-b border-[#E5E5E0]">
            <DialogTitle className="text-sm font-bold text-[#222222] flex items-center gap-2">
              <span aria-hidden="true" className="material-symbols-outlined text-rose-600 text-lg">cancel</span>
              <span>Hủy đơn hàng #{cancellingOrder?.orderNumber || cancellingOrder?.id}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-[#71717A] leading-relaxed pt-1">
              Bạn có chắc chắn muốn hủy đơn hàng này không? Nếu đơn hàng đã thanh toán trực tuyến, khoản tiền ký quỹ sẽ được đối soát hoàn trả tự động.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5 py-1">
            <label htmlFor="cancel-reason-select" className="text-xs font-semibold text-[#222222] block">
              Lý do hủy đơn:
            </label>
            <Select
              id="cancel-reason-select"
              value={cancelReason}
              onValueChange={setCancelReason}
              ariaLabel="Lý do hủy đơn"
              searchable={false}
              options={CANCEL_REASON_OPTIONS}
            />
          </div>

          <DialogFooter className="pt-3 border-t border-[#E5E5E0] flex items-center justify-end gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCancellingOrder(null)}
              className="text-xs"
            >
              Quay lại
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={isSubmittingCancel}
              onClick={handleConfirmCancel}
              className="text-xs font-bold gap-1.5"
            >
              {isSubmittingCancel ? (
                <>
                  <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                  <span>Đang hủy...</span>
                </>
              ) : (
                <span>Xác nhận hủy</span>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Footer */}
      <CatalogFooter />
    </div>
  );
};

export default OrdersBidsHistoryPage;
