// ============================================
// HERO SECTION — Cinematic Scroll Image Sequence (Minimal)
// ============================================
import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FaArrowRight, FaDownload } from 'react-icons/fa';
import Button from '../../components/Button/Button';
import MagneticButton from '../../components/MagneticButton/MagneticButton';
import { personalInfo } from '../../data/portfolioData';
import './Hero.css';

const TOTAL_FRAMES = 240;

const getFramePath = (index) => {
  const frameNum = String(index + 1).padStart(3, '0');
  return `/hero-frames/ezgif-frame-${frameNum}.jpg`;
};

const Hero = () => {
  const sectionRef = useRef(null);
  const canvasRef = useRef(null);
  const ctxRef = useRef(null);
  const contentStageRef = useRef(null);
  const contentInnerRef = useRef(null);

  const imagesRef = useRef(new Array(TOTAL_FRAMES).fill(null));
  const viewportRef = useRef({ w: 0, h: 0, dpr: 1 });
  const targetProgressRef = useRef(0);
  const smoothProgressRef = useRef(0);
  const lastRenderedFrameRef = useRef(-1);
  const rafIdRef = useRef(null);
  const lastTickTimeRef = useRef(0);

  const [roleIndex, setRoleIndex] = useState(0);

  // Rotating roles (relaxed, readable timing)
  useEffect(() => {
    const interval = setInterval(() => {
      setRoleIndex((prev) => (prev + 1) % personalInfo.roles.length);
    }, 3200);
    return () => clearInterval(interval);
  }, []);

  // Helper to find best loaded image near a frame index
  const getBestImage = useCallback((frameIdx) => {
    const imgs = imagesRef.current;
    const direct = imgs[frameIdx];
    if (direct && direct.complete && direct.naturalWidth > 0) {
      return direct;
    }
    for (let offset = 1; offset < TOTAL_FRAMES; offset++) {
      const prev = imgs[frameIdx - offset];
      if (prev && prev.complete && prev.naturalWidth > 0) return prev;
      const next = imgs[frameIdx + offset];
      if (next && next.complete && next.naturalWidth > 0) return next;
    }
    return null;
  }, []);

  // Draw cover-fitted image to cached canvas context
  const drawCover = useCallback((ctx, img, w, h, alpha = 1) => {
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const canvasRatio = w / h;
    let drawW, drawH, drawX, drawY;

    if (canvasRatio > imgRatio) {
      drawW = w;
      drawH = w / imgRatio;
      drawX = 0;
      drawY = (h - drawH) / 2;
    } else {
      drawH = h;
      drawW = h * imgRatio;
      drawX = (w - drawW) / 2;
      drawY = 0;
    }

    if (alpha < 1) {
      ctx.globalAlpha = alpha;
    } else {
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  }, []);

  // Render exact sub-frame position with crossfade blending
  const renderFrame = useCallback((exactFrame) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!ctxRef.current) {
      ctxRef.current = canvas.getContext('2d', { alpha: false });
    }
    const ctx = ctxRef.current;
    if (!ctx) return;

    const { w, h, dpr } = viewportRef.current;
    if (w <= 0 || h <= 0) return;

    const frameA = Math.min(TOTAL_FRAMES - 1, Math.max(0, Math.floor(exactFrame)));
    const frameB = Math.min(TOTAL_FRAMES - 1, frameA + 1);
    const blend = exactFrame - frameA;

    const imgA = getBestImage(frameA);
    if (!imgA) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawCover(ctx, imgA, w, h, 1);

    // Sub-frame crossfade for silky-smooth motion between frames
    if (frameB !== frameA && blend > 0.015) {
      const imgB = imagesRef.current[frameB];
      if (imgB && imgB.complete && imgB.naturalWidth > 0 && imgB !== imgA) {
        drawCover(ctx, imgB, w, h, blend);
      }
    }

    ctx.globalAlpha = 1;
    ctx.restore();
    lastRenderedFrameRef.current = exactFrame;
  }, [drawCover, getBestImage]);

  // Progressive preloading with async decode()
  useEffect(() => {
    let isCancelled = false;

    const loadFrame = (idx, onComplete) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = getFramePath(idx);

      const finalize = () => {
        if (isCancelled) return;
        imagesRef.current[idx] = img;
        const currentExact = smoothProgressRef.current * (TOTAL_FRAMES - 1);
        if (Math.abs(currentExact - idx) < 2) {
          renderFrame(currentExact);
        }
        if (onComplete) onComplete();
      };

      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().then(finalize).catch(finalize);
        } else {
          finalize();
        }
      };
      img.onerror = () => {
        if (onComplete) onComplete();
      };
    };

    // Build priority queue:
    // 1) Frame 0 immediately, then frames 1..24 for smooth initial scroll
    // 2) Anchor frames (every 4th frame) for fast scrubbing
    // 3) All remaining frames in ascending order
    const queue = [];
    const seen = new Set([0]);

    for (let i = 1; i <= 24 && i < TOTAL_FRAMES; i++) {
      seen.add(i);
      queue.push(i);
    }
    for (let i = 28; i < TOTAL_FRAMES; i += 4) {
      if (!seen.has(i)) {
        seen.add(i);
        queue.push(i);
      }
    }
    for (let i = 1; i < TOTAL_FRAMES; i++) {
      if (!seen.has(i)) {
        seen.add(i);
        queue.push(i);
      }
    }

    let cursor = 0;
    const batchSize = 8;

    const loadNextBatch = () => {
      if (isCancelled || cursor >= queue.length) return;
      const batch = queue.slice(cursor, cursor + batchSize);
      cursor += batchSize;

      let pending = batch.length;
      batch.forEach((idx) => {
        loadFrame(idx, () => {
          pending--;
          if (pending === 0) {
            loadNextBatch();
          }
        });
      });
    };

    loadFrame(0, () => {
      if (!isCancelled) {
        renderFrame(smoothProgressRef.current * (TOTAL_FRAMES - 1));
        loadNextBatch();
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [renderFrame]);

  // Smooth RAF interpolation loop + cached viewport sizing
  useEffect(() => {
    const updateCanvasSize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));

      viewportRef.current = { w: rect.width, h: rect.height, dpr };

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      renderFrame(smoothProgressRef.current * (TOTAL_FRAMES - 1));
    };

    const syncDOM = (progress) => {
      const contentOpacity = Math.max(0, Math.min(1, 1 - (progress - 0.05) / 0.18));
      const contentY = progress * -60;

      if (contentInnerRef.current) {
        contentInnerRef.current.style.opacity = String(contentOpacity);
        contentInnerRef.current.style.transform = `translate3d(0, ${contentY}px, 0)`;
      }
      if (contentStageRef.current) {
        contentStageRef.current.style.pointerEvents = contentOpacity > 0.05 ? 'auto' : 'none';
      }
    };

    const tick = (now) => {
      const dt = lastTickTimeRef.current
        ? Math.min((now - lastTickTimeRef.current) / 1000, 0.05)
        : 0.016;
      lastTickTimeRef.current = now;

      const target = targetProgressRef.current;
      const current = smoothProgressRef.current;
      const diff = target - current;

      if (Math.abs(diff) < 0.00015) {
        smoothProgressRef.current = target;
        rafIdRef.current = null;
        lastTickTimeRef.current = 0;
      } else {
        // Frame-rate independent exponential smoothing
        const lerpAlpha = 1 - Math.exp(-18 * dt);
        smoothProgressRef.current = current + diff * lerpAlpha;
        rafIdRef.current = requestAnimationFrame(tick);
      }

      const nextProgress = smoothProgressRef.current;
      syncDOM(nextProgress);

      const exactFrame = nextProgress * (TOTAL_FRAMES - 1);
      if (Math.abs(exactFrame - lastRenderedFrameRef.current) > 0.003) {
        renderFrame(exactFrame);
      }
    };

    const startLoop = () => {
      if (!rafIdRef.current) {
        lastTickTimeRef.current = performance.now();
        rafIdRef.current = requestAnimationFrame(tick);
      }
    };

    const updateTargetProgress = () => {
      if (!sectionRef.current) return;
      const rect = sectionRef.current.getBoundingClientRect();
      const totalScrollable = sectionRef.current.offsetHeight - window.innerHeight;
      if (totalScrollable <= 0) return;

      const currentScroll = -rect.top;
      const progress = Math.min(Math.max(currentScroll / totalScrollable, 0), 1);
      targetProgressRef.current = progress;
      startLoop();
    };

    const handleResize = () => {
      updateCanvasSize();
      updateTargetProgress();
    };

    updateCanvasSize();
    updateTargetProgress();
    syncDOM(smoothProgressRef.current);

    window.addEventListener('scroll', updateTargetProgress, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    // Connect with Lenis smooth scroll instance
    let lenisUnbind = null;
    const attachLenis = () => {
      if (window.__lenis && typeof window.__lenis.on === 'function') {
        window.__lenis.on('scroll', updateTargetProgress);
        lenisUnbind = () => window.__lenis?.off('scroll', updateTargetProgress);
        return true;
      }
      return false;
    };

    if (!attachLenis()) {
      const interval = setInterval(() => {
        if (attachLenis()) {
          clearInterval(interval);
        }
      }, 50);
      setTimeout(() => clearInterval(interval), 3000);
    }

    return () => {
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
      window.removeEventListener('scroll', updateTargetProgress);
      window.removeEventListener('resize', handleResize);
      if (lenisUnbind) lenisUnbind();
    };
  }, [renderFrame]);

  return (
    <section className="hero-scroll-wrapper" id="home" ref={sectionRef}>
      {/* ── Sticky Viewport Container ── */}
      <div className="hero-sticky-container">
        
        {/* Canvas Background Sequence */}
        <canvas ref={canvasRef} className="hero-canvas" />

        {/* Cinematic Vignette & Atmospheric Mask */}
        <div className="hero-canvas-overlay" />
        
        {/* Background Ambient Glow Accents */}
        <div className="hero-ambient-lights" aria-hidden="true">
          <div className="hero-glow-crimson" />
          <div className="hero-glow-purple" />
          <div className="hero-grid-subtle" />
        </div>

        {/* ── Minimal Content Layer ── */}
        <div 
          ref={contentStageRef}
          className="hero-content-stage"
        >
          <div 
            ref={contentInnerRef}
            className="hero-content-inner"
          >
            {/* Available badge */}
            <div className="hero-status-badge">
              <span className="status-dot-pulse" />
              <span>Available for Opportunities</span>
            </div>

            {/* Name */}
            <h1 className="hero-name">
              Shubham <span className="hero-name-accent">More</span>
            </h1>

            {/* Role rotator */}
            <div className="hero-role-line">
              <AnimatePresence mode="wait">
                <motion.span
                  key={roleIndex}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.3, ease: 'easeOut' }}
                  className="hero-role-text"
                >
                  {personalInfo.roles[roleIndex]}
                </motion.span>
              </AnimatePresence>
            </div>

            {/* CTA Buttons */}
            <div className="hero-cta-row">
              <MagneticButton className="clickable">
                <Button
                  variant="primary"
                  size="lg"
                  href="#projects"
                  iconRight={<FaArrowRight />}
                >
                  View Projects
                </Button>
              </MagneticButton>
              
              <MagneticButton className="clickable">
                <a 
                  href="/Shubham_More_Resume.pdf" 
                  className="btn btn-outline hero-resume-btn clickable"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <FaDownload />
                  Resume
                </a>
              </MagneticButton>
            </div>

            {/* Scroll prompt */}
            <div className="hero-scroll-prompt">
              <div className="scroll-mouse-icon">
                <span className="scroll-wheel-dot" />
              </div>
              <span className="scroll-prompt-text">Scroll to explore</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
