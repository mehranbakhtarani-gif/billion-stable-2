import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, domMax, LazyMotion, m, MotionConfig } from 'framer-motion';
import {
  BarChart3,
  Bell,
  BellOff,
  BellRing,
  BookOpen,
  Briefcase,
  Calculator,
  Camera,
  CheckCircle2,
  Coins,
  Command,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Flame,
  HardDrive,
  Landmark,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Moon,
  Network,
  Package,
  Palette,
  Receipt,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Ship,
  ShoppingBag,
  SlidersHorizontal,
  Store,
  Sun,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  SpatialDesktopFooterStrip,
  SpatialDesktopSidebar,
  SpatialMobileBottomDock,
  SpatialMobileDrawer,
  SpatialTopCommandBar,
  type SpatialOperatorSummary,
} from './components/layout/SpatialShell';
import { ModuleSkeletonFallback, DrawerSkeletonFallback } from './components/UnifiedSkeletons';
import { useGlobalTableCrosshairEngine } from './components/TableFocusWrapper';
import { SmartBreadcrumbBar, VisitedNavEntry } from './components/SmartBreadcrumbBar';
import { InteractiveOnboardingTour } from './components/InteractiveOnboardingTour';
import {
  AppearanceStudioPopover,
  useAppearancePreferences,
  usePrivacyBlurMode,
} from './components/AppearanceStudioPopover';
import { ActiveModule } from './types/accounting';
import { useAccounting } from './context/AccountingContext';
import { DashboardView } from './components/DashboardView';
import { MeshInitialSetupModal } from './components/MeshInitialSetupModal';
import { HeaderMeshStatusWidget } from './components/HeaderMeshStatusWidget';
import { SyncConflictResolutionModal } from './components/SyncConflictResolutionModal';
import { SessionLockModal } from './components/SessionLockModal';
import {
  hasConfiguredSessionPin,
  loadSessionLockConfig,
  SESSION_LOCK_CONFIG_EVENT,
} from './lib/sessionLock';
import { OfflineIndicator, PwaInstallPromptBanner, PwaUpdateBanner } from './components/PWAInstallButton';
import { TableDensityToggle } from './components/TableDensityToggle';
import { WorkspaceTabsBar } from './components/WorkspaceTabsBar';
import {
  TOPBAR_BUTTON_KEYS,
  TOPBAR_GLASS_OPTIONS,
  TOPBAR_PRESETS,
  TopBarPresetId,
  countVisibleTopBarButtons,
  detectActiveTopBarPreset,
  useTopBarPreferences,
} from './lib/topBarPreferences';
import { useTableDensity } from './lib/accountingUx';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { useLocalFirstMeshSync } from './hooks/useLocalFirstMeshSync';
import {
  loadSyncConflictDefaultMode,
  saveSyncConflictDefaultMode,
  syncConflictModeToCloudPolicy,
  type SyncConflictDefaultMode,
} from './lib/syncConflictResolver';
import { Z_LAYER } from './lib/zIndex';
import financeDirectorAvatar from './assets/images/avatar_finance_director_1795265732394.jpg';
import { FloatingAiAssistantDrawer } from './components/FloatingAiAssistantDrawer';
import { MascotButton } from './components/MascotButton';
import { FinancialTimeMachineModal } from './components/FinancialTimeMachineModal';

import {
  loadAccountsView,
  loadAuditView,
  loadBrandStudioView,
  loadCorporateView,
  loadCurrenciesView,
  loadFinanceOpsView,
  loadImportAndSubcontractView,
  loadInventoryView,
  loadInvoicesView,
  loadOfflineQueueMonitorDrawer,
  loadOfflineSmartGuideDrawer,
  loadPartiesView,
  loadPrintPreviewModal,
  loadReportsView,
  loadSettingsView,
  loadSmartCopilotDrawer,
  loadSystemHealthDrawer,
  loadTreasuryView,
  loadUniversalExcelImportModal,
  loadVouchersView,
  loadWarehouseCrmOpsView,
  prefetchDrawer,
  prefetchModule,
  startIdleModulePrefetch,
} from './lib/modulePreloader';

// Lazy-loaded secondary views & drawers backed by the shared prefetch cache (instant switch once warm)
const InvoicesView = lazy(loadInvoicesView);
const VouchersView = lazy(loadVouchersView);
const AuditView = lazy(loadAuditView);
const AccountsView = lazy(loadAccountsView);
const PartiesView = lazy(loadPartiesView);
const InventoryView = lazy(loadInventoryView);
const TreasuryView = lazy(loadTreasuryView);
const CorporateView = lazy(loadCorporateView);
const ReportsView = lazy(loadReportsView);
const BrandStudioView = lazy(loadBrandStudioView);
const SettingsView = lazy(loadSettingsView);
const CurrenciesView = lazy(loadCurrenciesView);
const ImportAndSubcontractView = lazy(loadImportAndSubcontractView);
const FinanceOpsView = lazy(loadFinanceOpsView);
const WarehouseCrmOpsView = lazy(loadWarehouseCrmOpsView);
const SmartCopilotDrawer = lazy(loadSmartCopilotDrawer);
const SystemHealthDrawer = lazy(loadSystemHealthDrawer);
const OfflineQueueMonitorDrawer = lazy(loadOfflineQueueMonitorDrawer);
const OfflineSmartGuideDrawer = lazy(loadOfflineSmartGuideDrawer);
const UniversalExcelImportModal = lazy(loadUniversalExcelImportModal);
const PrintPreviewModal = lazy(loadPrintPreviewModal);
import { ExitConfirmationModal } from './components/ui/ExitConfirmationModal';
import { FlyToTargetOverlay } from './components/ui/UxPhysicsPrimitives';
import { initGlobalOriginAwarenessTracker } from './lib/uxMotionPrinciples';
import { GLOBAL_SPRING_TRANSITION } from './lib/smartMotion';

function mapActiveModuleToExcelEntity(
  mod: ActiveModule
): 'parties' | 'products' | 'accounts' | 'vouchers' | 'invoices' | 'cheques' | 'employees' | 'costCenters' {
  switch (mod) {
    case 'parties':
      return 'parties';
    case 'inventory':
    case 'warehouse-crm':
      return 'products';
    case 'accounts':
      return 'accounts';
    case 'vouchers':
    case 'audit':
    case 'finance-ops':
      return 'vouchers';
    case 'invoices':
    case 'commercial':
      return 'invoices';
    case 'treasury':
    case 'currencies':
      return 'cheques';
    case 'corporate':
      return 'employees';
    default:
      return 'parties';
  }
}

// Unified Shimmer Skeletons are imported from ./components/UnifiedSkeletons
import { useNativeNotifications } from './hooks/useNativeNotifications';
import { ShortcutHelpModal } from './components/ShortcutHelpModal';
import { FloatingTapeCalculator } from './components/FloatingTapeCalculator';
import { SmartAlertsActivityDrawer } from './components/SmartAlertsActivityDrawer';
import { SmartGlobalSearchModal } from './components/SmartGlobalSearch';
import { AccountingActionPalette } from './components/AccountingActionPalette';
import { UndoHistoryToast } from './components/UndoHistoryToast';
import {
  getBreadcrumbLabel,
} from './lib/holooMenuTree';
import { toPersianDigits } from './shared/format';
import { computeChequeAlerts, useChequeAlertPreferences } from './lib/chequeAlerts';
import { RBAC_ROLE_LABELS } from './lib/enterpriseAccounting';

interface SidebarNavItem {
  id: string;
  label: string;
  module: ActiveModule;
  intent?: string;
  subKey?: string;
  icon: React.ComponentType<{ className?: string }>;
  dotAccent?: boolean;
  shortcut?: string;
}

interface SidebarNavSection {
  id: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  items: SidebarNavItem[];
}

const VIDEO_SIDEBAR_SECTIONS: SidebarNavSection[] = [
  {
    id: 'analytics',
    title: 'تحلیل و گزارش',
    icon: TrendingUp,
    items: [
      { id: 'overview', label: 'داشبورد', module: 'dashboard', intent: 'executive', subKey: 'dash-overview', icon: LayoutDashboard, shortcut: 'F10' },
      { id: 'insights', label: 'تحلیل نقدینگی', module: 'dashboard', intent: 'analytics', subKey: 'dash-analytics', icon: TrendingUp, dotAccent: true },
      { id: 'reports', label: 'گزارش‌های مالی', module: 'reports', subKey: 'rep-trial', icon: BarChart3, shortcut: 'F9' },
      { id: 'audit', label: 'حسابرسی و کنترل', module: 'audit', subKey: 'audit-center', icon: ShieldCheck },
    ],
  },
  {
    id: 'finance',
    title: 'مالی و خزانه',
    icon: Coins,
    items: [
      { id: 'vouchers', label: 'اسناد حسابداری', module: 'vouchers', subKey: 'voucher-list', icon: BookOpen, shortcut: 'F3' },
      { id: 'accounts', label: 'کدینگ حساب‌ها', module: 'accounts', subKey: 'accounts-tree', icon: FileText },
      { id: 'treasury', label: 'خزانه و چک‌ها', module: 'treasury', subKey: 'tr-cheques', icon: Landmark, shortcut: 'F7' },
      { id: 'currencies', label: 'ارز و تسعیر', module: 'currencies', subKey: 'fx-rates', icon: Coins },
      { id: 'finance-ops', label: 'تنخواه، وام و دوره‌ای', module: 'finance-ops', subKey: 'fin-petty', icon: Layers },
    ],
  },
  {
    id: 'sales',
    title: 'فروش و بازرگانی',
    icon: ShoppingBag,
    items: [
      { id: 'invoices', label: 'فاکتورها و فروش', module: 'invoices', subKey: 'inv-sale', icon: Receipt, shortcut: 'F2' },
      { id: 'parties', label: 'طرف‌حساب‌ها', module: 'parties', subKey: 'parties', icon: Users, shortcut: 'F5' },
      { id: 'commercial', label: 'بازرگانی و واردات', module: 'commercial', subKey: 'com-import', icon: Ship },
    ],
  },
  {
    id: 'inventory',
    title: 'انبار و کالا',
    icon: Package,
    items: [
      { id: 'inventory', label: 'انبار و کالا', module: 'inventory', subKey: 'inv-products', icon: Package, shortcut: 'F6' },
      { id: 'warehouse-crm', label: 'انبار تخصصی و اقساط', module: 'warehouse-crm', subKey: 'wcrm-hub', icon: Store },
    ],
  },
  {
    id: 'workspace',
    title: 'سازمان و تنظیمات',
    icon: Settings,
    items: [
      { id: 'corporate', label: 'حقوق و عملیات', module: 'corporate', subKey: 'corp-payroll', icon: Briefcase, shortcut: 'F8' },
      { id: 'studio', label: 'استودیو برند', module: 'studio', subKey: 'tool-studio', icon: Palette },
      { id: 'settings', label: 'تنظیمات سیستم', module: 'settings', subKey: 'tool-settings', icon: Settings },
    ],
  },
];

