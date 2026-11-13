import { useState, useEffect, useMemo } from 'react';
import { formatVND } from '../../utils/currency';
import { isAuctionClosed } from '../../api/auction';

export const LiveBiddingCockpit = ({
  auction,
  onPlaceBid,
  onBuyNow,
  onDeposit,
  isPlacingBid = false,
  isDepositing = false,
  depositError = null,
  error = null,
  successFeedback = null,
}) => {
  // Đồng hồ chạy theo mốc kết thúc do SERVER trả về (`endsAtMs`, suy ra từ ends_in_seconds/end_time).
  // Khi server gia hạn anti-sniping, mốc này dịch chuyển và đồng hồ tự cập nhật ở lần polling kế tiếp.
  const [now, setNow] = useState(() => Date.now());
  const [mountedAt] = useState(() => Date.now());
  const [baselineExtensions] = useState(() => auction?.extensionCount ?? 0);
  const [showBuyNowConfirm, setShowBuyNowConfirm] = useState(false);

  // Current highest bid and live bid list from props/state
  const currentPrice = auction?.currentHighestBid || 31250000;
  const increment = auction?.minimumBidIncrement || 500000;
  const minimumNextBid = auction?.minimumNextBid || currentPrice + increment;

  // Optional settings checks
  const isDepositRequired = Boolean(auction?.depositRequired);
  const hasDeposited = auction?.myDepositStatus === 'HELD';
  const depositAmount = auction?.depositAmount || 0;
  const requiresDeposit = isDepositRequired && !hasDeposited;

  const hasBuyNow = Boolean(auction?.buyNowPrice);
  const buyNowPrice = auction?.buyNowPrice || 0;
  const isReserveMet = auction?.reserveMet !== false;

  // Selected bid amount state (derives to minimumNextBid if null or outdated)
  const [selectedBid, setSelectedBid] = useState(null);
  const bidAmount =
    selectedBid !== null && selectedBid >= minimumNextBid ? selectedBid : minimumNextBid;

  // Tick every second to re-derive the countdown
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const secondsRemaining = useMemo(() => {
    if (typeof auction?.endsAtMs === 'number') {
      return Math.max(0, Math.ceil((auction.endsAtMs - now) / 1000));
    }
    // Dữ liệu không có mốc tuyệt đối: đếm lùi từ ends_in_seconds tính từ lúc mount
    const base = auction?.endsInSeconds ?? 342;
    return Math.max(0, base - Math.floor((now - mountedAt) / 1000));
  }, [auction?.endsAtMs, auction?.endsInSeconds, now, mountedAt]);

  const isClosed = secondsRemaining === 0 || isAuctionClosed(auction?.status);
  const extensionCount = auction?.extensionCount ?? 0;
  // Server đã gia hạn thêm kể từ khi người dùng vào phòng
  const isExtended = extensionCount > baselineExtensions;

  // Format seconds into HH : MM : SS
  const { hours, minutes, seconds, isCritical } = useMemo(() => {
    const h = Math.floor(secondsRemaining / 3600);
    const m = Math.floor((secondsRemaining % 3600) / 60);
    const s = secondsRemaining % 60;
    return {
      hours: String(h).padStart(2, '0'),
      minutes: String(m).padStart(2, '0'),
      seconds: String(s).padStart(2, '0'),
      isCritical: secondsRemaining > 0 && secondsRemaining < 60,
    };
  }, [secondsRemaining]);

  // Preset quick chips (+500k, +1M, +2M)
  const quickChips = [
    { label: `+${formatVND(increment)}`, add: increment },
    { label: `+${formatVND(increment * 2)}`, add: increment * 2 },
    { label: `+${formatVND(increment * 4)}`, add: increment * 4 },
  ];

  const handleQuickAdd = (add) => {
    setSelectedBid(currentPrice + add);
  };

  const handleStep = (direction) => {
    if (direction === 'inc') {
      setSelectedBid(bidAmount + increment);
    } else if (direction === 'dec') {
      setSelectedBid(Math.max(minimumNextBid, bidAmount - increment));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (bidAmount < minimumNextBid || isPlacingBid || isClosed) return;

    // Việc gia hạn chống giật thầu do server quyết định; UI chỉ hiển thị kết quả ở lần đồng bộ kế tiếp.
    onPlaceBid?.(bidAmount);
  };

  return (
    <div className="space-y-4">
      {/* CARD 1: LIVE BIDDING CONSOLE */}
      <div className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-5 sm:p-6 shadow-2xs relative">
        {/* 1. Countdown Header */}
        <div className="flex items-center justify-between pb-4 border-b border-surface-container-high">
          <div className="flex items-center space-x-2">
            <span
              className={`material-symbols-outlined text-[20px] ${
                isCritical ? 'text-rose-600 animate-bounce' : 'text-brand'
              }`}
            >
              timer
            </span>
            <span className="text-xs sm:text-sm font-semibold text-on-surface">Thời gian còn lại</span>
          </div>

          <div
            className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              isCritical
                ? 'bg-rose-50 border border-rose-200 text-rose-700 animate-pulse'
                : 'bg-surface-container-low border border-surface-container-high text-secondary'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${isCritical ? 'bg-rose-600' : 'bg-emerald-600'}`}
            ></span>
            <span>
              {isClosed
                ? 'Phiên đã khép lại'
                : isExtended
                  ? `Đã gia hạn (lần ${extensionCount}${auction?.maxExtensions ? `/${auction.maxExtensions}` : ''})`
                  : 'Sàn đang mở trực tiếp'}
            </span>
          </div>
        </div>

        {/* Anti-Sniping Alert Banner (dữ liệu gia hạn lấy từ server) */}
        {isExtended && !isClosed && (
          <div className="my-3 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-center gap-2.5 shadow-xs animate-in fade-in slide-in-from-top-1">
            <span className="material-symbols-outlined text-[20px] text-[#E46E2E] shrink-0 animate-spin">
              history
            </span>
            <div className="leading-snug">
              <span className="font-bold uppercase tracking-wider text-[#E46E2E] block">
                ⚡ Cảnh báo gia hạn chống giật thầu
              </span>
              <span>
                Máy chủ đã tự động gia hạn phiên do có lượt đặt giá hợp lệ trong những giây cuối
                (đã gia hạn {extensionCount} lần). Đồng hồ bên dưới là thời gian còn lại mới nhất.
              </span>
            </div>
          </div>
        )}

        {isCritical && !isExtended && (
          <div className="my-3 p-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs flex items-center gap-2 shadow-xs animate-pulse">
            <span className="material-symbols-outlined text-[20px] text-rose-600 shrink-0">
              warning
            </span>
            <div className="leading-snug">
              <span className="font-bold text-rose-700">60 giây quyết định:</span> Bất kỳ lượt đặt giá nào lúc này sẽ tự động gia hạn thêm 2 phút để chống giật thầu phút chót.
            </div>
          </div>
        )}

        {/* 2. Digital Countdown Display */}
        <div className="py-4 text-center">
          <div
            className={`font-black text-4xl sm:text-5xl tracking-tight tabular-nums font-mono flex items-center justify-center gap-1 ${
              isCritical ? 'text-rose-600' : 'text-on-surface'
            }`}
          >
            <span>{hours}</span>
            <span className={`${isCritical ? 'text-rose-400' : 'text-secondary/60'} font-light -mt-1`}>
              :
            </span>
            <span>{minutes}</span>
            <span className={`${isCritical ? 'text-rose-400' : 'text-secondary/60'} font-light -mt-1`}>
              :
            </span>
            <span className={isCritical ? 'text-rose-600' : 'text-brand'}>{seconds}</span>
          </div>
          <div className="flex justify-center gap-8 sm:gap-11 text-[11px] font-medium text-secondary uppercase tracking-wider mt-1.5">
            <span>Giờ</span>
            <span>Phút</span>
            <span>Giây</span>
          </div>
        </div>

        {/* 3. Highest Current Bid Box */}
        <div className="bg-surface-container-low/70 border border-surface-container-high rounded-xl p-4 sm:p-5 my-3">
          <div className="flex justify-between items-baseline mb-1">
            <span className="text-xs sm:text-sm font-medium text-secondary">Giá cao nhất hiện tại</span>
            {isReserveMet ? (
              <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                <span className="material-symbols-outlined text-[13px] text-emerald-700">check_circle</span>
                <span>Đã đạt giá sàn</span>
              </span>
            ) : (
              <span className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                <span className="material-symbols-outlined text-[13px] text-amber-700">info</span>
                <span>Chưa đạt giá sàn</span>
              </span>
            )}
          </div>

          <div className="text-on-surface font-bold text-3xl sm:text-4xl tabular-nums tracking-tight font-sans">
            {formatVND(currentPrice)}
          </div>

          <div className="flex items-center justify-between text-xs sm:text-sm text-secondary mt-2 pt-2 border-t border-surface-container-high/80">
            <span>
              Giá đặt tối thiểu tiếp theo:{' '}
              <strong className="text-on-surface font-semibold tabular-nums">
                {formatVND(minimumNextBid)}
              </strong>
            </span>
            <span className="text-xs text-brand font-medium">
              (Bước giá: +{formatVND(increment)})
            </span>
          </div>
        </div>

        {/* 4. Quick Increment Presets */}
        <div className="space-y-1.5 mb-3">
          <label className="text-xs font-medium text-secondary tracking-wide block">
            Chọn nhanh mức tăng:
          </label>
          <div className="grid grid-cols-3 gap-2">
            {quickChips.map((chip, idx) => {
              const targetBid = currentPrice + chip.add;
              const isSelected = bidAmount === targetBid;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleQuickAdd(chip.add)}
                  className={`py-2 px-2 border rounded-lg text-xs font-semibold tabular-nums transition-all text-center cursor-pointer ${
                    isSelected
                      ? 'border-brand bg-brand text-white shadow-2xs'
                      : 'bg-surface-container-lowest border-surface-container-high hover:border-brand text-on-surface hover:text-brand'
                  }`}
                >
                  <span>{chip.label}</span>
                  <span
                    className={`block text-[10px] font-normal truncate mt-0.5 ${
                      isSelected ? 'text-white/90' : 'text-secondary'
                    }`}
                  >
                    ({formatVND(targetBid)})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Deposit Requirement Banner & Status */}
        {requiresDeposit && !isClosed && (
          <div className="my-3 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 space-y-2">
            <div className="flex items-center gap-2 font-bold text-xs text-[#E46E2E]">
              <span className="material-symbols-outlined text-[18px]">lock</span>
              <span>Yêu cầu ký quỹ đặt cọc để tham gia</span>
            </div>
            <p className="text-xs text-amber-950 leading-relaxed">
              Phiên này yêu cầu đặt cọc <strong className="font-semibold">{formatVND(depositAmount)}</strong> để tham gia trả giá hoặc mua ngay. Tiền cọc giữ trong ví Escrow và hoàn lại nếu không thắng.
            </p>
            {depositError && (
              <div className="p-2 rounded bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                {depositError}
              </div>
            )}
            <button
              type="button"
              onClick={onDeposit}
              disabled={isDepositing}
              className="w-full py-2.5 bg-[#E46E2E] hover:bg-[#D05C1E] text-white font-bold rounded-lg text-xs tracking-wide shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isDepositing ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                  <span>Đang xử lý đặt cọc ví...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[16px]">account_balance_wallet</span>
                  <span>Đặt cọc tham gia • {formatVND(depositAmount)}</span>
                </>
              )}
            </button>
          </div>
        )}

        {isDepositRequired && hasDeposited && (
          <div className="my-2 p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-1.5 font-medium">
            <span className="material-symbols-outlined text-[16px] text-emerald-600">verified</span>
            <span>Bạn đã đặt cọc {formatVND(depositAmount)} thành công • Đủ điều kiện tham gia trả giá.</span>
          </div>
        )}

        {/* 5. Custom Bid Input */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-secondary tracking-wide block">
              Mức giá đặt của bạn:
            </label>
            <div className="relative flex items-center">
              <input
                type="text"
                readOnly
                value={formatVND(bidAmount)}
                className="w-full pl-3.5 pr-20 py-3 bg-surface-container-lowest border border-surface-container-high rounded-lg text-on-surface text-lg sm:text-xl font-bold tabular-nums focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand"
              />
              <div className="absolute right-2 flex items-center space-x-1">
                <button
                  type="button"
                  onClick={() => handleStep('dec')}
                  disabled={bidAmount <= minimumNextBid}
                  className="w-8 h-8 rounded bg-surface-container hover:bg-surface-container-high disabled:opacity-40 disabled:cursor-not-allowed text-on-surface flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
                  title="Giảm 1 bước giá"
                >
                  -
                </button>
                <button
                  type="button"
                  onClick={() => handleStep('inc')}
                  className="w-8 h-8 rounded bg-surface-container hover:bg-surface-container-high text-on-surface flex items-center justify-center font-bold text-sm cursor-pointer transition-colors"
                  title="Tăng 1 bước giá"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* Feedback message */}
          {error && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[16px]">error</span>
              <span>{error}</span>
            </div>
          )}

          {successFeedback && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-1.5 animate-fade-in">
              <span className="material-symbols-outlined text-[16px]">check_circle</span>
              <span>{successFeedback}</span>
            </div>
          )}

          {/* 6. Main Action Button: Place Bid */}
          <button
            type="submit"
            disabled={isPlacingBid || isClosed || requiresDeposit}
            className="w-full py-3.5 bg-brand hover:bg-brand-hover disabled:bg-surface-container disabled:text-secondary disabled:cursor-not-allowed text-white font-bold rounded-lg text-base tracking-wide shadow-xs transition-all duration-150 active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer"
          >
            {isPlacingBid ? (
              <>
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                <span>Đang gửi mức giá...</span>
              </>
            ) : isClosed ? (
              <span>Phiên đấu giá đã khép lại</span>
            ) : requiresDeposit ? (
              <span>Vui lòng đặt cọc để đặt giá</span>
            ) : (
              <>
                <span>Đặt giá thầu • {formatVND(bidAmount)}</span>
                <span className="material-symbols-outlined text-[20px]">gavel</span>
              </>
            )}
          </button>

          {/* 6.1 Buy Now Action Button */}
          {hasBuyNow && !isClosed && (
            <div className="pt-2 border-t border-surface-container-high/60">
              <button
                type="button"
                onClick={() => {
                  if (requiresDeposit) {
                    onDeposit?.();
                  } else {
                    setShowBuyNowConfirm(true);
                  }
                }}
                disabled={isPlacingBid}
                className="w-full py-3 bg-gradient-to-r from-amber-500 to-[#E46E2E] hover:from-amber-600 hover:to-[#D05C1E] text-white font-bold rounded-lg text-sm tracking-wide shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px]">shopping_bag</span>
                <span>Mua ngay • {formatVND(buyNowPrice)}</span>
              </button>
              <p className="text-[10px] text-center text-secondary mt-1">
                Chốt phiên thắng cuộc ngay lập tức theo mức giá do Người bán niêm yết
              </p>
            </div>
          )}
        </form>

        {/* Modal xác nhận Mua ngay */}
        {showBuyNowConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
            <div className="w-full max-w-sm bg-white rounded-2xl p-6 shadow-2xl border border-surface-container-high space-y-4 animate-in zoom-in-95">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-orange-100 text-[#E46E2E] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]">shopping_bag</span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-on-surface">Xác nhận Mua ngay</h3>
                  <p className="text-xs text-secondary">Chốt phiên lập tức</p>
                </div>
              </div>
              <p className="text-xs text-secondary leading-relaxed">
                Bạn có chắc chắn muốn chốt mua ngay lô đấu giá này với mức giá{' '}
                <strong className="text-[#E46E2E] font-bold font-sans text-sm">{formatVND(buyNowPrice)}</strong>?
                Sau khi xác nhận, phiên sẽ dừng lại ngay và bạn sẽ là người thắng cuộc.
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBuyNowConfirm(false)}
                  className="px-4 py-2 text-xs font-semibold text-secondary hover:bg-neutral-100 rounded-lg transition cursor-pointer"
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowBuyNowConfirm(false);
                    if (onBuyNow) {
                      onBuyNow(buyNowPrice);
                    } else {
                      onPlaceBid?.(buyNowPrice);
                    }
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#E46E2E] hover:bg-[#D05C1E] rounded-lg transition shadow-xs cursor-pointer"
                >
                  Xác nhận mua ngay
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 7. Anti-Sniping Policy Box */}
        <div className="mt-3 p-3 bg-surface-container-low/70 border border-surface-container-high rounded-lg flex items-start gap-2.5">
          <span className="material-symbols-outlined text-brand text-[18px] shrink-0 mt-0.5">
            shield
          </span>
          <p className="text-secondary text-xs leading-relaxed">
            <strong className="text-on-surface font-semibold">Bảo vệ chống giật thầu phút chót:</strong> Mọi lượt đặt giá gửi đi trong 60 giây cuối cùng sẽ tự động gia hạn đồng hồ đếm ngược thêm 2 phút nhằm đảm bảo sự công bằng cho tất cả nhà sưu tầm.
          </p>
        </div>
      </div>

      {/* CARD 2: REAL-TIME FLOOR BID ACTIVITY STREAM */}
      <div className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-5 shadow-2xs">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
            <h4 className="font-bold text-on-surface text-xs sm:text-sm">
              Diễn biến trả giá trực tiếp ({auction?.bids?.length || 0} lượt)
            </h4>
          </div>
          <span className="text-[11px] text-secondary">Sổ cái thời gian thực</span>
        </div>

        {/* Scrollable Log of Bids */}
        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {auction?.bids?.length ? (
            auction.bids.map((b, idx) => {
              const isLeading = idx === 0 || b.isWinning;
              return (
                <div
                  key={b.id || idx}
                  className={`p-2.5 rounded-lg flex items-center justify-between text-xs sm:text-sm transition-all ${
                    isLeading
                      ? 'bg-orange-50/70 border border-brand/40 shadow-2xs'
                      : 'bg-surface-container-lowest border border-surface-container-high'
                  }`}
                >
                  <div className="flex items-center space-x-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isLeading ? 'bg-brand' : 'bg-surface-container-highest'
                      }`}
                    ></span>
                    <div>
                      <span className="font-medium text-on-surface">{b.bidderName}</span>
                      {b.bidderLocation && (
                        <span className="text-[11px] text-secondary ml-1.5">
                          • {b.bidderLocation}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right">
                    <span
                      className={`tabular-nums ${
                        isLeading ? 'font-bold text-on-surface' : 'font-medium text-secondary'
                      }`}
                    >
                      {formatVND(b.amount)}
                    </span>
                    <div className="flex items-center justify-end gap-1.5 text-[10px] mt-0.5">
                      <span className="text-secondary">{b.timestamp || 'Vừa xong'}</span>
                      <span
                        className={`px-1.5 py-0.2 rounded font-semibold text-[10px] ${
                          isLeading
                            ? 'bg-brand text-white'
                            : 'bg-surface-container text-secondary'
                        }`}
                      >
                        {b.badge || (isLeading ? 'Dẫn đầu' : 'Bị vượt giá')}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <p className="text-xs text-secondary text-center py-4">
              Chưa có lượt trả giá nào. Hãy là người đầu tiên đặt giá!
            </p>
          )}
        </div>

        {/* Status indicator */}
        <div className="flex items-center justify-center gap-1.5 text-[11px] text-secondary mt-3 pt-2 border-t border-surface-container-high">
          <span className="material-symbols-outlined text-[14px] text-emerald-600">
            verified_user
          </span>
          <span>Thanh toán được bảo đảm bởi Hệ thống ký quỹ NEXUS</span>
        </div>
      </div>
    </div>
  );
};

export default LiveBiddingCockpit;
