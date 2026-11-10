import { useState } from 'react';

export const AuctionMediaViewer = ({ images = [] }) => {
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  const currentImage = images[activeImageIndex] || images[0] || {
    url: 'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1200&q=85',
    title: 'Ảnh chi tiết vật phẩm',
    tag: 'Góc chính',
  };

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setToastMessage('Đã sao chép liên kết phiên đấu giá vào bộ nhớ tạm!');
      setTimeout(() => setToastMessage(null), 2500);
    }
  };

  return (
    <div className="bg-surface-container-lowest border border-surface-container-high rounded-xl overflow-hidden relative shadow-2xs">
      {/* Top Badges Overlay */}
      <div className="absolute top-4 left-4 z-10 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-container-lowest/90 backdrop-blur-sm border border-surface-container-high text-on-surface text-xs font-medium shadow-2xs">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
          <span>Ảnh chụp kiểm định thực tế</span>
        </span>
      </div>

      {/* Top Right Tool Buttons */}
      <div className="absolute top-4 right-4 z-10 flex items-center space-x-2">
        <button
          type="button"
          onClick={() => setIsZoomed(!isZoomed)}
          className={`w-9 h-9 rounded-full backdrop-blur-sm border flex items-center justify-center shadow-2xs transition-colors cursor-pointer ${
            isZoomed
              ? 'bg-primary text-white border-primary'
              : 'bg-white/90 border-surface-container-high text-on-surface hover:bg-white'
          }`}
          title={isZoomed ? 'Thu nhỏ' : 'Phóng to kiểm tra chi tiết'}
        >
          <span className="material-symbols-outlined text-[18px]">
            {isZoomed ? 'zoom_out' : 'zoom_in'}
          </span>
        </button>
        <button
          type="button"
          onClick={handleShare}
          className="w-9 h-9 rounded-full bg-white/90 backdrop-blur-sm border border-surface-container-high text-on-surface flex items-center justify-center hover:bg-white shadow-2xs transition-colors cursor-pointer"
          title="Chia sẻ lô đấu giá"
        >
          <span className="material-symbols-outlined text-[18px]">share</span>
        </button>
      </div>

      {/* Share Toast */}
      {toastMessage && (
        <div className="absolute top-16 right-4 z-20 bg-inverse-surface text-inverse-on-surface text-xs font-medium px-3 py-1.5 rounded-lg shadow-md">
          {toastMessage}
        </div>
      )}

      {/* Hero Watch Image Display */}
      <div className="w-full aspect-[4/3] sm:aspect-[16/11] relative group overflow-hidden bg-[#f4f4f0] select-none">
        <img
          src={currentImage.url}
          alt={currentImage.title || 'Ảnh vật phẩm đấu giá'}
          className={`w-full h-full object-cover transition-transform duration-700 ease-out ${
            isZoomed ? 'scale-135 cursor-zoom-out' : 'group-hover:scale-105 cursor-zoom-in'
          }`}
          onClick={() => setIsZoomed(!isZoomed)}
          onError={(e) => {
            e.target.onerror = null;
            e.target.src =
              'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=1400&q=85';
          }}
        />

        {/* Subtle bottom shadow vignette to ensure caption readability on full-bleed images */}
        <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/60 via-black/20 to-transparent pointer-events-none" />

        {/* Caption Overlay */}
        <div className="absolute bottom-3 left-3 right-3 flex justify-between items-center pointer-events-none text-xs gap-2 z-10">
          <span className="bg-black/65 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/15 shadow-lg text-[11px] font-medium text-white">
            {currentImage.title || 'Góc chụp chính diện'}
          </span>
          <span className="bg-black/65 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/15 shadow-lg text-[11px] text-white/90 hidden sm:inline">
            Ảnh chụp kiểm định thực tế • Độ phân giải siêu cận
          </span>
        </div>
      </div>

      {/* Gallery Thumbnail Strip */}
      <div className="p-3 sm:p-4 bg-surface-container-lowest border-t border-surface-container-high grid grid-cols-5 gap-2 sm:gap-3">
        {images.map((img, idx) => {
          const isActive = idx === activeImageIndex;
          return (
            <button
              key={img.id || idx}
              type="button"
              onClick={() => {
                setActiveImageIndex(idx);
                setIsZoomed(false);
              }}
              className={`relative rounded-lg overflow-hidden aspect-square flex flex-col items-center justify-center p-1 group transition-all cursor-pointer ${
                isActive
                  ? 'border-2 border-brand ring-2 ring-brand/20 bg-surface-container-lowest shadow-2xs'
                  : 'border border-surface-container-high hover:border-brand/60 bg-[#f4f4f0]'
              }`}
            >
              <img
                src={img.url}
                alt={img.tag || img.title || `Góc ${idx + 1}`}
                className="w-full h-full object-cover rounded"
                onError={(e) => {
                  e.target.onerror = null;
                  e.target.src =
                    'https://images.unsplash.com/photo-1524805444758-089113d48a6d?auto=format&fit=crop&w=400&q=80';
                }}
              />
              <span className="absolute bottom-1 inset-x-1 text-center bg-black/70 text-white text-[9px] py-0.5 rounded font-medium truncate px-1">
                {img.tag || `Góc ${idx + 1}`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default AuctionMediaViewer;