const ALL_MODULES: ActiveModule[] = [
  'dashboard',
  'invoices',
  'vouchers',
  'audit',
  'accounts',
  'parties',
  'inventory',
  'treasury',
  'currencies',
  'commercial',
  'corporate',
  'finance-ops',
  'warehouse-crm',
  'reports',
  'studio',
  'settings',
];



export default function App() {
  const {
    profile,
    updateProfilePhoto,
    accounts,
    parties,
    cheques,
    trialBalance,
    auditReport,
    activeOperator,
    deviceLabel,
    localSnapshots,
    lastLocalBackupAt,
    triggerLocalBackupNow,
    toast,
    showToast,
    audioEnabled,
    setAudioEnabled,
    setCurrencyUnit,
    createPreUpdateSafetyBackup,
  } = useAccounting();

  useGlobalTableCrosshairEngine();
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 480;
  });
  const [isOverlaySidebarViewport, setIsOverlaySidebarViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileDrawerPanelRef = useRef<HTMLDivElement | null>(null);
  const mobileDrawerTouchRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    lastDeltaX: number;
    axisLocked: 'x' | 'y' | null;
  } | null>(null);

  useEffect(() => {
    const panel = mobileDrawerPanelRef.current;
    if (!panel) return;
    panel.removeAttribute('data-dragging');
    panel.style.transform = '';
  }, [mobileMenuOpen]);

  const handleMobileDrawerTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (!mobileMenuOpen || e.touches.length !== 1) return;
    const touch = e.touches[0];
    mobileDrawerTouchRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startTime: performance.now(),
      lastDeltaX: 0,
      axisLocked: null,
    };
  }, [mobileMenuOpen]);

  const handleMobileDrawerTouchMove = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    const state = mobileDrawerTouchRef.current;
    const panel = mobileDrawerPanelRef.current;
    if (!state || !panel || e.touches.length !== 1) return;

    const touch = e.touches[0];
    const deltaX = touch.clientX - state.startX;
    const deltaY = touch.clientY - state.startY;
    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);

    if (state.axisLocked === null) {
      if (absX < 8 && absY < 8) return;
      if (deltaX > 8 && absX > absY * 1.15) {
        state.axisLocked = 'x';
        panel.setAttribute('data-dragging', 'true');
      } else {
        state.axisLocked = 'y';
        return;
      }
    }

    if (state.axisLocked !== 'x') return;
    const clampedX = Math.max(0, deltaX);
    state.lastDeltaX = clampedX;
    panel.style.transform = `translate3d(${clampedX}px, 0, 0)`;
  }, []);

  const handleMobileDrawerTouchEnd = useCallback(() => {
    const state = mobileDrawerTouchRef.current;
    const panel = mobileDrawerPanelRef.current;
    mobileDrawerTouchRef.current = null;
    if (!state || !panel) return;

    const wasHorizontal = state.axisLocked === 'x';
    const draggedX = state.lastDeltaX;
    const elapsed = Math.max(1, performance.now() - state.startTime);
    const velocity = draggedX / elapsed;

    panel.removeAttribute('data-dragging');
    panel.style.transform = '';

    if (wasHorizontal && (draggedX > 64 || (draggedX > 28 && velocity > 0.45))) {
      setMobileMenuOpen(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mqCompact = window.matchMedia('(max-width: 479px)');
    const mqOverlay = window.matchMedia('(max-width: 767px)');
    const syncCompact = () => setIsCompactViewport(mqCompact.matches);
    const syncOverlay = () => setIsOverlaySidebarViewport(mqOverlay.matches);
    const onOverlayChange = (ev: MediaQueryListEvent) => {
      setIsOverlaySidebarViewport(ev.matches);
      if (!ev.matches) {
        setMobileMenuOpen(false);
      }
    };
    syncCompact();
    syncOverlay();
    mqCompact.addEventListener('change', syncCompact);
    mqOverlay.addEventListener('change', onOverlayChange);
    return () => {
      mqCompact.removeEventListener('change', syncCompact);
      mqOverlay.removeEventListener('change', onOverlayChange);
    };
  }, []);

  const [showExitConfirmModal, setShowExitConfirmModal] = useState(false);
  const [isExitingWithBackup, setIsExitingWithBackup] = useState(false);
  const [showAiAssistant, setShowAiAssistant] = useState(false);
  const [showTimeMachineModal, setShowTimeMachineModal] = useState(false);
  const allowExitRef = useRef(false);
  const popStateHandlerRef = useRef<((e: PopStateEvent) => void) | null>(null);

  useEffect(() => {
    allowExitRef.current = false;
    try {
      if (!window.history.state?.billionExitGuard) {
        window.history.pushState({ billionExitGuard: true }, '', window.location.href);
      }
    } catch {
      // Ignore history API restrictions in sandboxed environments
    }

    const handlePopState = () => {
      if (allowExitRef.current) return;
      setShowExitConfirmModal(true);
    };

    const handlePageShow = () => {
      if (allowExitRef.current) {
        allowExitRef.current = false;
        try {
          if (!window.history.state?.billionExitGuard) {
            window.history.pushState({ billionExitGuard: true }, '', window.location.href);
          }
        } catch {
          // ignore
        }
        if (popStateHandlerRef.current) {
          window.removeEventListener('popstate', popStateHandlerRef.current);
        }
        popStateHandlerRef.current = handlePopState;
        window.addEventListener('popstate', handlePopState);
      }
    };

    popStateHandlerRef.current = handlePopState;
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('pageshow', handlePageShow);
      popStateHandlerRef.current = null;
    };
  }, []);

  const performCleanExit = useCallback(() => {
    allowExitRef.current = true;
    setShowExitConfirmModal(false);
    setIsExitingWithBackup(false);

    if (popStateHandlerRef.current) {
      window.removeEventListener('popstate', popStateHandlerRef.current);
      popStateHandlerRef.current = null;
    }

    // Attempt direct close first (works natively in installed PWAs / standalone windows)
    try {
      window.close();
    } catch {
      // ignore
    }

    // Step back past our root entry so Android WebAPK / mobile browsers close/exit cleanly
    // without triggering any native beforeunload warning or getting stuck on about:blank
    try {
      const stepsBack = window.history.state?.billionExitGuard ? -2 : -1;
      window.history.go(stepsBack);
    } catch {
      try {
        window.history.back();
      } catch {
        // ignore
      }
    }

    // Fallback if browser security refuses closing a standalone single-entry tab
    window.setTimeout(() => {
      if (document.visibilityState === 'visible') {
        try {
          window.close();
        } catch {
          // ignore
        }
        showToast('خروج امن انجام شد؛ در صورت باز ماندن تب، می‌توانید آن را ببندید.', 'neutral');
      }
    }, 550);
  }, [showToast]);

  const handleExitWithBackup = useCallback(async () => {
    if (isExitingWithBackup) return;
    setIsExitingWithBackup(true);
    try {
      await triggerLocalBackupNow(true);
      // Give the browser a brief moment to initiate the JSON download before exiting
      await new Promise((resolve) => window.setTimeout(resolve, 450));
    } catch {
      // Even if download was blocked, proceed with clean exit
    }
    performCleanExit();
  }, [isExitingWithBackup, performCleanExit, triggerLocalBackupNow]);

  const handleCancelExit = useCallback(() => {
    if (isExitingWithBackup) return;
    setShowExitConfirmModal(false);
    try {
      if (!window.history.state?.billionExitGuard) {
        window.history.pushState({ billionExitGuard: true }, '', window.location.href);
      }
    } catch {
      // ignore
    }
  }, [isExitingWithBackup]);

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('apex_sidebar_collapsed_v1');
      if (saved === 'true') return true;
      if (saved === 'false') return false;
      return false;
    } catch {
      return false;
    }
  });
  const [zenTableMode, setZenTableMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('holoo_zen_table_mode_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [showOnboardingTour, setShowOnboardingTour] = useState(false);
  const [navHistory, setNavHistory] = useState<VisitedNavEntry[]>([
    { module: 'dashboard', subKey: null, label: 'داشبورد اجرایی و نمای کل' },
  ]);
  const toggleSidebarCollapsed = useCallback(() => {
    const next = !sidebarCollapsed;
    setSidebarCollapsed(next);
    try {
      window.localStorage.setItem('apex_sidebar_collapsed_v1', String(next));
    } catch {
      // ignore
    }
  }, [sidebarCollapsed]);
  const handleToggleSidebarMode = useCallback(() => {
    if (isOverlaySidebarViewport) {
      setMobileMenuOpen((prev) => !prev);
      return;
    }
    toggleSidebarCollapsed();
  }, [isOverlaySidebarViewport, toggleSidebarCollapsed]);
  const isSideRailCollapsed = isOverlaySidebarViewport || sidebarCollapsed;
  const isSidebarMenuExpanded = isOverlaySidebarViewport ? mobileMenuOpen : !sidebarCollapsed;
  const toggleZenTableMode = useCallback(() => {
    const next = !zenTableMode;
    setZenTableMode(next);
    try {
      window.localStorage.setItem('holoo_zen_table_mode_v1', String(next));
    } catch {
      // ignore
    }
    showToast(
      next
        ? 'حالت تمام‌عرض جداول فعال شد (Alt+F برای بازگشت به نمای استاندارد).'
        : 'نوار کناری و عرض استاندارد صفحه بازیابی شد.'
    );
  }, [zenTableMode, showToast]);
  const [hoveredSlimTip, setHoveredSlimTip] = useState<{
    item: SidebarNavItem;
    badge: number;
    top: number;
    right: number;
  } | null>(null);
  useEffect(() => {
    if (!sidebarCollapsed) setHoveredSlimTip(null);
  }, [sidebarCollapsed]);

  const isOnline = useOnlineStatus();
  const localMesh = useLocalFirstMeshSync();
  const [conflictDefaultMode, setConflictDefaultModeState] = useState<SyncConflictDefaultMode>(() =>
    loadSyncConflictDefaultMode()
  );
  const conflictPolicy = useMemo(
    () => syncConflictModeToCloudPolicy(conflictDefaultMode),
    [conflictDefaultMode]
  );
  const updateConflictDefaultMode = useCallback((mode: SyncConflictDefaultMode) => {
    saveSyncConflictDefaultMode(mode);
    setConflictDefaultModeState(mode);
  }, []);

  const { prefs: chequeAlertPrefs } = useChequeAlertPreferences();

  const chequeAlertSummary = useMemo(
    () =>
      computeChequeAlerts({
        cheques,
        accounts,
        trialBalance,
        parties,
        leadDays: chequeAlertPrefs.leadDays,
        snoozedMap: chequeAlertPrefs.snoozedMap,
      }),
    [cheques, accounts, trialBalance, parties, chequeAlertPrefs.leadDays, chequeAlertPrefs.snoozedMap]
  );


  const [activeModule, setActiveModule] = useState<ActiveModule>('dashboard');
  const [moduleIntent, setModuleIntent] = useState<string | undefined>(undefined);
  const [activeSubKey, setActiveSubKey] = useState<string | null>(null);
  const [themeMode, setThemeMode] = useState<'aura' | 'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'aura';
    const saved = window.localStorage.getItem('holoo_theme_mode');
    if (saved === 'light' || saved === 'dark' || saved === 'aura') return saved;
    return 'aura'; // Aura Dark Default
  });
  const darkMode = themeMode === 'dark' || themeMode === 'aura';
  const [appearancePrefs, updateAppearancePrefs] = useAppearancePreferences();
  const { privacyBlur, togglePrivacyBlur } = usePrivacyBlurMode();
  const [topBarPrefs, updateTopBarPrefs, applyTopBarPreset, resetTopBarPrefs] =
    useTopBarPreferences();

  // Option 8: Sync active currency unit (IRR/IRT) to root attribute for currency-aware visual cues
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.currencyUnit = profile.currencyUnit;
    }
  }, [profile.currencyUnit]);

  // Option 5: Persisted Resizable Desktop Sidebar Width (210px - 340px, double-click resets to 256px)
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return 205;
    const saved = Number(window.localStorage.getItem('apex_sidebar_width_v1'));
    return Number.isFinite(saved) && saved >= 170 && saved <= 280 ? saved : 205;
  });
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);

  const handleSidebarResizeStart = useCallback(
    (ev: React.PointerEvent<HTMLDivElement>) => {
      if (sidebarCollapsed) return;
      ev.preventDefault();
      const startX = ev.clientX;
      const startWidth = sidebarWidth;
      setIsResizingSidebar(true);
      document.body.style.cursor = 'col-resize';
      let latest = startWidth;

      const onMove = (moveEv: PointerEvent) => {
        // In RTL, sidebar is on the right edge: dragging left widens it
        const delta = startX - moveEv.clientX;
        latest = Math.max(170, Math.min(280, Math.round(startWidth + delta)));
        setSidebarWidth(latest);
      };
      const onUp = () => {
        setIsResizingSidebar(false);
        document.body.style.cursor = '';
        try {
          window.localStorage.setItem('apex_sidebar_width_v1', String(latest));
        } catch {
          // ignore
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [sidebarCollapsed, sidebarWidth]
  );

  const runThemeTransition = useCallback((update: () => void) => {
    if (typeof document === 'undefined') {
      update();
      return;
    }
    const root = document.documentElement;
    const isReduced =
      root.dataset.renderQuality === 'max_performance' ||
      root.dataset.perfTier === 'eco' ||
      root.dataset.reduceMotion === 'on';

    if (isReduced) {
      update();
      return;
    }

    const docWithTransition = document as Document & {
      startViewTransition?: (cb: () => void) => {
        ready?: Promise<void>;
        updateCallbackDone?: Promise<void>;
        finished?: Promise<void>;
      };
    };
    if (
      document.visibilityState === 'visible' &&
      typeof docWithTransition.startViewTransition === 'function'
    ) {
      try {
        const transition = docWithTransition.startViewTransition(() => {
          update();
        });
        transition?.ready?.catch(() => {});
        transition?.updateCallbackDone?.catch(() => {});
        transition?.finished?.catch(() => {});
        return;
      } catch {
        // Fallback to CSS cross-fade below
      }
    }

    root.classList.add('apex-theme-morphing');
    update();
    window.setTimeout(() => {
      root.classList.remove('apex-theme-morphing');
    }, 420);
  }, []);

  const applyThemeMode = useCallback(
    (next: 'dark' | 'light' | 'aura') => {
      runThemeTransition(() => setThemeMode(next));
    },
    [runThemeTransition]
  );

  const cycleThemeMode = useCallback(() => {
    const next: 'dark' | 'light' | 'aura' =
      themeMode === 'dark' ? 'light' : themeMode === 'light' ? 'aura' : 'dark';
    runThemeTransition(() => {
      setThemeMode(next);
    });
    showToast(
      next === 'aura'
        ? 'پوسته «اورا» (ذغالی گرم و مرجانی) فعال شد.'
        : next === 'light'
          ? 'پوسته روشن فعال شد.'
          : 'پوسته تاریک فعال شد.'
    );
  }, [themeMode, showToast, runThemeTransition]);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showActionPalette, setShowActionPalette] = useState(false);
  const [showQuickAuditPrint, setShowQuickAuditPrint] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);
  const [showAlertsDrawer, setShowAlertsDrawer] = useState(false);
  const [showCopilot, setShowCopilot] = useState(false);
  const [showHealthDrawer, setShowHealthDrawer] = useState(false);
  const [showQueueMonitor, setShowQueueMonitor] = useState(false);
  const [showOfflineGuide, setShowOfflineGuide] = useState(false);
  const [showUniversalExcelImport, setShowUniversalExcelImport] = useState(false);
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const [toolsPopoverTab, setToolsPopoverTab] = useState<'tools' | 'customize'>('tools');
  const [showQuickCreateMenu, setShowQuickCreateMenu] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [showCloudPopover, setShowCloudPopover] = useState(false);
  const [sessionLocked, setSessionLocked] = useState(false);
  const [sessionLockReason, setSessionLockReason] = useState<'idle' | 'manual'>('idle');
  const [sessionLockConfig, setSessionLockConfig] = useState(() => loadSessionLockConfig());
  const [avatarError, setAvatarError] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const syncLockConfig = () => setSessionLockConfig(loadSessionLockConfig());
    window.addEventListener(SESSION_LOCK_CONFIG_EVENT, syncLockConfig);
    return () => window.removeEventListener(SESSION_LOCK_CONFIG_EVENT, syncLockConfig);
  }, []);

  useEffect(() => {
    if (sessionLocked) return;
    if (sessionLockConfig.idleMinutes <= 0 || !hasConfiguredSessionPin(sessionLockConfig)) return;
    const timeoutMs = sessionLockConfig.idleMinutes * 60 * 1000;
    let timer = window.setTimeout(() => {
      setSessionLockReason('idle');
      setSessionLocked(true);
    }, timeoutMs);
    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setSessionLockReason('idle');
        setSessionLocked(true);
      }, timeoutMs);
    };
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [sessionLocked, sessionLockConfig]);

  const handleAvatarFileChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('لطفاً یک فایل تصویری انتخاب کنید.');
      return;
    }
    try {
      const imageUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('خواندن تصویر ناموفق بود.'));
        reader.onerror = () => reject(new Error('خواندن تصویر ناموفق بود.'));
        reader.readAsDataURL(file);
      });
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error('فایل تصویر معتبر نیست.'));
        element.src = imageUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('پردازش تصویر در این مرورگر پشتیبانی نمی‌شود.');
      const side = Math.min(image.width, image.height);
      context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
      let quality = 0.82;
      let photoData = canvas.toDataURL('image/jpeg', quality);
      while (photoData.length > 200_000 && quality > 0.45) {
        quality -= 0.08;
        photoData = canvas.toDataURL('image/jpeg', quality);
      }
      if (photoData.length > 200_000) throw new Error('حجم عکس انتخابی بیش از حد مجاز است.');
      await updateProfilePhoto(photoData);
      setAvatarError(false);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'ذخیره عکس پروفایل ناموفق بود.');
    }
  }, [showToast, updateProfilePhoto]);

  const combinedPendingQueueCount = localMesh.pendingOutboxCount;

  const [globalTableDensity, setGlobalTableDensity] = useTableDensity();

  // Sync Tailwind v4 dark/aura classes and Glisse data-theme on <html> and persist preference
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', themeMode === 'dark' || themeMode === 'aura');
    root.setAttribute('data-theme', themeMode);
    if (themeMode !== 'dark' && appearancePrefs.palette === 'oled') {
      updateAppearancePrefs({ palette: 'indigo' });
    }
    try {
      window.localStorage.setItem('holoo_theme_mode', themeMode);
    } catch {
      // ignore storage quota errors
    }
  }, [themeMode, appearancePrefs.palette, updateAppearancePrefs]);

  // Warm secondary accounting modules silently in browser idle time after initial paint
  useEffect(() => {
    return startIdleModulePrefetch();
  }, []);

  // Auto-hide desktop scrollbars cleanly at rest; reveal briefly while actively scrolling
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const finePointer =
      window.matchMedia?.('(hover: hover) and (pointer: fine) and (min-width: 1024px)').matches ??
      false;
    if (!finePointer) return;

    const timers = new WeakMap<HTMLElement, number>();
    const onAnyScroll = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || !target.classList.contains('apex-autohide-scroll')) {
        return;
      }
      if (target.getAttribute('data-scrolling') !== 'true') {
        target.setAttribute('data-scrolling', 'true');
      }
      const prevTimer = timers.get(target);
      if (prevTimer !== undefined) window.clearTimeout(prevTimer);
      const nextTimer = window.setTimeout(() => {
        target.removeAttribute('data-scrolling');
        timers.delete(target);
      }, 900);
      timers.set(target, nextTimer);
    };

    document.addEventListener('scroll', onAnyScroll, { capture: true, passive: true });
    return () => {
      document.removeEventListener('scroll', onAnyScroll, { capture: true });
    };
  }, []);

  // Live Persian HH:MM clock for Desktop Spatial Obsidian top bar
  const [liveClockFa, setLiveClockFa] = useState(() =>
    new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
  );
  useEffect(() => {
    const updateClock = () =>
      setLiveClockFa(new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }));
    const id = window.setInterval(updateClock, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const navigate = useCallback((mod: ActiveModule, intent?: string, subKey?: string) => {
    prefetchModule(mod);
    setMobileMenuOpen(false);
    setHoveredSlimTip(null);
    const label = getBreadcrumbLabel(mod, subKey ?? null);
    setNavHistory((prev) => {
      const nextEntry: VisitedNavEntry = { module: mod, intent, subKey: subKey ?? null, label };
      const deduped = prev.filter(
        (e) => !(e.module === mod && (e.subKey ?? null) === (subKey ?? null) && e.intent === intent)
      );
      return [nextEntry, ...deduped].slice(0, 8);
    });
    setActiveModule(mod);
    setModuleIntent(intent);
    setActiveSubKey(subKey ?? null);
  }, []);

  const handleGoBack = useCallback(() => {
    if (navHistory.length < 2) return;
    const [, target, ...rest] = navHistory;
    setNavHistory([target, ...rest]);
    prefetchModule(target.module);
    setActiveModule(target.module);
    setModuleIntent(target.intent);
    setActiveSubKey(target.subKey ?? null);
  }, [navHistory]);

  const nativeNotifications = useNativeNotifications({
    chequeAlertSummary,
    companyName: profile.companyName,
    currencyUnit: profile.currencyUnit,
    onNavigate: navigate,
    showToast,
  });

  // Read PWA deep-link shortcut URL params on initial load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const view = params.get('view') as ActiveModule | null;
    const action = params.get('action') || undefined;
    if (view && ALL_MODULES.includes(view)) {
      navigate(view, action);
    }
  }, [navigate]);

  // Global Holoo Sherkati Apex Keyboard Shortcuts (F1 - F10, Ctrl+K, Ctrl+J, Alt+C, Esc)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowShortcuts(false);
        setShowCommandPalette(false);
        setShowActionPalette(false);
        setShowQuickAuditPrint(false);
        setShowAlertsDrawer(false);
        setShowCopilot(false);
        setShowHealthDrawer(false);
        setShowQueueMonitor(false);
        setShowOfflineGuide(false);
        setShowToolsMenu(false);
        setShowAccountMenu(false);
        setShowCloudPopover(false);
        setMobileMenuOpen(false);
        return;
      }

      const keyTarget = e.target;
      const isEditingText =
        keyTarget instanceof HTMLElement &&
        (keyTarget.isContentEditable ||
          Boolean(keyTarget.closest('input, textarea, select, [contenteditable="true"]')));
      if (isEditingText && !e.altKey && !(e.ctrlKey || e.metaKey)) return;

      if (
        (e.altKey && e.key.toLowerCase() === 'p') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'k')
      ) {
        e.preventDefault();
        setShowActionPalette((prev) => !prev);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((prev) => !prev);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setShowCopilot((prev) => !prev);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setShowHealthDrawer((prev) => !prev);
        return;
      }

      if (e.altKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setShowOfflineGuide((prev) => !prev);
        return;
      }

      if (e.altKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        setShowCalculator((prev) => !prev);
        return;
      }

      if (e.altKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        const nextDensity = globalTableDensity === 'compact' ? 'comfortable' : 'compact';
        setGlobalTableDensity(nextDensity);
        showToast(
          nextDensity === 'compact'
            ? 'تراکم جداول مالی به حالت فشرده تغییر یافت.'
            : 'تراکم جداول مالی به حالت راحت (استاندارد) تغییر یافت.'
        );
        return;
      }

      if (e.altKey && (e.key === 'b' || e.key === 'B' || e.key === 'ذ')) {
        e.preventDefault();
        toggleSidebarCollapsed();
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key.toLowerCase() === 'f' || e.key === 'ب')) {
        e.preventDefault();
        toggleZenTableMode();
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key.toLowerCase() === 'l' || e.key === 'م')) {
        e.preventDefault();
        setSessionLockReason('manual');
        setSessionLocked(true);
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key.toLowerCase() === 'h' || e.key === 'ا')) {
        e.preventDefault();
        const enabled = togglePrivacyBlur();
        showToast(
          enabled
            ? 'حالت حریم خصوصی فعال شد — تمام مبالغ مالی تار شدند (Alt+H برای خروج).'
            : 'حالت حریم خصوصی غیرفعال شد و مبالغ مالی مجدداً نمایش داده می‌شوند.'
        );
        return;
      }

      switch (e.key) {
        case 'F1':
          e.preventDefault();
          setShowShortcuts((prev) => !prev);
          break;
        case 'F2':
          e.preventDefault();
          navigate('invoices', 'new-sale', 'inv-sale');
          break;
        case 'F3':
          e.preventDefault();
          navigate('vouchers', 'new-voucher', 'voucher-new');
          break;
        case 'F4':
          e.preventDefault();
          navigate('invoices', 'new-purchase', 'inv-purchase');
          break;
        case 'F5':
          e.preventDefault();
          navigate('parties', undefined, 'parties');
          break;
        case 'F6':
          e.preventDefault();
          navigate('inventory', undefined, 'inv-products');
          break;
        case 'F7':
          e.preventDefault();
          navigate('treasury', 'cheques', 'tr-cheques');
          break;
        case 'F8':
          e.preventDefault();
          navigate('corporate', 'payroll', 'corp-payroll');
          break;
        case 'F9':
          e.preventDefault();
          navigate('reports', 'trial', 'rep-trial');
          break;
        case 'F10':
          e.preventDefault();
          navigate('dashboard');
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    navigate,
    globalTableDensity,
    setGlobalTableDensity,
    showToast,
    toggleSidebarCollapsed,
    toggleZenTableMode,
    togglePrivacyBlur,
  ]);

  const getSidebarItemBadge = useCallback(
    (itemId: string): number => {
      if (itemId === 'treasury') return chequeAlertSummary.urgentAlerts.length;
      if (itemId === 'audit') return auditReport.errorCount + auditReport.warningCount;
      return 0;
    },
    [chequeAlertSummary.urgentAlerts.length, auditReport.errorCount, auditReport.warningCount]
  );

  const isSidebarItemActive = useCallback(
    (item: SidebarNavItem): boolean => {
      if (item.id === 'insights') {
        return activeModule === 'dashboard' && (moduleIntent === 'analytics' || activeSubKey === 'dash-analytics');
      }
      if (item.id === 'overview') {
        return activeModule === 'dashboard' && moduleIntent !== 'analytics' && activeSubKey !== 'dash-analytics';
      }
      return activeModule === item.module;
    },
    [activeModule, moduleIntent, activeSubKey]
  );

  const [openSectionGroups, setOpenSectionGroups] = useState<Record<string, boolean>>({
    analytics: false,
    finance: false,
    sales: false,
    inventory: false,
    workspace: false,
  });

  const [mobileOpenSectionGroups, setMobileOpenSectionGroups] = useState<Record<string, boolean>>({
    analytics: false,
    finance: false,
    sales: false,
    inventory: false,
    workspace: false,
  });

  const toggleSectionGroup = useCallback((groupId: string) => {
    setOpenSectionGroups((prev) => ({ ...prev, [groupId]: !(prev[groupId] ?? false) }));
  }, []);

  const toggleMobileSectionGroup = useCallback((groupId: string) => {
    setMobileOpenSectionGroups((prev) => ({ ...prev, [groupId]: !(prev[groupId] ?? false) }));
  }, []);

  const spatialOperator = useMemo<SpatialOperatorSummary>(
    () => ({
      fullName: activeOperator.fullName,
      roleLabel: RBAC_ROLE_LABELS[activeOperator.role].split('(')[0].trim(),
      profilePhotoData: profile.profilePhotoData,
      fallbackAvatarSrc: financeDirectorAvatar,
      avatarError,
      onAvatarError: () => setAvatarError(true),
    }),
    [activeOperator.fullName, activeOperator.role, profile.profilePhotoData, avatarError]
  );

  const breadcrumbText = getBreadcrumbLabel(activeModule, activeSubKey);
  const urgentAlertTotal = chequeAlertSummary.urgentAlerts.length + auditReport.errorCount;

  const quickCreatePopoverSlot = (
    <>

                {showQuickCreateMenu && (
                  <div
                    className={`fixed inset-0 ${Z_LAYER.popoverBackdrop}`}
                    onClick={() => setShowQuickCreateMenu(false)}
                    aria-hidden="true"
                  />
                )}
                <AnimatePresence>
                  {showQuickCreateMenu && (
                    <m.div
                      key="quick-create-popover"
                      initial={{ opacity: 0, y: -8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.97 }}
                        transition={GLOBAL_SPRING_TRANSITION}
                        className={`fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-56 ${Z_LAYER.popoverSurface} rounded-2xl apex-glass-popover p-1.5 text-right space-y-0.5 will-change-transform`}
                      >
                        <div className="px-2.5 py-1 text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/60 dark:border-white/[0.08] mb-1">
                          ثبت فوری عملیات مالی
                        </div>
                        {[
                          {
                            label: 'فاکتور فروش جدید',
                            icon: FileText,
                            accent: 'text-emerald-600 dark:text-emerald-400',
                            onClick: () => navigate('invoices', 'new-sale', 'inv-sale'),
                          },
                          {
                            label: 'فاکتور خرید جدید',
                            icon: FileSpreadsheet,
                            accent: 'text-sky-600 dark:text-sky-400',
                            onClick: () => navigate('invoices', 'new-purchase', 'inv-purchase'),
                          },
                          {
                            label: 'سند حسابداری جدید',
                            icon: BookOpen,
                            accent: 'text-[#3B66F5] dark:text-[#7C9BFF]',
                            onClick: () => navigate('vouchers', 'new-voucher', 'voucher-new'),
                          },
                          {
                            label: 'ثبت چک و خزانه',
                            icon: Landmark,
                            accent: 'text-amber-600 dark:text-amber-400',
                            onClick: () => navigate('treasury', 'cheques', 'tr-cheques'),
                          },
                        ].map((action) => {
                          const Icon = action.icon;
                          return (
                            <button
                              key={action.label}
                              type="button"
                              onClick={() => {
                                setShowQuickCreateMenu(false);
                                action.onClick();
                              }}
                              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-white/[0.08] transition-colors cursor-pointer text-right"
                            >
                              <Icon className={`w-4 h-4 shrink-0 ${action.accent}`} />
                              <span className="truncate">{action.label}</span>
                            </button>
                          );
                        })}
                    </m.div>
                  )}
                </AnimatePresence>
    </>
  );

  const toolsPopoverSlot = (
    <>

              {showToolsMenu && (
                <div
                  className={`fixed inset-0 ${Z_LAYER.popoverBackdrop}`}
                  onClick={() => setShowToolsMenu(false)}
                  aria-hidden="true"
                />
              )}
              <AnimatePresence>
                {showToolsMenu && (
                  <m.div
                    key="tools-popover"
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={GLOBAL_SPRING_TRANSITION}
                    className={`fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-[348px] max-h-[calc(100dvh-10.5rem)] sm:max-h-[82dvh] overflow-y-auto overscroll-y-contain ${Z_LAYER.popoverSurface} rounded-2xl apex-glass-popover p-2.5 text-right space-y-2 will-change-transform`}
                  >
                    {/* 2-Tab Segmented Switch: Quick Tools | Customize Top Bar */}
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200/70 dark:border-white/[0.08] min-w-0">
                      <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-slate-100/90 dark:bg-white/[0.06] flex-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => setToolsPopoverTab('tools')}
                          className={`min-w-0 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                            toolsPopoverTab === 'tools'
                              ? 'bg-white dark:bg-white/[0.06] text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">ابزارهای سریع</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setToolsPopoverTab('customize')}
                          className={`min-w-0 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                            toolsPopoverTab === 'customize'
                              ? 'bg-white dark:bg-white/[0.06] text-indigo-700 dark:text-indigo-300 shadow-xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">شخصی‌سازی نوار بالا</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowToolsMenu(false)}
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                        aria-label="بستن منو"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {toolsPopoverTab === 'tools' ? (
                      <div className="space-y-1.5">
                        {/* Always-reachable Search if user hid it from Top Bar */}
                        {!topBarPrefs.showSearch && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowToolsMenu(false);
                              setShowCommandPalette(true);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Search className="w-4 h-4 text-indigo-500 shrink-0" />
                              <span>جستجوی هوشمند سراسری</span>
                            </span>
                            <kbd className="font-code text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400">
                              Ctrl+K
                            </kbd>
                          </button>
                        )}

                        {/* Action Palette (Alt+P) */}
                        <button
                          type="button"
                          onClick={() => {
                            setShowToolsMenu(false);
                            setShowActionPalette(true);
                          }}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Command className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                            <span>پالت دستورات فوری حسابداری</span>
                          </span>
                          <kbd className="font-code text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400">
                            Alt+P
                          </kbd>
                        </button>

                        {/* Calculator */}
                        <button
                          type="button"
                          onClick={() => {
                            setShowToolsMenu(false);
                            setShowCalculator((prev) => !prev);
                          }}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Calculator className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                            <span>ماشین‌حساب حسابداری شناور</span>
                          </span>
                          <kbd className="font-code text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400">
                            Alt+C
                          </kbd>
                        </button>

                        {/* Alerts Center Shortcut (always reachable even if Bell hidden) */}
                        {!topBarPrefs.showAlerts && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowToolsMenu(false);
                              setShowAlertsDrawer(true);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Bell className="w-4 h-4 text-rose-500 shrink-0" />
                              <span>مرکز اعلان‌های مالی و فعالیت‌ها</span>
                            </span>
                            {chequeAlertSummary.urgentAlerts.length + auditReport.errorCount > 0 && (
                              <span className="font-code text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-600 text-white">
                                {toPersianDigits(
                                  chequeAlertSummary.urgentAlerts.length + auditReport.errorCount
                                )}
                              </span>
                            )}
                          </button>
                        )}

                        {/* Currency switch remains available in the tools menu */}
                        <button
                            type="button"
                            onClick={() => {
                              const nextUnit = profile.currencyUnit === 'IRT' ? 'IRR' : 'IRT';
                              setCurrencyUnit(nextUnit);
                              showToast(
                                nextUnit === 'IRT'
                                  ? 'واحد نمایش به «تومان» تغییر یافت.'
                                  : 'واحد نمایش به «ریال» تغییر یافت.'
                              );
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Wallet className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span>واحد پول نمایش برنامه</span>
                            </span>
                            <span className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                              {profile.currencyUnit === 'IRT' ? 'تومان' : 'ریال'}
                            </span>
                        </button>

                        {/* Fallback Theme & Privacy Controls if Appearance & Quick buttons hidden */}
                        {!topBarPrefs.showAppearance && !topBarPrefs.showQuickTheme && (
                          <button
                            type="button"
                            onClick={cycleThemeMode}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2">
                              {themeMode === 'dark' ? (
                                <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                              ) : themeMode === 'aura' ? (
                                <Flame className="w-4 h-4 text-orange-400 shrink-0" />
                              ) : (
                                <Moon className="w-4 h-4 text-indigo-500 shrink-0" />
                              )}
                              <span>تغییر پوسته نمایش</span>
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {themeMode === 'dark' ? 'تاریک' : themeMode === 'aura' ? 'اورا' : 'روشن'}
                            </span>
                          </button>
                        )}

                        {!topBarPrefs.showAppearance && !topBarPrefs.showQuickPrivacy && (
                          <button
                            type="button"
                            onClick={() => togglePrivacyBlur()}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2">
                              {privacyBlur ? (
                                <EyeOff className="w-4 h-4 text-amber-600 shrink-0" />
                              ) : (
                                <Eye className="w-4 h-4 text-slate-500 shrink-0" />
                              )}
                              <span>حالت حریم خصوصی (تارکردن مبالغ)</span>
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              {privacyBlur ? 'فعال' : 'خاموش'}
                            </span>
                          </button>
                        )}

                        {!topBarPrefs.showCloudSync && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowToolsMenu(false);
                              navigate('settings', 'local-folder-mesh', 'tool-settings');
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Network className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                              <span>همگام‌سازی P2P و بکاپ محلی</span>
                            </span>
                            <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                              {localMesh.connectedPeerCount > 0
                                ? `${toPersianDigits(localMesh.connectedPeerCount)} همتا`
                                : 'محلی'}
                            </span>
                          </button>
                        )}

                        {/* Full-Width Zen Table Mode */}
                        <button
                          type="button"
                          onClick={() => {
                            setShowToolsMenu(false);
                            toggleZenTableMode();
                          }}
                          className="hidden lg:flex w-full items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            {zenTableMode ? (
                              <Minimize2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                            ) : (
                              <Maximize2 className="w-4 h-4 text-slate-500 shrink-0" />
                            )}
                            <span>نمای تمام‌عرض جداول (بدون منوی کناری)</span>
                          </span>
                          <kbd className="font-code text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400">
                            Alt+F
                          </kbd>
                        </button>

                        {/* Table Density Switch */}
                        <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            تراکم جداول مالی
                          </span>
                          <TableDensityToggle variant="segmented" />
                        </div>

                        {/* Ledger Health & Instant Local Backup */}
                        <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06] space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                              <ShieldCheck
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  auditReport.errorCount > 0
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              />
                              <span>
                                {auditReport.errorCount > 0
                                  ? `${toPersianDigits(auditReport.errorCount)} خطای تراز شناسایی شد`
                                  : 'سلامت و تراز دفاتر مطلوب'}
                              </span>
                            </span>
                            <span className="font-code text-[10px] text-slate-500 dark:text-slate-400">
                              {lastLocalBackupAt ? toPersianDigits(lastLocalBackupAt) : 'بکاپ محلی'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setShowToolsMenu(false);
                              void triggerLocalBackupNow(false);
                            }}
                            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-950/80 text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            <HardDrive className="w-3.5 h-3.5 shrink-0" />
                            <span>ثبت پشتیبان فوری روی دستگاه</span>
                          </button>
                        </div>

                        {/* Native PWA Notifications Quick Control */}
                        {nativeNotifications.isSupported && (
                          <div className="px-2.5 py-2 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between gap-2 text-[11px]">
                            <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium truncate">
                              {nativeNotifications.permission === 'granted' &&
                              nativeNotifications.prefs.enabled ? (
                                <BellRing className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              ) : (
                                <BellOff className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              )}
                              <span className="truncate">اعلان بومی سررسید چک</span>
                            </span>
                            {nativeNotifications.permission === 'default' ? (
                              <button
                                type="button"
                                onClick={() => void nativeNotifications.requestPermission()}
                                className="spatial-cta-gradient px-2.5 py-1 rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                              >
                                فعال‌سازی
                              </button>
                            ) : nativeNotifications.permission === 'granted' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  nativeNotifications.updatePrefs({
                                    enabled: !nativeNotifications.prefs.enabled,
                                  })
                                }
                                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 font-medium cursor-pointer whitespace-nowrap"
                              >
                                {nativeNotifications.prefs.enabled ? 'فعال' : 'متوقف'}
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap">مسدود</span>
                            )}
                          </div>
                        )}

                        {/* System Settings Link */}
                        <button
                          type="button"
                          onClick={() => {
                            setShowToolsMenu(false);
                            navigate('settings', undefined, 'tool-settings');
                          }}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2">
                            <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                            <span>تنظیمات سیستم و راهنما</span>
                          </span>
                        </button>
                      </div>
                    ) : (
                      /* TAB 2: TOP BAR CUSTOMIZATION */
                      (() => {
                        const activePreset = detectActiveTopBarPreset(topBarPrefs);
                        const activeBtnCount = countVisibleTopBarButtons(topBarPrefs);
                        return (
                          <div className="space-y-2.5 px-0.5">
                            {/* Quick Presets */}
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  چیدمان آماده · {toPersianDigits(activeBtnCount)} از{' '}
                                  {toPersianDigits(TOPBAR_BUTTON_KEYS.length)} دکمه فعال
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    resetTopBarPrefs();
                                    showToast('چیدمان نوار بالا به حالت پیش‌فرض بازنشانی شد.');
                                  }}
                                  className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>بازنشانی</span>
                                </button>
                              </div>
                              <div className="grid grid-cols-3 gap-1">
                                {(['minimal', 'balanced', 'full'] as TopBarPresetId[]).map((presetId) => {
                                  const isSelected = activePreset === presetId;
                                  return (
                                    <button
                                      key={presetId}
                                      type="button"
                                      onClick={() => {
                                        applyTopBarPreset(presetId);
                                        showToast(`چیدمان نوار بالا روی «${TOPBAR_PRESETS[presetId].label}» تنظیم شد.`);
                                      }}
                                      className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                                        isSelected
                                          ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                          : 'border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.04] hover:border-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 text-slate-700 dark:text-slate-200'
                                      }`}
                                    >
                                      {TOPBAR_PRESETS[presetId].label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Glass Translucency Selector for Top Bar & Tabs Strip */}
                            <div className="space-y-1.5 pt-1 border-t border-slate-200/70 dark:border-white/[0.08]">
                              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                میزان شیشه‌ای بودن نوار بالا و نوار تب‌ها
                              </div>
                              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-slate-100/80 dark:bg-white/[0.05]">
                                {TOPBAR_GLASS_OPTIONS.map((opt) => {
                                  const active = topBarPrefs.glassStyle === opt.id;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => updateTopBarPrefs({ glassStyle: opt.id })}
                                      className={`py-1 px-2 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                                        active
                                          ? 'bg-white dark:bg-white/[0.06] text-indigo-700 dark:text-indigo-300 shadow-xs'
                                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Individual Top Bar Button Toggles */}
                            <div className="space-y-1 pt-1 border-t border-slate-200/70 dark:border-white/[0.08]">
                              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                دکمه‌های قابل نمایش در نوار بالا
                              </div>
                              <div className="grid grid-cols-1 gap-0.5">
                                {(
                                  [
                                    { key: 'showSearch', label: 'نوار جستجوی هوشمند (Ctrl+K)' },
                                    { key: 'showQuickCreate', label: 'دکمه ثبت سریع سند و فاکتور (+ جدید)' },
                                    { key: 'showCalculator', label: 'ماشین‌حساب شناور (Alt+C)' },
                                    { key: 'showAlerts', label: 'زنگوله مرکز اعلان‌های مالی' },
                                    { key: 'showCloudSync', label: 'دکمه وضعیت همگام‌سازی P2P و آفلاین' },
                                    { key: 'showAppearance', label: 'استودیو ظاهر و پالت رنگی' },
                                    { key: 'showQuickTheme', label: 'تغییر تک‌کلیک پوسته (روشن/تاریک/اورا)' },
                                    { key: 'showQuickPrivacy', label: 'مخفی‌سازی تک‌کلیک مبالغ (Alt+H)' },
                                    { key: 'showTableDensity', label: 'تغییر سریع تراکم جداول (Alt+D)' },
                                    { key: 'showActionPalette', label: 'پالت دستورات فوری (Alt+P)' },
                                  ] as Array<{ key: (typeof TOPBAR_BUTTON_KEYS)[number]; label: string }>
                                ).map((item) => {
                                  const enabled = topBarPrefs[item.key];
                                  return (
                                    <button
                                      key={item.key}
                                      type="button"
                                      role="switch"
                                      aria-checked={enabled}
                                      onClick={() => updateTopBarPrefs({ [item.key]: !enabled })}
                                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/60 dark:hover:bg-white/[0.06] text-[11.5px] transition-colors cursor-pointer"
                                    >
                                      <span className="text-slate-700 dark:text-slate-200 font-medium truncate">
                                        {item.label}
                                      </span>
                                      <span
                                        className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                                          enabled
                                            ? 'bg-indigo-600 justify-start'
                                            : 'bg-slate-300 dark:bg-white/[0.1] justify-end'
                                        }`}
                                      >
                                        <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Lower Bars, Height & Sticky Behavior */}
                            <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/[0.08] space-y-0.5">
                              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                نوارهای کمکی و چیدمان هدر
                              </div>
                              {(
                                [
                                  { key: 'showTabsBar', label: 'نمایش نوار تب‌های باز زیر هدر' },
                                  { key: 'showBreadcrumbBar', label: 'نمایش نوار مسیر صفحه (Breadcrumb)' },
                                  { key: 'stickyHeader', label: 'ثابت ماندن نوار بالا هنگام اسکرول' },
                                  { key: 'compactBar', label: 'حالت فشرده نوار بالا (فضای کاری بیشتر)' },
                                ] as Array<{
                                  key: 'showTabsBar' | 'showBreadcrumbBar' | 'stickyHeader' | 'compactBar';
                                  label: string;
                                }>
                              ).map((item) => {
                                const enabled = topBarPrefs[item.key];
                                return (
                                  <button
                                    key={item.key}
                                    type="button"
                                    role="switch"
                                    aria-checked={enabled}
                                    onClick={() => updateTopBarPrefs({ [item.key]: !enabled })}
                                    className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl hover:bg-white/60 dark:hover:bg-white/[0.06] text-[11.5px] transition-colors cursor-pointer"
                                  >
                                    <span className="text-slate-700 dark:text-slate-200 font-medium truncate">
                                      {item.label}
                                    </span>
                                    <span
                                      className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                                        enabled
                                          ? 'bg-teal-600 justify-start'
                                          : 'bg-slate-300 dark:bg-white/[0.1] justify-end'
                                      }`}
                                    >
                                      <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()
                    )}
                  </m.div>
                )}
              </AnimatePresence>
    </>
  );

  const accountPopoverSlot = (
    <>

              {showAccountMenu && (
                <div
                  className={`fixed inset-0 ${Z_LAYER.popoverBackdrop}`}
                  onClick={() => setShowAccountMenu(false)}
                  aria-hidden="true"
                />
              )}
              <AnimatePresence>
                {showAccountMenu && (
                  <m.div
                    key="account-popover"
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={GLOBAL_SPRING_TRANSITION}
                    className={`fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-64 max-h-[calc(100dvh-10.5rem)] sm:max-h-[82dvh] overflow-y-auto overscroll-y-contain ${Z_LAYER.popoverSurface} rounded-2xl apex-glass-popover p-2 text-right space-y-1 will-change-transform`}
                  >
                    {/* User Summary */}
                    <div className="px-2.5 py-2 border-b border-slate-100 dark:border-white/[0.06]">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {activeOperator.fullName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {RBAC_ROLE_LABELS[activeOperator.role].split('(')[0].trim()}
                        {localMesh.selectedDeviceProfile
                          ? ` · ${localMesh.selectedDeviceProfile.shortLabel}`
                          : ' · حالت محلی PWA'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        avatarInputRef.current?.click();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      <Camera className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>تغییر عکس پروفایل</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        navigate('settings', 'rbac', 'tool-rbac');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      <Users className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>پروفایل و دسترسی‌ها (RBAC)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        navigate('settings', undefined, 'tool-settings');
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      <Settings className="w-4 h-4 text-slate-500 shrink-0" />
                      <span>تنظیمات سیستم</span>
                    </button>

                    <div className="pt-1 border-t border-slate-100 dark:border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => {
                          setShowAccountMenu(false);
                          navigate('settings', 'local-folder-mesh', 'tool-settings');
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/35 transition-colors cursor-pointer"
                      >
                        <Network className="w-4 h-4 shrink-0" />
                        <span>تنظیمات شبکه ۳ دستگاه (P2P)</span>
                      </button>
                    </div>
                  </m.div>
                )}
              </AnimatePresence>
    </>
  );

  return (
    <LazyMotion features={domMax} strict>
    <MotionConfig
      transition={GLOBAL_SPRING_TRANSITION}
      reducedMotion={appearancePrefs.reducedMotion ? 'always' : 'user'}
    >
    <div className="apex-obsidian-workspace-frame relative h-full h-dvh w-full overflow-hidden flex flex-col bg-transparent text-[#0F172A] dark:text-[#F1F5F9] transition-colors">
      {/* Symmetrical Left & Right Ambient Viewport Edge Glows (Desktop & Mobile, All 3 Themes) */}
      <span aria-hidden="true" className="apex-desktop-edge-glow-right block pointer-events-none" />
      <span aria-hidden="true" className="apex-desktop-edge-glow-left block pointer-events-none" />

      <a
        href="#main-accounting-viewport"
        className={`sr-only focus:not-sr-only focus:fixed focus:top-2 focus:right-2 ${Z_LAYER.skipLink} focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#22D3EE] focus:text-[#060911] focus:text-xs focus:font-bold`}
      >
        پرش به محتوای اصلی
      </a>

      {/* Unified Full-Width Top Command Bar (Spans above both Sidebar and Main Content on Desktop) */}
      <SpatialTopCommandBar
        topBarPrefs={topBarPrefs}
        zenTableMode={zenTableMode}
        onToggleZenTableMode={toggleZenTableMode}
        breadcrumbText={breadcrumbText}
        fiscalYear={profile.fiscalYear}
        liveClockFa={liveClockFa}
        alertCount={urgentAlertTotal}
        privacyBlur={privacyBlur}
        themeMode={themeMode}
        showCalculator={showCalculator}
        showQuickCreateMenu={showQuickCreateMenu}
        showToolsMenu={showToolsMenu}
        showAccountMenu={showAccountMenu}
        isOnline={isOnline}
        operator={spatialOperator}
        onNavigateDashboard={() => navigate('dashboard')}
        onOpenCommandPalette={() => setShowCommandPalette(true)}
        onOpenActionPalette={() => setShowActionPalette(true)}
        onToggleCalculator={() => setShowCalculator((prev) => !prev)}
        onOpenAlertsDrawer={() => {
          window.dispatchEvent(new Event('apex:close-topbar-popovers'));
          setShowCloudPopover(false);
          setShowQuickCreateMenu(false);
          setShowToolsMenu(false);
          setShowAccountMenu(false);
          setShowAlertsDrawer(true);
        }}
        onTogglePrivacyBlur={() => togglePrivacyBlur()}
        onCycleThemeMode={cycleThemeMode}
        onToggleQuickCreateMenu={() => {
          window.dispatchEvent(new Event('apex:close-topbar-popovers'));
          setShowCloudPopover(false);
          setShowToolsMenu(false);
          setShowAccountMenu(false);
          setShowQuickCreateMenu((p) => !p);
        }}
        onToggleToolsMenu={() => {
          window.dispatchEvent(new Event('apex:close-topbar-popovers'));
          setShowCloudPopover(false);
          setShowQuickCreateMenu(false);
          setShowAccountMenu(false);
          setShowToolsMenu((p) => !p);
        }}
        onToggleAccountMenu={() => {
          window.dispatchEvent(new Event('apex:close-topbar-popovers'));
          setShowCloudPopover(false);
          setShowQuickCreateMenu(false);
          setShowToolsMenu(false);
          setShowAccountMenu((p) => !p);
        }}
        meshWidgetSlot={
          <HeaderMeshStatusWidget
            localMesh={localMesh}
            isOnline={isOnline}
            deviceLabel={deviceLabel}
            mehranProfilePhoto={profile.profilePhotoData}
            combinedPendingQueueCount={combinedPendingQueueCount}
            conflictDefaultMode={conflictDefaultMode}
            onUpdateConflictMode={updateConflictDefaultMode}
            lastLocalBackupAt={lastLocalBackupAt}
            localSnapshotCount={localSnapshots.length}
            onTriggerLocalBackup={() => void triggerLocalBackupNow(false)}
            open={showCloudPopover}
            onToggle={() => {
              window.dispatchEvent(new Event('apex:close-topbar-popovers'));
              setShowQuickCreateMenu(false);
              setShowToolsMenu(false);
              setShowAccountMenu(false);
              setShowCloudPopover((p) => !p);
            }}
            onClose={() => setShowCloudPopover(false)}
            onOpenP2PSettings={() => navigate('settings', 'local-folder-mesh', 'tool-settings')}
            onOpenLocalBackupSettings={() => navigate('settings', 'local-backup', 'tool-local-backup')}
            onOpenQueueMonitor={() => setShowQueueMonitor(true)}
            onOpenAuditLog={() => navigate('audit', 'p2p_mesh_log', 'audit-center')}
          />
        }
        appearanceStudioSlot={
          <AppearanceStudioPopover
            themeMode={themeMode}
            onSelectThemeMode={(mode) => applyThemeMode(mode)}
            onSwitchToDark={() => applyThemeMode('dark')}
            onOpenAdvancedTheme={() => navigate('settings', 'ui-theme', 'tool-ui-theme')}
            onOpenChange={(isOpen) => {
              if (isOpen) {
                setShowCloudPopover(false);
                setShowQuickCreateMenu(false);
                setShowToolsMenu(false);
                setShowAccountMenu(false);
              }
            }}
          />
        }
        quickCreatePopoverSlot={quickCreatePopoverSlot}
        toolsPopoverSlot={toolsPopoverSlot}
        accountPopoverSlot={accountPopoverSlot}
        avatarInputSlot={
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label="انتخاب عکس پروفایل"
            onChange={handleAvatarFileChange}
          />
        }
        tabsBarSlot={
          topBarPrefs.showTabsBar ? (
            <WorkspaceTabsBar
              activeModule={activeModule}
              activeSubKey={activeSubKey}
              moduleIntent={moduleIntent}
              barGlassStyle={topBarPrefs.glassStyle}
              hasBelowBar={topBarPrefs.showBreadcrumbBar}
              onNavigate={navigate}
            />
          ) : null
        }
        breadcrumbBarSlot={
          topBarPrefs.showBreadcrumbBar ? (
            <SmartBreadcrumbBar
              activeModule={activeModule}
              activeSubKey={activeSubKey}
              moduleIntent={moduleIntent}
              history={navHistory}
              barGlassStyle={topBarPrefs.glassStyle}
              onNavigate={navigate}
              onGoBack={handleGoBack}
              canGoBack={navHistory.length > 1}
              zenTableMode={zenTableMode}
              onToggleZenTableMode={toggleZenTableMode}
            />
          ) : null
        }
      />

      <SpatialMobileDrawer
        open={mobileMenuOpen}
        sections={VIDEO_SIDEBAR_SECTIONS}
        mobileOpenSectionGroups={mobileOpenSectionGroups}
        onToggleMobileSectionGroup={toggleMobileSectionGroup}
        isSidebarItemActive={isSidebarItemActive}
        getSidebarItemBadge={getSidebarItemBadge}
        drawerPanelRef={mobileDrawerPanelRef}
        onTouchStart={handleMobileDrawerTouchStart}
        onTouchMove={handleMobileDrawerTouchMove}
        onTouchEnd={handleMobileDrawerTouchEnd}
        themeMode={themeMode}
        onCycleThemeMode={cycleThemeMode}
        currencyUnit={profile.currencyUnit}
        onToggleCurrencyUnit={() =>
          setCurrencyUnit(profile.currencyUnit === 'IRT' ? 'IRR' : 'IRT')
        }
        audioEnabled={audioEnabled}
        onToggleAudio={() => setAudioEnabled(!audioEnabled)}
        operator={spatialOperator}
        onPrefetchModule={prefetchModule}
        onClose={() => setMobileMenuOpen(false)}
        onNavigate={navigate}
      />

      {/* Workspace Body Below Top Bar: Right Desktop Sidebar + Main Content Viewport */}
      <div className="flex-1 min-h-0 flex flex-row overflow-hidden relative">
        <SpatialDesktopSidebar
          sections={VIDEO_SIDEBAR_SECTIONS}
          openSectionGroups={openSectionGroups}
          onToggleSectionGroup={toggleSectionGroup}
          isSidebarItemActive={isSidebarItemActive}
          getSidebarItemBadge={getSidebarItemBadge}
          isSideRailCollapsed={isSideRailCollapsed}
          isSidebarMenuExpanded={isSidebarMenuExpanded}
          isCompactViewport={isCompactViewport}
          isOverlaySidebarViewport={isOverlaySidebarViewport}
          isResizingSidebar={isResizingSidebar}
          sidebarWidth={sidebarWidth}
          zenTableMode={zenTableMode}
          fiscalYear={profile.fiscalYear}
          connectedPeerCount={localMesh.connectedPeerCount}
          operator={spatialOperator}
          hoveredSlimTip={hoveredSlimTip}
          onSetHoveredSlimTip={setHoveredSlimTip}
          onToggleSidebarMode={handleToggleSidebarMode}
          onResizeStart={handleSidebarResizeStart}
          onResetSidebarWidth={() => {
            setSidebarWidth(224);
            try {
              window.localStorage.setItem('apex_sidebar_width_v1', '224');
            } catch {
              // ignore
            }
          }}
          onPrefetchModule={prefetchModule}
          onNavigate={navigate}
        />

        {/* Main Content Viewport */}
        <div className="flex-1 min-w-0 min-h-0 h-full overflow-hidden relative flex flex-col">
        {/* Active Module Viewport — instant non-blocking switch (no exit waterfall delay) */}
        <main
          id="main-accounting-viewport"
          data-tour="main-viewport"
          tabIndex={-1}
          onScroll={() => {
            if (hoveredSlimTip) setHoveredSlimTip(null);
          }}
          className={`apex-autohide-scroll flex-1 min-w-0 min-h-0 overflow-y-auto overflow-x-hidden px-3 sm:px-4 lg:px-5 pt-2 sm:pt-3 scroll-pt-4 pb-32 md:pb-16 ${
            zenTableMode ? 'max-w-none' : 'max-w-[1440px]'
          } w-full mx-auto focus:outline-none`}
        >
          <AnimatePresence mode="wait" initial={false}>
          <m.div
            key={activeModule === 'dashboard' && activeSubKey === 'dash-analytics' ? 'dashboard:analytics' : activeModule}
            initial={{ opacity: 0, y: 12, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.995, transition: { duration: 0.11, ease: [0.4, 0, 1, 1] } }}
            transition={GLOBAL_SPRING_TRANSITION}
            className="min-w-0 max-w-full will-change-transform"
          >
            <Suspense fallback={<ModuleSkeletonFallback activeModule={activeModule} />}>
                {activeModule === 'dashboard' && (
                  <DashboardView
                    onNavigate={navigate}
                    onOpenCopilot={() => setShowCopilot(true)}
                    localMesh={localMesh}
                    onOpenQueueMonitor={() => setShowQueueMonitor(true)}
                    onOpenSystemHealth={() => setShowHealthDrawer(true)}
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'invoices' && (
                  <InvoicesView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'vouchers' && (
                  <VouchersView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                    onNavigate={navigate}
                  />
                )}
                {activeModule === 'audit' && (
                  <AuditView
                    onNavigate={navigate}
                    onOpenSystemHealth={() => setShowHealthDrawer(true)}
                    onOpenQueueMonitor={() => setShowQueueMonitor(true)}
                    localMesh={localMesh}
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'accounts' && (
                  <AccountsView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'parties' && (
                  <PartiesView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'inventory' && (
                  <InventoryView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'treasury' && (
                  <TreasuryView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'currencies' && (
                  <CurrenciesView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                    onNavigate={navigate}
                  />
                )}
                {activeModule === 'commercial' && (
                  <ImportAndSubcontractView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'corporate' && (
                  <CorporateView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'finance-ops' && (
                  <FinanceOpsView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'warehouse-crm' && (
                  <WarehouseCrmOpsView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                  />
                )}
                {activeModule === 'reports' && (
                  <ReportsView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                    onNavigate={navigate}
                  />
                )}
                {activeModule === 'studio' && <BrandStudioView />}
                {activeModule === 'settings' && (
                  <SettingsView
                    initialIntent={moduleIntent}
                    clearIntent={() => setModuleIntent(undefined)}
                    localMesh={localMesh}
                    nativeNotifications={nativeNotifications}
                    urgentChequeCount={chequeAlertSummary.urgentAlerts.length}
                    onNavigate={navigate}
                    onOpenQueueMonitor={() => setShowQueueMonitor(true)}
                    themeMode={themeMode}
                    onSelectThemeMode={applyThemeMode}
                  />
                )}
            </Suspense>
          </m.div>
          </AnimatePresence>
        </main>

        {/* Dedicated Spatial Obsidian Desktop Bottom Strip & Mobile Floating Bottom Dock */}
        <SpatialDesktopFooterStrip
          isOnline={isOnline}
          onToggleCloudPopover={() => setShowCloudPopover((p) => !p)}
          onOpenReports={() => navigate('reports', 'trial', 'rep-trial')}
          onOpenActionPalette={() => setShowActionPalette(true)}
          onToggleCalculator={() => setShowCalculator((prev) => !prev)}
        />

        <SpatialMobileBottomDock
          activeModule={activeModule}
          mobileMenuOpen={mobileMenuOpen}
          glassStyle={topBarPrefs.glassStyle}
          onPrefetchModule={prefetchModule}
          onNavigate={navigate}
          onToggleDrawer={handleToggleSidebarMode}
        />
        </div>
      </div>

      {/* Global Floating Obsidian Pill Feedback Toast */}
      <AnimatePresence>
        {toast && (
          <m.div
            key={toast}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 22, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={GLOBAL_SPRING_TRANSITION}
            className={`apex-toast-surface fixed bottom-[calc(env(safe-area-inset-bottom,0px)+142px)] md:bottom-5 left-1/2 -translate-x-1/2 ${Z_LAYER.toast} max-w-[92vw] inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl text-xs font-medium no-print will-change-transform`}
          >
            <CheckCircle2 className="apex-toast-icon w-4 h-4 shrink-0" />
            <span className="leading-relaxed">{toast}</span>
          </m.div>
        )}
      </AnimatePresence>

      {/* Global Overlays (mounted with AnimatePresence for smooth scale/blur/slide exit transitions) */}
      {showShortcuts && (
        <ShortcutHelpModal
          open={showShortcuts}
          onClose={() => setShowShortcuts(false)}
          onNavigate={navigate}
        />
      )}
      <SmartGlobalSearchModal
        open={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        onNavigate={navigate}
      />
      <AccountingActionPalette
        open={showActionPalette}
        onClose={() => setShowActionPalette(false)}
        onNavigate={navigate}
        darkMode={darkMode}
        themeMode={themeMode}
        onToggleDarkMode={cycleThemeMode}
        onOpenAuditPrint={() => {
          prefetchDrawer('print-preview');
          setShowQuickAuditPrint(true);
        }}
      />
      <UndoHistoryToast onAfterUndo={(msg) => showToast(msg)} />
      <FloatingTapeCalculator
        open={showCalculator}
        onClose={() => setShowCalculator(false)}
        onNotify={(msg) => showToast(msg)}
      />
      <SmartAlertsActivityDrawer
        open={showAlertsDrawer}
        onClose={() => setShowAlertsDrawer(false)}
        onNavigate={navigate}
      />
      <Suspense fallback={<DrawerSkeletonFallback />}>
        {showQuickAuditPrint && (
          <PrintPreviewModal
            open={showQuickAuditPrint}
            onClose={() => setShowQuickAuditPrint(false)}
            initialMode="audit-pack"
          />
        )}
        {showCopilot && (
          <SmartCopilotDrawer
            open={showCopilot}
            onClose={() => setShowCopilot(false)}
            onNavigate={navigate}
            activeModule={activeModule}
            localSyncMeta={{
              pendingOutboxCount: localMesh.pendingOutboxCount,
              connectedPeerCount: localMesh.connectedPeerCount,
              meshConfigured: Boolean(localMesh.selectedPeerId),
              localFolderConfigured: Boolean(localMesh.localFolderStatus?.folderName),
              snapshotsCount: localSnapshots.length,
              lastBackupAt: lastLocalBackupAt,
            }}
          />
        )}
        {showHealthDrawer && (
          <SystemHealthDrawer
            open={showHealthDrawer}
            onClose={() => setShowHealthDrawer(false)}
            onNavigate={navigate}
            pendingOfflineQueueCount={combinedPendingQueueCount}
            conflictPolicy={conflictPolicy}
            localMesh={localMesh}
            onOpenQueueMonitor={() => setShowQueueMonitor(true)}
          />
        )}
        {showQueueMonitor && (
          <OfflineQueueMonitorDrawer
            open={showQueueMonitor}
            onClose={() => setShowQueueMonitor(false)}
            localMesh={localMesh}
            onOpenAuditLog={() => navigate('audit', 'p2p_mesh_log', 'audit-center')}
          />
        )}
        {showOfflineGuide && (
          <OfflineSmartGuideDrawer
            open={showOfflineGuide}
            onClose={() => setShowOfflineGuide(false)}
            activeModule={activeModule}
            onNavigate={navigate}
            localMesh={localMesh}
            onOpenQueueMonitor={() => setShowQueueMonitor(true)}
          />
        )}
        {showUniversalExcelImport && (
          <UniversalExcelImportModal
            open={showUniversalExcelImport}
            initialEntity={mapActiveModuleToExcelEntity(activeModule)}
            onClose={() => setShowUniversalExcelImport(false)}
          />
        )}
      </Suspense>
      <MeshInitialSetupModal localMesh={localMesh} />
      <SessionLockModal
        open={sessionLocked}
        reason={sessionLockReason}
        onUnlock={(info) => {
          setSessionLocked(false);
          if (info?.switchedOperatorName) {
            showToast(`کاربر فعال به «${info.switchedOperatorName}» تغییر یافت.`);
          }
        }}
      />
      <SyncConflictResolutionModal
        conflict={localMesh.pendingMeshConflict}
        pendingOutboxCount={localMesh.pendingOutboxCount}
        isResolving={localMesh.isResolvingMeshConflict}
        onResolve={async (choice, rememberAsDefault, options) => {
          const ok = await localMesh.resolvePendingMeshConflict(choice, rememberAsDefault, options);
          if (ok && rememberAsDefault && choice !== 'merge_safe') {
            updateConflictDefaultMode(choice);
          }
          return ok;
        }}
        onDismiss={() => localMesh.dismissPendingMeshConflict()}
      />
      <OfflineIndicator onOpenHealth={() => setShowHealthDrawer(true)} />
      <PwaInstallPromptBanner />
      <PwaUpdateBanner
        onCreatePreUpdateBackup={() => createPreUpdateSafetyBackup('pwa_update')}
      />
      <InteractiveOnboardingTour
        open={showOnboardingTour}
        onClose={() => setShowOnboardingTour(false)}
      />
      <ExitConfirmationModal
        open={showExitConfirmModal}
        isBackingUp={isExitingWithBackup}
        onConfirmWithBackup={handleExitWithBackup}
        onConfirmWithoutBackup={performCleanExit}
        onCancel={handleCancelExit}
      />
      <FlyToTargetOverlay />

      {/* Floating Bottom-Right Animated Mascot Plush AI Button */}
      <div className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] md:bottom-5 end-4 z-40 no-print">
        <MascotButton onClick={() => setShowAiAssistant(true)} size={58} />
      </div>

      <FloatingAiAssistantDrawer
        open={showAiAssistant}
        onClose={() => setShowAiAssistant(false)}
        currentTheme={themeMode}
        onThemeChange={(newTheme) => applyThemeMode(newTheme)}
        onNavigate={(mod, intent, subKey) => navigate(mod, intent, subKey)}
        onToggleZen={toggleZenTableMode}
        onTogglePrivacy={() => togglePrivacyBlur()}
        onToggleDensity={() => setGlobalTableDensity(globalTableDensity === 'compact' ? 'comfortable' : 'compact')}
        onTriggerBackup={() => triggerLocalBackupNow(true)}
        auditErrorCount={auditReport.errorCount}
        urgentChequesCount={chequeAlertSummary.urgentAlerts.length}
        onOpenTimeMachine={() => {
          setShowAiAssistant(false);
          setShowTimeMachineModal(true);
        }}
      />
      <FinancialTimeMachineModal
        open={showTimeMachineModal}
        onClose={() => setShowTimeMachineModal(false)}
      />
    </div>
    </MotionConfig>
    </LazyMotion>
  );
}

initGlobalOriginAwarenessTracker();
