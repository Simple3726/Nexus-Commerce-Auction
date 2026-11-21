import { useState, useEffect, useMemo } from 'react';
import { formatVND } from '../../utils/currency';
import { toProductPath } from '../../utils/productSlug';
import { getCartItemKey } from '../../utils/cart';
import { getAllActiveVouchers, calculateVoucherDiscount } from '../../utils/vouchers';
import { getAvailablePromotions } from '../../api/commerce';
import { resolveSellerInfo } from '../../utils/seller';
import { OutOfStockWatermark } from '../catalog/OutOfStockWatermark';

export const CartItemsList = ({
  items = [],
  stockByItemKey = {},
  storeNameBySellerId = {},
  selectedKeys = null,
  onToggleSelect,
  onToggleSelectAll,
  onToggleSelectStore,
  onUpdateQuantity,
  onRemoveItem,
  onRemoveSelected,
  onClearCart,
  appliedVouchersByStore = {},
  onApplyStoreVoucher,
  onRemoveStoreVoucher,
}) => {
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [openVoucherStoreKey, setOpenVoucherStoreKey] = useState(null);
  const [apiVouchers, setApiVouchers] = useState([]);

  useEffect(() => {
    let active = true;
    getAvailablePromotions()
      .then((list) => {
        if (active && Array.isArray(list)) {
          setApiVouchers(list);
        }
      })
      .catch(() => {
        // Ignore network errors; fallback to active stored vouchers
      });
    return () => {
      active = false;
    };
  }, []);

  const resolvedPurchaseSelectedKeys = Array.isArray(selectedKeys)
    ? selectedKeys
    : items.map((i) => getCartItemKey(i) || i.cartItemId || i.id);
  const allPurchaseSelected =
    items.length > 0 &&
    items.every((i) => {
      const k = getCartItemKey(i) || i.cartItemId || i.id;
      return resolvedPurchaseSelectedKeys.includes(k);
    });

  const handleToggleSelect = (itemKey) => {
    setSelectedIds((prev) =>
      prev.includes(itemKey)
        ? prev.filter((id) => id !== itemKey)
        : [...prev, itemKey]
    );
  };

  const handleToggleSelectAll = () => {
    if (selectedIds.length === items.length && items.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((i) => getCartItemKey(i) || i.cartItemId || i.id));
    }
  };

  const handleDeleteSelected = () => {
    if (selectedIds.length === 0) return;

    if (onRemoveSelected) {
      onRemoveSelected(selectedIds);
    } else if (onRemoveItem) {
      selectedIds.forEach((id) => onRemoveItem(id));
    } else if (onClearCart && selectedIds.length === items.length) {
      onClearCart();
    }

    setSelectedIds([]);
    setIsSelectMode(false);
  };

  const handleCancelSelectMode = () => {
    setIsSelectMode(false);
    setSelectedIds([]);
  };

  const storeGroups = useMemo(() => {
    const groupsMap = new Map();
    items.forEach((item) => {
      const sellerId = item?.sellerId ? String(item.sellerId) : '';
      const explicitStoreName =
        item?.storeName ||
        (sellerId && storeNameBySellerId[sellerId]) ||
        null;
      const resolved = resolveSellerInfo({
        seller_id: sellerId || undefined,
        storeName: explicitStoreName || undefined,
      });
      const storeName =
        explicitStoreName ||
        resolved?.name ||
        'Cửa hàng Nexus';
      const storeKey = sellerId || `store:${storeName.toLowerCase()}`;

      if (!groupsMap.has(storeKey)) {
        groupsMap.set(storeKey, {
          storeKey,
          sellerId: sellerId || null,
          storeName,
          items: [],
        });
      }
      groupsMap.get(storeKey).items.push(item);
    });
    return Array.from(groupsMap.values());
  }, [items, storeNameBySellerId]);

  const activeVouchers = useMemo(() => getAllActiveVouchers(apiVouchers), [apiVouchers]);

  return (
    <div className="bg-white border border-[#E5E5E0] rounded-2xl p-3.5 sm:p-6 lg:p-7 shadow-xs space-y-4 sm:space-y-6 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3.5 sm:pb-5 border-b border-[#E5E5E0] gap-2.5 sm:gap-3">
        <div className="flex items-center justify-between sm:justify-start gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center border border-[#E46E2E]/20 shrink-0">
              <span className="material-symbols-outlined text-[18px] sm:text-[20px]">shopping_bag</span>
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-bold text-[#222222] truncate">Danh sách sản phẩm trong giỏ</h2>
              <p className="hidden sm:block text-xs text-[#71717A]">
                Được kiểm định chính hãng và bảo vệ thanh toán ký quỹ.
              </p>
            </div>
          </div>
          <span className="text-[11px] sm:text-xs px-2 sm:px-2.5 py-0.5 rounded-full bg-[#FAF9F5] border border-[#E5E5E0] text-[#71717A] font-semibold shrink-0">
            {items.length} sản phẩm
          </span>
        </div>

        {/* Clear Cart / Selection Mode Actions */}
        {items.length > 0 && (
          <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3 flex-wrap">
            {!isSelectMode ? (
              <>
                {onToggleSelectAll && (
                  <label className="text-xs font-semibold text-[#222222] flex items-center gap-2 cursor-pointer py-1.5 px-2.5 rounded-lg hover:bg-neutral-100 select-none">
                    <input
                      type="checkbox"
                      checked={allPurchaseSelected}
                      onChange={onToggleSelectAll}
                      aria-label="Chọn tất cả sản phẩm để thanh toán"
                      className="w-4 h-4 rounded border-[#E5E5E0] text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E] cursor-pointer"
                    />
                    <span>Chọn tất cả ({resolvedPurchaseSelectedKeys.length}/{items.length})</span>
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsSelectMode(true);
                    setSelectedIds([]);
                  }}
                  className="text-xs font-semibold text-[#71717A] hover:text-rose-600 transition-colors flex items-center gap-1.5 cursor-pointer py-1.5 px-3 rounded-lg hover:bg-rose-50 border border-transparent hover:border-rose-200"
                >
                  <span className="material-symbols-outlined text-[16px]">delete_sweep</span>
                  <span>Xóa giỏ hàng</span>
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2 animate-fadeIn flex-wrap">
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="text-xs font-semibold text-[#71717A] hover:text-[#222222] transition-colors flex items-center gap-1.5 cursor-pointer py-1.5 px-2.5 rounded-lg hover:bg-neutral-100"
                >
                  <span
                    className={`w-4 h-4 rounded border flex items-center justify-center text-[12px] transition-colors ${
                      selectedIds.length === items.length && items.length > 0
                        ? 'bg-[#E46E2E] border-[#E46E2E] text-white'
                        : 'border-[#E5E5E0] bg-white text-transparent'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[12px]">check</span>
                  </span>
                  <span>Chọn tất cả</span>
                </button>

                <button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={handleDeleteSelected}
                  className="text-xs font-bold px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
                  aria-label={`Xóa mục đã chọn (${selectedIds.length})`}
                >
                  <span className="material-symbols-outlined text-[16px]">delete</span>
                  <span>Xóa ({selectedIds.length})</span>
                </button>

                <button
                  type="button"
                  onClick={handleCancelSelectMode}
                  className="text-xs font-semibold px-2.5 py-1.5 rounded-xl border border-[#E5E5E0] text-[#71717A] hover:text-[#222222] hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Store-grouped Items Stack */}
      <div className="space-y-5">
        {storeGroups.map((group) => {
          const groupItemKeys = group.items.map(
            (i) => getCartItemKey(i) || i.cartItemId || i.id
          );
          const isGroupAllSelected =
            groupItemKeys.length > 0 &&
            groupItemKeys.every((k) =>
              isSelectMode
                ? selectedIds.includes(k)
                : resolvedPurchaseSelectedKeys.includes(k)
            );
          const groupSelectedSubtotal = group.items.reduce((sum, item) => {
            const k = getCartItemKey(item) || item.cartItemId || item.id;
            if (!resolvedPurchaseSelectedKeys.includes(k)) return sum;
            return sum + (Number(item.price) || 0) * (Number(item.quantity) || 1);
          }, 0);
          const storeVouchers = activeVouchers.filter(
            (v) => !v.sellerId || !group.sellerId || String(v.sellerId) === String(group.sellerId)
          );
          const storeAppliedVoucher = appliedVouchersByStore[group.storeKey] || null;
          const storeDiscountAmount =
            storeAppliedVoucher && groupSelectedSubtotal > 0
              ? Math.min(
                  calculateVoucherDiscount(storeAppliedVoucher, groupSelectedSubtotal),
                  groupSelectedSubtotal
                )
              : 0;
          const isVoucherOpen = openVoucherStoreKey === group.storeKey;

          return (
            <section
              key={group.storeKey}
              aria-label={`Cửa hàng ${group.storeName}`}
              className="border border-[#E5E5E0] rounded-2xl overflow-hidden bg-white"
            >
              {/* Top: Store Header */}
              <div className="bg-[#FAF9F5] px-3 sm:px-4 py-2.5 sm:py-3 border-b border-[#E5E5E0] flex items-center justify-between gap-2 sm:gap-3 flex-wrap">
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={isGroupAllSelected}
                    onChange={() => {
                      if (isSelectMode) {
                        setSelectedIds((prev) => {
                          if (isGroupAllSelected) {
                            return prev.filter((id) => !groupItemKeys.includes(id));
                          }
                          return Array.from(new Set([...prev, ...groupItemKeys]));
                        });
                      } else if (onToggleSelectStore) {
                        onToggleSelectStore(groupItemKeys, !isGroupAllSelected);
                      }
                    }}
                    aria-label={`Chọn tất cả sản phẩm của ${group.storeName}`}
                    className="w-4 h-4 rounded border-[#E5E5E0] text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E] cursor-pointer shrink-0"
                  />
                  <span className="material-symbols-outlined text-[17px] sm:text-[18px] text-[#E46E2E] shrink-0" aria-hidden="true">
                    storefront
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-[#222222] truncate">
                    {group.storeName}
                  </span>
                </div>
                <span className="text-[11px] sm:text-xs font-semibold text-[#71717A] shrink-0">
                  {group.items.length} sản phẩm
                </span>
              </div>

              {/* Middle: Store Products */}
              <div className="divide-y divide-[#E5E5E0] px-2.5 sm:px-4">
                {group.items.map((item) => {
                  const itemKey = getCartItemKey(item) || item.cartItemId || item.id;
                  const isSelected = isSelectMode
                    ? selectedIds.includes(itemKey)
                    : resolvedPurchaseSelectedKeys.includes(itemKey);
                  const inv = stockByItemKey[itemKey];
                  const rawInvQty = inv?.quantity_available ?? inv?.available_quantity ?? inv?.quantity;
                  const hasLiveInvQty =
                    rawInvQty !== undefined && rawInvQty !== null && !isNaN(Number(rawInvQty));
                  const rawItemQty =
                    item.stock_quantity ??
                    item.stockQuantity ??
                    item.quantity_available ??
                    item.available_quantity ??
                    item.stock;
                  const hasItemQty =
                    rawItemQty !== undefined && rawItemQty !== null && !isNaN(Number(rawItemQty));
                  const rawAvailableStock = hasLiveInvQty
                    ? Number(rawInvQty)
                    : hasItemQty
                      ? Number(rawItemQty)
                      : null;
                  const isExplicitOutOfStock = Boolean(
                    item.isOutOfStock ||
                    item.status === 'OUT_OF_STOCK' ||
                    item.status === 'SOLD_OUT'
                  );
                  const isItemOutOfStock = Boolean(
                    isExplicitOutOfStock ||
                    (hasLiveInvQty
                      ? Number(rawInvQty) <= 0
                      : inv?.status === 'OUT_OF_STOCK' || (hasItemQty && Number(rawItemQty) <= 0))
                  );
                  const isLowStock =
                    !item.isAuction &&
                    !isItemOutOfStock &&
                    rawAvailableStock !== null &&
                    rawAvailableStock > 0 &&
                    rawAvailableStock <= 10;

                  return (
                    <div
                      key={itemKey}
                      aria-disabled={isItemOutOfStock && !isSelectMode ? 'true' : undefined}
                      className={`py-3.5 sm:py-5 flex flex-col sm:flex-row gap-2.5 sm:gap-4 items-start sm:items-center justify-between group rounded-xl px-1.5 sm:px-2.5 my-1 transition-colors ${
                        isItemOutOfStock
                          ? 'opacity-60 bg-neutral-100/70 border border-neutral-200'
                          : isSelected
                            ? 'bg-[#FFF8F5]/60 border border-[#E46E2E]/20'
                            : ''
                      }`}
                    >
                      {/* Left: Checkbox (always visible: delete mode or checkout selection) + Media & Meta */}
                      <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0 flex-1 w-full">
                        {/* Selection Tick Box */}
                        <div className="flex items-center shrink-0 pt-1 sm:pt-0">
                          <label className={`relative flex items-center p-0.5 ${isItemOutOfStock && !isSelectMode ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                            <input
                              type="checkbox"
                              checked={isItemOutOfStock && !isSelectMode ? false : isSelected}
                              disabled={isItemOutOfStock && !isSelectMode}
                              onChange={() => {
                                if (isSelectMode) {
                                  handleToggleSelect(itemKey);
                                } else if (onToggleSelect && !isItemOutOfStock) {
                                  onToggleSelect(itemKey);
                                }
                              }}
                              aria-label={`Chọn ${item.name}`}
                              className="w-4 h-4 sm:w-5 sm:h-5 rounded-md border-[#E5E5E0] text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                            />
                          </label>
                        </div>

                        <div className="w-16 h-16 sm:w-24 sm:h-24 rounded-xl bg-[#FAF9F5] border border-[#E5E5E0] overflow-hidden shrink-0 relative">
                          <img
                            loading="lazy"
                            decoding="async"
                            src={item.thumbnail || '/placeholder-product.svg'}
                            alt={item.name}
                            className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                            onError={(e) => {
                              const placeholder = '/placeholder-product.svg';
                              if (!e.target.src.endsWith(placeholder)) {
                                e.target.src = placeholder;
                              }
                            }}
                          />
                          <span
                            className={`absolute top-1 left-1 sm:top-1.5 sm:left-1.5 z-20 text-[8px] sm:text-[9px] font-bold px-1 sm:px-1.5 py-0.5 rounded ${
                              item.isAuction
                                ? 'bg-[#E46E2E] text-white'
                                : 'bg-[#222222] text-white'
                            }`}
                          >
                            {item.badge || (item.isAuction ? 'THẮNG ĐẤU GIÁ' : 'MUA NGAY')}
                          </span>
                          {isItemOutOfStock && <OutOfStockWatermark size="sm" />}
                        </div>

                        <div className="space-y-1 min-w-0 flex-1">
                          <a
                            href={toProductPath(item.name, item.id)}
                            className="text-xs sm:text-base font-bold text-[#222222] hover:text-[#E46E2E] transition-colors cursor-pointer block line-clamp-2 sm:truncate leading-snug"
                          >
                            {item.name}
                          </a>
                          <p className="text-[11px] sm:text-xs text-[#71717A] leading-snug truncate">
                            {item.variantDescription || `Mã SKU: ${item.sku || 'NX-ITEM-01'}`}
                          </p>

                          <div className="flex items-center gap-1.5 sm:gap-2 pt-0.5 flex-wrap">
                            {item.isAuction ? (
                              <>
                                <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-[#E46E2E] bg-[#FFF8F5] px-2 py-0.5 rounded-full border border-[#E46E2E]/30">
                                  <span className="material-symbols-outlined text-[13px] sm:text-[14px]">lock</span>
                                  Vận chuyển qua kho ký quỹ
                                </span>
                                <span className="text-[10px] sm:text-[11px] text-[#71717A]">
                                  Kết thúc đấu giá: {item.hammerDate || '14/11'}
                                </span>
                              </>
                            ) : isItemOutOfStock ? (
                              <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                                Hết hàng
                              </span>
                            ) : isLowStock ? (
                              <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                                Chỉ còn {rawAvailableStock} sản phẩm
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                                Sẵn hàng tại kho trung tâm (Giao trong 24h)
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right / Bottom on Mobile: Quantity Stepper & Line Price */}
                      <div className="flex items-center justify-between w-full sm:w-auto sm:justify-end gap-3 sm:gap-6 pl-6 sm:pl-0 pt-1.5 sm:pt-0 shrink-0">
                        {item.isAuction ? (
                          <div className="text-center px-2.5 sm:px-3 py-1 sm:py-1.5 bg-[#FAF9F5] border border-[#E5E5E0] rounded-xl">
                            <span className="text-[11px] sm:text-xs font-semibold text-[#71717A]">SL lô: {item.quantity}</span>
                          </div>
                        ) : (
                          <div
                            className={`flex items-center border border-[#E5E5E0] rounded-xl bg-white shadow-2xs overflow-hidden ${
                              isItemOutOfStock ? 'opacity-50 pointer-events-none bg-neutral-100' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity?.(itemKey, Math.max(1, item.quantity - 1))}
                              disabled={isItemOutOfStock || item.quantity <= 1}
                              className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center text-[#71717A] hover:text-[#222222] font-semibold hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
                            >
                              −
                            </button>
                            <span className="w-8 sm:w-10 text-center text-xs font-bold text-[#222222] tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              disabled={isItemOutOfStock || (rawAvailableStock !== null && item.quantity >= rawAvailableStock)}
                              onClick={() => onUpdateQuantity?.(itemKey, item.quantity + 1)}
                              className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center text-[#71717A] hover:text-[#222222] font-semibold hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
                            >
                              +
                            </button>
                          </div>
                        )}

                        <div className="text-right shrink-0 sm:min-w-[90px]">
                          <div className="text-sm sm:text-lg font-bold text-[#E46E2E] sm:text-[#222222] tabular-nums">
                            {formatVND(item.price)}
                          </div>
                          {item.isAuction && (
                            <span className="text-[10px] sm:text-[11px] font-semibold text-[#71717A] block mt-0.5">
                              Tổng giá thắng thầu
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bottom: Store Voucher Trigger, Discount Amount & Expandable List */}
              <div className="border-t border-[#E5E5E0] bg-[#FAF9F5]/70 px-4 py-3">
                <button
                  type="button"
                  onClick={() =>
                    setOpenVoucherStoreKey((prev) =>
                      prev === group.storeKey ? null : group.storeKey
                    )
                  }
                  aria-expanded={isVoucherOpen}
                  className="w-full flex items-center justify-between gap-3 text-xs cursor-pointer group/voucher"
                >
                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
                    <span className="material-symbols-outlined text-[17px] text-[#E46E2E] shrink-0" aria-hidden="true">
                      sell
                    </span>
                    <span className="font-bold text-[#222222] group-hover/voucher:text-[#E46E2E] transition-colors truncate min-w-0">
                      Voucher của {group.storeName}
                    </span>
                    {storeAppliedVoucher && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px] shrink-0 tabular-nums">
                        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                          confirmation_number
                        </span>
                        <span>Đã giảm -{formatVND(storeDiscountAmount)}</span>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 text-[#E46E2E] font-semibold shrink-0 whitespace-nowrap">
                    <span>{isVoucherOpen ? 'Ẩn voucher' : 'Chọn voucher'}</span>
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {isVoucherOpen ? 'expand_less' : 'expand_more'}
                    </span>
                  </div>
                </button>

                {isVoucherOpen && (
                  <div className="mt-3 pt-3 border-t border-[#E5E5E0] space-y-2">
                    {storeVouchers.length === 0 ? (
                      <p className="text-xs text-[#71717A] py-2">
                        Hiện chưa có voucher khả dụng cho cửa hàng này.
                      </p>
                    ) : (
                      storeVouchers.map((v) => {
                        const isApplied = storeAppliedVoucher?.code === v.code;
                        const minOrder = Number(v.minOrder || 0);
                        const isEligible = groupSelectedSubtotal >= minOrder;
                        const previewDiscount = isEligible
                          ? calculateVoucherDiscount(v, groupSelectedSubtotal)
                          : 0;

                        return (
                          <div
                            key={v.code}
                            className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors bg-white ${
                              isApplied
                                ? 'border-[#E46E2E] bg-[#FFF8F5]/60'
                                : 'border-[#E5E5E0] hover:border-[#E46E2E]/40'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-extrabold text-[#E46E2E]">
                                  {v.code}
                                </span>
                                <span className="text-xs font-semibold text-[#222222] truncate">
                                  {v.title || v.description}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#71717A] mt-0.5">
                                {minOrder > 0
                                  ? `Đơn tối thiểu ${formatVND(minOrder)}`
                                  : 'Áp dụng cho mọi đơn hàng'}
                                {isEligible && previewDiscount > 0
                                  ? ` • Giảm ${formatVND(previewDiscount)}`
                                  : !isEligible
                                    ? ` • Cần thêm ${formatVND(minOrder - groupSelectedSubtotal)}`
                                    : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={!isEligible && !isApplied}
                              onClick={() => {
                                if (isApplied) {
                                  onRemoveStoreVoucher?.(group.storeKey);
                                } else {
                                  onApplyStoreVoucher?.(group.storeKey, v);
                                }
                              }}
                              className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                                isApplied
                                  ? 'bg-neutral-100 text-[#222222] hover:bg-neutral-200'
                                  : 'bg-[#E46E2E] hover:bg-[#ce5e20] text-white'
                              }`}
                            >
                              {isApplied ? 'Bỏ chọn' : 'Áp dụng'}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </section>
          );
        })}

        {items.length === 0 && (
          <div className="py-12 text-center space-y-2">
            <span className="material-symbols-outlined text-4xl text-[#71717A]">
              shopping_bag
            </span>
            <p className="text-sm font-semibold text-[#222222]">Giỏ hàng của bạn đang trống.</p>
            <a
              href="/products"
              className="text-xs font-semibold text-[#E46E2E] hover:underline inline-block pt-1"
            >
              Khám phá sản phẩm mua ngay →
            </a>
          </div>
        )}
      </div>
    </div>
  );
};

export default CartItemsList;
