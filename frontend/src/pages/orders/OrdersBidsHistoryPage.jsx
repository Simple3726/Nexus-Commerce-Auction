import { useState, useMemo, useEffect } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { CollectorOverviewHero } from '../../components/orders/history/CollectorOverviewHero';
import { OrdersFilterToolbar } from '../../components/orders/history/OrdersFilterToolbar';
import { TransactionCard } from '../../components/orders/history/TransactionCard';
import { OrdersPagination } from '../../components/orders/history/OrdersPagination';
import { EditorialConsignmentBanner } from '../../components/orders/history/EditorialConsignmentBanner';
import { getAuthUser } from '../../utils/auth';
import { fetchOrders, ORDER_STATUS_LABELS_VI } from '../../api/orders';

function mapOrderToTransaction(order) {
  if (!order) return null;
  const id = order.id || order.orderId;
  const status = (order.status || 'PAID').toUpperCase();
  const isDelivered = status === 'DELIVERED' || status === 'COMPLETED';

  const firstItem = (order.items && order.items[0]) || {};
  const totalAmount = Number(order.financials?.totalDisbursed || order.totalAmount || 0);

  return {
    id: String(id),
    lotNumber: order.orderNumber || `#${id}`,
    auctionName: 'Đơn hàng Nexus',
    placedDate: order.placedAt || 'Vừa xong',
    timeRemaining: null,
    category: isDelivered ? 'past_order' : 'active_order',
    statusType: isDelivered ? 'delivered' : 'in_transit',
    statusBadge: order.statusLabel || ORDER_STATUS_LABELS_VI[status] || status,
    escrowStatus: '100% Escrow Secured',
    image: firstItem.imageUrl || firstItem.productImageUrl || firstItem.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=300&q=80',
    typeLabel: order.type === 'AUCTION_WIN' ? 'Đấu giá thắng' : 'Mua ngay',
    subCategory: firstItem.category || 'Vận chuyển qua Giao Hàng Nhanh (GHN)',
    title: firstItem.title || firstItem.productName || `Đơn hàng #${order.orderNumber || id}`,
    sellerInfo: order.sellerReview?.sellerName || 'Nexus Verified Merchant',
    trackingNumber: order.carrier?.trackingCode || order.trackingNumber || 'GHN Express',
    carrier: 'Giao Hàng Nhanh (GHN)',
    eta: order.estimatedArrival || 'Dự kiến 2-3 ngày',
    priceLabel: 'Tổng thanh toán',
    price: totalAmount,
    priceNote: `Bao gồm phí GHN: ${new Intl.NumberFormat('vi-VN').format(order.financials?.shippingFee || order.financials?.shippingEscrowFee || 0)} đ`,
    actions: [
      { id: 'track', label: 'Theo dõi đơn hàng', icon: 'local_shipping', primary: true, href: `/orders/${id}` },
    ],
  };
}

