import { createSlice, isTestEnvironment } from '../reduxEngine';

export const WALLET_TTL_MS = 2 * 60 * 1000; // 2 minutes
export const SHIPPING_LOCATIONS_TTL_MS = 60 * 60 * 1000; // 1 hour
export const SHIPPING_GEO_TTL_MS = SHIPPING_LOCATIONS_TTL_MS;
export const SHIPPING_QUOTE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const SHIPPING_ADDRESSES_TTL_MS = 5 * 60 * 1000; // 5 minutes

export function buildShippingQuoteCacheKey(address = {}, parcelMetrics = {}) {
  if (!address) return '';
  const city = String(address.city || address.province || '').trim().toLowerCase();
  const district = String(address.district || '').trim().toLowerCase();
  const ward = String(address.ward || '').trim().toLowerCase();
  const street = String(address.street || address.addressLine || address.streetAddress || '')
    .trim()
    .toLowerCase();
  if (!city && !ward && !street) return '';
  const weight = Number(parcelMetrics?.totalWeightGrams || 500);
  const length = Number(parcelMetrics?.lengthCm || 20);
  const width = Number(parcelMetrics?.widthCm || 15);
  const height = Number(parcelMetrics?.heightCm || 10);
  return `${city}|${district}|${ward}|${street}|${weight}_${length}_${width}_${height}`;
}

const walletShippingSlice = createSlice({
  name: 'walletShipping',
  initialState: () => ({
    buyerWallet: null,
    buyerWalletOwnerId: null,
    buyerWalletFetchedAt: 0,
    transactions: null,
    transactionsOwnerId: null,
    transactionsFetchedAt: 0,
    payouts: null,
    payoutsOwnerId: null,
    payoutsFetchedAt: 0,
    provinces: null,
    provincesFetchedAt: 0,
    wardsByProvinceId: {},
    shippingQuotesByKey: {},
    savedAddresses: null,
    savedAddressesFetchedAt: 0,
  }),
  reducers: {
    setBuyerWalletCache(state, action) {
      const payload = action.payload;
      if (!payload) return;
      const isEnvelope =
        typeof payload === 'object' &&
        'data' in payload &&
        payload.data !== undefined &&
        !('balance' in payload) &&
        !('availableBalance' in payload);
      const walletData = isEnvelope ? payload.data : payload;
      if (!walletData) return;
      const rawOwner = isEnvelope
        ? payload.userId || walletData.userId || null
        : walletData.userId || null;
      const normalizedOwner = rawOwner ? String(rawOwner) : null;

      if (
        state.buyerWalletOwnerId &&
        normalizedOwner &&
        state.buyerWalletOwnerId !== normalizedOwner
      ) {
        state.transactions = null;
        state.transactionsOwnerId = null;
        state.transactionsFetchedAt = 0;
        state.payouts = null;
        state.payoutsOwnerId = null;
        state.payoutsFetchedAt = 0;
      }

      state.buyerWallet = walletData;
      state.buyerWalletOwnerId = normalizedOwner;
      state.buyerWalletFetchedAt = Date.now();
    },
    setBuyerWalletTransactionsCache(state, action) {
      const payload = action.payload;
      const isEnvelope =
        payload &&
        !Array.isArray(payload) &&
        typeof payload === 'object' &&
        Array.isArray(payload.items);
      const items = Array.isArray(payload) ? payload : isEnvelope ? payload.items : null;
      if (Array.isArray(items)) {
        const rawOwner = isEnvelope ? payload.userId || state.buyerWalletOwnerId : state.buyerWalletOwnerId;
        state.transactions = items;
        state.transactionsOwnerId = rawOwner ? String(rawOwner) : null;
        state.transactionsFetchedAt = Date.now();
      }
    },
    setBuyerPayoutsCache(state, action) {
      const payload = action.payload;
      const isEnvelope =
        payload &&
        !Array.isArray(payload) &&
        typeof payload === 'object' &&
        Array.isArray(payload.items);
      const items = Array.isArray(payload) ? payload : isEnvelope ? payload.items : null;
      if (Array.isArray(items)) {
        const rawOwner = isEnvelope ? payload.userId || state.buyerWalletOwnerId : state.buyerWalletOwnerId;
        state.payouts = items;
        state.payoutsOwnerId = rawOwner ? String(rawOwner) : null;
        state.payoutsFetchedAt = Date.now();
      }
    },
    invalidateBuyerWalletCache(state) {
      state.buyerWalletFetchedAt = 0;
      state.transactionsFetchedAt = 0;
      state.payoutsFetchedAt = 0;
    },
    clearBuyerWalletCache(state) {
      state.buyerWallet = null;
      state.buyerWalletOwnerId = null;
      state.buyerWalletFetchedAt = 0;
      state.transactions = null;
      state.transactionsOwnerId = null;
      state.transactionsFetchedAt = 0;
      state.payouts = null;
      state.payoutsOwnerId = null;
      state.payoutsFetchedAt = 0;
    },
    setShippingProvincesCache(state, action) {
      if (Array.isArray(action.payload) && action.payload.length > 0) {
        state.provinces = action.payload;
        state.provincesFetchedAt = Date.now();
      }
    },
    setShippingWardsCache(state, action) {
      const { provinceId, wards, items } = action.payload || {};
      const list = Array.isArray(wards) ? wards : Array.isArray(items) ? items : null;
      if (!provinceId || !list) return;
      const now = Date.now();
      state.wardsByProvinceId = {
        ...state.wardsByProvinceId,
        [String(provinceId)]: {
          items: list,
          loadedAt: now,
          _fetchedAt: now,
        },
      };
    },
    setShippingQuotesCache(state, action) {
      const { quoteKey, options, checkoutId } = action.payload || {};
      if (!quoteKey || !Array.isArray(options) || options.length === 0) return;
      const now = Date.now();
      state.shippingQuotesByKey = {
        ...state.shippingQuotesByKey,
        [String(quoteKey)]: {
          options,
          checkoutId: checkoutId || null,
          loadedAt: now,
        },
      };
    },
    setSavedAddressesCache(state, action) {
      if (Array.isArray(action.payload)) {
        state.savedAddresses = action.payload;
        state.savedAddressesFetchedAt = Date.now();
      }
    },
    invalidateSavedAddressesCache(state) {
      state.savedAddressesFetchedAt = 0;
    },
  },
});

