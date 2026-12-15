import React, { useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { m, type Variants } from 'framer-motion';
import {
  closestCenter,
  defaultDropAnimationSideEffects,
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  DropAnimation,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDown,
  ArrowUp,
  CreditCard,
  GripVertical,
  Maximize2,
  Package,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { DashboardKpiCardId } from '../../lib/dashboardLayout';
import { BentoKpiCardSkeleton } from './DashboardCardSkeletons';
import { AnimatedMetricValue } from '../ui/AnimatedMetricValue';
import { useAdaptivePerformance } from '../../lib/smartMotion';

export type SparklineTone = 'emerald' | 'indigo' | 'coral';

export interface BentoSummaryCardItem {
  id: DashboardKpiCardId;
  kicker?: string;
  title: string;
  amount: string;
  unitText: string;
  badgeText: string;
  tone: SparklineTone;
  amountAccent?: 'default' | 'indigo' | 'emerald' | 'coral';
  surfaceToneClass?: string;
  subtext?: string;
  sparkline: number[];
  /** Optional prior-period sparkline points for Period-over-Period overlay */
  previousSparkline?: number[];
  /** Percentage change vs previous period (e.g. +14.2 or -6.5) */
  periodDeltaPct?: number;
  /** Human-readable prior period value label */
  previousPeriodText?: string;
  onClick: () => void;
}

const KPI_ICON_MAP: Record<DashboardKpiCardId, React.ComponentType<{ className?: string }>> = {
  balance: Wallet,
  receivables: CreditCard,
  inventory: Package,
};

function buildSmoothSparklinePaths(values: number[], width = 260, height = 46): {
  linePath: string;
  areaPath: string;
} {
  const safe = values.length >= 2 ? values : [12, 18, 15, 22, 20, 28, 26, 34];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const range = max - min || 1;
  const padY = 6;
  const usableH = height - padY * 2;
  const stepX = width / (safe.length - 1);

  const pts = safe.map((v, i) => ({
    x: Number((i * stepX).toFixed(2)),
    y: Number((height - padY - ((v - min) / range) * usableH).toFixed(2)),
  }));

  let line = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = Number(((p0.x + p1.x) / 2).toFixed(2));
    line += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }

  const area = `${line} L ${pts[pts.length - 1].x} ${height} L ${pts[0].x} ${height} Z`;
  return { linePath: line, areaPath: area };
}

const TONE_CONFIG: Record<
  SparklineTone,
  {
    stroke: string;
    glow: string;
    trendText: string;
    iconTone: string;
    topSpecular: string;
  }
> = {
  emerald: {
    stroke: '#34D399',
    glow: 'rgba(52, 211, 153, 0.45)',
    trendText: 'text-emerald-600 dark:text-emerald-400',
    iconTone: 'apex-kpi-icon-accent text-cyan-600 dark:text-[#38BDF8] dark:drop-shadow-[0_0_8px_rgba(56,189,248,0.45)]',
    topSpecular: 'apex-kpi-specular-accent from-transparent via-cyan-400/75 to-transparent',
  },
  indigo: {
    stroke: 'var(--accent-primary, #38BDF8)',
    glow: 'var(--accent-primary-glow, rgba(56, 189, 248, 0.48))',
    trendText: 'text-emerald-600 dark:text-emerald-400',
    iconTone: 'apex-kpi-icon-accent text-cyan-600 dark:text-[#38BDF8] dark:drop-shadow-[0_0_8px_rgba(56,189,248,0.45)]',
    topSpecular: 'apex-kpi-specular-accent from-transparent via-cyan-400/70 to-transparent',
  },
  coral: {
    stroke: 'var(--accent-secondary, #A855F7)',
    glow: 'var(--accent-secondary-glow, rgba(168, 85, 247, 0.46))',
    trendText: 'text-rose-600 dark:text-rose-400',
    iconTone: 'text-violet-600 dark:text-[#A78BFA] dark:drop-shadow-[0_0_8px_rgba(167,139,250,0.45)]',
    topSpecular: 'apex-kpi-specular-secondary from-transparent via-violet-400/75 to-transparent',
  },
};

const dropAnimation: DropAnimation = {
  duration: 210,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: '0.32',
      },
    },
  }),
};

