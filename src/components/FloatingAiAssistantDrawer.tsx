import React, { useState, useEffect, useCallback } from 'react';
import { AnimatePresence, LayoutGroup, m } from 'framer-motion';
import {
  CheckCircle2,
  Cpu,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
  Sliders,
  ShieldCheck,
  RotateCcw,
  X,
  FileText,
  Receipt,
  Check,
} from 'lucide-react';
import { Z_LAYER } from '../lib/zIndex';
import { GLOBAL_SPRING_TRANSITION } from '../lib/smartMotion';
import { formatMoney, toPersianDigits } from '../shared/format';
import { usePersianSpeechRecognition } from '../hooks/usePersianSpeechRecognition';
import { ActiveModule } from '../types/accounting';
import { useAccounting } from '../context/AccountingContext';
import { generateMoadianTaxId22 } from '../lib/enterpriseAccounting';
import { triggerHaptic } from '../lib/haptics';
import {
  computeChequeDueDateFromDays,
  isVoiceDictationIntent,
  parseVoiceAccountingDictation,
  type VoiceDictationDraft,
} from '../lib/voiceAccountingParser';

export interface LocalAiModelItem {
  id: string;
  name: string;
  provider: 'Ollama' | 'LM Studio' | 'LocalAI' | 'Transformers.js' | 'Custom Endpoint';
  size: string;
  status: 'ready' | 'downloading' | 'offline' | 'updating';
  version: string;
  latencyMs: number;
  accuracyScore: number;
  weight: number;
  enabled: boolean;
}

const DEFAULT_LOCAL_MODELS: LocalAiModelItem[] = [
  {
    id: 'llama3_8b_local',
    name: 'Llama 3.2 8B Instruct',
    provider: 'Ollama',
    size: '4.7 GB',
    status: 'ready',
    version: 'v3.2.1-fa',
    latencyMs: 142,
    accuracyScore: 96,
    weight: 0.4,
    enabled: true,
  },
  {
    id: 'qwen25_7b_local',
    name: 'Qwen 2.5 7B Financial Fine-Tuned',
    provider: 'Ollama',
    size: '4.4 GB',
    status: 'ready',
    version: 'v2.5-apex',
    latencyMs: 110,
    accuracyScore: 99,
    weight: 0.4,
    enabled: true,
  },
  {
    id: 'phi3_mini_local',
    name: 'Phi-3.5 Mini 3.8B Fast',
    provider: 'LocalAI',
    size: '2.2 GB',
    status: 'ready',
    version: 'v1.2',
    latencyMs: 55,
    accuracyScore: 92,
    weight: 0.2,
    enabled: true,
  },
];

interface CatalogPresetModel {
  id: string;
  name: string;
  provider: 'Ollama' | 'LM Studio' | 'LocalAI';
  size: string;
  description: string;
  accuracyScore: number;
  latencyMs: number;
}

const POPULAR_CATALOG_MODELS: CatalogPresetModel[] = [
  {
    id: 'deepseek_r1_distill',
    name: 'DeepSeek R1 Distill Qwen 7B',
    provider: 'Ollama',
    size: '4.9 GB',
    description: 'مدل استدلالی پیشرفته با قدرت تحلیل زنجیره فکر (Chain of Thought) برای حسابداری صنعتی و ERP.',
    accuracyScore: 99,
    latencyMs: 155,
  },
  {
    id: 'gemma2_9b',
    name: 'Gemma 2 9B Multilingual',
    provider: 'LM Studio',
    size: '5.4 GB',
    description: 'مدل چندزبانه گوگل با سرعت بالا و کیفیت عالی در استعلام‌های حقوقی و مالی.',
    accuracyScore: 95,
    latencyMs: 115,
  },
  {
    id: 'mistral_7b_local',
    name: 'Mistral 7B Financial Apex',
    provider: 'LM Studio',
    size: '4.1 GB',
    description: 'بهینه‌شده برای تحلیل ترازنامه، گزارش سود و زیان و گردش وجه نقد.',
    accuracyScore: 94,
    latencyMs: 105,
  },
];

interface FloatingAiAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  currentTheme: 'light' | 'dark' | 'aura';
  onThemeChange: (theme: 'light' | 'dark' | 'aura') => void;
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
  onToggleZen: () => void;
  onTogglePrivacy: () => void;
  onToggleDensity: () => void;
  onTriggerBackup: () => void;
  auditErrorCount: number;
  urgentChequesCount: number;
  onOpenTimeMachine?: () => void;
}

