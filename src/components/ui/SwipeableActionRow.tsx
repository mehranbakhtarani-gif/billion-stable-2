import React, { useRef, useState } from 'react';
import { m, useMotionValue, useTransform } from 'framer-motion';
import { GLOBAL_SPRING_TRANSITION } from '../../lib/smartMotion';
import { triggerHaptic } from '../../lib/haptics';

export interface SwipeActionConfig {
  label: string;
  icon: React.ReactNode;
  toneClass: string; // e.g. 'bg-emerald-600 text-white'
  onTrigger: () => void;
  disabled?: boolean;
}

interface SwipeableActionRowProps {
  children: React.ReactNode;
  leftSwipeAction?: SwipeActionConfig; // Triggered when dragging toward left (offset.x < -threshold)
  rightSwipeAction?: SwipeActionConfig; // Triggered when dragging toward right (offset.x > threshold)
  thresholdPx?: number;
  className?: string;
  disabled?: boolean;
}

/**
 * GPU-accelerated horizontal swipe container powered by Framer Motion (`domMax` `m.div`).
 * Designed for RTL financial cards/rows (Cheques, Invoices, Receivables) with haptic threshold detents.
 */
export const SwipeableActionRow: React.FC<SwipeableActionRowProps> = ({
  children,
  leftSwipeAction,
  rightSwipeAction,
  thresholdPx = 72,
  className = '',
  disabled = false,
}) => {
  const x = useMotionValue(0);
  const crossedThresholdRef = useRef<'left' | 'right' | null>(null);
  const [activeSide, setActiveSide] = useState<'left' | 'right' | null>(null);

  // Backdrop opacity tracks drag displacement on GPU
  const leftIndicatorOpacity = useTransform(x, [-thresholdPx, -14, 0], [1, 0.35, 0]);
  const rightIndicatorOpacity = useTransform(x, [0, 14, thresholdPx], [0, 0.35, 1]);

  if (disabled || (!leftSwipeAction && !rightSwipeAction)) {
    return <div className={className}>{children}</div>;
  }

  const canLeft = Boolean(leftSwipeAction && !leftSwipeAction.disabled);
  const canRight = Boolean(rightSwipeAction && !rightSwipeAction.disabled);

  return (
    <div className={`relative overflow-hidden rounded-2xl ${className}`}>
      {/* Right-side revealed action (appears when swiping left: x < 0, placed on end/right edge) */}
      {canLeft && leftSwipeAction && (
        <m.div
          style={{ opacity: leftIndicatorOpacity }}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 left-0 w-36 flex items-center justify-start px-4 gap-2 text-xs font-bold ${leftSwipeAction.toneClass} ${
            activeSide === 'left' ? 'brightness-110' : ''
          }`}
        >
          {leftSwipeAction.icon}
          <span className="whitespace-nowrap">{leftSwipeAction.label}</span>
        </m.div>
      )}

      {/* Left-side revealed action (appears when swiping right: x > 0) */}
      {canRight && rightSwipeAction && (
        <m.div
          style={{ opacity: rightIndicatorOpacity }}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 right-0 w-36 flex items-center justify-end px-4 gap-2 text-xs font-bold ${rightSwipeAction.toneClass} ${
            activeSide === 'right' ? 'brightness-110' : ''
          }`}
        >
          <span className="whitespace-nowrap">{rightSwipeAction.label}</span>
          {rightSwipeAction.icon}
        </m.div>
      )}

      {/* Draggable Foreground Card/Row */}
      <m.div
        style={{ x, touchAction: 'pan-y' }}
        drag="x"
        dragDirectionLock
        dragConstraints={{
          left: canLeft ? -132 : 0,
          right: canRight ? 132 : 0,
        }}
        dragElastic={0.18}
        dragSnapToOrigin
        transition={GLOBAL_SPRING_TRANSITION}
        onDrag={(_e, info) => {
          if (canLeft && info.offset.x <= -thresholdPx) {
            if (crossedThresholdRef.current !== 'left') {
              crossedThresholdRef.current = 'left';
              setActiveSide('left');
              triggerHaptic('light');
            }
          } else if (canRight && info.offset.x >= thresholdPx) {
            if (crossedThresholdRef.current !== 'right') {
              crossedThresholdRef.current = 'right';
              setActiveSide('right');
              triggerHaptic('light');
            }
          } else if (crossedThresholdRef.current !== null) {
            crossedThresholdRef.current = null;
            setActiveSide(null);
          }
        }}
        onDragEnd={(_e, info) => {
          const offsetX = info.offset.x;
          const velX = info.velocity.x;
          const triggeredLeft =
            canLeft && (offsetX <= -thresholdPx || (offsetX <= -36 && velX < -380));
          const triggeredRight =
            canRight && (offsetX >= thresholdPx || (offsetX >= 36 && velX > 380));

          crossedThresholdRef.current = null;
          setActiveSide(null);

          if (triggeredLeft && leftSwipeAction) {
            triggerHaptic('success', true);
            leftSwipeAction.onTrigger();
          } else if (triggeredRight && rightSwipeAction) {
            triggerHaptic('medium', true);
            rightSwipeAction.onTrigger();
          }
        }}
        className="relative z-10 will-change-transform"
      >
        {children}
      </m.div>
    </div>
  );
};
