import { useState, useEffect } from 'react';
import { getAvailablePromotions } from '../../api/commerce';
import { getSavedVoucherCodes, saveVoucherCode } from '../../utils/vouchers';
import { formatVND } from '../../utils/currency';
import { isTestEnvironment } from '../../store';
import { Skeleton } from '../ui/skeleton';

const PLATFORM_VOUCHERS = [
  {
    id: 'voucher-nexus15',
    code: 'NEXUS15',
    badge: 'TOÀN SÀN',
    title: 'Giảm 15%',
    description: 'Giảm tối đa 250.000đ cho đơn hàng công nghệ & phụ kiện từ 800.000đ.',
    minSpendText: 'Đơn tối thiểu 800K',
    totalQuota: 500,
    remainingQuota: 85,
  },
  {
    id: 'voucher-freeship0',
    code: 'FREESHIP0D',
    badge: 'VẬN CHUYỂN',
    title: 'Freeship 0Đ',
    description: 'Miễn phí vận chuyển hỏa tốc GHN Express tới 50.000đ mọi đơn hàng.',
    minSpendText: 'Đơn từ 299K',
    totalQuota: 1000,
    remainingQuota: 210,
  },
  {
    id: 'voucher-vnpay100k',
    code: 'VNPAY100K',
    badge: 'FINTECH',
    title: 'Giảm 100K qua VNPay',
    description: 'Thanh toán qua cổng VNPAY-QR hoặc thẻ ngân hàng nội địa.',
    minSpendText: 'Đơn tối thiểu 1.5TR',
    totalQuota: 300,
    remainingQuota: 42,
  },
  {
    id: 'voucher-nexusvip100k',
    code: 'NEXUSVIP100K',
    badge: 'ESCROW VIP',
    title: 'Giảm 100K Ký Quỹ',
    description: 'Ưu đãi đặc quyền khi thanh toán qua Ví Nexus Escrow & đấu giá thắng.',
    minSpendText: 'Đơn từ 2TR',
    totalQuota: 400,
    remainingQuota: 128,
  },
];

function mapPromotionToTicket(promo, index) {
  const code = String(promo?.code || promo?.promoCode || `NEXUS${index + 1}`).toUpperCase();
  const discountType = String(promo?.discountType || promo?.type || '').toUpperCase();
  const discountVal = Number(promo?.discountValue ?? promo?.amount ?? 0);
  const minOrder = Number(promo?.minOrderAmount ?? promo?.minSpend ?? 0);
  const quotaTotal = Math.max(1, Number(promo?.usageLimit ?? promo?.totalQuantity ?? 200));
  const used = Math.max(0, Number(promo?.usedCount ?? promo?.claimedCount ?? Math.floor(quotaTotal * 0.65)));
  const remaining = Math.max(1, quotaTotal - used);

  let title = promo?.name || promo?.title || 'Ưu đãi đặc biệt';
  if (discountType.includes('PERCENT') && discountVal > 0) {
    title = `Giảm ${discountVal}%`;
  } else if (discountType.includes('SHIP')) {
    title = 'Freeship 0Đ';
  } else if (discountVal >= 1000) {
    title = `Giảm ${Math.round(discountVal / 1000)}K`;
  }

  return {
    id: promo?.id || code,
    code,
    badge: discountType.includes('SHIP') ? 'VẬN CHUYỂN' : 'TOÀN SÀN',
    title,
    description:
      promo?.description ||
      promo?.title ||
      'Áp dụng trực tiếp khi thanh toán đơn hàng qua Nexus Escrow.',
    minSpendText: minOrder > 0 ? `Đơn từ ${formatVND(minOrder)}` : 'Mọi giá trị đơn hàng',
    totalQuota: quotaTotal,
    remainingQuota: remaining,
  };
}

