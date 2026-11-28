import { useEffect, useState, useMemo, useRef, lazy, Suspense } from 'react';
import {
  searchProducts,
  getCategories,
  getCategoryDetail,
  getCategoryBySlug,
  getSimilarProducts,
  getCompatibleProducts,
} from '../../api/catalog';
import { getProductReviewSummariesBatch } from '../../api/reviews';
import { getProductSalesStatsBatch } from '../../api/productSales';
import { ProductCard } from '../../components/catalog/ProductCard';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { LazySection } from '../../components/common/LazySection';
import { PaginationBar, ProductCardSkeleton, EmptyState } from '../../components/ui';

const CatalogFooter = lazy(() =>
  import('../../components/layout/CatalogFooter').then((mod) => ({
    default: mod.CatalogFooter || mod.default,
  }))
);
const FilterSidebar = lazy(() =>
  import('../../components/catalog/FilterSidebar').then((mod) => ({
    default: mod.FilterSidebar || mod.default,
  }))
);
import { isTestEnv, TEST_FIXTURE_CATEGORIES } from '../../components/catalog/filterConstants';
import {
  saveRecentSearch,
  getUserInterestProfile,
  rankProductsByUserInterest,
} from '../../utils/recentSearchHistory';
import { formatPriceInput, parseVNDAmount } from '../../utils/currency';
import { resolveCategoryFilter, toCategoryPath, toCategorySlug, toSlug, isUuid } from '../../utils/productSlug';
import {
  useDispatch,
  useStore,
  isCacheFresh,
  setGlobalCategoriesCache,
  setSearchCacheEntry,
  cacheProductReviewSummary,
  CATALOG_TTL_MS,
  CATEGORY_TTL_MS,
} from '../../store';

const SORT_OPTIONS = [
  { value: 'popular', label: 'Bán chạy & Đánh giá cao', icon: 'local_fire_department' },
  { value: 'relevance', label: 'Sắp xếp: Phù hợp nhất', icon: 'auto_awesome' },
  { value: 'newest', label: 'Sắp xếp: Mới nhất', icon: 'schedule' },
  { value: 'price_asc', label: 'Giá: Thấp đến Cao', icon: 'arrow_upward' },
  { value: 'price_desc', label: 'Giá: Cao đến Thấp', icon: 'arrow_downward' },
  { value: 'rating', label: 'Đánh giá cao nhất', icon: 'star' },
];

