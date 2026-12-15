import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Copy, PhoneCall, Plus, Trash2, X } from 'lucide-react';
import { Button as GlisseButton, Input } from 'glisse';
import { useAccounting } from '../context/AccountingContext';
import { formatMoney, getTodayShamsi, toPersianDigits } from '../shared/format';
import { MoneyInput } from './ui/MoneyInput';
import { AnimatePresence, motion } from 'framer-motion';
import {
  MODAL_BACKDROP_TRANSITION,
  MODAL_DRAWER_ANIMATE,
  MODAL_DRAWER_LEFT_EXIT,
  MODAL_DRAWER_LEFT_INITIAL,
  MODAL_SHEET_SPRING_TRANSITION,
} from '../lib/modalMotion';
import { shouldDismissOnFling } from '../lib/uxMotionPrinciples';

export type FollowupStatus = 'pending' | 'promised' | 'retry' | 'collected';

export interface CollectionFollowupItem {
  id: string;
  partyId: string;
  partyName: string;
  phone?: string;
  promiseDate: string; // Shamsi YYYY/MM/DD
  promisedAmountIrr: number;
  note: string;
  status: FollowupStatus;
  createdAt: string;
}

const FOLLOWUPS_STORAGE_KEY = 'apex_collection_followups_v1';

const STATUS_LABELS: Record<FollowupStatus, string> = {
  pending: 'در انتظار تماس',
  promised: 'وعده پرداخت ثبت شد',
  retry: 'نیاز به پیگیری مجدد',
  collected: 'وصول شده',
};