function buildAlignedSparklinePaths(
  current: number[],
  previous?: number[],
  width = 260,
  height = 46
): {
  linePath: string;
  areaPath: string;
  prevLinePath: string | null;
} {
  const safeCur = current.length >= 2 ? current : [12, 18, 15, 22, 20, 28, 26, 34];
  const safePrev = previous && previous.length >= 2 ? previous : null;
  const allVals = safePrev ? [...safeCur, ...safePrev] : safeCur;
  const min = Math.min(...allVals);
  const max = Math.max(...allVals);
  const range = max - min || 1;
  const padY = 6;
  const usableH = height - padY * 2;

  const toPath = (vals: number[]) => {
    const stepX = width / (vals.length - 1);
    const pts = vals.map((v, i) => ({
      x: Number((i * stepX).toFixed(2)),
      y: Number((height - padY - ((v - min) / range) * usableH).toFixed(2)),
    }));
    let line = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = Number(((p0.x + p1.x) / 2).toFixed(2));
      line += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    const area = `${line} L ${pts[pts.length - 1].x} ${height} L ${pts[0].x} ${height} Z`;
    return { line, area };
  };

  const cur = toPath(safeCur);
  const prev = safePrev ? toPath(safePrev) : null;
  return {
    linePath: cur.line,
    areaPath: cur.area,
    prevLinePath: prev ? prev.line : null,
  };
}

