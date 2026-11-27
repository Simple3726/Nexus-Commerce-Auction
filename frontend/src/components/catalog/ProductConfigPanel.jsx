import { useState, useEffect, useRef, useMemo } from 'react';
import { addToCart, buyNowSingleProduct } from '../../utils/cart';
import { getAuthUser, isSellerWorkspace } from '../../utils/auth';
import { getFulfillmentInventory, getStoredSellerProducts } from '../../api/seller/products';
import { ProductShippingAndPromotions } from './ProductShippingAndPromotions';
import { preventWidow } from '../../utils/text';
import { toCategoryPath, toSellerEditProductPath, isUuid } from '../../utils/productSlug';
import { formatRatingNoRound, getProductReviewSummary } from '../../api/reviews';
import { getProductSalesStatsQueued } from '../../api/productSales';

const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom');

// Default color palette from e-commerce design specs (Màu Sắc)
const DEFAULT_PRODUCT_COLORS = [
  { id: 'den', name: 'Đen', color: '#18181b' },
  { id: 'xam_trang', name: 'Xám trắng', color: '#e2e8f0' },
  { id: 'xam_tieu_dam', name: 'Xám tiêu đậm', color: '#4b5563' },
  { id: 'hong_premium', name: 'Hồng Premium', color: '#f9a8d4' },
  { id: 'be_premium', name: 'Be Premium', color: '#f5f0e6' },
  { id: 'nau_premium', name: 'Nâu Premium', color: '#785a3c' },
  { id: 'ghi_premium', name: 'Ghi Premium', color: '#64748b' },
  { id: 'beige_premium', name: 'Beige Premium', color: '#e5ded1' },
  { id: 'ghi_sang_premium', name: 'Ghi Sáng Premium', color: '#94a3b8' },
  { id: 'xanh_navy', name: 'Xanh navy', color: '#1e293b' },
];

// Helper to split comma-separated attribute values (e.g. "128GB, 256GB, 512GB, 1TB" -> ["128GB", "256GB", "512GB", "1TB"])
const splitAttributeValues = (rawVal) => {
  if (rawVal === undefined || rawVal === null) return [];
  return String(rawVal)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
};

const attributeMatchesValue = (rawVal, target) => {
  if (target === undefined || target === null || target === '') return false;
  return splitAttributeValues(rawVal).includes(String(target).trim());
};

// `getProductById` tự sinh SKU giả dạng "NX-<8 ký tự đầu của UUID>" khi product không có `sku` gốc;
// không được gửi chuỗi này lên `/fulfillment/inventory/{sku}` vì backend sẽ không tìm thấy và trả OUT_OF_STOCK.
const isPlaceholderProductSku = (sku) =>
  typeof sku === 'string' && /^NX-[0-9A-F]{8}$/i.test(sku.trim());

// Helper to detect color attribute groups
const isColorGroup = (groupName = '') => {
  const g = groupName.toLowerCase().trim();
  return (
    g.includes('màu') ||
    g.includes('color') ||
    g.includes('colour') ||
    g.includes('sắc')
  );
};

// Helper to normalize and translate attribute group names for display (màu sắc -> Màu sắc, kích cỡ -> Kích cỡ)
const formatAttributeLabel = (name = '') => {
  if (!name) return '';
  const lower = name.toLowerCase().trim();
  if (
    lower === 'màu sắc' ||
    lower === 'màu' ||
    lower === 'mau sac' ||
    lower === 'color' ||
    lower === 'colour'
  ) {
    return 'Màu sắc';
  }
  if (
    lower === 'kích cỡ' ||
    lower === 'cỡ' ||
    lower === 'kich co' ||
    lower === 'size'
  ) {
    return 'Kích cỡ';
  }
  return name;
};

// Miniature trouser apparel SVG swatch for fashion & garment color representation
export const TrouserSwatch = ({ color = '#18181b' }) => (
  <svg
    className="w-5 h-6 shrink-0"
    viewBox="0 0 20 24"
    fill="none"
    aria-hidden="true"
  >
    {/* Waistband */}
    <rect x="3.5" y="2" width="13" height="3" rx="0.5" fill={color} />
    {/* Trouser legs */}
    <path
      d="M3.5 5h13l-1.3 16h-4.2L9.5 11l-1.1 10H4.2L3.5 5z"
      fill={color}
    />
    {/* Subtle crease highlight */}
    <path
      d="M6.5 6v13M12.5 6v13"
      stroke="#ffffff"
      strokeWidth="0.6"
      strokeOpacity="0.3"
      strokeLinecap="round"
    />
  </svg>
);

// E-commerce right-bottom corner checkmark badge in triangle fold
export const SelectionCornerBadge = () => (
  <div className="absolute bottom-0 right-0 w-3.5 h-3.5 pointer-events-none overflow-hidden select-none">
    <svg
      viewBox="0 0 16 16"
      className="w-full h-full text-[#E46E2E]"
      fill="currentColor"
    >
      <polygon points="16,0 16,16 0,16" />
      <path
        d="M6 11l2.2 2.2 5.8-5.8"
        stroke="#ffffff"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  </div>
);

// Helper to determine the visual thumbnail for a given color
const getThumbnailForColor = (groupName, val, variants = [], defaultThumbnail = null) => {
  if (Array.isArray(variants) && variants.length > 0) {
    const matched = variants.find((v) => {
      if (!Array.isArray(v.attributes)) return false;
      return v.attributes.some((a) => {
        const aName = a.name || a.code || a.attribute_name;
        const aVal = a.value || a.attribute_value;
        return aName === groupName && attributeMatchesValue(aVal, val);
      });
    });
    if (matched) {
      const img =
        (Array.isArray(matched.images) && matched.images[0]) ||
        matched.image_url ||
        matched.thumbnail;
      if (img) return { type: 'image', src: img };
    }
  }

  const foundDefault = DEFAULT_PRODUCT_COLORS.find(
    (c) => c.name.toLowerCase() === String(val).toLowerCase()
  );
  if (foundDefault) {
    return { type: 'color', color: foundDefault.color };
  }

  if (defaultThumbnail) {
    return { type: 'image', src: defaultThumbnail };
  }

  return { type: 'color', color: '#4b5563' };
};

