import React, { useMemo, useState } from 'react';
import { Button as GlisseButton } from 'glisse';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  FileText,
  Plus,
} from 'lucide-react';
import type { ActiveModule, CurrencyUnit, Invoice } from '../../types/accounting';
import { formatMoney, toPersianDigits } from '../../shared/format';
import { HighlightedText } from '../FuzzyTableSearch';

type SortColumn = 'invoiceNumber' | 'partyName' | 'date' | 'grandTotal' | 'status';
type SortDirection = 'asc' | 'desc';

interface RecentInvoicesBentoCardProps {
  invoices: Invoice[];
  totalInvoicesCount: number;
  quickSearch?: string;
  onClearSearch?: () => void;
  unit: CurrencyUnit;
  currencyWord: string;
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
  dragControls?: React.ReactNode;
  balanceGlowClass?: string;
  customTitle?: string;
}

export const RecentInvoicesBentoCard: React.FC<RecentInvoicesBentoCardProps> = ({
  invoices,
  totalInvoicesCount,
  quickSearch = '',
  onClearSearch,
  unit,
  currencyWord,
  onNavigate,
  dragControls,
  balanceGlowClass: _balanceGlowClass = 'apex-bento-glow-neutral',
  customTitle,
}) => {
  const [sortColumn, setSortColumn] = useState<SortColumn | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  const handleSort = (col: SortColumn) => {
    if (sortColumn === col) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(col);
      setSortDirection(col === 'grandTotal' || col === 'date' ? 'desc' : 'asc');
    }
  };

  const sortedInvoices = useMemo(() => {
    if (!sortColumn) return invoices;
    const copy = [...invoices];
    const dir = sortDirection === 'asc' ? 1 : -1;
    copy.sort((a, b) => {
      switch (sortColumn) {
        case 'invoiceNumber':
          return a.invoiceNumber.localeCompare(b.invoiceNumber, 'fa', { numeric: true }) * dir;
        case 'partyName':
          return a.partyName.localeCompare(b.partyName, 'fa') * dir;
        case 'date':
          return a.date.localeCompare(b.date, 'en') * dir;
        case 'grandTotal':
          return (a.grandTotal - b.grandTotal) * dir;
        case 'status': {
          const rank = (inv: Invoice) =>
            inv.status === 'settled' ? 2 : inv.status === 'cancelled' ? 0 : 1;
          return (rank(a) - rank(b)) * dir;
        }
        default:
          return 0;
      }
    });
    return copy;
  }, [invoices, sortColumn, sortDirection]);

  const renderSortIcon = (col: SortColumn) => {
    if (sortColumn !== col) {
      return <ArrowUpDown className="w-3 h-3 opacity-0 group-hover/th:opacity-70 transition-opacity shrink-0" />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-cyan-600 dark:text-[#38BDF8] shrink-0" />
    ) : (
      <ArrowDown className="w-3 h-3 text-cyan-600 dark:text-[#38BDF8] shrink-0" />
    );
  };

  return (
    <div className="spatial-card apex-bento-glass relative h-full rounded-2xl overflow-hidden flex flex-col">
      <div
        aria-hidden="true"
        className="apex-card-specular-beam pointer-events-none absolute inset-x-8 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-violet-400/70 to-transparent"
      />
      <div
        aria-hidden="true"
        className="apex-card-specular-beam pointer-events-none absolute inset-x-16 -top-2 h-4 bg-gradient-to-r from-transparent via-violet-400/45 to-transparent blur-md opacity-40 dark:opacity-55"
      />

      {/* Sleek Reference Header: Title + Single Frosted "آخرین فاکتورها ⌵" Filter Pill */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {dragControls}
          <h2 className="font-extrabold text-sm text-slate-900 dark:text-white leading-snug truncate">
            {customTitle || 'آخرین فاکتورهای صادر شده'}
          </h2>
          {quickSearch.trim() && (
            <span className="text-[11px] text-cyan-700 dark:text-cyan-300 font-medium tabular-nums truncate">
              ({toPersianDigits(invoices.length)} نتیجه)
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => onNavigate('invoices')}
          title={`مشاهده همه فاکتورها (${toPersianDigits(totalInvoicesCount)} فقره)`}
          className="apex-filter-pill h-7 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>آخرین فاکتورها</span>
          <ChevronDown className="w-3 h-3 opacity-75 shrink-0" />
        </button>
      </div>

      {sortedInvoices.length === 0 ? (
        <div className="p-8 text-center flex-1 flex flex-col items-center justify-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-slate-100/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/[0.09] text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {quickSearch.trim() ? 'فاکتوری مطابق با جستجو یافت نشد' : 'هنوز فاکتوری ثبت نشده است'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {quickSearch.trim()
                ? 'عبارت جستجو را تغییر دهید یا پاک کنید تا لیست کامل فاکتورها نمایش داده شود.'
                : 'اولین فاکتور فروش یا پیش‌فاکتور را صادر کنید تا در این بخش نمایش داده شود.'}
            </p>
          </div>
          {quickSearch.trim() && onClearSearch ? (
            <GlisseButton size="md" variant="glass" onClick={onClearSearch}>
              پاک کردن جستجو
            </GlisseButton>
          ) : (
            <GlisseButton
              size="md"
              variant="filled"
              onClick={() => onNavigate('invoices', 'new-sale', 'inv-sale')}
              icon={<Plus />}
            >
              صدور اولین فاکتور
            </GlisseButton>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Spatial Obsidian Borderless Translucent Table with Clickable Column Sorting */}
          <div className="hidden sm:block overflow-x-auto flex-1 px-3 pb-3 pt-2">
            <table className="apex-invoices-table w-full text-right border-collapse bg-transparent">
              <thead>
                <tr className="bg-slate-100/60 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300/90 text-[11px]">
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap rounded-s-xl">
                    <button
                      type="button"
                      onClick={() => handleSort('invoiceNumber')}
                      className="group/th inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <span>شماره فاکتور</span>
                      {renderSortIcon('invoiceNumber')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 font-semibold">
                    <button
                      type="button"
                      onClick={() => handleSort('partyName')}
                      className="group/th inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <span>طرف حساب</span>
                      {renderSortIcon('partyName')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('date')}
                      className="group/th inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <span>تاریخ شمسی</span>
                      {renderSortIcon('date')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('grandTotal')}
                      className="group/th inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <span>مبلغ کل</span>
                      {renderSortIcon('grandTotal')}
                    </button>
                  </th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap rounded-e-xl">
                    <button
                      type="button"
                      onClick={() => handleSort('status')}
                      className="group/th inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <span>وضعیت</span>
                      {renderSortIcon('status')}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/45 dark:divide-white/[0.055] text-xs sm:text-[12.5px]">
                {(quickSearch.trim() ? sortedInvoices : sortedInvoices.slice(0, 3)).map((inv) => {
                  const isProforma = inv.invoiceType === 'proforma';
                  const isSettled = inv.status === 'settled';
                  const isCancelled = inv.status === 'cancelled';
                  const typeLabel = isProforma
                    ? 'پیش‌فاکتور'
                    : inv.invoiceType === 'purchase'
                      ? 'فاکتور خرید'
                      : inv.invoiceType === 'sale_return'
                        ? 'برگشت از فروش'
                        : inv.invoiceType === 'purchase_return'
                          ? 'برگشت از خرید'
                          : 'رسمی / مودیان';
                  return (
                    <tr
                      key={inv.id}
                      title={`${typeLabel} · ${inv.partyName}`}
                      onClick={() => onNavigate('invoices')}
                      className="group/row cursor-pointer transition-all duration-150 hover:bg-cyan-500/[0.05] dark:hover:bg-cyan-400/[0.065]"
                    >
                      <td className="py-3 px-3 font-code font-semibold text-slate-800 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        <HighlightedText text={toPersianDigits(inv.invoiceNumber)} query={quickSearch} />
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900 dark:text-slate-100 max-w-[220px] truncate leading-snug">
                        <HighlightedText text={inv.partyName} query={quickSearch} />
                      </td>
                      <td className="py-3 px-3 text-slate-500 dark:text-slate-400 text-[11.5px] font-code tabular-nums whitespace-nowrap">
                        <HighlightedText text={toPersianDigits(inv.date)} query={quickSearch} />
                      </td>
                      <td
                        data-sensitive-money="true"
                        className="py-3 px-3 font-bold font-code text-slate-900 dark:text-white tabular-nums whitespace-nowrap"
                      >
                        {formatMoney(inv.grandTotal, unit, false)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                            isSettled
                              ? 'apex-obsidian-badge-emerald bg-emerald-500/14 text-emerald-700 dark:text-emerald-300 border-emerald-400/35 shadow-[0_0_14px_rgba(16,185,129,0.18)]'
                              : isCancelled
                                ? 'apex-obsidian-badge-rose bg-rose-500/14 text-rose-700 dark:text-rose-300 border-rose-400/35'
                                : 'apex-obsidian-badge-amber bg-amber-500/14 text-amber-800 dark:text-amber-300 border-amber-400/35 shadow-[0_0_14px_rgba(245,158,11,0.18)]'
                          }`}
                        >
                          {isSettled
                            ? 'تسویه شده'
                            : isCancelled
                              ? 'ابطال‌شده'
                              : isProforma
                                ? 'در انتظار تبدیل'
                                : 'در انتظار سررسید'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Structured Cards */}
          <div className="sm:hidden divide-y divide-slate-200/60 dark:divide-white/[0.06]">
            {sortedInvoices.map((inv) => {
              const isProforma = inv.invoiceType === 'proforma';
              const isSettled = inv.status === 'settled';
              const isCancelled = inv.status === 'cancelled';
              return (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => onNavigate('invoices')}
                  className="w-full p-4 text-right space-y-2 hover:bg-slate-100/60 dark:hover:bg-white/[0.045] transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-white leading-snug">
                        <HighlightedText text={inv.partyName} query={quickSearch} />
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5 font-code tabular-nums">
                        <span>
                          <HighlightedText text={toPersianDigits(inv.invoiceNumber)} query={quickSearch} />
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          <HighlightedText text={toPersianDigits(inv.date)} query={quickSearch} />
                        </span>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${
                        isSettled
                          ? 'apex-obsidian-badge-emerald bg-emerald-500/14 text-emerald-700 dark:text-emerald-300 border-emerald-400/35'
                          : isCancelled
                            ? 'apex-obsidian-badge-rose bg-rose-500/14 text-rose-700 dark:text-rose-300 border-rose-400/35'
                            : 'apex-obsidian-badge-amber bg-amber-500/14 text-amber-800 dark:text-amber-300 border-amber-400/35'
                      }`}
                    >
                      {isSettled ? 'تسویه شده' : isCancelled ? 'ابطال‌شده' : 'در انتظار سررسید'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span
                      className={`text-xs font-medium ${
                        isProforma
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-cyan-700 dark:text-cyan-300'
                      }`}
                    >
                      {isProforma ? 'پیش‌فاکتور' : 'فاکتور رسمی / مودیان'}
                    </span>
                    <span
                      data-sensitive-money="true"
                      className="font-bold font-code text-sm text-slate-900 dark:text-white tabular-nums whitespace-nowrap"
                    >
                      {formatMoney(inv.grandTotal, unit, false)}{' '}
                      <span className="text-[11px] font-sans font-normal text-slate-500 dark:text-slate-400">
                        {currencyWord}
                      </span>
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
