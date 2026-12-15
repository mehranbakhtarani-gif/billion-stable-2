import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BellRing,
  Building2,
  CheckCircle2,
  Clock,
  EyeOff,
  Landmark,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import {
  ChequeAlertItem,
  computeChequeAlerts,
  formatChequeReminderText,
  useChequeAlertPreferences,
} from '../lib/chequeAlerts';
import {
  buildChequeDueNotificationPayload,
  dispatchNativeNotification,
  getNativeNotificationPermission,
  isNativeNotificationsSupported,
  NativeNotificationPermissionState,
  requestNativeNotificationPermission,
  subscribeNativeNotificationState,
} from '../lib/nativeNotifications';
import {
  formatCompactMoney,
  formatMoney,
  toPersianDigits,
} from '../shared/format';
import { ActiveModule, ChequeDirection } from '../types/accounting';
import { MessengerShareActions } from './MessengerShareActions';

interface DashboardChequeAlertsProps {
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
}

const LEAD_DAY_OPTIONS = [3, 7, 14];

export const DashboardChequeAlerts: React.FC<DashboardChequeAlertsProps> = ({ onNavigate }) => {
  const {
    profile,
    cheques,
    accounts,
    trialBalance,
    parties,
    updateChequeStatus,
    showToast,
  } = useAccounting();

  const { prefs, setLeadDays, snoozeForToday, restoreAllSnoozed } = useChequeAlertPreferences();
  const [dirFilter, setDirFilter] = useState<'all' | ChequeDirection>('all');
  const [clearingChequeId, setClearingChequeId] = useState<string | null>(null);
  const [selectedBankCode, setSelectedBankCode] = useState<string>('10201');
  const [busyChequeId, setBusyChequeId] = useState<string | null>(null);
  const [notifPerm, setNotifPerm] = useState<NativeNotificationPermissionState>(() =>
    getNativeNotificationPermission()
  );
  const [sendingNative, setSendingNative] = useState(false);

  useEffect(() => {
    return subscribeNativeNotificationState({
      onPermission: setNotifPerm,
    });
  }, []);

  const unit = profile.currencyUnit;

  const bankAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.level === 'moein' && a.code.startsWith('102'))
        .sort((a, b) => a.code.localeCompare(b.code)),
    [accounts]
  );

  const summary = useMemo(
    () =>
      computeChequeAlerts({
        cheques,
        accounts,
        trialBalance,
        parties,
        leadDays: prefs.leadDays,
        snoozedMap: prefs.snoozedMap,
      }),
    [cheques, accounts, trialBalance, parties, prefs.leadDays, prefs.snoozedMap]
  );

  const visibleAlerts = useMemo(() => {
    if (dirFilter === 'all') return summary.urgentAlerts;
    return summary.urgentAlerts.filter((a) => a.cheque.direction === dirFilter);
  }, [summary.urgentAlerts, dirFilter]);

  const nextUpcomingOutsideWindow = useMemo(
    () => summary.allActiveAlerts.find((a) => a.severity === 'upcoming') ?? null,
    [summary.allActiveAlerts]
  );

  const handleDepositToBank = async (alert: ChequeAlertItem) => {
    setBusyChequeId(alert.cheque.id);
    try {
      await updateChequeStatus(alert.cheque.id, 'deposited');
    } finally {
      setBusyChequeId(null);
    }
  };

  const openInlineClear = (alert: ChequeAlertItem) => {
    setClearingChequeId(alert.cheque.id);
    setSelectedBankCode(alert.matchedBankCode || bankAccounts[0]?.code || '10201');
  };

  const handleConfirmClear = async (chequeId: string) => {
    setBusyChequeId(chequeId);
    try {
      await updateChequeStatus(chequeId, 'cleared', {
        bankAccountCode: selectedBankCode,
      });
      setClearingChequeId(null);
    } finally {
      setBusyChequeId(null);
    }
  };

  const handleNativeChequeNotify = async () => {
    if (!isNativeNotificationsSupported()) return;
    setSendingNative(true);
    try {
      let perm = getNativeNotificationPermission();
      if (perm === 'default') {
        perm = await requestNativeNotificationPermission();
        setNotifPerm(perm);
      }
      if (perm !== 'granted') {
        showToast('مجوز اعلان بومی در مرورگر فعال نیست. از بخش تنظیمات اعلان‌ها بررسی کنید.');
        return;
      }
      const targetAlerts = summary.urgentAlerts.slice(0, 2);
      let delivered = 0;
      for (const al of targetAlerts) {
        const res = await dispatchNativeNotification(
          buildChequeDueNotificationPayload(al, unit, profile.companyName),
          { force: true }
        );
        if (res.delivered) delivered += 1;
      }
      if (delivered > 0) {
        showToast(`${toPersianDigits(delivered)} اعلان بومی یادآوری چک به سیستم‌عامل ارسال شد.`);
      }
    } finally {
      setSendingNative(false);
    }
  };

  const hasCritical =
    summary.bouncedCount > 0 ||
    summary.overdueCount > 0 ||
    summary.dueTodayCount > 0 ||
    summary.bankShortfallForPayables > 0;

  const totalUrgentIncludingSnoozed =
    summary.urgentAlerts.length + summary.snoozedUrgentAlerts.length;

  const renderSeverityIndicator = (alert: ChequeAlertItem) => {
    if (alert.severity === 'bounced' || alert.severity === 'overdue') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-400 whitespace-nowrap">
          <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
          <span>{alert.urgencyLabel}</span>
        </span>
      );
    }
    if (alert.severity === 'today') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-400 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{alert.urgencyLabel}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{alert.urgencyLabel}</span>
      </span>
    );
  };

  // All-Clear Compact State when zero cheques fall inside alert window
  if (totalUrgentIncludingSnoozed === 0) {
    return (
      <section
        aria-label="وضعیت هشدار هوشمند چک‌ها"
        className="apex-bento-glass relative rounded-2xl px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 overflow-hidden"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent"
        />
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/12 border border-emerald-400/25 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              هشدار هوشمند سررسید چک‌ها: بدون مورد ضروری در {toPersianDigits(summary.leadDays)} روز آینده
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              امروز {toPersianDigits(summary.todayShamsi)}
              {nextUpcomingOutsideWindow ? (
                <>
                  {' '}
                  · نزدیک‌ترین چک فعال بعدی:{' '}
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {nextUpcomingOutsideWindow.cheque.partyName}
                  </span>{' '}
                  در تاریخ{' '}
                  <span className="font-code tabular-nums">
                    {toPersianDigits(nextUpcomingOutsideWindow.cheque.dueDate)}
                  </span>{' '}
                  ({nextUpcomingOutsideWindow.urgencyLabel})
                </>
              ) : (
                ' · تمامی چک‌های صیادی تسویه شده‌اند یا چک در جریانی ثبت نشده است.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div role="tablist" aria-label="بازه روز هشدار" className="apex-seg-track flex items-center gap-1 p-1 rounded-xl">
            {LEAD_DAY_OPTIONS.map((d) => (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={prefs.leadDays === d}
                onClick={() => setLeadDays(d)}
                className={`apex-seg-btn px-2.5 py-1 text-[11px] rounded-lg whitespace-nowrap cursor-pointer ${
                  prefs.leadDays === d ? 'apex-seg-btn--active' : ''
                }`}
              >
                <span className="apex-seg-label">{toPersianDigits(d)} روزه</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('treasury', 'new-cheque', 'tr-cheques')}
            className="px-3 py-1.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
          >
            ثبت چک جدید
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="مرکز هشدار هوشمند چک‌های دریافتی و پرداختی"
      className={`apex-bento-glass relative rounded-2xl overflow-hidden ${
        hasCritical
          ? 'border-rose-400/35 dark:border-rose-400/30'
          : 'border-amber-400/35 dark:border-amber-400/30'
      }`}
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent ${
          hasCritical ? 'via-rose-400/65' : 'via-amber-400/65'
        } to-transparent`}
      />
      {/* Top Alert Header & Filter Controls */}
      <div
        className={`px-5 py-4 border-b flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          hasCritical
            ? 'bg-rose-50/50 dark:bg-rose-500/[0.08] border-rose-200/70 dark:border-rose-400/20'
            : 'bg-amber-50/50 dark:bg-amber-500/[0.07] border-amber-200/70 dark:border-amber-400/20'
        }`}
      >
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
              hasCritical
                ? 'bg-rose-500/12 border-rose-400/30 text-rose-700 dark:text-rose-300'
                : 'bg-amber-500/12 border-amber-400/30 text-amber-800 dark:text-amber-300'
            }`}
          >
            <BellRing className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              هشدار هوشمند سررسید چک‌های دریافتی و پرداختی ({toPersianDigits(summary.urgentAlerts.length)} اعلان ضروری)
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-400 mt-1">
              <span>بازه پایش: از {toPersianDigits(summary.leadDays)} روز قبل از سررسید</span>
              <span aria-hidden="true">·</span>
              <span className="font-code tabular-nums">امروز {toPersianDigits(summary.todayShamsi)}</span>
              {summary.overdueCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-rose-700 dark:text-rose-300">
                    {toPersianDigits(summary.overdueCount)} معوق
                  </span>
                </>
              )}
              {summary.dueTodayCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-rose-700 dark:text-rose-300">
                    {toPersianDigits(summary.dueTodayCount)} سررسید امروز
                  </span>
                </>
              )}
              {summary.bouncedCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-rose-700 dark:text-rose-300">
                    {toPersianDigits(summary.bouncedCount)} برگشتی
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Interactive Controls: Direction Segmented Filter + Lookahead Horizon */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="فیلتر نوع چک"
            className="flex items-center gap-1 p-1 bg-white/80 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08] rounded-xl"
          >
            {[
              { id: 'all', label: `همه (${toPersianDigits(summary.urgentAlerts.length)})` },
              {
                id: 'receivable',
                label: `دریافتی (${toPersianDigits(
                  summary.urgentAlerts.filter((a) => a.cheque.direction === 'receivable').length
                )})`,
              },
              {
                id: 'payable',
                label: `پرداختی (${toPersianDigits(
                  summary.urgentAlerts.filter((a) => a.cheque.direction === 'payable').length
                )})`,
              },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={dirFilter === item.id}
                onClick={() => setDirFilter(item.id as 'all' | ChequeDirection)}
                className={`apex-seg-btn px-2.5 py-1 text-xs rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                  dirFilter === item.id ? 'apex-seg-btn--active' : ''
                }`}
              >
                <span className="apex-seg-label">{item.label}</span>
              </button>
            ))}
          </div>

          <div
            role="tablist"
            aria-label="بازه روز هشدار"
            className="apex-seg-track flex items-center gap-1 p-1 rounded-xl"
          >
            {LEAD_DAY_OPTIONS.map((days) => (
              <button
                key={days}
                type="button"
                role="tab"
                aria-selected={prefs.leadDays === days}
                onClick={() => setLeadDays(days)}
                className={`apex-seg-btn px-2.5 py-1 text-xs rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                  prefs.leadDays === days ? 'apex-seg-btn--active' : ''
                }`}
              >
                <span className="apex-seg-label">{toPersianDigits(days)} روز</span>
              </button>
            ))}
          </div>

          {notifPerm !== 'unsupported' && notifPerm !== 'denied' && (
            <button
              type="button"
              disabled={sendingNative}
              onClick={() => void handleNativeChequeNotify()}
              title={
                notifPerm === 'granted'
                  ? 'ارسال فوری یادآوری بومی چک‌های ضروری به سیستم‌عامل'
                  : 'فعال‌سازی اعلان بومی یادآوری سررسید چک (Notifications API)'
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-violet-400/30 bg-violet-500/10 text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {notifPerm === 'granted' ? (
                <>
                  <Send className="w-3.5 h-3.5 shrink-0" />
                  <span>اعلان بومی</span>
                </>
              ) : (
                <>
                  <BellRing className="w-3.5 h-3.5 shrink-0" />
                  <span>فعال‌سازی اعلان بومی</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Smart Liquidity & Cashflow Impact Strip */}
      <div className="px-5 py-3 bg-slate-50/60 dark:bg-white/[0.025] border-b border-slate-200/70 dark:border-white/[0.07] grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="flex items-center justify-between md:justify-start gap-3">
          <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>جمع دریافتی ضروری:</span>
          </span>
          <span
            data-sensitive-money="true"
            className="font-code tabular-nums font-bold text-emerald-700 dark:text-emerald-300"
          >
            {formatCompactMoney(summary.urgentReceivableAmount, unit)}
          </span>
        </div>

        <div className="flex items-center justify-between md:justify-start gap-3">
          <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <ArrowUpRight className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>جمع پرداختی ضروری:</span>
          </span>
          <span
            data-sensitive-money="true"
            className="font-code tabular-nums font-bold text-rose-700 dark:text-rose-300"
          >
            {formatCompactMoney(summary.urgentPayableAmount, unit)}
          </span>
        </div>

        <div className="flex items-center justify-between md:justify-end gap-2">
          {summary.bankShortfallForPayables > 0 ? (
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-semibold">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                کسری بانکی پرداختی‌ها:{' '}
                <span className="font-code tabular-nums" data-sensitive-money="true">
                  {formatCompactMoney(summary.bankShortfallForPayables, unit)}
                </span>
              </span>
              <button
                type="button"
                onClick={() => onNavigate('treasury', 'transfer', 'tr-transfer')}
                className="underline hover:text-rose-900 dark:hover:text-rose-200 whitespace-nowrap cursor-pointer"
              >
                انتقال وجه
              </button>
            </div>
          ) : summary.urgentPayableAmount > 0 ? (
            <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-medium">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span data-sensitive-money="true">
                پوشش بانکی کافی ({formatCompactMoney(summary.totalBankBalance, unit)} موجودی بانک‌ها)
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
              <Landmark className="w-3.5 h-3.5 shrink-0" />
              <span>
                موجودی بانک‌ها:{' '}
                <strong
                  data-sensitive-money="true"
                  className="font-code tabular-nums text-slate-900 dark:text-white"
                >
                  {formatCompactMoney(summary.totalBankBalance, unit)}
                </strong>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Actionable Urgent Cheques List */}
      {visibleAlerts.length === 0 ? (
        <div className="px-5 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
          {summary.snoozedUrgentAlerts.length > 0 && dirFilter === 'all' ? (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <span>
                همه {toPersianDigits(summary.snoozedUrgentAlerts.length)} اعلان ضروری تا فردا به تعویق افتاده‌اند.
              </span>
              <button
                type="button"
                onClick={restoreAllSnoozed}
                className="inline-flex items-center gap-1.5 font-semibold text-cyan-700 dark:text-cyan-300 hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>نمایش مجدد اعلان‌ها</span>
              </button>
            </div>
          ) : (
            <span>در این فیلتر، چک ضروری ثبت نشده است.</span>
          )}
        </div>
      ) : (
        <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
          {visibleAlerts.map((alert) => {
            const ch = alert.cheque;
            const isReceivable = ch.direction === 'receivable';
            const isClearing = clearingChequeId === ch.id;
            const isBusy = busyChequeId === ch.id;
            return (
              <div
                key={ch.id}
                className="px-5 py-3.5 hover:bg-slate-100/50 dark:hover:bg-white/[0.03] transition-colors"
              >
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  {/* Left/Primary Details */}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      {renderSeverityIndicator(alert)}
                      <span className="text-slate-300 dark:text-white/15" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={
                          isReceivable ? 'apex-obsidian-badge-emerald' : 'apex-obsidian-badge-rose'
                        }
                      >
                        {isReceivable ? 'چک دریافتی' : 'چک پرداختی'}
                      </span>
                      <span className="text-slate-300 dark:text-white/15" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {ch.partyName}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-code tabular-nums">
                        سررسید: <strong className="text-slate-800 dark:text-slate-200">{toPersianDigits(ch.dueDate)}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {ch.bankName}
                        {ch.branch ? ` (${ch.branch})` : ''}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-code tabular-nums">
                        صیادی {toPersianDigits(ch.sayadiId)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        وضعیت:{' '}
                        {ch.status === 'in_box'
                          ? 'نزد صندوق'
                          : ch.status === 'deposited'
                            ? 'واگذار به بانک'
                            : 'برگشتی'}
                      </span>
                    </div>

                    <p
                      className={`text-xs ${
                        alert.bankSufficient === false || alert.severity === 'bounced'
                          ? 'text-rose-700 dark:text-rose-300 font-medium'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      توصیه هوشمند: {alert.recommendation}
                    </p>
                  </div>

                  {/* Right/Amount + Operational Actions */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between xl:justify-end gap-3 shrink-0">
                    <div className="text-right sm:text-left">
                      <div
                        data-sensitive-money="true"
                        className="text-sm font-bold font-code tabular-nums text-slate-900 dark:text-white whitespace-nowrap"
                      >
                        {formatMoney(ch.amount, unit)}
                      </div>
                      {!isReceivable && alert.matchedBankTitle && alert.matchedBankBalance !== undefined && (
                        <div
                          data-sensitive-money="true"
                          className={`text-[11px] font-code tabular-nums whitespace-nowrap ${
                            alert.bankSufficient
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-rose-700 dark:text-rose-300 font-semibold'
                          }`}
                        >
                          مانده {alert.matchedBankTitle}: {formatCompactMoney(alert.matchedBankBalance, unit)}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {isReceivable && ch.status === 'in_box' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDepositToBank(alert)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20 transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
                        >
                          <Building2 className="w-3.5 h-3.5" />
                          <span>واگذاری به بانک</span>
                        </button>
                      )}

                      {(ch.status === 'in_box' || ch.status === 'deposited') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            isClearing ? setClearingChequeId(null) : openInlineClear(alert)
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isReceivable ? 'ثبت وصول' : 'ثبت پاس شدن'}</span>
                        </button>
                      )}

                      {isReceivable && (
                        <MessengerShareActions
                          text={formatChequeReminderText(alert, profile.companyName, unit)}
                          phone={alert.partyPhone}
                          compact
                          labelPrefix="ارسال یادآوری سررسید چک در"
                        />
                      )}

                      <button
                        type="button"
                        onClick={() => onNavigate('treasury', `cheque:${ch.id}`, 'tr-cheques')}
                        className="px-2.5 py-1.5 text-xs font-medium rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-white/[0.07] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        خزانه
                      </button>

                      <button
                        type="button"
                        onClick={() => snoozeForToday(ch.id, summary.todayShamsi)}
                        title="تعویق نمایش این اعلان تا فردا"
                        aria-label="تعویق نمایش این اعلان تا فردا"
                        className="p-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
                      >
                        <EyeOff className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Inline Bank Confirmation Bar for 1-Click Cheque Clearing */}
                {isClearing && (
                  <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {isReceivable
                          ? 'واریز مبلغ چک وصول‌شده به حساب بانک:'
                          : 'برداشت مبلغ چک پاس‌شده از حساب بانک:'}
                      </span>
                      <select
                        value={selectedBankCode}
                        onChange={(e) => setSelectedBankCode(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl border border-slate-300/80 dark:border-white/[0.12] bg-white dark:bg-white/[0.05] text-slate-900 dark:text-slate-100 text-xs"
                      >
                        {bankAccounts.map((b) => (
                          <option key={b.code} value={b.code}>
                            {b.code} — {b.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setClearingChequeId(null)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200/80 dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] cursor-pointer"
                      >
                        انصراف
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleConfirmClear(ch.id)}
                        className="px-3.5 py-1.5 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 cursor-pointer"
                      >
                        تایید و صدور سند بانکی
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Quiet Footer for Snoozed Alerts / Full Treasury Jump */}
      <div className="px-5 py-2.5 bg-slate-50/50 dark:bg-white/[0.025] border-t border-slate-200/70 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-3">
          <span>
            جمع کل چک‌های فعال در جریان: {toPersianDigits(summary.allActiveAlerts.length)} فقره
          </span>
          {summary.snoozedUrgentAlerts.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={restoreAllSnoozed}
                className="inline-flex items-center gap-1 text-cyan-700 dark:text-cyan-300 font-medium hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>
                  بازگردانی {toPersianDigits(summary.snoozedUrgentAlerts.length)} اعلان به تعویق‌افتاده
                </span>
              </button>
            </>
          )}
        </div>
        <button
          type="button"
          onClick={() => onNavigate('treasury', 'cheques', 'tr-cheques')}
          className="font-semibold text-cyan-700 dark:text-cyan-300 hover:underline whitespace-nowrap cursor-pointer"
        >
          مدیریت کامل چک‌های صیادی و راس‌گیری ←
        </button>
      </div>
    </section>
  );
};
