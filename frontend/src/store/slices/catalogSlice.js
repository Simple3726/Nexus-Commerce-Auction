import { createSlice, createAsyncThunk, isCacheFresh, isTestEnvironment } from '../reduxEngine';
import * as catalogApi from '../../api/catalog';
import * as reviewsApi from '../../api/reviews';
import * as sellerProductsApi from '../../api/seller/products';
import { toSlug, isUuid, saveSlugMapping } from '../../utils/productSlug';
import { fetchRelatedProductsFor } from '../../utils/relatedProducts';

export const CATALOG_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const CATEGORY_TTL_MS = 30 * 60 * 1000; // 30 minutes

const normalizeProductsIntoDraft = (state, items = [], isFullDetail = false) => {
  if (!Array.isArray(items) || items.length === 0) return;
  const nextById = { ...state.productsById };
  const nextSlugMap = { ...state.slugToId };

  items.forEach((item) => {
    if (!item || !item.id) return;
    const idKey = String(item.id);
    const existing = nextById[idKey] || {};
    const merged = {
      ...existing,
      ...item,
      _hasFullDetail: Boolean(
        !item._incompleteVariants && (isFullDetail || existing._hasFullDetail)
      ),
      _updatedAt: Date.now(),
    };
    delete merged._incompleteVariants;
    nextById[idKey] = merged;

    const explicitSlug = merged.slug ? String(merged.slug).trim() : '';
    if (explicitSlug) {
      nextSlugMap[explicitSlug] = idKey;
      saveSlugMapping(explicitSlug, idKey);
    }
    const displayName = merged.name || merged.title;
    if (displayName) {
      const slug = toSlug(displayName);
      if (slug) {
        nextSlugMap[slug] = idKey;
        saveSlugMapping(slug, idKey);
      }
    }
  });

  state.productsById = nextById;
  state.slugToId = nextSlugMap;
};

/**
 * Thunk to prefetch a product's detail, variants, seller info, and review summary on hover.
 */
export const prefetchProductDetailRedux = createAsyncThunk(
  'catalog/prefetchProductDetail',
  async (productId, { getState }) => {
    if (!productId || isTestEnvironment()) return null;
    const idKey = String(productId);
    const state = getState()?.catalog;
    const existingProduct = state?.productsById?.[idKey];
    const existingExtras = state?.productExtrasById?.[idKey];

    const expectedVariantsCount = Number(
      existingProduct?.variant_count ?? existingProduct?.variantCount ?? 0
    );
    const missingExpectedVariants =
      expectedVariantsCount > 0 &&
      (!Array.isArray(existingProduct?.variants) || existingProduct.variants.length === 0);

    if (
      existingProduct?._hasFullDetail &&
      !missingExpectedVariants &&
      isCacheFresh(existingProduct._updatedAt, CATALOG_TTL_MS) &&
      existingExtras &&
      isCacheFresh(existingExtras._fetchedAt, CATALOG_TTL_MS)
    ) {
      return { product: existingProduct, extras: existingExtras, fromCache: true };
    }

    const data = await catalogApi.getProductById(idKey);
    if (!data || (!data.id && !data.name)) return null;

    const [
      variantsRes,
      sellerInfoRes,
      similarRes,
      compatibleRes,
      relatedRes,
      reviewsRes,
      reviewSummaryRes,
    ] = await Promise.allSettled([
      sellerProductsApi.getProductVariants(data.id, { productImages: data.images }),
      isUuid(data.id) ? catalogApi.getProductSellerInfo(data.id) : Promise.resolve(null),
      catalogApi.getSimilarProducts(data.id, 4),
      catalogApi.getCompatibleProducts(data.id, 4),
      fetchRelatedProductsFor(data),
      isUuid(data.id) ? reviewsApi.getProductReviews(data.id, { page: 1, limit: 50 }) : Promise.resolve(null),
      isUuid(data.id) ? reviewsApi.getProductReviewSummary(data.id) : Promise.resolve(null),
    ]);

    if (
      variantsRes.status === 'fulfilled' &&
      Array.isArray(variantsRes.value) &&
      variantsRes.value.length > 0
    ) {
      data.variants = variantsRes.value;
    }

    const expectedVariants = Number(data?.variant_count ?? data?.variantCount ?? 0);
    const hasLoadedVariants =
      expectedVariants === 0 || (Array.isArray(data.variants) && data.variants.length > 0);
    if (!hasLoadedVariants) {
      data._incompleteVariants = true;
    }

    const extras = {
      sellerInfo: sellerInfoRes.status === 'fulfilled' ? sellerInfoRes.value : null,
      similar:
        similarRes.status === 'fulfilled' && Array.isArray(similarRes.value)
          ? similarRes.value
          : [],
      compatible:
        compatibleRes.status === 'fulfilled' && Array.isArray(compatibleRes.value)
          ? compatibleRes.value
          : [],
      related:
        relatedRes.status === 'fulfilled' && Array.isArray(relatedRes.value)
          ? relatedRes.value
          : [],
      reviews:
        reviewsRes.status === 'fulfilled' && Array.isArray(reviewsRes.value?.items)
          ? reviewsRes.value.items
          : [],
      reviewSummary: reviewSummaryRes.status === 'fulfilled' ? reviewSummaryRes.value : null,
      _fetchedAt: Date.now(),
    };

    return { product: data, extras };
  },
  {
    getDedupeKey: (productId) => String(productId || ''),
  }
);

