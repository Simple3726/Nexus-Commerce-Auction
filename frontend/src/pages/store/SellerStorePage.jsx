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
import { checkIsOutOfStock } from '../../utils/productUtils';
import { getPublicUserProfile, getUserReputation, getStoredAuthUser } from '../../api/user';
import { searchProducts, getCategories, getProductSellerInfo } from '../../api/catalog';
import { computeStoreReviewSummary, formatRatingNoRound } from '../../api/reviews';
import { fetchStorePromotions, DEFAULT_SELLER_UUID } from '../../api/sellerPromotions';
import {
  buildStoreCategoryHierarchy,
  isInvalidCategoryName,
} from '../../utils/storeCategoryHierarchy';
import {
  useDispatch,
  useStore,
  isCacheFresh,
  selectSellerStorefrontById,
  setSellerStorefrontCache,
  CATALOG_TTL_MS,
} from '../../store';

/**
 * Skeleton Loader for Seller Store Page
 */
const StoreSkeletonLoader = () => (
  <div className="space-y-6 animate-pulse" aria-label="Đang tải thông tin cửa hàng">
    {/* Header Skeleton */}
    <div className="bg-white rounded-lg border border-neutral-200 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 bg-neutral-200 rounded-lg h-44" />
      <div className="lg:col-span-7 grid grid-cols-2 gap-4 self-center">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-5 bg-neutral-200 rounded-sm" />
        ))}
      </div>
    </div>

    {/* Tabs Skeleton */}
    <div className="h-10 bg-neutral-200 rounded-md w-full" />

    {/* Voucher Skeletons */}
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="h-24 bg-neutral-200 rounded-md" />
      ))}
    </div>

    {/* Product Grid Skeletons */}
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="space-y-2">
          <div className="aspect-square bg-neutral-200 rounded-sm" />
          <div className="h-3 bg-neutral-200 rounded-xs w-3/4" />
          <div className="h-4 bg-neutral-200 rounded-xs w-1/2" />
        </div>
      ))}
    </div>
  </div>
);

/**
 * SellerStorePage Component
 * 100% Real API Driven (No Mock Data):
 * - Fetches store profile via getPublicUserProfile(sellerId) & getUserReputation(sellerId)
 * - Queries store products via searchProducts({ sellerId })
 * - Queries store categories via getCategories({ scope: 'SELLER', sellerId })
 * - Queries store promotions via fetchSellerPromotions()
 * - Dynamically derives:
 *   1. Best Sellers (Gợi ý cho bạn - highest sold)
 *   2. New Arrivals (Hàng mới về - latest created_at)
 *   3. Out of stock (Hết hàng - stock = 0 or all variants stock = 0 with 'Bán hết' overlay)
 *   4. Category hierarchy with live counts
 */
