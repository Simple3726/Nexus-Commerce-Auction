import { useState } from 'react';

export const ProductGallery = ({ product, activeImageUrl, onSelectImage }) => {
  const defaultImages = [
    {
      url: product?.thumbnail || 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1200&q=80',
      alt: 'Main Angle Studio View',
    },
    {
      url: 'https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=1200&q=80',
      alt: 'Macro Driver & Diaphragm View',
    },
    {
      url: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=1200&q=80',
      alt: 'Headband & Acoustic Mesh Detail',
    },
    {
      url: 'https://images.unsplash.com/photo-1484704849700-f032a568e944?auto=format&fit=crop&w=1200&q=80',
      alt: 'Presentation Packaging & Cables',
    },
  ];

  const images = product?.images && product.images.length > 0 ? product.images : defaultImages;
  const [internalActiveIdx, setInternalActiveIdx] = useState(0);
  const [isWishlisted, setIsWishlisted] = useState(false);

  // Determine active image index
  const matchingIdx = activeImageUrl
    ? images.findIndex((img) => img.url === activeImageUrl)
    : -1;
  const activeIdx = matchingIdx >= 0 ? matchingIdx : internalActiveIdx;
  const currentHeroUrl = activeImageUrl || images[activeIdx]?.url || product?.thumbnail;
  const currentHeroAlt = images[activeIdx]?.alt || product?.name;

  const handleThumbnailClick = (img, index) => {
    setInternalActiveIdx(index);
    if (onSelectImage) {
      onSelectImage(img.url);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Primary Showcase Viewport Card */}
      <div className="bg-white border border-line rounded-xl overflow-hidden shadow-sm relative group p-6 flex flex-col items-center justify-center aspect-[4/3] bg-gradient-to-b from-white to-surface/50">
        {/* Top Badges Overlay */}
        <div className="absolute top-4 left-4 z-10 flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 bg-white/95 backdrop-blur-sm border border-line px-3 py-1 rounded-full text-xs font-semibold text-ink shadow-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse"></span>
            In Stock
          </span>
          <span className="inline-flex items-center gap-1 bg-surface/95 backdrop-blur-sm border border-line px-3 py-1 rounded-full text-xs font-medium text-muted">
            <span className="material-symbols-outlined text-[14px] text-primary">verified_user</span>
            100% Insured Transit
          </span>
        </div>

        {/* Quick Action Buttons */}
        <div className="absolute top-4 right-4 z-10 flex flex-col gap-2 opacity-90 group-hover:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={() => setIsWishlisted(!isWishlisted)}
            className={`w-9 h-9 rounded-full bg-white border border-line hover:border-outline-variant flex items-center justify-center shadow-xs transition-colors cursor-pointer ${
              isWishlisted ? 'text-primary' : 'text-ink hover:text-primary'
            }`}
            title="Save to Watchlist"
          >
            <span className={`material-symbols-outlined text-[18px] ${isWishlisted ? 'fill' : ''}`}>
              favorite
            </span>
          </button>
          <button
            type="button"
            className="w-9 h-9 rounded-full bg-white border border-line hover:border-outline-variant text-ink hover:text-primary flex items-center justify-center shadow-xs transition-colors cursor-pointer"
            title="Zoom In View"
          >
            <span className="material-symbols-outlined text-[18px]">zoom_in</span>
          </button>
        </div>

        {/* Main Hero Image */}
        <img
          key={currentHeroUrl}
          src={currentHeroUrl}
          alt={currentHeroAlt}
          className="w-full h-full object-contain p-2 max-h-[460px] transition-all duration-300 transform group-hover:scale-[1.02]"
        />

        {/* Interactive 360 Indicator */}
        <div className="absolute bottom-4 left-4 bg-white/90 backdrop-blur-xs border border-line px-2.5 py-1 rounded-md flex items-center gap-1 text-[11px] font-medium text-secondary">
          <span className="material-symbols-outlined text-[14px]">360</span>
          <span>Interactive 360° Studio Lot</span>
        </div>
      </div>

      {/* Thumbnail Strip Gallery */}
      <div className="grid grid-cols-4 gap-3 lg:gap-4">
        {images.map((img, index) => {
          const isActive = (activeImageUrl && img.url === activeImageUrl) || (!activeImageUrl && index === activeIdx);
          return (
            <button
              key={index}
              type="button"
              onClick={() => handleThumbnailClick(img, index)}
              className={`group relative aspect-[4/3] bg-white rounded-lg overflow-hidden p-1.5 transition-all focus:outline-none cursor-pointer ${
                isActive
                  ? 'border-2 border-primary ring-2 ring-primary/20 shadow-xs'
                  : 'border border-line hover:border-outline-variant opacity-80 hover:opacity-100'
              }`}
            >
              <img
                src={img.url}
                alt={img.alt}
                className="w-full h-full object-contain rounded"
              />
            </button>
          );
        })}
      </div>

      {/* Curated Lot Assurance Banner */}
      <div className="bg-white border border-line rounded-xl p-4 flex items-center justify-between mt-2 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-surface border border-line flex items-center justify-center text-primary shrink-0">
            <span className="material-symbols-outlined text-[20px] fill">shield_with_heart</span>
          </div>
          <div>
            <p className="text-[13px] font-bold text-ink leading-tight">
              Nexus Vault Authentication Guarantee
            </p>
            <p className="text-xs text-secondary mt-0.5">
              Inspected and sealed with encrypted NFC provenance card before shipping.
            </p>
          </div>
        </div>
        <a
          href="#protocol"
          className="text-xs text-primary hover:underline font-semibold whitespace-nowrap hidden sm:inline ml-4"
        >
          View Protocol
        </a>
      </div>
    </div>
  );
};
