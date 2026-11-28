import { useState, useEffect, useMemo } from 'react';
import { getCategories, getGlobalCategoryMegaMenuTree } from '../../api/catalog';
import { isTestEnv, TEST_FIXTURE_CATEGORIES, PRICE_PRESETS } from './filterConstants';
import { parsePriceTyping, formatPriceInput, parseVNDAmount } from '../../utils/currency';

const subTreeCache = new Map();

function resolveRootCategory(
  products = [],
  categories = [],
  selectedCategory = null,
  activeCategoryDetail = null
) {
  const validCats = (Array.isArray(categories) ? categories : []).filter((c) => c && c.id && c.id !== 'all');
  if (validCats.length === 0) return null;

  const byId = new Map(validCats.map((c) => [String(c.id), c]));
  const byName = new Map(validCats.map((c) => [String(c.name || '').trim().toLowerCase(), c]));

  const walkToRoot = (startId) => {
    let curr = byId.get(String(startId));
    let hops = 0;
    while (curr && curr.parentId && byId.has(String(curr.parentId)) && hops < 4) {
      curr = byId.get(String(curr.parentId));
      hops += 1;
    }
    return curr || null;
  };

  if (Array.isArray(products) && products.length > 0) {
    for (const p of products) {
      const catId = p?.category?.id || p?.categoryId || p?.category_id;
      if (catId && byId.has(String(catId))) {
        return walkToRoot(catId);
      }
      const catName = String(p?.category?.name || p?.categoryName || '').trim().toLowerCase();
      if (catName && byName.has(catName)) {
        const matched = byName.get(catName);
        return walkToRoot(matched.id);
      }
      const parentId = p?.category?.parentId || p?.category?.parent_id;
      if (parentId && byId.has(String(parentId))) {
        return walkToRoot(parentId);
      }
    }
  }

  if (selectedCategory && byId.has(String(selectedCategory))) {
    return walkToRoot(selectedCategory);
  }

  if (selectedCategory) {
    for (const [cachedRootId, tree] of subTreeCache.entries()) {
      const containsSelected = (Array.isArray(tree) ? tree : []).some(
        (lvl2) =>
          String(lvl2?.id) === String(selectedCategory) ||
          (Array.isArray(lvl2?.children) &&
            lvl2.children.some((lvl3) => String(lvl3?.id) === String(selectedCategory)))
      );
      if (containsSelected && byId.has(String(cachedRootId))) {
        return byId.get(String(cachedRootId));
      }
    }
  }

  const rootCrumbId = activeCategoryDetail?.breadcrumbs?.[0]?.id;
  if (rootCrumbId && byId.has(String(rootCrumbId))) {
    return byId.get(String(rootCrumbId));
  }

  return null;
}

