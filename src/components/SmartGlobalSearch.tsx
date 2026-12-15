import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Coins,
  Command,
  Compass,
  Eye,
  EyeOff,
  FilePlus2,
  FileText,
  Landmark,
  Mic,
  Package,
  Rows3,
  Search,
  Square,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { ActiveModule } from '../types/accounting';
import { useAccounting } from '../context/AccountingContext';
import { usePrivacyBlurMode } from './AppearanceStudioPopover';
import { useTableDensity } from '../lib/accountingUx';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { usePersianSpeechRecognition } from '../hooks/usePersianSpeechRecognition';
import { HighlightedText } from './FuzzyTableSearch';
import {
  executeSmartGlobalSearch,
  type SmartGlobalSearchDataset,
  type SmartSearchCategory,
  type SmartSearchResultItem,
} from '../lib/smartGlobalSearch';
import { getIndexedHolooMenus } from '../lib/holooMenuTree';
import { normalizeSpokenPersianNumbers } from '../lib/financialVoiceSearch';
import { toPersianDigits } from '../shared/format';
import { GLOBAL_SPRING_TRANSITION } from '../lib/smartMotion';
import { MODAL_BACKDROP_TRANSITION } from '../lib/modalMotion';

const springCurve = GLOBAL_SPRING_TRANSITION;

/** Law 12: Recognition over Recall — Persistent recent search queries & quick picks */
const RECENT_SEARCHES_KEY = 'apex_recent_searches_v1';
const DEFAULT_RECENT_SEARCHES: Array<{ label: string; query: string }> = [
  { label: 'فاکتور فروش جدید', query: 'فاکتور فروش' },
  { label: 'تراز آزمایشی و سود و زیان', query: 'تراز آزمایشی' },
  { label: 'چک‌های صیادی در جریان', query: 'چک صیادی' },
];

function loadRecentSearches(): Array<{ label: string; query: string }> {
  if (typeof window === 'undefined') return DEFAULT_RECENT_SEARCHES;
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return DEFAULT_RECENT_SEARCHES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed
        .filter((x) => x && typeof x.label === 'string' && typeof x.query === 'string')
        .slice(0, 6);
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_RECENT_SEARCHES;
}

