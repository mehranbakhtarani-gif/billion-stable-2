import React, { useEffect, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import {
  Camera,
  Clock,
  FileText,
  History,
  Landmark,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import { requestFinancialConfirm } from '../context/FinancialConfirmContext';
import {
  computeFinancialSnapshotDiff,
  type FinancialSnapshotDiffReport,
} from '../lib/financialTimeMachine';
import { loadLocalSnapshotRecord } from '../lib/localBackup';
import { triggerHaptic } from '../lib/haptics';
import {
  MODAL_BACKDROP_TRANSITION,
  MODAL_DIALOG_ANIMATE,
  MODAL_DIALOG_EXIT,
  MODAL_DIALOG_INITIAL,
  MODAL_SPRING_TRANSITION,
} from '../lib/modalMotion';
import { formatMoney, toPersianDigits } from '../shared/format';
import { Z_LAYER } from '../lib/zIndex';

interface FinancialTimeMachineModalProps {
  open: boolean;
  onClose: () => void;
  initialSnapshotId?: string | null;
}

export const FinancialTimeMachineModal: React.FC<FinancialTimeMachineModalProps> = ({
  open,
  onClose,
  initialSnapshotId,
}) => {
  const {
    profile,
    accounts,
    vouchers,
    invoices,
    cheques,
    products,
    parties,
    localSnapshots,
    triggerLocalBackupNow,
    restoreFromLocalSnapshot,
    showToast,
  } = useAccounting();

  const unit = profile.currencyUnit;
  const [selectedSnapId, setSelectedSnapId] = useState<string | null>(
    initialSnapshotId ?? null
  );
  const [diffReport, setDiffReport] = useState<FinancialSnapshotDiffReport | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [isCreatingSnap, setIsCreatingSnap] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialSnapshotId) {
      setSelectedSnapId(initialSnapshotId);
    } else if (!selectedSnapId && localSnapshots.length > 0) {
      setSelectedSnapId(localSnapshots[0].id);
    }
  }, [open, initialSnapshotId, localSnapshots, selectedSnapId]);

  useEffect(() => {
    if (!open || !selectedSnapId) {
      setDiffReport(null);
      return;
    }
    let cancelled = false;
    setIsCalculating(true);

    (async () => {
      try {
        const record = await loadLocalSnapshotRecord(selectedSnapId);
        if (!record || cancelled) {
          if (!cancelled) setDiffReport(null);
          return;
        }
        const report = await computeFinancialSnapshotDiff({
          snapshotPayloadJson: record.payloadJson,
          liveState: { accounts, vouchers, invoices, cheques, products, parties },
        });
        if (!cancelled) setDiffReport(report);
      } finally {
        if (!cancelled) setIsCalculating(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, selectedSnapId, accounts, vouchers, invoices, cheques, products, parties]);

  const selectedMeta = localSnapshots.find((s) => s.id === selectedSnapId) || null;

  const handleCreateSnapshotNow = async () => {
    setIsCreatingSnap(true);
    try {
      await triggerLocalBackupNow(false);
      triggerHaptic('success', true);
    } finally {
      setIsCreatingSnap(false);
    }
  };

  const handleSafeRestore = async () => {
    if (!selectedMeta || isRestoring) return;
    const confirmed = await requestFinancialConfirm({
      title: 'بازگشت زمان‌بندی‌شده به این اسنپ‌شات',
      message: `آیا مطمئن هستید داده‌های فعلی به وضعیت «${toPersianDigits(selectedMeta.savedAtShamsi)}» برگردد؟ پیش از بازگشت، یک اسنپ‌شات محافظتی از وضعیت فعلی ذخیره می‌شود.`,
      confirmLabel: 'ذخیره وضعیت فعلی و بازگشت',
      tone: 'warning',
      details: [
        { label: 'زمان اسنپ‌شات مقصد', value: toPersianDigits(selectedMeta.savedAtShamsi) },
        {
          label: 'تغییراتی که برگردانده می‌شوند',
          value: diffReport
            ? `${toPersianDigits(diffReport.totalChangedItems)} سند/فاکتور/چک`
            : 'در حال محاسبه',
        },
      ],
    });
    if (!confirmed) return;

    setIsRestoring(true);
    try {
      // Save safety snapshot of current live state first so user can always roll forward again
      await triggerLocalBackupNow(false);
      const ok = await restoreFromLocalSnapshot(selectedMeta.id);
      if (ok) {
        triggerHaptic('success', true);
        showToast('وضعیت مالی با موفقیت به نقطه انتخاب‌شده بازگردانده شد.');
        onClose();
      } else {
        triggerHaptic('error', true);
      }
    } finally {
      setIsRestoring(false);
    }
  };

  const renderDeltaBadge = (valIrr: number) => {
    if (valIrr === 0) {
      return <span className="text-[11px] font-semibold text-slate-500">بدون تغییر</span>;
    }
    const isPos = valIrr > 0;
    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] font-code font-bold tabular-nums ${
          isPos
            ? 'text-emerald-700 dark:text-emerald-400'
            : 'text-rose-700 dark:text-rose-400'
        }`}
      >
        {isPos ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
        <span>
          {isPos ? '+' : '−'}
          {formatMoney(Math.abs(valIrr), unit)}
        </span>
      </span>
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ماشین زمان مالی و مقایسه اسنپ‌شات‌ها"
          className={`fixed inset-0 ${Z_LAYER.modalOverlay} flex items-center justify-center p-3 sm:p-5 no-print`}
        >
          <m.div
            key="time-machine-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={MODAL_BACKDROP_TRANSITION}
            onClick={onClose}
            className="absolute inset-0 bg-slate-950/55 backdrop-blur-md"
          />

          <m.div
            key="time-machine-dialog"
            initial={MODAL_DIALOG_INITIAL}
            animate={MODAL_DIALOG_ANIMATE}
            exit={MODAL_DIALOG_EXIT}
            transition={MODAL_SPRING_TRANSITION}
            className="relative z-10 w-full max-w-5xl max-h-[88dvh] rounded-3xl bg-[var(--surface-1)] text-[var(--text-primary)] border border-[var(--border-subtle)] shadow-2xl flex flex-col overflow-hidden will-change-transform"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-white/[0.02]">
              <div className="flex items-center gap-3">
                <span className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                  <History className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
                    ماشین زمان مالی و مقایسه لحظه‌ای تغییرات
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    مشاهده دقیق تفاوت مانده‌ها، سود و زیان و اسناد بین وضعیت فعلی و هر نقطه زمانی ذخیره‌شده
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isCreatingSnap}
                  onClick={() => void handleCreateSnapshotNow()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl apex-obsidian-cta text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isCreatingSnap ? 'در حال ثبت...' : 'ثبت اسنپ‌شات فوری الان'}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="بستن ماشین زمان"
                  className="p-2 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-200/60 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
              {/* Timeline Sidebar */}
              <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-l border-[var(--border-subtle)] overflow-y-auto p-3.5 space-y-2 bg-slate-50/50 dark:bg-white/[0.015] max-h-[220px] lg:max-h-none">
                <div className="text-[11px] font-bold text-[var(--text-secondary)] px-1 pb-1">
                  نقاط زمانی موجود ({toPersianDigits(localSnapshots.length)})
                </div>

                {localSnapshots.length === 0 ? (
                  <div className="p-4 rounded-2xl border border-dashed border-[var(--border-subtle)] text-center text-xs text-[var(--text-secondary)] space-y-2">
                    <Clock className="w-5 h-5 mx-auto opacity-60" />
                    <p>هنوز اسنپ‌شاتی ذخیره نشده است. روی «ثبت اسنپ‌شات فوری الان» کلیک کنید.</p>
                  </div>
                ) : (
                  localSnapshots.map((snap) => {
                    const active = snap.id === selectedSnapId;
                    return (
                      <button
                        key={snap.id}
                        type="button"
                        onClick={() => {
                          setSelectedSnapId(snap.id);
                          triggerHaptic('light');
                        }}
                        className={`w-full text-right p-3 rounded-2xl border transition-colors cursor-pointer space-y-1 ${
                          active
                            ? 'border-cyan-500/50 bg-cyan-500/10 dark:bg-cyan-400/10'
                            : 'border-[var(--border-subtle)] bg-[var(--surface-1)] hover:border-cyan-500/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-code font-bold text-xs text-[var(--text-primary)]">
                            {toPersianDigits(snap.savedAtShamsi)}
                          </span>
                          <span className="text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
                            {snap.reason === 'manual'
                              ? 'دستی'
                              : snap.reason === 'before_close'
                                ? 'هنگام خروج'
                                : 'خودکار'}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-[var(--text-secondary)] font-code tabular-nums">
                          {toPersianDigits(snap.voucherCount)} سند · {toPersianDigits(snap.invoiceCount)} فاکتور ·{' '}
                          {toPersianDigits(snap.productCount)} کالا
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Diff Inspector */}
              <div className="lg:col-span-8 overflow-y-auto p-4 sm:p-5 space-y-4">
                {!selectedMeta ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-10 text-xs text-[var(--text-secondary)]">
                    <History className="w-8 h-8 mb-2 opacity-50" />
                    یک نقطه زمانی را برای مقایسه با وضعیت فعلی انتخاب کنید.
                  </div>
                ) : isCalculating ? (
                  <div className="py-12 flex items-center justify-center gap-2 text-xs text-cyan-600 dark:text-cyan-300">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>در حال محاسبه تفاوت مانده‌ها و اسناد...</span>
                  </div>
                ) : !diffReport ? (
                  <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-300">
                    امکان خواندن یا رمزگشایی محتوای این اسنپ‌شات وجود نداشت.
                  </div>
                ) : (
                  <>
                    {/* Top Financial Deltas */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-slate-50/70 dark:bg-white/[0.02] space-y-1">
                        <div className="text-[11px] text-[var(--text-secondary)]">تغییر درآمد فروش (از آن زمان تا الان)</div>
                        <div className="flex items-center justify-between gap-2">
                          {renderDeltaBadge(diffReport.deltas.revenueIrr)}
                          <span className="text-[10px] font-code tabular-nums text-[var(--text-secondary)]">
                            فعلی: {formatMoney(diffReport.liveMetrics.revenueIrr, unit)}
                          </span>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-slate-50/70 dark:bg-white/[0.02] space-y-1">
                        <div className="text-[11px] text-[var(--text-secondary)]">تغییر سود خالص دوره</div>
                        <div className="flex items-center justify-between gap-2">
                          {renderDeltaBadge(diffReport.deltas.netProfitIrr)}
                          <span className="text-[10px] font-code tabular-nums text-[var(--text-secondary)]">
                            فعلی: {formatMoney(diffReport.liveMetrics.netProfitIrr, unit)}
                          </span>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-slate-50/70 dark:bg-white/[0.02] space-y-1">
                        <div className="text-[11px] text-[var(--text-secondary)]">تغییر موجودی صندوق و بانک</div>
                        <div className="flex items-center justify-between gap-2">
                          {renderDeltaBadge(diffReport.deltas.cashAndBankIrr)}
                          <span className="text-[10px] font-code tabular-nums text-[var(--text-secondary)]">
                            فعلی: {formatMoney(diffReport.liveMetrics.cashAndBankIrr, unit)}
                          </span>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl border border-[var(--border-subtle)] bg-slate-50/70 dark:bg-white/[0.02] space-y-1">
                        <div className="text-[11px] text-[var(--text-secondary)]">تغییر ارزش ریالی انبار</div>
                        <div className="flex items-center justify-between gap-2">
                          {renderDeltaBadge(diffReport.deltas.inventoryValueIrr)}
                          <span className="text-[10px] font-code tabular-nums text-[var(--text-secondary)]">
                            فعلی: {formatMoney(diffReport.liveMetrics.inventoryValueIrr, unit)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Item-by-Item Diff List */}
                    <div className="rounded-2xl border border-[var(--border-subtle)] overflow-hidden">
                      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-between text-xs font-bold">
                        <span>تغییرات اسناد، فاکتورها و چک‌ها</span>
                        <span className="text-[11px] font-code tabular-nums text-cyan-700 dark:text-cyan-300">
                          {toPersianDigits(diffReport.totalChangedItems)} مورد تفاوت
                        </span>
                      </div>

                      {diffReport.itemChanges.length === 0 ? (
                        <div className="p-6 text-center text-xs text-emerald-700 dark:text-emerald-400 flex flex-col items-center gap-1.5">
                          <ShieldCheck className="w-5 h-5" />
                          <span>وضعیت فعلی دقیقاً منطبق با این نقطه زمانی است (بدون هیچ تغییری).</span>
                        </div>
                      ) : (
                        <ul className="divide-y divide-[var(--border-subtle)] max-h-[260px] overflow-y-auto text-xs">
                          {diffReport.itemChanges.map((item) => (
                            <li
                              key={`${item.kind}-${item.changeType}-${item.id}`}
                              className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                <span className="mt-0.5 text-slate-400 shrink-0">
                                  {item.kind === 'invoice' ? (
                                    <FileText className="w-3.5 h-3.5" />
                                  ) : item.kind === 'cheque' ? (
                                    <Landmark className="w-3.5 h-3.5" />
                                  ) : (
                                    <Receipt className="w-3.5 h-3.5" />
                                  )}
                                </span>
                                <div className="min-w-0">
                                  <div className="font-semibold text-[var(--text-primary)] truncate">
                                    {item.label}
                                  </div>
                                  <div className="text-[10.5px] text-[var(--text-secondary)]">
                                    {toPersianDigits(item.date)} · {item.detail}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                                {item.amountDeltaIrr !== undefined && item.amountDeltaIrr !== 0 && (
                                  <span className="font-code tabular-nums text-[11px] font-semibold">
                                    {formatMoney(Math.abs(item.amountDeltaIrr), unit)}
                                  </span>
                                )}
                                <span
                                  className={`text-[10.5px] font-bold ${
                                    item.changeType === 'added'
                                      ? 'text-emerald-700 dark:text-emerald-400'
                                      : item.changeType === 'removed'
                                        ? 'text-rose-700 dark:text-rose-400'
                                        : 'text-amber-700 dark:text-amber-400'
                                  }`}
                                >
                                  {item.changeType === 'added'
                                    ? 'ثبت جدید'
                                    : item.changeType === 'removed'
                                      ? 'حذف‌شده'
                                      : 'ویرایش‌شده'}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {/* Footer Action */}
                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)]">
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        بازگشت امن: قبل از جایگزینی، یک نسخه از وضعیت الان به‌صورت خودکار ذخیره می‌شود.
                      </span>
                      <button
                        type="button"
                        disabled={isRestoring || diffReport.totalChangedItems === 0}
                        onClick={() => void handleSafeRestore()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-45 text-white text-xs font-bold cursor-pointer shadow-sm"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>
                          {isRestoring
                            ? 'در حال بازگردانی امن...'
                            : 'بازگشت امن به این لحظه'}
                        </span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </m.div>
        </div>
      )}
    </AnimatePresence>
  );
};
