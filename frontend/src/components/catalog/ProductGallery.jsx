import { useState } from 'react';

export const ProductGallery = ({ product, activeImageUrl, onSelectImage }) => {
  const defaultImages = [
    {
      url: product?.thumbnail || 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1200&q=80',
      alt: 'Main Angle Studio View',
    },
    {
      url: 'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=1200&q=80',
      alt: 'Brushed Titanium View',
    },
    {
      url: 'https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=1200&q=80',
      alt: 'Carbon & Brass View',
    },
  ];

  const images = product?.images && product.images.length > 0 ? product.images : defaultImages;
  const [internalActiveIdx, setInternalActiveIdx] = useState(0);
  const [isWishlisted, setIsWishlisted] = useState(false);

  // Zoom state
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomScale, setZoomScale] = useState(2);
  const [mousePos, setMousePos] = useState({ x: 50, y: 50 });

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

  const handleMouseMove = (e) => {
    if (!isZoomed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setMousePos({ x, y });
  };

  const toggleZoom = () => {
    setIsZoomed((prev) => !prev);
  };

  const handleZoomIn = (e) => {
    e.stopPropagation();
    setIsZoomed(true);
    setZoomScale((prev) => Math.min(prev + 0.5, 3.5));
  };

  const handleZoomOut = (e) => {
    e.stopPropagation();
    setZoomScale((prev) => {
      const next = prev - 0.5;
      if (next <= 1) {
        setIsZoomed(false);
        return 2;
      }
      return next;
    });
  };

  const handleResetZoom = (e) => {
    e.stopPropagation();
    setIsZoomed(false);
    setZoomScale(2);
    setMousePos({ x: 50, y: 50 });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Primary Showcase Viewport Card */}
      <div
        onMouseMove={handleMouseMove}
        onClick={toggleZoom}
        className={`bg-white border border-line rounded-xl overflow-hidden shadow-sm relative group p-6 flex flex-col items-center justify-center aspect-[4/3] bg-gradient-to-b from-white to-surface/50 select-none ${
          isZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
        }`}
      >
        {/* Top Badges Overlay */}
        <div className="absolute top-4 left-4 z-10 flex items-center gap-2 flex-wrap pointer-events-none">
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
        <div
          className="absolute top-4 right-4 z-20 flex flex-col gap-2"
          onClick={(e) => e.stopPropagation()}
        >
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

          {/* Interactive Zoom In / Out Toggle Button */}
          <button
            type="button"
            onClick={toggleZoom}
            className={`w-9 h-9 rounded-full border flex items-center justify-center shadow-xs transition-all cursor-pointer ${
              isZoomed
                ? 'bg-primary border-primary text-white ring-2 ring-primary/20 scale-105'
                : 'bg-white border-line hover:border-outline-variant text-ink hover:text-primary'
            }`}
            title={isZoomed ? 'Zoom Out / Normal View' : 'Zoom In (+)'}
          >
            <span className="material-symbols-outlined text-[18px]">
              {isZoomed ? 'zoom_out' : 'zoom_in'}
            </span>
          </button>
        </div>

        {/* Floating Zoom Magnifier Controls (visible when zoomed in) */}
        {isZoomed && (
          <div
            className="absolute bottom-4 right-4 z-20 flex items-center gap-1 bg-white/95 backdrop-blur-sm border border-line rounded-lg p-1 shadow-md"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={handleZoomOut}
              className="w-7 h-7 flex items-center justify-center rounded text-ink hover:bg-surface hover:text-primary transition-colors cursor-pointer"
              title="Zoom Out (-)"
            >
              <span className="material-symbols-outlined text-[16px]">remove</span>
            </button>

            <span className="px-2 text-[11px] font-bold text-ink tabular-nums select-none min-w-[42px] text-center">
              {Math.round(zoomScale * 100)}%
            </span>

            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoomScale >= 3.5}
              className="w-7 h-7 flex items-center justify-center rounded text-ink hover:bg-surface hover:text-primary transition-colors cursor-pointer disabled:opacity-40"
              title="Zoom In (+)"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
            </button>

            <div className="w-[1px] h-4 bg-line mx-0.5"></div>

            <button
              type="button"
              onClick={handleResetZoom}
              className="w-7 h-7 flex items-center justify-center rounded text-secondary hover:bg-surface hover:text-ink transition-colors cursor-pointer"
              title="Reset Zoom"
            >
              <span className="material-symbols-outlined text-[16px]">close</span>
            </button>
          </div>
        )}

        {/* Main Hero Image */}
        <img
          key={currentHeroUrl}
          src={currentHeroUrl}
          alt={currentHeroAlt}
          style={{
            transform: isZoomed ? `scale(${zoomScale})` : 'scale(1)',
            transformOrigin: `${mousePos.x}% ${mousePos.y}%`,
            transition: isZoomed ? 'transform 0.12s ease-out' : 'transform 0.25s ease-out',
          }}
          className="w-full h-full object-contain p-2 max-h-[460px] pointer-events-none will-change-transform"
        />

        {/* Interactive Indicator */}
        <div className="absolute bottom-4 left-4 z-10 bg-white/90 backdrop-blur-xs border border-line px-2.5 py-1 rounded-md flex items-center gap-1.5 text-[11px] font-medium pointer-events-none shadow-2xs">
          <span className="material-symbols-outlined text-[14px] text-primary">
            {isZoomed ? 'drag_pan' : 'search'}
          </span>
          <span className={isZoomed ? 'text-primary font-semibold' : 'text-secondary'}>
            {isZoomed ? 'Move cursor to pan details' : 'Click image or (+) to zoom'}
          </span>
        </div>
      </div>

      {/* Thumbnail Strip Gallery - 3 cols when 3 images */}
      <div className={`grid ${images.length <= 3 ? 'grid-cols-3' : 'grid-cols-4'} gap-3 lg:gap-4`}>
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