export function loadCollectionFollowups(): CollectionFollowupItem[] {
  try {
    const raw = window.localStorage.getItem(FOLLOWUPS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function getDueFollowupsCount(todayShamsi: string): number {
  const list = loadCollectionFollowups();
  return list.filter(
    (item) => item.status !== 'collected' && (!item.promiseDate || item.promiseDate <= todayShamsi)
  ).length;
}

interface ReceivablesFollowupDrawerProps {
  open: boolean;
  initialPartyId?: string | null;
  onClose: () => void;
  onCountChange?: (dueCount: number) => void;
}

export const ReceivablesFollowupDrawer: React.FC<ReceivablesFollowupDrawerProps> = ({
  open,
  initialPartyId,
  onClose,
  onCountChange,
}) => {
  const { parties, partyBalances, profile, showToast } = useAccounting();
  const unit = profile.currencyUnit;
  const today = getTodayShamsi();

  const debtorParties = useMemo(
    () =>
      parties
        .filter((p) => (partyBalances.get(p.id) ?? 0) > 0)
        .sort((a, b) => (partyBalances.get(b.id) ?? 0) - (partyBalances.get(a.id) ?? 0)),
    [parties, partyBalances]
  );

  const [items, setItems] = useState<CollectionFollowupItem[]>(loadCollectionFollowups);
  const [filterMode, setFilterMode] = useState<'due' | 'all'>('due');
  const [partyId, setPartyId] = useState<string>(initialPartyId || debtorParties[0]?.id || parties[0]?.id || '');
  const [promiseDate, setPromiseDate] = useState<string>(today);
  const [promisedAmountIrr, setPromisedAmountIrr] = useState<number>(0);
  const [note, setNote] = useState('');
  const [status, setStatus] = useState<FollowupStatus>('promised');

  useEffect(() => {
    if (initialPartyId) {
      setPartyId(initialPartyId);
      const bal = partyBalances.get(initialPartyId) ?? 0;
      if (bal > 0) setPromisedAmountIrr(bal);
    }
  }, [initialPartyId, partyBalances]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const persist = (next: CollectionFollowupItem[]) => {
    setItems(next);
    try {
      window.localStorage.setItem(FOLLOWUPS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    const due = next.filter(
      (i) => i.status !== 'collected' && (!i.promiseDate || i.promiseDate <= today)
    ).length;
    onCountChange?.(due);
  };

  const filteredItems = useMemo(() => {
    return items
      .filter((item) => {
        if (filterMode === 'due') {
          return item.status !== 'collected' && (!item.promiseDate || item.promiseDate <= today);
        }
        return true;
      })
      .sort((a, b) => a.promiseDate.localeCompare(b.promiseDate));
  }, [items, filterMode, today]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const selected = parties.find((p) => p.id === partyId);
    if (!selected) {
      showToast('طرف‌حساب را انتخاب کنید.');
      return;
    }
    if (!note.trim()) {
      showToast('یادداشت تماس یا نتیجه پیگیری را وارد کنید.');
      return;
    }
    const nextItem: CollectionFollowupItem = {
      id: `col_${Date.now()}`,
      partyId: selected.id,
      partyName: selected.name,
      phone: selected.phone,
      promiseDate: promiseDate.trim() || today,
      promisedAmountIrr: promisedAmountIrr || Math.max(0, partyBalances.get(selected.id) ?? 0),
      note: note.trim(),
      status,
      createdAt: today,
    };
    persist([nextItem, ...items]);
    setNote('');
    showToast(`پیگیری وصول مطالبات «${selected.name}» ثبت شد.`);
  };

  const handleUpdateStatus = (id: string, nextStatus: FollowupStatus) => {
    persist(items.map((it) => (it.id === id ? { ...it, status: nextStatus } : it)));
  };

  const handleDelete = (id: string) => {
    persist(items.filter((it) => it.id !== id));
  };

  const handleCopyReminder = async (item: CollectionFollowupItem) => {
    const curBal = partyBalances.get(item.partyId) ?? item.promisedAmountIrr;
    const msg = `با سلام و احترام، جناب/شرکت ${item.partyName}\nیادآوری تسویه مانده حساب به مبلغ ${formatMoney(
      Math.max(0, curBal),
      unit
    )} مطابق وعده پرداخت مورخ ${toPersianDigits(item.promiseDate)}.\nبا تشکر — واحد مالی ${
      profile.companyName || ''
    }`;
    try {
      await navigator.clipboard.writeText(msg);
      showToast('متن یادآوری تسویه کپی شد؛ آماده ارسال در پیامک یا واتساپ است.');
    } catch {
      showToast('مرورگر اجازه کپی خودکار نداد.');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={MODAL_BACKDROP_TRANSITION}
          className="fixed inset-0 z-[80] bg-[#04070E]/75 backdrop-blur-md flex justify-end no-print"
          onClick={onClose}
        >
          <motion.div
            initial={MODAL_DRAWER_LEFT_INITIAL}
            animate={MODAL_DRAWER_ANIMATE}
            exit={MODAL_DRAWER_LEFT_EXIT}
            transition={MODAL_SHEET_SPRING_TRANSITION}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={{ left: 0.5, right: 0.14 }}
            onDragEnd={(_, info) => {
              if (shouldDismissOnFling(info, 'x', -1)) {
                onClose();
              }
            }}
            role="dialog"
            aria-modal="true"
            aria-label="پیگیری هوشمند وصول مطالبات"
            onClick={(e) => e.stopPropagation()}
            className="apex-glass-popover w-full max-w-xl h-full border-r border-slate-200/80 dark:border-white/[0.1] shadow-2xl flex flex-col"
          >
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-white/[0.08] bg-slate-50/75 dark:bg-white/[0.025] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-cyan-500/12 dark:bg-cyan-400/12 border border-cyan-500/25 dark:border-cyan-400/25 inline-flex items-center justify-center shrink-0">
              <CalendarClock className="w-4.5 h-4.5 text-cyan-600 dark:text-cyan-400" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                پیگیری هوشمند وصول مطالبات و وعده‌های پرداخت
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                ثبت یادداشت تماس، تاریخ وعده تسویه و فهرست پیگیری‌های امروز
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          dir="rtl"
          className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain p-5 space-y-5 text-xs text-right"
        >
          {/* Quick Add Follow-up Form */}
          <form
            onSubmit={handleAdd}
            className="apex-bento-glass p-4 rounded-2xl space-y-3"
          >
            <div className="font-bold text-slate-900 dark:text-white">ثبت یادداشت تماس و وعده پرداخت</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">مشتری / بدهکار</label>
                <select
                  value={partyId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setPartyId(pid);
                    const bal = partyBalances.get(pid) ?? 0;
                    if (bal > 0) setPromisedAmountIrr(bal);
                  }}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/80 dark:bg-white/[0.03] text-slate-900 dark:text-white focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                >
                  {(debtorParties.length > 0 ? debtorParties : parties).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — مانده: {formatMoney(Math.max(0, partyBalances.get(p.id) ?? 0), unit, false)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">تاریخ وعده پرداخت / تماس بعدی</label>
                <Input
                  size="sm"
                  clearable
                  value={promiseDate}
                  onValueChange={setPromiseDate}
                  aria-label="تاریخ وعده پرداخت"
                  placeholder="1404/12/05"
                  className="w-full font-code"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">مبلغ وعده تسویه (ریال)</label>
                <MoneyInput
                  value={promisedAmountIrr}
                  onValueChange={(n) => setPromisedAmountIrr(Math.max(0, Math.round(n)))}
                  unitLabel="ریال"
                  placeholder="مبلغ مورد توافق"
                  className="py-1.5 rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/80 dark:bg-white/[0.03]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">وضعیت پیگیری</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as FollowupStatus)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/80 dark:bg-white/[0.03] text-slate-900 dark:text-white focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                >
                  {(Object.entries(STATUS_LABELS) as [FollowupStatus, string][]).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">شرح تماس و نتیجه مذاکره</label>
              <Input
                size="sm"
                clearable
                value={note}
                onValueChange={setNote}
                aria-label="شرح تماس و نتیجه مذاکره"
                placeholder="مثلاً: قول واریز قسط اول تا ساعت ۱۴ فردا توسط مدیر مالی..."
                className="w-full"
              />
            </div>
            <div className="flex justify-end">
              <GlisseButton
                type="submit"
                size="sm"
                variant="filled"
                tint="#0f766e"
                icon={<Plus />}
              >
                ثبت در لیست پیگیری
              </GlisseButton>
            </div>
          </form>

          {/* Filter Tabs */}
          <div className="flex items-center justify-between gap-2">
            <div role="tablist" aria-label="فیلتر پیگیری مطالبات" className="apex-seg-track flex items-center gap-1 p-1 rounded-xl">
              <button
                type="button"
                role="tab"
                aria-selected={filterMode === 'due'}
                onClick={() => setFilterMode('due')}
                className={`apex-seg-btn px-3 py-1.5 rounded-lg cursor-pointer ${
                  filterMode === 'due' ? 'apex-seg-btn--active' : ''
                }`}
              >
                <span className="apex-seg-label">پیگیری‌های امروز و معوق</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filterMode === 'all'}
                onClick={() => setFilterMode('all')}
                className={`apex-seg-btn px-3 py-1.5 rounded-lg cursor-pointer ${
                  filterMode === 'all' ? 'apex-seg-btn--active' : ''
                }`}
              >
                <span className="apex-seg-label">همه پیگیری‌ها ({toPersianDigits(items.length)})</span>
              </button>
            </div>
          </div>

          {/* Follow-up List */}
          <div className="space-y-2.5">
            {filteredItems.map((it) => {
              const isOverdue = it.status !== 'collected' && it.promiseDate < today;
              const isToday = it.status !== 'collected' && it.promiseDate === today;
              return (
                <div
                  key={it.id}
                  className={`p-3.5 rounded-2xl border space-y-2 backdrop-blur-md transition-colors ${
                    it.status === 'collected'
                      ? 'border-emerald-300/60 dark:border-emerald-400/25 bg-emerald-50/50 dark:bg-emerald-500/[0.07]'
                      : isOverdue
                        ? 'border-rose-300/60 dark:border-rose-400/25 bg-rose-50/50 dark:bg-rose-500/[0.07]'
                        : 'border-slate-200/80 dark:border-white/[0.08] bg-white/80 dark:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{it.partyName}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="font-code tabular-nums">وعده: {toPersianDigits(it.promiseDate)}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                            it.status === 'collected'
                              ? 'apex-obsidian-badge-emerald'
                              : isOverdue
                                ? 'apex-obsidian-badge-rose'
                                : isToday
                                  ? 'apex-obsidian-badge-amber'
                                  : 'apex-obsidian-badge-cyan'
                          }`}
                        >
                          {isOverdue ? 'گذشته از موعد' : isToday ? 'موعد امروز' : STATUS_LABELS[it.status]}
                        </span>
                        {it.phone && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-code tabular-nums">{toPersianDigits(it.phone)}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div
                      data-sensitive-money="true"
                      className="text-left font-code tabular-nums font-bold text-slate-900 dark:text-white"
                    >
                      {formatMoney(it.promisedAmountIrr, unit)}
                    </div>
                  </div>

                  <p className="text-slate-700 dark:text-slate-300 leading-5">{it.note}</p>

                  <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      {it.status !== 'collected' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(it.id, 'collected')}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>ثبت وصول</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopyReminder(it)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-700 dark:text-cyan-400 hover:underline cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>کپی پیامک یادآور</span>
                      </button>
                      {it.phone && (
                        <a
                          href={`tel:${it.phone}`}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:underline"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          <span>تماس</span>
                        </a>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(it.id)}
                      title="حذف یادداشت"
                      className="p-1 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}

            {filteredItems.length === 0 && (
              <div className="py-10 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-white/[0.12] rounded-2xl">
                {filterMode === 'due'
                  ? 'پیگیری معوق یا وعده پرداختی برای امروز ثبت نشده است.'
                  : 'هنوز هیچ پیگیری وصول مطالباتی ثبت نشده است.'}
              </div>
            )}
          </div>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
