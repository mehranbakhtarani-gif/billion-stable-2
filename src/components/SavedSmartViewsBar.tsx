import React, { useId, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion';
import { Bookmark, Plus, Trash2, X } from 'lucide-react';
import {
  FILTER_CHIP_ANIMATE,
  FILTER_CHIP_EXIT,
  FILTER_CHIP_INITIAL,
  FILTER_CHIP_TRANSITION,
  FILTER_PILL_SPRING,
} from '../lib/tableMotion';

export interface SmartSavedView<TFilter> {
  id: string;
  label: string;
  filter: TFilter;
  builtIn?: boolean;
}

export function loadSmartSavedViews<TFilter>(
  storageKey: string,
  builtInViews: SmartSavedView<TFilter>[]
): SmartSavedView<TFilter>[] {
  if (typeof window === 'undefined') return builtInViews;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return builtInViews;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return builtInViews;
    const custom = parsed.filter(
      (item): item is SmartSavedView<TFilter> =>
        Boolean(item && typeof item.id === 'string' && typeof item.label === 'string' && !item.builtIn)
    );
    return [...builtInViews, ...custom];
  } catch {
    return builtInViews;
  }
}

export function saveCustomSmartViews<TFilter>(
  storageKey: string,
  allViews: SmartSavedView<TFilter>[]
): void {
  if (typeof window === 'undefined') return;
  try {
    const customOnly = allViews.filter((v) => !v.builtIn);
    window.localStorage.setItem(storageKey, JSON.stringify(customOnly));
  } catch {
    // ignore storage quota errors
  }
}

interface SavedSmartViewsBarProps<TFilter> {
  views: SmartSavedView<TFilter>[];
  activeViewId: string | null;
  onApplyView: (view: SmartSavedView<TFilter>) => void;
  onSaveCurrentView: (label: string) => void;
  onDeleteView: (viewId: string) => void;
  className?: string;
}

export function SavedSmartViewsBar<TFilter>({
  views,
  activeViewId,
  onApplyView,
  onSaveCurrentView,
  onDeleteView,
  className = '',
}: SavedSmartViewsBarProps<TFilter>) {
  const [adding, setAdding] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const barId = useId();
  const prefersReducedMotion = useReducedMotion();

  const handleCommit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameDraft.trim();
    if (!trimmed) return;
    onSaveCurrentView(trimmed);
    setNameDraft('');
    setAdding(false);
  };

  return (
    <LayoutGroup id={`saved-smart-views-${barId}`}>
      <div
        className={`flex flex-wrap items-center gap-1.5 text-[11px] no-print ${className}`}
      >
        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 font-medium ml-1">
          <Bookmark className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <span>نماهای ذخیره:</span>
        </span>

        <AnimatePresence mode="popLayout" initial={false}>
          {views.map((view) => {
            const active = activeViewId === view.id;
            return (
              <motion.div
                key={view.id}
                layout={!prefersReducedMotion}
                initial={prefersReducedMotion ? { opacity: 1 } : FILTER_CHIP_INITIAL}
                animate={FILTER_CHIP_ANIMATE}
                exit={prefersReducedMotion ? { opacity: 0 } : FILTER_CHIP_EXIT}
                transition={prefersReducedMotion ? { duration: 0.01 } : FILTER_CHIP_TRANSITION}
                className="inline-flex items-center"
              >
                <button
                  type="button"
                  onClick={() => onApplyView(view)}
                  aria-pressed={active}
                  data-selected={active ? 'true' : undefined}
                  className={`apex-seg-tab relative px-2.5 py-1 rounded-lg whitespace-nowrap cursor-pointer ${
                    active ? 'apex-seg-tab--active' : ''
                  } ${!view.builtIn ? 'rounded-l-none' : ''}`}
                >
                  {active && (
                    <motion.span
                      layoutId={`saved-view-active-bg-${barId}`}
                      transition={prefersReducedMotion ? { duration: 0.01 } : FILTER_PILL_SPRING}
                      className={`apex-seg-lens absolute inset-0 ${
                        !view.builtIn ? 'rounded-r-lg' : 'rounded-lg'
                      }`}
                    />
                  )}
                  <span className="apex-seg-label relative z-10">{view.label}</span>
                </button>
                {!view.builtIn && (
                  <button
                    type="button"
                    onClick={() => onDeleteView(view.id)}
                    title={`حذف نمای «${view.label}»`}
                    aria-label={`حذف نمای ${view.label}`}
                    className={`apex-seg-btn px-1.5 py-1 rounded-l-lg border-r-0 cursor-pointer ${
                      active
                        ? 'apex-seg-btn--active hover:text-rose-500'
                        : 'hover:text-rose-600 dark:hover:text-rose-400'
                    }`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>

        <AnimatePresence mode="wait" initial={false}>
          {adding ? (
            <motion.form
              key="saved-view-form"
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: -6, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -4, scale: 0.96 }}
              transition={prefersReducedMotion ? { duration: 0.01 } : FILTER_CHIP_TRANSITION}
              onSubmit={handleCommit}
              className="inline-flex items-center gap-1"
            >
              <input
                type="text"
                autoFocus
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setAdding(false);
                    setNameDraft('');
                  }
                }}
                placeholder="نام نمای سفارشی..."
                className="w-36 px-2.5 py-1 rounded-lg border border-cyan-400/60 bg-white/80 dark:bg-white/[0.04] text-slate-900 dark:text-white text-[11px] focus:outline-none focus:ring-2 focus:ring-cyan-400/25"
              />
              <button
                type="submit"
                className="apex-obsidian-cta px-2.5 py-1 rounded-lg font-semibold cursor-pointer text-[11px]"
              >
                ذخیره
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdding(false);
                  setNameDraft('');
                }}
                aria-label="انصراف از ذخیره فیلتر"
                className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.form>
          ) : (
            <motion.button
              key="saved-view-trigger"
              type="button"
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.14 }}
              onClick={() => setAdding(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-dashed border-slate-300 dark:border-white/[0.15] text-slate-600 dark:text-slate-300 hover:border-cyan-400/60 hover:text-cyan-700 dark:hover:text-cyan-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              <span>ذخیره فیلتر فعلی</span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </LayoutGroup>
  );
}
