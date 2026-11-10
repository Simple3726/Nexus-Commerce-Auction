import { setWorkspaceMode, ROLES } from '../../utils/auth';
import { useState, useEffect, useRef } from 'react';
import { DEFAULT_USER_AVATAR, getUserProfile, getStoredAuthUser } from '../../api/user';
import { authApi, clearAuthCookies } from '../../api/auth';
import { getAccessToken } from '../../api/client';
import { getCartCount } from '../../utils/cart';
import { NotificationBell } from '../notifications/NotificationBell';
import { getSearchAutocomplete } from '../../api/catalog';
import {
  getRecentSearches,
  removeRecentSearch,
  clearRecentSearches,
  getRecentViews,
  removeRecentView,
  clearRecentViews,
} from '../../utils/recentSearchHistory';
import { formatVND } from '../../utils/currency';

function getStoredUser(propUser) {
  if (propUser) {
    const effectiveName = propUser.alias || propUser.displayName || propUser.name;
    let localEmail = '';
    if (typeof window !== 'undefined') {
      try {
        const p = JSON.parse(window.sessionStorage?.getItem('nexus_user_profile') || window.localStorage?.getItem('nexus_user_profile') || '{}');
        const u = JSON.parse(window.sessionStorage?.getItem('nexus_user') || window.localStorage?.getItem('nexus_user') || '{}');
        localEmail = p.email || u.email || '';
      } catch {
        localEmail = '';
      }
    }
    return {
      ...propUser,
      name: effectiveName,
      alias: propUser.alias || propUser.displayName || effectiveName,
      displayName: effectiveName,
      email: propUser.email || localEmail || '',
      avatar: propUser.avatar || DEFAULT_USER_AVATAR,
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
  disableCartAnimation = false,
}) => {
  const [liveCartCount, setLiveCartCount] = useState(() => getCartCount());
  const [syncedUser, setSyncedUser] = useState(() => getStoredUser(user));
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isCartBouncing, setIsCartBouncing] = useState(false);
  const [localSearch, setLocalSearch] = useState(searchTerm || '');
  const [prevSearchTerm, setPrevSearchTerm] = useState(searchTerm);
  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);
  const searchContainerRef = useRef(null);

  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [recentSearches, setRecentSearches] = useState(() => getRecentSearches());
  const [recentViews, setRecentViews] = useState(() => getRecentViews());
  const [autocompleteData, setAutocompleteData] = useState({ keywords: [], products: [] });
  const [isAutocompleteLoading, setIsAutocompleteLoading] = useState(false);

  // Sync state during render when prop changes (avoids cascading renders from useEffect)
  if (searchTerm !== prevSearchTerm) {
    setPrevSearchTerm(searchTerm);
    setLocalSearch(searchTerm || '');
  }

  // Refresh recent searches & views when storage updates
  useEffect(() => {
    const handleSearchesUpdate = () => setRecentSearches(getRecentSearches());
    const handleViewsUpdate = () => setRecentViews(getRecentViews());
    window.addEventListener('nexus_recent_searches_updated', handleSearchesUpdate);
    window.addEventListener('nexus_recent_views_updated', handleViewsUpdate);
    return () => {
      window.removeEventListener('nexus_recent_searches_updated', handleSearchesUpdate);
      window.removeEventListener('nexus_recent_views_updated', handleViewsUpdate);
    };
  }, []);

  // Close dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setIsSearchFocused(false);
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

  const disableCartAnimationRef = useRef(disableCartAnimation);
  useEffect(() => {
    disableCartAnimationRef.current = disableCartAnimation;
  }, [disableCartAnimation]);

  const displayCartCount = propCartCount !== undefined ? propCartCount : liveCartCount;

  const effectivePropUser = user
    ? {
        ...user,
        name: user.alias || user.displayName || user.name,
        alias: user.alias || user.displayName || user.name,
        displayName: user.alias || user.displayName || user.name,
        email: user.email || syncedUser?.email || getStoredUser(null)?.email || '',
        avatar: user.avatar || syncedUser?.avatar || DEFAULT_USER_AVATAR,
      }
    : null;

  const currentUser = effectivePropUser || syncedUser || getStoredUser(null);

  useEffect(() => {
    const handleUserUpdate = (e) => {
      const detail = e?.detail;
      if (detail) {
        setSyncedUser((prev) => {
          const fallback = getStoredUser(null) || {};
          const effectiveName = detail.alias || detail.displayName || detail.name || prev?.alias || prev?.displayName || prev?.name || fallback.name;
          return {
            ...(prev || fallback),
            ...detail,
            name: effectiveName,
            alias: detail.alias || prev?.alias || fallback.alias || effectiveName,
            displayName: effectiveName,
            avatar: detail.avatar || prev?.avatar || fallback.avatar || DEFAULT_USER_AVATAR,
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
    };

    const handleCartUpdate = (e) => {
      if (typeof e?.detail === 'number') {
        setLiveCartCount(e.detail);
      } else if (Array.isArray(e?.detail)) {
        setLiveCartCount(e.detail.reduce((t, i) => t + (Number(i.quantity) || 1), 0));
      } else {
        setLiveCartCount(getCartCount());
      }
      const isCartPage = disableCartAnimationRef.current || (typeof window !== 'undefined' && (window.location.pathname === '/cart' || window.location.pathname.startsWith('/cart')));
      if (!isCartPage) {
        setIsCartBouncing(true);
        setTimeout(() => setIsCartBouncing(false), 900);
      }
    };

    window.addEventListener('nexus_user_updated', handleUserUpdate);
    window.addEventListener('nexus_cart_updated', handleCartUpdate);
    window.addEventListener('storage', handleUserUpdate);
    window.addEventListener('storage', handleCartUpdate);
    document.addEventListener('mousedown', handleClickOutside);

    // If logged in, fetch profile in the background to ensure fullName & avatar are identical everywhere
    const token = getAccessToken();
    if (token) {
      getUserProfile()
        .then((res) => {
          if (res?.success && res.data) {
            setSyncedUser((prev) => {
              const fallback = getStoredUser(null) || {};
              const effectiveRole = (
                (res.data.role && res.data.role !== 'BUYER' ? res.data.role : null) ||
                prev?.role ||
                fallback.role ||
                res.data.role ||
                'BUYER'
              ).toUpperCase();
              return {
                ...(prev || fallback),
                name: res.data.alias || res.data.fullName || prev?.name || fallback.name,
                alias: res.data.alias || prev?.alias,
                email: res.data.email || prev?.email || fallback.email,
                avatar: res.data.avatar || prev?.avatar || fallback.avatar || DEFAULT_USER_AVATAR,
                role: effectiveRole,
                storeName: res.data.storeName || prev?.storeName || fallback.storeName,
              };
            });
          }
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener('nexus_user_updated', handleUserUpdate);
      window.removeEventListener('nexus_cart_updated', handleCartUpdate);
      window.removeEventListener('storage', handleUserUpdate);
      window.removeEventListener('storage', handleCartUpdate);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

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
    try {
      await authApi.logout();
    } catch {
      clearAuthCookies();
    }
    setSyncedUser(null);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: null }));
      window.dispatchEvent(new CustomEvent('nexus_auth_changed', { detail: null }));
      if (window.nexusNavigate) {
        window.nexusNavigate('/login');
      } else {
        window.history.pushState({}, '', '/login');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  };

  return (
    <header className="top-0 sticky z-50 bg-surface-container-lowest border-b border-surface-container-high shadow-xs">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between h-20 w-full gap-6 lg:gap-8">
        {/* Brand Logo & Global Search */}
        <div className="flex items-center gap-6 lg:gap-8 flex-1">
          <a
            href="/"
            onClick={(e) => {
              if (window.nexusNavigate) {
                e.preventDefault();
                window.nexusNavigate('/');
              }
            }}
            className="text-2xl font-bold tracking-tight text-on-surface flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <span>NEXUS</span>
            <span className="w-2 h-2 rounded-full bg-primary inline-block mb-1"></span>
          </a>

          {/* Search Bar with Shortcut & Autocomplete / Recent Dropdown */}
          <form
            ref={searchContainerRef}
            onSubmit={handleSearchSubmit}
            className="relative max-w-md w-full hidden sm:block"
            role="search"
          >
            <button
              type="submit"
              className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-secondary hover:text-primary transition-colors cursor-pointer"
              title="Tìm kiếm sản phẩm"
            >
              <span className="material-symbols-outlined text-[1.2rem]">search</span>
            </button>
            <input
              ref={searchInputRef}
              type="text"
              value={localSearch}
              onChange={handleSearchChange}
              onFocus={() => setIsSearchFocused(true)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Tìm kiếm sản phẩm, phiên đấu giá, bộ sưu tập... ⌘K"
              className="w-full bg-surface-container-low border border-surface-container-high rounded-full py-2 pl-10 pr-12 text-sm text-on-surface placeholder:text-secondary focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all duration-150"
            />
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center">
              <button
                type="submit"
                aria-label="Thực hiện tìm kiếm"
                className="px-1.5 py-0.5 text-[0.6875rem] font-semibold text-secondary hover:text-primary bg-surface-container-highest rounded border border-surface-container-high cursor-pointer transition-colors"
              >
                ↵
              </button>
            </div>

            {/* Quick Search Overlay / Autocomplete Dropdown */}
            {isSearchFocused && (
              <div
                data-testid="search-autocomplete-dropdown"
                className="absolute top-full left-0 right-0 mt-2 bg-surface border border-surface-container-high rounded-2xl shadow-xl z-50 overflow-hidden text-left animate-in fade-in zoom-in-95 duration-150"
              >
                {!localSearch.trim() ? (
                  /* 1. KHI CHƯA GÕ: TỪ KHÓA VỪA TÌM & SẢN PHẨM VỪA XEM */
                  <div className="p-4 space-y-4 max-h-[480px] overflow-y-auto">
                    {/* Từ khóa vừa tìm (Tags / Chips) */}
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
                            <div
                              key={`${keyword}-${idx}`}
                              onClick={() => {
                                setLocalSearch(keyword);
                                executeSearch(keyword);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1 bg-surface-container-low hover:bg-surface-container-high text-on-surface rounded-full text-xs font-medium border border-line/60 cursor-pointer transition-colors group"
                            >
                              <span>{keyword}</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeRecentSearch(keyword);
                                  setRecentSearches((prev) => prev.filter((k) => k !== keyword));
                                }}
                                className="text-secondary hover:text-rose-600 rounded-full p-0.5"
                                title="Xóa từ khóa này"
                              >
                                <span className="material-symbols-outlined text-[12px]">close</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-secondary italic">Chưa có lịch sử tìm kiếm</p>
                      )}
                    </div>

                    {/* Sản phẩm vừa xem */}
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
                                const targetUrl = `/products/${prod.id}`;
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
                                  <img src={prod.thumbnail} alt={prod.name} className="w-full h-full object-cover" />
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
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeRecentView(prod.id);
                                  setRecentViews((prev) => prev.filter((p) => p.id !== prod.id));
                                }}
                                className="text-secondary hover:text-rose-600 rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                                title="Xóa khỏi lịch sử xem"
                              >
                                <span className="material-symbols-outlined text-[13px]">close</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-secondary italic">Chưa xem sản phẩm nào gần đây</p>
                      )}
                    </div>
                  </div>
                ) : (
                  /* 2. KHI ĐANG GÕ: AUTOCOMPLETE TỨC THÌ (5 TỪ KHÓA + 3-5 SẢN PHẨM TIÊU BIỂU) */
                  <div className="p-3 max-h-[480px] overflow-y-auto space-y-3">
                    {/* Từ khóa gợi ý */}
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

                    {/* Sản phẩm tiêu biểu */}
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
                                const targetUrl = `/products/${p.id}`;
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
                                  <img src={p.thumbnail} alt={p.name} className="w-full h-full object-cover" />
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
            )}
          </form>
        </div>

        {/* Navigation Links */}
        <nav className="hidden lg:flex items-center gap-6">
          <a
            href="/"
            onClick={(e) => {
              if (window.nexusNavigate) {
                e.preventDefault();
                window.nexusNavigate('/');
              }
            }}
            className={`font-medium pb-1 text-sm transition-colors duration-150 ${
              window.location.pathname === '/' || window.location.pathname === '/home'
                ? 'text-primary border-b-2 border-primary font-semibold'
                : 'text-secondary hover:text-on-surface'
            }`}
          >
            Trang chủ
          </a>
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
            <span>Đấu giá trực tuyến</span>
          </a>
          <a
            href="/products"
            onClick={(e) => {
              if (window.nexusNavigate) {
                e.preventDefault();
                window.nexusNavigate('/products');
              }
            }}
            className={`font-medium pb-1 text-sm transition-colors duration-150 ${
              window.location.pathname === '/products' || window.location.pathname === '/marketplace'
                ? 'text-primary border-b-2 border-primary font-semibold'
                : 'text-secondary hover:text-on-surface'
            }`}
          >
            Mua ngay
          </a>
          {currentUser?.role === 'ADMIN' && (
            <a
              href="/admin/users"
              onClick={(e) => {
                if (window.nexusNavigate) {
                  e.preventDefault();
                  window.nexusNavigate('/admin/users');
                }
              }}
              className="text-purple-700 hover:text-purple-900 font-semibold pb-1 transition-colors duration-150 text-sm flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">admin_panel_settings</span>
              <span>Cổng quản trị</span>
            </a>
          )}
          <a
            href="/private-sales"
            onClick={(e) => {
              if (window.nexusNavigate) {
                e.preventDefault();
                window.nexusNavigate('/private-sales');
              }
            }}
            className={`font-medium pb-1 text-sm transition-colors duration-150 ${
              window.location.pathname === '/private-sales'
                ? 'text-primary border-b-2 border-primary font-semibold'
                : 'text-secondary hover:text-on-surface'
            }`}
          >
            Giao dịch kín
          </a>
        </nav>

        {/* Trailing Actions Cluster */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Notification Button */}
          <NotificationBell />

          {/* Wishlist Button */}
          <button
            type="button"
            className="w-10 h-10 flex items-center justify-center rounded-lg text-secondary hover:bg-surface-container-low transition-colors duration-150 cursor-pointer"
            title="Danh sách yêu thích"
          >
            <span className="material-symbols-outlined text-[1.35rem]">favorite</span>
          </button>

          {/* Shopping Cart with Badge */}
          <button
            type="button"
            onClick={handleNavigateCart}
            className={`w-10 h-10 flex items-center justify-center rounded-lg transition-all duration-300 relative cursor-pointer ${
              isCartBouncing
                ? 'scale-125 ring-2 ring-emerald-500 bg-emerald-50 text-emerald-700'
                : 'text-secondary hover:bg-surface-container-low'
            }`}
            title="Giỏ hàng"
          >
            <span className={`material-symbols-outlined text-[1.35rem] ${isCartBouncing ? 'text-emerald-600' : ''}`}>
              shopping_bag
            </span>
            {displayCartCount > 0 && (
              <span className={`absolute top-1.5 right-1.5 bg-primary text-on-primary text-[0.6875rem] font-bold h-4 w-4 rounded-full flex items-center justify-center tabular-nums transition-transform ${
                isCartBouncing ? 'scale-125 bg-emerald-600 animate-pulse' : ''
              }`}>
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
                  src={currentUser.avatar || DEFAULT_USER_AVATAR}
                  alt={currentUser.name || 'Người dùng'}
                  className="w-7 h-7 rounded-full object-cover border border-slate-200 ring-1 ring-primary/20 group-hover:ring-primary transition-all duration-150"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = DEFAULT_USER_AVATAR;
                  }}
                />
                <span className="text-sm font-semibold text-on-surface hidden md:inline">
                  {currentUser.alias || currentUser.displayName || currentUser.name}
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
                <div className="absolute right-0 mt-2 w-52 bg-white rounded-xl shadow-lg border border-slate-200 py-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                  <div className="px-3.5 py-2 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-800 truncate">
                      {currentUser.alias || currentUser.displayName || currentUser.name}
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
                    className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[1.125rem] text-slate-500">person</span>
                    <span>Hồ sơ của tôi</span>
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
                    className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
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
                    className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[1.125rem] text-slate-500">account_balance_wallet</span>
                    <span>Ví của tôi</span>
                  </a>
                  {currentUser?.role === 'ADMIN' && (
                    <a
                      href="/admin/users"
                      onClick={(e) => {
                        e.preventDefault();
                        setIsDropdownOpen(false);
                        if (window.nexusNavigate) {
                          window.nexusNavigate('/admin/users');
                        } else {
                          window.location.assign('/admin/users');
                        }
                      }}
                      className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-purple-700 font-semibold hover:bg-purple-50 transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[1.125rem] text-purple-600">admin_panel_settings</span>
                      <span>Cổng quản trị</span>
                    </a>
                  )}
                  {currentUser?.role === 'SELLER' && (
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
                      className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#E46E2E] font-semibold hover:bg-[#FFF8F5] transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[1.125rem] text-[#E46E2E]">storefront</span>
                      <span>Kênh Người Bán</span>
                    </a>
                  )}
                  {currentUser?.role !== 'SELLER' && currentUser?.role !== 'ADMIN' && (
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
                      className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-[#E46E2E] font-semibold hover:bg-[#FFF8F5] transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[1.125rem] text-[#E46E2E]">store</span>
                      <span>Kênh Người Bán / Mở Shop</span>
                    </a>
                  )}
                  <div className="h-px bg-slate-100 my-1"></div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left font-medium"
                  >
                    <span className="material-symbols-outlined text-[1.125rem] text-rose-500">logout</span>
                    <span>Đăng xuất</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <a
              href="/login"
              onClick={handleNavigateLogin}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full border border-surface-container-high hover:border-primary text-on-surface hover:text-primary font-semibold text-xs sm:text-sm transition-all duration-150 bg-surface-container-low hover:bg-surface-container-lowest cursor-pointer shadow-2xs"
              title="Đăng nhập NEXUS"
            >
              <span className="material-symbols-outlined text-[1.125rem]">person</span>
              <span>Đăng nhập</span>
            </a>
          )}
        </div>
      </div>
    </header>
  );
};