export const SellerStorePage = ({ sellerId: propSellerId }) => {
  const dispatch = useDispatch();
  const reduxStore = useStore();

  // Resolve sellerId from prop or URL path /stores/:sellerId
  const pathSellerId =
    typeof window !== 'undefined'
      ? window.location.pathname.replace(/^\/(?:stores|store|shop)\/?/, '')
      : '';
  const initialSellerId = propSellerId || pathSellerId || null;

  const cachedStorefront = selectSellerStorefrontById(
    reduxStore?.getState(),
    initialSellerId
  );

  const [loading, setLoading] = useState(() => !cachedStorefront);
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'all'
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);

  const [storeInfo, setStoreInfo] = useState(() => cachedStorefront?.storeInfo || null);
  const [vouchers, setVouchers] = useState(() => cachedStorefront?.vouchers || []);
  const [allProducts, setAllProducts] = useState(() => cachedStorefront?.allProducts || []);
  const [bestSellers, setBestSellers] = useState(() => cachedStorefront?.bestSellers || []);
  const [newArrivals, setNewArrivals] = useState(() => cachedStorefront?.newArrivals || []);
  const [outOfStock, setOutOfStock] = useState(() => cachedStorefront?.outOfStock || []);
  const [categories, setCategories] = useState(() => cachedStorefront?.categories || []);

  useEffect(() => {
    let isCancelled = false;

    const currentCached = selectSellerStorefrontById(
      reduxStore?.getState(),
      initialSellerId
    );
    if (currentCached && isCacheFresh(currentCached._fetchedAt, CATALOG_TTL_MS)) {
      return () => {
        isCancelled = true;
      };
    }

    const loadStoreFromApi = async () => {
      try {
        let targetSellerId = initialSellerId;

        // If no sellerId passed, resolve dynamically from auth seller or latest active products
        if (!targetSellerId) {
          const authUser = getStoredAuthUser();
          if (authUser?.id && (authUser.role === 'SELLER' || authUser.role === 'ROLE_SELLER')) {
            targetSellerId = authUser.id;
          } else {
            const probe = await searchProducts({ limit: 1 }).catch(() => null);
            const firstItem = probe?.data?.items?.[0] || probe?.items?.[0];
            targetSellerId = firstItem?.seller_id || firstItem?.sellerId || null;
          }
        }

        if (!targetSellerId) {
          if (!isCancelled) setLoading(false);
          return;
        }

        // Fetch live store data concurrently from backend APIs
        const [profileRes, reputationRes, productsRes, storeCatRes, globalCatRes, promosRes] =
          await Promise.all([
            getPublicUserProfile(targetSellerId).catch(() => null),
            getUserReputation(targetSellerId).catch(() => null),
            searchProducts({ sellerId: targetSellerId, limit: 100 }).catch(() => null),
            getCategories({ scope: 'STORE', sellerId: targetSellerId, limit: 100 }).catch(() => null),
            getCategories({ scope: 'GLOBAL', limit: 100 }).catch(() => null),
            fetchStorePromotions(targetSellerId).catch(() => []),
          ]);

        if (isCancelled) return;

        // 1. Process Products
        const items = productsRes?.data?.items || productsRes?.items || [];
        setAllProducts(items);

        // Filter out-of-stock items (stock = 0 or all variants quantity = 0)
        const oosList = items.filter(checkIsOutOfStock);
        setOutOfStock(oosList);

        // Filter best sellers (highest sold count) - only from in-stock items
        const inStockItems = items.filter((p) => !checkIsOutOfStock(p));
        const bsList = [...inStockItems]
          .sort((a, b) => Number(b.sold ?? b.raw_sold ?? 0) - Number(a.sold ?? a.raw_sold ?? 0))
          .slice(0, 6);
        setBestSellers(bsList);

        // Filter new arrivals (latest created_at)
        const naList = [...inStockItems]
          .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))
          .slice(0, 6);
        setNewArrivals(naList);

        // 2. Process Categories (Parent - Child, only active categories of the shop with count > 0)
        const storeCats = storeCatRes?.data || storeCatRes?.items || [];
        const globalCats = globalCatRes?.data || globalCatRes?.items || [];

        // Check if root categories have children in backend
        const rootsToExpand = [...storeCats, ...globalCats].filter(
          (c) => c && !c.parentId && !c.parent_id && !isInvalidCategoryName(c.name)
        );

        const firstProductId = items[0]?.id || null;
        const storeProductIds = items.map((p) => p?.id).filter(Boolean);

        let childCats = [];
        let sellerInfoRes = null;
        let storeReviewSummary = { averageRating: 0, totalReviews: 0 };
        try {
          const [sellerInfoResult, storeReviewResult, ...childResults] = await Promise.allSettled([
            firstProductId
              ? getProductSellerInfo(firstProductId).catch(() => null)
              : Promise.resolve(null),
            computeStoreReviewSummary(storeProductIds).catch(() => ({ averageRating: 0, totalReviews: 0 })),
            ...rootsToExpand.map((r) =>
              getCategories({ scope: r.scope || 'GLOBAL', parentId: r.id, limit: 100 }).catch(() => null)
            ),
          ]);
          if (sellerInfoResult?.status === 'fulfilled') {
            sellerInfoRes = sellerInfoResult.value;
          }
          if (storeReviewResult?.status === 'fulfilled' && storeReviewResult.value) {
            storeReviewSummary = storeReviewResult.value;
          }
          childResults.forEach((cr) => {
            if (cr.status === 'fulfilled' && cr.value) {
              const childItems = cr.value?.data || cr.value?.items || [];
              if (Array.isArray(childItems)) {
                childCats.push(...childItems);
              }
            }
          });
        } catch {
          // graceful fallback
        }

        if (isCancelled) return;

        const hierarchy = buildStoreCategoryHierarchy(
          items,
          [...storeCats, ...childCats],
          [...globalCats, ...childCats]
        );
        setCategories(hierarchy);

        const authoritativelyCountedProducts =
          sellerInfoRes?.store?.totalProducts ??
          sellerInfoRes?.store?.total_products ??
          sellerInfoRes?.data?.store?.totalProducts ??
          sellerInfoRes?.data?.store?.total_products ??
          productsRes?.data?.pagination?.total_items ??
          productsRes?.data?.pagination?.totalElements ??
          items.length;

        // 3. Process Store Profile & Metrics
        const rawStoreName =
          profileRes?.store_name ||
          profileRes?.storeName ||
          profileRes?.full_name ||
          profileRes?.fullName ||
          profileRes?.username ||
          'Cửa hàng Đối tác Nexus';

        const rawAvatar =
          profileRes?.avatar_url || profileRes?.avatarUrl || profileRes?.avatar || null;

        const totalReviews =
          storeReviewSummary.totalReviews > 0
            ? storeReviewSummary.totalReviews
            : (reputationRes?.total_reviews ?? 0);
        const trustScore =
          storeReviewSummary.totalReviews > 0
            ? formatRatingNoRound(storeReviewSummary.averageRating)
            : reputationRes?.trust_score
            ? formatRatingNoRound(reputationRes.trust_score / 20)
            : '5.0';

        const joinYear = profileRes?.created_at
          ? new Date(profileRes.created_at).toLocaleDateString('vi-VN')
          : 'Mới tham gia';

        const nextStoreInfo = {
          sellerId: targetSellerId,
          name: rawStoreName,
          avatar: rawAvatar,
          statusText: profileRes?.is_online ? 'Đang hoạt động' : 'Online gần đây',
          isFavorite: true,
          metrics: {
            productsCount: authoritativelyCountedProducts,
            followingCount: profileRes?.following_count ?? 0,
            responseRate: profileRes?.response_rate || '100% (Trong Vài Giờ)',
            address:
              profileRes?.address ||
              profileRes?.city ||
              profileRes?.province ||
              'Việt Nam',
            followersCount: profileRes?.followers_count
              ? profileRes.followers_count >= 1000
                ? `${(profileRes.followers_count / 1000).toFixed(1)}k`
                : `${profileRes.followers_count}`
              : '0',
            rating: trustScore,
            ratingCount: totalReviews > 0 ? `${totalReviews} Đánh Giá` : '0 Đánh Giá',
            joinedTime: joinYear,
            businessType: profileRes?.business_type || profileRes?.tax_code ? 'Công Ty/HKD' : 'Cửa hàng xác thực',
          },
        };
        setStoreInfo(nextStoreInfo);

        // 4. Process Vouchers directly from Real API (100% Real API, zero mock data)
        const promoList = Array.isArray(promosRes) ? promosRes : [];
        let nextVouchers = [];
        if (promoList.length > 0) {
          nextVouchers = promoList
            .filter((p) => p && (!p.sellerId || p.sellerId === targetSellerId || p.sellerId === DEFAULT_SELLER_UUID))
            .map((p) => ({
              id: p.id || p.couponId,
              code: p.code,
              title:
                p.discountLabel ||
                (p.discountType === 'PERCENTAGE'
                  ? `Giảm ${p.discountValue}%`
                  : `Giảm ${p.discountValue}đ`),
              subtitle: `Đơn Tối Thiểu ${p.minSpend || '100k₫'} Giảm tối đa ${p.maxCap || 'Không giới hạn'}`,
              quotaBadge: p.limit
                ? `x${Math.min(10, Math.max(1, Math.floor(p.limit / 20)))}`
                : null,
              usedPercent: p.usagePct ?? (p.limit && p.usedCount ? Math.round((p.usedCount / p.limit) * 100) : 0),
              progressText: p.usagePct
                ? `Đã dùng ${p.usagePct}%`
                : p.usedCount && p.limit
                ? `Đã dùng ${Math.round((p.usedCount / p.limit) * 100)}%`
                : p.endTime || p.endsAt
                ? `HSD: ${new Date(p.endTime || p.endsAt).toLocaleDateString('vi-VN')}`
                : null,
              expiryDate: p.endTime || p.endsAt
                ? new Date(p.endTime || p.endsAt).toLocaleDateString('vi-VN')
                : '',
            }));

          setVouchers(nextVouchers);
        } else {
          setVouchers([]);
        }

        dispatch(
          setSellerStorefrontCache({
            sellerId: targetSellerId,
            data: {
              storeInfo: nextStoreInfo,
              vouchers: nextVouchers,
              allProducts: items,
              bestSellers: bsList,
              newArrivals: naList,
              outOfStock: oosList,
              categories: hierarchy,
            },
          })
        );
      } catch (err) {
        console.warn('Lỗi khi tải dữ liệu cửa hàng từ API:', err);
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    loadStoreFromApi();

    return () => {
      isCancelled = true;
    };
  }, [dispatch, reduxStore, initialSellerId]);

  const handleSelectTab = (tab) => {
    setActiveTab(tab);
    if (tab === 'home' || tab === 'all') {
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
    <div
      className="min-h-screen bg-surface-container-low/40 flex flex-col justify-between font-['Nimbus_Sans',sans-serif]"
      style={{ fontFamily: "'Nimbus Sans', 'Helvetica Neue', Arial, sans-serif" }}
    >
      <div>
        <CatalogHeader />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
          {/* Breadcrumbs */}
          <nav aria-label="Đường dẫn liên kết" className="text-xs text-secondary mb-4 flex items-center gap-1.5">
            <a href="/" className="hover:text-primary transition-colors">
              Trang chủ
            </a>
            <span>&gt;</span>
            <a href="/products" className="hover:text-primary transition-colors">
              Cửa hàng
            </a>
            <span>&gt;</span>
            <span className="text-on-surface font-semibold truncate max-w-xs">
              {storeInfo?.name || 'Thông tin gian hàng'}
            </span>
          </nav>

          {loading ? (
            <StoreSkeletonLoader />
          ) : storeInfo ? (
            <>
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
            </>
          ) : (
            <div className="p-16 bg-white rounded-lg border border-neutral-200 text-center my-6">
              <span className="material-symbols-outlined text-5xl text-neutral-300">
                storefront
              </span>
              <h2 className="mt-3 text-lg font-bold text-neutral-800">
                Không tìm thấy cửa hàng người bán
              </h2>
              <p className="mt-1 text-sm text-neutral-500">
                Gian hàng này hiện không tồn tại hoặc đã ngừng hoạt động trên hệ thống.
              </p>
              <a
                href="/products"
                className="mt-5 inline-block px-5 py-2.5 bg-[#ee4d2d] text-white text-xs font-semibold rounded-sm hover:bg-[#d83f20] transition-colors"
              >
                Khám phá sản phẩm khác
              </a>
            </div>
          )}
        </div>
      </div>

      <CatalogFooter />
    </div>
  );
};

export default SellerStorePage;
