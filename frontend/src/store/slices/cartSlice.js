import { createSlice, createAsyncThunk, isCacheFresh } from '../reduxEngine';
import {
  getCartItems,
  getCartProductCount,
  getUnselectedCartKeys,
  loadCartFromServer,
} from '../../utils/cart';

const CART_SERVER_TTL_MS = 2 * 60 * 1000; // 2 minutes

export const fetchServerCartRedux = createAsyncThunk(
  'cart/fetchServerCart',
  async (options = {}, { getState }) => {
    const state = getState()?.cart;
    if (!options?.force && isCacheFresh(state?.serverLoadedAt, CART_SERVER_TTL_MS)) {
      return getCartItems();
    }
    const items = await loadCartFromServer();
    return Array.isArray(items) ? items : getCartItems();
  }
);

const cartSlice = createSlice({
  name: 'cart',
  initialState: () => {
    const initialItems = getCartItems();
    return {
      items: initialItems,
      count: getCartProductCount(initialItems),
      unselectedKeys: getUnselectedCartKeys(),
      stockByItemKey: {},
      storeNameBySellerId: {},
      serverLoadedAt: 0,
      isLoadingServerCart: false,
    };
  },
  reducers: {
    syncCartFromStorage(state, action) {
      const nextItems = Array.isArray(action.payload) ? action.payload : getCartItems();
      state.items = nextItems;
      state.count = getCartProductCount(nextItems);
      state.unselectedKeys = getUnselectedCartKeys();
    },
    setCartUnselectedKeys(state, action) {
      state.unselectedKeys = Array.isArray(action.payload) ? action.payload : [];
    },
    mergeCartStockMap(state, action) {
      const updates = action.payload;
      if (updates && typeof updates === 'object') {
        state.stockByItemKey = {
          ...state.stockByItemKey,
          ...updates,
        };
      }
    },
    mergeCartStoreNames(state, action) {
      const updates = action.payload;
      if (updates && typeof updates === 'object') {
        state.storeNameBySellerId = {
          ...state.storeNameBySellerId,
          ...updates,
        };
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchServerCartRedux.pending, (state) => {
        state.isLoadingServerCart = true;
      })
      .addCase(fetchServerCartRedux.fulfilled, (state, action) => {
        state.isLoadingServerCart = false;
        const nextItems = Array.isArray(action.payload) ? action.payload : getCartItems();
        state.items = nextItems;
        state.count = getCartProductCount(nextItems);
        state.serverLoadedAt = Date.now();
      })
      .addCase(fetchServerCartRedux.rejected, (state) => {
        state.isLoadingServerCart = false;
      });
  },
});

export const {
  syncCartFromStorage,
  setCartUnselectedKeys,
  mergeCartStockMap,
  mergeCartStoreNames,
} = cartSlice.actions;

export const selectCartItems = (state) => state?.cart?.items || [];
export const selectCartCount = (state) => state?.cart?.count ?? 0;
export const selectCartStockMap = (state) => state?.cart?.stockByItemKey || {};
export const selectCartStoreNames = (state) => state?.cart?.storeNameBySellerId || {};

export default cartSlice.reducer;

