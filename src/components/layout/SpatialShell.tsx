import React from 'react';
import { AnimatePresence, LayoutGroup, m } from 'framer-motion';
import { GLOBAL_SPRING_TRANSITION } from '../../lib/smartMotion';
import {
  Bell,
  Calculator,
  ChevronDown,
  CircleDollarSign,
  Clock,
  Command,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  Flame,
  LayoutGrid,
  Menu,
  Moon,
  Package,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RefreshCw,
  Search,
  SquarePen,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ActiveModule } from '../../types/accounting';
import type { TopBarGlassStyle, TopBarPreferences } from '../../lib/topBarPreferences';
import { TableDensityToggle } from '../TableDensityToggle';
import { Z_LAYER } from '../../lib/zIndex';
import { toPersianDigits } from '../../shared/format';

export interface SpatialSidebarNavItem {
  id: string;
  label: string;
  module: ActiveModule;
  intent?: string;
  subKey?: string;
  icon: React.ComponentType<{ className?: string }>;
  dotAccent?: boolean;
  shortcut?: string;
}

export interface SpatialSidebarNavSection {
  id: string;
  title: string;
  icon?: React.ComponentType<{ className?: string }>;
  items: SpatialSidebarNavItem[];
}

export interface SpatialHoveredSlimTip {
  item: SpatialSidebarNavItem;
  badge: number;
  top: number;
  right: number;
}

export interface SpatialOperatorSummary {
  fullName: string;
  roleLabel: string;
  profilePhotoData?: string;
  fallbackAvatarSrc: string;
  avatarError: boolean;
  onAvatarError: () => void;
}

const SpatialAvatarBadge: React.FC<{
  operator: SpatialOperatorSummary;
  sizeClass: string;
  ringClass: string;
}> = ({ operator, sizeClass, ringClass }) => (
  <span className={`block ${sizeClass} rounded-full overflow-hidden shrink-0 ${ringClass}`}>
    {operator.profilePhotoData && !operator.avatarError ? (
      <img
        src={operator.profilePhotoData}
        alt={`عکس پروفایل ${operator.fullName}`}
        onError={operator.onAvatarError}
        className="w-full h-full rounded-full object-cover"
      />
    ) : !operator.avatarError ? (
      <img
        src={operator.fallbackAvatarSrc}
        alt={operator.fullName}
        referrerPolicy="no-referrer"
        onError={operator.onAvatarError}
        className="w-full h-full rounded-full object-cover"
      />
    ) : (
      <span className="w-full h-full rounded-full bg-gradient-to-br from-cyan-500 to-indigo-500 text-white flex items-center justify-center text-[11px] font-bold">
        {operator.fullName.slice(0, 1)}
      </span>
    )}
  </span>
);

/* ============================================================================
   1. DESKTOP RIGHT RTL FLOATING SIDEBAR RAIL (>= 768px)
   ============================================================================ */

export interface SpatialDesktopSidebarProps {
  sections: SpatialSidebarNavSection[];
  openSectionGroups: Record<string, boolean>;
  onToggleSectionGroup: (groupId: string) => void;
  isSidebarItemActive: (item: SpatialSidebarNavItem) => boolean;
  getSidebarItemBadge: (itemId: string) => number;
  isSideRailCollapsed: boolean;
  isSidebarMenuExpanded: boolean;
  isCompactViewport: boolean;
  isOverlaySidebarViewport: boolean;
  isResizingSidebar: boolean;
  sidebarWidth: number;
  zenTableMode: boolean;
  fiscalYear: string;
  connectedPeerCount: number;
  operator: SpatialOperatorSummary;
  hoveredSlimTip: SpatialHoveredSlimTip | null;
  onSetHoveredSlimTip: React.Dispatch<React.SetStateAction<SpatialHoveredSlimTip | null>>;
  onToggleSidebarMode: () => void;
  onResizeStart: (e: React.PointerEvent<HTMLDivElement>) => void;
  onResetSidebarWidth: () => void;
  onPrefetchModule: (mod: ActiveModule) => void;
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
}

