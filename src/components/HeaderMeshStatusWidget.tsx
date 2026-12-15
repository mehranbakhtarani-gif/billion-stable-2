import React, { useMemo } from 'react';
import {
  Clock,
  GitCompareArrows,
  HardDrive,
  Laptop,
  Network,
  RefreshCw,
  Smartphone,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { MESH_DEVICES, type MeshDeviceProfile } from '../lib/localFolderDexieDb';
import type { LocalFirstMeshController } from '../hooks/useLocalFirstMeshSync';
import type { SyncConflictDefaultMode } from '../lib/syncConflictResolver';
import { formatShamsiFromIso, toPersianDigits } from '../shared/format';
import { Z_LAYER } from '../lib/zIndex';

interface HeaderMeshStatusWidgetProps {
  localMesh: LocalFirstMeshController;
  isOnline: boolean;
  deviceLabel: string;
  combinedPendingQueueCount: number;
  conflictDefaultMode: SyncConflictDefaultMode;
  onUpdateConflictMode: (mode: SyncConflictDefaultMode) => void;
  lastLocalBackupAt: string | null;
  localSnapshotCount: number;
  onTriggerLocalBackup: () => void;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onOpenP2PSettings: () => void;
  onOpenLocalBackupSettings: () => void;
  onOpenQueueMonitor: () => void;
  onOpenAuditLog: () => void;
}

type DeviceLiveVisualState = 'self-online' | 'self-offline' | 'connected' | 'connecting' | 'syncing' | 'offline';

interface DeviceRosterRow {
  device: MeshDeviceProfile;
  isSelf: boolean;
  state: DeviceLiveVisualState;
  isOnlineNow: boolean;
  statusText: string;
  lastSyncIso: string | null;
  lastSeenIso: string | null;
}

function formatClockTimeFa(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return toPersianDigits(`${hh}:${mm}`);
}

function formatSyncTimestampFa(iso: string | null | undefined): string {
  if (!iso) return 'هنوز همگام‌سازی نشده';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'هنوز همگام‌سازی نشده';
  const clock = formatClockTimeFa(iso) || '';
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isSameDay) {
    return `امروز · ساعت ${clock}`;
  }
  const shamsiDate = formatShamsiFromIso(iso);
  return `${toPersianDigits(shamsiDate)} · ${clock}`;
}

function pickLatestIso(candidates: Array<string | null | undefined>): string | null {
  let latestMs = -1;
  let latestIso: string | null = null;
  for (const iso of candidates) {
    if (!iso) continue;
    const ms = Date.parse(iso);
    if (!Number.isNaN(ms) && ms > latestMs) {
      latestMs = ms;
      latestIso = iso;
    }
  }
  return latestIso;
}

