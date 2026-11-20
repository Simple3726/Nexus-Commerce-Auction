import { useState, useEffect } from 'react';
import { getAuctionDiscoveryList } from '../../api/auction';
import { OptimizedImage } from '../common/OptimizedImage';

export const HomeHeroBanner = () => {
  const [spotlight, setSpotlight] = useState(null);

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
          setSpotlight({
            title: topLot.product_name || topLot.productName || topLot.title || 'Phiên đấu giá tiêu điểm',
            category: topLot.category_name || 'Phiên đấu giá tiêu điểm',
            spec: topLot.deposit_required ? 'Có đặt cọc bảo chứng' : 'Đã kiểm định',
            priceFormatted: !topLot.currency || topLot.currency === 'VND'
              ? `${rawPrice.toLocaleString('vi-VN')} ₫`
              : `$${rawPrice.toLocaleString('en-US')}`,
            bidCountText: `${topLot.bid_count ?? topLot.bidCount ?? 0} lượt trả giá`,
            timeText: 'Đang đấu giá trực tiếp',
            image: topLot.image_url || topLot.imageUrl || 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1200&q=80',
            link: `/auctions/${topLot.id}`,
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

  const navigate = (path) => {
    if (window.nexusNavigate) {
      window.nexusNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-surface-container-low via-background to-background pt-12 pb-16 lg:pt-20 lg:pb-24 border-b border-line">
      {/* Subtle luxury background radial glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-[450px] bg-gradient-to-tr from-primary/5 via-brand/5 to-transparent blur-3xl pointer-events-none" />

      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          {/* Left Column: Editorial Headline & Actions */}
          <div className="lg:col-span-7 space-y-6 lg:space-y-8 text-center lg:text-left">
            {/* Trust Certification Pill */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-line shadow-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
              <span className="text-xs font-semibold text-secondary tracking-wide uppercase">
                Ký quỹ NEXUS Đã Xác Thực • Cam Kết Chính Hãng
              </span>
            </div>

            {/* Main Editorial Headline */}
            <div className="space-y-3">
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-ink tracking-tight leading-[1.12]">
                Nơi Kiệt Tác Sưu Tầm Gặp Gỡ{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-brand to-primary-container">
                  Niềm Tin Tuyệt Đối.
                </span>
              </h1>
              <p className="text-base sm:text-lg text-secondary max-w-2xl mx-auto lg:mx-0 leading-relaxed font-normal">
                Sàn giao dịch uy tín dành cho đồng hồ chế tác, thiết bị âm thanh tham chiếu, máy ảnh cổ điển và bất động sản hạng sang. Mọi giao dịch đều được bảo vệ bởi ký quỹ thông minh, 7 ngày đồng kiểm thực tế và vận chuyển bảo hiểm toàn phần.
              </p>
            </div>

            {/* Dual Action CTAs */}
            <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-4 pt-2">
              <button
                type="button"
                onClick={() => navigate('/auctions')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-ink hover:bg-black text-white text-sm font-semibold transition-all shadow-md hover:shadow-lg cursor-pointer group"
              >
                <span className="w-2 h-2 rounded-full bg-red-500 animate-ping"></span>
                <span>Khám phá Đấu giá Trực tuyến</span>
                <span className="material-symbols-outlined text-[18px] group-hover:translate-x-1 transition-transform">
                  arrow_forward
                </span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/products')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-white hover:bg-surface-container-low border border-line text-ink text-sm font-semibold transition-all shadow-xs cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px] text-primary">
                  shopping_bag
                </span>
                <span>Danh mục Mua ngay</span>
              </button>
            </div>

            {/* Trust Telemetry Metrics */}
            <div className="pt-6 border-t border-line grid grid-cols-2 sm:grid-cols-4 gap-4 text-left">
              <div className="space-y-0.5">
                <span className="text-xl sm:text-2xl font-bold text-ink tracking-tight">100%</span>
                <p className="text-xs text-secondary">Bảo vệ Ký quỹ</p>
              </div>
              <div className="space-y-0.5">
                <span className="text-xl sm:text-2xl font-bold text-ink tracking-tight">Chính hãng</span>
                <p className="text-xs text-secondary">Kiểm định nguồn gốc</p>
              </div>
              <div className="space-y-0.5">
                <span className="text-xl sm:text-2xl font-bold text-emerald-700 tracking-tight">Trực tiếp</span>
                <p className="text-xs text-secondary">Đấu giá minh bạch</p>
              </div>
              <div className="space-y-0.5">
                <span className="text-xl sm:text-2xl font-bold text-ink tracking-tight">7 Ngày</span>
                <p className="text-xs text-secondary">Đồng kiểm &amp; Đổi trả</p>
              </div>
            </div>
          </div>

          {/* Right Column: Hero Spotlight Card (Real API Lot or Platform Guarantee Showcase) */}
          <div className="lg:col-span-5 relative">
            <div className="relative mx-auto max-w-md bg-white border border-line rounded-2xl p-4 shadow-xl overflow-hidden group hover:border-primary/40 transition-all duration-300">
              {spotlight ? (
                <>
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-surface-container-low">
                    <OptimizedImage
                      src={spotlight.image}
                      alt={spotlight.title}
                      priority={true}
                      aspectRatio="aspect-[4/3]"
                      className="w-full h-full"
                      imgClassName="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute top-3 left-3 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/80 backdrop-blur-md text-white text-xs font-semibold">
                        <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
                        PHIÊN TIÊU ĐIỂM
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-md text-ink text-[11px] font-bold">
                        Đã kiểm định
                      </span>
                    </div>
                    <div className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-black/85 backdrop-blur-md text-white text-xs font-mono font-medium flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-[15px] text-amber-400">timer</span>
                      <span>{spotlight.timeText}</span>
                    </div>
                  </div>

                  <div className="pt-4 space-y-3">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <span className="text-[11px] font-bold text-primary uppercase tracking-wider">
                          {spotlight.category}
                        </span>
                        <h3 className="font-bold text-ink text-base line-clamp-1">
                          {spotlight.title}
                        </h3>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-surface border border-line text-secondary">
                        {spotlight.spec}
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-surface-container-low border border-line flex items-center justify-between">
                      <div>
                        <span className="text-[11px] text-secondary block font-medium">Giá dẫn đầu</span>
                        <span className="text-lg font-bold text-ink font-mono tabular-nums">{spotlight.priceFormatted}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] text-secondary block font-medium">Lượt tham gia</span>
                        <span className="text-xs font-semibold text-emerald-700">{spotlight.bidCountText}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(spotlight.link || '/auctions')}
                      className="w-full py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
                    >
                      <span className="material-symbols-outlined text-[16px]">gavel</span>
                      <span>Vào phòng đấu giá trực tuyến</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-surface-container-low">
                    <OptimizedImage
                      src="https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1200&q=80"
                      alt="Bảo chứng Ký quỹ và Đấu giá NEXUS"
                      priority={true}
                      aspectRatio="aspect-[4/3]"
                      className="w-full h-full"
                      imgClassName="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute top-3 left-3 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/80 backdrop-blur-md text-white text-xs font-semibold">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                        BẢO CHỨNG NEXUS
                      </span>
                      <span className="px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-md text-ink text-[11px] font-bold">
                        Ký quỹ an toàn
                      </span>
                    </div>
                  </div>

                  <div className="pt-4 space-y-3">
                    <div>
                      <span className="text-[11px] font-bold text-primary uppercase tracking-wider">
                        Tiêu chuẩn giao dịch cao cấp
                      </span>
                      <h3 className="font-bold text-ink text-base">
                        Đấu giá Trực tuyến &amp; Mua sắm Ký quỹ Minh bạch
                      </h3>
                    </div>

                    <div className="p-3 rounded-xl bg-surface-container-low border border-line flex items-center justify-between">
                      <div>
                        <span className="text-[11px] text-secondary block font-medium">Cơ chế thanh toán</span>
                        <span className="text-sm font-bold text-ink">Tạm giữ Ký quỹ 100%</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] text-secondary block font-medium">Kiểm định</span>
                        <span className="text-xs font-semibold text-emerald-700">Xác thực nguồn gốc</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate('/auctions')}
                      className="w-full py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center justify-center gap-2"
                    >
                      <span className="material-symbols-outlined text-[16px]">gavel</span>
                      <span>Vào sảnh đấu giá trực tuyến</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
