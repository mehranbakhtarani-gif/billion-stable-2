import React, { useMemo, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { Bookmark, ExternalLink, Plus, Search, X } from 'lucide-react';
import { useAccounting } from '../../context/AccountingContext';
import { GLOBAL_SPRING_TRANSITION } from '../../lib/smartMotion';
import { formatCompactMoney, toPersianDigits } from '../../shared/format';
import { ActiveModule } from '../../types/accounting';
import { Z_LAYER } from '../../lib/zIndex';

const WATCHLIST_STORAGE_KEY = 'holoo_dashboard_account_watchlist_v1';
const DEFAULT_WATCHLIST_CODES = ['10101', '10201', '10401', '30101'];

function loadWatchlistCodes(): string[] {
  if (typeof window === 'undefined') return DEFAULT_WATCHLIST_CODES;
  try {
    const raw = window.localStorage.getItem(WATCHLIST_STORAGE_KEY);
    if (!raw) return DEFAULT_WATCHLIST_CODES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')
      ? parsed
      : DEFAULT_WATCHLIST_CODES;
  } catch {
    return DEFAULT_WATCHLIST_CODES;
  }
}

function saveWatchlistCodes(codes: string[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(codes));
  } catch {
    // ignore
  }
}

interface AccountWatchlistCardProps {
  onNavigate: (mod: ActiveModule, intent?: string) => void;
}