export const HeaderMeshStatusWidget: React.FC<HeaderMeshStatusWidgetProps> = React.memo(
  ({
    localMesh,
    isOnline,
    deviceLabel,
    combinedPendingQueueCount,
    conflictDefaultMode,
    onUpdateConflictMode,
    lastLocalBackupAt,
    localSnapshotCount,
    onTriggerLocalBackup,
    open,
    onToggle,
    onClose,
    onOpenP2PSettings,
    onOpenLocalBackupSettings,
    onOpenQueueMonitor,
    onOpenAuditLog,
  }) => {
    const {
      selectedPeerId,
      selectedDeviceProfile,
      meshSelfOnline,
      connectedPeerCount,
      isP2PSyncing,
      peerStates,
      syncEventLogs,
    } = localMesh;

    const syncState: 'syncing' | 'connected' | 'offline' =
      isOnline && isP2PSyncing
        ? 'syncing'
        : isOnline && (meshSelfOnline || connectedPeerCount > 0)
          ? 'connected'
          : 'offline';

    // Build unified 3-device live roster (Laptop, Mehran Phone, Ehsan Phone)
    const { roster, onlineDeviceCount, latestOverallSyncIso } = useMemo(() => {
      const peerMap = new Map(peerStates.map((p) => [p.peerId, p]));

      // Track latest successful sync log per peer as fallback when peer is currently offline
      const logSyncByPeer = new Map<string, string>();
      let latestLogSyncIso: string | null = null;
      let latestLogSyncMs = -1;

      for (const ev of syncEventLogs) {
        if (
          ev.status === 'success' &&
          (ev.eventType === 'state_push' ||
            ev.eventType === 'state_pull' ||
            ev.eventType === 'ack_received' ||
            ev.eventType === 'relay_forwarded')
        ) {
          const ms = Date.parse(ev.timestamp);
          if (!Number.isNaN(ms)) {
            if (ms > latestLogSyncMs) {
              latestLogSyncMs = ms;
              latestLogSyncIso = ev.timestamp;
            }
            const existing = logSyncByPeer.get(ev.peerId);
            if (!existing || ms > Date.parse(existing)) {
              logSyncByPeer.set(ev.peerId, ev.timestamp);
            }
          }
        }
      }

      const rows: DeviceRosterRow[] = MESH_DEVICES.map((device) => {
        const isSelf = selectedPeerId === device.peerId;
        if (isSelf) {
          const selfState: DeviceLiveVisualState =
            isOnline && isP2PSyncing
              ? 'syncing'
              : isOnline && meshSelfOnline
                ? 'self-online'
                : 'self-offline';
          const statusText =
            selfState === 'syncing'
              ? 'در حال همگام‌سازی'
              : selfState === 'self-online'
                ? 'آنلاین (این دستگاه)'
                : !isOnline
                  ? 'آفلاین (ذخیره محلی)'
                  : 'آماده اتصال';
          return {
            device,
            isSelf: true,
            state: selfState,
            isOnlineNow: isOnline && (meshSelfOnline || isP2PSyncing),
            statusText,
            lastSyncIso: latestLogSyncIso,
            lastSeenIso: null,
          };
        }

        const peer = peerMap.get(device.peerId);
        const peerSyncIso = pickLatestIso([peer?.lastSyncedAt, logSyncByPeer.get(device.peerId)]);
        const peerSeenIso = peer?.lastSeenAt || null;

        let state: DeviceLiveVisualState = 'offline';
        let statusText = 'آفلاین';
        let isOnlineNow = false;

        if (isOnline && peer?.status === 'connected') {
          state = isP2PSyncing ? 'syncing' : 'connected';
          statusText = isP2PSyncing ? 'در حال همگام‌سازی' : 'آنلاین و همگام';
          isOnlineNow = true;
        } else if (isOnline && peer?.status === 'connecting') {
          state = 'connecting';
          statusText = 'در حال اتصال...';
          isOnlineNow = false;
        } else {
          state = 'offline';
          statusText = !isOnline ? 'آفلاین' : 'دسترس‌پذیر نیست';
          isOnlineNow = false;
        }

        return {
          device,
          isSelf: false,
          state,
          isOnlineNow,
          statusText,
          lastSyncIso: peerSyncIso,
          lastSeenIso: peerSeenIso,
        };
      });

      const onlineCount = rows.filter((r) => r.isOnlineNow).length;
      const latestOverall = pickLatestIso([
        latestLogSyncIso,
        ...peerStates.map((p) => p.lastSyncedAt),
      ]);

      return {
        roster: rows,
        onlineDeviceCount: onlineCount,
        latestOverallSyncIso: latestOverall,
      };
    }, [isOnline, isP2PSyncing, meshSelfOnline, peerStates, selectedPeerId, syncEventLogs]);

    const latestClockShort = formatClockTimeFa(latestOverallSyncIso);

    const statusLabel =
      syncState === 'syncing'
        ? 'همگام‌سازی...'
        : !isOnline
          ? 'آفلاین'
          : !selectedPeerId
            ? 'تنظیم دستگاه'
            : `${toPersianDigits(onlineDeviceCount)}/۳ آنلاین`;

    const statusTooltip = useMemo(() => {
      const devicesSummary = roster
        .map((r) => `${r.device.shortLabel}: ${r.statusText}`)
        .join(' | ');
      const syncSummary = latestOverallSyncIso
        ? `آخرین همگام‌سازی: ${formatSyncTimestampFa(latestOverallSyncIso)}`
        : 'هنوز همگام‌سازی ثبت نشده';
      return `${devicesSummary} — ${syncSummary}`;
    }, [roster, latestOverallSyncIso]);

    const buttonToneClass =
      syncState === 'syncing'
        ? 'apex-chip-active shadow-sm'
        : !isOnline
          ? 'text-amber-700 dark:text-amber-300 bg-amber-500/12 border-amber-400/35 hover:bg-amber-500/18'
          : 'apex-p2p-pill-online text-emerald-700 dark:text-[#6EE7B7] bg-emerald-500/12 dark:bg-emerald-500/[0.14] border-emerald-500/30 dark:border-emerald-400/35 hover:bg-emerald-500/18 shadow-[0_0_18px_-6px_rgba(52,211,153,0.52)]';

    const compactPillLabel =
      syncState === 'syncing'
        ? 'در حال همگام‌سازی...'
        : !isOnline
          ? 'حالت آفلاین'
          : 'همگام‌سازی P2P فعال';

    const getDeviceDotClass = (state: DeviceLiveVisualState) => {
      switch (state) {
        case 'self-online':
        case 'connected':
          return 'bg-emerald-500';
        case 'syncing':
        case 'connecting':
          return 'bg-sky-500';
        case 'self-offline':
          return !isOnline ? 'bg-amber-500' : 'bg-slate-400 dark:bg-slate-500';
        default:
          return 'bg-slate-300 dark:bg-white/[0.14]';
      }
    };

    const getDeviceIconClass = (state: DeviceLiveVisualState) => {
      switch (state) {
        case 'self-online':
        case 'connected':
          return 'text-emerald-600 dark:text-emerald-400';
        case 'syncing':
        case 'connecting':
          return 'text-sky-600 dark:text-sky-400';
        case 'self-offline':
          return !isOnline ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400';
        default:
          return 'text-slate-500 dark:text-slate-500';
      }
    };

    return (
      <div className="relative shrink-0">
        {/* Spatial Obsidian Glowing Emerald P2P Status Capsule (Desktop + Mobile) */}
        <button
          type="button"
          data-p2p-sync-status={syncState}
          onClick={onToggle}
          title={statusTooltip}
          aria-label={`وضعیت زنده ۳ دستگاه: ${statusLabel}`}
          aria-expanded={open}
          className={`relative h-7 sm:h-8 px-2 sm:px-3 inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-full border text-[10px] sm:text-[11px] font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${buttonToneClass}`}
        >
          <span className="inline-flex items-center shrink-0" aria-hidden="true">
            {syncState === 'syncing' ? (
              <RefreshCw className="apex-icon-accent w-3.5 h-3.5 animate-spin" />
            ) : !isOnline ? (
              <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            ) : (
              <RefreshCw className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            )}
          </span>

          <span className="leading-none">{compactPillLabel}</span>

          {latestClockShort && syncState !== 'syncing' && (
            <span className="hidden 2xl:inline text-[10px] font-code tabular-nums opacity-75">
              · {latestClockShort}
            </span>
          )}

          {/* Pending Offline Queue Badge */}
          {combinedPendingQueueCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-500 text-white text-[9px] font-bold font-code tabular-nums flex items-center justify-center shadow-xs">
              {toPersianDigits(combinedPendingQueueCount)}
            </span>
          )}
        </button>

        {/* Clean 3-Device Live Status Popover */}
        {open && (
          <>
            <div
              className={`fixed inset-0 ${Z_LAYER.popoverBackdrop}`}
              onClick={onClose}
              aria-hidden="true"
            />
            <div
              className={`fixed inset-x-3 top-20 sm:absolute sm:inset-x-auto sm:left-0 sm:top-full sm:mt-2 sm:w-[376px] max-h-[calc(100dvh-10.5rem)] sm:max-h-[82dvh] overflow-y-auto overscroll-y-contain ${Z_LAYER.popoverSurface} apex-glass-popover rounded-2xl text-right`}
            >
              {/* Header */}
              <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      syncState === 'syncing'
                        ? 'bg-sky-500/12 text-sky-600 dark:text-sky-400'
                        : isOnline
                          ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {syncState === 'syncing' ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : isOnline ? (
                      <Wifi className="w-4 h-4" />
                    ) : (
                      <WifiOff className="w-4 h-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      وضعیت زنده ۳ دستگاه
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span className="truncate font-code tabular-nums">
                        آخرین همگام‌سازی: {formatSyncTimestampFa(latestOverallSyncIso)}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.05] transition-colors cursor-pointer shrink-0"
                  aria-label="بستن"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 3-Device Live Roster */}
              <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                {roster.map((item) => {
                  const Icon = item.device.deviceType === 'laptop' ? Laptop : Smartphone;
                  const timeLabel = item.isSelf
                    ? selectedDeviceProfile
                      ? isOnline && meshSelfOnline
                        ? 'متصل'
                        : 'محلی'
                      : 'انتخاب‌نشده'
                    : item.lastSyncIso
                      ? `همگام ${formatClockTimeFa(item.lastSyncIso)}`
                      : item.lastSeenIso
                        ? `دیده شده ${formatClockTimeFa(item.lastSeenIso)}`
                        : 'بدون همگام‌سازی';

                  return (
                    <div
                      key={item.device.peerId}
                      className={`px-4 py-2.5 flex items-center justify-between gap-3 ${
                        item.isSelf ? 'bg-slate-50/75 dark:bg-white/[0.03]' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="relative w-8 h-8 rounded-lg bg-slate-100/90 dark:bg-white/[0.05] flex items-center justify-center shrink-0">
                          <Icon className={`w-4 h-4 ${getDeviceIconClass(item.state)}`} />
                          <span
                            className={`absolute -bottom-0.5 -left-0.5 w-2 h-2 rounded-full ring-2 ring-white dark:ring-slate-900 ${getDeviceDotClass(item.state)}`}
                          />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {item.device.shortLabel}
                            </span>
                            {item.isSelf && (
                              <span className="text-[10px] font-semibold text-indigo-700 dark:text-indigo-300 shrink-0">
                                (این دستگاه)
                              </span>
                            )}
                          </div>
                          <div
                            className={`text-[11px] font-medium truncate ${
                              item.state === 'connected' || item.state === 'self-online'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : item.state === 'syncing' || item.state === 'connecting'
                                  ? 'text-sky-700 dark:text-sky-400'
                                  : item.state === 'self-offline' && !isOnline
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {item.statusText}
                          </div>
                        </div>
                      </div>

                      <div className="text-left shrink-0">
                        <div className="text-[10.5px] font-code tabular-nums text-slate-500 dark:text-slate-400">
                          {timeLabel}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Quick Sync Actions + Settings */}
              <div className="p-3.5 border-t border-slate-200/80 dark:border-white/[0.08] space-y-3 text-xs">
                {selectedPeerId ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void localMesh.triggerP2PSyncNow()}
                      disabled={!isOnline || isP2PSyncing}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg apex-obsidian-cta text-[11.5px] font-semibold disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isP2PSyncing ? 'animate-spin' : ''}`} />
                      <span>{isP2PSyncing ? 'در حال تبادل...' : 'همگام‌سازی فوری P2P'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenP2PSettings();
                      }}
                      className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-white/[0.11] bg-white dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.09] text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                    >
                      تنظیمات P2P
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      هویت این دستگاه ({deviceLabel}) هنوز مشخص نشده است.
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        localMesh.setNeedsInitialSetup(true);
                      }}
                      className="w-full py-2 px-3 rounded-lg apex-obsidian-cta text-[11.5px] font-bold transition-colors cursor-pointer"
                    >
                      انتخاب دستگاه (مهران / احسان / لپ‌تاپ مغازه)
                    </button>
                  </div>
                )}

                {/* Offline Queue & Conflict Policy */}
                <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                      <GitCompareArrows className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>سیاست حل تداخل</span>
                    </span>
                    <div className="inline-flex items-center gap-1.5">
                      <span
                        className={`font-code tabular-nums text-[10.5px] font-semibold ${
                          combinedPendingQueueCount === 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        صف انتظار: {toPersianDigits(combinedPendingQueueCount)}
                      </span>
                      {combinedPendingQueueCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void localMesh.retryAllPendingOutbox()}
                          className="px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 text-[10px] font-semibold hover:bg-teal-100 cursor-pointer"
                        >
                          ارسال صف
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="apex-seg-track grid grid-cols-3 gap-1 p-1 rounded-xl">
                    <button
                      type="button"
                      aria-pressed={conflictDefaultMode === 'ask'}
                      onClick={() => onUpdateConflictMode('ask')}
                      className={`apex-seg-btn px-2 py-1.5 rounded-lg text-[10.5px] text-center ${
                        conflictDefaultMode === 'ask' ? 'apex-seg-btn--active' : ''
                      }`}
                    >
                      <span className="apex-seg-label">پرسش از من</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={conflictDefaultMode === 'keep_local'}
                      onClick={() => onUpdateConflictMode('keep_local')}
                      className={`apex-seg-btn px-2 py-1.5 rounded-lg text-[10.5px] text-center ${
                        conflictDefaultMode === 'keep_local' ? 'apex-seg-btn--active' : ''
                      }`}
                    >
                      <span className="apex-seg-label">حفظ محلی</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={conflictDefaultMode === 'restore_remote'}
                      onClick={() => onUpdateConflictMode('restore_remote')}
                      className={`apex-seg-btn px-2 py-1.5 rounded-lg text-[10.5px] text-center ${
                        conflictDefaultMode === 'restore_remote' ? 'apex-seg-btn--active' : ''
                      }`}
                    >
                      <span className="apex-seg-label">نسخه همتا (LWW)</span>
                    </button>
                  </div>
                </div>

                {/* Local Device Backup Strip */}
                <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">آخرین پشتیبان دستگاه:</span>
                    <span className="font-code tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                      {lastLocalBackupAt
                        ? toPersianDigits(lastLocalBackupAt)
                        : `${toPersianDigits(localSnapshotCount)} نسخه داخلی`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onTriggerLocalBackup();
                      onClose();
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-950/80 font-semibold transition-colors cursor-pointer"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>ذخیره پشتیبان فوری روی حافظه دستگاه</span>
                  </button>
                </div>
              </div>

              {/* Footer Links */}
              <div className="px-4 py-2.5 bg-slate-50/90 dark:bg-white/[0.03] border-t border-slate-200/80 dark:border-white/[0.08] flex items-center justify-between gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenLocalBackupSettings();
                  }}
                  className="font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  پشتیبان و پوشه محلی
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuditLog();
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300 cursor-pointer"
                  >
                    <Network className="w-3 h-3" />
                    <span>گزارش P2P</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenQueueMonitor();
                    }}
                    className="font-semibold text-slate-600 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer"
                  >
                    صف آفلاین
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    );
  }
);

HeaderMeshStatusWidget.displayName = 'HeaderMeshStatusWidget';
