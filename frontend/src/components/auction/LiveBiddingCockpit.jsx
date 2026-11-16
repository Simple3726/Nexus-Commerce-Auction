import React, { useState, useEffect } from 'react';
import { formatVND } from '../../utils/currency';
import { Card, CardContent, Button, Badge, Separator, Input } from '../ui';

const CLOSED_STATUSES = ['ENDED', 'SETTLED', 'COMPLETED', 'UNPAID', 'FAILED', 'CANCELLED'];

const resolveEndTimestampMs = (auction) => {
  if (typeof auction?.endsAtMs === 'number' && Number.isFinite(auction.endsAtMs)) {
    return auction.endsAtMs;
  }
  if (auction?.endTime) {
    const parsed = new Date(auction.endTime).getTime();
    if (Number.isFinite(parsed)) return parsed;
  }
  if (typeof auction?.endsInSeconds === 'number' && Number.isFinite(auction.endsInSeconds)) {
    return Date.now() + auction.endsInSeconds * 1000;
  }
  return 0;
};

const parseTimeRemaining = (endTimestampMs, nowMs) => {
  if (!endTimestampMs) {
    return { totalMs: 0, hours: '00', minutes: '00', seconds: '00', isUrgent: false };
  }
  const diff = endTimestampMs - nowMs;
  if (diff <= 0) {
    return { totalMs: 0, hours: '00', minutes: '00', seconds: '00', isUrgent: false };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    totalMs: diff,
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
    isUrgent: totalSeconds <= 30,
  };
};

