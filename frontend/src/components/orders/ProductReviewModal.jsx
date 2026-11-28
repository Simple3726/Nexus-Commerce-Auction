import { useState } from 'react';
import { canBuyerReviewOrder, submitProductReview } from '../../api/orders';
import { Button, Badge } from '../ui';

const RATING_DESCRIPTIONS = {
  1: 'Rất tệ (1/5 sao)',
  2: 'Không hài lòng (2/5 sao)',
  3: 'Bình thường (3/5 sao)',
  4: 'Hài lòng (4/5 sao)',
  5: 'Tuyệt vời (5/5 sao)',
};

const PRAISE_TAGS = [
  'Đúng mô tả 100%',
  'Đóng gói rất cẩn thận',
  'Giao hàng nhanh chóng',
  'Sản phẩm nguyên seal',
  'Chất lượng xuất sắc',
  'Hỗ trợ nhiệt tình',
];

export const ProductReviewModal = ({
  isOpen,
  onClose,
  order,
  initialProduct = null,
  onSubmitSuccess,
}) => {
  const items = Array.isArray(order?.items) ? order.items : [];
  const [selectedProductId, setSelectedProductId] = useState(
    initialProduct?.productId || items[0]?.productId || ''
  );
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [selectedTags, setSelectedTags] = useState(['Đúng mô tả 100%', 'Chất lượng xuất sắc']);
  const [comment, setComment] = useState('');
  const [mediaList, setMediaList] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  if (!isOpen) return null;

  const activeProduct = items.find((i) => i.productId === selectedProductId) || items[0];
  const displayRating = hoverRating || rating;

  const handleToggleTag = (tag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleAddMedia = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const urls = files.map((f) => URL.createObjectURL(f));
    setMediaList((prev) => [...prev, ...urls].slice(0, 5));
  };

  const handleRemoveMedia = (index) => {
    setMediaList((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canBuyerReviewOrder(order)) {
      setErrorMessage('Chỉ có thể viết đánh giá sau khi đơn hàng đã giao thành công.');
      return;
    }
    if (!comment.trim() && selectedTags.length === 0) {
      setErrorMessage('Vui lòng nhập nhận xét hoặc chọn ít nhất 1 đặc điểm nổi bật.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');

    try {
      const payload = {
        orderId: order.id || order.orderNumber,
        orderItemId: activeProduct?.orderItemId || activeProduct?.id,
        productId: activeProduct?.productId,
        productName: activeProduct?.title,
        rating,
        tags: selectedTags,
        comment: comment.trim(),
        imageUrls: mediaList,
        media: mediaList,
      };

      const result = await submitProductReview(payload);
      setIsSuccess(true);
      if (onSubmitSuccess) {
        onSubmitSuccess(result);
      }
    } catch (err) {
      setErrorMessage(err?.message || 'Không thể gửi đánh giá. Vui lòng thử lại sau.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-[#E5E5E0] p-6 sm:p-8 space-y-6 relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 text-[#71717A] flex items-center justify-center transition-colors cursor-pointer"
        >
          <span className="material-symbols-outlined text-[18px]">close</span>
        </button>

        {isSuccess ? (
          <div className="py-8 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-50 border-2 border-emerald-500 text-emerald-600 flex items-center justify-center mx-auto shadow-xs">
              <span className="material-symbols-outlined text-[36px] font-bold">check</span>
            </div>
            <h3 className="text-xl font-bold text-[#222222]">Đánh giá đã được ghi nhận!</h3>
            <p className="text-xs text-[#71717A] max-w-sm mx-auto leading-relaxed">
              Cảm ơn bạn đã đóng góp đánh giá sản phẩm. Ý kiến xác thực từ đơn hàng trong 7 ngày giúp bảo vệ quyền lợi cộng đồng người mua NEXUS.
            </p>
            <div className="pt-2">
              <Button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 text-xs font-bold rounded-xl"
              >
                Hoàn tất
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Header */}
            <div>
              <Badge variant="warning" className="gap-1.5 px-3 py-1 mb-2">
                <span className="material-symbols-outlined text-[15px]">verified</span>
                <span>Chính sách 7 ngày: Đánh giá người mua đã xác thực</span>
              </Badge>
              <h2 className="text-lg font-bold text-[#222222]">Đánh giá chất lượng sản phẩm</h2>
              <p className="text-xs text-[#71717A] mt-0.5">
                Đơn hàng #{order?.orderNumber || order?.id}
              </p>
            </div>

            {/* Product selection if multiple items */}
            {items.length > 1 && (
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#222222]">Chọn sản phẩm muốn đánh giá:</label>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {items.map((item) => (
                    <button
                      key={item.id || item.productId}
                      type="button"
                      onClick={() => setSelectedProductId(item.productId)}
                      className={`flex items-center gap-2 p-2 rounded-xl border text-left text-xs transition-colors shrink-0 max-w-[220px] ${
                        selectedProductId === item.productId
                          ? 'border-[#E46E2E] bg-orange-50/50 ring-2 ring-[#E46E2E]/20'
                          : 'border-[#E5E5E0] bg-white hover:bg-neutral-50'
                      }`}
                    >
                      <img
                        src={item.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=100&q=80'}
                        alt={item.title}
                        className="w-8 h-8 rounded-lg object-cover shrink-0 border border-[#E5E5E0]"
                        loading="lazy"
                        decoding="async"
                      />
                      <span className="truncate font-semibold text-[#222222]">{item.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Selected Product Card */}
            {activeProduct && (
              <div className="flex items-center gap-3 p-3 bg-[#FAF9F5] rounded-2xl border border-[#E5E5E0]">
                <img
                  src={activeProduct.image || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=150&q=80'}
                  alt={activeProduct.title}
                  className="w-12 h-12 rounded-xl object-cover border border-[#E5E5E0]"
                  loading="lazy"
                  decoding="async"
                />
                <div className="min-w-0 flex-1">
                  <h4 className="text-xs font-bold text-[#222222] truncate">{activeProduct.title}</h4>
                  <p className="text-[11px] text-[#71717A] truncate">
                    {activeProduct.variantName ? `Phân loại: ${activeProduct.variantName}` : `Số lượng: x${activeProduct.quantity}`}
                  </p>
                </div>
              </div>
            )}

            {/* Star Rating Section */}
            <div className="space-y-2 text-center py-2 bg-neutral-50/70 rounded-2xl p-4 border border-[#E5E5E0]">
              <div className="text-xs font-semibold text-[#71717A]">Mức độ hài lòng của bạn</div>
              <div className="flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => {
                  const isFilled = star <= displayRating;
                  return (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      className="p-1 text-[#E46E2E] hover:scale-125 transition-transform cursor-pointer focus:outline-none"
                    >
                      <span
                        className={`material-symbols-outlined text-3xl sm:text-4xl ${
                          isFilled ? 'fill-icon text-[#E46E2E]' : 'text-neutral-300'
                        }`}
                      >
                        star
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="text-xs font-bold text-[#E46E2E]">
                {RATING_DESCRIPTIONS[displayRating]}
              </div>
            </div>

            {/* Praise Tags */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-[#222222]">Điểm bạn ấn tượng:</label>
              <div className="flex flex-wrap gap-2">
                {PRAISE_TAGS.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleToggleTag(tag)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#E46E2E] text-white border-[#E46E2E]'
                          : 'bg-white text-[#71717A] border-[#E5E5E0] hover:bg-neutral-50'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Detailed Review Text */}
            <div className="space-y-1.5">
              <label htmlFor="review-comment" className="text-xs font-bold text-[#222222]">
                Nhận xét chi tiết:
              </label>
              <textarea
                id="review-comment"
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Chia sẻ trải nghiệm thực tế về chất lượng sản phẩm, đóng gói và dịch vụ..."
                className="w-full p-3 text-xs bg-white border border-[#E5E5E0] rounded-xl focus:outline-none focus:border-[#E46E2E] focus:ring-1 focus:ring-[#E46E2E] text-[#222222] placeholder:text-[#A1A1AA]"
              />
            </div>

            {/* Media Upload */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#222222]">Hình ảnh thực tế (tối đa 5 ảnh)</span>
                <span className="text-[#71717A]">{mediaList.length}/5</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {mediaList.map((url, idx) => (
                  <div key={idx} className="relative w-16 h-16 rounded-xl border border-[#E5E5E0] overflow-hidden group">
                    <img src={url} alt={`media-${idx}`} className="w-full h-full object-cover" loading="lazy" decoding="async"/>
                    <button
                      type="button"
                      onClick={() => handleRemoveMedia(idx)}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <span className="material-symbols-outlined text-[14px]">close</span>
                    </button>
                  </div>
                ))}
                {mediaList.length < 5 && (
                  <label className="w-16 h-16 rounded-xl border border-dashed border-[#E5E5E0] hover:border-[#E46E2E] flex flex-col items-center justify-center text-[#71717A] hover:text-[#E46E2E] cursor-pointer transition-colors bg-neutral-50/50">
                    <span className="material-symbols-outlined text-[20px]">add_a_photo</span>
                    <span className="text-[10px] mt-0.5">Thêm ảnh</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleAddMedia}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {errorMessage}
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E5E5E0]">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-secondary"
              >
                Hủy bỏ
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="px-6 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5"
              >
                {isSubmitting ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    <span>Đang gửi...</span>
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[16px]">send</span>
                    <span>Gửi đánh giá</span>
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default ProductReviewModal;

