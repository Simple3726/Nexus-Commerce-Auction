import { useState, useMemo, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { CheckoutTopNav } from '../../components/checkout/CheckoutTopNav';
import { CheckoutStepForm, isMockAddress } from '../../components/checkout/CheckoutStepForm';

const lazyNamed = (factory, name) =>
  lazy(() => factory().then((mod) => ({ default: mod[name] || mod.default })));

const CheckoutStepSuccess = lazyNamed(() => import('../../components/checkout/CheckoutStepSuccess'), 'CheckoutStepSuccess');
const CatalogFooter = lazyNamed(() => import('../../components/layout/CatalogFooter'), 'CatalogFooter');
import {
  getCartItems,
  getCartItemKey,
  getCheckoutSelection,
  mergeBuyNowItemsForSync,
  setPendingBuyNowSyncPromise,
  savePendingPurchasedItems,
  removePurchasedItemsLocally,
} from '../../utils/cart';
import { navigate } from '../../utils/navigation';
import { initiatePayment } from '../../api/payments';
import { getWalletByType } from '../../api/wallet';
import { getAccessToken, getRefreshToken } from '../../api/client';
import { getAuthUser } from '../../utils/auth';
import { getProfileDefaultShippingAddress } from '../../api/user';
import { calculateParcelMetrics } from '../../api/shipping';
import { getProductById } from '../../api/catalog';
import { getProductPricingCache } from '../../api/seller/products';
import {
  syncLocalCartToBackend,
  initializeCheckout,
  getShippingOptions,
  confirmShipping,
  placeOrder,
  isCheckoutSessionInvalid,
  clearCachedCheckoutIdempotencyKey,
} from '../../api/commerce';
import {
  useDispatch,
  useStore,
  isCacheFresh,
  isTestEnvironment,
  upsertProducts,
  SHIPPING_QUOTE_TTL_MS,
  buildShippingQuoteCacheKey,
  selectCachedShippingQuotes,
  setShippingQuotesCache,
  selectCachedSavedAddresses,
} from '../../store';

const CHECKOUT_SUCCESS_STORAGE_KEY = 'nexus_last_checkout_success';
const CHECKOUT_SUCCESS_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

function readPersistedCheckoutSuccess() {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search || '');
    const orderParam = params.get('order');
    const raw = sessionStorage.getItem(CHECKOUT_SUCCESS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.orderData) return null;
    if (parsed.savedAt && Date.now() - parsed.savedAt > CHECKOUT_SUCCESS_TTL_MS) {
      sessionStorage.removeItem(CHECKOUT_SUCCESS_STORAGE_KEY);
      return null;
    }
    if (orderParam && parsed.orderId === orderParam) {
      return parsed;
    }
    const localCart = getCartItems();
    const sel = getCheckoutSelection();
    const hasNewCheckoutItems =
      (Array.isArray(localCart) && localCart.length > 0) ||
      (sel?.mode === 'BUY_NOW' && Array.isArray(sel.items) && sel.items.length > 0);
    if (!hasNewCheckoutItems) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export const CheckoutPage = () => {
  const dispatch = useDispatch();
  const reduxStore = useStore();

  const [persistedSuccess] = useState(() => readPersistedCheckoutSuccess());

  // Step State: 'checkout' (1) | 'success' (3). VNPAY leaves the app for the gateway between them.
  const [currentStep, setCurrentStep] = useState(() => (persistedSuccess ? 'success' : 'checkout'));

  // Order & Form State
  const [selectedAddress, setSelectedAddress] = useState(() => {
    if (typeof window === 'undefined') return null;
    try {
      if (!isTestEnvironment()) {
        const cachedList = selectCachedSavedAddresses(reduxStore?.getState())?.items;
        if (Array.isArray(cachedList) && cachedList.length > 0) {
          const primary = cachedList.find((a) => a.isDefault && !isMockAddress(a)) || cachedList.find((a) => !isMockAddress(a));
          if (primary) return primary;
        }
      }
      const def = getProfileDefaultShippingAddress();
      if (def && !isMockAddress(def)) return def;
    } catch {
      // ignore
    }
    return null;
  });
  const selectedAddressRef = useRef(selectedAddress);
  const lastQuoteAttemptKeyRef = useRef('');
  const shippingDebounceTimerRef = useRef(null);
  useEffect(() => {
    selectedAddressRef.current = selectedAddress;
  }, [selectedAddress]);
  const [deliveryMethod, setDeliveryMethod] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('VNPAY');
  const [orderNote, setOrderNote] = useState('');

  // Commerce Backend Session State
  const [checkoutSession, setCheckoutSession] = useState(null);
  const [isInitializingSession, setIsInitializingSession] = useState(() => Boolean(getAccessToken()));
  const [shippingOptions, setShippingOptions] = useState([]);
  const [shippingQuoteStatus, setShippingQuoteStatus] = useState('idle'); // 'idle' | 'loading' | 'ready' | 'fulfillment_pending'
  const [shippingQuoteError, setShippingQuoteError] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const submitOrderLockRef = useRef(false);
  const [buyerWallet, setBuyerWallet] = useState(null);
  const [isLoadingWallet, setIsLoadingWallet] = useState(() => Boolean(getAccessToken()));

  useEffect(() => {
    if (!getAccessToken()) return;
    let cancelled = false;
    getWalletByType('BUYER')
      .then((wallet) => {
        if (!cancelled) setBuyerWallet(wallet);
      })
      .catch(() => {
        // ignore wallet fetch error; backend validates balance on submit
      })
      .finally(() => {
        if (!cancelled) setIsLoadingWallet(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Cart items cached locally; the server checkout session (database cart) takes precedence once loaded
  const [localItems, setLocalItems] = useState(() => getCartItems());
  const [checkoutSelection] = useState(() => getCheckoutSelection());
  const [productParcelCache, setProductParcelCache] = useState(() => {
    const initialMap = {};
    if (!isTestEnvironment()) {
      const productsById = reduxStore?.getState()?.catalog?.productsById || {};
      Object.entries(productsById).forEach(([pid, p]) => {
        if (p) {
          initialMap[String(pid).toLowerCase()] = {
            weightGrams: Number(p.weightGrams ?? p.weight_grams ?? 500),
            lengthCm: Number(p.lengthCm ?? p.length_cm ?? 20),
            widthCm: Number(p.widthCm ?? p.width_cm ?? 15),
            heightCm: Number(p.heightCm ?? p.height_cm ?? 10),
          };
        }
      });
    }
    const seedItems = [
      ...(Array.isArray(checkoutSelection?.items) ? checkoutSelection.items : []),
      ...localItems,
    ];
    seedItems.forEach((item) => {
      const pid = String(item?.productId || item?.id || '').toLowerCase();
      if (!pid || initialMap[pid]) return;
      const pricingCache = getProductPricingCache(pid);
      const hasItemMetrics =
        item?.weightGrams !== undefined ||
        item?.weight_grams !== undefined ||
        pricingCache?.weightGrams !== undefined ||
        pricingCache?.weight_grams !== undefined;
      if (hasItemMetrics) {
        initialMap[pid] = {
          weightGrams: Number(
            pricingCache?.weight_grams ??
              pricingCache?.weightGrams ??
              item?.weightGrams ??
              item?.weight_grams ??
              500
          ),
          lengthCm: Number(
            pricingCache?.length_cm ??
              pricingCache?.lengthCm ??
              item?.lengthCm ??
              item?.length_cm ??
              20
          ),
          widthCm: Number(
            pricingCache?.width_cm ??
              pricingCache?.widthCm ??
              item?.widthCm ??
              item?.width_cm ??
              15
          ),
          heightCm: Number(
            pricingCache?.height_cm ??
              pricingCache?.heightCm ??
              item?.heightCm ??
              item?.height_cm ??
              10
          ),
        };
      }
    });
    return initialMap;
  });

  useEffect(() => {
    const syncLocal = () => setLocalItems(getCartItems());
    window.addEventListener('nexus_cart_updated', syncLocal);
    window.addEventListener('storage', syncLocal);
    return () => {
      window.removeEventListener('nexus_cart_updated', syncLocal);
      window.removeEventListener('storage', syncLocal);
    };
  }, []);

  const selectedLocalItems = useMemo(() => {
    if (
      checkoutSelection &&
      Array.isArray(checkoutSelection.selectedKeys) &&
      checkoutSelection.selectedKeys.length > 0
    ) {
      const keySet = new Set(checkoutSelection.selectedKeys);
      const matched = localItems.filter((li) => keySet.has(getCartItemKey(li)));
      if (matched.length > 0) return matched;
      if (Array.isArray(checkoutSelection.items) && checkoutSelection.items.length > 0) {
        return checkoutSelection.items;
      }
      return [];
    }
    if (checkoutSelection && (checkoutSelection.mode === 'CART' || checkoutSelection.mode === 'BUY_NOW')) {
      return Array.isArray(checkoutSelection.items) ? checkoutSelection.items : [];
    }
    return localItems;
  }, [localItems, checkoutSelection]);

  const items = useMemo(() => {
    if (checkoutSession?.items && checkoutSession.items.length > 0) {
      const localByProduct = new Map(
        selectedLocalItems.map((li) => [String(li.productId || li.id || '').toLowerCase(), li])
      );
      return checkoutSession.items.map((ci) => {
        const pidKey = String(ci.productId || '').toLowerCase();
        const localMatch = localByProduct.get(pidKey);
        const pricingCache = ci.productId ? getProductPricingCache(ci.productId) : null;
        const parcelEntry = productParcelCache[pidKey];
        return {
          id: ci.productId,
          cartItemId: ci.checkoutItemId || localMatch?.cartItemId || ci.productId,
          name: ci.productName || localMatch?.name || 'Sản phẩm Nexus',
          variantDescription: ci.variantName || localMatch?.variantDescription || ci.skuCode,
          price: Number(ci.unitPrice ?? localMatch?.price ?? 0),
          quantity: Number(ci.quantity ?? localMatch?.quantity ?? 1),
          thumbnail:
            localMatch?.thumbnail ||
            localMatch?.image ||
            'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=1200&q=80',
          sku: ci.skuCode || localMatch?.sku,
          sellerId: ci.sellerId || localMatch?.sellerId || parcelEntry?.sellerId || pricingCache?.sellerId || pricingCache?.seller_id,
          storeId: ci.storeId || localMatch?.storeId || ci.sellerId || localMatch?.sellerId || parcelEntry?.storeId || parcelEntry?.sellerId,
          storeName: localMatch?.storeName || parcelEntry?.storeName || pricingCache?.storeName || pricingCache?.store_name || ci.storeName,
          categoryId: localMatch?.categoryId || parcelEntry?.categoryId || pricingCache?.categoryId || pricingCache?.category?.id,
          categoryName: localMatch?.categoryName || parcelEntry?.categoryName || pricingCache?.categoryName || pricingCache?.category?.name,
          categorySlug: localMatch?.categorySlug || parcelEntry?.categorySlug || pricingCache?.categorySlug || pricingCache?.category?.slug,
          category: localMatch?.category || parcelEntry?.category || pricingCache?.category,
          weightGrams: Number(
            parcelEntry?.weightGrams ??
              pricingCache?.weight_grams ??
              pricingCache?.weightGrams ??
              localMatch?.weightGrams ??
              localMatch?.weight_grams ??
              500
          ),
          lengthCm: Number(
            parcelEntry?.lengthCm ??
              pricingCache?.length_cm ??
              pricingCache?.lengthCm ??
              localMatch?.lengthCm ??
              localMatch?.length_cm ??
              20
          ),
          widthCm: Number(
            parcelEntry?.widthCm ??
              pricingCache?.width_cm ??
              pricingCache?.widthCm ??
              localMatch?.widthCm ??
              localMatch?.width_cm ??
              15
          ),
          heightCm: Number(
            parcelEntry?.heightCm ??
              pricingCache?.height_cm ??
              pricingCache?.heightCm ??
              localMatch?.heightCm ??
              localMatch?.height_cm ??
              10
          ),
        };
      });
    }
    return selectedLocalItems.map((li) => {
      const pid = li.productId || li.id;
      const pidKey = String(pid || '').toLowerCase();
      const pricingCache = pid ? getProductPricingCache(pid) : null;
      const parcelEntry = productParcelCache[pidKey];
      return {
        ...li,
        sellerId: li.sellerId || parcelEntry?.sellerId || pricingCache?.sellerId || pricingCache?.seller_id,
        storeId: li.storeId || li.sellerId || parcelEntry?.storeId || parcelEntry?.sellerId || pricingCache?.storeId || pricingCache?.sellerId,
        storeName: li.storeName || parcelEntry?.storeName || pricingCache?.storeName || pricingCache?.store_name,
        categoryId: li.categoryId || parcelEntry?.categoryId || pricingCache?.categoryId || pricingCache?.category?.id,
        categoryName: li.categoryName || parcelEntry?.categoryName || pricingCache?.categoryName || pricingCache?.category?.name,
        categorySlug: li.categorySlug || parcelEntry?.categorySlug || pricingCache?.categorySlug || pricingCache?.category?.slug,
        category: li.category || parcelEntry?.category || pricingCache?.category,
        weightGrams: Number(
          parcelEntry?.weightGrams ??
            pricingCache?.weight_grams ??
            pricingCache?.weightGrams ??
            li?.weightGrams ??
            li?.weight_grams ??
            500
        ),
        lengthCm: Number(
          parcelEntry?.lengthCm ??
            pricingCache?.length_cm ??
            pricingCache?.lengthCm ??
            li?.lengthCm ??
            li?.length_cm ??
            20
        ),
        widthCm: Number(
          parcelEntry?.widthCm ??
            pricingCache?.width_cm ??
            pricingCache?.widthCm ??
            li?.widthCm ??
            li?.width_cm ??
            15
        ),
        heightCm: Number(
          parcelEntry?.heightCm ??
            pricingCache?.height_cm ??
            pricingCache?.heightCm ??
            li?.heightCm ??
            li?.height_cm ??
            10
        ),
      };
    });
  }, [checkoutSession, selectedLocalItems, productParcelCache]);

  // Enrich product parcel weight & dimensions from catalog-service when not yet in productParcelCache
  useEffect(() => {
    let cancelled = false;
    const rawIds = [
      ...(checkoutSession?.items || []).map((ci) => ci.productId),
      ...selectedLocalItems.map((li) => li.productId || li.id),
    ].filter(Boolean);
    const uniqueIds = Array.from(new Set(rawIds));
    const missingIds = uniqueIds.filter((pid) => !productParcelCache[String(pid).toLowerCase()]);
    if (missingIds.length === 0) return;

    Promise.allSettled(missingIds.map((pid) => getProductById(pid))).then((results) => {
      if (cancelled) return;
      const updates = {};
      const fetchedProducts = [];
      results.forEach((res, idx) => {
        const pidKey = String(missingIds[idx]).toLowerCase();
        if (res.status === 'fulfilled' && res.value) {
          const p = res.value;
          fetchedProducts.push(p);
          updates[pidKey] = {
            weightGrams: Number(p.weightGrams ?? p.weight_grams ?? 500),
            lengthCm: Number(p.lengthCm ?? p.length_cm ?? 20),
            widthCm: Number(p.widthCm ?? p.width_cm ?? 15),
            heightCm: Number(p.heightCm ?? p.height_cm ?? 10),
            categoryId: p.categoryId || p.category_id || p.category?.id || null,
            categoryName: p.categoryName || p.category_name || p.category?.name || null,
            categorySlug: p.categorySlug || p.category_slug || p.category?.slug || null,
            category: p.category || null,
            sellerId: p.sellerId || p.seller_id || null,
            storeName: p.storeName || p.store_name || null,
          };
        } else {
          updates[pidKey] = {
            weightGrams: 500,
            lengthCm: 20,
            widthCm: 15,
            heightCm: 10,
          };
        }
      });
      if (fetchedProducts.length > 0) {
        dispatch(upsertProducts({ items: fetchedProducts, isFullDetail: true }));
      }
      if (Object.keys(updates).length > 0) {
        setProductParcelCache((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [dispatch, checkoutSession?.items, selectedLocalItems, productParcelCache]);

  // Calculate parcel weight & dimensions for GHN shipping quotes
  const parcelMetrics = useMemo(() => calculateParcelMetrics(items), [items]);
  const parcelMetricsReady = useMemo(() => {
    if (items.length > 0) return true;
    const itemIds = items.map((item) => String(item.productId || item.id || '').toLowerCase()).filter(Boolean);
    return itemIds.length === 0 || itemIds.every((id) => productParcelCache[id]);
  }, [items, productParcelCache]);
  const parcelMetricsRef = useRef(parcelMetrics);
  const lastQuotedWeightKeyRef = useRef('');

  // Stored order payload for the success step
  const [completedOrder, setCompletedOrder] = useState(() => persistedSuccess?.orderData || null);
  const [orderId, setOrderId] = useState(() => persistedSuccess?.orderId || '');
  const [isRedirecting, setIsRedirecting] = useState(false);
  const pendingAddressRef = useRef(null);
  const shippingRequestIdRef = useRef(0);

  const buildCheckoutInitializeOptions = useCallback((baseOptions = {}, syncedCart = null, allLocalItems = []) => {
    const selection = getCheckoutSelection();
    if (!selection || (selection.mode !== 'CART' && selection.mode !== 'BUY_NOW')) {
      return { ...baseOptions };
    }

    const serverItems = Array.isArray(syncedCart?.items) ? syncedCart.items : [];
    const selectedKeys = new Set(Array.isArray(selection.selectedKeys) ? selection.selectedKeys : []);
    const selectedLocal =
      selectedKeys.size > 0
        ? allLocalItems.filter((li) => selectedKeys.has(getCartItemKey(li)))
        : Array.isArray(selection.items)
          ? selection.items
          : [];

    const usedServerIds = new Set();
    const resolvedIds = [];

    const isUuid = (v) =>
      typeof v === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.trim());

    selectedLocal.forEach((selected) => {
      const directId =
        selected.serverCartItemId ||
        (isUuid(selected.cartItemId) ? selected.cartItemId : null);

      if (serverItems.length > 0) {
        const sPid = String(selected.productId || selected.id || '').trim().toLowerCase();
        const sSkuId = String(selected.skuId || '').trim().toLowerCase();
        const sSku = String(selected.sku || selected.variantId || '').trim().toLowerCase();

        const serverMatch =
          (directId &&
            serverItems.find(
              (si) =>
                String(si.cartItemId || '').toLowerCase() === String(directId).toLowerCase() &&
                !usedServerIds.has(si.cartItemId)
            )) ||
          serverItems.find((si) => {
            if (!si.cartItemId || usedServerIds.has(si.cartItemId)) return false;
            if (String(si.productId || '').trim().toLowerCase() !== sPid) return false;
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
          resolvedIds.push(serverMatch.cartItemId);
          return;
        }
      }

      if (directId && !resolvedIds.includes(directId)) {
        resolvedIds.push(directId);
      }
    });

    if (resolvedIds.length === 0 && Array.isArray(selection.selectedCartItemIds)) {
      selection.selectedCartItemIds.filter(isUuid).forEach((id) => {
        if (!resolvedIds.includes(id)) resolvedIds.push(id);
      });
    }

    if (resolvedIds.length === 0) {
      return { ...baseOptions };
    }

    return {
      ...baseOptions,
      selective: true,
      cartItemIds: resolvedIds,
    };
  }, []);

  const reinitializeActiveCheckout = useCallback(async () => {
    clearCachedCheckoutIdempotencyKey();
    const allLocalItems = getCartItems();
    const selection = getCheckoutSelection();
    const isBuyNow =
      selection?.mode === 'BUY_NOW' && Array.isArray(selection.items) && selection.items.length > 0;
    const itemsToSync = mergeBuyNowItemsForSync(allLocalItems, selection);
    const run = (async () => {
      try {
        const syncedCart = await syncLocalCartToBackend(
          itemsToSync,
          isBuyNow ? { replaceServerCart: true } : undefined
        );
        const initOpts = buildCheckoutInitializeOptions({ forceNew: true }, syncedCart, itemsToSync);
        const freshSession = await initializeCheckout(initOpts);
        if (freshSession?.checkoutId) {
          setCheckoutSession(freshSession);
        }
        return freshSession;
      } finally {
        if (isBuyNow) {
          await syncLocalCartToBackend(allLocalItems, { replaceServerCart: true }).catch(() => {});
        }
      }
    })();
    if (isBuyNow) setPendingBuyNowSyncPromise(run);
    return run;
  }, [buildCheckoutInitializeOptions]);

  // Query only. Confirmation is intentionally deferred until the buyer submits the order.
  const fetchShippingOptions = useCallback(
    async (activeCheckoutId, addressInput) => {
      if (!activeCheckoutId) return;
      const currentReqId = ++shippingRequestIdRef.current;
      const hasValidAddress =
        addressInput && (addressInput.street || addressInput.addressLine || addressInput.streetAddress);
      if (!hasValidAddress || isMockAddress(addressInput)) {
        setShippingQuoteStatus('fulfillment_pending');
        return;
      }

      // Mark this attempt key to avoid redundant debounced trigger
      const currentMetrics = parcelMetricsRef.current || {};
      const weightKey = `${currentMetrics.totalWeightGrams || 500}_${currentMetrics.lengthCm || 20}_${currentMetrics.widthCm || 15}_${currentMetrics.heightCm || 10}`;
      const addrKey = `${addressInput.id || ''}_${addressInput.street || addressInput.addressLine || ''}_${addressInput.ward || ''}_${addressInput.district || ''}_${addressInput.city || addressInput.province || ''}`;
      lastQuoteAttemptKeyRef.current = `${activeCheckoutId}_${addrKey}_${weightKey}`;
      lastQuotedWeightKeyRef.current = weightKey;

      const quoteCacheKey = buildShippingQuoteCacheKey(addressInput, currentMetrics);
      const cachedQuoteEntry =
        !isTestEnvironment() && quoteCacheKey
          ? selectCachedShippingQuotes(reduxStore?.getState(), quoteCacheKey)
          : null;
      const hasFreshCache =
        cachedQuoteEntry &&
        Array.isArray(cachedQuoteEntry.options) &&
        cachedQuoteEntry.options.length > 0 &&
        isCacheFresh(cachedQuoteEntry.loadedAt, SHIPPING_QUOTE_TTL_MS);

      if (hasFreshCache) {
        setShippingOptions(cachedQuoteEntry.options);
        setShippingQuoteStatus('ready');
        setShippingQuoteError('');
        const defaultCachedOpt =
          cachedQuoteEntry.options.find((o) => o.isDefault) || cachedQuoteEntry.options[0];
        if (defaultCachedOpt?.id) {
          setDeliveryMethod(defaultCachedOpt.id);
        }
        if (cachedQuoteEntry.checkoutId === activeCheckoutId) {
          return;
        }
      } else {
        setShippingQuoteStatus('loading');
        setShippingQuoteError('');
      }

      let currentCheckoutId = activeCheckoutId;

      try {
        let options;
        try {
          options = await getShippingOptions(currentCheckoutId, addressInput, parcelMetricsRef.current);
        } catch (firstErr) {
          const errCode = String(firstErr?.code || '');
          const errMsg = String(firstErr?.message || '').toLowerCase();
          const isAddressError =
            errCode === 'COMMERCE_COM_INVALID_REQUEST' ||
            errCode === 'FUL_INVALID_SHIPPING_ADDRESS' ||
            errMsg.includes('shipping address') ||
            errMsg.includes('địa chỉ');
          const isSessionError =
            !isAddressError &&
            (firstErr?.status === 404 ||
              errCode === 'COMMERCE_CHECKOUT_EXPIRED' ||
              errCode === 'COMMERCE_CHECKOUT_ALREADY_COMPLETED' ||
              errCode === 'COMMERCE_CHECKOUT_NOT_FOUND' ||
              errMsg.includes('expired') ||
              errMsg.includes('closed'));
          const isTransientFulfillmentError =
            !isAddressError &&
            !isSessionError &&
            (errCode === 'FULFILLMENT_SERVICE_UNAVAILABLE' ||
              errCode === 'COMMERCE_FULFILLMENT_SERVICE_UNAVAILABLE' ||
              errCode === 'NETWORK_ERROR' ||
              firstErr?.status === 502 ||
              firstErr?.status === 503 ||
              firstErr?.status === 504 ||
              firstErr?.status === 0);

          if (isSessionError) {
            const recovered = await reinitializeActiveCheckout();
            if (recovered?.checkoutId && recovered.checkoutId !== currentCheckoutId) {
              currentCheckoutId = recovered.checkoutId;
              options = await getShippingOptions(currentCheckoutId, addressInput, parcelMetricsRef.current);
            } else {
              throw firstErr;
            }
          } else if (isTransientFulfillmentError) {
            const retryDelayMs = isTestEnvironment() ? 0 : 800;
            if (retryDelayMs > 0) {
              await new Promise((r) => setTimeout(r, retryDelayMs));
            }
            if (currentReqId !== shippingRequestIdRef.current) return;
            options = await getShippingOptions(currentCheckoutId, addressInput, parcelMetricsRef.current);
          } else {
            throw firstErr;
          }
        }

        if (currentReqId !== shippingRequestIdRef.current) return;

        if (Array.isArray(options) && options.length > 0) {
          setShippingOptions(options);
          setShippingQuoteStatus('ready');
          const defaultOpt = options.find((o) => o.isDefault) || options[0];
          setDeliveryMethod(defaultOpt.id);
          if (quoteCacheKey) {
            dispatch(
              setShippingQuotesCache({
                quoteKey: quoteCacheKey,
                options,
                checkoutId: currentCheckoutId,
              })
            );
          }
        } else if (!hasFreshCache) {
          lastQuoteAttemptKeyRef.current = '';
          setShippingOptions([]);
          setShippingQuoteStatus('fulfillment_pending');
          setShippingQuoteError('Chưa thể lấy cước vận chuyển từ đơn vị vận chuyển (GHN). Vui lòng thử lại.');
        }
      } catch (err) {
        if (currentReqId === shippingRequestIdRef.current && !hasFreshCache) {
          lastQuoteAttemptKeyRef.current = '';
          setShippingOptions([]);
          setShippingQuoteStatus('fulfillment_pending');
          setShippingQuoteError(
            err?.message || 'Chưa thể lấy cước vận chuyển từ đơn vị vận chuyển (GHN). Vui lòng kiểm tra lại địa chỉ hoặc thử lại.'
          );
        }
      }
    },
    [dispatch, reduxStore, reinitializeActiveCheckout]
  );

  useEffect(() => {
    parcelMetricsRef.current = parcelMetrics;
    const weightKey = `${parcelMetrics.totalWeightGrams}_${parcelMetrics.lengthCm}_${parcelMetrics.widthCm}_${parcelMetrics.heightCm}`;
    const activeAddr = selectedAddressRef.current || selectedAddress;
    const hasAddr = activeAddr && (activeAddr.street || activeAddr.addressLine || activeAddr.city || activeAddr.ward);

    if (checkoutSession?.checkoutId && hasAddr && parcelMetricsReady) {
      const addrKey = `${activeAddr.id || ''}_${activeAddr.street || activeAddr.addressLine || ''}_${activeAddr.ward || ''}_${activeAddr.district || ''}_${activeAddr.city || activeAddr.province || ''}`;
      const quoteAttemptKey = `${checkoutSession.checkoutId}_${addrKey}_${weightKey}`;

      if (lastQuoteAttemptKeyRef.current !== quoteAttemptKey) {
        const isFirstQuote = !lastQuoteAttemptKeyRef.current;
        lastQuoteAttemptKeyRef.current = quoteAttemptKey;
        lastQuotedWeightKeyRef.current = weightKey;

        if (shippingDebounceTimerRef.current) {
          clearTimeout(shippingDebounceTimerRef.current);
          shippingDebounceTimerRef.current = null;
        }
        if (isFirstQuote) {
          fetchShippingOptions(checkoutSession.checkoutId, activeAddr);
        } else {
          shippingDebounceTimerRef.current = setTimeout(() => {
            shippingDebounceTimerRef.current = null;
            fetchShippingOptions(checkoutSession.checkoutId, activeAddr);
          }, 120);
        }
      }
    } else {
      lastQuotedWeightKeyRef.current = weightKey;
    }
  }, [parcelMetrics, parcelMetricsReady, checkoutSession?.checkoutId, selectedAddress, fetchShippingOptions]);

  // Only clear a pending quote on unmount. Clearing on every dep change would drop the scheduled
  // request (the dedupe key above already marked it as "attempted"), so shipping would never be quoted.
  useEffect(
    () => () => {
      if (shippingDebounceTimerRef.current) {
        clearTimeout(shippingDebounceTimerRef.current);
      }
    },
    []
  );

  // Initialize checkout session once on mount when authenticated
  const initAttemptedRef = useRef(false);

  const initSession = useCallback(
    async (options = {}) => {
      const hasAuth = Boolean(getAccessToken() || getRefreshToken() || getAuthUser());
      if (!hasAuth) return;
      setIsInitializingSession(true);
      setCheckoutError('');

      const allLocalItems = getCartItems();
      const selection = getCheckoutSelection();
      const isBuyNow =
        selection?.mode === 'BUY_NOW' && Array.isArray(selection.items) && selection.items.length > 0;

      const runInit = (async () => {
        try {
          const itemsToSync = mergeBuyNowItemsForSync(allLocalItems, selection);
          const hasPreSyncedServerIds =
            !isBuyNow &&
            !isTestEnvironment() &&
            Array.isArray(selection?.selectedCartItemIds) &&
            selection.selectedCartItemIds.length > 0 &&
            selection?.syncedAt &&
            Date.now() - selection.syncedAt < 30000;

          let syncedCart = null;
          if (!hasPreSyncedServerIds) {
            syncedCart = await syncLocalCartToBackend(
              itemsToSync,
              isBuyNow ? { replaceServerCart: true } : undefined
            );
          }
          let initOpts = buildCheckoutInitializeOptions(options, syncedCart, itemsToSync);
          let session;
          try {
            session = await initializeCheckout(initOpts);
          } catch (firstInitErr) {
            if (hasPreSyncedServerIds) {
              syncedCart = await syncLocalCartToBackend(itemsToSync);
              initOpts = buildCheckoutInitializeOptions(options, syncedCart, itemsToSync);
              session = await initializeCheckout(initOpts);
            } else {
              throw firstInitErr;
            }
          }
          if (session?.checkoutId) {
            if (isBuyNow) {
              await syncLocalCartToBackend(allLocalItems, { replaceServerCart: true }).catch(() => {});
            }
            setCheckoutSession(session);

            let savedCoupon = null;
            try {
              const shipV = sessionStorage.getItem('nexus_applied_shipping_voucher');
              const orderV = sessionStorage.getItem('nexus_applied_order_voucher');
              const legacyV = sessionStorage.getItem('nexus_applied_voucher');
              const codes = [
                shipV ? JSON.parse(shipV)?.code : null,
                orderV ? JSON.parse(orderV)?.code : null,
                legacyV ? JSON.parse(legacyV)?.code : null,
              ].filter(Boolean);
              savedCoupon = [...new Set(codes)].join(',') || null;
            } catch {
              // ignore
            }

            const activeAddr = pendingAddressRef.current || selectedAddressRef.current || selectedAddress;
            if (parcelMetricsReady && activeAddr && (activeAddr.street || activeAddr.addressLine || activeAddr.city || activeAddr.ward)) {
              await fetchShippingOptions(session.checkoutId, activeAddr, savedCoupon);
            }
          } else {
            throw new Error('Không nhận được mã phiên thanh toán từ máy chủ.');
          }
        } catch (err) {
          if (isBuyNow) {
            await syncLocalCartToBackend(allLocalItems, { replaceServerCart: true }).catch(() => {});
          }
          console.warn('Backend checkout initialize notice:', err);
          setCheckoutError(err?.message || 'Không thể khởi tạo phiên thanh toán. Vui lòng làm mới trang hoặc thử lại.');
        } finally {
          setIsInitializingSession(false);
        }
      })();
      if (isBuyNow) setPendingBuyNowSyncPromise(runInit);
      await runInit;
    },
    [buildCheckoutInitializeOptions, fetchShippingOptions, parcelMetricsReady, selectedAddress]
  );

  useEffect(() => {
    if (currentStep === 'success') return;
    if (initAttemptedRef.current) return;
    initAttemptedRef.current = true;
    initSession();
  }, [currentStep, initSession]);

  const handleRefreshShippingOptions = useCallback(
    async (addressForm) => {
      setSelectedAddress(addressForm);
      selectedAddressRef.current = addressForm;
      if (!checkoutSession?.checkoutId) {
        pendingAddressRef.current = addressForm;
        return;
      }
      let savedCoupon = null;
      try {
        const shipV = sessionStorage.getItem('nexus_applied_shipping_voucher');
        const orderV = sessionStorage.getItem('nexus_applied_order_voucher');
        const legacyV = sessionStorage.getItem('nexus_applied_voucher');
        const codes = [
          shipV ? JSON.parse(shipV)?.code : null,
          orderV ? JSON.parse(orderV)?.code : null,
          legacyV ? JSON.parse(legacyV)?.code : null,
        ].filter(Boolean);
        savedCoupon = [...new Set(codes)].join(',') || null;
      } catch {
        // ignore
      }
      await fetchShippingOptions(checkoutSession.checkoutId, addressForm, savedCoupon);
    },
    [checkoutSession, fetchShippingOptions]
  );

  // Numeric step for the Top Nav
  const activeStepNumber = currentStep === 'checkout' ? 1 : 3;

  /**
   * Places the order against commerce-service and, for VNPAY, hands the buyer over to the gateway.
   * Nothing is faked on failure: the buyer stays on the form with the backend's error message.
   */
  const handleSubmitCheckout = async (orderPayload) => {
    if (submitOrderLockRef.current || isSubmittingOrder || isRedirecting) {
      return;
    }
    setCheckoutError('');

    if (!getAccessToken()) {
      navigate(`/login?redirect=${encodeURIComponent('/checkout')}`);
      return;
    }
    let activeSession = checkoutSession;
    if (isCheckoutSessionInvalid(activeSession)) {
      try {
        activeSession = await reinitializeActiveCheckout();
      } catch (recoveryErr) {
        console.warn('Session auto-recovery notice:', recoveryErr);
      }
    }

    if (!activeSession?.checkoutId) {
      setCheckoutError('Phiên thanh toán chưa sẵn sàng. Vui lòng làm mới trang hoặc quay lại giỏ hàng và thử lại.');
      return;
    }

    submitOrderLockRef.current = true;
    setIsSubmittingOrder(true);
    try {
      const rawAddressId = orderPayload.shippingAddressId || selectedAddress?.id || null;
      const effectiveShippingAddressId =
        typeof rawAddressId === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawAddressId.trim())
          ? rawAddressId.trim()
          : null;
      const baseShippingAddr = orderPayload.shippingAddressDto || orderPayload.shippingDetails;
      const shippingAddr = effectiveShippingAddressId
        ? { ...baseShippingAddr, shippingAddressId: effectiveShippingAddressId }
        : baseShippingAddr;

      {
        // Reuse the quote already displayed to the buyer. Query GHN again only if
        // there is no usable in-memory quote (e.g. after a recovered session).
        let currentOptions = shippingOptions;
        if (!Array.isArray(currentOptions) || currentOptions.length === 0) {
          try {
            currentOptions = await getShippingOptions(activeSession.checkoutId, shippingAddr, parcelMetrics);
            if (Array.isArray(currentOptions) && currentOptions.length > 0) {
              setShippingOptions(currentOptions);
            }
          } catch (optErr) {
            const optCode = String(optErr?.code || '');
            const optMsg = String(optErr?.message || '').toLowerCase();
            if (
              optCode === 'COMMERCE_COM_INVALID_REQUEST' ||
              optCode === 'FUL_INVALID_SHIPPING_ADDRESS' ||
              optMsg.includes('shipping address')
            ) {
              throw optErr;
            }
            console.warn('Failed to query shipping options during checkout submit, attempting session recovery:', optErr);
            try {
              const recoveredSession = await reinitializeActiveCheckout();
              if (recoveredSession?.checkoutId) {
                activeSession = recoveredSession;
                currentOptions = await getShippingOptions(activeSession.checkoutId, shippingAddr, parcelMetrics);
                if (Array.isArray(currentOptions) && currentOptions.length > 0) {
                  setShippingOptions(currentOptions);
                }
              } else {
                currentOptions = shippingOptions;
              }
            } catch {
              currentOptions = shippingOptions;
            }
          }
        }

        // Always pick the quote from the fresh currentOptions returned by getShippingOptions
        const chosenDeliveryId = deliveryMethod || orderPayload.selectedShippingOption?.id || 'standard';
        const selectCandidateFromOptions = (opts) =>
          (Array.isArray(opts) &&
            opts.length > 0 &&
            (opts.find((o) => o.id === chosenDeliveryId) ||
              opts.find((o) => o.quoteId === orderPayload.selectedShippingOption?.quoteId) ||
              opts.find((o) => o.carrierCode === 'GHN') ||
              opts[0])) ||
          orderPayload.selectedShippingOption;

        let candidateOpt = selectCandidateFromOptions(currentOptions);
        let effectiveQuoteId =
          candidateOpt?.quoteId ||
          (Array.isArray(currentOptions) && currentOptions[0]?.quoteId);

        if (!effectiveQuoteId) {
          throw new Error('Chưa thể lấy cước vận chuyển từ đơn vị vận chuyển (GHN). Vui lòng thử lại sau.');
        }

        // Synchronize latest shipping address & carrier quote into session snapshot
        try {
          activeSession = await confirmShipping(activeSession.checkoutId, {
            quoteId: effectiveQuoteId,
            carrierCode: candidateOpt?.carrierCode || 'GHN',
            serviceTypeCode: candidateOpt?.serviceTypeCode || 'STANDARD',
            shippingAddress: shippingAddr,
            ...(effectiveShippingAddressId ? { shippingAddressId: effectiveShippingAddressId } : {}),
            couponCode: orderPayload.couponCode,
          });
          setCheckoutSession(activeSession);
        } catch (confirmErr) {
          const errCode = String(confirmErr?.code || '');
          const errMsg = String(confirmErr?.message || '').toLowerCase();
          const isSavedAddressRejected =
            errCode === 'COMMERCE_COM_INVALID_REQUEST' &&
            (errMsg.includes('shipping address') || errMsg.includes('does not belong'));
          if (isSavedAddressRejected) {
            throw confirmErr;
          }
          const isSessionOrQuoteError =
            confirmErr?.status === 400 ||
            confirmErr?.status === 404 ||
            errCode.includes('EXPIRED') ||
            errCode.includes('CLOSED') ||
            errCode.includes('ALREADY_COMPLETED') ||
            errCode.includes('NOT_FOUND') ||
            errCode.includes('SHIPPING_QUOTE') ||
            errCode.includes('SHIPPING_ADDRESS') ||
            errMsg.includes('expired') ||
            errMsg.includes('closed') ||
            errMsg.includes('invalid') ||
            errMsg.includes('refresh');

          if (isSessionOrQuoteError) {
            console.warn('Checkout session or shipping quote expired/invalid, re-initializing & retrying...', confirmErr);
            const recoveredSession = await reinitializeActiveCheckout();
            if (recoveredSession?.checkoutId) {
              activeSession = recoveredSession;
            }
            const freshOpts = await getShippingOptions(activeSession.checkoutId, shippingAddr, parcelMetrics);
            if (Array.isArray(freshOpts) && freshOpts.length > 0) {
              setShippingOptions(freshOpts);
              candidateOpt = selectCandidateFromOptions(freshOpts);
              effectiveQuoteId = candidateOpt?.quoteId || freshOpts[0].quoteId;
            } else {
              throw new Error('Chưa thể lấy cước vận chuyển từ đơn vị vận chuyển (GHN). Vui lòng thử lại sau.', {
                cause: confirmErr,
              });
            }
            activeSession = await confirmShipping(activeSession.checkoutId, {
              quoteId: effectiveQuoteId,
              carrierCode: candidateOpt?.carrierCode || 'GHN',
              serviceTypeCode: candidateOpt?.serviceTypeCode || 'STANDARD',
              shippingAddress: shippingAddr,
              ...(effectiveShippingAddressId ? { shippingAddressId: effectiveShippingAddressId } : {}),
              couponCode: orderPayload.couponCode,
            });
            setCheckoutSession(activeSession);
          } else if (confirmErr?.code && confirmErr.code !== 'NETWORK_ERROR') {
            throw confirmErr;
          }
        }
      }

      const placedOrder = await placeOrder({
        checkoutId: activeSession.checkoutId,
        paymentMethod: orderPayload.paymentMethod,
        note: orderPayload.shippingDetails?.orderNote || orderNote,
      });

      const enrichedPayload = {
        ...orderPayload,
        backendOrder: placedOrder,
        pricing: {
          subtotal: Number(placedOrder.subtotal ?? orderPayload.pricing?.subtotal ?? 0),
          shippingFee: Number(placedOrder.shippingFee ?? orderPayload.pricing?.shippingFee ?? 0),
          discountAmount: Number(placedOrder.discountAmount ?? orderPayload.pricing?.discountAmount ?? 0),
          totalAmount: Number(placedOrder.totalAmount ?? orderPayload.pricing?.totalAmount ?? 0),
        },
      };
      setCompletedOrder(enrichedPayload);
      setOrderId(placedOrder.orderNumber || placedOrder.orderId || '');

      if (orderPayload.paymentMethod === 'VNPAY') {
        const orderItemsWithCartIdentity = Array.isArray(placedOrder.items) && placedOrder.items.length > 0
          ? placedOrder.items.map((oi) => {
              const matchedLocal = items.find(
                (li) =>
                  String(li.productId || li.id || '').toLowerCase() === String(oi.productId || '').toLowerCase() &&
                  (!oi.skuId || !li.skuId || String(li.skuId).toLowerCase() === String(oi.skuId).toLowerCase())
              );
              return matchedLocal
                ? {
                    ...oi,
                    cartItemId: oi.cartItemId || matchedLocal.cartItemId || matchedLocal.serverCartItemId,
                    serverCartItemId: oi.serverCartItemId || matchedLocal.serverCartItemId || matchedLocal.cartItemId,
                  }
                : oi;
            })
          : items;
        savePendingPurchasedItems(placedOrder.orderId, orderItemsWithCartIdentity);
        setIsRedirecting(true);
        // commerce-service already opens a VNPAY session when the order is placed
        let paymentUrl = placedOrder.paymentUrl;
        if (!paymentUrl) {
          const payment = await initiatePayment({
            orderId: placedOrder.orderId,
            provider: 'VNPAY',
            amount: placedOrder.totalAmount,
          });
          paymentUrl = payment?.paymentUrl;
        }
        if (!paymentUrl) {
          throw new Error(
            'Đơn hàng đã được tạo nhưng chưa có liên kết thanh toán VNPAY. Vui lòng vào mục "Đơn hàng của tôi" để thanh toán lại.'
          );
        }
        window.location.href = paymentUrl;
        return;
      }

      // COD / WALLET: only remove the purchased items from local cart, leaving unchecked items intact
      removePurchasedItemsLocally(placedOrder.items || items);
      const finalOrderNumber = placedOrder.orderNumber || placedOrder.orderId || '';
      try {
        sessionStorage.setItem(
          CHECKOUT_SUCCESS_STORAGE_KEY,
          JSON.stringify({
            orderId: finalOrderNumber,
            orderData: enrichedPayload,
            savedAt: Date.now(),
          })
        );
        if (typeof window !== 'undefined' && finalOrderNumber && window.history?.replaceState) {
          window.history.replaceState(null, '', `/checkout?order=${encodeURIComponent(finalOrderNumber)}`);
        }
      } catch {
        // ignore storage/history errors
      }
      setCurrentStep('success');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setIsRedirecting(false);
      setCheckoutError(err?.message || 'Không thể đặt hàng. Vui lòng thử lại.');
    } finally {
      submitOrderLockRef.current = false;
      setIsSubmittingOrder(false);
    }
  };

  const showEmptyState =
    currentStep === 'checkout' && !isInitializingSession && items.length === 0;

  return (
    <div className="min-h-screen bg-[#FAF9F5] flex flex-col font-sans text-[#222222] antialiased selection:bg-[#E46E2E]/20 selection:text-[#E46E2E]">
      {/* Shared Header: Checkout Top Navigation with 3-Step Progress */}
      <CheckoutTopNav currentStep={activeStepNumber} />

      {/* Main Multi-Step Checkout Body */}
      <main className="flex-1">
        {currentStep === 'checkout' && isInitializingSession && items.length === 0 && (
              <div
                role="status"
                aria-live="polite"
                className="max-w-xl mx-auto my-20 px-6 text-center text-sm font-semibold text-[#71717A] animate-pulse"
              >
                Đang chuẩn bị phiên thanh toán...
              </div>
            )}

            {showEmptyState && (
              <div className="max-w-xl mx-auto my-20 px-6 text-center space-y-4">
                <span className="material-symbols-outlined text-5xl text-[#71717A]">shopping_bag</span>
                <h2 className="text-xl font-bold text-[#222222]">Giỏ hàng của bạn đang trống</h2>
                <p className="text-sm text-[#71717A]">
                  Hãy thêm sản phẩm vào giỏ hàng trước khi tiến hành thanh toán.
                </p>
                {checkoutError && (
                  <p role="alert" className="text-xs font-medium text-rose-600">
                    {checkoutError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => navigate('/products')}
                  className="inline-flex items-center gap-2 px-6 h-11 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Khám phá sản phẩm
                </button>
              </div>
            )}

            {currentStep === 'checkout' && items.length > 0 && (
              <CheckoutStepForm
                items={items}
                onSubmitCheckout={handleSubmitCheckout}
                selectedAddress={selectedAddress}
                setSelectedAddress={setSelectedAddress}
                deliveryMethod={deliveryMethod}
                setDeliveryMethod={setDeliveryMethod}
                paymentMethod={paymentMethod}
                setPaymentMethod={setPaymentMethod}
                orderNote={orderNote}
                setOrderNote={setOrderNote}
                isRedirecting={isRedirecting}
                checkoutSession={checkoutSession}
                shippingOptions={shippingOptions}
                shippingQuoteStatus={shippingQuoteStatus}
                shippingQuoteError={shippingQuoteError}
                onRefreshShippingOptions={handleRefreshShippingOptions}
                isSubmittingOrder={isSubmittingOrder}
                checkoutError={checkoutError}
                parcelMetrics={parcelMetrics}
                isInitializingSession={isInitializingSession}
                buyerWallet={buyerWallet}
                isLoadingWallet={isLoadingWallet}
              />
            )}

            {currentStep === 'success' && (
              <Suspense fallback={<div className="h-64 rounded-2xl bg-[#F3EFE8]/60 animate-pulse my-6" />}>
                <CheckoutStepSuccess orderData={completedOrder} orderId={orderId} />
              </Suspense>
            )}
      </main>

      {/* Global Footer */}
      <Suspense fallback={null}>
        <CatalogFooter />
      </Suspense>
    </div>
  );
};

export default CheckoutPage;
