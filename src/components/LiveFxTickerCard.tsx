import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  Globe,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useAccounting } from '../context/AccountingContext';
import { formatMoney, toPersianDigits, getTodayShamsi } from '../shared/format';
import {
  buildLocalFxResponseFromRates,
  detectOptionalBackendServer,
  FX_BUILTIN_CURRENCY_META,
  isJsonHttpResponse,
} from '../lib/staticRuntimeGuard';
import { ActiveModule } from '../types/accounting';
import { SearchableSelect } from './ui/SearchableSelect';

export interface LiveFxItem {
  code: string;
  name: string;
  symbol: string;
  priceIrr: number;
  highIrr?: number;
  lowIrr?: number;
  changeIrr: number;
  changePercent: number;
  direction: 'up' | 'down' | 'flat';
  updatedTime: string;
}

interface LiveFxResponse {
  fetchedAt: number;
  source: string;
  sourceUrl: string;
  items: LiveFxItem[];
  cached?: boolean;
  stale?: boolean;
  localOnly?: boolean;
}

export type FxSourceEngine =
  | 'chand_app'
  | 'tgju'
  | 'alanchand'
  | 'nerkhara'
  | 'chand'
  | 'netarz'
  | 'local_ledger';

export interface FxSourceDefinition {
  id: string;
  label: string;
  subtitle?: string;
  url?: string;
  engine: FxSourceEngine;
  builtIn?: boolean;
}

export interface FxCurrencyUnitPref {
  code: string;
  name: string;
  symbol: string;
}

export interface LiveFxTickerCardProps {
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
  dragControls?: React.ReactNode;
  customTitle?: string;
  toneClassName?: string;
  onCustomizeCard?: () => void;
}

const DEFAULT_CURRENCY_CODES = ['USD', 'EUR', 'AED', 'USDT'] as const;

const CACHED_FX_STORAGE_KEY = 'holoo_apex_cached_live_fx_v2';
const FX_SOURCE_STORAGE_KEY = 'holoo_apex_live_fx_source_v1';
const FX_SOURCES_LIST_KEY = 'holoo_apex_fx_sources_v2';
const FX_UNITS_STORAGE_KEY = 'holoo_apex_fx_units_v2';

const DEFAULT_FX_SOURCES: FxSourceDefinition[] = [
  {
    id: 'chand_app',
    label: 'Chand.app (چند)',
    subtitle: 'بروزرسانی آنلاین از چند',
    url: 'https://chand.app',
    engine: 'chand_app',
    builtIn: true,
  },
  {
    id: 'tgju',
    label: 'TGJU (شبکه اطلاع‌رسانی طلا و ارز)',
    subtitle: 'مرجع رسمی نرخ‌های بازار',
    url: 'https://www.tgju.org',
    engine: 'tgju',
    builtIn: true,
  },
  {
    id: 'alanchand',
    label: 'AlanChand (الان چند)',
    subtitle: 'مرجع نرخ لحظه‌ای بازار آزاد',
    url: 'https://alanchand.com/currencies-price',
    engine: 'alanchand',
    builtIn: true,
  },
  {
    id: 'nerkhara',
    label: 'Nerkhara (نرخ‌حرا)',
    subtitle: 'منبع تخصصی نرخ آزاد',
    engine: 'nerkhara',
    builtIn: true,
  },
  {
    id: 'chand',
    label: 'Chand (چند دات‌کام)',
    subtitle: 'مرجع نرخ ارز و طلا',
    engine: 'chand',
    builtIn: true,
  },
  {
    id: 'netarz',
    label: 'نِت‌اَرز (Netarz)',
    subtitle: 'منبع نرخ ارز آزاد',
    engine: 'netarz',
    builtIn: true,
  },
];

function createDefaultUnits(): FxCurrencyUnitPref[] {
  return DEFAULT_CURRENCY_CODES.map((code) => ({
    code,
    name: FX_BUILTIN_CURRENCY_META[code]?.name || code,
    symbol: FX_BUILTIN_CURRENCY_META[code]?.symbol || code,
  }));
}

function loadFxUnits(): FxCurrencyUnitPref[] {
  try {
    const raw = localStorage.getItem(FX_UNITS_STORAGE_KEY);
    if (!raw) return createDefaultUnits();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return createDefaultUnits();
    const seen = new Set<string>();
    const clean: FxCurrencyUnitPref[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const code = String((item as FxCurrencyUnitPref).code || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '')
        .slice(0, 10);
      if (!code || code === 'IRR' || seen.has(code)) continue;
      seen.add(code);
      const builtin = FX_BUILTIN_CURRENCY_META[code];
      clean.push({
        code,
        name: String((item as FxCurrencyUnitPref).name || builtin?.name || code).trim() || code,
        symbol: String((item as FxCurrencyUnitPref).symbol || builtin?.symbol || code).trim() || code,
      });
    }
    return clean;
  } catch {
    return createDefaultUnits();
  }
}

function saveFxUnits(units: FxCurrencyUnitPref[]) {
  try {
    localStorage.setItem(FX_UNITS_STORAGE_KEY, JSON.stringify(units));
  } catch {
    // ignore storage limits
  }
}

function isValidEngine(v: unknown): v is FxSourceEngine {
  return (
    v === 'chand_app' ||
    v === 'tgju' ||
    v === 'alanchand' ||
    v === 'nerkhara' ||
    v === 'chand' ||
    v === 'netarz' ||
    v === 'local_ledger'
  );
}

function loadFxSources(): FxSourceDefinition[] {
  try {
    const raw = localStorage.getItem(FX_SOURCES_LIST_KEY);
    if (!raw) return DEFAULT_FX_SOURCES.map((s) => ({ ...s }));
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_FX_SOURCES.map((s) => ({ ...s }));
    const seen = new Set<string>();
    const clean: FxSourceDefinition[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as FxSourceDefinition;
      const id = String(rec.id || '').trim().slice(0, 60);
      const label = String(rec.label || '').trim().slice(0, 80);
      if (!id || !label || seen.has(id)) continue;
      seen.add(id);
      clean.push({
        id,
        label,
        subtitle: typeof rec.subtitle === 'string' ? rec.subtitle.trim().slice(0, 120) : undefined,
        url: typeof rec.url === 'string' && /^https?:\/\//i.test(rec.url.trim()) ? rec.url.trim() : undefined,
        engine: isValidEngine(rec.engine) ? rec.engine : 'tgju',
        builtIn: Boolean(rec.builtIn),
      });
    }
    return clean;
  } catch {
    return DEFAULT_FX_SOURCES.map((s) => ({ ...s }));
  }
}