export const SpatialDesktopSidebar: React.FC<SpatialDesktopSidebarProps> = ({
  sections,
  openSectionGroups,
  onToggleSectionGroup,
  isSidebarItemActive,
  getSidebarItemBadge,
  isSideRailCollapsed,
  isSidebarMenuExpanded,
  isCompactViewport,
  isOverlaySidebarViewport,
  isResizingSidebar,
  sidebarWidth,
  zenTableMode,
  fiscalYear,
  connectedPeerCount,
  operator,
  hoveredSlimTip,
  onSetHoveredSlimTip,
  onToggleSidebarMode,
  onResizeStart,
  onResetSidebarWidth,
  onPrefetchModule,
  onNavigate,
}) => {
  const collapsedWidth = isCompactViewport ? '52px' : isOverlaySidebarViewport ? '60px' : '62px';

  return (
    <aside
      data-sidebar-mode={isSideRailCollapsed ? 'rail' : 'menu'}
      style={{
        width: isSideRailCollapsed ? collapsedWidth : `${sidebarWidth}px`,
        minWidth: isSideRailCollapsed ? collapsedWidth : undefined,
      }}
      className={`relative ${Z_LAYER.sidebar} ${
        zenTableMode ? 'hidden' : 'hidden md:flex flex-col'
      } shrink-0 flex-shrink-0 md:my-2.5 md:ms-3 md:h-[calc(100%-1.25rem)] md:rounded-[20px] spatial-card apex-obsidian-rail ${
        isResizingSidebar || isOverlaySidebarViewport
          ? ''
          : 'transition-[width,min-width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
      } no-print overflow-visible`}
    >
      {/* Top Iridescent Specular Hairline (Identical DOM across all 3 themes, skinned via tokens.css) */}
      <div
        aria-hidden="true"
        className="apex-sidebar-specular pointer-events-none absolute inset-x-4 top-0 h-[1px] block rounded-full"
      />
      <div
        aria-hidden="true"
        className="apex-sidebar-aura-glow pointer-events-none absolute inset-x-0 top-0 h-36 rounded-t-[20px] block"
      />

      {/* Interactive Resize Handle on Inline-End Edge (Left in RTL) */}
      {!isSideRailCollapsed && !isOverlaySidebarViewport && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="تغییر عرض نوار کناری"
          title="کشیدن برای تغییر عرض منوی کناری (دوبار کلیک برای بازنشانی)"
          onPointerDown={onResizeStart}
          onDoubleClick={onResetSidebarWidth}
          className={`apex-pane-resizer absolute top-4 bottom-4 end-0 w-1.5 z-[30] ${
            isResizingSidebar ? 'is-resizing' : ''
          }`}
        />
      )}

      {/* Subtle Collapse Trigger (Hover-Revealed on Top-End of Sidebar, Zero Duplicated Brand Header) */}
      {!isSideRailCollapsed && (
        <button
          type="button"
          onClick={onToggleSidebarMode}
          title={`جمع‌کردن سایدبار به حالت فقط آیکون (Alt+B) · سال مالی ${toPersianDigits(fiscalYear)}`}
          aria-label="تبدیل سایدبار به حالت فقط آیکون"
          className="apex-interactive-control absolute top-2.5 end-2.5 z-20 h-6 w-6 rounded-lg flex items-center justify-center text-slate-400/70 hover:text-cyan-700 dark:hover:text-[#67E8F9] hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.07] opacity-0 hover:opacity-100 focus-visible:opacity-100 cursor-pointer"
        >
          <PanelRightClose className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Navigation Sections (Clean 5-Item Top-Level List matching Reference, Expandable on Click) */}
      <nav
        data-tour="sidebar-nav"
        onScroll={() => {
          if (hoveredSlimTip) onSetHoveredSlimTip(null);
        }}
        className={`no-scrollbar relative z-10 flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain ${
          isSideRailCollapsed ? 'px-1 sm:px-1.5 py-2.5' : 'px-2.5 pt-4 pb-2.5'
        }`}
        aria-label="منوی اصلی Billion"
      >
        {isSideRailCollapsed ? (
          <LayoutGroup id="sidebar-slim-rail">
            <div className="flex flex-col items-center gap-0.5">
              <button
                type="button"
                data-testid="sidebar-mode-toggle"
                onClick={onToggleSidebarMode}
                title="باز کردن حالت منوی کامل (Alt+B)"
                aria-label="باز کردن حالت منو"
                aria-pressed={isSidebarMenuExpanded}
                className={`w-10 py-1 mb-0.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  isSidebarMenuExpanded
                    ? 'bg-gradient-to-r from-cyan-500 to-indigo-500 border-cyan-400/50 text-white shadow-sm'
                    : 'bg-cyan-500/10 dark:bg-cyan-400/12 border-cyan-500/25 dark:border-cyan-400/30 text-cyan-700 dark:text-cyan-300 hover:border-cyan-400'
                }`}
              >
                <PanelRightOpen className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[8.5px] font-bold leading-none">منو</span>
              </button>
              <div aria-hidden="true" className="w-6 h-px bg-slate-200/90 dark:bg-white/[0.09] my-1" />
              {sections.map((section, sIdx) => (
                <React.Fragment key={section.id}>
                  {sIdx > 0 && (
                    <div aria-hidden="true" className="w-6 h-px bg-slate-200/90 dark:bg-white/[0.09] my-1" />
                  )}
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const active = isSidebarItemActive(item);
                    const badge = getSidebarItemBadge(item.id);
                    return (
                      <div
                        key={item.id}
                        className="relative w-full flex justify-center"
                        onPointerEnter={(e) => {
                          if (e.pointerType !== 'mouse') return;
                          if (
                            typeof window !== 'undefined' &&
                            window.matchMedia &&
                            !window.matchMedia('(hover: hover) and (pointer: fine)').matches
                          ) {
                            return;
                          }
                          const rect = e.currentTarget.getBoundingClientRect();
                          const vw = document.documentElement.clientWidth || window.innerWidth;
                          onSetHoveredSlimTip({
                            item,
                            badge,
                            top: rect.top + rect.height / 2,
                            right: Math.max(isCompactViewport ? 60 : 76, vw - rect.left + 10),
                          });
                          onPrefetchModule(item.module);
                        }}
                        onPointerLeave={() =>
                          onSetHoveredSlimTip((cur) => (cur?.item.id === item.id ? null : cur))
                        }
                      >
                        <button
                          type="button"
                          onFocus={() => onPrefetchModule(item.module)}
                          onClick={() => {
                            onSetHoveredSlimTip(null);
                            onNavigate(item.module, item.intent, item.subKey);
                          }}
                          aria-label={item.label}
                          className={`relative w-9 h-8 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                            active
                              ? 'apex-nav-active-text text-cyan-700 dark:text-cyan-300'
                              : 'text-slate-500 dark:text-[#94A3B8] hover:bg-slate-200/60 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {active && (
                            <m.div
                              layoutId="slimRailActiveNav"
                              transition={GLOBAL_SPRING_TRANSITION}
                              className="apex-nav-active-pill absolute inset-0 rounded-xl bg-cyan-500/12 dark:bg-cyan-400/12 border border-cyan-500/35 dark:border-cyan-400/30 shadow-[0_0_16px_rgba(34,211,238,0.22)] will-change-transform"
                            >
                              <span
                                aria-hidden="true"
                                className="apex-nav-active-bar absolute start-0 top-1/2 -translate-y-1/2 w-[2.5px] h-3.5 rounded-e-full"
                              />
                            </m.div>
                          )}
                          <Icon className="w-[16px] h-[16px] relative z-10" />
                          {badge > 0 && (
                            <span className="apex-nav-active-badge absolute -top-0.5 -end-0.5 z-20 min-w-[15px] h-[15px] px-1 rounded-full bg-gradient-to-r from-cyan-500 to-indigo-500 text-white font-code text-[9px] font-bold flex items-center justify-center leading-none shadow-sm">
                              {toPersianDigits(badge)}
                            </span>
                          )}
                          {badge === 0 && item.dotAccent && (
                            <span
                              aria-hidden="true"
                              className="apex-nav-dot absolute top-1.5 end-1.5 z-20 w-1.5 h-1.5 rounded-full bg-[#22D3EE]"
                            />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </LayoutGroup>
        ) : (
          <LayoutGroup id="sidebar-nav-desktop">
            <div className="space-y-1.5">
              {sections.map((group) => {
                const isOpen = openSectionGroups[group.id] ?? false;
                const GroupIcon = group.icon || group.items[0]?.icon || LayoutGrid;
                const isGroupActive = group.items.some((it) => isSidebarItemActive(it));
                const groupBadge = group.items.reduce(
                  (sum, it) => sum + getSidebarItemBadge(it.id),
                  0
                );
                const primaryItem = group.items[0];

                return (
                  <m.div key={group.id} layout="position" className="space-y-0.5">
                    <div className="group/sec relative flex items-center">
                      {isGroupActive && (
                        <m.span
                          layoutId="desktopActiveSectionEdge"
                          aria-hidden="true"
                          transition={GLOBAL_SPRING_TRANSITION}
                          className="apex-nav-active-bar pointer-events-none absolute -start-2.5 top-1/2 -translate-y-1/2 w-[3px] h-7 rounded-e-full will-change-transform"
                        />
                      )}
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={isOpen ? `menu-group-${group.id}` : undefined}
                        onMouseEnter={() => {
                          if (primaryItem) onPrefetchModule(primaryItem.module);
                        }}
                        onClick={() => {
                          if (!isGroupActive && primaryItem) {
                            onNavigate(primaryItem.module, primaryItem.intent, primaryItem.subKey);
                          }
                          onToggleSectionGroup(group.id);
                        }}
                        className={`relative w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-[13px] transition-all cursor-pointer select-none ${
                          isGroupActive
                            ? 'apex-sidebar-active-row apex-nav-active-text text-cyan-800 dark:text-white font-bold bg-cyan-500/10 dark:bg-gradient-to-l dark:from-cyan-400/[0.16] dark:via-cyan-400/[0.08] dark:to-transparent border border-cyan-500/25 dark:border-cyan-400/20 shadow-[0_0_22px_-8px_rgba(34,211,238,0.4)]'
                            : 'text-slate-600 dark:text-slate-300/90 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.045] hover:text-[#0F172A] dark:hover:text-white font-medium border border-transparent'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <GroupIcon
                            className={`w-[18px] h-[18px] shrink-0 transition-transform duration-200 group-hover/sec:scale-105 ${
                              isGroupActive
                                ? 'apex-nav-active-icon text-cyan-600 dark:text-[#38BDF8] dark:drop-shadow-[0_0_8px_rgba(56,189,248,0.75)]'
                                : 'text-slate-500 dark:text-slate-400 group-hover/sec:text-slate-700 dark:group-hover/sec:text-slate-200'
                            }`}
                          />
                          <span className="truncate">{group.title}</span>
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {groupBadge > 0 && !isOpen && (
                            <span className="font-code tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-cyan-500/12 dark:bg-cyan-400/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20 dark:border-cyan-400/25">
                              {toPersianDigits(groupBadge)}
                            </span>
                          )}
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-all duration-200 ${
                              isOpen
                                ? 'rotate-0 opacity-70'
                                : 'rotate-90 opacity-0 group-hover/sec:opacity-55'
                            }`}
                          />
                        </span>
                      </button>
                    </div>

                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <m.div
                          id={`menu-group-${group.id}`}
                          key={`section-body-${group.id}`}
                          layout="position"
                          initial={{ opacity: 0, y: -8, scaleY: 0.92 }}
                          animate={{ opacity: 1, y: 0, scaleY: 1 }}
                          exit={{
                            opacity: 0,
                            y: -6,
                            scaleY: 0.92,
                            transition: { duration: 0.14, ease: [0.4, 0, 1, 1] },
                          }}
                          transition={GLOBAL_SPRING_TRANSITION}
                          style={{ transformOrigin: 'top center' }}
                          className="ps-3 pe-1 space-y-0.5 pt-0.5 pb-1 overflow-visible will-change-transform"
                        >
                          {group.items.map((item) => {
                            const Icon = item.icon;
                            const active = isSidebarItemActive(item);
                            const badge = getSidebarItemBadge(item.id);
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onMouseEnter={() => onPrefetchModule(item.module)}
                                onFocus={() => onPrefetchModule(item.module)}
                                onClick={() => onNavigate(item.module, item.intent, item.subKey)}
                                className={`group relative w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11.5px] transition-colors cursor-pointer ${
                                  active
                                    ? 'apex-nav-active-text text-cyan-800 dark:text-cyan-200 font-semibold'
                                    : 'text-slate-600 dark:text-[#94A3B8] hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.045] hover:text-[#0F172A] dark:hover:text-white font-medium'
                                }`}
                              >
                                {active && (
                                  <m.span
                                    layoutId="desktopActiveSubItem"
                                    transition={GLOBAL_SPRING_TRANSITION}
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0 rounded-lg bg-cyan-500/12 dark:bg-cyan-400/12 border border-cyan-500/20 dark:border-cyan-400/20 will-change-transform"
                                  />
                                )}
                                <span className="relative z-10 flex items-center gap-2 min-w-0">
                                  <Icon
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      active
                                        ? 'text-cyan-600 dark:text-[#22D3EE]'
                                        : 'text-slate-500 dark:text-[#64748B] group-hover:text-slate-700 dark:group-hover:text-slate-200'
                                    }`}
                                  />
                                  <span className="truncate">{item.label}</span>
                                </span>
                                <span className="relative z-10 flex items-center gap-1 shrink-0">
                                  {badge > 0 ? (
                                    <span className="font-code tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-cyan-500/12 dark:bg-cyan-400/15 text-cyan-700 dark:text-cyan-300">
                                      {toPersianDigits(badge)}
                                    </span>
                                  ) : item.shortcut ? (
                                    <span className="font-code text-[9.5px] text-slate-400/80 dark:text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity">
                                      {item.shortcut}
                                    </span>
                                  ) : null}
                                </span>
                              </button>
                            );
                          })}
                        </m.div>
                      )}
                    </AnimatePresence>
                  </m.div>
                );
              })}
            </div>
          </LayoutGroup>
        )}
      </nav>

      {/* Viewport-Anchored Floating Tooltip for Collapsed Icon Rail */}
      <AnimatePresence>
        {isSideRailCollapsed && hoveredSlimTip && (
          <m.div
            key={`rail-tip-${hoveredSlimTip.item.id}`}
            initial={{ opacity: 0, x: 10, scale: 0.92 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 6, scale: 0.94 }}
            transition={GLOBAL_SPRING_TRANSITION}
            style={{ top: hoveredSlimTip.top, right: hoveredSlimTip.right }}
            className="pointer-events-none fixed -translate-y-1/2 z-[65] will-change-transform"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0D1426]/95 text-white border border-white/15 shadow-[0_12px_28px_-8px_rgba(0,0,0,0.75),0_0_0_1px_rgba(34,211,238,0.18)] backdrop-blur-xl text-xs font-semibold whitespace-nowrap">
              <span>{hoveredSlimTip.item.label}</span>
              {hoveredSlimTip.badge > 0 && (
                <span className="font-code text-[10px] px-1.5 py-0.5 rounded-md bg-gradient-to-r from-cyan-500 to-indigo-500 text-white leading-none">
                  {toPersianDigits(hoveredSlimTip.badge)}
                </span>
              )}
              {hoveredSlimTip.item.shortcut && (
                <span className="font-code text-[10px] text-slate-400">
                  {hoveredSlimTip.item.shortcut}
                </span>
              )}
            </div>
          </m.div>
        )}
      </AnimatePresence>

      {/* Pinned Bottom Primary CTA Only (Clean Reference Finish — Operator Avatar is in Top Bar) */}
      <div className="apex-sidebar-footer relative z-10 shrink-0 p-3">
        {isSideRailCollapsed ? (
          <div className="flex flex-col items-center gap-2 py-0.5">
            <button
              type="button"
              onClick={() => onNavigate('invoices', 'new-sale', 'inv-sale')}
              title="ثبت سریع فاکتور فروش (F2)"
              aria-label="ثبت سریع فاکتور فروش"
              className="spatial-cta-gradient apex-mobile-fab-cta w-9 h-9 rounded-xl inline-flex items-center justify-center cursor-pointer shrink-0 active:scale-95"
            >
              <SquarePen className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('invoices', 'new-sale', 'inv-sale')}
            title={`ثبت سریع فاکتور (F2) · ${operator.fullName}${connectedPeerCount > 0 ? ` · ${toPersianDigits(connectedPeerCount)} همگام` : ''}`}
            className="spatial-cta-gradient apex-mobile-fab-cta apex-law-von-restorff w-full h-[42px] px-3 rounded-[14px] flex items-center justify-center gap-2 text-xs font-extrabold cursor-pointer active:scale-[0.985]"
          >
            <SquarePen className="w-4 h-4 shrink-0" />
            <span className="truncate">ثبت سریع فاکتور (F2)</span>
          </button>
        )}
      </div>
    </aside>
  );
};

