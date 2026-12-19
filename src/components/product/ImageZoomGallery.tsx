import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X, ZoomIn } from 'lucide-react';

interface ImageZoomGalleryProps {
  images: string[];
  productName: string;
  colourName: string;
}

export const ImageZoomGallery: React.FC<ImageZoomGalleryProps> = ({
  images,
  productName,
  colourName,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [isHoverZoomed, setIsHoverZoomed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);

  // Reset to first image whenever selected colour's image set changes
  useEffect(() => {
    setActiveIndex(0);
    setIsHoverZoomed(false);
  }, [colourName, images]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowLeft') {
        setActiveIndex((prev) => (prev - 1 + images.length) % images.length);
      }
      if (e.key === 'ArrowRight') {
        setActiveIndex((prev) => (prev + 1) % images.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen, images.length]);

  if (images.length === 0) return null;

  const safeIndex = activeIndex % images.length;
  const activeImage = images[safeIndex];

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomOrigin({ x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) });
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || images.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const diff = endX - touchStartX.current;
    if (Math.abs(diff) > 40) {
      if (diff < 0) {
        setActiveIndex((prev) => (prev + 1) % images.length);
      } else {
        setActiveIndex((prev) => (prev - 1 + images.length) % images.length);
      }
    }
    touchStartX.current = null;
  };

  return (
    <div className="flex flex-col-reverse md:flex-row gap-3 sm:gap-4">
      {/* Thumbnails (horizontal row on mobile, vertical column on md+) */}
      <div className="flex md:flex-col gap-2.5 overflow-x-auto md:overflow-visible no-scrollbar md:w-20 shrink-0">
        {images.map((img, idx) => {
          const isActive = idx === safeIndex;
          return (
            <button
              key={`${img}-${idx}`}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`View image ${idx + 1} for ${colourName}`}
              className={`shrink-0 w-16 md:w-20 aspect-[3/4] rounded-xl overflow-hidden border-2 transition cursor-pointer bg-[var(--color-card)] ${
                isActive
                  ? 'border-[var(--color-primary)] shadow-sm'
                  : 'border-[var(--color-border)] opacity-75 hover:opacity-100'
              }`}
            >
              <img
                src={img}
                alt={`${productName} - ${colourName} view ${idx + 1}`}
                className="w-full h-full object-cover"
              />
            </button>
          );
        })}
      </div>

      {/* Main Image Stage */}
      <div className="flex-1 min-w-0">
        <div
          className="relative aspect-[3/4] w-full rounded-2xl overflow-hidden bg-[var(--color-card)] border border-[var(--color-border)] cursor-zoom-in select-none"
          onMouseEnter={() => setIsHoverZoomed(true)}
          onMouseLeave={() => setIsHoverZoomed(false)}
          onMouseMove={handleMouseMove}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onClick={() => setLightboxOpen(true)}
        >
          <img
            src={activeImage}
            alt={`${productName} in ${colourName}`}
            style={{
              transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
            }}
            className={`w-full h-full object-cover transition-transform duration-200 ${
              isHoverZoomed ? '[@media(hover:hover)_and_(pointer:fine)]:scale-150' : 'scale-100'
            }`}
          />

          {/* Subtle Tap/Zoom hint */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxOpen(true);
            }}
            aria-label="Open fullscreen zoom view"
            className="absolute bottom-3 right-3 px-2.5 py-1.5 rounded-full bg-[var(--color-card)]/90 border border-[var(--color-border)] text-[11px] font-medium text-[var(--color-deep)] flex items-center gap-1 shadow-xs cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Hover or click to zoom</span>
            <span className="sm:hidden">Tap to zoom</span>
          </button>

          {/* Mobile swipe prev/next buttons */}
          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex((prev) => (prev - 1 + images.length) % images.length);
                }}
                aria-label="Previous image"
                className="md:hidden absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[var(--color-card)]/90 border border-[var(--color-border)] flex items-center justify-center text-[var(--color-deep)] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex((prev) => (prev + 1) % images.length);
                }}
                aria-label="Next image"
                className="md:hidden absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[var(--color-card)]/90 border border-[var(--color-border)] flex items-center justify-center text-[var(--color-deep)] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Lightbox Modal (for mobile tap-to-zoom & desktop full view) */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-[var(--color-deep)]/85 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Zoomed product image"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative max-w-2xl w-full bg-[var(--color-card)] rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close zoom modal"
              className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] flex items-center justify-center text-[var(--color-deep)] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div
              className="relative aspect-[3/4] max-h-[82vh] w-full bg-[var(--color-bg)] flex items-center justify-center"
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
              <img
                src={activeImage}
                alt={`${productName} - ${colourName}`}
                className="w-full h-full object-contain"
              />
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveIndex((prev) => (prev - 1 + images.length) % images.length)
                    }
                    aria-label="Previous image"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[var(--color-card)]/95 border border-[var(--color-border)] flex items-center justify-center text-[var(--color-deep)] cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveIndex((prev) => (prev + 1) % images.length)}
                    aria-label="Next image"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[var(--color-card)]/95 border border-[var(--color-border)] flex items-center justify-center text-[var(--color-deep)] cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            <div className="px-4 py-3 flex items-center justify-between text-xs text-[var(--color-deep)] border-t border-[var(--color-border)]">
              <span className="font-medium">
                {productName} · {colourName}
              </span>
              <span className="text-[var(--color-deep-muted)]">
                {safeIndex + 1} / {images.length}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
