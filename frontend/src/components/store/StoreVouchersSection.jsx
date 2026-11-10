import { useState } from 'react';
import { Card } from '../ui/card';
import { Button } from '../ui/button';

const DEFAULT_STORE_VOUCHERS = [
  {
    id: 'voucher-store-1',
    code: 'STORE10K',
    title: 'Giảm 10%',
    subtitle: 'Đơn Tối Thiểu 100k₫ Giảm tối đa 15k₫',
    quotaBadge: 'x10',
    usedPercent: 98,
    progressText: 'Đã dùng 98%, HSD: 30.11.2026',
    expiryDate: '30.11.2026',
  },
  {
    id: 'voucher-store-2',
    code: 'STOREX3',
    title: 'Giảm 10%',
    subtitle: 'Đơn Tối Thiểu 100k₫ Giảm tối đa 15k₫',
    quotaBadge: 'x3',
    usedPercent: 0,
    expiryDate: '30.11.2026',
  },
];

/**
 * StoreVouchersSection Component (Image reference)
 * Displays store promotional discount vouchers right above "GỢI Ý CHO BẠN":
 * - Scalloped coupon ticket styling with pink background (#fff5f5)
 * - Title "Giảm 10%", condition "Đơn Tối Thiểu 100k₫ Giảm tối đa 15k₫"
 * - Quota badge "x10", "x3"
 * - Progress bar and expiry date
 * - Action button "Lưu" (Saved / Save)
 */
export const StoreVouchersSection = ({ vouchers = [] }) => {
  const [savedVouchers, setSavedVouchers] = useState(new Set());
  const [toastMessage, setToastMessage] = useState(null);

  const displayVouchers = vouchers && vouchers.length > 0 ? vouchers : DEFAULT_STORE_VOUCHERS;

  const handleSaveVoucher = (voucherId, code) => {
    setSavedVouchers((prev) => new Set([...prev, voucherId]));
    setToastMessage(`Đã lưu mã voucher ${code || 'khuyến mãi'} vào ví của bạn!`);
    setTimeout(() => {
      setToastMessage(null);
    }, 2500);
  };

  return (
    <Card className="bg-white p-4 sm:p-5 rounded-lg border border-neutral-200 mt-4 relative shadow-2xs">
      {toastMessage && (
        <div
          role="status"
          className="absolute top-3 right-4 z-20 bg-emerald-700 text-white text-xs px-3.5 py-1.5 rounded-full shadow-md animate-fadeIn"
        >
          {toastMessage}
        </div>
      )}

      <h2 className="text-xs sm:text-sm font-bold text-neutral-800 tracking-wide uppercase mb-3 sm:mb-4">
        VOUCHER
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        {displayVouchers.map((voucher) => {
          const isSaved = savedVouchers.has(voucher.id);
          const hasProgress = voucher.usedPercent != null && voucher.usedPercent > 0;

          return (
            <div
              key={voucher.id}
              className="bg-[#fff5f5] border border-[#fddcd2] rounded-md p-3 sm:p-3.5 flex items-center justify-between relative shadow-2xs overflow-hidden"
            >
              {/* Quota Badge (x10, x3) at top-right */}
              {voucher.quotaBadge && (
                <div className="absolute top-1.5 right-2 text-[11px] font-bold text-neutral-400 bg-white/80 px-1 rounded-xs">
                  {voucher.quotaBadge}
                </div>
              )}

              {/* Left Details */}
              <div className="flex-1 pr-3">
                <div className="text-sm font-bold text-[#ee4d2d] leading-tight">
                  {voucher.title}
                </div>
                <div className="text-[11px] text-neutral-600 mt-1 leading-normal">
                  {voucher.subtitle}
                </div>

                {/* Progress bar or Expiry */}
                {hasProgress ? (
                  <div className="mt-2 space-y-1">
                    <div className="w-full bg-neutral-200 h-1 rounded-full overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-orange-500 to-[#ee4d2d] h-full rounded-full transition-all duration-300"
                        style={{ width: `${voucher.usedPercent}%` }}
                      />
                    </div>
                    <div className="text-[10px] text-neutral-500">
                      {voucher.progressText || `Đã dùng ${voucher.usedPercent}%, HSD: ${voucher.expiryDate}`}
                    </div>
                  </div>
                ) : (
                  <div className="text-[10px] text-neutral-500 mt-1.5">
                    HSD: {voucher.expiryDate || '30.11.2026'}
                  </div>
                )}
              </div>

              {/* Right Action: Lưu */}
              <div className="shrink-0 flex items-center pl-2.5 border-l border-dashed border-[#fddcd2]">
                <Button
                  type="button"
                  variant={isSaved ? 'secondary' : 'default'}
                  size="sm"
                  onClick={() => handleSaveVoucher(voucher.id, voucher.code)}
                  disabled={isSaved}
                  className={`px-3.5 py-1.5 h-7.5 rounded-xs text-xs font-semibold tracking-wide transition-all cursor-pointer ${
                    isSaved
                      ? 'bg-neutral-300 text-neutral-600 cursor-not-allowed'
                      : 'bg-[#ee4d2d] hover:bg-[#d83f20] text-white shadow-2xs'
                  }`}
                >
                  {isSaved ? 'Đã Lưu' : 'Lưu'}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
};