/* ============================================================================
   2. MOBILE SLIDE-OVER FULL MENU DRAWER (< 768px)
   ============================================================================ */

export interface SpatialMobileDrawerProps {
  open: boolean;
  sections: SpatialSidebarNavSection[];
  mobileOpenSectionGroups: Record<string, boolean>;
  onToggleMobileSectionGroup: (groupId: string) => void;
  isSidebarItemActive: (item: SpatialSidebarNavItem) => boolean;
  getSidebarItemBadge: (itemId: string) => number;
  drawerPanelRef: React.RefObject<HTMLDivElement | null>;
  onTouchStart: (e: React.TouchEvent<HTMLDivElement>) => void;
  onTouchMove: (e: React.TouchEvent<HTMLDivElement>) => void;
  onTouchEnd: () => void;
  themeMode: 'dark' | 'light' | 'aura';
  onCycleThemeMode: () => void;
  currencyUnit: 'IRR' | 'IRT';
  onToggleCurrencyUnit: () => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  operator: SpatialOperatorSummary;
  onPrefetchModule: (mod: ActiveModule) => void;
  onClose: () => void;
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
}

export const SpatialMobileDrawer: React.FC<SpatialMobileDrawerProps> = ({
  open,
  sections,
  mobileOpenSectionGroups,
  onToggleMobileSectionGroup,
  isSidebarItemActive,
  getSidebarItemBadge,
  drawerPanelRef,
  onTouchStart,
  onTouchMove,
  onTouchEnd,
  themeMode,
  onCycleThemeMode,
  currencyUnit,
  onToggleCurrencyUnit,
  audioEnabled,
  onToggleAudio,
  operator,
  onPrefetchModule,
  onClose,
  onNavigate,
}) => (
  <AnimatePresence>
    {open && (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="منوی ناوبری موبایل"
        data-open="true"
        className={`fixed inset-0 ${Z_LAYER.modalOverlay} md:hidden flex no-print`}
      >
        <m.div
          key="mobile-drawer-panel"
          ref={drawerPanelRef}
          initial={{ x: '100%', opacity: 0.85 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{
            x: '100%',
            opacity: 0.85,
            transition: { duration: 0.18, ease: [0.4, 0, 1, 1] },
          }}
          transition={GLOBAL_SPRING_TRANSITION}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchEnd}
          className="apex-obsidian-rail relative z-10 w-64 sm:w-72 max-w-[78vw] h-full flex flex-col shadow-2xl will-change-transform"
        >
          <div className="h-14 px-3 flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-white/[0.08] shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span aria-hidden="true" className="apex-obsidian-orb w-8 h-8 rounded-full shrink-0" />
              <div className="min-w-0">
                <div className="font-extrabold text-sm text-[#0F172A] dark:text-white leading-tight truncate">
                  Billion.co
                </div>
                <div className="text-[9.5px] text-slate-500 dark:text-[#94A3B8] truncate">
                  Holoo Apex Corporate ERP
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-2.5 min-h-[34px] py-1 rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.06] text-[11px] font-semibold text-slate-600 dark:text-slate-200 hover:text-cyan-700 dark:hover:text-[#67E8F9] active:scale-95 transition-transform cursor-pointer shrink-0 touch-manipulation"
              aria-label="بستن منو"
            >
              <X className="w-3.5 h-3.5 shrink-0" />
              <span>بستن</span>
            </button>
          </div>

          <nav className="apex-mobile-drawer-scroll flex-1 min-h-0 overflow-y-auto p-2.5">
            <LayoutGroup id="mobile-drawer-nav">
              <div className="space-y-2">
                {sections.map((group) => {
                  const isOpen = mobileOpenSectionGroups[group.id] ?? false;
                  return (
                    <m.div key={group.id} layout="position" className="space-y-0.5">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={`mobile-menu-group-${group.id}`}
                        onClick={() => onToggleMobileSectionGroup(group.id)}
                        className="w-full min-h-[32px] px-2 py-1 rounded-lg flex items-center justify-between text-[10px] font-bold tracking-[0.03em] text-slate-500 dark:text-[#788DB8] hover:text-slate-700 dark:hover:text-[#A5BCFF] active:bg-slate-200/60 dark:active:bg-white/[0.06] transition-colors cursor-pointer select-none touch-manipulation"
                      >
                        <span>{group.title}</span>
                        <ChevronDown
                          className={`w-3 h-3 opacity-70 transition-transform duration-200 ${
                            isOpen ? 'rotate-0' : 'rotate-90'
                          }`}
                        />
                      </button>
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <m.div
                            id={`mobile-menu-group-${group.id}`}
                            key={`mobile-group-body-${group.id}`}
                            layout="position"
                            initial={{ opacity: 0, y: -6, scaleY: 0.92 }}
                            animate={{ opacity: 1, y: 0, scaleY: 1 }}
                            exit={{
                              opacity: 0,
                              y: -4,
                              scaleY: 0.92,
                              transition: { duration: 0.14, ease: [0.4, 0, 1, 1] },
                            }}
                            transition={GLOBAL_SPRING_TRANSITION}
                            style={{ transformOrigin: 'top center' }}
                            className="space-y-0.5 will-change-transform"
                          >
                            {group.items.map((item) => {
                              const Icon = item.icon;
                              const active = isSidebarItemActive(item);
                              const badge = getSidebarItemBadge(item.id);
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onTouchStart={() => onPrefetchModule(item.module)}
                                  onMouseEnter={() => onPrefetchModule(item.module)}
                                  onFocus={() => onPrefetchModule(item.module)}
                                  onClick={() => onNavigate(item.module, item.intent, item.subKey)}
                                  className={`group relative w-full min-h-[34px] flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[11.5px] transition-transform duration-100 active:scale-[0.985] cursor-pointer touch-manipulation ${
                                    active
                                      ? 'apex-nav-active-text text-cyan-800 dark:text-white font-semibold'
                                      : 'border border-transparent text-slate-600 dark:text-[#94A3B8] active:bg-slate-200/70 dark:active:bg-white/[0.08] hover:bg-slate-200/55 dark:hover:bg-white/[0.045] hover:text-[#0F172A] dark:hover:text-white font-medium'
                                  }`}
                                >
                                  {active && (
                                    <m.span
                                      layoutId="mobileDrawerActiveItem"
                                      transition={GLOBAL_SPRING_TRANSITION}
                                      aria-hidden="true"
                                      className="apex-nav-active-pill pointer-events-none absolute inset-0 rounded-lg bg-cyan-500/12 dark:bg-cyan-400/12 border border-cyan-500/30 dark:border-cyan-400/30 shadow-[0_0_16px_-6px_rgba(34,211,238,0.5)] will-change-transform"
                                    >
                                      <span className="apex-nav-active-bar absolute start-0 top-1/2 -translate-y-1/2 w-[2.5px] h-3.5 rounded-e-full" />
                                    </m.span>
                                  )}
                                  <span className="relative z-10 flex items-center gap-2 min-w-0">
                                    <Icon
                                      className={`w-3.5 h-3.5 shrink-0 ${
                                        active ? 'apex-nav-active-icon text-cyan-600 dark:text-[#22D3EE]' : 'text-slate-500 dark:text-[#64748B]'
                                      }`}
                                    />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            {badge > 0 ? (
                              <span
                                className={`font-code tabular-nums text-[9.5px] font-bold px-1.5 py-0.5 rounded-md leading-none ${
                                  active
                                    ? 'apex-nav-active-badge bg-gradient-to-r from-cyan-500 to-indigo-500 text-white'
                                    : 'bg-cyan-500/12 dark:bg-cyan-400/15 text-cyan-700 dark:text-cyan-300'
                                }`}
                              >
                                {toPersianDigits(badge)}
                              </span>
                            ) : item.dotAccent ? (
                              <span aria-hidden="true" className="apex-nav-dot w-1.5 h-1.5 rounded-full bg-[#22D3EE]" />
                            ) : null}
                          </span>
                                </button>
                              );
                            })}
                          </m.div>
                        )}
                      </AnimatePresence>
                    </m.div>
                  );
                })}
              </div>
            </LayoutGroup>
          </nav>

      <div className="p-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] border-t border-slate-200/80 dark:border-white/[0.08] bg-white/50 dark:bg-[#070B16]/70 backdrop-blur-md space-y-2 shrink-0">
        <button
          type="button"
          tabIndex={open ? undefined : -1}
          onClick={() => {
            onClose();
            onNavigate('invoices', 'new-sale', 'inv-sale');
          }}
          className="spatial-cta-gradient apex-law-von-restorff w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-center gap-2 text-xs font-bold active:scale-[0.985] cursor-pointer touch-manipulation"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>ثبت سریع فاکتور جدید</span>
        </button>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            tabIndex={open ? undefined : -1}
            onClick={onCycleThemeMode}
            className="flex-1 min-w-0 min-h-[36px] inline-flex items-center justify-center gap-1 py-1.5 px-1.5 text-[11px] font-semibold rounded-xl border border-slate-200/85 dark:border-white/[0.10] bg-white/85 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 active:scale-95 transition-transform cursor-pointer whitespace-nowrap touch-manipulation"
            aria-label="تغییر پوسته"
          >
            {themeMode === 'dark' ? (
              <Moon className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" />
            ) : themeMode === 'aura' ? (
              <Flame className="w-3.5 h-3.5 text-orange-400 shrink-0" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            )}
            <span className="truncate">
              {themeMode === 'dark' ? 'تاریک' : themeMode === 'aura' ? 'اورا' : 'روشن'}
            </span>
          </button>
          <button
            type="button"
            tabIndex={open ? undefined : -1}
            onClick={onToggleCurrencyUnit}
            className="flex-1 min-w-0 min-h-[36px] inline-flex items-center justify-center gap-1 py-1.5 px-1.5 text-[11px] font-semibold rounded-xl border border-slate-200/85 dark:border-white/[0.10] bg-white/85 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 active:scale-95 transition-transform cursor-pointer whitespace-nowrap touch-manipulation"
          >
            <span className="truncate">واحد: {currencyUnit === 'IRT' ? 'تومان' : 'ریال'}</span>
          </button>
          <button
            type="button"
            tabIndex={open ? undefined : -1}
            onClick={onToggleAudio}
            className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center p-2 rounded-xl border border-slate-200/85 dark:border-white/[0.10] bg-white/85 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 active:scale-95 transition-transform cursor-pointer touch-manipulation"
            aria-label={audioEnabled ? 'قطع صدای برنامه' : 'وصل صدای برنامه'}
          >
            {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
        </div>
        <button
          type="button"
          tabIndex={open ? undefined : -1}
          onClick={() => {
            onClose();
            onNavigate('settings', 'rbac', 'tool-rbac');
          }}
          className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-200/60 dark:hover:bg-white/[0.05] active:scale-[0.985] transition-transform text-start cursor-pointer touch-manipulation"
        >
          <SpatialAvatarBadge
            operator={operator}
            sizeClass="w-8 h-8"
            ringClass="ring-2 ring-cyan-400/45 dark:ring-[#22D3EE]/55"
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-[#0F172A] dark:text-white truncate leading-tight">
              {operator.fullName}
            </div>
            <div className="text-[10.5px] text-slate-500 dark:text-[#94A3B8] truncate mt-0.5">
              {operator.roleLabel}
            </div>
          </div>
        </button>
          </div>
        </m.div>
        <m.div
          key="mobile-drawer-backdrop"
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="flex-1 bg-slate-950/60 backdrop-blur-md will-change-transform"
          onPointerDown={onClose}
        />
      </div>
    )}
  </AnimatePresence>
);

