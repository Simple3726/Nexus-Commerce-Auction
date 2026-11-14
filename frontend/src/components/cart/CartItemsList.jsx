import { useState } from 'react';
import { formatVND } from '../../utils/currency';
import { toProductPath } from '../../utils/productSlug';
import { getCartItemKey } from '../../utils/cart';
import { OutOfStockWatermark } from '../catalog/OutOfStockWatermark';

export const CartItemsList = ({
  items = [],
  stockByItemKey = {},
  selectedKeys = null,
  onToggleSelect,
  onToggleSelectAll,
  onUpdateQuantity,
  onRemoveItem,
  onRemoveSelected,
  onClearCart,
}) => {
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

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

  return (
    <div className="bg-white border border-[#E5E5E0] rounded-2xl p-6 sm:p-7 shadow-xs space-y-6 font-sans">
      {/* Header */}
      <div className="flex items-center justify-between pb-5 border-b border-[#E5E5E0] flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#FFF8F5] text-[#E46E2E] flex items-center justify-center border border-[#E46E2E]/20">
            <span className="material-symbols-outlined text-[20px]">shopping_bag</span>
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#222222]">Danh sách sản phẩm trong giỏ</h2>
            <p className="text-xs text-[#71717A]">
              Được kiểm định chính hãng và bảo vệ thanh toán ký quỹ.
            </p>
          </div>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#FAF9F5] border border-[#E5E5E0] text-[#71717A] font-semibold">
            {items.length} sản phẩm
          </span>
        </div>

        {/* Clear Cart / Selection Mode Actions */}
        {items.length > 0 && (
          <div className="flex items-center gap-3 flex-wrap">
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

      {/* Items Stack */}
      <div className="divide-y divide-[#E5E5E0]">
        {items.map((item) => {
          const itemKey = getCartItemKey(item) || item.cartItemId || item.id;
          const isSelected = isSelectMode
            ? selectedIds.includes(itemKey)
            : resolvedPurchaseSelectedKeys.includes(itemKey);
          const inv = stockByItemKey[itemKey];
          const invQty = inv?.quantity_available ?? inv?.available_quantity ?? inv?.quantity;
          const itemQty = item.quantity_available ?? item.available_quantity ?? item.stock;
          const isItemOutOfStock = Boolean(
            item.isOutOfStock ||
            item.status === 'OUT_OF_STOCK' ||
            (typeof itemQty === 'number' && itemQty <= 0) ||
            inv?.status === 'OUT_OF_STOCK' ||
            (typeof invQty === 'number' && invQty <= 0)
          );

          return (
            <div
              key={itemKey}
              className={`py-5 first:pt-2 last:pb-2 flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between group rounded-xl px-2.5 transition-colors ${
                isSelected ? 'bg-[#FFF8F5]/60 border border-[#E46E2E]/20' : ''
              }`}
            >
              {/* Left: Checkbox (always visible: delete mode or checkout selection) + Media & Meta */}
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {/* Selection Tick Box */}
                <div className="flex items-center shrink-0">
                  <label className="relative flex items-center cursor-pointer p-0.5">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => {
                        if (isSelectMode) {
                          handleToggleSelect(itemKey);
                        } else if (onToggleSelect) {
                          onToggleSelect(itemKey);
                        }
                      }}
                      aria-label={`Chọn ${item.name}`}
                      className="w-5 h-5 rounded-md border-[#E5E5E0] text-[#E46E2E] focus:ring-[#E46E2E] accent-[#E46E2E] cursor-pointer"
                    />
                  </label>
                </div>

                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-[#FAF9F5] border border-[#E5E5E0] overflow-hidden shrink-0 relative">
                  <img
                    src={item.thumbnail || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80'}
                    alt={item.name}
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                    onError={(e) => {
                      const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';
                      if (e.target.src !== placeholder) {
                        e.target.src = placeholder;
                      }
                    }}
                  />
                  <span
                    className={`absolute top-1.5 left-1.5 z-20 text-[9px] font-bold px-1.5 py-0.5 rounded ${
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
                    className="text-sm sm:text-base font-bold text-[#222222] hover:text-[#E46E2E] transition-colors cursor-pointer block truncate"
                  >
                    {item.name}
                  </a>
                  <p className="text-xs text-[#71717A] leading-relaxed truncate">
                    {item.variantDescription || `Mã SKU: ${item.sku || 'NX-ITEM-01'}`}
                  </p>

                  <div className="flex items-center gap-2 pt-0.5 flex-wrap">
                    {item.isAuction ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#E46E2E] bg-[#FFF8F5] px-2.5 py-0.5 rounded-full border border-[#E46E2E]/30">
                          <span className="material-symbols-outlined text-[14px]">lock</span>
                          Vận chuyển qua kho ký quỹ
                        </span>
                        <span className="text-[11px] text-[#71717A]">
                          Kết thúc đấu giá: {item.hammerDate || '14/11'}
                        </span>
                      </>
                    ) : isItemOutOfStock ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                        Hết hàng
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                        Sẵn hàng tại kho trung tâm (Giao trong 24h)
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Right: Quantity Stepper & Line Price */}
              <div className="flex items-center justify-between w-full sm:w-auto sm:justify-end gap-6 pt-2 sm:pt-0 shrink-0">
                {item.isAuction ? (
                  <div className="text-center px-3 py-1.5 bg-[#FAF9F5] border border-[#E5E5E0] rounded-xl">
                    <span className="text-xs font-semibold text-[#71717A]">SL lô: {item.quantity}</span>
                  </div>
                ) : (
                  <div className="flex items-center border border-[#E5E5E0] rounded-xl bg-white shadow-2xs overflow-hidden">
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity?.(itemKey, Math.max(1, item.quantity - 1))}
                      disabled={item.quantity <= 1}
                      className="w-8 h-8 flex items-center justify-center text-[#71717A] hover:text-[#222222] font-semibold hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-30 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
                    >
                      −
                    </button>
                    <span className="w-10 text-center text-xs font-bold text-[#222222] tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={isItemOutOfStock}
                      onClick={() => onUpdateQuantity?.(itemKey, item.quantity + 1)}
                      className="w-8 h-8 flex items-center justify-center text-[#71717A] hover:text-[#222222] font-semibold hover:bg-neutral-100 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#E46E2E]"
                    >
                      +
                    </button>
                  </div>
                )}

                <div className="text-right shrink-0 min-w-[90px]">
                  <div className="text-base sm:text-lg font-bold text-[#222222] tabular-nums">
                    {formatVND(item.price)}
                  </div>
                  {item.isAuction && (
                    <span className="text-[11px] font-semibold text-[#71717A] block mt-0.5">
                      Tổng giá thắng thầu
                    </span>
                  )}
                </div>
              </div>
            </div>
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
