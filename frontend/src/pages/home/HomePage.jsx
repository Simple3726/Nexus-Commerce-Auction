import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { HomeHeroBanner } from '../../components/home/HomeHeroBanner';
import { HomeLiveAuctionsSection } from '../../components/home/HomeLiveAuctionsSection';
import { HomeTrendingProductsSection } from '../../components/home/HomeTrendingProductsSection';
import { HomeVoucherPromoSection } from '../../components/home/HomeVoucherPromoSection';
import { HomeEscrowFeaturesSection } from '../../components/home/HomeEscrowFeaturesSection';
import { HomeCategoryGrid } from '../../components/home/HomeCategoryGrid';
import { HomeConsignCTASection } from '../../components/home/HomeConsignCTASection';

export const HomePage = () => {
  return (
    <div className="min-h-screen bg-background text-on-surface antialiased flex flex-col selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* Top Global Header with Live Cart Count */}
      <CatalogHeader />

      {/* Main Landing Workspace */}
      <main className="flex-1">
        {/* 1. Hero Banner with Escrow metrics and Dual CTAs */}
        <HomeHeroBanner />

        {/* 2. Featured Live Auction Rooms with Ticking Countdown */}
        <HomeLiveAuctionsSection />

        {/* 3. Curated Direct Buy Products with Quick Add to Cart */}
        <HomeTrendingProductsSection />

        {/* 4. Exclusive Collector Privilege Vouchers (NEXUSVIP, FIRSTBID10) */}
        <HomeVoucherPromoSection />

        {/* 5. The Nexus Protocol: 4 Pillars of Escrow Protection */}
        <HomeEscrowFeaturesSection />

        {/* 6. Curated Category Directory */}
        <HomeCategoryGrid />

        {/* 7. Seller Consignment Callout */}
        <HomeConsignCTASection />
      </main>

      {/* Editorial Footer */}
      <CatalogFooter />
    </div>
  );
};

export default HomePage;