/* ============================================================================
   3. TOP COMMAND BAR — DESKTOP SINGLE-ROW + MOBILE COMPACT HEADER & PILL SEARCH
   ============================================================================ */

export interface SpatialTopCommandBarProps {
  topBarPrefs: TopBarPreferences;
  zenTableMode: boolean;
  onToggleZenTableMode: () => void;
  breadcrumbText: string;
  fiscalYear: string;
  liveClockFa: string;
  alertCount: number;
  privacyBlur: boolean;
  themeMode: 'dark' | 'light' | 'aura';
  showCalculator: boolean;
  showQuickCreateMenu: boolean;
  showToolsMenu: boolean;
  showAccountMenu: boolean;
  isOnline?: boolean;
  operator: SpatialOperatorSummary;
  onNavigateDashboard: () => void;
  onOpenCommandPalette: () => void;
  onOpenActionPalette: () => void;
  onToggleCalculator: () => void;
  onOpenAlertsDrawer: () => void;
  onTogglePrivacyBlur: () => void;
  onCycleThemeMode: () => void;
  onToggleQuickCreateMenu: () => void;
  onToggleToolsMenu: () => void;
  onToggleAccountMenu: () => void;
  meshWidgetSlot: React.ReactNode;
  appearanceStudioSlot: React.ReactNode;
  quickCreatePopoverSlot: React.ReactNode;
  toolsPopoverSlot: React.ReactNode;
  accountPopoverSlot: React.ReactNode;
  avatarInputSlot: React.ReactNode;
  tabsBarSlot?: React.ReactNode;
  breadcrumbBarSlot?: React.ReactNode;
}

