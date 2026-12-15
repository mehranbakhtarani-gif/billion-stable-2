import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Edit3,
  LayoutTemplate,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  Account,
  CostCenter,
  CurrencyUnit,
  Party,
  Voucher,
  VoucherLine,
  VoucherType,
} from '../types/accounting';
import {
  AppliedVoucherTemplateResult,
  SYSTEM_VOUCHER_TEMPLATES,
  VOUCHER_TEMPLATE_CATEGORY_LABELS,
  VOUCHER_TEMPLATES_CHANGED_EVENT,
  VoucherTemplate,
  VoucherTemplateCategory,
  addCustomVoucherTemplate,
  applyVoucherTemplate,
  createCustomTemplateFromLines,
  deleteCustomVoucherTemplate,
  filterVoucherTemplates,
  formatTemplateAccountSummary,
  incrementTemplateUsage,
  loadCustomVoucherTemplates,
  loadTemplateUsageMap,
  suggestTemplatesFromHistory,
  templateRequiresParty,
  templateUsesCostCenter,
} from '../lib/voucherTemplates';
import { formatMoney, toPersianDigits } from '../shared/format';
import { MoneyInput } from './ui/MoneyInput';
import { SmartSearchCombobox, SmartSearchOption } from './SmartSearchCombobox';

interface VoucherTemplateBarProps {
  accounts: Account[];
  parties: Party[];
  costCenters: CostCenter[];
  vouchers: Voucher[];
  unit: CurrencyUnit;
  date: string;
  currentVoucherType: VoucherType;
  currentDescription: string;
  currentLines: VoucherLine[];
  onApplyTemplate: (result: AppliedVoucherTemplateResult, templateName: string) => void;
  onOpenManager?: (templateId?: string | null) => void;
  onNotify: (message: string) => void;
}

type FilterTab = 'recommended' | 'all' | VoucherTemplateCategory;

const FILTER_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: 'recommended', label: 'پیشنهادی هوشمند' },
  { id: 'all', label: 'همه الگوها' },
  { id: 'general_expenses', label: 'هزینه‌های عمومی' },
  { id: 'sales', label: 'فروش و درآمد' },
  { id: 'purchase', label: 'خرید و انبار' },
  { id: 'treasury', label: 'خزانه‌داری' },
  { id: 'payroll', label: 'حقوق و دستمزد' },
  { id: 'adjustments', label: 'اصلاحی' },
  { id: 'custom', label: 'الگوهای من' },
];

