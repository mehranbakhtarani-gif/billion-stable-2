import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { LayoutGroup, m } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { GLOBAL_SPRING_TRANSITION } from '../../lib/smartMotion';

export interface SegmentedStripItem {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
}

interface ScrollableSegmentedStripProps {
  items: SegmentedStripItem[];
  value: string | null;
  onValueChange: (value: string) => void;
  'aria-label': string;
  size?: 'sm' | 'md' | 'lg';
  tabWidth?: string;
  className?: string;
  centerWhenFits?: boolean;
  /** Default true for RTL Persian layout when items are passed with `.reverse()` inside `dir="ltr"` */
  rtlReversed?: boolean;
  /** Use 'dark' when mounted on a dark obsidian modal header bar that stays dark in Light mode */
  surface?: 'auto' | 'dark';
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { shell: string; track: string; tab: string }> = {
  sm: {
    shell: 'p-1 rounded-xl sm:rounded-2xl gap-1',
    track: 'gap-1',
    tab: 'min-h-[28px] sm:min-h-[32px] px-2.5 sm:px-3 py-1 text-xs sm:text-[11.5px] rounded-lg sm:rounded-xl',
  },
  md: {
    shell: 'p-1 rounded-2xl gap-1',
    track: 'gap-1',
    tab: 'min-h-[36px] px-3.5 py-1.5 text-xs rounded-xl',
  },
  lg: {
    shell: 'p-1.5 rounded-2xl gap-1.5',
    track: 'gap-1.5',
    tab: 'min-h-[40px] px-4 py-2 text-xs rounded-xl',
  },
};

/**
 * Ultra-fluid 60fps/120fps GPU-composited horizontal segmented tab strip powered by
 * Framer Motion `<LayoutGroup>` + shared `layoutId` spring indicator.
 */
export const ScrollableSegmentedStrip: React.FC<ScrollableSegmentedStripProps> = ({
  items,
  value,
  onValueChange,
  'aria-label': ariaLabel,
  size = 'sm',
  tabWidth,
  className = '',
  centerWhenFits = true,
  rtlReversed = true,
  surface = 'auto',
}) => {
  const stripId = useId();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const [overflowState, setOverflowState] = useState<{
    isOverflowing: boolean;
    canScrollLeft: boolean;
    canScrollRight: boolean;
  }>({
    isOverflowing: false,
    canScrollLeft: false,
    canScrollRight: false,
  });

  const measureOverflow = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const isOverflowing = maxScroll > 6;
    if (!isOverflowing) {
      setOverflowState((prev) =>
        !prev.isOverflowing && !prev.canScrollLeft && !prev.canScrollRight
          ? prev
          : { isOverflowing: false, canScrollLeft: false, canScrollRight: false }
      );
      return;
    }
    const left = el.scrollLeft;
    const canScrollLeft = left > 4;
    const canScrollRight = left < maxScroll - 4;
    setOverflowState((prev) =>
      prev.isOverflowing === isOverflowing &&
      prev.canScrollLeft === canScrollLeft &&
      prev.canScrollRight === canScrollRight
        ? prev
        : { isOverflowing, canScrollLeft, canScrollRight }
    );
  }, []);

  // Align RTL reversed strip on initial mount or when item set changes
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const raf = window.requestAnimationFrame(() => {
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      if (maxScroll > 6 && rtlReversed) {
        el.scrollLeft = maxScroll;
      }
      measureOverflow();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [items.length, rtlReversed, measureOverflow]);

  // Keep active tab centered into view when value changes
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    if (maxScroll <= 6) return;
    const raf = window.requestAnimationFrame(() => {
      const activeBtn = value !== null ? buttonRefs.current.get(value) : undefined;
      if (activeBtn) {
        const target = Math.max(
          0,
          Math.min(maxScroll, activeBtn.offsetLeft - el.clientWidth / 2 + activeBtn.offsetWidth / 2)
        );
        el.scrollTo({ left: target, behavior: 'smooth' });
      }
      measureOverflow();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [value, measureOverflow]);

  useEffect(() => {
    const el = scrollerRef.current;
    const track = trackRef.current;
    if (!el) return;
    measureOverflow();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        measureOverflow();
      });
      ro.observe(el);
      if (track) ro.observe(track);
    }
    const onResize = () => measureOverflow();
    window.addEventListener('resize', onResize, { passive: true });
    let cancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (cancelled) return;
        measureOverflow();
      });
    }
    return () => {
      cancelled = true;
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [measureOverflow]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollerRef.current;
    if (!el) return;
    if (el.scrollWidth <= el.clientWidth + 4) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(delta) > 0) {
      el.scrollLeft += delta;
      measureOverflow();
    }
  };

  const scrollByStep = (dir: 'left' | 'right') => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(130, Math.round(el.clientWidth * 0.6));
    el.scrollBy({ left: dir === 'left' ? -step : step, behavior: 'smooth' });
  };

  const sizeTokens = SIZE_CLASSES[size];
  const edgeFadeMask = overflowState.isOverflowing
    ? overflowState.canScrollLeft && overflowState.canScrollRight
      ? 'linear-gradient(to right, transparent 0px, black 14px, black calc(100% - 14px), transparent 100%)'
      : overflowState.canScrollLeft
        ? 'linear-gradient(to right, transparent 0px, black 14px, black 100%)'
        : overflowState.canScrollRight
          ? 'linear-gradient(to right, black 0px, black calc(100% - 14px), transparent 100%)'
          : undefined
    : undefined;

  return (
    <div
      dir="ltr"
      className={`apex-strip-shell relative min-w-0 max-w-full flex items-center overflow-hidden ${sizeTokens.shell} ${
        surface === 'dark' ? 'apex-seg-on-dark' : ''
      } ${className}`}
    >
      {overflowState.isOverflowing && (
        <button
          type="button"
          onClick={() => scrollByStep('left')}
          disabled={!overflowState.canScrollLeft}
          aria-label="اسکرول به چپ"
          className={`inline-flex items-center justify-center w-7 self-stretch rounded-xl transition-all shrink-0 z-10 ${
            overflowState.canScrollLeft
              ? 'apex-seg-btn active:scale-95 cursor-pointer'
              : 'bg-transparent border border-transparent opacity-30 cursor-default'
          }`}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      )}

      <div
        ref={scrollerRef}
        onScroll={measureOverflow}
        onWheel={handleWheel}
        onPointerDownCapture={(e) => e.stopPropagation()}
        onTouchMoveCapture={(e) => e.stopPropagation()}
        style={
          edgeFadeMask
            ? {
                maskImage: edgeFadeMask,
                WebkitMaskImage: edgeFadeMask,
              }
            : undefined
        }
        className={`apex-hscroll-strip snap-x snap-proximity no-scrollbar min-w-0 flex-1 overflow-x-auto overflow-y-hidden ${
          centerWhenFits && !overflowState.isOverflowing ? 'flex justify-center' : 'flex justify-start'
        }`}
      >
        <LayoutGroup id={`seg-strip-${stripId}`}>
          <div
            ref={trackRef}
            role="tablist"
            aria-label={ariaLabel}
            className={`relative inline-flex shrink-0 items-center ${sizeTokens.track}`}
          >
            {items.map((item) => {
              const isSelected = item.value === value;
              return (
                <button
                  key={item.value}
                  ref={(node) => {
                    if (node) buttonRefs.current.set(item.value, node);
                    else buttonRefs.current.delete(item.value);
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  data-selected={isSelected ? 'true' : undefined}
                  disabled={item.disabled}
                  onClick={() => {
                    if (!item.disabled && item.value !== value) {
                      onValueChange(item.value);
                    }
                  }}
                  style={tabWidth ? { minWidth: tabWidth } : undefined}
                  className={`snap-start apex-squash-press apex-seg-tab relative z-10 inline-flex items-center justify-center whitespace-nowrap select-none ${sizeTokens.tab} ${
                    isSelected ? 'apex-seg-tab--active' : ''
                  } ${item.disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  {isSelected && (
                    <m.span
                      layoutId={`seg-pill-${stripId}`}
                      transition={GLOBAL_SPRING_TRANSITION}
                      aria-hidden="true"
                      className="apex-seg-lens pointer-events-none absolute inset-0 rounded-xl will-change-transform"
                    />
                  )}
                  <span className="apex-seg-label relative z-10">{item.label}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </div>

      {overflowState.isOverflowing && (
        <button
          type="button"
          onClick={() => scrollByStep('right')}
          disabled={!overflowState.canScrollRight}
          aria-label="اسکرول به راست"
          className={`inline-flex items-center justify-center w-7 self-stretch rounded-xl transition-all shrink-0 z-10 ${
            overflowState.canScrollRight
              ? 'apex-seg-btn active:scale-95 cursor-pointer'
              : 'bg-transparent border border-transparent opacity-30 cursor-default'
          }`}
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

export default ScrollableSegmentedStrip;