export const SpatialTopCommandBar: React.FC<SpatialTopCommandBarProps> = ({
  topBarPrefs,
  zenTableMode,
  onToggleZenTableMode,
  breadcrumbText,
  fiscalYear,
  liveClockFa,
  alertCount,
  privacyBlur,
  themeMode,
  showCalculator,
  showQuickCreateMenu,
  showToolsMenu,
  showAccountMenu,
  isOnline = true,
  operator,
  onNavigateDashboard,
  onOpenCommandPalette,
  onOpenActionPalette,
  onToggleCalculator,
  onOpenAlertsDrawer,
  onTogglePrivacyBlur,
  onCycleThemeMode,
  onToggleQuickCreateMenu,
  onToggleToolsMenu,
  onToggleAccountMenu,
  meshWidgetSlot,
  appearanceStudioSlot,
  quickCreatePopoverSlot,
  toolsPopoverSlot,
  accountPopoverSlot,
  avatarInputSlot,
  tabsBarSlot,
  breadcrumbBarSlot,
}) => (
  <div
    data-bar-glass={topBarPrefs.glassStyle}
    className={`apex-top-chrome apex-glass-bar relative shrink-0 w-full ${Z_LAYER.topChrome} mx-0 mt-0 rounded-none md:border-b md:border-slate-900/[0.06] md:dark:border-white/[0.08] flex flex-col gap-0 overflow-visible`}
  >
    <div
      aria-hidden="true"
      className="apex-header-specular hidden md:block pointer-events-none absolute inset-x-12 top-0 h-[1px] bg-gradient-to-r from-transparent via-cyan-400/55 dark:via-[#22D3EE]/65 to-transparent"
    />

    {/* Single-Row Unified Full-Width Top Header (Mobile Compact + Desktop Minimal Command Bar) */}
    <header
      data-bar-glass={topBarPrefs.glassStyle}
      className={`relative ${Z_LAYER.headerBar} mt-0 min-w-0 ${
        topBarPrefs.compactBar ? 'h-12 md:h-[54px]' : 'h-[56px]'
      } px-3.5 sm:px-5 ${
        topBarPrefs.showTabsBar || topBarPrefs.showBreadcrumbBar
          ? 'md:border-b md:border-slate-900/[0.06] md:dark:border-white/[0.07]'
          : ''
      } flex items-center justify-between gap-2 sm:gap-4 no-print transition-[height] duration-150`}
    >
      {/* Zone 1 (Right in RTL): Mobile Brand Lockup OR Sleek Single-Line Desktop Brand */}
      <div className="flex items-center gap-2.5 min-w-0 flex-1 md:flex-initial md:max-w-[230px] lg:max-w-[350px] xl:max-w-[420px]">
        {zenTableMode && (
          <button
            type="button"
            data-testid="sidebar-mode-toggle"
            onClick={onToggleZenTableMode}
            title="خروج از تمام‌عرض و نمایش سایدبار (Alt+F)"
            aria-label="نمایش سایدبار"
            className="inline-flex h-8 px-3 items-center justify-center gap-1 rounded-full border border-cyan-400/40 bg-cyan-500/12 dark:bg-cyan-400/15 text-cyan-700 dark:text-cyan-300 text-[11px] font-semibold cursor-pointer shrink-0 whitespace-nowrap"
          >
            <PanelRightOpen className="w-3.5 h-3.5 shrink-0" />
            <span>نمایش منو</span>
          </button>
        )}

        {/* Mobile Compact Brand Lockup (< md) */}
        <button
          type="button"
          onClick={onNavigateDashboard}
          className="md:hidden min-h-[44px] flex items-center gap-2 min-w-0 text-start cursor-pointer group"
          aria-label="داشبورد Billion.co"
        >
          <span aria-hidden="true" className="apex-obsidian-orb w-7 h-7 rounded-full shrink-0" />
          <span className="min-w-0 flex flex-col">
            <span className="text-[13px] font-extrabold tracking-tight text-[#0F172A] dark:text-white leading-tight truncate">
              Billion.co
            </span>
            <span className="text-[9px] font-medium text-slate-500 dark:text-[#94A3B8] leading-tight truncate">
              Holoo Apex Corporate ERP
            </span>
          </span>
        </button>

        {/* Desktop Sleek Single-Line Brand Lockup (>= md) */}
        <button
          type="button"
          onClick={onNavigateDashboard}
          title={`${breadcrumbText} · سال مالی ${toPersianDigits(fiscalYear)}`}
          className="hidden md:flex items-center gap-2.5 min-w-0 text-start cursor-pointer group"
        >
          <span aria-hidden="true" className="apex-obsidian-orb w-7 h-7 rounded-full shrink-0 transition-transform duration-200 group-hover:scale-105" />
          <h1 className="min-w-0 text-[14px] font-extrabold text-[#0F172A] dark:text-white tracking-tight truncate leading-none">
            Billion.co{' '}
            <span className="apex-brand-subtitle hidden lg:inline font-semibold text-slate-500 dark:text-slate-200/95">
              (Holoo Apex Corporate ERP)
            </span>
          </h1>
        </button>
      </div>

      {/* Zone 2 (Center): Desktop Clean Frosted Search Capsule (Visible at all Desktop Widths >= md) */}
      {topBarPrefs.showSearch && (
        <button
          type="button"
          data-tour="global-search"
          onClick={onOpenCommandPalette}
          className="apex-obsidian-search hidden md:flex flex-1 min-w-[160px] max-w-[380px] h-8 items-center justify-start gap-2.5 px-3.5 text-xs text-slate-500 dark:text-[#94A3B8] hover:text-slate-800 dark:hover:text-white rounded-xl cursor-pointer"
        >
          <Search className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-slate-400" />
          <span className="truncate font-medium">جستجوی هوشمند (Ctrl+K)</span>
        </button>
      )}

      {/* Zone 3 (Left in RTL): Live Clock + P2P Pill + Compact Utility Triggers + Bell + Glowing Avatar */}
      <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 shrink-0">
        {/* Crisp Live Persian Clock (Desktop >= xl) */}
        <div
          className="hidden xl:inline-flex items-center gap-1.5 px-2.5 h-8 rounded-full text-[11.5px] font-code font-semibold text-slate-600 dark:text-slate-300 tabular-nums apex-privacy-unblur shrink-0"
          aria-label={`ساعت فعلی ${liveClockFa}`}
        >
          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>{liveClockFa}</span>
        </div>

        {/* Quick Create (+ جدید) Launcher */}
        {topBarPrefs.showQuickCreate && (
          <div className="relative hidden md:block min-w-0 shrink-0">
            <button
              type="button"
              onClick={onToggleQuickCreateMenu}
              title="ثبت سریع فاکتور، سند حسابداری یا چک جدید"
              aria-label="ثبت سریع سند یا فاکتور جدید"
              aria-expanded={showQuickCreateMenu}
              className="spatial-cta-gradient h-9 px-3.5 min-w-0 inline-flex items-center justify-center gap-1.5 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">جدید</span>
            </button>
            {quickCreatePopoverSlot}
          </div>
        )}

        {/* Action Palette Trigger (Alt+P) */}
        {topBarPrefs.showActionPalette && (
          <button
            type="button"
            onClick={onOpenActionPalette}
            title="پالت دستورات فوری حسابداری (Alt+P)"
            aria-label="پالت دستورات فوری حسابداری"
            className="hidden md:inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
          >
            <Command className="w-[17px] h-[17px] text-indigo-600 dark:text-indigo-400" />
          </button>
        )}

        {/* Table Density Toggle (Alt+D) */}
        {topBarPrefs.showTableDensity && (
          <div className="hidden md:flex shrink-0">
            <TableDensityToggle variant="header-button" className="h-9 !rounded-full" />
          </div>
        )}

        {/* Floating Paper-Tape Calculator Toggle (Alt+C) */}
        {topBarPrefs.showCalculator && (
          <button
            type="button"
            onClick={onToggleCalculator}
            title="ماشین‌حساب حسابداری شناور با نوار کاغذی و تزریق به فیلد مبلغ (Alt+C)"
            aria-label="باز کردن ماشین‌حساب حسابداری"
            className={`hidden md:inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 ${
              showCalculator
                ? 'bg-teal-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.08]'
            }`}
          >
            <Calculator className="w-[17px] h-[17px]" />
          </button>
        )}

        {/* P2P Mesh Status Pill (Visible on both Mobile & Desktop headers) */}
        {topBarPrefs.showCloudSync && <div className="shrink-0">{meshWidgetSlot}</div>}

        {/* Subtle Compact Workspace Tools & Theme Trigger (Desktop, placed cleanly between P2P and Bell matching Reference) */}
        <div className="relative hidden md:block" data-tour="action-palette">
          <button
            type="button"
            onClick={onToggleToolsMenu}
            title="ابزارهای سریع، تغییر پوسته و شخصی‌سازی نوار بالا"
            aria-label="ابزارهای سریع و شخصی‌سازی نوار بالا"
            aria-expanded={showToolsMenu}
            className={`apex-topbar-tools-btn relative h-7 px-2 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0 ${
              showToolsMenu
                ? 'bg-cyan-500/15 text-cyan-700 dark:text-[#67E8F9] border-cyan-400/40'
                : 'bg-slate-100/70 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/[0.1] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
          </button>
          {toolsPopoverSlot}
        </div>

        {/* Unified Financial Alerts Bell with Subtle Glowing Red Dot (Mobile & Desktop) */}
        {topBarPrefs.showAlerts && (
          <button
            type="button"
            data-fly-target="notifications"
            onClick={onOpenAlertsDrawer}
            title={
              alertCount > 0
                ? `مرکز اعلان‌های هوشمند (${toPersianDigits(alertCount)} مورد)`
                : 'مرکز اعلان‌های هوشمند (چک‌ها، تراز و ردپای آخرین اسناد)'
            }
            aria-label="مرکز اعلان‌های مالی و اقدامات اخیر"
            className="apex-interactive-control relative min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 md:h-8 md:w-8 inline-flex items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.08] cursor-pointer shrink-0"
          >
            <Bell className="w-[17px] h-[17px]" />
            {alertCount > 0 && (
              <span
                aria-hidden="true"
                className="apex-bell-dot absolute top-2.5 start-2.5 md:top-1.5 md:start-1.5 w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.95)] ring-1 ring-white dark:ring-[#06090f]"
              />
            )}
          </button>
        )}

        {/* 1-Click Privacy Blur Toggle (Optional if enabled by user) */}
        {topBarPrefs.showQuickPrivacy && (
          <button
            type="button"
            onClick={onTogglePrivacyBlur}
            title={
              privacyBlur
                ? 'حالت حریم خصوصی فعال است — کلیک برای نمایش مبالغ (Alt+H)'
                : 'مخفی‌سازی سریع مبالغ مالی (Alt+H)'
            }
            aria-label="مخفی‌سازی سریع مبالغ مالی"
            aria-pressed={privacyBlur}
            className={`hidden md:inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 ${
              privacyBlur
                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/50'
                : 'text-slate-600 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.08]'
            }`}
          >
            {privacyBlur ? (
              <EyeOff className="w-[16px] h-[16px]" />
            ) : (
              <Eye className="w-[16px] h-[16px]" />
            )}
          </button>
        )}

        {/* Animated 1-Click Dark / Light / Aura Theme Toggle (Optional if enabled by user) */}
        {topBarPrefs.showQuickTheme && (
          <button
            type="button"
            onClick={onCycleThemeMode}
            title={
              themeMode === 'dark'
                ? 'پوسته تاریک — کلیک برای حالت روشن'
                : themeMode === 'light'
                  ? 'پوسته روشن — کلیک برای حالت اورا'
                  : 'پوسته اورا — کلیک برای حالت تاریک'
            }
            aria-label="تغییر سریع پوسته نمایش"
            className={`hidden md:inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 overflow-hidden ${
              themeMode === 'aura'
                ? 'bg-orange-500/15 text-orange-300 border border-orange-400/40'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              <m.span
                key={themeMode}
                initial={{ rotate: -40, scale: 0.65, opacity: 0 }}
                animate={{ rotate: 0, scale: 1, opacity: 1 }}
                exit={{ rotate: 40, scale: 0.65, opacity: 0 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="inline-flex items-center justify-center"
              >
                {themeMode === 'dark' ? (
                  <Sun className="w-[16px] h-[16px] text-amber-400" />
                ) : themeMode === 'aura' ? (
                  <Flame className="w-[16px] h-[16px] text-orange-400" />
                ) : (
                  <Moon className="w-[16px] h-[16px] text-cyan-600" />
                )}
              </m.span>
            </AnimatePresence>
          </button>
        )}

        {/* Appearance Studio Popover (Optional if enabled by user) */}
        {topBarPrefs.showAppearance && <div className="hidden md:block shrink-0">{appearanceStudioSlot}</div>}

        {avatarInputSlot}

        {/* Clean Glowing User Account Avatar (Semantic Online/Offline Status Dot Driven Exclusively by Theme Tokens) */}
        <div className="relative min-w-0 shrink-0 flex items-center">
          <button
            type="button"
            onClick={onToggleAccountMenu}
            title={`${operator.fullName} — حساب کاربری و تنظیمات`}
            aria-label="منوی حساب کاربری"
            aria-expanded={showAccountMenu}
            className="apex-interactive-control min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 md:h-9 md:w-9 inline-flex items-center justify-center rounded-full hover:bg-white/55 dark:hover:bg-white/[0.08] cursor-pointer overflow-visible"
          >
            <span className="relative inline-flex items-center justify-center shrink-0">
              <SpatialAvatarBadge
                operator={operator}
                sizeClass="w-8 h-8"
                ringClass="apex-avatar-ring p-[1.5px] bg-gradient-to-tr from-[#22D3EE] via-[#A855F7] to-[#22D3EE] shadow-[0_0_16px_-2px_rgba(34,211,238,0.72)]"
              />
              <span
                role="status"
                aria-label={isOnline ? 'آنلاین' : 'آفلاین'}
                data-status={isOnline ? 'online' : 'offline'}
                className="apex-avatar-status-dot absolute -bottom-0.5 -start-0.5 w-2.5 h-2.5 rounded-full border-[1.5px]"
              />
            </span>
          </button>
          {accountPopoverSlot}
        </div>
      </div>
    </header>

    {/* Mobile Full-Width Standalone Pill Search Bar (< 768px) */}
    {topBarPrefs.showSearch && (
      <div className="md:hidden px-3.5 pb-2 pt-1 no-print">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="apex-obsidian-search apex-interactive-control w-full min-h-[44px] h-11 flex items-center justify-between gap-2 px-3.5 rounded-xl text-xs text-slate-500 dark:text-slate-300/80 cursor-pointer touch-manipulation"
        >
          <span className="flex items-center gap-2.5 min-w-0 truncate">
            <Search className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-400" />
            <span className="truncate font-medium">جستجوی هوشمند (Ctrl+K)</span>
          </span>
        </button>
      </div>
    )}

    <div className="hidden md:block">
      {tabsBarSlot}
      {breadcrumbBarSlot}
    </div>
  </div>
);

/* ============================================================================
   4. DESKTOP FLOATING BOTTOM UTILITY STRIP (>= md)
   ============================================================================ */

export interface SpatialDesktopFooterStripProps {
  isOnline: boolean;
  onToggleCloudPopover: () => void;
  onOpenReports: () => void;
  onOpenActionPalette: () => void;
  onToggleCalculator: () => void;
}

export const SpatialDesktopFooterStrip: React.FC<SpatialDesktopFooterStripProps> = ({
  isOnline,
  onToggleCloudPopover,
  onOpenReports,
  onOpenActionPalette,
  onToggleCalculator,
}) => (
  <div
    className={`hidden md:flex items-center justify-center pointer-events-none fixed bottom-2.5 left-1/2 -translate-x-1/2 ${Z_LAYER.mobileDock} no-print`}
  >
    <div className="apex-obsidian-footer-strip pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-[11px] font-semibold text-slate-600 dark:text-slate-300">
      <button
        type="button"
        onClick={onToggleCloudPopover}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl hover:bg-slate-200/60 dark:hover:bg-white/[0.07] text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
      >
        <RefreshCw className="apex-footer-sync-icon w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400 shrink-0" />
        <span>{isOnline ? 'همگام‌سازی P2P فعال' : 'حالت آفلاین محلی'}</span>
      </button>
      <span className="w-px h-3.5 bg-slate-200 dark:bg-white/[0.12]" aria-hidden="true" />
      <button
        type="button"
        onClick={onOpenReports}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl hover:bg-slate-200/60 dark:hover:bg-white/[0.07] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
      >
        <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300 shrink-0" />
        <span>جستجوی گزارش</span>
      </button>
      <span className="w-px h-3.5 bg-slate-200 dark:bg-white/[0.12]" aria-hidden="true" />
      <div className="inline-flex items-center gap-0.5">
        <button
          type="button"
          onClick={onOpenActionPalette}
          title="پالت دستورات فوری (Alt+P)"
          aria-label="پالت دستورات فوری"
          className="h-7 w-7 inline-flex items-center justify-center rounded-lg hover:bg-slate-200/60 dark:hover:bg-white/[0.07] text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          <Command className="w-3.5 h-3.5 shrink-0" />
        </button>
        <button
          type="button"
          onClick={onToggleCalculator}
          title="ماشین‌حساب شناور (Alt+C)"
          aria-label="ماشین‌حساب شناور"
          className="h-7 w-7 inline-flex items-center justify-center rounded-lg hover:bg-slate-200/60 dark:hover:bg-white/[0.07] text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          <Calculator className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>
    </div>
  </div>
);

/* ============================================================================
   5. MOBILE FLOATING QUICK-INVOICE CAPSULE CTA & 5-SLOT BOTTOM DOCK (< md)
   ============================================================================ */

export interface SpatialMobileBottomDockProps {
  activeModule: ActiveModule;
  mobileMenuOpen: boolean;
  glassStyle: TopBarGlassStyle;
  onPrefetchModule: (mod: ActiveModule) => void;
  onNavigate: (mod: ActiveModule, intent?: string, subKey?: string) => void;
  onToggleDrawer: () => void;
}

export const SpatialMobileBottomDock: React.FC<SpatialMobileBottomDockProps> = ({
  activeModule,
  mobileMenuOpen,
  glassStyle,
  onPrefetchModule,
  onNavigate,
  onToggleDrawer,
}) => {
  const dockItems = [
    {
      id: 'dashboard' as const,
      label: 'داشبورد',
      icon: LayoutGrid,
      prefetchMod: 'dashboard' as ActiveModule,
      isActive: !mobileMenuOpen && activeModule === 'dashboard',
      onClick: () => onNavigate('dashboard', undefined, 'dashboard'),
    },
    {
      id: 'invoices' as const,
      label: 'مالی',
      icon: CircleDollarSign,
      prefetchMod: 'invoices' as ActiveModule,
      isActive: !mobileMenuOpen && (activeModule === 'invoices' || activeModule === 'vouchers'),
      onClick: () => onNavigate('invoices', 'new-sale', 'inv-sale'),
    },
    {
      id: 'inventory' as const,
      label: 'انبار',
      icon: Package,
      prefetchMod: 'inventory' as ActiveModule,
      isActive: !mobileMenuOpen && activeModule === 'inventory',
      onClick: () => onNavigate('inventory', undefined, 'inv-products'),
    },
    {
      id: 'treasury' as const,
      label: 'چک و خزانه',
      icon: CreditCard,
      prefetchMod: 'treasury' as ActiveModule,
      isActive: !mobileMenuOpen && activeModule === 'treasury',
      onClick: () => onNavigate('treasury', 'cheques', 'tr-cheques'),
    },
    {
      id: 'menus' as const,
      label: 'منوها',
      icon: Menu,
      prefetchMod: undefined,
      isActive:
        mobileMenuOpen ||
        (activeModule !== 'dashboard' &&
          activeModule !== 'invoices' &&
          activeModule !== 'vouchers' &&
          activeModule !== 'inventory' &&
          activeModule !== 'treasury'),
      onClick: onToggleDrawer,
    },
  ];

  return (
    <>
      {/* Sleek Centered Luminous Quick Invoice CTA above Mobile Bottom Dock (Frozen Geometry + Safe Area) */}
      <button
        type="button"
        onClick={() => onNavigate('invoices', 'new-sale', 'inv-sale')}
        className="apex-mobile-fab-cta apex-interactive-control spatial-cta-gradient md:hidden fixed bottom-[calc(82px+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-40 px-5 min-h-[44px] h-[44px] rounded-[14px] font-bold text-[12.5px] whitespace-nowrap flex items-center justify-center gap-2 cursor-pointer touch-manipulation no-print"
      >
        <SquarePen className="w-4 h-4 shrink-0" />
        <span>ثبت سریع فاکتور (F2)</span>
      </button>

      {/* Floating 5-Slot Mobile Bottom Dock (Identical Floating Rounded Geometry Across Light, Dark, and Aura) */}
      <nav
        aria-label="دسترسی سریع موبایل"
        data-bar-glass={glassStyle}
        className="md:hidden fixed bottom-[max(0.5rem,env(safe-area-inset-bottom,0px))] inset-x-3 z-50 h-[66px] rounded-[22px] px-2 flex items-stretch justify-around apex-floating-mobile-dock no-print overflow-hidden"
      >
        <LayoutGroup id="mobile-bottom-dock">
          {dockItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => item.prefetchMod && onPrefetchModule(item.prefetchMod)}
                onFocus={() => item.prefetchMod && onPrefetchModule(item.prefetchMod)}
                onClick={item.onClick}
                aria-current={item.isActive ? 'page' : undefined}
                className={`apex-interactive-control relative flex-1 min-w-[54px] min-h-[44px] flex flex-col items-center justify-center gap-1.5 text-[10.5px] px-1 cursor-pointer touch-manipulation ${
                  item.isActive
                    ? 'apex-mobile-dock-item--active font-bold text-cyan-700 dark:text-[#38BDF8]'
                    : 'apex-mobile-dock-item font-medium text-slate-600 dark:text-slate-300/75 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.isActive && (
                  <m.span
                    layoutId="mobileActiveNav"
                    transition={GLOBAL_SPRING_TRANSITION}
                    aria-hidden="true"
                    className="apex-mobile-dock-item__active-beam pointer-events-none absolute inset-0 flex justify-center will-change-transform"
                  >
                    <span className="apex-mobile-dock-beam-line absolute top-0 inset-x-3 h-[2.5px] rounded-full" />
                    <span className="apex-mobile-dock-beam-glow absolute inset-0" />
                  </m.span>
                )}
                <span
                  className={`relative z-10 flex flex-col items-center justify-center gap-1.5 max-w-full ${
                    item.isActive ? 'apex-nav-active-text' : ''
                  }`}
                >
                  <Icon
                    className={`w-[20px] h-[20px] shrink-0 ${
                      item.isActive
                        ? `apex-mobile-dock-active-icon ${item.id === 'dashboard' ? 'apex-dock-dashboard-icon ' : ''}dark:drop-shadow-[0_0_10px_rgba(34,211,238,0.75)]`
                        : ''
                    }`}
                  />
                  <span className="truncate max-w-full leading-none">{item.label}</span>
                </span>
              </button>
            );
          })}
        </LayoutGroup>
      </nav>
    </>
  );
};

