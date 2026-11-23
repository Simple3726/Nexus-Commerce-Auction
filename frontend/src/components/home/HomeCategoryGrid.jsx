import { useState, useEffect } from 'react';
import { getCategories } from '../../api/catalog';
import { toCategoryPath } from '../../utils/productSlug';
import { Skeleton } from '../ui/skeleton';
import {
  useDispatch,
  useStore,
  isCacheFresh,
  isTestEnvironment,
  setHomeCategoryDepartmentsCache,
  CATEGORY_TTL_MS,
} from '../../store';

const DEFAULT_DEPARTMENTS = [
  {
    id: 'horology',
    title: 'Đồng hồ chế tác cao cấp',
    icon: 'watch',
    hasLiveAuction: true,
    path: '/products?category=cat_01',
  },
  {
    id: 'real-estate',
    title: 'Bất động sản hạng sang',
    icon: 'apartment',
    hasLiveAuction: true,
    path: '/real-estate',
  },
  {
    id: 'audiophile',
    title: 'Thiết bị âm thanh Hi-End',
    icon: 'headphones',
    hasLiveAuction: true,
    path: '/products?category=22222222-2222-4222-8222-222222222222',
  },
  {
    id: 'electronics',
    title: 'Điện tử & Công nghệ',
    icon: 'devices',
    hasLiveAuction: true,
    path: '/products',
  },
  {
    id: 'optics',
    title: 'Máy ảnh & Quang học',
    icon: 'photo_camera',
    hasLiveAuction: true,
    path: '/products',
  },
  {
    id: 'fashion',
    title: 'Thời trang & Phụ kiện',
    icon: 'checkroom',
    hasLiveAuction: false,
    path: '/products',
  },
  {
    id: 'home-living',
    title: 'Gia dụng & Nội thất',
    icon: 'chair',
    hasLiveAuction: false,
    path: '/products',
  },
  {
    id: 'vehicles',
    title: 'Xe cộ & Phương tiện',
    icon: 'directions_car',
    hasLiveAuction: true,
    path: '/auctions',
  },
  {
    id: 'fine-art',
    title: 'Nghệ thuật & Sưu tầm',
    icon: 'palette',
    hasLiveAuction: true,
    path: '/auctions',
  },
  {
    id: 'private-sales',
    title: 'Giao dịch kín VIP',
    icon: 'diamond',
    hasLiveAuction: false,
    path: '/private-sales',
  },
];

function resolveCategoryIcon(name = '', fallbackIcon = 'category') {
  const lower = String(name).toLowerCase();
  if (lower.includes('đồng hồ') || lower.includes('watch')) return 'watch';
  if (lower.includes('bất động sản') || lower.includes('nhà')) return 'apartment';
  if (lower.includes('âm thanh') || lower.includes('tai nghe') || lower.includes('audio')) return 'headphones';
  if (lower.includes('máy ảnh') || lower.includes('camera')) return 'photo_camera';
  if (lower.includes('điện tử') || lower.includes('bàn phím') || lower.includes('công nghệ')) return 'devices';
  if (lower.includes('thời trang') || lower.includes('đồ hiệu')) return 'checkroom';
  if (lower.includes('nhà cửa') || lower.includes('gia dụng')) return 'chair';
  if (lower.includes('xe') || lower.includes('ô tô')) return 'directions_car';
  if (lower.includes('nghệ thuật') || lower.includes('sưu tầm')) return 'palette';
  if (lower.includes('kín') || lower.includes('vip')) return 'diamond';
  return fallbackIcon;
}

