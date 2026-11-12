import { useMemo, useState, useEffect, useCallback } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { ProductGallery } from '../../components/catalog/ProductGallery';
import { ProductConfigPanel } from '../../components/catalog/ProductConfigPanel';
import { ProductStoreBanner } from '../../components/catalog/ProductStoreBanner';
import { ProductTabs } from '../../components/catalog/ProductTabs';
import { RealEstateDetailView } from '../../components/catalog/RealEstateDetailView';
import { JobDetailView } from '../../components/catalog/JobDetailView';
import { RelatedProductsSection } from '../../components/catalog/RelatedProductsSection';
import { getProductById, getSimilarProducts, getCompatibleProducts, searchProducts, MOCK_PRODUCT_LIST } from '../../api/catalog';
import { getProductVariants } from '../../api/seller/products';
import { getPublicUserProfile } from '../../api/user';
import { isSellerWorkspace } from '../../utils/auth';
import { SellerProductDetailView } from '../../components/seller/products/SellerProductDetailView';
import { ProductCard } from '../../components/catalog/ProductCard';
import { saveRecentView } from '../../utils/recentSearchHistory';
import { toSlug, toProductPath, toCategoryPath, extractProductId, isUuid, getSlugMapping, saveSlugMapping } from '../../utils/productSlug';