export const VoucherTemplateBar: React.FC<VoucherTemplateBarProps> = ({
  accounts,
  parties,
  costCenters,
  vouchers,
  unit,
  date,
  currentVoucherType,
  currentDescription,
  currentLines,
  onApplyTemplate,
  onOpenManager,
  onNotify,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<FilterTab>('recommended');
  const [searchQuery, setSearchQuery] = useState('');
  const [customTemplates, setCustomTemplates] = useState<VoucherTemplate[]>(() =>
    loadCustomVoucherTemplates()
  );
  const [usageMap, setUsageMap] = useState<Record<string, number>>(() => loadTemplateUsageMap());

  useEffect(() => {
    const syncCustomTemplates = () => setCustomTemplates(loadCustomVoucherTemplates());
    window.addEventListener(VOUCHER_TEMPLATES_CHANGED_EVENT, syncCustomTemplates);
    return () => window.removeEventListener(VOUCHER_TEMPLATES_CHANGED_EVENT, syncCustomTemplates);
  }, []);

  // Selected template for quick-amount parametric application
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [quickAmountIrr, setQuickAmountIrr] = useState<number>(0);
  const [quickPartyId, setQuickPartyId] = useState<string>('');
  const [quickCostCenterId, setQuickCostCenterId] = useState<string>('');

  // Save current voucher as reusable custom template
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateCategory, setNewTemplateCategory] =
    useState<VoucherTemplateCategory>('general_expenses');

  const allTemplates = useMemo(
    () => [...customTemplates, ...SYSTEM_VOUCHER_TEMPLATES],
    [customTemplates]
  );

  const recommendedTemplates = useMemo(
    () => suggestTemplatesFromHistory(vouchers, allTemplates, usageMap, 6),
    [vouchers, allTemplates, usageMap]
  );

  const recommendedIdSet = useMemo(
    () => new Set(recommendedTemplates.map((t) => t.id)),
    [recommendedTemplates]
  );

  const visibleTemplates = useMemo(
    () => filterVoucherTemplates(allTemplates, searchQuery, activeTab, recommendedIdSet),
    [allTemplates, searchQuery, activeTab, recommendedIdSet]
  );

  const selectedTemplate = useMemo(
    () => allTemplates.find((t) => t.id === selectedTemplateId) || null,
    [allTemplates, selectedTemplateId]
  );

  const partyOptions: SmartSearchOption[] = useMemo(
    () => [
      { id: '', label: 'بدون انتخاب طرف‌حساب', sublabel: 'می‌توانید بعداً در ردیف سند انتخاب کنید' },
      ...parties.map((p) => ({
        id: p.id,
        code: p.code,
        label: p.name,
        sublabel: p.nationalId ? `شناسه: ${p.nationalId}` : p.phone || '',
        keywords: `${p.code} ${p.name} ${p.nationalId || ''}`,
      })),
    ],
    [parties]
  );

  const previewResult = useMemo(() => {
    if (!selectedTemplate) return null;
    const party = quickPartyId ? parties.find((p) => p.id === quickPartyId) ?? null : null;
    return applyVoucherTemplate(selectedTemplate, {
      accounts,
      baseAmountIrr: quickAmountIrr,
      date,
      party,
      costCenterId: quickCostCenterId || undefined,
    });
  }, [selectedTemplate, quickAmountIrr, quickPartyId, quickCostCenterId, accounts, parties, date]);

  const handleSelectTemplate = (tpl: VoucherTemplate) => {
    setSelectedTemplateId(tpl.id);
    setQuickAmountIrr(0);
    // Immediately apply template structure (accounts + descriptions) so single-click works right away
    const party = quickPartyId ? parties.find((p) => p.id === quickPartyId) ?? null : null;
    const applied = applyVoucherTemplate(tpl, {
      accounts,
      baseAmountIrr: 0,
      date,
      party,
      costCenterId: quickCostCenterId || undefined,
    });
    const nextUsage = incrementTemplateUsage(tpl.id);
    setUsageMap(nextUsage);
    onApplyTemplate(applied, tpl.name);
  };

  const handleApplyWithQuickAmount = () => {
    if (!selectedTemplate || !previewResult) return;
    const nextUsage = incrementTemplateUsage(selectedTemplate.id);
    setUsageMap(nextUsage);
    onApplyTemplate(previewResult, selectedTemplate.name);
  };

  const handleSaveCurrentAsTemplate = () => {
    try {
      const created = createCustomTemplateFromLines({
        name: newTemplateName,
        category: newTemplateCategory,
        voucherType: currentVoucherType,
        description: currentDescription,
        lines: currentLines,
      });
      const updated = addCustomVoucherTemplate(created);
      setCustomTemplates(updated);
      setNewTemplateName('');
      setShowSaveModal(false);
      setActiveTab('custom');
      setSelectedTemplateId(created.id);
      onNotify(`الگوی شخصی «${created.name}» با موفقیت ذخیره شد و همیشه در دسترس است.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'امکان ذخیره الگو وجود ندارد.');
    }
  };

  const handleDeleteCustomTemplate = (e: React.MouseEvent, tpl: VoucherTemplate) => {
    e.stopPropagation();
    const updated = deleteCustomVoucherTemplate(tpl.id);
    setCustomTemplates(updated);
    if (selectedTemplateId === tpl.id) {
      setSelectedTemplateId(null);
    }
    onNotify(`الگوی «${tpl.name}» حذف شد.`);
  };

  return (
    <div className="apex-bento-glass rounded-xl overflow-visible">
      {/* Compact Header Bar */}
      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-white/[0.08]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-6 h-6 rounded-lg bg-cyan-500/10 dark:bg-cyan-400/12 border border-cyan-500/20 flex items-center justify-center shrink-0">
            <LayoutTemplate className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
          </div>
          <span className="text-xs font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            قالب‌بندی هوشمند اسناد دوبل
          </span>
          <span className="text-slate-300 dark:text-white/15 hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline truncate">
            {toPersianDigits(SYSTEM_VOUCHER_TEMPLATES.length)} الگوی آماده
            {customTemplates.length > 0
              ? ` · ${toPersianDigits(customTemplates.length)} الگوی شخصی`
              : ''}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenManager && (
            <button
              type="button"
              onClick={() => onOpenManager(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-white/[0.04] border border-slate-200/90 dark:border-white/[0.09] rounded-lg hover:border-cyan-400/60 dark:hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-300" />
              <span>مدیریت قالب‌ها</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              setNewTemplateName(currentDescription.trim().slice(0, 55));
              setShowSaveModal((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-cyan-800 dark:text-cyan-300 bg-cyan-50/70 dark:bg-cyan-400/[0.08] border border-cyan-300/70 dark:border-cyan-400/25 rounded-lg hover:bg-cyan-100/70 dark:hover:bg-cyan-400/[0.14] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>ذخیره سند فعلی به‌عنوان الگو</span>
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-expanded={expanded}
          >
            <span>{expanded ? 'بستن الگوها' : 'نمایش الگوها'}</span>
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-4 space-y-3.5">
          {/* Inline Save Current Voucher as Custom Template Drawer */}
          {showSaveModal && (
            <div className="p-3.5 rounded-xl bg-white/85 dark:bg-white/[0.03] border border-cyan-400/50 dark:border-cyan-400/30 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  ذخیره آرتیکل‌های فعلی به‌عنوان الگوی آماده
                </span>
                <button
                  type="button"
                  onClick={() => setShowSaveModal(false)}
                  className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  aria-label="بستن فرم ذخیره الگو"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                سرفصل‌ها، شرح و نسبت‌های بدهکار و بستانکار ({toPersianDigits(currentLines.length)} آرتیکل) در حافظه آفلاین دستگاه ذخیره می‌شوند تا در اسناد بعدی با یک کلیک فراخوانی شوند.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs">
                <div className="md:col-span-6">
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">نام الگو</label>
                  <input
                    value={newTemplateName}
                    onChange={(e) => setNewTemplateName(e.target.value)}
                    placeholder="مثلاً: اجاره ماهانه انبار و هزینه نگهبانی"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200/90 dark:border-white/[0.09] bg-white/80 dark:bg-white/[0.03] text-slate-900 dark:text-white focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">دسته‌بندی سرفصل</label>
                  <select
                    value={newTemplateCategory}
                    onChange={(e) => setNewTemplateCategory(e.target.value as VoucherTemplateCategory)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200/90 dark:border-white/[0.09] bg-white/80 dark:bg-[#0D1526] text-slate-900 dark:text-white focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                  >
                    {Object.entries(VOUCHER_TEMPLATE_CATEGORY_LABELS).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2 flex items-end">
                  <button
                    type="button"
                    onClick={handleSaveCurrentAsTemplate}
                    className="apex-obsidian-cta w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 font-semibold rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>ذخیره</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Category Filter Tabs + Search Row */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div
              onWheel={(e) => {
                const el = e.currentTarget;
                if (el.scrollWidth <= el.clientWidth + 4) return;
                const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
                if (delta !== 0) el.scrollLeft += delta;
              }}
              className="apex-hscroll-strip min-w-0 flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5"
            >
              {FILTER_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                const countSuffix =
                  tab.id === 'custom' && customTemplates.length > 0
                    ? ` (${toPersianDigits(customTemplates.length)})`
                    : '';
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-2.5 py-1.5 text-[11px] rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer border ${
                      isActive
                        ? 'bg-cyan-50/90 dark:bg-cyan-400/[0.14] text-cyan-800 dark:text-cyan-200 border-cyan-300/80 dark:border-cyan-400/35 font-semibold shadow-xs'
                        : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/[0.06] font-medium'
                    }`}
                  >
                    {tab.label}
                    {countSuffix}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-64 shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجوی الگو یا کد حساب (مثلاً ۸۰۲۰۱)..."
                className="w-full pr-8 pl-3 py-1.5 text-xs rounded-lg border border-slate-200/90 dark:border-white/[0.09] bg-white/80 dark:bg-white/[0.03] text-slate-900 dark:text-white focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
              />
            </div>
          </div>

          {/* Template Selection Grid (Single-Elevation Clean Rows) */}
          {visibleTemplates.length === 0 ? (
            <div className="py-5 px-4 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-white/[0.1] rounded-xl">
              {activeTab === 'custom'
                ? 'هنوز الگوی شخصی ذخیره نکرده‌اید. پس از چیدمان آرتیکل‌های سند، روی «ذخیره سند فعلی به‌عنوان الگو» کلیک کنید.'
                : 'الگویی مطابق جستجوی شما یافت نشد.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
              {visibleTemplates.map((tpl) => {
                const isSelected = selectedTemplateId === tpl.id;
                const accountFlow = formatTemplateAccountSummary(tpl, accounts);
                return (
                  <div
                    key={tpl.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelectTemplate(tpl)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectTemplate(tpl);
                      }
                    }}
                    className={`group text-right px-3.5 py-2.5 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-2 ${
                      isSelected
                        ? 'bg-cyan-50/85 dark:bg-cyan-400/[0.12] border-cyan-400/70 dark:border-cyan-400/40 shadow-[0_0_20px_-6px_rgba(34,211,238,0.3)]'
                        : 'bg-white/75 dark:bg-white/[0.025] border-slate-200/85 dark:border-white/[0.08] hover:border-cyan-400/50 dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {tpl.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-code tabular-nums truncate">
                        {accountFlow} · {toPersianDigits(tpl.lines.length)} آرتیکل
                      </div>
                    </div>

                    {!tpl.isSystem && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        {onOpenManager && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenManager(tpl.id);
                            }}
                            title="ویرایش الگوی شخصی"
                            className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-cyan-700 dark:hover:text-cyan-300 hover:bg-cyan-50 dark:hover:bg-cyan-400/10 cursor-pointer"
                            aria-label={`ویرایش الگوی ${tpl.name}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => handleDeleteCustomTemplate(e, tpl)}
                          title="حذف الگوی شخصی"
                          className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                          aria-label={`حذف الگوی ${tpl.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Smart Parametric Quick-Fill Bar for the Active Template */}
          {selectedTemplate && (
            <div className="pt-3 border-t border-slate-200/80 dark:border-white/[0.08] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="text-slate-700 dark:text-slate-300">
                  <strong className="text-slate-900 dark:text-white">{selectedTemplate.name}</strong>
                  <span className="mx-1.5 text-slate-500 dark:text-slate-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">{selectedTemplate.hint}</span>
                </div>
                {previewResult && previewResult.totalDebit > 0 && (
                  <span
                    data-sensitive-money="true"
                    className="font-code tabular-nums font-semibold text-emerald-700 dark:text-emerald-300"
                  >
                    جمع سند تراز: {formatMoney(previewResult.totalDebit, unit)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end text-xs">
                {selectedTemplate.supportsQuickAmount && (
                  <div className="lg:col-span-4">
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      {selectedTemplate.quickAmountLabel || 'مبلغ پایه سند (ریال)'}
                    </label>
                    <MoneyInput
                      value={quickAmountIrr}
                      onValueChange={(val) => setQuickAmountIrr(val)}
                      placeholder="مبلغ را وارد کنید تا آرتیکل‌ها خودکار تراز شوند..."
                      unitLabel="ریال"
                      className="py-1.5 rounded-lg border border-cyan-400/50 dark:border-cyan-400/30 bg-white/80 dark:bg-white/[0.03]"
                    />
                  </div>
                )}

                {templateRequiresParty(selectedTemplate) && (
                  <div className="lg:col-span-3">
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      طرف‌حساب تفصیلی (اختیاری)
                    </label>
                    <SmartSearchCombobox
                      mode="picker"
                      compact
                      options={partyOptions}
                      value={quickPartyId}
                      placeholder="انتخاب مشتری / تأمین‌کننده..."
                      onSelect={(opt) => setQuickPartyId(opt.id)}
                    />
                  </div>
                )}

                {templateUsesCostCenter(selectedTemplate) && costCenters.length > 0 && (
                  <div className="lg:col-span-3">
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      مرکز هزینه (اختیاری)
                    </label>
                    <select
                      value={quickCostCenterId}
                      onChange={(e) => setQuickCostCenterId(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200/90 dark:border-white/[0.09] bg-white/80 dark:bg-[#0D1526] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-cyan-400/60 focus:ring-2 focus:ring-cyan-400/20"
                    >
                      <option value="">بدون مرکز هزینه</option>
                      {costCenters.map((cc) => (
                        <option key={cc.id} value={cc.id}>
                          {cc.code} — {cc.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="lg:col-span-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleApplyWithQuickAmount}
                    className="apex-obsidian-cta w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>تکمیل خودکار سند</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
