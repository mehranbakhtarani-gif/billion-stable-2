import React, { useRef } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { GLOBAL_SPRING_TRANSITION } from '../../lib/smartMotion';

interface AnimatedTabPanelProps {
  tabKey: string;
  /** Ordered list of tab keys (in visual RTL order, first = rightmost) for natural directional slide */
  tabOrder?: readonly string[];
  className?: string;
  children: React.ReactNode;
}

/**
 * Ultra-smooth, non-blocking 60fps/120fps GPU-composited tab panel transition using LazyMotion.
 * Automatically computes RTL directional slide (forward/backward) from `tabOrder`.
 */
export const AnimatedTabPanel: React.FC<AnimatedTabPanelProps> = ({
  tabKey,
  tabOrder,
  className = '',
  children,
}) => {
  const prevKeyRef = useRef<string>(tabKey);
  const dirRef = useRef<'forward' | 'backward' | 'fade'>('fade');

  if (prevKeyRef.current !== tabKey) {
    if (tabOrder && tabOrder.length > 1) {
      const prevIdx = tabOrder.indexOf(prevKeyRef.current);
      const nextIdx = tabOrder.indexOf(tabKey);
      if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
        dirRef.current = nextIdx > prevIdx ? 'forward' : 'backward';
      } else {
        dirRef.current = 'fade';
      }
    } else {
      dirRef.current = 'fade';
    }
    prevKeyRef.current = tabKey;
  }

  const slideX = dirRef.current === 'forward' ? 14 : dirRef.current === 'backward' ? -14 : 0;

  return (
    <AnimatePresence mode="wait" initial={false}>
      <m.div
        key={tabKey}
        initial={{ opacity: 0, x: slideX, scale: 0.99 }}
        animate={{ opacity: 1, x: 0, scale: 1 }}
        exit={{
          opacity: 0,
          x: -slideX,
          scale: 0.99,
          transition: { duration: 0.12, ease: [0.4, 0, 1, 1] },
        }}
        transition={GLOBAL_SPRING_TRANSITION}
        className={`will-change-transform ${className}`}
      >
        {children}
      </m.div>
    </AnimatePresence>
  );
};

