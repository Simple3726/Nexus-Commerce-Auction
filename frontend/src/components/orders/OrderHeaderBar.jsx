import { useState } from 'react';

export const OrderHeaderBar = ({ order }) => {
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage('');
    }, 3000);
  };

  const handleDownloadInvoice = () => {
    showToast(`Downloading official tax invoice for Order ${order.orderNumber}...`);
  };

  const handleContactConcierge = () => {
    showToast('Connecting to your dedicated VIP concierge desk...');
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-4">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-ink text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2.5 text-xs font-medium animate-fadeIn border border-white/10">
          <span className="material-symbols-outlined text-primary text-base">info</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-muted">
        <a href="/" className="hover:text-ink transition-colors">
          Home
        </a>
        <span className="material-symbols-outlined text-xs">chevron_right</span>
        <a href="/orders" className="hover:text-ink transition-colors">
          Orders
        </a>
        <span className="material-symbols-outlined text-xs">chevron_right</span>
        <span className="text-ink font-semibold">{order.orderNumber}</span>
      </nav>

      {/* Main Order Title Row & Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-line">
        <div className="space-y-1.5">
          <div className="flex items-center flex-wrap gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight font-sans">
              Order {order.orderNumber}
            </h1>
            {/* Status Badge */}
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-surface border border-outline-variant text-primary">
              <span className="w-2 h-2 rounded-full bg-brand animate-ping"></span>
              {order.statusLabel}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-muted flex items-center gap-2 flex-wrap">
            <span>Placed on {order.placedAt}</span>
            <span className="text-outline">•</span>
            <span className="font-medium text-ink">Escrow Bonded #{order.escrowBondId}</span>
            <span className="text-outline">•</span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-on-surface-variant bg-surface-container px-2 py-0.5 rounded">
              <span className="material-symbols-outlined text-xs">verified_user</span>
              Insured Handover
            </span>
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handleDownloadInvoice}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-ink bg-white border border-line rounded-lg hover:bg-surface hover:border-gray-400 transition-colors shadow-xs active:scale-[0.99] cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">receipt_long</span>
            <span>Download Invoice</span>
          </button>

          <button
            type="button"
            onClick={handleContactConcierge}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-ink bg-white border border-line rounded-lg hover:bg-surface hover:border-gray-400 transition-colors shadow-xs active:scale-[0.99] cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">support_agent</span>
            <span>Contact Support</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            title="Print Manifest"
            className="p-2 text-muted hover:text-ink bg-white border border-line rounded-lg hover:bg-surface transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">print</span>
          </button>
        </div>
      </div>
    </div>
  );
};
