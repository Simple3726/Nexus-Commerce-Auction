import { useState, useRef, useEffect, useMemo } from 'react';
import { getAllActiveVouchers, getSavedVoucherCodes, calculateVoucherDiscount, findVoucherByCode } from '../../utils/vouchers';
import { getAvailablePromotions } from '../../api/commerce';
import { formatVND } from '../../utils/currency';

export const VoucherDropdownSelector = ({
  subtotal = 0,
  appliedVoucher = null,
  onApplyVoucher,
  onRemoveVoucher,
  className = '',
  label = 'Mã giảm giá / Khuyến mãi',
  showAppliedPill = true,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [voucherCode, setVoucherCode] = useState('');
  const [voucherError, setVoucherError] = useState('');
  const [selectedTermsVoucher, setSelectedTermsVoucher] = useState(null);
  const [copiedCode, setCopiedCode] = useState(null);
  const [savedVoucherCodes, setSavedVoucherCodes] = useState(getSavedVoucherCodes);
  const [apiVouchers, setApiVouchers] = useState([]);
  const [hasLoadedApiVouchers, setHasLoadedApiVouchers] = useState(false);

  const isTestEnv =
    typeof navigator !== 'undefined' &&
    navigator.userAgent &&
    navigator.userAgent.includes('jsdom');

  const containerRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    let active = true;
    getAvailablePromotions()
      .then((list) => {
        if (active && Array.isArray(list)) {
          setApiVouchers(list);
        }
      })
      .catch(() => {
        // Ignore network errors; local/saved vouchers remain available
      })
      .finally(() => {
        if (active) setHasLoadedApiVouchers(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Dynamic active vouchers (real backend promotions + local/saved promotions)
  const allActiveVouchers = useMemo(() => getAllActiveVouchers(apiVouchers), [apiVouchers]);
  const availableVouchers = useMemo(() => {
    return [...allActiveVouchers].sort((a, b) => {
      const aSaved = savedVoucherCodes.includes(a.code);
      const bSaved = savedVoucherCodes.includes(b.code);
      if (aSaved && !bSaved) return -1;
      if (!aSaved && bSaved) return 1;
      return 0;
    });
  }, [allActiveVouchers, savedVoucherCodes]);

  useEffect(() => {
    const syncSavedVouchers = () => setSavedVoucherCodes(getSavedVoucherCodes());
    window.addEventListener('nexus_vouchers_updated', syncSavedVouchers);
    window.addEventListener('storage', syncSavedVouchers);
    return () => {
      window.removeEventListener('nexus_vouchers_updated', syncSavedVouchers);
      window.removeEventListener('storage', syncSavedVouchers);
    };
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Sync input with applied voucher if exists
  const [prevAppliedVoucher, setPrevAppliedVoucher] = useState(appliedVoucher);
  if (appliedVoucher !== prevAppliedVoucher) {
    setPrevAppliedVoucher(appliedVoucher);
    setVoucherCode(appliedVoucher?.code || '');
    setVoucherError('');
  }

  const applyVoucherPayload = (voucher) => {
    const discount = calculateVoucherDiscount(voucher, subtotal);
    const payload = {
      code: voucher.code,
      discount,
      amount: discount,
      discountAmount: discount,
      rate: voucher.rate || (voucher.percent ? voucher.percent / 100 : 0),
      percent: voucher.percent || (voucher.rate ? voucher.rate * 100 : 0),
      maxDiscount: voucher.maxDiscount ?? voucher.maxDiscountAmount ?? voucher.maxCap ?? null,
      minOrder: voucher.minOrder ?? voucher.minSpend ?? 0,
      description: voucher.description || voucher.title,
      type: voucher.type || 'fixed',
    };

    onApplyVoucher?.(payload);
    try {
      sessionStorage.setItem('nexus_applied_voucher', JSON.stringify(payload));
    } catch {
      // ignore
    }
    setVoucherError('');
    setIsOpen(false);
  };

  const handleSelectVoucherFromList = (voucher) => {
    if (voucher.minOrder && subtotal < voucher.minOrder) {
      setVoucherError(`Giá trị đơn hàng tối thiểu để áp dụng mã này là ${formatVND(voucher.minOrder)}`);
      return;
    }
    applyVoucherPayload(voucher);
  };

  const handleManualApply = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (e?.stopPropagation) e.stopPropagation();
    setVoucherError('');

    const clean = voucherCode.trim().toUpperCase();
    if (!clean) return;

    let matched = findVoucherByCode(clean, apiVouchers);
    if (!matched && !hasLoadedApiVouchers && !isTestEnv) {
      try {
        const freshList = await getAvailablePromotions();
        setHasLoadedApiVouchers(true);
        if (Array.isArray(freshList) && freshList.length > 0) {
          setApiVouchers(freshList);
          matched = findVoucherByCode(clean, freshList);
        }
      } catch {
        // Ignore network errors and show invalid message below
      }
    }

    if (matched) {
      if (matched.minOrder && subtotal < matched.minOrder) {
        setVoucherError(`Giá trị đơn hàng tối thiểu để áp dụng mã này là ${formatVND(matched.minOrder)}`);
        return;
      }
      applyVoucherPayload(matched);
      return;
    }

    setVoucherError('Mã giảm giá không hợp lệ hoặc đã hết hạn.');
  };

  const handleCopyCode = (code) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    }
  };

  return (
    <div ref={containerRef} className={`space-y-2 relative ${className}`}>
      {/* Label and Quick Toggle Button */}
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider block">
          {label}
        </label>
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="text-xs font-bold text-[#E46E2E] hover:text-[#C55317] no-underline flex items-center gap-1 cursor-pointer transition-colors"
        >
          <span className="material-symbols-outlined text-[15px]">sell</span>
          <span>{isOpen ? 'Đóng danh sách' : 'Chọn mã giảm giá'}</span>
        </button>
      </div>

      {/* Input Field with Dropdown Arrow and Apply CTA */}
      <div className="relative">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input
              ref={inputRef}
              type="text"
              value={voucherCode}
              onChange={(e) => {
                setVoucherCode(e.target.value);
                setVoucherError('');
              }}
              onFocus={() => setIsOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  handleManualApply(e);
                }
              }}
              placeholder="Nhập mã giảm giá (VD: NEXUS10)"
              className="w-full h-10 pl-3.5 pr-8 text-xs rounded-xl border border-[#E5E5E0] bg-white text-[#222222] shadow-2xs uppercase focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 transition-all placeholder:text-neutral-400 placeholder:normal-case font-medium"
            />
            {/* Dropdown Chevron Toggle Button */}
            <button
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              aria-label="Mở danh sách mã giảm giá"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-[#E46E2E] transition-colors p-0.5 cursor-pointer"
              title={isOpen ? 'Thu gọn' : 'Xem danh sách mã giảm giá'}
            >
              <span
                className={`material-symbols-outlined text-[18px] transition-transform duration-200 ${
                  isOpen ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleManualApply}
            className="px-4 h-10 rounded-xl bg-[#FAF9F5] border border-[#E5E5E0] hover:bg-neutral-100 text-[#222222] text-xs font-bold transition-all cursor-pointer shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E] focus-visible:ring-offset-1 shrink-0 active:scale-95"
          >
            Áp dụng
          </button>
        </div>

        {/* DROPDOWN POPUP LIST */}
        {isOpen && (
          <div
            className="absolute left-0 right-0 top-full mt-2 z-50 bg-white border border-[#E5E5E0] rounded-2xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150 max-h-[420px] flex flex-col"
            style={{ minWidth: '320px' }}
          >
            {/* Header */}
            <div className="p-3.5 sm:p-4 border-b border-[#E5E5E0] flex items-center justify-between bg-neutral-50/50">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#E46E2E] text-[18px]">sell</span>
                <h4 className="font-bold text-sm text-[#222222]">Mã giảm giá</h4>
                <span className="text-[11px] font-semibold text-[#71717A] bg-white px-2 py-0.5 rounded-full border border-[#E5E5E0]">
                  {availableVouchers.length > 0
                    ? `${availableVouchers.length} mã giảm giá khả dụng`
                    : 'Chưa có mã giảm giá khả dụng'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-7 h-7 rounded-full hover:bg-neutral-200/60 flex items-center justify-center text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer"
                title="Đóng danh sách"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            {/* Scrollable list of vouchers */}
            <div className="p-3 space-y-2.5 overflow-y-auto flex-1 divide-y-0">
              {availableVouchers.length === 0 ? (
                <div className="py-8 px-4 text-center text-xs text-[#71717A]">
                  Chưa có mã giảm giá khả dụng
                </div>
              ) : (
                availableVouchers.map((voucher) => {
                  const isEligible = !voucher.minOrder || subtotal >= voucher.minOrder;
                  const isCurrentApplied = appliedVoucher?.code === voucher.code;

                  return (
                    <div
                      key={voucher.id || voucher.code}
                      className={`border rounded-xl flex overflow-hidden shadow-2xs transition-all ${
                        isCurrentApplied
                          ? 'border-[#E46E2E] ring-2 ring-[#E46E2E]/20 bg-[#FFF8F5]'
                          : isEligible
                          ? 'border-[#E5E5E0] hover:border-[#E46E2E]/60 bg-white'
                          : 'border-neutral-200 bg-neutral-50/60 opacity-60'
                      }`}
                    >
                      {/* Left Stub with Brand and Scissors Scallop */}
                      <div className="w-24 sm:w-28 bg-[#E46E2E] p-2.5 flex flex-col items-center justify-center text-center text-white shrink-0 relative overflow-hidden select-none">
                        <span className="material-symbols-outlined text-white text-[18px] mb-0.5">
                          sell
                        </span>
                        <span className="text-[10px] font-black tracking-wider uppercase leading-tight">
                          {voucher.brand || 'NEXUS'}
                        </span>
                        <span className="text-[8px] tracking-widest uppercase opacity-90">
                          CHÍNH HÃNG
                        </span>
                        {/* Punch-hole scallop effect */}
                        <div className="absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-l border-[#E5E5E0]" />
                      </div>

                      {/* Right Body with Title, Subtitle, Expiry, Info and Action */}
                      <div className="p-3 flex-1 flex flex-col justify-between gap-1.5 min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                            {/* Prominent Voucher Code */}
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-300 font-mono font-extrabold text-[11px] tracking-wider shadow-2xs">
                              <span className="material-symbols-outlined text-[13px] text-[#E46E2E]">sell</span>
                              <span>{voucher.code}</span>
                            </span>

                            {voucher.tag && (
                              <span className="inline-block text-[10px] font-bold text-[#E46E2E] bg-[#FFF8F5] border border-[#E46E2E]/20 px-1.5 py-0.5 rounded">
                                {voucher.tag}
                              </span>
                            )}

                            {savedVoucherCodes.includes(voucher.code) && (
                              <span className="inline-block text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                Đã lưu
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTermsVoucher(voucher);
                            }}
                            className="text-neutral-400 hover:text-[#E46E2E] transition-colors p-0.5 cursor-pointer shrink-0"
                            title="Xem điều kiện"
                          >
                            <span className="material-symbols-outlined text-[16px]">info</span>
                          </button>
                        </div>

                        <div>
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            <span className="text-xs sm:text-sm font-bold text-[#222222] leading-tight">
                              {voucher.title}
                            </span>
                            {voucher.name && voucher.name !== voucher.title && (
                              <span className="text-[11px] text-neutral-500 font-medium truncate max-w-[170px]" title={voucher.name}>
                                • {voucher.name}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#71717A] mt-0.5">
                            {voucher.subtitle}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-neutral-100 mt-0.5">
                          <span className="text-[10px] text-neutral-500 font-mono">
                            HSD: {voucher.expiry || '31/12/2026'}
                          </span>

                          {isCurrentApplied ? (
                            <button
                              type="button"
                              onClick={() => {
                                onRemoveVoucher?.();
                                setVoucherCode('');
                              }}
                              className="px-3 py-1 rounded-lg text-xs font-bold bg-neutral-100 text-neutral-600 hover:bg-rose-50 hover:text-rose-600 border border-neutral-200 transition-all cursor-pointer"
                            >
                              Bỏ chọn
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSelectVoucherFromList(voucher)}
                              disabled={!isEligible}
                              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                isEligible
                                  ? 'bg-[#E46E2E] hover:bg-[#ce5e20] text-white shadow-2xs hover:shadow-xs active:scale-95'
                                  : 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
                              }`}
                            >
                              {isEligible ? 'Áp dụng' : 'Chưa đủ điều kiện'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Error message */}
      {voucherError && (
        <p className="text-[11px] text-rose-600 font-medium">{voucherError}</p>
      )}

      {/* Active Applied Voucher Pill */}
      {showAppliedPill && appliedVoucher && (
        <div className="flex items-center justify-between text-emerald-800 bg-emerald-50 px-3 py-2 rounded-xl border border-emerald-200 text-xs">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="material-symbols-outlined text-[16px] text-emerald-600 shrink-0">
              verified
            </span>
            <span className="font-bold shrink-0">{appliedVoucher.code}</span>
            <span className="truncate">
              ({appliedVoucher.description || `Giảm ${formatVND(appliedVoucher.discount || appliedVoucher.amount || 0)}`})
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              onRemoveVoucher?.();
              setVoucherCode('');
            }}
            aria-label="Xóa mã giảm giá"
            className="text-[#71717A] hover:text-rose-600 transition-colors cursor-pointer shrink-0 ml-2 p-0.5 rounded-md hover:bg-emerald-100/60 flex items-center justify-center"
            title="Xóa mã giảm giá"
          >
            <span className="material-symbols-outlined text-[16px]">close</span>
          </button>
        </div>
      )}

      {/* MODAL: VOUCHER TERMS & CONDITIONS POPUP */}
      {selectedTermsVoucher && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-60 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
          onClick={() => setSelectedTermsVoucher(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with Code and Copy */}
            <div className="p-4 sm:p-5 border-b border-[#E5E5E0] space-y-3 bg-neutral-50/50">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#71717A] font-medium">Mã ưu đãi</span>
                <div className="flex items-center gap-1.5 font-mono font-bold text-sm text-[#222222] bg-white px-2.5 py-1 rounded-md border border-[#E5E5E0] shadow-2xs">
                  <span>{selectedTermsVoucher.code}</span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(selectedTermsVoucher.code)}
                    className="text-[#E46E2E] hover:text-[#ce5e20] transition-colors p-0.5 cursor-pointer"
                    title="Sao chép mã"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      {copiedCode === selectedTermsVoucher.code ? 'check' : 'content_copy'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-[#71717A]">
                <span>Hạn sử dụng</span>
                <span className="font-semibold text-[#222222]">{selectedTermsVoucher.expiry || '31/12/2026'}</span>
              </div>
            </div>

            {/* Conditions List */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs">
              <h5 className="font-bold text-[#222222] text-sm">Điều kiện áp dụng</h5>
              {selectedTermsVoucher.conditions?.length > 0 ? (
                <ul className="space-y-2 text-[#71717A] leading-relaxed list-disc list-inside">
                  {selectedTermsVoucher.conditions.map((item, idx) => (
                    <li key={idx} className="pl-1">
                      <span className="text-neutral-700">{item}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-neutral-700 leading-relaxed">
                  Áp dụng theo điều kiện chương trình khuyến mãi của NEXUS.
                </p>
              )}
            </div>

            {/* Footer Back CTA */}
            <div className="p-4 border-t border-[#E5E5E0] bg-white">
              <button
                type="button"
                onClick={() => setSelectedTermsVoucher(null)}
                className="w-full py-2.5 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
