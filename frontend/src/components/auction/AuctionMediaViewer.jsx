import { memo, useState, useRef, useEffect } from 'react';
import { Button } from '../ui';
import { stripHtmlToPlainText } from '../../utils/htmlDescription';

const formatPriceVnd = (amount) =>
  `${new Intl.NumberFormat('vi-VN').format(Number(amount) || 0)} đ`;

const AuctionMediaViewerInner = ({
  images = [],
  title = '',
  description = '',
  startingPrice = 0,
  currentPrice = 0,
  viewerCount = 0,
  bidderCount = 0,
}) => {
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);
  const [pricePhase, setPricePhase] = useState(() => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return 'current';
    }
    return 'starting';
  });
  const touchStartXRef = useRef(null);
  const hasPlayedInitialRevealRef = useRef(false);
  const prevPriceRef = useRef(currentPrice);

  const hasPriceAnimation = Number(startingPrice) > 0 || Number(currentPrice) > 0;
  const effectiveCurrentPrice =
    Number(currentPrice) > 0 ? Number(currentPrice) : Number(startingPrice) || 0;

  useEffect(() => {
    if (!hasPriceAnimation) return undefined;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      return undefined;
    }

    let t0;
    let t1;
    let t2;
    if (!hasPlayedInitialRevealRef.current) {
      hasPlayedInitialRevealRef.current = true;
      prevPriceRef.current = effectiveCurrentPrice;
      t1 = setTimeout(() => setPricePhase('strike'), 900);
      t2 = setTimeout(() => setPricePhase('current'), 1600);
    } else if (effectiveCurrentPrice !== prevPriceRef.current) {
      prevPriceRef.current = effectiveCurrentPrice;
      t0 = setTimeout(() => setPricePhase('strike'), 0);
      t2 = setTimeout(() => setPricePhase('current'), 320);
    }

    return () => {
      clearTimeout(t0);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [hasPriceAnimation, effectiveCurrentPrice]);

  const safeImages =
    Array.isArray(images) && images.length > 0
      ? images
      : [
          {
            url: 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1200&q=85',
            title: 'Ảnh chi tiết vật phẩm',
            tag: 'Góc chính',
          },
        ];

  const currentImage = safeImages[activeImageIndex] || safeImages[0];

  const handlePrev = () => {
    setActiveImageIndex((prev) => (prev - 1 + safeImages.length) % safeImages.length);
    setIsZoomed(false);
  };

  const handleNext = () => {
    setActiveImageIndex((prev) => (prev + 1) % safeImages.length);
    setIsZoomed(false);
  };

  const handleTouchStart = (e) => {
    touchStartXRef.current = e.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (touchStartXRef.current === null || safeImages.length <= 1) return;
    const endX = e.changedTouches?.[0]?.clientX;
    if (typeof endX !== 'number') return;
    const diff = touchStartXRef.current - endX;
    if (Math.abs(diff) > 40) {
      if (diff > 0) handleNext();
      else handlePrev();
    }
    touchStartXRef.current = null;
  };

  const plainDescription = stripHtmlToPlainText(description);

  return (
    <div className="space-y-4">
      {/* Title & Description Above Image Stage */}
      {(title || plainDescription) && (
        <div className="space-y-1.5 text-center sm:text-left px-1">
          {title && (
            <h1 className="text-xl sm:text-3xl font-bold text-on-surface leading-snug">
              {title}
            </h1>
          )}
          {plainDescription && (
            <p className="text-xs sm:text-sm text-secondary max-w-3xl leading-relaxed line-clamp-2">
              {plainDescription}
            </p>
          )}
        </div>
      )}

      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="bg-transparent border-0 overflow-hidden relative shadow-none"
      >
        {/* Top Right Viewer & Bidder Counts (replacing zoom/share buttons) */}
        <div
          aria-label="Thống kê người xem và người trả giá"
          className="absolute top-2.5 right-2.5 z-20 flex items-center gap-2.5 sm:gap-4 text-[11px] sm:text-sm text-[#1b1c1a] font-medium bg-[#FAF9F5]/90 backdrop-blur-xs border border-black/10 rounded-full px-3 py-1 shadow-xs max-w-[calc(100%-1.25rem)] flex-wrap justify-end"
        >
          <span className="inline-flex items-center gap-1 sm:gap-1.5 tabular-nums">
            <span aria-hidden="true" className="material-symbols-outlined text-[16px] sm:text-[17px] text-[#C2410C]">visibility</span>
            <span>{Number(viewerCount) || 0} đã xem</span>
          </span>
          <span className="inline-flex items-center gap-1 sm:gap-1.5 tabular-nums">
            <span aria-hidden="true" className="material-symbols-outlined text-[16px] sm:text-[17px] text-[#C2410C]">gavel</span>
            <span>{Number(bidderCount) || 0} người đã trả giá</span>
          </span>
        </div>

        {/* Centered Hero Showcase Stage (no border, transparent background) */}
        <div className="w-full h-[360px] sm:h-[440px] md:h-[500px] relative group overflow-hidden rounded-2xl bg-transparent select-none flex items-center justify-center">
          <img
            src={currentImage.url}
            alt={currentImage.title || title || 'Ảnh vật phẩm đấu giá'}
            width={500}
            height={500}
            loading="eager"
            fetchPriority="high"
            decoding="sync"
            className={`w-full h-full object-contain transition-transform duration-500 motion-reduce:transition-none ease-out p-2 sm:p-4 ${
              isZoomed ? 'scale-135 cursor-zoom-out' : 'group-hover:scale-[1.02] cursor-zoom-in'
            }`}
            onClick={() => setIsZoomed(!isZoomed)}
            onError={(e) => {
              e.target.onerror = null;
              e.target.src =
                'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1400&q=85';
            }}
          />

          {/* Bottom Dark Gradient Overlay for High-Contrast Price Readability on Any Photo */}
          {hasPriceAnimation && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/80 via-black/35 to-transparent z-10"
            />
          )}

          {/* Bottom-Right Price Transition Animation: Giá khởi điểm (gạch ngang) -> Giá cao nhất hiện tại */}
          {hasPriceAnimation && (
            <div
              aria-live="polite"
              className="absolute bottom-2.5 right-2.5 left-2.5 sm:left-auto z-20 min-h-[48px] max-w-[calc(100%-1.25rem)] flex flex-col items-end justify-end text-right bg-black/70 backdrop-blur-md border border-white/15 rounded-xl shadow-lg pointer-events-none select-none px-3 py-2"
            >
              <div className="relative inline-flex flex-wrap items-center justify-end gap-1.5 text-xs sm:text-sm font-medium transition-all duration-500">
                <span
                  className={`transition-colors duration-500 ${
                    pricePhase === 'starting' ? 'text-white' : 'text-white/75'
                  }`}
                >
                  Giá khởi điểm:{' '}
                  <span className="tabular-nums font-semibold">{formatPriceVnd(startingPrice)}</span>
                </span>
                <span
                  aria-hidden="true"
                  className={`absolute left-0 top-1/2 h-[1.5px] -translate-y-1/2 bg-[#E46E2E] transition-all duration-500 ease-out ${
                    pricePhase === 'starting' ? 'w-0 opacity-0' : 'w-full opacity-100'
                  }`}
                />
              </div>

              <div
                className={`w-full overflow-hidden transition-all duration-500 ease-out ${
                  pricePhase === 'current'
                    ? 'max-h-14 opacity-100 translate-y-0 mt-0.5'
                    : 'max-h-0 opacity-0 translate-y-2'
                }`}
              >
                <div className="text-xs sm:text-sm font-bold text-[#FF8A4C] flex flex-wrap items-baseline justify-end gap-1.5">
                  <span className="text-white/90">Giá cao nhất hiện tại:</span>
                  <span className="text-sm sm:text-base text-[#FF8A4C] tabular-nums">
                    {formatPriceVnd(effectiveCurrentPrice)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Prev / Next Navigation Arrows */}
          {safeImages.length > 1 && (
            <>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handlePrev}
                aria-label="Ảnh trước"
                className="absolute left-4 top-1/2 -translate-y-1/2 z-10 w-11 h-11 sm:w-10 sm:h-10 rounded-full bg-surface-container-lowest/95 border-surface-container-high text-on-surface hover:border-brand hover:text-[#C2410C] shadow-xs transition-opacity cursor-pointer"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">chevron_left</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleNext}
                aria-label="Ảnh tiếp theo"
                className="absolute right-4 top-1/2 -translate-y-1/2 z-10 w-11 h-11 sm:w-10 sm:h-10 rounded-full bg-surface-container-lowest/95 border-surface-container-high text-on-surface hover:border-brand hover:text-[#C2410C] shadow-xs transition-opacity cursor-pointer"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">chevron_right</span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Centered Pagination Dots */}
      {safeImages.length > 1 && (
        <div className="flex items-center justify-center gap-1">
          {safeImages.map((img, idx) => (
            <button
              key={img.id || idx}
              type="button"
              onClick={() => {
                setActiveImageIndex(idx);
                setIsZoomed(false);
              }}
              aria-label={`Chọn ảnh ${idx + 1}`}
              aria-current={idx === activeImageIndex ? 'true' : undefined}
              className="min-w-[24px] min-h-[24px] flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded-full"
            >
              <span
                aria-hidden="true"
                className={`h-2.5 rounded-full transition-all ${
                  idx === activeImageIndex
                    ? 'w-7 bg-brand'
                    : 'w-2.5 bg-surface-container-highest hover:bg-secondary/50'
                }`}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const AuctionMediaViewer = memo(AuctionMediaViewerInner);

export default AuctionMediaViewer;
