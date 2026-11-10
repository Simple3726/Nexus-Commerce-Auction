import { useState, useEffect, useMemo, useCallback } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { OrderCard } from '../../components/orders/history/OrderCard';
import { fetchOrders, cancelOrder, ORDER_STATUS_TABS } from '../../api/orders';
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
} from '../../components/ui';

const CHANNEL_FILTERS = [
  { id: 'ALL', label: 'Tất cả kênh' },
  { id: 'DIRECT', label: 'Mua trực tiếp' },
  { id: 'AUCTION_WIN', label: 'Đấu giá thắng' },
];

export const OrdersBidsHistoryPage = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filter & Search states
  const [activeTab, setActiveTab] = useState('ALL');
  const [channelFilter, setChannelFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Cancel order modal state
  const [cancellingOrder, setCancellingOrder] = useState(null);
  const [cancelReason, setCancelReason] = useState('Tôi muốn thay đổi thông tin nhận hàng');
  const [isSubmittingCancel, setIsSubmittingCancel] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  const reloadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOrders({
        status: activeTab === 'ALL' ? undefined : activeTab,
        limit: 50,
      });
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error fetching orders:', err);
      setError(err?.message || 'Không thể tải danh sách đơn hàng. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    let active = true;
    fetchOrders({
      status: activeTab === 'ALL' ? undefined : activeTab,
      limit: 50,
    })
      .then((data) => {
        if (active) {
          setOrders(Array.isArray(data) ? data : []);
          setLoading(false);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          console.error('Error fetching orders:', err);
          setError(err?.message || 'Không thể tải danh sách đơn hàng. Vui lòng thử lại sau.');
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [activeTab]);

  const handleConfirmCancel = async () => {
    if (!cancellingOrder) return;
    setIsSubmittingCancel(true);
    try {
      await cancelOrder(cancellingOrder.id, cancelReason);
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

  return (
    <div className="bg-[#FAF9F5] text-[#222222] min-h-screen flex flex-col font-sans selection:bg-[#E46E2E]/20 selection:text-[#E46E2E]">
      {/* Top Application Bar */}
      <CatalogHeader cartCount={0} />

      {/* Main Orders Container */}
      <main className="flex-grow w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
        {/* Toast Alert */}
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 bg-[#222222] text-white px-5 py-3.5 rounded-xl shadow-2xl flex items-center gap-2.5 text-xs font-medium animate-in fade-in slide-in-from-bottom-2">
            <span className="material-symbols-outlined text-[#E46E2E] text-base">check_circle</span>
            <span>{toastMessage}</span>
          </div>
        )}

        {/* 1. Header Hero */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E5E0]">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#222222] tracking-tight">
              Đơn hàng của tôi
            </h1>
            <p className="text-xs text-[#71717A] mt-1">
              Theo dõi vòng đời xử lý đơn hàng, mã vận đơn Giao Hàng Nhanh (GHN) và bảo chứng ký quỹ NEXUS Escrow.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={reloadOrders}
              disabled={loading}
              className="gap-1.5 shadow-2xs font-semibold"
            >
              <span className={`material-symbols-outlined text-[16px] ${loading ? 'animate-spin' : ''}`}>
                refresh
              </span>
              <span>Làm mới</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.preventDefault();
                if (window.nexusNavigate) window.nexusNavigate('/products');
                else window.location.assign('/products');
              }}
              className="gap-1.5 shadow-2xs font-semibold"
            >
              <span className="material-symbols-outlined text-[16px]">storefront</span>
              <span>Mua sắm tiếp</span>
            </Button>
          </div>
        </div>

        {/* 2. 8-Lifecycle Status Filter Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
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
            <span className="absolute inset-y-0 left-3.5 flex items-center pointer-events-none text-[#71717A]">
              <span className="material-symbols-outlined text-[18px]">search</span>
            </span>
            <Input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm theo Mã đơn hàng, Mã vận đơn GHN, SKU hoặc Tên sản phẩm..."
              className="pl-10 pr-9 text-xs bg-white"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute inset-y-0 right-3 flex items-center text-[#A1A1AA] hover:text-[#222222] cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {CHANNEL_FILTERS.map((ch) => {
              const active = channelFilter === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setChannelFilter(ch.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                    active
                      ? 'bg-[#222222] text-white border-[#222222] shadow-2xs'
                      : 'bg-white text-[#52525B] border-[#E5E5E0] hover:border-neutral-300'
                  }`}
                >
                  {ch.label}
                </button>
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
            {filteredOrders.map((order) => (
              <OrderCard
                key={order.id || order.orderNumber}
                order={order}
                onCancelOrder={(ord) => setCancellingOrder(ord)}
                onCopyTracking={(code) => showToast(`Đã sao chép mã vận đơn GHN: ${code}`)}
              />
            ))}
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
      </main>

      {/* Cancel Order Confirmation Modal */}
      <Dialog open={Boolean(cancellingOrder)} onOpenChange={(open) => !open && setCancellingOrder(null)}>
        <DialogContent onClose={() => setCancellingOrder(null)} size="sm" className="space-y-4 font-sans">
          <DialogHeader className="pb-3 border-b border-[#E5E5E0]">
            <DialogTitle className="text-sm font-bold text-[#222222] flex items-center gap-2">
              <span className="material-symbols-outlined text-rose-600 text-lg">cancel</span>
              <span>Hủy đơn hàng #{cancellingOrder?.orderNumber || cancellingOrder?.id}</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-[#71717A] leading-relaxed pt-1">
              Bạn có chắc chắn muốn hủy đơn hàng này không? Nếu đơn hàng đã thanh toán trực tuyến, khoản tiền ký quỹ sẽ được đối soát hoàn trả tự động.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5 py-1">
            <label className="text-xs font-semibold text-[#222222] block">
              Lý do hủy đơn:
            </label>
            <select
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full p-2.5 bg-white border border-[#E5E5E0] rounded-xl text-xs text-[#222222] focus:outline-hidden focus:border-[#E46E2E]"
            >
              <option value="Tôi muốn thay đổi thông tin nhận hàng">Tôi muốn thay đổi thông tin nhận hàng</option>
              <option value="Tôi muốn đổi phương thức thanh toán">Tôi muốn đổi phương thức thanh toán</option>
              <option value="Tôi tìm thấy sản phẩm giá tốt hơn">Tôi tìm thấy sản phẩm giá tốt hơn</option>
              <option value="Tôi không có nhu cầu mua nữa">Tôi không có nhu cầu mua nữa</option>
              <option value="Khác">Khác</option>
            </select>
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