export const FilterSidebar = ({
  categories: propCategories,
  products = [],
  onCategoriesLoaded,
  selectedCategory,
  activeCategoryDetail = null,
  onSelectCategory,
  minPrice,
  maxPrice,
  onPriceChange,
  onApplyPrice,
  onSelectPricePreset,
  conditionFilter = 'all',
  onConditionChange,
  ratingFilter,
  onRatingChange,
  onResetFilters,
}) => {
  const [internalCategories, setInternalCategories] = useState(() => {
    if (isTestEnv) return TEST_FIXTURE_CATEGORIES;
    if (typeof window !== 'undefined' && window.sessionStorage) {
      try {
        const cached = sessionStorage.getItem('nexus_global_categories');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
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
  const categories = propCategories && propCategories.length > 0 ? propCategories : internalCategories;
  const [isLoadingCategories, setIsLoadingCategories] = useState(
    () => (!categories || categories.length === 0) && !isTestEnv
  );
  const [fetchedSubTree, setFetchedSubTree] = useState({ rootId: null, items: [] });

  const rootCategory = useMemo(
    () => resolveRootCategory(products, categories, selectedCategory, activeCategoryDetail),
    [products, categories, selectedCategory, activeCategoryDetail]
  );

  const rootId = rootCategory?.id ? String(rootCategory.id) : null;

  useEffect(() => {
    if (!rootId || subTreeCache.has(rootId)) {
      return undefined;
    }

    let isCancelled = false;

    getGlobalCategoryMegaMenuTree(rootId)
      .then((tree) => {
        if (isCancelled) return;
        const normalized = Array.isArray(tree) ? tree : [];
        if (normalized.length > 0) {
          subTreeCache.set(rootId, normalized);
        }
        setFetchedSubTree({ rootId, items: normalized });
      })
      .catch(() => {
        if (!isCancelled) {
          setFetchedSubTree({ rootId, items: [] });
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [rootId]);

  const subCategoryTree = !rootId
    ? []
    : subTreeCache.get(rootId) || (fetchedSubTree.rootId === rootId ? fetchedSubTree.items : []);
  const isLoadingSubTree =
    Boolean(rootId) && !subTreeCache.has(rootId) && fetchedSubTree.rootId !== rootId;

  useEffect(() => {
    let isCancelled = false;

    const loadCategories = async () => {
      try {
        const res = await getCategories({ scope: 'GLOBAL' });
        if (!isCancelled && res?.success && Array.isArray(res.data) && res.data.length > 0) {
          const hasAll = res.data.some((c) => c.id === 'all');
          const dynamicList = hasAll
            ? res.data
            : [{ id: 'all', name: 'Tất cả danh mục' }, ...res.data];
          setInternalCategories(dynamicList);
          onCategoriesLoaded?.(dynamicList);
        }
      } catch (err) {
        console.warn('Failed to load categories:', err);
      } finally {
        if (!isCancelled) {
          setIsLoadingCategories(false);
        }
      }
    };

    loadCategories();

    return () => {
      isCancelled = true;
    };
  }, [onCategoriesLoaded]);

  // Format value for display with thousand separator dots (e.g. 500000 -> 500.000)
  const formatForDisplay = (val) => {
    if (val === null || val === undefined || val === '') return '';
    if (typeof val === 'string' && val.includes('.')) return val;
    return formatPriceInput(val, 'VND');
  };

  // Realtime typing handler: strips non-digits, formats with dots, notifies parent
  const handleInputChange = (type, rawVal) => {
    const { displayStr } = parsePriceTyping(rawVal, 'VND');
    onPriceChange?.(type, displayStr);
  };

  // Numerical values for validation and preset comparison
  const numMin = minPrice !== '' && minPrice !== null && minPrice !== undefined ? parseVNDAmount(minPrice) : null;
  const numMax = maxPrice !== '' && maxPrice !== null && maxPrice !== undefined ? parseVNDAmount(maxPrice) : null;
  const isInvalidRange = numMin !== null && numMax !== null && numMin > numMax;

  // Check if a given preset is currently active
  const isPresetActive = (preset) => {
    if ((minPrice === '' || minPrice === null || minPrice === undefined) &&
        (maxPrice === '' || maxPrice === null || maxPrice === undefined)) {
      return false;
    }
    const currentMin = numMin ?? 0;
    const currentMax = numMax;

    if (preset.max === null) {
      return currentMin === preset.min && currentMax === null;
    }
    if (preset.min === 0) {
      return (currentMin === 0 || minPrice === '' || minPrice === 0) && currentMax === preset.max;
    }
    return currentMin === preset.min && currentMax === preset.max;
  };

  // Click on a price preset pill
  const handlePresetClick = (preset) => {
    const active = isPresetActive(preset);
    if (active) {
      // Toggle off if already active
      onPriceChange?.('min', '');
      onPriceChange?.('max', '');
      if (onSelectPricePreset) {
        onSelectPricePreset(null, null);
      } else {
        onApplyPrice?.({ min: null, max: null });
      }
    } else {
      const formattedMin = preset.min ? formatPriceInput(preset.min, 'VND') : '';
      const formattedMax = preset.max ? formatPriceInput(preset.max, 'VND') : '';
      onPriceChange?.('min', formattedMin);
      onPriceChange?.('max', formattedMax);
      if (onSelectPricePreset) {
        onSelectPricePreset(preset.min, preset.max);
      } else {
        onApplyPrice?.({ min: preset.min, max: preset.max });
      }
    }
  };

  return (
    <aside className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-5 space-y-6 shadow-xs">
      {/* Sidebar Header */}
      <div className="flex items-center justify-between pb-4 border-b border-surface-container-high">
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-on-surface text-[1.25rem]">tune</span>
          <span className="text-base font-semibold text-on-surface">Bộ lọc sản phẩm</span>
        </div>
        <button
          type="button"
          onClick={onResetFilters}
          className="text-xs font-semibold text-secondary hover:text-primary transition-colors cursor-pointer"
        >
          Xóa tất cả
        </button>
      </div>

      {/* Category Multi-Level Tree */}
      <div className="space-y-3 pb-5 border-b border-surface-container-high">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[0.6875rem] font-semibold text-secondary uppercase tracking-wider block">
            {subCategoryTree.length > 0 && rootCategory?.name
              ? `Danh mục • ${rootCategory.name}`
              : 'Danh mục'}
          </span>
        </div>
        {(isLoadingCategories && categories.length === 0) || isLoadingSubTree ? (
          <div
            className="space-y-1.5 py-0.5 animate-pulse"
            aria-label="Đang tải danh mục"
            data-testid="categories-skeleton"
          >
            {[1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className="w-full flex items-center justify-between py-2 px-2.5 rounded-lg bg-surface-container-low"
              >
                <div
                  className="h-3.5 bg-surface-container-high rounded"
                  style={{ width: `${60 + (idx % 3) * 15}%` }}
                />
                <div className="h-3 bg-surface-container-high rounded w-4" />
              </div>
            ))}
          </div>
        ) : subCategoryTree.length > 0 ? (
          <div className="space-y-1.5" data-testid="subcategory-tree-filter">
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className={`w-full flex items-center justify-between py-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                !selectedCategory
                  ? 'bg-surface-container-low text-primary font-semibold border border-surface-container-high'
                  : 'text-secondary hover:bg-surface-container-low hover:text-on-surface'
              }`}
            >
              <span className="truncate pr-2">Tất cả danh mục</span>
            </button>

            {subCategoryTree.map((lvl2) => {
              const isLvl2Selected = selectedCategory === lvl2.id;
              const children = Array.isArray(lvl2.children) ? lvl2.children : [];
              return (
                <div key={lvl2.id} className="space-y-1">
                  <button
                    type="button"
                    onClick={() =>
                      onSelectCategory(isLvl2Selected ? null : lvl2.id, isLvl2Selected ? null : lvl2)
                    }
                    className={`w-full flex items-center justify-between py-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      isLvl2Selected
                        ? 'bg-surface-container-low text-primary font-semibold border border-surface-container-high'
                        : 'text-on-surface/90 hover:bg-surface-container-low hover:text-on-surface'
                    }`}
                  >
                    <span className="truncate pr-2">{lvl2.name}</span>
                  </button>

                  {children.length > 0 && (
                    <div className="pl-3 pr-1 py-0.5 space-y-1 border-l border-surface-container-high ml-2.5">
                      {children.map((lvl3) => {
                        const isLvl3Selected = selectedCategory === lvl3.id;
                        return (
                          <button
                            key={lvl3.id}
                            type="button"
                            onClick={() =>
                              onSelectCategory(
                                isLvl3Selected ? null : lvl3.id,
                                isLvl3Selected ? null : lvl3
                              )
                            }
                            className={`w-full flex items-center justify-between py-1 px-2 rounded-md text-[11px] transition-colors cursor-pointer text-left ${
                              isLvl3Selected
                                ? 'bg-surface-container-low text-primary font-semibold'
                                : 'text-secondary hover:text-primary hover:bg-surface-container-low/60'
                            }`}
                          >
                            <span className="truncate">{lvl3.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-1.5">
            {categories.map((cat) => {
              const isSelected =
                selectedCategory === cat.id || (!selectedCategory && cat.id === 'all');
              return (
                <div key={cat.id} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => onSelectCategory(cat.id === 'all' || isSelected ? null : cat.id)}
                    className={`w-full flex items-center justify-between py-1.5 px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-surface-container-low text-primary font-semibold border border-surface-container-high'
                        : 'text-secondary hover:bg-surface-container-low hover:text-on-surface'
                    }`}
                  >
                    <span className="truncate pr-2">{cat.name}</span>
                    {cat.count != null && cat.count > 0 && (
                      <span className="text-[0.6875rem] tabular-nums text-tertiary">
                        {cat.count}
                      </span>
                    )}
                  </button>

                  {/* Subcategories */}
                  {cat.subcategories && isSelected && (
                    <div className="pl-4 pr-1 py-1 space-y-1 border-l-2 border-primary-fixed ml-2 my-1">
                      {cat.subcategories.map((sub) => (
                        <div
                          key={sub.name}
                          className="flex items-center justify-between text-xs text-secondary hover:text-primary transition-colors py-0.5 cursor-pointer"
                        >
                          <span>{sub.name}</span>
                          {sub.count != null && sub.count > 0 && (
                            <span className="text-[0.6875rem] tabular-nums">{sub.count}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Price Range Slider & Dual Inputs with Presets & Separators */}
      <div className="space-y-3 pb-5 border-b border-surface-container-high">
        <div className="flex items-center justify-between">
          <span className="text-[0.6875rem] font-semibold text-secondary uppercase tracking-wider block">
            Khoảng giá (VNĐ)
          </span>
          {(minPrice || maxPrice) && (
            <button
              type="button"
              onClick={() => {
                onPriceChange?.('min', '');
                onPriceChange?.('max', '');
                if (onSelectPricePreset) {
                  onSelectPricePreset(null, null);
                } else {
                  onApplyPrice?.({ min: null, max: null });
                }
              }}
              className="text-[11px] font-medium text-secondary hover:text-[#E46E2E] transition-colors cursor-pointer"
            >
              Đặt lại
            </button>
          )}
        </div>

        {/* Quick Presets Options */}
        <div className="space-y-1.5">
          <span className="text-[10px] text-tertiary block font-medium">Chọn nhanh khoảng giá:</span>
          <div className="grid grid-cols-2 gap-1.5">
            {PRICE_PRESETS.map((preset) => {
              const active = isPresetActive(preset);
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetClick(preset)}
                  className={`px-2 py-1.5 rounded-lg text-xs font-medium transition-all text-center cursor-pointer border ${
                    active
                      ? 'bg-orange-50 border-[#E46E2E] text-[#E46E2E] font-semibold shadow-2xs ring-1 ring-[#E46E2E]/30'
                      : 'bg-surface-container-lowest border-surface-container-high text-secondary hover:text-on-surface hover:bg-surface-container-low hover:border-[#DDD8CE]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Manual inputs with formatted dot separators */}
        <div className="space-y-1.5 pt-1">
          <span className="text-[10px] text-tertiary block font-medium">Hoặc tự nhập giá (VNĐ):</span>
          <div className="grid grid-cols-2 gap-2 items-center">
            <div>
              <label className="text-[0.6875rem] text-secondary font-medium block mb-1">
                GIÁ TỪ
              </label>
              <div className="relative rounded-lg border border-surface-container-high bg-surface-container-lowest focus-within:border-[#E46E2E] focus-within:ring-1 focus-within:ring-[#E46E2E] transition-all">
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatForDisplay(minPrice)}
                  onChange={(e) => handleInputChange('min', e.target.value)}
                  placeholder="0"
                  className="w-full py-1.5 pl-2.5 pr-6 text-xs tabular-nums text-on-surface bg-transparent border-0 focus:outline-none font-medium"
                />
                <span className="absolute right-2 top-1.5 text-[11px] text-tertiary pointer-events-none">₫</span>
              </div>
            </div>
            <div>
              <label className="text-[0.6875rem] text-secondary font-medium block mb-1">
                GIÁ ĐẾN
              </label>
              <div className="relative rounded-lg border border-surface-container-high bg-surface-container-lowest focus-within:border-[#E46E2E] focus-within:ring-1 focus-within:ring-[#E46E2E] transition-all">
                <input
                  type="text"
                  inputMode="numeric"
                  value={formatForDisplay(maxPrice)}
                  onChange={(e) => handleInputChange('max', e.target.value)}
                  placeholder="50.000.000"
                  className="w-full py-1.5 pl-2.5 pr-6 text-xs tabular-nums text-on-surface bg-transparent border-0 focus:outline-none font-medium"
                />
                <span className="absolute right-2 top-1.5 text-[11px] text-tertiary pointer-events-none">₫</span>
              </div>
            </div>
          </div>
          {isInvalidRange && (
            <p className="text-[11px] text-amber-600 mt-1 font-medium">
              ⚠️ Giá từ không được lớn hơn giá đến
            </p>
          )}
        </div>

        {/* Apply CTA Button */}
        <button
          type="button"
          disabled={isInvalidRange}
          onClick={() => onApplyPrice?.()}
          className="w-full py-1.5 px-3 rounded-lg text-xs font-semibold bg-[#E46E2E] hover:bg-[#D45E20] text-white disabled:opacity-50 disabled:cursor-not-allowed shadow-xs transition-all active:scale-[0.99] cursor-pointer flex items-center justify-center gap-1.5 mt-2"
        >
          <span>Áp dụng khoảng giá</span>
        </button>
      </div>

      {/* Item Condition Filter */}
      <div className="space-y-3 pb-5 border-b border-surface-container-high">
        <span className="text-[0.6875rem] font-semibold text-secondary uppercase tracking-wider block">
          Tình trạng
        </span>
        <div className="space-y-2">
          {[
            { value: 'all', label: 'Tất cả tình trạng' },
            { value: 'NEW', label: 'Mới 100%' },
            { value: 'LIKE_NEW', label: 'Như mới' },
            { value: 'USED', label: 'Đã qua sử dụng' },
          ].map((cond) => (
            <label
              key={cond.value}
              className="flex items-center gap-2.5 cursor-pointer group"
            >
              <input
                type="radio"
                name="condition-filter"
                checked={(conditionFilter || 'all') === cond.value}
                onChange={() => onConditionChange?.(cond.value)}
                onClick={() => {
                  if (cond.value !== 'all' && (conditionFilter || 'all') === cond.value) {
                    onConditionChange?.('all');
                  }
                }}
                className="w-4 h-4 text-primary focus:ring-primary border-surface-container-high cursor-pointer"
              />
              <span className="text-xs text-on-surface group-hover:text-primary transition-colors">
                {cond.label}
              </span>
            </label>
          ))}
        </div>
      </div>

      {/* Rating Score Radio */}
      <div className="space-y-3">
        <span className="text-[0.6875rem] font-semibold text-secondary uppercase tracking-wider block">
          Đánh giá khách hàng
        </span>
        <div className="space-y-2">
          {/* "Tất cả đánh giá" separated cleanly at the top */}
          <label className="flex items-center justify-between cursor-pointer group pb-1.5 border-b border-surface-container-high/60">
            <div className="flex items-center gap-2">
              <input
                type="radio"
                name="rating-filter"
                checked={ratingFilter === 0}
                onChange={() => onRatingChange?.(0)}
                className="w-4 h-4 text-primary focus:ring-primary border-surface-container-high cursor-pointer"
              />
              <span className="text-xs font-medium text-on-surface group-hover:text-primary transition-colors">
                Tất cả đánh giá
              </span>
            </div>
          </label>

          {/* 5 down to 1 star options */}
          {[5, 4, 3, 2, 1].map((stars) => {
            const label = stars === 5 ? '5 sao' : `Từ ${stars} sao trở lên`;
            return (
              <label
                key={stars}
                className="flex items-center justify-between cursor-pointer group"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="rating-filter"
                    checked={ratingFilter === stars}
                    onChange={() => onRatingChange?.(stars)}
                    onClick={() => {
                      if (ratingFilter === stars) {
                        onRatingChange?.(0);
                      }
                    }}
                    className="w-4 h-4 text-primary focus:ring-primary border-surface-container-high cursor-pointer"
                  />
                  <div className="flex items-center text-xs" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((idx) => (
                      <span
                        key={idx}
                        className={`material-symbols-outlined text-[0.875rem] ${
                          idx <= stars ? 'fill text-primary' : 'text-neutral-300'
                        }`}
                      >
                        star
                      </span>
                    ))}
                  </div>
                  <span className="text-xs text-on-surface group-hover:text-primary transition-colors ml-0.5">
                    {label}
                  </span>
                </div>
              </label>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
