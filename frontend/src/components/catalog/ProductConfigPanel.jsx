import { useState, useEffect, useRef, useMemo } from 'react';
import { addToCart } from '../../utils/cart';
import { getFulfillmentInventory } from '../../api/seller/products';

export const ProductConfigPanel = ({
  product,
  selectedFinishId,
  onSelectFinish,
  selectedSecondaryId,
  onSelectSecondary,
  onSelectVariant,
}) => {
  const [internalFinishId, setInternalFinishId] = useState(null);
  const [internalSecondaryId, setInternalSecondaryId] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [addedSuccess, setAddedSuccess] = useState(false);

  // Determine if product has dynamic variants
  const variants = product?.variants;
  const hasVariants = Array.isArray(variants) && variants.length > 0;

  // Extract distinct attribute groups from product.variants (e.g., Màu sắc, Kích cỡ, Dung lượng)
  let attributeGroups = [];
  if (hasVariants) {
    const map = new Map();
    variants.forEach((v) => {
      if (Array.isArray(v.attributes)) {
        v.attributes.forEach((attr) => {
          const name = attr.name || attr.code || attr.attribute_name;
          const val = attr.value || attr.attribute_value;
          if (name && val !== undefined && val !== null) {
            if (!map.has(name)) {
              map.set(name, new Set());
            }
            map.get(name).add(String(val));
          }
        });
      }
    });

    attributeGroups = Array.from(map.entries()).map(([name, valuesSet]) => ({
      name,
      values: Array.from(valuesSet),
    }));
  }

  // Dynamic attribute selection: compute defaults from active variant
  let defaultAttributes = {};
  if (hasVariants) {
    const activeVar =
      variants.find((v) => (v.status || 'ACTIVE').toUpperCase() === 'ACTIVE') ||
      variants[0];
    if (activeVar?.attributes && Array.isArray(activeVar.attributes)) {
      activeVar.attributes.forEach((a) => {
        const name = a.name || a.code || a.attribute_name;
        const val = a.value || a.attribute_value;
        if (name) defaultAttributes[name] = String(val);
      });
    }
  }

  const [userSelectedAttributes, setUserSelectedAttributes] = useState({});
  const [directVariantId, setDirectVariantId] = useState(null);

  const selectedAttributes = {
    ...defaultAttributes,
    ...userSelectedAttributes,
  };

  // Identify matching variant based on selected attributes
  let selectedVariant = null;
  if (hasVariants) {
    if (directVariantId) {
      selectedVariant = variants.find((v) => (v.id || v.sku) === directVariantId) || null;
    }

    if (!selectedVariant && attributeGroups.length > 0) {
      selectedVariant = variants.find((v) => {
        if (!Array.isArray(v.attributes)) return false;
        return attributeGroups.every((group) => {
          const chosen = selectedAttributes[group.name];
          if (!chosen) return true;
          return v.attributes.some((a) => {
            const name = a.name || a.code || a.attribute_name;
            const val = a.value || a.attribute_value;
            return name === group.name && String(val) === String(chosen);
          });
        });
      });

      // Smart partial match fallback: pick variant with most matching selected attributes
      if (!selectedVariant) {
        let bestVar = variants[0];
        let bestScore = -1;
        for (const v of variants) {
          if (!Array.isArray(v.attributes)) continue;
          let score = 0;
          for (const group of attributeGroups) {
            const chosen = selectedAttributes[group.name];
            if (!chosen) continue;
            const matched = v.attributes.some((a) => {
              const name = a.name || a.code || a.attribute_name;
              const val = a.value || a.attribute_value;
              return name === group.name && String(val) === String(chosen);
            });
            if (matched) score += 1;
          }
          if (score > bestScore) {
            bestScore = score;
            bestVar = v;
          }
        }
        selectedVariant = bestVar;
      }
    }

    if (!selectedVariant) {
      selectedVariant = variants[0];
    }
  }

  // Notify parent on variant change only when variant actually changes
  const prevVariantIdRef = useRef(null);
  useEffect(() => {
    const currentId = selectedVariant?.id || selectedVariant?.sku;
    if (selectedVariant && onSelectVariant && currentId && currentId !== prevVariantIdRef.current) {
      prevVariantIdRef.current = currentId;
      onSelectVariant(selectedVariant);
    }
  }, [selectedVariant, onSelectVariant]);

  // Effective variant stock declared by seller or tracked in inventory
  const selectedVariantStock = selectedVariant?.stock ?? selectedVariant?.initialStock ?? selectedVariant?.quantity;
  const productStock = product?.stock;
  const effectiveStock = useMemo(() => {
    if (selectedVariantStock !== undefined && selectedVariantStock !== null && !isNaN(Number(selectedVariantStock))) {
      return Math.max(0, Number(selectedVariantStock));
    }
    if (productStock !== undefined && productStock !== null && !isNaN(Number(productStock))) {
      return Math.max(0, Number(productStock));
    }
    return 10;
  }, [selectedVariantStock, productStock]);

  // Real-time fulfillment inventory tracking
  const [inventory, setInventory] = useState({
    quantity_available: effectiveStock,
    warehouse: product?.warehouse || 'WH_MAIN',
    status: effectiveStock > 0 ? 'IN_STOCK' : 'OUT_OF_STOCK',
    loading: false,
  });

  const displayStock = inventory.quantity_available ?? effectiveStock;
  const isOutOfStock = displayStock === 0;
  const clampedQuantity = displayStock > 0 ? Math.min(quantity, displayStock) : quantity;

  useEffect(() => {
    let isMounted = true;
    const targetKey = selectedVariant?.id || selectedVariant?.sku || product?.sku || product?.id;
    if (!targetKey) return;

    const fetchInventory = async () => {
      try {
        const res = await getFulfillmentInventory(targetKey);
        if (isMounted) {
          setInventory({
            quantity_available: Number(res.quantity_available ?? effectiveStock),
            warehouse: res.warehouse || product?.warehouse || 'WH_MAIN',
            status: res.status || (effectiveStock > 0 ? 'IN_STOCK' : 'OUT_OF_STOCK'),
            loading: false,
          });
        }
      } catch {
        if (isMounted) {
          setInventory({
            quantity_available: effectiveStock,
            warehouse: product?.warehouse || 'WH_MAIN',
            status: effectiveStock > 0 ? 'IN_STOCK' : 'OUT_OF_STOCK',
            loading: false,
          });
        }
      }
    };

    fetchInventory();

    return () => {
      isMounted = false;
    };
  }, [selectedVariant?.id, selectedVariant?.sku, effectiveStock, product?.id, product?.sku, product?.warehouse]);





  // Fallback variant types for legacy products without dynamic variants array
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

  const handleSelectAttribute = (attrName, attrValue) => {
    setDirectVariantId(null);
    const nextAttrs = {
      ...selectedAttributes,
      [attrName]: attrValue,
    };

    // 1. Check if there is an exact variant matching all nextAttrs
    const exactMatch = variants.find((v) => {
      if (!Array.isArray(v.attributes)) return false;
      return attributeGroups.every((group) => {
        const chosen = nextAttrs[group.name];
        if (!chosen) return true;
        return v.attributes.some((a) => {
          const name = a.name || a.code || a.attribute_name;
          const val = a.value || a.attribute_value;
          return name === group.name && String(val) === String(chosen);
        });
      });
    });

    if (exactMatch) {
      setUserSelectedAttributes((prev) => ({
        ...prev,
        [attrName]: attrValue,
      }));
      if (onSelectVariant) onSelectVariant(exactMatch);
      return;
    }

    // 2. If no exact combination exists, find the best variant that has [attrName]: attrValue
    // and auto-sync the other attribute selections to that variant
    const candidates = variants.filter((v) => {
      if (!Array.isArray(v.attributes)) return false;
      return v.attributes.some((a) => {
        const name = a.name || a.code || a.attribute_name;
        const val = a.value || a.attribute_value;
        return name === attrName && String(val) === String(attrValue);
      });
    });

    if (candidates.length > 0) {
      let bestCandidate = candidates[0];
      let bestScore = -1;
      for (const cand of candidates) {
        let score = 0;
        for (const a of cand.attributes || []) {
          const name = a.name || a.code || a.attribute_name;
          const val = a.value || a.attribute_value;
          if (name && nextAttrs[name] && String(val) === String(nextAttrs[name])) {
            score += 1;
          }
        }
        if (score > bestScore) {
          bestScore = score;
          bestCandidate = cand;
        }
      }

      const syncedAttrs = {};
      for (const a of bestCandidate.attributes || []) {
        const name = a.name || a.code || a.attribute_name;
        const val = a.value || a.attribute_value;
        if (name && val !== undefined && val !== null) {
          syncedAttrs[name] = String(val);
        }
      }
      setUserSelectedAttributes(syncedAttrs);
      if (onSelectVariant) onSelectVariant(bestCandidate);
      return;
    }

    setUserSelectedAttributes((prev) => ({
      ...prev,
      [attrName]: attrValue,
    }));
  };

  // Pricing calculation
  const price = selectedVariant?.price != null ? Number(selectedVariant.price) : (product?.display_price || 8500000);
  const originalPrice = product?.original_price || Math.round(price * 1.2);
  const discountAmount = originalPrice - price;
  const discountPercent = Math.round((discountAmount / originalPrice) * 100);
  const currency = product?.currency === 'USD' ? '$' : 'đ';

  const handleAddToCart = (e) => {
    e?.preventDefault();
    if (isOutOfStock) return;

    const selectedFinish = primaryType.options.find((o) => o.id === activeFinishId);
    const selectedSecondary = secondaryType.options.find((o) => o.id === activeSecondaryId);

    const variantName =
      selectedVariant?.variantName ||
      selectedVariant?.variant_name ||
      selectedFinish?.name ||
      product?.variant_name;

    const variantId = selectedVariant?.id || activeFinishId;
    const variantThumbnail =
      (Array.isArray(selectedVariant?.images) && selectedVariant.images[0]) ||
      selectedVariant?.image_url ||
      selectedFinish?.image ||
      product?.thumbnail;

    addToCart(
      {
        ...product,
        display_price: price,
        sku: selectedVariant?.sku || product?.sku,
      },
      clampedQuantity,
      {
        selectedFinish,
        selectedSecondary,
        variantName,
        variantId,
        thumbnail: variantThumbnail,
        price,
        sku: selectedVariant?.sku || product?.sku,
      }
    );

    setAddedSuccess(true);
    setTimeout(() => {
      setAddedSuccess(false);
    }, 2500);
  };

  const handleBuyNow = (e) => {
    if (isOutOfStock) return;
    handleAddToCart(e);
    if (window.nexusNavigate) {
      window.nexusNavigate('/checkout');
    } else {
      window.history.pushState({}, '', '/checkout');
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
            SKU: <strong className="text-ink font-semibold">{selectedVariant?.sku || product?.sku || 'NX-AUDIO-01'}</strong>
          </span>
          <span className="text-outline-variant">•</span>
          <span>
            In Stock at <strong className="text-ink font-medium">{inventory.warehouse}</strong>
          </span>
        </div>
      </div>

      {/* Configuration Options */}
      <div className="space-y-5">
        {/* Case 1: Product has dynamic variants with attribute groups */}
        {hasVariants && attributeGroups.length > 0 && (
          <div className="space-y-4">
            {attributeGroups.map((group) => {
              const currentVal = selectedAttributes[group.name];
              return (
                <div key={group.name} data-testid={`variant-group-${group.name}`}>
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="text-secondary">
                      {group.name}: <strong className="text-ink font-semibold">{currentVal || 'Select'}</strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {group.values.map((val) => {
                      const isSelected = currentVal === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => handleSelectAttribute(group.name, val)}
                          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            isSelected
                              ? 'border-2 border-primary bg-primary/10 text-primary shadow-xs ring-1 ring-primary/20'
                              : 'border border-line bg-white text-ink hover:border-outline-variant hover:bg-surface'
                          }`}
                        >
                          {val}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Case 2: Product has dynamic variants without structured attributes */}
        {hasVariants && attributeGroups.length === 0 && (
          <div className="space-y-2.5">
            <div className="text-xs text-secondary mb-2">
              Variants / Options:{' '}
              <strong className="text-ink font-semibold">
                {selectedVariant?.variantName || selectedVariant?.variant_name || selectedVariant?.sku}
              </strong>
            </div>
            <div className="flex flex-wrap gap-2">
              {product.variants.map((v) => {
                const isSelected = (selectedVariant?.id || selectedVariant?.sku) === (v.id || v.sku);
                return (
                  <button
                    key={v.id || v.sku}
                    type="button"
                    onClick={() => {
                      setDirectVariantId(v.id || v.sku);
                      if (onSelectVariant) onSelectVariant(v);
                    }}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                      isSelected
                        ? 'border-2 border-primary bg-primary/10 text-primary shadow-xs ring-1 ring-primary/20'
                        : 'border border-line bg-white text-ink hover:border-outline-variant hover:bg-surface'
                    }`}
                  >
                    <span>{v.variantName || v.variant_name || v.sku}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Case 3: Legacy product fallback using variant_types */}
        {!hasVariants &&
          Array.isArray(product?.variant_types?.primary?.options) &&
          product.variant_types.primary.options.length > 0 && (
          <>
            {/* Primary Finish / Material */}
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

            {/* Secondary Option */}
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
          </>
        )}

        {/* Quantity & Stock Notice */}
        <div className="flex items-center justify-between gap-4 pt-1">
          <div className="flex items-center border border-line bg-white rounded-lg p-1 shadow-xs">
            <button
              type="button"
              disabled={clampedQuantity <= 1 || isOutOfStock}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="w-8 h-8 flex items-center justify-center rounded text-ink hover:bg-surface transition-colors cursor-pointer disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[16px]">remove</span>
            </button>
            <span className="w-10 text-center text-sm font-bold text-ink tabular-nums">
              {isOutOfStock ? 0 : quantity}
            </span>
            <button
              type="button"
              disabled={isOutOfStock || quantity >= effectiveStock}
              onClick={() => setQuantity((q) => q + 1)}
              className="w-8 h-8 flex items-center justify-center rounded text-ink hover:bg-surface transition-colors cursor-pointer disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
            </button>
          </div>

          {/* Real-time Stock Display */}
          {inventory.loading ? (
            <div className="flex items-center gap-1.5 text-xs text-secondary bg-surface px-3 py-2 rounded-lg border border-line">
              <span className="material-symbols-outlined text-[16px] animate-spin">sync</span>
              <span>Checking inventory...</span>
            </div>
          ) : isOutOfStock ? (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 bg-rose-50 px-3 py-2 rounded-lg border border-rose-200">
              <span className="material-symbols-outlined text-[16px] text-rose-600">remove_shopping_cart</span>
              <span>Hết hàng (Out of Stock)</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-primary bg-primary-fixed/40 px-3 py-2 rounded-lg border border-outline-variant/40">
              <span className="material-symbols-outlined text-[16px]">local_fire_department</span>
              <span>Còn {displayStock} sản phẩm tại kho {inventory.warehouse || 'WH_MAIN'} ({displayStock} units available in stock)</span>
            </div>
          )}
        </div>

        {/* CTAs */}
        <div className="flex flex-col gap-3 pt-2">
          {isOutOfStock ? (
            <>
              <button
                type="button"
                disabled
                className="w-full py-3.5 px-6 rounded-lg bg-neutral-200 text-neutral-400 font-semibold cursor-not-allowed flex items-center justify-center gap-2 text-sm shadow-none"
              >
                <span className="material-symbols-outlined text-[20px]">block</span>
                <span>Hết hàng (Out of Stock)</span>
              </button>

              <button
                type="button"
                disabled
                className="w-full bg-neutral-100 text-neutral-400 font-semibold py-3.5 px-6 rounded-lg cursor-not-allowed flex items-center justify-center gap-2 text-sm border border-neutral-200 shadow-none"
              >
                <span className="material-symbols-outlined text-[18px]">lock</span>
                <span>Tạm hết hàng (Temporarily Out of Stock)</span>
              </button>
            </>
          ) : (
            <>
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
              </button>

              {addedSuccess && (
                <div className="flex items-center justify-between px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 animate-fadeIn">
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="material-symbols-outlined text-[16px] text-emerald-600">done</span>
                    {clampedQuantity} item(s) added to your cart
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
            </>
          )}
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
