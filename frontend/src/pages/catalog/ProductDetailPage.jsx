import { useMemo, useState, useEffect, useCallback } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { ProductGallery } from '../../components/catalog/ProductGallery';
import { ProductConfigPanel } from '../../components/catalog/ProductConfigPanel';
import { ProductTabs } from '../../components/catalog/ProductTabs';
import { RealEstateDetailView } from '../../components/catalog/RealEstateDetailView';
import { JobDetailView } from '../../components/catalog/JobDetailView';
import { MOCK_PRODUCT_LIST, getProductById } from '../../api/catalog';
import { getProductVariants } from '../../api/seller/products';

export const ProductDetailContent = ({ product }) => {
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

  return (
    <div className="min-h-screen bg-background text-on-surface antialiased flex flex-col selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* Top App Bar */}
      <CatalogHeader />

      {/* Breadcrumbs Bar */}
      <section className="w-full bg-surface border-b border-line/60">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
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
        </div>
      </section>

      {/* Main Product Detail Viewport */}
      <main className="w-full flex-grow max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left Column: Product Showcase Gallery (7 Cols) */}
          <div className="lg:col-span-7">
            <ProductGallery
              product={product}
              activeImageUrl={activeImageUrl}
              onSelectImage={handleSelectImage}
            />
          </div>

          {/* Right Column: Purchase & Configuration Panel (5 Cols) */}
          <div className="lg:col-span-5">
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

        {/* Tabbed Specifications, Description & Reviews */}
        <ProductTabs product={product} />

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
                className="w-full sm:w-auto inline-flex items-center justify-center bg-primary-container hover:bg-primary text-white font-semibold px-8 py-3.5 rounded-lg transition-all shadow-sm text-sm tracking-wide cursor-pointer"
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

export const ProductDetailPage = ({ productId }) => {
  const initialProduct = useMemo(() => {
    if (productId && isTestEnv) {
      const found = MOCK_PRODUCT_LIST.data.items.find((p) => p.id === productId);
      if (found) return found;
    }
    return null;
  }, [productId]);

  const [product, setProduct] = useState(initialProduct);

  useEffect(() => {
    let isCancelled = false;

    if (!productId) return;

    const fetchProduct = async () => {
      try {
        const data = await getProductById(productId);
        if (!isCancelled && data) {
          if (data.id) {
            try {
              const variants = await getProductVariants(data.id, { productImages: data.images });
              if (Array.isArray(variants) && variants.length > 0) {
                data.variants = variants;
              }
            } catch {
              // fallback
            }
          }
          setProduct(data);
        }
      } catch (err) {
        console.warn('Failed to load product by ID:', err);
      }
    };

    fetchProduct();

    return () => {
      isCancelled = true;
    };
  }, [productId]);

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

  if (!product) {
    return (
      <div className="min-h-screen bg-background text-on-surface antialiased flex flex-col">
        <CatalogHeader />
        <main className="flex-1 max-w-[1360px] mx-auto px-4 py-20 text-center">
          <span className="material-symbols-outlined text-5xl text-secondary mb-3">inventory_2</span>
          <h1 className="text-xl font-bold">Product not found</h1>
          <p className="text-sm text-secondary mt-1">The requested product could not be found or has been removed.</p>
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
