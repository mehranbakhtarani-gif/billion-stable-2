import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  PackageCheck,
  Printer,
  RotateCcw,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import { Product } from '../types/accounting';
import {
  exportToCsv,
  formatMoney,
  formatWeight,
  getTodayShamsi,
  normalizeDigitsToAscii,
  toPersianDigits,
} from '../shared/format';
import { mulQtyByIrr } from '../shared/moneyMath';
import { computeInventoryIntelligence, ProductSmartForecast } from '../lib/smartIntelligence';
import { AnimatePresence, motion } from 'framer-motion';
import {
  MODAL_BACKDROP_TRANSITION,
  MODAL_DIALOG_ANIMATE,
  MODAL_DIALOG_EXIT,
  MODAL_DIALOG_INITIAL,
  MODAL_SPRING_TRANSITION,
} from '../lib/modalMotion';

type UrgencyFilter = 'actionable' | 'critical' | 'watchlist' | 'all';
type CoveragePolicy = '1.5x' | '2x' | '3x' | 'days45';

interface ReorderRow {
  product: Product;
  forecast: ProductSmartForecast | undefined;
  urgency: 'out_of_stock' | 'critical' | 'reorder' | 'watchlist' | 'healthy';
  deficitFromReorder: number;
  coveragePct: number;
  recommendedQty: number;
  effectiveOrderQty: number;
  estimatedCostIrr: number;
  cartonsEquivalent: number;
}

interface SmartReorderDashboardProps {
  onOpenProductKardex: (product: Product) => void;
}

const URGENCY_ORDER: Record<ReorderRow['urgency'], number> = {
  out_of_stock: 0,
  critical: 1,
  reorder: 2,
  watchlist: 3,
  healthy: 4,
};

const URGENCY_LABELS: Record<ReorderRow['urgency'], { label: string; textClass: string; barClass: string }> = {
  out_of_stock: {
    label: 'اتمام موجودی',
    textClass: 'text-rose-700 dark:text-rose-400',
    barClass: 'bg-rose-600',
  },
  critical: {
    label: 'بحرانی (کمبود فوری)',
    textClass: 'text-rose-700 dark:text-rose-400',
    barClass: 'bg-rose-500',
  },
  reorder: {
    label: 'نیاز به خرید مجدد',
    textClass: 'text-amber-700 dark:text-amber-400',
    barClass: 'bg-amber-500',
  },
  watchlist: {
    label: 'نزدیک نقطه سفارش',
    textClass: 'text-sky-700 dark:text-sky-400',
    barClass: 'bg-sky-500',
  },
  healthy: {
    label: 'موجودی ایمن',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    barClass: 'bg-emerald-600',
  },
};

