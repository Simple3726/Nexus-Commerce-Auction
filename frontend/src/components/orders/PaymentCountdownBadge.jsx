import { useEffect, useRef, useState } from 'react';

function getRemainingMs(deadlineAt, now) {
  if (!deadlineAt) return null;
  const target = new Date(deadlineAt).getTime();
  if (!Number.isFinite(target)) return null;
  return target - now;
}

function formatRemaining(ms) {
  if (ms <= 0) return '00:00';
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}g ${String(minutes).padStart(2, '0')}p ${String(seconds).padStart(2, '0')}s`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function PaymentCountdownBadge({ deadlineAt, onExpired, className = '' }) {
  const [now, setNow] = useState(() => Date.now());
  const expiredNotifiedRef = useRef(false);

  const remainingMs = getRemainingMs(deadlineAt, now);

  useEffect(() => {
    expiredNotifiedRef.current = false;
  }, [deadlineAt]);

  useEffect(() => {
    if (remainingMs === null) return undefined;
    if (remainingMs <= 0) {
      if (!expiredNotifiedRef.current) {
        expiredNotifiedRef.current = true;
        onExpired?.();
      }
      return undefined;
    }

    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => clearInterval(timer);
  }, [remainingMs, onExpired]);

  if (remainingMs === null) return null;

  const isExpired = remainingMs <= 0;
  const isUrgent = !isExpired && remainingMs <= 3 * 60 * 1000;

  const toneClass = isExpired
    ? 'bg-rose-50 text-rose-700 border-rose-200'
    : isUrgent
      ? 'bg-orange-50 text-orange-800 border-orange-300'
      : 'bg-amber-50 text-amber-800 border-amber-200';

  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border tabular-nums ${toneClass} ${className}`}
    >
      <span className="material-symbols-outlined text-[14px]">
        {isExpired ? 'timer_off' : 'timer'}
      </span>
      <span>
        {isExpired
          ? 'Đã hết hạn thanh toán — đang tự động hủy'
          : isUrgent
            ? `Sắp hết hạn: ${formatRemaining(remainingMs)}`
            : `Còn ${formatRemaining(remainingMs)} để thanh toán`}
      </span>
    </span>
  );
}

export default PaymentCountdownBadge;
