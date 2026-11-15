import { useEffect, useState, useMemo, useRef } from 'react';
import { searchProducts, getCategories } from '../../api/catalog';
import { ProductCard } from '../../components/catalog/ProductCard';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { FilterSidebar } from '../../components/catalog/FilterSidebar';
import { isTestEnv, TEST_FIXTURE_CATEGORIES } from '../../components/catalog/filterConstants';
import { saveRecentSearch } from '../../utils/recentSearchHistory';
import { formatPriceInput, parseVNDAmount } from '../../utils/currency';
import { resolveCategoryFilter, toCategorySlug, toSlug, isUuid } from '../../utils/productSlug';
import {
  useDispatch,
  useStore,
  isCacheFresh,
  setGlobalCategoriesCache,
  setSearchCacheEntry,
  CATALOG_TTL_MS,
  CATEGORY_TTL_MS,
} from '../../store';

const SORT_OPTIONS = [
  { value: 'relevance', label: 'Sắp xếp: Phù hợp nhất', icon: 'auto_awesome' },
  { value: 'newest', label: 'Sắp xếp: Mới nhất', icon: 'schedule' },
  { value: 'price_asc', label: 'Giá: Thấp đến Cao', icon: 'arrow_upward' },
  { value: 'price_desc', label: 'Giá: Cao đến Thấp', icon: 'arrow_downward' },
  { value: 'rating', label: 'Đánh giá cao nhất', icon: 'star' },
];

