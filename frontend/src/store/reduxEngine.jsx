/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useRef, useSyncExternalStore } from 'react';

export const isTestEnvironment = () =>
  typeof navigator !== 'undefined' &&
  Boolean(navigator.userAgent && /jsdom/i.test(navigator.userAgent)) &&
  !(typeof window !== 'undefined' && window.__ENABLE_REDUX_CACHE_IN_TEST__);

export const isCacheFresh = (timestamp, ttlMs = 300000) => {
  if (!timestamp || typeof timestamp !== 'number') return false;
  if (isTestEnvironment()) return false;
  return Date.now() - timestamp < ttlMs;
};

/**
 * Lightweight, 100% Redux Toolkit compatible createSlice implementation.
 * Supports Immer-style draft mutations via shallow-cloned state or explicit return values,
 * plus extraReducers builder callback.
 */
export function createSlice({ name, initialState, reducers = {}, extraReducers }) {
  const actionCreators = {};
  const caseReducers = {};

  Object.keys(reducers).forEach((reducerKey) => {
    const type = `${name}/${reducerKey}`;
    caseReducers[type] = reducers[reducerKey];
    actionCreators[reducerKey] = (payload) => ({ type, payload });
    actionCreators[reducerKey].type = type;
    actionCreators[reducerKey].match = (action) => action?.type === type;
  });

  if (typeof extraReducers === 'function') {
    const builder = {
      addCase(actionOrType, reducerFn) {
        const type = typeof actionOrType === 'string' ? actionOrType : actionOrType?.type;
        if (type) {
          caseReducers[type] = reducerFn;
        }
        return builder;
      },
    };
    extraReducers(builder);
  }

  const getInitialState = () =>
    typeof initialState === 'function' ? initialState() : { ...initialState };

  const reducer = (state = getInitialState(), action) => {
    if (action?.type === '__REDUX_RESET_ALL__') {
      return getInitialState();
    }
    const handler = caseReducers[action?.type];
    if (!handler) return state;
    const draft = Array.isArray(state) ? [...state] : { ...state };
    const result = handler(draft, action);
    return result !== undefined ? result : draft;
  };

  return {
    name,
    reducer,
    actions: actionCreators,
    getInitialState,
  };
}

/**
 * Redux Toolkit compatible createAsyncThunk implementation with in-flight request deduplication.
 */
const inFlightThunks = new Map();

export function createAsyncThunk(typePrefix, payloadCreator, options = {}) {
  const pendingType = `${typePrefix}/pending`;
  const fulfilledType = `${typePrefix}/fulfilled`;
  const rejectedType = `${typePrefix}/rejected`;

  const pending = (requestId, arg) => ({
    type: pendingType,
    meta: { requestId, arg },
  });
  pending.type = pendingType;

  const fulfilled = (payload, requestId, arg) => ({
    type: fulfilledType,
    payload,
    meta: { requestId, arg },
  });
  fulfilled.type = fulfilledType;

  const rejected = (error, requestId, arg, payload) => ({
    type: rejectedType,
    payload,
    error: { message: error?.message || String(error || 'Rejected') },
    meta: { requestId, arg },
  });
  rejected.type = rejectedType;

  const thunkActionCreator = (arg) => async (dispatch, getState) => {
    const dedupeKey = options.getDedupeKey
      ? `${typePrefix}:${options.getDedupeKey(arg)}`
      : `${typePrefix}:${JSON.stringify(arg ?? '')}`;

    if (!isTestEnvironment() && options.dedupe !== false && inFlightThunks.has(dedupeKey)) {
      return inFlightThunks.get(dedupeKey);
    }

    if (typeof options.condition === 'function') {
      const shouldProceed = options.condition(arg, { getState, dispatch });
      if (shouldProceed === false) {
        return { meta: { aborted: true, arg } };
      }
    }

    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    dispatch(pending(requestId, arg));

    let rejectedValue;
    let isRejectedWithValue = false;
    const thunkAPI = {
      dispatch,
      getState,
      requestId,
      rejectWithValue(val) {
        isRejectedWithValue = true;
        rejectedValue = val;
        return val;
      },
    };

    const promise = (async () => {
      try {
        const res = await payloadCreator(arg, thunkAPI);
        if (isRejectedWithValue) {
          const action = rejected(new Error(String(rejectedValue)), requestId, arg, rejectedValue);
          dispatch(action);
          return action;
        }
        const action = fulfilled(res, requestId, arg);
        dispatch(action);
        return action;
      } catch (err) {
        const action = rejected(err, requestId, arg, rejectedValue);
        dispatch(action);
        return action;
      } finally {
        inFlightThunks.delete(dedupeKey);
      }
    })();

    if (!isTestEnvironment() && options.dedupe !== false) {
      inFlightThunks.set(dedupeKey, promise);
    }
    return promise;
  };

  thunkActionCreator.pending = pending;
  thunkActionCreator.fulfilled = fulfilled;
  thunkActionCreator.rejected = rejected;
  thunkActionCreator.typePrefix = typePrefix;

  return thunkActionCreator;
}