export const fetchGlobalCategoriesRedux = createAsyncThunk(
  'catalog/fetchGlobalCategories',
  async (options = {}, { getState }) => {
    const state = getState()?.catalog;
    if (
      !options?.force &&
      Array.isArray(state?.globalCategories) &&
      state.globalCategories.length > 0 &&
      isCacheFresh(state?.globalCategoriesFetchedAt, CATEGORY_TTL_MS)
    ) {
      return state.globalCategories;
    }
    const res = await catalogApi.getCategories({
      scope: 'GLOBAL',
      limit: 100,
      refresh: Boolean(options?.refresh),
    });
    if (res?.success && Array.isArray(res.data) && res.data.length > 0) {
      const hasAll = res.data.some((c) => c.id === 'all');
      return hasAll ? res.data : [{ id: 'all', name: 'Tất cả danh mục' }, ...res.data];
    }
    return state?.globalCategories || [];
  }
);

const catalogSlice = createSlice({
  name: 'catalog',
  initialState: () => ({
    productsById: {},
    slugToId: {},
    productExtrasById: {},
    reviewSummariesById: {},
    globalCategories: [],
    globalCategoriesFetchedAt: 0,
    megaMenuRootCategories: [],
    megaMenuRootsLoaded: false,
    megaMenuActiveCategoryId: null,
    megaMenuTreeByParent: {},
    homeLiveAuctions: null,
    homeLiveAuctionsFetchedAt: 0,
    homeTrendingProducts: null,
    homeTrendingFetchedAt: 0,
    homeCategoryDepartments: null,
    homeCategoriesFetchedAt: 0,
    privateSaleLots: null,
    privateSaleLotsFetchedAt: 0,
    searchCacheByKey: {},
    storefrontBySellerId: {},
  }),
  reducers: {
    upsertProducts(state, action) {
      if (Array.isArray(action.payload)) {
        normalizeProductsIntoDraft(state, action.payload, false);
        return;
      }
      const { items, isFullDetail = false } = action.payload || {};
      normalizeProductsIntoDraft(state, items, isFullDetail);
    },
    upsertSingleProduct(state, action) {
      const payload = action.payload || {};
      const product = payload.product || (payload.id ? payload : null);
      const extras = payload.extras;
      const isFullDetail = payload.isFullDetail ?? true;
      if (product && product.id) {
        normalizeProductsIntoDraft(state, [product], isFullDetail);
        if (extras) {
          const now = Date.now();
          state.productExtrasById = {
            ...state.productExtrasById,
            [String(product.id)]: {
              ...(state.productExtrasById[String(product.id)] || {}),
              ...extras,
              loadedAt: now,
              _fetchedAt: now,
            },
          };
          if (extras.reviewSummary) {
            state.reviewSummariesById = {
              ...state.reviewSummariesById,
              [String(product.id)]: extras.reviewSummary,
            };
          }
          if (Array.isArray(extras.similar)) {
            normalizeProductsIntoDraft(state, extras.similar, false);
          }
          if (Array.isArray(extras.compatible)) {
            normalizeProductsIntoDraft(state, extras.compatible, false);
          }
          if (Array.isArray(extras.related)) {
            normalizeProductsIntoDraft(state, extras.related, false);
          }
        }
      }
    },
    setProductExtras(state, action) {
      const { productId, ...extras } = action.payload || {};
      if (!productId) return;
      const now = Date.now();
      state.productExtrasById = {
        ...state.productExtrasById,
        [String(productId)]: {
          ...(state.productExtrasById[String(productId)] || {}),
          ...extras,
          loadedAt: now,
          _fetchedAt: now,
        },
      };
    },
    cacheProductReviewSummary(state, action) {
      const { productId, summary } = action.payload || {};
      if (!productId || !summary) return;
      state.reviewSummariesById = {
        ...state.reviewSummariesById,
        [String(productId)]: summary,
      };
    },
    setGlobalCategoriesCache(state, action) {
      if (Array.isArray(action.payload) && action.payload.length > 0) {
        state.globalCategories = action.payload;
        state.globalCategoriesFetchedAt = Date.now();
      }
    },
    setMegaMenuRoots(state, action) {
      const items = Array.isArray(action.payload) ? action.payload : [];
      state.megaMenuRootCategories = items;
      state.megaMenuRootsLoaded = true;
      if (items.length > 0 && !state.megaMenuActiveCategoryId) {
        state.megaMenuActiveCategoryId = items[0].id;
      }
    },
    setMegaMenuActiveCategory(state, action) {
      state.megaMenuActiveCategoryId = action.payload;
    },
    setMegaMenuTreeForParent(state, action) {
      const { parentId, tree } = action.payload || {};
      if (!parentId || !tree) return;
      state.megaMenuTreeByParent = {
        ...state.megaMenuTreeByParent,
        [String(parentId)]: tree,
      };
    },
    setHomeLiveAuctionsCache(state, action) {
      const { mapped, rawItems } = action.payload || {};
      state.homeLiveAuctions = Array.isArray(mapped) ? mapped : [];
      state.homeLiveAuctionsFetchedAt = Date.now();
      if (Array.isArray(rawItems)) {
        normalizeProductsIntoDraft(state, rawItems, false);
      }
    },
    setHomeTrendingProductsCache(state, action) {
      const { mapped, rawItems } = action.payload || {};
      state.homeTrendingProducts = Array.isArray(mapped) ? mapped : [];
      state.homeTrendingFetchedAt = Date.now();
      if (Array.isArray(rawItems)) {
        normalizeProductsIntoDraft(state, rawItems, false);
      }
    },
    setHomeCategoryDepartmentsCache(state, action) {
      state.homeCategoryDepartments = Array.isArray(action.payload) ? action.payload : [];
      state.homeCategoriesFetchedAt = Date.now();
    },
    setPrivateSaleLotsCache(state, action) {
      const { mapped, rawItems } = action.payload || {};
      state.privateSaleLots = Array.isArray(mapped) ? mapped : [];
      state.privateSaleLotsFetchedAt = Date.now();
      if (Array.isArray(rawItems)) {
        normalizeProductsIntoDraft(state, rawItems, false);
      }
    },
    setSearchCacheEntry(state, action) {
      const { key, items, pagination } = action.payload || {};
      if (!key) return;
      state.searchCacheByKey = {
        ...state.searchCacheByKey,
        [key]: {
          items: Array.isArray(items) ? items : [],
          pagination: pagination || null,
          _fetchedAt: Date.now(),
        },
      };
      if (Array.isArray(items)) {
        normalizeProductsIntoDraft(state, items, false);
      }
    },
    setSellerStorefrontCache(state, action) {
      const { sellerId, data } = action.payload || {};
      if (!sellerId || !data) return;
      state.storefrontBySellerId = {
        ...state.storefrontBySellerId,
        [String(sellerId)]: {
          ...data,
          _fetchedAt: Date.now(),
        },
      };
      if (Array.isArray(data.allProducts)) {
        normalizeProductsIntoDraft(state, data.allProducts, false);
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(prefetchProductDetailRedux.fulfilled, (state, action) => {
        const { product, extras } = action.payload || {};
        if (product && product.id) {
          normalizeProductsIntoDraft(state, [product], true);
          if (extras) {
            state.productExtrasById = {
              ...state.productExtrasById,
              [String(product.id)]: extras,
            };
          }
        }
      })
      .addCase(fetchGlobalCategoriesRedux.fulfilled, (state, action) => {
        if (Array.isArray(action.payload) && action.payload.length > 0) {
          state.globalCategories = action.payload;
          state.globalCategoriesFetchedAt = Date.now();
        }
      });
  },
});

export const {
  upsertProducts,
  upsertSingleProduct,
  setProductExtras,
  cacheProductReviewSummary,
  setGlobalCategoriesCache,
  setMegaMenuRoots,
  setMegaMenuActiveCategory,
  setMegaMenuTreeForParent,
  setHomeLiveAuctionsCache,
  setHomeTrendingProductsCache,
  setHomeCategoryDepartmentsCache,
  setPrivateSaleLotsCache,
  setSearchCacheEntry,
  setSellerStorefrontCache,
} = catalogSlice.actions;

export const selectProductByIdOrSlug = (state, idOrSlug) => {
  if (!idOrSlug || isTestEnvironment()) return null;
  const catalog = state?.catalog;
  if (!catalog) return null;
  const raw = String(idOrSlug);
  if (catalog.productsById?.[raw]) {
    return catalog.productsById[raw];
  }
  const mappedId = catalog.slugToId?.[raw] || catalog.slugToId?.[toSlug(raw)];
  if (mappedId && catalog.productsById?.[mappedId]) {
    return catalog.productsById[mappedId];
  }
  return null;
};

export const selectProductExtrasById = (state, productId) => {
  if (!productId || isTestEnvironment()) return null;
  return state?.catalog?.productExtrasById?.[String(productId)] || null;
};

export const selectSellerStorefrontById = (state, sellerId) => {
  if (!sellerId || isTestEnvironment()) return null;
  return state?.catalog?.storefrontBySellerId?.[String(sellerId)] || null;
};

export default catalogSlice.reducer;

