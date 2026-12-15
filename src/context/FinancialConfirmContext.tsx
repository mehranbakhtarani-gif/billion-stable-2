import React, { createContext, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ShieldAlert, X } from 'lucide-react';
import {
  MODAL_BACKDROP_TRANSITION,
  MODAL_DIALOG_ANIMATE,
  MODAL_DIALOG_EXIT,
  MODAL_DIALOG_INITIAL,
  MODAL_SPRING_TRANSITION,
} from '../lib/modalMotion';

export type FinancialConfirmTone = 'warning' | 'danger' | 'info';

export interface FinancialConfirmDetailItem {
  label: string;
  value: string;
}

export interface FinancialConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: FinancialConfirmTone;
  irreversible?: boolean;
  details?: FinancialConfirmDetailItem[];
}

type ConfirmFn = (options: FinancialConfirmOptions) => Promise<boolean>;

interface PendingConfirmState {
  options: FinancialConfirmOptions;
  resolve: (accepted: boolean) => void;
}

// Fallback promise dispatcher when used outside React tree (e.g. non-component helper calls)
let globalConfirmHandler: ConfirmFn | null = null;

export function requestFinancialConfirm(options: FinancialConfirmOptions): Promise<boolean> {
  if (globalConfirmHandler) {
    return globalConfirmHandler(options);
  }
  return Promise.resolve(false);
}

const FinancialConfirmContext = createContext<ConfirmFn>(requestFinancialConfirm);

export const FinancialConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pending, setPending] = useState<PendingConfirmState | null>(null);
  const queueRef = useRef<PendingConfirmState[]>([]);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  const confirm = useCallback<ConfirmFn>((options) => {
    return new Promise<boolean>((resolve) => {
      const entry: PendingConfirmState = { options, resolve };
      setPending((current) => {
        if (!current) return entry;
        queueRef.current.push(entry);
        return current;
      });
    });
  }, []);

  useEffect(() => {
    globalConfirmHandler = confirm;
    return () => {
      if (globalConfirmHandler === confirm) globalConfirmHandler = null;
    };
  }, [confirm]);

  const settle = useCallback(
    (accepted: boolean) => {
      setPending((current) => {
        if (!current) return null;
        current.resolve(accepted);
        const next = queueRef.current.shift() || null;
        return next;
      });
    },
    []
  );

  // Focus management: focus Cancel on destructive/irreversible actions to prevent accidental Enter confirmation
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => {
      if (pending.options.tone === 'danger' || pending.options.irreversible) {
        cancelBtnRef.current?.focus();
      } else {
        confirmBtnRef.current?.focus();
      }
    }, 20);
    return () => window.clearTimeout(timer);
  }, [pending]);

  useEffect(() => {
    if (!pending) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        settle(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [pending, settle]);

  useEffect(() => {
    return () => {
      for (const item of queueRef.current) {
        item.resolve(false);
      }
      queueRef.current = [];
    };
  }, []);

  const tone = pending?.options.tone ?? (pending?.options.irreversible ? 'danger' : 'warning');

  return (
    <FinancialConfirmContext.Provider value={confirm}>
      {children}
      <AnimatePresence>
        {pending && (
          <motion.div
            key="financial-confirm-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={MODAL_BACKDROP_TRANSITION}
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-[#060911]/75 backdrop-blur-md no-print"
            role="dialog"
            aria-modal="true"
            aria-labelledby="financial-confirm-title"
            dir="rtl"
            onClick={(e) => {
              if (e.target === e.currentTarget) settle(false);
            }}
          >
            <motion.div
              key="financial-confirm-dialog"
              initial={MODAL_DIALOG_INITIAL}
              animate={MODAL_DIALOG_ANIMATE}
              exit={MODAL_DIALOG_EXIT}
              transition={MODAL_SPRING_TRANSITION}
              className="apex-glass-popover w-full max-w-md rounded-2xl shadow-2xl overflow-hidden"
            >
            <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-slate-200/75 dark:border-white/[0.08]">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                    tone === 'danger'
                      ? 'bg-rose-500/15 border-rose-500/30 text-rose-600 dark:text-rose-300'
                      : tone === 'warning'
                        ? 'bg-amber-500/15 border-amber-500/30 text-amber-600 dark:text-amber-300'
                        : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-600 dark:text-cyan-300'
                  }`}
                >
                  {tone === 'danger' ? (
                    <ShieldAlert className="w-5 h-5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3
                    id="financial-confirm-title"
                    className="text-sm font-bold text-slate-900 dark:text-white leading-snug"
                  >
                    {pending.options.title}
                  </h3>
                  {pending.options.irreversible && (
                    <span className="apex-obsidian-badge-rose inline-block mt-1 px-2 py-0.5 text-[10px] font-bold rounded-full">
                      عملیات حسابداری برگشت‌ناپذیر
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => settle(false)}
                className="p-1.5 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors"
                aria-label="بستن"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-4 space-y-3">
              <p className="text-xs leading-6 text-slate-700 dark:text-slate-300 whitespace-pre-line">
                {pending.options.message}
              </p>

              {pending.options.details && pending.options.details.length > 0 && (
                <div className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/75 dark:bg-white/[0.03] divide-y divide-slate-200/70 dark:divide-white/[0.06] text-xs">
                  {pending.options.details.map((item, idx) => (
                    <div key={idx} className="px-3.5 py-2 flex items-center justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400">{item.label}</span>
                      <span className="font-code tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50/70 dark:bg-white/[0.02] border-t border-slate-200/75 dark:border-white/[0.08] flex items-center justify-end gap-2.5">
              <button
                ref={cancelBtnRef}
                type="button"
                onClick={() => settle(false)}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200/90 dark:border-white/[0.1] text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.08] focus:outline-none focus:ring-2 focus:ring-cyan-400/30 transition-colors"
              >
                {pending.options.cancelLabel || 'انصراف (Esc)'}
              </button>
              <button
                ref={confirmBtnRef}
                type="button"
                onClick={() => settle(true)}
                className={`px-4 py-2 text-xs font-bold rounded-xl text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-1 transition-all ${
                  tone === 'danger'
                    ? 'bg-gradient-to-l from-rose-600 to-rose-700 hover:from-rose-500 hover:to-rose-600 focus:ring-rose-500'
                    : tone === 'warning'
                      ? 'bg-gradient-to-l from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 focus:ring-amber-500'
                      : 'apex-obsidian-cta focus:ring-cyan-400'
                }`}
              >
                {pending.options.confirmLabel || 'تأیید و اجرا'}
              </button>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </FinancialConfirmContext.Provider>
  );
};