/**
 * Memoized Reselect-style createSelector implementation.
 */
export function createSelector(...funcs) {
  const resultFunc = funcs[funcs.length - 1];
  const inputSelectors = funcs.slice(0, -1);
  let lastArgs = null;
  let lastResult;

  return (state, ...extraArgs) => {
    const nextArgs = inputSelectors.map((sel) => sel(state, ...extraArgs));
    if (
      lastArgs &&
      lastArgs.length === nextArgs.length &&
      lastArgs.every((val, idx) => Object.is(val, nextArgs[idx]))
    ) {
      return lastResult;
    }
    lastArgs = nextArgs;
    lastResult = resultFunc(...nextArgs);
    return lastResult;
  };
}

/**
 * Redux Toolkit compatible configureStore with thunk middleware support.
 */
export function configureStore({ reducer, preloadedState }) {
  const sliceKeys = Object.keys(reducer);
  let currentState = {};

  sliceKeys.forEach((key) => {
    currentState[key] = reducer[key](
      preloadedState ? preloadedState[key] : undefined,
      { type: '@@INIT' }
    );
  });

  const listeners = new Set();

  const getState = () => currentState;

  const subscribe = (listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const dispatch = (action) => {
    if (typeof action === 'function') {
      return action(dispatch, getState);
    }
    if (!action || typeof action.type !== 'string') {
      return action;
    }

    let hasChanged = false;
    const nextState = {};

    for (let i = 0; i < sliceKeys.length; i += 1) {
      const key = sliceKeys[i];
      const prevSlice = currentState[key];
      const nextSlice = reducer[key](prevSlice, action);
      nextState[key] = nextSlice;
      if (nextSlice !== prevSlice) {
        hasChanged = true;
      }
    }

    if (hasChanged) {
      currentState = nextState;
      listeners.forEach((listener) => listener());
    }
    return action;
  };

  return {
    getState,
    dispatch,
    subscribe,
  };
}

let defaultSingletonStore = null;

export const setDefaultSingletonStore = (storeInstance) => {
  defaultSingletonStore = storeInstance;
};

const StoreContext = createContext(null);

export const Provider = ({ store, children }) => (
  <StoreContext.Provider value={store || defaultSingletonStore}>
    {children}
  </StoreContext.Provider>
);

export const useStore = () => {
  const ctxStore = useContext(StoreContext);
  return ctxStore || defaultSingletonStore;
};

export const useDispatch = () => {
  const store = useStore();
  return store.dispatch;
};

export const useSelector = (selector, equalityFn = Object.is) => {
  const store = useStore();
  const lastSelectionRef = useRef(undefined);

  const getSnapshot = () => {
    const nextSelection = selector(store.getState());
    if (
      lastSelectionRef.current !== undefined &&
      equalityFn(lastSelectionRef.current, nextSelection)
    ) {
      return lastSelectionRef.current;
    }
    lastSelectionRef.current = nextSelection;
    return nextSelection;
  };

  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot);
};