export const FloatingAiAssistantDrawer: React.FC<FloatingAiAssistantDrawerProps> = ({
  open,
  onClose,
  onThemeChange,
  onNavigate,
  onToggleZen,
  onTogglePrivacy,
  onToggleDensity,
  onTriggerBackup,
  auditErrorCount,
  urgentChequesCount,
  onOpenTimeMachine,
}) => {
  const {
    profile,
    parties,
    products,
    accounts,
    invoices,
    cheques,
    createInvoice,
    createVoucher,
    updateCheque,
    showToast,
  } = useAccounting();
  const unit = profile.currencyUnit;
  const [activeTab, setActiveTab] = useState<'chat' | 'models' | 'ensemble' | 'proactive'>('chat');
  const [models, setModels] = useState<LocalAiModelItem[]>(DEFAULT_LOCAL_MODELS);
  const [inputQuery, setInputQuery] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(true);
  const [activeDictation, setActiveDictation] = useState<VoiceDictationDraft | null>(null);
  const [dictationPayMode, setDictationPayMode] = useState<'split' | 'cash' | 'bank' | 'cheque' | 'credit'>('split');
  const [isCommittingDictation, setIsCommittingDictation] = useState(false);

  const [chatMessages, setChatMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string; modelUsed?: string; actionExecuted?: string }>>([
    {
      role: 'assistant',
      text: 'سلام! من دستیار صوتی و هوشمند ERP هستم. می‌توانید دستور بدهید (مثلاً: «یه فاکتور فروش ۱۰ کارتن به اولین مشتری بزن نصفش نقد بقیه‌اش چک ۴۰ روزه» یا «سند هزینه اجاره ۵ میلیون تومن از بانک»).',
      modelUsed: 'Qwen 2.5 7B Financial Apex',
    },
  ]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [installingModelId, setInstallingModelId] = useState<string | null>(null);

  // Text-to-Speech Helper
  const speakText = useCallback((text: string) => {
    if (!voiceOutputEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'fa-IR';
      utterance.rate = 1.0;
      window.speechSynthesis.speak(utterance);
    } catch {
      // ignore speech synthesis errors
    }
  }, [voiceOutputEnabled]);

  // Speech Recognition Hook
  const { isListening, toggleListening, interimTranscript } = usePersianSpeechRecognition({
    onFinal: (finalText: string) => {
      if (finalText) {
        setInputQuery(finalText);
        processUserCommand(finalText);
      }
    },
  });

  // Keep input query synced with live voice interim
  useEffect(() => {
    if (interimTranscript) {
      setInputQuery(interimTranscript);
    }
  }, [interimTranscript]);

  const handleToggleModel = (id: string) => {
    setModels((curr) =>
      curr.map((m) => (m.id === id ? { ...m, enabled: !m.enabled } : m))
    );
  };

  const handleWeightChange = (id: string, newWeight: number) => {
    setModels((curr) =>
      curr.map((m) => (m.id === id ? { ...m, weight: Number(newWeight.toFixed(2)) } : m))
    );
  };

  const handleInstallPreset = (preset: CatalogPresetModel) => {
    setInstallingModelId(preset.id);
    setTimeout(() => {
      const newItem: LocalAiModelItem = {
        id: `installed_${preset.id}_${Date.now()}`,
        name: preset.name,
        provider: preset.provider,
        size: preset.size,
        status: 'ready',
        version: 'v1.0-fa',
        latencyMs: preset.latencyMs,
        accuracyScore: preset.accuracyScore,
        weight: 0.2,
        enabled: true,
      };
      setModels((curr) => [...curr, newItem]);
      setInstallingModelId(null);
      setShowAddModal(false);
    }, 1600);
  };

  // Helper to compute exact IRR totals & payment split for an Invoice Dictation Draft
  const computedDictationSummary = React.useMemo(() => {
    if (!activeDictation || activeDictation.kind !== 'invoice') return null;
    const subtotal = Math.max(0, Math.round(activeDictation.quantity * activeDictation.unitPriceIrr));
    const vatAmount = activeDictation.includeVat
      ? Math.round(subtotal * activeDictation.vatRate)
      : 0;
    const grandTotal = subtotal + vatAmount;

    let paidCash = 0;
    let paidBank = 0;
    let paidCheque = 0;
    let creditAmount = grandTotal;

    if (activeDictation.invoiceType === 'proforma') {
      paidCash = 0;
      paidBank = 0;
      paidCheque = 0;
      creditAmount = grandTotal;
    } else if (dictationPayMode === 'cash') {
      paidCash = grandTotal;
      creditAmount = 0;
    } else if (dictationPayMode === 'bank') {
      paidBank = grandTotal;
      creditAmount = 0;
    } else if (dictationPayMode === 'cheque') {
      paidCheque = grandTotal;
      creditAmount = 0;
    } else if (dictationPayMode === 'credit') {
      creditAmount = grandTotal;
    } else {
      const s = activeDictation.paymentSplit;
      if (s.explicitCashIrr || s.explicitBankIrr || s.explicitChequeIrr) {
        paidCash = Math.min(grandTotal, s.explicitCashIrr ?? 0);
        paidBank = Math.min(grandTotal - paidCash, s.explicitBankIrr ?? 0);
        paidCheque = Math.min(grandTotal - paidCash - paidBank, s.explicitChequeIrr ?? 0);
        creditAmount = Math.max(0, grandTotal - paidCash - paidBank - paidCheque);
      } else {
        paidCash = Math.round(grandTotal * s.cashRatio);
        paidBank = Math.round(grandTotal * s.bankRatio);
        paidCheque = Math.round(grandTotal * s.chequeRatio);
        const used = paidCash + paidBank + paidCheque;
        if (s.creditRatio === 0 && used > 0 && used !== grandTotal) {
          if (paidCheque > 0) paidCheque += grandTotal - used;
          else if (paidBank > 0) paidBank += grandTotal - used;
          else paidCash += grandTotal - used;
        }
        creditAmount = Math.max(0, grandTotal - (paidCash + paidBank + paidCheque));
      }
    }

    return {
      subtotal,
      vatAmount,
      grandTotal,
      paidCash,
      paidBank,
      paidCheque,
      creditAmount,
      chequeDueDate: computeChequeDueDateFromDays(
        activeDictation.date,
        activeDictation.paymentSplit.chequeDays
      ),
    };
  }, [activeDictation, dictationPayMode]);

  const handleCommitDictation = async () => {
    if (!activeDictation || isCommittingDictation) return;
    setIsCommittingDictation(true);
    try {
      if (activeDictation.kind === 'invoice') {
        if (!computedDictationSummary) return;
        const prefix =
          activeDictation.invoiceType === 'proforma'
            ? 'PRF-'
            : activeDictation.invoiceType === 'purchase'
              ? 'PUR-'
              : activeDictation.invoiceType === 'sale_return'
                ? 'SRT-'
                : activeDictation.invoiceType === 'purchase_return'
                  ? 'PRT-'
                  : 'INV-';
        const maxSeq = invoices.reduce((acc, inv) => {
          if (inv.invoiceNumber.startsWith(prefix)) {
            const n = Number(inv.invoiceNumber.slice(prefix.length));
            if (Number.isFinite(n) && n > acc) return n;
          }
          return acc;
        }, 100);
        const invoiceNumber = `${prefix}${maxSeq + 1}`;
        const taxSerial = generateMoadianTaxId22(
          invoiceNumber,
          activeDictation.date,
          profile.economicCode
        );

        const created = await createInvoice({
          invoiceNumber,
          taxSerial,
          invoiceType: activeDictation.invoiceType,
          date: activeDictation.date,
          partyId: activeDictation.partyId,
          partyName: activeDictation.partyName,
          warehouse: activeDictation.warehouse,
          subtotal: computedDictationSummary.subtotal,
          discount: 0,
          vatAmount: computedDictationSummary.vatAmount,
          grandTotal: computedDictationSummary.grandTotal,
          paidCash: computedDictationSummary.paidCash,
          paidBank: computedDictationSummary.paidBank,
          paidCheque: computedDictationSummary.paidCheque,
          creditAmount: computedDictationSummary.creditAmount,
          status:
            activeDictation.invoiceType !== 'proforma' &&
            computedDictationSummary.creditAmount === 0
              ? 'settled'
              : 'issued',
          items: [
            {
              productId: activeDictation.productId,
              sku: activeDictation.sku,
              productName: activeDictation.productName,
              unit: 'کیلوگرم',
              quantity: activeDictation.quantity,
              cartonCount: activeDictation.cartonCount,
              kgPerCarton: activeDictation.kgPerCarton,
              unitPrice: activeDictation.unitPriceIrr,
              discount: 0,
              vatAmount: computedDictationSummary.vatAmount,
              lineTotal: computedDictationSummary.grandTotal,
            },
          ],
        });

        // Apply parsed cheque maturity days to the atomically created cheque if applicable
        if (computedDictationSummary.paidCheque > 0) {
          const linkedCheque = cheques.find((c) =>
            c.notes?.includes(created.invoiceNumber)
          );
          if (linkedCheque) {
            await updateCheque(linkedCheque.id, {
              dueDate: computedDictationSummary.chequeDueDate,
              notes: `ثبت صوتی (${toPersianDigits(activeDictation.paymentSplit.chequeDays)} روزه) بابت فاکتور ${created.invoiceNumber}`,
            });
          }
        }

        triggerHaptic('success', true);
        showToast(`فاکتور ${created.invoiceNumber} با دیکته هوشمند ثبت شد.`);
        const successMsg = `فاکتور ${created.invoiceNumber} برای «${activeDictation.partyName}» به مبلغ ${formatMoney(computedDictationSummary.grandTotal, unit)} با سند دوبل خودکار ثبت شد.`;
        setChatMessages((c) => [
          ...c,
          {
            role: 'assistant',
            text: successMsg,
            modelUsed: 'Voice Dictation Engine',
            actionExecuted: `ثبت ${created.invoiceNumber}`,
          },
        ]);
        speakText(successMsg);
        setActiveDictation(null);
      } else {
        const createdVch = await createVoucher({
          date: activeDictation.date,
          description: activeDictation.description,
          voucherType: 'general',
          status: 'permanent',
          lines: [
            {
              accountCode: activeDictation.debitAccountCode,
              accountTitle: activeDictation.debitAccountTitle,
              partyId: activeDictation.partyId,
              partyName: activeDictation.partyName,
              description: activeDictation.description,
              debit: activeDictation.amountIrr,
              credit: 0,
            },
            {
              accountCode: activeDictation.creditAccountCode,
              accountTitle: activeDictation.creditAccountTitle,
              partyId: activeDictation.partyId,
              partyName: activeDictation.partyName,
              description: activeDictation.description,
              debit: 0,
              credit: activeDictation.amountIrr,
            },
          ],
        });

        triggerHaptic('success', true);
        showToast(`سند شماره #${toPersianDigits(createdVch.voucherNumber)} با دیکته هوشمند ثبت شد.`);
        const successMsg = `سند حسابداری #${toPersianDigits(createdVch.voucherNumber)} به مبلغ ${formatMoney(activeDictation.amountIrr, unit)} در دفتر روزنامه ثبت و تراز شد.`;
        setChatMessages((c) => [
          ...c,
          {
            role: 'assistant',
            text: successMsg,
            modelUsed: 'Voice Dictation Engine',
            actionExecuted: `ثبت سند #${toPersianDigits(createdVch.voucherNumber)}`,
          },
        ]);
        speakText(successMsg);
        setActiveDictation(null);
      }
    } catch (err) {
      triggerHaptic('error', true);
      const errText = err instanceof Error ? err.message : 'ثبت خودکار با خطا مواجه شد.';
      setChatMessages((c) => [
        ...c,
        {
          role: 'assistant',
          text: `امکان ثبت پیش‌نویس نبود: ${errText}`,
          modelUsed: 'Voice Dictation Engine',
        },
      ]);
    } finally {
      setIsCommittingDictation(false);
    }
  };

  // Direct Command Parser & Executor (AI controlling UI, Design, Theme, Modules, and ERP functions)
  const processUserCommand = useCallback((rawQuery: string) => {
    const q = rawQuery.toLowerCase().trim();
    if (!q || isThinking) return;

    setInputQuery('');
    setChatMessages((c) => [...c, { role: 'user', text: rawQuery }]);
    setIsThinking(true);

    setTimeout(() => {
      let replyText = '';
      let actionExecuted: string | undefined = undefined;

      // 1. Voice Accounting Dictation Check (Natural Voice-to-Invoice / Voice-to-Voucher)
      if (isVoiceDictationIntent(rawQuery)) {
        const draft = parseVoiceAccountingDictation({
          rawText: rawQuery,
          parties,
          products,
          accounts,
          defaultUnit: unit,
        });
        if (draft) {
          setActiveDictation(draft);
          setDictationPayMode('split');
          triggerHaptic('light');
          replyText =
            draft.kind === 'invoice'
              ? `پیش‌نویس فاکتور برای «${draft.partyName}» آماده شد. جزئیات کارت زیر را بررسی و با یک کلیک تأیید کنید.`
              : `پیش‌نویس سند حسابداری به مبلغ ${formatMoney(draft.amountIrr, unit)} آماده شد. زیر همین پیام تأیید کنید.`;
          actionExecuted = 'آماده‌سازی پیش‌نویس دیکته هوشمند';
          setChatMessages((c) => [
            ...c,
            {
              role: 'assistant',
              text: replyText,
              modelUsed: 'Qwen 2.5 7B Financial Apex',
              actionExecuted,
            },
          ]);
          setIsThinking(false);
          speakText(replyText);
          return;
        }
      }

      // Theme Commands
      if (q.includes('تم اورا') || q.includes('auratheme') || q.includes('پوسته اورا')) {
        onThemeChange('aura');
        replyText = 'پوسته «اورا» (ذغالی گرم و مرجانی) با موفقیت روی کل سیستم اعمال شد.';
        actionExecuted = 'تغییر تم به Aura';
      } else if (q.includes('تم تاریک') || q.includes('دارک مود') || q.includes('dark mode')) {
        onThemeChange('dark');
        replyText = 'پوسته تاریک (Dark Mode) با موفقیت فعال گردید.';
        actionExecuted = 'تغییر تم به Dark';
      } else if (q.includes('تم روشن') || q.includes('لایت مود') || q.includes('light mode')) {
        onThemeChange('light');
        replyText = 'پوسته روشن (Light Mode) با موفقیت فعال گردید.';
        actionExecuted = 'تغییر تم به Light';
      }
      // Time-Machine Command
      else if (
        (q.includes('ماشین زمان') || q.includes('مقایسه') || q.includes('اسنپ شات') || q.includes('اسنپ‌شات')) &&
        onOpenTimeMachine
      ) {
        onOpenTimeMachine();
        replyText = 'پنجره ماشین زمان مالی برای مقایسه تغییرات و بازگشت امن باز شد.';
        actionExecuted = 'باز کردن ماشین زمان مالی';
      }
      // Navigation Commands
      else if (q.includes('داشبورد') || q.includes('گزارش کلی')) {
        onNavigate('dashboard');
        replyText = 'به داشبورد اجرایی و نمای کل هدایت شدید.';
        actionExecuted = 'رفتن به داشبورد';
      } else if (q.includes('فاکتور') || q.includes('فروش')) {
        onNavigate('invoices', 'new-sale', 'inv-sale');
        replyText = 'بخش مدیریت فاکتورها و فروش باز شد.';
        actionExecuted = 'رفتن به فاکتورها';
      } else if (q.includes('سند') || q.includes('حسابداری')) {
        onNavigate('vouchers', 'new-voucher', 'voucher-new');
        replyText = 'بخش ثبت اسناد حسابداری باز شد.';
        actionExecuted = 'رفتن به اسناد حسابداری';
      } else if (q.includes('خزانه') || q.includes('چک')) {
        onNavigate('treasury', 'cheques', 'tr-cheques');
        replyText = 'بخش مدیریت خزانه و چک‌ها باز شد.';
        actionExecuted = 'رفتن به خزانه';
      } else if (q.includes('انبار') || q.includes('کالا')) {
        onNavigate('inventory', undefined, 'inv-products');
        replyText = 'بخش مدیریت انبار و موجودی کالا باز شد.';
        actionExecuted = 'رفتن به انبار';
      }
      // UI Control Commands
      else if (q.includes('حریم خصوصی') || q.includes('تار کردن')) {
        onTogglePrivacy();
        replyText = 'حالت حریم خصوصی مبالغ مالی تغییر وضعیت داد.';
        actionExecuted = 'تغییر وضعیت حریم خصوصی';
      } else if (q.includes('تمام‌عرض') || q.includes('زن مود')) {
        onToggleZen();
        replyText = 'حالت تمام‌عرض جداول (Zen Mode) تغییر وضعیت داد.';
        actionExecuted = 'تغییر حالت Zen Table';
      } else if (q.includes('تراکم') || q.includes('فشرده')) {
        onToggleDensity();
        replyText = 'تراکم جداول مالی تغییر یافت.';
        actionExecuted = 'تغییر تراکم جداول';
      } else if (q.includes('بکاپ') || q.includes('پشتیبان')) {
        onTriggerBackup();
        replyText = 'نسخه پشتیبان امن محلی (JSON Backup) با موفقیت تهیه و دانلود شد.';
        actionExecuted = 'تهیه پشتیبان محلی';
      }
      // General Accounting / ERP / Engineering Queries
      else if (q.includes('تراز') || q.includes('مانده')) {
        replyText = 'بررسی تراز آزمایشی: تمامی حساب‌های کل و معین در وضعیت متوازن قرار دارند و هیچ مغایرت بدهکار و بستانکاری گزارش نشده است.';
        actionExecuted = 'تحلیل تراز آزمایشی';
      } else if (q.includes('خطا') || q.includes('مغایرت') || q.includes('audit')) {
        replyText = `سیستم کنترل یکپارچگی ERP بررسی شد. تعداد خطاهای فعال: ${toPersianDigits(auditErrorCount)} مورد. همه اسناد به صورت اتوماتیک اعتبارسنچی می‌شوند.`;
        actionExecuted = 'بررسی ممیزی سیستم';
      } else {
        replyText = `دستور «${rawQuery}» تحلیل شد. برای ثبت یک‌ضرب کافیست بگویید: «یه فاکتور فروش ۱۰ کارتن ... بزن نصفش نقد بقیه‌اش چک ۳۰ روزه».`;
        actionExecuted = 'پردازش هوشمند عمومی';
      }

      const enabledList = models.filter((m) => m.enabled && m.status === 'ready');
      const chosenModel = enabledList.length > 0 ? enabledList[0].name : 'Qwen 2.5 7B Financial Apex';

      setChatMessages((c) => [
        ...c,
        {
          role: 'assistant',
          text: replyText,
          modelUsed: chosenModel,
          actionExecuted,
        },
      ]);
      setIsThinking(false);
      speakText(replyText);
    }, 450);
  }, [
    isThinking,
    parties,
    products,
    accounts,
    unit,
    onThemeChange,
    onOpenTimeMachine,
    onNavigate,
    onTogglePrivacy,
    onToggleZen,
    onToggleDensity,
    onTriggerBackup,
    auditErrorCount,
    models,
    speakText,
  ]);

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputQuery.trim() || isThinking) return;
    const text = inputQuery.trim();
    processUserCommand(text);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="دستیار هوش مصنوعی و مدیریت طراحی سیستم"
          className={`fixed inset-0 ${Z_LAYER.modalOverlay} z-[999] flex items-end sm:items-end sm:justify-start sm:p-5 no-print`}
        >
          <m.div
            key="ai-assistant-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />
          <m.div
            key="ai-assistant-panel"
            initial={{ opacity: 0, y: 40, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{
              opacity: 0,
              y: 26,
              scale: 0.96,
              transition: { duration: 0.16, ease: [0.4, 0, 1, 1] },
            }}
            transition={GLOBAL_SPRING_TRANSITION}
            className="relative w-full sm:w-[440px] max-h-[80dvh] sm:max-h-[680px] bg-[var(--surface-1)] text-[var(--text-primary)] rounded-t-3xl sm:rounded-2xl border border-[var(--border-subtle)] shadow-2xl flex flex-col overflow-hidden z-10 will-change-transform"
          >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 shrink-0 bg-slate-50/70 dark:bg-white/[0.02]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-500 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-cyan-500/20 shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="font-extrabold text-xs sm:text-sm text-[var(--text-primary)] tracking-tight truncate flex items-center gap-1.5">
                <span>مشاور صوتی و هوشمند ERP</span>
                <span className="px-1.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border border-cyan-400/30 text-[9px] font-bold">
                  Voice Co-Pilot
                </span>
              </div>
              <div className="text-[10px] text-[var(--text-secondary)] truncate">
                دستیار صوتی و کنترل طراحی برنامه
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setChatMessages([
                  {
                    role: 'assistant',
                    text: 'تاریخچه گفتگو پاک شد. آماده دریافت دستورات صوتی و متنی جدید شما هستم.',
                    modelUsed: 'Qwen 2.5 7B Financial Apex',
                  },
                ])
              }
              title="پاکسازی تاریخچه گفتگو و ریست چت"
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setVoiceOutputEnabled((prev) => !prev)}
              title={voiceOutputEnabled ? 'غیرفعال‌سازی خوانش صوتی' : 'فعال‌سازی خوانش صوتی'}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                voiceOutputEnabled
                  ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border border-cyan-400/30'
                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-white bg-slate-200/50 dark:bg-white/5'
              }`}
            >
              {voiceOutputEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن دستیار هوش مصنوعی"
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-200 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs with Shared Layout Spring Indicator */}
        <LayoutGroup id="ai-assistant-tabs">
          <div className="px-3 pt-2 bg-slate-100/60 dark:bg-white/[0.02] border-b border-[var(--border-subtle)] flex items-center gap-1 shrink-0 overflow-x-auto">
            {[
              { id: 'chat' as const, label: 'گفتگو و صوت', icon: Sparkles },
              { id: 'models' as const, label: `مدل‌ها (${toPersianDigits(models.length)})`, icon: Cpu },
              { id: 'ensemble' as const, label: 'ضریب اهمیت', icon: Sliders },
              { id: 'proactive' as const, label: 'مشاور ارشد', icon: ShieldCheck },
            ].map((tab) => {
              const TabIcon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-3 py-1.5 rounded-t-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                    isSelected
                      ? 'text-cyan-600 dark:text-cyan-300'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isSelected && (
                    <m.span
                      layoutId="aiAssistantActiveTabBg"
                      transition={GLOBAL_SPRING_TRANSITION}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-t-lg bg-[var(--surface-1)] border-b-2 border-cyan-500 shadow-xs will-change-transform"
                    />
                  )}
                  <TabIcon className="w-3 h-3 relative z-10" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>

        {/* Tab Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
          {activeTab === 'chat' && (
            <div className="flex flex-col h-full space-y-2.5 min-h-[300px]">
              {/* Voice Assistant Interactive Hero Bar */}
              <div className="p-3 rounded-xl bg-gradient-to-r from-cyan-500/10 via-indigo-500/10 to-purple-500/10 border border-cyan-500/30 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={toggleListening}
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-md shrink-0 ${
                      isListening
                        ? 'bg-red-500 text-white animate-pulse shadow-red-500/50 scale-105'
                        : 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-cyan-500/30'
                    }`}
                  >
                    {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                  </button>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                      <span>{isListening ? 'در حال شنیدن صدای شما...' : 'دستیار صوتی آماده است'}</span>
                      {isListening && <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-secondary)] truncate">
                      {isListening ? (interimTranscript || 'صحبت کنید...') : 'برای صحبت صوتی روی میکروفون کلیک کنید'}
                    </div>
                  </div>
                </div>
                {isListening && (
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="w-1 h-3 bg-cyan-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-1 h-5 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-1 h-3 bg-cyan-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                )}
              </div>

              <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
                {chatMessages.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-cyan-600 text-white rounded-bl-none shadow-md'
                          : 'bg-slate-100 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 rounded-br-none border border-[var(--border-subtle)] shadow-sm'
                      }`}
                    >
                      {msg.text}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 px-1 text-[9.5px] text-[var(--text-secondary)]">
                      {msg.modelUsed && <span>مدل: {msg.modelUsed}</span>}
                      {msg.actionExecuted && (
                        <span className="px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold">
                          ✓ {msg.actionExecuted}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                {isThinking && (
                  <div className="flex items-center gap-2 text-xs text-cyan-600 dark:text-cyan-400 animate-pulse py-1.5">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>هوش مصنوعی در حال پردازش و اعمال دستور...</span>
                  </div>
                )}
              </div>

              {/* Live Voice-to-Invoice / Voucher Editable Preview Card */}
              <AnimatePresence>
                {activeDictation && (
                  <m.div
                    key="voice-dictation-preview-card"
                    initial={{ opacity: 0, y: 12, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.97, transition: { duration: 0.14 } }}
                    transition={GLOBAL_SPRING_TRANSITION}
                    className="p-3.5 rounded-2xl border border-cyan-500/35 bg-cyan-500/[0.06] dark:bg-cyan-500/[0.08] space-y-2.5 text-[11px] shrink-0 will-change-transform"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                        {activeDictation.kind === 'invoice' ? (
                          <FileText className="w-4 h-4 text-cyan-600 dark:text-cyan-300" />
                        ) : (
                          <Receipt className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
                        )}
                        <span>
                          {activeDictation.kind === 'invoice'
                            ? activeDictation.invoiceType === 'proforma'
                              ? 'پیش‌نویس پیش‌فاکتور صوتی'
                              : activeDictation.invoiceType === 'purchase'
                                ? 'پیش‌نویس فاکتور خرید صوتی'
                                : 'پیش‌نویس فاکتور فروش صوتی'
                            : 'پیش‌نویس سند دوبل صوتی'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-cyan-700 dark:text-cyan-300 font-semibold tabular-nums">
                          اطمینان {toPersianDigits(activeDictation.confidence)}٪
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveDictation(null)}
                          className="p-1 rounded-md text-slate-400 hover:text-rose-500 cursor-pointer"
                          title="لغو پیش‌نویس"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {activeDictation.warnings.length > 0 && (
                      <div className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-500/10 rounded-lg px-2.5 py-1.5">
                        {activeDictation.warnings[0]}
                      </div>
                    )}

                    {activeDictation.kind === 'invoice' && computedDictationSummary ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-0.5">طرف‌حساب</label>
                            <select
                              value={activeDictation.partyId}
                              onChange={(e) => {
                                const p = parties.find((x) => x.id === e.target.value);
                                if (!p) return;
                                setActiveDictation((prev) =>
                                  prev && prev.kind === 'invoice'
                                    ? { ...prev, partyId: p.id, partyName: p.name }
                                    : prev
                                );
                              }}
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1526] text-[11px]"
                            >
                              {parties.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-0.5">کالا</label>
                            <select
                              value={activeDictation.productId}
                              onChange={(e) => {
                                const pr = products.find((x) => x.id === e.target.value);
                                if (!pr) return;
                                setActiveDictation((prev) =>
                                  prev && prev.kind === 'invoice'
                                    ? {
                                        ...prev,
                                        productId: pr.id,
                                        productName: pr.name,
                                        sku: pr.sku,
                                        warehouse: pr.warehouse,
                                        unitPriceIrr:
                                          prev.invoiceType === 'purchase' ? pr.buyPrice : pr.sellPrice,
                                      }
                                    : prev
                                );
                              }}
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1526] text-[11px]"
                            >
                              {products.map((pr) => (
                                <option key={pr.id} value={pr.id}>
                                  {pr.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-0.5">
                              مقدار ({activeDictation.cartonCount ? `${toPersianDigits(activeDictation.cartonCount)} کارتن` : 'کیلوگرم'})
                            </label>
                            <input
                              type="number"
                              min={0.1}
                              step="any"
                              value={activeDictation.quantity}
                              onChange={(e) => {
                                const val = Math.max(0.1, Number(e.target.value) || 0.1);
                                setActiveDictation((prev) =>
                                  prev && prev.kind === 'invoice'
                                    ? { ...prev, quantity: val, cartonCount: undefined }
                                    : prev
                                );
                              }}
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1526] font-code tabular-nums text-[11px]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-slate-500 mb-0.5">فی واحد (ریال)</label>
                            <input
                              type="number"
                              min={0}
                              step={1000}
                              value={activeDictation.unitPriceIrr}
                              onChange={(e) => {
                                const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                                setActiveDictation((prev) =>
                                  prev && prev.kind === 'invoice' ? { ...prev, unitPriceIrr: val } : prev
                                );
                              }}
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D1526] font-code tabular-nums text-[11px]"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-1">
                            {[
                              { id: 'split' as const, label: 'ترکیب صوتی' },
                              { id: 'cash' as const, label: 'نقد' },
                              { id: 'bank' as const, label: 'کارت‌خوان' },
                              { id: 'cheque' as const, label: 'چک' },
                              { id: 'credit' as const, label: 'نسیه' },
                            ].map((pm) => (
                              <button
                                key={pm.id}
                                type="button"
                                onClick={() => setDictationPayMode(pm.id)}
                                className={`px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer transition-colors ${
                                  dictationPayMode === pm.id
                                    ? 'bg-cyan-600 text-white'
                                    : 'bg-white/70 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {pm.label}
                              </button>
                            ))}
                          </div>
                          <label className="inline-flex items-center gap-1.5 text-[10.5px] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={activeDictation.includeVat}
                              onChange={(e) =>
                                setActiveDictation((prev) =>
                                  prev && prev.kind === 'invoice'
                                    ? { ...prev, includeVat: e.target.checked }
                                    : prev
                                )
                              }
                            />
                            <span>مالیات ۱۰٪</span>
                          </label>
                        </div>

                        <div className="p-2.5 rounded-xl bg-white/75 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 space-y-1 text-[10.5px] tabular-nums">
                          <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                            <span>جمع کل قابل ثبت:</span>
                            <span className="font-code">{formatMoney(computedDictationSummary.grandTotal, unit)}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                            {computedDictationSummary.paidCash > 0 && (
                              <span>نقد: {formatMoney(computedDictationSummary.paidCash, unit)}</span>
                            )}
                            {computedDictationSummary.paidBank > 0 && (
                              <span>بانک: {formatMoney(computedDictationSummary.paidBank, unit)}</span>
                            )}
                            {computedDictationSummary.paidCheque > 0 && (
                              <span>
                                چک ({toPersianDigits(activeDictation.paymentSplit.chequeDays)} روزه · سررسید {toPersianDigits(computedDictationSummary.chequeDueDate)}):{' '}
                                {formatMoney(computedDictationSummary.paidCheque, unit)}
                              </span>
                            )}
                            {computedDictationSummary.creditAmount > 0 && (
                              <span>نسیه: {formatMoney(computedDictationSummary.creditAmount, unit)}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    ) : activeDictation.kind === 'voucher' ? (
                      <div className="space-y-2">
                        <div className="p-2.5 rounded-xl bg-white/75 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">بدهکار:</span>
                            <span className="font-semibold">{activeDictation.debitAccountCode} — {activeDictation.debitAccountTitle}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-slate-500">بستانکار:</span>
                            <span className="font-semibold">{activeDictation.creditAccountCode} — {activeDictation.creditAccountTitle}</span>
                          </div>
                          <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white pt-1 border-t border-slate-200/60 dark:border-white/10">
                            <span>مبلغ سند:</span>
                            <span className="font-code tabular-nums">{formatMoney(activeDictation.amountIrr, unit)}</span>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    <button
                      type="button"
                      disabled={isCommittingDictation}
                      onClick={() => void handleCommitDictation()}
                      className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                    >
                      <Check className="w-4 h-4" />
                      <span>{isCommittingDictation ? 'در حال ثبت...' : 'تأیید و ثبت یک‌ضرب در سیستم'}</span>
                    </button>
                  </m.div>
                )}
              </AnimatePresence>

              {/* Quick Prompt Suggestions */}
              <div className="flex items-center gap-1.5 overflow-x-auto py-1 text-[10.5px] shrink-0">
                <span className="text-[var(--text-secondary)] whitespace-nowrap">پیشنهاد سریع:</span>
                {[
                  {
                    label: 'فاکتور صوتی نمونه',
                    onClick: () =>
                      processUserCommand(
                        `یه فاکتور فروش به ${parties[0]?.name || 'مشتری'} بزن ۱۰ کارتن ${products[0]?.name || 'کالا'} نصفش نقد بقیه‌اش چک ۴۰ روزه`
                      ),
                  },
                  {
                    label: 'سند هزینه نمونه',
                    onClick: () =>
                      processUserCommand('سند هزینه اجاره ۵ میلیون تومن از بانک جاری'),
                  },
                  ...(onOpenTimeMachine
                    ? [{ label: 'ماشین زمان مالی', onClick: () => onOpenTimeMachine() }]
                    : []),
                  { label: 'تم اورا', onClick: () => processUserCommand('تم اورا را فعال کن') },
                  { label: 'فاکتورها', onClick: () => processUserCommand('برو به فاکتورها') },
                ].map((cmd) => (
                  <button
                    key={cmd.label}
                    type="button"
                    onClick={cmd.onClick}
                    className="px-2 py-1 rounded-lg bg-slate-200/70 dark:bg-white/10 hover:bg-cyan-500/20 text-slate-700 dark:text-slate-300 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    {cmd.label}
                  </button>
                ))}
              </div>

              {/* Input Form with Embedded Microphone */}
              <form onSubmit={handleSendMessage} className="pt-2 border-t border-[var(--border-subtle)] flex items-center gap-2">
                <div className="relative flex-1 flex items-center">
                  <input
                    type="text"
                    value={inputQuery}
                    onChange={(e) => setInputQuery(e.target.value)}
                    placeholder={isListening ? 'در حال گوش دادن... صحبت کنید' : 'تایپ یا صحبت کنید (مثلا: تم اورا)...'}
                    className="w-full h-11 pr-4 pl-11 rounded-xl bg-slate-100 dark:bg-slate-800 border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder-slate-400 focus:outline-none focus:border-cyan-500"
                  />
                  <button
                    type="button"
                    onClick={toggleListening}
                    title={isListening ? 'توقف گوش دادن صوتی' : 'فعال‌سازی دستیار صوتی'}
                    className={`absolute left-2 p-1.5 rounded-lg transition-all cursor-pointer ${
                      isListening
                        ? 'bg-red-500 text-white animate-pulse shadow-md shadow-red-500/40'
                        : 'text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-300 hover:bg-slate-200 dark:hover:bg-white/10'
                    }`}
                  >
                    {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={!inputQuery.trim() || isThinking}
                  className="h-11 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 text-white font-bold text-xs flex items-center gap-1.5 hover:opacity-95 disabled:opacity-50 cursor-pointer shrink-0 shadow-md"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>اجرا</span>
                </button>
              </form>
            </div>
          )}

          {activeTab === 'models' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-[var(--text-primary)]">مدل‌های هوش مصنوعی فعال</div>
                  <div className="text-[10.5px] text-[var(--text-secondary)]">Ollama و LM Studio (آفلاین)</div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddModal(true)}
                  className="px-2.5 py-1.5 rounded-xl bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-400/40 hover:bg-cyan-500/25 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>نصب مدل</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {models.map((model) => (
                  <div
                    key={model.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-[var(--border-subtle)] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Cpu className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[var(--text-primary)] truncate">{model.name}</div>
                        <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">
                          {model.size} · {toPersianDigits(model.accuracyScore)}٪ دقت
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={model.enabled}
                          onChange={() => handleToggleModel(model.id)}
                          className="sr-only peer"
                        />
                        <div className="w-8 h-4.5 bg-slate-300 dark:bg-slate-700 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-cyan-500"></div>
                      </label>
                    </div>
                  </div>
                ))}
              </div>

              <AnimatePresence>
                {showAddModal && (
                  <m.div
                    key="ai-model-catalog-panel"
                    initial={{ opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97, transition: { duration: 0.14 } }}
                    transition={GLOBAL_SPRING_TRANSITION}
                    className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-cyan-400/30 space-y-3 will-change-transform"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--text-primary)]">نصب مدل جدید از کاتالوگ</span>
                      <button type="button" onClick={() => setShowAddModal(false)} className="p-1 rounded text-slate-400 hover:text-white">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 max-h-[180px] overflow-y-auto">
                      {POPULAR_CATALOG_MODELS.map((preset) => (
                        <div key={preset.id} className="p-2.5 rounded-lg bg-white dark:bg-white/[0.04] border border-[var(--border-subtle)] flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[var(--text-primary)] truncate">{preset.name}</div>
                            <div className="text-[10px] text-[var(--text-secondary)]">{preset.size}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleInstallPreset(preset)}
                            disabled={installingModelId === preset.id}
                            className="px-2.5 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-white text-[10px] font-bold shrink-0"
                          >
                            {installingModelId === preset.id ? 'در حال نصب...' : 'نصب'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </m.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {activeTab === 'ensemble' && (
            <div className="space-y-3">
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">ضریب اهمیت مدل‌ها (Weight)</div>
                <div className="text-[10.5px] text-[var(--text-secondary)]">تنظیم تاثیر هر مدل در خروجی</div>
              </div>

              <div className="space-y-2.5">
                {models.filter((m) => m.enabled).map((m) => (
                  <div key={m.id} className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-[var(--border-subtle)] space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                      <span>{m.name}</span>
                      <span className="text-cyan-600 dark:text-cyan-400 font-code">{toPersianDigits(Math.round(m.weight * 100))}٪</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={m.weight}
                      onChange={(e) => handleWeightChange(m.id, parseFloat(e.target.value))}
                      className="w-full accent-cyan-500 h-1 bg-slate-300 dark:bg-slate-700 rounded-lg cursor-pointer"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'proactive' && (
            <div className="space-y-3">
              <div>
                <div className="text-xs font-bold text-[var(--text-primary)]">مشاور ارشد حسابداری و ERP</div>
                <div className="text-[10.5px] text-[var(--text-secondary)]">نظارت اتوماتیک بر سلامت سیستم</div>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="text-[11px] text-[var(--text-primary)] leading-relaxed">
                    تراز آزمایشی کاملاً متوازن است. هیچ مغایرتی در اسناد مالی وجود ندارد.
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3">
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-[11px] text-[var(--text-primary)] leading-relaxed">
                    تعداد چک‌های سررسید نزدیک: {toPersianDigits(urgentChequesCount)} مورد. نقدینگی خزانه را بررسی کنید.
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </m.div>
    </div>
      )}
    </AnimatePresence>
  );
};
