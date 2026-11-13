import { useState, useEffect, useCallback } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { AuctionTopStatusBar } from '../../components/auction/AuctionTopStatusBar';
import { AuctionMediaViewer } from '../../components/auction/AuctionMediaViewer';
import { AuctionCertificateCard } from '../../components/auction/AuctionCertificateCard';
import { AuctionSellerCard } from '../../components/auction/AuctionSellerCard';
import { AuctionSpecsAndProvenance } from '../../components/auction/AuctionSpecsAndProvenance';
import { LiveBiddingCockpit } from '../../components/auction/LiveBiddingCockpit';
import { getAuctionDetail, placeBid, depositAuction } from '../../api/auction';
import { getAccessToken } from '../../api/client';
import { useAuctionPolling } from '../../hooks/useAuctionPolling';
import { formatVND } from '../../utils/currency';

/** Bỏ các khóa undefined để snapshot realtime không ghi đè dữ liệu tĩnh đã có. */
function definedOnly(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

export const LiveAuctionRoomPage = ({ auctionId }) => {
  const [auction, setAuction] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isPlacingBid, setIsPlacingBid] = useState(false);
  const [bidError, setBidError] = useState(null);
  const [successFeedback, setSuccessFeedback] = useState(null);
  const [isDepositing, setIsDepositing] = useState(false);
  const [depositError, setDepositError] = useState(null);

  const handleNavigate = (path) => {
    if (window.nexusNavigate) {
      window.nexusNavigate(path);
    } else {
      window.location.href = path;
    }
  };

  // Fetch auction details (lần tải đầu tiên)
  useEffect(() => {
    let isMounted = true;
    const fetchDetail = async () => {
      setIsLoading(true);
      try {
        const res = await getAuctionDetail(auctionId);
        if (isMounted) {
          if (res?.success && res?.data) {
            setAuction(res.data);
          } else {
            setAuction(null);
          }
        }
      } catch (err) {
        console.error('Không thể tải chi tiết phiên đấu giá:', err);
        if (isMounted) {
          setAuction(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchDetail();
    return () => {
      isMounted = false;
    };
  }, [auctionId]);

  // Realtime: polling GET /auctions/{id} + /auctions/{id}/bids mỗi 3 giây
  const handleSnapshot = useCallback(({ auction: fresh, bids }) => {
    setAuction((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        ...definedOnly(fresh),
        bids: bids ?? fresh.bids ?? prev.bids,
      };
    });
  }, []);

  const { refresh, connection } = useAuctionPolling({
    auctionId,
    enabled: Boolean(auction),
    onSnapshot: handleSnapshot,
  });

  // Handle Placing a new Bid (Authenticated API: Cần JWT)
  const handlePlaceBid = async (amount) => {
    if (!auction) return;
    const token = getAccessToken();
    if (!token) {
      const redirectPath = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
      if (window.nexusNavigate) {
        window.nexusNavigate(redirectPath);
      } else {
        window.location.assign(redirectPath);
      }
      return;
    }
    setIsPlacingBid(true);
    setBidError(null);
    setSuccessFeedback(null);

    try {
      const res = await placeBid({
        auctionId: auction.id,
        amount,
      });

      if (res.success) {
        const confirmedPrice = Number(res.data?.current_price ?? res.data?.currentPrice);
        if (Number.isFinite(confirmedPrice)) {
          setAuction((prev) => (prev ? { ...prev, currentHighestBid: confirmedPrice } : prev));
        }

        setSuccessFeedback(`Đặt giá thành công ở mức ${formatVND(amount)}! Bạn hiện là người trả giá cao nhất.`);
        setTimeout(() => setSuccessFeedback(null), 5000);
      }
    } catch (err) {
      setBidError(err.message || 'Không thể đặt giá thầu. Vui lòng thử lại.');
    } finally {
      setIsPlacingBid(false);
      // Đồng bộ ngay giá/sổ cái/thời gian gia hạn từ server thay vì tự dựng dữ liệu cục bộ
      refresh();
    }
  };

  const handleDeposit = async () => {
    if (!auction) return;
    const token = getAccessToken();
    if (!token) {
      const redirectPath = `/login?redirect=${encodeURIComponent(window.location.pathname)}`;
      if (window.nexusNavigate) {
        window.nexusNavigate(redirectPath);
      } else {
        window.location.assign(redirectPath);
      }
      return;
    }
    setIsDepositing(true);
    setDepositError(null);
    try {
      await depositAuction(auction.id);
      setAuction((prev) => (prev ? { ...prev, myDepositStatus: 'HELD' } : prev));
      setSuccessFeedback('Ký quỹ đặt cọc thành công! Bạn đã đủ điều kiện tham gia đấu giá.');
      setTimeout(() => setSuccessFeedback(null), 5000);
      refresh();
    } catch (err) {
      const msg = err.message || '';
      if (msg.includes('insufficient') || msg.includes('số dư') || msg.includes('DEPOSIT_FAILED')) {
        setDepositError('Số dư ví của bạn không đủ để đặt cọc. Vui lòng nạp thêm tiền vào ví.');
      } else {
        setDepositError(msg || 'Không thể đặt cọc. Vui lòng kiểm tra lại ví cá nhân.');
      }
    } finally {
      setIsDepositing(false);
    }
  };

  const handleBuyNow = async (price) => {
    if (!auction) return;
    return handlePlaceBid(price || auction.buyNowPrice);
  };

  if (isLoading) {
    return (
      <div className="bg-surface text-on-surface min-h-screen flex flex-col font-sans">
        <CatalogHeader cartCount={2} />
        <main className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10 py-20 flex-grow flex flex-col items-center justify-center text-center gap-4">
          <div className="w-12 h-12 rounded-full border-3 border-brand border-t-transparent animate-spin" />
          <p className="text-sm font-semibold text-secondary">Đang tải thông tin phòng đấu giá...</p>
        </main>
        <CatalogFooter />
      </div>
    );
  }

  if (!auction) {
    return (
      <div className="bg-surface text-on-surface min-h-screen flex flex-col font-sans">
        <CatalogHeader cartCount={2} />
        <main className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10 py-20 flex-grow flex items-center justify-center">
          <div className="bg-surface-container-lowest border border-surface-container-high rounded-2xl p-8 sm:p-12 max-w-md w-full text-center space-y-4 shadow-2xs">
            <div className="w-16 h-16 rounded-full bg-surface-container flex items-center justify-center text-secondary mx-auto">
              <span className="material-symbols-outlined text-[32px]">gavel</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-on-surface">
              Không tìm thấy phiên đấu giá
            </h1>
            <p className="text-xs sm:text-sm text-secondary leading-relaxed">
              Phiên đấu giá không tồn tại hoặc đã kết thúc
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => handleNavigate('/auctions')}
                className="px-6 py-3 bg-brand hover:bg-brand-hover text-white text-xs sm:text-sm font-bold rounded-xl transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                <span>Quay lại danh sách đấu giá</span>
              </button>
            </div>
          </div>
        </main>
        <CatalogFooter />
      </div>
    );
  }

  return (
    <div className="bg-surface text-on-surface min-h-screen flex flex-col font-sans selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* 1. Top Navigation Bar */}
      <CatalogHeader cartCount={2} />

      {/* 2. Top Status Bar */}
      <AuctionTopStatusBar auction={auction} />

      {/* 3. Main Live Auction Room Canvas */}
      <main className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10 py-6 flex-grow">
        {connection === 'reconnecting' && (
          <div
            role="status"
            className="mb-4 p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px] text-amber-600 animate-spin">
              sync_problem
            </span>
            <span>Mất kết nối máy chủ đấu giá, đang thử đồng bộ lại. Giá hiển thị có thể chưa mới nhất.</span>
          </div>
        )}
        {/* Breadcrumb Navigation */}
        <nav
          aria-label="Điều hướng phân cấp"
          className="flex items-center space-x-2 text-xs sm:text-sm text-secondary mb-4 flex-wrap"
        >
          <a href="/" className="hover:text-on-surface transition-colors">
            Trang chủ
          </a>
          <span className="text-secondary/50">/</span>
          <a href="/auctions" className="hover:text-on-surface transition-colors">
            Đấu giá trực tuyến
          </a>
          <span className="text-secondary/50">/</span>
          <span className="text-secondary">{auction.category || 'Vật phẩm sưu tầm'}</span>
          <span className="text-secondary/50">/</span>
          <span className="text-on-surface font-semibold truncate max-w-xs md:max-w-none">
            {auction.title}
          </span>
        </nav>

        {/* Hero Lot Header: Title, Subtitle, Lot Code & Estimate Range */}
        <div className="mb-6 pb-6 border-b border-surface-container-high flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded bg-surface-container-high font-mono text-xs font-bold text-on-surface">
                {auction.lotCode || 'LÔ ĐẤU GIÁ'}
              </span>
              <span className="text-xs uppercase tracking-wider font-semibold text-secondary">
                {auction.category || 'Vật phẩm sưu tầm'}
              </span>
              {auction.inspectionCertificate && (
                <>
                  <span className="text-secondary/50 hidden sm:inline">•</span>
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-800 font-semibold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 inline-block"></span>
                    <span>Đã có chứng chỉ kiểm định</span>
                  </span>
                </>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-on-surface tracking-tight">
              {auction.title}
            </h1>

            {auction.subtitle && (
              <p className="text-sm sm:text-base text-secondary">
                {auction.subtitle}
              </p>
            )}
          </div>

          <div className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-3.5 sm:p-4 text-left md:text-right shrink-0 shadow-2xs self-start md:self-auto">
            <span className="text-xs font-medium text-secondary block">
              Ước tính giá trị
            </span>
            <div className="text-base sm:text-lg font-bold text-on-surface tabular-nums">
              {formatVND(auction.estimateMin || auction.startingPrice || 0)} – {formatVND(auction.estimateMax || auction.currentHighestBid || 0)}
            </div>
            <span className="text-[11px] text-secondary/80 block mt-0.5">
              Giá khởi điểm:{' '}
              <strong className="text-on-surface font-semibold">
                {formatVND(auction.startingPrice || 0)}
              </strong>
            </span>
          </div>
        </div>

        {/* Two-Column Split Architecture (7 Cols : 5 Cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT COLUMN: Asset Overview, Gallery, Certificate & Specs (7 Cols) */}
          <div className="lg:col-span-7 space-y-6">
            <AuctionMediaViewer images={auction.images} />

            <AuctionCertificateCard certificate={auction.inspectionCertificate} />

            <AuctionSellerCard seller={auction.seller} auctionId={auction.id} />

            <AuctionSpecsAndProvenance
              description={auction.description}
              specifications={auction.specifications}
              provenance={auction.provenance}
            />
          </div>

          {/* RIGHT COLUMN: Live Bidding Cockpit & Ledger (5 Cols) */}
          <div className="lg:col-span-5 sticky top-36 space-y-6">
            <LiveBiddingCockpit
              auction={auction}
              onPlaceBid={handlePlaceBid}
              onBuyNow={handleBuyNow}
              onDeposit={handleDeposit}
              isPlacingBid={isPlacingBid}
              isDepositing={isDepositing}
              depositError={depositError}
              error={bidError}
              successFeedback={successFeedback}
            />
          </div>
        </div>

        {/* 4. Upcoming Lots in This Auction Session */}
        {auction.upcomingLots && auction.upcomingLots.length > 0 && (
          <section className="mt-14 pt-8 border-t border-surface-container-high">
            <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
              <div>
                <h3 className="text-lg sm:text-xl font-bold text-on-surface">
                  Các lô sắp đấu giá trong phiên này
                </h3>
                <p className="text-xs sm:text-sm text-secondary mt-0.5">
                  Các vật phẩm tuyển chọn sẽ lên sàn ngay sau khi lô đấu giá này khép lại
                </p>
              </div>
              <a
                href="/products"
                className="text-xs sm:text-sm font-semibold text-brand hover:text-brand-dark flex items-center gap-1"
              >
                <span>Xem toàn bộ danh mục</span>
                <span className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
              {auction.upcomingLots.map((lot) => (
                <div
                  key={lot.id}
                  className="bg-surface-container-lowest border border-surface-container-high rounded-xl overflow-hidden hover:shadow-md transition-shadow flex flex-col justify-between"
                >
                  <div className="relative aspect-4/3 bg-surface-container-low overflow-hidden">
                    <img
                      src={lot.thumbnail}
                      alt={lot.title}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-surface-container-lowest/90 backdrop-blur text-[11px] font-mono font-bold text-on-surface border border-surface-container-high">
                      {lot.lotCode}
                    </span>
                    <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-medium">
                      {lot.startsIn}
                    </span>
                  </div>

                  <div className="p-4 space-y-2">
                    <span className="text-[11px] font-medium text-secondary uppercase tracking-wider block">
                      {lot.category}
                    </span>
                    <h4 className="text-sm font-semibold text-on-surface line-clamp-1" title={lot.title}>
                      {lot.title}
                    </h4>
                    <div className="flex justify-between items-baseline pt-2 border-t border-surface-container-high">
                      <span className="text-[11px] text-secondary">Giá khởi điểm:</span>
                      <span className="text-sm font-bold text-on-surface font-sans">
                        {formatVND(lot.currentBid)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 5. Escrow Trust Standards Module */}
        <section className="mt-12 bg-surface-container-low/60 border border-surface-container-high rounded-2xl p-6 sm:p-8">
          <h3 className="text-base sm:text-lg font-bold text-on-surface mb-4 text-center sm:text-left">
            Tiêu chuẩn ký quỹ bảo chứng &amp; Đấu giá NEXUS
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-surface-container-lowest border border-surface-container-high flex items-center justify-center text-brand shrink-0 font-bold text-sm shadow-2xs">
                1
              </div>
              <div>
                <h4 className="text-sm font-semibold text-on-surface">Đấu giá trực tuyến minh bạch</h4>
                <p className="text-xs text-secondary mt-1 leading-relaxed">
                  Mọi lượt đặt giá trên sàn đều được đồng bộ thời gian thực. Cơ chế chống giật thầu phút chót tự động gia hạn đồng hồ khi có lượt trả giá sát giờ.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-surface-container-lowest border border-surface-container-high flex items-center justify-center text-brand shrink-0 font-bold text-sm shadow-2xs">
                2
              </div>
              <div>
                <h4 className="text-sm font-semibold text-on-surface">Bảo vệ ký quỹ độc lập</h4>
                <p className="text-xs text-secondary mt-1 leading-relaxed">
                  Khoản tiền trúng thầu được phong tỏa an toàn trong tài khoản ký quỹ trung gian và chỉ giải ngân cho người bán sau khi người mua xác nhận vật phẩm.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-surface-container-lowest border border-surface-container-high flex items-center justify-center text-brand shrink-0 font-bold text-sm shadow-2xs">
                3
              </div>
              <div>
                <h4 className="text-sm font-semibold text-on-surface">48 giờ đồng kiểm &amp; Giải ngân</h4>
                <p className="text-xs text-secondary mt-1 leading-relaxed">
                  Mỗi nhà sưu tầm có trọn 48 giờ kể từ khi nhận hàng thực tế để kiểm tra tính xác thực và tình trạng vận hành trước khi hoàn tất thanh toán.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 6. Shared Master Footer */}
      <CatalogFooter />
    </div>
  );
};

export default LiveAuctionRoomPage;
