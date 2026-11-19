import { createSlice, createAsyncThunk, isCacheFresh, isTestEnvironment } from '../reduxEngine';
import * as userApi from '../../api/user';
import { cacheSellerProfile } from '../../utils/seller';

import { ensureCleanBrowserAuthStorage } from '../../utils/auth';

export const USER_PROFILE_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const PUBLIC_PROFILE_TTL_MS = 10 * 60 * 1000; // 10 minutes

const getInitialUserProfile = () => {
  if (typeof window === 'undefined') return null;
  ensureCleanBrowserAuthStorage();
  try {
    const hasToken =
      Boolean(window.sessionStorage?.getItem('nexus_access_token')) ||
      Boolean(window.localStorage?.getItem('nexus_access_token')) ||
      (typeof document !== 'undefined' && document.cookie.includes('access_token='));
    if (!hasToken) return null;

    const raw =
      window.sessionStorage?.getItem('nexus_user_profile') ||
      window.localStorage?.getItem('nexus_user_profile');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && (parsed.id || parsed.email || parsed.fullName)) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return null;
};

export const fetchUserProfileRedux = createAsyncThunk(
  'user/fetchProfile',
  async (options = {}, { getState }) => {
    const state = getState()?.user;
    if (!options?.force && state?.profile && isCacheFresh(state?.profileFetchedAt, USER_PROFILE_TTL_MS)) {
      return state.profile;
    }
    const res = await userApi.getUserProfile();
    if (res?.success && res.data) {
      return res.data;
    }
    return state?.profile || null;
  }
);

export const fetchPublicSellerProfileRedux = createAsyncThunk(
  'user/fetchPublicSellerProfile',
  async (sellerId, { getState }) => {
    if (!sellerId) return null;
    const key = String(sellerId);
    const state = getState()?.user;
    const existing = state?.publicProfilesById?.[key];
    if (existing && isCacheFresh(existing._fetchedAt, PUBLIC_PROFILE_TTL_MS)) {
      return { sellerId: key, profile: existing.data };
    }
    const res = await userApi.getPublicUserProfile(key);
    const profile = res?.data || res || null;
    if (profile) {
      const name =
        profile.store_name ||
        profile.storeName ||
        profile.full_name ||
        profile.fullName ||
        profile.name ||
        null;
      if (name) {
        cacheSellerProfile(key, {
          sellerId: key,
          name,
          store_name: profile.store_name || profile.storeName || name,
          full_name: profile.full_name || profile.fullName || name,
          avatar_url: profile.avatar_url || profile.avatarUrl || profile.avatar,
          hasExplicitName: true,
        });
      }
    }
    return { sellerId: key, profile };
  },
  {
    getDedupeKey: (sellerId) => String(sellerId || ''),
  }
);

export const fetchSellerReputationRedux = createAsyncThunk(
  'user/fetchSellerReputation',
  async (sellerId, { getState }) => {
    if (!sellerId) return null;
    const key = String(sellerId);
    const state = getState()?.user;
    const existing = state?.reputationById?.[key];
    if (existing && isCacheFresh(existing._fetchedAt, PUBLIC_PROFILE_TTL_MS)) {
      return { sellerId: key, reputation: existing.data };
    }
    const res = await userApi.getUserReputation(key);
    return { sellerId: key, reputation: res };
  },
  {
    getDedupeKey: (sellerId) => String(sellerId || ''),
  }
);

const userSlice = createSlice({
  name: 'user',
  initialState: () => ({
    profile: getInitialUserProfile(),
    profileFetchedAt: 0,
    isLoadingProfile: false,
    publicProfilesById: {},
    reputationById: {},
  }),
  reducers: {
    setUserProfile(state, action) {
      const now = Date.now();
      state.profile = action.payload;
      state.profileFetchedAt = now;
      state.profileLoadedAt = now;
    },
    cachePublicSellerProfile(state, action) {
      const { sellerId, profile } = action.payload || {};
      if (!sellerId || !profile) return;
      state.publicProfilesById = {
        ...state.publicProfilesById,
        [String(sellerId)]: {
          data: profile,
          _fetchedAt: Date.now(),
        },
      };
    },
    invalidateUserProfile(state) {
      state.profileFetchedAt = 0;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchUserProfileRedux.pending, (state) => {
        state.isLoadingProfile = true;
      })
      .addCase(fetchUserProfileRedux.fulfilled, (state, action) => {
        state.isLoadingProfile = false;
        if (action.payload) {
          state.profile = action.payload;
          state.profileFetchedAt = Date.now();
        }
      })
      .addCase(fetchUserProfileRedux.rejected, (state) => {
        state.isLoadingProfile = false;
      })
      .addCase(fetchPublicSellerProfileRedux.fulfilled, (state, action) => {
        const { sellerId, profile } = action.payload || {};
        if (sellerId && profile) {
          state.publicProfilesById = {
            ...state.publicProfilesById,
            [String(sellerId)]: {
              data: profile,
              _fetchedAt: Date.now(),
            },
          };
        }
      })
      .addCase(fetchSellerReputationRedux.fulfilled, (state, action) => {
        const { sellerId, reputation } = action.payload || {};
        if (sellerId && reputation) {
          state.reputationById = {
            ...state.reputationById,
            [String(sellerId)]: {
              data: reputation,
              _fetchedAt: Date.now(),
            },
          };
        }
      });
  },
});

export const {
  setUserProfile,
  cachePublicSellerProfile,
  invalidateUserProfile,
} = userSlice.actions;

export const selectUserProfile = (state) =>
  isTestEnvironment() ? null : state?.user?.profile || null;
export const selectPublicSellerProfile = (state, sellerId) =>
  !sellerId || isTestEnvironment()
    ? null
    : state?.user?.publicProfilesById?.[String(sellerId)]?.data || null;
export const selectSellerReputation = (state, sellerId) =>
  !sellerId || isTestEnvironment()
    ? null
    : state?.user?.reputationById?.[String(sellerId)]?.data || null;

export default userSlice.reducer;

