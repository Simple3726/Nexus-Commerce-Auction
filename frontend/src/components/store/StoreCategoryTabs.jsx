import { useState, useRef, useEffect, useMemo } from 'react';

/**
 * StoreCategoryTabs Component (Image 1 reference)
 * Horizontal tab navigation bar with:
 * - "Dạo"
 * - "TẤT CẢ SẢN PHẨM"
 * - Featured store categories: up to 4 direct category tabs
 * - Dropdown: "Thêm ▼" containing other categories
 * Synchronized with shadcn UI styling
 */
export const StoreCategoryTabs = ({
  activeTab = 'home', // 'home' | 'all'
  selectedCategoryId = null,
  onSelectTab,
  onSelectCategory,
  categories = [],
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, []);

  // Filter out 'all' category placeholder and split into visible (first 4) & more dropdown
  const categoryList = useMemo(() => {
    return categories.filter((c) => c.id !== 'all');
  }, [categories]);

  const visibleCategories = useMemo(() => categoryList.slice(0, 4), [categoryList]);
  const moreCategories = useMemo(() => categoryList.slice(4), [categoryList]);

  const normSelectedId = String(selectedCategoryId || '').trim().toLowerCase();

  const isMoreCategoryActive = useMemo(() => {
    if (activeTab !== 'all' || !normSelectedId) return false;
    return moreCategories.some(
      (c) =>
        String(c.id).trim().toLowerCase() === normSelectedId ||
        String(c.name).trim().toLowerCase() === normSelectedId ||
        (Array.isArray(c.children) &&
          c.children.some(
            (sub) =>
              String(sub.id).trim().toLowerCase() === normSelectedId ||
              String(sub.name).trim().toLowerCase() === normSelectedId
          ))
    );
  }, [activeTab, normSelectedId, moreCategories]);

  const handleTabClick = (tab) => {
    if (onSelectTab) {
      onSelectTab(tab);
    }
  };

  const handleCategoryClick = (catId) => {
    setIsDropdownOpen(false);
    if (onSelectCategory) {
      onSelectCategory(catId);
    }
  };

  return (
    <div className="bg-surface-container-lowest border-b border-surface-container-high mt-4 relative z-30">
      <div className="flex items-center justify-between">
        {/* Scrollable Category Tabs */}
        <nav
          aria-label="Điều hướng danh mục cửa hàng"
          className="flex items-center overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden text-sm font-medium text-secondary flex-1 min-w-0"
        >
          {/* Tab 1: Dạo */}
          <button
            type="button"
            onClick={() => handleTabClick('home')}
            className={`py-3.5 px-6 whitespace-nowrap cursor-pointer transition-colors relative font-semibold ${
              activeTab === 'home'
                ? 'text-primary'
                : 'text-secondary hover:text-primary'
            }`}
          >
            <span>Dạo</span>
            {activeTab === 'home' && (
              <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-primary" />
            )}
          </button>

          {/* Tab 2: TẤT CẢ SẢN PHẨM */}
          <button
            type="button"
            onClick={() => handleTabClick('all')}
            className={`py-3.5 px-6 whitespace-nowrap cursor-pointer transition-colors relative font-semibold uppercase ${
              activeTab === 'all' && !selectedCategoryId
                ? 'text-primary'
                : 'text-secondary hover:text-primary'
            }`}
          >
            <span>TẤT CẢ SẢN PHẨM</span>
            {activeTab === 'all' && !selectedCategoryId && (
              <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-primary" />
            )}
          </button>

          {/* Dynamic Category Quick Tabs */}
          {visibleCategories.map((cat) => {
            const isCatActive =
              activeTab === 'all' &&
              normSelectedId !== '' &&
              (String(cat.id).trim().toLowerCase() === normSelectedId ||
                String(cat.name).trim().toLowerCase() === normSelectedId ||
                (Array.isArray(cat.children) &&
                  cat.children.some(
                    (sub) =>
                      String(sub.id).trim().toLowerCase() === normSelectedId ||
                      String(sub.name).trim().toLowerCase() === normSelectedId
                  )));

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryClick(cat.id)}
                className={`py-3.5 px-5 whitespace-nowrap cursor-pointer transition-colors relative ${
                  isCatActive
                    ? 'text-primary font-semibold'
                    : 'text-secondary hover:text-primary'
                }`}
              >
                <span>{cat.name}</span>
                {isCatActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-primary" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Tab Dropdown: Thêm ▼ - Placed outside the overflow container so dropdown is never clipped */}
        {moreCategories.length > 0 && (
          <div className="relative shrink-0 border-l border-surface-container-high" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              className={`py-3.5 px-4 whitespace-nowrap cursor-pointer transition-colors relative flex items-center gap-1.5 text-sm font-medium ${
                isMoreCategoryActive
                  ? 'text-primary font-semibold'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              <span>Thêm</span>
              <span className="material-symbols-outlined text-[18px]">
                {isDropdownOpen ? 'arrow_drop_up' : 'arrow_drop_down'}
              </span>
              {isMoreCategoryActive && (
                <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-primary" />
              )}
            </button>

            {isDropdownOpen && (
              <div className="absolute right-0 top-full mt-1 z-50 w-64 max-h-96 overflow-y-auto bg-surface-container-lowest border border-surface-container-high shadow-2xl rounded-xl p-1.5 animate-fadeIn">
                <div className="px-3 py-1.5 text-[11px] font-bold text-tertiary uppercase tracking-wider border-b border-surface-container-high mb-1">
                  Danh mục khác
                </div>
                {moreCategories.map((cat) => {
                  const isCatSelected =
                    normSelectedId !== '' &&
                    (String(cat.id).trim().toLowerCase() === normSelectedId ||
                      String(cat.name).trim().toLowerCase() === normSelectedId);

                  return (
                    <div key={cat.id} className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => handleCategoryClick(cat.id)}
                        className={`w-full text-left px-3 py-2 text-xs transition-colors cursor-pointer flex items-center justify-between rounded-lg ${
                          isCatSelected
                            ? 'bg-primary/10 text-primary font-bold'
                            : 'text-secondary hover:bg-surface-container-low hover:text-primary'
                        }`}
                      >
                        <span className="truncate mr-2">{cat.name}</span>
                        {cat.count != null && (
                          <span className="text-[11px] text-tertiary shrink-0">({cat.count})</span>
                        )}
                      </button>

                      {/* Subcategories under parent in dropdown if any */}
                      {Array.isArray(cat.children) && cat.children.length > 0 && (
                        <div className="pl-3.5 ml-2 border-l border-surface-container-high space-y-0.5 mb-1">
                          {cat.children.map((sub) => {
                            const isSubSelected =
                              normSelectedId !== '' &&
                              (String(sub.id).trim().toLowerCase() === normSelectedId ||
                                String(sub.name).trim().toLowerCase() === normSelectedId);

                            return (
                              <button
                                key={sub.id}
                                type="button"
                                onClick={() => handleCategoryClick(sub.id)}
                                className={`w-full text-left px-2.5 py-1.5 text-[11px] transition-colors cursor-pointer flex items-center justify-between rounded-md ${
                                  isSubSelected
                                    ? 'bg-primary/10 text-primary font-semibold'
                                    : 'text-tertiary hover:bg-surface-container-low hover:text-primary'
                                }`}
                              >
                                <span className="truncate mr-2">{sub.name}</span>
                                {sub.count != null && (
                                  <span className="text-[10px] text-tertiary shrink-0">
                                    ({sub.count})
                                  </span>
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
            )}
          </div>
        )}
      </div>
    </div>
  );
};
