import React, { useMemo, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Landmark,
  Wallet,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import {
  getJalaliMonthLength,
  parseShamsiDate,
  shamsiToExactDayNumber,
} from '../lib/chequeAlerts';
import { GLOBAL_SPRING_TRANSITION } from '../lib/smartMotion';
import { formatCompactMoney, formatMoney, getTodayShamsi, toPersianDigits } from '../shared/format';
import { ActiveModule, Cheque } from '../types/accounting';

interface ChequeCashflowCalendarProps {
  onOpenParty?: (partyId: string) => void;
  onQuickStatusChange?: (cheque: Cheque, nextStatus: Cheque['status']) => void;
  compact?: boolean;
  onNavigate?: (mod: ActiveModule, intent?: string, subKey?: string) => void;
}

const SHAMSI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

const WEEKDAY_LABELS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];
const COMPACT_WEEKDAY_LABELS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

// Anchor: 1403/01/01 (2024-03-20) was Wednesday (index 4 in Sat=0..Fri=6)
const ANCHOR_DAY_NUM = shamsiToExactDayNumber('1403/01/01') ?? 0;

function getPersianWeekdayIndex(dateStr: string): number {
  const num = shamsiToExactDayNumber(dateStr);
  if (num === null) return 0;
  return (((num - ANCHOR_DAY_NUM + 4) % 7) + 7) % 7;
}

const CHEQUE_STATUS_LABELS: Record<Cheque['status'], string> = {
  in_box: 'نزد صندوق / جاری',
  deposited: 'واگذار به بانک',
  endorsed: 'خرج شده',
  cleared: 'پاس شده',
  bounced: 'برگشتی',
  cancelled: 'ابطال شده',
};

