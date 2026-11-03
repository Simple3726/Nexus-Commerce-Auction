import { useEffect, useState, useMemo, useRef } from 'react';
import { searchProducts } from '../../api/catalog';
import { ProductCard } from '../../components/catalog/ProductCard';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { FilterSidebar } from '../../components/catalog/FilterSidebar';

export const SORT_OPTIONS = [
  { value: 'relevance', label: 'Sort by: Best Match (Relevance)', icon: 'auto_awesome' },
  { value: 'newest', label: 'Sort by: Newest Arrivals', icon: 'schedule' },
  { value: 'price_asc', label: 'Price: Low to High', icon: 'arrow_upward' },
  { value: 'price_desc', label: 'Price: High to Low', icon: 'arrow_downward' },
  { value: 'rating', label: 'Highest Collector Rating', icon: 'star' },
];

export const ProductListPage = () => {
  const [products, setProducts] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);

  // Initialize search keyword from URL search param if present (e.g. ?q=seiko)
  const initialSearch =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('q') || ''
      : '';

  // Filters state
  const [searchTerm, setSearchTerm] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [appliedPriceRange, setAppliedPriceRange] = useState({ min: null, max: null });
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
  // 1) List sản phẩm được search cụ thể (searchTerm / debouncedSearch)
  // 2) Hoặc 1 category cụ thể (selectedCategory !== 'all')
  const isSpecificCategory = Boolean(selectedCategory && selectedCategory !== 'all');
  const isSpecificSearch = Boolean(searchTerm?.trim() || debouncedSearch?.trim());
  const isSpecificSearchOrCategory = isSpecificSearch || isSpecificCategory;

  // Debounce search query to avoid excess requests
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // Fetch products via Unified Search API GET /api/v1/search
  useEffect(() => {
    let isCancelled = false;

    const fetchData = async () => {
      try {
        if (page > 1 && !isSpecificSearchOrCategory) {
          setLoadingMore(true);
        } else {
          setLoading(true);
        }
        setError(null);
        const res = await searchProducts({
          q: debouncedSearch,
          categoryId: selectedCategory === 'all' ? null : selectedCategory,
          minPrice: appliedPriceRange.min,
          maxPrice: appliedPriceRange.max,
          condition: conditionFilter === 'all' ? null : conditionFilter,
          isAuction: auctionOnly ? true : null,
          sort: sortBy,
          page,
          limit: 12,
        });
        if (!isCancelled && res?.success && res.data) {
          const newItems = res.data.items || [];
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
        }
      } catch (err) {
        if (!isCancelled) {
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
  }, [debouncedSearch, selectedCategory, appliedPriceRange, conditionFilter, auctionOnly, sortBy, page, isSpecificSearchOrCategory]);

  const handleLoadMore = () => {
    if (loadingMore || loading) return;
    setPage((prev) => prev + 1);
  };

  const handleSearchChange = (val) => {
    setSearchTerm(val);
    setPage(1);
  };

  const handleSelectCategory = (cat) => {
    setSelectedCategory(cat);
    setPage(1);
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

  const handleApplyPrice = () => {
    setAppliedPriceRange({
      min: minPrice ? Number(minPrice) : null,
      max: maxPrice ? Number(maxPrice) : null,
    });
    setPage(1);
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setDebouncedSearch('');
    setSelectedCategory(null);
    setMinPrice('');
    setMaxPrice('');
    setAppliedPriceRange({ min: null, max: null });
    setConditionFilter('all');
    setInStockOnly(false);
    setAuctionOnly(false);
    setRatingFilter(0);
    setPage(1);
  };

  // Client-side filtering & sorting:
  // Search keyword matching is intentionally delegated to Backend GET /api/v1/search (and smart mock fallback)
  // so fuzzy typos, unaccented Vietnamese, and SKU matches are never discarded on the client!
  const displayedProducts = useMemo(() => {
    return products
      .filter((item) => {
        if (selectedCategory && selectedCategory !== 'all' && item.category?.id !== selectedCategory) {
          return false;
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
    appliedPriceRange,
    conditionFilter,
    inStockOnly,
    auctionOnly,
    ratingFilter,
    sortBy,
  ]);

  const hasActiveFilters =
    Boolean(searchTerm) ||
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
      <CatalogHeader searchTerm={searchTerm} onSearchChange={handleSearchChange} />

      {/* Main Canvas */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Breadcrumbs & Section Title */}
        <section className="mb-8">
          <nav className="flex items-center gap-2 text-xs text-secondary mb-3">
            <a href="/" className="hover:text-on-surface transition-colors">
              Home
            </a>
            <span className="material-symbols-outlined text-[0.875rem]">chevron_right</span>
            <span className="text-on-surface font-semibold">Buy Now Products</span>
          </nav>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-surface-container-high">
            <div>
              <h1 className="text-3xl sm:text-4xl lg:text-[2.5rem] font-bold text-on-surface tracking-tight">
                All Products
              </h1>
              <p className="text-sm sm:text-base text-secondary mt-1">
                Browse verified authentic products with secure buyer protection.
              </p>
            </div>

            {/* Toolbar: Counter, View Switcher & Sort */}
            <div className="flex items-center gap-4 flex-wrap">
              <span className="text-xs text-secondary tabular-nums">
                Showing{' '}
                <span className="font-semibold text-on-surface">
                  {displayedProducts.length > 0 ? `1–${displayedProducts.length}` : '0'}
                </span>{' '}
                of {pagination?.total || products.length} products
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
                  title="Grid View"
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
                  title="List View"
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
                  aria-label="Sort products"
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
        </section>

        {/* 2-Column Catalog Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Filter Sidebar */}
          <div className="lg:col-span-3">
            <FilterSidebar
              selectedCategory={selectedCategory}
              onSelectCategory={handleSelectCategory}
              minPrice={minPrice}
              maxPrice={maxPrice}
              onPriceChange={handlePriceChange}
              onApplyPrice={handleApplyPrice}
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
                  <span className="text-xs text-secondary font-medium mr-1">Active:</span>

                  {selectedCategory && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-primary-fixed text-on-primary-fixed-variant border border-outline-variant">
                      Category: {selectedCategory}
                      <button
                        type="button"
                        onClick={() => handleSelectCategory(null)}
                        className="hover:text-primary cursor-pointer flex items-center"
                      >
                        <span className="material-symbols-outlined text-[1rem]">close</span>
                      </button>
                    </span>
                  )}

                  {searchTerm && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-primary-fixed text-on-primary-fixed-variant border border-outline-variant">
                      Search: "{searchTerm}"
                      <button
                        type="button"
                        onClick={() => handleSearchChange('')}
                        className="hover:text-primary cursor-pointer flex items-center"
                      >
                        <span className="material-symbols-outlined text-[1rem]">close</span>
                      </button>
                    </span>
                  )}

                  {conditionFilter && conditionFilter !== 'all' && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-primary-fixed text-on-primary-fixed-variant border border-outline-variant">
                      Condition:{' '}
                      {conditionFilter === 'NEW'
                        ? 'Brand New'
                        : conditionFilter === 'LIKE_NEW'
                        ? 'Like New'
                        : 'Used'}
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
                      Price: {appliedPriceRange.min?.toLocaleString('en-US') || 0} -{' '}
                      {appliedPriceRange.max?.toLocaleString('en-US') || '∞'} đ
                      <button
                        type="button"
                        onClick={() => {
                          setMinPrice('');
                          setMaxPrice('');
                          setAppliedPriceRange({ min: null, max: null });
                        }}
                        className="hover:text-primary cursor-pointer flex items-center"
                      >
                        <span className="material-symbols-outlined text-[1rem]">close</span>
                      </button>
                    </span>
                  )}

                  {auctionOnly && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-primary-fixed text-on-primary-fixed-variant border border-outline-variant">
                      Live Auction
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
                      Rating: {ratingFilter}+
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
                  Reset All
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
                  Try Again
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
                  No matching products found
                </h3>
                <p className="text-xs text-secondary max-w-sm mx-auto">
                  Please try searching with different keywords or clear active filters to discover more lots.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-2 px-4 py-2 bg-primary text-white text-xs font-semibold rounded-lg hover:bg-primary-container transition-colors cursor-pointer"
                >
                  Reset Filters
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
                        Previous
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
                        Next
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

        {/* Consignment CTA Banner */}
        <section className="mt-16 bg-inverse-surface text-inverse-on-surface rounded-2xl p-8 md:p-12 relative overflow-hidden border border-outline/20">
          <div className="relative z-10 max-w-2xl space-y-4">
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-white/10 text-primary-fixed border border-primary-fixed/20 inline-block">
              Direct Atelier Consignment
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight leading-snug">
              Looking to consign rare artifacts or liquidate pieces from your private collection?
            </h2>
            <p className="text-sm text-surface-dim leading-relaxed">
              NEXUS delivers global collector reach, fully insured bonded warehousing, and guaranteed escrow clearance within 48 hours of sale settlement.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                className="bg-primary-container hover:bg-primary text-white py-3 px-6 rounded-lg text-sm font-semibold transition-colors duration-150 shadow-md cursor-pointer"
              >
                Apply as Consignor
              </button>
              <button
                type="button"
                className="bg-transparent hover:bg-white/10 text-white border border-white/20 py-3 px-6 rounded-lg text-sm font-semibold transition-colors duration-150 cursor-pointer"
              >
                Schedule Private Appraisal
              </button>
            </div>
          </div>

          {/* Subtle Decorative Background Mark */}
          <div className="absolute right-0 top-0 bottom-0 w-1/3 opacity-10 pointer-events-none flex items-center justify-center select-none">
            <span className="text-[14rem] font-bold tracking-tighter text-white">N</span>
          </div>
        </section>
      </main>

      {/* Shared Footer Execution */}
      <CatalogFooter />
    </div>
  );
};