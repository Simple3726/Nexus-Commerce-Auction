import { useState } from 'react';
import { Card } from '../ui/card';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';

/**
 * StoreVouchersSection Component (Image 1 reference)
 * Displays store promotional discount vouchers:
 * - Scalloped coupon ticket styling using shadcn Card
 * - Title "Giảm 10%", condition "Đơn Tối Thiểu 100k₫ Giảm tối đa 15k₫"
 * - Quota badge "x10", "x3" using shadcn Badge
 * - Progress bar and expiry date
 * - Action button "Lưu" using shadcn Button
 */
export const StoreVouchersSection = ({ vouchers = [] }) => {
  const [savedVouchers, setSavedVouchers] = useState(new Set());
  const [toastMessage, setToastMessage] = useState(null);

  const handleSaveVoucher = (voucherId, code) => {
    setSavedVouchers((prev) => new Set([...prev, voucherId]));
    setToastMessage(`Đã lưu mã voucher ${code} vào ví của bạn!`);
    setTimeout(() => {
      setToastMessage(null);
    }, 2500);
  };

  if (!vouchers || vouchers.length === 0) {
    return null;
  }

  return (
    <Card className="bg-surface-container-lowest p-4 sm:p-5 rounded-xl border border-surface-container-high mt-4 relative shadow-xs">
      {toastMessage && (
        <div
          role="status"
          className="absolute top-3 right-4 z-20 bg-emerald-700 text-white text-xs px-3.5 py-1.5 rounded-full shadow-md"
        >
          {toastMessage}
        </div>
      )}

      <h2 className="text-sm sm:text-base font-bold text-on-surface tracking-wide uppercase mb-3 sm:mb-4">
        VOUCHER
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        {vouchers.map((voucher) => {
          const isSaved = savedVouchers.has(voucher.id);
          const hasProgress = voucher.usedPercent != null && voucher.usedPercent > 0;

          return (
            <div
              key={voucher.id}
              className="bg-brand-light/60 border border-brand/20 rounded-xl p-3.5 flex items-center justify-between relative shadow-2xs overflow-hidden"
            >
              {/* Quota Badge (x10, x3) at top-right */}
              {voucher.quotaBadge && (
                <Badge
                  variant="outline"
                  className="absolute top-2 right-2 text-[10px] font-bold text-secondary bg-surface-container-lowest/90 px-1.5 py-0 h-4 border-line/80"
                >
                  {voucher.quotaBadge}
                </Badge>
              )}

              {/* Left Details */}
              <div className="flex-1 pr-3">
                <div className="text-sm font-bold text-primary leading-tight">
                  {voucher.title}
                </div>
                <div className="text-[11px] text-secondary mt-1 leading-normal">
                  {voucher.subtitle}
                </div>

                {/* Progress bar or Expiry */}
                {hasProgress ? (
                  <div className="mt-2 space-y-1">
                    <div className="w-full bg-surface-container-high h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-primary h-full rounded-full transition-all duration-300"
                        style={{ width: `${voucher.usedPercent}%` }}
                      />
                    </div>
                    <div className="text-[10px] text-tertiary">
                      {voucher.progressText || `Đã dùng ${voucher.usedPercent}%, HSD: ${voucher.expiryDate}`}
                    </div>
                  </div>
                ) : (
                  <div className="text-[10px] text-tertiary mt-1.5">
                    HSD: {voucher.expiryDate || '30.11.2026'}
                  </div>
                )}
              </div>

              {/* Right Action: Lưu */}
              <div className="shrink-0 flex items-center pl-2 border-l border-dashed border-brand/25">
                <Button
                  type="button"
                  variant={isSaved ? 'secondary' : 'default'}
                  size="sm"
                  onClick={() => handleSaveVoucher(voucher.id, voucher.code)}
                  disabled={isSaved}
                  className={`px-3.5 py-1.5 h-8 rounded-lg text-xs font-semibold tracking-wide transition-all cursor-pointer ${
                    isSaved
                      ? 'opacity-70 cursor-not-allowed'
                      : 'bg-primary hover:bg-primary-container text-white shadow-2xs'
                  }`}
                >
                  {isSaved ? 'Đã lưu' : 'Lưu'}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
};
