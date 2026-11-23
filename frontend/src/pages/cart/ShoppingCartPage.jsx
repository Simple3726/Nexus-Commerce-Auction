import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { CartItemsList } from '../../components/cart/CartItemsList';
import { VoucherDropdownSelector } from '../../components/cart/VoucherDropdownSelector';
import { ShoppingCartSkeleton } from '../../components/ui';
import { calculateVoucherDiscount, findVoucherByCode } from '../../utils/vouchers';
import {
  getCartItems,
  getCartItemKey,
  getUnselectedCartKeys,
  saveUnselectedCartKeys,
  saveCheckoutSelection,
  loadCartFromServer,
  updateCartQuantity,
  removeCartItem,
  removeCartItems,
  clearCart,
} from '../../utils/cart';
import { getAccessToken } from '../../api/client';
import { syncLocalCartToBackend, isValidUuid } from '../../api/commerce';
import { getAddresses } from '../../api/user';
import { getShippingProvinces } from '../../api/shipping';
import { getFulfillmentInventory } from '../../api/seller/products';
import { getProductById } from '../../api/catalog';
import { getPublicUserProfile } from '../../api/user';
import { resolveSellerInfo, cacheSellerProfile } from '../../utils/seller';
import { formatVND } from '../../utils/currency';
import {
  useDispatch,
  useStore,
  isCacheFresh,
  isTestEnvironment,
  selectCartStockMap,
  syncCartFromStorage,
  mergeCartStockMap,
  SHIPPING_ADDRESSES_TTL_MS,
  SHIPPING_GEO_TTL_MS,
  selectCachedSavedAddresses,
  setSavedAddressesCache,
  selectCachedProvinces,
  setProvincesCache,
} from '../../store';

