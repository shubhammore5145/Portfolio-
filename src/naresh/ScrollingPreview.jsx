import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

const PAN_SPEED = 120;
const MIN_SCROLL_OVERFLOW = 0.2;
const FALLBACK_BG = 'linear-gradient(135deg, #1e293b, #0f172a)';

export default function ScrollingPreview({ src, alt, isHovered = false }) {
  const viewportRef = useRef(null);
  const [scrollPx, setScrollPx] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const img = new window.Image();
    const compute = () => {
      const vp = viewportRef.current;
      if (cancelled || !vp || !img.naturalWidth) return;
      const ratio = img.naturalHeight / img.naturalWidth;
      const displayedHeight = vp.clientWidth * ratio;
      const overflow = displayedHeight - vp.clientHeight;
      setScrollPx(overflow > vp.clientHeight * MIN_SCROLL_OVERFLOW ? overflow : 0);
    };
    img.onload = compute;
    img.src = src;
    if (img.complete) compute();
    window.addEventListener('resize', compute);
    return () => {
      cancelled = true;
      window.removeEventListener('resize', compute);
    };
  }, [src]);

  const scrolls = scrollPx > 0;
  const pan = scrollPx / PAN_SPEED;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
      }}
      role="img"
      aria-label={alt}
    >
      {/* Wallpaper backdrop */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: '#0f172a',
          background: FALLBACK_BG,
        }}
      />

      {/* Floating screenshot panel */}
      <div
        ref={viewportRef}
        style={{
          position: 'absolute',
          left: 18,
          right: 18,
          top: 18,
          bottom: 0,
          overflow: 'hidden',
          borderRadius: '10px 10px 0 0',
          boxShadow:
            '0 24px 50px -12px rgba(8,20,55,0.55), 0 8px 18px -8px rgba(8,20,55,0.45)',
          border: '1px solid rgba(255,255,255,0.16)',
        }}
      >
        <motion.div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `url("${src}")`,
            backgroundSize: scrolls ? '100% auto' : 'cover',
            backgroundRepeat: 'no-repeat',
            backgroundPosition: scrolls ? '50% 0%' : 'center',
            transition: 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
            transform: !scrolls && isHovered ? 'scale(1.06)' : 'scale(1)',
          }}
          animate={
            scrolls
              ? { backgroundPosition: isHovered ? '50% 100%' : '50% 0%' }
              : { backgroundPosition: 'center' }
          }
          transition={
            scrolls
              ? {
                  duration: isHovered ? pan : Math.min(Math.max(pan * 0.35, 0.4), 0.75),
                  ease: isHovered ? 'linear' : [0.25, 1, 0.5, 1],
                }
              : { duration: 0 }
          }
        />
      </div>
    </div>
  );
}
