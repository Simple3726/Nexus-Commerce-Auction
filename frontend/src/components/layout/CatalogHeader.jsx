import { setWorkspaceMode, ROLES, isGenericDisplayName } from '../../utils/auth';
import { useState, useEffect, useRef, useCallback } from 'react';
import {
  getUserProfile,
  getStoredAuthUser,
  getDefaultAvatar,
  getValidAvatar,
  invalidateUserProfileCache,
} from '../../api/user';
import { authApi, clearAuthCookies } from '../../api/auth';
import { getAccessToken, clearApiCache } from '../../api/client';
import { getCartCount, getCartProductCount, loadCartFromServer } from '../../utils/cart';
import { NotificationBell } from '../notifications/NotificationBell';
import {
  getGlobalCategoriesByParent,
  getGlobalCategoryMegaMenuTree,
  getSearchAutocomplete,
} from '../../api/catalog';
import {
  useDispatch,
  useStore,
  isCacheFresh,
  isTestEnvironment,
  setUserProfile,
  syncCartFromStorage,
  setMegaMenuRoots,
  setMegaMenuActiveCategory,
  setMegaMenuTreeForParent,
  resetReduxStore,
} from '../../store';
import {
  getRecentSearches,
  clearRecentSearches,
  getRecentViews,
  clearRecentViews,
} from '../../utils/recentSearchHistory';
import { formatVND } from '../../utils/currency';
import { toProductPath, toCategoryPath } from '../../utils/productSlug';

function isGenericMxhName(n) {
  return isGenericDisplayName(n);
}

function getCleanHeaderDisplayName(u) {
  if (!u) return 'Thành viên';
  const clean = (val) => (!isGenericMxhName(val) ? String(val).trim() : null);
  return (
    clean(u.alias) ||
    clean(u.fullName) ||
    clean(u.displayName) ||
    clean(u.name) ||
    (u.email && u.email !== 'user@nexus.io' ? u.email.split('@')[0] : 'Thành viên')
  );
}

function getStoredUser(propUser) {
  if (propUser) {
    let localEmail = '';
    let localFullName = '';
    let localAlias = '';
    if (typeof window !== 'undefined') {
      try {
        const p = JSON.parse(window.sessionStorage?.getItem('nexus_user_profile') || window.localStorage?.getItem('nexus_user_profile') || '{}');
        const u = JSON.parse(window.sessionStorage?.getItem('nexus_user') || window.localStorage?.getItem('nexus_user') || '{}');
        localEmail = p.email || u.email || '';
        localFullName = p.fullName || u.fullName || '';
        localAlias = p.alias || u.alias || '';
      } catch {
        localEmail = '';
      }
    }
    const propName = !isGenericMxhName(propUser.alias) ? propUser.alias : (!isGenericMxhName(propUser.displayName) ? propUser.displayName : (!isGenericMxhName(propUser.name) ? propUser.name : null));
    const effectiveName = propName || (!isGenericMxhName(localFullName) ? localFullName : null) || (!isGenericMxhName(localAlias) ? localAlias : null) || (propUser.email || localEmail ? (propUser.email || localEmail).split('@')[0] : 'Thành viên');
    const cleanAvatar = getValidAvatar(propUser.avatar, effectiveName);
    return {
      ...propUser,
      name: effectiveName,
      alias: effectiveName,
      displayName: effectiveName,
      fullName: localFullName || effectiveName,
      email: propUser.email || localEmail || '',
      avatar: cleanAvatar,
    };
  }
  return typeof getStoredAuthUser === 'function' ? getStoredAuthUser() : null;
}