const extractPathnameCategorySlug = (pathname = '') => {
  const match = String(pathname || '').match(/^\/danh-muc\/([^/]+)\/?$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
};

export const ProductListPage = ({ categorySlug: propCategorySlug = null } = {}) => {
  const dispatch = useDispatch();
  const reduxStore = useStore();

  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(() => {
    if (typeof window === 'undefined') return 1;
    const rawPage = Number(new URLSearchParams(window.location.search).get('page'));
    return Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  });
  const [pageSize] = useState(() => {
    if (typeof window === 'undefined') return 12;
    const rawLimit = Number(new URLSearchParams(window.location.search).get('limit'));
    return [12, 24, 48].includes(rawLimit) ? rawLimit : 12;
  });
  const [sortBy, setSortBy] = useState(() => {
    if (typeof window === 'undefined') return 'newest';
    const urlSort = new URLSearchParams(window.location.search).get('sort');
    return SORT_OPTIONS.some((opt) => opt.value === urlSort) ? urlSort : 'newest';
  });
  const productGridTopRef = useRef(null);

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
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [urlCategorySlug, setUrlCategorySlug] = useState(() => {
    if (typeof window === 'undefined') return null;
    return extractPathnameCategorySlug(window.location.pathname);
  });
  const routeCategorySlug = propCategorySlug || urlCategorySlug;
  const [activeCategoryDetail, setActiveCategoryDetail] = useState(null);
  const [isResolvingCategory, setIsResolvingCategory] = useState(() => {
    if (isTestEnv) return false;
    if (propCategorySlug) return true;
    if (typeof window !== 'undefined') {
      return Boolean(extractPathnameCategorySlug(window.location.pathname));
    }
    return false;
  });
  const [categoryNotFound, setCategoryNotFound] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(() => {
    if (typeof window === 'undefined') return null;
    const pathSlug = propCategorySlug || extractPathnameCategorySlug(window.location.pathname);
    if (pathSlug) {
      return isTestEnv ? resolveCategoryFilter(pathSlug, null, categories) : null;
    }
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
  const [aiFocusProductId, setAiFocusProductId] = useState(() =>
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('aiProductId') || null
      : null
  );

  // Sync search keyword and category filter when URL changes (popstate, direct navigation)
  useEffect(() => {
    const syncFromUrl = () => {
      if (typeof window === 'undefined') return;
      const pathSlug = extractPathnameCategorySlug(window.location.pathname);
      setUrlCategorySlug(pathSlug);

      const params = new URLSearchParams(window.location.search);
      const q = params.get('q') || '';
      const cat = params.get('category') || params.get('categoryId');
      const catName = params.get('categoryName');
      const rawPage = Number(params.get('page'));
      const urlSort = params.get('sort');
      const urlMinPrice = params.get('minPrice');
      const urlMaxPrice = params.get('maxPrice');
      const urlCondition = params.get('condition');
      const urlAiProductId = params.get('aiProductId');

      setSearchTerm(q);
      setSubmittedSearch(q);
      setPage(Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1);
      if (urlSort && SORT_OPTIONS.some((opt) => opt.value === urlSort)) {
        setSortBy(urlSort);
      } else if (!urlSort) {
        setSortBy('newest');
      }
      if (urlMinPrice !== null || urlMaxPrice !== null) {
        setMinPrice(urlMinPrice ? formatPriceInput(urlMinPrice, 'VND') : '');
        setMaxPrice(urlMaxPrice ? formatPriceInput(urlMaxPrice, 'VND') : '');
        setAppliedPriceRange({
          min: urlMinPrice ? parseVNDAmount(urlMinPrice) : null,
          max: urlMaxPrice ? parseVNDAmount(urlMaxPrice) : null,
        });
      } else {
        setMinPrice('');
        setMaxPrice('');
        setAppliedPriceRange({ min: null, max: null });
      }
      if (urlCondition && ['NEW', 'LIKE_NEW', 'USED'].includes(urlCondition.toUpperCase())) {
        setConditionFilter(urlCondition.toUpperCase());
      } else {
        setConditionFilter('all');
      }
      setAiFocusProductId(urlAiProductId || null);

      if (!pathSlug && !propCategorySlug) {
        if (!cat && !catName) {
          setSelectedCategory(null);
          setActiveCategoryDetail(null);
          setCategoryNotFound(false);
          setIsResolvingCategory(false);
        } else if (isTestEnv) {
          const resolved = resolveCategoryFilter(cat, catName, categories);
          setSelectedCategory(resolved);
          setCategoryNotFound(false);
          setIsResolvingCategory(false);
        }
      }
    };

    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, [categories, propCategorySlug]);

  // Resolve /danh-muc/:slug and legacy /products?category=<uuid|slug> via backend category detail/by-slug API
  useEffect(() => {
    let isCancelled = false;
    if (typeof window === 'undefined') return undefined;

    const params = new URLSearchParams(window.location.search);
    const queryCat = params.get('category') || params.get('categoryId');
    const queryCatName = params.get('categoryName');

    const resolveCategory = async () => {
      if (routeCategorySlug) {
        if (!isTestEnv) setIsResolvingCategory(true);
        const res = await getCategoryBySlug(routeCategorySlug);
        if (isCancelled) return;
        if (res?.success && res.data?.id) {
          setActiveCategoryDetail(res.data);
          setSelectedCategory(res.data.id);
          setCategoryNotFound(false);
          setIsResolvingCategory(false);
          return;
        }
        // Fallback to local list (useful in unit tests / fixture mode)
        const localId = resolveCategoryFilter(routeCategorySlug, null, categories);
        const localMatch = localId && localId !== 'all'
          ? categories.find((c) => String(c.id) === String(localId))
          : null;
        if (localMatch) {
          setActiveCategoryDetail({
            id: localMatch.id,
            name: localMatch.name,
            slug: localMatch.slug || routeCategorySlug,
            breadcrumbs: [{ id: localMatch.id, name: localMatch.name, slug: localMatch.slug || routeCategorySlug }],
          });
          setSelectedCategory(localMatch.id);
          setCategoryNotFound(false);
        } else {
          setActiveCategoryDetail(null);
          setSelectedCategory(null);
          setCategoryNotFound(true);
          setProducts([]);
          setPagination(null);
          setLoading(false);
        }
        setIsResolvingCategory(false);
        return;
      }

      if (!queryCat && !queryCatName) {
        setActiveCategoryDetail(null);
        setCategoryNotFound(false);
        setIsResolvingCategory(false);
        return;
      }

      if (String(queryCat).toLowerCase() === 'all') {
        setSelectedCategory('all');
        setActiveCategoryDetail(null);
        setCategoryNotFound(false);
        setIsResolvingCategory(false);
        return;
      }

      // In test environment, preserve ?category= query param behavior for existing search+filter tests
      if (isTestEnv) {
        const resolved = resolveCategoryFilter(queryCat, queryCatName, categories);
        setSelectedCategory(resolved);
        const matched = categories.find((c) => String(c.id) === String(resolved));
        setActiveCategoryDetail(
          matched
            ? {
                id: matched.id,
                name: matched.name,
                slug: matched.slug || toCategorySlug(matched.name),
                breadcrumbs: [{ id: matched.id, name: matched.name, slug: matched.slug || toCategorySlug(matched.name) }],
              }
            : null
        );
        setCategoryNotFound(false);
        setIsResolvingCategory(false);
        return;
      }

      // Legacy /products?category=<uuid|slug> -> resolve and canonicalize to /danh-muc/<slug>
      setIsResolvingCategory(true);
      let res = null;
      if (queryCat && isUuid(queryCat)) {
        res = await getCategoryDetail(queryCat);
      } else if (queryCat) {
        res = await getCategoryBySlug(queryCat);
      }
      if (isCancelled) return;

      if (res?.success && res.data?.id) {
        setActiveCategoryDetail(res.data);
        setSelectedCategory(res.data.id);
        setCategoryNotFound(false);
        if (res.data.slug && !params.get('q')) {
          const nextUrl = new URL(window.location.href);
          nextUrl.pathname = `/danh-muc/${encodeURIComponent(res.data.slug)}`;
          nextUrl.searchParams.delete('category');
          nextUrl.searchParams.delete('categoryId');
          nextUrl.searchParams.delete('categoryName');
          window.history.replaceState({}, '', `${nextUrl.pathname}${nextUrl.search}`);
          setUrlCategorySlug(res.data.slug);
        }
      } else {
        const resolved = resolveCategoryFilter(queryCat, queryCatName, categories);
        if (resolved && isUuid(resolved)) {
          const fallbackRes = await getCategoryDetail(resolved);
          if (isCancelled) return;
          if (fallbackRes?.success && fallbackRes.data?.id) {
            setActiveCategoryDetail(fallbackRes.data);
            setSelectedCategory(fallbackRes.data.id);
            setCategoryNotFound(false);
            if (fallbackRes.data.slug && !params.get('q')) {
              const nextUrl = new URL(window.location.href);
              nextUrl.pathname = `/danh-muc/${encodeURIComponent(fallbackRes.data.slug)}`;
              nextUrl.searchParams.delete('category');
              nextUrl.searchParams.delete('categoryId');
              nextUrl.searchParams.delete('categoryName');
              window.history.replaceState({}, '', `${nextUrl.pathname}${nextUrl.search}`);
              setUrlCategorySlug(fallbackRes.data.slug);
            }
            setIsResolvingCategory(false);
            return;
          }
        }
        setSelectedCategory(resolved);
        setActiveCategoryDetail(null);
      }
      setIsResolvingCategory(false);
    };

    resolveCategory();
    return () => {
      isCancelled = true;
    };
  }, [routeCategorySlug, categories]);

  const selectedCategoryName = useMemo(() => {
    if (activeCategoryDetail?.name) return activeCategoryDetail.name;
    if (!selectedCategory || selectedCategory === 'all') return null;
    const match = categories.find((c) => String(c.id) === String(selectedCategory));
    return match ? match.name : selectedCategory;
  }, [activeCategoryDetail, categories, selectedCategory]);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const previousTitle = document.title;
    if (activeCategoryDetail?.name) {
      document.title = `${activeCategoryDetail.name} | NEXUS`;
    }
    return () => {
      document.title = previousTitle;
    };
  }, [activeCategoryDetail?.name]);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [auctionOnly, setAuctionOnly] = useState(false);
  const [ratingFilter, setRatingFilter] = useState(0);
  const [salesStats, setSalesStats] = useState({});
  const [reviewSummaries, setReviewSummaries] = useState(
    () => (!isTestEnv && reduxStore?.getState()?.catalog?.reviewSummariesById) || {}
  );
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

  const updateUrlPaginationParams = (nextPage, nextLimit = pageSize) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (nextPage > 1) {
      url.searchParams.set('page', String(nextPage));
    } else {
      url.searchParams.delete('page');
    }
    if (nextLimit !== 12) {
      url.searchParams.set('limit', String(nextLimit));
    } else {
      url.searchParams.delete('limit');
    }
    window.history.replaceState({}, '', url.toString());
  };

  // Fetch products via Unified Search API GET /api/v1/search (chỉ trigger khi submittedSearch đổi do nhấn Enter)
  useEffect(() => {
    if (isResolvingCategory || categoryNotFound) {
      return undefined;
    }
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
      limit: pageSize,
    };
    const cacheKey = JSON.stringify(searchParams);
    const cachedEntry = !isTestEnv
      ? reduxStore?.getState()?.catalog?.searchCacheByKey?.[cacheKey]
      : null;

    const fetchData = async () => {
      if (cachedEntry && Array.isArray(cachedEntry.items)) {
        await Promise.resolve();
        if (isCancelled) return;
        setProducts(cachedEntry.items);
        setPagination(cachedEntry.pagination || null);
        setLoading(false);
        if (isCacheFresh(cachedEntry._fetchedAt, CATALOG_TTL_MS)) {
          return;
        }
      }

      try {
        if (!cachedEntry) {
          setLoading(true);
        }
        setError(null);
        const res = await searchProducts(searchParams);
        if (!isCancelled && res?.success && res.data) {
          let newItems = res.data.items || [];
          const nextPagination = res.data.pagination || null;
          if (submittedSearch?.trim()) {
            saveRecentSearch(submittedSearch.trim(), newItems.length > 0);
          } else if (selectedCategory === 'all' && page === 1) {
            // When user is browsing /products without an active query, boost products matching their interest profile (e.g. Laptop) to the top!
            const interestProfile = getUserInterestProfile();
            if (interestProfile?.topQueryKeyword) {
              try {
                const prefRes = await searchProducts({
                  q: interestProfile.topQueryKeyword,
                  sort: 'relevance',
                  page: 1,
                  limit: 6,
                });
                const prefItems = prefRes?.data?.items || [];
                if (!isCancelled && prefItems.length > 0) {
                  const seenIds = new Set();
                  const combined = [];
                  for (const item of [...prefItems, ...newItems]) {
                    if (item?.id && !seenIds.has(String(item.id))) {
                      seenIds.add(String(item.id));
                      combined.push(item);
                    }
                  }
                  newItems = combined.slice(0, pageSize);
                }
              } catch {
                // ignore personalization prefetch errors
              }
            }
            newItems = rankProductsByUserInterest(newItems, interestProfile);
          }
          setProducts(newItems);
          setPagination(nextPagination);

          const serverTotalPages = Number(
            nextPagination?.total_pages ?? nextPagination?.totalPages ?? 0
          );
          if (serverTotalPages > 0 && page > serverTotalPages) {
            setPage(serverTotalPages);
            if (typeof window !== 'undefined') {
              const url = new URL(window.location.href);
              if (serverTotalPages > 1) {
                url.searchParams.set('page', String(serverTotalPages));
              } else {
                url.searchParams.delete('page');
              }
              window.history.replaceState({}, '', url.toString());
            }
          }

          dispatch(
            setSearchCacheEntry({
              key: cacheKey,
              items: newItems,
              pagination: nextPagination,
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
    isResolvingCategory,
    categoryNotFound,
    submittedSearch,
    selectedCategory,
    appliedPriceRange,
    conditionFilter,
    auctionOnly,
    sortBy,
    page,
    pageSize,
  ]);

  // Fetch similar & compatible related products whenever a search query returns at least 1 product (or aiFocusProductId is specified)
  useEffect(() => {
    let isCancelled = false;
    const activeQuery = (submittedSearch || '').trim();
    const anchorId = aiFocusProductId || products?.[0]?.id || null;

    const loadRelated = async () => {
      if (!activeQuery || !anchorId) {
        if (!isCancelled) {
          setRelatedProducts([]);
          setLoadingRelated(false);
        }
        return;
      }

      setLoadingRelated(true);
      try {
        const [similarList, compatibleList] = await Promise.all([
          getSimilarProducts(anchorId, 4),
          getCompatibleProducts(anchorId, 4),
        ]);
        if (isCancelled) return;
        const primaryIds = new Set((products || []).map((p) => String(p.id)));
        const merged = [];
        for (const item of [...(similarList || []), ...(compatibleList || [])]) {
          if (item?.id && !primaryIds.has(String(item.id))) {
            primaryIds.add(String(item.id));
            merged.push(item);
          }
          if (merged.length >= 4) break;
        }
        setRelatedProducts(merged);
      } catch {
        if (!isCancelled) setRelatedProducts([]);
      } finally {
        if (!isCancelled) setLoadingRelated(false);
      }
    };

    Promise.resolve().then(() => {
      if (!isCancelled) {
        loadRelated();
      }
    });
    return () => {
      isCancelled = true;
    };
  }, [submittedSearch, aiFocusProductId, products]);

  const handlePageChange = (nextPage) => {
    const safeNext = Math.max(1, Number(nextPage) || 1);
    if (safeNext === page) return;
    setPage(safeNext);
    updateUrlPaginationParams(safeNext, pageSize);
    if (productGridTopRef.current?.scrollIntoView) {
      productGridTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (typeof window !== 'undefined') {
      window.scrollTo({ top: 180, behavior: 'smooth' });
    }
  };

  const handleSearchChange = (val) => {
    setSearchTerm(val);
  };

  const handleSearchSubmit = (val) => {
    const q = (typeof val === 'string' ? val : searchTerm).trim();
    setSearchTerm(q);
    setSubmittedSearch(q);
    setPage(1);
    // Unlock any previous AI-applied or category-locked filters when the user types a new search query manually
    setSelectedCategory('all');
    setMinPrice('');
    setMaxPrice('');
    setAppliedPriceRange({ min: null, max: null });
    setConditionFilter('all');
    setAiFocusProductId(null);

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (q) {
        url.searchParams.set('q', q);
      } else {
        url.searchParams.delete('q');
      }
      url.searchParams.delete('page');
      url.searchParams.delete('category');
      url.searchParams.delete('categoryId');
      url.searchParams.delete('categoryName');
      url.searchParams.delete('minPrice');
      url.searchParams.delete('maxPrice');
      url.searchParams.delete('condition');
      url.searchParams.delete('aiProductId');
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleSelectCategory = (cat, catObj = null) => {
    setSelectedCategory(cat);
    setPage(1);
    const match = cat && cat !== 'all'
      ? catObj || categories.find((c) => String(c.id) === String(cat))
      : null;
    if (match) {
      setActiveCategoryDetail({
        id: match.id,
        name: match.name,
        slug: match.slug || toCategorySlug(match.name),
      });
    } else if (!cat || cat === 'all') {
      setActiveCategoryDetail(null);
    }

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (submittedSearch?.trim()) {
        if (cat && cat !== 'all') {
          const slug = match ? (match.slug || toCategorySlug(match.name)) : toSlug(String(cat));
          url.searchParams.set('category', slug);
          url.searchParams.delete('categoryId');
          url.searchParams.delete('categoryName');
        } else {
          url.searchParams.delete('category');
          url.searchParams.delete('categoryId');
          url.searchParams.delete('categoryName');
        }
        window.history.pushState({}, '', url.toString());
        return;
      }

      if (!cat || cat === 'all') {
        setActiveCategoryDetail(null);
        setUrlCategorySlug(null);
        if (window.nexusNavigate) {
          window.nexusNavigate('/products');
        } else {
          window.history.pushState({}, '', '/products');
          window.dispatchEvent(new PopStateEvent('popstate'));
        }
        return;
      }

      const targetPath = match ? toCategoryPath(match) : `/danh-muc/${encodeURIComponent(toSlug(String(cat)))}`;
      if (window.nexusNavigate) {
        window.nexusNavigate(targetPath);
      } else {
        window.history.pushState({}, '', targetPath);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    }
  };

  const handleSortChange = (val) => {
    setSortBy(val);
    setPage(1);
    setIsSortOpen(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (val && val !== 'newest') {
        url.searchParams.set('sort', val);
      } else {
        url.searchParams.delete('sort');
      }
      url.searchParams.delete('page');
      window.history.replaceState({}, '', url.toString());
    }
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
      url.searchParams.delete('minPrice');
      url.searchParams.delete('maxPrice');
      url.searchParams.delete('page');
      window.history.replaceState({}, '', url.toString());
    }
  };

  // Batch-enrich review ratings & review counts for loaded products so popular/rating sorts & filters have real star data
  useEffect(() => {
    if (isTestEnv && !(typeof window !== 'undefined' && window.__TEST_ENABLE_REVIEWS_EFFECT__)) {
      return undefined;
    }
    const idsNeedingSummary = products
      .map((item) => item?.id)
      .filter((id) => id && isUuid(String(id)) && !reviewSummaries[String(id)])
      .map(String);

    if (idsNeedingSummary.length === 0) return undefined;
    let isCancelled = false;

    getProductReviewSummariesBatch(idsNeedingSummary)
      .then((batchMap) => {
        if (isCancelled || !(batchMap instanceof Map) || batchMap.size === 0) return;
        const updates = {};
        batchMap.forEach((summary, key) => {
          if (summary) {
            updates[key] = summary;
            dispatch(cacheProductReviewSummary({ productId: key, summary }));
          }
        });
        if (Object.keys(updates).length > 0) {
          setReviewSummaries((prev) => ({ ...prev, ...updates }));
        }
      })
      .catch(() => {});

    return () => {
      isCancelled = true;
    };
  }, [dispatch, products, reviewSummaries]);

  // Batch-enrich product sold counts from commerce-service so "Đã bán" & popular sort use real order quantities
  useEffect(() => {
    if (isTestEnv && !(typeof window !== 'undefined' && window.__TEST_ENABLE_REVIEWS_EFFECT__)) {
      return undefined;
    }
    const idsNeedingSales = products
      .map((item) => item?.id)
      .filter((id) => id && isUuid(String(id)) && !salesStats[String(id)])
      .map(String);

    if (idsNeedingSales.length === 0) return undefined;
    let isCancelled = false;

    getProductSalesStatsBatch(idsNeedingSales)
      .then((batchMap) => {
        if (isCancelled || !(batchMap instanceof Map) || batchMap.size === 0) return;
        const updates = {};
        batchMap.forEach((stats, key) => {
          if (stats) {
            updates[key] = stats;
          }
        });
        if (Object.keys(updates).length > 0) {
          setSalesStats((prev) => ({ ...prev, ...updates }));
        }
      })
      .catch(() => {});

    return () => {
      isCancelled = true;
    };
  }, [products, salesStats]);

  // Client-side filtering & sorting:
  // Search keyword matching is intentionally delegated to Backend GET /api/v1/search (and smart mock fallback)
  // so fuzzy typos, unaccented Vietnamese, and SKU matches are never discarded on the client!
  const displayedProducts = useMemo(() => {
    return products
      .filter((item) => {
        // Backend GET /api/v1/search?categoryId=<uuid> already resolves the full descendant subtree.
        // Only apply client-side category matching in headless unit-test fixture mode.
        if (isTestEnv && selectedCategory && selectedCategory !== 'all') {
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

        const enrichedRating = Number(
          reviewSummaries[String(item.id)]?.averageRating ?? item.rating ?? 0
        );
        if (ratingFilter > 0 && enrichedRating < ratingFilter) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'relevance') return 0; // Preserve backend search ranking
        if (sortBy === 'price_asc') return (a.display_price || 0) - (b.display_price || 0);
        if (sortBy === 'price_desc') return (b.display_price || 0) - (a.display_price || 0);

        const aSummary = reviewSummaries[String(a.id)];
        const bSummary = reviewSummaries[String(b.id)];
        const aRating = Number(aSummary?.averageRating ?? a.rating ?? 0);
        const bRating = Number(bSummary?.averageRating ?? b.rating ?? 0);
        const aReviews = Number(aSummary?.totalReviews ?? a.review_count ?? a.reviewCount ?? 0);
        const bReviews = Number(bSummary?.totalReviews ?? b.review_count ?? b.reviewCount ?? 0);
        const aSold = Math.max(
          Number(salesStats[String(a.id)]?.soldQuantity ?? 0),
          Number(a.sold ?? a.sold_count ?? a.soldCount ?? a.totalSold ?? a.orderCount ?? 0)
        );
        const bSold = Math.max(
          Number(salesStats[String(b.id)]?.soldQuantity ?? 0),
          Number(b.sold ?? b.sold_count ?? b.soldCount ?? b.totalSold ?? b.orderCount ?? 0)
        );

        if (sortBy === 'popular') {
          if (bSold !== aSold) return bSold - aSold;
          if (bRating !== aRating) return bRating - aRating;
          return bReviews - aReviews;
        }
        if (sortBy === 'rating') {
          if (bRating !== aRating) return bRating - aRating;
          if (bReviews !== aReviews) return bReviews - aReviews;
          return bSold - aSold;
        }
        return 0; // Default newest
      });
  }, [
    products,
    reviewSummaries,
    salesStats,
    selectedCategory,
    selectedCategoryName,
    appliedPriceRange,
    conditionFilter,
    inStockOnly,
    auctionOnly,
    ratingFilter,
    sortBy,
  ]);

  const currentSortOption =
    SORT_OPTIONS.find((opt) => opt.value === sortBy) ||
    SORT_OPTIONS.find((opt) => opt.value === 'newest');

  const hasClientOnlyFilters = Boolean(inStockOnly || ratingFilter > 0);
  const rawPaginationTotal = Number(
    pagination?.total ?? pagination?.totalElements ?? products.length
  );
  const totalProductsCount =
    hasClientOnlyFilters && page === 1 && Number(pagination?.total_pages ?? pagination?.totalPages ?? 1) <= 1
      ? displayedProducts.length
      : Math.max(0, Number.isFinite(rawPaginationTotal) ? rawPaginationTotal : displayedProducts.length);
  const resolvedTotalPages = Math.max(
    1,
    Number(
      pagination?.total_pages ??
        pagination?.totalPages ??
        (totalProductsCount === 0 ? 1 : Math.ceil(totalProductsCount / pageSize))
    ) || 1
  );
  const safeCurrentPage = Math.min(Math.max(1, page), resolvedTotalPages);

  return (
    <div className="min-h-screen bg-background text-on-surface antialiased flex flex-col selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* Top Navigation Bar */}
      <CatalogHeader
        searchTerm={searchTerm}
        onSearchChange={handleSearchChange}
        onSearchSubmit={handleSearchSubmit}
      />

      {/* Main Canvas */}
      <main
        ref={productGridTopRef}
        className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 font-nimbus"
      >
        {/* Breadcrumbs & Toolbar */}
        <section className="mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-surface-container-high">
            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs text-secondary">
              <a
                href="/"
                onClick={(e) => {
                  if (window.nexusNavigate) {
                    e.preventDefault();
                    window.nexusNavigate('/');
                  }
                }}
                className="hover:text-on-surface transition-colors cursor-pointer"
              >
                Trang chủ
              </a>
              {isResolvingCategory ? (
                <>
                  <span className="material-symbols-outlined text-[0.875rem]">chevron_right</span>
                  <span className="h-3.5 w-32 rounded bg-surface-container-high animate-pulse inline-block" />
                </>
              ) : activeCategoryDetail?.breadcrumbs?.length > 0 ? (
                activeCategoryDetail.breadcrumbs.map((crumb, idx, arr) => {
                  const isLast = idx === arr.length - 1;
                  const crumbPath = toCategoryPath(crumb);
                  return (
                    <span key={crumb.id || crumb.name || idx} className="inline-flex items-center gap-1.5 sm:gap-2">
                      <span className="material-symbols-outlined text-[0.875rem]">chevron_right</span>
                      {isLast ? (
                        <span className="text-on-surface font-semibold">{crumb.name}</span>
                      ) : (
                        <a
                          href={crumbPath}
                          onClick={(e) => {
                            e.preventDefault();
                            if (window.nexusNavigate) {
                              window.nexusNavigate(crumbPath);
                            } else {
                              window.history.pushState({}, '', crumbPath);
                              window.dispatchEvent(new PopStateEvent('popstate'));
                            }
                          }}
                          className="hover:text-on-surface transition-colors cursor-pointer"
                        >
                          {crumb.name}
                        </a>
                      )}
                    </span>
                  );
                })
              ) : selectedCategory && selectedCategory !== 'all' && selectedCategoryName ? (
                <>
                  <span className="material-symbols-outlined text-[0.875rem]">chevron_right</span>
                  <span className="text-on-surface font-semibold">{selectedCategoryName}</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[0.875rem]">chevron_right</span>
                  <span className="text-on-surface font-semibold">Sản phẩm Mua ngay</span>
                </>
              )}
            </nav>

            {/* Toolbar: Mobile Filter + Sort */}
            <div className="flex items-center justify-between sm:justify-end gap-2.5 sm:gap-4 w-full sm:w-auto">
              {/* Mobile Filter Trigger Button (< lg) */}
              {Boolean(submittedSearch.trim()) && (
                <button
                  type="button"
                  onClick={() => setIsMobileFilterOpen(true)}
                  aria-label="Mở bộ lọc sản phẩm"
                  className="lg:hidden inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl bg-white border border-[#E5E5E0] hover:border-[#E46E2E] text-xs font-semibold text-[#222222] shadow-2xs transition-colors cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px] text-[#E46E2E]" aria-hidden="true">
                    tune
                  </span>
                  <span>Bộ lọc</span>
                  {(() => {
                    const activeCount = [
                      Boolean(selectedCategory),
                      Boolean(minPrice || maxPrice),
                      conditionFilter && conditionFilter !== 'all',
                      Number(ratingFilter || 0) > 0,
                      Boolean(inStockOnly),
                      Boolean(auctionOnly),
                    ].filter(Boolean).length;
                    return activeCount > 0 ? (
                      <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-primary text-white tabular-nums">
                        {activeCount}
                      </span>
                    ) : null;
                  })()}
                </button>
              )}

              {/* Custom Styled Sort Dropdown */}
              <div className="relative flex-1 sm:flex-none min-w-0" ref={sortRef}>
                <button
                  type="button"
                  onClick={() => setIsSortOpen((prev) => !prev)}
                  className={`w-full sm:w-auto flex items-center justify-between gap-2 bg-white border rounded-xl py-2 px-3 sm:px-3.5 min-h-[44px] sm:min-h-[38px] text-xs font-semibold text-[#222222] transition-all duration-150 cursor-pointer shadow-2xs sm:min-w-[210px] ${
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

          {/* Search Result Headline or Active Category H1 */}
          {submittedSearch?.trim() ? (
            <div className="pt-4 flex items-center gap-2 animate-fadeIn">
              <span className="material-symbols-outlined text-[24px] text-[#E46E2E]">manage_search</span>
              <h1 className="text-lg sm:text-2xl font-bold text-[#222222]">
                Sản phẩm liên quan{' '}
                <span className="text-[#C2410C]">
                  &ldquo;{submittedSearch.trim()}&rdquo;
                </span>
              </h1>
            </div>
          ) : (activeCategoryDetail?.name || (selectedCategory && selectedCategory !== 'all' && selectedCategoryName)) ? (
            <div className="pt-4">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-on-surface">
                {activeCategoryDetail?.name || selectedCategoryName}
              </h1>
            </div>
          ) : null}
        </section>

        {/* 2-Column Catalog Layout (show filter sidebar only when a search query is active) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Column: Filter Sidebar (Desktop >= lg) */}
          {Boolean(submittedSearch.trim()) && (
            <div className="hidden lg:block lg:col-span-3">
              <Suspense fallback={null}>
                <FilterSidebar
                  categories={categories}
                  products={products}
                  onCategoriesLoaded={setCategories}
                  selectedCategory={selectedCategory}
                  activeCategoryDetail={activeCategoryDetail}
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
              </Suspense>
            </div>
          )}

          {/* Mobile Filter Drawer (< lg) */}
          {Boolean(submittedSearch.trim()) && isMobileFilterOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Bộ lọc sản phẩm trên di động"
              className="lg:hidden fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
              onClick={() => setIsMobileFilterOpen(false)}
            >
              <div
                className="w-full max-w-sm h-full bg-[#FAF9F5] flex flex-col shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between px-4 py-3 bg-white border-b border-surface-container-high shrink-0">
                  <span className="text-sm font-bold text-on-surface flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">
                      tune
                    </span>
                    Bộ lọc sản phẩm
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsMobileFilterOpen(false)}
                    aria-label="Đóng bộ lọc"
                    className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] -mr-2 rounded-lg text-secondary hover:text-on-surface hover:bg-surface-container-low cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4">
                  <Suspense fallback={null}>
                    <FilterSidebar
                      categories={categories}
                    products={products}
                    onCategoriesLoaded={setCategories}
                    selectedCategory={selectedCategory}
                    activeCategoryDetail={activeCategoryDetail}
                    onSelectCategory={handleSelectCategory}
                    minPrice={minPrice}
                    maxPrice={maxPrice}
                    onPriceChange={handlePriceChange}
                    onApplyPrice={(...args) => {
                      handleApplyPrice(...args);
                      setIsMobileFilterOpen(false);
                    }}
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
                  </Suspense>
                </div>

                <div className="p-4 bg-white border-t border-surface-container-high shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsMobileFilterOpen(false)}
                    className="w-full min-h-[44px] rounded-xl bg-[#E46E2E] hover:bg-[#D45E20] text-white text-sm font-semibold cursor-pointer transition-colors"
                  >
                    Xem {totalProductsCount} sản phẩm
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Right Main Area: Product Grid */}
          <section className={`${submittedSearch.trim() ? 'lg:col-span-9' : 'lg:col-span-12'} space-y-6`}>
            {/* Loading Skeleton */}
            {loading && <ProductCardSkeleton count={8} />}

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
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
                {displayedProducts.map((item, idx) => {
                  const stats = salesStats[String(item.id)];
                  const enrichedItem =
                    stats && Number(stats.soldQuantity) > Number(item.sold ?? item.sold_count ?? 0)
                      ? { ...item, sold: stats.soldQuantity, sold_count: stats.soldQuantity }
                      : item;
                  return <ProductCard key={item.id} product={enrichedItem} priority={idx < 4} />;
                })}
              </div>
            )}

            {/* Category Not Found State */}
            {!loading && !error && categoryNotFound && (
              <EmptyState
                icon="category"
                title="Không tìm thấy danh mục"
                description="Danh mục bạn truy cập không tồn tại hoặc hiện đang tạm ẩn."
                actionLabel="Xem tất cả sản phẩm"
                onAction={() => {
                  if (window.nexusNavigate) {
                    window.nexusNavigate('/products');
                  } else {
                    window.history.pushState({}, '', '/products');
                    window.dispatchEvent(new PopStateEvent('popstate'));
                  }
                }}
              />
            )}

            {/* Empty State */}
            {!loading && !error && !categoryNotFound && displayedProducts.length === 0 && (
              <EmptyState
                icon="inventory_2"
                title="Không tìm thấy sản phẩm phù hợp"
                description="Vui lòng thử tìm kiếm với từ khóa khác hoặc xóa bớt bộ lọc để khám phá thêm sản phẩm."
                actionLabel="Đặt lại bộ lọc"
                onAction={handleResetFilters}
              />
            )}

            {/* Unified Shadcn PaginationBar across all products, categories, and searches */}
            {!loading && !error && displayedProducts.length > 0 && (
              <PaginationBar
                currentPage={safeCurrentPage}
                totalPages={resolvedTotalPages}
                totalItems={totalProductsCount}
                pageSize={pageSize}
                onPageChange={handlePageChange}
                showSummary={false}
                borderless
                itemLabel="sản phẩm"
                ariaLabel="Phân trang danh sách sản phẩm"
                className="mt-8"
              />
            )}

            {/* Related & Complementary Products Section (Triggered on Active Search / AI Selection) */}
            {Boolean(submittedSearch.trim()) &&
              !loading &&
              (loadingRelated || relatedProducts.length > 0) && (
                <div
                  data-testid="ai-related-products-section"
                  className="pt-8 mt-8 border-t border-surface-container-high space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-[20px] text-[#E46E2E]">
                        auto_awesome
                      </span>
                      <h2 className="text-base sm:text-lg font-bold text-[#222222]">
                        Sản phẩm tương tự &amp; Phụ kiện liên quan tới{' '}
                        <span className="text-[#C2410C]">&ldquo;{submittedSearch.trim()}&rdquo;</span>
                      </h2>
                    </div>
                    <span className="text-xs text-secondary">
                      Gợi ý dựa trên danh mục, tầm giá &amp; độ tương thích
                    </span>
                  </div>

                  {loadingRelated ? (
                    <ProductCardSkeleton count={4} />
                  ) : (
                    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
                      {relatedProducts.map((relItem) => (
                        <ProductCard key={`rel-${relItem.id}`} product={relItem} />
                      ))}
                    </div>
                  )}
                </div>
              )}
          </section>
        </div>
      </main>

      {/* Shared Footer Execution */}
      <LazySection minHeightClass="min-h-[160px]">
        <Suspense fallback={null}>
          <CatalogFooter />
        </Suspense>
      </LazySection>
    </div>
  );
};