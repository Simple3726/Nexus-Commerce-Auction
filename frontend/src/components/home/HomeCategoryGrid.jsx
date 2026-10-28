import { useState, useEffect } from 'react';
import { getCategories } from '../../api/catalog';

const isTestEnv =
  typeof navigator !== 'undefined' &&
  navigator.userAgent &&
  navigator.userAgent.includes('jsdom');

const CATEGORIES = [
  {
    id: 'horology',
    title: 'Haute Horology',
    subtitle: 'Valjoux, Patek Philippe, Rolex, Independent Master Chronos',
    lotCount: '52 Lots Available',
    image: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=800&q=80',
    path: '/products?category=cat_01',
  },
  {
    id: 'audiophile',
    title: 'Precision Audiophile',
    subtitle: 'Planar Magnetic, Vacuum Tube Amplifiers, Electrostatic Arrays',
    lotCount: '38 Items',
    image: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=800&q=80',
    path: '/products?category=22222222-2222-4222-8222-222222222222',
  },
  {
    id: 'real-estate',
    title: 'Luxury Real Estate',
    subtitle: 'Thao Dien Riverfront Mansions, Waterfront Penthouses',
    lotCount: '12 Exclusive Estates',
    image: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=800&q=80',
    path: '/real-estate',
  },
  {
    id: 'optics',
    title: 'Vintage Optics & Cameras',
    subtitle: 'Leica Rangefinders, Hasselblad 500C/M, Zeiss Glass',
    lotCount: '24 Rare Pieces',
    image: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80',
    path: '/products',
  },
  {
    id: 'jobs',
    title: 'Executive Careers',
    subtitle: 'Fintech Architects, Lead Horologists, Auction Directors',
    lotCount: '18 Open Roles',
    image: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=800&q=80',
    path: '/jobs',
  },
  {
    id: 'fine-art',
    title: 'Fine Art & Collectibles',
    subtitle: 'Rare Numismatics, Certified Lithographs, Archival Sculptures',
    lotCount: '31 Lots Cataloged',
    image: 'https://images.unsplash.com/photo-1579783902614-a3fb3927b675?auto=format&fit=crop&w=800&q=80',
    path: '/products',
  },
];

export const HomeCategoryGrid = () => {
  const [categories, setCategories] = useState(CATEGORIES);

  useEffect(() => {
    if (isTestEnv) return;

    let isCancelled = false;
    const fetchCategories = async () => {
      try {
        const res = await getCategories({ scope: 'GLOBAL' });
        if (!isCancelled && res?.success && Array.isArray(res.data)) {
          const list = res.data.filter((c) => c.id !== 'all').slice(0, 6);
          if (list.length > 0) {
            const mapped = list.map((c, i) => {
              const fallback = CATEGORIES[i] || CATEGORIES[0];
              return {
                id: c.id,
                title: c.name,
                subtitle: c.description || fallback.subtitle,
                lotCount: c.count ? `${c.count} Items` : fallback.lotCount,
                image: c.image_url || fallback.image,
                path: `/products?category=${c.id}`,
              };
            });
            setCategories(mapped);
          }
        }
      } catch (err) {
        console.info('Category grid fetch fallback to mock data:', err?.message || err);
      }
    };

    fetchCategories();
    return () => {
      isCancelled = true;
    };
  }, []);

  const navigate = (path) => {
    if (window.nexusNavigate) {
      window.nexusNavigate(path);
    } else {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <section className="py-16 sm:py-20 bg-surface-container-lowest border-b border-line">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Section Heading */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <span className="text-xs font-bold text-primary tracking-widest uppercase block">
              Curated Departments
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
              Explore by Collector Category
            </h2>
            <p className="text-sm text-secondary max-w-xl">
              Navigate verified collections organized by master discipline, authenticity standard, and asset class.
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/products')}
            className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:text-primary-hover transition-colors cursor-pointer self-start md:self-auto"
          >
            <span>Browse Full Directory</span>
            <span className="material-symbols-outlined text-base">arrow_forward</span>
          </button>
        </div>

        {/* 6 Category Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {categories.map((cat) => (
            <div
              key={cat.id}
              onClick={() => navigate(cat.path)}
              className="group relative rounded-2xl overflow-hidden aspect-[16/10] bg-ink cursor-pointer shadow-xs hover:shadow-xl transition-all duration-300"
            >
              {/* Background Photography with Gradient Overlay */}
              <img
                src={cat.image}
                alt={cat.title}
                className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700 opacity-70 group-hover:opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />

              {/* Badges & Content */}
              <div className="absolute inset-0 p-6 flex flex-col justify-between text-white z-10">
                <div className="flex justify-between items-start">
                  <span className="px-2.5 py-1 rounded-full bg-white/20 backdrop-blur-md text-[11px] font-semibold text-white">
                    {cat.lotCount}
                  </span>
                  <span className="w-8 h-8 rounded-full bg-white/10 group-hover:bg-primary group-hover:text-white backdrop-blur-md flex items-center justify-center transition-colors">
                    <span className="material-symbols-outlined text-base">arrow_outward</span>
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="text-xl font-extrabold tracking-tight group-hover:text-amber-300 transition-colors">
                    {cat.title}
                  </h3>
                  <p className="text-xs text-stone-300 line-clamp-1 font-normal">
                    {cat.subtitle}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
