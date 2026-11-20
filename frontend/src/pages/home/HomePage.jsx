import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { HomeHeroBanner } from '../../components/home/HomeHeroBanner';
import { HomeVoucherPromoSection } from '../../components/home/HomeVoucherPromoSection';
import { HomeCategoryGrid } from '../../components/home/HomeCategoryGrid';
import { HomeLiveAuctionsSection } from '../../components/home/HomeLiveAuctionsSection';
import { HomeTrendingProductsSection } from '../../components/home/HomeTrendingProductsSection';
import { HomePersonalizedFeedSection } from '../../components/home/HomePersonalizedFeedSection';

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
        <HomeLiveAuctionsSection />

        {/* 6. Flash Sale & Trending Retail Products ("Mua Ngay Giá Tốt") */}
        <HomeTrendingProductsSection />

        {/* 7. Personalized Feed ("Gợi Ý Cho Bạn" & "Đã Xem Gần Đây") */}
        <HomePersonalizedFeedSection />
      </main>

      {/* 9. Comprehensive Footer */}
      <CatalogFooter />
    </div>
  );
};

export default HomePage;
