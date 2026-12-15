import React, { useState, useMemo, useEffect } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { Search, X } from 'lucide-react';
import { toPersianDigits } from '../../shared/format';
import {
  MODAL_BACKDROP_TRANSITION,
  MODAL_DIALOG_ANIMATE,
  MODAL_DIALOG_EXIT,
  MODAL_DIALOG_INITIAL,
  MODAL_SPRING_TRANSITION,
} from '../../lib/modalMotion';

export interface SelectOption {
  value: string;
  label: string;
  subtitle?: string;
}

interface SearchableSelectModalProps {
  open: boolean;
  title: string;
  searchPlaceholder?: string;
  options: SelectOption[];
  selectedValue: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}

export const SearchableSelectModal: React.FC<SearchableSelectModalProps> = ({
  open,
  title,
  searchPlaceholder = 'جستجو در موارد...',
  options,
  selectedValue,
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.subtitle && opt.subtitle.toLowerCase().includes(q))
    );
  }, [options, query]);

  return (
    <AnimatePresence>
      {open && (
        <m.div
          key="searchable-select-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={MODAL_BACKDROP_TRANSITION}
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-[#04070E]/75 backdrop-blur-md no-print"
          onClick={onClose}
        >
          <m.div
            key="searchable-select-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={MODAL_DIALOG_INITIAL}
            animate={MODAL_DIALOG_ANIMATE}
            exit={MODAL_DIALOG_EXIT}
            transition={MODAL_SPRING_TRANSITION}
            onClick={(e) => e.stopPropagation()}
            className="apex-glass-popover will-change-transform w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
            dir="rtl"
          >
          {/* Header */}
          <div className="px-5 py-4 border-b border-slate-200/75 dark:border-white/[0.08] flex items-center justify-between bg-slate-50/75 dark:bg-white/[0.025]">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن"
              className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Search Bar */}
          <div className="p-3 border-b border-slate-200/75 dark:border-white/[0.08]">
            <div className="relative">
              <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 dark:text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                autoFocus
                className="w-full pr-10 pl-3 py-2 text-xs rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/85 dark:bg-white/[0.04] text-slate-900 dark:text-white focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
              />
            </div>
          </div>

          {/* Options List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-1.5 divide-y divide-slate-100/80 dark:divide-white/[0.05]">
            {filtered.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                موردی با این عبارت یافت نشد.
              </div>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.value === selectedValue;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onSelect(opt.value);
                      onClose();
                    }}
                    className={`w-full flex items-center justify-between p-3 rounded-xl transition-all text-right cursor-pointer ${
                      isSelected
                        ? 'bg-cyan-50/85 dark:bg-cyan-400/12 border border-cyan-500/40 dark:border-cyan-400/40 text-cyan-900 dark:text-cyan-200 font-bold shadow-xs'
                        : 'hover:bg-slate-100/80 dark:hover:bg-white/[0.06] text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div>
                      <div className="text-xs">{opt.label}</div>
                      {opt.subtitle && (
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {opt.subtitle}
                        </div>
                      )}
                    </div>
                    <div
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'border-cyan-500 dark:border-cyan-400'
                          : 'border-slate-300 dark:border-white/25'
                      }`}
                    >
                      {isSelected && (
                        <div className="w-2.5 h-2.5 rounded-full bg-cyan-500 dark:bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.6)]" />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2.5 border-t border-slate-200/75 dark:border-white/[0.08] bg-slate-50/75 dark:bg-white/[0.025] text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>تعداد موارد: {toPersianDigits(filtered.length)}</span>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-200/80 dark:border-white/[0.1] bg-white/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-white/[0.12] transition-colors cursor-pointer"
            >
              تایید و بستن
            </button>
          </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
};
