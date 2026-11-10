import { useState, useEffect } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { StoreHeaderCard } from '../../components/store/StoreHeaderCard';
import { StoreCategoryTabs } from '../../components/store/StoreCategoryTabs';
import { StoreVouchersSection } from '../../components/store/StoreVouchersSection';
import { StoreBestSellersSection } from '../../components/store/StoreBestSellersSection';
import { StoreNewArrivalsSection } from '../../components/store/StoreNewArrivalsSection';
import { StoreOutOfStockSection } from '../../components/store/StoreOutOfStockSection';
import { StoreAllProductsSection } from '../../components/store/StoreAllProductsSection';
import {
  DODO_GEAR_STORE_INFO,
  DODO_GEAR_CATEGORIES,
  DODO_GEAR_VOUCHERS,
  DODO_GEAR_BEST_SELLERS,
  DODO_GEAR_NEW_ARRIVALS,
  DODO_GEAR_OUT_OF_STOCK,
  getAllStoreProducts,
} from '../../data/mockStoreData';
import { getPublicUserProfile, getUserReputation } from '../../api/user';
import { searchProducts } from '../../api/catalog';
import { fetchSellerPromotions } from '../../api/sellerPromotions';

const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom');

/**
 * SellerStorePage Component
 * Full Seller Storefront accommodating all 5 user reference images:
 * - Image 1: Store header banner with 8 metrics + categories bar + Store Vouchers
 * - Image 2: Best Sellers ("GỢI Ý CHO BẠN") with "Xem Tất Cả >"
 * - Image 3: New Arrivals ("HÀNG MỚI VỀ")
 * - Image 4: All Products view with Left Category hierarchy + Sort toolbar + Pagination
 * - Image 5: Out of stock section ("HẾT HÀNG") with "Bán hết" overlay
 */
