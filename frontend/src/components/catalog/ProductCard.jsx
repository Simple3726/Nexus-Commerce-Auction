import { isSellerWorkspace } from '../../utils/auth';

export const ProductCard = ({ product }) => {
  const isSeller = isSellerWorkspace();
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

  const handleNavigate = (e) => {
    e.preventDefault();
    if (is_auction_enabled) {
      if (window.nexusNavigate) {
        window.nexusNavigate(`/auctions/${product.id}`);
      } else {
        window.history.pushState({}, '', `/auctions/${product.id}`);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    } else {
      if (window.nexusNavigate) {
        window.nexusNavigate(`/products/${product.id}`);
      } else {
        window.history.pushState({}, '', `/products/${product.id}`);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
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

  const formatCategoryName = (catName) => {
    if (!catName) return 'Sản phẩm tuyển chọn';
    return catName;
  };

  const categoryDisplayName = isRealEstate
    ? 'Bất động sản & Nhà đất'
    : isJob
    ? 'Việc làm & Tuyển dụng'
    : formatCategoryName(category?.name);

  const formatCardPrice = (price) => {
    if (!price) return '0 VNĐ';
    if (isRealEstate && price >= 1000000000) {
      return `${(price / 1000000000).toLocaleString('en-US', { maximumFractionDigits: 1 })} tỷ VNĐ`;
    }
    if (isJob) {
      return `${(price / 1000000).toLocaleString('en-US', { maximumFractionDigits: 0 })} triệu/tháng`;
    }
    return `${display_price?.toLocaleString('en-US')} ${currency === 'VND' ? 'VNĐ' : currency}`;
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
    if (upper === 'NEW' || upper === 'MINT') return 'Mới 100%';
    if (upper === 'LIKE_NEW') return 'Như mới';
    if (upper === 'USED' || upper === 'PRE_OWNED') return 'Đã qua sử dụng';
    return cond.replace('_', ' ');
  };

  // Determine out-of-stock state (zero stock overall or all variants zero stock)
  const hasVariants = Array.isArray(product?.variants) && product.variants.length > 0;
  const allVariantsZero =
    hasVariants &&
    product.variants.every((v) => {
      const qty = v.stock ?? v.quantity ?? v.inventory_count ?? 0;
      return Number(qty) === 0;
    });

  const isOutOfStock =
    product?.is_out_of_stock ||
    product?.total_stock === 0 ||
    product?.stock === 0 ||
    allVariantsZero;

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

          {/* Out of Stock Circular Overlay ("Bán hết" as in Image 5) */}
          {isOutOfStock && (
            <div className="absolute inset-0 bg-black/40 flex items-center justify-center pointer-events-none z-10">
              <div className="w-20 h-20 rounded-full bg-black/75 border border-white/20 flex items-center justify-center text-white font-bold text-xs sm:text-sm tracking-wider uppercase shadow-lg backdrop-blur-2xs">
                Bán hết
              </div>
            </div>
          )}

          {/* Top-left Badges */}
          <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap pointer-events-none">
            {isOutOfStock ? null : isRealEstate ? (
              <span className="px-2.5 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-emerald-700/95 text-white backdrop-blur shadow-xs flex items-center gap-1">
                <span className="material-symbols-outlined text-[13px]">verified</span>
                Bất động sản
              </span>
            ) : isJob ? (
              <span className="px-2.5 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-blue-700/95 text-white backdrop-blur shadow-xs flex items-center gap-1">
                <span className="material-symbols-outlined text-[13px]">work</span>
                Tuyển dụng
              </span>
            ) : is_auction_enabled ? (
              <span className="px-2.5 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-amber-600/95 text-white backdrop-blur shadow-xs flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                Đấu giá trực tiếp
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-surface-container-lowest/90 backdrop-blur text-on-surface border border-surface-container-high shadow-xs">
                Mua ngay
              </span>
            )}

            {condition && !isRealEstate && !isJob && !isOutOfStock && (
              <span className="px-2 py-0.5 rounded-full text-[0.6875rem] font-semibold bg-surface-container-lowest/80 backdrop-blur text-secondary uppercase border border-surface-container-high">
                {formatCondition(condition)}
              </span>
            )}
          </div>

          {/* Top-right Wishlist Action */}
          <button
            type="button"
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-surface-container-lowest/90 backdrop-blur flex items-center justify-center text-secondary hover:text-primary shadow-xs transition-colors cursor-pointer"
            title="Thêm vào yêu thích"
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
                ({product?.sold != null
                  ? `${typeof product.sold === 'number' && product.sold >= 1000 ? `${(product.sold / 1000).toFixed(0)}k+` : product.sold} đã bán`
                  : product?.sold_count
                  ? product.sold_count
                  : `${review_count || 0} ${isJob ? 'ứng viên' : 'đánh giá'}`})
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs pt-0.5 text-secondary">
              <span className="text-[0.75rem]">Xác thực chính hãng</span>
            </div>
          )}
        </div>
      </div>

      {/* Pricing & Actions */}
      <div className="p-4 pt-0 space-y-3">
        <a
          href={is_auction_enabled ? `/auctions/${product.id}` : `/products/${product.id}`}
          onClick={handleNavigate}
          className="block border-t border-surface-container-high pt-2.5 space-y-0.5 group/price cursor-pointer"
        >
          <span className="text-[0.6875rem] text-secondary font-medium tracking-wider uppercase block">
            {isRealEstate
              ? 'GIÁ BÁN'
              : isJob
              ? 'MỨC LƯƠNG'
              : is_auction_enabled
              ? 'GIÁ HIỆN TẠI'
              : 'GIÁ MUA NGAY'}
          </span>
          <div className="flex items-baseline gap-2">
            <div className="text-[1.125rem] font-bold text-on-surface group-hover/price:text-primary tabular-nums transition-colors">
              {formatCardPrice(display_price)}
            </div>
            {(product?.discount_pct || product?.discountPct) && (
              <span className="text-[11px] text-primary bg-primary/10 px-1.5 py-0.5 rounded-sm font-semibold">
                -{product.discount_pct || product.discountPct}%
              </span>
            )}
          </div>
        </a>

        {/* Action Button: Keep for auctions, real estate, jobs, or seller preview, but remove Add to Cart for standard Buy Now products */}
        {(is_auction_enabled || isRealEstate || isJob || isSeller) && (
          <button
            type="button"
            onClick={handleNavigate}
            className={`w-full py-2.5 px-4 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer ${
              isSeller
                ? 'bg-neutral-100 hover:bg-neutral-200 text-neutral-800 border border-neutral-300'
                : isRealEstate
                ? 'bg-[#E46E2E] hover:bg-[#c95b20] text-white'
                : isJob
                ? 'bg-[#1976D2] hover:bg-[#1565C0] text-white'
                : 'bg-primary-container hover:bg-primary text-on-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[1.15rem]">
              {isSeller
                ? 'visibility'
                : isRealEstate
                ? 'apartment'
                : isJob
                ? 'work'
                : 'gavel'}
            </span>
            <span>
              {isSeller
                ? 'Xem chi tiết'
                : isRealEstate
                ? 'Xem bất động sản'
                : isJob
                ? 'Ứng tuyển ngay'
                : 'Đặt giá ngay'}
            </span>
          </button>
        )}
      </div>
    </article>
  );
};