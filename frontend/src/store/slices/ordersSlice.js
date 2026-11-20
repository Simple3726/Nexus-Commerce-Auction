import { createSlice, isTestEnvironment } from '../reduxEngine';
import { ORDER_STATUS_META } from '../../api/orders';

export const ORDERS_TTL_MS = 3 * 60 * 1000; // 3 minutes

function applyRealtimePatch(existing, event) {
  if (!existing || !event) return existing;
  const incomingVersion = typeof event.version === 'number' ? event.version : null;
  const currentVersion = typeof existing._realtimeVersion === 'number' ? existing._realtimeVersion : null;
  if (incomingVersion !== null && currentVersion !== null && incomingVersion < currentVersion) {
    return existing;
  }

  const nextStatus = String(event.newStatus || event.status || existing.status || '').toUpperCase();
  const meta = ORDER_STATUS_META[nextStatus];
  return {
    ...existing,
    status: nextStatus || existing.status,
    statusLabel: event.statusLabel || meta?.label || existing.statusLabel,
    statusTone: meta?.tone || existing.statusTone,
    trackingNumber: event.trackingNumber ?? existing.trackingNumber,
    statusLockedByAdmin:
      typeof event.statusLockedByAdmin === 'boolean'
        ? event.statusLockedByAdmin
        : existing.statusLockedByAdmin,
    updatedAt: event.changedAt || existing.updatedAt,
    _realtimeVersion: incomingVersion !== null ? incomingVersion : existing._realtimeVersion,
    _updatedAt: Date.now(),
  };
}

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
    patchOrderRealtime(state, action) {
      const event = action.payload;
      const targetId = event?.orderId || event?.id;
      if (!targetId) return;
      const key = String(targetId);

      const currentById = state.ordersById?.[key];
      if (currentById) {
        state.ordersById = {
          ...state.ordersById,
          [key]: applyRealtimePatch(currentById, event),
        };
      }

      const nextTabs = {};
      let tabsChanged = false;
      Object.entries(state.ordersListByTab || {}).forEach(([tabKey, tabEntry]) => {
        if (!tabEntry || !Array.isArray(tabEntry.items)) {
          nextTabs[tabKey] = tabEntry;
          return;
        }
        let itemUpdated = false;
        const nextItems = tabEntry.items.map((item) => {
          const itemId = item?.id || item?.orderId;
          if (itemId && String(itemId) === key) {
            itemUpdated = true;
            return applyRealtimePatch(item, event);
          }
          return item;
        });
        if (itemUpdated) {
          tabsChanged = true;
          nextTabs[tabKey] = {
            ...tabEntry,
            items: nextItems,
          };
        } else {
          nextTabs[tabKey] = tabEntry;
        }
      });

      if (tabsChanged) {
        state.ordersListByTab = nextTabs;
      }
    },
  },
});

export const {
  setOrdersForTab,
  upsertOrderDetail,
  invalidateOrdersCache,
  patchOrderRealtime,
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

