import { useState, useEffect, useMemo } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { getAuctionDiscoveryList } from '../../api/auction';
import { formatVND } from '../../utils/currency';

function CountdownBadge({ endsInSeconds, startsInSeconds, status }) {
  const [remaining, setRemaining] = useState(
    status === 'LIVE' ? endsInSeconds || 3600 : startsInSeconds || 86400
  );

  useEffect(() => {
    if (status === 'ENDED') return;

    const interval = setInterval(() => {
      setRemaining((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(interval);
  }, [status]);

  if (status === 'ENDED') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-neutral-100 text-neutral-600 border border-neutral-300">
        <span className="material-symbols-outlined text-[13px]">check_circle</span>
        <span>Đã kết thúc</span>
      </span>
    );
  }

  const hours = Math.floor(remaining / 3600);
  const minutes = Math.floor((remaining % 3600) / 60);
  const seconds = remaining % 60;
  const timeFormatted = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  if (status === 'LIVE') {
    const isUrgent = remaining < 180;
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold font-mono tracking-tight shadow-xs ${
          isUrgent
            ? 'bg-rose-600 text-white animate-pulse'
            : 'bg-emerald-600 text-white'
        }`}
      >
        <span className="w-2 h-2 rounded-full bg-white animate-ping"></span>
        <span>{timeFormatted}</span>
      </span>
    );
  }

  // UPCOMING
  const days = Math.floor(remaining / 86400);
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200">
      <span className="material-symbols-outlined text-[14px] text-amber-700">schedule</span>
      <span>{days > 0 ? `Bắt đầu sau ${days} ngày` : `Bắt đầu sau ${timeFormatted}`}</span>
    </span>
  );
}

export function AuctionDiscoveryPage() {
  const [auctions, setAuctions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('LIVE'); // 'LIVE' | 'UPCOMING' | 'ENDED'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All Categories');
  const [priceRange, setPriceRange] = useState('ALL'); // 'ALL' | 'UNDER_50M' | '50M_100M' | 'ABOVE_100M'
  const [sortBy, setSortBy] = useState('TIME_REMAINING'); // 'TIME_REMAINING' | 'PRICE_HIGH' | 'PRICE_LOW' | 'MOST_BIDS'

  useEffect(() => {
    let isMounted = true;
    getAuctionDiscoveryList()
      .then((items) => {
        if (isMounted) {
          setAuctions(Array.isArray(items) ? items : []);
        }
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const handleNavigate = (path) => {
    if (window.nexusNavigate) {
      window.nexusNavigate(path);
    } else {
      window.location.href = path;
    }
  };

  // Counts for each tab badge
  const tabCounts = useMemo(() => {
    return {
      LIVE: auctions.filter((a) => a.status === 'LIVE').length,
      UPCOMING: auctions.filter((a) => a.status === 'UPCOMING').length,
      ENDED: auctions.filter((a) => a.status === 'ENDED').length,
    };
  }, [auctions]);

  // Filtered & sorted auction lots
  const filteredAuctions = useMemo(() => {
    return auctions
      .filter((item) => {
        // Tab Status Filter
        if (activeTab !== 'ALL' && item.status !== activeTab) {
          return false;
        }

        // Search Query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matchTitle = item.title?.toLowerCase().includes(q);
          const matchLot = item.lotCode?.toLowerCase().includes(q);
          const matchSeller = item.sellerName?.toLowerCase().includes(q);
          if (!matchTitle && !matchLot && !matchSeller) return false;
        }

        // Category Filter
        if (selectedCategory !== 'All Categories') {
          if (item.category !== selectedCategory) return false;
        }

        // Price Filter
        const price = item.currentBid || item.startingPrice || 0;
        if (priceRange === 'UNDER_50M' && price >= 50000000) return false;
        if (priceRange === '50M_100M' && (price < 50000000 || price > 100000000)) return false;
        if (priceRange === 'ABOVE_100M' && price <= 100000000) return false;

        return true;
      })
      .sort((a, b) => {
        const priceA = a.currentBid || a.startingPrice || 0;
        const priceB = b.currentBid || b.startingPrice || 0;

        if (sortBy === 'PRICE_HIGH') return priceB - priceA;
        if (sortBy === 'PRICE_LOW') return priceA - priceB;
        if (sortBy === 'MOST_BIDS') return (b.bidCount || 0) - (a.bidCount || 0);

        // Default: TIME_REMAINING
        const timeA = a.endsInSeconds ?? a.startsInSeconds ?? 999999;
        const timeB = b.endsInSeconds ?? b.startsInSeconds ?? 999999;
        return timeA - timeB;
      });
  }, [auctions, activeTab, searchQuery, selectedCategory, priceRange, sortBy]);

  const categories = useMemo(() => {
    const set = new Set(auctions.map((a) => a.category).filter(Boolean));
    return ['All Categories', ...Array.from(set)];
  }, [auctions]);

  return (
    <div className="bg-[#FAF9F5] text-[#1b1c1a] min-h-screen flex flex-col font-sans selection:bg-[#E46E2E]/20">
      {/* 1. Header Navigation */}
      <CatalogHeader cartCount={2} />

      {/* 2. Main Content Workspace */}
      <main className="w-full flex-grow pt-24 pb-16">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10 flex flex-col gap-8">
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="flex items-center space-x-2 text-xs text-[#737373]">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                handleNavigate('/');
              }}
              className="hover:text-[#1b1c1a] transition-colors"
            >
              Trang chủ
            </a>
            <span className="text-[#dec0b4]">/</span>
            <span className="text-[#1b1c1a] font-semibold">Khám phá đấu giá</span>
          </nav>

          {/* Hero Banner Section */}
          <div className="relative rounded-3xl bg-linear-to-r from-[#1c1917] via-[#292524] to-[#44403c] text-white p-8 sm:p-12 overflow-hidden shadow-xl border border-white/10">
            <div className="relative z-10 max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-semibold text-[#E46E2E]">
                <span className="w-2 h-2 rounded-full bg-[#E46E2E] animate-pulse"></span>
                <span>NEXUS Competitive Auction Exchange</span>
              </div>
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight leading-tight">
                Khám Phá Các Phiên Đấu Giá Trực Tuyến
              </h1>
              <p className="text-sm sm:text-base text-neutral-300 leading-relaxed">
                Tham gia trả giá thời gian thực cho các kiệt tác đồng hồ, thời trang xa xỉ và tác phẩm sưu tầm hiếm có với cơ chế bảo chứng khép kín Multi-Sig Escrow.
              </p>
            </div>

            {/* Background Decorative Rings */}
            <div className="absolute -right-12 -top-12 w-96 h-96 rounded-full border border-white/5 pointer-events-none" />
            <div className="absolute -right-4 -bottom-16 w-80 h-80 rounded-full border border-[#E46E2E]/20 pointer-events-none" />
          </div>

          {/* 3 Status Tabs */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border-b border-[#E5E2DA] pb-2">
            <div className="flex items-center gap-2">
              {/* Tab 1: Live Now */}
              <button
                type="button"
                onClick={() => setActiveTab('LIVE')}
                className={`flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  activeTab === 'LIVE'
                    ? 'bg-[#E46E2E] text-white shadow-md'
                    : 'bg-white text-[#434343] hover:text-[#1b1c1a] hover:bg-[#efeeea] border border-[#E5E2DA]'
                }`}
              >
                <span className="relative flex h-2.5 w-2.5">
                  <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${activeTab === 'LIVE' ? 'bg-white opacity-75' : 'bg-emerald-400'}`}></span>
                  <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${activeTab === 'LIVE' ? 'bg-white' : 'bg-emerald-500'}`}></span>
                </span>
                <span>Đang diễn ra (Live Now)</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-mono font-bold ${activeTab === 'LIVE' ? 'bg-white/20 text-white' : 'bg-[#FAF9F5] text-[#737373]'}`}>
                  {tabCounts.LIVE}
                </span>
              </button>

              {/* Tab 2: Upcoming */}
              <button
                type="button"
                onClick={() => setActiveTab('UPCOMING')}
                className={`flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  activeTab === 'UPCOMING'
                    ? 'bg-[#E46E2E] text-white shadow-md'
                    : 'bg-white text-[#434343] hover:text-[#1b1c1a] hover:bg-[#efeeea] border border-[#E5E2DA]'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">schedule</span>
                <span>Sắp mở (Upcoming)</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-mono font-bold ${activeTab === 'UPCOMING' ? 'bg-white/20 text-white' : 'bg-[#FAF9F5] text-[#737373]'}`}>
                  {tabCounts.UPCOMING}
                </span>
              </button>

              {/* Tab 3: Ended */}
              <button
                type="button"
                onClick={() => setActiveTab('ENDED')}
                className={`flex items-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  activeTab === 'ENDED'
                    ? 'bg-[#E46E2E] text-white shadow-md'
                    : 'bg-white text-[#434343] hover:text-[#1b1c1a] hover:bg-[#efeeea] border border-[#E5E2DA]'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">history</span>
                <span>Đã kết thúc (Ended)</span>
                <span className={`px-2 py-0.5 rounded-full text-xs font-mono font-bold ${activeTab === 'ENDED' ? 'bg-white/20 text-white' : 'bg-[#FAF9F5] text-[#737373]'}`}>
                  {tabCounts.ENDED}
                </span>
              </button>
            </div>

            {/* Quick Count Indicator */}
            <div className="text-xs text-[#737373] hidden md:block">
              Hiển thị <strong className="text-[#1b1c1a]">{filteredAuctions.length}</strong> phiên đấu giá
            </div>
          </div>

          {/* Filter Bar Hub */}
          <div className="bg-white p-4 rounded-2xl border border-[#E5E2DA] shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[260px]">
              <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[18px] text-[#737373]">
                search
              </span>
              <input
                type="text"
                placeholder="Tìm theo tên phiên đấu giá, mã lô, nhà cung cấp..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA] text-xs text-[#1b1c1a] placeholder:text-[#737373] focus:outline-none focus:border-[#E46E2E] transition-all"
              />
            </div>

            {/* Selects: Category, Price, Sort */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Category Filter */}
              <div className="relative">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="h-10 pl-3 pr-8 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA] text-xs font-medium text-[#1b1c1a] focus:outline-none focus:border-[#E46E2E] cursor-pointer"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c === 'All Categories' ? 'Tất cả danh mục' : c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Price Filter */}
              <div className="relative">
                <select
                  value={priceRange}
                  onChange={(e) => setPriceRange(e.target.value)}
                  className="h-10 pl-3 pr-8 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA] text-xs font-medium text-[#1b1c1a] focus:outline-none focus:border-[#E46E2E] cursor-pointer"
                >
                  <option value="ALL">Mọi mức giá</option>
                  <option value="UNDER_50M">Dưới 50 triệu đ</option>
                  <option value="50M_100M">50M – 100 triệu đ</option>
                  <option value="ABOVE_100M">Trên 100 triệu đ</option>
                </select>
              </div>

              {/* Sort By */}
              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="h-10 pl-3 pr-8 rounded-xl bg-[#FAF9F5] border border-[#E5E2DA] text-xs font-medium text-[#1b1c1a] focus:outline-none focus:border-[#E46E2E] cursor-pointer"
                >
                  <option value="TIME_REMAINING">Thời gian gấp nhất</option>
                  <option value="PRICE_HIGH">Giá cao nhất</option>
                  <option value="PRICE_LOW">Giá thấp nhất</option>
                  <option value="MOST_BIDS">Nhiều lượt trả giá nhất</option>
                </select>
              </div>

              {/* Clear Filter Button */}
              {(searchQuery || selectedCategory !== 'All Categories' || priceRange !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('All Categories');
                    setPriceRange('ALL');
                  }}
                  className="h-10 px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                  <span>Xóa lọc</span>
                </button>
              )}
            </div>
          </div>

          {/* 4. Auctions Cards Grid */}
          {isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {[...Array(4)].map((_, i) => (
                <div
                  key={i}
                  className="bg-white rounded-2xl p-4 border border-[#E5E2DA] shadow-xs flex flex-col gap-3 animate-pulse h-96"
                >
                  <div className="w-full h-48 bg-neutral-200 rounded-xl" />
                  <div className="h-4 bg-neutral-200 rounded w-1/3" />
                  <div className="h-6 bg-neutral-200 rounded w-3/4" />
                  <div className="h-4 bg-neutral-200 rounded w-1/2" />
                </div>
              ))}
            </div>
          ) : filteredAuctions.length === 0 ? (
            <div className="p-16 rounded-3xl bg-white border border-[#E5E2DA] text-center flex flex-col items-center justify-center gap-3">
              <div className="w-16 h-16 rounded-full bg-neutral-100 flex items-center justify-center text-neutral-400">
                <span className="material-symbols-outlined text-[32px]">gavel</span>
              </div>
              <h3 className="text-base font-bold text-[#1b1c1a]">Không tìm thấy phiên đấu giá phù hợp</h3>
              <p className="text-xs text-[#737373] max-w-sm">
                Hãy thử điều chỉnh lại bộ lọc danh mục hoặc xóa từ khóa tìm kiếm để khám phá thêm các phiên đấu giá khác.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {filteredAuctions.map((lot) => {
                const isLive = lot.status === 'LIVE';
                const isUpcoming = lot.status === 'UPCOMING';
                const isEnded = lot.status === 'ENDED';

                return (
                  <div
                    key={lot.id}
                    className="group bg-white rounded-2xl border border-[#E5E2DA] overflow-hidden shadow-xs hover:shadow-xl hover:border-[#E46E2E]/40 transition-all flex flex-col justify-between"
                  >
                    {/* Media Thumbnail & Live Badges */}
                    <div className="relative aspect-4/3 w-full overflow-hidden bg-neutral-100">
                      <img
                        src={lot.image}
                        alt={lot.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        loading="lazy"
                      />

                      {/* Top Badges */}
                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
                        <span className="px-2.5 py-1 rounded-md bg-black/60 backdrop-blur-md text-[11px] font-mono font-bold text-white shadow-xs">
                          {lot.lotCode}
                        </span>

                        <CountdownBadge
                          status={lot.status}
                          endsInSeconds={lot.endsInSeconds}
                          startsInSeconds={lot.startsInSeconds}
                        />
                      </div>

                      {/* Reserve Met Indicator */}
                      {isLive && lot.isReserveMet && (
                        <div className="absolute bottom-2 left-3">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600/90 text-white backdrop-blur-xs">
                            <span className="material-symbols-outlined text-[12px]">verified</span>
                            <span>Đã đạt giá sàn</span>
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Content Section */}
                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-[#737373] uppercase tracking-wider font-semibold">
                          <span>{lot.category}</span>
                          <span>{lot.sellerName}</span>
                        </div>

                        <h3 className="text-sm font-bold text-[#1b1c1a] group-hover:text-[#E46E2E] transition-colors line-clamp-2 leading-snug">
                          {lot.title}
                        </h3>
                      </div>

                      {/* Price Section */}
                      <div className="pt-3 border-t border-[#E5E2DA]/80 space-y-2">
                        <div className="flex items-baseline justify-between">
                          <span className="text-[11px] font-medium text-[#737373]">
                            {isLive ? 'Giá thầu cao nhất:' : isEnded ? 'Giá trúng thầu:' : 'Giá khởi điểm:'}
                          </span>
                          <span className="text-base sm:text-lg font-extrabold text-[#1b1c1a] font-sans tabular-nums">
                            {formatVND(lot.currentBid || lot.startingPrice)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-xs text-[#737373]">
                          <span>
                            {isEnded
                              ? `Người thắng: ${lot.winningBidder || 'Verified Collector'}`
                              : `${lot.bidCount || 0} lượt đặt thầu`}
                          </span>
                          <span className="text-[11px] font-semibold text-[#E46E2E]">Escrow 100%</span>
                        </div>

                        {/* CTA Button */}
                        <button
                          type="button"
                          onClick={() => handleNavigate(`/auctions/${lot.id}`)}
                          className={`w-full h-10 mt-2 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer ${
                            isLive
                              ? 'bg-[#E46E2E] hover:bg-[#D05C1E] text-white'
                              : isUpcoming
                              ? 'bg-[#FAF9F5] hover:bg-[#E5E2DA] border border-[#E5E2DA] text-[#1b1c1a]'
                              : 'bg-neutral-100 hover:bg-neutral-200 text-[#434343]'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[16px]">
                            {isLive ? 'gavel' : isUpcoming ? 'visibility' : 'receipt_long'}
                          </span>
                          <span>
                            {isLive
                              ? 'Vào phòng đấu giá (Live)'
                              : isUpcoming
                              ? 'Xem chi tiết & Đặt hẹn'
                              : 'Xem biên bản đấu giá'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* 5. Footer */}
      <CatalogFooter />
    </div>
  );
}

export default AuctionDiscoveryPage;

