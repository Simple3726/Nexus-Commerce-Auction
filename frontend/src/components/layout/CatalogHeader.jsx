import { useState, useEffect, useRef } from 'react';
import { DEFAULT_USER_AVATAR, getUserProfile, getStoredAuthUser } from '../../api/user';
import { clearAuthCookies } from '../../api/auth';
import { getCartCount } from '../../utils/cart';

function getStoredUser(propUser) {
  if (propUser) {
    return {
      ...propUser,
      avatar: propUser.avatar || DEFAULT_USER_AVATAR,
    };
  }
  return typeof getStoredAuthUser === 'function' ? getStoredAuthUser() : null;
}

export const CatalogHeader = ({
  searchTerm = '',
  onSearchChange,
  cartCount: propCartCount,
  user = null,
}) => {
  const [liveCartCount, setLiveCartCount] = useState(() => getCartCount());
  const [syncedUser, setSyncedUser] = useState(() => getStoredUser(user));
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  const displayCartCount = propCartCount !== undefined ? propCartCount : liveCartCount;

  const currentUser = user
    ? { ...user, avatar: user.avatar || DEFAULT_USER_AVATAR }
    : (syncedUser || getStoredUser(null));

  useEffect(() => {
    const handleUserUpdate = (e) => {
      const detail = e?.detail;
      if (detail) {
        setSyncedUser((prev) => {
          const fallback = getStoredUser(null) || {};
          return {
            ...(prev || fallback),
            ...detail,
            name: detail.name || prev?.name || fallback.name,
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
    };

    window.addEventListener('nexus_user_updated', handleUserUpdate);
    window.addEventListener('nexus_cart_updated', handleCartUpdate);
    window.addEventListener('storage', handleUserUpdate);
    window.addEventListener('storage', handleCartUpdate);
    document.addEventListener('mousedown', handleClickOutside);

    // If logged in, fetch profile in the background to ensure fullName & avatar are identical everywhere
    if (typeof document !== 'undefined') {
      const match = document.cookie.match(new RegExp('(^|;\\s*)access_token=([^;]+)'));
      const token = match ? decodeURIComponent(match[2]) : null;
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
                  name: res.data.fullName || prev?.name || fallback.name,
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

  const handleLogout = (e) => {
    e?.preventDefault();
    setIsDropdownOpen(false);
    clearAuthCookies();
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('nexus_user');
      window.localStorage.removeItem('nexus_user_profile');
      window.dispatchEvent(new CustomEvent('nexus_user_updated', { detail: null }));
    }
    setSyncedUser(null);
    window.history.pushState({}, '', '/login');
    window.dispatchEvent(new PopStateEvent('popstate'));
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

          {/* Search Bar with Shortcut */}
          <div className="relative max-w-md w-full hidden sm:block">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-secondary">
              <span className="material-symbols-outlined text-[1.2rem]">search</span>
            </div>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => onSearchChange?.(e.target.value)}
              placeholder="Search products, verified lots, collections... ⌘K"
              className="w-full bg-surface-container-low border border-surface-container-high rounded-full py-2 pl-10 pr-12 text-sm text-on-surface placeholder:text-secondary focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all duration-150"
            />
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
              <kbd className="px-1.5 py-0.5 text-[0.6875rem] font-semibold text-secondary bg-surface-container-highest rounded border border-surface-container-high">
                ⌘K
              </kbd>
            </div>
          </div>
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
            Home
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
            <span>Live Auctions</span>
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
            Direct Buy
          </a>
          <a
            href="/orders"
            onClick={(e) => {
              if (window.nexusNavigate) {
                e.preventDefault();
                window.nexusNavigate('/orders');
              }
            }}
            className={`font-medium pb-1 text-sm transition-colors duration-150 ${
              window.location.pathname.startsWith('/orders')
                ? 'text-primary border-b-2 border-primary font-semibold'
                : 'text-secondary hover:text-on-surface'
            }`}
          >
            My Orders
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
              <span>Admin Portal</span>
            </a>
          )}
          {currentUser?.role === 'SELLER' && (
            <a
              href="/seller"
              onClick={(e) => {
                if (window.nexusNavigate) {
                  e.preventDefault();
                  window.nexusNavigate('/seller');
                }
              }}
              className="text-secondary hover:text-on-surface font-medium pb-1 transition-colors duration-150 text-sm flex items-center gap-1.5"
            >
              <span>Seller Hub</span>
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
            Private Sales
          </a>
        </nav>

        {/* Trailing Actions Cluster */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Notification Button */}
          <button
            type="button"
            className="w-10 h-10 flex items-center justify-center rounded-lg text-secondary hover:bg-surface-container-low transition-colors duration-150 relative cursor-pointer"
            title="Notifications"
          >
            <span className="material-symbols-outlined text-[1.35rem]">notifications</span>
          </button>

          {/* Wishlist Button */}
          <button
            type="button"
            className="w-10 h-10 flex items-center justify-center rounded-lg text-secondary hover:bg-surface-container-low transition-colors duration-150 cursor-pointer"
            title="Wishlist"
          >
            <span className="material-symbols-outlined text-[1.35rem]">favorite</span>
          </button>

          {/* Shopping Cart with Badge */}
          <button
            type="button"
            onClick={handleNavigateCart}
            className="w-10 h-10 flex items-center justify-center rounded-lg text-secondary hover:bg-surface-container-low transition-colors duration-150 relative cursor-pointer"
            title="Shopping Cart"
          >
            <span className="material-symbols-outlined text-[1.35rem]">shopping_bag</span>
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
                title="Account Menu"
              >
                <img
                  src={currentUser.avatar || DEFAULT_USER_AVATAR}
                  alt={currentUser.name || 'User'}
                  className="w-7 h-7 rounded-full object-cover border border-slate-200 ring-1 ring-primary/20 group-hover:ring-primary transition-all duration-150"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = DEFAULT_USER_AVATAR;
                  }}
                />
                <span className="text-sm font-semibold text-on-surface hidden md:inline">
                  {currentUser.name}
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
                    <p className="text-xs font-semibold text-slate-800 truncate">{currentUser.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{currentUser.email || 'user@nexus.io'}</p>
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
                    <span>My Profile</span>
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
                      <span>Admin Portal</span>
                    </a>
                  )}
                  {currentUser?.role === 'SELLER' ? (
                    <>
                      <a
                        href="/seller/products/create"
                        onClick={(e) => {
                          e.preventDefault();
                          setIsDropdownOpen(false);
                          if (window.nexusNavigate) {
                            window.nexusNavigate('/seller/products/create');
                          } else {
                            window.location.assign('/seller/products/create');
                          }
                        }}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-primary font-semibold hover:bg-primary/5 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[1.125rem] text-primary">add_circle</span>
                        <span>Consign an Item</span>
                      </a>
                      <a
                        href="/seller"
                        onClick={(e) => {
                          e.preventDefault();
                          setIsDropdownOpen(false);
                          if (window.nexusNavigate) {
                            window.nexusNavigate('/seller');
                          } else {
                            window.location.assign('/seller');
                          }
                        }}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[1.125rem] text-slate-500">storefront</span>
                        <span>Seller Hub</span>
                      </a>
                    </>
                  ) : (
                    <>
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
                        <span>My Orders</span>
                      </a>
                      <a
                        href="/seller/products/create"
                        onClick={(e) => {
                          e.preventDefault();
                          setIsDropdownOpen(false);
                          if (window.nexusNavigate) {
                            window.nexusNavigate('/seller/products/create');
                          } else {
                            window.location.assign('/seller/products/create');
                          }
                        }}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[1.125rem] text-slate-500">handshake</span>
                        <span>Consign with Nexus</span>
                      </a>
                    </>
                  )}
                  <div className="h-px bg-slate-100 my-1"></div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer text-left font-medium"
                  >
                    <span className="material-symbols-outlined text-[1.125rem] text-rose-500">logout</span>
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <a
              href="/login"
              onClick={handleNavigateLogin}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full border border-surface-container-high hover:border-primary text-on-surface hover:text-primary font-semibold text-xs sm:text-sm transition-all duration-150 bg-surface-container-low hover:bg-surface-container-lowest cursor-pointer shadow-2xs"
              title="Sign In to NEXUS"
            >
              <span className="material-symbols-outlined text-[1.125rem]">person</span>
              <span>Sign In</span>
            </a>
          )}
        </div>
      </div>
    </header>
  );
};

