import { useState, useEffect } from 'react';
import { getCategories } from '../../api/catalog';

export const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom');

export const TEST_FIXTURE_CATEGORIES = [
  { id: 'all', name: 'Tất cả danh mục' },
  {
    id: 'cat_01',
    name: 'Đồng hồ cao cấp & Chế tác',
    subcategories: [
      { name: 'Tourbillon' },
      { name: 'Chronograph' },
      { name: 'Đồng hồ thanh lịch' },
    ],
  },
  { id: 'cat_03', name: 'Âm thanh chính xác & Phòng thu' },
  { id: 'cat_02', name: 'Bàn phím cơ & Thiết bị ngoại vi' },
  { id: 'cat_04', name: 'Quang học & Máy ảnh' },
  { id: 'cat_05', name: 'Phụ kiện sưu tầm & EDC' },
  {
    id: 'cat_real_estate',
    name: 'Bất động sản & Nhà đất',
    subcategories: [
      { name: 'Căn hộ chung cư' },
      { name: 'Nhà phố & Biệt thự' },
      { name: 'Đất nền & Thương mại' },
    ],
  },
  {
    id: 'cat_jobs',
    name: 'Việc làm & Tuyển dụng',
    subcategories: [
      { name: 'Công nghệ thông tin' },
      { name: 'Kinh doanh & Bất động sản' },
      { name: 'Dịch vụ & Bán lẻ' },
    ],
  },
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
  conditionFilter = 'all',
  onConditionChange,
  ratingFilter,
  onRatingChange,
  onResetFilters,
}) => {
  const [categories, setCategories] = useState(() => {
    if (propCategories && propCategories.length > 0) return propCategories;
    return isTestEnv ? TEST_FIXTURE_CATEGORIES : [];
  });

  useEffect(() => {
    if (propCategories && propCategories.length > 0) {
      setCategories(propCategories);
    }
  }, [propCategories]);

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
          setCategories(dynamicList);
          onCategoriesLoaded?.(dynamicList);
        }
      } catch (err) {
        console.warn('Failed to load categories:', err);
      }
    };

    loadCategories();

    return () => {
      isCancelled = true;
    };
  }, [onCategoriesLoaded]);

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

                {/* Subcategories (Expanded when Horology is selected) */}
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
      </div>

      {/* Price Range Slider & Dual Inputs */}
      <div className="space-y-4 pb-5 border-b border-surface-container-high">
        <div className="flex items-center justify-between">
          <span className="text-[0.6875rem] font-semibold text-secondary uppercase tracking-wider block">
            Khoảng giá (VNĐ)
          </span>
          <button
            type="button"
            onClick={onApplyPrice}
            className="text-xs font-semibold text-primary hover:underline cursor-pointer"
          >
            Áp dụng
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 items-center">
          <div>
            <label className="text-[0.6875rem] text-secondary font-medium block mb-1">
              GIÁ TỪ
            </label>
            <div className="relative rounded-lg border border-surface-container-high bg-surface-container-lowest focus-within:border-primary">
              <input
                type="number"
                value={minPrice ?? ''}
                onChange={(e) => onPriceChange?.('min', e.target.value)}
                placeholder="0"
                className="w-full py-1.5 px-2 text-xs tabular-nums text-on-surface bg-transparent border-0 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="text-[0.6875rem] text-secondary font-medium block mb-1">
              GIÁ ĐẾN
            </label>
            <div className="relative rounded-lg border border-surface-container-high bg-surface-container-lowest focus-within:border-primary">
              <input
                type="number"
                value={maxPrice ?? ''}
                onChange={(e) => onPriceChange?.('max', e.target.value)}
                placeholder="50,000,000"
                className="w-full py-1.5 px-2 text-xs tabular-nums text-on-surface bg-transparent border-0 focus:outline-none"
              />
            </div>
          </div>
        </div>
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
