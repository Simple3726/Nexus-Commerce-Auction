import { createSlice, isTestEnvironment } from '../reduxEngine';

export const ORDERS_TTL_MS = 3 * 60 * 1000; // 3 minutes

const ordersSlice = createSlice({
  name: 'orders',
  initialState: () => ({
    ordersById: {},
    ordersListByTab: {},
    lastAllOrdersFetchedAt: 0,
  }),
  reducers: {
    setOrdersForTab(state, action) {
      const { tab = 'ALL', orders, items } = action.payload || {};
      const rawList = Array.isArray(orders) ? orders : Array.isArray(items) ? items : [];
      const list = rawList;
      const nextById = { ...state.ordersById };
      const now = Date.now();

      list.forEach((ord) => {
        const id = ord?.id || ord?.orderId;
        if (!id) return;
        const key = String(id);
        nextById[key] = {
          ...(nextById[key] || {}),
          ...ord,
          _updatedAt: now,
        };
      });

      state.ordersById = nextById;
      state.ordersListByTab = {
        ...state.ordersListByTab,
        [tab]: {
          items: list,
          hasCached: true,
          loadedAt: now,
          _fetchedAt: now,
        },
      };
      if (tab === 'ALL') {
        state.lastAllOrdersFetchedAt = now;
      }
    },
    upsertOrderDetail(state, action) {
      const ord = action.payload;
      const id = ord?.id || ord?.orderId;
      if (!id) return;
      const key = String(id);
      state.ordersById = {
        ...state.ordersById,
        [key]: {
          ...(state.ordersById[key] || {}),
          ...ord,
          _hasFullDetail: true,
          _updatedAt: Date.now(),
        },
      };
    },
    invalidateOrdersCache(state) {
      state.ordersListByTab = {};
      state.lastAllOrdersFetchedAt = 0;
    },
  },
});

export const {
  setOrdersForTab,
  upsertOrderDetail,
  invalidateOrdersCache,
} = ordersSlice.actions;

export const selectCachedOrdersForTab = (state, tab = 'ALL') => {
  if (isTestEnvironment()) return null;
  const entry = state?.orders?.ordersListByTab?.[tab];
  if (entry && Array.isArray(entry.items)) {
    return {
      ...entry,
      hasCached: true,
      loadedAt: entry.loadedAt || entry._fetchedAt || 0,
    };
  }
  if (tab !== 'ALL') {
    const allEntry = state?.orders?.ordersListByTab?.ALL;
    if (allEntry && Array.isArray(allEntry.items) && allEntry.items.length > 0) {
      const filtered = allEntry.items.filter(
        (o) => String(o?.status || '').toUpperCase() === String(tab).toUpperCase()
      );
      return {
        items: filtered,
        hasCached: true,
        loadedAt: allEntry.loadedAt || allEntry._fetchedAt || 0,
        _fetchedAt: allEntry._fetchedAt,
        derivedFromAll: true,
      };
    }
  }
  return null;
};

export const selectOrderById = (state, orderId) => {
  if (!orderId || isTestEnvironment()) return null;
  return state?.orders?.ordersById?.[String(orderId)] || null;
};

export default ordersSlice.reducer;

