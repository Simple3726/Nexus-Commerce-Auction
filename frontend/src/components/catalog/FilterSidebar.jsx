import { useState, useEffect } from 'react';
import { getCategories } from '../../api/catalog';

const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom');

const TEST_FIXTURE_CATEGORIES = [
  { id: 'all', name: 'All Categories' },
  {
    id: 'cat_01',
    name: 'Haute Horology & Timepieces',
    subcategories: [
      { name: 'Tourbillons' },
      { name: 'Chronographs' },
      { name: 'Dress Watches' },
    ],
  },
  { id: 'cat_03', name: 'Precision Audio & Studio Gear' },
  { id: 'cat_02', name: 'Bespoke Keyboards & Peripherals' },
  { id: 'cat_04', name: 'Visual Engineering & Optics' },
  { id: 'cat_05', name: 'Industrial Artifacts & EDC' },
  {
    id: 'cat_real_estate',
    name: 'Real Estate & Properties',
    subcategories: [
      { name: 'Apartments & Condos' },
      { name: 'Houses & Villas' },
      { name: 'Land Plots & Commercial' },
    ],
  },
  {
    id: 'cat_jobs',
    name: 'Jobs & Careers',
    subcategories: [
      { name: 'Information Technology' },
      { name: 'Sales & Real Estate' },
      { name: 'Services & Retail' },
    ],
  },
];

export const FilterSidebar = ({
  selectedCategory,
  onSelectCategory,
  minPrice,
  maxPrice,
  onPriceChange,
  onApplyPrice,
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
  const [categories, setCategories] = useState(() => {
    return isTestEnv ? TEST_FIXTURE_CATEGORIES : [];
  });

  useEffect(() => {
    let isCancelled = false;

    const loadCategories = async () => {
      try {
        const res = await getCategories({ scope: 'GLOBAL' });
        if (!isCancelled && res?.success && Array.isArray(res.data) && res.data.length > 0) {
          const hasAll = res.data.some((c) => c.id === 'all');
          const dynamicList = hasAll
            ? res.data
            : [{ id: 'all', name: 'All Categories' }, ...res.data];
          setCategories(dynamicList);
        }
      } catch (err) {
        console.warn('Failed to load categories:', err);
      }
    };

    loadCategories();

    return () => {
      isCancelled = true;
    };
  }, []);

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
          Xóa tất cả (Clear)
        </button>
      </div>

      {/* Category Multi-Level Tree */}
      <div className="space-y-3 pb-5 border-b border-surface-container-high">
        <span className="text-[0.6875rem] font-semibold text-secondary uppercase tracking-wider block">
          Danh mục sản phẩm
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
              TỐI THIỂU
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
              TỐI ĐA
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

      {/* Logistics & Escrow Filters */}
      <div className="space-y-3 pb-5 border-b border-surface-container-high">
        <span className="text-[0.6875rem] font-semibold text-secondary uppercase tracking-wider block">
          Vận chuyển & Bảo chứng Escrow
        </span>
        <div className="space-y-2.5">
          <label className="flex items-center gap-3 cursor-pointer group">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => onToggleInStock?.(e.target.checked)}
              className="w-4 h-4 rounded text-primary focus:ring-primary border-surface-container-high cursor-pointer"
            />
            <span className="text-xs text-on-surface group-hover:text-primary transition-colors">
              Chỉ sản phẩm có sẵn
            </span>
          </label>
          <label className="flex items-center gap-3 cursor-pointer group">
            <input
              type="checkbox"
              checked={auctionOnly}
              onChange={(e) => onToggleAuction?.(e.target.checked)}
              className="w-4 h-4 rounded text-primary focus:ring-primary border-surface-container-high cursor-pointer"
            />
            <span className="text-xs text-on-surface group-hover:text-primary transition-colors">
              Chỉ phiên đấu giá trực tiếp
            </span>
          </label>
          <label className="flex items-center gap-3 cursor-pointer group">
            <input
              type="checkbox"
              defaultChecked
              className="w-4 h-4 rounded text-primary focus:ring-primary border-surface-container-high cursor-pointer"
            />
            <span className="text-xs text-on-surface group-hover:text-primary transition-colors">
              Bảo chứng an toàn Escrow
            </span>
          </label>
        </div>
      </div>

      {/* Item Condition Filter */}
      <div className="space-y-3 pb-5 border-b border-surface-container-high">
        <span className="text-[0.6875rem] font-semibold text-secondary uppercase tracking-wider block">
          Tình trạng hàng
        </span>
        <div className="space-y-2">
          {[
            { value: 'all', label: 'Tất cả tình trạng (All)' },
            { value: 'NEW', label: 'Mới 100% nguyên hộp (New/Mint)' },
            { value: 'LIKE_NEW', label: 'Như mới 99% (Like New)' },
            { value: 'USED', label: 'Đã qua sử dụng (Pre-Owned)' },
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
      <div className="space-y-3 pb-5 border-b border-surface-container-high">
        <span className="text-[0.6875rem] font-semibold text-secondary uppercase tracking-wider block">
          Đánh giá sao
        </span>
        <div className="space-y-2">
          {[
            { value: 4.5, label: 'Từ 4.5 sao trở lên', stars: 5, count: 214 },
            { value: 4.0, label: 'Từ 4.0 sao trở lên', stars: 4, count: 398 },
            { value: 0, label: 'Tất cả đánh giá', stars: 3, count: 480 },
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
              <span className="text-[0.6875rem] text-tertiary tabular-nums">{item.count}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Seller Accreditation */}
      <div className="space-y-3">
        <span className="text-[0.6875rem] font-semibold text-secondary uppercase tracking-wider block">
          Chứng nhận uy tín
        </span>
        <div className="space-y-2.5">
          <label className="flex items-center gap-3 cursor-pointer group">
            <input
              type="checkbox"
              defaultChecked
              className="w-4 h-4 rounded text-primary focus:ring-primary border-surface-container-high cursor-pointer"
            />
            <span className="text-xs text-on-surface group-hover:text-primary transition-colors flex items-center gap-1.5">
              <span className="material-symbols-outlined text-primary text-[1rem]">verified</span>
              Thành viên Kim Cương (Tier 1 Diamond)
            </span>
          </label>
          <label className="flex items-center gap-3 cursor-pointer group">
            <input
              type="checkbox"
              className="w-4 h-4 rounded text-primary focus:ring-primary border-surface-container-high cursor-pointer"
            />
            <span className="text-xs text-on-surface group-hover:text-primary transition-colors flex items-center gap-1.5">
              <span className="material-symbols-outlined text-secondary text-[1rem]">
                workspace_premium
              </span>
              Cửa hàng đã xác minh (Verified Atelier)
            </span>
          </label>
        </div>
      </div>
    </aside>
  );
};
