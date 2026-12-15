import React from 'react';
import { m, type Variants } from 'framer-motion';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Maximize2,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';

interface SortableDashboardCardProps {
  id: string;
  title: string;
  colSpanClass: string;
  isCustomizing: boolean;
  isAnyDragging?: boolean;
  itemVariants?: Variants;
  canHide: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveStep?: (id: string, direction: 'up' | 'down') => void;
  onHide?: (id: string) => void;
  onCustomize?: (id: string) => void;
  onExpand?: (id: string) => void;
  children: (dragControls: React.ReactNode) => React.ReactNode;
}

export const SortableDashboardCard = React.forwardRef<HTMLDivElement, SortableDashboardCardProps>(
  (
    {
      id,
      title,
      colSpanClass,
      isCustomizing,
      isAnyDragging = false,
      itemVariants,
      canHide,
      canMoveUp = false,
      canMoveDown = false,
      onMoveStep,
      onHide,
      onCustomize,
      onExpand,
      children,
    },
    forwardedRef
  ) => {
    const {
      attributes,
      listeners,
      setNodeRef,
      setActivatorNodeRef,
      transform,
      transition,
      isDragging,
    } = useSortable({
      id,
      transition: {
        duration: 210,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    });

    const mergedRef = React.useCallback(
      (node: HTMLDivElement | null) => {
        setNodeRef(node);
        if (typeof forwardedRef === 'function') {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [setNodeRef, forwardedRef]
    );

    const style: React.CSSProperties = {
      transform: CSS.Translate.toString(transform),
      transition,
    };

    const stopPointer = (e: React.PointerEvent) => {
      e.stopPropagation();
    };

    const dragControls = (
      <div className="inline-flex items-center gap-1 shrink-0 flex-wrap">
        <button
          ref={setActivatorNodeRef}
          type="button"
          data-drag-handle="true"
          {...attributes}
          {...listeners}
          title={`کشیدن برای جابه‌جایی «${title}»`}
          aria-label={`جابه‌جایی کارت ${title}`}
          className={`h-8 rounded-lg border inline-flex items-center justify-center gap-1 touch-none select-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/45 ${
            isDragging
              ? 'px-2 cursor-grabbing bg-cyan-500 border-cyan-400 text-slate-950 shadow-sm'
              : isCustomizing
                ? 'px-2 cursor-grab bg-cyan-500/15 dark:bg-cyan-400/15 border-cyan-400/45 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20'
                : 'w-8 cursor-grab border-transparent text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] hover:border-slate-200 dark:hover:border-white/[0.10]'
          }`}
        >
          <GripVertical className="w-4 h-4 shrink-0" />
          {isCustomizing && <span className="text-[11px] font-bold">جابه‌جایی</span>}
        </button>

        {isCustomizing && onMoveStep && (
          <>
            <button
              type="button"
              disabled={!canMoveUp}
              onPointerDown={stopPointer}
              onClick={(e) => {
                e.stopPropagation();
                onMoveStep(id, 'up');
              }}
              title={`انتقال «${title}» به جایگاه قبلی`}
              aria-label={`انتقال کارت ${title} به بالا`}
              className="h-8 w-8 rounded-lg border border-slate-200/80 dark:border-white/[0.10] bg-white/80 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-300 hover:border-cyan-400/45 disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowUp className="w-3.5 h-3.5 shrink-0" />
            </button>
            <button
              type="button"
              disabled={!canMoveDown}
              onPointerDown={stopPointer}
              onClick={(e) => {
                e.stopPropagation();
                onMoveStep(id, 'down');
              }}
              title={`انتقال «${title}» به جایگاه بعدی`}
              aria-label={`انتقال کارت ${title} به پایین`}
              className="h-8 w-8 rounded-lg border border-slate-200/80 dark:border-white/[0.10] bg-white/80 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-300 hover:border-cyan-400/45 disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowDown className="w-3.5 h-3.5 shrink-0" />
            </button>
          </>
        )}

        {onExpand && (
          <button
            type="button"
            onPointerDown={stopPointer}
            onClick={(e) => {
              e.stopPropagation();
              onExpand(id);
            }}
            title={`نمایش «${title}» در ابعاد کامل`}
            aria-label={`نمایش در ابعاد کامل ${title}`}
            className="h-8 w-8 rounded-lg border border-transparent text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] hover:border-slate-200 dark:hover:border-white/[0.10] inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/45"
          >
            <Maximize2 className="w-3.5 h-3.5 shrink-0" />
          </button>
        )}

        {onCustomize && (
          <button
            type="button"
            onPointerDown={stopPointer}
            onClick={(e) => {
              e.stopPropagation();
              onCustomize(id);
            }}
            title={`تنظیمات کارت «${title}»`}
            aria-label={`تنظیمات کارت ${title}`}
            className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/45 ${
              isCustomizing
                ? 'border-cyan-400/45 bg-white/85 dark:bg-white/[0.06] text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/15'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] hover:border-slate-200 dark:hover:border-white/[0.10]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
          </button>
        )}

        {isCustomizing && canHide && onHide && (
          <button
            type="button"
            onPointerDown={stopPointer}
            onClick={(e) => {
              e.stopPropagation();
              onHide(id);
            }}
            title={`حذف «${title}» از داشبورد`}
            aria-label={`حذف کارت ${title}`}
            className="h-8 w-8 rounded-lg border border-slate-200/80 dark:border-white/[0.10] bg-white/80 dark:bg-white/[0.05] text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-400/50 inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
          </button>
        )}
      </div>
    );

    return (
      <div
        ref={mergedRef}
        style={style}
        data-bento-slot="true"
        data-hover-elevate={isDragging || isAnyDragging || isCustomizing ? 'off' : undefined}
        className={`${colSpanClass} relative flex flex-col min-w-0 rounded-2xl ${
          isDragging ? 'z-30 opacity-40' : 'z-0 hover:z-20 focus-within:z-20'
        }`}
      >
        <m.div
          variants={itemVariants}
          layout={!isDragging && !isAnyDragging ? 'position' : false}
          className={`apex-bento-motion-item flex-1 flex flex-col min-w-0 rounded-2xl transition-shadow will-change-transform ${
            isDragging
              ? 'ring-2 ring-dashed ring-cyan-400/80'
              : isCustomizing
                ? 'ring-1 ring-dashed ring-cyan-400/60 hover:ring-cyan-400 select-none'
                : ''
          }`}
        >
          {children(dragControls)}
        </m.div>
      </div>
    );
  }
);

SortableDashboardCard.displayName = 'SortableDashboardCard';
