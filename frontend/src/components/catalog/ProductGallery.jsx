import { useState, useRef, useEffect } from 'react';

export const ProductGallery = ({ product, activeImageUrl, onSelectImage }) => {
  const rawImages = (() => {
    if (!Array.isArray(product?.images) || product.images.length === 0) return [];
    const mainOnly = product.images.filter((img) => {
      const u = typeof img === 'string' ? img : (img?.url || img?.imageUrl || img?.image_url || '');
      return u && !String(u).includes('#variant=');
    });
    const source = mainOnly.length > 0 ? mainOnly : product.images;
    const seen = new Map();
    const deduped = [];
    source.forEach((img, i) => {
      const rawUrl = typeof img === 'string' ? img : (img?.url || img?.imageUrl || img?.image_url || '');
      const clean = rawUrl ? String(rawUrl).split('#')[0] : '';
      if (!clean) return;
      const isPrimary = Boolean(typeof img === 'object' && (img?.isPrimary || img?.is_primary));
      if (seen.has(clean)) {
        if (isPrimary) {
          deduped[seen.get(clean)].isPrimary = true;
        }
        return;
      }
      seen.set(clean, deduped.length);
      deduped.push({
        url: clean,
        alt: (typeof img === 'object' && img?.alt) || `${product?.name || 'Sản phẩm'} - Ảnh ${i + 1}`,
        isPrimary,
      });
    });
    return deduped;
  })();

  const defaultThumbnail =
    product?.thumbnail || product?.primary_image_url || product?.primaryImageUrl || null;

  const images =
    rawImages.length > 0
      ? rawImages
      : defaultThumbnail
      ? [{ url: defaultThumbnail, alt: product?.name || 'Ảnh sản phẩm', isPrimary: true }]
      : [
          {
            url: 'https://placehold.co/600x600?text=Nexus+Product',
            alt: 'Ảnh minh họa sản phẩm',
          },
        ];

  const [internalActiveIdx, setInternalActiveIdx] = useState(null);
  const [isWishlisted, setIsWishlisted] = useState(false);

  // Zoom state
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomScale, setZoomScale] = useState(2);

  // Default to the primary image if available in images array
  const primaryImageIdx = images.findIndex((img) => img.isPrimary);
  const defaultIdx = primaryImageIdx >= 0 ? primaryImageIdx : 0;

  const cleanUrl = (u) => (typeof u === 'string' ? u.split('#')[0].split('?')[0].trim() : '');
  const matchingIdx = activeImageUrl
    ? images.findIndex((img) => cleanUrl(img.url) === cleanUrl(activeImageUrl))
    : -1;
  const activeIdx =
    matchingIdx >= 0
      ? matchingIdx
      : internalActiveIdx !== null && internalActiveIdx >= 0 && internalActiveIdx < images.length
      ? internalActiveIdx
      : defaultIdx;
  const currentHeroUrl =
    activeImageUrl || images[activeIdx]?.url || defaultThumbnail || 'https://placehold.co/600x600?text=Nexus+Product';
  const currentHeroAlt = images[activeIdx]?.alt || product?.name || 'Ảnh sản phẩm';

  const handleThumbnailClick = (img, index) => {
    setInternalActiveIdx(index);
    if (onSelectImage) {
      onSelectImage(img.url);
    }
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
  };

  const thumbnailsRef = useRef(null);
  const thumbnailRefs = useRef([]);

  const handleScrollPrev = () => {
    if (!thumbnailsRef.current) return;
    const { clientWidth, scrollWidth } = thumbnailsRef.current;
    if (scrollWidth > clientWidth + 4) {
      thumbnailsRef.current.scrollBy({ left: -180, behavior: 'smooth' });
    } else {
      const prevIdx = activeIdx > 0 ? activeIdx - 1 : images.length - 1;
      handleThumbnailClick(images[prevIdx], prevIdx);
    }
  };

  const handleScrollNext = () => {
    if (!thumbnailsRef.current) return;
    const { clientWidth, scrollWidth } = thumbnailsRef.current;
    if (scrollWidth > clientWidth + 4) {
      thumbnailsRef.current.scrollBy({ left: 180, behavior: 'smooth' });
    } else {
      const nextIdx = activeIdx < images.length - 1 ? activeIdx + 1 : 0;
      handleThumbnailClick(images[nextIdx], nextIdx);
    }
  };

  useEffect(() => {
    const activeEl = thumbnailRefs.current[activeIdx];
    const container = thumbnailsRef.current;
    if (activeEl && container) {
      const elLeft = activeEl.offsetLeft;
      const elRight = elLeft + activeEl.offsetWidth;
      const contLeft = container.scrollLeft;
      const contRight = contLeft + container.clientWidth;

      if (elLeft < contLeft) {
        container.scrollTo({ left: Math.max(0, elLeft - 8), behavior: 'smooth' });
      } else if (elRight > contRight) {
        container.scrollTo({ left: elRight - container.clientWidth + 8, behavior: 'smooth' });
      }
    }
  }, [activeIdx]);

  return (
    <div className="flex flex-col gap-4">
      {/* Primary Showcase Viewport Card */}
      <div
        onClick={toggleZoom}
        className={`bg-white border border-line rounded-xl overflow-hidden shadow-2xs relative group p-3 sm:p-4 flex flex-col items-center justify-center w-full aspect-square max-h-[410px] sm:max-h-[430px] bg-gradient-to-b from-white to-surface/50 select-none ${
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
            <span className="material-symbols-outlined text-[14px] text-[#E46E2E]">verified_user</span>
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
            className={`w-9 h-9 rounded-full bg-white border border-line hover:border-[#E46E2E]/50 flex items-center justify-center shadow-xs transition-colors cursor-pointer ${
              isWishlisted ? 'text-[#E46E2E]' : 'text-ink hover:text-[#E46E2E]'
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
                ? 'bg-[#E46E2E] border-[#E46E2E] text-white ring-2 ring-[#E46E2E]/20 scale-105'
                : 'bg-white border-line hover:border-[#E46E2E]/50 text-ink hover:text-[#E46E2E]'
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
              className="w-7 h-7 flex items-center justify-center rounded text-ink hover:bg-surface hover:text-[#E46E2E] transition-colors cursor-pointer"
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
              className="w-7 h-7 flex items-center justify-center rounded text-ink hover:bg-surface hover:text-[#E46E2E] transition-colors cursor-pointer disabled:opacity-40"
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
          onError={(e) => {
            const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1200&q=80';
            if (e.target.src !== placeholder) {
              e.target.src = placeholder;
            }
          }}
          style={{
            transform: isZoomed ? `scale(${zoomScale})` : 'scale(1)',
            transformOrigin: 'center center',
            transition: 'transform 0.25s ease-out',
          }}
          className="w-full h-full object-contain p-1 max-h-[380px] sm:max-h-[400px] pointer-events-none will-change-transform"
        />
      </div>

      {/* Thumbnail Strip Gallery with Prev / Next Navigation Controls */}
      {images.length > 1 && (
        <div className="relative flex items-center w-full">
          {/* Prev Thumbnail Button */}
          <button
            type="button"
            onClick={handleScrollPrev}
            aria-label="Previous images"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white border border-line shadow-2xs hover:border-[#E46E2E] hover:text-[#E46E2E] flex items-center justify-center text-ink transition-all cursor-pointer shrink-0 mr-2 active:scale-95 focus:outline-none focus:ring-2 focus:ring-[#E46E2E]/20"
            title="Previous image"
          >
            <span className="material-symbols-outlined text-[22px] select-none">chevron_left</span>
          </button>

          {/* Scrollable Thumbnails Track */}
          <div
            ref={thumbnailsRef}
            className="relative flex items-center gap-2.5 overflow-x-auto scrollbar-none py-1 scroll-smooth flex-1 min-w-0"
          >
            {images.map((img, index) => {
              const isActive = index === activeIdx;
              return (
                <button
                  key={index}
                  ref={(el) => (thumbnailRefs.current[index] = el)}
                  type="button"
                  onClick={() => handleThumbnailClick(img, index)}
                  onMouseEnter={() => handleThumbnailClick(img, index)}
                  className={`group relative w-18 h-18 sm:w-20 sm:h-20 aspect-square bg-white rounded-lg overflow-hidden p-1.5 transition-all focus:outline-none cursor-pointer shrink-0 ${
                    isActive
                      ? 'border-2 border-[#E46E2E] ring-2 ring-[#E46E2E]/20 shadow-xs'
                      : 'border border-line hover:border-[#E46E2E]/50 opacity-80 hover:opacity-100'
                  }`}
                >
                  <img
                    src={img.url}
                    alt={img.alt}
                    onError={(e) => {
                      const placeholder = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=200&q=80';
                      if (e.target.src !== placeholder) {
                        e.target.src = placeholder;
                      }
                    }}
                    className="w-full h-full object-contain rounded"
                  />
                </button>
              );
            })}
          </div>

          {/* Next Thumbnail Button */}
          <button
            type="button"
            onClick={handleScrollNext}
            aria-label="Next images"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white border border-line shadow-2xs hover:border-[#E46E2E] hover:text-[#E46E2E] flex items-center justify-center text-ink transition-all cursor-pointer shrink-0 ml-2 active:scale-95 focus:outline-none focus:ring-2 focus:ring-[#E46E2E]/20"
            title="Next image"
          >
            <span className="material-symbols-outlined text-[22px] select-none">chevron_right</span>
          </button>
        </div>
      )}
      {/* Marketplace Guarantee & Quality Assurance Footer Bar */}
      <div className="bg-white border border-line rounded-xl px-3.5 py-3 shadow-2xs grid grid-cols-3 gap-2 text-center">
        <div className="flex items-center justify-center gap-1.5 text-xs text-secondary">
          <span className="material-symbols-outlined text-[16px] text-[#E46E2E]">verified</span>
          <span className="font-medium text-ink truncate">100% Authentic</span>
        </div>
        <div className="flex items-center justify-center gap-1.5 text-xs text-secondary border-x border-line/70 px-2">
          <span className="material-symbols-outlined text-[16px] text-emerald-600">shield_lock</span>
          <span className="font-medium text-ink truncate">Escrow Protected</span>
        </div>
        <div className="flex items-center justify-center gap-1.5 text-xs text-secondary">
          <span className="material-symbols-outlined text-[16px] text-amber-600">workspace_premium</span>
          <span className="font-medium text-ink truncate">Quality Inspected</span>
        </div>
      </div>
    </div>
  );
};
