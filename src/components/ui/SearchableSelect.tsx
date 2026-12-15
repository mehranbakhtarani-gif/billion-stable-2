import React, { useState, useRef, useEffect, useMemo } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { Search, ChevronDown } from 'lucide-react';
import { toPersianDigits } from '../../shared/format';
import { GLOBAL_SPRING_TRANSITION } from '../../lib/smartMotion';

export interface SelectOption {
  value: string;
  label: string;
  subtitle?: string;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  title?: string;
  searchPlaceholder?: string;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  value,
  onChange,
  options,
  searchPlaceholder = 'جستجو در موارد...',
  placeholder = 'انتخاب کنید...',
  className = '',
  disabled = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.subtitle && opt.subtitle.toLowerCase().includes(q))
    );
  }, [options, query]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div className="relative w-full" ref={containerRef} dir="rtl">
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/80 dark:bg-white/[0.03] text-xs font-semibold text-slate-900 dark:text-white hover:border-cyan-400/50 focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20 transition-all cursor-pointer disabled:opacity-50 ${className}`}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 mr-1 transition-transform ${isOpen ? 'rotate-180 text-cyan-400' : ''}`} />
      </button>

      <AnimatePresence>
        {isOpen && (
          <m.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 4, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={GLOBAL_SPRING_TRANSITION}
            className="apex-glass-popover will-change-transform absolute top-full left-0 right-0 z-[80] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-72 no-print"
          >
            {/* Search Bar */}
            <div className="p-2.5 border-b border-slate-200/75 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.025]">
              <div className="relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  autoFocus
                  className="w-full pr-9 pl-3 py-1.5 text-xs rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/85 dark:bg-white/[0.04] text-slate-900 dark:text-white focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                />
              </div>
            </div>

            {/* Options List */}
            <div className="flex-1 overflow-y-auto p-1.5 space-y-1 divide-y divide-slate-100/80 dark:divide-white/[0.05]">
              {filtered.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  موردی با این عبارت یافت نشد.
                </div>
              ) : (
                filtered.map((opt) => {
                  const isSelected = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setIsOpen(false);
                        setQuery('');
                      }}
                      className={`w-full flex items-center justify-between p-2.5 rounded-xl transition-all text-right cursor-pointer ${
                        isSelected
                          ? 'bg-cyan-50/85 dark:bg-cyan-400/12 border border-cyan-500/40 dark:border-cyan-400/40 text-cyan-900 dark:text-cyan-200 font-bold'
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
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'border-cyan-500 dark:border-cyan-400'
                            : 'border-slate-300 dark:border-white/25'
                        }`}
                      >
                        {isSelected && (
                          <div className="w-2 h-2 rounded-full bg-cyan-500 dark:bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.6)]" />
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer count */}
            <div className="px-3 py-2 border-t border-slate-200/75 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.025] text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>تعداد: {toPersianDigits(filtered.length)}</span>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
};
