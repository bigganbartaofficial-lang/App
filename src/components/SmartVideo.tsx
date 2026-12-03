import React, { forwardRef, useCallback, useEffect, useRef } from 'react';

const VIDEO_PLAY_EVENT = 'strikr:video-play';

export interface SmartVideoProps extends React.VideoHTMLAttributes<HTMLVideoElement> {
  /** Fraction (0..1) of video height that must remain visible before auto-pausing on scroll. Default: 0.35 */
  pauseThreshold?: number;
}

export const SmartVideo = forwardRef<HTMLVideoElement, SmartVideoProps>(
  ({ pauseThreshold = 0.35, onPlay, ...rest }, forwardedRef) => {
    const localRef = useRef<HTMLVideoElement | null>(null);

    const setRefs = useCallback(
      (node: HTMLVideoElement | null) => {
        localRef.current = node;
        if (typeof forwardedRef === 'function') {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef]
    );

    const pauseIfHidden = useCallback(() => {
      const el = localRef.current;
      if (!el || el.paused) return;

      if (document.hidden) {
        el.pause();
        return;
      }

      const rect = el.getBoundingClientRect();
      if (rect.height <= 0 || rect.width <= 0) {
        el.pause();
        return;
      }

      const vwTop = Math.max(0, rect.top);
      const vwBottom = Math.min(window.innerHeight, rect.bottom);
      const vwVisible = Math.max(0, vwBottom - vwTop);
      if (vwVisible / rect.height < pauseThreshold) {
        el.pause();
        return;
      }

      // Also check clipping/scrollable ancestor containers (e.g., Reels scroller, Chat room, Modals)
      let parent = el.parentElement;
      while (parent && parent !== document.body && parent !== document.documentElement) {
        const style = window.getComputedStyle(parent);
        if (/(auto|scroll|hidden|clip)/.test(style.overflowY)) {
          const pRect = parent.getBoundingClientRect();
          const cTop = Math.max(pRect.top, rect.top);
          const cBottom = Math.min(pRect.bottom, rect.bottom);
          const cVisible = Math.max(0, cBottom - cTop);
          if (cVisible / rect.height < pauseThreshold) {
            el.pause();
            return;
          }
        }
        parent = parent.parentElement;
      }
    }, [pauseThreshold]);

    useEffect(() => {
      const el = localRef.current;
      if (!el) return;

      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting || entry.intersectionRatio < pauseThreshold) {
              if (!el.paused) el.pause();
            }
          });
        },
        { root: null, threshold: [0, pauseThreshold, 0.5] }
      );
      observer.observe(el);

      let rafId = 0;
      const handleScrollOrResize = () => {
        if (el.paused) return;
        if (rafId) window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(pauseIfHidden);
      };

      const handleVisibility = () => {
        if (document.hidden && !el.paused) el.pause();
      };

      const handleOtherVideoPlay = (ev: Event) => {
        const activeEl = (ev as CustomEvent<HTMLVideoElement | null>).detail;
        if (activeEl && activeEl !== el && !el.paused) {
          el.pause();
        }
      };

      window.addEventListener('scroll', handleScrollOrResize, { capture: true, passive: true });
      window.addEventListener('resize', handleScrollOrResize, { passive: true });
      document.addEventListener('visibilitychange', handleVisibility);
      window.addEventListener(VIDEO_PLAY_EVENT, handleOtherVideoPlay);

      return () => {
        observer.disconnect();
        if (rafId) window.cancelAnimationFrame(rafId);
        window.removeEventListener('scroll', handleScrollOrResize, { capture: true });
        window.removeEventListener('resize', handleScrollOrResize);
        document.removeEventListener('visibilitychange', handleVisibility);
        window.removeEventListener(VIDEO_PLAY_EVENT, handleOtherVideoPlay);
        if (!el.paused) {
          el.pause();
        }
      };
    }, [pauseThreshold, pauseIfHidden]);

    const handlePlay: React.ReactEventHandler<HTMLVideoElement> = (e) => {
      window.dispatchEvent(new CustomEvent(VIDEO_PLAY_EVENT, { detail: e.currentTarget }));
      onPlay?.(e);
    };

    return <video ref={setRefs} onPlay={handlePlay} {...rest} />;
  }
);

SmartVideo.displayName = 'SmartVideo';
