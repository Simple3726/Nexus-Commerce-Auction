import { formatVND } from '../../utils/currency';

/**
 * StoreProductCard Component
 * Faithfully reproduces the Shopee card styling from reference Images 2, 3, 4, 5:
 * - Square image thumbnail with bottom campaign tag (11.11 VOUCHER XTRA)
 * - Out-of-stock circular overlay "Bán hết" when all variants or total stock is 0 (Image 5)
 * - Badges: "Yêu thích", "Hàng mới về"
 * - Red price with discount badge (-13%)
 * - Rating star and sold count ("200k+ đã bán", "392 đã bán")
 */
export const StoreProductCard = ({ product }) => {
  if (!product) return null;

  // Determine out-of-stock state:
  // Fulfills: "ảnh 5: cái mặt hàng có trong kho mà số lượng là 0 (ở các phần tử variants)"
  const hasVariants = Array.isArray(product.variants) && product.variants.length > 0;
  const allVariantsZero =
    hasVariants &&
    product.variants.every((v) => {
      const qty = v.stock ?? v.quantity ?? v.inventory_count ?? 0;
      return Number(qty) === 0;
    });

  const isOutOfStock =
    product.total_stock === 0 ||
    product.stock === 0 ||
    allVariantsZero;

  const handleNavigate = (e) => {
    e.preventDefault();
    const url = `/products/${product.id}`;
    if (typeof window !== 'undefined') {
      if (window.nexusNavigate) {
        window.nexusNavigate(url);
      } else {
        window.history.pushState({}, '', url);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  };

  const priceNum =
    typeof product.display_price === 'number'
      ? product.display_price
      : Number(product.display_price || product.price || 0);

  const formattedPrice = formatVND(priceNum);
  const discountPct = product.discount_pct || product.discountPct;

  const thumbnail =
    product.thumbnail ||
    product.primary_image_url ||
    product.image ||
    'https://images.unsplash.com/photo-1595044426077-d36d9236d54a?auto=format&fit=crop&w=600&q=80';

  const isFavorite =
    product.isFavorite ??
    (Array.isArray(product.badges) && product.badges.includes('Yêu thích')) ??
    true;

  const isNewArrival =
    product.isNewArrival ??
    (Array.isArray(product.badges) && product.badges.includes('Hàng mới về')) ??
    false;

  const rating = product.rating || 4.9;
  const soldCount =
    product.sold_count ||
    (product.sold ? `${product.sold} đã bán` : 'Đã bán 100+');

  return (
    <article className="bg-white border border-neutral-200 rounded-sm hover:border-[#ee4d2d] hover:shadow-md transition-all duration-200 flex flex-col justify-between group overflow-hidden relative">
      <a href={`/products/${product.id}`} onClick={handleNavigate} className="block cursor-pointer">
        {/* Media Thumbnail Container */}
        <div className="relative aspect-square w-full bg-neutral-100 overflow-hidden">
          <img
            src={thumbnail}
            alt={product.name}
            loading="lazy"
            decoding="async"
            onError={(e) => {
              const fallback =
                'https://images.unsplash.com/photo-1595044426077-d36d9236d54a?auto=format&fit=crop&w=600&q=80';
              if (e.target.src !== fallback) {
                e.target.src = fallback;
              }
            }}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />

          {/* Bottom Campaign Banner Tag (e.g. 11.11 VOUCHER XTRA) */}
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-r from-red-600 via-amber-500 to-amber-600 text-white text-[9px] font-black px-1.5 py-0.5 flex items-center justify-between">
            <span className="tracking-wider">11.11 VOUCHER XTRA</span>
            <span className="material-symbols-outlined text-[11px]">bolt</span>
          </div>

          {/* Out of Stock Circular Overlay ("Bán hết" as in Image 5) */}
          {isOutOfStock && (
            <div className="absolute inset-0 bg-black/40 flex items-center justify-center pointer-events-none z-10">
              <div className="w-20 h-20 sm:w-22 sm:h-22 rounded-full bg-black/75 border border-white/20 flex items-center justify-center text-white font-bold text-xs sm:text-sm tracking-wider uppercase shadow-lg backdrop-blur-2xs">
                Bán hết
              </div>
            </div>
          )}
        </div>

        {/* Product Details */}
        <div className="p-2 sm:p-2.5 flex flex-col justify-between flex-1">
          {/* Badges + Title */}
          <div>
            <div className="flex items-center gap-1 flex-wrap mb-1">
              {isFavorite && (
                <span className="px-1 py-0.2 bg-[#ee4d2d] text-white text-[9px] font-bold rounded-2xs leading-tight">
                  Yêu thích
                </span>
              )}
              {isNewArrival && (
                <span className="px-1 py-0.2 border border-[#ee4d2d] text-[#ee4d2d] bg-white text-[9px] font-bold rounded-2xs leading-tight">
                  Hàng mới về
                </span>
              )}
            </div>

            <h3
              className="text-xs text-neutral-800 line-clamp-2 leading-relaxed group-hover:text-[#ee4d2d] transition-colors"
              title={product.name}
            >
              {product.name}
            </h3>
          </div>

          {/* Pricing & Badges */}
          <div className="mt-2">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="text-sm font-bold text-[#ee4d2d]">
                {formattedPrice}
              </span>
              {discountPct && (
                <span className="text-[10px] text-[#ee4d2d] bg-[#feeeea] px-1 rounded-2xs font-semibold">
                  -{discountPct}%
                </span>
              )}
            </div>

            {/* Extra Badge Tag */}
            <div className="mt-1 flex items-center gap-1">
              <span className="inline-block text-[9px] font-bold text-[#ee4d2d] border border-[#ee4d2d] px-1 rounded-2xs uppercase">
                HỎA TỐC XTRA
              </span>
            </div>

            {/* Rating & Sold count */}
            <div className="mt-2 flex items-center justify-between text-[10px] text-neutral-500">
              <div className="flex items-center gap-0.5">
                <span className="text-amber-500 text-[11px]">★</span>
                <span className="font-semibold text-neutral-700">{rating}</span>
              </div>
              <span className="truncate">{soldCount}</span>
            </div>
          </div>
        </div>
      </a>
    </article>
  );
};