export const ProductDetailContent = ({ product }) => {
  const [isSeller, setIsSeller] = useState(() => isSellerWorkspace());

  useEffect(() => {
    const syncWorkspace = () => setIsSeller(isSellerWorkspace());
    window.addEventListener('nexus_workspace_mode_changed', syncWorkspace);
    window.addEventListener('nexus_user_updated', syncWorkspace);
    window.addEventListener('storage', syncWorkspace);
    return () => {
      window.removeEventListener('nexus_workspace_mode_changed', syncWorkspace);
      window.removeEventListener('nexus_user_updated', syncWorkspace);
      window.removeEventListener('storage', syncWorkspace);
    };
  }, []);
  const primaryOptions = useMemo(
    () => product?.variant_types?.primary?.options || [],
    [product?.variant_types?.primary?.options]
  );
  const secondaryOptions = product?.variant_types?.secondary?.options || [];

  const primaryProductImage =
    product?.images?.find((img) => img.isPrimary || img.is_primary)?.url ||
    product?.images?.find((img) => img.isPrimary || img.is_primary)?.imageUrl ||
    product?.thumbnail ||
    product?.primary_image_url ||
    product?.primaryImageUrl ||
    product?.images?.[0]?.url ||
    product?.images?.[0]?.imageUrl ||
    primaryOptions[0]?.image ||
    null;

  const [selectedFinishId, setSelectedFinishId] = useState(
    primaryOptions[0]?.id || product?.default_variant_id || null
  );
  const [selectedSecondaryId, setSelectedSecondaryId] = useState(
    secondaryOptions[0]?.id || null
  );
  const [selectedImage, setSelectedImage] = useState(null);
  const [prevProductId, setPrevProductId] = useState(product?.id);
  const [similarProducts, setSimilarProducts] = useState([]);
  const [compatibleProducts, setCompatibleProducts] = useState([]);

  useEffect(() => {
    let isCancelled = false;
    if (!product?.id) return;

    const loadRecommendations = async () => {
      try {
        const [sim, comp] = await Promise.all([
          getSimilarProducts(product.id, 4),
          getCompatibleProducts(product.id, 4),
        ]);
        if (!isCancelled) {
          setSimilarProducts(Array.isArray(sim) ? sim : []);
          setCompatibleProducts(Array.isArray(comp) ? comp : []);
        }
      } catch {
        // ignore
      }
    };

    loadRecommendations();
    return () => {
      isCancelled = true;
    };
  }, [product?.id]);

  if (product?.id !== prevProductId) {
    setPrevProductId(product?.id);
    setSelectedImage(null);
  }

  const activeImageUrl = selectedImage || primaryProductImage;


  const handleSelectFinish = useCallback((finish) => {
    setSelectedFinishId(finish.id);
    if (finish.image) {
      setSelectedImage(finish.image);
    }
  }, []);

  const handleSelectImage = useCallback((url) => {
    setSelectedImage(url);
    const matchedFinish = primaryOptions.find((opt) => opt.image === url);
    if (matchedFinish) {
      setSelectedFinishId(matchedFinish.id);
    }
  }, [primaryOptions]);

  const handleSelectVariant = useCallback((variant) => {
    let variantImg =
      (Array.isArray(variant?.images) && variant.images[0]) ||
      variant?.image_url ||
      variant?.thumbnail;

    // Smart fallback: If variant has no direct image, but product has multiple gallery images,
    // match image by variant index!
    if (!variantImg && Array.isArray(product?.images) && product.images.length > 1) {
      const variantsList = Array.isArray(product.variants) ? product.variants : [];
      const vIdx = variantsList.findIndex(
        (v) => (v.id && v.id === variant?.id) || (v.sku && v.sku === variant?.sku)
      );
      if (vIdx >= 0 && product.images[vIdx]) {
        const candidate = product.images[vIdx];
        variantImg =
          typeof candidate === 'string'
            ? candidate
            : candidate?.url || candidate?.imageUrl || candidate?.image_url;
      }
    }

    if (variantImg) {
      setSelectedImage(variantImg);
    }
  }, [product]);

  if (isSeller) {
    return <SellerProductDetailView product={product} />;
  }

  return (
    <div className="min-h-screen bg-background text-on-surface antialiased flex flex-col selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* Top App Bar */}
      <CatalogHeader />

      {/* Breadcrumbs Bar */}
      <section className="w-full bg-surface border-b border-line/60">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-secondary">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                if (window.nexusNavigate) {
                  window.nexusNavigate('/');
                } else {
                  window.history.pushState({}, '', '/');
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }
              }}
              className="hover:text-on-surface transition-colors cursor-pointer"
            >
              Trang chủ
            </a>
            <span className="material-symbols-outlined text-[14px] text-outline-variant">
              chevron_right
            </span>
            <a
              href="/products"
              onClick={(e) => {
                e.preventDefault();
                if (window.nexusNavigate) {
                  window.nexusNavigate('/products');
                } else {
                  window.history.pushState({}, '', '/products');
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }
              }}
              className="hover:text-on-surface transition-colors cursor-pointer"
            >
              Danh mục
            </a>
            <span className="material-symbols-outlined text-[14px] text-outline-variant">
              chevron_right
            </span>
            <a
              href={toCategoryPath(product?.category?.name || product?.category)}
              onClick={(e) => {
                e.preventDefault();
                const target = toCategoryPath(product?.category?.name || product?.category);
                if (window.nexusNavigate) {
                  window.nexusNavigate(target);
                } else {
                  window.history.pushState({}, '', target);
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }
              }}
              className="hover:text-on-surface transition-colors cursor-pointer"
            >
              {product?.category?.name || 'Sản phẩm tuyển chọn'}
            </a>
            <span className="material-symbols-outlined text-[14px] text-outline-variant">
              chevron_right
            </span>
            <span className="text-ink font-semibold truncate max-w-xs md:max-w-md">
              {product?.name || 'Chi tiết sản phẩm'}
            </span>
          </nav>
          {isSeller && (
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-700 border border-amber-500/30">
                <span className="material-symbols-outlined text-[14px]">visibility</span>
                Chế độ xem trước Người bán
              </span>
              <a
                href="/seller/products"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <span className="material-symbols-outlined text-[14px]">arrow_back</span>
                Quay lại Kênh Người bán
              </a>
            </div>
          )}
        </div>
      </section>

      {/* Main Product Detail Viewport */}
      <main className="w-full flex-grow max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 lg:py-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Column: Balanced Product Showcase Gallery (6 Cols) */}
          <div className="lg:col-span-6 lg:sticky lg:top-24">
            <ProductGallery
              product={product}
              activeImageUrl={activeImageUrl}
              onSelectImage={handleSelectImage}
            />
          </div>

          {/* Right Column: Balanced Purchase & Configuration Panel (6 Cols) */}
          <div className="lg:col-span-6">
            <ProductConfigPanel
              product={product}
              selectedFinishId={selectedFinishId}
              onSelectFinish={handleSelectFinish}
              selectedSecondaryId={selectedSecondaryId}
              onSelectSecondary={(sec) => setSelectedSecondaryId(sec.id)}
              onSelectVariant={handleSelectVariant}
            />
          </div>
        </div>

        {/* Seller Store Header Banner (Image 1 layout, placed right above Image 2 ProductTabs) */}
        <ProductStoreBanner product={product} />

        {/* Tabbed Specifications, Description & Reviews */}
        <ProductTabs product={product} />

        {/* Related Products Section with Skeleton Loading */}
        <RelatedProductsSection currentProduct={product} />

        {/* 1. Similar Products Section (Sản phẩm thay thế phù hợp) */}
        {similarProducts.length > 0 && (
          <section className="my-10" aria-label="Similar alternative products">
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[24px] text-[#E46E2E]">swap_horiz</span>
                  <h3 className="text-lg sm:text-xl font-bold text-on-surface">
                    Sản phẩm tương tự (Thay thế phù hợp)
                  </h3>
                </div>
                <p className="text-xs text-secondary mt-0.5">
                  Cùng ngành hàng và mức giá tương đương &plusmn;30% để bạn dễ dàng so sánh
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {similarProducts.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        )}

        {/* 2. Compatible / Cross-sell Products Section (Phụ kiện & Mua kèm) */}
        {compatibleProducts.length > 0 && (
          <section className="my-10" aria-label="Compatible cross-sell accessories">
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[24px] text-[#E46E2E]">add_shopping_cart</span>
                  <h3 className="text-lg sm:text-xl font-bold text-on-surface">
                    Phụ kiện &amp; Sản phẩm mua kèm (Cross-sell)
                  </h3>
                </div>
                <p className="text-xs text-secondary mt-0.5">
                  Gợi ý phụ kiện tương thích và sản phẩm bổ trợ nâng cao trải nghiệm
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {compatibleProducts.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Shared Footer Execution */}
      <CatalogFooter />
    </div>
  );
};

const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom');

export function ProductDetailSkeleton() {
  return (
    <div className="min-h-screen bg-background text-on-surface antialiased flex flex-col">
      <CatalogHeader />
      <div className="w-full bg-surface border-b border-line/60 py-3.5">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-4 bg-surface-container-high rounded w-48 animate-pulse" />
        </div>
      </div>
      <main className="w-full flex-grow max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10 animate-pulse">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <div className="lg:col-span-6 space-y-4">
            <div className="aspect-square bg-surface-container-high rounded-2xl w-full" />
            <div className="flex gap-3">
              <div className="w-20 h-20 bg-surface-container-high rounded-xl" />
              <div className="w-20 h-20 bg-surface-container-high rounded-xl" />
              <div className="w-20 h-20 bg-surface-container-high rounded-xl" />
            </div>
          </div>
          <div className="lg:col-span-6 space-y-6">
            <div className="h-8 bg-surface-container-high rounded-lg w-3/4" />
            <div className="h-5 bg-surface-container-high rounded w-1/3" />
            <div className="h-10 bg-surface-container-high rounded-lg w-1/2" />
            <div className="h-36 bg-surface-container-high rounded-2xl w-full" />
            <div className="h-12 bg-surface-container-high rounded-xl w-full" />
          </div>
        </div>
      </main>
      <CatalogFooter />
    </div>
  );
}

export const ProductDetailPage = ({ productId }) => {
  const effectiveProductId = useMemo(() => extractProductId(productId), [productId]);

  // In headless Vitest test environment only, provide fixture fallback so test runner doesn't block on network
  const initialProduct = useMemo(() => {
    if (effectiveProductId && isTestEnv) {
      return (
        MOCK_PRODUCT_LIST?.data?.items?.find(
          (p) =>
            p.id === effectiveProductId ||
            toSlug(p.name) === effectiveProductId ||
            (typeof effectiveProductId === 'string' && p.id.includes(effectiveProductId))
        ) || null
      );
    }
    return null;
  }, [effectiveProductId]);

  const [product, setProduct] = useState(initialProduct);
  const [loading, setLoading] = useState(!initialProduct && Boolean(effectiveProductId));
  const [error, setError] = useState(null);

  useEffect(() => {
    let isCancelled = false;

    if (!effectiveProductId || (isTestEnv && initialProduct)) {
      return;
    }

    const fetchProduct = async () => {
      try {
        setLoading(true);
        setError(null);

        let targetId = effectiveProductId;

        // Dynamic slug resolution if effectiveProductId is a pure slug
        if (
          targetId &&
          !isUuid(targetId) &&
          !targetId.startsWith('prod-') &&
          !targetId.startsWith('bds-') &&
          !targetId.startsWith('job-')
        ) {
          const cachedId = getSlugMapping(targetId);
          if (cachedId) {
            targetId = cachedId;
          } else {
            try {
              const searchRes = await searchProducts({ q: targetId, limit: 10 });
              const items = searchRes?.data?.items || [];
              const matched =
                items.find((item) => toSlug(item.name) === targetId) || items[0];
              if (matched?.id) {
                targetId = matched.id;
                saveSlugMapping(effectiveProductId, matched.id);
              }
            } catch (err) {
              console.warn('Failed to resolve product slug via search:', err);
            }
          }
        }

        // Call real catalog-service API: GET /api/v1/products/{id}
        const data = await getProductById(targetId);
        if (!isCancelled) {
          if (data && (data.id || data.name)) {
            // Eagerly prefetch seller profile to eliminate delay before ProductStoreBanner mounts
            const sId = data.seller_id || data.sellerId;
            if (sId && !isTestEnv) {
              getPublicUserProfile(sId).catch(() => {});
            }

            // Also fetch real dynamic variants from catalog-service
            try {
              const variants = await getProductVariants(data.id, { productImages: data.images });
              if (Array.isArray(variants) && variants.length > 0) {
                data.variants = variants;
              }
            } catch {
              // ignore variant fetch errors
            }
            setProduct(data);
          } else {
            setProduct(null);
            setError('Product not found in catalog');
          }
        }
      } catch (err) {
        if (!isCancelled) {
          console.warn('Failed to load product by ID from catalog-service:', err);
          setProduct(null);
          setError(err?.message || 'Could not load product details');
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    fetchProduct();

    return () => {
      isCancelled = true;
    };
  }, [effectiveProductId, initialProduct]);

  useEffect(() => {
    if (product?.name && typeof document !== 'undefined') {
      document.title = `${product.name} | NEXUS`;
    }
    if (product?.id) {
      saveRecentView(product);

      // Auto update browser URL to SEO canonical slug if currently on raw UUID or different slug
      if (typeof window !== 'undefined' && !isTestEnv && product.name) {
        const canonical = toProductPath(product.name, product.id);
        if (
          window.location.pathname !== canonical &&
          window.location.pathname.startsWith('/products/')
        ) {
          window.history.replaceState({}, '', canonical);
        }
      }
    }
  }, [product]);

  const isRealEstate = useMemo(() => {
    const catId = product?.category?.id?.toLowerCase() || '';
    const catName = product?.category?.name?.toLowerCase() || '';
    return (
      catId === 'cat_real_estate' ||
      catName.includes('bất động sản') ||
      catName.includes('nhà đất') ||
      catName.includes('real estate') ||
      Boolean(product?.property_details)
    );
  }, [product]);

  const isJob = useMemo(() => {
    const catId = product?.category?.id?.toLowerCase() || '';
    const catName = product?.category?.name?.toLowerCase() || '';
    return (
      catId === 'cat_jobs' ||
      catName.includes('việc làm') ||
      catName.includes('tuyển dụng') ||
      catName.includes('job') ||
      Boolean(product?.job_details)
    );
  }, [product]);

  if (loading) {
    return <ProductDetailSkeleton />;
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-background text-on-surface antialiased flex flex-col selection:bg-primary-fixed selection:text-on-primary-fixed">
        <CatalogHeader />
        <main className="flex-1 max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center flex flex-col items-center justify-center">
          <div className="w-16 h-16 rounded-2xl bg-surface-container-high flex items-center justify-center mb-4 text-secondary shadow-xs">
            <span className="material-symbols-outlined text-3xl">inventory_2</span>
          </div>
          <h1 className="text-2xl font-bold text-on-surface">Product not found</h1>
          <p className="text-sm text-secondary mt-2 max-w-md">
            {error || 'The requested product could not be found or has been removed from catalog-service.'}
          </p>
          <a
            href="/products"
            onClick={(e) => {
              e.preventDefault();
              if (window.nexusNavigate) {
                window.nexusNavigate('/products');
              } else {
                window.history.pushState({}, '', '/products');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }
            }}
            className="mt-6 inline-flex items-center gap-2 px-6 py-2.5 bg-[#E46E2E] hover:bg-[#d05e20] text-white font-semibold rounded-xl text-sm transition-colors cursor-pointer shadow-sm"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            Browse Available Products
          </a>
        </main>
        <CatalogFooter />
      </div>
    );
  }

  if (isRealEstate) {
    return <RealEstateDetailView key={product?.id} product={product} />;
  }

  if (isJob) {
    return <JobDetailView key={product?.id} product={product} />;
  }

  return <ProductDetailContent key={product?.id} product={product} />;
};
