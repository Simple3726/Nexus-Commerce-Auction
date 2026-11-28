import { useState, useEffect } from 'react';
import { CatalogHeader } from '../../components/layout/CatalogHeader';
import { CatalogFooter } from '../../components/layout/CatalogFooter';
import { PrivateConciergeModal } from '../../components/privatesales/PrivateConciergeModal';
import { getProducts } from '../../api/catalog';
import {
  useDispatch,
  useStore,
  isCacheFresh,
  isTestEnvironment,
  setPrivateSaleLotsCache,
  CATALOG_TTL_MS,
} from '../../store';

const PRIVATE_SALES_LIMIT = 3;
const REAL_ESTATE_ROOT_CATEGORY_ID = '70000000-0000-0000-0000-000000000001';
const FALLBACK_LOT_IMAGE = '/placeholder-product.svg';

const extractItems = (res) =>
  res?.success && Array.isArray(res.data?.items) ? res.data.items : [];

const mergeUniqueLots = (collections, limit) => {
  const seen = new Set();
  const merged = [];
  for (const list of collections) {
    for (const item of list) {
      if (!item?.id || seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
      if (merged.length >= limit) return merged;
    }
  }
  return merged;
};

export const PrivateSalesPage = () => {
  const dispatch = useDispatch();
  const reduxStore = useStore();
  const cachedLots = !isTestEnvironment()
    ? reduxStore?.getState()?.catalog?.privateSaleLots
    : null;
  const hasCached = Array.isArray(cachedLots);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeLot, setActiveLot] = useState(null);
  const [lots, setLots] = useState(() => (hasCached ? cachedLots : []));
  const [isLoading, setIsLoading] = useState(() => !hasCached);

  useEffect(() => {
    let isCancelled = false;
    const catState = reduxStore?.getState()?.catalog;
    const isFresh =
      !isTestEnvironment() &&
      Array.isArray(catState?.privateSaleLots) &&
      isCacheFresh(catState?.privateSaleLotsFetchedAt, CATALOG_TTL_MS);

    if (isFresh) {
      return () => {
        isCancelled = true;
      };
    }

    const fetchLots = async () => {
      try {
        if (!hasCached) setIsLoading(true);

        // 1. Primary query: strictly filter PRIVATE_SALES domain assets
        const privateRes = await getProducts({
          domainType: 'PRIVATE_SALES',
          limit: PRIVATE_SALES_LIMIT,
        });
        const privateItems = extractItems(privateRes);
        let collected = mergeUniqueLots([privateItems], PRIVATE_SALES_LIMIT);

        // 2. Controlled fallback ONLY to Real Estate assets if PRIVATE_SALES has < 2 lots
        if (collected.length < 2) {
          const realEstateByCatRes = await getProducts({
            categoryId: REAL_ESTATE_ROOT_CATEGORY_ID,
            limit: PRIVATE_SALES_LIMIT,
          });
          collected = mergeUniqueLots(
            [collected, extractItems(realEstateByCatRes)],
            PRIVATE_SALES_LIMIT
          );
        }

        if (collected.length < 2) {
          const realEstateByDomainRes = await getProducts({
            domainType: 'REAL_ESTATE',
            limit: PRIVATE_SALES_LIMIT,
          });
          collected = mergeUniqueLots(
            [collected, extractItems(realEstateByDomainRes)],
            PRIVATE_SALES_LIMIT
          );
        }

        if (!isCancelled && collected.length > 0) {
          const mapped = collected.map((item) => {
            const rawPrice = Number(item.display_price || item.displayPrice || item.current_bid || 0);
            return {
              id: item.id,
              title: item.name,
              category: item.category?.name || 'Vật phẩm sưu tầm quý hiếm',
              priceFormatted:
                item.currency === 'VND' || !item.currency
                  ? `${rawPrice.toLocaleString('vi-VN')} ₫`
                  : `$${rawPrice.toLocaleString('en-US')}`,
              image:
                item.thumbnail ||
                item.primary_image_url ||
                item.primaryImageUrl ||
                FALLBACK_LOT_IMAGE,
              provenance: item.description || 'Đã kiểm định nguồn gốc độc lập • Hồ sơ bảo mật toàn diện',
              curatorNotes:
                item.long_description ||
                'Vật phẩm độc bản thuộc danh mục giao dịch kín dành riêng cho nhà sưu tầm cao cấp.',
              badge: 'GIAO DỊCH KÍN ĐỘC QUYỀN',
              location: item.warehouse || 'Kho bảo an NEXUS',
            };
          });
          setLots(mapped);
          dispatch(setPrivateSaleLotsCache({ mapped, rawItems: collected }));
        } else if (!isCancelled) {
          setLots([]);
        }
      } catch {
        if (!isCancelled && !hasCached) {
          setLots([]);
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    };

    fetchLots();
    return () => {
      isCancelled = true;
    };
  }, [dispatch, reduxStore, hasCached]);

  const handleOpenGeneralInquiry = () => {
    setActiveLot(null);
    setIsModalOpen(true);
  };

  const handleOpenLotInquiry = (lot) => {
    setActiveLot(lot);
    setIsModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-background text-on-surface antialiased flex flex-col selection:bg-primary-fixed selection:text-on-primary-fixed">
      {/* Top Navigation */}
      <CatalogHeader />

      <main className="flex-1">
        {/* VIP Hero Banner */}
        <section className="relative overflow-hidden bg-gradient-to-b from-stone-950 via-ink to-neutral-900 text-white pt-16 pb-20 sm:pt-24 sm:pb-28 border-b border-stone-800">
          <div className="absolute top-0 right-1/4 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-10 w-72 h-72 bg-primary/10 rounded-full blur-3xl pointer-events-none" />

          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-8 text-center max-w-4xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-amber-300 text-xs font-bold tracking-widest uppercase">
              <span className="material-symbols-outlined text-sm">lock</span>
              <span>GIAO DỊCH KÍN NEXUS • BẢO MẬT TUYỆT ĐỐI</span>
            </div>

            <div className="space-y-4">
              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.12]">
                Kiệt Tác Ngoài Thị Trường &{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-400 to-amber-100">
                  Giao Dịch Kín Đáo.
                </span>
              </h1>
              <p className="text-sm sm:text-base lg:text-lg text-stone-300 max-w-2xl mx-auto leading-relaxed font-normal">
                Dành riêng cho văn phòng gia đình, nhà sưu tầm đã xác thực và tài sản ủy thác tư nhân. Mọi giao dịch được thực hiện dưới thỏa thuận bảo mật nghiêm ngặt (NDA) và thanh toán qua ký quỹ đa chữ ký an toàn.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
              <button
                type="button"
                onClick={handleOpenGeneralInquiry}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-ink font-bold text-sm transition-all shadow-lg hover:shadow-xl cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">support_agent</span>
                <span>Liên hệ Chuyên viên Tư vấn Riêng</span>
              </button>

              <a
                href="#curated-lots"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-sm transition-all cursor-pointer"
              >
                <span>Khám phá Bộ sưu tập Giao dịch Kín</span>
                <span className="material-symbols-outlined text-[18px]">arrow_downward</span>
              </a>
            </div>

            {/* 4 Pillars of Discretion */}
            <div className="pt-8 border-t border-white/10 grid grid-cols-2 md:grid-cols-4 gap-6 text-left">
              <div className="space-y-1">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5 uppercase">
                  <span className="material-symbols-outlined text-sm">visibility_off</span>
                  Bảo mật danh tính
                </span>
                <p className="text-[11px] text-stone-400">
                  Danh tính bên mua và bên bán được bảo vệ tuyệt đối theo thỏa thuận không tiết lộ.
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5 uppercase">
                  <span className="material-symbols-outlined text-sm">encrypted</span>
                  Ký quỹ đa chữ ký
                </span>
                <p className="text-[11px] text-stone-400">
                  Khóa tài sản bằng ký quỹ thông minh, không bên nào có thể đơn phương can thiệp.
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5 uppercase">
                  <span className="material-symbols-outlined text-sm">domain_verification</span>
                  Đồng kiểm tại kho
                </span>
                <p className="text-[11px] text-stone-400">
                  Phòng kiểm định chuyên biệt tại Geneva, Zurich, Tokyo và TP. Hồ Chí Minh.
                </p>
              </div>

              <div className="space-y-1">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5 uppercase">
                  <span className="material-symbols-outlined text-sm">verified</span>
                  Chuyên viên riêng
                </span>
                <p className="text-[11px] text-stone-400">
                  Một đầu mối tư vấn trực tiếp trong toàn bộ quá trình thương thảo và bàn giao.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Curated Private Treaty Collection */}
        <section id="curated-lots" className="py-16 sm:py-24 bg-background">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface border border-line text-xs font-bold text-secondary uppercase tracking-wider">
                  <span className="w-2 h-2 rounded-full bg-amber-600"></span>
                  <span>DANH MỤC GIAO DỊCH HIỆN TẠI</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">
                  Tài Sản Quý Hiếm Thuộc Giao Dịch Kín
                </h2>
                <p className="text-sm text-secondary max-w-xl">
                  Các vật phẩm này không hiển thị trong các phiên đấu giá công khai. Để nhận hồ sơ kiểm định hoặc gửi đề xuất mua, vui lòng liên hệ phòng tư vấn riêng.
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenGeneralInquiry}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-primary hover:text-primary-hover transition-colors cursor-pointer self-start md:self-auto"
              >
                <span>Yêu cầu tìm kiếm theo đơn đặt hàng riêng →</span>
              </button>
            </div>

            {/* Grid of Private Treaty Cards or Loading / Empty */}
            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {[...Array(3)].map((_, i) => (
                  <div
                    key={i}
                    className="bg-white border border-line rounded-2xl p-6 space-y-4 animate-pulse h-96"
                  >
                    <div className="aspect-[4/3] bg-surface-container-high rounded-xl w-full" />
                    <div className="h-4 bg-surface-container-high rounded w-1/3" />
                    <div className="h-5 bg-surface-container-high rounded w-3/4" />
                  </div>
                ))}
              </div>
            ) : lots.length === 0 ? (
              <div className="py-20 text-center bg-surface-container-low border border-line rounded-3xl p-8 space-y-4">
                <span className="material-symbols-outlined text-4xl text-amber-500">lock</span>
                <h3 className="text-xl font-bold text-ink">Danh mục Giao dịch Kín đang được bảo mật</h3>
                <p className="text-sm text-secondary max-w-md mx-auto">
                  Hiện tại các vật phẩm giao dịch kín đang trong giai đoạn chuyển nhượng nội bộ. Quý khách có nhu cầu tìm kiếm tài sản sưu tầm đặc biệt vui lòng liên hệ chuyên viên tư vấn riêng.
                </p>
                <button
                  type="button"
                  onClick={handleOpenGeneralInquiry}
                  className="mt-2 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold transition-all shadow-md cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">support_agent</span>
                  <span>Liên hệ Chuyên viên Tư vấn Riêng</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {lots.map((lot) => (
                  <div
                    key={lot.id}
                    className="bg-white border border-line rounded-2xl overflow-hidden shadow-xs hover:shadow-xl transition-all duration-300 flex flex-col justify-between group"
                  >
                    {/* Image */}
                    <div className="relative aspect-[4/3] bg-surface-container-low overflow-hidden">
                      <img
                        src={lot.image}
                        alt={lot.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        loading="lazy"
                        decoding="async"
                      />
                      <div className="absolute top-3 left-3">
                        <span className="px-2.5 py-1 rounded-md bg-black/85 backdrop-blur-md text-amber-300 text-[10px] font-bold tracking-wider uppercase">
                          {lot.badge}
                        </span>
                      </div>
                      <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-md bg-white/90 backdrop-blur-md text-ink text-[11px] font-semibold flex items-center gap-1 shadow-2xs">
                        <span className="material-symbols-outlined text-[14px] text-secondary">
                          location_on
                        </span>
                        <span>{lot.location}</span>
                      </div>
                    </div>

                    {/* Body */}
                    <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                      <div className="space-y-2">
                        <span className="text-[11px] font-bold text-primary uppercase tracking-wider block">
                          {lot.category}
                        </span>
                        <h3 className="font-bold text-ink text-lg leading-snug line-clamp-2 group-hover:text-primary transition-colors">
                          {lot.title}
                        </h3>
                        <p className="text-xs text-secondary leading-relaxed line-clamp-2">
                          {lot.curatorNotes}
                        </p>
                      </div>

                      <div className="p-3.5 rounded-xl bg-surface border border-line text-xs space-y-1.5 text-secondary">
                        <div className="flex items-center gap-1 font-semibold text-ink">
                          <span className="material-symbols-outlined text-sm text-emerald-700">
                            verified
                          </span>
                          <span>Hồ sơ nguồn gốc & Kiểm định</span>
                        </div>
                        <p className="text-[11px] leading-tight text-muted line-clamp-2">
                          {lot.provenance}
                        </p>
                      </div>

                      {/* Pricing & Inquiry Action */}
                      <div className="pt-2 border-t border-line flex items-center justify-between gap-4">
                        <div>
                          <span className="text-[11px] text-secondary font-medium block">
                            Giá đề xuất giao dịch kín
                          </span>
                          <span className="text-lg font-extrabold text-ink font-mono">
                            {lot.priceFormatted}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenLotInquiry(lot)}
                          className="px-4 py-2.5 rounded-xl bg-ink hover:bg-black text-white text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5 shrink-0"
                        >
                          <span className="material-symbols-outlined text-[15px]">lock</span>
                          <span>Liên hệ bảo mật</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Advisory Consultation Banner */}
        <section className="py-14 bg-surface-container-low border-t border-line">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8">
            <div className="bg-white border border-line rounded-2xl p-8 sm:p-12 flex flex-col md:flex-row items-center justify-between gap-8 shadow-xs">
              <div className="space-y-2 max-w-xl text-center md:text-left">
                <span className="text-xs font-bold text-primary uppercase tracking-widest block">
                  ỦY THÁC TÌM KIẾM TƯ NHÂN
                </span>
                <h3 className="text-2xl font-bold text-ink tracking-tight">
                  Quý khách đang tìm kiếm một phiên bản quý hiếm hoặc tài sản kiến trúc độc bản?
                </h3>
                <p className="text-sm text-secondary leading-relaxed">
                  Các giám đốc tư vấn khách hàng cá nhân của chúng tôi thực hiện các ủy thác mua bảo mật cho nhà sưu tầm trên toàn thế giới mà không công khai danh tính.
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenGeneralInquiry}
                className="px-8 py-3.5 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs sm:text-sm font-bold transition-all shadow-md cursor-pointer shrink-0"
              >
                Đặt lịch tư vấn bảo mật
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Global Footer */}
      <CatalogFooter />

      {/* Interactive Concierge Modal */}
      <PrivateConciergeModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        selectedLot={activeLot}
      />
    </div>
  );
};

export default PrivateSalesPage;