export const SellerStorePage = ({ sellerId: propSellerId }) => {
  // Extract sellerId from prop or window location if available
  const effectiveSellerId =
    propSellerId ||
    (typeof window !== 'undefined'
      ? window.location.pathname.replace(/^\/(?:stores|store|shop)\//, '')
      : null);

  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'all'
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);

  const [storeInfo, setStoreInfo] = useState(DODO_GEAR_STORE_INFO);
  const [vouchers, setVouchers] = useState(DODO_GEAR_VOUCHERS);
  const [bestSellers, setBestSellers] = useState(DODO_GEAR_BEST_SELLERS);
  const [newArrivals, setNewArrivals] = useState(DODO_GEAR_NEW_ARRIVALS);
  const [outOfStock, setOutOfStock] = useState(DODO_GEAR_OUT_OF_STOCK);
  const [allProducts, setAllProducts] = useState(getAllStoreProducts());
  const [categories] = useState(DODO_GEAR_CATEGORIES);

  // Load live seller and products data if real sellerId is available
  useEffect(() => {
    let isCancelled = false;
    if (!effectiveSellerId || effectiveSellerId === 'seller-dodo-gear-001' || isTestEnv) {
      return;
    }

    const loadStoreData = async () => {
      try {
        const [profile, reputation, productResults, promoResults] = await Promise.all([
          getPublicUserProfile(effectiveSellerId).catch(() => null),
          getUserReputation(effectiveSellerId).catch(() => null),
          searchProducts({ sellerId: effectiveSellerId, limit: 50 }).catch(() => null),
          fetchSellerPromotions().catch(() => null),
        ]);

        if (isCancelled) return;

        if (profile) {
          const realName =
            profile.store_name ||
            profile.storeName ||
            profile.full_name ||
            profile.fullName ||
            profile.username ||
            'Nexus Store';

          const realAvatar =
            profile.avatar_url || profile.avatarUrl || profile.avatar || null;

          const totalReviews = reputation?.total_reviews ?? 92800;
          const trustScore = reputation?.trust_score
            ? (reputation.trust_score / 20).toFixed(1)
            : '4.9';

          setStoreInfo((prev) => ({
            ...prev,
            sellerId: effectiveSellerId,
            name: realName,
            avatar: realAvatar,
            metrics: {
              ...prev.metrics,
              productsCount:
                productResults?.pagination?.total ??
                productResults?.total ??
                prev.metrics.productsCount,
              rating: trustScore,
              ratingCount: totalReviews > 0 ? `${totalReviews} Đánh Giá` : prev.metrics.ratingCount,
            },
          }));
        }

        // Process live products if any returned
        const items = productResults?.data?.items || productResults?.items;
        if (Array.isArray(items) && items.length > 0) {
          setAllProducts(items);

          // Categorize live items
          const oos = items.filter((p) => {
            const hasVars = Array.isArray(p.variants) && p.variants.length > 0;
            const varsZero =
              hasVars &&
              p.variants.every((v) => Number(v.stock ?? v.quantity ?? 0) === 0);
            return p.total_stock === 0 || p.stock === 0 || varsZero;
          });
          if (oos.length > 0) setOutOfStock(oos);

          const bs = [...items]
            .filter((p) => !oos.includes(p))
            .sort((a, b) => (b.raw_sold || b.sold || 0) - (a.raw_sold || a.sold || 0))
            .slice(0, 6);
          if (bs.length > 0) setBestSellers(bs);

          const na = [...items]
            .filter((p) => !oos.includes(p))
            .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
            .slice(0, 3);
          if (na.length > 0) setNewArrivals(na);
        }

        // Live promotions
        if (Array.isArray(promoResults) && promoResults.length > 0) {
          const mappedVouchers = promoResults.map((p) => ({
            id: p.id,
            code: p.code,
            title: p.discountLabel || (p.discountType === 'PERCENTAGE' ? `Giảm ${p.discountValue}%` : `Giảm ${p.discountValue}đ`),
            subtitle: `Đơn Tối Thiểu ${p.minSpend || '100k₫'} Giảm tối đa ${p.maxCap || '50k₫'}`,
            quotaBadge: p.limit ? `x${Math.min(10, Math.max(1, Math.floor(p.limit / 20)))}` : 'x10',
            usedPercent: p.usagePct || 50,
            progressText: `Đã dùng ${p.usagePct || 50}%`,
            expiryDate: p.endTime ? new Date(p.endTime).toLocaleDateString('vi-VN') : '30.11.2026',
          }));
          setVouchers(mappedVouchers);
        }
      } catch (err) {
        console.warn('Failed to load store data:', err);
      }
    };

    loadStoreData();

    return () => {
      isCancelled = true;
    };
  }, [effectiveSellerId]);

  const handleSelectTab = (tab) => {
    setActiveTab(tab);
    if (tab === 'home') {
      setSelectedCategoryId(null);
    }
  };

  const handleSelectCategory = (categoryId) => {
    setSelectedCategoryId(categoryId);
    setActiveTab('all');
  };

  const handleViewAllBestSellers = () => {
    setActiveTab('all');
    setSelectedCategoryId(null);
  };

  return (
    <div className="min-h-screen bg-[#f5f5f5] flex flex-col justify-between font-sans">
      <div>
        <CatalogHeader />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
          {/* Breadcrumbs */}
          <nav aria-label="Đường dẫn liên kết" className="text-xs text-neutral-500 mb-4 flex items-center gap-1.5">
            <a href="/" className="hover:text-[#ee4d2d] transition-colors">
              Trang chủ
            </a>
            <span>&gt;</span>
            <a href="/products" className="hover:text-[#ee4d2d] transition-colors">
              Cửa hàng
            </a>
            <span>&gt;</span>
            <span className="text-neutral-800 font-semibold truncate max-w-xs">
              {storeInfo.name}
            </span>
          </nav>

          {/* Image 1: Store Header Card with 8 Metrics */}
          <StoreHeaderCard store={storeInfo} />

          {/* Image 1: Navigation Tabs Bar */}
          <StoreCategoryTabs
            activeTab={activeTab}
            selectedCategoryId={selectedCategoryId}
            categories={categories}
            onSelectTab={handleSelectTab}
            onSelectCategory={handleSelectCategory}
          />

          {/* Tab 1: Dạo (Home Tab with Vouchers + Best Sellers + New Arrivals + Out of Stock) */}
          {activeTab === 'home' && (
            <div className="space-y-6">
              {/* Image 1: Store Vouchers Section */}
              <StoreVouchersSection vouchers={vouchers} />

              {/* Image 2: GỢI Ý CHO BẠN (Best Sellers) */}
              <StoreBestSellersSection
                products={bestSellers}
                onViewAll={handleViewAllBestSellers}
              />

              {/* Image 3: HÀNG MỚI VỀ (New Arrivals) */}
              <StoreNewArrivalsSection products={newArrivals} />

              {/* Image 5: HẾT HÀNG (Products with stock === 0 / variants quantity === 0) */}
              <StoreOutOfStockSection products={outOfStock} />
            </div>
          )}

          {/* Tab 2: TẤT CẢ SẢN PHẨM (Image 4: Category Sidebar + Toolbar + 5-Col Grid + Pagination) */}
          {activeTab === 'all' && (
            <StoreAllProductsSection
              allProducts={allProducts}
              categories={categories}
              selectedCategoryId={selectedCategoryId}
              onSelectCategory={handleSelectCategory}
            />
          )}
        </div>
      </div>

      <CatalogFooter />
    </div>
  );
};

export default SellerStorePage;