export const LiveBiddingCockpit = ({
  auction,
  onPlaceBid,
  onBuyNow,
  onDeposit,
  isDepositing = false,
  depositError = null,
  isSubmitting: isSubmittingProp = false,
  isPlacingBid = false,
  bidError: bidErrorProp = null,
  error = null,
  bidSuccess: bidSuccessProp = null,
  successFeedback = null,
  transparent = false,
}) => {
  const [showBuyNowConfirm, setShowBuyNowConfirm] = useState(false);
  const endTimestampMs = resolveEndTimestampMs(auction);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const timeLeft = parseTimeRemaining(endTimestampMs, nowMs);

  const isSubmitting = isSubmittingProp || isPlacingBid;
  const bidError = bidErrorProp ?? error;
  const bidSuccess = bidSuccessProp ?? successFeedback;

  const isDepositRequired = Boolean(auction?.depositRequired);
  const hasDeposited = auction?.myDepositStatus === 'HELD';
  const depositAmount = auction?.depositAmount || 0;
  const requiresDeposit = isDepositRequired && !hasDeposited;
  const hasBuyNow = Boolean(auction?.buyNowPrice);
  const buyNowPrice = auction?.buyNowPrice || 0;

  const currentBid = auction?.currentBid ?? auction?.currentHighestBid ?? 0;
  const startingBid = auction?.startingBid ?? auction?.startingPrice ?? 0;
  const bidStep =
    auction?.bidStep ?? auction?.minimumBidIncrement ?? auction?.bidIncrement ?? 250000;
  const minValidBid = auction?.minimumNextBid ?? currentBid + bidStep;
  const isReserveMet =
    auction?.reserveMet !== undefined
      ? Boolean(auction.reserveMet)
      : auction?.isReserveMet !== undefined
        ? Boolean(auction.isReserveMet)
        : auction?.reservePrice !== undefined
          ? currentBid >= auction.reservePrice
          : true;

  const [userBid, setUserBid] = useState(null);
  const bidAmount =
    userBid === null
      ? minValidBid
      : userBid === 0
        ? 0
        : Math.max(userBid, minValidBid);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const isClosedStatus = CLOSED_STATUSES.includes(String(auction?.status || '').toUpperCase());
  const isEnded = isClosedStatus || timeLeft.totalMs <= 0;
  const isExtended = Boolean(auction?.antiSnipingExtended || (auction?.extensionCount ?? 0) > 0);

  const handleStep = (multiplier) => {
    const base = Math.max(bidAmount || minValidBid, minValidBid);
    const next = base + bidStep * multiplier;
    setUserBid(next < minValidBid ? minValidBid : next);
  };

  const handleQuickChip = (steps) => {
    setUserBid(currentBid + bidStep * steps);
  };

  const handleInputChange = (e) => {
    const raw = e.target.value.replace(/[^0-9]/g, '');
    setUserBid(raw ? parseInt(raw, 10) : 0);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isEnded || isSubmitting) return;
    onPlaceBid(bidAmount || minValidBid);
  };

  return (
    <Card
      id="live-bidding-cockpit"
      className={
        transparent
          ? 'h-full border-0 bg-transparent shadow-none rounded-none overflow-visible flex flex-col justify-between'
          : 'h-full border-surface-container-high bg-surface-container-lowest shadow-sm rounded-2xl overflow-hidden flex flex-col justify-between'
      }
    >
      <CardContent
        className={
          transparent
            ? 'p-2 sm:p-4 flex flex-col justify-between h-full gap-6'
            : 'p-6 sm:p-7 flex flex-col justify-between h-full gap-6'
        }
      >
        {/* PART 1: Thời gian đấu giá còn lại */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-secondary">
              Thời gian còn lại
            </span>
            {isEnded ? (
              <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700 text-[11px]">
                Đã kết thúc
              </Badge>
            ) : timeLeft.isUrgent ? (
              <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 text-[11px] animate-pulse">
                Dưới 30 giây
              </Badge>
            ) : (
              <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px]">
                Đang nhận giá
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-2 sm:gap-3">
            {[
              { value: timeLeft.hours, label: 'Giờ' },
              { value: timeLeft.minutes, label: 'Phút' },
              { value: timeLeft.seconds, label: 'Giây' },
            ].map((unit, idx) => (
              <React.Fragment key={unit.label}>
                <div
                  className={`rounded-xl border px-3 py-3 text-center transition-colors ${
                    timeLeft.isUrgent && !isEnded
                      ? 'border-amber-400 bg-amber-50/70'
                      : 'border-brand/30 bg-surface-container-low/60'
                  }`}
                >
                  <div className="text-2xl sm:text-3xl font-bold tabular-nums tracking-tight text-on-surface leading-none">
                    {unit.value}
                  </div>
                  <div className="mt-1.5 text-[11px] font-medium uppercase tracking-wider text-secondary">
                    {unit.label}
                  </div>
                </div>
                {idx < 2 && (
                  <span className="text-xl font-bold text-secondary/70 select-none">:</span>
                )}
              </React.Fragment>
            ))}
          </div>

          {isExtended && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-start gap-2">
              <span className="material-symbols-outlined text-[16px] text-amber-600 shrink-0 mt-0.5">bolt</span>
              <span>
                <strong>⚡ Cảnh báo gia hạn chống giật thầu:</strong>{' '}
                {(auction?.extensionCount ?? 0) > 0 && (
                  <span>
                    Đã gia hạn (lần {auction.extensionCount}
                    {auction?.maxExtensions ? `/${auction.maxExtensions}` : ''}).{' '}
                  </span>
                )}
                Phiên vừa được tự động gia hạn thêm 5 phút.
              </span>
            </div>
          )}

          {!isExtended && timeLeft.isUrgent && !isEnded && (
            <div className="rounded-xl bg-amber-50/80 border border-amber-200 px-3 py-2 text-xs text-amber-900">
              <strong>30 giây quyết định:</strong> Mọi lượt đặt giá mới sẽ tự động gia hạn thêm 5 phút (tối đa 2 lần).
            </div>
          )}

          {!isExtended && !timeLeft.isUrgent && !isEnded && (
            <p className="text-[11px] text-secondary flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[14px] text-brand">shield</span>
              <span>
                <strong>Bảo vệ chống giật thầu phút chót:</strong> Tự động cộng 5 phút khi có giá mới trong 30 giây cuối (tối đa 2 lần).
              </span>
            </p>
          )}
        </div>

        <Separator className="bg-surface-container-high" />

        {/* PART 2: Giá ban đầu & Giá hiện tại (nằm cách nhau trên dưới) */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs sm:text-sm font-medium text-secondary">
              Giá khởi điểm
            </span>
            <span className="text-sm sm:text-base font-semibold tabular-nums text-secondary">
              {formatVND(startingBid)}
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-4">
            <div className="space-y-1">
              <span className="text-xs sm:text-sm font-semibold text-on-surface block">
                Giá cao nhất hiện tại
              </span>
              {isReserveMet ? (
                <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px]">
                  Đã đạt giá sàn
                </Badge>
              ) : (
                <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700 text-[11px]">
                  Chưa đạt giá sàn
                </Badge>
              )}
            </div>
            <span className="text-2xl sm:text-3xl font-bold tabular-nums tracking-tight text-brand">
              {formatVND(currentBid)}
            </span>
          </div>
        </div>

        <Separator className="bg-surface-container-high" />

        {/* PART 3: Giá muốn trả & Button đặt giá mới */}
        <form onSubmit={handleSubmit} className="space-y-3">
          {requiresDeposit && !isEnded && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 space-y-2">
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
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={onDeposit}
                  disabled={isDepositing}
                  className="flex-1 py-2.5 bg-[#E46E2E] hover:bg-[#D05C1E] text-white font-bold rounded-lg text-xs tracking-wide shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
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
                <button
                  type="button"
                  onClick={() => {
                    if (window.nexusNavigate) {
                      window.nexusNavigate('/wallet?tab=topup');
                    } else {
                      window.location.href = '/wallet?tab=topup';
                    }
                  }}
                  className="py-2.5 px-3.5 bg-white hover:bg-amber-100/70 text-[#E46E2E] border border-[#E46E2E]/40 font-bold rounded-lg text-xs tracking-wide transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]">add_card</span>
                  <span>Nạp thêm tiền vào ví</span>
                </button>
              </div>
            </div>
          )}

          {isDepositRequired && hasDeposited && (
            <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-1.5 font-medium">
              <span className="material-symbols-outlined text-[16px] text-emerald-600">verified</span>
              <span>Bạn đã đặt cọc {formatVND(depositAmount)} thành công • Đủ điều kiện tham gia trả giá.</span>
            </div>
          )}
          <div className="flex items-center justify-between text-xs text-secondary">
            <span>
              Giá đặt tối thiểu tiếp theo:{' '}
              <strong className="text-on-surface tabular-nums">{formatVND(minValidBid)}</strong>
            </span>
            <span className="tabular-nums">Bước giá: +{formatVND(bidStep)}</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { steps: 1, label: '+1 bước' },
              { steps: 2, label: '+2 bước' },
              { steps: 5, label: '+5 bước' },
            ].map((chip) => {
              const targetVal = currentBid + bidStep * chip.steps;
              const isSelected = bidAmount === targetVal;
              return (
                <Button
                  key={chip.steps}
                  type="button"
                  size="sm"
                  variant={isSelected ? 'default' : 'outline'}
                  disabled={isEnded || isSubmitting}
                  onClick={() => handleQuickChip(chip.steps)}
                  className={
                    isSelected
                      ? 'h-7 px-2.5 text-xs bg-brand hover:bg-brand-hover text-white border-brand cursor-pointer'
                      : 'h-7 px-2.5 text-xs border-surface-container-high text-on-surface hover:bg-surface-container-low cursor-pointer'
                  }
                >
                  {chip.label} ({formatVND(targetVal)})
                </Button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="flex items-center flex-1 rounded-xl border border-brand/40 bg-surface-container-low px-1.5 py-1 focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Giảm giá đặt"
                disabled={isEnded || isSubmitting || bidAmount <= minValidBid}
                onClick={() => handleStep(-1)}
                className="h-9 w-9 shrink-0 rounded-lg text-on-surface hover:bg-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">remove</span>
              </Button>

              <Input
                type="text"
                inputMode="numeric"
                aria-label="Số tiền đặt giá"
                disabled={isEnded || isSubmitting}
                value={bidAmount ? bidAmount.toLocaleString('vi-VN') : ''}
                onChange={handleInputChange}
                className="border-0 bg-transparent text-center font-bold tabular-nums text-base text-on-surface shadow-none focus-visible:ring-0 h-9"
              />

              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Tăng giá đặt"
                disabled={isEnded || isSubmitting}
                onClick={() => handleStep(1)}
                className="h-9 w-9 shrink-0 rounded-lg text-on-surface hover:bg-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
              </Button>
            </div>

            <Button
              type="submit"
              disabled={isEnded || isSubmitting || requiresDeposit}
              className="h-11 px-5 rounded-xl bg-brand hover:bg-brand-hover text-white font-semibold text-sm shadow-xs shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isEnded
                ? 'Phiên đấu giá đã khép lại'
                : requiresDeposit
                  ? 'Vui lòng đặt cọc để đặt giá'
                  : isSubmitting
                    ? 'Đang đặt giá...'
                    : `Đặt giá thầu • ${formatVND(bidAmount)}`}
            </Button>
          </div>

          {hasBuyNow && !isEnded && (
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
                disabled={isSubmitting}
                className="w-full py-2.5 bg-gradient-to-r from-amber-500 to-[#E46E2E] hover:from-amber-600 hover:to-[#D05C1E] text-white font-bold rounded-xl text-sm tracking-wide shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px]">shopping_bag</span>
                <span>Mua ngay • {formatVND(buyNowPrice)}</span>
              </button>
              <p className="text-[10px] text-center text-secondary mt-1">
                Chốt phiên thắng cuộc ngay lập tức theo mức giá do Người bán niêm yết
              </p>
            </div>
          )}

          {bidError && (
            <div
              role="alert"
              className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">error</span>
              <span>{bidError}</span>
            </div>
          )}

          {bidSuccess && (
            <div
              role="status"
              className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700 font-medium flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">check_circle</span>
              <span>{bidSuccess}</span>
            </div>
          )}
        </form>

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
      </CardContent>
    </Card>
  );
};

export default LiveBiddingCockpit;
