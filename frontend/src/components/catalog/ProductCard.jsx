import { useState } from 'react';
import { addToCart } from '../../utils/cart';
import { isSellerWorkspace } from '../../utils/auth';
import { getProductVariants } from '../../api/catalog';
import { QuickSelectOptionModal } from './QuickSelectOptionModal';

export const ProductCard = ({ product }) => {
  const isSeller = isSellerWorkspace();
  const [isOptionModalOpen, setIsOptionModalOpen] = useState(false);
  const [variants, setVariants] = useState(product?.variants || []);
  const [isLoadingVariants, setIsLoadingVariants] = useState(false);
  const [isAdded, setIsAdded] = useState(false);
  const {
    name,
    display_price,
    currency = 'VND',
    thumbnail,
    is_auction_enabled,
    category,
    condition,
    rating = 4.9,
    review_count = 12,
  } = product;

  const notifyAdded = () => {
    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 1800);
    if (window.nexusToast?.success) {
      window.nexusToast.success(`Đã thêm ${name} vào giỏ hàng!`);
    } else if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('nexus_toast', {
          detail: {
            message: `Đã thêm ${name} vào giỏ hàng!`,
            type: 'success',
          },
        })
      );
    }
  };

  const handleNavigate = (e) => {
    e.preventDefault();
    window.history.pushState({}, '', `/products/${product.id}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const isRealEstate =
    category?.id === 'cat_real_estate' ||
    category?.name?.toLowerCase().includes('real estate') ||
    category?.name?.toLowerCase().includes('property') ||
    category?.name?.toLowerCase().includes('bất động sản') ||
    category?.name?.toLowerCase().includes('nhà đất') ||
    Boolean(product?.property_details);

  const isJob =
    category?.id === 'cat_jobs' ||
    category?.name?.toLowerCase().includes('job') ||
    category?.name?.toLowerCase().includes('career') ||
    category?.name?.toLowerCase().includes('recruitment') ||
    category?.name?.toLowerCase().includes('việc làm') ||
    category?.name?.toLowerCase().includes('tuyển dụng') ||
    Boolean(product?.job_details);

  const formatCategoryName = (name) => {
    if (!name) return 'Curated Lot';
    const lower = name.toLowerCase();
    if (lower.includes('tai nghe')) {
      return 'Planar Magnetic Headphones';
    }
    return name;
  };

  const categoryDisplayName = isRealEstate
    ? 'Real Estate & Properties'
    : isJob
    ? 'Jobs & Recruitment'
    : formatCategoryName(category?.name);

  const formatCardPrice = (price) => {
    if (!price) return '0 đ';
    if (isRealEstate && price >= 1000000000) {
      return `${(price / 1000000000).toLocaleString('en-US', { maximumFractionDigits: 1 })}B VND`;
    }
    if (isJob) {
      return `${(price / 1000000).toLocaleString('en-US', { maximumFractionDigits: 0 })}M VND/mo`;
    }
    return `${display_price?.toLocaleString('en-US')} ${currency === 'VND' ? 'VND' : currency}`;
  };

  const cardThumbnail =
    thumbnail ||
    product?.primary_image_url ||
    product?.primaryImageUrl ||
    (Array.isArray(product?.images) && (
      product.images.find((i) => i.isPrimary || i.is_primary)?.imageUrl ||
      product.images.find((i) => i.isPrimary || i.is_primary)?.image_url ||
      product.images.find((i) => i.isPrimary || i.is_primary)?.url ||
      product.images[0]?.imageUrl ||
      product.images[0]?.image_url ||
      product.images[0]?.url
    )) ||
    'https://placehold.co/600x600?text=Nexus+Product';

  const formatCondition = (cond) => {
    if (!cond) return null;
    const upper = cond.toUpperCase();
    if (upper === 'NEW' || upper === 'MINT') return 'Brand New';
    if (upper === 'LIKE_NEW') return 'Like New';
    if (upper === 'USED' || upper === 'PRE_OWNED') return 'Pre-Owned';
    return cond.replace('_', ' ');
  };

  return (
    <article className="bg-surface-container-lowest border border-surface-container-high rounded-xl overflow-hidden flex flex-col justify-between group hover:shadow-lg transition-all duration-200">
      <div>
        {/* Media Thumbnail */}
        <div className="relative bg-surface-container-low aspect-square overflow-hidden cursor-pointer">
          <a href={`/products/${product.id}`} onClick={handleNavigate} className="block w-full h-full">
            <img
              src={cardThumbnail}
              alt={name}
              loading="lazy"
              decoding="async"
              onError={(e) => {
                const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';
                if (e.target.src !== placeholder) {
                  e.target.src = placeholder;
                }
              }}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          </a>

          {/* Top-left Badges */}
          <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap pointer-events-none">
            {isRealEstate ? (
              <span className="px-2.5 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-emerald-700/95 text-white backdrop-blur shadow-xs flex items-center gap-1">
                <span className="material-symbols-outlined text-[13px]">verified</span>
                Real Estate
              </span>
            ) : isJob ? (
              <span className="px-2.5 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-blue-700/95 text-white backdrop-blur shadow-xs flex items-center gap-1">
                <span className="material-symbols-outlined text-[13px]">work</span>
                Hiring
              </span>
            ) : is_auction_enabled ? (
              <span className="px-2.5 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-amber-600/95 text-white backdrop-blur shadow-xs flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                Live Auction
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-surface-container-lowest/90 backdrop-blur text-on-surface border border-surface-container-high shadow-xs">
                Buy Now
              </span>
            )}

            {condition && !isRealEstate && !isJob && (
              <span className="px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-surface-container-lowest/80 backdrop-blur text-secondary uppercase border border-surface-container-high">
                {formatCondition(condition)}
              </span>
            )}
          </div>

          {/* Top-right Wishlist Action */}
          <button
            type="button"
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-surface-container-lowest/90 backdrop-blur flex items-center justify-center text-secondary hover:text-primary shadow-xs transition-colors cursor-pointer"
            title="Add to Wishlist"
          >
            <span className="material-symbols-outlined text-[1.15rem]">favorite</span>
          </button>
        </div>

        {/* Product Information */}
        <div className="p-4 space-y-1.5">
          <span className="text-[0.6875rem] font-medium text-secondary uppercase tracking-wider block">
            {categoryDisplayName}
          </span>
          <a href={`/products/${product.id}`} onClick={handleNavigate} className="block">
            <h3
              className="text-[0.9375rem] font-semibold text-on-surface line-clamp-1 group-hover:text-primary transition-colors cursor-pointer"
              title={name}
            >
              {name}
            </h3>
          </a>

          {rating ? (
            <div className="flex items-center gap-1.5 text-xs pt-0.5">
              <span className="material-symbols-outlined fill text-primary text-[1rem]">star</span>
              <span className="font-bold text-on-surface tabular-nums">{rating}</span>
              <span className="text-secondary tabular-nums">
                ({review_count || 0} {isJob ? 'applicants' : 'reviews'})
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs pt-0.5 text-secondary">
              <span className="text-[0.75rem]">Verified Authentic</span>
            </div>
          )}
        </div>
      </div>

      {/* Pricing & Cart Action */}
      <div className="p-4 pt-0 space-y-3">
        <div className="flex items-baseline justify-between gap-2 border-t border-surface-container-high pt-3">
          <span className="text-[0.6875rem] text-secondary font-medium tracking-wider uppercase shrink-0">
            {isRealEstate
              ? 'PRICE'
              : isJob
              ? 'SALARY'
              : is_auction_enabled
              ? 'CURRENT BID'
              : 'BUY NOW PRICE'}
          </span>
          <span className="text-[1.125rem] font-bold text-on-surface tabular-nums whitespace-nowrap">
            {formatCardPrice(display_price)}
          </span>
        </div>

        <button
          type="button"
          disabled={isLoadingVariants}
          onClick={async (e) => {
            e.preventDefault();
            if (isSeller || isRealEstate || isJob) {
              if (window.nexusNavigate) {
                window.nexusNavigate(`/products/${product.id}`);
              } else {
                window.history.pushState({}, '', `/products/${product.id}`);
                window.dispatchEvent(new PopStateEvent('popstate'));
              }
              return;
            }
            if (is_auction_enabled) {
              if (window.nexusNavigate) {
                window.nexusNavigate(`/auctions/${product.id}`);
              } else {
                window.history.pushState({}, '', `/auctions/${product.id}`);
                window.dispatchEvent(new PopStateEvent('popstate'));
              }
              return;
            }

            // Check if product has multiple options or variants
            let currentVariants = variants;
            if (!currentVariants || currentVariants.length === 0) {
              try {
                setIsLoadingVariants(true);
                const fetched = await getProductVariants(product.id, {
                  productImages: product.images,
                });
                if (Array.isArray(fetched) && fetched.length > 0) {
                  currentVariants = fetched;
                  setVariants(fetched);
                }
              } catch (err) {
                console.warn('Failed to load variants for quick options modal:', err);
              } finally {
                setIsLoadingVariants(false);
              }
            }

            const legacyOptions = product?.variant_types?.primary?.options;
            if (Array.isArray(currentVariants) && currentVariants.length > 1) {
              setIsOptionModalOpen(true);
              return;
            }

            if (Array.isArray(legacyOptions) && legacyOptions.length > 1) {
              const mapped = legacyOptions.map((opt, idx) => ({
                id: opt.id || `opt-${idx}`,
                variantName: opt.name || opt.label || `Tùy chọn ${idx + 1}`,
                price: Number(opt.price || product.display_price || 0),
                sku: opt.sku || product.sku,
              }));
              setVariants(mapped);
              setIsOptionModalOpen(true);
              return;
            }

            // Direct buy product (0 or 1 option) -> Add to cart (updates header count, stays on page)
            const singleVariant = currentVariants?.[0] || null;
            addToCart(
              product,
              1,
              singleVariant
                ? {
                    variantId: singleVariant.id,
                    variantName: singleVariant.variantName,
                    variantDescription: singleVariant.variantName || singleVariant.sku,
                    sku: singleVariant.sku,
                    price: singleVariant.price ?? product.display_price,
                    thumbnail: singleVariant.thumbnail || cardThumbnail,
                  }
                : {}
            );
            notifyAdded();
          }}
          className={`w-full py-2.5 px-4 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer ${
            isAdded
              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
              : isSeller
              ? 'bg-neutral-100 hover:bg-neutral-200 text-neutral-800 border border-neutral-300'
              : isRealEstate
              ? 'bg-[#E46E2E] hover:bg-[#c95b20] text-white'
              : isJob
              ? 'bg-[#1976D2] hover:bg-[#1565C0] text-white'
              : 'bg-primary-container hover:bg-primary text-on-primary'
          }`}
        >
          {isLoadingVariants ? (
            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin shrink-0" />
          ) : (
            <span className="material-symbols-outlined text-[1.15rem]">
              {isAdded
                ? 'check_circle'
                : isSeller
                ? 'visibility'
                : isRealEstate
                ? 'apartment'
                : isJob
                ? 'work'
                : is_auction_enabled
                ? 'gavel'
                : 'shopping_bag'}
            </span>
          )}
          {isLoadingVariants
            ? 'Đang kiểm tra...'
            : isAdded
            ? 'Đã thêm vào giỏ!'
            : isSeller
            ? 'View Details'
            : isRealEstate
            ? 'View Property'
            : isJob
            ? 'Apply Now'
            : is_auction_enabled
            ? 'Place Bid'
            : 'Add to Cart'}
        </button>
      </div>

      {/* Quick Select Option Modal when product has 2 or more options */}
      {isOptionModalOpen && (
        <QuickSelectOptionModal
          isOpen={isOptionModalOpen}
          onClose={() => setIsOptionModalOpen(false)}
          product={product}
          variants={variants}
          cardThumbnail={cardThumbnail}
          onConfirm={(selectedVariant, quantity) => {
            addToCart(product, quantity, {
              variantId: selectedVariant?.id,
              variantName: selectedVariant?.variantName,
              variantDescription: selectedVariant?.variantName || selectedVariant?.sku,
              sku: selectedVariant?.sku,
              price: selectedVariant?.price ?? product.display_price,
              thumbnail: selectedVariant?.thumbnail || cardThumbnail,
            });
            setIsOptionModalOpen(false);
            notifyAdded();
          }}
        />
      )}
    </article>
  );
};