export const SmartReorderDashboard: React.FC<SmartReorderDashboardProps> = ({
  onOpenProductKardex,
}) => {
  const { products, invoices, profile, activeOperator, updateProduct, showToast } = useAccounting();
  const unit = profile.currencyUnit;
  const today = getTodayShamsi();

  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>('actionable');
  const [warehouseFilter, setWarehouseFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [coveragePolicy, setCoveragePolicy] = useState<CoveragePolicy>('2x');
  const [qtyOverrides, setQtyOverrides] = useState<Record<string, number>>({});
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [editingRpId, setEditingRpId] = useState<string | null>(null);
  const [editingRpValue, setEditingRpValue] = useState<string>('');
  const [savingRp, setSavingRp] = useState(false);
  const [showRequisitionPrint, setShowRequisitionPrint] = useState(false);
  const [requisitionNote, setRequisitionNote] = useState('');

  useEffect(() => {
    if (!showRequisitionPrint) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowRequisitionPrint(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showRequisitionPrint]);

  const intelMap = useMemo(
    () => computeInventoryIntelligence(products, invoices),
    [products, invoices]
  );

  const warehouses = useMemo(
    () => Array.from(new Set(products.map((p) => p.warehouse).filter(Boolean))),
    [products]
  );

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category).filter(Boolean))),
    [products]
  );

  const allRows = useMemo<ReorderRow[]>(() => {
    return products
      .map((p) => {
        const forecast = intelMap.get(p.id);
        const rp = Math.max(0, Number(p.reorderPoint) || 0);
        const stock = Number(p.stock) || 0;
        const daysLeft = forecast?.daysUntilStockout ?? null;
        const avgDaily = forecast?.avgDailyVelocityKg ?? 0;

        let urgency: ReorderRow['urgency'] = 'healthy';
        if (stock <= 0) {
          urgency = 'out_of_stock';
        } else if (
          (rp > 0 && stock <= rp * 0.5) ||
          (daysLeft !== null && daysLeft <= 7)
        ) {
          urgency = 'critical';
        } else if (
          (rp > 0 && stock <= rp) ||
          (daysLeft !== null && daysLeft <= 18)
        ) {
          urgency = 'reorder';
        } else if (
          (rp > 0 && stock <= rp * 1.25) ||
          (daysLeft !== null && daysLeft <= 30)
        ) {
          urgency = 'watchlist';
        }

        const deficitFromReorder = Math.max(0, Math.round((rp - stock) * 100) / 100);
        const coveragePct =
          rp > 0 ? Math.min(100, Math.max(0, Math.round((stock / rp) * 100))) : stock > 0 ? 100 : 0;

        let targetStock = rp * 2;
        if (coveragePolicy === '1.5x') targetStock = rp * 1.5;
        else if (coveragePolicy === '3x') targetStock = rp * 3;
        else if (coveragePolicy === 'days45') {
          targetStock = Math.max(rp * 2, Math.round(avgDaily * 45));
        }
        if (targetStock <= 0 && stock <= 0) {
          targetStock = Math.max(100, Math.round(avgDaily * 30) || 100);
        }

        const rawRecommended =
          urgency === 'healthy' ? 0 : Math.max(0, Math.ceil(targetStock - stock));
        const effectiveOrderQty =
          qtyOverrides[p.id] !== undefined ? Math.max(0, qtyOverrides[p.id]) : rawRecommended;
        const estimatedCostIrr = mulQtyByIrr(effectiveOrderQty, p.buyPrice);
        const cartonsEquivalent =
          p.kgPerCarton && p.kgPerCarton > 0
            ? Math.round((effectiveOrderQty / p.kgPerCarton) * 10) / 10
            : 0;

        return {
          product: p,
          forecast,
          urgency,
          deficitFromReorder,
          coveragePct,
          recommendedQty: rawRecommended,
          effectiveOrderQty,
          estimatedCostIrr,
          cartonsEquivalent,
        };
      })
      .sort((a, b) => {
        const orderDiff = URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency];
        if (orderDiff !== 0) return orderDiff;
        return b.estimatedCostIrr - a.estimatedCostIrr;
      });
  }, [products, intelMap, coveragePolicy, qtyOverrides]);

  const kpis = useMemo(() => {
    let criticalCount = 0;
    let reorderCount = 0;
    let watchlistCount = 0;
    let totalSuggestedQty = 0;
    let totalEstimatedBudgetIrr = 0;

    for (const r of allRows) {
      if (r.urgency === 'out_of_stock' || r.urgency === 'critical') {
        criticalCount += 1;
        reorderCount += 1;
        totalSuggestedQty += r.effectiveOrderQty;
        totalEstimatedBudgetIrr += r.estimatedCostIrr;
      } else if (r.urgency === 'reorder') {
        reorderCount += 1;
        totalSuggestedQty += r.effectiveOrderQty;
        totalEstimatedBudgetIrr += r.estimatedCostIrr;
      } else if (r.urgency === 'watchlist') {
        watchlistCount += 1;
      }
    }

    return {
      criticalCount,
      reorderCount,
      watchlistCount,
      totalSuggestedQty,
      totalEstimatedBudgetIrr,
    };
  }, [allRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRows.filter((r) => {
      if (urgencyFilter === 'actionable') {
        if (
          r.urgency !== 'out_of_stock' &&
          r.urgency !== 'critical' &&
          r.urgency !== 'reorder'
        ) {
          return false;
        }
      } else if (urgencyFilter === 'critical') {
        if (r.urgency !== 'out_of_stock' && r.urgency !== 'critical') return false;
      } else if (urgencyFilter === 'watchlist') {
        if (r.urgency !== 'watchlist') return false;
      }

      if (warehouseFilter !== 'all' && r.product.warehouse !== warehouseFilter) return false;
      if (categoryFilter !== 'all' && r.product.category !== categoryFilter) return false;
      if (q) {
        const hay = `${r.product.sku} ${r.product.name} ${r.product.warehouse} ${r.product.category} ${r.product.lotNumber || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allRows, urgencyFilter, warehouseFilter, categoryFilter, searchQuery]);

  // Default selection: if user hasn't manually toggled anything yet, use actionable items on demand
  const isRowSelected = useCallback(
    (row: ReorderRow): boolean => {
      if (selectedIds[row.product.id] !== undefined) return selectedIds[row.product.id];
      return (
        row.urgency === 'out_of_stock' ||
        row.urgency === 'critical' ||
        row.urgency === 'reorder'
      );
    },
    [selectedIds]
  );

  const selectedRows = useMemo(
    () => filteredRows.filter((r) => isRowSelected(r) && r.effectiveOrderQty > 0),
    [filteredRows, isRowSelected]
  );

  const selectedTotals = useMemo(
    () =>
      selectedRows.reduce(
        (acc, r) => ({
          count: acc.count + 1,
          qty: acc.qty + r.effectiveOrderQty,
          costIrr: acc.costIrr + r.estimatedCostIrr,
        }),
        { count: 0, qty: 0, costIrr: 0 }
      ),
    [selectedRows]
  );

  const allFilteredSelected =
    filteredRows.length > 0 && filteredRows.every((r) => isRowSelected(r));

  const toggleAllFiltered = () => {
    const next = { ...selectedIds };
    const targetState = !allFilteredSelected;
    for (const r of filteredRows) {
      next[r.product.id] = targetState;
    }
    setSelectedIds(next);
  };

  const toggleSingle = (id: string, currentVal: boolean) => {
    setSelectedIds((prev) => ({ ...prev, [id]: !currentVal }));
  };

  const startEditReorderPoint = (p: Product) => {
    setEditingRpId(p.id);
    setEditingRpValue(String(p.reorderPoint));
  };

  const saveEditReorderPoint = async (p: Product) => {
    const nextRp = Math.max(0, Number(editingRpValue) || 0);
    setSavingRp(true);
    try {
      await updateProduct(p.id, { reorderPoint: nextRp });
      setEditingRpId(null);
      showToast(`نقطه سفارش «${p.name}» به ${formatWeight(nextRp)} ${p.unit} به‌روزرسانی شد.`);
    } finally {
      setSavingRp(false);
    }
  };

  const handleCopyRequisitionText = async () => {
    if (selectedRows.length === 0) {
      showToast('هیچ کالایی با مقدار سفارش مثبت انتخاب نشده است.', 'warning');
      return;
    }
    const lines = [
      `درخواست خرید مجدد انبار — ${profile.companyName}`,
      `تاریخ: ${toPersianDigits(today)}`,
      requisitionNote.trim() ? `توضیحات: ${requisitionNote.trim()}` : null,
      '--------------------------------',
      ...selectedRows.map((r, idx) => {
        const cartonText =
          r.cartonsEquivalent > 0
            ? ` (معادل ${toPersianDigits(r.cartonsEquivalent)} ${r.product.secondaryUnit || 'کارتن'})`
            : '';
        return `${toPersianDigits(idx + 1)}. ${r.product.name} [${r.product.sku}] — مقدار: ${formatWeight(r.effectiveOrderQty)} ${r.product.unit}${cartonText} — انبار: ${r.product.warehouse}`;
      }),
      '--------------------------------',
      `جمع اقلام: ${toPersianDigits(selectedTotals.count)} کالا · جمع مقدار: ${formatWeight(selectedTotals.qty)}`,
      `برآورد بودجه خرید: ${formatMoney(selectedTotals.costIrr, unit)}`,
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('لیست سفارش خرید در حافظه کپی شد و آماده ارسال در واتساپ یا تلگرام است.');
    } catch {
      showToast('دسترسی به کلیپ‌بورد مرورگر ممکن نشد.', 'error');
    }
  };

  const handleExportRequisitionCsv = () => {
    if (selectedRows.length === 0) {
      showToast('هیچ کالایی برای خروجی اکسل انتخاب نشده است.', 'warning');
      return;
    }
    exportToCsv(
      `smart-reorder-plan-${today.replace(/\//g, '-')}`,
      [
        'کد کالا',
        'نام کالا',
        'انبار',
        'گروه',
        'موجودی فعلی',
        'نقطه سفارش',
        'وضعیت هشدار',
        'مقدار سفارش پیشنهادی',
        'واحد',
        'نرخ خرید واحد (ریال)',
        'برآورد مبلغ خرید (ریال)',
      ],
      selectedRows.map((r) => [
        r.product.sku,
        r.product.name,
        r.product.warehouse,
        r.product.category,
        r.product.stock,
        r.product.reorderPoint,
        URGENCY_LABELS[r.urgency].label,
        r.effectiveOrderQty,
        r.product.unit,
        r.product.buyPrice,
        r.estimatedCostIrr,
      ])
    );
    showToast('فایل اکسل برنامه خرید مجدد انبار دانلود شد.');
  };

  return (
    <div className="space-y-5">
      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="apex-bento-glass rounded-2xl p-4 relative overflow-hidden">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">اقلام بحرانی و اتمام موجودی</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-xl sm:text-2xl font-extrabold font-code tabular-nums text-rose-600 dark:text-rose-400">
              {toPersianDigits(kpis.criticalCount)}
            </span>
            <span className="apex-obsidian-badge-rose text-[10px]">اولویت فوری</span>
          </div>
        </div>

        <div className="apex-bento-glass rounded-2xl p-4 relative overflow-hidden">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">کل کالاهای زیر نقطه سفارش</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-xl sm:text-2xl font-extrabold font-code tabular-nums text-amber-600 dark:text-amber-300">
              {toPersianDigits(kpis.reorderCount)}
            </span>
            <span className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
              از {toPersianDigits(products.length)} · {toPersianDigits(kpis.watchlistCount)} نزدیک هشدار
            </span>
          </div>
        </div>

        <div className="apex-bento-glass rounded-2xl p-4 relative overflow-hidden">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">جمع مقدار پیشنهادی خرید</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-xl sm:text-2xl font-extrabold font-code tabular-nums text-slate-900 dark:text-white">
              {formatWeight(kpis.totalSuggestedQty)}
            </span>
            <span className="text-[10.5px] text-slate-500 dark:text-slate-400">کیلوگرم / واحد</span>
          </div>
        </div>

        <div className="apex-bento-glass rounded-2xl p-4 relative overflow-hidden">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">برآورد بودجه خرید مجدد</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span
              data-sensitive-money="true"
              className="text-lg font-extrabold font-code tabular-nums text-cyan-700 dark:text-cyan-300 truncate"
            >
              {formatMoney(kpis.totalEstimatedBudgetIrr, unit)}
            </span>
          </div>
        </div>
      </div>

      {/* Filters & Coverage Policy Controls */}
      <div className="apex-bento-glass rounded-2xl p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Segmented Urgency Filter */}
          <div role="tablist" aria-label="فیلتر فوریت سفارش" className="apex-seg-track flex items-center gap-1 p-1 rounded-xl overflow-x-auto">
            {(
              [
                { id: 'actionable', label: `نیازمند سفارش (${toPersianDigits(kpis.reorderCount)})` },
                { id: 'critical', label: `فقط بحرانی (${toPersianDigits(kpis.criticalCount)})` },
                { id: 'watchlist', label: `نزدیک نقطه سفارش (${toPersianDigits(kpis.watchlistCount)})` },
                { id: 'all', label: `همه کالاها (${toPersianDigits(products.length)})` },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                role="tab"
                aria-selected={urgencyFilter === btn.id}
                onClick={() => setUrgencyFilter(btn.id)}
                className={`apex-seg-btn px-3 py-1.5 text-xs rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                  urgencyFilter === btn.id ? 'apex-seg-btn--active' : ''
                }`}
              >
                <span className="apex-seg-label">{btn.label}</span>
              </button>
            ))}
          </div>

          {/* Safety Buffer Policy */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 whitespace-nowrap">
              <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>سیاست سقف سفارش:</span>
            </span>
            <select
              value={coveragePolicy}
              onChange={(e) => {
                setCoveragePolicy(e.target.value as CoveragePolicy);
                setQtyOverrides({});
              }}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/80 dark:bg-[#0D1526] text-slate-800 dark:text-slate-100 focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
            >
              <option value="1.5x">۱.۵ برابر نقطه سفارش</option>
              <option value="2x">۲ برابر نقطه سفارش (استاندارد)</option>
              <option value="3x">۳ برابر نقطه سفارش (ذخیره احتیاطی)</option>
              <option value="days45">پوشش ۴۵ روز مصرف بر اساس فروش</option>
            </select>
            {Object.keys(qtyOverrides).length > 0 && (
              <button
                type="button"
                onClick={() => setQtyOverrides({})}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/70 dark:bg-white/[0.04] text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] whitespace-nowrap cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>بازنشانی مقادیر</span>
              </button>
            )}
          </div>
        </div>

        {/* Search + Warehouse + Category */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 text-xs">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو بر اساس کد کالا، نام نخ، لات یا انبار..."
              className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/80 dark:bg-white/[0.03] text-slate-900 dark:text-white focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20 transition-all"
            />
          </div>
          <select
            value={warehouseFilter}
            onChange={(e) => setWarehouseFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/80 dark:bg-[#0D1526] text-slate-800 dark:text-slate-100 focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
          >
            <option value="all">همه انبارها</option>
            {warehouses.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/80 dark:bg-[#0D1526] text-slate-800 dark:text-slate-100 focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
          >
            <option value="all">همه گروه‌های کالا</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Purchase Requisition Action Strip */}
      <div className="apex-bento-glass rounded-2xl px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs border-cyan-500/20 dark:border-cyan-400/20">
        <div className="flex flex-wrap items-center gap-3 text-slate-700 dark:text-slate-200">
          <ShoppingCart className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
          <span>
            اقلام انتخاب‌شده برای سفارش خرید:{' '}
            <strong className="font-code tabular-nums text-slate-900 dark:text-white">
              {toPersianDigits(selectedTotals.count)} کالا
            </strong>
          </span>
          <span className="text-slate-300 dark:text-white/15">|</span>
          <span>
            جمع مقدار:{' '}
            <strong className="font-code tabular-nums text-slate-900 dark:text-white">
              {formatWeight(selectedTotals.qty)}
            </strong>
          </span>
          <span className="text-slate-300 dark:text-white/15">|</span>
          <span>
            برآورد کل خرید:{' '}
            <strong
              data-sensitive-money="true"
              className="font-code tabular-nums text-cyan-700 dark:text-cyan-300"
            >
              {formatMoney(selectedTotals.costIrr, unit)}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyRequisitionText}
            disabled={selectedTotals.count === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/80 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] disabled:opacity-40 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>کپی برای واتساپ تأمین‌کننده</span>
          </button>
          <button
            type="button"
            onClick={handleExportRequisitionCsv}
            disabled={selectedTotals.count === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/80 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.08] disabled:opacity-40 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>خروجی اکسل سفارش</span>
          </button>
          <button
            type="button"
            onClick={() => setShowRequisitionPrint(true)}
            disabled={selectedTotals.count === 0}
            className="apex-obsidian-cta inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-white font-semibold disabled:opacity-40 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>چاپ درخواست خرید انبار</span>
          </button>
        </div>
      </div>

      {/* Main Reorder Recommendations Data Grid */}
      <div className="apex-bento-glass rounded-2xl overflow-hidden">
        <div className="overflow-x-auto max-h-[620px]">
          <table className="w-full text-right text-xs border-collapse">
            <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#0D1526]/95 backdrop-blur-md">
              <tr className="border-b border-slate-200/90 dark:border-white/[0.08] text-slate-500 dark:text-slate-400">
                <th className="py-3 px-3 w-10 text-center">
                  <button
                    type="button"
                    onClick={toggleAllFiltered}
                    title="انتخاب / لغو انتخاب همه"
                    className="inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-300 cursor-pointer"
                  >
                    {allFilteredSelected ? (
                      <CheckSquare className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                </th>
                <th className="py-3 px-3">کالا و انبار</th>
                <th className="py-3 px-3 text-left">موجودی فعلی</th>
                <th className="py-3 px-3 text-left">نقطه سفارش (Reorder Point)</th>
                <th className="py-3 px-3">وضعیت و افق اتمام</th>
                <th className="py-3 px-3 text-left">مقدار پیشنهادی خرید</th>
                <th className="py-3 px-3 text-left">برآورد مبلغ خرید</th>
                <th className="py-3 px-3 text-left">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100/80 dark:divide-white/[0.06]">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center">
                    <div className="inline-flex flex-col items-center gap-2 text-slate-500">
                      <PackageCheck className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
                      <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                        {urgencyFilter === 'actionable'
                          ? 'همه کالاهای انبار بالاتر از نقطه سفارش هستند'
                          : 'کالایی با فیلتر انتخابی یافت نشد'}
                      </div>
                      <p className="text-xs text-slate-500 max-w-md">
                        می‌توانید برای بررسی کالاهای نزدیک به آستانه، فیلتر «نزدیک نقطه سفارش» یا «همه کالاها» را انتخاب کرده و نقطه سفارش هر کالا را مستقیماً تنظیم کنید.
                      </p>
                      {urgencyFilter !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setUrgencyFilter('all')}
                          className="mt-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.11] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.07] cursor-pointer"
                        >
                          مشاهده همه کالاها و تنظیم نقطه سفارش
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const p = row.product;
                  const meta = URGENCY_LABELS[row.urgency];
                  const checked = isRowSelected(row);
                  const isEditingRp = editingRpId === p.id;

                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-slate-50/80 dark:hover:bg-cyan-400/[0.05] transition-colors ${
                        row.urgency === 'out_of_stock' || row.urgency === 'critical'
                          ? 'bg-rose-50/30 dark:bg-rose-500/[0.06]'
                          : ''
                      }`}
                    >
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => toggleSingle(p.id, checked)}
                          className="inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-300 cursor-pointer"
                        >
                          {checked ? (
                            <CheckSquare className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>

                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{p.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="font-code text-cyan-700 dark:text-cyan-300">{p.sku}</span>
                          <span aria-hidden="true">·</span>
                          <span>{p.warehouse}</span>
                          <span aria-hidden="true">·</span>
                          <span>{p.category}</span>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-left">
                        <div className="font-code tabular-nums font-bold text-slate-900 dark:text-white">
                          {formatWeight(p.stock)} {p.unit}
                        </div>
                        {row.deficitFromReorder > 0 && (
                          <div className="text-[11px] font-code tabular-nums text-rose-600 dark:text-rose-400">
                            کسری: {formatWeight(row.deficitFromReorder)} {p.unit}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-left">
                        {isEditingRp ? (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="text"
                              inputMode="decimal"
                              dir="ltr"
                              value={editingRpValue}
                              onChange={(e) => setEditingRpValue(normalizeDigitsToAscii(e.target.value))}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveEditReorderPoint(p);
                                if (e.key === 'Escape') setEditingRpId(null);
                              }}
                              className="w-20 px-2 py-1 text-left font-code tabular-nums rounded-lg border border-cyan-500/60 bg-white/90 dark:bg-white/[0.05] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
                              autoFocus
                            />
                            <button
                              type="button"
                              disabled={savingRp}
                              onClick={() => saveEditReorderPoint(p)}
                              className="apex-obsidian-cta p-1 rounded-lg text-white cursor-pointer"
                              title="ذخیره نقطه سفارش"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRpId(null)}
                              className="p-1 rounded-lg border border-slate-200 dark:border-white/[0.1] text-slate-500 hover:bg-slate-100 dark:hover:bg-white/[0.08] cursor-pointer"
                              title="انصراف"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="font-code tabular-nums text-slate-700 dark:text-slate-300">
                              {formatWeight(p.reorderPoint)} {p.unit}
                            </span>
                            <button
                              type="button"
                              onClick={() => startEditReorderPoint(p)}
                              title="ویرایش سریع نقطه سفارش"
                              className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                        {/* Subtle horizontal ratio indicator */}
                        <div className="mt-1.5 w-28 mr-auto h-1.5 bg-slate-100 dark:bg-white/[0.08] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${meta.barClass}`}
                            style={{ width: `${row.coveragePct}%` }}
                          />
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className={`font-semibold flex items-center gap-1 ${meta.textClass}`}>
                          {(row.urgency === 'out_of_stock' || row.urgency === 'critical') && (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{meta.label}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-code tabular-nums">
                          {row.forecast && row.forecast.avgDailyVelocityKg > 0 ? (
                            <>
                              مصرف روزانه: {formatWeight(Math.round(row.forecast.avgDailyVelocityKg * 10) / 10)}
                              {' · '}
                              {row.forecast.daysUntilStockout !== null
                                ? `کفایت: ${toPersianDigits(row.forecast.daysUntilStockout)} روز`
                                : 'بدون ریسک'}
                            </>
                          ) : (
                            <span>بدون سابقه فروش اخیر</span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-left">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="text"
                            inputMode="decimal"
                            dir="ltr"
                            value={row.effectiveOrderQty}
                            onChange={(e) => {
                              const val = Math.max(0, Number(normalizeDigitsToAscii(e.target.value)) || 0);
                              setQtyOverrides((prev) => ({ ...prev, [p.id]: val }));
                            }}
                            className="w-24 px-2 py-1 text-left font-code tabular-nums font-semibold rounded-lg border border-slate-200/90 dark:border-white/[0.1] bg-white/80 dark:bg-white/[0.04] text-slate-900 dark:text-white focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                          />
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">{p.unit}</span>
                        </div>
                        {row.cartonsEquivalent > 0 && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-code tabular-nums">
                            ≈ {toPersianDigits(row.cartonsEquivalent)} {p.secondaryUnit || 'کارتن'}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-left">
                        <div
                          data-sensitive-money="true"
                          className="font-code tabular-nums font-semibold text-slate-900 dark:text-white"
                        >
                          {formatMoney(row.estimatedCostIrr, unit, false)}
                        </div>
                        <div
                          data-sensitive-money="true"
                          className="text-[11px] text-slate-500 dark:text-slate-400 font-code tabular-nums"
                        >
                          فی: {formatMoney(p.buyPrice, unit, false)}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-left">
                        <button
                          type="button"
                          onClick={() => onOpenProductKardex(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-cyan-400/[0.1] hover:border-cyan-400/40 whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>کاردکس</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable Formal Purchase Requisition Modal */}
      <AnimatePresence>
        {showRequisitionPrint && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={MODAL_BACKDROP_TRANSITION}
            className="fixed inset-0 z-[80] bg-[#04070E]/75 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setShowRequisitionPrint(false)}
          >
            <motion.div
              initial={MODAL_DIALOG_INITIAL}
              animate={MODAL_DIALOG_ANIMATE}
              exit={MODAL_DIALOG_EXIT}
              transition={MODAL_SPRING_TRANSITION}
              onClick={(e) => e.stopPropagation()}
              className="apex-glass-popover w-full max-w-4xl max-h-[90vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col"
            >
            <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3 no-print">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  پیش‌نمایش فرم درخواست خرید انبار (بر اساس نقطه سفارش)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {toPersianDigits(selectedTotals.count)} کالا انتخاب‌شده · برآورد کل {formatMoney(selectedTotals.costIrr, unit)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={requisitionNote}
                  onChange={(e) => setRequisitionNote(e.target.value)}
                  placeholder="توضیحات خطاب به واحد خرید..."
                  className="w-56 px-2.5 py-1.5 text-xs rounded-xl border border-slate-200/90 dark:border-white/[0.09] bg-white/80 dark:bg-white/[0.04] text-slate-900 dark:text-white focus:outline-none focus:border-cyan-400/60"
                />
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="apex-obsidian-cta inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white rounded-xl cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>چاپ A4</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowRequisitionPrint(false)}
                  aria-label="بستن پیش‌نمایش درخواست خرید"
                  className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto bg-white text-slate-900 print-container">
              <div className="border-b-2 border-slate-900 pb-4 mb-4 flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold">{profile.companyName}</h3>
                  <div className="text-xs text-slate-600 mt-1">
                    فرم درخواست خرید مجدد کالا (بر اساس نقطه سفارش هوشمند انبار)
                  </div>
                </div>
                <div className="text-left text-xs space-y-1 font-code tabular-nums">
                  <div>تاریخ درخواست: {toPersianDigits(today)}</div>
                  <div>تنظیم‌کننده: {activeOperator?.fullName || profile.displayName}</div>
                  <div>سال مالی: {toPersianDigits(profile.fiscalYear)}</div>
                </div>
              </div>

              {requisitionNote.trim() && (
                <div className="mb-4 p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                  <strong>توضیحات انبار: </strong>
                  {requisitionNote}
                </div>
              )}

              <table className="w-full text-right text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-300 py-2 px-2 text-center w-10">ردیف</th>
                    <th className="border border-slate-300 py-2 px-2">کد کالا</th>
                    <th className="border border-slate-300 py-2 px-2">شرح کالا و انبار</th>
                    <th className="border border-slate-300 py-2 px-2 text-left">موجودی فعلی</th>
                    <th className="border border-slate-300 py-2 px-2 text-left">نقطه سفارش</th>
                    <th className="border border-slate-300 py-2 px-2 text-left">مقدار درخواستی</th>
                    <th className="border border-slate-300 py-2 px-2 text-left">برآورد مبلغ ({unit === 'IRT' ? 'تومان' : 'ریال'})</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedRows.map((r, idx) => (
                    <tr key={r.product.id}>
                      <td className="border border-slate-300 py-2 px-2 text-center font-code tabular-nums">
                        {toPersianDigits(idx + 1)}
                      </td>
                      <td className="border border-slate-300 py-2 px-2 font-code">{r.product.sku}</td>
                      <td className="border border-slate-300 py-2 px-2">
                        <div className="font-semibold">{r.product.name}</div>
                        <div className="text-[11px] text-slate-500">{r.product.warehouse}</div>
                      </td>
                      <td className="border border-slate-300 py-2 px-2 text-left font-code tabular-nums">
                        {formatWeight(r.product.stock)} {r.product.unit}
                      </td>
                      <td className="border border-slate-300 py-2 px-2 text-left font-code tabular-nums">
                        {formatWeight(r.product.reorderPoint)} {r.product.unit}
                      </td>
                      <td className="border border-slate-300 py-2 px-2 text-left font-code tabular-nums font-bold">
                        {formatWeight(r.effectiveOrderQty)} {r.product.unit}
                      </td>
                      <td className="border border-slate-300 py-2 px-2 text-left font-code tabular-nums">
                        {formatMoney(r.estimatedCostIrr, unit, false)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-bold">
                    <td colSpan={5} className="border border-slate-300 py-2.5 px-3">
                      جمع کل درخواست خرید ({toPersianDigits(selectedTotals.count)} ردیف)
                    </td>
                    <td className="border border-slate-300 py-2.5 px-2 text-left font-code tabular-nums">
                      {formatWeight(selectedTotals.qty)}
                    </td>
                    <td className="border border-slate-300 py-2.5 px-2 text-left font-code tabular-nums">
                      {formatMoney(selectedTotals.costIrr, unit, false)}
                    </td>
                  </tr>
                </tfoot>
              </table>

              <div className="grid grid-cols-3 gap-6 mt-10 pt-4 text-center text-xs text-slate-600">
                <div className="border-t border-slate-300 pt-2">امضای مسئول انبار</div>
                <div className="border-t border-slate-300 pt-2">تأیید واحد بازرگانی / خرید</div>
                <div className="border-t border-slate-300 pt-2">تأیید مدیر مالی</div>
              </div>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
