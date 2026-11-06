import { useState } from 'react';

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
          <div className="flex items-center flex-wrap gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#222222] tracking-tight font-sans">
              Đơn hàng #{order.orderNumber || order.id}
            </h1>
            {/* Status Badge */}
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#FAF9F5] border border-[#E5E5E0] text-[#222222]">
              <span className="w-2 h-2 rounded-full bg-[#E46E2E] animate-ping"></span>
              {order.statusLabel || 'Đang xử lý'}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-[#71717A] flex items-center gap-2 flex-wrap">
            <span>Đặt ngày {formattedDate}</span>
            <span className="text-neutral-300">•</span>
            <span className="font-medium text-[#222222]">Bảo chứng ký quỹ NEXUS Escrow</span>
            <span className="text-neutral-300">•</span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              <span className="material-symbols-outlined text-xs">verified_user</span>
              Bảo hiểm hàng hóa 100%
            </span>
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handleDownloadInvoice}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#222222] bg-white border border-[#E5E5E0] rounded-xl hover:bg-[#FAF9F5] transition-colors shadow-2xs active:scale-[0.99] cursor-pointer"
          >
            <span className="material-symbols-outlined text-base text-[#E46E2E]">receipt_long</span>
            <span>Tải hóa đơn VAT</span>
          </button>

          <button
            type="button"
            onClick={handleContactConcierge}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#222222] bg-white border border-[#E5E5E0] rounded-xl hover:bg-[#FAF9F5] transition-colors shadow-2xs active:scale-[0.99] cursor-pointer"
          >
            <span className="material-symbols-outlined text-base text-[#E46E2E]">support_agent</span>
            <span>Hỗ trợ khách hàng</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            title="In đơn hàng"
            className="p-2 text-[#71717A] hover:text-[#222222] bg-white border border-[#E5E5E0] rounded-xl hover:bg-[#FAF9F5] transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">print</span>
          </button>
        </div>
      </div>
    </div>
  );
};
