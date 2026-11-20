import { useState } from 'react';
import { createPortal } from 'react-dom';
import { formatVND } from '../../utils/currency';

export const QuickSelectOptionModal = ({
  isOpen,
  onClose,
  product,
  variants = [],
  onConfirm,
  cardThumbnail,
}) => {
  const [selectedVariantId, setSelectedVariantId] = useState(null);
  const [quantity, setQuantity] = useState(1);

  if (!isOpen || typeof document === 'undefined') return null;

  const selectedVariant =
    (Array.isArray(variants) && variants.find((v) => (v.id || v.sku) === selectedVariantId)) ||
    variants?.[0] ||
    null;

  const currentPrice = selectedVariant?.price ?? product?.display_price ?? product?.price ?? 0;
  const currentThumb =
    selectedVariant?.thumbnail ||
    selectedVariant?.imageUrl ||
    cardThumbnail ||
    product?.thumbnail;

  const handleConfirm = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!selectedVariant && variants.length > 0) {
      onConfirm?.(variants[0], quantity);
    } else {
      onConfirm?.(selectedVariant, quantity);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-9999 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Chọn phân loại hàng"
    >
      <div
        className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-[#E5E5E0] overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#E5E5E0] flex items-center justify-between bg-neutral-50/70">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[#E46E2E] text-[20px]">
              tune
            </span>
            <h3 className="font-bold text-sm sm:text-base text-[#222222]">
              Chọn phân loại sản phẩm
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-neutral-200/70 flex items-center justify-center text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        {/* Product Preview Bar */}
        <div className="p-4 border-b border-[#E5E5E0] bg-[#FAF9F5] flex items-center gap-3.5">
          <img
            loading="lazy"
decoding="async"
src={currentThumb}
            alt={product?.name || 'Product'}
            className="w-16 h-16 rounded-xl object-cover border border-[#E5E5E0] shrink-0 bg-white shadow-2xs"
            onError={(e) => {
              e.target.src =
                'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';
            }}
          />
          <div className="min-w-0 flex-1">
            <h4
              className="text-xs sm:text-sm font-bold text-[#222222] line-clamp-1"
              title={product?.name}
            >
              {product?.name}
            </h4>
            <div className="text-lg font-black text-[#E46E2E] tabular-nums mt-0.5">
              {formatVND(currentPrice)}
            </div>
            {selectedVariant?.sku && (
              <div className="text-[11px] text-[#71717A] mt-0.5">
                SKU: <span className="font-mono font-medium text-[#222222]">{selectedVariant.sku}</span>
              </div>
            )}
          </div>
        </div>

        {/* Variant Options Selection List */}
        <div className="p-4 sm:p-5 space-y-3 max-h-[300px] overflow-y-auto">
          <label className="text-xs font-bold text-[#71717A] uppercase tracking-wider block">
            Tùy chọn phân loại ({variants.length} options)
          </label>
          <div className="space-y-2">
            {variants.map((v, idx) => {
              const isSelected =
                (selectedVariant && (selectedVariant.id === v.id || selectedVariant.sku === v.sku)) ||
                (!selectedVariant && idx === 0);
              const displayName = v.variantName || v.variant_name || v.name || v.sku || `Tùy chọn ${idx + 1}`;
              const variantPrice = v.price ?? product?.display_price ?? 0;

              return (
                <button
                  key={v.id || v.sku || idx}
                  type="button"
                  onClick={() => setSelectedVariantId(v.id || v.sku)}
                  className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                    isSelected
                      ? 'border-[#E46E2E] bg-[#FFF8F5] ring-2 ring-[#E46E2E]/20 text-[#222222]'
                      : 'border-[#E5E5E0] bg-white hover:border-[#E46E2E]/60 text-[#222222]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? 'border-[#E46E2E] bg-[#E46E2E]'
                          : 'border-[#D4D4D8] bg-white'
                      }`}
                    >
                      {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold truncate">
                        {displayName}
                      </div>
                      {v.sku && (
                        <div className="text-[10px] text-neutral-400 font-mono">
                          {v.sku}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="text-xs font-bold text-[#E46E2E] tabular-nums shrink-0">
                    {formatVND(variantPrice)}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Quantity Controls */}
          <div className="pt-3 border-t border-[#E5E5E0] flex items-center justify-between">
            <span className="text-xs font-bold text-[#71717A] uppercase tracking-wider">
              Số lượng
            </span>
            <div className="inline-flex items-center border border-[#E5E5E0] rounded-xl overflow-hidden bg-white shadow-2xs">
              <button
                type="button"
                disabled={quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="w-9 h-9 flex items-center justify-center text-neutral-600 hover:bg-neutral-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors text-base font-bold"
              >
                -
              </button>
              <span className="w-12 text-center text-xs font-bold tabular-nums text-[#222222]">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                className="w-9 h-9 flex items-center justify-center text-neutral-600 hover:bg-neutral-100 cursor-pointer transition-colors text-base font-bold"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* Modal Actions */}
        <div className="p-4 sm:p-5 border-t border-[#E5E5E0] bg-neutral-50/60 flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 h-11 rounded-xl bg-white border border-[#E5E5E0] hover:bg-neutral-100 text-[#222222] text-xs font-bold transition-all cursor-pointer shadow-2xs"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="flex-2 h-11 rounded-xl bg-[#E46E2E] hover:bg-[#ce5e20] text-white text-xs font-bold transition-all cursor-pointer shadow-md hover:shadow-lg flex items-center justify-center gap-2 active:scale-98"
          >
            <span className="material-symbols-outlined text-[18px]">shopping_bag</span>
            <span>Thêm vào giỏ hàng</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default QuickSelectOptionModal;
