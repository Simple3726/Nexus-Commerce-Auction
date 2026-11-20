import { lazy, Suspense } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { HomeHeroBanner } from '../../components/home/HomeHeroBanner';
import { LazySection } from '../../components/common/LazySection';
import { HomeVoucherPromoSection } from '../../components/home/HomeVoucherPromoSection';
import { HomeCategoryGrid } from '../../components/home/HomeCategoryGrid';

const lazyNamed = (factory, name) =>
  lazy(() => factory().then((mod) => ({ default: mod[name] || mod.default })));

const HomeLiveAuctionsSection = lazyNamed(
  () => import('../../components/home/HomeLiveAuctionsSection'),
  'HomeLiveAuctionsSection'
);
const HomeTrendingProductsSection = lazyNamed(
  () => import('../../components/home/HomeTrendingProductsSection'),
  'HomeTrendingProductsSection'
);
const HomePersonalizedFeedSection = lazyNamed(
  () => import('../../components/home/HomePersonalizedFeedSection'),
  'HomePersonalizedFeedSection'
);
const CatalogFooter = lazyNamed(
  () => import('../../components/layout/CatalogFooter'),
  'CatalogFooter'
);

export const HomePage = () => {
  return (
    <div className="min-h-screen bg-[#FAF9F5] text-[#222222] antialiased flex flex-col selection:bg-[#E46E2E]/20 selection:text-[#222222]">
      {/* 1. Sticky Header & Smart Navigation */}
      <CatalogHeader />

      {/* Main Landing Workspace */}
      <main id="main-content" className="flex-1">
        {/* 2. Hero Section — Multi-Slide Interactive Carousel (5 Distinct Slides) */}
        <HomeHeroBanner />

        {/* 3. Quick Voucher & Deal Hub */}
        <HomeVoucherPromoSection />

        {/* 4. Curated Category Directory */}
        <HomeCategoryGrid />

        {/* 5. Live Auctions Showcase ("Đấu Giá Đang Diễn Ra") */}
        <LazySection minHeightClass="min-h-[320px]">
          <Suspense fallback={<div className="max-w-7xl mx-auto px-4 py-8 h-72 animate-pulse bg-[#F3EFE8]/60 rounded-2xl my-4" />}>
            <HomeLiveAuctionsSection />
          </Suspense>
        </LazySection>

        {/* 6. Flash Sale & Trending Retail Products ("Mua Ngay Giá Tốt") */}
        <LazySection minHeightClass="min-h-[320px]">
          <Suspense fallback={<div className="max-w-7xl mx-auto px-4 py-8 h-72 animate-pulse bg-[#F3EFE8]/60 rounded-2xl my-4" />}>
            <HomeTrendingProductsSection />
          </Suspense>
        </LazySection>

        {/* 7. Personalized Feed ("Gợi Ý Cho Bạn" & "Đã Xem Gần Đây") */}
        <LazySection minHeightClass="min-h-[280px]">
          <Suspense fallback={null}>
            <HomePersonalizedFeedSection />
          </Suspense>
        </LazySection>
      </main>

      {/* 9. Comprehensive Footer */}
      <LazySection minHeightClass="min-h-[160px]">
        <Suspense fallback={null}>
          <CatalogFooter />
        </Suspense>
      </LazySection>
    </div>
  );
};

export default HomePage;