export const ChequeCashflowCalendar: React.FC<ChequeCashflowCalendarProps> = ({
  onOpenParty,
  onQuickStatusChange,
  compact = false,
  onNavigate,
}) => {
  const { cheques, trialBalance, profile } = useAccounting();
  const unit = profile.currencyUnit;
  const todayShamsi = useMemo(() => getTodayShamsi(), []);
  const parsedToday = useMemo(
    () => parseShamsiDate(todayShamsi) ?? { year: 1405, month: 8, day: 1 },
    [todayShamsi]
  );

  const [viewYear, setViewYear] = useState(parsedToday.year);
  const [viewMonth, setViewMonth] = useState(parsedToday.month);
  const [selectedDay, setSelectedDay] = useState<number | null>(parsedToday.day);
  const [onlyOpenCheques, setOnlyOpenCheques] = useState(true);

  const currentLiquidBalance = useMemo(() => {
    let total = 0;
    for (const row of trialBalance) {
      if (row.accountCode.startsWith('101') || row.accountCode.startsWith('102')) {
        total += row.balanceDebit - row.balanceCredit;
      }
    }
    return total;
  }, [trialBalance]);

  const monthPrefix = `${viewYear}/${String(viewMonth).padStart(2, '0')}/`;
  const monthLength = getJalaliMonthLength(viewYear, viewMonth);
  const firstWeekdayOffset = getPersianWeekdayIndex(`${monthPrefix}01`);

  const scopedCheques = useMemo(() => {
    return cheques.filter((c) => {
      if (c.status === 'cancelled') return false;
      if (onlyOpenCheques) {
        return c.status === 'in_box' || c.status === 'deposited' || c.status === 'bounced';
      }
      return true;
    });
  }, [cheques, onlyOpenCheques]);

  const calendarData = useMemo(() => {
    const byDay = new Map<
      number,
      {
        dateStr: string;
        cheques: Cheque[];
        receivable: number;
        payable: number;
        net: number;
        projectedEndBalance: number;
        overdraftRisk: boolean;
      }
    >();

    let monthReceivable = 0;
    let monthPayable = 0;
    let runningBalance = currentLiquidBalance;
    let overdraftDaysCount = 0;
    let minProjectedBalance = currentLiquidBalance;

    // Group cheques belonging to the displayed Shamsi month
    const rawByDay = new Map<number, Cheque[]>();
    for (const ch of scopedCheques) {
      if (!ch.dueDate.startsWith(monthPrefix)) continue;
      const parsed = parseShamsiDate(ch.dueDate);
      if (!parsed) continue;
      const arr = rawByDay.get(parsed.day) ?? [];
      arr.push(ch);
      rawByDay.set(parsed.day, arr);
    }

    for (let day = 1; day <= monthLength; day++) {
      const dateStr = `${monthPrefix}${String(day).padStart(2, '0')}`;
      const dayCheques = rawByDay.get(day) ?? [];
      let receivable = 0;
      let payable = 0;
      for (const ch of dayCheques) {
        if (ch.direction === 'receivable') receivable += ch.amount;
        else payable += ch.amount;
      }
      monthReceivable += receivable;
      monthPayable += payable;
      const net = receivable - payable;

      // Apply cashflow projection to open cheques from this day onward
      const openNet = dayCheques.reduce((acc, ch) => {
        if (ch.status === 'cleared' || ch.status === 'endorsed') return acc;
        return acc + (ch.direction === 'receivable' ? ch.amount : -ch.amount);
      }, 0);
      runningBalance += openNet;
      if (runningBalance < minProjectedBalance) minProjectedBalance = runningBalance;
      const overdraftRisk = payable > 0 && runningBalance < 0;
      if (overdraftRisk) overdraftDaysCount += 1;

      byDay.set(day, {
        dateStr,
        cheques: dayCheques,
        receivable,
        payable,
        net,
        projectedEndBalance: runningBalance,
        overdraftRisk,
      });
    }

    return {
      byDay,
      monthReceivable,
      monthPayable,
      monthNet: monthReceivable - monthPayable,
      overdraftDaysCount,
      minProjectedBalance,
    };
  }, [scopedCheques, monthPrefix, monthLength, currentLiquidBalance]);

  const handlePrevMonth = () => {
    setSelectedDay(null);
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    setSelectedDay(null);
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    setViewYear(parsedToday.year);
    setViewMonth(parsedToday.month);
    setSelectedDay(parsedToday.day);
  };

  const selectedDayInfo = selectedDay ? calendarData.byDay.get(selectedDay) ?? null : null;

  if (compact) {
    const trailingPadCount = (7 - ((firstWeekdayOffset + monthLength) % 7)) % 7;

    return (
      <section
        aria-label="تقویم سررسید چک‌های صیادی ۳۰ روزه"
        className="spatial-card apex-bento-glass relative h-full rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between overflow-hidden"
      >
        <span
          aria-hidden="true"
          className="apex-kpi-specular-accent pointer-events-none absolute inset-x-10 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-300/80 to-transparent"
        />
        <span
          aria-hidden="true"
          className="apex-kpi-specular-accent pointer-events-none absolute inset-x-16 -top-2 h-4 bg-gradient-to-r from-transparent via-cyan-400/55 to-transparent blur-md opacity-45 dark:opacity-65"
        />

        {/* Minimal Single-Row Header: Title on Right, Borderless < > Chevrons on Left */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <button
            type="button"
            onClick={handleJumpToday}
            title={`${SHAMSI_MONTH_NAMES[viewMonth - 1]} ${toPersianDigits(viewYear)} — کلیک برای بازگشت به امروز`}
            className="text-[13px] sm:text-sm font-extrabold text-slate-900 dark:text-white hover:text-cyan-600 dark:hover:text-cyan-300 truncate text-right transition-colors cursor-pointer"
          >
            سررسید چک‌های صیادی (۳۰ روزه)
          </button>

          <div className="inline-flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="ماه قبل"
              title="ماه قبل"
              className="h-6 w-6 rounded-md text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="ماه بعد"
              title="ماه بعد"
              className="h-6 w-6 rounded-md text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* 7-Column Compact Shamsi Day-Cell Matrix */}
        <div className="space-y-1.5">
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {COMPACT_WEEKDAY_LABELS.map((wd) => (
              <div
                key={wd}
                className="py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400/85"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: firstWeekdayOffset }).map((_, idx) => (
              <div
                key={`compact-pad-start-${idx}`}
                className="h-[30px] sm:h-8 rounded-lg bg-slate-100/40 dark:bg-white/[0.02] border border-slate-200/50 dark:border-white/[0.05]"
              />
            ))}

            {Array.from({ length: monthLength }).map((_, i) => {
              const day = i + 1;
              const info = calendarData.byDay.get(day)!;
              const isToday = info.dateStr === todayShamsi;
              const isSelected = selectedDay === day;
              const hasRec = info.receivable > 0;
              const hasPay = info.payable > 0;
              const hasBoth = hasRec && hasPay;

              const cellStyle = info.overdraftRisk
                ? 'apex-cal-cell--overdraft bg-rose-500/14 dark:bg-rose-500/20 border-rose-400/75 text-rose-800 dark:text-rose-100 shadow-[0_0_12px_rgba(244,63,94,0.28)]'
                : hasBoth || hasPay
                  ? 'apex-cal-cell--both bg-violet-500/15 dark:bg-violet-500/22 border-violet-400/80 text-violet-950 dark:text-white shadow-[0_0_14px_rgba(168,85,247,0.34)]'
                  : hasRec
                    ? 'apex-cal-cell--rec bg-cyan-500/14 dark:bg-cyan-400/16 border-cyan-400/80 text-cyan-950 dark:text-white shadow-[0_0_14px_rgba(56,189,248,0.32)]'
                    : isSelected
                      ? 'apex-cal-cell--selected bg-cyan-500/16 dark:bg-cyan-400/18 border-cyan-400/85 text-cyan-950 dark:text-white shadow-[0_0_14px_rgba(34,211,238,0.35)]'
                      : isToday
                        ? 'apex-cal-cell--today bg-slate-100/90 dark:bg-white/[0.07] border-cyan-400/55 text-slate-900 dark:text-white'
                        : 'bg-slate-50/75 dark:bg-white/[0.035] border-slate-200/75 dark:border-white/[0.08] text-slate-700 dark:text-slate-200/90 hover:bg-slate-100/90 dark:hover:bg-white/[0.075] hover:border-cyan-400/45';

              const tooltipLines = [
                toPersianDigits(info.dateStr),
                ...(info.cheques.length > 0
                  ? [
                      `${toPersianDigits(info.cheques.length)} فقره چک`,
                      ...(info.receivable > 0 ? [`دریافتی: ${formatCompactMoney(info.receivable, unit)}`] : []),
                      ...(info.payable > 0 ? [`پرداختی: ${formatCompactMoney(info.payable, unit)}`] : []),
                    ]
                  : []),
              ];

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => {
                    if (isSelected && info.cheques.length > 0 && onNavigate) {
                      onNavigate('treasury', 'cheques', 'tr-cheques');
                    } else {
                      setSelectedDay(day);
                    }
                  }}
                  title={tooltipLines.join(' · ')}
                  className={`relative h-[30px] sm:h-8 rounded-lg border text-[11px] font-code tabular-nums font-bold flex items-center justify-center transition-all cursor-pointer ${cellStyle}`}
                >
                  <span>{toPersianDigits(day)}</span>

                  {(hasRec || hasPay) && (
                    <span
                      className="absolute bottom-1 left-1.5 flex items-center gap-0.5 pointer-events-none"
                      aria-hidden="true"
                    >
                      {hasRec && (
                        <span className="apex-cal-dot--rec w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,1)]" />
                      )}
                      {hasPay && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            info.overdraftRisk
                              ? 'bg-rose-400 shadow-[0_0_8px_rgba(251,113,133,1)]'
                              : 'apex-cal-dot--both bg-violet-400 shadow-[0_0_8px_rgba(168,85,247,1)]'
                          }`}
                        />
                      )}
                    </span>
                  )}
                </button>
              );
            })}

            {Array.from({ length: trailingPadCount }).map((_, idx) => (
              <div
                key={`compact-pad-end-${idx}`}
                className="h-[30px] sm:h-8 rounded-lg bg-slate-100/40 dark:bg-white/[0.02] border border-slate-200/50 dark:border-white/[0.05]"
              />
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Month Controls & Cashflow Summary */}
      <div className="spatial-card apex-bento-glass relative rounded-2xl p-4 sm:p-5 overflow-hidden">
        <span
          aria-hidden="true"
          className="apex-kpi-specular-accent pointer-events-none absolute inset-x-10 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-400/65 to-transparent"
        />
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/70 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/10 dark:bg-cyan-400/12 border border-cyan-500/20 text-cyan-600 dark:text-cyan-300 flex items-center justify-center shrink-0">
              <Calendar className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                تقویم نقدینگی و سررسید چک‌ها — {SHAMSI_MONTH_NAMES[viewMonth - 1]}{' '}
                {toPersianDigits(viewYear)}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                پیش‌بینی جریان نقدینگی روزانه بر اساس موجودی نقد/بانک فعلی و سررسید چک‌های دریافتی و پرداختی
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none px-2.5 py-1.5 rounded-xl border border-slate-200/80 dark:border-white/[0.1] bg-white/70 dark:bg-white/[0.04] whitespace-nowrap">
              <input
                type="checkbox"
                checked={onlyOpenCheques}
                onChange={(e) => setOnlyOpenCheques(e.target.checked)}
                className="rounded border-slate-300 dark:border-white/20 text-cyan-600 focus:ring-cyan-500"
              />
              <span>فقط چک‌های باز</span>
            </label>

            <div className="inline-flex items-center rounded-xl border border-slate-200/80 dark:border-white/[0.1] bg-white/70 dark:bg-white/[0.04] overflow-hidden">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                title="ماه قبل"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleJumpToday}
                className="px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.08] border-x border-slate-200/80 dark:border-white/[0.08] transition-colors whitespace-nowrap cursor-pointer"
              >
                ماه جاری
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
                title="ماه بعد"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <div className="mt-3 grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07]">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Wallet className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-400" />
              <span>موجودی نقد و بانک فعلی</span>
            </div>
            <div
              className="mt-1 text-sm font-extrabold font-code tabular-nums text-slate-900 dark:text-slate-100"
              data-sensitive-money="true"
            >
              {formatMoney(currentLiquidBalance, unit)}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-500/[0.08] border border-emerald-200/70 dark:border-emerald-400/20">
            <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>چک‌های دریافتی این ماه</span>
            </div>
            <div
              className="mt-1 text-sm font-extrabold font-code tabular-nums text-emerald-700 dark:text-emerald-300"
              data-sensitive-money="true"
            >
              {formatMoney(calendarData.monthReceivable, unit)}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-500/[0.08] border border-amber-200/70 dark:border-amber-400/20">
            <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300 flex items-center gap-1">
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>چک‌های پرداختی این ماه</span>
            </div>
            <div
              className="mt-1 text-sm font-extrabold font-code tabular-nums text-amber-700 dark:text-amber-300"
              data-sensitive-money="true"
            >
              {formatMoney(calendarData.monthPayable, unit)}
            </div>
          </div>

          <div
            className={`p-3 rounded-xl border ${
              calendarData.overdraftDaysCount > 0
                ? 'bg-rose-50/70 dark:bg-rose-500/[0.1] border-rose-200 dark:border-rose-400/25'
                : 'bg-slate-50/80 dark:bg-white/[0.03] border-slate-200/70 dark:border-white/[0.07]'
            }`}
          >
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1">
              {calendarData.overdraftDaysCount > 0 ? (
                <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              )}
              <span>وضعیت پوشش نقدینگی ماه</span>
            </div>
            <div
              className={`mt-1 text-sm font-extrabold font-code tabular-nums ${
                calendarData.overdraftDaysCount > 0
                  ? 'text-rose-700 dark:text-rose-300'
                  : 'text-emerald-700 dark:text-emerald-300'
              }`}
              data-sensitive-money="true"
            >
              {calendarData.overdraftDaysCount > 0
                ? `کسری در ${toPersianDigits(calendarData.overdraftDaysCount)} روز (کف ${formatCompactMoney(calendarData.minProjectedBalance, unit)})`
                : 'بدون ریسک کسری نقدینگی'}
            </div>
          </div>
        </div>
      </div>

      {/* Calendar Grid + Day Detail Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Monthly Shamsi Grid */}
        <div className="xl:col-span-8 spatial-card apex-bento-glass rounded-2xl p-3 sm:p-4 overflow-hidden">
          <div className="grid grid-cols-7 text-center pb-2 mb-2 border-b border-slate-200/70 dark:border-white/[0.07]">
            {WEEKDAY_LABELS.map((wd, idx) => (
              <div
                key={wd}
                className={`py-1 text-[11px] font-extrabold ${
                  idx === 6
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: firstWeekdayOffset }).map((_, idx) => (
              <div
                key={`pad-${idx}`}
                className="min-h-[80px] rounded-xl bg-slate-100/40 dark:bg-white/[0.015]"
              />
            ))}

            {Array.from({ length: monthLength }).map((_, i) => {
              const day = i + 1;
              const info = calendarData.byDay.get(day)!;
              const isToday = info.dateStr === todayShamsi;
              const isSelected = selectedDay === day;
              const isFriday = (firstWeekdayOffset + i) % 7 === 6;
              const hasCheques = info.cheques.length > 0;
              const hasBoth = info.receivable > 0 && info.payable > 0;

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`min-h-[80px] p-2 rounded-xl border text-right flex flex-col justify-between transition-all relative cursor-pointer ${
                    isSelected
                      ? 'apex-cal-cell--selected bg-cyan-500/15 dark:bg-cyan-400/15 border-cyan-500 dark:border-cyan-400/80 shadow-[0_0_18px_rgba(34,211,238,0.22)] z-10'
                      : info.overdraftRisk
                        ? 'bg-rose-50/80 dark:bg-rose-500/[0.12] border-rose-300/80 dark:border-rose-400/40 hover:border-rose-400'
                        : hasBoth
                          ? 'apex-cal-cell--both bg-violet-50/70 dark:bg-violet-500/[0.1] border-violet-300/70 dark:border-violet-400/35 hover:border-violet-400'
                          : hasCheques
                            ? 'apex-cal-cell--rec bg-cyan-50/60 dark:bg-cyan-400/[0.07] border-cyan-300/60 dark:border-cyan-400/25 hover:border-cyan-400/60'
                            : 'bg-white/70 dark:bg-white/[0.025] border-slate-200/70 dark:border-white/[0.06] hover:bg-slate-50 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span
                      className={`text-xs font-code tabular-nums font-extrabold ${
                        isToday
                          ? 'apex-cal-accent-text text-cyan-700 dark:text-cyan-300 underline decoration-2 underline-offset-2'
                          : isFriday
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {toPersianDigits(day)}
                    </span>

                    {info.overdraftRisk ? (
                      <AlertTriangle
                        className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0"
                        aria-label="هشدار کسری نقدینگی"
                      />
                    ) : hasCheques ? (
                      <span className="text-[10px] font-code tabular-nums font-bold text-slate-500 dark:text-slate-400">
                        {toPersianDigits(info.cheques.length)} چک
                      </span>
                    ) : null}
                  </div>

                  <div className="space-y-0.5 w-full mt-1" data-sensitive-money="true">
                    {info.receivable > 0 && (
                      <div className="text-[10px] font-code tabular-nums font-bold text-emerald-700 dark:text-emerald-300 truncate">
                        +{formatCompactMoney(info.receivable, unit)}
                      </div>
                    )}
                    {info.payable > 0 && (
                      <div className="text-[10px] font-code tabular-nums font-bold text-amber-700 dark:text-amber-300 truncate">
                        -{formatCompactMoney(info.payable, unit)}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Animated Day Detail Panel */}
        <div className="xl:col-span-4 spatial-card apex-bento-glass rounded-2xl p-4">
          <AnimatePresence mode="wait">
            {selectedDayInfo ? (
              <m.div
                key={selectedDayInfo.dateStr}
                initial={{ opacity: 0, y: 8, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.985 }}
                transition={GLOBAL_SPRING_TRANSITION}
                className="space-y-3 will-change-transform"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70 dark:border-white/[0.08]">
                  <div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100 font-code tabular-nums">
                      سررسید {toPersianDigits(selectedDayInfo.dateStr)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      مانده نقدی تجمعی پیش‌بینی‌شده:{' '}
                      <span
                        data-sensitive-money="true"
                        className={`font-code tabular-nums font-bold ${
                          selectedDayInfo.projectedEndBalance < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {formatMoney(selectedDayInfo.projectedEndBalance, unit)}
                      </span>
                    </div>
                  </div>
                </div>

                {selectedDayInfo.overdraftRisk && (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/[0.12] border border-rose-200 dark:border-rose-400/30 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500 dark:text-rose-400" />
                    <span>
                      در این تاریخ با احتساب چک‌های پرداختی، احتمال کسری نقدینگی به مبلغ{' '}
                      <strong className="font-code tabular-nums" data-sensitive-money="true">
                        {formatMoney(Math.abs(selectedDayInfo.projectedEndBalance), unit)}
                      </strong>{' '}
                      وجود دارد.
                    </span>
                  </div>
                )}

                {selectedDayInfo.cheques.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    هیچ چکی با سررسید این روز ثبت نشده است.
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-[420px] overflow-y-auto pl-0.5">
                    {selectedDayInfo.cheques.map((ch) => (
                      <div
                        key={ch.id}
                        className="p-3 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.03] space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-bold">
                              <span
                                className={
                                  ch.direction === 'receivable'
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : 'text-amber-700 dark:text-amber-300'
                                }
                              >
                                {ch.direction === 'receivable' ? 'دریافتی' : 'پرداختی'}
                              </span>
                              <span className="text-slate-300 dark:text-white/15">|</span>
                              {onOpenParty ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenParty(ch.partyId)}
                                  className="text-slate-900 dark:text-slate-100 hover:text-cyan-600 dark:hover:text-cyan-300 underline-offset-2 hover:underline truncate cursor-pointer"
                                >
                                  {ch.partyName}
                                </button>
                              ) : (
                                <span className="text-slate-900 dark:text-slate-100 truncate">
                                  {ch.partyName}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                              <Landmark className="w-3 h-3 shrink-0" />
                              <span>{ch.bankName}</span>
                              <span>·</span>
                              <span className="font-code tabular-nums">
                                صیادی {toPersianDigits(ch.sayadiId)}
                              </span>
                            </div>
                          </div>

                          <div className="text-left shrink-0">
                            <div
                              className="text-xs font-extrabold font-code tabular-nums text-slate-900 dark:text-slate-100"
                              data-sensitive-money="true"
                            >
                              {formatMoney(ch.amount, unit)}
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                              {CHEQUE_STATUS_LABELS[ch.status]}
                            </div>
                          </div>
                        </div>

                        {onQuickStatusChange &&
                          (ch.status === 'in_box' || ch.status === 'deposited') && (
                            <div className="flex items-center justify-end gap-1.5 pt-1.5 border-t border-slate-200/70 dark:border-white/[0.07]">
                              {ch.direction === 'receivable' && ch.status === 'in_box' && (
                                <button
                                  type="button"
                                  onClick={() => onQuickStatusChange(ch, 'deposited')}
                                  className="px-2.5 py-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-[11px] font-bold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 whitespace-nowrap cursor-pointer"
                                >
                                  واگذاری به بانک
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onQuickStatusChange(ch, 'cleared')}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold whitespace-nowrap cursor-pointer"
                              >
                                ثبت وصول / پاس
                              </button>
                            </div>
                          )}
                      </div>
                    ))}
                  </div>
                )}
              </m.div>
            ) : (
              <m.div
                key="empty-day"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={GLOBAL_SPRING_TRANSITION}
                className="py-12 text-center text-xs text-slate-500 dark:text-slate-400"
              >
                برای مشاهده چک‌ها و تراز نقدینگی تجمعی، روی یکی از روزهای تقویم کلیک کنید.
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

