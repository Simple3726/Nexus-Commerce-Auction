import { useState, useEffect } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { AuctionTopStatusBar } from '../../components/auction/AuctionTopStatusBar';
import { AuctionMediaViewer } from '../../components/auction/AuctionMediaViewer';
import { AuctionCertificateCard } from '../../components/auction/AuctionCertificateCard';
import { AuctionSellerCard } from '../../components/auction/AuctionSellerCard';
import { AuctionSpecsAndProvenance } from '../../components/auction/AuctionSpecsAndProvenance';
import { LiveBiddingCockpit } from '../../components/auction/LiveBiddingCockpit';
import { getAuctionDetail, placeBid } from '../../api/auction';
import { mockAuctionDetail } from '../../data/mockAuctionDetail';
import { formatVND } from '../../utils/currency';

export const LiveAuctionRoomPage = ({ auctionId }) => {
  const [auction, setAuction] = useState(mockAuctionDetail);
  const [isPlacingBid, setIsPlacingBid] = useState(false);
  const [bidError, setBidError] = useState(null);
  const [successFeedback, setSuccessFeedback] = useState(null);

  // Fetch auction details if auctionId is provided
  useEffect(() => {
    let isMounted = true;
    const fetchDetail = async () => {
      try {
        const res = await getAuctionDetail(auctionId);
        if (isMounted && res.success) {
          setAuction(res.data);
        }
      } catch (err) {
        console.error('Failed to load auction detail:', err);
      }
    };

    fetchDetail();
    return () => {
      isMounted = false;
    };
  }, [auctionId]);

  // Handle Placing a new Bid
  const handlePlaceBid = async (amount) => {
    setIsPlacingBid(true);
    setBidError(null);
    setSuccessFeedback(null);

    try {
      const res = await placeBid({
        auctionId: auction?.id,
        amount,
      });

      if (res.success) {
        // Optimistically update auction state with user's new winning bid
        setAuction((prev) => {
          const newBid = {
            id: `bid-user-${Date.now()}`,
            bidderName: 'You (Leading Bidder)',
            bidderLocation: 'Vietnam',
            amount: amount,
            timestamp: 'Just now',
            isWinning: true,
            badge: 'Winning',
          };

          // Mark previous bids as outbid
          const updatedBids = [
            newBid,
            ...(prev.bids || []).map((b) => ({ ...b, isWinning: false, badge: 'Outbid' })),
          ];

          return {
            ...prev,
            currentHighestBid: amount,
            bids: updatedBids,
          };
        });

        setSuccessFeedback(`Bid placed successfully for ${formatVND(amount)}! You are currently the highest bidder.`);
        setTimeout(() => setSuccessFeedback(null), 5000);
      }
    } catch (err) {
      setBidError(err.message || 'Failed to place bid. Please try again.');
    } finally {
      setIsPlacingBid(false);
    }
  };

  return (
    <div className="bg-surface text-on-surface min-h-screen flex flex-col font-sans selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* 1. Top Navigation Bar */}
      <CatalogHeader cartCount={2} />

      {/* 2. Top Status Bar */}
      <AuctionTopStatusBar auction={auction} />

      {/* 3. Main Live Auction Room Canvas */}
      <main className="w-full max-w-[1360px] mx-auto px-4 sm:px-6 md:px-10 py-6 flex-grow">
        {/* Breadcrumb Navigation */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center space-x-2 text-xs sm:text-sm text-secondary mb-4 flex-wrap"
        >
          <a href="/" className="hover:text-on-surface transition-colors">
            Home
          </a>
          <span className="text-secondary/50">/</span>
          <a href="/auctions" className="hover:text-on-surface transition-colors">
            Live Auctions
          </a>
          <span className="text-secondary/50">/</span>
          <span className="text-secondary">{auction?.category || 'Haute Horology & Timepieces'}</span>
          <span className="text-secondary/50">/</span>
          <span className="text-on-surface font-semibold truncate max-w-xs md:max-w-none">
            {auction?.title || 'Aether Chrono-01 Tourbillon'}
          </span>
        </nav>

        {/* Hero Lot Header: Title, Subtitle, Lot Code & Estimate Range */}
        <div className="mb-6 pb-6 border-b border-surface-container-high flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded bg-surface-container-high font-mono text-xs font-bold text-on-surface">
                {auction?.lotCode || 'LOT #4092'}
              </span>
              <span className="text-xs uppercase tracking-wider font-semibold text-secondary">
                {auction?.category || 'Haute Horology & Timepieces'}
              </span>
              <span className="text-secondary/50 hidden sm:inline">•</span>
              <span className="inline-flex items-center gap-1 text-xs text-emerald-800 font-semibold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 inline-block"></span>
                <span>WOSTEP Inspected • Mint 100%</span>
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-on-surface tracking-tight">
              {auction?.title || 'Aether Chrono-01 Flying Tourbillon (Prototype No. 1)'}
            </h1>

            <p className="text-sm sm:text-base text-secondary">
              {auction?.subtitle || 'Single-Piece Prototype • Grade 5 Titanium • 60-Second Flying Tourbillon'}
            </p>
          </div>

          <div className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-3.5 sm:p-4 text-left md:text-right shrink-0 shadow-2xs self-start md:self-auto">
            <span className="text-xs font-medium text-secondary block">
              Auction Estimate
            </span>
            <div className="text-base sm:text-lg font-bold text-on-surface tabular-nums">
              {formatVND(auction?.estimateMin || 30000000)} – {formatVND(auction?.estimateMax || 45000000)}
            </div>
            <span className="text-[11px] text-secondary/80 block mt-0.5">
              Starting Bid:{' '}
              <strong className="text-on-surface font-semibold">
                {formatVND(auction?.startingPrice || 25000000)}
              </strong>
            </span>
          </div>
        </div>

        {/* Two-Column Split Architecture (7 Cols : 5 Cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT COLUMN: Asset Overview, Gallery, Certificate & Specs (7 Cols) */}
          <div className="lg:col-span-7 space-y-6">
            <AuctionMediaViewer images={auction?.images} />

            <AuctionCertificateCard certificate={auction?.certificate} />

            <AuctionSellerCard seller={auction?.seller} />

            <AuctionSpecsAndProvenance
              description={auction?.description}
              specifications={auction?.specifications}
              provenance={auction?.provenance}
            />
          </div>

          {/* RIGHT COLUMN: Live Bidding Cockpit & Ledger (5 Cols) */}
          <div className="lg:col-span-5 sticky top-36 space-y-6">
            <LiveBiddingCockpit
              auction={auction}
              onPlaceBid={handlePlaceBid}
              isPlacingBid={isPlacingBid}
              error={bidError}
              successFeedback={successFeedback}
            />
          </div>
        </div>

        {/* 4. Upcoming Lots in This Auction Session */}
        {auction?.upcomingLots && auction.upcomingLots.length > 0 && (
          <section className="mt-14 pt-8 border-t border-surface-container-high">
            <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
              <div>
                <h3 className="text-lg sm:text-xl font-bold text-on-surface">
                  Upcoming Lots in This Session
                </h3>
                <p className="text-xs sm:text-sm text-secondary mt-0.5">
                  Curated lots scheduled for bidding immediately following the conclusion of this lot
                </p>
              </div>
              <a
                href="/products"
                className="text-xs sm:text-sm font-semibold text-brand hover:text-brand-dark flex items-center gap-1"
              >
                <span>View Full Catalog</span>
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
                      <span className="text-[11px] text-secondary">Starting Bid:</span>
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
            NEXUS Escrow Custody &amp; Bidding Standards
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-surface-container-lowest border border-surface-container-high flex items-center justify-center text-brand shrink-0 font-bold text-sm shadow-2xs">
                1
              </div>
              <div>
                <h4 className="text-sm font-semibold text-on-surface">Transparent Live Bidding</h4>
                <p className="text-xs text-secondary mt-1 leading-relaxed">
                  All floor bids are synchronized in real time. Dynamic anti-sniping protection automatically extends the clock on last-second bids.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-surface-container-lowest border border-surface-container-high flex items-center justify-center text-brand shrink-0 font-bold text-sm shadow-2xs">
                2
              </div>
              <div>
                <h4 className="text-sm font-semibold text-on-surface">Escrow Custody Protection</h4>
                <p className="text-xs text-secondary mt-1 leading-relaxed">
                  Winning bid amounts are held in neutral escrow vaulting and never settled directly to sellers before authenticated receipt.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-surface-container-lowest border border-surface-container-high flex items-center justify-center text-brand shrink-0 font-bold text-sm shadow-2xs">
                3
              </div>
              <div>
                <h4 className="text-sm font-semibold text-on-surface">48-Hour Inspection &amp; Release</h4>
                <p className="text-xs text-secondary mt-1 leading-relaxed">
                  Every collector is granted 48 hours upon physical receipt to verify authenticity and mechanical operation before settlement release.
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
