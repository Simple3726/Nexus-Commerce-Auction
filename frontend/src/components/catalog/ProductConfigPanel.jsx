import { useState } from 'react';
import { addToCart } from '../../utils/cart';

export const ProductConfigPanel = ({
  product,
  selectedFinishId,
  onSelectFinish,
  selectedSecondaryId,
  onSelectSecondary,
}) => {
  const [internalFinishId, setInternalFinishId] = useState(null);
  const [internalSecondaryId, setInternalSecondaryId] = useState(null);
  const [quantity, setQuantity] = useState(1);

  const primaryType = product?.variant_types?.primary || {
    name: 'Finish',
    options: [
      { id: 'walnut', name: 'Walnut & Obsidian', color: '#5d3a1a', label: 'Solid Natural Hardwood' },
      { id: 'titanium', name: 'Brushed Titanium', color: '#b8b8b8', label: 'Aerospace Grade 5' },
      { id: 'carbon', name: 'Carbon & Brass', color: '#2a2928', label: 'Bespoke Carbon Weave' },
    ],
  };

  const secondaryType = product?.variant_types?.secondary || {
    name: 'Cable Termination',
    guide_label: 'Termination Guide',
    guide_link: '#termination-guide',
    options: [
      { id: '3.5mm', name: '3.5mm SE', note: '+ 6.35mm Adapter' },
      { id: '4.4mm', name: '4.4mm Balanced', note: 'Pentaconn Gold' },
      { id: 'xlr', name: '4-Pin XLR', note: 'Balanced Amp' },
    ],
  };

  const activeFinishId = selectedFinishId ?? internalFinishId ?? primaryType.options[0]?.id;
  const activeSecondaryId = selectedSecondaryId ?? internalSecondaryId ?? secondaryType.options[0]?.id;

  const currentFinish = primaryType.options.find((f) => f.id === activeFinishId) || primaryType.options[0];

  const handleFinishClick = (f) => {
    if (onSelectFinish) {
      onSelectFinish(f);
    } else {
      setInternalFinishId(f.id);
    }
  };

  const handleSecondaryClick = (c) => {
    if (onSelectSecondary) {
      onSelectSecondary(c);
    } else {
      setInternalSecondaryId(c.id);
    }
  };

  const price = product?.display_price || 8500000;
  const originalPrice = product?.original_price || Math.round(price * 1.2);
  const discountAmount = originalPrice - price;
  const discountPercent = Math.round((discountAmount / originalPrice) * 100);
  const currency = product?.currency === 'USD' ? '$' : 'đ';

  const [addedSuccess, setAddedSuccess] = useState(false);

  const handleAddToCart = (e) => {
    e?.preventDefault();
    const selectedFinish = primaryType.options.find((o) => o.id === activeFinishId);
    const selectedSecondary = secondaryType.options.find((o) => o.id === activeSecondaryId);

    addToCart(product, quantity, {
      selectedFinish,
      selectedSecondary,
      variantName: selectedFinish?.name || product?.variant_name,
      variantId: activeFinishId,
      thumbnail: selectedFinish?.image || product?.thumbnail,
    });

    setAddedSuccess(true);
    setTimeout(() => {
      setAddedSuccess(false);
    }, 2500);
  };

  const handleBuyNow = (e) => {
    handleAddToCart(e);
    if (window.nexusNavigate) {
      window.nexusNavigate('/cart');
    } else {
      window.history.pushState({}, '', '/cart');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Category & Title Block */}
      <div>
        <span className="text-[11px] font-bold tracking-wider text-primary uppercase">
          {product?.category?.name && product.category.name.toLowerCase().includes('tai nghe')
            ? 'Planar Magnetic Headphones'
            : product?.category?.name || 'Aether Acoustics • Professional Studio Series'}
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight mt-1.5 leading-snug">
          {product?.name || 'Studio Reference Planar Magnetic Headphones (Gen-2)'}
        </h1>

        {/* Rating & Badge */}
        <div className="flex flex-wrap items-center gap-3 mt-3">
          <div className="flex items-center gap-1 text-primary">
            {[...Array(4)].map((_, i) => (
              <span key={i} className="material-symbols-outlined text-[18px] fill">
                star
              </span>
            ))}
            <span className="material-symbols-outlined text-[18px] fill">star_half</span>
            <span className="text-sm font-bold text-ink ml-1">
              {product?.rating || 4.9}
            </span>
          </div>

          <a
            href="#reviews"
            className="text-xs text-secondary hover:text-ink transition-colors"
          >
            ({product?.review_count || 148} verified reviews)
          </a>

          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-surface border border-line text-secondary">
            Top Rated Studio Gear
          </span>
        </div>
      </div>

      {/* Pricing & Inventory Section */}
      <div className="bg-white border border-line rounded-xl p-5 shadow-xs flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between flex-wrap gap-2">
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-extrabold text-ink tracking-tight tabular-nums">
              {price.toLocaleString('en-US')} {currency}
            </span>
            {originalPrice > price && (
              <span className="text-sm text-secondary line-through tabular-nums">
                {originalPrice.toLocaleString('en-US')} {currency} MSRP
              </span>
            )}
          </div>
          {discountPercent > 0 && (
            <span className="bg-primary/10 text-primary text-xs font-bold px-2.5 py-1 rounded">
              Save {discountAmount.toLocaleString('en-US')} {currency} ({discountPercent}%)
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-line/80 text-xs text-secondary">
          <span className="material-symbols-outlined text-[16px] text-emerald-600">inventory_2</span>
          <span>
            SKU: <strong className="text-ink font-semibold">{product?.sku || 'NX-AUDIO-01'}</strong>
          </span>
          <span className="text-outline-variant">•</span>
          <span>
            In Stock at <strong className="text-ink font-medium">{product?.warehouse || 'WH_001'}</strong> (Ready for Dispatch)
          </span>
        </div>
      </div>

      {/* Configuration Options */}
      <div className="space-y-5">
        {/* Variant: Primary Finish / Material */}
        <div>
          <div className="flex items-center justify-between text-xs mb-2.5">
            <span className="text-secondary">
              {primaryType.name}:{' '}
              <strong className="text-ink font-semibold">
                {currentFinish?.name}
              </strong>
            </span>
            <span className="text-[11px] text-secondary font-medium">
              {currentFinish?.label}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {primaryType.options.map((f) => {
              const isSelected = activeFinishId === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => handleFinishClick(f)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-left transition-all cursor-pointer ${
                    isSelected
                      ? 'border-2 border-primary bg-white ring-2 ring-primary/20 shadow-xs'
                      : 'border border-line bg-white hover:border-outline-variant opacity-85 hover:opacity-100'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full border border-black/20 flex items-center justify-center shrink-0"
                    style={{ backgroundColor: f.color }}
                  >
                    {isSelected && (
                      <span className="material-symbols-outlined text-[10px] text-white fill">
                        check
                      </span>
                    )}
                  </span>
                  <span className="text-xs font-semibold text-ink truncate">{f.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Variant: Secondary Option */}
        <div>
          <div className="flex items-center justify-between text-xs mb-2.5">
            <span className="text-secondary">{secondaryType.name}:</span>
            {secondaryType.guide_label && (
              <a
                href={secondaryType.guide_link || '#guide'}
                className="text-[11px] text-primary font-semibold hover:underline"
              >
                {secondaryType.guide_label}
              </a>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {secondaryType.options.map((c) => {
              const isSelected = activeSecondaryId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSecondaryClick(c)}
                  className={`px-3 py-2.5 rounded-lg text-xs flex flex-col items-center justify-center text-center transition-all cursor-pointer ${
                    isSelected
                      ? 'border-2 border-primary bg-primary/5 text-primary font-semibold shadow-xs'
                      : 'border border-line bg-white text-secondary hover:text-ink hover:border-outline-variant'
                  }`}
                >
                  <span className="font-semibold">{c.name}</span>
                  <span className="text-[10px] opacity-80 mt-0.5 truncate max-w-full">{c.note}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quantity & Stock Notice */}
        <div className="flex items-center justify-between gap-4 pt-1">
          <div className="flex items-center border border-line bg-white rounded-lg p-1 shadow-xs">
            <button
              type="button"
              disabled={quantity <= 1}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="w-8 h-8 flex items-center justify-center rounded text-ink hover:bg-surface transition-colors cursor-pointer disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[16px]">remove</span>
            </button>
            <span className="w-10 text-center text-sm font-bold text-ink tabular-nums">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => q + 1)}
              className="w-8 h-8 flex items-center justify-center rounded text-ink hover:bg-surface transition-colors cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-semibold text-primary bg-primary-fixed/40 px-3 py-2 rounded-lg border border-outline-variant/40">
            <span className="material-symbols-outlined text-[16px]">local_fire_department</span>
            <span>Only 4 units left in WH_001 stock</span>
          </div>
        </div>

        {/* CTAs */}
        <div className="flex flex-col gap-3 pt-2">
          <button
            type="button"
            onClick={handleAddToCart}
            className={`w-full py-3.5 px-6 rounded-lg shadow-sm hover:shadow transition-all duration-150 flex items-center justify-center gap-2 text-sm tracking-wide cursor-pointer font-semibold ${
              addedSuccess
                ? 'bg-emerald-600 text-white'
                : 'bg-primary-container hover:bg-primary active:scale-[0.99] text-white'
            }`}
          >
            <span className="material-symbols-outlined text-[20px] fill">
              {addedSuccess ? 'check_circle' : 'shopping_bag'}
            </span>
            <span>{addedSuccess ? 'Added to Cart!' : 'Add to Cart'}</span>
            <span className="mx-1 opacity-60">•</span>
            <span className="tabular-nums font-bold">
              {(price * quantity).toLocaleString('en-US')} {currency}
            </span>
          </button>

          {addedSuccess && (
            <div className="flex items-center justify-between px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 animate-fadeIn">
              <span className="flex items-center gap-1.5 font-medium">
                <span className="material-symbols-outlined text-[16px] text-emerald-600">done</span>
                {quantity} item(s) added to your cart
              </span>
              <button
                type="button"
                onClick={handleBuyNow}
                className="font-bold underline hover:text-emerald-950 cursor-pointer"
              >
                View Cart & Checkout →
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleBuyNow}
            className="w-full bg-ink hover:bg-neutral-800 active:scale-[0.99] text-white font-semibold py-3.5 px-6 rounded-lg transition-all duration-150 flex items-center justify-center gap-2 text-sm tracking-wide cursor-pointer shadow-xs"
          >
            <span className="material-symbols-outlined text-[18px]">bolt</span>
            <span>Instant Escrow Buy Now</span>
          </button>
        </div>

        {/* Escrow & Logistics Trust Card */}
        <div className="border border-line bg-white rounded-lg p-4 grid grid-cols-3 gap-2 text-center text-xs text-secondary shadow-xs">
          <div className="flex flex-col items-center gap-1 border-r border-line/70 pr-2">
            <span className="material-symbols-outlined text-[20px] text-primary">verified</span>
            <span className="font-bold text-ink">Verified Seller</span>
            <span className="text-[10px] leading-tight text-secondary">
              100% Provenance Authenticated
            </span>
          </div>
          <div className="flex flex-col items-center gap-1 border-r border-line/70 px-2">
            <span className="material-symbols-outlined text-[20px] text-primary">local_shipping</span>
            <span className="font-bold text-ink">Priority Courier</span>
            <span className="text-[10px] leading-tight text-secondary">
              24-48h Insured Priority Express
            </span>
          </div>
          <div className="flex flex-col items-center gap-1 pl-2">
            <span className="material-symbols-outlined text-[20px] text-primary">lock_clock</span>
            <span className="font-bold text-ink">30-Day Escrow</span>
            <span className="text-[10px] leading-tight text-secondary">
              Zero-Risk Buyer Inspection Window
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
