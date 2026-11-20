import { createSlice, isTestEnvironment } from '../reduxEngine';

export const AUCTION_TTL_MS = 2 * 60 * 1000; // 2 minutes

const auctionSlice = createSlice({
  name: 'auction',
  initialState: () => ({
    auctionsById: {},
    discoveryList: null,
    discoveryFetchedAt: 0,
    myBidsCacheByKey: {},
  }),
  reducers: {
    setAuctionDiscoveryCache(state, action) {
      const list = Array.isArray(action.payload) ? action.payload : [];
      const nextById = { ...state.auctionsById };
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
      });

      state.auctionsById = nextById;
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

export const selectAuctionById = (state, auctionId) => {
  if (!auctionId || isTestEnvironment()) return null;
  return state?.auction?.auctionsById?.[String(auctionId)] || null;
};

export const selectMyBidsCache = (state, key) => {
  if (!key || isTestEnvironment()) return null;
  return state?.auction?.myBidsCacheByKey?.[key] || null;
};

export default auctionSlice.reducer;