export const ProductListPage = () => {
  const dispatch = useDispatch();
  const reduxStore = useStore();

  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);

  // Categories state initialized from Redux store / cache / fixtures
  const [categories, setCategories] = useState(() => {
    if (isTestEnv) return TEST_FIXTURE_CATEGORIES;
    const reduxCats = reduxStore?.getState()?.catalog?.globalCategories;
    if (Array.isArray(reduxCats) && reduxCats.length > 0) {
      return reduxCats;
    }
    if (typeof window !== 'undefined' && window.sessionStorage) {
      try {
        const cached = sessionStorage.getItem('nexus_global_categories');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            const isCorrupted = parsed.some(
              (c) =>
                !c?.name ||
                typeof c.name !== 'string' ||
                c.name.includes('?') ||
                c.name.includes('\uFFFD') ||
                /^Test/i.test(c.name) ||
                /Store$/i.test(c.name) ||
                c.name === 'Bespoke Keyboards & Peripherals' ||
                c.name === 'Haute Horology & Timepieces' ||
                c.name === 'Precision Audio & Studio Gear' ||
                c.name === 'Visual Engineering & Optics' ||
                c.name === 'Industrial Artifacts & EDC' ||
                c.name === 'Electronic'
            );
            if (isCorrupted) {
              sessionStorage.removeItem('nexus_global_categories');
              return [];
            }
            const hasAll = parsed.some((c) => c.id === 'all');
            return hasAll ? parsed : [{ id: 'all', name: 'Tất cả danh mục' }, ...parsed];
          }
        }
      } catch {
        // ignore
      }
    }
    return [];
  });

  // Initialize search keyword from URL search param if present (e.g. ?q=seiko)
  const initialSearch =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('q') || ''
      : '';

  // Filters state: searchTerm is draft input; submittedSearch applies only when Enter is pressed
  const [searchTerm, setSearchTerm] = useState(initialSearch);
  const [submittedSearch, setSubmittedSearch] = useState(initialSearch);
  const [selectedCategory, setSelectedCategory] = useState(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const cat = params.get('category') || params.get('categoryId');
    const catName = params.get('categoryName');
    return resolveCategoryFilter(cat, catName, categories);
  });

  useEffect(() => {
    let isCancelled = false;
    const catState = reduxStore?.getState()?.catalog;
    const hasFreshReduxCats =
      !isTestEnv &&
      Array.isArray(catState?.globalCategories) &&
      catState.globalCategories.length > 0 &&
      isCacheFresh(catState?.globalCategoriesFetchedAt, CATEGORY_TTL_MS);

    if (hasFreshReduxCats) {
      return () => {
        isCancelled = true;
      };
    }

    const fetchCats = async () => {
      try {
        const res = await getCategories({ scope: 'GLOBAL', limit: 100, refresh: !catState?.globalCategories?.length });
        if (!isCancelled && res?.success && Array.isArray(res.data) && res.data.length > 0) {
          const hasAll = res.data.some((c) => c.id === 'all');
          const dynamicList = hasAll
            ? res.data
            : [{ id: 'all', name: 'Tất cả danh mục' }, ...res.data];
          setCategories(dynamicList);
          dispatch(setGlobalCategoriesCache(dynamicList));
        }
      } catch {
        // silent fallback
      }
    };
    fetchCats();
    return () => {
      isCancelled = true;
    };
  }, [dispatch, reduxStore]);

  // Sync search keyword and category filter when URL changes (popstate, direct navigation)
  useEffect(() => {
    const syncFromUrl = () => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      const q = params.get('q') || '';
      const cat = params.get('category') || params.get('categoryId');
      const catName = params.get('categoryName');

      setSearchTerm(q);
      setSubmittedSearch(q);

      const resolved = resolveCategoryFilter(cat, catName, categories);
      setSelectedCategory(resolved);

      // Auto-clean URL to pure SEO category slug if it currently contains raw UUID or categoryName param
      if (resolved && resolved !== 'all' && categories.length > 0) {
        const match = categories.find((c) => String(c.id) === String(resolved));
        if (match && (isUuid(cat) || params.has('categoryName') || params.has('categoryId'))) {
          const cleanSlug = toCategorySlug(match.name);
          const url = new URL(window.location.href);
          url.searchParams.set('category', cleanSlug);
          url.searchParams.delete('categoryId');
          url.searchParams.delete('categoryName');
          window.history.replaceState({}, '', url.toString());
        }
      }
    };

    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, [categories]);

  const selectedCategoryName = useMemo(() => {
    if (!selectedCategory || selectedCategory === 'all') return null;
    const match = categories.find((c) => String(c.id) === String(selectedCategory));
    return match ? match.name : selectedCategory;
  }, [categories, selectedCategory]);
  const initialMinPrice =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('minPrice') || ''
      : '';
  const initialMaxPrice =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('maxPrice') || ''
      : '';

  const [minPrice, setMinPrice] = useState(() => (initialMinPrice ? formatPriceInput(initialMinPrice, 'VND') : ''));
  const [maxPrice, setMaxPrice] = useState(() => (initialMaxPrice ? formatPriceInput(initialMaxPrice, 'VND') : ''));
  const [appliedPriceRange, setAppliedPriceRange] = useState(() => ({
    min: initialMinPrice ? parseVNDAmount(initialMinPrice) : null,
    max: initialMaxPrice ? parseVNDAmount(initialMaxPrice) : null,
  }));
  const [conditionFilter, setConditionFilter] = useState('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [auctionOnly, setAuctionOnly] = useState(false);
  const [ratingFilter, setRatingFilter] = useState(0);
  const [sortBy, setSortBy] = useState('newest');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [isSortOpen, setIsSortOpen] = useState(false);
  const sortRef = useRef(null);

  // Close sort dropdown when clicking outside or pressing Escape
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (sortRef.current && !sortRef.current.contains(event.target)) {
        setIsSortOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsSortOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Phân trang chỉ dùng cho:
  // 1) List sản phẩm được search cụ thể (submittedSearch)
  // 2) Hoặc 1 category cụ thể (selectedCategory !== 'all')
  const isSpecificCategory = Boolean(selectedCategory && selectedCategory !== 'all');
  const isSpecificSearch = Boolean(submittedSearch?.trim());
  const isSpecificSearchOrCategory = isSpecificSearch || isSpecificCategory;

  // Fetch products via Unified Search API GET /api/v1/search (chỉ trigger khi submittedSearch đổi do nhấn Enter)
  useEffect(() => {
    let isCancelled = false;
    const searchParams = {
      q: submittedSearch?.trim() || null,
      categoryId: selectedCategory === 'all' ? null : selectedCategory,
      minPrice: appliedPriceRange.min,
      maxPrice: appliedPriceRange.max,
      condition: conditionFilter === 'all' ? null : conditionFilter,
      isAuction: auctionOnly ? true : null,
      sort: sortBy,
      page,
      limit: 12,
    };
    const cacheKey = JSON.stringify(searchParams);
    const cachedEntry = !isTestEnv
      ? reduxStore?.getState()?.catalog?.searchCacheByKey?.[cacheKey]
      : null;

    const fetchData = async () => {
      if (cachedEntry && Array.isArray(cachedEntry.items)) {
        await Promise.resolve();
        if (isCancelled) return;
        if (page === 1 || isSpecificSearchOrCategory) {
          setProducts(cachedEntry.items);
          setPagination(cachedEntry.pagination || null);
          setLoading(false);
        }
        if (isCacheFresh(cachedEntry._fetchedAt, CATALOG_TTL_MS)) {
          return;
        }
      }

      try {
        if (page > 1 && !isSpecificSearchOrCategory) {
          setLoadingMore(true);
        } else if (!cachedEntry) {
          setLoading(true);
        }
        setError(null);
        const res = await searchProducts(searchParams);
        if (!isCancelled && res?.success && res.data) {
          const newItems = res.data.items || [];
          if (submittedSearch?.trim()) {
            saveRecentSearch(submittedSearch.trim(), newItems.length > 0);
          }
          if (page > 1 && !isSpecificSearchOrCategory) {
            setProducts((prev) => {
              const existingIds = new Set(prev.map((p) => p.id));
              const uniqueNew = newItems.filter((p) => !existingIds.has(p.id));
              return [...prev, ...uniqueNew];
            });
          } else {
            setProducts(newItems);
          }
          setPagination(res.data.pagination || null);
          dispatch(
            setSearchCacheEntry({
              key: cacheKey,
              items: newItems,
              pagination: res.data.pagination || null,
            })
          );
        }
      } catch (err) {
        if (!isCancelled && !cachedEntry) {
          setError(err.message || 'Failed to load products list');
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    };

    fetchData();

    return () => {
      isCancelled = true;
    };
  }, [
    dispatch,
    reduxStore,
    submittedSearch,
    selectedCategory,
    appliedPriceRange,
    conditionFilter,
    auctionOnly,
    sortBy,
    page,
    isSpecificSearchOrCategory,
  ]);

  const handleLoadMore = () => {
    if (loadingMore || loading) return;
    setPage((prev) => prev + 1);
  };

  const handleSearchChange = (val) => {
    setSearchTerm(val);
  };

  const handleSearchSubmit = (val) => {
    const q = (typeof val === 'string' ? val : searchTerm).trim();
    setSearchTerm(q);
    setSubmittedSearch(q);
    setPage(1);

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (q) {
        url.searchParams.set('q', q);
      } else {
        url.searchParams.delete('q');
      }
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleClearSearch = () => {
    setSearchTerm('');
    setSubmittedSearch('');
    setPage(1);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('q');
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleSelectCategory = (cat) => {
    setSelectedCategory(cat);
    setPage(1);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (cat && cat !== 'all') {
        const match = categories.find((c) => String(c.id) === String(cat));
        const slug = match ? toCategorySlug(match.name) : toSlug(String(cat));
        url.searchParams.set('category', slug);
        url.searchParams.delete('categoryId');
        url.searchParams.delete('categoryName');
      } else {
        url.searchParams.delete('category');
        url.searchParams.delete('categoryId');
        url.searchParams.delete('categoryName');
      }
      window.history.pushState({}, '', url.toString());
    }
  };

  const handleSortChange = (val) => {
    setSortBy(val);
    setPage(1);
    setIsSortOpen(false);
  };

  const handleToggleAuction = (val) => {
    setAuctionOnly(val);
    setPage(1);
  };

  const handlePriceChange = (type, val) => {
    if (type === 'min') setMinPrice(val);
    if (type === 'max') setMaxPrice(val);
  };

  const handleApplyPrice = (customRange) => {
    const minRaw = customRange?.min !== undefined ? customRange.min : minPrice;
    const maxRaw = customRange?.max !== undefined ? customRange.max : maxPrice;

    const parsedMin = minRaw !== null && minRaw !== '' ? parseVNDAmount(minRaw) : null;
    const parsedMax = maxRaw !== null && maxRaw !== '' ? parseVNDAmount(maxRaw) : null;

    setAppliedPriceRange({
      min: parsedMin,
      max: parsedMax,
    });
    setPage(1);

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (parsedMin !== null) {
        url.searchParams.set('minPrice', parsedMin);
      } else {
        url.searchParams.delete('minPrice');
      }
      if (parsedMax !== null) {
        url.searchParams.set('maxPrice', parsedMax);
      } else {
        url.searchParams.delete('maxPrice');
      }
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleSelectPricePreset = (min, max) => {
    const formattedMin = min ? formatPriceInput(min, 'VND') : '';
    const formattedMax = max ? formatPriceInput(max, 'VND') : '';
    setMinPrice(formattedMin);
    setMaxPrice(formattedMax);
    setAppliedPriceRange({
      min: min !== null && min !== '' ? Number(min) : null,
      max: max !== null && max !== '' ? Number(max) : null,
    });
    setPage(1);

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (min !== null && min !== '') {
        url.searchParams.set('minPrice', min);
      } else {
        url.searchParams.delete('minPrice');
      }
      if (max !== null && max !== '') {
        url.searchParams.set('maxPrice', max);
      } else {
        url.searchParams.delete('maxPrice');
      }
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setSubmittedSearch('');
    setSelectedCategory(null);
    setMinPrice('');
    setMaxPrice('');
    setAppliedPriceRange({ min: null, max: null });
    setConditionFilter('all');
    setInStockOnly(false);
    setAuctionOnly(false);
    setRatingFilter(0);
    setPage(1);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('q');
      url.searchParams.delete('category');
      url.searchParams.delete('categoryId');
      url.searchParams.delete('categoryName');
      url.searchParams.delete('minPrice');
      url.searchParams.delete('maxPrice');
      window.history.replaceState({}, '', url.toString());
    }
  };

  // Client-side filtering & sorting:
  // Search keyword matching is intentionally delegated to Backend GET /api/v1/search (and smart mock fallback)
  // so fuzzy typos, unaccented Vietnamese, and SKU matches are never discarded on the client!
  const displayedProducts = useMemo(() => {
    return products
      .filter((item) => {
        if (selectedCategory && selectedCategory !== 'all') {
          const itemCatId = item.category?.id || item.categoryId || item.category_id;
          const itemCatName = item.category?.name || item.categoryName || '';
          const matchId =
            itemCatId && String(itemCatId).toLowerCase() === String(selectedCategory).toLowerCase();
          const matchName =
            itemCatName &&
            (itemCatName.toLowerCase().includes(String(selectedCategory).toLowerCase()) ||
              (selectedCategoryName &&
                itemCatName.toLowerCase() === selectedCategoryName.toLowerCase()));
          if (!matchId && !matchName) {
            return false;
          }
        }

        if (appliedPriceRange.min !== null && item.display_price < appliedPriceRange.min) {
          return false;
        }
        if (appliedPriceRange.max !== null && item.display_price > appliedPriceRange.max) {
          return false;
        }

        if (conditionFilter && conditionFilter !== 'all' && item.condition !== conditionFilter) {
          return false;
        }

        if (inStockOnly && item.status !== 'ACTIVE') {
          return false;
        }

        if (auctionOnly && !item.is_auction_enabled) {
          return false;
        }

        if (ratingFilter > 0 && (item.rating || 0) < ratingFilter) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'relevance') return 0; // Preserve backend search ranking
        if (sortBy === 'price_asc') return (a.display_price || 0) - (b.display_price || 0);
        if (sortBy === 'price_desc') return (b.display_price || 0) - (a.display_price || 0);
        if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0);
        return 0; // Default newest
      });
  }, [
    products,
    selectedCategory,
    selectedCategoryName,
    appliedPriceRange,
    conditionFilter,
    inStockOnly,
    auctionOnly,
    ratingFilter,
    sortBy,
  ]);

  const hasActiveFilters =
    Boolean(submittedSearch) ||
    Boolean(selectedCategory) ||
    appliedPriceRange.min !== null ||
    appliedPriceRange.max !== null ||
    (conditionFilter && conditionFilter !== 'all') ||
    inStockOnly ||
    auctionOnly ||
    ratingFilter > 0;

  const currentSortOption = SORT_OPTIONS.find((opt) => opt.value === sortBy) || SORT_OPTIONS[1];

  return (
    <div className="min-h-screen bg-background text-on-surface antialiased flex flex-col selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* Top Navigation Bar */}
      <CatalogHeader
        searchTerm={searchTerm}
        onSearchChange={handleSearchChange}
        onSearchSubmit={handleSearchSubmit}
      />

      {/* Main Canvas */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Breadcrumbs & Toolbar */}
        <section className="mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-surface-container-high">
            <nav className="flex items-center gap-2 text-xs text-secondary">
              <a href="/" className="hover:text-on-surface transition-colors">
                Trang chủ
              </a>
              <span className="material-symbols-outlined text-[0.875rem]">chevron_right</span>
              <span className="text-on-surface font-semibold">Sản phẩm Mua ngay</span>
            </nav>

            {/* Toolbar: Counter, View Switcher & Sort */}
            <div className="flex items-center gap-4 flex-wrap">
              <span className="text-xs text-secondary tabular-nums">
                Hiển thị{' '}
                <span className="font-semibold text-on-surface">
                  {displayedProducts.length > 0 ? `1–${displayedProducts.length}` : '0'}
                </span>{' '}
                trong {pagination?.total || products.length} sản phẩm
              </span>

              <div className="h-5 w-px bg-surface-container-high hidden sm:block"></div>

              {/* View Switcher */}
              <div className="flex items-center bg-surface-container-lowest border border-surface-container-high rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded flex items-center justify-center transition-colors cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-surface-container-high text-on-surface shadow-xs'
                      : 'text-secondary hover:bg-surface-container-low'
                  }`}
                  title="Xem dạng lưới"
                >
                  <span className="material-symbols-outlined text-[1.15rem]">grid_view</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`p-1.5 rounded flex items-center justify-center transition-colors cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-surface-container-high text-on-surface shadow-xs'
                      : 'text-secondary hover:bg-surface-container-low'
                  }`}
                  title="Xem dạng danh sách"
                >
                  <span className="material-symbols-outlined text-[1.15rem]">view_list</span>
                </button>
              </div>

              {/* Custom Styled Sort Dropdown */}
              <div className="relative" ref={sortRef}>
                <button
                  type="button"
                  onClick={() => setIsSortOpen((prev) => !prev)}
                  className={`flex items-center justify-between gap-2.5 bg-white border rounded-xl py-2 px-3.5 text-xs font-semibold text-[#222222] transition-all duration-150 cursor-pointer shadow-2xs min-w-[210px] ${
                    isSortOpen
                      ? 'border-[#E46E2E] ring-2 ring-[#E46E2E]/20'
                      : 'border-[#E5E5E0] hover:border-[#222222]'
                  }`}
                  aria-haspopup="listbox"
                  aria-expanded={isSortOpen}
                  aria-label="Sắp xếp sản phẩm"
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="material-symbols-outlined text-[16px] text-[#71717A]">
                      {currentSortOption.icon}
                    </span>
                    <span className="truncate">{currentSortOption.label}</span>
                  </div>
                  <span
                    className={`material-symbols-outlined text-[18px] text-[#71717A] transition-transform duration-200 shrink-0 ${
                      isSortOpen ? 'rotate-180 text-[#E46E2E]' : ''
                    }`}
                  >
                    expand_more
                  </span>
                </button>

                {/* Dropdown Menu Panel */}
                <div
                  role="listbox"
                  aria-label="Sort options"
                  style={{ display: isSortOpen ? 'block' : 'none' }}
                  className="absolute right-0 top-full mt-1.5 w-64 bg-white border border-[#E5E5E0] rounded-2xl shadow-xl p-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150"
                >
                  <div className="px-3 py-1.5 text-[11px] font-bold text-[#71717A] uppercase tracking-wider border-b border-[#E5E5E0] mb-1">
                    Sort Options
                  </div>
                  {SORT_OPTIONS.map((opt) => {
                    const isSelected = opt.value === sortBy;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => handleSortChange(opt.value)}
                        className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-xl transition-all cursor-pointer text-left ${
                          isSelected
                            ? 'bg-[#FFF8F5] text-[#E46E2E] font-bold'
                            : 'text-[#222222] hover:bg-neutral-50 hover:text-[#E46E2E] font-medium'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 truncate">
                          <span
                            className={`material-symbols-outlined text-[16px] ${
                              isSelected ? 'text-[#E46E2E]' : 'text-[#71717A]'
                            }`}
                          >
                            {opt.icon}
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </div>
                        {isSelected && (
                          <span className="material-symbols-outlined text-[16px] text-[#E46E2E] shrink-0 ml-2">
                            check
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Search Result Headline: Hiện dòng Sản phẩm liên quan "sản phẩm được tìm kiếm" khi nhấn Enter */}
          {submittedSearch?.trim() && (
            <div className="pt-4 flex items-center justify-between gap-3 flex-wrap animate-fadeIn">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[24px] text-[#E46E2E]">manage_search</span>
                <h1 className="text-lg sm:text-2xl font-bold text-[#222222]">
                  Sản phẩm liên quan &ldquo;{submittedSearch.trim()}&rdquo;
                </h1>
              </div>
              <button
                type="button"
                onClick={handleClearSearch}
                className="text-xs font-semibold text-[#71717A] hover:text-[#E46E2E] flex items-center gap-1 transition-colors cursor-pointer px-2.5 py-1 rounded-lg hover:bg-neutral-100"
              >
                <span>Xóa tìm kiếm</span>
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>
          )}
        </section>

        {/* 2-Column Catalog Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Filter Sidebar */}
          <div className="lg:col-span-3">
            <FilterSidebar
              categories={categories}
              onCategoriesLoaded={setCategories}
              selectedCategory={selectedCategory}
              onSelectCategory={handleSelectCategory}
              minPrice={minPrice}
              maxPrice={maxPrice}
              onPriceChange={handlePriceChange}
              onApplyPrice={handleApplyPrice}
              onSelectPricePreset={handleSelectPricePreset}
              conditionFilter={conditionFilter}
              onConditionChange={(val) => {
                setConditionFilter(val);
                setPage(1);
              }}
              inStockOnly={inStockOnly}
              onToggleInStock={(val) => {
                setInStockOnly(val);
                setPage(1);
              }}
              auctionOnly={auctionOnly}
              onToggleAuction={handleToggleAuction}
              ratingFilter={ratingFilter}
              onRatingChange={(val) => {
                setRatingFilter(val);
                setPage(1);
              }}
              onResetFilters={handleResetFilters}
            />
          </div>

          {/* Right Main Area: Filter Chips & Product Grid */}
          <section className="lg:col-span-9 space-y-6">
            {/* Active Filter Chips Strip */}
            {hasActiveFilters && (
              <div className="flex items-center justify-between flex-wrap gap-2 pb-1">
                <div className="flex items-center flex-wrap gap-2">
                  <span className="text-xs text-secondary font-medium mr-1">Bộ lọc:</span>

                  {selectedCategory && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-primary-fixed text-on-primary-fixed-variant border border-outline-variant">
                      Danh mục: {selectedCategoryName}
                      <button
                        type="button"
                        onClick={() => handleSelectCategory(null)}
                        className="hover:text-primary cursor-pointer flex items-center"
                      >
                        <span className="material-symbols-outlined text-[1rem]">close</span>
                      </button>
                    </span>
                  )}

                  {submittedSearch && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-primary-fixed text-on-primary-fixed-variant border border-outline-variant">
                      Từ khóa: "{submittedSearch}"
                      <button
                        type="button"
                        onClick={handleClearSearch}
                        className="hover:text-primary cursor-pointer flex items-center"
                      >
                        <span className="material-symbols-outlined text-[1rem]">close</span>
                      </button>
                    </span>
                  )}

                  {conditionFilter && conditionFilter !== 'all' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-primary-fixed text-on-primary-fixed-variant border border-outline-variant">
                      Tình trạng:{' '}
                      {conditionFilter === 'NEW'
                        ? 'Mới 100%'
                        : conditionFilter === 'LIKE_NEW'
                        ? 'Như mới'
                        : 'Đã qua sử dụng'}
                      <button
                        type="button"
                        onClick={() => setConditionFilter('all')}
                        className="hover:text-primary cursor-pointer flex items-center"
                      >
                        <span className="material-symbols-outlined text-[1rem]">close</span>
                      </button>
                    </span>
                  )}

                  {(appliedPriceRange.min !== null || appliedPriceRange.max !== null) && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-primary-fixed text-on-primary-fixed-variant border border-outline-variant">
                      Giá: {appliedPriceRange.min?.toLocaleString('vi-VN') || 0} -{' '}
                      {appliedPriceRange.max?.toLocaleString('vi-VN') || '∞'} đ
                      <button
                        type="button"
                        onClick={() => {
                          setMinPrice('');
                          setMaxPrice('');
                          setAppliedPriceRange({ min: null, max: null });
                          setPage(1);
                          if (typeof window !== 'undefined') {
                            const url = new URL(window.location.href);
                            url.searchParams.delete('minPrice');
                            url.searchParams.delete('maxPrice');
                            window.history.replaceState({}, '', url.toString());
                          }
                        }}
                        className="hover:text-primary cursor-pointer flex items-center"
                        title="Xóa lọc khoảng giá"
                      >
                        <span className="material-symbols-outlined text-[1rem]">close</span>
                      </button>
                    </span>
                  )}

                  {auctionOnly && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-primary-fixed text-on-primary-fixed-variant border border-outline-variant">
                      Đấu giá trực tiếp
                      <button
                        type="button"
                        onClick={() => setAuctionOnly(false)}
                        className="hover:text-primary cursor-pointer flex items-center"
                      >
                        <span className="material-symbols-outlined text-[1rem]">close</span>
                      </button>
                    </span>
                  )}

                  {ratingFilter > 0 && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-primary-fixed text-on-primary-fixed-variant border border-outline-variant">
                      Đánh giá: {ratingFilter}+ sao
                      <button
                        type="button"
                        onClick={() => setRatingFilter(0)}
                        className="hover:text-primary cursor-pointer flex items-center"
                      >
                        <span className="material-symbols-outlined text-[1rem]">close</span>
                      </button>
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs font-semibold text-secondary hover:text-primary transition-colors underline cursor-pointer"
                >
                  Đặt lại tất cả
                </button>
              </div>
            )}

            {/* Loading Skeleton */}
            {loading && (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                {[...Array(8)].map((_, idx) => (
                  <div
                    key={idx}
                    className="bg-surface-container-lowest border border-surface-container-high rounded-xl overflow-hidden p-4 space-y-4 animate-pulse h-96"
                  >
                    <div className="bg-surface-container-low aspect-square rounded-lg w-full" />
                    <div className="h-4 bg-surface-container-low rounded w-1/3" />
                    <div className="h-5 bg-surface-container-low rounded w-3/4" />
                    <div className="h-8 bg-surface-container-low rounded w-full mt-4" />
                  </div>
                ))}
              </div>
            )}

            {/* Error Message */}
            {error && (
              <div className="text-center py-12 px-4 text-red-600 bg-red-50 border border-red-200 rounded-xl space-y-3">
                <span className="material-symbols-outlined text-3xl">error_outline</span>
                <p className="text-sm font-medium">{error}</p>
                <button
                  type="button"
                  onClick={() => setPage(1)}
                  className="px-4 py-2 bg-primary text-white text-xs font-semibold rounded-lg hover:bg-primary-container transition-colors cursor-pointer"
                >
                  Thử lại
                </button>
              </div>
            )}

            {/* Product Card Grid */}
            {!loading && !error && displayedProducts.length > 0 && (
              <div
                className={
                  viewMode === 'grid'
                    ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5'
                    : 'space-y-4'
                }
              >
                {displayedProducts.map((item) => (
                  <ProductCard key={item.id} product={item} />
                ))}
              </div>
            )}

            {/* Empty State */}
            {!loading && !error && displayedProducts.length === 0 && (
              <div className="text-center py-20 bg-surface-container-lowest border border-surface-container-high rounded-xl space-y-3">
                <span className="material-symbols-outlined text-4xl text-secondary">
                  inventory_2
                </span>
                <h3 className="text-base font-semibold text-on-surface">
                  Không tìm thấy sản phẩm phù hợp
                </h3>
                <p className="text-xs text-secondary max-w-sm mx-auto">
                  Vui lòng thử tìm kiếm với từ khóa khác hoặc xóa bớt bộ lọc để khám phá thêm sản phẩm.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-2 px-4 py-2 bg-primary text-white text-xs font-semibold rounded-lg hover:bg-primary-container transition-colors cursor-pointer"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            )}

            {/* Bottom Controls: Phân trang (chỉ dùng cho search cụ thể hoặc 1 category cụ thể) vs Xem thêm (all sản phẩm, all danh mục) */}
            {!loading && !error && displayedProducts.length > 0 && (
              <>
                {isSpecificSearchOrCategory ? (
                  /* Mode 1: Search cụ thể hoặc 1 category cụ thể -> Phân trang */
                  pagination && (
                    <nav aria-label="Pagination" className="flex items-center justify-center gap-2 pt-8 pb-4">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => {
                          setPage((p) => Math.max(p - 1, 1));
                          window.scrollTo({ top: 200, behavior: 'smooth' });
                        }}
                        className="px-3.5 py-2 rounded-lg bg-surface-container-lowest border border-surface-container-high text-secondary hover:text-on-surface hover:border-outline text-xs font-semibold flex items-center gap-1 transition-colors disabled:opacity-40 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[1.1rem]">chevron_left</span>
                        Trước
                      </button>

                      {[...Array(Math.max(pagination.total_pages, 1))].map((_, index) => {
                        const pNum = index + 1;
                        const isActive = pNum === page;
                        return (
                          <button
                            key={pNum}
                            type="button"
                            onClick={() => {
                              setPage(pNum);
                              window.scrollTo({ top: 200, behavior: 'smooth' });
                            }}
                            className={`w-9 h-9 rounded-lg text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-primary text-on-primary font-bold shadow-xs'
                                : 'bg-surface-container-lowest border border-surface-container-high text-secondary hover:text-on-surface hover:border-outline'
                            }`}
                          >
                            {pNum}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        disabled={page >= pagination.total_pages}
                        onClick={() => {
                          setPage((p) => p + 1);
                          window.scrollTo({ top: 200, behavior: 'smooth' });
                        }}
                        className="px-3.5 py-2 rounded-lg bg-surface-container-lowest border border-surface-container-high text-secondary hover:text-on-surface hover:border-outline text-xs font-semibold flex items-center gap-1 transition-colors disabled:opacity-40 cursor-pointer"
                      >
                        Sau
                        <span className="material-symbols-outlined text-[1.1rem]">chevron_right</span>
                      </button>
                    </nav>
                  )
                ) : (
                  /* Mode 2: All sản phẩm, all danh mục -> Click Xem thêm để load thêm dữ liệu */
                  <div className="flex flex-col items-center justify-center pt-8 pb-4 space-y-3">
                    {pagination && page < pagination.total_pages ? (
                      <button
                        type="button"
                        disabled={loadingMore}
                        onClick={handleLoadMore}
                        className="px-8 py-3 rounded-xl bg-surface-container-lowest border border-surface-container-high hover:border-primary text-on-surface hover:text-primary text-sm font-bold flex items-center gap-2 shadow-xs hover:shadow-md transition-all cursor-pointer disabled:opacity-50"
                      >
                        {loadingMore ? (
                          <>
                            <span className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                            <span>Đang tải thêm...</span>
                          </>
                        ) : (
                          <>
                            <span>Xem thêm</span>
                            <span className="material-symbols-outlined text-[18px]">expand_more</span>
                          </>
                        )}
                      </button>
                    ) : (
                      displayedProducts.length > 0 && (
                        <span className="text-xs text-secondary font-medium">
                          Đã hiển thị tất cả sản phẩm
                        </span>
                      )
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </main>

      {/* Shared Footer Execution */}
      <CatalogFooter />
    </div>
  );
};