const SparklineSvg: React.FC<{
  data: number[];
  previousData?: number[];
  showComparison?: boolean;
  compact?: boolean;
  tone: SparklineTone;
}> = ({ data, previousData, showComparison = false, compact = false, tone }) => {
  const uid = useId().replace(/:/g, '');
  const { renderQuality, effectiveTier, hardwareHint } = useAdaptivePerformance();
  const skipMotion =
    renderQuality === 'max_performance' ||
    effectiveTier === 'eco' ||
    hardwareHint.prefersReducedMotion;
  const cfg = TONE_CONFIG[tone];
  const { linePath, areaPath, prevLinePath } = showComparison
    ? buildAlignedSparklinePaths(data, previousData)
    : { ...buildSmoothSparklinePaths(data), prevLinePath: null };

  return (
    <div
      className={`w-full overflow-hidden ${compact ? 'h-8 mt-2' : 'h-11 mt-3'}`}
      dir="ltr"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 260 46"
        preserveAspectRatio="none"
        className="w-full h-full overflow-visible"
      >
        <defs>
          <linearGradient id={`sparkGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={cfg.stroke} stopOpacity="0.28" />
            <stop offset="100%" stopColor={cfg.stroke} stopOpacity="0.01" />
          </linearGradient>
          <filter id={`sparkGlow-${uid}`} x="-10%" y="-30%" width="120%" height="160%">
            <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor={cfg.glow} />
          </filter>
        </defs>
        <m.path
          d={areaPath}
          fill={`url(#sparkGrad-${uid})`}
          initial={false}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        />
        {showComparison && prevLinePath && (
          <m.path
            d={prevLinePath}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.38"
            strokeWidth="1.6"
            strokeDasharray="4 3"
            strokeLinecap="round"
            initial={false}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
            className="text-slate-500 dark:text-slate-300"
          />
        )}
        <m.path
          d={linePath}
          fill="none"
          stroke={cfg.stroke}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={skipMotion ? undefined : `url(#sparkGlow-${uid})`}
          initial={false}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
    </div>
  );
};

interface KpiCardContentProps {
  card: BentoSummaryCardItem;
  isCustomizing: boolean;
  isDragging?: boolean;
  isOverlay?: boolean;
  balanceGlowClass?: string;
  showPeriodComparison?: boolean;
  compact?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveStep?: (id: DashboardKpiCardId, direction: 'up' | 'down') => void;
  onExpand?: (id: DashboardKpiCardId) => void;
  onCustomize?: (id: DashboardKpiCardId) => void;
  onRemove?: (id: DashboardKpiCardId) => void;
  dragHandleRef?: (element: HTMLElement | null) => void;
  dragHandleProps?: React.ButtonHTMLAttributes<HTMLButtonElement>;
}

const KpiCardSurface: React.FC<KpiCardContentProps> = ({
  card,
  isCustomizing,
  isDragging = false,
  isOverlay = false,
  balanceGlowClass: _balanceGlowClass = 'apex-bento-glow-neutral',
  showPeriodComparison = false,
  compact = false,
  canMoveUp = false,
  canMoveDown = false,
  onMoveStep,
  onExpand,
  onCustomize,
  onRemove,
  dragHandleRef,
  dragHandleProps,
}) => {
  const cfg = TONE_CONFIG[card.tone];
  const KpiIcon = KPI_ICON_MAP[card.id] || TrendingUp;
  const resolvedIconTone =
    card.id === 'inventory'
      ? 'text-violet-600 dark:text-[#A78BFA] dark:drop-shadow-[0_0_8px_rgba(167,139,250,0.5)]'
      : cfg.iconTone;
  const amountColor = 'text-slate-900 dark:text-white';

  const stopPointer = (e: React.PointerEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => {
        if (!isCustomizing && !isDragging) {
          card.onClick();
        }
      }}
      onKeyDown={(e) => {
        if (!isCustomizing && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          card.onClick();
        }
      }}
      data-hover-elevate={isDragging || isOverlay || isCustomizing ? 'off' : 'on'}
      className={`spatial-card apex-bento-glass group relative h-full rounded-2xl ${card.surfaceToneClass || ''} ${
        compact ? 'min-h-[92px] sm:min-h-[104px] p-3 sm:p-4' : 'p-4 pb-3 sm:p-5 sm:pb-3.5'
      } flex flex-col justify-between text-right overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50 transition-all ${
        isOverlay
          ? 'spatial-glow-border ring-2 ring-cyan-400/60 shadow-2xl cursor-grabbing bg-white/95 dark:bg-[#161922]/95 backdrop-blur-xl'
          : isDragging
            ? 'border-dashed border-cyan-400 shadow-none'
            : isCustomizing
              ? 'ring-1 ring-dashed ring-cyan-400/65 select-none'
              : 'cursor-pointer hover:border-cyan-400/40'
      }`}
    >
      {/* Subtle top-edge specular light reflection */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-6 top-0 h-[1px] bg-gradient-to-r ${cfg.topSpecular} opacity-80`}
      />

      {/* Header Row with Full Non-Truncated Persian Title & Clean Borderless Accent Icon */}
      <div className="flex items-center justify-between gap-2 w-full">
        {compact ? (
          <div className="text-[11.5px] sm:text-xs font-medium text-slate-600 dark:text-slate-300/90 leading-snug flex-1 min-w-0 truncate">
            {card.title}
          </div>
        ) : (
          <div className="flex-1 min-w-0">
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300/90 leading-snug">
              {card.title}
            </div>
            {card.kicker && (
              <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                {card.kicker}
              </div>
            )}
          </div>
        )}

        {!isCustomizing && !isOverlay && (
          <span
            className={`w-5 h-5 inline-flex items-center justify-center shrink-0 transition-all sm:group-hover:opacity-0 sm:group-focus-within:opacity-0 ${resolvedIconTone}`}
            aria-hidden="true"
          >
            <KpiIcon className="w-[17px] h-[17px]" />
          </span>
        )}

        {(isCustomizing || isOverlay) && (
          <div className="inline-flex items-center gap-1 shrink-0">
            {isCustomizing && !isOverlay && onMoveStep && (
              <>
                <button
                  type="button"
                  disabled={!canMoveUp}
                  onPointerDown={stopPointer}
                  onClick={(e) => {
                    e.stopPropagation();
                    onMoveStep(card.id, 'up');
                  }}
                  title={`انتقال «${card.title}» به بالا`}
                  aria-label={`انتقال کارت ${card.title} به بالا`}
                  className="h-7 w-7 rounded-lg border border-slate-200/80 dark:border-white/[0.10] bg-white/80 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-300 disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5 shrink-0" />
                </button>
                <button
                  type="button"
                  disabled={!canMoveDown}
                  onPointerDown={stopPointer}
                  onClick={(e) => {
                    e.stopPropagation();
                    onMoveStep(card.id, 'down');
                  }}
                  title={`انتقال «${card.title}» به پایین`}
                  aria-label={`انتقال کارت ${card.title} به پایین`}
                  className="h-7 w-7 rounded-lg border border-slate-200/80 dark:border-white/[0.10] bg-white/80 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-300 disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5 shrink-0" />
                </button>
              </>
            )}
            {onCustomize && !isOverlay && (
              <button
                type="button"
                onPointerDown={stopPointer}
                onClick={(e) => {
                  e.stopPropagation();
                  onCustomize(card.id);
                }}
                title={`تنظیمات کارت «${card.title}»`}
                aria-label={`تنظیمات کارت ${card.title}`}
                className="h-7 w-7 rounded-lg border border-cyan-400/45 bg-white/85 dark:bg-white/[0.08] text-cyan-700 dark:text-cyan-300 inline-flex items-center justify-center transition-all cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
            {isCustomizing && !isOverlay && onRemove && (
              <button
                type="button"
                onPointerDown={stopPointer}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(card.id);
                }}
                title={`حذف کارت «${card.title}»`}
                aria-label={`حذف کارت ${card.title}`}
                className="h-7 w-7 rounded-lg border border-slate-200/80 dark:border-white/[0.10] bg-white/80 dark:bg-white/[0.05] text-slate-500 hover:text-rose-500 inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
            <button
              ref={dragHandleRef}
              type="button"
              data-drag-handle="true"
              onClick={(e) => e.stopPropagation()}
              title={`کشیدن برای جابه‌جایی کارت «${card.title}»`}
              aria-label={`جابه‌جایی کارت ${card.title}`}
              {...dragHandleProps}
              className={`h-7 w-7 rounded-lg border inline-flex items-center justify-center touch-none select-none shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/45 ${
                isOverlay
                  ? 'cursor-grabbing bg-cyan-500 border-cyan-400 text-slate-950'
                  : 'cursor-grab bg-cyan-500/15 border-cyan-400/45 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20'
              }`}
            >
              <GripVertical className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Desktop-only hover controls positioned cleanly in top-left corner so mobile titles never wrap */}
      {!isCustomizing && !isOverlay && (
        <div className="hidden sm:inline-flex absolute top-2.5 left-2.5 z-10 items-center gap-0.5 rounded-lg bg-white/85 dark:bg-white/[0.08] backdrop-blur-md border border-slate-200/80 dark:border-white/10 p-0.5 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-opacity shadow-sm">
          {onCustomize && (
            <button
              type="button"
              onPointerDown={stopPointer}
              onClick={(e) => {
                e.stopPropagation();
                onCustomize(card.id);
              }}
              title={`تنظیمات کارت «${card.title}»`}
              aria-label={`تنظیمات کارت ${card.title}`}
              className="h-6 w-6 rounded-md text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:bg-slate-100/80 dark:hover:bg-white/[0.08] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
          {onExpand && (
            <button
              type="button"
              onPointerDown={stopPointer}
              onClick={(e) => {
                e.stopPropagation();
                onExpand(card.id);
              }}
              title={`نمایش «${card.title}» در ابعاد کامل`}
              aria-label={`نمایش در ابعاد کامل ${card.title}`}
              className="h-6 w-6 rounded-md text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:bg-slate-100/80 dark:hover:bg-white/[0.08] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
          <button
            ref={dragHandleRef}
            type="button"
            data-drag-handle="true"
            onClick={(e) => e.stopPropagation()}
            title={`کشیدن برای جابه‌جایی کارت «${card.title}»`}
            aria-label={`جابه‌جایی کارت ${card.title}`}
            {...dragHandleProps}
            className="h-6 w-6 rounded-md cursor-grab text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:bg-slate-100/80 dark:hover:bg-white/[0.08] inline-flex items-center justify-center touch-none select-none transition-colors"
          >
            <GripVertical className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Primary Bold Pure White Tabular-Nums Figure + Bold Unit */}
      <div
        data-sensitive-money="true"
        className={`${compact ? 'mt-1.5' : 'mt-2.5'} flex items-baseline gap-1 min-w-0 whitespace-nowrap overflow-hidden`}
      >
        <AnimatedMetricValue
          value={card.amount}
          className={`${
            compact ? 'text-[15px] sm:text-[18px] xl:text-[19px]' : 'text-lg sm:text-[22px] xl:text-[24px]'
          } font-extrabold tracking-tight tabular-nums font-code whitespace-nowrap leading-tight ${amountColor}`}
        />
        <span className="text-[12px] sm:text-[13px] font-bold text-slate-800 dark:text-white/95 shrink-0 whitespace-nowrap">
          {card.unitText}
        </span>
      </div>

      {/* Crisp Semantic Delta & Subtext Row */}
      <div className="mt-1 flex items-center justify-between gap-2 flex-wrap">
        <span
          className={`inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] font-bold tabular-nums font-code whitespace-nowrap ${cfg.trendText}`}
        >
          <span aria-hidden="true">{card.tone === 'coral' ? '↘' : '↗'}</span>
          <span>{card.badgeText}</span>
        </span>
        {!compact && card.subtext && (
          <span className="text-[10px] sm:text-[10.5px] text-slate-500 dark:text-slate-400 leading-snug tabular-nums truncate max-w-full">
            {card.subtext}
          </span>
        )}
      </div>

      {/* Period-over-Period Comparison Delta Row */}
      {showPeriodComparison && typeof card.periodDeltaPct === 'number' && (
        <div className="mt-2 flex items-center justify-between gap-2 text-[10.5px] pt-1.5 border-t border-slate-200/60 dark:border-white/[0.07] tabular-nums">
          <span className="text-slate-500 dark:text-slate-400 leading-snug truncate">
            {card.previousPeriodText || 'نسبت به دوره قبل (خط‌چین)'}
          </span>
          <span
            className={`font-code font-bold whitespace-nowrap shrink-0 ${
              card.periodDeltaPct >= 0
                ? 'text-emerald-600 dark:text-emerald-300'
                : 'text-rose-600 dark:text-rose-300'
            }`}
            dir="ltr"
          >
            {card.periodDeltaPct >= 0 ? '▲ +' : '▼ '}
            {Math.abs(card.periodDeltaPct).toFixed(1)}%
          </span>
        </div>
      )}

      {/* Smooth Glowing SVG Area Sparkline (shown in expanded/non-compact mode or when Period Comparison is toggled on) */}
      {(!compact || showPeriodComparison) && (
        <SparklineSvg
          data={card.sparkline}
          previousData={card.previousSparkline}
          showComparison={showPeriodComparison}
          compact={compact}
          tone={card.tone}
        />
      )}
    </div>
  );
};

const SortableKpiCard: React.FC<{
  card: BentoSummaryCardItem;
  isCustomizing: boolean;
  isAnyDragging: boolean;
  balanceGlowClass?: string;
  showPeriodComparison?: boolean;
  compact?: boolean;
  desktopOrderClass?: string;
  itemVariants?: Variants;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveStep?: (id: DashboardKpiCardId, direction: 'up' | 'down') => void;
  onExpand?: (id: DashboardKpiCardId) => void;
  onCustomize?: (id: DashboardKpiCardId) => void;
  onRemove?: (id: DashboardKpiCardId) => void;
}> = ({
  card,
  isCustomizing,
  isAnyDragging,
  balanceGlowClass,
  showPeriodComparison,
  compact,
  desktopOrderClass = '',
  itemVariants,
  canMoveUp,
  canMoveDown,
  onMoveStep,
  onExpand,
  onCustomize,
  onRemove,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: card.id,
    transition: {
      duration: 210,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    },
  });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-bento-slot="true"
      data-hover-elevate={isDragging || isAnyDragging || isCustomizing ? 'off' : undefined}
      className={`min-w-0 ${desktopOrderClass} ${isDragging ? 'z-30 opacity-40' : 'z-0 hover:z-20 focus-within:z-20'}`}
    >
      <m.div
        variants={itemVariants}
        layout={!isDragging && !isAnyDragging ? 'position' : false}
        className="h-full apex-bento-motion-item will-change-transform"
      >
        <KpiCardSurface
          card={card}
          isCustomizing={isCustomizing}
          isDragging={isDragging}
          balanceGlowClass={balanceGlowClass}
          showPeriodComparison={showPeriodComparison}
          compact={compact}
          canMoveUp={canMoveUp}
          canMoveDown={canMoveDown}
          onMoveStep={onMoveStep}
          onExpand={onExpand}
          onCustomize={onCustomize}
          onRemove={onRemove}
          dragHandleRef={setActivatorNodeRef}
          dragHandleProps={{ ...attributes, ...listeners }}
        />
      </m.div>
    </div>
  );
};

export const BentoSummaryCards: React.FC<{
  cards: BentoSummaryCardItem[];
  isLoading?: boolean;
  isCustomizing?: boolean;
  balanceGlowClass?: string;
  showPeriodComparison?: boolean;
  layout?: 'grid' | 'stacked' | 'row4';
  extraSlot?: React.ReactNode;
  itemVariants?: Variants;
  onReorder?: (activeId: DashboardKpiCardId, overId: DashboardKpiCardId) => void;
  onMoveStep?: (id: DashboardKpiCardId, direction: 'up' | 'down') => void;
  onExpand?: (id: DashboardKpiCardId) => void;
  onCustomize?: (id: DashboardKpiCardId) => void;
  onRemove?: (id: DashboardKpiCardId) => void;
}> = ({
  cards,
  isLoading = false,
  isCustomizing = false,
  balanceGlowClass = 'apex-bento-glow-neutral',
  showPeriodComparison = false,
  layout = 'grid',
  extraSlot,
  itemVariants,
  onReorder,
  onMoveStep,
  onExpand,
  onCustomize,
  onRemove,
}) => {
  const [activeId, setActiveId] = useState<DashboardKpiCardId | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 4 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 120, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const itemIds = useMemo(() => cards.map((c) => c.id), [cards]);
  const activeCard = useMemo(
    () => (activeId ? cards.find((c) => c.id === activeId) ?? null : null),
    [activeId, cards]
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as DashboardKpiCardId);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveId(null);
    if (over && active.id !== over.id) {
      onReorder?.(active.id as DashboardKpiCardId, over.id as DashboardKpiCardId);
    }
  };

  const containerLayoutClass =
    layout === 'row4'
      ? 'grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 items-stretch'
      : layout === 'stacked'
        ? 'grid grid-cols-1 min-[520px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-1 gap-2.5 sm:gap-3 h-full'
        : 'grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4';

  if (isLoading) {
    const skeletonCount = layout === 'row4' ? 4 : Math.max(3, cards.length);
    return (
      <section
        aria-label="در حال بارگذاری شاخص‌های کلیدی مالی"
        aria-busy="true"
        className={containerLayoutClass}
      >
        {Array.from({ length: skeletonCount }).map((_, idx) => (
          <div key={idx} className="min-w-0">
            <BentoKpiCardSkeleton showPeriodComparison={showPeriodComparison} />
          </div>
        ))}
      </section>
    );
  }

  const overlayPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <DragOverlay dropAnimation={dropAnimation}>
            {activeCard ? (
              <div dir="rtl" className="w-[300px] sm:w-[340px]">
                <KpiCardSurface
                  card={activeCard}
                  isCustomizing={isCustomizing}
                  balanceGlowClass={balanceGlowClass}
                  showPeriodComparison={showPeriodComparison}
                  compact={layout === 'stacked' || layout === 'row4'}
                  isOverlay
                />
              </div>
            ) : null}
          </DragOverlay>,
          document.body
        )
      : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <SortableContext items={itemIds} strategy={rectSortingStrategy}>
        <section
          aria-label="شاخص‌های کلیدی مالی قابل جابه‌جایی"
          className={containerLayoutClass}
        >
          {cards.map((card, idx) => {
            const desktopOrderClass =
              layout === 'row4' && !isCustomizing
                ? card.id === 'inventory'
                  ? 'lg:order-2'
                  : card.id === 'receivables'
                    ? 'lg:order-3'
                    : card.id === 'balance'
                      ? 'lg:order-4'
                      : ''
                : '';
            return (
              <SortableKpiCard
                key={card.id}
                card={card}
                isCustomizing={isCustomizing}
                isAnyDragging={activeId !== null}
                balanceGlowClass={balanceGlowClass}
                showPeriodComparison={showPeriodComparison}
                compact={layout === 'stacked' || layout === 'row4'}
                desktopOrderClass={desktopOrderClass}
                itemVariants={itemVariants}
                canMoveUp={idx > 0}
                canMoveDown={idx < cards.length - 1}
                onMoveStep={onMoveStep}
                onExpand={onExpand}
                onCustomize={onCustomize}
                onRemove={onRemove}
              />
            );
          })}
          {extraSlot}
        </section>
      </SortableContext>

      {overlayPortal}
    </DndContext>
  );
};
