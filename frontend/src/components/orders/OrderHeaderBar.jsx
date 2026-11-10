import { useState } from 'react';
import { Button, Badge } from '../ui';

export const OrderHeaderBar = ({ order = {} }) => {
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage('');
    }, 3000);
  };

  const handleDownloadInvoice = () => {
    showToast(`Đang tải hóa đơn VAT cho đơn hàng #${order.orderNumber || order.id}...`);
  };

  const handleContactConcierge = () => {
    showToast('Đang kết nối tới tổng đài CSKH NEXUS Escrow (1900 6092)...');
  };

  const handlePrint = () => {
    window.print();
  };

  const formattedDate = order.createdAt
    ? new Date(order.createdAt).toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : 'Gần đây';

  const handleNav = (url) => {
    if (window.nexusNavigate) window.nexusNavigate(url);
    else window.location.assign(url);
  };

  return (
    <div className="space-y-4">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#222222] text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2.5 text-xs font-medium animate-fadeIn border border-white/10">
          <span className="material-symbols-outlined text-[#E46E2E] text-base">info</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#71717A]">
        <button
          type="button"
          onClick={() => handleNav('/')}
          className="hover:text-[#222222] transition-colors cursor-pointer"
        >
          Trang chủ
        </button>
        <span className="material-symbols-outlined text-xs">chevron_right</span>
        <button
          type="button"
          onClick={() => handleNav('/orders')}
          className="hover:text-[#222222] transition-colors cursor-pointer"
        >
          Đơn hàng của tôi
        </button>
        <span className="material-symbols-outlined text-xs">chevron_right</span>
        <span className="text-[#222222] font-semibold">#{order.orderNumber || order.id}</span>
      </nav>

      {/* Main Order Title Row & Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E5E5E0]">
        <div className="space-y-1.5">
          <div className="flex items-center flex-wrap gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#222222] tracking-tight font-sans">
              Đơn hàng #{order.orderNumber || order.id}
            </h1>
            {/* Channel Type Badge (Direct vs Auction Win) */}
            <Badge
              variant="outline"
              className="px-2.5 py-1 text-xs font-semibold bg-white border-[#DDD8CE] text-[#222222] gap-1"
            >
              <span className="material-symbols-outlined text-[14px] text-[#E46E2E]">
                {order.orderType === 'AUCTION_WIN' ? 'gavel' : 'shopping_bag'}
              </span>
              <span>{order.orderTypeLabel || 'Mua trực tiếp'}</span>
            </Badge>
            {/* Status Badge */}
            <Badge variant="outline" className="gap-1.5 px-3 py-1 text-xs font-semibold bg-[#FAF9F5] border-[#E5E5E0] text-[#222222]">
              <span className="w-2 h-2 rounded-full bg-[#E46E2E] animate-ping" />
              <span>{order.statusLabel || 'Đang xử lý'}</span>
            </Badge>
            {order.statusLockedByAdmin && (
              <Badge
                variant="outline"
                className="gap-1 px-2.5 py-1 text-xs font-bold bg-amber-50 text-amber-900 border-amber-300"
              >
                <span className="material-symbols-outlined text-[14px]">lock</span>
                <span>Trọng tài Admin</span>
              </Badge>
            )}
          </div>

          <p className="text-xs sm:text-sm text-[#71717A] flex items-center gap-2 flex-wrap">
            <span>Đặt ngày {formattedDate}</span>
            <span className="text-neutral-300">•</span>
            <span className="font-medium text-[#222222]">Bảo chứng ký quỹ NEXUS Escrow</span>
            <span className="text-neutral-300">•</span>
            <Badge variant="success" className="gap-1 text-[11px] font-semibold">
              <span className="material-symbols-outlined text-xs">verified_user</span>
              <span>Bảo hiểm hàng hóa 100%</span>
            </Badge>
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadInvoice}
            className="gap-2 text-xs font-semibold shadow-2xs"
          >
            <span className="material-symbols-outlined text-base text-[#E46E2E]">receipt_long</span>
            <span>Tải hóa đơn VAT</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleContactConcierge}
            className="gap-2 text-xs font-semibold shadow-2xs"
          >
            <span className="material-symbols-outlined text-base text-[#E46E2E]">support_agent</span>
            <span>Hỗ trợ khách hàng</span>
          </Button>

          <Button
            variant="outline"
            size="icon"
            onClick={handlePrint}
            title="In đơn hàng"
            className="h-9 w-9 text-secondary hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-base">print</span>
          </Button>
        </div>
      </div>
    </div>
  );
};