export const CatalogHeader = ({
  searchTerm = '',
  onSearchChange,
  onSearchSubmit,
  cartCount: propCartCount,
  user = null,
}) => {
  const dispatch = useDispatch();
  const reduxStore = useStore();
  const initialCatalogState = (!isTestEnvironment() && reduxStore?.getState()?.catalog) || {};

  const [liveCartCount, setLiveCartCount] = useState(() => getCartCount());
  const [syncedUser, setSyncedUser] = useState(() => getStoredUser(user));
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isCategoryMenuOpen, setIsCategoryMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMobileCategoryExpanded, setIsMobileCategoryExpanded] = useState(false);
  const [mobileExpandedLevel1Id, setMobileExpandedLevel1Id] = useState(null);
  const [activeCategoryId, setActiveCategoryId] = useState(
    () => initialCatalogState.megaMenuActiveCategoryId || null
  );
  const [rootCategories, setRootCategories] = useState(
    () => initialCatalogState.megaMenuRootCategories || []
  );
  const [isRootCategoriesLoading, setIsRootCategoriesLoading] = useState(false);
  const [rootCategoriesError, setRootCategoriesError] = useState('');
  const [hasLoadedRoots, setHasLoadedRoots] = useState(
    () => Boolean(initialCatalogState.megaMenuRootsLoaded)
  );
  const [categoryTreeByParent, setCategoryTreeByParent] = useState(
    () => initialCatalogState.megaMenuTreeByParent || {}
  );
  const [loadingTreeParents, setLoadingTreeParents] = useState({});
  const [treeErrorByParent, setTreeErrorByParent] = useState({});
  const categoryTreeRef = useRef(categoryTreeByParent);
  const rootsPromiseRef = useRef(null);
  const inFlightTreesRef = useRef(new Map());
  const isMountedRef = useRef(true);

  useEffect(() => {
    categoryTreeRef.current = categoryTreeByParent;
  }, [categoryTreeByParent]);
  const [localSearch, setLocalSearch] = useState(searchTerm || '');
  const [prevSearchTerm, setPrevSearchTerm] = useState(searchTerm);
  const dropdownRef = useRef(null);
  const categoryMenuRef = useRef(null);
  const searchInputRef = useRef(null);
  const searchContainerRef = useRef(null);
  const mobileSearchContainerRef = useRef(null);
  const hasFetchedProfileRef = useRef(false);

  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isMobileSearchFocused, setIsMobileSearchFocused] = useState(false);
  const [searchMode, setSearchMode] = useState('search');
  const [recentSearches, setRecentSearches] = useState(() => getRecentSearches());
  const [recentViews, setRecentViews] = useState(() => getRecentViews());
  const [autocompleteData, setAutocompleteData] = useState({ keywords: [], products: [] });
  const [isAutocompleteLoading, setIsAutocompleteLoading] = useState(false);

  // Sync state during render when prop changes (avoids cascading renders from useEffect)
  if (searchTerm !== prevSearchTerm) {
    setPrevSearchTerm(searchTerm);
    setLocalSearch(searchTerm || '');
  }

  // Refresh recent searches & views when storage updates, and sync search input when AI assistant applies a query
  useEffect(() => {
    const handleSearchesUpdate = () => setRecentSearches(getRecentSearches());
    const handleViewsUpdate = () => setRecentViews(getRecentViews());
    const handleAiApplySearch = (e) => {
      const nextQuery = e?.detail?.query ? String(e.detail.query).trim() : '';
      if (nextQuery) {
        setLocalSearch(nextQuery);
        setIsSearchFocused(false);
        setIsMobileSearchFocused(false);
        setIsMobileMenuOpen(false);
        onSearchChange?.(nextQuery);
      }
    };
    window.addEventListener('nexus_recent_searches_updated', handleSearchesUpdate);
    window.addEventListener('nexus_recent_views_updated', handleViewsUpdate);
    window.addEventListener('nexus_ai_apply_search', handleAiApplySearch);
    return () => {
      window.removeEventListener('nexus_recent_searches_updated', handleSearchesUpdate);
      window.removeEventListener('nexus_recent_views_updated', handleViewsUpdate);
      window.removeEventListener('nexus_ai_apply_search', handleAiApplySearch);
    };
  }, [onSearchChange]);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setIsSearchFocused(false);
      }
      if (mobileSearchContainerRef.current && !mobileSearchContainerRef.current.contains(e.target)) {
        setIsMobileSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced Autocomplete
  useEffect(() => {
    const q = (localSearch || '').trim();
    if (!q) {
      const resetTimer = setTimeout(() => {
        setAutocompleteData({ keywords: [], products: [] });
        setIsAutocompleteLoading(false);
      }, 0);
      return () => clearTimeout(resetTimer);
    }

    const timer = setTimeout(async () => {
      setIsAutocompleteLoading(true);
      try {
        const data = await getSearchAutocomplete(q);
        setAutocompleteData(data || { keywords: [], products: [] });
      } catch {
        setAutocompleteData({ keywords: [], products: [] });
      } finally {
        setIsAutocompleteLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [localSearch]);

  const handleSearchChange = (e) => {
    const value = e.target.value;
    setLocalSearch(value);
    onSearchChange?.(value);
  };

  const executeSearch = (targetQuery) => {
    const query = (targetQuery ?? localSearch ?? '').trim();
    setIsSearchFocused(false);
    setIsMobileSearchFocused(false);
    setIsMobileMenuOpen(false);
    if (searchMode === 'ai') {
      window.dispatchEvent(
        new CustomEvent('nexus_open_ai_assistant', {
          detail: {
            initialQuery: query,
            autoSend: Boolean(query),
          },
        })
      );
      return;
    }
    if (onSearchSubmit) {
      onSearchSubmit(query);
    } else if (onSearchChange) {
      onSearchChange(query);
    } else {
      const targetUrl = query ? `/products?q=${encodeURIComponent(query)}` : '/products';
      if (window.nexusNavigate) {
        window.nexusNavigate(targetUrl);
      } else {
        window.history.pushState({}, '', targetUrl);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  };

  const handleSearchSubmit = (e) => {
    if (e) e.preventDefault();
    executeSearch();
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSearchSubmit(e);
    }
  };

  const menuCloseTimerRef = useRef(null);

  useEffect(() => {
    isMountedRef.current = true;
    const closeTimer = menuCloseTimerRef;
    return () => {
      isMountedRef.current = false;
      if (closeTimer.current) {
        clearTimeout(closeTimer.current);
      }
    };
  }, []);

  const loadCategoryTree = useCallback(
    async (level1Id, forceRefresh = false) => {
      if (!level1Id) return;
      if (!forceRefresh && categoryTreeRef.current[level1Id]) return;
      if (!forceRefresh && inFlightTreesRef.current.has(level1Id)) {
        return inFlightTreesRef.current.get(level1Id);
      }

      if (isMountedRef.current) {
        setLoadingTreeParents((prev) => ({ ...prev, [level1Id]: true }));
        setTreeErrorByParent((prev) => {
          if (!prev[level1Id]) return prev;
          const next = { ...prev };
          delete next[level1Id];
          return next;
        });
      }

      const fetchPromise = (async () => {
        try {
          const tree = await getGlobalCategoryMegaMenuTree(level1Id);
          dispatch(setMegaMenuTreeForParent({ parentId: level1Id, tree }));
          categoryTreeRef.current = {
            ...categoryTreeRef.current,
            [level1Id]: tree,
          };
          if (isMountedRef.current) {
            setCategoryTreeByParent((prev) => ({
              ...prev,
              [level1Id]: tree,
            }));
          }
          return tree;
        } catch {
          if (isMountedRef.current) {
            setTreeErrorByParent((prev) => ({
              ...prev,
              [level1Id]: 'Không thể tải danh mục con.',
            }));
          }
          return null;
        } finally {
          inFlightTreesRef.current.delete(level1Id);
          if (isMountedRef.current) {
            setLoadingTreeParents((prev) => {
              if (!prev[level1Id]) return prev;
              const next = { ...prev };
              delete next[level1Id];
              return next;
            });
          }
        }
      })();

      inFlightTreesRef.current.set(level1Id, fetchPromise);
      return fetchPromise;
    },
    [dispatch]
  );

  const loadRootCategories = useCallback(
    async (forceRefresh = false) => {
      if (!forceRefresh && rootsPromiseRef.current) {
        return rootsPromiseRef.current;
      }

      if (isMountedRef.current) {
        setIsRootCategoriesLoading(true);
        setRootCategoriesError('');
      }

      const fetchPromise = (async () => {
        try {
          const items = await getGlobalCategoriesByParent();
          dispatch(setMegaMenuRoots(items));
          if (isMountedRef.current) {
            setRootCategories(items);
            setHasLoadedRoots(true);
            if (items.length > 0) {
              const firstId = items[0].id;
              setActiveCategoryId((prev) => {
                const next = prev || firstId;
                dispatch(setMegaMenuActiveCategory(next));
                return next;
              });
            }
          }
          if (Array.isArray(items) && items.length > 0) {
            // Preload all Level-1 category trees (Level-2 & Level-3) upfront on page entry
            // so hovering any category renders immediately without per-hover loading placeholders.
            await Promise.allSettled(
              items.map((cat) => (cat?.id ? loadCategoryTree(cat.id, forceRefresh) : Promise.resolve()))
            );
          }
          return items;
        } catch {
          if (isMountedRef.current) {
            setRootCategoriesError('Không thể tải danh sách ngành hàng.');
          }
          return [];
        } finally {
          rootsPromiseRef.current = null;
          if (isMountedRef.current) {
            setIsRootCategoriesLoading(false);
          }
        }
      })();

      rootsPromiseRef.current = fetchPromise;
      return fetchPromise;
    },
    [dispatch, loadCategoryTree]
  );

  // Preload the entire global category hierarchy as soon as a page using CatalogHeader mounts
  useEffect(() => {
    if (!hasLoadedRoots) {
      loadRootCategories();
    } else if (rootCategories.length > 0) {
      Promise.allSettled(
        rootCategories
          .filter((cat) => cat?.id && !categoryTreeRef.current[cat.id])
          .map((cat) => loadCategoryTree(cat.id))
      );
    }
    // Intentionally run once on mount to preload missing category trees upfront
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenCategoryMenu = () => {
    if (menuCloseTimerRef.current) {
      clearTimeout(menuCloseTimerRef.current);
      menuCloseTimerRef.current = null;
    }
    setIsCategoryMenuOpen(true);
    if (!hasLoadedRoots && !isRootCategoriesLoading && !rootsPromiseRef.current) {
      loadRootCategories();
    } else if (rootCategories.length > 0) {
      const targetId = activeCategoryId || rootCategories[0].id;
      if (!activeCategoryId) {
        setActiveCategoryId(targetId);
      }
      if (!categoryTreeRef.current[targetId]) {
        loadCategoryTree(targetId);
      }
    }
  };

  const handleToggleCategoryMenu = () => {
    if (!isCategoryMenuOpen) {
      handleOpenCategoryMenu();
    } else {
      setIsCategoryMenuOpen(false);
    }
  };

  const handleMouseEnterMenu = () => {
    handleOpenCategoryMenu();
  };

  const handleMouseLeaveMenu = () => {
    menuCloseTimerRef.current = setTimeout(() => {
      setIsCategoryMenuOpen(false);
    }, 150);
  };

  const handleSelectLevel1Category = (cat) => {
    if (!cat?.id) return;
    if (activeCategoryId === cat.id && categoryTreeByParent[cat.id]) return;
    setActiveCategoryId(cat.id);
    dispatch(setMegaMenuActiveCategory(cat.id));
    loadCategoryTree(cat.id);
  };

  const navigateToCategory = (categoryOrId) => {
    const path =
      categoryOrId && typeof categoryOrId === 'object'
        ? toCategoryPath(categoryOrId)
        : `/products?category=${encodeURIComponent(categoryOrId)}`;
    setIsCategoryMenuOpen(false);
    setIsMobileMenuOpen(false);
    if (window.nexusNavigate) {
      window.nexusNavigate(path);
    } else {
      window.location.assign(path);
    }
  };

  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const displayCartCount = propCartCount !== undefined ? propCartCount : liveCartCount;

  const effectivePropUser = user
    ? {
        ...user,
        name: user.alias || user.displayName || user.name,
        alias: user.alias || user.displayName || user.name,
        displayName: user.alias || user.displayName || user.name,
        email: user.email || syncedUser?.email || getStoredUser(null)?.email || '',
        avatar: getValidAvatar(user.avatar || syncedUser?.avatar, user.alias || user.displayName || user.name),
      }
    : null;

  const currentUser = effectivePropUser || syncedUser || getStoredUser(null);
  const headerDisplayName = getCleanHeaderDisplayName(currentUser);
  const headerAvatar = getValidAvatar(
    currentUser?.avatar && !currentUser.avatar.includes('>U</text>') ? currentUser.avatar : null,
    headerDisplayName
  );

  useEffect(() => {
    const handleUserUpdate = (e) => {
      if (e && 'detail' in e && e.detail === null) {
        setSyncedUser(null);
        dispatch(setUserProfile(null));
        return;
      }
      const detail = e?.detail;
      if (detail) {
        setSyncedUser((prev) => {
          const fallback = getStoredUser(null) || {};
          const cleanDetailName = !isGenericMxhName(detail.alias) ? detail.alias : (!isGenericMxhName(detail.displayName) ? detail.displayName : (!isGenericMxhName(detail.name) ? detail.name : (!isGenericMxhName(detail.fullName) ? detail.fullName : null)));
          const cleanPrevName = !isGenericMxhName(prev?.alias) ? prev?.alias : (!isGenericMxhName(prev?.displayName) ? prev?.displayName : (!isGenericMxhName(prev?.name) ? prev?.name : null));
          const cleanFallbackName = !isGenericMxhName(fallback.alias) ? fallback.alias : (!isGenericMxhName(fallback.name) ? fallback.name : null);
          const effectiveName = cleanDetailName || cleanPrevName || cleanFallbackName || (detail.email || prev?.email || fallback.email ? (detail.email || prev?.email || fallback.email).split('@')[0] : 'Thành viên');
          return {
            ...(prev || fallback),
            ...detail,
            name: effectiveName,
            fullName: detail.fullName || prev?.fullName || fallback.fullName || effectiveName,
            alias: effectiveName,
            displayName: effectiveName,
            avatar: getValidAvatar(detail.avatar || prev?.avatar || fallback.avatar, effectiveName),
            email: detail.email || prev?.email || fallback.email,
            role: (detail.role || prev?.role || fallback.role || 'BUYER').toUpperCase(),
            storeName: detail.storeName || prev?.storeName || fallback.storeName,
          };
        });
      } else {
        setSyncedUser(getStoredUser(null));
      }
    };

    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
      if (categoryMenuRef.current && !categoryMenuRef.current.contains(event.target)) {
        setIsCategoryMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsDropdownOpen(false);
        setIsCategoryMenuOpen(false);
      }
    };

    const handleCartUpdate = (e) => {
      const detail = e?.detail;
      const items = detail && typeof detail === 'object' && Array.isArray(detail.items)
        ? detail.items
        : Array.isArray(detail)
          ? detail
          : null;

      if (typeof detail === 'number') {
        setLiveCartCount(detail);
      } else if (items) {
        setLiveCartCount(getCartProductCount(items));
      } else {
        setLiveCartCount(getCartCount());
      }
    };

    let isMounted = true;

    window.addEventListener('nexus_user_updated', handleUserUpdate);
    window.addEventListener('nexus_auth_changed', handleUserUpdate);
    window.addEventListener('nexus_cart_updated', handleCartUpdate);
    window.addEventListener('storage', handleCartUpdate);
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);

    // If logged in, fetch profile and server cart in the background to ensure consistency
    const token = getAccessToken();
    if (token && !hasFetchedProfileRef.current) {
      hasFetchedProfileRef.current = true;
      const storeState = reduxStore?.getState() || {};
      const isCartAlreadyFresh = isCacheFresh(storeState.cart?.serverLoadedAt, 120000);
      const isProfileAlreadyFresh = isCacheFresh(storeState.user?.profileFetchedAt, 300000);

      if (!isCartAlreadyFresh) {
        loadCartFromServer()
          .then((cartItems) => {
            if (!isMounted || !getAccessToken()) return;
            if (Array.isArray(cartItems)) {
              setLiveCartCount(getCartProductCount(cartItems));
              dispatch(syncCartFromStorage(cartItems));
            }
          })
          .catch(() => {});
      }

      const storedSnapshot = getStoredUser(null);
      const profileSnapshot = storeState.user?.profile;
      const hasGenericName = isGenericMxhName(
        profileSnapshot?.alias ||
          profileSnapshot?.fullName ||
          storedSnapshot?.alias ||
          storedSnapshot?.fullName ||
          storedSnapshot?.displayName ||
          storedSnapshot?.name
      );
      if (!isProfileAlreadyFresh || hasGenericName) {
        getUserProfile(hasGenericName)
          .then((res) => {
            if (!isMounted || !getAccessToken()) return;
            if (res?.success && res.data) {
              dispatch(setUserProfile(res.data));
              setSyncedUser((prev) => {
              if (!isMounted || !getAccessToken()) return null;
              const fallback = getStoredUser(null) || {};
              const effectiveRole = (
                (res.data.role && res.data.role !== 'BUYER' ? res.data.role : null) ||
                prev?.role ||
                fallback.role ||
                res.data.role ||
                'BUYER'
              ).toUpperCase();
              const cleanAlias = !isGenericMxhName(res.data.alias) ? res.data.alias : null;
              const cleanFullName = !isGenericMxhName(res.data.fullName) ? res.data.fullName : null;
              const cleanPrevAlias = !isGenericMxhName(prev?.alias) ? prev?.alias : null;
              const cleanPrevName = !isGenericMxhName(prev?.name) ? prev?.name : null;
              const cleanFallbackAlias = !isGenericMxhName(fallback.alias) ? fallback.alias : null;
              const cleanFallbackName = !isGenericMxhName(fallback.name) ? fallback.name : null;

              const buyerName =
                cleanAlias ||
                cleanFullName ||
                cleanPrevAlias ||
                cleanPrevName ||
                cleanFallbackAlias ||
                cleanFallbackName ||
                (res.data.email ? res.data.email.split('@')[0] : 'Thành viên');

              const nextUser = {
                ...(prev || fallback),
                name: buyerName,
                fullName: cleanFullName || prev?.fullName || fallback.fullName || buyerName,
                alias: buyerName,
                displayName: buyerName,
                email: res.data.email || prev?.email || fallback.email,
                avatar: getValidAvatar(res.data.avatar || prev?.avatar || fallback.avatar, buyerName),
                role: effectiveRole,
                storeName: res.data.storeName || prev?.storeName || fallback.storeName,
              };

              // Persist clean profile to storage so subsequent page reloads show the account name instantly
              if (typeof window !== 'undefined' && isMounted && getAccessToken()) {
                try {
                  window.sessionStorage?.setItem('nexus_user', JSON.stringify(nextUser));
                  window.localStorage?.setItem('nexus_user', JSON.stringify(nextUser));
                  window.sessionStorage?.setItem('nexus_user_profile', JSON.stringify(res.data));
                  window.localStorage?.setItem('nexus_user_profile', JSON.stringify(res.data));
                } catch {
                  // ignore
                }
              }

              return nextUser;
            });
          }
        })
        .catch(() => {});
      }
    }

    return () => {
      isMounted = false;
      window.removeEventListener('nexus_user_updated', handleUserUpdate);
      window.removeEventListener('nexus_auth_changed', handleUserUpdate);
      window.removeEventListener('nexus_cart_updated', handleCartUpdate);
      window.removeEventListener('storage', handleCartUpdate);
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [dispatch, reduxStore]);

  const handleNavigateCart = (e) => {
    e.preventDefault();
    if (window.nexusNavigate) {
      window.nexusNavigate('/cart');
    } else {
      window.history.pushState({}, '', '/cart');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleNavigateLogin = (e) => {
    e.preventDefault();
    if (window.nexusNavigate) {
      window.nexusNavigate('/login');
    } else {
      window.history.pushState({}, '', '/login');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleNavigateSignUp = (e) => {
    e.preventDefault();
    if (window.nexusNavigate) {
      window.nexusNavigate('/signup');
    } else {
      window.history.pushState({}, '', '/signup');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleNavigateProfile = (e) => {
    e?.preventDefault();
    if (window.nexusNavigate) {
      window.nexusNavigate('/profile');
    } else {
      window.history.pushState({}, '', '/profile');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const handleLogout = async (e) => {
    e?.preventDefault();
    setIsDropdownOpen(false);
    let capturedRefreshToken = null;
    if (typeof window !== 'undefined') {
      try {
        capturedRefreshToken =
          window.sessionStorage?.getItem('nexus_refresh_token') ||
          window.localStorage?.getItem('nexus_refresh_token') ||
          null;
      } catch {
        capturedRefreshToken = null;
      }
    }
    const clearAllAuthStorage = () => {
      clearAuthCookies();
      invalidateUserProfileCache();
      clearApiCache();
      resetReduxStore();
      dispatch(setUserProfile(null));
      if (typeof window !== 'undefined') {
        const authKeys = [
          'nexus_user',
          'nexus_user_profile',
          'nexus_access_token',
          'nexus_refresh_token',
          'nexus_workspace_mode',
        ];
        authKeys.forEach((key) => {
          try {
            window.sessionStorage?.removeItem(key);
          } catch {
            // ignore
          }
          try {
            window.localStorage?.removeItem(key);
          } catch {
            // ignore
          }
        });
      }
    };

    clearAllAuthStorage();
    setSyncedUser(null);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: null }));
      window.dispatchEvent(new CustomEvent('nexus_auth_changed', { detail: null }));
    }

    try {
      await authApi.logout(capturedRefreshToken);
    } catch {
      clearAllAuthStorage();
    }
    if (typeof window !== 'undefined') {
      if (window.nexusNavigate) {
        window.nexusNavigate('/login');
      } else {
        window.history.pushState({}, '', '/login');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  };

  const renderSearchDropdown = ({ isMobile = false } = {}) => (
    <div
      data-testid={isMobile ? 'mobile-search-autocomplete-dropdown' : 'search-autocomplete-dropdown'}
      className={
        isMobile
          ? 'mt-2 bg-surface border border-surface-container-high rounded-2xl shadow-lg overflow-hidden text-left animate-in fade-in duration-150'
          : 'absolute top-full left-0 right-0 mt-2 bg-surface border border-surface-container-high rounded-2xl shadow-xl z-50 overflow-hidden text-left animate-in fade-in zoom-in-95 duration-150'
      }
    >
      {!localSearch.trim() ? (
        <div className="p-4 space-y-4 max-h-[420px] sm:max-h-[480px] overflow-y-auto">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-secondary flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[15px]">history</span>
                Từ khóa vừa tìm
              </span>
              {recentSearches.length > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    clearRecentSearches();
                    setRecentSearches([]);
                  }}
                  className="text-[11px] text-secondary hover:text-rose-600 transition-colors cursor-pointer"
                >
                  Xóa tất cả
                </button>
              )}
            </div>
            {recentSearches.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {recentSearches.map((keyword, idx) => (
                  <button
                    key={`${keyword}-${idx}`}
                    type="button"
                    onClick={() => {
                      setLocalSearch(keyword);
                      executeSearch(keyword);
                    }}
                    className="inline-flex items-center px-3 py-1 bg-surface-container-low hover:bg-surface-container-high text-on-surface rounded-full text-xs font-medium border border-line/60 cursor-pointer transition-colors"
                  >
                    <span>{keyword}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-secondary italic">Chưa có lịch sử tìm kiếm</p>
            )}
          </div>

          <div className="pt-3 border-t border-line/60">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold uppercase tracking-wider text-secondary flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[15px]">visibility</span>
                Sản phẩm vừa xem
              </span>
              {recentViews.length > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    clearRecentViews();
                    setRecentViews([]);
                  }}
                  className="text-[11px] text-secondary hover:text-rose-600 transition-colors cursor-pointer"
                >
                  Xóa lịch sử
                </button>
              )}
            </div>
            {recentViews.length > 0 ? (
              <div className="grid grid-cols-1 gap-1.5">
                {recentViews.slice(0, 4).map((prod) => (
                  <div
                    key={prod.id}
                    onClick={() => {
                      setIsSearchFocused(false);
                      setIsMobileSearchFocused(false);
                      setIsMobileMenuOpen(false);
                      const targetUrl = toProductPath(prod.name, prod.id);
                      if (window.nexusNavigate) window.nexusNavigate(targetUrl);
                      else {
                        window.history.pushState({}, '', targetUrl);
                        window.dispatchEvent(new PopStateEvent('popstate'));
                      }
                    }}
                    className="flex items-center gap-3 p-1.5 rounded-xl hover:bg-surface-container-low cursor-pointer transition-colors group"
                  >
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-surface-container shrink-0 border border-line/60">
                      {prod.thumbnail ? (
                        <img
                          src={prod.thumbnail}
                          alt={prod.name}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-secondary">
                          <span className="material-symbols-outlined text-[16px]">image</span>
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-xs font-semibold text-on-surface truncate group-hover:text-primary transition-colors">
                        {prod.name}
                      </h4>
                      <p className="text-xs font-bold text-primary tabular-nums">
                        {formatVND(prod.displayPrice)}
                      </p>
                    </div>
                    {prod.isAuction && (
                      <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-primary/10 text-primary border border-primary/20 shrink-0">
                        Đấu giá
                      </span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-secondary italic">Chưa xem sản phẩm nào gần đây</p>
            )}
          </div>
        </div>
      ) : (
        <div className="p-3 max-h-[420px] sm:max-h-[480px] overflow-y-auto space-y-3">
          {autocompleteData.keywords.length > 0 && (
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-secondary px-2 mb-1 block">
                Gợi ý từ khóa
              </span>
              <div className="space-y-0.5">
                {autocompleteData.keywords.map((kw, idx) => (
                  <div
                    key={`${kw}-${idx}`}
                    onClick={() => {
                      setLocalSearch(kw);
                      executeSearch(kw);
                    }}
                    className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-surface-container-low text-xs text-on-surface font-medium cursor-pointer transition-colors"
                  >
                    <span className="material-symbols-outlined text-[16px] text-secondary">search</span>
                    <span className="truncate">{kw}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {autocompleteData.products.length > 0 && (
            <div className="pt-2 border-t border-line/60">
              <span className="text-[11px] font-bold uppercase tracking-wider text-secondary px-2 mb-1.5 block">
                Sản phẩm tiêu biểu
              </span>
              <div className="space-y-1.5">
                {autocompleteData.products.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => {
                      setIsSearchFocused(false);
                      setIsMobileSearchFocused(false);
                      setIsMobileMenuOpen(false);
                      const targetUrl = toProductPath(p.name, p.id);
                      if (window.nexusNavigate) window.nexusNavigate(targetUrl);
                      else {
                        window.history.pushState({}, '', targetUrl);
                        window.dispatchEvent(new PopStateEvent('popstate'));
                      }
                    }}
                    className="flex items-center gap-3 p-1.5 rounded-xl hover:bg-surface-container-low cursor-pointer transition-colors group"
                  >
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-surface-container shrink-0 border border-line/60">
                      {p.thumbnail ? (
                        <img
                          src={p.thumbnail}
                          alt={p.name}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-secondary">
                          <span className="material-symbols-outlined text-[16px]">image</span>
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-xs font-semibold text-on-surface truncate group-hover:text-primary transition-colors">
                        {p.name}
                      </h4>
                      <p className="text-xs font-bold text-primary tabular-nums">
                        {formatVND(p.displayPrice)}
                      </p>
                    </div>
                    {p.isAuction && (
                      <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-primary/10 text-primary border border-primary/20 shrink-0">
                        Đấu giá
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {autocompleteData.keywords.length === 0 && autocompleteData.products.length === 0 && (
            <div className="py-6 text-center text-secondary text-xs">
              {isAutocompleteLoading ? 'Đang tìm kiếm gợi ý...' : 'Không có gợi ý phù hợp'}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <header className="top-0 sticky z-50 bg-surface-container-lowest border-b border-surface-container-high shadow-xs">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between h-16 sm:h-20 w-full gap-3 sm:gap-6 lg:gap-8">
        {/* Brand Logo & Global Search */}
        <div className="flex items-center gap-2 sm:gap-6 lg:gap-8 flex-1 min-w-0">
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
            aria-label={isMobileMenuOpen ? 'Đóng menu điều hướng' : 'Mở menu điều hướng'}
            aria-expanded={isMobileMenuOpen}
            className="lg:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] -ml-2 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
              {isMobileMenuOpen ? 'close' : 'menu'}
            </span>
          </button>
          <a
            href="/"
            aria-label="NEXUS - Về trang chủ"
            onClick={(e) => {
              e.preventDefault();
              if (window.nexusNavigate) {
                window.nexusNavigate('/');
              } else {
                window.history.pushState({}, '', '/');
                window.dispatchEvent(new PopStateEvent('popstate'));
              }
            }}
            className="text-2xl font-bold tracking-tight text-on-surface flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <span>NEXUS</span>
            <span className="w-2 h-2 rounded-full bg-primary inline-block mb-1"></span>
          </a>

          {/* Search Bar with Autocomplete / Recent Dropdown */}
          <form
            ref={searchContainerRef}
            onSubmit={handleSearchSubmit}
            className={`relative max-w-lg w-full hidden sm:flex items-center rounded-full border transition-all duration-200 ${
              searchMode === 'ai'
                ? 'bg-[#FFF9F5] border-[#E46E2E]/60 focus-within:border-[#E46E2E] focus-within:ring-1 focus-within:ring-[#E46E2E]/40'
                : 'bg-surface-container-low border-surface-container-high focus-within:border-primary focus-within:ring-1 focus-within:ring-primary'
            }`}
            role="search"
          >
            <div
              data-testid="header-search-mode-switch"
              className="relative ml-1.5 p-0.5 rounded-full bg-surface-container-high/70 border border-surface-container-high grid grid-cols-2 items-center shrink-0"
              role="group"
              aria-label="Chế độ tìm kiếm"
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-xs ${
                  searchMode === 'ai'
                    ? 'translate-x-full bg-[#E46E2E]'
                    : 'translate-x-0 bg-white'
                }`}
              />
              <button
                type="button"
                onClick={() => {
                  setSearchMode('search');
                  searchInputRef.current?.focus();
                }}
                aria-pressed={searchMode === 'search'}
                className={`relative z-10 px-2.5 py-1 rounded-full text-[11px] font-semibold text-center transition-colors duration-200 cursor-pointer ${
                  searchMode === 'search'
                    ? 'text-on-surface'
                    : 'text-secondary hover:text-on-surface'
                }`}
              >
                Tìm
              </button>
              <button
                type="button"
                data-testid="header-ai-assistant-trigger"
                onClick={() => {
                  setSearchMode('ai');
                  searchInputRef.current?.focus();
                }}
                aria-pressed={searchMode === 'ai'}
                aria-label="A.I Assistant"
                title="A.I Assistant"
                className={`relative z-10 px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors duration-200 cursor-pointer ${
                  searchMode === 'ai'
                    ? 'text-white'
                    : 'text-secondary hover:text-[#E46E2E]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`material-symbols-outlined text-[13px] transition-transform duration-300 ${
                    searchMode === 'ai' ? 'scale-110 rotate-12' : 'scale-100 rotate-0'
                  }`}
                >
                  auto_awesome
                </span>
                <span>AI</span>
              </button>
            </div>

            <div className="relative flex-1 flex items-center min-w-0">
              {searchMode === 'ai' && !localSearch && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3 right-10 flex items-center overflow-hidden"
                >
                  <span className="animate-ai-search-text text-sm font-medium text-[#C2571D]/85">
                    Bạn muốn tìm kiếm gì...
                  </span>
                </div>
              )}
              <input
                ref={searchInputRef}
                type="text"
                value={localSearch}
                onChange={handleSearchChange}
                onFocus={() => setIsSearchFocused(true)}
                onKeyDown={handleSearchKeyDown}
                placeholder={
                  searchMode === 'ai' ? '' : 'Tìm kiếm sản phẩm, phiên đấu giá, bộ sưu tập...'
                }
                aria-label={
                  searchMode === 'ai'
                    ? 'Bạn muốn tìm kiếm gì với AI'
                    : 'Tìm kiếm sản phẩm, phiên đấu giá, bộ sưu tập'
                }
                className="w-full bg-transparent py-2 pl-3 pr-10 text-sm text-on-surface placeholder:text-secondary focus:outline-none"
              />
              <div className="absolute inset-y-0 right-0 pr-1.5 flex items-center">
                <button
                  type="submit"
                  aria-label={searchMode === 'ai' ? 'Hỏi Trợ lý AI' : 'Thực hiện tìm kiếm'}
                  title={searchMode === 'ai' ? 'Hỏi Trợ lý AI' : 'Tìm kiếm'}
                  className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                    searchMode === 'ai'
                      ? 'bg-[#E46E2E] hover:bg-[#C2571D] text-white shadow-xs'
                      : 'text-secondary hover:text-primary hover:bg-surface-container-highest'
                  }`}
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[17px]">
                    {searchMode === 'ai' ? 'auto_awesome' : 'search'}
                  </span>
                </button>
              </div>
            </div>

            {/* Quick Search Overlay / Autocomplete Dropdown */}
            {isSearchFocused && searchMode === 'search' && renderSearchDropdown()}
          </form>
        </div>

        {/* Navigation Links */}
        <nav className="hidden lg:flex items-center gap-6 relative">
          {/* Categories Mega-Menu Trigger & Horizontal Flyout */}
          <div
            className="relative"
            ref={categoryMenuRef}
            onMouseEnter={handleMouseEnterMenu}
            onMouseLeave={handleMouseLeaveMenu}
          >
            <button
              type="button"
              onClick={handleToggleCategoryMenu}
              className={`font-medium pb-1 text-sm transition-colors duration-150 flex items-center gap-1.5 cursor-pointer ${
                isCategoryMenuOpen
                  ? 'text-primary border-b-2 border-primary font-semibold'
                  : 'text-secondary hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">category</span>
              <span>Danh Mục</span>
              <span
                className={`material-symbols-outlined text-[16px] transition-transform duration-150 ${
                  isCategoryMenuOpen ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </button>

            {/* Horizontal Mega-Menu Panel */}
            {isCategoryMenuOpen && (
              <div
                role="menu"
                aria-label="Danh Mục Sản Phẩm"
                className="absolute left-1/2 -translate-x-1/2 top-[calc(100%+20px)] z-50 w-[960px] max-w-[95vw] bg-white border border-[#E5E5E0] rounded-2xl shadow-2xl overflow-hidden flex animate-in fade-in slide-in-from-top-2 duration-150"
              >
                {/* Left Sidebar: All Level-1 Categories (hover or click selects) */}
                <div className="w-64 shrink-0 bg-[#FAF9F5] border-r border-[#E5E5E0] p-3 flex flex-col gap-1 max-h-[460px] overflow-y-auto">
                  <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-[#888880]">
                    Ngành Hàng
                  </div>

                  {isRootCategoriesLoading && rootCategories.length === 0 ? (
                    <div className="space-y-1.5 px-1 py-1" aria-label="Đang tải ngành hàng">
                      {[1, 2, 3, 4, 5].map((idx) => (
                        <div
                          key={idx}
                          className="h-9 rounded-xl bg-[#ECEAE4] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : rootCategoriesError && rootCategories.length === 0 ? (
                    <div className="px-3 py-4 text-xs text-rose-600 flex flex-col gap-2">
                      <span>{rootCategoriesError}</span>
                      <button
                        type="button"
                        onClick={() => loadRootCategories(true)}
                        className="self-start px-2.5 py-1 rounded-lg bg-white border border-[#E5E5E0] text-[#1b1c1a] font-semibold hover:text-[#E46E2E] cursor-pointer"
                      >
                        Thử lại
                      </button>
                    </div>
                  ) : rootCategories.length === 0 ? (
                    <div className="px-3 py-4 text-xs text-[#888880]">
                      Chưa có ngành hàng nào.
                    </div>
                  ) : (
                    rootCategories.map((cat) => {
                      const isSelected = activeCategoryId === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => handleSelectLevel1Category(cat)}
                          onMouseEnter={() => handleSelectLevel1Category(cat)}
                          aria-pressed={isSelected}
                          className={`group flex items-center justify-between gap-2 w-full px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer text-left ${
                            isSelected
                              ? 'bg-white text-[#E46E2E] shadow-xs border border-[#E5E5E0]'
                              : 'text-[#434343] hover:bg-[#FFF5EE] hover:text-[#E46E2E]'
                          }`}
                        >
                          <span className="leading-snug whitespace-normal break-words">{cat.name}</span>
                          <span
                            className={`material-symbols-outlined text-[15px] shrink-0 transition-colors ${
                              isSelected
                                ? 'text-[#E46E2E]'
                                : 'text-[#cfc4c5] group-hover:text-[#E46E2E]'
                            }`}
                          >
                            chevron_right
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Right Content Area: 4-Column Horizontal Grid (Level-2 on top, Level-3 below) */}
                {(() => {
                  const activeLevel1 = rootCategories.find((c) => c.id === activeCategoryId) || rootCategories[0] || null;
                  if (!activeLevel1) {
                    return (
                      <div className="flex-1 p-6 sm:p-7 bg-white flex flex-col items-center justify-center text-center min-h-[300px]">
                        <span className="material-symbols-outlined text-[32px] text-[#cfc4c5] mb-2">
                          category
                        </span>
                        <p className="text-sm font-semibold text-[#1b1c1a]">
                          {isRootCategoriesLoading ? 'Đang tải ngành hàng...' : 'Chưa có ngành hàng nào.'}
                        </p>
                      </div>
                    );
                  }

                  const level2List = categoryTreeByParent[activeLevel1.id];
                  const isTreeLoading =
                    Boolean(loadingTreeParents[activeLevel1.id]) && !level2List;
                  const treeError = treeErrorByParent[activeLevel1.id];

                  const activeLevel1Path = toCategoryPath(activeLevel1);

                  return (
                    <div className="flex-1 p-6 sm:p-7 bg-white flex flex-col max-h-[460px] overflow-y-auto">
                      {/* Top Bar with Active Level-1 Name & "Xem tất cả" */}
                      <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#f0eee9]">
                        <h3 className="text-xl font-bold tracking-tight text-[#1b1c1a] break-words">
                          {activeLevel1.name}
                        </h3>
                        <a
                          href={activeLevel1Path}
                          onClick={(e) => {
                            e.preventDefault();
                            navigateToCategory(activeLevel1);
                          }}
                          className="text-sm font-semibold text-[#E46E2E] hover:text-[#C2410C] hover:underline inline-flex items-center gap-0.5 shrink-0 cursor-pointer transition-colors"
                        >
                          <span>Xem tất cả</span>
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            chevron_right
                          </span>
                        </a>
                      </div>

                      {isTreeLoading ? (
                        <div
                          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-5 flex-1"
                          aria-label="Đang tải danh mục con"
                        >
                          {[1, 2, 3, 4].map((colIdx) => (
                            <div key={colIdx} className="space-y-2.5 animate-pulse">
                              <div className="h-4 w-28 rounded bg-[#ECEAE4]" />
                              <div className="h-3 w-20 rounded bg-[#F5F4F0]" />
                              <div className="h-3 w-24 rounded bg-[#F5F4F0]" />
                              <div className="h-3 w-16 rounded bg-[#F5F4F0]" />
                            </div>
                          ))}
                        </div>
                      ) : treeError ? (
                        <div className="pt-8 flex flex-col items-start gap-2 text-sm text-rose-600">
                          <span>{treeError}</span>
                          <button
                            type="button"
                            onClick={() => loadCategoryTree(activeLevel1.id, true)}
                            className="px-3 py-1.5 rounded-lg bg-[#FAF9F5] border border-[#E5E5E0] text-xs font-semibold text-[#1b1c1a] hover:text-[#E46E2E] cursor-pointer"
                          >
                            Thử lại
                          </button>
                        </div>
                      ) : !Array.isArray(level2List) || level2List.length === 0 ? (
                        <div className="pt-8 text-sm text-[#888880]">
                          Ngành hàng này chưa có danh mục con.
                        </div>
                      ) : (
                        <div
                          data-testid="mega-menu-l2-grid"
                          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-5 flex-1 content-start"
                        >
                          {level2List.map((level2) => {
                            const level2Path = toCategoryPath(level2);
                            return (
                              <div
                                key={level2.id}
                                data-testid={`mega-menu-l2-card-${level2.id}`}
                                className="flex flex-col gap-2 min-w-0"
                              >
                                {/* Top: Level-2 Category */}
                                <a
                                  href={level2Path}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    navigateToCategory(level2);
                                  }}
                                  className="text-sm font-bold text-[#1b1c1a] hover:text-[#E46E2E] flex items-start gap-1 transition-colors cursor-pointer group"
                                >
                                  <span className="leading-snug whitespace-normal break-words">{level2.name}</span>
                                  <span className="material-symbols-outlined text-[14px] shrink-0 mt-0.5 text-[#737373] group-hover:text-[#E46E2E] group-hover:translate-x-0.5 transition-all">
                                    chevron_right
                                  </span>
                                </a>

                                {/* Bottom: Level-3 Categories */}
                                {Array.isArray(level2.children) && level2.children.length > 0 && (
                                  <ul className="space-y-1.5">
                                    {level2.children.map((level3) => {
                                      const level3Path = toCategoryPath(level3);
                                      return (
                                        <li key={level3.id}>
                                          <a
                                            href={level3Path}
                                            onClick={(e) => {
                                              e.preventDefault();
                                              navigateToCategory(level3);
                                            }}
                                            className="text-sm text-[#434343] hover:text-[#E46E2E] hover:translate-x-1 transition-all block py-0.5 leading-snug whitespace-normal break-words cursor-pointer"
                                          >
                                            {level3.name}
                                          </a>
                                        </li>
                                      );
                                    })}
                                  </ul>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          <a
            href="/auctions"
            onClick={(e) => {
              if (window.nexusNavigate) {
                e.preventDefault();
                window.nexusNavigate('/auctions');
              }
            }}
            className={`font-medium pb-1 text-sm transition-colors duration-150 flex items-center gap-1.5 ${
              window.location.pathname.includes('auction')
                ? 'text-primary border-b-2 border-primary font-semibold'
                : 'text-secondary hover:text-on-surface'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
            <span>Đấu Giá Trực Tiếp</span>
          </a>
          <a
            href="/products"
            onClick={(e) => {
              if (window.nexusNavigate) {
                e.preventDefault();
                window.nexusNavigate('/products');
              }
            }}
            className={`font-medium pb-1 text-sm transition-colors duration-150 whitespace-nowrap ${
              window.location.pathname === '/products' ||
              window.location.pathname === '/marketplace' ||
              window.location.pathname.startsWith('/products/') ||
              window.location.pathname.startsWith('/danh-muc/')
                ? 'text-primary border-b-2 border-primary font-semibold'
                : 'text-secondary hover:text-on-surface'
            }`}
          >
            Mua Ngay
          </a>
        </nav>

        {/* Trailing Actions Cluster */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Notification Button */}
          <NotificationBell />

          {/* Shopping Cart with Badge */}
          <button
            type="button"
            onClick={handleNavigateCart}
            className="w-10 h-10 flex items-center justify-center rounded-lg text-secondary hover:bg-surface-container-low transition-colors relative cursor-pointer"
            title="Giỏ hàng"
          >
            <span className="material-symbols-outlined text-[1.35rem]">
              shopping_bag
            </span>
            {displayCartCount > 0 && (
              <span className="absolute top-1.5 right-1.5 bg-primary text-on-primary text-[0.6875rem] font-bold h-4 w-4 rounded-full flex items-center justify-center tabular-nums">
                {displayCartCount}
              </span>
            )}
          </button>

          <div className="h-6 w-px bg-surface-container-high mx-1 hidden sm:block"></div>

          {/* User Profile / Authentication State */}
          {currentUser ? (
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setIsDropdownOpen((prev) => !prev)}
                className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full hover:bg-surface-container-low cursor-pointer transition-colors duration-150 border border-surface-container-high group"
                title="Menu tài khoản"
              >
                <img
                  loading="lazy"
decoding="async"
src={headerAvatar}
                  alt={headerDisplayName}
                  className="w-7 h-7 rounded-full object-cover border border-slate-200 ring-1 ring-primary/20 group-hover:ring-primary transition-all duration-150"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = getDefaultAvatar(headerDisplayName);
                  }}
                />
                <span className="text-sm font-semibold text-on-surface hidden md:inline">
                  {headerDisplayName}
                </span>
                <span
                  className={`material-symbols-outlined text-[1.125rem] text-secondary group-hover:text-on-surface transition-transform duration-150 ${
                    isDropdownOpen ? 'rotate-180' : ''
                  }`}
                >
                  expand_more
                </span>
              </button>

              {/* Account Dropdown Menu */}
              {isDropdownOpen && (
                <div className="absolute right-0 mt-2 w-64 min-w-[250px] bg-white rounded-xl shadow-lg border border-slate-200 py-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                  <div className="px-3.5 py-2 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-800 truncate">
                      {headerDisplayName}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {currentUser.email && currentUser.email !== 'user@nexus.io'
                        ? currentUser.email
                        : (syncedUser?.email && syncedUser.email !== 'user@nexus.io'
                            ? syncedUser.email
                            : (getStoredUser(null)?.email || currentUser.email || ''))}
                    </p>
                  </div>
                  <a
                    href="/profile"
                    onClick={(e) => {
                      setIsDropdownOpen(false);
                      handleNavigateProfile(e);
                    }}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[1.125rem] text-slate-500">person</span>
                    <span>Hồ Sơ Của Tôi</span>
                  </a>
                  <a
                    href="/orders"
                    onClick={(e) => {
                      e.preventDefault();
                      setIsDropdownOpen(false);
                      if (window.nexusNavigate) {
                        window.nexusNavigate('/orders');
                      } else {
                        window.location.assign('/orders');
                      }
                    }}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[1.125rem] text-slate-500">receipt_long</span>
                    <span>Đơn hàng của tôi</span>
                  </a>
                  <a
                    href="/wallet"
                    onClick={(e) => {
                      e.preventDefault();
                      setIsDropdownOpen(false);
                      if (window.nexusNavigate) {
                        window.nexusNavigate('/wallet');
                      } else {
                        window.location.assign('/wallet');
                      }
                    }}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[1.125rem] text-slate-500">account_balance_wallet</span>
                    <span>Ví của tôi</span>
                  </a>
                  {currentUser?.role === 'ADMIN' && (
                    <a
                      href="/admin/dashboard"
                      onClick={(e) => {
                        e.preventDefault();
                        setIsDropdownOpen(false);
                        if (window.nexusNavigate) {
                          window.nexusNavigate('/admin/dashboard');
                        } else {
                          window.location.assign('/admin/dashboard');
                        }
                      }}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-purple-700 font-semibold hover:bg-purple-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[1.125rem] text-purple-600">admin_panel_settings</span>
                      <span>Trang Quản Trị (Admin Portal)</span>
                    </a>
                  )}
                  {(currentUser?.role === 'SELLER' || Boolean(currentUser?.storeName)) && (
                    <a
                      href="/seller/dashboard"
                      onClick={(e) => {
                        e.preventDefault();
                        setIsDropdownOpen(false);
                        setWorkspaceMode(ROLES.SELLER);
                        if (window.nexusNavigate) {
                          window.nexusNavigate('/seller/dashboard');
                        } else {
                          window.location.assign('/seller/dashboard');
                        }
                      }}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#E46E2E] font-semibold hover:bg-[#FFF8F5] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[1.125rem] text-[#E46E2E]">storefront</span>
                      <span>Kênh Người Bán (Seller Hub)</span>
                    </a>
                  )}
                  {currentUser?.role !== 'SELLER' && !currentUser?.storeName && currentUser?.role !== 'ADMIN' && (
                    <a
                      href="/seller/register"
                      onClick={(e) => {
                        e.preventDefault();
                        setIsDropdownOpen(false);
                        if (window.nexusNavigate) {
                          window.nexusNavigate('/seller/register');
                        } else {
                          window.location.assign('/seller/register');
                        }
                      }}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#E46E2E] font-semibold hover:bg-[#FFF8F5] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span className="material-symbols-outlined text-[1.125rem] text-[#E46E2E]">store</span>
                      <span>Kênh Người Bán / Mở Shop</span>
                    </a>
                  )}
                  <div className="h-px bg-slate-100 my-1"></div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left font-medium whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-[1.125rem] text-rose-500">logout</span>
                    <span>Đăng Xuất</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <a
                href="/login"
                onClick={handleNavigateLogin}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-surface-container-high hover:border-primary text-on-surface hover:text-primary font-semibold text-xs sm:text-sm transition-all duration-150 bg-surface-container-low hover:bg-surface-container-lowest cursor-pointer shadow-2xs whitespace-nowrap"
                title="Đăng nhập NEXUS"
              >
                <span className="material-symbols-outlined text-[1.125rem]" aria-hidden="true">person</span>
                <span>Đăng Nhập</span>
              </a>
              <a
                href="/signup"
                onClick={handleNavigateSignUp}
                className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary hover:bg-primary-container text-on-primary font-semibold text-xs sm:text-sm transition-all duration-150 cursor-pointer shadow-xs whitespace-nowrap"
                title="Đăng ký tài khoản NEXUS"
              >
                <span>Đăng Ký</span>
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Navigation Drawer (< lg) */}
      {isMobileMenuOpen && (
        <div className="lg:hidden bg-surface-container-lowest border-t border-surface-container-high shadow-lg max-h-[calc(100vh-64px)] overflow-y-auto">
          <div className="px-4 py-3 space-y-3">
            <div ref={mobileSearchContainerRef} className="sm:hidden">
              <form
                onSubmit={(e) => {
                  setIsMobileSearchFocused(false);
                  setIsMobileMenuOpen(false);
                  handleSearchSubmit(e);
                }}
                className={`relative flex items-center rounded-full border transition-all duration-200 ${
                  searchMode === 'ai'
                    ? 'bg-[#FFF9F5] border-[#E46E2E]/60 focus-within:border-[#E46E2E] focus-within:ring-1 focus-within:ring-[#E46E2E]/40'
                    : 'bg-surface-container-low border-surface-container-high focus-within:border-primary focus-within:ring-1 focus-within:ring-primary'
                }`}
                role="search"
              >
                <div className="relative ml-1.5 p-0.5 rounded-full bg-surface-container-high/70 border border-surface-container-high grid grid-cols-2 items-center shrink-0">
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] shadow-xs ${
                      searchMode === 'ai'
                        ? 'translate-x-full bg-[#E46E2E]'
                        : 'translate-x-0 bg-white'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setSearchMode('search')}
                    className={`relative z-10 px-2 py-1 rounded-full text-[11px] font-semibold text-center transition-colors duration-200 cursor-pointer ${
                      searchMode === 'search' ? 'text-on-surface' : 'text-secondary'
                    }`}
                  >
                    Tìm
                  </button>
                  <button
                    type="button"
                    onClick={() => setSearchMode('ai')}
                    className={`relative z-10 px-2 py-1 rounded-full text-[11px] font-bold inline-flex items-center justify-center gap-0.5 transition-colors duration-200 cursor-pointer ${
                      searchMode === 'ai' ? 'text-white' : 'text-secondary'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`material-symbols-outlined text-[12px] transition-transform duration-300 ${
                        searchMode === 'ai' ? 'scale-110 rotate-12' : 'scale-100 rotate-0'
                      }`}
                    >
                      auto_awesome
                    </span>
                    <span>AI</span>
                  </button>
                </div>
                <div className="relative flex-1 flex items-center min-w-0">
                  {searchMode === 'ai' && !localSearch && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-3 right-10 flex items-center overflow-hidden"
                    >
                      <span className="animate-ai-search-text text-sm font-medium text-[#C2571D]/85">
                        Bạn muốn tìm kiếm gì...
                      </span>
                    </div>
                  )}
                  <input
                    type="text"
                    value={localSearch}
                    onChange={handleSearchChange}
                    onFocus={() => setIsMobileSearchFocused(true)}
                    onKeyDown={handleSearchKeyDown}
                    placeholder={searchMode === 'ai' ? '' : 'Tìm sản phẩm, phiên đấu giá...'}
                    className="w-full bg-transparent py-2.5 pl-3 pr-11 text-sm text-on-surface placeholder:text-secondary focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  aria-label={searchMode === 'ai' ? 'Hỏi Trợ lý AI trên di động' : 'Tìm kiếm trên di động'}
                  className={`absolute right-1.5 min-h-[34px] min-w-[34px] rounded-full flex items-center justify-center cursor-pointer ${
                    searchMode === 'ai'
                      ? 'bg-[#E46E2E] text-white'
                      : 'text-secondary hover:text-primary'
                  }`}
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                    {searchMode === 'ai' ? 'auto_awesome' : 'search'}
                  </span>
                </button>
              </form>

              {isMobileSearchFocused && searchMode === 'search' && renderSearchDropdown({ isMobile: true })}
            </div>

            <nav aria-label="Điều hướng di động" className="space-y-1">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  setIsMobileMenuOpen(false);
                  if (window.nexusNavigate) {
                    window.nexusNavigate('/');
                  } else {
                    window.history.pushState({}, '', '/');
                    window.dispatchEvent(new PopStateEvent('popstate'));
                  }
                }}
                className="flex items-center gap-3 px-3 min-h-[44px] rounded-xl text-sm font-medium text-on-surface hover:bg-surface-container-low transition-colors"
              >
                <span className="material-symbols-outlined text-[20px] text-secondary" aria-hidden="true">
                  home
                </span>
                <span>Trang Chủ</span>
              </a>

              {/* Expandable Category Tree Accordion */}
              <div>
                <button
                  type="button"
                  aria-expanded={isMobileCategoryExpanded}
                  onClick={() => {
                    const nextOpen = !isMobileCategoryExpanded;
                    setIsMobileCategoryExpanded(nextOpen);
                    if (nextOpen && !hasLoadedRoots) {
                      loadRootCategories();
                    }
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 min-h-[44px] rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    isMobileCategoryExpanded
                      ? 'bg-[#FFF5EE] text-[#E46E2E]'
                      : 'text-on-surface hover:bg-surface-container-low'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className={`material-symbols-outlined text-[20px] ${
                        isMobileCategoryExpanded ? 'text-[#E46E2E]' : 'text-secondary'
                      }`}
                      aria-hidden="true"
                    >
                      category
                    </span>
                    <span>Danh Mục Sản Phẩm</span>
                  </span>
                  <span
                    className={`material-symbols-outlined text-[18px] transition-transform duration-150 ${
                      isMobileCategoryExpanded ? 'rotate-180 text-[#E46E2E]' : 'text-secondary'
                    }`}
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </button>

                {isMobileCategoryExpanded && (
                  <div
                    data-testid="mobile-category-accordion"
                    className="mt-1 ml-4 pl-3 border-l border-surface-container-high space-y-1 py-1"
                  >
                    {isRootCategoriesLoading && rootCategories.length === 0 ? (
                      <div className="space-y-1.5 py-1" aria-label="Đang tải ngành hàng">
                        {[1, 2, 3, 4].map((idx) => (
                          <div key={idx} className="h-8 rounded-lg bg-[#ECEAE4] animate-pulse" />
                        ))}
                      </div>
                    ) : rootCategoriesError && rootCategories.length === 0 ? (
                      <div className="py-2 text-xs text-rose-600 flex flex-col gap-1.5">
                        <span>{rootCategoriesError}</span>
                        <button
                          type="button"
                          onClick={() => loadRootCategories(true)}
                          className="self-start px-2.5 py-1 rounded-lg bg-white border border-[#E5E5E0] text-[#1b1c1a] font-semibold cursor-pointer"
                        >
                          Thử lại
                        </button>
                      </div>
                    ) : rootCategories.length === 0 ? (
                      <div className="py-2 text-xs text-[#888880]">Chưa có ngành hàng nào.</div>
                    ) : (
                      rootCategories.map((cat) => {
                        const isLvl1Open = mobileExpandedLevel1Id === cat.id;
                        const level2List = categoryTreeByParent[cat.id];
                        const isTreeLoading = Boolean(loadingTreeParents[cat.id]) && !level2List;
                        const treeError = treeErrorByParent[cat.id];

                        return (
                          <div key={cat.id} className="space-y-1">
                            <button
                              type="button"
                              aria-expanded={isLvl1Open}
                              onClick={() => {
                                const nextId = isLvl1Open ? null : cat.id;
                                setMobileExpandedLevel1Id(nextId);
                                if (nextId) {
                                  loadCategoryTree(cat.id);
                                }
                              }}
                              className={`w-full flex items-center justify-between gap-2 px-2.5 min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer text-left ${
                                isLvl1Open
                                  ? 'bg-[#FAF9F5] text-[#E46E2E]'
                                  : 'text-[#434343] hover:bg-surface-container-low hover:text-[#1b1c1a]'
                              }`}
                            >
                              <span className="leading-snug">{cat.name}</span>
                              <span
                                className={`material-symbols-outlined text-[16px] shrink-0 transition-transform duration-150 ${
                                  isLvl1Open ? 'rotate-180 text-[#E46E2E]' : 'text-secondary'
                                }`}
                                aria-hidden="true"
                              >
                                expand_more
                              </span>
                            </button>

                            {isLvl1Open && (
                              <div className="ml-2.5 pl-2.5 border-l border-[#EAE5DC] space-y-2 py-1">
                                <a
                                  href={toCategoryPath(cat)}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    navigateToCategory(cat);
                                  }}
                                  className="inline-flex items-center gap-0.5 py-1 text-xs font-semibold text-[#E46E2E] hover:underline"
                                >
                                  <span>Xem tất cả</span>
                                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                    chevron_right
                                  </span>
                                </a>
                                {isTreeLoading ? (
                                  <div className="space-y-1 py-1">
                                    {[1, 2, 3].map((idx) => (
                                      <div key={idx} className="h-5 w-36 rounded bg-[#F5F4F0] animate-pulse" />
                                    ))}
                                  </div>
                                ) : treeError ? (
                                  <div className="text-xs text-rose-600 flex flex-col gap-1 py-1">
                                    <span>{treeError}</span>
                                    <button
                                      type="button"
                                      onClick={() => loadCategoryTree(cat.id, true)}
                                      className="self-start px-2 py-1 rounded bg-[#FAF9F5] border border-[#E5E5E0] text-[11px] font-semibold text-[#1b1c1a] cursor-pointer"
                                    >
                                      Thử lại
                                    </button>
                                  </div>
                                ) : !Array.isArray(level2List) || level2List.length === 0 ? (
                                  <div className="text-[11px] text-[#888880] py-1">
                                    Ngành hàng này chưa có danh mục con.
                                  </div>
                                ) : (
                                  level2List.map((level2) => (
                                    <div key={level2.id} className="space-y-1">
                                      <a
                                        href={toCategoryPath(level2)}
                                        onClick={(e) => {
                                          e.preventDefault();
                                          navigateToCategory(level2);
                                        }}
                                        className="block py-1 text-xs font-bold text-[#1b1c1a] hover:text-[#E46E2E]"
                                      >
                                        {level2.name}
                                      </a>
                                      {Array.isArray(level2.children) && level2.children.length > 0 && (
                                        <ul className="space-y-0.5 pl-2">
                                          {level2.children.map((level3) => (
                                            <li key={level3.id}>
                                              <a
                                                href={toCategoryPath(level3)}
                                                onClick={(e) => {
                                                  e.preventDefault();
                                                  navigateToCategory(level3);
                                                }}
                                                className="block py-1 text-xs text-[#57534E] hover:text-[#E46E2E]"
                                              >
                                                {level3.name}
                                              </a>
                                            </li>
                                          ))}
                                        </ul>
                                      )}
                                    </div>
                                  ))
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {[
                { label: 'Đấu Giá Trực Tiếp', path: '/auctions', icon: 'gavel' },
                { label: 'Mua Ngay', path: '/products?sort=best_selling', icon: 'shopping_bag' },
              ].map((item) => (
                <a
                  key={item.path}
                  href={item.path}
                  onClick={(e) => {
                    e.preventDefault();
                    setIsMobileMenuOpen(false);
                    if (window.nexusNavigate) {
                      window.nexusNavigate(item.path);
                    } else {
                      window.history.pushState({}, '', item.path);
                      window.dispatchEvent(new PopStateEvent('popstate'));
                    }
                  }}
                  className="flex items-center gap-3 px-3 min-h-[44px] rounded-xl text-sm font-medium text-on-surface hover:bg-surface-container-low transition-colors"
                >
                  <span className="material-symbols-outlined text-[20px] text-secondary" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </a>
              ))}
            </nav>
          </div>
        </div>
      )}
    </header>
  );
};

