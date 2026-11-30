import React, { memo, useState, useEffect, useRef } from 'react';
import { formatVND } from '../../utils/currency';
import {
  Badge,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Separator,
} from '../ui';

const CLOSED_STATUSES = ['ENDED', 'SETTLED', 'COMPLETED', 'UNPAID', 'FAILED', 'CANCELLED'];

const resolveEndTimestampMs = (auction, fallbackBaseMs = 0) => {
  if (typeof auction?.endsAtMs === 'number' && Number.isFinite(auction.endsAtMs)) {
    return auction.endsAtMs;
  }
  if (auction?.endTime) {
    const parsed = new Date(auction.endTime).getTime();
    if (Number.isFinite(parsed)) return parsed;
  }
  if (typeof auction?.endsInSeconds === 'number' && Number.isFinite(auction.endsInSeconds)) {
    return fallbackBaseMs + auction.endsInSeconds * 1000;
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

/**
 * Isolated 1Hz Countdown Component:
 * Keeps per-second state updates strictly inside the clock UI so the bidding form,
 * wallet balance box, and confirmation dialogs do NOT re-render every second.
 */
const AuctionCountdownSection = memo(function AuctionCountdownSection({
  endTimestampMs,
  isClosedStatus,
  isScheduled,
  isExtended,
  extensionCount = 0,
  maxExtensions,
  realtimeMode = 'polling',
  onTimerExpired,
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const expiredNotifiedForEndRef = useRef(null);

  useEffect(() => {
    if (isClosedStatus || !endTimestampMs) return undefined;

    const tick = () => {
      const currentNow = Date.now();
      setNowMs(currentNow);
      if (endTimestampMs <= currentNow) {
        if (expiredNotifiedForEndRef.current !== endTimestampMs) {
          expiredNotifiedForEndRef.current = endTimestampMs;
          onTimerExpired?.();
        }
        return true;
      }
      return false;
    };

    const immediateTimer = setTimeout(tick, 0);
    const interval = setInterval(() => {
      if (tick()) {
        clearInterval(interval);
      }
    }, 1000);

    return () => {
      clearTimeout(immediateTimer);
      clearInterval(interval);
    };
  }, [endTimestampMs, isClosedStatus, onTimerExpired]);

  const rawTimeLeft = parseTimeRemaining(endTimestampMs, nowMs);
  const isEnded = isClosedStatus || (!isScheduled && rawTimeLeft.totalMs <= 0);
  const timeLeft = isEnded
    ? { totalMs: 0, hours: '00', minutes: '00', seconds: '00', isUrgent: false }
    : rawTimeLeft;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-secondary">
            Thời gian còn lại
          </span>
          {!isEnded && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                realtimeMode === 'ws'
                  ? 'bg-emerald-50/90 border-emerald-200 text-emerald-700'
                  : realtimeMode === 'reconnecting'
                    ? 'bg-amber-50/90 border-amber-200 text-amber-800'
                    : 'bg-surface-container-low border-surface-container-high text-secondary'
              }`}
            >
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full ${
                  realtimeMode === 'ws'
                    ? 'bg-emerald-500 animate-pulse'
                    : realtimeMode === 'reconnecting'
                      ? 'bg-amber-500 animate-ping'
                      : 'bg-emerald-500'
                }`}
              />
              <span>
                {realtimeMode === 'ws'
                  ? 'LIVE • Thời gian thực'
                  : realtimeMode === 'reconnecting'
                    ? 'Đang kết nối lại'
                    : 'Trực tuyến'}
              </span>
            </span>
          )}
        </div>

        {isEnded ? (
          <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700 text-[11px]">
            Đã kết thúc
          </Badge>
        ) : isScheduled ? (
          <Badge variant="outline" className="border-sky-200 bg-sky-50 text-sky-700 text-[11px]">
            Chờ bắt đầu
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
            {extensionCount > 0 && (
              <span>
                Đã gia hạn (lần {extensionCount}
                {maxExtensions ? `/${maxExtensions}` : ''}).{' '}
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
  );
});

const LiveBiddingCockpitInner = ({
  auction,
  onPlaceBid,
  onBuyNow,
  isSubmitting: isSubmittingProp = false,
  isPlacingBid = false,
  bidError: bidErrorProp = null,
  error = null,
  bidSuccess: bidSuccessProp = null,
  successFeedback = null,
  walletBalance = null,
  walletBalanceError = false,
  onRetryWalletBalance = null,
  walletShortfall = null,
  onQuickTopUp = null,
  isToppingUp = false,
  onClearShortfall = null,
  realtimeMode = 'polling',
  outbidAlert = null,
  onDismissOutbid = null,
  transparent = false,
}) => {
  const [showBuyNowConfirm, setShowBuyNowConfirm] = useState(false);
  const [pendingFirstBid, setPendingFirstBid] = useState(null);
  const [localShortfall, setLocalShortfall] = useState(null);
  const [mountNowMs] = useState(() => Date.now());
  const endTimestampMs = resolveEndTimestampMs(auction, mountNowMs);
  const [expiredForEndMs, setExpiredForEndMs] = useState(() =>
    endTimestampMs > 0 && endTimestampMs <= mountNowMs ? endTimestampMs : null
  );
  const [isPriceFlashing, setIsPriceFlashing] = useState(false);

  const isSubmitting = isSubmittingProp || isPlacingBid;
  const bidError = bidErrorProp ?? error;
  const bidSuccess = bidSuccessProp ?? successFeedback;

  const currentBid = auction?.currentBid ?? auction?.currentHighestBid ?? 0;
  const startingBid = auction?.startingBid ?? auction?.startingPrice ?? 0;
  const prevBidRef = useRef(currentBid);

  useEffect(() => {
    if (currentBid > prevBidRef.current && prevBidRef.current > 0) {
      prevBidRef.current = currentBid;
      const tStart = setTimeout(() => setIsPriceFlashing(true), 0);
      const tEnd = setTimeout(() => setIsPriceFlashing(false), 1200);
      return () => {
        clearTimeout(tStart);
        clearTimeout(tEnd);
      };
    }
    prevBidRef.current = currentBid;
    return undefined;
  }, [currentBid]);

  const statusUpper = String(auction?.status || '').toUpperCase();
  const isScheduled = statusUpper === 'SCHEDULED';
  const isClosedStatus = CLOSED_STATUSES.includes(statusUpper);
  const isSettledOrCompleted =
    statusUpper === 'SETTLED' ||
    statusUpper === 'COMPLETED' ||
    Boolean(auction?.endedByBuyNow);

  const isDepositRequired = Boolean(auction?.depositRequired);
  const hasDeposited = auction?.myDepositStatus === 'HELD';
  const depositAmount = auction?.depositAmount || Math.round(startingBid * 0.1);
  const needsFirstBidDepositConfirm =
    isDepositRequired && !hasDeposited && depositAmount > 0;
  const hasBuyNow = Boolean(auction?.buyNowPrice);
  const buyNowPrice = auction?.buyNowPrice || 0;
  const isBuyNowAvailable =
    hasBuyNow &&
    buyNowPrice > 0 &&
    buyNowPrice > currentBid &&
    !(Number(auction?.reservePrice) > 0 && buyNowPrice < Number(auction.reservePrice));
  const activeShortfall = localShortfall || walletShortfall;
  const bidStep =
    auction?.bidStep ?? auction?.minimumBidIncrement ?? auction?.bidIncrement ?? 250000;
  const minValidBid = auction?.minimumNextBid ?? currentBid + bidStep;
  const isReserveMet =
    isSettledOrCompleted || (hasBuyNow && buyNowPrice > 0 && currentBid >= buyNowPrice)
      ? true
      : auction?.reserveMet !== undefined
        ? Boolean(auction.reserveMet)
        : auction?.isReserveMet !== undefined
          ? Boolean(auction.isReserveMet)
          : auction?.reservePrice !== undefined
            ? currentBid >= auction.reservePrice
            : true;

  const [draftBidInput, setDraftBidInput] = useState(null);
  const [draftSource, setDraftSource] = useState('auto'); // 'auto' | 'chip' | 'manual'
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [bidValidationError, setBidValidationError] = useState(null);
  const bidInputRef = useRef(null);
  const pendingCursorDigitsRef = useRef(null);

  const parsedDraft =
    draftBidInput === null
      ? null
      : draftBidInput === ''
        ? 0
        : (() => {
            const parsed = parseInt(draftBidInput, 10);
            return Number.isFinite(parsed) ? parsed : 0;
          })();

  const isManualDraft = draftSource === 'manual' && draftBidInput !== null;
  const bidAmount = isManualDraft
    ? parsedDraft
    : isInputFocused && parsedDraft !== null
      ? parsedDraft
      : parsedDraft !== null && parsedDraft >= minValidBid
        ? parsedDraft
        : minValidBid;

  const isBidBelowMin = isManualDraft && bidAmount < minValidBid;

  const displayedInputValue = isManualDraft
    ? draftBidInput === ''
      ? ''
      : parsedDraft.toLocaleString('vi-VN')
    : isInputFocused && draftBidInput !== null
      ? draftBidInput === ''
        ? ''
        : parsedDraft.toLocaleString('vi-VN')
      : bidAmount.toLocaleString('vi-VN');

  React.useLayoutEffect(() => {
    const targetDigits = pendingCursorDigitsRef.current;
    if (targetDigits === null) return;
    pendingCursorDigitsRef.current = null;

    const inputEl = bidInputRef.current;
    if (!inputEl || document.activeElement !== inputEl) return;

    if (targetDigits <= 0 || displayedInputValue === '') {
      inputEl.setSelectionRange(0, 0);
      return;
    }

    let seenDigits = 0;
    let nextPos = displayedInputValue.length;
    for (let i = 0; i < displayedInputValue.length; i += 1) {
      if (displayedInputValue[i] >= '0' && displayedInputValue[i] <= '9') {
        seenDigits += 1;
        if (seenDigits === targetDigits) {
          nextPos = i + 1;
          break;
        }
      }
    }
    inputEl.setSelectionRange(nextPos, nextPos);
  }, [displayedInputValue, draftBidInput]);

  const isTimerExpired =
    !endTimestampMs ||
    expiredForEndMs === endTimestampMs ||
    (expiredForEndMs === null && endTimestampMs <= mountNowMs);
  const isEnded = isClosedStatus || (!isScheduled && isTimerExpired);
  const isExtended = Boolean(auction?.antiSnipingExtended || (auction?.extensionCount ?? 0) > 0);

  const handleStep = (multiplier) => {
    const next =
      multiplier > 0 && bidAmount < minValidBid
        ? minValidBid
        : Math.max(minValidBid, (bidAmount || minValidBid) + bidStep * multiplier);
    setBidValidationError(null);
    setDraftSource('chip');
    setDraftBidInput(String(next));
  };

  const handleQuickChip = (steps) => {
    const next = Math.max(minValidBid, currentBid + bidStep * steps);
    setBidValidationError(null);
    setDraftSource('chip');
    setDraftBidInput(String(next));
  };

  const handleResetToMinBid = () => {
    setBidValidationError(null);
    setDraftSource('auto');
    setDraftBidInput(null);
  };

  const handleInputChange = (e) => {
    const rawVal = e.target.value;
    const rawSelection = e.target.selectionStart ?? rawVal.length;
    const rawDigits = rawVal.replace(/[^0-9]/g, '');
    const digitsBeforeRaw = rawVal.slice(0, rawSelection).replace(/[^0-9]/g, '').length;
    const normalizedDigits = rawDigits.replace(/^0+(?=\d)/, '').slice(0, 15);
    const strippedLeadingZeros = rawDigits.replace(/^0+(?=\d)/, '').length < rawDigits.length
      ? rawDigits.length - rawDigits.replace(/^0+(?=\d)/, '').length
      : 0;
    const targetDigits = Math.min(
      normalizedDigits.length,
      Math.max(0, digitsBeforeRaw - strippedLeadingZeros)
    );

    pendingCursorDigitsRef.current = targetDigits;
    setBidValidationError(null);
    setDraftSource('manual');
    setDraftBidInput(normalizedDigits);
  };

  const handleInputFocus = () => {
    setIsInputFocused(true);
  };

  const handleInputBlur = () => {
    setIsInputFocused(false);
    if (draftSource !== 'manual' || draftBidInput === null) return;
    if (draftBidInput === '') {
      setBidValidationError(`Vui lòng nhập mức giá đặt tối thiểu ${formatVND(minValidBid)}.`);
      return;
    }
    if (parsedDraft === null || parsedDraft < minValidBid) {
      setBidValidationError(`Giá đặt phải tối thiểu ${formatVND(minValidBid)}.`);
    }
  };

  const attemptBidOrBuyNow = (targetAmount, actionType) => {
    setLocalShortfall(null);
    onClearShortfall?.();

    if (walletBalance && typeof walletBalance.availableBalance === 'number') {
      const effectiveAvailable =
        walletBalance.availableBalance + (hasDeposited ? depositAmount : 0);
      const effectiveTargetAmount =
        isBuyNowAvailable && targetAmount >= buyNowPrice ? buyNowPrice : targetAmount;
      const requiredAmount = Math.max(
        effectiveTargetAmount,
        !hasDeposited && isDepositRequired ? depositAmount : 0
      );
      if (effectiveAvailable < requiredAmount) {
        setLocalShortfall({
          targetAmount: requiredAmount,
          effectiveAvailable,
          shortfall: requiredAmount - effectiveAvailable,
        });
        return;
      }
    }

    if (actionType === 'BUY_NOW') {
      setShowBuyNowConfirm(true);
      return;
    }

    setDraftSource('chip');

    if (needsFirstBidDepositConfirm) {
      setPendingFirstBid({ amount: targetAmount, actionType });
      return;
    }

    onPlaceBid?.(targetAmount);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isEnded || isScheduled || isSubmitting) return;
    if (!bidAmount || bidAmount < minValidBid) {
      setBidValidationError(`Giá đặt phải tối thiểu ${formatVND(minValidBid)}.`);
      return;
    }
    setBidValidationError(null);
    attemptBidOrBuyNow(bidAmount, 'BID');
  };

  return (
    <Card
      id="live-bidding-cockpit"
      className={
        transparent
          ? 'h-auto border-0 bg-transparent shadow-none rounded-none overflow-visible flex flex-col justify-between'
          : 'h-full border-surface-container-high bg-surface-container-lowest shadow-sm rounded-2xl overflow-hidden flex flex-col justify-between'
      }
    >
      <CardContent
        className={
          transparent
            ? 'p-2 sm:p-4 flex flex-col justify-between h-auto gap-6'
            : 'p-6 sm:p-7 flex flex-col justify-between h-full gap-6'
        }
      >
        {/* PART 1: Thời gian đấu giá còn lại (Isolated 1Hz Countdown) */}
        <AuctionCountdownSection
          endTimestampMs={endTimestampMs}
          isClosedStatus={isClosedStatus}
          isScheduled={isScheduled}
          isExtended={isExtended}
          extensionCount={auction?.extensionCount ?? 0}
          maxExtensions={auction?.maxExtensions}
          realtimeMode={realtimeMode}
          onTimerExpired={() => setExpiredForEndMs(endTimestampMs)}
        />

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
            <span
              className={`text-2xl sm:text-3xl font-bold tabular-nums tracking-tight text-brand rounded-lg transition-all duration-300 ${
                isPriceFlashing
                  ? 'bg-amber-100/80 ring-2 ring-brand/40 px-2 py-0.5 scale-[1.03]'
                  : ''
              }`}
            >
              {formatVND(currentBid)}
            </span>
          </div>
        </div>

        <Separator className="bg-surface-container-high" />

        {/* PART 3: Giá muốn trả & Button đặt giá mới */}
        <form onSubmit={handleSubmit} className="space-y-3">
          {outbidAlert && !isEnded && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start justify-between gap-2 animate-fadeIn"
            >
              <div className="flex items-start gap-2">
                <span className="material-symbols-outlined text-[17px] text-[#E46E2E] shrink-0 mt-0.5" aria-hidden="true">
                  trending_up
                </span>
                <span>
                  <strong>Có người vừa đặt giá cao hơn bạn!</strong> {outbidAlert}
                </span>
              </div>
              {onDismissOutbid && (
                <button
                  type="button"
                  aria-label="Đóng thông báo vượt giá"
                  onClick={onDismissOutbid}
                  className="text-amber-700 hover:text-amber-950 shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">close</span>
                </button>
              )}
            </div>
          )}
          {walletBalance && typeof walletBalance.availableBalance === 'number' && (
            <div className="p-2.5 rounded-xl bg-surface-container-low border border-surface-container-high flex items-center justify-between gap-2 flex-wrap text-xs">
              <div className="flex items-center gap-1.5 text-secondary flex-wrap">
                <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-[#C2410C]">
                  account_balance_wallet
                </span>
                <span>Số dư khả dụng Ví NEXUS:</span>
                <strong className="text-on-surface tabular-nums">
                  {formatVND(walletBalance.availableBalance)}
                </strong>
                {Number(walletBalance.holdBalance) > 0 && (
                  <span className="text-[11px] text-secondary">
                    (Đang giữ cọc: {formatVND(walletBalance.holdBalance)})
                  </span>
                )}
              </div>
              <Button
                type="button"
                variant="link"
                size="xs"
                onClick={() => {
                  if (onQuickTopUp) {
                    onQuickTopUp(0);
                  } else if (window.nexusNavigate) {
                    window.nexusNavigate('/wallet?tab=topup');
                  } else {
                    window.location.assign('/wallet?tab=topup');
                  }
                }}
                className="text-[11px] font-bold text-[#C2410C] hover:text-[#9A3412] underline cursor-pointer shrink-0 h-auto p-0"
              >
                Nạp tiền
              </Button>
            </div>
          )}

          {!walletBalance && walletBalanceError && (
            <div className="p-2.5 rounded-xl bg-surface-container-low border border-surface-container-high flex items-center justify-between gap-2 text-xs text-secondary">
              <div className="flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-amber-600" aria-hidden="true">
                  account_balance_wallet
                </span>
                <span>Chưa tải được số dư ví</span>
              </div>
              {onRetryWalletBalance && (
                <button
                  type="button"
                  onClick={onRetryWalletBalance}
                  className="text-[11px] font-semibold text-[#E46E2E] hover:text-[#CE5E20] underline cursor-pointer shrink-0"
                >
                  Thử lại
                </button>
              )}
            </div>
          )}

          {isScheduled && !isEnded && (
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs flex items-start gap-2">
              <span className="material-symbols-outlined text-[17px] text-sky-600 shrink-0 mt-0.5">
                schedule
              </span>
              <span>
                Phiên đấu giá đang ở trạng thái <strong>chờ bắt đầu</strong>. Hệ thống không nhận đặt cọc trước; khi phiên mở (ACTIVE), lượt đặt giá đầu tiên sẽ tự động giữ cọc 10% (
                <strong className="tabular-nums">{formatVND(depositAmount)}</strong>).
              </span>
            </div>
          )}

          {needsFirstBidDepositConfirm && !isEnded && !isScheduled && (
            <div className="p-3 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-950 text-xs flex items-start gap-2">
              <span className="material-symbols-outlined text-[17px] text-[#E46E2E] shrink-0 mt-0.5">
                info
              </span>
              <span>
                Lần đặt giá đầu tiên sẽ tự động giữ cọc 10% (
                <strong className="tabular-nums">{formatVND(depositAmount)}</strong>) từ Ví NEXUS (hoàn cọc tự động nếu bạn không thắng) và yêu cầu số dư ví{' '}
                <strong>&gt;= 100% giá đấu</strong>.
              </span>
            </div>
          )}

          {isDepositRequired && hasDeposited && (
            <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-1.5 font-medium">
              <span className="material-symbols-outlined text-[16px] text-emerald-600">verified</span>
              <span>Bạn đã đặt cọc {formatVND(depositAmount)} thành công • Đủ điều kiện tham gia trả giá.</span>
            </div>
          )}

          {activeShortfall && !isEnded && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 space-y-2.5 text-xs"
            >
              <div className="flex items-start gap-2">
                <span className="material-symbols-outlined text-[18px] text-rose-600 shrink-0 mt-0.5">
                  account_balance_wallet
                </span>
                <div className="space-y-0.5">
                  <p className="font-bold text-rose-800">Số dư Ví NEXUS chưa đủ để đặt giá</p>
                  <p className="text-rose-700 leading-relaxed">
                    {activeShortfall.shortfall > 0 ? (
                      <>
                        Bạn cần nạp thêm tối thiểu{' '}
                        <strong className="tabular-nums text-rose-900">
                          {formatVND(activeShortfall.shortfall)}
                        </strong>{' '}
                        để đáp ứng mức giá đặt và cọc 10%.
                      </>
                    ) : (
                      activeShortfall.message
                    )}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="brand"
                disabled={isToppingUp}
                onClick={() => onQuickTopUp?.(activeShortfall.shortfall || 0)}
                className="w-full py-2.5 px-4 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                <span
                  aria-hidden="true"
                  className={`material-symbols-outlined text-[16px] ${
                    isToppingUp ? 'animate-spin motion-reduce:animate-none' : ''
                  }`}
                >
                  {isToppingUp ? 'progress_activity' : 'bolt'}
                </span>
                <span>{isToppingUp ? 'Đang chuyển tới VNPAY...' : 'Nạp nhanh qua VNPAY'}</span>
              </Button>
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
                  disabled={isEnded || isScheduled || isSubmitting}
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
                disabled={isEnded || isScheduled || isSubmitting || bidAmount <= minValidBid}
                onClick={() => handleStep(-1)}
                className="h-9 w-9 shrink-0 rounded-lg text-on-surface hover:bg-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">remove</span>
              </Button>

              <Input
                ref={bidInputRef}
                type="text"
                inputMode="numeric"
                aria-label="Số tiền đặt giá"
                disabled={isEnded || isScheduled || isSubmitting}
                value={displayedInputValue}
                onChange={handleInputChange}
                onFocus={handleInputFocus}
                onBlur={handleInputBlur}
                className="border-0 bg-transparent hover:bg-transparent focus:bg-transparent text-center font-bold tabular-nums text-base text-on-surface shadow-none focus:ring-0 focus-visible:ring-0 h-9"
              />

              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Tăng giá đặt"
                disabled={isEnded || isScheduled || isSubmitting}
                onClick={() => handleStep(1)}
                className="h-9 w-9 shrink-0 rounded-lg text-on-surface hover:bg-surface-container cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">add</span>
              </Button>
            </div>

            <Button
              type="submit"
              disabled={isEnded || isScheduled || isSubmitting}
              aria-disabled={isBidBelowMin || undefined}
              title={isBidBelowMin ? `Giá đặt phải tối thiểu ${formatVND(minValidBid)}` : undefined}
              className={
                isBidBelowMin
                  ? 'h-11 px-5 rounded-xl bg-surface-container-high text-secondary hover:bg-surface-container-high font-semibold text-sm shadow-none shrink-0 cursor-not-allowed'
                  : 'h-11 px-5 rounded-xl bg-brand hover:bg-brand-hover text-white font-semibold text-sm shadow-xs shrink-0 cursor-pointer disabled:opacity-50'
              }
            >
              {isEnded
                ? 'Phiên đấu giá đã khép lại'
                : isScheduled
                  ? 'Phiên chưa bắt đầu'
                  : isSubmitting
                    ? 'Đang đặt giá...'
                    : isBidBelowMin
                      ? 'Đặt giá thầu • Chưa hợp lệ'
                      : `Đặt giá thầu • ${formatVND(bidAmount)}`}
            </Button>
          </div>
          {bidValidationError && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p role="alert" className="text-xs font-medium text-rose-600">
                {bidValidationError}
              </p>
              {isManualDraft && bidAmount < minValidBid && (
                <button
                  type="button"
                  onClick={handleResetToMinBid}
                  className="text-xs font-semibold text-brand hover:underline cursor-pointer"
                >
                  Đặt về mức tối thiểu ({formatVND(minValidBid)})
                </button>
              )}
            </div>
          )}

          {isBuyNowAvailable && !isEnded && (
            <div className="pt-2 border-t border-surface-container-high/60">
              <Button
                type="button"
                variant="brand"
                onClick={() => attemptBidOrBuyNow(buyNowPrice, 'BUY_NOW')}
                disabled={isScheduled || isSubmitting}
                className="w-full h-11 bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold rounded-xl text-sm tracking-wide shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]">shopping_bag</span>
                <span>Mua ngay • {formatVND(buyNowPrice)}</span>
              </Button>
              <p className="text-[11px] text-center text-secondary mt-1.5">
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

        <Dialog open={Boolean(pendingFirstBid)} onOpenChange={(open) => !open && setPendingFirstBid(null)}>
          <DialogContent
            size="sm"
            onClose={() => setPendingFirstBid(null)}
            aria-labelledby="first-bid-deposit-modal-title"
            className="font-nimbus max-w-md rounded-2xl p-6 space-y-4"
          >
            <DialogHeader className="flex flex-row items-center gap-3 pb-3 border-b border-line/80 space-y-0">
              <div className="w-10 h-10 rounded-full bg-amber-100 text-[#C2410C] flex items-center justify-center shrink-0">
                <span aria-hidden="true" className="material-symbols-outlined text-[22px]">account_balance_wallet</span>
              </div>
              <div>
                <DialogTitle id="first-bid-deposit-modal-title">
                  Xác nhận giữ cọc 10% &amp; Đặt giá
                </DialogTitle>
                <DialogDescription>Kích hoạt tự động ở lượt trả giá đầu tiên</DialogDescription>
              </div>
            </DialogHeader>
            {pendingFirstBid && (
              <>
                <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-3.5 space-y-2 text-xs text-neutral-800">
                  <div className="flex justify-between items-center">
                    <span>{pendingFirstBid.actionType === 'BUY_NOW' ? 'Giá Mua ngay:' : 'Mức giá bạn đặt:'}</span>
                    <strong className="text-on-surface tabular-nums text-sm">
                      {formatVND(pendingFirstBid.amount)}
                    </strong>
                  </div>
                  <div className="flex justify-between items-center">
                    <span>Tiền cọc tự động tạm giữ (10%):</span>
                    <strong className="text-[#C2410C] tabular-nums text-sm">
                      {formatVND(depositAmount)}
                    </strong>
                  </div>
                </div>
                <p className="text-xs text-secondary leading-relaxed">
                  Hệ thống sẽ tạm giữ <strong>{formatVND(depositAmount)}</strong> trong Ví NEXUS khi phiên đang mở. Khoản cọc không rút trong khi đang tham gia; nếu bạn không thắng phiên đấu giá, tiền cọc sẽ được hoàn lại tự động, hoặc sẽ được cấn trừ trực tiếp vào hóa đơn khi thắng phiên.
                </p>
                <DialogFooter className="pt-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setPendingFirstBid(null)}
                  >
                    Hủy bỏ
                  </Button>
                  <Button
                    type="button"
                    variant="brand"
                    size="sm"
                    onClick={() => {
                      const target = pendingFirstBid;
                      setPendingFirstBid(null);
                      if (target.actionType === 'BUY_NOW') {
                        setShowBuyNowConfirm(true);
                      } else {
                        onPlaceBid?.(target.amount);
                      }
                    }}
                    className="bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold"
                  >
                    Xác nhận giữ cọc &amp; Đặt giá
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>

        <Dialog open={showBuyNowConfirm} onOpenChange={setShowBuyNowConfirm}>
          <DialogContent
            size="sm"
            role="dialog"
            aria-modal="true"
            onClose={() => setShowBuyNowConfirm(false)}
            aria-labelledby="buy-now-confirm-modal-title"
            className="font-nimbus max-w-sm rounded-2xl p-6 space-y-4"
          >
            <DialogHeader className="flex flex-row items-center gap-3 pb-3 border-b border-line/80 space-y-0">
              <div className="w-10 h-10 rounded-full bg-orange-100 text-[#C2410C] flex items-center justify-center shrink-0">
                <span aria-hidden="true" className="material-symbols-outlined text-[22px]">shopping_bag</span>
              </div>
              <div>
                <DialogTitle id="buy-now-confirm-modal-title">Xác nhận Mua ngay</DialogTitle>
                <DialogDescription>Chốt phiên lập tức</DialogDescription>
              </div>
            </DialogHeader>
            {needsFirstBidDepositConfirm && (
              <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-3.5 space-y-2 text-xs text-neutral-800">
                <div className="flex justify-between items-center">
                  <span>Giá Mua ngay:</span>
                  <strong className="text-on-surface tabular-nums text-sm">
                    {formatVND(buyNowPrice)}
                  </strong>
                </div>
                <div className="flex justify-between items-center">
                  <span>Tiền cọc tự động tạm giữ (10%):</span>
                  <strong className="text-[#C2410C] tabular-nums text-sm">
                    {formatVND(depositAmount)}
                  </strong>
                </div>
                <p className="text-[11px] text-secondary leading-relaxed pt-1 border-t border-amber-200/70">
                  Khoản cọc 10% ({formatVND(depositAmount)}) sẽ được tự động tạm giữ từ Ví NEXUS và cấn trừ trực tiếp vào hóa đơn thắng phiên của bạn.
                </p>
              </div>
            )}
            <p className="text-xs text-secondary leading-relaxed">
              Bạn có chắc chắn muốn chốt mua ngay lô đấu giá này với mức giá{' '}
              <strong className="text-[#C2410C] font-bold text-sm tabular-nums">{formatVND(buyNowPrice)}</strong>?
              Sau khi xác nhận, phiên sẽ dừng lại ngay và bạn sẽ là người thắng cuộc.
            </p>
            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowBuyNowConfirm(false)}
              >
                Hủy bỏ
              </Button>
              <Button
                type="button"
                variant="brand"
                size="sm"
                onClick={() => {
                  setShowBuyNowConfirm(false);
                  if (onBuyNow) {
                    onBuyNow(buyNowPrice);
                  } else {
                    onPlaceBid?.(buyNowPrice);
                  }
                }}
                className="bg-[#C2410C] hover:bg-[#9A3412] text-white font-bold"
              >
                Xác nhận mua ngay
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
};

export const LiveBiddingCockpit = memo(LiveBiddingCockpitInner);

export default LiveBiddingCockpit;