export const ShoppingCartPage = () => {
  const dispatch = useDispatch();
  const reduxStore = useStore();

  // Cart items: rendered instantly from the local cache, then replaced by the database cart
  const [items, setItems] = useState(() => getCartItems());
  const [unselectedKeys, setUnselectedKeys] = useState(() => getUnselectedCartKeys());
  const [isLoadingCart, setIsLoadingCart] = useState(
    () =>
      Boolean(getAccessToken()) &&
      !isCacheFresh(reduxStore?.getState()?.cart?.serverLoadedAt, 120000)
  );
  const [isProceedingToCheckout, setIsProceedingToCheckout] = useState(false);
  const [stockByItemKey, setStockByItemKey] = useState(
    () => selectCartStockMap(reduxStore?.getState()) || {}
  );
  const [storeNameBySellerId, setStoreNameBySellerId] = useState({});

  // Listen for storage / cart update events across components/tabs
  useEffect(() => {
    const handleCartSync = () => {
      const next = getCartItems();
      setItems(next);
      dispatch(syncCartFromStorage(next));
    };
    window.addEventListener('nexus_cart_updated', handleCartSync);
    window.addEventListener('storage', handleCartSync);
    return () => {
      window.removeEventListener('nexus_cart_updated', handleCartSync);
      window.removeEventListener('storage', handleCartSync);
    };
  }, [dispatch]);

  // Load the buyer's cart from commerce-service (GET /api/v1/cart) when authenticated
  useEffect(() => {
    let active = true;
    if (!getAccessToken()) return () => { active = false; };

    loadCartFromServer()
      .then((serverItems) => {
        if (active) {
          setItems(serverItems);
          dispatch(syncCartFromStorage(serverItems));
        }
      })
      .catch(() => {
        // Keep the locally cached cart if the backend cannot be reached
      })
      .finally(() => {
        if (active) setIsLoadingCart(false);
      });

    return () => {
      active = false;
    };
  }, [dispatch]);

  // Warm up shipping addresses and GHN master data in the background while viewing the cart
  useEffect(() => {
    if (isTestEnvironment() || !getAccessToken()) return;
    let active = true;
    const state = reduxStore?.getState();
    const cachedAddrEntry = selectCachedSavedAddresses(state);
    if (!cachedAddrEntry || !isCacheFresh(cachedAddrEntry.loadedAt, SHIPPING_ADDRESSES_TTL_MS)) {
      getAddresses(false)
        .then((list) => {
          if (active && Array.isArray(list) && list.length > 0) {
            dispatch(setSavedAddressesCache(list));
          }
        })
        .catch(() => {});
    }
    const cachedProvEntry = selectCachedProvinces(state);
    if (!cachedProvEntry || !isCacheFresh(cachedProvEntry.loadedAt, SHIPPING_GEO_TTL_MS)) {
      getShippingProvinces()
        .then((provs) => {
          if (active && Array.isArray(provs) && provs.length > 0) {
            dispatch(setProvincesCache(provs));
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [dispatch, reduxStore]);

  // Fetch real-time inventory only for cart items not yet cached in stockByItemKey
  useEffect(() => {
    let active = true;
    const targets = items
      .filter((item) => !item?.isAuction)
      .map((item) => {
        const realSku =
          item.sku && !/^NX-[0-9A-F]{8}$/i.test(String(item.sku).trim()) ? item.sku : null;
        return {
          itemKey: getCartItemKey(item) || item.cartItemId || String(item.id || ''),
          lookupKey: item.variantId || item.skuId || realSku || item.id,
          productId: item.id,
          variantId: item.variantId || item.skuId || null,
          sku: realSku,
          fallbackStock:
            item.stock_quantity ??
            item.quantity_available ??
            item.available_quantity ??
            item.stock ??
            null,
        };
      })
      .filter((entry) => entry.itemKey && entry.lookupKey && !stockByItemKey[entry.itemKey]);

    if (targets.length === 0) {
      return () => {
        active = false;
      };
    }

    Promise.allSettled(
      targets.map(async ({ itemKey, lookupKey, productId, variantId, sku, fallbackStock }) => {
        let inv = await getFulfillmentInventory(lookupKey, fallbackStock);
        if (productId) {
          try {
            const product = await getProductById(productId);
            if (product) {
              const variants = Array.isArray(product?.variants) ? product.variants : [];
              const matchedVariant = variants.find(
                (v) =>
                  (variantId && String(v.id) === String(variantId)) ||
                  (sku && v.sku && String(v.sku) === String(sku))
              );
              const catalogStock =
                matchedVariant?.stock_quantity ??
                matchedVariant?.quantity_available ??
                matchedVariant?.available_quantity ??
                matchedVariant?.stock ??
                matchedVariant?.initialStock ??
                matchedVariant?.quantity ??
                product?.stock_quantity ??
                product?.quantity_available ??
                product?.available_quantity ??
                product?.stock ??
                null;
              const isCatalogOut =
                product?.status === 'OUT_OF_STOCK' ||
                matchedVariant?.status === 'OUT_OF_STOCK' ||
                (catalogStock !== null && catalogStock !== undefined && !isNaN(Number(catalogStock)) && Number(catalogStock) <= 0);

              if (isCatalogOut) {
                inv = {
                  ...inv,
                  quantity_available: 0,
                  status: 'OUT_OF_STOCK',
                };
              } else if (
                (inv?.quantity_available === null || inv?.quantity_available === undefined) &&
                catalogStock !== null &&
                catalogStock !== undefined &&
                !isNaN(Number(catalogStock))
              ) {
                const qtyNum = Math.max(0, Number(catalogStock));
                inv = {
                  ...inv,
                  quantity_available: qtyNum,
                  status: qtyNum === 0 ? 'OUT_OF_STOCK' : 'IN_STOCK',
                };
              }
            }
          } catch {
            // keep existing inv
          }
        }
        return { itemKey, inv };
      })
    ).then((results) => {
      if (!active) return;
      const nextMap = {};
      results.forEach((res) => {
        if (res.status === 'fulfilled' && res.value?.inv) {
          nextMap[res.value.itemKey] = res.value.inv;
        }
      });
      if (Object.keys(nextMap).length > 0) {
        setStockByItemKey((prev) => ({ ...prev, ...nextMap }));
        dispatch(mergeCartStockMap(nextMap));
      }
    });

    return () => {
      active = false;
    };
  }, [dispatch, items, stockByItemKey]);

  // Resolve store names for sellerIds in cart when not explicitly stored on item
  useEffect(() => {
    let active = true;
    const sellerIdsToFetch = Array.from(
      new Set(
        items
          .map((item) => (item?.sellerId ? String(item.sellerId) : ''))
          .filter((sid) => {
            if (!sid || storeNameBySellerId[sid]) return false;
            const resolved = resolveSellerInfo({ seller_id: sid });
            return !resolved?.hasExplicitName;
          })
      )
    );

    if (sellerIdsToFetch.length === 0) return () => { active = false; };

    Promise.allSettled(
      sellerIdsToFetch.map(async (sid) => {
        const res = await getPublicUserProfile(sid);
        const profile = res?.data || res;
        const name =
          profile?.store_name ||
          profile?.storeName ||
          profile?.name ||
          profile?.fullName ||
          null;
        if (name) {
          cacheSellerProfile(sid, {
            sellerId: sid,
            name,
            hasExplicitName: true,
          });
        }
        return { sid, name };
      })
    ).then((results) => {
      if (!active) return;
      const updates = {};
      results.forEach((r) => {
        if (r.status === 'fulfilled' && r.value?.name) {
          updates[r.value.sid] = r.value.name;
        }
      });
      if (Object.keys(updates).length > 0) {
        setStoreNameBySellerId((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      active = false;
    };
  }, [items, storeNameBySellerId]);

  // Voucher State
  const [appliedVoucher, setAppliedVoucher] = useState(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = sessionStorage.getItem('nexus_applied_voucher');
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      if (parsed?.code?.toUpperCase() === 'MYSHOP30') {
        const healed = {
          ...parsed,
          percent: 30,
          rate: 0.3,
          maxDiscount: 80000,
          minOrder: 200000,
          type: 'percentage',
        };
        try {
          sessionStorage.setItem('nexus_applied_voucher', JSON.stringify(healed));
        } catch {
          // ignore
        }
        return healed;
      }
      return parsed;
    } catch {
      return null;
    }
  });

  const [appliedVouchersByStore, setAppliedVouchersByStore] = useState(() => {
    if (typeof window === 'undefined') return {};
    try {
      const saved = sessionStorage.getItem('nexus_applied_store_vouchers');
      return saved ? JSON.parse(saved) || {} : {};
    } catch {
      return {};
    }
  });

  const getItemSelectionKey = useCallback(
    (item) => getCartItemKey(item) || item?.cartItemId || String(item?.id || ''),
    []
  );

  const isCartItemOutOfStock = useCallback(
    (item) => {
      const itemKey = getItemSelectionKey(item);
      const inv = stockByItemKey[itemKey];
      const invQty = inv?.quantity_available ?? inv?.available_quantity ?? inv?.quantity;
      const itemQty =
        item?.stock_quantity ??
        item?.quantity_available ??
        item?.available_quantity ??
        item?.stock;
      return Boolean(
        item?.isOutOfStock ||
        item?.status === 'OUT_OF_STOCK' ||
        (typeof itemQty === 'number' && itemQty <= 0) ||
        inv?.status === 'OUT_OF_STOCK' ||
        (typeof invQty === 'number' && invQty <= 0)
      );
    },
    [getItemSelectionKey, stockByItemKey]
  );

  const selectedItems = useMemo(() => {
    const unselectedSet = new Set(unselectedKeys);
    return items.filter(
      (item) => !isCartItemOutOfStock(item) && !unselectedSet.has(getItemSelectionKey(item))
    );
  }, [items, unselectedKeys, getItemSelectionKey, isCartItemOutOfStock]);

  const selectedKeys = useMemo(
    () => selectedItems.map((item) => getItemSelectionKey(item)),
    [selectedItems, getItemSelectionKey]
  );

  const handleTogglePurchaseSelect = useCallback((itemKey) => {
    setUnselectedKeys((prev) => {
      const next = prev.includes(itemKey)
        ? prev.filter((k) => k !== itemKey)
        : [...prev, itemKey];
      saveUnselectedCartKeys(next);
      return next;
    });
  }, []);

  const handleTogglePurchaseSelectAll = useCallback(() => {
    setUnselectedKeys((prev) => {
      const allItemKeys = items.map((item) => getItemSelectionKey(item)).filter(Boolean);
      const allSelected =
        allItemKeys.length > 0 && allItemKeys.every((k) => !prev.includes(k));
      const next = allSelected ? allItemKeys : [];
      saveUnselectedCartKeys(next);
      return next;
    });
  }, [items, getItemSelectionKey]);

  const handleToggleSelectStore = useCallback((storeItemKeys = [], shouldSelect = true) => {
    setUnselectedKeys((prev) => {
      const storeKeySet = new Set(storeItemKeys);
      const next = shouldSelect
        ? prev.filter((k) => !storeKeySet.has(k))
        : Array.from(new Set([...prev, ...storeItemKeys]));
      saveUnselectedCartKeys(next);
      return next;
    });
  }, []);

  // Subtotal Calculation (strictly from checked/selected items)
  const subtotal = useMemo(() => {
    return selectedItems.reduce((acc, item) => acc + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0);
  }, [selectedItems]);

  // Global Discount Calculation
  const globalDiscountAmount = useMemo(() => {
    if (!appliedVoucher || selectedItems.length === 0 || subtotal <= 0) return 0;
    const fullVoucher = findVoucherByCode(appliedVoucher.code);
    const merged = {
      ...appliedVoucher,
      ...(fullVoucher || {}),
      maxDiscount: fullVoucher?.maxDiscount ?? appliedVoucher.maxDiscount ?? null,
      minOrder: fullVoucher?.minOrder ?? appliedVoucher.minOrder ?? 0,
      type: fullVoucher?.type || appliedVoucher.type || 'fixed',
      rate: (fullVoucher?.percent ? fullVoucher.percent / 100 : fullVoucher?.rate) || appliedVoucher.rate || 0,
      percent: fullVoucher?.percent ?? appliedVoucher.percent,
    };
    if (appliedVoucher.code?.toUpperCase() === 'MYSHOP30') {
      merged.percent = 30;
      merged.rate = 0.3;
      merged.maxDiscount = 80000;
      merged.minOrder = 200000;
      merged.type = 'percentage';
    }
    const calculated = calculateVoucherDiscount(merged, selectedItems, subtotal);
    return Math.min(calculated, subtotal);
  }, [appliedVoucher, selectedItems, subtotal]);

  // Store-level Voucher Discount Calculation
  const storeVoucherDiscount = useMemo(() => {
    if (!appliedVouchersByStore || selectedItems.length === 0 || subtotal <= 0) return 0;
    const subtotalByStore = new Map();
    selectedItems.forEach((item) => {
      const sellerId = String(item?.sellerId || item?.seller_id || '').trim();
      const explicitStoreName = String(item?.storeName || item?.store_name || item?.sellerName || '').trim();
      const resolved = resolveSellerInfo({
        seller_id: sellerId || undefined,
        storeName: explicitStoreName || undefined,
      });
      const storeName =
        explicitStoreName ||
        (sellerId && storeNameBySellerId[sellerId]) ||
        resolved?.name ||
        'Cửa hàng Nexus';
      const storeKey = sellerId || `store:${storeName.toLowerCase()}`;
      const lineTotal = (Number(item?.price) || 0) * (Number(item?.quantity) || 1);
      subtotalByStore.set(storeKey, (subtotalByStore.get(storeKey) || 0) + lineTotal);
    });

    let totalStoreDiscount = 0;
    subtotalByStore.forEach((storeSubtotal, storeKey) => {
      const voucher = appliedVouchersByStore[storeKey];
      if (!voucher || storeSubtotal <= 0) return;
      const calculated = calculateVoucherDiscount(voucher, storeSubtotal);
      totalStoreDiscount += Math.min(calculated, storeSubtotal);
    });
    return totalStoreDiscount;
  }, [appliedVouchersByStore, selectedItems, storeNameBySellerId, subtotal]);

  // Combined Discount Calculation
  const discountAmount = useMemo(() => {
    return Math.min(globalDiscountAmount + storeVoucherDiscount, subtotal);
  }, [globalDiscountAmount, storeVoucherDiscount, subtotal]);

  // Total Payment Calculation
  const totalAmount = useMemo(() => {
    return Math.max(0, subtotal - discountAmount);
  }, [subtotal, discountAmount]);

  // Debounced synchronization to backend when quantity is incremented/decremented rapidly
  const syncDebounceTimerRef = useRef(null);
  const inFlightSyncPromiseRef = useRef(null);

  const debouncedSyncCart = useCallback((cartSnapshot) => {
    if (!getAccessToken()) return;
    if (syncDebounceTimerRef.current) {
      clearTimeout(syncDebounceTimerRef.current);
    }
    syncDebounceTimerRef.current = setTimeout(() => {
      syncDebounceTimerRef.current = null;
      const p = syncLocalCartToBackend(cartSnapshot)
        .catch(() => null)
        .finally(() => {
          if (inFlightSyncPromiseRef.current === p) {
            inFlightSyncPromiseRef.current = null;
          }
        });
      inFlightSyncPromiseRef.current = p;
    }, 350);
  }, []);

  useEffect(() => {
    return () => {
      if (syncDebounceTimerRef.current) {
        clearTimeout(syncDebounceTimerRef.current);
      }
    };
  }, []);

  // Handlers for cart actions
  const handleUpdateQuantity = (itemId, newQty) => {
    const updated = updateCartQuantity(itemId, newQty);
    setItems(updated);
    debouncedSyncCart(updated);
  };

  const handleRemoveItem = (itemId) => {
    if (syncDebounceTimerRef.current) clearTimeout(syncDebounceTimerRef.current);
    const updated = removeCartItem(itemId);
    setItems(updated);
    setUnselectedKeys((prev) => {
      const remainingKeys = new Set(updated.map((i) => getItemSelectionKey(i)));
      const next = prev.filter((k) => remainingKeys.has(k));
      saveUnselectedCartKeys(next);
      return next;
    });
    if (getAccessToken()) {
      syncLocalCartToBackend(updated).catch(() => {});
    }
  };

  const handleRemoveSelected = (itemIds) => {
    if (syncDebounceTimerRef.current) clearTimeout(syncDebounceTimerRef.current);
    const updated = removeCartItems(itemIds);
    setItems(updated);
    setUnselectedKeys((prev) => {
      const remainingKeys = new Set(updated.map((i) => getItemSelectionKey(i)));
      const next = prev.filter((k) => remainingKeys.has(k));
      saveUnselectedCartKeys(next);
      return next;
    });
    if (getAccessToken()) {
      syncLocalCartToBackend(updated).catch(() => {});
    }
  };

  const handleClearCart = async () => {
    let ok = true;
    if (window.nexusConfirm) {
      ok = await window.nexusConfirm({
        title: 'Xóa toàn bộ giỏ hàng',
        message: 'Bạn có chắc chắn muốn xóa tất cả sản phẩm khỏi giỏ hàng không?',
        confirmText: 'Xóa giỏ hàng',
        variant: 'danger',
      });
    } else if (typeof window !== 'undefined' && window.confirm) {
      ok = window.confirm('Bạn có chắc chắn muốn xóa tất cả sản phẩm khỏi giỏ hàng không?');
    }
    if (ok) {
      if (syncDebounceTimerRef.current) clearTimeout(syncDebounceTimerRef.current);
      const updated = clearCart();
      setItems(updated);
      saveUnselectedCartKeys([]);
      setUnselectedKeys([]);
      if (getAccessToken()) {
        syncLocalCartToBackend(updated).catch(() => {});
      }
    }
  };

  // Voucher handlers
  const handleRemoveVoucher = () => {
    setAppliedVoucher(null);
    try {
      sessionStorage.removeItem('nexus_applied_voucher');
    } catch {
      // ignore
    }
  };

  const handleApplyStoreVoucher = (storeKey, voucher) => {
    setAppliedVouchersByStore((prev) => {
      const next = { ...prev, [storeKey]: voucher };
      try {
        sessionStorage.setItem('nexus_applied_store_vouchers', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleRemoveStoreVoucher = (storeKey) => {
    setAppliedVouchersByStore((prev) => {
      const next = { ...prev };
      delete next[storeKey];
      try {
        sessionStorage.setItem('nexus_applied_store_vouchers', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Navigation to checkout page (flush any pending debounced cart sync first)
  const handleProceedToCheckout = async () => {
    if (selectedItems.length === 0 || isProceedingToCheckout) return;
    const hadPendingQuantitySync = Boolean(syncDebounceTimerRef.current);
    if (syncDebounceTimerRef.current) {
      clearTimeout(syncDebounceTimerRef.current);
      syncDebounceTimerRef.current = null;
    }

    const resolveSelectedServerIds = (serverCart) => {
      const serverItems = Array.isArray(serverCart?.items) ? serverCart.items : [];
      const usedServerIds = new Set();
      const matchedIds = [];

      selectedItems.forEach((selected) => {
        const directId =
          selected.serverCartItemId ||
          (isValidUuid(selected.cartItemId) ? selected.cartItemId : null);

        if (serverItems.length === 0) {
          if (directId) matchedIds.push(directId);
          return;
        }

        const sPid = String(selected.id || selected.productId || '').trim().toLowerCase();
        const sSkuId = String(selected.skuId || '').trim().toLowerCase();
        const sSku = String(selected.sku || selected.variantId || '').trim().toLowerCase();

        const serverMatch =
          (directId && serverItems.find((si) => String(si.cartItemId).toLowerCase() === String(directId).toLowerCase() && !usedServerIds.has(si.cartItemId))) ||
          serverItems.find((si) => {
            if (!si.cartItemId || usedServerIds.has(si.cartItemId)) return false;
            const pidMatch = String(si.productId || '').trim().toLowerCase() === sPid;
            if (!pidMatch) return false;
            const siSkuId = String(si.skuId || '').trim().toLowerCase();
            const siSku = String(si.sku || '').trim().toLowerCase();
            return (sSkuId && siSkuId && sSkuId === siSkuId) || (sSku && siSku && sSku === siSku);
          }) ||
          serverItems.find(
            (si) =>
              si.cartItemId &&
              !usedServerIds.has(si.cartItemId) &&
              String(si.productId || '').trim().toLowerCase() === sPid
          );

        if (serverMatch?.cartItemId) {
          usedServerIds.add(serverMatch.cartItemId);
          matchedIds.push(serverMatch.cartItemId);
        } else if (directId) {
          matchedIds.push(directId);
        }
      });

      return matchedIds;
    };

    let selectedCartItemIds = resolveSelectedServerIds(null);
    if (inFlightSyncPromiseRef.current && !hadPendingQuantitySync) {
      setIsProceedingToCheckout(true);
      try {
        const inFlightResult = await inFlightSyncPromiseRef.current;
        if (inFlightResult && Array.isArray(inFlightResult.items)) {
          selectedCartItemIds = resolveSelectedServerIds(inFlightResult);
        }
      } catch {
        // ignore
      } finally {
        setIsProceedingToCheckout(false);
      }
    }

    const allSelectedAlreadyHaveServerIds =
      !hadPendingQuantitySync &&
      selectedCartItemIds.length === selectedItems.length &&
      selectedItems.length > 0;

    if (getAccessToken() && !allSelectedAlreadyHaveServerIds) {
      setIsProceedingToCheckout(true);
      try {
        const syncedCart = await Promise.race([
          syncLocalCartToBackend(items, { replaceServerCart: true }),
          new Promise((resolve) => setTimeout(() => resolve(null), 1500)),
        ]);
        const effectiveServerCart =
          syncedCart && Array.isArray(syncedCart.items)
            ? syncedCart
            : null;
        if (effectiveServerCart) {
          selectedCartItemIds = resolveSelectedServerIds(effectiveServerCart);
        }
      } catch {
        // CheckoutPage will retry sync and resolve cartItemIds on mount
      } finally {
        setIsProceedingToCheckout(false);
      }
    }

    saveCheckoutSelection({
      mode: 'CART',
      selectedKeys,
      selectedCartItemIds,
      items: selectedItems,
      syncedAt: Date.now(),
    });

    if (window.nexusNavigate) {
      window.nexusNavigate('/checkout');
    } else {
      window.history.pushState({}, '', '/checkout');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-[#222222] font-sans antialiased flex flex-col selection:bg-[#E46E2E]/20 selection:text-[#E46E2E]">
      {/* Top App Bar Header */}
      <CatalogHeader disableCartAnimation />

      {/* Main Cart Workspace */}
      <main className={`flex-1 max-w-[1360px] w-full mx-auto px-3 sm:px-8 py-4 sm:py-8 lg:py-12 ${items.length > 0 ? 'pb-28 lg:pb-12' : ''}`}>
        {/* Breadcrumb Context (hidden on mobile) */}
        <div className="hidden sm:flex items-center gap-2 text-xs text-[#71717A] mb-6">
          <a href="/products" className="hover:text-[#E46E2E] transition-colors">
            Danh mục & Sản phẩm
          </a>
          <span>/</span>
          <span className="font-semibold text-[#222222]">
            Giỏ hàng
          </span>
        </div>

        {isLoadingCart && items.length === 0 ? (
          /* Loading state while the database cart is fetched */
          <ShoppingCartSkeleton withHeader={false} />
        ) : items.length === 0 ? (
          /* Empty Cart State — Focused Editorial Card */
          <section
            aria-label="Giỏ hàng trống"
            className="max-w-3xl mx-auto bg-white border border-[#E5E5E0] rounded-2xl px-6 py-12 sm:px-14 sm:py-16 my-6 text-center"
          >
            {/* Bag Visual with Subtle Count Badge */}
            <div className="relative w-16 h-16 mx-auto mb-6">
              <div className="w-16 h-16 rounded-2xl bg-[#FAF9F5] border border-[#E5E5E0] flex items-center justify-center text-[#18181B]">
                <span className="material-symbols-outlined text-[28px] text-[#52525B]" aria-hidden="true">
                  shopping_bag
                </span>
              </div>
              <span
                aria-hidden="true"
                className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-[#18181B] text-white text-[11px] font-mono font-bold flex items-center justify-center ring-4 ring-white"
              >
                0
              </span>
            </div>

            {/* Status Pill & Typography */}
            <div className="space-y-3 max-w-lg mx-auto">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FAF9F5] border border-[#E5E5E0] text-xs font-medium text-[#52525B]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#A1A1AA]" aria-hidden="true" />
                <span>0 sản phẩm trong giỏ</span>
              </div>

              <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#18181B] leading-snug">
                Giỏ hàng của bạn đang trống.
              </h2>

              <p className="text-sm sm:text-[15px] text-[#71717A] leading-relaxed">
                Bạn chưa thêm sản phẩm nào vào giỏ hàng. Khám phá ngay các sản phẩm chính hãng và phiên đấu giá trực tiếp được bảo vệ ký quỹ.
              </p>
            </div>

            {/* Actions — Single-line non-wrapping buttons with hover step */}
            <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3.5">
              <a
                href="/products"
                onClick={(e) => {
                  if (window.nexusNavigate) {
                    e.preventDefault();
                    window.nexusNavigate('/products');
                  }
                }}
                className="group inline-flex items-center justify-center gap-2.5 px-6 h-12 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  shopping_bag
                </span>
                <span>Khám phá sản phẩm mua ngay</span>
                <span
                  className="material-symbols-outlined text-[18px] transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                >
                  arrow_forward
                </span>
              </a>

              <a
                href="/auctions"
                onClick={(e) => {
                  if (window.nexusNavigate) {
                    e.preventDefault();
                    window.nexusNavigate('/auctions');
                  }
                }}
                className="group inline-flex items-center justify-center gap-2.5 px-6 h-12 rounded-xl border border-[#D4D4D0] hover:border-[#18181B] bg-white hover:bg-[#FAF9F5] text-[#18181B] text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
              >
                <span
                  className="material-symbols-outlined text-[18px] text-[#52525B] group-hover:text-[#18181B] transition-colors"
                  aria-hidden="true"
                >
                  gavel
                </span>
                <span>Khám phá đấu giá trực tiếp</span>
              </a>
            </div>
          </section>
        ) : (
          /* Separate Standalone Shopping Cart Page: Left 8 Cols (Items) + Right 4 Cols (Summary & Checkout CTA) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-8 items-start">
            {/* Left 8 Columns: Items List Only */}
            <div className="lg:col-span-8 space-y-4 sm:space-y-6">
              <CartItemsList
                items={items}
                stockByItemKey={stockByItemKey}
                storeNameBySellerId={storeNameBySellerId}
                selectedKeys={selectedKeys}
                onToggleSelect={handleTogglePurchaseSelect}
                onToggleSelectAll={handleTogglePurchaseSelectAll}
                onToggleSelectStore={handleToggleSelectStore}
                onUpdateQuantity={handleUpdateQuantity}
                onRemoveItem={handleRemoveItem}
                onRemoveSelected={handleRemoveSelected}
                onClearCart={handleClearCart}
                appliedVouchersByStore={appliedVouchersByStore}
                onApplyStoreVoucher={handleApplyStoreVoucher}
                onRemoveStoreVoucher={handleRemoveStoreVoucher}
              />
            </div>

            {/* Right 4 Columns: Sticky Summary, Voucher Code, and Confirm Order Button */}
            <div className="lg:col-span-4 lg:sticky lg:top-28 space-y-4 sm:space-y-6">
              <div className="bg-white border border-[#E5E5E0] rounded-2xl p-4 sm:p-7 shadow-xs space-y-4 sm:space-y-6 font-sans">
                {/* Header */}
                <div className="pb-3 sm:pb-4 border-b border-[#E5E5E0]">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm sm:text-lg font-bold text-[#222222]">Tóm tắt đơn hàng</h3>
                    <span className="text-[11px] sm:text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#FAF9F5] border border-[#E5E5E0] text-[#71717A]">
                      {selectedItems.length} sản phẩm
                    </span>
                  </div>
                  <p className="hidden sm:block text-xs text-[#71717A] mt-0.5">
                    Kiểm tra lại sản phẩm và tiến hành giao hàng & thanh toán.
                  </p>
                </div>

                {/* Subtotal & Discount Breakdown */}
                <div className="space-y-3.5 text-xs">
                  <div className="flex items-center justify-between text-[#71717A]">
                    <span>Tạm tính</span>
                    <span className="font-bold text-[#222222] tabular-nums text-sm">
                      {formatVND(subtotal)}
                    </span>
                  </div>

                  {appliedVoucher && (
                    <div className="flex items-center justify-between text-[#71717A]">
                      <span>
                        Mã giảm giá <span>{appliedVoucher.code}</span>
                      </span>
                      <span className="font-semibold tabular-nums text-rose-600">
                        -{formatVND(globalDiscountAmount)}
                      </span>
                    </div>
                  )}

                  {storeVoucherDiscount > 0 && (
                    <div className="flex items-center justify-between text-[#71717A]">
                      <span>Voucher cửa hàng</span>
                      <span className="font-semibold tabular-nums text-rose-600">
                        -{formatVND(storeVoucherDiscount)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[#71717A]">
                    <span>Phí vận chuyển</span>
                    <span className="font-medium text-[#71717A] italic">
                      Tính ở bước thanh toán
                    </span>
                  </div>
                </div>

                {/* Voucher Dropdown Selector */}
                <div className="pt-4 border-t border-[#E5E5E0]">
                  <VoucherDropdownSelector
                    items={selectedItems.length > 0 ? selectedItems : items}
                    subtotal={subtotal}
                    appliedVoucher={appliedVoucher}
                    onApplyVoucher={(v) => setAppliedVoucher(v)}
                    onRemoveVoucher={handleRemoveVoucher}
                    showAppliedPill={false}
                  />
                </div>

                {/* Total Payment Due + Checkout CTA (Fixed bottom bar on mobile, inline in summary card on desktop) */}
                <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E5E5E0] px-4 py-2.5 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] lg:static lg:bg-transparent lg:backdrop-blur-none lg:px-0 lg:py-0 lg:pt-4 lg:shadow-none flex items-center justify-between gap-3 lg:block lg:space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-baseline lg:justify-between min-w-0 lg:w-full">
                    <div>
                      <span className="text-[10px] lg:text-xs uppercase font-bold text-[#71717A] tracking-wider block">
                        Tổng thanh toán
                      </span>
                      <span className="hidden lg:inline text-[11px] text-[#71717A]">Đã bao gồm thuế</span>
                    </div>
                    <div className="text-base lg:text-2xl font-extrabold text-[#E46E2E] tabular-nums leading-tight truncate lg:text-right">
                      {formatVND(totalAmount)}
                    </div>
                  </div>

                  {/* Confirm Order / Proceed to Checkout CTA Button */}
                  <div className="space-y-2 shrink-0 lg:w-full">
                    {items.length > 0 && selectedItems.length === 0 && (
                      <p className="hidden lg:block text-xs text-rose-600 font-medium text-center">
                        Vui lòng chọn ít nhất 1 sản phẩm để thanh toán
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={isProceedingToCheckout || selectedItems.length === 0}
                      onClick={handleProceedToCheckout}
                      className="h-11 lg:h-12 px-4 sm:px-5 lg:w-full rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white font-bold text-xs sm:text-sm tracking-wide transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-1.5 lg:gap-2 cursor-pointer active:scale-[0.99] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap"
                    >
                      <span>{isProceedingToCheckout ? 'Đang đồng bộ giỏ hàng...' : 'Tiến hành thanh toán'}</span>
                      <span className="material-symbols-outlined text-[18px] lg:text-[20px]">arrow_forward</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Global Footer */}
      <CatalogFooter />
    </div>
  );
};

export default ShoppingCartPage;