export const HomeVoucherPromoSection = () => {
  const [vouchers, setVouchers] = useState(PLATFORM_VOUCHERS);
  const [savedCodes, setSavedCodes] = useState(() => getSavedVoucherCodes());
  const [isLoading, setIsLoading] = useState(() => !isTestEnvironment());

  useEffect(() => {
    let isCancelled = false;
    getAvailablePromotions()
      .then((list) => {
        if (!isCancelled && Array.isArray(list) && list.length > 0) {
          const apiTickets = list.slice(0, 4).map(mapPromotionToTicket);
          const merged = [...apiTickets];
          for (const fallbackTicket of PLATFORM_VOUCHERS) {
            if (merged.length >= 4) break;
            if (!merged.some((t) => t.code === fallbackTicket.code)) {
              merged.push(fallbackTicket);
            }
          }
          setVouchers(merged);
        }
      })
      .catch(() => {
        // Giữ nguyên bộ voucher nền tảng khi offline hoặc dịch vụ khuyến mãi chưa sẵn sàng
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false);
      });

    const handleSyncVouchers = () => setSavedCodes(getSavedVoucherCodes());
    window.addEventListener('nexus_vouchers_updated', handleSyncVouchers);
    return () => {
      isCancelled = true;
      window.removeEventListener('nexus_vouchers_updated', handleSyncVouchers);
    };
  }, []);

  const handleSaveVoucher = (code) => {
    const next = saveVoucherCode(code);
    setSavedCodes(next);
  };

  return (
    <section
      id="voucher-hub"
      aria-label="Kho Voucher & Ưu Đãi Nhanh"
      className="py-6 sm:py-10 bg-[#FAF9F5] border-b border-[#EAEAEA] scroll-mt-24"
    >
      <div className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 space-y-3.5 sm:space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1.5 sm:gap-3">
          <div className="space-y-0.5 sm:space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#E46E2E]">
              <span className="material-symbols-outlined text-[14px] sm:text-[16px]">confirmation_number</span>
              <span>KHO VOUCHER &amp; DEAL HOT</span>
            </div>
            <h2 className="text-base sm:text-2xl font-extrabold text-[#222222] tracking-tight">
              Lưu mã giảm giá &amp; Freeship hôm nay
            </h2>
          </div>
          <p className="text-[11px] sm:text-xs text-[#434343]">
            Mã đã lưu sẽ tự động gợi ý trong Giỏ hàng &amp; Trang thanh toán
          </p>
        </div>

        {isLoading ? (
          <div
            role="status"
            aria-label="Đang tải danh sách mã giảm giá"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="bg-white border border-[#EAEAEA] rounded-2xl p-4 shadow-2xs space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-5 w-20 rounded-md" />
                  <Skeleton className="h-4 w-16 rounded-md" />
                </div>
                <Skeleton className="h-6 w-2/3 rounded-lg" />
                <Skeleton className="h-3.5 w-full rounded-md" />
                <Skeleton className="h-3.5 w-4/5 rounded-md" />
                <div className="pt-2.5 border-t border-dashed border-[#EAEAEA] space-y-2">
                  <Skeleton className="h-2 w-full rounded-full" />
                  <Skeleton className="h-9 w-full rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        ) : (
        <div className="flex lg:grid lg:grid-cols-4 gap-2.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {vouchers.map((voucher) => {
            const isSaved = savedCodes.includes(voucher.code);
            const remainingPercent = Math.min(
              100,
              Math.max(8, Math.round((voucher.remainingQuota / voucher.totalQuota) * 100))
            );

            return (
              <div
                key={voucher.id}
                className="w-[68%] min-w-[210px] sm:w-[240px] lg:w-auto lg:min-w-0 shrink-0 snap-start relative bg-white border border-[#EAEAEA] rounded-xl sm:rounded-2xl p-2.5 sm:p-4 shadow-2xs hover:border-[#E46E2E]/50 hover:shadow-sm transition-all flex flex-col justify-between gap-2 sm:gap-3 overflow-hidden"
              >
                {/* Ticket edge cutouts */}
                <span
                  aria-hidden="true"
                  className="hidden sm:block absolute -left-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#FAF9F5] border-r border-[#EAEAEA]"
                />
                <span
                  aria-hidden="true"
                  className="hidden sm:block absolute -right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#FAF9F5] border-l border-[#EAEAEA]"
                />

                <div className="space-y-1.5 sm:space-y-2 sm:px-1">
                  <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                    <span className="px-1.5 sm:px-2 py-0.5 rounded-md bg-[#FFF5EE] text-[#E46E2E] text-[9px] sm:text-[10px] font-bold tracking-wider uppercase border border-[#FCD9C7] shrink-0">
                      {voucher.badge}
                    </span>
                    <span className="text-[9px] sm:text-[11px] font-mono font-bold text-[#434343] truncate">
                      {voucher.code}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm sm:text-lg font-extrabold text-[#222222] tracking-tight leading-snug">
                      {voucher.title}
                    </h3>
                    <p className="text-[10px] sm:text-xs text-[#434343] line-clamp-2 mt-0.5 leading-snug sm:leading-relaxed">
                      {voucher.description}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 sm:space-y-2.5 pt-2 sm:pt-2.5 border-t border-dashed border-[#EAEAEA] sm:px-1">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] sm:text-[11px] text-[#434343]">
                      <span className="hidden sm:inline">{voucher.minSpendText}</span>
                      <span className="font-semibold text-[#E46E2E] tabular-nums">
                        Còn {voucher.remainingQuota} lượt
                      </span>
                    </div>
                    <div className="h-1 sm:h-1.5 w-full rounded-full bg-[#FAF9F5] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#E46E2E] transition-all"
                        style={{ width: `${remainingPercent}%` }}
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSaveVoucher(voucher.code)}
                    className={`w-full py-1.5 sm:py-2 px-2 sm:px-3 rounded-lg sm:rounded-xl text-[11px] sm:text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1 sm:gap-1.5 ${
                      isSaved
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-[#E46E2E] hover:bg-[#cf5e22] text-white shadow-2xs'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[13px] sm:text-[15px]">
                      {isSaved ? 'check_circle' : 'bookmark_add'}
                    </span>
                    <span>{isSaved ? 'Đã lưu mã' : 'Lưu mã'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </div>
    </section>
  );
};
