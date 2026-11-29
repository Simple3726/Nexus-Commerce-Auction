import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { getAuctionDiscoveryList } from '../../api/auction';
import { toAuctionPath } from '../../utils/productSlug';

function formatCountdownHMS(totalSeconds) {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function buildUnsplashSrcSet(url) {
  if (!url || typeof url !== 'string' || !url.includes('images.unsplash.com')) return undefined;
  const withWidth = (w) => {
    try {
      const parsed = new URL(url);
      parsed.searchParams.set('w', String(w));
      parsed.searchParams.set('auto', 'format');
      parsed.searchParams.set('fm', 'webp');
      parsed.searchParams.set('q', '75');
      return parsed.toString();
    } catch {
      return url;
    }
  };
  return `${withWidth(600)} 600w, ${withWidth(900)} 900w, ${withWidth(1200)} 1200w`;
}

function HeroCountdown({ initialSeconds }) {
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);

  useEffect(() => {
    const tick = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(tick);
  }, []);

  return (
    <div className="absolute bottom-2 right-2 sm:bottom-2.5 sm:right-2.5 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg bg-[#222222]/90 backdrop-blur-md text-white text-[10px] sm:text-xs font-mono font-bold tabular-nums flex items-center gap-1 sm:gap-1.5">
      <span className="material-symbols-outlined text-[12px] sm:text-[14px] text-[#E46E2E]">timer</span>
      <span>{formatCountdownHMS(secondsLeft)}</span>
    </div>
  );
}