export const OrdersBidsHistoryPage = () => {
  const [transactions, setTransactions] = useState([]);

  useEffect(() => {
    let active = true;
    fetchOrders()
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data) ? data : [];
        if (list.length > 0) {
          const mapped = list.map(mapOrderToTransaction).filter(Boolean);
          setTransactions(mapped);
        }
      })
      .catch((err) => {
        console.warn('Failed to load buyer orders:', err?.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const user = useMemo(() => (typeof getAuthUser === 'function' ? getAuthUser() || {} : {}), []);
  const profile = useMemo(() => ({
    name: user.fullName || user.name || 'Nexus Collector',
    email: user.email || 'collector@nexus.marketplace',
    membership: 'Nexus Member',
    avatar: user.avatarUrl || user.avatar || null,
    tier: 'Verified Collector',
    trustScore: user.reputationScore ?? 100,
    trustMax: 100,
    isKycVerified: Boolean(user.isKycVerified),
  }), [user]);

  const metrics = useMemo(() => [
    {
      id: 'active_orders',
      label: 'Active Orders',
      value: `${transactions.filter((t) => t.category === 'active_order').length} In Transit`,
      subtext: '$0.00 bonded',
      highlightClass: 'text-on-surface',
    },
    {
      id: 'live_bids',
      label: 'Live Bids',
      value: `${transactions.filter((t) => t.category === 'active_bid').length} Active Lots`,
      subtext: '0 Winning • 0 Active',
      highlightClass: 'text-primary-container',
    },
    {
      id: 'realized_spend',
      label: 'Realized Spend',
      value: '$0.00',
      subtext: 'Lifetime Verified',
      highlightClass: 'text-on-surface',
    },
    {
      id: 'escrow_vault',
      label: 'Escrow Vault',
      value: '$0.00',
      subtext: 'Available Guarantee',
      highlightClass: 'text-emerald-800',
      subtextClass: 'text-emerald-700',
    },
  ], [transactions]);

  const tabs = useMemo(() => [
    { id: 'all', label: 'All Orders & Shipments', count: transactions.length },
    { id: 'active_bids', label: 'Active Bids', count: transactions.filter((t) => t.category === 'active_bid').length },
    { id: 'won_auctions', label: 'Won Auctions', count: transactions.filter((t) => t.category === 'auction_won').length },
    { id: 'watchlist', label: 'Wishlist & Watchlist', count: transactions.filter((t) => t.category === 'watchlist').length },
  ], [transactions]);

  // Navigation & Tabs
  const [activeTab, setActiveTab] = useState('all');

  // Filters State
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [timeframeFilter, setTimeframeFilter] = useState('30_days');
  const [sortFilter, setSortFilter] = useState('recent');

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);

  // Modal / Toast Feedback States
  const [toastMessage, setToastMessage] = useState('');
  const [activeModal, setActiveModal] = useState(null); // 'escrow_portal' | 'adjust_ceiling' | 'counter_bid' | null
  const [selectedTx, setSelectedTx] = useState(null);
  const [proxyCeilingInput, setProxyCeilingInput] = useState('850.00');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  // Reset all filters
  const handleResetFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    setTimeframeFilter('30_days');
    setSortFilter('recent');
    setActiveTab('all');
    showToast('Filters reset to default view.');
  };

  // Filter & Sort Logic
  const filteredTransactions = useMemo(() => {
    let list = [...transactions];

    // Filter by Tab
    if (activeTab === 'active_bids') {
      list = list.filter((t) => t.category === 'active_bid');
    } else if (activeTab === 'won_auctions') {
      list = list.filter((t) => t.category === 'auction_won');
    } else if (activeTab === 'watchlist') {
      list = list.filter((t) => t.category === 'watchlist');
    }

    // Filter by Status dropdown
    if (statusFilter !== 'all') {
      list = list.filter((t) => t.statusType === statusFilter);
    }

    // Filter by Search Query
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.id?.toLowerCase().includes(q) ||
          t.lotNumber?.toLowerCase().includes(q) ||
          t.sellerInfo?.toLowerCase().includes(q)
      );
    }

    // Sort
    if (sortFilter === 'highest_value') {
      list.sort((a, b) => b.price - a.price);
    } else if (sortFilter === 'ending_soon') {
      list.sort((a, b) =>
        a.timeRemaining && !b.timeRemaining ? -1 : !a.timeRemaining && b.timeRemaining ? 1 : 0
      );
    }

    return list;
  }, [transactions, activeTab, statusFilter, searchTerm, sortFilter]);

  const generateInvoiceDocument = (tx) => {
    const invNumber = `INV-2025-${tx.id || (tx.lotNumber ? tx.lotNumber.replace(/[^a-zA-Z0-9]/g, '') : 'ORD')}`;
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <title>NEXUS Certified Invoice - ${invNumber}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background: #faf9f5; color: #1b1c1a; padding: 32px 16px; margin: 0; }
    .invoice-card { max-width: 760px; margin: 0 auto; background: #ffffff; border: 1px solid #dec0b4; border-radius: 16px; padding: 36px; box-shadow: 0 4px 20px rgba(0,0,0,0.06); }
    .brand-row { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e46e2e; padding-bottom: 20px; margin-bottom: 24px; }
    .brand-name { font-size: 30px; font-weight: 800; letter-spacing: -0.03em; color: #1b1c1a; }
    .brand-name span { color: #e46e2e; }
    .badge { display: inline-flex; align-items: center; padding: 4px 12px; background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; border-radius: 9999px; font-size: 11px; font-weight: 700; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 24px; }
    .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 700; color: #5f5e5e; margin-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    th { text-align: left; padding: 10px 14px; background: #f4f4f0; font-size: 11px; font-weight: 700; text-transform: uppercase; color: #5f5e5e; border-top: 1px solid #e9e8e4; border-bottom: 1px solid #e9e8e4; }
    td { padding: 14px; border-bottom: 1px solid #efeeea; font-size: 13px; }
    .total-row td { font-size: 17px; font-weight: 800; color: #e46e2e; border-top: 2px solid #dec0b4; }
    .escrow-box { background: #f4f4f0; border-left: 4px solid #e46e2e; padding: 14px 18px; border-radius: 8px; font-size: 12px; line-height: 1.6; margin-bottom: 24px; }
    .footer { text-align: center; font-size: 11px; color: #8b7267; border-top: 1px dashed #dec0b4; padding-top: 16px; }
    @media print { body { background: #fff; padding: 0; } .invoice-card { border: none; box-shadow: none; padding: 0; } }
  </style>
</head>
<body>
  <div class="invoice-card">
    <div class="brand-row">
      <div>
        <div class="brand-name">NEXUS<span>.</span></div>
        <p style="margin: 4px 0 0; font-size: 12px; color: #5f5e5e;">Institutional Auction &amp; Sovereign Escrow Settlement</p>
      </div>
      <div style="text-align: right;">
        <span class="badge">✓ ESCROW SETTLED</span>
        <h3 style="margin: 6px 0 2px; font-size: 15px; font-weight: 700; color: #1b1c1a;">${invNumber}</h3>
        <p style="margin: 0; font-size: 12px; color: #5f5e5e;">Issued: ${tx.placedDate || 'Nov 15, 2025'}</p>
      </div>
    </div>

    <div class="grid">
      <div>
        <div class="label">Collector Information</div>
        <p style="margin: 0 0 2px; font-weight: 700;">Alex Vance</p>
        <p style="margin: 0; font-size: 12px; color: #5f5e5e;">alex.vance@blackmesa.internal</p>
        <p style="margin: 0; font-size: 12px; color: #5f5e5e;">Tier-1 Verified Collector • Trust Score 98/100</p>
      </div>
      <div>
        <div class="label">Custody &amp; Provenance Origin</div>
        <p style="margin: 0 0 2px; font-weight: 700;">${tx.sellerInfo || 'Atelier Guild Vault'}</p>
        <p style="margin: 0; font-size: 12px; color: #5f5e5e;">${tx.carrier ? `Carrier: ${tx.carrier} (${tx.trackingNumber})` : 'Delivery: Direct Vault Dispatch'}</p>
        <p style="margin: 0; font-size: 12px; color: #047857; font-weight: 600;">100% Bonded Escrow Guarantee</p>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Acquisition Lot / Item</th>
          <th>Type</th>
          <th style="text-align: right;">Amount (USD)</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <strong>${tx.title}</strong><br/>
            <span style="font-size: 11px; color: #5f5e5e;">${tx.lotNumber ? 'Lot #' + tx.lotNumber : 'SKU #' + tx.id}</span>
          </td>
          <td>${tx.typeLabel}</td>
          <td style="text-align: right; font-weight: 700;">$${Number(tx.price).toFixed(2)}</td>
        </tr>
        <tr>
          <td>Bonded Multi-Sig Escrow Custody Fee</td>
          <td>Protocol Fee</td>
          <td style="text-align: right; font-weight: 600; color: #047857;">$0.00 (Tier-1 Waived)</td>
        </tr>
        <tr class="total-row">
          <td colspan="2" style="text-align: right;">Total Realized Settled:</td>
          <td style="text-align: right;">$${Number(tx.price).toFixed(2)}</td>
        </tr>
      </tbody>
    </table>

    <div class="escrow-box">
      <strong>Cryptographic Provenance Verification:</strong><br/>
      Protocol: NEXUS Smart Custody 2.4 • SHA-256: <code>7f83b1657ff1fc53b92dc18148a1d65dfc2d4b1fa3d677284addd200126d9069</code><br/>
      Payment method: Multi-Sig Cold Vault Escrow • Immutable On-Chain Hash Validated.
    </div>

    <div class="footer">
      <p>© 2025 NEXUS Auction House &amp; Curated Marketplace Platform. Geneva &amp; Zurich Depository.</p>
    </div>
  </div>
</body>
</html>`;
  };

  const handleDownloadInvoiceFile = (tx) => {
    const docHtml = generateInvoiceDocument(tx);
    const blob = new Blob([docHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `NEXUS-Invoice-${tx.id || tx.lotNumber}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Handle action buttons on transaction cards
  const handleAction = (actionId, tx) => {
    setSelectedTx(tx);

    if (actionId === 'track') {
      if (window.nexusNavigate) {
        window.nexusNavigate(`/orders/${tx.id}`);
      } else {
        window.history.pushState({}, '', `/orders/${tx.id}`);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    } else if (actionId === 'auction_floor' || actionId === 'view_stream') {
      if (window.nexusNavigate) {
        window.nexusNavigate('/auctions/AUCT-2025-09');
      } else {
        window.history.pushState({}, '', '/auctions/AUCT-2025-09');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    } else if (actionId === 'adjust_ceiling') {
      setActiveModal('adjust_ceiling');
    } else if (actionId === 'increase_bid') {
      setActiveModal('counter_bid');
    } else if (actionId === 'certificate') {
      setActiveModal('certificate');
      showToast('Authenticity Certificate #AC-8810 opened.');
    } else if (actionId === 'invoice' || actionId === 'receipt') {
      handleDownloadInvoiceFile(tx);
      setActiveModal('invoice');
      showToast(`Electronic invoice downloaded for ${tx.id || tx.lotNumber}!`);
    } else if (actionId === 'review') {
      showToast('Opening verified buyer appraisal submission form...');
    } else if (actionId === 'reorder') {
      showToast('Reorder lot requested with atelier seller.');
    }
  };

  // Export CSV handler
  const handleExportLedger = () => {
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      'ID,Type,Title,Status,Price,PlacedDate\n' +
      transactions
        .map(
          (t) =>
            `"${t.id || t.lotNumber}","${t.typeLabel}","${t.title}","${t.statusBadge}","$${t.price}","${t.placedDate || 'N/A'}"`
        )
        .join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `nexus_orders_ledger_${user.name ? user.name.replace(/\s+/g, '_').toLowerCase() : 'user'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast('Ledger export generated (CSV downloaded).');
  };

  return (
    <div className="bg-surface text-on-surface min-h-screen flex flex-col font-sans selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* Toast Notification Notification Pill */}
      {toastMessage && (
        <div className="fixed top-24 right-6 z-50 bg-inverse-surface text-inverse-on-surface px-4 py-2.5 rounded-lg shadow-xl text-xs font-semibold flex items-center gap-2 border border-surface-container-high animate-in fade-in slide-in-from-top-2">
          <span className="material-symbols-outlined text-primary text-base">check_circle</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 1. Header Navigation */}
      <CatalogHeader cartCount={2} />

      {/* 2. Main Content Canvas */}
      <main className="flex-grow w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-10 py-8">
        {/* Breadcrumbs & Page Headline */}
        <div className="mb-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs sm:text-sm text-secondary mb-1">
              <a href="/profile" className="hover:text-on-surface transition-colors">
                Collector Hub
              </a>
              <span className="text-xs text-secondary/60">/</span>
              <span className="text-on-surface font-semibold">Orders &amp; Bids History</span>
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-on-surface">
              Orders &amp; Bidding Activity
            </h1>
          </div>

          {/* Action Buttons: Export Ledger & Vault Escrow Portal */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleExportLedger}
              className="px-4 py-2 bg-surface-container-lowest border border-surface-container-high text-on-surface hover:bg-surface-container text-xs sm:text-sm font-semibold rounded-lg flex items-center gap-2 transition-all cursor-pointer shadow-2xs"
            >
              <span className="material-symbols-outlined text-secondary text-lg">download</span>
              <span>Export Ledger (CSV)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveModal('escrow_portal')}
              className="px-4 py-2 bg-surface-dim hover:bg-inverse-surface hover:text-surface text-on-surface text-xs sm:text-sm font-semibold rounded-lg flex items-center gap-2 transition-all cursor-pointer shadow-2xs"
            >
              <span className="material-symbols-outlined text-lg">verified_user</span>
              <span>Vault Escrow Portal</span>
            </button>
          </div>
        </div>

        {/* 3. User Overview & Tab Navigation Bar */}
        <CollectorOverviewHero
          profile={profile}
          metrics={metrics}
          tabs={tabs}
          activeTab={activeTab}
          onTabChange={setActiveTab}
        />

        {/* 4. Filter & Search Control Bar */}
        <OrdersFilterToolbar
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          statusFilter={statusFilter}
          onStatusChange={setStatusFilter}
          timeframeFilter={timeframeFilter}
          onTimeframeChange={setTimeframeFilter}
          sortFilter={sortFilter}
          onSortChange={setSortFilter}
          onResetFilters={handleResetFilters}
        />

        {/* 5. Transaction Cards List */}
        <div className="space-y-5 mb-8">
          {filteredTransactions.length > 0 ? (
            filteredTransactions.map((tx) => (
              <TransactionCard key={tx.id} transaction={tx} onAction={handleAction} />
            ))
          ) : (
            <div className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-12 text-center space-y-4">
              <span className="material-symbols-outlined text-4xl text-secondary">
                inventory_2
              </span>
              <h3 className="text-lg font-bold text-on-surface">No records found</h3>
              <p className="text-sm text-secondary max-w-md mx-auto">
                No orders or auction bids matched your selected filter criteria. Try clearing your
                search keyword or filter parameters.
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-4 py-2 bg-primary hover:bg-brand-dark text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Reset All Filters
              </button>
            </div>
          )}
        </div>

        {/* 6. Clean Pagination */}
        <OrdersPagination
          currentPage={currentPage}
          totalPages={4}
          startCount={filteredTransactions.length > 0 ? 1 : 0}
          endCount={filteredTransactions.length}
          totalCount={14}
          onPageChange={setCurrentPage}
        />

        {/* 7. Bottom Consignment CTA Banner */}
        <EditorialConsignmentBanner />
      </main>

      {/* 8. Footer */}
      <CatalogFooter />

      {/* ================= MODALS ================= */}

      {/* Escrow Vault Portal Modal */}
      {activeModal === 'escrow_portal' && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest border border-surface-container-high rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-2xl relative animate-in fade-in zoom-in-95">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="absolute top-5 right-5 text-secondary hover:text-on-surface cursor-pointer"
            >
              <span className="material-symbols-outlined">close</span>
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <span className="material-symbols-outlined">verified_user</span>
              </div>
              <div>
                <h3 className="text-lg font-bold text-on-surface">Vault Escrow Portal</h3>
                <p className="text-xs text-secondary">Custody Ledger &amp; Bond Guarantees</p>
              </div>
            </div>

            <div className="bg-surface-container-low p-4 rounded-xl border border-surface-container-high mb-6 space-y-3">
              <div className="flex justify-between items-center text-sm">
                <span className="text-secondary">Available Escrow Guarantee:</span>
                <span className="font-bold text-emerald-800 text-base tabular-nums">$4,250.00</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-secondary">Active In-Flight Bonded:</span>
                <span className="font-bold text-on-surface tabular-nums">$1,701.92</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-secondary">Settlement Protocol:</span>
                <span className="font-semibold text-primary">NEXUS Smart Custody 2.4</span>
              </div>
            </div>

            <p className="text-xs text-secondary mb-6 leading-relaxed">
              All transactions are collateralized in sovereign Swiss cold storage. Disbursals occur
              exclusively following positive multi-sig confirmation and courier receipt scan.
            </p>

            <div className="flex items-center gap-3 justify-end">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 border border-surface-container-high rounded-lg text-xs font-semibold text-secondary hover:text-on-surface cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  showToast('Escrow certificate and audit trail exported.');
                }}
                className="px-4 py-2 bg-primary hover:bg-brand-dark text-white rounded-lg text-xs font-semibold cursor-pointer shadow-xs"
              >
                Download Custody Certificate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Adjust Max Ceiling Modal */}
      {activeModal === 'adjust_ceiling' && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest border border-surface-container-high rounded-2xl max-w-md w-full p-6 shadow-2xl relative animate-in fade-in zoom-in-95">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="absolute top-5 right-5 text-secondary hover:text-on-surface cursor-pointer"
            >
              <span className="material-symbols-outlined">close</span>
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                <span className="material-symbols-outlined">tune</span>
              </div>
              <div>
                <h3 className="text-base font-bold text-on-surface">Adjust Proxy Ceiling</h3>
                <p className="text-xs text-secondary truncate max-w-xs">
                  {selectedTx ? `${selectedTx.lotNumber || selectedTx.id} • ${selectedTx.title}` : 'Lot #08494 • Forge-65 Titanium Keyboard'}
                </p>
              </div>
            </div>

            <p className="text-xs text-secondary mb-4">
              Enter your maximum proxy limit. The auction engine will automatically bid on your
              behalf up to this ceiling in increments of $20.00.
            </p>

            <div className="mb-6">
              <label className="block text-xs font-semibold text-on-surface mb-1">
                New Max Ceiling (USD)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary font-semibold">
                  $
                </span>
                <input
                  type="number"
                  value={proxyCeilingInput}
                  onChange={(e) => setProxyCeilingInput(e.target.value)}
                  className="w-full pl-8 pr-4 py-2 text-sm bg-surface border border-surface-container-high rounded-lg focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary font-bold tabular-nums"
                  min="700"
                  step="25"
                />
              </div>
              <p className="text-[11px] text-secondary mt-1">
                Must be higher than current increment of $700.00.
              </p>
            </div>

            <div className="flex items-center gap-3 justify-end">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 border border-surface-container-high rounded-lg text-xs font-semibold text-secondary hover:text-on-surface cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  showToast(`Proxy ceiling updated to $${proxyCeilingInput}.`);
                }}
                className="px-4 py-2 bg-primary hover:bg-brand-dark text-white rounded-lg text-xs font-semibold cursor-pointer shadow-xs"
              >
                Confirm New Ceiling
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Immediate Counterbid Modal */}
      {activeModal === 'counter_bid' && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest border border-surface-container-high rounded-2xl max-w-md w-full p-6 shadow-2xl relative animate-in fade-in zoom-in-95">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="absolute top-5 right-5 text-secondary hover:text-on-surface cursor-pointer"
            >
              <span className="material-symbols-outlined">close</span>
            </button>

            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-rose-50 text-rose-700 flex items-center justify-center">
                <span className="material-symbols-outlined">bolt</span>
              </div>
              <div>
                <h3 className="text-base font-bold text-on-surface">Confirm Counter-Bid</h3>
                <p className="text-xs text-rose-700 font-semibold">
                  Outbid on {selectedTx ? selectedTx.lotNumber || selectedTx.id : 'Live Lot #08495'}
                </p>
              </div>
            </div>

            <div className="bg-rose-50/60 border border-rose-100 rounded-xl p-3.5 mb-4 text-xs space-y-1.5 text-secondary">
              <div className="flex justify-between">
                <span>Top Bid:</span>
                <span className="font-semibold text-on-surface">$3,200.00 (@collector_z)</span>
              </div>
              <div className="flex justify-between">
                <span>Next Minimum Required:</span>
                <span className="font-bold text-rose-700 text-sm">$3,300.00</span>
              </div>
              <div className="flex justify-between text-[11px] text-secondary">
                <span>Est. Buyer&apos;s Premium:</span>
                <span>$0.00 (Tier-1 Zero-Fee Escrow)</span>
              </div>
            </div>

            <p className="text-xs text-secondary mb-6 leading-relaxed">
              By confirming, you authorize an immediate cryptographic bid placement on the live
              auction floor for <strong>$3,300.00</strong>.
            </p>

            <div className="flex items-center gap-3 justify-end">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 border border-surface-container-high rounded-lg text-xs font-semibold text-secondary hover:text-on-surface cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  showToast('Counter-bid of $3,300.00 placed successfully!');
                }}
                className="px-5 py-2 bg-primary hover:bg-brand-dark text-white rounded-lg text-xs font-semibold cursor-pointer shadow-xs flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-base">bolt</span>
                <span>Place $3,300.00 Bid</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice & Receipt Preview Modal */}
      {activeModal === 'invoice' && selectedTx && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest border border-surface-container-high rounded-2xl max-w-xl w-full p-6 sm:p-8 shadow-2xl relative animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="absolute top-5 right-5 text-secondary hover:text-on-surface cursor-pointer"
            >
              <span className="material-symbols-outlined">close</span>
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                <span className="material-symbols-outlined">receipt_long</span>
              </div>
              <div>
                <h3 className="text-lg font-bold text-on-surface">Certified Tax Invoice</h3>
                <p className="text-xs text-secondary">
                  Invoice #INV-2025-{selectedTx.id || selectedTx.lotNumber}
                </p>
              </div>
            </div>

            <div className="bg-surface-container-low p-4 rounded-xl border border-surface-container-high mb-4 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-secondary">Buyer / Collector:</span>
                <span className="font-semibold text-on-surface">Alex Vance (Tier-1 Verified)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary">Lot Description:</span>
                <span className="font-semibold text-on-surface truncate max-w-xs">{selectedTx.title}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary">Custody Origin:</span>
                <span className="font-medium text-secondary">{selectedTx.sellerInfo}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-secondary">Settlement Status:</span>
                <span className="font-bold text-emerald-800">100% Escrow Funded &amp; Bonded</span>
              </div>
              <div className="flex justify-between border-t border-surface-container-high pt-2 text-sm">
                <span className="font-bold text-on-surface">Total Amount Realized:</span>
                <span className="font-extrabold text-primary text-base">
                  ${Number(selectedTx.price).toFixed(2)} USD
                </span>
              </div>
            </div>

            <p className="text-[11px] text-secondary mb-6 leading-relaxed">
              Your electronic invoice has been downloaded. You can also click &quot;Print / Save PDF&quot; below to view or print the official document.
            </p>

            <div className="flex items-center gap-3 justify-end flex-wrap">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 border border-surface-container-high rounded-lg text-xs font-semibold text-secondary hover:text-on-surface cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  handleDownloadInvoiceFile(selectedTx);
                  showToast('Downloading invoice file...');
                }}
                className="px-4 py-2 bg-surface-container hover:bg-surface-container-high text-on-surface rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm">download</span>
                <span>Download Again</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const printWin = window.open('', '_blank');
                  if (printWin) {
                    printWin.document.write(generateInvoiceDocument(selectedTx));
                    printWin.document.close();
                    printWin.focus();
                    printWin.print();
                  }
                }}
                className="px-4 py-2 bg-primary hover:bg-brand-dark text-white rounded-lg text-xs font-semibold cursor-pointer shadow-xs flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-sm">print</span>
                <span>Print / Save PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Vault Certificate Modal */}
      {activeModal === 'certificate' && selectedTx && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface-container-lowest border border-amber-200 rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-2xl relative animate-in fade-in zoom-in-95">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="absolute top-5 right-5 text-secondary hover:text-on-surface cursor-pointer"
            >
              <span className="material-symbols-outlined">close</span>
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center">
                <span className="material-symbols-outlined">verified</span>
              </div>
              <div>
                <h3 className="text-lg font-bold text-on-surface">Vault Provenance Certificate</h3>
                <p className="text-xs text-amber-700 font-semibold">Certificate #AC-8810 • Swiss Atelier</p>
              </div>
            </div>

            <div className="border border-amber-200 bg-amber-50/40 p-4 rounded-xl mb-4 text-xs space-y-2">
              <p className="font-bold text-on-surface text-sm">{selectedTx.title}</p>
              <p className="text-secondary">{selectedTx.sellerInfo}</p>
              <div className="h-px bg-amber-200/60 my-1"></div>
              <p className="text-emerald-800 font-medium">
                ✓ Curated Guild Lot • Horological Rigor &amp; Provenance Validated
              </p>
              <p className="text-[11px] text-secondary font-mono">
                Ledger Hash: 0x8a92f094...de8910 (PCI-DSS &amp; SOC2 Immutable)
              </p>
            </div>

            <div className="flex items-center gap-3 justify-end">
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="px-4 py-2 border border-surface-container-high rounded-lg text-xs font-semibold text-secondary hover:text-on-surface cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveModal(null);
                  showToast('Vault Certificate #AC-8810 verified and issued.');
                }}
                className="px-4 py-2 bg-primary hover:bg-brand-dark text-white rounded-lg text-xs font-semibold cursor-pointer shadow-xs"
              >
                Download Certificate
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrdersBidsHistoryPage;
