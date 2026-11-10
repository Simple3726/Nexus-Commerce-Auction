import { useState, useMemo } from 'react';
import { ProductCard } from '../catalog/ProductCard';
import { Card } from '../ui/card';
import { Button } from '../ui/button';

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
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 16; // 4 rows of 4 columns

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

    const normActive = String(activeCategory).trim().toLowerCase();
    const targetCatId = selectedCategoryObj
      ? String(selectedCategoryObj.id).trim().toLowerCase()
      : normActive;
    const targetCatName = selectedCategoryObj
      ? String(selectedCategoryObj.name).trim().toLowerCase()
      : normActive;

    // Collect all descendant category IDs and names in the tree
    const descendantCatIds = new Set([targetCatId]);
    const descendantCatNames = new Set(targetCatName ? [targetCatName] : []);

    // If selected category is a PARENT with children, add all child IDs and names
    if (selectedCategoryObj && Array.isArray(selectedCategoryObj.children)) {
      selectedCategoryObj.children.forEach((child) => {
        if (child.id) descendantCatIds.add(String(child.id).trim().toLowerCase());
        if (child.name) descendantCatNames.add(String(child.name).trim().toLowerCase());
      });
    }

    categories.forEach((c) => {
      const parent = String(c.parentId || c.parent_id || '').trim().toLowerCase();
      if (parent && descendantCatIds.has(parent)) {
        descendantCatIds.add(String(c.id).trim().toLowerCase());
        if (c.name) descendantCatNames.add(String(c.name).trim().toLowerCase());
      }
    });

    return allProducts.filter((p) => {
      // 0. Pre-indexed productIds check if available from grouping
      if (selectedCategoryObj?.productIds instanceof Set && selectedCategoryObj.productIds.size > 0) {
        if (selectedCategoryObj.productIds.has(p.id)) {
          return true;
        }
      }

      const pCatId = String(
        p.category_id || p.categoryId || p.category?.id || p.category?.categoryId || ''
      ).trim().toLowerCase();

      const pCatName = String(
        p.category_name || p.categoryName || p.category?.name || p.category?.categoryName || ''
      ).trim().toLowerCase();

      const pName = String(p.name || '').trim().toLowerCase();

      // Subcategory matchKeywords check
      if (Array.isArray(selectedCategoryObj?.matchKeywords)) {
        if (
          selectedCategoryObj.matchKeywords.some(
            (kw) => pName.includes(kw.toLowerCase()) || pCatName.includes(kw.toLowerCase())
          )
        ) {
          return true;
        }
      }

      // 1. Direct ID match or hierarchy descendant ID match
      if (pCatId && (pCatId === targetCatId || descendantCatIds.has(pCatId))) {
        return true;
      }

      // 2. Check within categoryIds array (multi-category products)
      const rawCatIds = [
        ...(Array.isArray(p.categoryIds) ? p.categoryIds : []),
        ...(Array.isArray(p.category_ids) ? p.category_ids : []),
        ...(Array.isArray(p.categories) ? p.categories.map((c) => c?.id || c) : []),
      ].map((id) => String(id).trim().toLowerCase());

      if (rawCatIds.some((cid) => cid === targetCatId || descendantCatIds.has(cid))) {
        return true;
      }

      // 3. Category Name exact or substring inclusion
      if (targetCatName) {
        if (pCatName && (pCatName === targetCatName || descendantCatNames.has(pCatName))) {
          return true;
        }
        if (pCatName && (pCatName.includes(targetCatName) || targetCatName.includes(pCatName))) {
          return true;
        }
      }

      // 4. Legacy quick-filter keyword matching for standard store categories
      if (normActive === 'switch' || targetCatName.includes('switch')) {
        return pCatName.includes('switch') || pName.includes('switch');
      }
      if (normActive.startsWith('switch-')) {
        const sub = normActive.replace('switch-', '');
        return pName.includes(sub) || pCatName.includes(sub);
      }
      if (normActive === 'kit' || targetCatName.includes('kit')) {
        return pCatName.includes('kit') || pName.includes('kit');
      }
      if (normActive === 'keycap' || targetCatName.includes('keycap')) {
        return pCatName.includes('keycap') || pName.includes('keycap');
      }
      if (normActive === 'mod-lube' || targetCatName.includes('lube') || targetCatName.includes('mod')) {
        return (
          pCatName.includes('lube') ||
          pCatName.includes('mod') ||
          pName.includes('puller') ||
          pName.includes('lube')
        );
      }

      // 5. Keyword fallback between category name and product
      if (targetCatName) {
        const keywords = targetCatName
          .split(/[\s,&/\\-]+/)
          .map((w) => w.trim())
          .filter((w) => w.length >= 3 && !['and', 'the', 'thiết', 'cho', 'của'].includes(w));

        const matchedCount = keywords.filter(
          (kw) => pCatName.includes(kw) || pName.includes(kw)
        ).length;

        if (matchedCount >= Math.min(2, keywords.length) && matchedCount > 0) {
          return true;
        }
        if (keywords.length === 1 && matchedCount === 1) {
          return true;
        }
      }

      return false;
    });
  }, [allProducts, activeCategory, categories, selectedCategoryObj]);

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
      {/* Left Sidebar: Danh Mục (3 columns on lg) */}
      <Card as="aside" aria-label="Danh mục cửa hàng" className="lg:col-span-3 p-4 rounded-xl border border-surface-container-high bg-surface-container-lowest shadow-2xs">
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
            <span className="text-tertiary font-normal">
              ({allProducts.length})
            </span>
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
                    {cat.count != null && (
                      <span className="text-tertiary">({cat.count})</span>
                    )}
                  </button>

                  {/* Subcategories (e.g. Switch -> Linear, Tactile, Silent, Clicky, HE) */}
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
                            {sub.count != null && (
                              <span className="text-tertiary ml-1">({sub.count})</span>
                            )}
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
      <main className="lg:col-span-9 space-y-4">
        {/* Toolbar: Sắp xếp theo */}
        <div className="bg-surface-container-low p-3 rounded-xl border border-surface-container-high flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-secondary font-medium mr-1">Sắp xếp theo</span>

            {/* Phổ Biến */}
            <Button
              type="button"
              variant={sortBy === 'popular' ? 'default' : 'outline'}
              size="sm"
              onClick={() => {
                setSortBy('popular');
                setCurrentPage(1);
              }}
              className={`h-8 px-4 rounded-lg font-medium cursor-pointer transition-colors ${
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
              }}
              className={`h-8 px-4 rounded-lg font-medium cursor-pointer transition-colors ${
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
              }}
              className={`h-8 px-4 rounded-lg font-medium cursor-pointer transition-colors ${
                sortBy === 'bestseller'
                  ? 'bg-primary hover:bg-primary-container text-white shadow-2xs'
                  : 'bg-surface-container-lowest border-surface-container-high text-on-surface hover:bg-surface-container'
              }`}
            >
              Bán Chạy
            </Button>

            {/* Giá Dropdown */}
            <div className="relative">
              <select
                aria-label="Sắp xếp theo giá"
                value={sortBy.startsWith('price') ? sortBy : ''}
                onChange={(e) => {
                  if (e.target.value) {
                    setSortBy(e.target.value);
                    setCurrentPage(1);
                  }
                }}
                className={`h-8 py-1 px-3 pr-8 rounded-lg font-medium bg-surface-container-lowest border cursor-pointer text-xs appearance-none focus:outline-hidden ${
                  sortBy.startsWith('price')
                    ? 'border-primary text-primary'
                    : 'border-surface-container-high text-on-surface hover:bg-surface-container'
                }`}
              >
                <option value="">Giá</option>
                <option value="price_asc">Giá: Thấp đến Cao</option>
                <option value="price_desc">Giá: Cao đến Thấp</option>
              </select>
              <span className="material-symbols-outlined text-[16px] absolute right-2 top-2 pointer-events-none text-tertiary">
                arrow_drop_down
              </span>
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

        {/* Active Category Filter Tag Pill */}
        {activeCategory && activeCategory !== 'all' && (
          <div className="flex items-center justify-between bg-primary/5 border border-primary/20 px-3.5 py-2 rounded-xl text-xs">
            <div className="flex items-center gap-2">
              <span className="text-secondary font-medium">Đang lọc theo:</span>
              <span className="font-bold text-primary">
                {selectedCategoryObj?.name || activeCategory}
              </span>
              <span className="text-tertiary font-normal">
                ({filteredProducts.length} sản phẩm)
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleCategoryChange('all')}
              className="text-primary hover:text-primary-container font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[15px]">close</span>
              <span>Xóa bộ lọc</span>
            </button>
          </div>
        )}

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
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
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
                onClick={() => setCurrentPage(pageNumber)}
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
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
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
