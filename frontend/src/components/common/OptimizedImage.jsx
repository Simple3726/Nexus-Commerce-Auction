import { useState } from 'react';

const DEFAULT_FALLBACK_SVG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23a8a29e' stroke-width='1.5'%3E%3Crect x='3' y='3' width='18' height='18' rx='2'/%3E%3Ccircle cx='8.5' cy='8.5' r='1.5'/%3E%3Cpath d='M21 15l-5-5L5 21'/%3E%3C/svg%3E";

/**
 * Adaptive Image Component for Nexus E-Commerce & Auction.
 * - priority={true}: LCP / Hero Slide 1 / Main Product Image (eager, high fetchPriority, sync decode)
 * - priority={false}: Below-the-fold cards, thumbnails, forensic previews (lazy, async decode, skeleton pulse)
 */
export function OptimizedImage({
  src,
  alt = '',
  priority = false,
  aspectRatio = '',
  className = '',
  imgClassName = 'w-full h-full object-cover',
  fallbackSrc = DEFAULT_FALLBACK_SVG,
  onLoad,
  onError,
  ...rest
}) {
  const [loadedSrc, setLoadedSrc] = useState(null);
  const [erroredSrc, setErroredSrc] = useState(null);

  const hasError = Boolean(src) && erroredSrc === src;
  const loaded = Boolean(priority) || hasError || (Boolean(src) && loadedSrc === src);
  const effectiveSrc = !src || hasError ? fallbackSrc : src;

  const handleLoad = (e) => {
    setLoadedSrc(src || effectiveSrc);
    if (onLoad) onLoad(e);
  };

  const handleError = (e) => {
    if (src && erroredSrc !== src) {
      setErroredSrc(src);
    }
    setLoadedSrc(src || effectiveSrc);
    if (onError) onError(e);
  };

  return (
    <div
      className={`relative overflow-hidden ${aspectRatio} ${
        !loaded && !priority ? 'bg-[#F3EFE8] animate-pulse' : 'bg-[#F5F2EB]'
      } ${className}`.trim()}
    >
      <img
        src={effectiveSrc}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding={priority ? 'sync' : 'async'}
        onLoad={handleLoad}
        onError={handleError}
        className={`${imgClassName} transition-opacity duration-200 ${
          loaded || priority ? 'opacity-100' : 'opacity-0'
        }`.trim()}
        {...rest}
      />
    </div>
  );
}

export default OptimizedImage;