export const HomeCategoryGrid = () => {
  const dispatch = useDispatch();
  const reduxStore = useStore();
  const cachedDepts = !isTestEnvironment()
    ? reduxStore?.getState()?.catalog?.homeCategoryDepartments
    : null;

  const [categories, setCategories] = useState(() =>
    Array.isArray(cachedDepts) && cachedDepts.length > 0 ? cachedDepts : DEFAULT_DEPARTMENTS
  );
  const [isLoading, setIsLoading] = useState(
    () => !isTestEnvironment() && !(Array.isArray(cachedDepts) && cachedDepts.length > 0)
  );

  useEffect(() => {
    let isCancelled = false;
    const catState = reduxStore?.getState()?.catalog;
    const isFresh =
      !isTestEnvironment() &&
      Array.isArray(catState?.homeCategoryDepartments) &&
      catState.homeCategoryDepartments.length > 0 &&
      isCacheFresh(catState?.homeCategoriesFetchedAt, CATEGORY_TTL_MS);

    if (isFresh) {
      return () => {
        isCancelled = true;
      };
    }

    const fetchCategories = async () => {
      try {
        const catRes = await getCategories({ scope: 'GLOBAL', limit: 100 });

        if (!isCancelled && catRes?.success && Array.isArray(catRes.data)) {
          const list = catRes.data.filter((c) => c.id !== 'all');
          if (list.length > 0) {
            const mapped = list.map((c, i) => {
              const fallback = DEFAULT_DEPARTMENTS[i % DEFAULT_DEPARTMENTS.length];
              return {
                id: c.id,
                title: c.name,
                icon: resolveCategoryIcon(c.name, fallback.icon),
                path: toCategoryPath(c.name || c.id),
              };
            });

            setCategories(mapped);
            dispatch(setHomeCategoryDepartmentsCache(mapped));
          }
        }
      } catch (err) {
        console.info('Category grid using default directory:', err?.message || err);
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    };

    fetchCategories();
    return () => {
      isCancelled = true;
    };
  }, [dispatch, reduxStore]);

  const navigate = (path) => {
    if (window.nexusNavigate) {
      window.nexusNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <section className="py-12 sm:py-14 bg-white border-b border-[#EAEAEA]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="space-y-1">
          <span className="text-xs font-bold text-[#E46E2E] tracking-widest uppercase block">
            Chuyên mục tuyển chọn
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#222222] tracking-tight">
            Khám phá theo Danh mục Sưu tầm
          </h2>
        </div>

        {/* Single-row horizontal scroll on mobile (no visible scrollbar), Multi-row Grid on >= sm */}
        {isLoading ? (
          <div
            role="status"
            aria-label="Đang tải danh mục sưu tầm"
            className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4"
          >
            {Array.from({ length: 10 }).map((_, idx) => (
              <div
                key={idx}
                className="bg-[#FAF9F5] border border-[#EAEAEA] rounded-2xl p-4 flex flex-col justify-between gap-3"
              >
                <Skeleton className="w-11 h-11 rounded-xl" />
                <div className="space-y-2">
                  <Skeleton className="h-4 w-4/5 rounded-md" />
                  <Skeleton className="h-3 w-1/2 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        ) : (
        <div className="flex sm:grid sm:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => navigate(cat.path)}
              className="group relative w-[46%] min-w-[155px] sm:w-auto sm:min-w-0 shrink-0 snap-start bg-[#FAF9F5] hover:bg-white border border-[#EAEAEA] hover:border-[#E46E2E] rounded-2xl p-3.5 sm:p-4 text-left transition-all duration-200 hover:shadow-md cursor-pointer flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-11 h-11 rounded-xl bg-white border border-[#EAEAEA] group-hover:border-[#E46E2E]/40 group-hover:bg-[#FFF5EE] text-[#222222] group-hover:text-[#E46E2E] flex items-center justify-center transition-colors shrink-0">
                  <span className="material-symbols-outlined text-[22px]">{cat.icon || 'category'}</span>
                </div>
              </div>

              <div className="space-y-1">
                <h3 className="text-sm font-bold text-[#222222] group-hover:text-[#E46E2E] transition-colors leading-snug line-clamp-2">
                  {cat.title}
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#434343] group-hover:text-[#222222]">
                  <span>Khám phá</span>
                  <span className="material-symbols-outlined text-[13px] group-hover:translate-x-0.5 transition-transform">
                    arrow_forward
                  </span>
                </span>
              </div>
            </button>
          ))}
        </div>
        )}
      </div>
    </section>
  );
};
