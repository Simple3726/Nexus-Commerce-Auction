import { useState, useMemo } from 'react';
import { StoreProductCard } from './StoreProductCard';

/**
 * StoreAllProductsSection Component (Image 4 reference)
 * Layout with:
 * - Left column: Store Category hierarchy sidebar
 * - Right column:
 *   - Sorting toolbar: "Sắp xếp theo: Phổ Biến | Mới Nhất | Bán Chạy | Giá"
 *   - 5-column product grid
 *   - Pagination controls
 */
export const StoreAllProductsSection = ({
  allProducts = [],
  categories = [],
  selectedCategoryId = null,
  onSelectCategory,
}) => {
  const [activeCategory, setActiveCategory] = useState(selectedCategoryId || 'all');
  const [sortBy, setSortBy] = useState('popular'); // 'popular' | 'newest' | 'bestseller' | 'price_asc' | 'price_desc'
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15; // 3 rows of 5 columns

  const handleCategoryChange = (catId) => {
    setActiveCategory(catId);
    setCurrentPage(1);
    if (onSelectCategory) {
      onSelectCategory(catId);
    }
  };

  // Filter products by selected category
  const filteredProducts = useMemo(() => {
    if (!activeCategory || activeCategory === 'all') {
      return allProducts;
    }
    return allProducts.filter((p) => {
      const pCat = p.category_id || p.categoryId || p.category?.id || '';
      const pCatName = (p.category_name || p.category?.name || '').toLowerCase();
      const pName = (p.name || '').toLowerCase();

      if (pCat === activeCategory) return true;
      if (activeCategory === 'switch') {
        return pCatName.includes('switch') || pName.includes('switch');
      }
      if (activeCategory.startsWith('switch-')) {
        const sub = activeCategory.replace('switch-', '');
        return pName.includes(sub) || pCatName.includes(sub);
      }
      if (activeCategory === 'kit') {
        return pCatName.includes('kit') || pName.includes('kit');
      }
      if (activeCategory === 'keycap') {
        return pCatName.includes('keycap') || pName.includes('keycap');
      }
      if (activeCategory === 'mod-lube') {
        return pCatName.includes('lube') || pCatName.includes('mod') || pName.includes('puller') || pName.includes('lube');
      }
      return pCat === activeCategory;
    });
  }, [allProducts, activeCategory]);

  // Sort products
  const sortedProducts = useMemo(() => {
    const list = [...filteredProducts];
    if (sortBy === 'newest') {
      list.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    } else if (sortBy === 'bestseller') {
      list.sort((a, b) => (b.raw_sold || 0) - (a.raw_sold || 0));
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
      <aside aria-label="Danh mục cửa hàng" className="lg:col-span-3 bg-white p-4 rounded-lg border border-neutral-200 shadow-2xs">
        <h2 className="text-sm font-bold text-neutral-800 uppercase flex items-center gap-2 pb-3 border-b border-neutral-200">
          <span className="material-symbols-outlined text-[18px]">format_list_bulleted</span>
          <span>Danh Mục</span>
        </h2>

        <div className="mt-3 space-y-1 text-xs">
          {/* Main "Sản Phẩm" */}
          <button
            type="button"
            onClick={() => handleCategoryChange('all')}
            className={`w-full flex items-center justify-between py-1.5 px-2 rounded-xs font-semibold cursor-pointer transition-colors ${
              activeCategory === 'all'
                ? 'text-[#ee4d2d] bg-[#feeeea]/50'
                : 'text-neutral-700 hover:text-[#ee4d2d]'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <span className="text-[10px]">▶</span>
              <span>Sản Phẩm</span>
            </div>
            <span className="text-neutral-400 font-normal">
              ({allProducts.length})
            </span>
          </button>

          {/* Child Categories */}
          {categories
            .filter((c) => c.id !== 'all')
            .map((cat) => {
              const isSelected = activeCategory === cat.id;
              const hasSub = Array.isArray(cat.children) && cat.children.length > 0;

              return (
                <div key={cat.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => handleCategoryChange(cat.id)}
                    className={`w-full flex items-center justify-between py-1.5 px-2 rounded-xs cursor-pointer transition-colors ${
                      isSelected
                        ? 'text-[#ee4d2d] font-bold bg-[#feeeea]/50'
                        : 'text-neutral-700 hover:text-[#ee4d2d]'
                    }`}
                  >
                    <span>{cat.name}</span>
                    {cat.count != null && (
                      <span className="text-neutral-400">({cat.count})</span>
                    )}
                  </button>

                  {/* Subcategories (e.g. Switch -> Linear, Tactile, Silent, Clicky, HE) */}
                  {hasSub && (
                    <div className="pl-4 space-y-0.5 border-l-2 border-neutral-100 ml-2">
                      {cat.children.map((sub) => {
                        const isSubActive = activeCategory === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => handleCategoryChange(sub.id)}
                            className={`w-full text-left py-1 px-1.5 rounded-xs text-[11px] cursor-pointer transition-colors ${
                              isSubActive
                                ? 'text-[#ee4d2d] font-bold'
                                : 'text-neutral-600 hover:text-[#ee4d2d]'
                            }`}
                          >
                            <span>{sub.name}</span>
                            {sub.count != null && (
                              <span className="text-neutral-400 ml-1">({sub.count})</span>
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
      </aside>

      {/* Right Column: Toolbar + Product Grid + Pagination (9 columns on lg) */}
      <main className="lg:col-span-9 space-y-4">
        {/* Toolbar: Sắp xếp theo */}
        <div className="bg-neutral-100/80 p-3 rounded-lg border border-neutral-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-neutral-600 font-medium mr-1">Sắp xếp theo</span>

            {/* Phổ Biến */}
            <button
              type="button"
              onClick={() => {
                setSortBy('popular');
                setCurrentPage(1);
              }}
              className={`px-4 py-1.5 rounded-xs font-medium cursor-pointer transition-colors ${
                sortBy === 'popular'
                  ? 'bg-[#ee4d2d] text-white shadow-2xs'
                  : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              Phổ Biến
            </button>

            {/* Mới Nhất */}
            <button
              type="button"
              onClick={() => {
                setSortBy('newest');
                setCurrentPage(1);
              }}
              className={`px-4 py-1.5 rounded-xs font-medium cursor-pointer transition-colors ${
                sortBy === 'newest'
                  ? 'bg-[#ee4d2d] text-white shadow-2xs'
                  : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              Mới Nhất
            </button>

            {/* Bán Chạy */}
            <button
              type="button"
              onClick={() => {
                setSortBy('bestseller');
                setCurrentPage(1);
              }}
              className={`px-4 py-1.5 rounded-xs font-medium cursor-pointer transition-colors ${
                sortBy === 'bestseller'
                  ? 'bg-[#ee4d2d] text-white shadow-2xs'
                  : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
              }`}
            >
              Bán Chạy
            </button>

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
                className={`py-1.5 px-3 pr-8 rounded-xs font-medium bg-white border cursor-pointer text-xs appearance-none focus:outline-hidden ${
                  sortBy.startsWith('price')
                    ? 'border-[#ee4d2d] text-[#ee4d2d]'
                    : 'border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                <option value="">Giá</option>
                <option value="price_asc">Giá: Thấp đến Cao</option>
                <option value="price_desc">Giá: Cao đến Thấp</option>
              </select>
              <span className="material-symbols-outlined text-[16px] absolute right-2 top-1.5 pointer-events-none text-neutral-500">
                arrow_drop_down
              </span>
            </div>
          </div>

          {/* Mini Pagination Controls at top right */}
          <div className="flex items-center gap-3">
            <span className="text-neutral-600">
              <span className="text-[#ee4d2d] font-bold">{currentPage}</span>/{totalPages}
            </span>
            <div className="flex items-center border border-neutral-200 rounded-xs overflow-hidden bg-white">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1 px-2 hover:bg-neutral-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                title="Trang trước"
              >
                <span className="material-symbols-outlined text-[14px]">chevron_left</span>
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="p-1 px-2 hover:bg-neutral-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer border-l border-neutral-200"
                title="Trang sau"
              >
                <span className="material-symbols-outlined text-[14px]">chevron_right</span>
              </button>
            </div>
          </div>
        </div>

        {/* 5-column Product Grid */}
        {paginatedProducts.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3">
            {paginatedProducts.map((product) => (
              <StoreProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="p-12 text-center bg-white rounded-lg border border-neutral-200">
            <span className="material-symbols-outlined text-4xl text-neutral-300">
              inventory_2
            </span>
            <p className="mt-2 text-sm text-neutral-500">
              Không có sản phẩm nào trong danh mục này.
            </p>
          </div>
        )}

        {/* Bottom Pagination Controls */}
        {totalPages > 1 && (
          <div className="pt-6 pb-2 flex items-center justify-center gap-1.5 text-xs">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="w-8 h-8 rounded-xs border border-neutral-200 bg-white flex items-center justify-center text-neutral-600 hover:bg-neutral-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">chevron_left</span>
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNumber) => (
              <button
                key={pageNumber}
                type="button"
                onClick={() => setCurrentPage(pageNumber)}
                className={`w-8 h-8 rounded-xs flex items-center justify-center font-medium cursor-pointer transition-colors ${
                  currentPage === pageNumber
                    ? 'bg-[#ee4d2d] text-white shadow-2xs'
                    : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                {pageNumber}
              </button>
            ))}

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="w-8 h-8 rounded-xs border border-neutral-200 bg-white flex items-center justify-center text-neutral-600 hover:bg-neutral-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
            >
              <span className="material-symbols-outlined text-[16px]">chevron_right</span>
            </button>
          </div>
        )}
      </main>
    </div>
  );
};

