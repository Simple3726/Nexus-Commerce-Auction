import {
  configureStore,
  Provider,
  useSelector,
  useDispatch,
  useStore,
  createSelector,
  setDefaultSingletonStore,
  isCacheFresh,
  isTestEnvironment,
} from './reduxEngine';
import userReducer from './slices/userSlice';
import cartReducer from './slices/cartSlice';
import catalogReducer from './slices/catalogSlice';
import ordersReducer from './slices/ordersSlice';
import auctionReducer from './slices/auctionSlice';
import walletShippingReducer from './slices/walletShippingSlice';

export const createBuyerStore = () =>
  configureStore({
    reducer: {
      user: userReducer,
      cart: cartReducer,
      catalog: catalogReducer,
      orders: ordersReducer,
      auction: auctionReducer,
      walletShipping: walletShippingReducer,
    },
  });

export const store = createBuyerStore();

setDefaultSingletonStore(store);

export const resetReduxStore = () => {
  store.dispatch({ type: '__REDUX_RESET_ALL__' });
};

export {
  Provider,
  useSelector,
  useDispatch,
  useStore,
  createSelector,
  isCacheFresh,
  isTestEnvironment,
};

export * from './slices/userSlice';
export * from './slices/cartSlice';
export * from './slices/catalogSlice';
export * from './slices/ordersSlice';
export * from './slices/auctionSlice';
export * from './slices/walletShippingSlice';

export default store;