function saveRecentSearch(label: string, query: string): Array<{ label: string; query: string }> {
  const cleanLabel = label.trim();
  const cleanQuery = query.trim() || cleanLabel;
  if (!cleanLabel) return loadRecentSearches();
  const current = loadRecentSearches().filter(
    (entry) => entry.label !== cleanLabel && entry.query !== cleanQuery
  );
  const next = [{ label: cleanLabel, query: cleanQuery }, ...current].slice(0, 6);
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

const CATEGORY_TABS: { id: SmartSearchCategory; label: string }[] = [
  { id: 'all', label: 'همه' },
  { id: 'menu', label: 'منوها و بخش‌ها' },
  { id: 'invoice', label: 'فاکتورها' },
  { id: 'voucher', label: 'اسناد' },
  { id: 'account', label: 'حساب‌ها' },
  { id: 'party', label: 'طرف‌حساب‌ها' },
  { id: 'product', label: 'کالا و انبار' },
  { id: 'cheque', label: 'چک صیادی' },
  { id: 'currency', label: 'ارزها' },
];

function getCategoryIcon(cat: SmartSearchResultItem['category']) {
  switch (cat) {
    case 'menu':
      return Compass;
    case 'invoice':
      return FileText;
    case 'voucher':
      return BookOpen;
    case 'account':
      return Wallet;
    case 'party':
      return Users;
    case 'product':
      return Package;
    case 'cheque':
      return Landmark;
    case 'currency':
      return Coins;
  }
}

function useSmartSearchDataset(): SmartGlobalSearchDataset {
  const {
    accounts,
    parties,
    products,
    vouchers,
    cheques,
    invoices,
    currencies,
    trialBalance,
    partyBalances,
    profile,
  } = useAccounting();

  return useMemo<SmartGlobalSearchDataset>(
    () => ({
      accounts,
      parties,
      products,
      vouchers,
      cheques,
      invoices,
      currencies,
      trialBalance,
      partyBalances,
      unit: profile.currencyUnit,
    }),
    [
      accounts,
      parties,
      products,
      vouchers,
      cheques,
      invoices,
      currencies,
      trialBalance,
      partyBalances,
      profile.currencyUnit,
    ]
  );
}

/**
 * Full-featured Smart Global Search & Command Palette (Ctrl+K)
 * Indexes every menu item in HOLOO_MENU_TREE plus live vouchers, invoices, accounts,
 * parties, inventory products, Sayadi cheques, and currencies.
 */
export const SmartGlobalSearchModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
}> = ({ open, onClose, onNavigate }) => {
  const dataset = useSmartSearchDataset();
  const { showToast } = useAccounting();
  const { privacyBlur, togglePrivacyBlur } = usePrivacyBlurMode();
  const [tableDensity, setTableDensity] = useTableDensity();
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 70);
  const [category, setCategory] = useState<SmartSearchCategory>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<Array<{ label: string; query: string }>>(
    () => loadRecentSearches()
  );
  const totalMenuCount = useMemo(() => getIndexedHolooMenus().length, []);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const speech = usePersianSpeechRecognition({
    onInterim: (text) => {
      if (text.trim()) setQuery(normalizeSpokenPersianNumbers(text));
    },
    onFinal: (text) => {
      if (text.trim()) setQuery(normalizeSpokenPersianNumbers(text));
    },
  });

  useEffect(() => {
    if (!open) {
      speech.stopListening();
      speech.clearError();
      return;
    }
    setActiveIndex(0);
    setCategory('all');
    setRecentSearches(loadRecentSearches());
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const response = useMemo(
    () => executeSmartGlobalSearch(debouncedQuery, dataset, { category, maxResults: 32 }),
    [debouncedQuery, dataset, category]
  );

  const results = response.results;
  const safeActiveIndex = results.length > 0 ? Math.min(activeIndex, results.length - 1) : 0;

  useEffect(() => {
    setActiveIndex(0);
  }, [debouncedQuery, category]);

  useEffect(() => {
    const el = itemRefs.current[safeActiveIndex];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [safeActiveIndex]);

  const handleSelectItem = (item: SmartSearchResultItem) => {
    speech.stopListening();
    setRecentSearches(saveRecentSearch(item.title, query.trim() || item.title));
    onNavigate(item.module, item.intent, item.subKey);
    onClose();
    setQuery('');
  };

  return (
    <AnimatePresence>
      {open && (
        <m.div
          key="smart-global-search-backdrop"
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="جستجوی هوشمند منوها، اسناد و حساب‌ها"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={MODAL_BACKDROP_TRANSITION}
          onClick={onClose}
          className="fixed inset-0 z-[85] flex items-start justify-center pt-[6dvh] sm:pt-[9dvh] bg-[#060911]/75 backdrop-blur-md p-3 sm:p-4 no-print"
        >
          <m.div
            key="smart-global-search-panel"
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8, transition: { duration: 0.14, ease: [0.4, 0, 1, 1] } }}
            transition={springCurve}
            onClick={(e) => e.stopPropagation()}
            className="apex-glass-popover w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85dvh] will-change-transform"
          >
            {/* Search Input Bar */}
            <div className="flex items-center gap-2.5 px-4 py-3.5 border-b border-slate-200/80 dark:border-white/[0.08]">
              <Search className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    onClose();
                  } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveIndex((prev) =>
                      results.length > 0 ? (prev - 1 + results.length) % results.length : 0
                    );
                  } else if (e.key === 'Enter' && results[safeActiveIndex]) {
                    e.preventDefault();
                    handleSelectItem(results[safeActiveIndex]);
                  }
                }}
                placeholder="جستجو در منوها (انبارگردانی، حقوق، تراز، تنظیمات...)، اسناد، فاکتورها و حساب‌ها..."
                aria-label="عبارت جستجوی هوشمند"
                role="combobox"
                aria-haspopup="listbox"
                aria-expanded={results.length > 0}
                aria-controls="smart-search-results"
                aria-activedescendant={results[safeActiveIndex] ? `smart-search-option-${results[safeActiveIndex].id}` : undefined}
                className="w-full bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
              />

              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  aria-label="پاک کردن جستجو"
                  className="p-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {speech.isSupported && (
                <button
                  type="button"
                  onClick={speech.toggleListening}
                  title={speech.isListening ? 'توقف ضبط صوتی' : 'جستجوی صوتی فارسی'}
                  aria-label={speech.isListening ? 'توقف ضبط صوتی' : 'جستجوی صوتی فارسی'}
                  className={`h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    speech.isListening
                      ? 'bg-rose-600 text-white'
                      : 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 border border-cyan-500/25'
                  }`}
                >
                  {speech.isListening ? (
                    <>
                      <Square className="w-3 h-3 fill-current shrink-0" />
                      <span>در حال شنیدن...</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">صوتی</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="بستن جستجو"
                className="p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {speech.errorMessage && (
              <div className="px-4 py-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-500/10 border-b border-rose-500/20">
                {speech.errorMessage}
              </div>
            )}

            {/* Functional Category Filter Tabs */}
            <div
              role="tablist"
              aria-label="فیلتر دسته‌بندی نتایج"
              className="px-4 py-2 border-b border-slate-200/70 dark:border-white/[0.07] bg-slate-50/40 dark:bg-white/[0.02] flex items-center gap-1.5 overflow-x-auto"
            >
              {CATEGORY_TABS.map((tab) => {
                const count = response.counts[tab.id];
                const active = category === tab.id;
                const hideWhenZero = Boolean(debouncedQuery.trim()) && tab.id !== 'all' && count === 0;
                if (hideWhenZero) return null;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategory(tab.id)}
                    className={`apex-seg-btn px-2.5 py-1.5 rounded-xl text-xs whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                      active ? 'apex-seg-btn--active' : ''
                    }`}
                  >
                    <span className="apex-seg-label gap-1.5">
                      <span>{tab.label}</span>
                      {(debouncedQuery.trim() || tab.id === 'menu') && (
                        <span className="font-code text-[11px] opacity-80">
                          {toPersianDigits(count)}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Results List */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain divide-y divide-slate-200/60 dark:divide-white/[0.06]">
              {!debouncedQuery.trim() && (
                <div className="px-4 py-2.5 bg-slate-50/60 dark:bg-white/[0.02] space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate('invoices', 'new-sale');
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-white/80 dark:bg-white/[0.04] border border-slate-200/90 dark:border-white/[0.09] text-slate-700 dark:text-slate-200 hover:border-cyan-400/60 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <FilePlus2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                      <span>فاکتور فروش جدید</span>
                      <span className="font-code text-[10px] text-slate-500 dark:text-slate-400">F2</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate('vouchers', 'new-voucher');
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-white/80 dark:bg-white/[0.04] border border-slate-200/90 dark:border-white/[0.09] text-slate-700 dark:text-slate-200 hover:border-cyan-400/60 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                      <span>سند حسابداری جدید</span>
                      <span className="font-code text-[10px] text-slate-500 dark:text-slate-400">F3</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const enabled = togglePrivacyBlur();
                        showToast(enabled ? 'مبالغ مالی تار شدند (حریم خصوصی).' : 'نمایش مبالغ مالی فعال شد.');
                        onClose();
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                        privacyBlur
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
                          : 'bg-white/80 dark:bg-white/[0.04] border-slate-200/90 dark:border-white/[0.09] text-slate-700 dark:text-slate-200 hover:border-amber-400/60'
                      }`}
                    >
                      {privacyBlur ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                      )}
                      <span>{privacyBlur ? 'نمایش مبالغ' : 'تار کردن مبالغ'}</span>
                      <span className="font-code text-[10px] text-slate-500 dark:text-slate-400">Alt+H</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = tableDensity === 'compact' ? 'comfortable' : 'compact';
                        setTableDensity(next);
                        showToast(next === 'compact' ? 'نمای جداول فشرده شد.' : 'نمای جداول استاندارد شد.');
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-white/80 dark:bg-white/[0.04] border border-slate-200/90 dark:border-white/[0.09] text-slate-700 dark:text-slate-200 hover:border-cyan-400/60 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Rows3 className="w-3.5 h-3.5 text-slate-500" />
                      <span>{tableDensity === 'compact' ? 'نمای استاندارد جداول' : 'نمای فشرده جداول'}</span>
                      <span className="font-code text-[10px] text-slate-500 dark:text-slate-400">Alt+D</span>
                    </button>
                  </div>
                  {/* Law 12: Recognition over Recall — Instant Recent Picks */}
                  {recentSearches.length > 0 && (
                    <div className="pt-1 border-t border-slate-200/70 dark:border-white/[0.07] space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <span>جستجوها و مراجعات اخیر</span>
                        <button
                          type="button"
                          onClick={() => {
                            setRecentSearches([]);
                            try {
                              window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify([]));
                            } catch {
                              // ignore
                            }
                          }}
                          className="text-[11px] font-medium text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                          پاک‌سازی
                        </button>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        {recentSearches.slice(0, 4).map((recent) => (
                          <button
                            key={recent.label}
                            type="button"
                            onClick={() => setQuery(recent.query)}
                            className="w-full min-h-[36px] px-2.5 py-1.5 rounded-xl text-right flex items-center justify-between gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2 min-w-0 truncate">
                              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{recent.label}</span>
                            </span>
                            <ArrowLeft className="w-3 h-3 text-slate-400 shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between">
                    <span>
                      {category === 'menu'
                        ? `همه ${toPersianDigits(totalMenuCount)} گزینه منوی درختی سیستم`
                        : 'دسترسی سریع به منوها و داده‌ها (برای جستجوی سراسری تایپ کنید)'}
                    </span>
                    {category !== 'menu' && (
                      <button
                        type="button"
                        onClick={() => setCategory('menu')}
                        className="text-cyan-600 dark:text-cyan-400 hover:underline font-semibold cursor-pointer"
                      >
                        نمایش همه {toPersianDigits(totalMenuCount)} منو
                      </button>
                    )}
                  </div>
                </div>
              )}

              {results.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    موردی مطابق با «{query.trim()}» یافت نشد
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    می‌توانید نام هر منو (مثل انبارگردانی، تراز آزمایشی، چک صیادی، تنظیمات، حقوق)، شماره سند، فاکتور، کد حساب یا نام کالا را تایپ کنید.
                  </p>
                </div>
              ) : (
                results.map((item, idx) => {
                  const Icon = getCategoryIcon(item.category);
                  const isActive = idx === safeActiveIndex;
                  const metaColor =
                    item.metaTone === 'positive'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : item.metaTone === 'negative'
                        ? 'text-rose-600 dark:text-rose-400'
                        : item.metaTone === 'warning'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-700 dark:text-slate-200';

                  return (
                    <button
                      key={item.id}
                      ref={(el) => {
                        itemRefs.current[idx] = el;
                      }}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelectItem(item)}
                      className={`w-full flex items-center justify-between gap-3 px-4 py-3 text-right transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-gradient-to-r from-cyan-500/12 to-violet-500/10'
                          : 'hover:bg-slate-50 dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                            item.category === 'menu'
                              ? 'bg-cyan-500/15 border border-cyan-500/25 text-cyan-700 dark:text-cyan-300'
                              : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            <HighlightedText text={item.title} query={query} />
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 flex items-center gap-1.5">
                            <HighlightedText text={item.subtitle} query={query} />
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-left">
                          {item.metaText && (
                            <div className={`text-xs font-bold font-code tabular-nums ${metaColor}`}>
                              {item.metaText}
                            </div>
                          )}
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {item.categoryLabel}
                          </div>
                        </div>
                        {item.shortcut ? (
                          <kbd className="font-code text-[10.5px] font-semibold px-1.5 py-0.5 rounded-md border border-slate-200/80 dark:border-white/[0.1] bg-white/80 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300">
                            {item.shortcut}
                          </kbd>
                        ) : (
                          <ArrowLeft
                            className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                              isActive
                                ? 'text-cyan-600 dark:text-cyan-400 -translate-x-0.5'
                                : 'text-slate-300 dark:text-slate-600'
                            }`}
                          />
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer Hints */}
            <div className="px-4 py-2.5 bg-slate-50/75 dark:bg-white/[0.02] border-t border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
              <span className="inline-flex items-center gap-1.5 truncate">
                <Command className="w-3.5 h-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />
                <span>
                  ایندکس زنده {toPersianDigits(totalMenuCount)} منوی درختی سیستم + اسناد، فاکتورها، حساب‌ها، کالاها و چک‌ها
                </span>
              </span>
              <span className="font-code whitespace-nowrap shrink-0">↑ ↓ Enter · Esc</span>
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
};

/**
 * Inline Smart Search Input used for contextual module/dashboard filtering.
 * Pops open an instant dropdown with matching HOLOO_MENU_TREE modules,
 * recent searches, accounts, vouchers, invoices, parties, products, and cheques.
 */
export const SmartDashboardSearchBox: React.FC<{
  value: string;
  onChange: (next: string) => void;
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
  onOpenVoiceSearch?: () => void;
}> = ({ value, onChange, onNavigate, onOpenVoiceSearch }) => {
  const dataset = useSmartSearchDataset();
  const debouncedValue = useDebouncedValue(value, 70);
  const [isFocused, setIsFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<Array<{ label: string; query: string }>>(
    () => loadRecentSearches()
  );
  const containerRef = useRef<HTMLDivElement | null>(null);

  const response = useMemo(
    () => executeSmartGlobalSearch(debouncedValue, dataset, { maxResults: 9 }),
    [debouncedValue, dataset]
  );

  const showRecentMode = isFocused && value.trim().length === 0 && recentSearches.length > 0;
  const showDropdown = isFocused && (value.trim().length > 0 || showRecentMode);
  const results = response.results;
  const safeActiveIndex = results.length > 0 ? Math.min(activeIndex, results.length - 1) : 0;

  useEffect(() => {
    setActiveIndex(0);
  }, [debouncedValue]);

  useEffect(() => {
    if (!isFocused) return;
    setRecentSearches(loadRecentSearches());
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsFocused(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [isFocused]);

  const handleSelect = (item: SmartSearchResultItem) => {
    setRecentSearches(saveRecentSearch(item.title, value.trim() || item.title));
    setIsFocused(false);
    onNavigate(item.module, item.intent, item.subKey);
  };

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0 w-full sm:w-80">
      <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="text"
        value={value}
        onFocus={() => setIsFocused(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setIsFocused(true);
        }}
        onKeyDown={(e) => {
          if (!showDropdown) return;
          if (e.key === 'Escape') {
            setIsFocused(false);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((prev) =>
              results.length > 0 ? (prev - 1 + results.length) % results.length : 0
            );
          } else if (e.key === 'Enter' && results[safeActiveIndex]) {
            e.preventDefault();
            handleSelect(results[safeActiveIndex]);
          }
        }}
        placeholder="جستجوی هوشمند منوها، اسناد، فاکتور، حساب و کالا..."
        aria-label="جستجوی هوشمند منوها، اسناد، فاکتور و کالا"
        aria-expanded={showDropdown}
        className={`w-full h-11 pr-10 ${
          value ? 'pl-28' : 'pl-20'
        } rounded-xl apex-bento-glass text-sm text-ellipsis overflow-hidden text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors`}
      />

      <div className="absolute left-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="پاک کردن جستجو"
            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        {onOpenVoiceSearch && (
          <m.button
            type="button"
            whileTap={{ scale: 0.94 }}
            transition={springCurve}
            onClick={onOpenVoiceSearch}
            aria-label="جستجوی صوتی مالی"
            title="جستجوی صوتی مالی (فارسی)"
            className="h-8 px-2.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/70 inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors will-change-transform"
          >
            <Mic className="w-3.5 h-3.5 shrink-0" />
            <span>صوتی</span>
          </m.button>
        )}
      </div>

      {/* Live Smart Search Dropdown (Menus + Accounting Entities) */}
      <AnimatePresence>
        {showDropdown && (
          <m.div
            key="dashboard-smart-dropdown"
            initial={{ opacity: 0, y: 6, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.985, transition: { duration: 0.14 } }}
            transition={springCurve}
            className="apex-glass-popover absolute right-0 left-0 sm:left-auto sm:w-[440px] max-w-[94vw] mt-2 z-[70] rounded-2xl shadow-2xl overflow-hidden will-change-transform"
          >
            <div className="px-3.5 py-2 border-b border-slate-100 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.04] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                {showRecentMode
                  ? 'جستجوهای اخیر (انتخاب سریع)'
                  : results.length > 0
                    ? `${toPersianDigits(response.counts.all)} نتیجه هوشمند (${toPersianDigits(response.counts.menu)} منو)`
                    : 'نتیجه‌ای یافت نشد'}
              </span>
              <span className="font-code">{showRecentMode ? 'اخیر' : 'Enter برای ورود'}</span>
            </div>

            {showRecentMode ? (
              <div className="py-1.5 divide-y divide-slate-100 dark:divide-white/[0.06]">
                {recentSearches.slice(0, 5).map((recent) => (
                  <button
                    key={recent.label}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onChange(recent.query);
                    }}
                    className="w-full min-h-[42px] px-3.5 py-2 flex items-center justify-between gap-2.5 text-right hover:bg-slate-50 dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{recent.label}</span>
                    </span>
                    <ArrowLeft className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            ) : results.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                منو، سند یا حسابی مطابق با «{value.trim()}» پیدا نشد.
              </div>
            ) : (
              <div
                id="smart-search-results"
                role="listbox"
                aria-label="نتایج جستجوی هوشمند"
                className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-white/[0.06]"
              >
                {results.map((item, idx) => {
                  const Icon = getCategoryIcon(item.category);
                  const isActive = idx === safeActiveIndex;
                  return (
                    <button
                      key={item.id}
                      id={`smart-search-option-${item.id}`}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelect(item);
                      }}
                      className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-right transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-indigo-50/90 dark:bg-indigo-950/50'
                          : 'hover:bg-slate-50 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                            item.category === 'menu'
                              ? 'bg-indigo-100/80 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300'
                              : 'bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-300'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5 shrink-0" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            <HighlightedText text={item.title} query={value} />
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            <HighlightedText text={item.subtitle} query={value} />
                          </div>
                        </div>
                      </div>
                      <div className="text-left shrink-0">
                        {item.metaText ? (
                          <div className="text-[11px] font-bold font-code tabular-nums text-slate-800 dark:text-slate-200">
                            {item.metaText}
                          </div>
                        ) : item.shortcut ? (
                          <kbd className="font-code text-[10px] px-1.5 py-0.5 rounded border border-slate-200 dark:border-white/[0.11] text-slate-500">
                            {item.shortcut}
                          </kbd>
                        ) : null}
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-500">
                          {item.categoryLabel}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
};

