import { createSlice, isTestEnvironment } from '../reduxEngine';

export const AUCTION_TTL_MS = 2 * 60 * 1000; // 2 minutes

const auctionSlice = createSlice({
  name: 'auction',
  initialState: () => ({
    auctionsById: {},
    auctionIdBySlug: {},
    discoveryList: null,
    discoveryFetchedAt: 0,
    myBidsCacheByKey: {},
  }),
  reducers: {
    setAuctionDiscoveryCache(state, action) {
      const list = Array.isArray(action.payload) ? action.payload : [];
      const nextById = { ...state.auctionsById };
      const nextBySlug = { ...state.auctionIdBySlug };
      const ids = [];
      const now = Date.now();

      list.forEach((lot) => {
        const id = lot?.id || lot?.auctionId;
        if (!id) return;
        const key = String(id);
        ids.push(key);
        nextById[key] = {
          ...(nextById[key] || {}),
          ...lot,
          _updatedAt: now,
        };
        if (lot?.slug) {
          nextBySlug[String(lot.slug).trim().toLowerCase()] = key;
        }
      });

      state.auctionsById = nextById;
      state.auctionIdBySlug = nextBySlug;
      state.discoveryList = {
        ids,
        items: list,
        loadedAt: now,
        _fetchedAt: now,
      };
      state.discoveryFetchedAt = now;
    },
    upsertAuctionDetail(state, action) {
      const lot = action.payload;
      const id = lot?.id || lot?.auctionId;
      if (!id) return;
      const key = String(id);
      state.auctionsById = {
        ...state.auctionsById,
        [key]: {
          ...(state.auctionsById[key] || {}),
          ...lot,
          _hasFullDetail: true,
          _updatedAt: Date.now(),
        },
      };
      if (lot?.slug) {
        state.auctionIdBySlug = {
          ...state.auctionIdBySlug,
          [String(lot.slug).trim().toLowerCase()]: key,
        };
      }
    },
    setMyBidsCacheEntry(state, action) {
      const { key, items, totalPages, totalElements } = action.payload || {};
      if (!key) return;
      const now = Date.now();
      const safeItems = Array.isArray(items) ? items : [];
      state.myBidsCacheByKey = {
        ...state.myBidsCacheByKey,
        [key]: {
          items: safeItems,
          totalPages: Math.max(1, Number(totalPages || 1)),
          totalElements:
            totalElements !== undefined && totalElements !== null
              ? Number(totalElements)
              : safeItems.length,
          loadedAt: now,
          _fetchedAt: now,
        },
      };
    },
  },
});

export const {
  setAuctionDiscoveryCache,
  upsertAuctionDetail,
  setMyBidsCacheEntry,
} = auctionSlice.actions;

export const selectAuctionById = (state, auctionIdOrSlug) => {
  if (!auctionIdOrSlug || isTestEnvironment()) return null;
  const rawKey = String(auctionIdOrSlug).trim();
  const byId = state?.auction?.auctionsById?.[rawKey];
  if (byId) return byId;
  const mappedId = state?.auction?.auctionIdBySlug?.[rawKey.toLowerCase()];
  if (mappedId) {
    return state?.auction?.auctionsById?.[mappedId] || null;
  }
  return null;
};

export const selectMyBidsCache = (state, key) => {
  if (!key || isTestEnvironment()) return null;
  return state?.auction?.myBidsCacheByKey?.[key] || null;
};

export default auctionSlice.reducer;

