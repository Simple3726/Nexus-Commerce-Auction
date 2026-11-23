import { useEffect, useRef, useState } from 'react';

/**
 * Defers mounting heavy below-the-fold sections until near the viewport.
 * Renders immediately in test/jsdom environments where IntersectionObserver is absent.
 */
export function LazySection({
  children,
  fallback = null,
  rootMargin = '250px',
  minHeightClass = 'min-h-[160px]',
  className = '',
}) {
  const containerRef = useRef(null);
  const [isVisible, setIsVisible] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    if (isVisible || typeof IntersectionObserver === 'undefined') return;
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [isVisible, rootMargin]);

  if (isVisible) {
    return children;
  }

  return (
    <div ref={containerRef} className={`${minHeightClass} ${className}`.trim()}>
      {fallback}
    </div>
  );
}

export default LazySection;
