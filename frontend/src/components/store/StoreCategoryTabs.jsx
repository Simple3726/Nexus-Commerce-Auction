import { useState, useRef, useEffect } from 'react';

/**
 * StoreCategoryTabs Component (Image 1 reference)
 * Horizontal tab navigation bar with:
 * - "Dạo"
 * - "TẤT CẢ SẢN PHẨM"
 * - Featured store categories: "Switch", "Kit Bàn Phím", "Keycap", "Mod and Lube"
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

  // Split categories: first 4 visible directly, rest in "Thêm"
  const visibleCategories = categories.slice(1, 5);
  const moreCategories = categories.slice(5);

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
    <div className="bg-surface-container-lowest border-b border-surface-container-high mt-4">
      <nav
        aria-label="Điều hướng danh mục cửa hàng"
        className="flex items-center overflow-x-auto no-scrollbar text-sm font-medium text-secondary"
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
          const isCatActive = activeTab === 'all' && selectedCategoryId === cat.id;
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

        {/* Tab Dropdown: Thêm ▼ */}
        {moreCategories.length > 0 && (
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              className="py-3.5 px-5 whitespace-nowrap cursor-pointer transition-colors flex items-center gap-1 text-secondary hover:text-primary"
            >
              <span>Thêm</span>
              <span className="material-symbols-outlined text-[16px]">
                {isDropdownOpen ? 'arrow_drop_up' : 'arrow_drop_down'}
              </span>
            </button>

            {isDropdownOpen && (
              <div className="absolute left-0 top-full z-20 w-48 bg-surface-container-lowest border border-surface-container-high shadow-lg rounded-xl py-1.5 animate-fadeIn">
                {moreCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleCategoryClick(cat.id)}
                    className={`w-full text-left px-4 py-2 text-xs transition-colors cursor-pointer ${
                      selectedCategoryId === cat.id
                        ? 'bg-surface-container-low text-primary font-semibold'
                        : 'text-secondary hover:bg-surface-container-low hover:text-primary'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </nav>
    </div>
  );
};