export const ProductConfigPanel = ({
  product,
  selectedFinishId,
  onSelectFinish,
  selectedSecondaryId,
  onSelectSecondary,
  onSelectVariant,
  onStockStatusChange,
  preloadedReviewSummary,
}) => {
  const [internalFinishId, setInternalFinishId] = useState(null);
  const [internalSecondaryId, setInternalSecondaryId] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [currentUser, setCurrentUser] = useState(() => getAuthUser());

  useEffect(() => {
    const handleAuthSync = () => {
      setCurrentUser(getAuthUser());
    };
    window.addEventListener('nexus_user_updated', handleAuthSync);
    window.addEventListener('storage', handleAuthSync);
    return () => {
      window.removeEventListener('nexus_user_updated', handleAuthSync);
      window.removeEventListener('storage', handleAuthSync);
    };
  }, []);

  const isSeller = isSellerWorkspace(currentUser);

  const isProductOwner = useMemo(() => {
    if (!currentUser) return false;
    const sellerId = product?.seller_id || product?.sellerId;
    if (sellerId && (sellerId === currentUser.id || sellerId === currentUser.userId)) {
      return true;
    }
    try {
      const stored = getStoredSellerProducts();
      if (Array.isArray(stored) && stored.some((p) => String(p.id) === String(product?.id))) {
        return true;
      }
    } catch {
      // ignore
    }
    return false;
  }, [currentUser, product]);

  const isSellerMode = isSeller || isProductOwner;

  const handleEditProduct = () => {
    if (typeof window !== 'undefined' && product?.id) {
      try {
        window.sessionStorage?.setItem(`nexus_edit_product_${product.id}`, JSON.stringify(product));
      } catch {
        // ignore
      }
      const targetUrl = toSellerEditProductPath(product);
      if (window.nexusNavigate) {
        window.nexusNavigate(targetUrl);
      } else {
        window.history.pushState({}, '', targetUrl);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  };

  const handleManageProducts = () => {
    const targetUrl = '/seller/products';
    if (window.nexusNavigate) {
      window.nexusNavigate(targetUrl);
    } else {
      window.history.pushState({}, '', targetUrl);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleBackToProducts = () => {
    const targetUrl = '/seller/products';
    if (window.nexusNavigate) {
      window.nexusNavigate(targetUrl);
    } else {
      window.history.pushState({}, '', targetUrl);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  // Determine if product has dynamic variants
  const variants = product?.variants;
  const hasVariants = Array.isArray(variants) && variants.length > 0;

  // Live fulfillment inventory map updated as variants are checked (avoids duplicate fetches)
  const [variantLiveStockState, setVariantLiveStockState] = useState({ productId: null, stocks: {} });
  const variantLiveStocks = useMemo(
    () => (variantLiveStockState.productId === (product?.id || null) ? variantLiveStockState.stocks : {}),
    [variantLiveStockState, product?.id]
  );

  const getVariantKnownStock = (v) => {
    if (!v) return null;
    const key = String(v.id || v.sku || '');
    if (key && Object.prototype.hasOwnProperty.call(variantLiveStocks, key)) {
      return variantLiveStocks[key];
    }
    const raw =
      v.stock_quantity ??
      v.quantity_available ??
      v.available_quantity ??
      v.stock ??
      v.initialStock ??
      v.quantity ??
      v.stockQuantity ??
      v.inventory_count ??
      v.inventoryCount;
    if (raw !== undefined && raw !== null && !isNaN(Number(raw))) {
      return Math.max(0, Number(raw));
    }
    return null;
  };

  const isVariantOutOfStock = (v) => {
    if (!v) return false;
    const st = String(v.status || '').toUpperCase();
    if (
      st === 'OUT_OF_STOCK' ||
      st === 'SOLD_OUT' ||
      st === 'INACTIVE' ||
      v.isOutOfStock === true ||
      v.is_out_of_stock === true
    ) {
      return true;
    }
    const knownStock = getVariantKnownStock(v);
    return knownStock !== null && knownStock <= 0;
  };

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
            splitAttributeValues(val).forEach((item) => map.get(name).add(item));
          }
        });
      }
    });

    attributeGroups = Array.from(map.entries()).map(([name, valuesSet]) => ({
      name,
      values: Array.from(valuesSet),
    }));
  }

  // Check legacy variant_types
  const hasLegacyVariantTypes =
    !hasVariants &&
    Array.isArray(product?.variant_types?.primary?.options) &&
    product.variant_types.primary.options.length > 0;

  // Dynamic attribute selection: compute defaults from first IN-STOCK active variant
  const firstAvailableVariant = hasVariants
    ? variants.find(
        (v) => (v.status || 'ACTIVE').toUpperCase() === 'ACTIVE' && !isVariantOutOfStock(v)
      ) ||
      variants.find((v) => !isVariantOutOfStock(v)) ||
      variants.find((v) => (v.status || 'ACTIVE').toUpperCase() === 'ACTIVE') ||
      variants[0]
    : null;

  let defaultAttributes = {};
  if (hasVariants && firstAvailableVariant) {
    if (firstAvailableVariant?.attributes && Array.isArray(firstAvailableVariant.attributes)) {
      firstAvailableVariant.attributes.forEach((a) => {
        const name = a.name || a.code || a.attribute_name;
        const val = a.value || a.attribute_value;
        if (name) {
          const parts = splitAttributeValues(val);
          if (parts.length > 0) defaultAttributes[name] = parts[0];
        }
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
      const matchedDirect = variants.find((v) => (v.id || v.sku) === directVariantId) || null;
      if (matchedDirect && (!isVariantOutOfStock(matchedDirect) || variants.every((v) => isVariantOutOfStock(v)))) {
        selectedVariant = matchedDirect;
      }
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
            return name === group.name && attributeMatchesValue(val, chosen);
          });
        });
      });

      // Smart partial match fallback: pick variant with most matching selected attributes
      if (!selectedVariant) {
        let bestVar = firstAvailableVariant || variants[0];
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
              return name === group.name && attributeMatchesValue(val, chosen);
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
      selectedVariant = firstAvailableVariant || variants[0];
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

  // Product address resolution from real product data only
  const productAddress =
    product?.address ||
    product?.location ||
    product?.origin ||
    product?.warehouse_address ||
    product?.warehouseAddress ||
    product?.seller_address ||
    product?.sellerAddress ||
    product?.seller_info?.address ||
    product?.seller_info?.location ||
    product?.property_details?.address ||
    (product?.warehouse && product.warehouse !== 'WH_MAIN' ? product.warehouse : null);

  // Effective variant stock declared by seller or tracked in inventory (no fake fallback)
  const selectedVariantStock =
    selectedVariant?.stock_quantity ??
    selectedVariant?.quantity_available ??
    selectedVariant?.available_quantity ??
    selectedVariant?.stock ??
    selectedVariant?.initialStock ??
    selectedVariant?.quantity ??
    selectedVariant?.stockQuantity ??
    selectedVariant?.inventory_count ??
    selectedVariant?.inventoryCount;
  const productStock =
    product?.stock_quantity ??
    product?.quantity_available ??
    product?.available_quantity ??
    product?.stock ??
    product?.stockQuantity ??
    product?.total_stock ??
    product?.totalStock ??
    product?.quantity ??
    product?.inventory_count ??
    product?.inventoryCount;
  const hasNumericVariantStock =
    selectedVariantStock !== undefined &&
    selectedVariantStock !== null &&
    !isNaN(Number(selectedVariantStock));
  const explicitStatusOutOfStock = Boolean(
    product?.is_out_of_stock === true ||
    product?.isOutOfStock === true ||
    product?.status === 'OUT_OF_STOCK' ||
    product?.status === 'SOLD_OUT' ||
    selectedVariant?.status === 'OUT_OF_STOCK' ||
    selectedVariant?.status === 'SOLD_OUT'
  );
  const effectiveStock = useMemo(() => {
    if (explicitStatusOutOfStock) {
      return 0;
    }
    if (hasNumericVariantStock) {
      return Math.max(0, Number(selectedVariantStock));
    }
    if (productStock !== undefined && productStock !== null && !isNaN(Number(productStock))) {
      return Math.max(0, Number(productStock));
    }
    return null;
  }, [explicitStatusOutOfStock, hasNumericVariantStock, selectedVariantStock, productStock]);

  const realProductSku =
    product?.sku && !isPlaceholderProductSku(product.sku) ? product.sku : null;
  const targetKey = selectedVariant?.id || selectedVariant?.sku || realProductSku || product?.id;

  // Real-time fulfillment inventory tracking (scoped to current targetKey so switching variants never leaks stale stock)
  const [inventoryState, setInventoryState] = useState({
    targetKey: null,
    quantity_available: effectiveStock,
    warehouse: product?.warehouse || null,
    status: (effectiveStock !== null && effectiveStock <= 0) ? 'OUT_OF_STOCK' : 'IN_STOCK',
    loading: false,
  });

  const hasLiveInventory =
    inventoryState.targetKey === targetKey &&
    inventoryState.quantity_available !== null &&
    inventoryState.quantity_available !== undefined &&
    !isNaN(Number(inventoryState.quantity_available));

  const inventory =
    inventoryState.targetKey === targetKey
      ? inventoryState
      : {
          quantity_available: effectiveStock,
          warehouse: product?.warehouse || null,
          status: (effectiveStock !== null && effectiveStock <= 0) ? 'OUT_OF_STOCK' : 'IN_STOCK',
          loading: false,
        };

  const displayStock = explicitStatusOutOfStock
    ? 0
    : hasLiveInventory
      ? Math.max(0, Number(inventoryState.quantity_available))
      : effectiveStock;
  const isOutOfStock = Boolean(
    explicitStatusOutOfStock ||
    (hasLiveInventory && inventoryState.status === 'OUT_OF_STOCK') ||
    (displayStock !== null && displayStock !== undefined && displayStock <= 0)
  );
  const maxStock =
    displayStock !== null && displayStock > 0
      ? displayStock
      : effectiveStock !== null && effectiveStock > 0
        ? effectiveStock
        : 99;
  const clampedQuantity = Math.min(Math.max(1, quantity), maxStock);

  useEffect(() => {
    if (displayStock !== null && displayStock > 0) {
      let active = true;
      Promise.resolve().then(() => {
        if (active) {
          setQuantity((current) => Math.min(Math.max(1, current), displayStock));
        }
      });
      return () => {
        active = false;
      };
    }
  }, [displayStock]);

  useEffect(() => {
    onStockStatusChange?.(isOutOfStock);
  }, [isOutOfStock, onStockStatusChange]);

  useEffect(() => {
    let isMounted = true;
    if (!targetKey) return;

    const fetchInventory = async () => {
      try {
        const res = await getFulfillmentInventory(targetKey);
        if (isMounted) {
          const hasFetchedNumber =
            res?.quantity_available !== undefined &&
            res?.quantity_available !== null &&
            !isNaN(Number(res.quantity_available));
          const fetchedStock = hasFetchedNumber
            ? Math.max(0, Number(res.quantity_available))
            : effectiveStock;
          setInventoryState({
            targetKey,
            quantity_available: fetchedStock,
            warehouse: res?.warehouse || product?.warehouse || null,
            status: res?.status || (fetchedStock !== null && fetchedStock <= 0 ? 'OUT_OF_STOCK' : 'IN_STOCK'),
            loading: false,
          });
          if (hasFetchedNumber && targetKey) {
            setVariantLiveStockState((prev) => ({
              productId: product?.id || null,
              stocks: {
                ...(prev.productId === (product?.id || null) ? prev.stocks : {}),
                [String(targetKey)]: fetchedStock,
              },
            }));
          }
        }
      } catch {
        if (isMounted) {
          setInventoryState({
            targetKey,
            quantity_available: effectiveStock,
            warehouse: product?.warehouse || null,
            status: (effectiveStock !== null && effectiveStock <= 0) ? 'OUT_OF_STOCK' : 'IN_STOCK',
            loading: false,
          });
        }
      }
    };

    fetchInventory();

    return () => {
      isMounted = false;
    };
  }, [targetKey, effectiveStock, product?.id, product?.warehouse]);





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

    if (!Array.isArray(variants) || variants.length === 0) {
      setUserSelectedAttributes((prev) => ({
        ...prev,
        [attrName]: attrValue,
      }));
      return;
    }

    // 1. Check if there is an exact variant matching all nextAttrs
    const exactMatch = variants.find((v) => {
      if (!Array.isArray(v.attributes)) return false;
      return attributeGroups.every((group) => {
        const chosen = nextAttrs[group.name];
        if (!chosen) return true;
        return v.attributes.some((a) => {
          const name = a.name || a.code || a.attribute_name;
          const val = a.value || a.attribute_value;
          return name === group.name && attributeMatchesValue(val, chosen);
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
        return name === attrName && attributeMatchesValue(val, attrValue);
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
          if (name && nextAttrs[name] && attributeMatchesValue(val, nextAttrs[name])) {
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
          if (name === attrName) {
            syncedAttrs[name] = String(attrValue);
          } else if (nextAttrs[name] && attributeMatchesValue(val, nextAttrs[name])) {
            syncedAttrs[name] = String(nextAttrs[name]);
          } else {
            const parts = splitAttributeValues(val);
            if (parts.length > 0) syncedAttrs[name] = parts[0];
          }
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

  const buildCartPayload = () => {
    const attrEntries = Object.entries(selectedAttributes);
    const attrSummary = attrEntries.length > 0
      ? attrEntries.map(([k, v]) => `${k}: ${v}`).join(' / ')
      : '';

    const selectedFinish = hasLegacyVariantTypes
      ? primaryType.options.find((o) => o.id === activeFinishId)
      : null;
    const selectedSecondary = hasLegacyVariantTypes
      ? secondaryType.options.find((o) => o.id === activeSecondaryId)
      : null;

    const rawVariantName =
      selectedVariant?.variantName ||
      selectedVariant?.variant_name ||
      selectedVariant?.name ||
      selectedVariant?.sku ||
      '';

    const variantName = hasVariants
      ? (rawVariantName || attrSummary || '')
      : (hasLegacyVariantTypes
        ? (selectedFinish?.name || attrSummary || '')
        : (product?.variant_name || ''));

    const variantDescription = hasVariants
      ? (attrSummary || rawVariantName || '')
      : (hasLegacyVariantTypes
        ? (attrSummary || selectedFinish?.label || selectedFinish?.name || '')
        : '');

    const variantId = hasVariants
      ? (selectedVariant?.id || selectedVariant?.sku || rawVariantName || null)
      : (hasLegacyVariantTypes ? activeFinishId : null);

    const variantThumbnail =
      (Array.isArray(selectedVariant?.images) && selectedVariant.images[0]) ||
      selectedVariant?.image_url ||
      selectedVariant?.thumbnail ||
      (hasLegacyVariantTypes ? selectedFinish?.image : null) ||
      product?.thumbnail ||
      (Array.isArray(product?.images) &&
        (product.images[0]?.url ||
          product.images[0]?.imageUrl ||
          product.images[0]?.image_url ||
          product.images[0])) ||
      null;

    const resolvedSku =
      selectedVariant?.sku ||
      product?.sku ||
      (Array.isArray(variants) && variants[0]?.sku) ||
      undefined;

    return {
      productPayload: {
        ...product,
        display_price: price,
        price,
        sku: resolvedSku,
      },
      optionsPayload: {
        selectedFinish,
        selectedSecondary,
        variantName,
        variantId,
        variantDescription,
        thumbnail: variantThumbnail,
        price,
        sku: resolvedSku,
        stock: displayStock,
      },
    };
  };

  const [showAddedOverlay, setShowAddedOverlay] = useState(false);
  const [showMobileCartSheet, setShowMobileCartSheet] = useState(false);
  const addedTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!showMobileCartSheet) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setShowMobileCartSheet(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showMobileCartSheet]);

  const executeAddToCart = () => {
    if (isSellerMode || isOutOfStock) return;
    const { productPayload, optionsPayload } = buildCartPayload();
    addToCart(productPayload, clampedQuantity, optionsPayload);
    setShowMobileCartSheet(false);
    setShowAddedOverlay(true);
    if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    addedTimerRef.current = setTimeout(() => {
      setShowAddedOverlay(false);
    }, 1500);
  };

  const handleAddToCart = (e) => {
    e?.preventDefault();
    if (isSellerMode || isOutOfStock) return;
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 640;
    if (isMobileViewport && !showMobileCartSheet) {
      setShowMobileCartSheet(true);
      return;
    }
    executeAddToCart();
  };

  const handleBuyNow = async (e) => {
    e?.preventDefault();
    if (isSellerMode || isOutOfStock) return;
    const { productPayload, optionsPayload } = buildCartPayload();
    await buyNowSingleProduct(productPayload, clampedQuantity, optionsPayload);
    if (window.nexusNavigate) {
      window.nexusNavigate('/checkout');
    } else {
      window.history.pushState({}, '', '/checkout');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const [fetchedReviewSummary, setFetchedReviewSummary] = useState(null);
  const [fetchedSalesStats, setFetchedSalesStats] = useState(null);

  useEffect(() => {
    let isCancelled = false;
    const pId = product?.id;
    if (isTestEnv || !pId || !isUuid(String(pId))) return;

    getProductSalesStatsQueued(pId)
      .then((stats) => {
        if (!isCancelled && stats) {
          setFetchedSalesStats(stats);
        }
      })
      .catch(() => {});

    return () => {
      isCancelled = true;
    };
  }, [product?.id]);

  useEffect(() => {
    let isCancelled = false;
    const pId = product?.id;
    if (isTestEnv || !pId || !isUuid(String(pId)) || preloadedReviewSummary) return;

    getProductReviewSummary(pId)
      .then((res) => {
        if (!isCancelled && res) {
          setFetchedReviewSummary(res);
        }
      })
      .catch(() => {});

    return () => {
      isCancelled = true;
    };
  }, [product?.id, preloadedReviewSummary]);

  const realReviews = useMemo(() => {
    if (typeof window === 'undefined' || !product?.id) return [];
    try {
      const stored = JSON.parse(localStorage.getItem('nexus_product_reviews') || '[]');
      return stored.filter((r) => r.productId === product.id || r.product_id === product.id);
    } catch {
      return [];
    }
  }, [product]);

  const activeReviewSummary = preloadedReviewSummary || fetchedReviewSummary;

  const reviewCount = useMemo(() => {
    const apiTotal = Number(activeReviewSummary?.totalReviews ?? 0);
    const raw = Number(
      product?.review_count ??
      product?.reviews_count ??
      product?.reviewsCount ??
      product?.totalReviews ??
      product?.total_reviews ??
      0
    );
    return Math.max(apiTotal, raw, realReviews.length);
  }, [activeReviewSummary?.totalReviews, product, realReviews]);

  const ratingNum = useMemo(() => {
    if (activeReviewSummary && Number(activeReviewSummary.totalReviews) > 0) {
      return Number(activeReviewSummary.averageRating || 0);
    }
    const productRating = Number(
      product?.rating ??
      product?.averageRating ??
      product?.average_rating ??
      0
    );
    if (productRating > 0) {
      return productRating;
    }
    if (realReviews.length > 0) {
      const sum = realReviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
      return sum / realReviews.length;
    }
    return 0;
  }, [activeReviewSummary, product, realReviews]);

  const ratingDisplay = useMemo(() => {
    return formatRatingNoRound(ratingNum);
  }, [ratingNum]);

  const soldCount = useMemo(() => {
    const apiSold = Number(fetchedSalesStats?.soldQuantity ?? 0);
    const rawSold = Number(product?.sold_count ?? product?.sales_count ?? product?.salesCount ?? product?.sold ?? 0);
    return Math.max(apiSold, rawSold);
  }, [fetchedSalesStats?.soldQuantity, product]);

  const sheetThumbnail =
    (Array.isArray(selectedVariant?.images) && selectedVariant.images[0]) ||
    selectedVariant?.image_url ||
    selectedVariant?.thumbnail ||
    product?.thumbnail ||
    (Array.isArray(product?.images) &&
      (product.images[0]?.url ||
        product.images[0]?.imageUrl ||
        product.images[0]?.image_url ||
        product.images[0])) ||
    null;

  const renderVariantSelectors = (testIdPrefix = '') => (
    <>
      {/* Case 1: Dynamic variants attribute groups */}
      {attributeGroups.length > 0 && (
        <div className="space-y-3.5">
          {attributeGroups.map((group, groupIndex) => {
            const currentVal = selectedAttributes[group.name];
            const isColor = isColorGroup(group.name);
            const primaryGroupName = attributeGroups[0]?.name;
            const primaryChosenVal = primaryGroupName ? selectedAttributes[primaryGroupName] : null;

            const isOptionOutOfStock = (optionVal) => {
              if (!hasVariants) return false;
              const matchesAttr = (v, attrName, targetVal) =>
                Array.isArray(v.attributes) &&
                v.attributes.some((a) => {
                  const n = a.name || a.code || a.attribute_name;
                  const valStr = a.value || a.attribute_value;
                  return n === attrName && attributeMatchesValue(valStr, targetVal);
                });

              if (groupIndex > 0 && primaryGroupName && primaryChosenVal) {
                const comboMatches = variants.filter(
                  (v) => matchesAttr(v, primaryGroupName, primaryChosenVal) && matchesAttr(v, group.name, optionVal)
                );
                if (comboMatches.length > 0) {
                  return comboMatches.every((v) => isVariantOutOfStock(v));
                }
              }

              const directMatches = variants.filter((v) => matchesAttr(v, group.name, optionVal));
              return directMatches.length > 0 && directMatches.every((v) => isVariantOutOfStock(v));
            };

            return (
              <div
                key={group.name}
                data-testid={`${testIdPrefix}variant-group-${group.name}`}
                className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4 py-1"
              >
                {/* Left Label: Color / Size */}
                <div className="sm:w-24 shrink-0 text-sm text-[#757575] font-normal pt-2">
                  <span>{formatAttributeLabel(group.name)}</span>
                </div>

                {/* Options List */}
                <div className="flex-1 flex flex-wrap gap-2 sm:gap-2.5 items-center">
                  {group.values.map((val) => {
                    const optionOos = isOptionOutOfStock(val);
                    const isSelected = !optionOos && currentVal === val;
                    const thumbnail = isColor
                      ? getThumbnailForColor(group.name, val, variants, product?.thumbnail)
                      : null;

                    if (isColor) {
                      return (
                        <button
                          key={val}
                          type="button"
                          disabled={optionOos}
                          aria-disabled={optionOos}
                          title={optionOos ? 'Phân loại này đã hết hàng' : undefined}
                          onClick={() => {
                            if (optionOos) return;
                            handleSelectAttribute(group.name, val);
                          }}
                          className={`group relative overflow-hidden flex items-center gap-2 px-3 py-1.5 sm:py-2 rounded-md border text-xs sm:text-sm font-normal transition-all focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 ${
                            optionOos
                              ? 'bg-neutral-100 border-neutral-200 text-neutral-400 opacity-60 cursor-not-allowed line-through'
                              : isSelected
                                ? 'cursor-pointer bg-white border-[#E46E2E] text-[#E46E2E] shadow-2xs'
                                : 'cursor-pointer bg-white border-[#E5E5E0] text-[#222222] hover:border-[#E46E2E]/60'
                          }`}
                        >
                          {thumbnail?.type === 'image' && thumbnail?.src ? (
                            <img
                              src={thumbnail.src}
                              alt=""
                              aria-hidden="true"
                              className="w-5 h-6 sm:w-6 sm:h-7 object-cover rounded-xs border border-neutral-100"
                              loading="lazy"
                              decoding="async"
                            />
                          ) : thumbnail?.color ? (
                            <span
                              aria-hidden="true"
                              className="w-4 h-4 rounded-full border border-black/15 shadow-2xs shrink-0 inline-block"
                              style={{ backgroundColor: thumbnail.color }}
                            />
                          ) : null}

                          <span className="font-normal select-none">{val}</span>
                          {isSelected && <SelectionCornerBadge />}
                        </button>
                      );
                    }

                    return (
                      <button
                        key={val}
                        type="button"
                        disabled={optionOos}
                        aria-disabled={optionOos}
                        title={optionOos ? 'Phân loại này đã hết hàng' : undefined}
                        onClick={() => {
                          if (optionOos) return;
                          handleSelectAttribute(group.name, val);
                        }}
                        className={`relative overflow-hidden min-w-[50px] sm:min-w-[58px] h-9 sm:h-10 px-4 py-2 flex items-center justify-center rounded-md border text-xs sm:text-sm transition-all focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 ${
                          optionOos
                            ? 'bg-neutral-100 border-neutral-200 text-neutral-400 opacity-60 cursor-not-allowed line-through'
                            : isSelected
                              ? 'cursor-pointer bg-white border-[#E46E2E] text-[#E46E2E] font-medium shadow-2xs'
                              : 'cursor-pointer bg-white border-[#E5E5E0] text-[#222222] hover:border-[#E46E2E]/60'
                        }`}
                      >
                        <span className="select-none">{val}</span>
                        {isSelected && <SelectionCornerBadge />}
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
            Phân loại / Tùy chọn:{' '}
            <strong className="text-ink font-semibold">
              {selectedVariant?.variantName || selectedVariant?.variant_name || selectedVariant?.sku}
            </strong>
          </div>
          <div className="flex flex-wrap gap-2">
            {product.variants.map((v) => {
              const variantOos = isVariantOutOfStock(v);
              const isSelected = !variantOos && (selectedVariant?.id || selectedVariant?.sku) === (v.id || v.sku);
              return (
                <button
                  key={v.id || v.sku}
                  type="button"
                  disabled={variantOos}
                  aria-disabled={variantOos}
                  title={variantOos ? 'Phân loại này đã hết hàng' : undefined}
                  onClick={() => {
                    if (variantOos) return;
                    setDirectVariantId(v.id || v.sku);
                    if (onSelectVariant) onSelectVariant(v);
                  }}
                  className={`relative overflow-hidden px-3.5 py-2 rounded text-xs font-semibold transition-all flex items-center gap-1.5 border ${
                    variantOos
                      ? 'bg-neutral-100 border-neutral-200 text-neutral-400 opacity-60 cursor-not-allowed line-through'
                      : isSelected
                        ? 'cursor-pointer bg-white border-[#E46E2E] text-[#E46E2E] shadow-2xs'
                        : 'cursor-pointer bg-white border-[#E5E5E0] text-[#222222] hover:border-[#E46E2E]/60'
                  }`}
                >
                  <span>{v.variantName || v.variant_name || v.sku}</span>
                  {isSelected && <SelectionCornerBadge />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Case 3: Legacy product fallback using variant_types */}
      {hasLegacyVariantTypes && (
        <>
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
                    className={`relative overflow-hidden flex items-center gap-2 px-3 py-2 rounded text-left transition-all cursor-pointer bg-white border ${isSelected
                        ? 'border-[#E46E2E] text-[#E46E2E] ring-1 ring-[#E46E2E]/20 shadow-xs'
                        : 'border-[#E5E5E0] text-[#222222] hover:border-[#E46E2E]/60'
                      }`}
                  >
                    <span
                      className="w-4 h-4 rounded-full border border-black/20 flex items-center justify-center shrink-0"
                      style={{ backgroundColor: f.color }}
                    />
                    <span className="text-xs font-semibold truncate">{f.name}</span>
                    {isSelected && <SelectionCornerBadge />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-2.5">
              <span className="text-secondary">{secondaryType.name}:</span>
              {secondaryType.guide_label && (
                <a
                  href={secondaryType.guide_link || '#guide'}
                  className="text-[11px] text-[#E46E2E] font-semibold hover:underline"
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
                    className={`relative overflow-hidden px-3 py-2.5 rounded text-xs flex flex-col items-center justify-center text-center transition-all cursor-pointer bg-white border ${isSelected
                        ? 'border-[#E46E2E] text-[#E46E2E] font-semibold shadow-xs'
                        : 'border-[#E5E5E0] text-[#71717A] hover:text-[#222222] hover:border-[#E46E2E]/60'
                      }`}
                  >
                    <span className="font-semibold">{c.name}</span>
                    <span className="text-[10px] opacity-80 mt-0.5 truncate max-w-full">{c.note}</span>
                    {isSelected && <SelectionCornerBadge />}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </>
  );

  const renderQuantityRow = ({ forceVisible = false } = {}) => {
    if (isProductOwner) return null;
    return (
      <div className={`${forceVisible ? 'flex' : 'hidden sm:flex'} items-center gap-3 sm:gap-4 pt-1 flex-wrap`}>
        <span className="text-xs sm:text-sm font-medium text-secondary shrink-0">
          Số lượng
        </span>

        <div className="flex items-center border border-[#E5E5E0] bg-white rounded-xl p-1 shadow-2xs shrink-0">
          <button
            type="button"
            disabled={quantity <= 1 || isOutOfStock}
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-ink hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
            aria-label="Giảm số lượng"
          >
            <span className="material-symbols-outlined text-[16px]">remove</span>
          </button>
          <span className="w-10 text-center text-sm font-bold text-ink tabular-nums">
            {isOutOfStock ? 0 : clampedQuantity}
          </span>
          <button
            type="button"
            disabled={isOutOfStock || clampedQuantity >= maxStock}
            onClick={() => setQuantity((q) => Math.min(Math.max(1, q) + 1, maxStock))}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-ink hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
            aria-label="Tăng số lượng"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
          </button>
        </div>

        {inventory.loading ? (
          <div className="flex items-center gap-1.5 text-xs text-secondary bg-surface px-3 py-1.5 rounded-xl border border-line">
            <span className="material-symbols-outlined text-[16px] animate-spin">sync</span>
            <span>Đang kiểm tra tồn kho...</span>
          </div>
        ) : isOutOfStock ? (
          <div className="flex items-center gap-1 text-xs sm:text-sm font-semibold text-rose-600">
            <span className="material-symbols-outlined text-[16px] text-rose-600">remove_shopping_cart</span>
            <span>Hết hàng</span>
          </div>
        ) : (displayStock !== null && displayStock <= 10 && displayStock > 0) ? (
          <div className="flex items-center gap-1 text-xs sm:text-sm font-semibold text-red-600">
            <span className="material-symbols-outlined text-[16px] text-red-600">local_fire_department</span>
            <span>
              Chỉ còn {displayStock} sản phẩm trong kho
            </span>
          </div>
        ) : (displayStock !== null && displayStock > 10) ? (
          <span className="text-xs text-secondary font-medium">
            {displayStock} sản phẩm có sẵn
          </span>
        ) : null}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      {showAddedOverlay && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none select-none"
        >
          <style>{`
            @keyframes nexusAddedPop {
              0% { opacity: 0; transform: scale(0.85); }
              20% { opacity: 1; transform: scale(1.03); }
              100% { opacity: 1; transform: scale(1); }
            }
            @keyframes nexusCheckDraw {
              0% { stroke-dashoffset: 36; }
              100% { stroke-dashoffset: 0; }
            }
          `}</style>
          <div
            className="flex flex-col items-center justify-center rounded-2xl bg-neutral-900/80 backdrop-blur-xs px-7 py-6 shadow-xl"
            style={{ animation: 'nexusAddedPop 0.25s ease-out forwards' }}
          >
            <div className="w-14 h-14 rounded-full bg-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-500/30">
              <svg
                className="w-8 h-8 text-white"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path
                  d="M5 13l4 4L19 7"
                  strokeDasharray="36"
                  strokeDashoffset="36"
                  style={{ animation: 'nexusCheckDraw 0.35s ease-out 0.1s forwards' }}
                />
              </svg>
            </div>
            <p className="mt-3 text-sm font-semibold text-white tracking-wide">
              Đã thêm vào giỏ hàng
            </p>
          </div>
        </div>
      )}
      {/* Category & Title Block */}
      <div>
        {product?.category?.name && (
          <a
            href={toCategoryPath(product?.category || product?.category?.name)}
            onClick={(e) => {
              e.preventDefault();
              const target = toCategoryPath(product?.category || product?.category?.name);
              if (window.nexusNavigate) {
                window.nexusNavigate(target);
              } else {
                window.history.pushState({}, '', target);
                window.dispatchEvent(new PopStateEvent('popstate'));
              }
            }}
            className="text-[11px] font-bold tracking-wider text-[#E46E2E] hover:underline uppercase inline-block cursor-pointer transition-colors"
          >
            {product.category.name}
          </a>
        )}
        <h1
          className="text-2xl sm:text-3xl font-bold text-[#1B1C1A] tracking-[-0.02em] mt-2 leading-[1.2] font-sans [text-wrap:balance] break-words"
          style={{ textWrap: 'balance' }}
        >
          {preventWidow(product?.name || '')}
        </h1>

        {/* Rating, Reviews & Sold Count - Positioned directly above Price */}
        <div className="flex flex-wrap items-center gap-2 mt-2.5">
          {reviewCount > 0 ? (
            <div className="flex items-center gap-1">
              <span className="text-sm font-bold text-ink underline decoration-1 underline-offset-2">
                {ratingDisplay}
              </span>
              <div className="flex items-center gap-0.5 text-[#FFB800]">
                {[1, 2, 3, 4, 5].map((starIdx) => {
                  if (starIdx <= Math.floor(ratingNum)) {
                    return (
                      <span key={starIdx} className="material-symbols-outlined text-[16px] fill">
                        star
                      </span>
                    );
                  } else if (starIdx === Math.ceil(ratingNum) && ratingNum % 1 !== 0) {
                    return (
                      <span key={starIdx} className="material-symbols-outlined text-[16px] fill">
                        star_half
                      </span>
                    );
                  } else {
                    return (
                      <span key={starIdx} className="material-symbols-outlined text-[16px] text-neutral-300">
                        star
                      </span>
                    );
                  }
                })}
              </div>
              <a
                href="#reviews"
                className="text-xs sm:text-sm text-secondary hover:text-ink transition-colors ml-0.5"
              >
                ({reviewCount})
              </a>
            </div>
          ) : (
            <div className="flex items-center gap-1 text-xs text-secondary">
              <span className="material-symbols-outlined text-[15px] text-neutral-400">rate_review</span>
              <span>Chưa có đánh giá</span>
            </div>
          )}

          <span className="text-neutral-300">|</span>

          <span className="text-xs sm:text-sm text-secondary font-medium">
            {soldCount > 0 ? `Đã bán ${soldCount}` : 'Sản phẩm mới'}
          </span>

          {product?.badge && (
            <>
              <span className="text-neutral-300">|</span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-surface border border-line text-secondary">
                {product.badge}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Pricing & Inventory Section */}
      <div className="bg-white border border-[#EAE5DC] rounded-2xl p-4 sm:p-6 shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col gap-2.5">
        <div className="flex flex-col gap-2">
          {/* Official Price on its own single row */}
          <span className="text-2xl sm:text-3xl font-extrabold text-[#1B1C1A] tracking-tight tabular-nums leading-tight whitespace-nowrap">
            {price.toLocaleString('vi-VN')} {currency}
          </span>

          {/* Strikethrough original price + savings pill aligned horizontally */}
          {(originalPrice > price || discountPercent > 0) && (
            <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
              {originalPrice > price && (
                <span className="text-xs sm:text-sm text-secondary line-through tabular-nums">
                  {originalPrice.toLocaleString('vi-VN')} {currency}
                </span>
              )}
              {discountPercent > 0 && (
                <span className="inline-flex items-center px-2.5 py-0.5 bg-[#FFF3EC] text-[#C2410C] border border-[#FDBA74]/60 text-[11px] sm:text-xs font-semibold rounded-full tabular-nums">
                  Tiết kiệm {discountAmount.toLocaleString('vi-VN')} {currency} ({discountPercent}%)
                </span>
              )}
            </div>
          )}
        </div>

        {/* Product Location / Address from real data only */}
        {productAddress && (
          <div className="flex items-center gap-2 pt-2 border-t border-line/80 text-xs text-secondary">
            <span className="material-symbols-outlined text-[16px] text-[#E46E2E]">location_on</span>
            <span>
              Địa điểm: <strong className="text-ink font-medium">{productAddress}</strong>
            </span>
          </div>
        )}
      </div>

      {/* Seller Listing Metrics (Owner Only) */}
      {isProductOwner && (
        <div className="bg-white border border-line rounded-xl p-3.5 shadow-xs grid grid-cols-2 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,0.85fr)_minmax(0,0.85fr)_minmax(0,1.2fr)] gap-2.5">
          <div className="bg-surface/60 rounded-lg p-2.5 border border-line/60 min-w-0">
            <span className="text-[11px] font-medium text-secondary uppercase tracking-wider block">
              Mã SKU
            </span>
            <span
              title={selectedVariant?.sku || product?.sku || 'N/A'}
              className="text-xs font-bold text-ink font-mono break-all leading-snug block mt-0.5"
            >
              {selectedVariant?.sku || product?.sku || 'N/A'}
            </span>
          </div>
          <div className="bg-surface/60 rounded-lg p-2.5 border border-line/60 min-w-0">
            <span className="text-[11px] font-medium text-secondary uppercase tracking-wider block">
              Tình trạng
            </span>
            <span className="text-xs sm:text-[13px] font-bold text-ink whitespace-nowrap block mt-0.5">
              {product?.condition === 'NEW' || !product?.condition ? 'Mới 100%' : product.condition}
            </span>
          </div>
          <div className="bg-surface/60 rounded-lg p-2.5 border border-line/60 min-w-0">
            <span className="text-[11px] font-medium text-secondary uppercase tracking-wider block">
              Phân loại
            </span>
            <span className="text-xs sm:text-[13px] font-bold text-ink whitespace-nowrap block mt-0.5">
              {variants.length > 0 ? `${variants.length} phân loại` : 'Tiêu chuẩn'}
            </span>
          </div>
          <div className="bg-surface/60 rounded-lg p-2.5 border border-line/60 min-w-0">
            <span className="text-[11px] font-medium text-secondary uppercase tracking-wider block">
              Kho hàng
            </span>
            {inventory.loading ? (
              <span className="text-xs font-semibold text-secondary whitespace-nowrap block mt-0.5">Đang kiểm tra...</span>
            ) : isOutOfStock ? (
              <span className="text-xs sm:text-[13px] font-bold text-rose-600 whitespace-nowrap block mt-0.5">Hết hàng</span>
            ) : displayStock !== null ? (
              <span className="text-xs sm:text-[13px] font-bold text-emerald-700 whitespace-nowrap block mt-0.5">
                {`Còn ${displayStock} sản phẩm`}
              </span>
            ) : (
              <span className="text-xs sm:text-[13px] font-bold text-ink whitespace-nowrap block mt-0.5">
                Đang bán
              </span>
            )}
          </div>
        </div>
      )}

      {/* Configuration Options */}
      <div className="space-y-4 pt-1">
        {renderVariantSelectors()}

        {/* Shipping & Promotions (Buyer View) */}
        {!isProductOwner && (
          <ProductShippingAndPromotions />
        )}

        {/* Quantity & Stock Notice (Buyer Only - Hidden on Mobile until Add to Cart) */}
        {renderQuantityRow()}

        {/* CTAs */}
        <div className="pt-2">
          {isProductOwner ? (
            <div className="w-full bg-[#FFF8F5] border border-[#E46E2E]/25 rounded-2xl p-4 sm:p-5 space-y-3 font-sans shadow-2xs">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E46E2E]/10 text-[#E46E2E] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]">storefront</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-[#E46E2E] uppercase tracking-wider">
                      Sản phẩm của bạn
                    </span>
                    <span className="text-[10px] font-semibold bg-white border border-[#E46E2E]/20 text-[#E46E2E] px-2 py-0.5 rounded-full">
                      Chủ sở hữu
                    </span>
                  </div>
                  <p className="text-xs text-[#71717A] mt-1 leading-relaxed">
                    Đây là sản phẩm do bạn đăng bán. Bạn không thể tự mua sản phẩm của chính mình.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                {isProductOwner ? (
                  <button
                    type="button"
                    onClick={handleEditProduct}
                    className="flex-1 h-11 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer active:scale-[0.99]"
                  >
                    <span className="material-symbols-outlined text-[18px]">edit_note</span>
                    <span>Chỉnh sửa sản phẩm</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleManageProducts}
                    className="flex-1 h-11 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer active:scale-[0.99]"
                  >
                    <span className="material-symbols-outlined text-[18px]">dashboard</span>
                    <span>Kênh Người bán</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleBackToProducts}
                  className="h-11 px-4 rounded-xl border border-[#E5E5E0] bg-white hover:bg-neutral-50 text-[#222222] text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                  <span>Quay lại Sản phẩm</span>
                </button>
              </div>
            </div>
          ) : isOutOfStock ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
              <button
                type="button"
                disabled
                className="w-full py-3.5 px-4 rounded-xl bg-neutral-200 text-neutral-400 font-semibold cursor-not-allowed flex items-center justify-center gap-2 text-sm shadow-none"
              >
                <span className="material-symbols-outlined text-[20px]">block</span>
                <span>Hết hàng</span>
              </button>

              <button
                type="button"
                disabled
                className="w-full bg-neutral-100 text-neutral-400 font-semibold py-3.5 px-4 rounded-xl cursor-not-allowed flex items-center justify-center gap-2 text-sm border border-neutral-200 shadow-none"
              >
                <span className="material-symbols-outlined text-[18px]">lock</span>
                <span>Tạm thời hết hàng</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 w-full">
              <button
                type="button"
                onClick={handleAddToCart}
                className="w-full min-h-[48px] bg-white hover:bg-[#FFF8F5] hover:-translate-y-px active:translate-y-0 active:scale-[0.99] border-2 border-[#E46E2E] text-[#E46E2E] font-bold py-3 px-2 sm:px-6 rounded-xl transition-all duration-150 flex items-center justify-center gap-2 text-xs sm:text-sm tracking-wide cursor-pointer shadow-xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-2"
              >
                <span className="material-symbols-outlined text-[18px] sm:text-[20px] fill shrink-0">
                  shopping_bag
                </span>
                <span className="whitespace-nowrap">Thêm vào giỏ hàng</span>
              </button>

              <button
                type="button"
                onClick={handleBuyNow}
                className="w-full min-h-[48px] py-3 px-2 sm:px-6 rounded-xl shadow-sm hover:shadow hover:-translate-y-px active:translate-y-0 transition-all duration-150 flex items-center justify-center gap-2 text-xs sm:text-sm tracking-wide cursor-pointer font-bold bg-[#E46E2E] hover:bg-[#ce5e20] active:scale-[0.99] text-white focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-2 whitespace-nowrap"
              >
                <span>Mua ngay</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Add-to-Cart Variant & Quantity Bottom Sheet */}
      {showMobileCartSheet && !isProductOwner && (
        <div
          className="sm:hidden fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[1px]"
          onClick={() => setShowMobileCartSheet(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Chọn phân loại và số lượng"
        >
          <div
            className="w-full max-h-[85vh] overflow-y-auto bg-white rounded-t-2xl p-5 pb-6 shadow-2xl space-y-4 animate-[nexusAddedPop_0.18s_ease-out]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sheet Header: Thumbnail + Price + Close */}
            <div className="flex items-start gap-3.5 pb-3 border-b border-line">
              {sheetThumbnail && (
                <img
                  src={sheetThumbnail}
                  alt={product?.name || 'Sản phẩm'}
                  className="w-18 h-18 rounded-xl object-cover border border-line bg-surface shrink-0"
                />
              )}
              <div className="flex-1 min-w-0">
                <p className="text-lg font-extrabold text-[#E46E2E] tabular-nums">
                  {price.toLocaleString('vi-VN')} {currency}
                </p>
                {displayStock !== null && (
                  <p className="text-xs text-secondary mt-0.5">
                    Kho: {displayStock} sản phẩm
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowMobileCartSheet(false)}
                aria-label="Đóng"
                className="w-9 h-9 -mr-1 -mt-1 flex items-center justify-center rounded-full text-secondary hover:text-ink hover:bg-neutral-100 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {/* Variants (if any) */}
            {renderVariantSelectors('mobile-sheet-')}

            {/* Quantity */}
            <div className="pt-2 border-t border-line">
              {renderQuantityRow({ forceVisible: true })}
            </div>

            {/* Confirm Add to Cart */}
            <button
              type="button"
              disabled={isOutOfStock}
              onClick={executeAddToCart}
              className="w-full min-h-[48px] rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] disabled:bg-neutral-200 disabled:text-neutral-400 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px] fill">shopping_bag</span>
              <span>{isOutOfStock ? 'Hết hàng' : 'Xác nhận thêm vào giỏ hàng'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