export const AccountWatchlistCard: React.FC<AccountWatchlistCardProps> = ({ onNavigate }) => {
  const { accounts, trialBalance, profile } = useAccounting();
  const unit = profile.currencyUnit;

  const [pinnedCodes, setPinnedCodes] = useState<string[]>(() => loadWatchlistCodes());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');

  const tbMap = useMemo(() => {
    const m = new Map(trialBalance.map((r) => [r.accountCode, r]));
    return m;
  }, [trialBalance]);

  const moeinAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.level === 'moein' && a.active !== false)
        .sort((a, b) => a.code.localeCompare(b.code)),
    [accounts]
  );

  const watchedItems = useMemo(() => {
    const accMap = new Map(moeinAccounts.map((a) => [a.code, a]));
    return pinnedCodes
      .map((code) => {
        const acc = accMap.get(code);
        const tb = tbMap.get(code);
        if (!acc && !tb) return null;
        const net = (tb?.balanceDebit ?? 0) - (tb?.balanceCredit ?? 0);
        const totalD = tb?.totalDebit ?? 0;
        const totalC = tb?.totalCredit ?? 0;
        const sumTurn = totalD + totalC;
        const debitPct = sumTurn > 0 ? Math.round((totalD / sumTurn) * 100) : 50;
        return {
          code,
          title: acc?.title || tb?.accountTitle || 'سرفصل حساب',
          net,
          totalD,
          totalC,
          debitPct,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [pinnedCodes, moeinAccounts, tbMap]);

  const candidates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return moeinAccounts
      .filter((a) => !pinnedCodes.includes(a.code))
      .filter((a) => !q || a.code.includes(q) || a.title.toLowerCase().includes(q))
      .slice(0, 12);
  }, [moeinAccounts, pinnedCodes, search]);

  const handlePin = (code: string) => {
    if (pinnedCodes.includes(code)) return;
    const next = [...pinnedCodes, code].slice(0, 6);
    setPinnedCodes(next);
    saveWatchlistCodes(next);
    setSearch('');
    setPickerOpen(false);
  };

  const handleUnpin = (e: React.MouseEvent, code: string) => {
    e.stopPropagation();
    const next = pinnedCodes.filter((c) => c !== code);
    setPinnedCodes(next);
    saveWatchlistCodes(next);
  };

  return (
    <section
      aria-label="دیده‌بان حساب‌های کلیدی"
      className="spatial-card apex-bento-glass rounded-2xl p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Bookmark className="w-4 h-4 text-cyan-600 dark:text-cyan-300 shrink-0" />
          <h3 className="text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap">
            دیده‌بان حساب‌های کلیدی (سنجاق‌شده)
          </h3>
          <span className="text-slate-300 dark:text-white/20 hidden sm:inline" aria-hidden="true">·</span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline truncate">
            مانده لحظه‌ای حساب‌های حساس با دسترسی یک‌کلیکی به دفتر معین
          </span>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setPickerOpen((v) => !v)}
            disabled={pinnedCodes.length >= 6}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200/80 dark:border-white/[0.10] bg-white/75 dark:bg-white/[0.05] text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-400/60 disabled:opacity-50 cursor-pointer whitespace-nowrap transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>افزودن حساب ({toPersianDigits(watchedItems.length)}/۶)</span>
          </button>

          <AnimatePresence>
            {pickerOpen && (
              <m.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.97 }}
                transition={GLOBAL_SPRING_TRANSITION}
                className={`apex-glass-popover absolute left-0 top-full mt-1.5 ${Z_LAYER.popoverSurface} w-72 rounded-2xl shadow-2xl p-2.5 space-y-2 will-change-transform`}
              >
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="جستجوی کد یا عنوان حساب..."
                    autoFocus
                    className="w-full pr-8 pl-2.5 py-1.5 text-xs rounded-xl border border-slate-200/80 dark:border-white/[0.10] bg-white/80 dark:bg-white/[0.04] text-slate-900 dark:text-white focus:outline-none focus:border-cyan-400/60"
                  />
                </div>
                <div className="max-h-48 overflow-y-auto divide-y divide-slate-100/80 dark:divide-white/[0.06]">
                  {candidates.map((acc) => (
                    <button
                      key={acc.code}
                      type="button"
                      onClick={() => handlePin(acc.code)}
                      className="w-full text-right px-2 py-1.5 rounded-lg hover:bg-cyan-500/10 dark:hover:bg-cyan-400/10 flex items-center justify-between gap-2 text-[11px] cursor-pointer transition-colors"
                    >
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                        {acc.title}
                      </span>
                      <span className="font-code text-cyan-700 dark:text-cyan-300 font-bold shrink-0">
                        {toPersianDigits(acc.code)}
                      </span>
                    </button>
                  ))}
                </div>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {watchedItems.length === 0 ? (
        <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200/80 dark:border-white/[0.10] rounded-xl">
          حسابی به دیده‌بان سنجاق نشده است. روی «افزودن حساب» کلیک کنید.
        </div>
      ) : (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3">
          {watchedItems.map((item) => (
            <div
              key={item.code}
              role="button"
              tabIndex={0}
              onClick={() => onNavigate('reports', `ledger:${item.code}`)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onNavigate('reports', `ledger:${item.code}`);
                }
              }}
              className="group relative rounded-xl border border-slate-200/75 dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.03] hover:border-cyan-400/55 dark:hover:bg-white/[0.06] px-3 py-2.5 sm:px-3.5 transition-all cursor-pointer space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10.5px] font-code text-cyan-700 dark:text-cyan-300 font-bold">
                    {toPersianDigits(item.code)}
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {item.title}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleUnpin(e, item.code)}
                  aria-label={`حذف ${item.title} از دیده‌بان`}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-500 dark:text-slate-400 hover:text-rose-400 transition-opacity cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <span
                  data-sensitive-money="true"
                  className="font-code tabular-nums text-sm font-bold text-slate-900 dark:text-white"
                >
                  {item.net === 0 ? 'صفر' : formatCompactMoney(Math.abs(item.net), unit)}
                </span>
                <span
                  className={`text-[10.5px] font-semibold ${
                    item.net > 0
                      ? 'text-slate-600 dark:text-slate-300'
                      : item.net < 0
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {item.net === 0 ? 'تسویه' : item.net > 0 ? 'بدهکار' : 'بستانکار'}
                </span>
              </div>

              {/* Debit vs Credit Turnover Proportion Hairline */}
              <div className="space-y-1">
                <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden flex">
                  <div
                    style={{ width: `${item.debitPct}%` }}
                    className="h-full bg-gradient-to-r from-cyan-400 to-indigo-400"
                    title="نسبت گردش بدهکار"
                  />
                  <div
                    style={{ width: `${100 - item.debitPct}%` }}
                    className="h-full bg-emerald-400/85"
                    title="نسبت گردش بستانکار"
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                  <span>بد {toPersianDigits(item.debitPct)}٪ · بس {toPersianDigits(100 - item.debitPct)}٪</span>
                  <span className="inline-flex items-center gap-0.5 text-cyan-600 dark:text-cyan-300 opacity-0 group-hover:opacity-100 transition-opacity">
                    <span>دفتر</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
