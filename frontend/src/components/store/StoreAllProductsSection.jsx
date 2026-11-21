import { useState, useMemo, useRef, useEffect } from 'react';
import { ProductCard } from '../catalog/ProductCard';
import { Card } from '../ui/card';
import { Button } from '../ui/button';
import { productMatchesCategory } from '../../utils/storeCategoryHierarchy';

/**
 * StoreAllProductsSection Component (Image 4 reference)
 * Layout with:
 * - Left column: Store Category hierarchy sidebar (shadcn Card)
 * - Right column:
 *   - Sorting toolbar: "Sắp xếp theo: Phổ Biến | Mới Nhất | Bán Chạy | Giá" (shadcn Button)
 *   - Standard ProductCard grid
 *   - Pagination controls
 */
export const StoreAllProductsSection = ({
  allProducts = [],
  categories = [],
  selectedCategoryId = null,
  onSelectCategory,
}) => {
  const [internalCategory, setInternalCategory] = useState(null);
  const activeCategory =
    selectedCategoryId != null ? selectedCategoryId : (internalCategory || 'all');
  const [prevActiveCategory, setPrevActiveCategory] = useState(activeCategory);

  const [sortBy, setSortBy] = useState('popular'); // 'popular' | 'newest' | 'bestseller' | 'price_asc' | 'price_desc'
  const [isPriceDropdownOpen, setIsPriceDropdownOpen] = useState(false);
  const priceDropdownRef = useRef(null);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 16; // 4 rows of 4 columns
  const productsTopRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (priceDropdownRef.current && !priceDropdownRef.current.contains(event.target)) {
        setIsPriceDropdownOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsPriceDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handlePageChange = (nextPage) => {
    setCurrentPage((prev) =>
      typeof nextPage === 'function' ? nextPage(prev) : nextPage
    );
    productsTopRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  // Reset pagination directly during render when category selection changes
  if (activeCategory !== prevActiveCategory) {
    setPrevActiveCategory(activeCategory);
    setCurrentPage(1);
  }

  const handleCategoryChange = (catId) => {
    setInternalCategory(catId);
    setCurrentPage(1);
    if (onSelectCategory) {
      onSelectCategory(catId === 'all' ? null : catId);
    }
  };

  // Find the selected category definition if one is active (checks both root and nested child categories)
  const selectedCategoryObj = useMemo(() => {
    if (!activeCategory || activeCategory === 'all') return null;
    const norm = String(activeCategory).trim().toLowerCase();
    for (const c of categories) {
      if (
        String(c.id).trim().toLowerCase() === norm ||
        String(c.name).trim().toLowerCase() === norm
      ) {
        return c;
      }
      if (Array.isArray(c.children)) {
        for (const sub of c.children) {
          if (
            String(sub.id).trim().toLowerCase() === norm ||
            String(sub.name).trim().toLowerCase() === norm
          ) {
            return sub;
          }
        }
      }
    }
    return null;
  }, [categories, activeCategory]);

  // Filter products by selected category
  const filteredProducts = useMemo(() => {
    if (!activeCategory || activeCategory === 'all') {
      return allProducts;
    }

    const targetCategory = selectedCategoryObj || { id: activeCategory, name: activeCategory };
    return allProducts.filter((p) => {
      // 1. Direct match with target category
      if (productMatchesCategory(p, targetCategory)) return true;

      // 2. If target category is a parent with children, check children as well
      if (Array.isArray(targetCategory.children)) {
        return targetCategory.children.some((child) => productMatchesCategory(p, child));
      }

      return false;
    });
  }, [allProducts, activeCategory, selectedCategoryObj]);

  // Sort products
  const sortedProducts = useMemo(() => {
    const list = [...filteredProducts];
    if (sortBy === 'newest') {
      list.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    } else if (sortBy === 'bestseller') {
      list.sort((a, b) => (b.raw_sold || b.sold || 0) - (a.raw_sold || a.sold || 0));
    } else if (sortBy === 'price_asc') {
      list.sort((a, b) => (a.display_price || 0) - (b.display_price || 0));
    } else if (sortBy === 'price_desc') {
      list.sort((a, b) => (b.display_price || 0) - (a.display_price || 0));
    } else {
      // popular
      list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    }
    return list;
  }, [filteredProducts, sortBy]);

  // Pagination calculation
  const totalItems = sortedProducts.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedProducts.slice(start, start + pageSize);
  }, [sortedProducts, currentPage, pageSize]);

  return (
    <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Sidebar: Danh Mục (3 columns on lg, hidden on mobile) */}
      <Card as="aside" aria-label="Danh mục cửa hàng" className="hidden lg:block lg:col-span-3 p-4 rounded-xl border border-surface-container-high bg-surface-container-lowest shadow-2xs">
        <h2 className="text-sm font-bold text-on-surface uppercase flex items-center gap-2 pb-3 border-b border-surface-container-high">
          <span className="material-symbols-outlined text-[18px]">format_list_bulleted</span>
          <span>Danh Mục</span>
        </h2>

        <div className="mt-3 space-y-1 text-xs">
          {/* Main "Sản Phẩm" */}
          <button
            type="button"
            onClick={() => handleCategoryChange('all')}
            className={`w-full flex items-center justify-between py-2 px-2.5 rounded-lg font-semibold cursor-pointer transition-colors ${
              activeCategory === 'all'
                ? 'text-primary bg-primary/10'
                : 'text-secondary hover:text-primary hover:bg-surface-container-low'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <span className="text-[10px]">▶</span>
              <span>Sản Phẩm</span>
            </div>
          </button>

          {/* Child Categories */}
          {categories
            .filter((c) => c.id !== 'all')
            .map((cat) => {
              const normActive = String(activeCategory || '').trim().toLowerCase();
              const isSelected =
                normActive !== 'all' &&
                (String(cat.id).trim().toLowerCase() === normActive ||
                  String(cat.name).trim().toLowerCase() === normActive);
              const hasSub = Array.isArray(cat.children) && cat.children.length > 0;

              return (
                <div key={cat.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => handleCategoryChange(cat.id)}
                    className={`w-full flex items-center justify-between py-2 px-2.5 rounded-lg cursor-pointer transition-colors ${
                      isSelected
                        ? 'text-primary font-bold bg-primary/10'
                        : 'text-secondary hover:text-primary hover:bg-surface-container-low'
                    }`}
                  >
                    <span>{cat.name}</span>
                  </button>

                  {/* Subcategories */}
                  {hasSub && (
                    <div className="pl-4 space-y-0.5 border-l-2 border-surface-container-high ml-2">
                      {cat.children.map((sub) => {
                        const isSubActive =
                          normActive !== 'all' &&
                          (String(sub.id).trim().toLowerCase() === normActive ||
                            String(sub.name).trim().toLowerCase() === normActive);
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => handleCategoryChange(sub.id)}
                            className={`w-full text-left py-1.5 px-2 rounded-lg text-[11px] cursor-pointer transition-colors ${
                              isSubActive
                                ? 'text-primary font-bold bg-primary/10'
                                : 'text-secondary hover:text-primary hover:bg-surface-container-low'
                            }`}
                          >
                            <span>{sub.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </Card>

      {/* Right Column: Toolbar + Product Grid + Pagination (9 columns on lg) */}
      <main ref={productsTopRef} className="lg:col-span-9 space-y-4 scroll-mt-24">
        {/* Toolbar: Sắp xếp theo */}
        <div className="bg-surface-container-low p-2.5 sm:p-3 rounded-xl border border-surface-container-high flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 text-xs">
          <div className="flex items-center gap-1.5 sm:gap-2 w-full lg:w-auto">
            <span className="hidden sm:inline text-secondary font-medium mr-1 shrink-0">Sắp xếp theo</span>

            {/* Phổ Biến */}
            <Button
              type="button"
              variant={sortBy === 'popular' ? 'default' : 'outline'}
              size="sm"
              onClick={() => {
                setSortBy('popular');
                setCurrentPage(1);
                setIsPriceDropdownOpen(false);
              }}
              className={`h-8 px-2.5 sm:px-4 rounded-lg text-[11px] sm:text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                sortBy === 'popular'
                  ? 'bg-primary hover:bg-primary-container text-white shadow-2xs'
                  : 'bg-surface-container-lowest border-surface-container-high text-on-surface hover:bg-surface-container'
              }`}
            >
              Phổ Biến
            </Button>

            {/* Mới Nhất */}
            <Button
              type="button"
              variant={sortBy === 'newest' ? 'default' : 'outline'}
              size="sm"
              onClick={() => {
                setSortBy('newest');
                setCurrentPage(1);
                setIsPriceDropdownOpen(false);
              }}
              className={`h-8 px-2.5 sm:px-4 rounded-lg text-[11px] sm:text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                sortBy === 'newest'
                  ? 'bg-primary hover:bg-primary-container text-white shadow-2xs'
                  : 'bg-surface-container-lowest border-surface-container-high text-on-surface hover:bg-surface-container'
              }`}
            >
              Mới Nhất
            </Button>

            {/* Bán Chạy */}
            <Button
              type="button"
              variant={sortBy === 'bestseller' ? 'default' : 'outline'}
              size="sm"
              onClick={() => {
                setSortBy('bestseller');
                setCurrentPage(1);
                setIsPriceDropdownOpen(false);
              }}
              className={`h-8 px-2.5 sm:px-4 rounded-lg text-[11px] sm:text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                sortBy === 'bestseller'
                  ? 'bg-primary hover:bg-primary-container text-white shadow-2xs'
                  : 'bg-surface-container-lowest border-surface-container-high text-on-surface hover:bg-surface-container'
              }`}
            >
              Bán Chạy
            </Button>

            {/* Custom Styled Giá Dropdown */}
            <div className="relative shrink-0" ref={priceDropdownRef}>
              <button
                type="button"
                aria-label="Sắp xếp theo giá"
                aria-haspopup="listbox"
                aria-expanded={isPriceDropdownOpen}
                onClick={() => setIsPriceDropdownOpen((prev) => !prev)}
                className={`w-auto sm:min-w-[155px] h-8 py-1 px-2.5 sm:px-3 rounded-lg font-medium bg-white border cursor-pointer text-[11px] sm:text-xs flex items-center justify-between gap-1 sm:gap-1.5 transition-all duration-150 shadow-2xs ${
                  isPriceDropdownOpen
                    ? 'border-[#E46E2E] ring-2 ring-[#E46E2E]/20 text-[#222222]'
                    : sortBy.startsWith('price')
                      ? 'border-[#E46E2E] text-[#E46E2E] font-semibold'
                      : 'border-[#E5E5E0] text-[#222222] hover:border-[#222222]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="material-symbols-outlined text-[17px] sm:hidden shrink-0"
                >
                  {sortBy === 'price_asc'
                    ? 'arrow_upward'
                    : sortBy === 'price_desc'
                      ? 'arrow_downward'
                      : 'swap_vert'}
                </span>
                <span className="hidden sm:inline truncate">
                  {sortBy === 'price_asc'
                    ? 'Giá: Thấp đến Cao'
                    : sortBy === 'price_desc'
                      ? 'Giá: Cao đến Thấp'
                      : 'Giá'}
                </span>
                <span
                  className={`material-symbols-outlined text-[16px] shrink-0 transition-transform duration-200 ${
                    isPriceDropdownOpen
                      ? 'rotate-180 text-[#E46E2E]'
                      : sortBy.startsWith('price')
                        ? 'text-[#E46E2E]'
                        : 'text-[#71717A]'
                  }`}
                >
                  expand_more
                </span>
              </button>

              {isPriceDropdownOpen && (
                <div
                  role="listbox"
                  aria-label="Tùy chọn sắp xếp theo giá"
                  className="absolute right-0 top-full mt-1.5 w-48 bg-white border border-[#E5E5E0] rounded-2xl shadow-xl p-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150"
                >
                  {[
                    { value: 'price_asc', label: 'Giá: Thấp đến Cao' },
                    { value: 'price_desc', label: 'Giá: Cao đến Thấp' },
                  ].map((opt) => {
                    const isSelected = sortBy === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          setSortBy(opt.value);
                          setCurrentPage(1);
                          setIsPriceDropdownOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-xl transition-all cursor-pointer text-left ${
                          isSelected
                            ? 'bg-[#FFF8F5] text-[#E46E2E] font-bold'
                            : 'text-[#222222] hover:bg-neutral-50 hover:text-[#E46E2E] font-medium'
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        {isSelected && (
                          <span className="material-symbols-outlined text-[16px] text-[#E46E2E] shrink-0 ml-2">
                            check
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Mini Pagination Controls at top right */}
          <div className="flex items-center gap-3">
            <span className="text-secondary">
              <span className="text-primary font-bold">{currentPage}</span>/{totalPages}
            </span>
            <div className="flex items-center border border-surface-container-high rounded-lg overflow-hidden bg-surface-container-lowest">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1 px-2 hover:bg-surface-container disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                title="Trang trước"
              >
                <span className="material-symbols-outlined text-[14px]">chevron_left</span>
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="p-1 px-2 hover:bg-surface-container disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer border-l border-surface-container-high"
                title="Trang sau"
              >
                <span className="material-symbols-outlined text-[14px]">chevron_right</span>
              </button>
            </div>
          </div>
        </div>

        {/* 4-column Product Grid using standard ProductCard */}
        {paginatedProducts.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {paginatedProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <Card className="p-12 text-center bg-surface-container-lowest rounded-xl border border-surface-container-high">
            <span className="material-symbols-outlined text-4xl text-tertiary">
              inventory_2
            </span>
            <p className="mt-2 text-sm text-secondary">
              Không có sản phẩm nào trong danh mục này.
            </p>
          </Card>
        )}

        {/* Bottom Pagination Controls */}
        {totalPages > 1 && (
          <div className="pt-6 pb-2 flex items-center justify-center gap-1.5 text-xs">
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={currentPage <= 1}
              onClick={() => handlePageChange((p) => Math.max(1, p - 1))}
              className="w-8 h-8 rounded-lg border-surface-container-high bg-surface-container-lowest text-secondary hover:bg-surface-container disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">chevron_left</span>
            </Button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNumber) => (
              <Button
                key={pageNumber}
                type="button"
                variant={currentPage === pageNumber ? 'default' : 'outline'}
                size="sm"
                onClick={() => handlePageChange(pageNumber)}
                className={`w-8 h-8 p-0 rounded-lg font-medium cursor-pointer transition-colors ${
                  currentPage === pageNumber
                    ? 'bg-primary hover:bg-primary-container text-white shadow-2xs'
                    : 'bg-surface-container-lowest border-surface-container-high text-on-surface hover:bg-surface-container'
                }`}
              >
                {pageNumber}
              </Button>
            ))}

            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={currentPage >= totalPages}
              onClick={() => handlePageChange((p) => Math.min(totalPages, p + 1))}
              className="w-8 h-8 rounded-lg border-surface-container-high bg-surface-container-lowest text-secondary hover:bg-surface-container disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            </Button>
          </div>
        )}
      </main>
    </div>
  );
};
