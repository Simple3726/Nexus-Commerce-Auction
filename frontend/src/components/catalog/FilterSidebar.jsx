import { useState, useEffect } from 'react';
import { getCategories } from '../../api/catalog';
import { isTestEnv, TEST_FIXTURE_CATEGORIES } from './filterConstants';
import { parsePriceTyping, formatPriceInput, parseVNDAmount } from '../../utils/currency';

export const PRICE_PRESETS = [
  { id: 'under_1m', label: 'Dưới 1 triệu', min: 0, max: 1000000 },
  { id: '1m_3m', label: '1 - 3 triệu', min: 1000000, max: 3000000 },
  { id: '3m_5m', label: '3 - 5 triệu', min: 3000000, max: 5000000 },
  { id: '5m_10m', label: '5 - 10 triệu', min: 5000000, max: 10000000 },
  { id: '10m_20m', label: '10 - 20 triệu', min: 10000000, max: 20000000 },
  { id: 'above_20m', label: 'Trên 20 triệu', min: 20000000, max: null },
];

export const FilterSidebar = ({
  categories: propCategories,
  onCategoriesLoaded,
  selectedCategory,
  onSelectCategory,
  minPrice,
  maxPrice,
  onPriceChange,
  onApplyPrice,
  onSelectPricePreset,
  conditionFilter = 'all',
  onConditionChange,
  inStockOnly,
  onToggleInStock,
  auctionOnly,
  onToggleAuction,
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

  useEffect(() => {
    let isCancelled = false;

    // If categories are already passed from props or cache, no need to show skeleton or delay
    if (categories && categories.length > 0) {
      setIsLoadingCategories(false);
    }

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
        <span className="text-[0.6875rem] font-semibold text-secondary uppercase tracking-wider block">
          Danh mục
        </span>
        {isLoadingCategories && categories.length === 0 ? (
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
        ) : (
          <div className="space-y-1.5">
            {categories.map((cat) => {
              const isSelected =
                selectedCategory === cat.id || (!selectedCategory && cat.id === 'all');
              return (
                <div key={cat.id} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => onSelectCategory(cat.id === 'all' ? null : cat.id)}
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
          {[
            { value: 4.5, label: 'Từ 4.5 sao trở lên', stars: 5 },
            { value: 4.0, label: 'Từ 4.0 sao trở lên', stars: 4 },
            { value: 0, label: 'Tất cả đánh giá', stars: 3 },
          ].map((item) => (
            <label
              key={item.value}
              className="flex items-center justify-between cursor-pointer group"
            >
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name="rating-filter"
                  checked={ratingFilter === item.value}
                  onChange={() => onRatingChange?.(item.value)}
                  className="w-4 h-4 text-primary focus:ring-primary border-surface-container-high cursor-pointer"
                />
                <div className="flex items-center text-primary text-xs">
                  {[...Array(item.stars)].map((_, i) => (
                    <span key={i} className="material-symbols-outlined fill text-[0.875rem]">
                      star
                    </span>
                  ))}
                </div>
                <span className="text-xs text-on-surface ml-1">{item.label}</span>
              </div>
              {item.count != null && (
                <span className="text-[0.6875rem] text-tertiary tabular-nums">{item.count}</span>
              )}
            </label>
          ))}
        </div>
      </div>
    </aside>
  );
};
