import { lazy, Suspense } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { HomeHeroBanner } from '../../components/home/HomeHeroBanner';
import { LazySection } from '../../components/common/LazySection';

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
const HomeEscrowFeaturesSection = lazyNamed(
  () => import('../../components/home/HomeEscrowFeaturesSection'),
  'HomeEscrowFeaturesSection'
);
const HomeCategoryGrid = lazyNamed(
  () => import('../../components/home/HomeCategoryGrid'),
  'HomeCategoryGrid'
);
const HomeConsignCTASection = lazyNamed(
  () => import('../../components/home/HomeConsignCTASection'),
  'HomeConsignCTASection'
);
const CatalogFooter = lazyNamed(
  () => import('../../components/layout/CatalogFooter'),
  'CatalogFooter'
);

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
        <LazySection minHeightClass="min-h-[320px]">
          <Suspense fallback={<div className="max-w-7xl mx-auto px-4 py-8 h-72 animate-pulse bg-[#F3EFE8]/60 rounded-2xl my-4" />}>
            <HomeLiveAuctionsSection />
          </Suspense>
        </LazySection>

        {/* 3. Curated Direct Buy Products with Quick Add to Cart */}
        <LazySection minHeightClass="min-h-[320px]">
          <Suspense fallback={<div className="max-w-7xl mx-auto px-4 py-8 h-72 animate-pulse bg-[#F3EFE8]/60 rounded-2xl my-4" />}>
            <HomeTrendingProductsSection />
          </Suspense>
        </LazySection>

        {/* 4. The Nexus Protocol: 4 Pillars of Escrow Protection */}
        <LazySection minHeightClass="min-h-[240px]">
          <Suspense fallback={null}>
            <HomeEscrowFeaturesSection />
          </Suspense>
        </LazySection>

        {/* 6. Curated Category Directory */}
        <LazySection minHeightClass="min-h-[240px]">
          <Suspense fallback={null}>
            <HomeCategoryGrid />
          </Suspense>
        </LazySection>

        {/* 7. Seller Consignment Callout */}
        <LazySection minHeightClass="min-h-[200px]">
          <Suspense fallback={null}>
            <HomeConsignCTASection />
          </Suspense>
        </LazySection>
      </main>

      {/* Editorial Footer */}
      <LazySection minHeightClass="min-h-[160px]">
        <Suspense fallback={null}>
          <CatalogFooter />
        </Suspense>
      </LazySection>
    </div>
  );
};

export default HomePage;
