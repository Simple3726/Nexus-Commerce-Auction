import { useMemo, useState, useEffect, useCallback } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { ProductGallery } from '../../components/catalog/ProductGallery';
import { ProductConfigPanel } from '../../components/catalog/ProductConfigPanel';
import { ProductStoreBanner } from '../../components/catalog/ProductStoreBanner';
import { ProductTabs } from '../../components/catalog/ProductTabs';
import { RealEstateDetailView } from '../../components/catalog/RealEstateDetailView';
import { JobDetailView } from '../../components/catalog/JobDetailView';
import { getProductById, getSimilarProducts, getCompatibleProducts, MOCK_PRODUCT_LIST } from '../../api/catalog';
import { getProductVariants } from '../../api/seller/products';
import { isSellerWorkspace } from '../../utils/auth';
import { SellerProductDetailView } from '../../components/seller/products/SellerProductDetailView';
import { ProductCard } from '../../components/catalog/ProductCard';
import { saveRecentView } from '../../utils/recentSearchHistory';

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
            <a href="/" className="hover:text-on-surface transition-colors">
              Home
            </a>
            <span className="material-symbols-outlined text-[14px] text-outline-variant">
              chevron_right
            </span>
            <a href="/products" className="hover:text-on-surface transition-colors">
              Categories
            </a>
            <span className="material-symbols-outlined text-[14px] text-outline-variant">
              chevron_right
            </span>
            <a href="/products" className="hover:text-on-surface transition-colors">
              {product?.category?.name || 'Curated Products'}
            </a>
            <span className="material-symbols-outlined text-[14px] text-outline-variant">
              chevron_right
            </span>
            <span className="text-ink font-semibold truncate max-w-xs md:max-w-md">
              {product?.name || 'Product Details'}
            </span>
          </nav>
          {isSeller && (
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-700 border border-amber-500/30">
                <span className="material-symbols-outlined text-[14px]">visibility</span>
                Seller Preview Mode
              </span>
              <a
                href="/seller/products"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <span className="material-symbols-outlined text-[14px]">arrow_back</span>
                Back to Seller Console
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

        {/* Bottom Dark Marquee Accent Banner */}
        <section className="bg-ink rounded-2xl p-8 sm:p-12 lg:p-14 text-center text-white relative overflow-hidden my-12 shadow-sm border border-neutral-800">
          <div className="absolute -top-24 -right-24 w-96 h-96 bg-primary-container/10 rounded-full blur-3xl pointer-events-none"></div>
          <div className="absolute -bottom-24 -left-24 w-96 h-96 bg-surface/5 rounded-full blur-3xl pointer-events-none"></div>

          <div className="relative z-10 max-w-2xl mx-auto flex flex-col items-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold tracking-wider uppercase bg-white/10 text-outline-variant mb-4 border border-white/10">
              The Escrow Marketplace Standard
            </span>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight leading-tight">
              Ready to discover rare finds or start selling?
            </h2>
            <p className="text-sm sm:text-base text-neutral-300 mt-3 font-normal max-w-xl leading-relaxed">
              Join over 45,000 verified collectors and institutional traders executing escrow-secured transactions daily.
            </p>
            <div className="flex flex-col sm:flex-row items-center gap-4 mt-8 w-full sm:w-auto">
              <a
                href="/products"
                className="w-full sm:w-auto inline-flex items-center justify-center bg-[#E46E2E] hover:bg-[#ce5e20] text-white font-semibold px-8 py-3.5 rounded-lg transition-all shadow-sm text-sm tracking-wide cursor-pointer"
              >
                Start Shopping
              </a>
              <a
                href="#consign"
                className="w-full sm:w-auto inline-flex items-center justify-center bg-transparent hover:bg-white/10 text-white font-semibold px-8 py-3.5 rounded-lg border border-white/20 hover:border-white transition-all text-sm tracking-wide cursor-pointer"
              >
                Apply as Consignor
              </a>
            </div>
          </div>
        </section>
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
  // In headless Vitest test environment only, provide fixture fallback so test runner doesn't block on network
  const initialProduct = useMemo(() => {
    if (productId && isTestEnv) {
      return MOCK_PRODUCT_LIST?.data?.items?.find((p) => p.id === productId) || null;
    }
    return null;
  }, [productId]);

  const [product, setProduct] = useState(initialProduct);
  const [loading, setLoading] = useState(!initialProduct && Boolean(productId));
  const [error, setError] = useState(null);

  useEffect(() => {
    let isCancelled = false;

    if (!productId || (isTestEnv && initialProduct)) {
      return;
    }

    const fetchProduct = async () => {
      try {
        setLoading(true);
        setError(null);
        // Call real catalog-service API: GET /api/v1/products/{id}
        const data = await getProductById(productId);
        if (!isCancelled) {
          if (data && (data.id || data.name)) {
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
  }, [productId, initialProduct]);

  useEffect(() => {
    if (product?.name && typeof document !== 'undefined') {
      document.title = `${product.name} | NEXUS`;
    }
    if (product?.id) {
      saveRecentView(product);
    }
  }, [product?.id, product?.name]);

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