function saveFxSources(sources: FxSourceDefinition[]) {
  try {
    localStorage.setItem(FX_SOURCES_LIST_KEY, JSON.stringify(sources));
  } catch {
    // ignore storage errors
  }
}

function loadSelectedFxSource(availableSources: FxSourceDefinition[]): string {
  try {
    const saved = localStorage.getItem(FX_SOURCE_STORAGE_KEY);
    if (saved && availableSources.some((s) => s.id === saved)) return saved;
  } catch {
    // ignore
  }
  return availableSources[0]?.id || '';
}

interface CachedLiveFxPayload extends LiveFxResponse {
  savedShamsiDate?: string;
}

function loadCachedFx(sourceKey: string): CachedLiveFxPayload | null {
  if (!sourceKey) return null;
  try {
    const raw = localStorage.getItem(`${CACHED_FX_STORAGE_KEY}_${sourceKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedLiveFxPayload;
    return Array.isArray(parsed?.items) && parsed.items.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function saveCachedFx(payload: LiveFxResponse, sourceKey: string): CachedLiveFxPayload {
  const enriched: CachedLiveFxPayload = {
    ...payload,
    savedShamsiDate: getTodayShamsi(),
  };
  if (sourceKey) {
    try {
      localStorage.setItem(`${CACHED_FX_STORAGE_KEY}_${sourceKey}`, JSON.stringify(enriched));
    } catch {
      // ignore storage quota issue
    }
  }
  return enriched;
}

const ENGINE_LABELS: Record<FxSourceEngine, string> = {
  chand_app: 'Chand.app',
  tgju: 'TGJU (شبکه طلا و ارز)',
  alanchand: 'AlanChand (الان چند)',
  nerkhara: 'Nerkhara',
  chand: 'Chand',
  netarz: 'نِت‌اَرز',
  local_ledger: 'دفتر نرخ محلی دستگاه',
};

export const LiveFxTickerCard: React.FC<LiveFxTickerCardProps> = ({
  onNavigate,
  dragControls,
  customTitle,
  toneClassName = '',
  onCustomizeCard,
}) => {
  const {
    profile,
    currencies,
    exchangeRates,
    addCurrency,
    upsertExchangeRate,
    showToast,
    logActivity,
  } = useAccounting();

  const [currencyUnits, setCurrencyUnits] = useState<FxCurrencyUnitPref[]>(() => loadFxUnits());
  const [sources, setSources] = useState<FxSourceDefinition[]>(() => loadFxSources());
  const [sourceId, setSourceId] = useState<string>(() => loadSelectedFxSource(loadFxSources()));

  const activeSourceDef = useMemo(
    () => sources.find((s) => s.id === sourceId) || sources[0] || null,
    [sources, sourceId]
  );

  const [showUnitsManager, setShowUnitsManager] = useState(false);
  const [showSourcesManager, setShowSourcesManager] = useState(false);

  // Add-unit inline form state
  const [newUnitCode, setNewUnitCode] = useState('');
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitSymbol, setNewUnitSymbol] = useState('');
  const [newUnitInitialRate, setNewUnitInitialRate] = useState('');

  // Add-source inline form state
  const [newSourceLabel, setNewSourceLabel] = useState('');
  const [newSourceSubtitle, setNewSourceSubtitle] = useState('');
  const [newSourceUrl, setNewSourceUrl] = useState('');
  const [newSourceEngine, setNewSourceEngine] = useState<FxSourceEngine>('tgju');

  const unitCodes = useMemo(() => currencyUnits.map((u) => u.code), [currencyUnits]);

  const [data, setData] = useState<CachedLiveFxPayload | null>(() => {
    const initSources = loadFxSources();
    const initSource = loadSelectedFxSource(initSources);
    const engine = initSources.find((s) => s.id === initSource)?.engine || 'chand_app';
    const cached = loadCachedFx(engine);
    if (cached) return cached;
    const local = buildLocalFxResponseFromRates(
      exchangeRates,
      currencies,
      currencyUnits.map((u) => u.code)
    );
    return local.items.length > 0 ? local : null;
  });

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingToErp, setSyncingToErp] = useState(false);
  const [isOfflineFallback, setIsOfflineFallback] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPulsing, setIsPulsing] = useState(false);
  const prevFetchedAtRef = useRef<number | undefined>(data?.fetchedAt);

  useEffect(() => {
    if (data?.fetchedAt && data.fetchedAt !== prevFetchedAtRef.current) {
      if (prevFetchedAtRef.current !== undefined) {
        setIsPulsing(true);
        const t = setTimeout(() => setIsPulsing(false), 1600);
        return () => clearTimeout(t);
      }
      prevFetchedAtRef.current = data.fetchedAt;
    }
  }, [data?.fetchedAt]);

  const workerBackoffRef = useRef(false);

  const fetchRates = useCallback(
    async (
      force = false,
      targetSource: FxSourceDefinition | null = activeSourceDef,
      codesOverride: string[] = unitCodes
    ) => {
      const requestedCodes = codesOverride.length > 0 ? codesOverride : [...DEFAULT_CURRENCY_CODES];
      const localLedgerPayload = buildLocalFxResponseFromRates(
        exchangeRates,
        currencies,
        requestedCodes
      );

      if (!targetSource || targetSource.engine === 'local_ledger') {
        setData({
          ...localLedgerPayload,
          source: targetSource?.label || localLedgerPayload.source,
          sourceUrl: targetSource?.url || '',
        });
        setIsOfflineFallback(true);
        setError(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const engineKey = targetSource.engine;
      const cached = loadCachedFx(engineKey);
      const localFallback =
        cached && cached.items.length > 0 ? cached : localLedgerPayload;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setData(localFallback);
        setIsOfflineFallback(true);
        setError(null);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      if (!force && workerBackoffRef.current) {
        return;
      }

      try {
        setLoading(true);
        if (force) setRefreshing(true);
        setError(null);
        const hasBackend = await detectOptionalBackendServer();
        if (!hasBackend) {
          workerBackoffRef.current = true;
          setData(localFallback);
          setIsOfflineFallback(true);
          return;
        }
        const params = new URLSearchParams({
          source: engineKey,
          codes: requestedCodes.join(','),
        });
        if (force) params.set('refresh', '1');
        const res = await fetch(`/api/live-fx?${params.toString()}`, {
          method: 'GET',
          cache: force ? 'no-store' : 'default',
        });
        if (!isJsonHttpResponse(res)) {
          throw new Error('پاسخ منبع نرخ ارز معتبر نیست.');
        }
        const json = (await res.json()) as LiveFxResponse & { error?: string };
        if (!res.ok) {
          throw new Error(json.error || 'دریافت نرخ از منبع انتخاب‌شده ناموفق بود.');
        }
        if (Array.isArray(json.items) && json.items.length > 0) {
          workerBackoffRef.current = false;
          const branded: LiveFxResponse = {
            ...json,
            source: targetSource.label || json.source,
            sourceUrl: targetSource.url || json.sourceUrl,
          };
          setData(saveCachedFx(branded, engineKey));
          setIsOfflineFallback(false);
        } else {
          setData(localFallback);
          setIsOfflineFallback(true);
        }
      } catch (caught) {
        workerBackoffRef.current = true;
        setData(localFallback);
        setIsOfflineFallback(true);
        setError(
          caught instanceof Error
            ? caught.message
            : 'دریافت نرخ از منبع انتخاب‌شده ناموفق بود.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeSourceDef, currencies, exchangeRates, unitCodes]
  );

  const handleSourceChange = (nextId: string) => {
    setSourceId(nextId);
    workerBackoffRef.current = false;
    setError(null);
    try {
      localStorage.setItem(FX_SOURCE_STORAGE_KEY, nextId);
    } catch {
      // ignore storage errors
    }
    const targetDef = sources.find((s) => s.id === nextId) || null;
    if (targetDef) {
      const cached = loadCachedFx(targetDef.engine);
      const local = buildLocalFxResponseFromRates(exchangeRates, currencies, unitCodes);
      setData(cached || (local.items.length > 0 ? local : null));
      setIsOfflineFallback(true);
      void fetchRates(true, targetDef, unitCodes);
    } else {
      setData(null);
    }
  };

  useEffect(() => {
    void fetchRates(false, activeSourceDef, unitCodes);
    const onOnline = () => {
      workerBackoffRef.current = false;
      void fetchRates(false, activeSourceDef, unitCodes);
    };
    window.addEventListener('online', onOnline);
    const timer = window.setInterval(() => {
      void fetchRates(false, activeSourceDef, unitCodes);
    }, 180_000);
    return () => {
      window.removeEventListener('online', onOnline);
      window.clearInterval(timer);
    };
  }, [fetchRates, activeSourceDef, unitCodes]);

  // Merge API/cached prices with local ledger rates for any custom units not in API payload
  const displayedItems = useMemo(() => {
    const localLedger = buildLocalFxResponseFromRates(
      exchangeRates,
      currencies,
      unitCodes
    );
    const remoteMap = new Map<string, LiveFxItem>();
    for (const item of data?.items || []) {
      remoteMap.set(item.code.toUpperCase(), item);
    }
    const localMap = new Map<string, LiveFxItem>();
    for (const item of localLedger.items) {
      localMap.set(item.code.toUpperCase(), item);
    }

    const usdFallbackRef = remoteMap.get('USD') || localMap.get('USD');

    return currencyUnits.map((pref) => {
      const code = pref.code.toUpperCase();
      const matched = remoteMap.get(code) || localMap.get(code);
      if (matched) {
        return {
          ...matched,
          name: pref.name || matched.name,
          symbol: pref.symbol || matched.symbol,
          hasLivePrice: true,
        };
      }
      if (code === 'USDT' && usdFallbackRef && usdFallbackRef.priceIrr > 0) {
        return {
          code,
          name: pref.name || 'تتر (USD Tether)',
          symbol: pref.symbol || '₮',
          priceIrr: Math.round(usdFallbackRef.priceIrr * 1.005),
          changeIrr: usdFallbackRef.changeIrr,
          changePercent: usdFallbackRef.changePercent,
          direction: usdFallbackRef.direction,
          updatedTime: usdFallbackRef.updatedTime,
          hasLivePrice: true,
        };
      }
      return {
        code,
        name: pref.name,
        symbol: pref.symbol,
        priceIrr: 0,
        changeIrr: 0,
        changePercent: 0,
        direction: 'flat' as const,
        updatedTime: '',
        hasLivePrice: false,
      };
    });
  }, [currencyUnits, currencies, data?.items, exchangeRates, unitCodes]);

  const handleToggleCurrencyUnit = (unitDef: FxCurrencyUnitPref) => {
    const code = unitDef.code.toUpperCase();
    const exists = currencyUnits.some((u) => u.code === code);
    const next = exists
      ? currencyUnits.filter((u) => u.code !== code)
      : [...currencyUnits, unitDef];
    setCurrencyUnits(next);
    saveFxUnits(next);
    if (!exists) {
      void fetchRates(true, activeSourceDef, next.map((u) => u.code));
    }
  };

  const handleMoveUnitStep = (code: string, dir: 'prev' | 'next') => {
    const idx = currencyUnits.findIndex((u) => u.code === code);
    if (idx === -1) return;
    const targetIdx = dir === 'prev' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= currencyUnits.length) return;
    const next = [...currencyUnits];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setCurrencyUnits(next);
    saveFxUnits(next);
  };

  const handleResetDefaultUnits = () => {
    const def = createDefaultUnits();
    setCurrencyUnits(def);
    saveFxUnits(def);
    void fetchRates(true, activeSourceDef, def.map((u) => u.code));
    showToast('واحدهای ارز کارت به ۴ ارز پیش‌فرض بازگردانی شد.');
  };

  const handleAddCustomUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newUnitCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 10);
    if (cleanCode.length < 2 || cleanCode === 'IRR') {
      showToast('لطفاً کد استاندارد ۲ تا ۱۰ حرفی ارز (مثلاً GBP، TRY یا BHD) وارد کنید.', 'warning');
      return;
    }
    const builtin = FX_BUILTIN_CURRENCY_META[cleanCode];
    const cleanName = (newUnitName.trim() || builtin?.name || cleanCode).slice(0, 60);
    const cleanSymbol = (newUnitSymbol.trim() || builtin?.symbol || cleanCode).slice(0, 12);
    const rateNum = Number(newUnitInitialRate.replace(/,/g, '').trim());

    if (!currencyUnits.some((u) => u.code === cleanCode)) {
      const next = [...currencyUnits, { code: cleanCode, name: cleanName, symbol: cleanSymbol }];
      setCurrencyUnits(next);
      saveFxUnits(next);
      void fetchRates(true, activeSourceDef, next.map((u) => u.code));
    }

    if (Number.isFinite(rateNum) && rateNum > 0) {
      const alreadyDefined = currencies.some((c) => c.code.toUpperCase() === cleanCode);
      if (!alreadyDefined) {
        await addCurrency({
          code: cleanCode,
          name: cleanName,
          symbol: cleanSymbol,
          decimalPlaces: 2,
          defaultRateToIrr: Math.round(rateNum),
          active: true,
        });
      } else {
        await upsertExchangeRate({
          currencyCode: cleanCode,
          date: getTodayShamsi(),
          rateToIrr: Math.round(rateNum),
          rateType: 'market',
          notes: 'ثبت مستقیم از کارت ارز داشبورد',
        });
      }
    }

    setNewUnitCode('');
    setNewUnitName('');
    setNewUnitSymbol('');
    setNewUnitInitialRate('');
    showToast(`واحد ارز «${cleanName} (${cleanCode})» به تابلوی داشبورد اضافه شد.`, 'success');
  };

  const handleAddCustomSource = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = newSourceLabel.trim().slice(0, 80);
    if (!cleanLabel) {
      showToast('نام منبع نرخ ارز را وارد کنید.', 'warning');
      return;
    }
    const cleanUrl = newSourceUrl.trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
      showToast('آدرس مرجع منبع باید با https:// یا http:// شروع شود.', 'warning');
      return;
    }
    const newId = `custom_${Date.now().toString(36)}`;
    const created: FxSourceDefinition = {
      id: newId,
      label: cleanLabel,
      subtitle: newSourceSubtitle.trim().slice(0, 100) || ENGINE_LABELS[newSourceEngine],
      url: cleanUrl || undefined,
      engine: newSourceEngine,
      builtIn: false,
    };
    const nextSources = [...sources, created];
    setSources(nextSources);
    saveFxSources(nextSources);
    setSourceId(newId);
    try {
      localStorage.setItem(FX_SOURCE_STORAGE_KEY, newId);
    } catch {
      // ignore
    }
    setNewSourceLabel('');
    setNewSourceSubtitle('');
    setNewSourceUrl('');
    void fetchRates(true, created, unitCodes);
    showToast(`منبع نرخ «${cleanLabel}» اضافه و فعال شد.`, 'success');
  };

  const handleDeleteSource = (targetId: string) => {
    const removed = sources.find((s) => s.id === targetId);
    const nextSources = sources.filter((s) => s.id !== targetId);
    setSources(nextSources);
    saveFxSources(nextSources);
    if (sourceId === targetId) {
      const nextActive = nextSources[0] || null;
      const nextActiveId = nextActive?.id || '';
      setSourceId(nextActiveId);
      try {
        localStorage.setItem(FX_SOURCE_STORAGE_KEY, nextActiveId);
      } catch {
        // ignore
      }
      if (nextActive) {
        void fetchRates(true, nextActive, unitCodes);
      } else {
        setData(buildLocalFxResponseFromRates(exchangeRates, currencies, unitCodes));
      }
    }
    if (removed) {
      showToast(`منبع «${removed.label}» حذف شد.`);
    }
  };

  const handleResetDefaultSources = () => {
    const def = DEFAULT_FX_SOURCES.map((s) => ({ ...s }));
    setSources(def);
    saveFxSources(def);
    setSourceId('chand_app');
    try {
      localStorage.setItem(FX_SOURCE_STORAGE_KEY, 'chand_app');
    } catch {
      // ignore
    }
    void fetchRates(true, def[0], unitCodes);
    showToast('منابع پیش‌فرض نرخ ارز بازگردانی شدند.');
  };

  const pricedItems = useMemo(
    () => displayedItems.filter((it) => it.hasLivePrice && it.priceIrr > 0),
    [displayedItems]
  );

  const handleApplyToSystem = async () => {
    if (pricedItems.length === 0) return;
    setSyncingToErp(true);
    try {
      const today = getTodayShamsi();
      for (const item of pricedItems) {
        await upsertExchangeRate({
          currencyCode: item.code,
          date: today,
          rateToIrr: item.priceIrr,
          rateType: 'market',
          notes: `همگام‌سازی خودکار از ${activeSourceDef?.label || data?.source || 'تابلوی زنده'}`,
        });
      }
      logActivity(
        'ارز و نرخ روز',
        'همگام‌سازی نرخ‌های زنده ارز در سیستم',
        `نرخ ${pricedItems.map((i) => i.name).join('، ')} در تاریخ ${today} ذخیره شد.`
      );
      showToast(`نرخ لحظه‌ای ${toPersianDigits(pricedItems.length)} ارز در تابلوی نرخ روز سیستم ثبت شد.`);
    } finally {
      setSyncingToErp(false);
    }
  };

  // Catalog of selectable currencies (17 built-in + any extra user currencies in accounting)
  const availableCurrencyCatalog = useMemo<FxCurrencyUnitPref[]>(() => {
    const map = new Map<string, FxCurrencyUnitPref>();
    for (const [code, meta] of Object.entries(FX_BUILTIN_CURRENCY_META)) {
      map.set(code, { code, name: meta.name, symbol: meta.symbol });
    }
    for (const c of currencies) {
      if (c.isBase || !c.code || c.code.toUpperCase() === 'IRR') continue;
      const code = c.code.toUpperCase();
      if (!map.has(code)) {
        map.set(code, { code, name: c.name, symbol: c.symbol });
      }
    }
    return Array.from(map.values());
  }, [currencies]);

  const unit = profile.currencyUnit;
  const canApplyToSystem = pricedItems.length > 0 && !isOfflineFallback && !data?.stale;
  const fetchedTimeLabel = data?.fetchedAt
    ? new Date(data.fetchedAt).toLocaleTimeString('fa-IR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '';

  const gridColsClass =
    displayedItems.length <= 1
      ? 'grid-cols-1'
      : displayedItems.length === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : displayedItems.length === 3
          ? 'grid-cols-1 sm:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  return (
    <section
      aria-label="تابلوی زنده قیمت روز ارز"
      className={`spatial-card apex-bento-glass relative h-full rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3 overflow-hidden ${toneClassName}`}
    >
      <div
        aria-hidden="true"
        className="apex-card-specular-beam pointer-events-none absolute inset-x-10 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-300/80 to-transparent"
      />
      <div
        aria-hidden="true"
        className="apex-card-specular-beam pointer-events-none absolute inset-x-16 -top-2 h-4 bg-gradient-to-r from-transparent via-cyan-400/55 to-transparent blur-md opacity-45 dark:opacity-65"
      />
      {/* Ultra-Clean Header matching both Mobile & Desktop References */}
      <div className="flex flex-col gap-1.5 pb-0.5">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            {dragControls}
            <h2 className="text-[13px] sm:text-sm font-extrabold text-slate-900 dark:text-white leading-snug truncate">
              {customTitle || (
                <>
                  <span className="sm:hidden">نرخ‌های زنده ارز و تتر - Live FX</span>
                  <span className="hidden sm:inline">نرخ‌های زنده ارز و تتر (Live FX)</span>
                </>
              )}
            </h2>
          </div>

          {/* Subtle Quiet Trigger (opens FX Sources, Units, Refresh & Card Customization) */}
          <button
            type="button"
            onClick={() => {
              if (showSourcesManager || showUnitsManager) {
                setShowSourcesManager(false);
                setShowUnitsManager(false);
              } else {
                setShowSourcesManager(true);
                setShowUnitsManager(false);
              }
            }}
            aria-expanded={showSourcesManager || showUnitsManager}
            title={`منبع فعال: ${activeSourceDef?.label || 'نرخ بازار آزاد'}${fetchedTimeLabel ? ` (${fetchedTimeLabel})` : ''} — کلیک برای مدیریت منابع و واحدها`}
            className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-300 transition-colors shrink-0 cursor-pointer"
          >
            نرخ بازار آزاد
          </button>
        </div>

        {(showSourcesManager || showUnitsManager) && (
          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-slate-200/70 dark:border-white/[0.07]">
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setShowSourcesManager(true);
                  setShowUnitsManager(false);
                }}
                className={`h-7 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  showSourcesManager
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-700 dark:text-cyan-200'
                    : 'bg-white/70 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/[0.09] text-slate-600 dark:text-slate-300'
                }`}
              >
                <Globe className="w-3 h-3" />
                <span>منابع</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUnitsManager(true);
                  setShowSourcesManager(false);
                }}
                className={`h-7 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  showUnitsManager
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-700 dark:text-cyan-200'
                    : 'bg-white/70 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/[0.09] text-slate-600 dark:text-slate-300'
                }`}
              >
                <Coins className="w-3 h-3" />
                <span>واحدها</span>
              </button>
            </div>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => fetchRates(true, activeSourceDef, unitCodes)}
                disabled={refreshing || !activeSourceDef}
                title="بروزرسانی نرخ‌ها"
                aria-label="بروزرسانی نرخ‌ها"
                className="h-7 w-7 rounded-lg text-slate-600 dark:text-slate-300 bg-white/70 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.09] hover:border-cyan-400/45 hover:text-cyan-600 dark:hover:text-cyan-300 disabled:opacity-45 inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
              {onCustomizeCard && (
                <button
                  type="button"
                  onClick={onCustomizeCard}
                  title="تنظیمات نمایش کارت نرخ ارز"
                  aria-label="تنظیمات نمایش کارت نرخ ارز"
                  className="inline-flex h-7 w-7 rounded-lg text-slate-500 dark:text-slate-300 bg-white/70 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.09] hover:border-cyan-400/45 items-center justify-center transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {(error || isOfflineFallback) && (
              <div className="w-full text-[10.5px] text-amber-700 dark:text-amber-300/90 tabular-nums truncate">
                {error
                  ? error
                  : `نرخ دفتر محلی / آخرین نرخ ذخیره${data?.savedShamsiDate ? ` (${toPersianDigits(data.savedShamsiDate)})` : ''}`}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Inline Currency Units Editor (Add / Remove / Reorder / Custom Currency) */}
      {showUnitsManager && (
        <div className="rounded-2xl border border-cyan-400/35 bg-slate-50/75 dark:bg-white/[0.03] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                مدیریت واحدهای ارزی کارت داشبورد
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                روی هر ارز کلیک کنید تا به تابلو اضافه یا از آن حذف شود، یا یک واحد ارزی جدید تعریف کنید.
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleResetDefaultUnits}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/[0.11] bg-white dark:bg-[#0F1626]/80 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-400 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>بازگردانی ۴ ارز پیش‌فرض</span>
              </button>
              <button
                type="button"
                onClick={() => setShowUnitsManager(false)}
                aria-label="بستن مدیریت واحدهای ارز"
                className="h-7 w-7 rounded-lg border border-slate-200 dark:border-white/[0.11] bg-white dark:bg-[#0F1626]/80 text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {currencyUnits.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                ارزهای فعال در تابلو (به ترتیب نمایش):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {currencyUnits.map((u, idx) => (
                  <div
                    key={u.code}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-cyan-500/12 border border-cyan-400/30 text-xs"
                  >
                    <span className="font-bold text-slate-900 dark:text-cyan-100">
                      {u.name}
                    </span>
                    <span className="font-code text-[10px] text-cyan-700 dark:text-cyan-300">
                      {u.code}
                    </span>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveUnitStep(u.code, 'prev')}
                      title="انتقال به راست"
                      className="px-1 text-[10px] text-slate-500 hover:text-cyan-500 disabled:opacity-30 cursor-pointer"
                    >
                      →
                    </button>
                    <button
                      type="button"
                      disabled={idx === currencyUnits.length - 1}
                      onClick={() => handleMoveUnitStep(u.code, 'next')}
                      title="انتقال به چپ"
                      className="px-1 text-[10px] text-slate-500 hover:text-cyan-500 disabled:opacity-30 cursor-pointer"
                    >
                      ←
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCurrencyUnit(u)}
                      aria-label={`حذف ${u.name}`}
                      className="text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 rounded p-0.5 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              افزودن یا حذف سریع از فهرست ارزهای استاندارد:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {availableCurrencyCatalog.map((item) => {
                const active = currencyUnits.some((u) => u.code === item.code);
                return (
                  <button
                    key={item.code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleToggleCurrencyUnit(item)}
                    className={`apex-seg-btn px-2.5 py-1 rounded-lg text-[11px] whitespace-nowrap ${
                      active ? 'apex-seg-btn--active' : ''
                    }`}
                  >
                    <span className="apex-seg-label">
                      <span>{item.name}</span>
                      <span className="font-code opacity-80">({item.code})</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={handleAddCustomUnit}
            className="pt-2 border-t border-slate-200 dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-2 items-end"
          >
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                کد ارز (انگلیسی)
              </label>
              <input
                type="text"
                value={newUnitCode}
                onChange={(e) => setNewUnitCode(e.target.value.toUpperCase())}
                placeholder="مثلاً BHD"
                maxLength={10}
                dir="ltr"
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.11] bg-white dark:bg-[#0F1626]/80 text-xs font-code text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                نام ارز
              </label>
              <input
                type="text"
                value={newUnitName}
                onChange={(e) => setNewUnitName(e.target.value)}
                placeholder="مثلاً دینار بحرین"
                maxLength={60}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.11] bg-white dark:bg-[#0F1626]/80 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                نماد
              </label>
              <input
                type="text"
                value={newUnitSymbol}
                onChange={(e) => setNewUnitSymbol(e.target.value)}
                placeholder="BD"
                maxLength={12}
                dir="ltr"
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.11] bg-white dark:bg-[#0F1626]/80 text-xs font-code text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                نرخ پایه به ریال (اختیاری)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={newUnitInitialRate}
                onChange={(e) => setNewUnitInitialRate(e.target.value)}
                placeholder="مثلاً 2350000"
                dir="ltr"
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.11] bg-white dark:bg-[#0F1626]/80 text-xs font-code text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
            </div>
            <button
              type="submit"
              className="sm:col-span-2 h-8 px-3 rounded-lg apex-obsidian-cta text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>افزودن واحد</span>
            </button>
          </form>
        </div>
      )}

      {/* Inline FX Sources Editor (Add / Delete Sources) */}
      {showSourcesManager && (
        <div className="rounded-2xl border border-cyan-400/35 bg-slate-50/75 dark:bg-white/[0.03] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                مدیریت منابع دریافت نرخ ارز
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                منابع دلخواه خود را اضافه کنید یا منابع غیرضروری را از فهرست حذف کنید.
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleResetDefaultSources}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/[0.11] bg-white dark:bg-[#0F1626]/80 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-cyan-400 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>بازگردانی منابع پیش‌فرض</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSourcesManager(false)}
                aria-label="بستن مدیریت منابع نرخ"
                className="h-7 w-7 rounded-lg border border-slate-200 dark:border-white/[0.11] bg-white dark:bg-[#0F1626]/80 text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Active Source Selector, ERP Rate Apply & Currency Ledger Shortcut */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 pb-1.5 border-b border-slate-200/70 dark:border-white/[0.08]">
            <div className="flex-1 min-w-[150px]" aria-label="انتخاب منبع نرخ ارز">
              <SearchableSelect
                value={sourceId}
                onChange={handleSourceChange}
                title="انتخاب منبع نرخ ارز"
                searchPlaceholder="جستجوی منبع نرخ..."
                options={sources.map((s) => ({
                  value: s.id,
                  label: s.label,
                  subtitle: s.subtitle || ENGINE_LABELS[s.engine],
                }))}
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleApplyToSystem}
                disabled={syncingToErp || !canApplyToSystem}
                className="apex-obsidian-cta inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-45 disabled:cursor-not-allowed rounded-lg whitespace-nowrap cursor-pointer"
              >
                <CheckCircle2 className="w-3 h-3 shrink-0" />
                <span>{syncingToErp ? 'ثبت...' : 'اعمال در سیستم'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('currencies', 'rates', 'tr-fx-reval')}
                className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 hover:underline px-1.5 whitespace-nowrap cursor-pointer"
              >
                مدیریت ارزها
              </button>
            </div>
          </div>

          {sources.length === 0 ? (
            <div className="py-3 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-white/[0.11] rounded-xl">
              همه منابع حذف شده‌اند. منبع جدید اضافه کنید یا منابع پیش‌فرض را بازگردانی کنید.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto">
              {sources.map((src) => {
                const isActive = src.id === activeSourceDef?.id;
                return (
                  <div
                    key={src.id}
                    className={`p-2 rounded-xl border flex items-center justify-between gap-2 ${
                      isActive
                        ? 'bg-cyan-500/12 border-cyan-400/40'
                        : 'bg-white dark:bg-[#0F1626]/80 border-slate-200 dark:border-white/[0.08]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSourceChange(src.id)}
                      className="min-w-0 flex-1 text-right cursor-pointer"
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {src.label}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {ENGINE_LABELS[src.engine]}
                        {src.subtitle ? ` · ${src.subtitle}` : ''}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSource(src.id)}
                      aria-label={`حذف منبع ${src.label}`}
                      title={`حذف منبع ${src.label}`}
                      className="h-7 w-7 rounded-lg border border-slate-200 dark:border-white/[0.11] text-slate-500 hover:text-rose-500 inline-flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <form
            onSubmit={handleAddCustomSource}
            className="pt-2 border-t border-slate-200 dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-2 items-end"
          >
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                نام منبع جدید
              </label>
              <input
                type="text"
                value={newSourceLabel}
                onChange={(e) => setNewSourceLabel(e.target.value)}
                placeholder="مثلاً نرخ صرافی اختصاصی"
                maxLength={80}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.11] bg-white dark:bg-[#0F1626]/80 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                موتور دریافت نرخ
              </label>
              <select
                value={newSourceEngine}
                onChange={(e) => setNewSourceEngine(e.target.value as FxSourceEngine)}
                aria-label="موتور دریافت نرخ"
                className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-white/[0.11] bg-white dark:bg-[#0D1526] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              >
                <option value="tgju">TGJU (شبکه طلا و ارز)</option>
                <option value="alanchand">AlanChand (الان چند)</option>
                <option value="chand_app">Chand.app</option>
                <option value="chand">Chand (چند دات‌کام)</option>
                <option value="netarz">نِت‌اَرز</option>
                <option value="local_ledger">دفتر نرخ محلی دستگاه</option>
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                آدرس مرجع (اختیاری)
              </label>
              <input
                type="url"
                value={newSourceUrl}
                onChange={(e) => setNewSourceUrl(e.target.value)}
                placeholder="https://..."
                dir="ltr"
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.11] bg-white dark:bg-[#0F1626]/80 text-xs font-code text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                توضیح کوتاه (اختیاری)
              </label>
              <input
                type="text"
                value={newSourceSubtitle}
                onChange={(e) => setNewSourceSubtitle(e.target.value)}
                placeholder="نرخ توافقی / بازار آزاد"
                maxLength={100}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.11] bg-white dark:bg-[#0F1626]/80 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-400/35"
              />
            </div>
            <button
              type="submit"
              className="sm:col-span-2 h-8 px-3 rounded-lg apex-obsidian-cta text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>افزودن منبع</span>
            </button>
          </form>
        </div>
      )}

      {/* Currency Rates Display (Spatial Obsidian Dual-Mode: Mobile 4-Col Strip + Desktop Split List & Glowing Trend Chart) */}
      {loading && !data ? (
        <div className={`grid ${gridColsClass} gap-2.5 pt-1`}>
          {(currencyUnits.length > 0 ? currencyUnits : createDefaultUnits()).map((c) => (
            <div key={c.code} className="h-16 rounded-xl apex-shimmer" />
          ))}
        </div>
      ) : displayedItems.length === 0 ? (
        <div className="py-6 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
          <p>هیچ واحد ارزی برای نمایش در کارت انتخاب نشده است.</p>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setShowUnitsManager(true)}
              className="apex-obsidian-cta px-3 py-1.5 rounded-lg text-white font-semibold cursor-pointer"
            >
              انتخاب واحدهای ارز
            </button>
            <button
              type="button"
              onClick={handleResetDefaultUnits}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/[0.11] bg-white dark:bg-[#0F1626]/80 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
            >
              بازگردانی پیش‌فرض
            </button>
          </div>
        </div>
      ) : (() => {
        const badgeMeta: Record<string, { label: string; isEmoji?: boolean; cls: string }> = {
          USD: { label: '🇺🇸', isEmoji: true, cls: 'bg-cyan-500/12 border-cyan-400/30' },
          EUR: { label: '🇪🇺', isEmoji: true, cls: 'bg-violet-500/12 border-violet-400/30' },
          AED: { label: '🇦🇪', isEmoji: true, cls: 'bg-emerald-500/12 border-emerald-400/30' },
          USDT: { label: '₮', cls: 'bg-teal-500/20 text-teal-700 dark:text-teal-300 border-teal-400/45' },
          CNY: { label: '🇨🇳', isEmoji: true, cls: 'bg-amber-500/12 border-amber-400/30' },
          GBP: { label: '🇬🇧', isEmoji: true, cls: 'bg-indigo-500/12 border-indigo-400/30' },
          TRY: { label: '🇹🇷', isEmoji: true, cls: 'bg-rose-500/12 border-rose-400/30' },
        };

        const primaryTrend = displayedItems[0];
        const secondaryTrend = displayedItems[1] || displayedItems[0];
        const pDelta = primaryTrend?.changePercent || 0.8;
        const sDelta = secondaryTrend?.changePercent || -0.4;
        const cyanCurvePts: Array<[number, number]> = [
          [6, 108],
          [38, 92 - Math.min(8, Math.max(-8, pDelta * 3))],
          [72, 98],
          [106, 62 - Math.min(10, Math.max(-10, pDelta * 4))],
          [140, 74],
          [176, 36 - Math.min(8, Math.max(-8, pDelta * 3))],
          [214, 18],
        ];
        const violetCurvePts: Array<[number, number]> = [
          [6, 114],
          [38, 102],
          [72, 84 - Math.min(8, Math.max(-8, sDelta * 3))],
          [106, 80],
          [140, 56 - Math.min(10, Math.max(-10, sDelta * 4))],
          [176, 60],
          [214, 42],
        ];
        const buildSmoothSpline = (pts: Array<[number, number]>) => {
          if (pts.length < 2) return { line: '', area: '' };
          let d = `M ${pts[0][0]},${pts[0][1].toFixed(1)}`;
          for (let i = 0; i < pts.length - 1; i++) {
            const [x0, y0] = pts[i];
            const [x1, y1] = pts[i + 1];
            const cx = ((x0 + x1) / 2).toFixed(1);
            d += ` C ${cx},${y0.toFixed(1)} ${cx},${y1.toFixed(1)} ${x1},${y1.toFixed(1)}`;
          }
          const last = pts[pts.length - 1];
          const area = `${d} L ${last[0]},124 L ${pts[0][0]},124 Z`;
          return { line: d, area };
        };
        const cyanSpline = buildSmoothSpline(cyanCurvePts);
        const violetSpline = buildSmoothSpline(violetCurvePts);

        const buildRowSparkValues = (idx: number, delta: number, price: number): number[] => {
          const base = price > 0 ? price : 100;
          const dir = delta >= 0 ? 1 : -1;
          const mag = Math.max(0.008, Math.min(0.045, Math.abs(delta) * 0.012 + 0.012));
          const wave = ((idx % 3) - 1) * 0.004;
          return [
            base * (1 - dir * mag * 1.1),
            base * (1 - dir * mag * 0.5 + wave),
            base * (1 - dir * mag * 0.7 - wave),
            base * (1 - dir * mag * 0.15 + wave),
            base * (1 + dir * mag * 0.35),
            base * (1 + dir * mag * 0.2 - wave),
            base * (1 + dir * mag * 0.9),
          ];
        };

        const mobileSparkColorMap: Record<string, string> = {
          USD: '#A855F7',
          EUR: '#38BDF8',
          AED: '#10B981',
          USDT: '#14B8A6',
          CNY: '#F59E0B',
          GBP: '#818CF8',
          TRY: '#FB7185',
        };

        const buildMiniSparkPath = (values: number[]) => {
          const min = Math.min(...values);
          const max = Math.max(...values);
          const span = Math.max(0.0001, max - min);
          const coords = values.map((v, i) => {
            const x = 1 + (i / Math.max(1, values.length - 1)) * 34;
            const y = 14 - ((v - min) / span) * 11;
            return [x, y] as const;
          });
          const line = coords
            .map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`)
            .join(' ');
          const area = `${line} L ${coords[coords.length - 1][0].toFixed(1)} 16 L ${coords[0][0].toFixed(1)} 16 Z`;
          return { line, area };
        };

        return (
          <div
            className={`flex-1 flex flex-col justify-between gap-3 transition-all duration-700 ${
              isPulsing ? 'ring-2 ring-cyan-400/40 rounded-xl bg-cyan-500/[0.06] p-1.5' : ''
            }`}
          >
            {/* Mobile Horizontal 4-Column Ticker Strip with Hairline Dividers & Glowing Mini Sparklines */}
            <div className="sm:hidden grid grid-cols-4 divide-x divide-x-reverse divide-slate-200/75 dark:divide-white/[0.08] pt-0.5">
              {displayedItems.slice(0, 4).map((item, idx) => {
                const upperCode = item.code.toUpperCase();
                const badge = badgeMeta[upperCode] ?? {
                  label: item.symbol || item.code.slice(0, 2),
                  cls: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-400/30',
                };
                const sparkColor = mobileSparkColorMap[upperCode] ?? '#38BDF8';
                const sparkValues = buildRowSparkValues(idx, item.changePercent || 0.6, item.priceIrr);
                const sparkGeom = buildMiniSparkPath(sparkValues);
                const sparkGradId = `mobFxSparkGrad_${upperCode}_${idx}`;

                return (
                  <div
                    key={`mob-fx-${item.code}`}
                    className={`flex flex-col justify-between gap-1.5 min-w-0 ${
                      idx === 0 ? 'pe-1.5' : idx === 3 ? 'ps-1.5' : 'px-1.5'
                    }`}
                  >
                    <div className="flex items-center justify-start gap-1 min-w-0">
                      <span
                        className={`w-4 h-4 rounded-full border inline-flex items-center justify-center shrink-0 ${
                          badge.isEmoji
                            ? 'text-[10px] leading-none border-transparent bg-transparent'
                            : 'text-[9px] font-extrabold font-code bg-emerald-500 text-white border-emerald-400/60'
                        } ${badge.isEmoji ? '' : badge.cls}`}
                      >
                        {badge.label}
                      </span>
                      <span className="font-code text-[10.5px] font-bold text-slate-600 dark:text-slate-300 tracking-tight truncate">
                        {item.code}
                      </span>
                    </div>

                    <div className="flex items-end justify-between gap-1 min-w-0">
                      <span
                        data-sensitive-money="true"
                        className="text-[11px] min-[400px]:text-xs font-extrabold font-code tabular-nums text-slate-900 dark:text-white leading-none tracking-tight truncate"
                      >
                        {item.hasLivePrice && item.priceIrr > 0
                          ? formatMoney(item.priceIrr, unit, false)
                          : '—'}
                      </span>
                      <svg
                        viewBox="0 0 36 16"
                        className="w-6 min-[400px]:w-7 h-3.5 shrink-0 overflow-visible"
                        aria-hidden="true"
                      >
                        <defs>
                          <linearGradient id={sparkGradId} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={sparkColor} stopOpacity="0.34" />
                            <stop offset="100%" stopColor={sparkColor} stopOpacity="0" />
                          </linearGradient>
                        </defs>
                        <path d={sparkGeom.area} fill={`url(#${sparkGradId})`} />
                        <path
                          d={sparkGeom.line}
                          fill="none"
                          stroke={sparkColor}
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Reference Split: Borderless 4 Currency Rows (Right) + Frameless Glowing Dual-Curve Spline Chart (Left) */}
            <div className="hidden sm:grid sm:grid-cols-12 gap-2 items-center flex-1 pt-1">
              {/* Right Column (RTL): Clean Borderless Currency List (USD, EUR, AED, USDT) */}
              <div className="sm:col-span-4 flex flex-col justify-center gap-3 ps-1">
                {displayedItems.slice(0, 4).map((item) => {
                  const badge = badgeMeta[item.code.toUpperCase()] ?? {
                    label: item.symbol || item.code.slice(0, 2),
                    cls: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-400/30',
                  };
                  const livePriceStr =
                    item.hasLivePrice && item.priceIrr > 0
                      ? `${formatMoney(item.priceIrr, unit, false)} ${unit === 'IRT' ? 'تومان' : 'ریال'}`
                      : 'نرخ ثبت نشده';
                  const deltaStr = `${item.changePercent > 0 ? '+' : ''}${toPersianDigits(
                    item.changePercent.toFixed(1)
                  )}٪`;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => onNavigate('currencies', 'rates', 'tr-fx-reval')}
                      title={`${item.name} (${item.code}) · ${livePriceStr} · ${deltaStr}`}
                      className="group/fx flex items-center justify-end gap-2.5 py-0.5 rounded-lg hover:bg-slate-100/60 dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
                    >
                      <span className="font-code text-xs font-bold tracking-wide text-slate-800 dark:text-slate-100 group-hover/fx:text-cyan-600 dark:group-hover/fx:text-cyan-300 transition-colors">
                        {item.code}
                      </span>
                      <span
                        className={`w-6 h-6 rounded-full border inline-flex items-center justify-center shrink-0 ${
                          badge.isEmoji
                            ? 'text-[14px] leading-none border-transparent bg-transparent'
                            : 'text-[11px] font-extrabold font-code bg-emerald-500 text-white border-emerald-400/60 dark:shadow-[0_0_10px_rgba(16,185,129,0.4)]'
                        }`}
                      >
                        {badge.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Left Column (RTL): Frameless Luminous Smooth Dual-Curve Cyan & Violet Spline Chart */}
              <div
                className="sm:col-span-8 h-[142px] w-full flex items-center"
                dir="ltr"
                aria-hidden="true"
              >
                <svg
                  viewBox="0 0 226 126"
                  preserveAspectRatio="none"
                  className="w-full h-full overflow-visible"
                >
                  <defs>
                    <linearGradient id="fxObsidianCyan" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent-primary, #38BDF8)" stopOpacity="0.34" />
                      <stop offset="65%" stopColor="var(--accent-primary, #38BDF8)" stopOpacity="0.08" />
                      <stop offset="100%" stopColor="var(--accent-primary, #38BDF8)" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id="fxObsidianViolet" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent-secondary, #A855F7)" stopOpacity="0.28" />
                      <stop offset="65%" stopColor="var(--accent-secondary, #A855F7)" stopOpacity="0.06" />
                      <stop offset="100%" stopColor="var(--accent-secondary, #A855F7)" stopOpacity="0" />
                    </linearGradient>
                    <filter id="fxCurveGlow" x="-15%" y="-20%" width="130%" height="140%">
                      <feGaussianBlur stdDeviation="2.8" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>
                  <line x1="4" y1="20" x2="222" y2="20" stroke="var(--fx-gridline-color, transparent)" strokeWidth="1" />
                  <line x1="4" y1="50" x2="222" y2="50" stroke="var(--fx-gridline-color, transparent)" strokeWidth="1" />
                  <line x1="4" y1="80" x2="222" y2="80" stroke="var(--fx-gridline-color, transparent)" strokeWidth="1" />
                  <line x1="4" y1="110" x2="222" y2="110" stroke="var(--fx-gridline-color, transparent)" strokeWidth="1" />
                  <path d={violetSpline.area} fill="url(#fxObsidianViolet)" />
                  <path d={cyanSpline.area} fill="url(#fxObsidianCyan)" />
                  <path
                    className="apex-chart-curve"
                    d={violetSpline.line}
                    fill="none"
                    stroke="var(--accent-secondary, #A855F7)"
                    strokeWidth="2.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    filter="url(#fxCurveGlow)"
                  />
                  <path
                    className="apex-chart-curve"
                    d={cyanSpline.line}
                    fill="none"
                    stroke="var(--accent-primary, #38BDF8)"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    filter="url(#fxCurveGlow)"
                  />
                  <circle className="apex-chart-dot-halo" cx="214" cy="18" r="8" fill="rgba(56,189,248,0.32)" />
                  <circle
                    className="apex-chart-dot-core"
                    cx="214"
                    cy="18"
                    r="4"
                    fill="var(--accent-primary, #38BDF8)"
                    stroke="#ffffff"
                    strokeWidth="1.6"
                    style={{ '--dot-stroke': 'var(--accent-primary, #22B8CF)' } as React.CSSProperties}
                  />
                  <circle className="apex-chart-dot-halo" cx="214" cy="42" r="7.5" fill="rgba(168,85,247,0.3)" />
                  <circle
                    className="apex-chart-dot-core"
                    cx="214"
                    cy="42"
                    r="3.6"
                    fill="var(--accent-secondary, #C084FC)"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                    style={{ '--dot-stroke': 'var(--accent-secondary, #7C6CF6)' } as React.CSSProperties}
                  />
                </svg>
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
};
