import { useState, useEffect, useMemo, useCallback } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { OrderCard } from '../../components/orders/history/OrderCard';
import { fetchOrders, cancelOrder, ORDER_STATUS_TABS } from '../../api/orders';

export const OrdersBidsHistoryPage = () => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filter & Search states
  const [activeTab, setActiveTab] = useState('ALL');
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

  // Filter orders by search term locally
  const filteredOrders = useMemo(() => {
    if (!searchTerm.trim()) return orders;
    const q = searchTerm.toLowerCase();
    return orders.filter((order) => {
      const matchOrderNum = (order.orderNumber || order.id || '').toLowerCase().includes(q);
      const matchProduct = order.items?.some((item) =>
        (item.title || '').toLowerCase().includes(q) ||
        (item.skuCode || '').toLowerCase().includes(q)
      );
      return matchOrderNum || matchProduct;
    });
  }, [orders, searchTerm]);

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
              Quản lý và theo dõi trạng thái các đơn hàng đã mua trên NEXUS Marketplace.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <a
              href="/products"
              onClick={(e) => {
                e.preventDefault();
                if (window.nexusNavigate) window.nexusNavigate('/products');
                else window.location.assign('/products');
              }}
              className="px-4 py-2 bg-white hover:bg-neutral-50 border border-[#E5E5E0] text-xs font-semibold text-[#222222] rounded-xl flex items-center gap-1.5 transition-colors shadow-2xs"
            >
              <span className="material-symbols-outlined text-[16px]">storefront</span>
              <span>Mua sắm tiếp</span>
            </a>
          </div>
        </div>

        {/* 2. Status Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none border-b border-[#E5E5E0]">
          {ORDER_STATUS_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 text-xs font-bold rounded-xl whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#E46E2E] text-white shadow-xs'
                    : 'bg-white text-[#71717A] hover:text-[#222222] hover:bg-neutral-100/60 border border-[#E5E5E0]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* 3. Search Bar */}
        <div className="relative max-w-md">
          <span className="absolute inset-y-0 left-3.5 flex items-center pointer-events-none text-[#71717A]">
            <span className="material-symbols-outlined text-[18px]">search</span>
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo Mã đơn hàng hoặc Tên sản phẩm..."
            className="w-full pl-10 pr-4 py-2 bg-white border border-[#E5E5E0] rounded-xl text-xs text-[#222222] placeholder:text-[#A1A1AA] focus:outline-hidden focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E]/30 transition-all"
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
            <button
              type="button"
              onClick={reloadOrders}
              className="px-4 py-2 bg-[#E46E2E] hover:bg-[#d05c1e] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        ) : filteredOrders.length > 0 ? (
          <div className="space-y-5">
            {filteredOrders.map((order) => (
              <OrderCard
                key={order.id || order.orderNumber}
                order={order}
                onCancelOrder={(ord) => setCancellingOrder(ord)}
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
              {searchTerm
                ? 'Không tìm thấy đơn hàng nào phù hợp với từ khóa tìm kiếm của bạn.'
                : 'Bạn chưa có đơn hàng nào ở mục này. Hãy khám phá và mua sắm các sản phẩm chính hãng ngay!'}
            </p>
            <div className="pt-2">
              <a
                href="/products"
                onClick={(e) => {
                  e.preventDefault();
                  if (window.nexusNavigate) window.nexusNavigate('/products');
                  else window.location.assign('/products');
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#E46E2E] hover:bg-[#d05c1e] text-white text-xs font-bold rounded-xl transition-colors shadow-xs"
              >
                <span className="material-symbols-outlined text-[16px]">shopping_bag</span>
                <span>Khám phá sản phẩm ngay</span>
              </a>
            </div>
          </div>
        )}
      </main>

      {/* Cancel Order Confirmation Modal */}
      {cancellingOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl border border-[#E5E5E0] max-w-md w-full p-6 shadow-2xl relative space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0]">
              <h3 className="text-sm font-bold text-[#222222] flex items-center gap-2">
                <span className="material-symbols-outlined text-rose-600 text-lg">cancel</span>
                <span>Hủy đơn hàng #{cancellingOrder.orderNumber || cancellingOrder.id}</span>
              </h3>
              <button
                type="button"
                onClick={() => setCancellingOrder(null)}
                className="text-[#71717A] hover:text-[#222222] cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>

            <p className="text-xs text-[#71717A] leading-relaxed">
              Bạn có chắc chắn muốn hủy đơn hàng này không? Sau khi hủy, bạn sẽ không thể khôi phục lại đơn hàng.
            </p>

            <div className="space-y-1.5">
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

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E5E5E0]">
              <button
                type="button"
                onClick={() => setCancellingOrder(null)}
                className="px-4 py-2 border border-[#E5E5E0] text-xs font-semibold text-[#71717A] hover:bg-neutral-50 rounded-xl transition-colors cursor-pointer"
              >
                Quay lại
              </button>
              <button
                type="button"
                disabled={isSubmittingCancel}
                onClick={handleConfirmCancel}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                {isSubmittingCancel ? (
                  <>
                    <span className="material-symbols-outlined text-[16px] animate-spin">progress_activity</span>
                    <span>Đang hủy...</span>
                  </>
                ) : (
                  <span>Xác nhận hủy</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <CatalogFooter />
    </div>
  );
};

export default OrdersBidsHistoryPage;