export const {
  setBuyerWalletCache,
  setBuyerWalletTransactionsCache,
  setBuyerPayoutsCache,
  invalidateBuyerWalletCache,
  clearBuyerWalletCache,
  setShippingProvincesCache,
  setShippingWardsCache,
  setShippingQuotesCache,
  setSavedAddressesCache,
  invalidateSavedAddressesCache,
} = walletShippingSlice.actions;

export const setProvincesCache = setShippingProvincesCache;
export const setWardsForProvinceCache = setShippingWardsCache;

export const selectCachedBuyerWallet = (state, expectedUserId = null) => {
  if (isTestEnvironment()) return null;
  const ws = state?.walletShipping;
  if (!ws?.buyerWallet) return null;
  if (expectedUserId) {
    const ownerId = ws.buyerWalletOwnerId || ws.buyerWallet?.userId || null;
    if (!ownerId || String(ownerId) !== String(expectedUserId)) {
      return null;
    }
  }
  return {
    data: ws.buyerWallet,
    loadedAt: ws.buyerWalletFetchedAt || 0,
  };
};

export const selectCachedWalletTransactions = (state, expectedUserId = null) => {
  if (isTestEnvironment()) return null;
  const ws = state?.walletShipping;
  if (!Array.isArray(ws?.transactions)) return null;
  if (expectedUserId) {
    const ownerId = ws.transactionsOwnerId || ws.buyerWalletOwnerId || ws.buyerWallet?.userId || null;
    if (!ownerId || String(ownerId) !== String(expectedUserId)) {
      return null;
    }
  }
  return {
    items: ws.transactions,
    loadedAt: ws.transactionsFetchedAt || 0,
  };
};

export const selectCachedWalletPayouts = (state, expectedUserId = null) => {
  if (isTestEnvironment()) return null;
  const ws = state?.walletShipping;
  if (!Array.isArray(ws?.payouts)) return null;
  if (expectedUserId) {
    const ownerId = ws.payoutsOwnerId || ws.buyerWalletOwnerId || ws.buyerWallet?.userId || null;
    if (!ownerId || String(ownerId) !== String(expectedUserId)) {
      return null;
    }
  }
  return {
    items: ws.payouts,
    loadedAt: ws.payoutsFetchedAt || 0,
  };
};

export const selectCachedProvinces = (state) => {
  if (isTestEnvironment()) return null;
  const ws = state?.walletShipping;
  if (!Array.isArray(ws?.provinces) || ws.provinces.length === 0) return null;
  return {
    items: ws.provinces,
    loadedAt: ws.provincesFetchedAt || 0,
  };
};

export const selectCachedWardsByProvince = (state, provinceId) => {
  if (!provinceId || isTestEnvironment()) return null;
  const entry = state?.walletShipping?.wardsByProvinceId?.[String(provinceId)];
  if (!entry || !Array.isArray(entry.items)) return null;
  return {
    items: entry.items,
    loadedAt: entry.loadedAt || entry._fetchedAt || 0,
  };
};

export const selectCachedShippingQuotes = (state, quoteKey) => {
  if (!quoteKey || isTestEnvironment()) return null;
  const entry = state?.walletShipping?.shippingQuotesByKey?.[String(quoteKey)];
  if (!entry || !Array.isArray(entry.options) || entry.options.length === 0) return null;
  return {
    options: entry.options,
    checkoutId: entry.checkoutId || null,
    loadedAt: entry.loadedAt || 0,
  };
};

export const selectCachedSavedAddresses = (state) => {
  if (isTestEnvironment()) return null;
  const ws = state?.walletShipping;
  if (!Array.isArray(ws?.savedAddresses) || ws.savedAddresses.length === 0) return null;
  return {
    items: ws.savedAddresses,
    loadedAt: ws.savedAddressesFetchedAt || 0,
  };
};

export default walletShippingSlice.reducer;