export const HomeHeroBanner = () => {
  const [spotlight, setSpotlight] = useState(null);
  const [activeSlide, setActiveSlide] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [slideTransition, setSlideTransition] = useState(null);
  const trackRef = useRef(null);

  useEffect(() => {
    let isCancelled = false;
    const fetchSpotlight = async () => {
      try {
        const items = await getAuctionDiscoveryList({ status: 'LIVE', page: 0, size: 1 });
        if (!isCancelled && Array.isArray(items) && items.length > 0) {
          const topLot = items[0];
          const rawPrice = Number(
            topLot.current_price ?? topLot.currentPrice ?? topLot.starting_price ?? topLot.startingPrice ?? 0
          );
          const endsSec = Number(topLot.ends_in_seconds ?? topLot.endsInSeconds ?? 8099);
          setSpotlight({
            id: topLot.id,
            title: topLot.product_name || topLot.productName || topLot.title || 'Phiên đấu giá tiêu điểm',
            category: topLot.category_name || 'Đấu giá giá trị cao',
            spec: topLot.deposit_required ? 'Có đặt cọc bảo chứng' : 'Đã kiểm định',
            priceFormatted:
              !topLot.currency || topLot.currency === 'VND'
                ? `${rawPrice.toLocaleString('vi-VN')} ₫`
                : `$${rawPrice.toLocaleString('en-US')}`,
            bidCount: Number(topLot.bid_count ?? topLot.bidCount ?? 0),
            endsInSeconds: Math.max(60, endsSec),
            image:
              topLot.image_url ||
              topLot.imageUrl ||
              'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1200&q=80',
            link: toAuctionPath(topLot),
          });
        }
      } catch (err) {
        console.info('Spotlight fetch empty:', err?.message || err);
      }
    };

    fetchSpotlight();
    return () => {
      isCancelled = true;
    };
  }, []);

  const slides = useMemo(
    () => [
      {
        id: 'mega-voucher',
        label: 'Siêu Voucher Toàn Sàn',
        badge: 'Ký quỹ NEXUS Đã Xác Thực • Siêu Voucher Toàn Sàn',
        headline: (
          <>
            Nơi Kiệt Tác Sưu Tầm Gặp Gỡ{' '}
            <span className="text-[#E46E2E]">Niềm Tin Tuyệt Đối.</span>
          </>
        ),
        subtitle:
          'Săn mã giảm giá toàn sàn tới 15%, Freeship 0Đ và tham gia đấu giá trực tuyến minh bạch. Mọi đơn hàng được bảo vệ 100% bởi hệ thống ký quỹ thông minh & 7 ngày đồng kiểm.',
        primaryCta: { label: 'Săn Mã Toàn Sàn', target: '#voucher-hub', icon: 'confirmation_number' },
        secondaryCtas: [
          { label: 'Khám phá Đấu giá Trực tuyến', path: '/auctions', isLive: true },
          { label: 'Danh mục Mua ngay', path: '/products' },
        ],
        cardTitle: 'Săn Deal Toàn Sàn & Đấu Giá VIP',
        cardMeta: 'Áp dụng tức thì cho giỏ hàng & phí bảo chứng',
        cardBadge: 'HOT VOUCHER',
        image: '/images/nexus-bg-900.webp',
        srcSet: '/images/nexus-bg-600.webp 600w, /images/nexus-bg-900.webp 900w, /images/nexus-bg-1200.webp 1200w',
        highlights: [
          { tag: 'NEXUS15', text: 'Giảm 15% đơn công nghệ & phụ kiện' },
          { tag: 'FREESHIP 0Đ', text: 'Miễn phí vận chuyển GHN toàn quốc' },
        ],
      },
      {
        id: 'live-auction',
        label: 'Đấu Giá Tiêu Điểm',
        badge: 'Phiên Đấu Giá Đang Diễn Ra • Trực Tiếp Thời Gian Thực',
        headline: (
          <>
            Đặt Giá Cạnh Tranh{' '}
            <span className="text-[#E46E2E]">Từng Giây Trực Tuyến.</span>
          </>
        ),
        subtitle:
          spotlight?.title ||
          'Sở hữu sản phẩm hiếm, đồng hồ chế tác và thiết bị tuyển chọn với giá tốt nhất. Minh bạch lịch sử trả giá, tự động gia hạn chống sniping.',
        primaryCta: {
          label: 'Tham Gia Đấu Giá',
          path: spotlight?.link || '/auctions',
          icon: 'gavel',
          isLive: true,
        },
        secondaryCtas: [{ label: 'Xem tất cả phiên LIVE', path: '/auctions' }],
        cardTitle: spotlight?.title || 'Rolex & Thiết Bị Sưu Tầm Hiếm',
        cardMeta: spotlight ? `${spotlight.bidCount} lượt trả giá • ${spotlight.spec}` : 'Đang mở cửa phòng đấu giá',
        cardBadge: 'LIVE',
        isAuctionSlide: true,
        image:
          spotlight?.image ||
          'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1200&q=80',
      },
      {
        id: 'fintech-vnpay',
        label: 'Ưu Đãi Thanh Toán',
        badge: 'Ưu Đãi Fintech & Ngân Hàng • VNPAY-QR',
        headline: (
          <>
            Hoàn Tiền &amp; Giảm Ngay{' '}
            <span className="text-[#E46E2E]">Qua VNPAY &amp; Thẻ.</span>
          </>
        ),
        subtitle:
          'Nhận ưu đãi giảm tới 100.000đ khi thanh toán đơn hàng hoặc nạp ví ký quỹ qua VNPAY-QR, thẻ ATM nội địa và thẻ quốc tế Visa/Mastercard.',
        primaryCta: { label: 'Nạp Ví & Nhận Ưu Đãi', path: '/wallet?tab=topup', icon: 'account_balance_wallet' },
        secondaryCtas: [{ label: 'Áp dụng tại Thanh toán', path: '/products' }],
        cardTitle: 'Ví NEXUS Escrow x VNPAY',
        cardMeta: 'Cộng tiền tức thì • Hoàn tiền 0% phí khi không thắng đấu giá',
        cardBadge: 'GIẢM 100K',
        image:
          'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=1200&q=80',
        highlights: [
          { tag: 'VNPAY100K', text: 'Giảm 100.000đ cho đơn từ 1.500.000đ' },
          { tag: '0% PHÍ', text: 'Miễn phí rút tiền về 30+ ngân hàng nội địa' },
        ],
      },
      {
        id: 'category-spotlight',
        label: 'Bộ Sưu Tập Tuyển Chọn',
        badge: 'Chiến Dịch Ngành Hàng • Đã Kiểm Định Chính Hãng',
        headline: (
          <>
            Công Nghệ, Đồ Sưu Tầm &amp;{' '}
            <span className="text-[#E46E2E]">Tài Sản Giá Trị Cao.</span>
          </>
        ),
        subtitle:
          'Khám phá nhanh các bộ sưu tập được săn đón nhất tuần này từ đối tác chính hãng và nhà bán hàng uy tín.',
        primaryCta: { label: 'Khám Phá Bộ Sưu Tập', path: '/products', icon: 'grid_view' },
        secondaryCtas: [
          { label: 'Bất động sản VIP', path: '/real-estate' },
          { label: 'Giao dịch kín', path: '/private-sales' },
        ],
        cardTitle: 'Tuyển Tập Đa Ngành Hàng',
        cardMeta: 'Lọc nhanh theo phân khúc giá & kiểm định',
        cardBadge: 'CURATED',
        image:
          'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=1200&q=80',
        quickTags: [
          { label: 'Công nghệ & Audio', path: '/products' },
          { label: 'Đồng hồ cao cấp', path: '/auctions' },
          { label: 'Bất động sản', path: '/real-estate' },
        ],
      },
      {
        id: 'seller-onboarding',
        label: 'Dành Cho Nhà Bán',
        badge: 'Kênh Người Bán & Chủ Phiên Đấu Giá',
        headline: (
          <>
            Mở Gian Hàng &amp;{' '}
            <span className="text-[#E46E2E]">Tạo Phiên Đấu Giá Miễn Phí.</span>
          </>
        ),
        subtitle:
          'Tiếp cận hơn 120.000 người mua và nhà sưu tầm xác thực. Quản lý kho hàng tập trung, đối soát dòng tiền tự động và bảo vệ chống bom hàng.',
        primaryCta: { label: 'Mở Gian Hàng Ngay', path: '/seller/register', icon: 'storefront' },
        secondaryCtas: [{ label: 'Tạo phiên đấu giá', path: '/seller/products/create' }],
        cardTitle: 'NEXUS Seller Hub',
        cardMeta: '0% phí khởi tạo • Thanh toán giải ngân tự động qua Escrow',
        cardBadge: 'FOR SELLERS',
        image:
          'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1200&q=80',
        highlights: [
          { tag: '0Đ PHÍ MỞ', text: 'Miễn phí tạo gian hàng & phiên đấu giá đầu tiên' },
          { tag: 'AUTO ESCROW', text: 'Tiền cọc đấu giá được bảo chứng tự động' },
        ],
      },
    ],
    [spotlight]
  );

  const triggerSlide = useCallback(
    (direction) => {
      if (slides.length <= 1) return;
      const fromIndex = activeSlide;
      const toIndex =
        direction === 'prev'
          ? (fromIndex - 1 + slides.length) % slides.length
          : (fromIndex + 1) % slides.length;
      if (fromIndex === toIndex) return;

      setActiveSlide(toIndex);
      setSlideTransition({
        fromIndex,
        toIndex,
        direction,
        phase: 'prepare',
      });
    },
    [activeSlide, slides.length]
  );

  useEffect(() => {
    if (!slideTransition || slideTransition.phase !== 'prepare') return undefined;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setSlideTransition((prev) =>
          prev && prev.phase === 'prepare' ? { ...prev, phase: 'sliding' } : prev
        );
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [slideTransition]);

  useEffect(() => {
    if (!slideTransition || slideTransition.phase !== 'sliding') return undefined;
    const cleanupTimer = window.setTimeout(() => {
      setSlideTransition(null);
    }, 540);
    return () => window.clearTimeout(cleanupTimer);
  }, [slideTransition]);

  useEffect(() => {
    if (slides.length <= 1 || isHovered) return undefined;
    const autoTimer = setTimeout(() => {
      triggerSlide('next');
    }, 8000);
    return () => clearTimeout(autoTimer);
  }, [activeSlide, slides.length, isHovered, triggerSlide]);

  const current = slides[activeSlide] || slides[0];

  const navigate = (path) => {
    if (!path) return;
    if (path.startsWith('#')) {
      const target = typeof document !== 'undefined' ? document.querySelector(path) : null;
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    if (window.nexusNavigate) {
      window.nexusNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const renderSlidePanel = (slide) => (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-6 items-center">
      {/* Left Content */}
      <div className="lg:col-span-7 space-y-2 sm:space-y-3.5 text-center lg:text-left">
        <div className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-[#FAF9F5] border border-[#EAEAEA]">
          <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#E46E2E] animate-pulse" />
          <span className="text-[10px] sm:text-[11px] font-bold text-[#434343] tracking-wide uppercase">
            {slide.badge}
          </span>
        </div>

        <h1 className="text-lg sm:text-3xl lg:text-[2.35rem] font-extrabold text-[#222222] tracking-tight leading-snug sm:leading-[1.14]">
          {slide.headline}
        </h1>

        <p className="text-[11px] sm:text-sm text-[#434343] max-w-2xl mx-auto lg:mx-0 leading-relaxed line-clamp-1 sm:line-clamp-2">
          {slide.subtitle}
        </p>

        {/* Quick Tags (Slide 4) */}
        {Array.isArray(slide.quickTags) && (
          <div className="flex flex-wrap items-center justify-center lg:justify-start gap-1 sm:gap-1.5">
            {slide.quickTags.map((tag) => (
              <button
                key={tag.label}
                type="button"
                onClick={() => navigate(tag.path)}
                className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-[#FAF9F5] border border-[#EAEAEA] hover:border-[#E46E2E] text-[11px] sm:text-xs font-semibold text-[#222222] hover:text-[#E46E2E] transition-colors cursor-pointer"
              >
                #{tag.label}
              </button>
            ))}
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 sm:gap-2.5 pt-0.5">
          <button
            type="button"
            onClick={() =>
              slide.primaryCta.target
                ? navigate(slide.primaryCta.target)
                : navigate(slide.primaryCta.path)
            }
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl bg-[#E46E2E] hover:bg-[#cf5e22] text-white text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer"
          >
            {slide.primaryCta.isLive && (
              <span className="w-2 h-2 rounded-full bg-white animate-ping" />
            )}
            <span className="material-symbols-outlined text-[16px] sm:text-[18px]">
              {slide.primaryCta.icon}
            </span>
            <span>{slide.primaryCta.label}</span>
          </button>

          {slide.secondaryCtas?.map((cta) => (
            <button
              key={cta.label}
              type="button"
              onClick={() => navigate(cta.path)}
              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[#FAF9F5] hover:bg-[#F3EFE6] border border-[#EAEAEA] text-[#222222] text-xs sm:text-sm font-semibold transition-all cursor-pointer"
            >
              {cta.isLive && <span className="w-2 h-2 rounded-full bg-[#E46E2E] animate-pulse" />}
              <span>{cta.label}</span>
            </button>
          ))}
        </div>

        {/* Trust Telemetry (hidden on narrow mobile to keep carousel compact) */}
        <div className="hidden sm:grid pt-3.5 border-t border-[#EAEAEA] grid-cols-2 sm:grid-cols-4 gap-3 text-left">
          <div>
            <span className="text-base sm:text-lg font-extrabold text-[#222222] tabular-nums">100%</span>
            <p className="text-[11px] text-[#434343]">Bảo vệ Ký quỹ</p>
          </div>
          <div>
            <span className="text-base sm:text-lg font-extrabold text-[#222222]">Chính hãng</span>
            <p className="text-[11px] text-[#434343]">Kiểm định nguồn gốc</p>
          </div>
          <div>
            <span className="text-base sm:text-lg font-extrabold text-emerald-700">Trực tiếp</span>
            <p className="text-[11px] text-[#434343]">Đấu giá minh bạch</p>
          </div>
          <div>
            <span className="text-base sm:text-lg font-extrabold text-[#222222] tabular-nums">7 Ngày</span>
            <p className="text-[11px] text-[#434343]">Đồng kiểm &amp; Đổi trả</p>
          </div>
        </div>
      </div>

      {/* Right Visual Showcase Card */}
      <div className="lg:col-span-5">
        <div className="bg-[#FAF9F5] border border-[#EAEAEA] rounded-xl sm:rounded-2xl p-2 sm:p-3 space-y-1.5 sm:space-y-2.5">
          <div className="relative h-28 sm:h-auto sm:aspect-[16/9] sm:max-h-[210px] w-full rounded-lg sm:rounded-xl overflow-hidden bg-white border border-[#EAEAEA]">
            <img
              src={slide.image}
              srcSet={slide.srcSet || buildUnsplashSrcSet(slide.image)}
              sizes="(max-width: 1024px) 100vw, 520px"
              alt={slide.cardTitle}
              className="w-full h-full object-cover"
              loading={slide.id === 'mega-voucher' ? 'eager' : 'lazy'}
              fetchPriority={slide.id === 'mega-voucher' ? 'high' : 'auto'}
              decoding={slide.id === 'mega-voucher' ? 'sync' : 'async'}
            />
            <div className="absolute top-2 left-2 sm:top-2.5 sm:left-2.5 flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full bg-[#222222]/85 backdrop-blur-md text-white text-[9px] sm:text-[10px] font-bold">
                {slide.isAuctionSlide && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#E46E2E] animate-ping" />
                )}
                {slide.cardBadge}
              </span>
            </div>

            {slide.isAuctionSlide && (
              <HeroCountdown
                key={spotlight?.endsInSeconds ?? 8099}
                initialSeconds={spotlight?.endsInSeconds ?? 2 * 3600 + 14 * 60 + 59}
              />
            )}
          </div>

          <div className="space-y-1 sm:space-y-2">
            <div className="flex items-start justify-between gap-2 sm:gap-3">
              <div className="min-w-0">
                <h2 className="text-xs sm:text-sm font-bold text-[#222222] line-clamp-1">
                  {slide.cardTitle}
                </h2>
                <p className="text-[10px] sm:text-[11px] text-[#434343] line-clamp-1">{slide.cardMeta}</p>
              </div>
              {slide.isAuctionSlide && spotlight && (
                <div className="text-right shrink-0">
                  <span className="text-[9px] sm:text-[10px] text-[#434343] block">Giá hiện tại</span>
                  <span className="text-xs sm:text-sm font-extrabold text-[#E46E2E] tabular-nums">
                    {spotlight.priceFormatted}
                  </span>
                </div>
              )}
            </div>

            {Array.isArray(slide.highlights) && (
              <div className="hidden sm:grid grid-cols-1 sm:grid-cols-2 gap-2">
                {slide.highlights.map((h) => (
                  <div
                    key={h.tag}
                    className="p-2 rounded-xl bg-white border border-[#EAEAEA] text-[11px] space-y-0.5"
                  >
                    <span className="font-bold text-[#E46E2E] block">{h.tag}</span>
                    <span className="text-[#434343] leading-snug block line-clamp-1">{h.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  const transitionPanels = slideTransition
    ? slideTransition.direction === 'next'
      ? [
          { slide: slides[slideTransition.fromIndex] || current, isIncoming: false, keyPrefix: 'out' },
          { slide: slides[slideTransition.toIndex] || current, isIncoming: true, keyPrefix: 'in' },
        ]
      : [
          { slide: slides[slideTransition.toIndex] || current, isIncoming: true, keyPrefix: 'in' },
          { slide: slides[slideTransition.fromIndex] || current, isIncoming: false, keyPrefix: 'out' },
        ]
    : null;

  const trackTransform = slideTransition
    ? slideTransition.direction === 'next'
      ? slideTransition.phase === 'sliding'
        ? 'translate3d(-50%, 0, 0)'
        : 'translate3d(0%, 0, 0)'
      : slideTransition.phase === 'sliding'
        ? 'translate3d(0%, 0, 0)'
        : 'translate3d(-50%, 0, 0)'
    : 'translate3d(0%, 0, 0)';

  return (
    <section
      aria-label="Banner nổi bật sàn thương mại và đấu giá NEXUS"
      aria-roledescription="carousel"
      className="relative overflow-hidden bg-[#FAF9F5] pt-2.5 pb-4 sm:pt-4 sm:pb-6 lg:pt-6 lg:pb-8 border-b border-[#EAEAEA]"
    >
      <div className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 relative z-10 space-y-4">
        <div
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          className="group/carousel bg-white border border-[#EAEAEA] rounded-2xl sm:rounded-3xl shadow-sm p-3.5 sm:p-6 lg:p-7 relative overflow-hidden"
        >
          {slides.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Slide trước"
                onClick={() => triggerSlide('prev')}
                className="absolute left-2.5 sm:left-3.5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/55 backdrop-blur-md border border-[#EAEAEA]/80 text-[#222222]/75 flex items-center justify-center shadow-xs opacity-0 pointer-events-none group-hover/carousel:opacity-80 group-hover/carousel:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto hover:!opacity-100 hover:bg-white/85 hover:text-[#E46E2E] hover:border-[#E46E2E]/40 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/30"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
                  chevron_left
                </span>
              </button>
              <button
                type="button"
                aria-label="Slide tiếp theo"
                onClick={() => triggerSlide('next')}
                className="absolute right-2.5 sm:right-3.5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/55 backdrop-blur-md border border-[#EAEAEA]/80 text-[#222222]/75 flex items-center justify-center shadow-xs opacity-0 pointer-events-none group-hover/carousel:opacity-80 group-hover/carousel:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto hover:!opacity-100 hover:bg-white/85 hover:text-[#E46E2E] hover:border-[#E46E2E]/40 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E46E2E]/30"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
                  chevron_right
                </span>
              </button>
            </>
          )}
          <div className="overflow-hidden">
            {transitionPanels ? (
              <div
                ref={trackRef}
                data-slot="carousel-track"
                data-direction={slideTransition.direction}
                onTransitionEnd={(e) => {
                  if (e.target === trackRef.current && e.propertyName === 'transform') {
                    setSlideTransition(null);
                  }
                }}
                style={{ transform: trackTransform }}
                className={`flex w-[200%] will-change-transform ${
                  slideTransition.phase === 'sliding'
                    ? 'transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none'
                    : ''
                }`}
              >
                {transitionPanels.map(({ slide, isIncoming, keyPrefix }) => (
                  <div
                    key={`${keyPrefix}-${slide.id}`}
                    aria-hidden={!isIncoming ? 'true' : undefined}
                    className={`w-1/2 shrink-0 ${!isIncoming ? 'pointer-events-none select-none' : ''}`}
                  >
                    {renderSlidePanel(slide)}
                  </div>
                ))}
              </div>
            ) : (
              <div data-slot="carousel-track" data-direction="idle" className="w-full">
                {renderSlidePanel(current)}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
