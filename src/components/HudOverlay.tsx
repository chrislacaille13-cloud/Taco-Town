import React from 'react';
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  Check,
  CloudRain,
  Crown,
  Droplets,
  Flame,
  FlaskConical,
  FlipHorizontal2,
  Gift,
  Hammer,
  HelpCircle,
  MapPin,
  MoonStar,
  Pause,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Truck,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { BUSINESS_CATALOG, CITY_FRONTS_CATALOG, LAB_PROPERTY_CATALOG, STATION_CATALOG } from '../game/catalog';
import { CityPlotId, FloorId, GameStateSnapshot, SpeedSetting, WeatherType } from '../game/types';

export type DrawerTab = 'none' | 'build' | 'staff' | 'van' | 'research' | 'empire';

interface HudOverlayProps {
  snap: GameStateSnapshot;
  activeDrawer: DrawerTab;
  onSelectDrawer: (tab: DrawerTab) => void;
  onSetFloor: (floor: FloorId) => void;
  onToggleMap: () => void;
  onJumpToPlot: (id: CityPlotId) => void;
  onOpenCasino: () => void;
  onSetSpeed: (speed: SpeedSetting) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleLockdown: () => void;
  onCancelPlacement: () => void;
  onConfirmPlacement: () => void;
  onFlipDraft: () => void;
  onShowTutorial: () => void;
  onDismissLevelBanner: () => void;
  onDismissToast: (id: string) => void;
  onClearToasts: () => void;
  onWaterAllPlants: () => void;
  onFeedAllStaff: () => void;
  onOpenDailyGift: () => void;
  onStartShift: () => void;
  claimableGoals: number;
}

function weatherBadge(w: WeatherType): { label: string; icon: React.ReactNode; tone: string } {
  switch (w) {
    case 'rain':
      return { label: 'Rain', icon: <CloudRain className="h-3 w-3" />, tone: 'text-[#0369A1]' };
    case 'breeze':
      return { label: 'Breeze', icon: <Wind className="h-3 w-3" />, tone: 'text-[#0F766E]' };
    case 'heatwave':
      return { label: 'Heat', icon: <Flame className="h-3 w-3" />, tone: 'text-[#C2410C]' };
    default:
      return { label: 'Sun', icon: <Sun className="h-3 w-3" />, tone: 'text-[#B45309]' };
  }
}

function formatClock(dayTime: number): string {
  const totalMinutes = Math.floor(dayTime * 16 * 60);
  const hour24 = 7 + Math.floor(totalMinutes / 60);
  const min = Math.floor((totalMinutes % 60) / 10) * 10;
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${String(min).padStart(2, '0')} ${suffix}`;
}

function heatStateLabel(heat: number): { text: string; color: string } {
  if (heat >= 75) return { text: 'Raid Risk', color: 'text-[#DC2626]' };
  if (heat >= 50) return { text: 'Hot', color: 'text-[#D97706]' };
  if (heat >= 25) return { text: 'Watched', color: 'text-[#B45309]' };
  return { text: 'Calm', color: 'text-[#0F766E]' };
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  snap,
  activeDrawer,
  onSelectDrawer,
  onSetFloor,
  onToggleMap,
  onJumpToPlot,
  onOpenCasino,
  onSetSpeed,
  onTogglePause,
  onToggleMute,
  onToggleLockdown,
  onCancelPlacement,
  onConfirmPlacement,
  onFlipDraft,
  onShowTutorial,
  onDismissLevelBanner,
  onDismissToast,
  onClearToasts,
  onWaterAllPlants,
  onFeedAllStaff,
  onOpenDailyGift,
  onStartShift,
  claimableGoals,
}) => {
  const heatInfo = heatStateLabel(snap.heat);
  const wBadge = weatherBadge(snap.weather);
  const biz = BUSINESS_CATALOG[snap.customization.businessId];
  const lab = LAB_PROPERTY_CATALOG[snap.activeLabId];
  const totalStash =
    snap.inventory.stash.mint +
    snap.inventory.stash.citrus +
    snap.inventory.stash.grape +
    snap.inventory.stash.spice;
  const xpPct = Math.min(100, Math.round((snap.xp / Math.max(1, snap.xpNext)) * 100));
  const crewIssues = snap.alerts.tiredStaff + snap.alerts.hungryStaff;
  const feedCost = Math.max(10, snap.staff.length * 8);
  const opsBadge = snap.activeContract ? 1 : snap.vanRuns.length > 0 ? snap.vanRuns.length : undefined;

  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between p-2 pt-safe pb-safe sm:p-3">
      {/* === TOP PERIMETER CLUSTER === */}
      <div className="flex flex-col gap-1.5">
        {snap.prepMode && (
          <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border-2 border-[#2B2118] bg-[#1E8A82] px-3.5 py-2 text-[#FBF2E1] shadow-[0_4px_0_#2B2118]">
            <div className="flex items-center gap-2 min-w-0">
              <MoonStar className="h-5 w-5 shrink-0 text-[#FDE047]" />
              <div className="min-w-0">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#99F6E4]">
                  Store Closed · Prep Mode
                </span>
                <p className="truncate text-xs font-bold leading-tight">
                  Customers out & labs paused — build, move walls & prep freely!
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onStartShift}
              className="flex shrink-0 items-center gap-1.5 rounded-xl border-2 border-[#2B2118] bg-[#FDE047] px-3 py-2 text-xs font-extrabold text-[#2B2118] shadow-[0_2px_0_#2B2118] active:translate-y-0.5"
            >
              <Sun className="h-4 w-4 text-[#C2410C]" />
              Start Day {snap.day}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className="flex items-start justify-between gap-1.5">
          {/* Cash, Heat & Level Ledger */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl border-2 border-[#2B2118] bg-[#FBF2E1]/95 px-2.5 py-1.5 shadow-[0_3px_0_rgba(43,33,24,0.85)]">
            <div className="flex flex-col leading-tight">
              <span className="text-[10px] font-bold text-[#6E5B49]">Clean</span>
              <span className="font-mono-num text-sm font-bold text-[#0F766E]">
                ${snap.cleanCash.toLocaleString()}
              </span>
            </div>

            <div className="h-6 w-px bg-[#2B2118]/15" />

            <div className="flex flex-col leading-tight">
              <span className="text-[10px] font-bold text-[#6E5B49]">Dirty</span>
              <span className="font-mono-num text-sm font-bold text-[#B45309]">
                ${snap.dirtyCash.toLocaleString()}
              </span>
            </div>

            <div className="h-6 w-px bg-[#2B2118]/15" />

            <div className="flex flex-col leading-tight">
              <span className={`text-[10px] font-bold ${heatInfo.color}`}>
                Heat · {heatInfo.text}
                {(snap.difficulty !== 'easy' || snap.heatRewardMult > 1.02) && (
                  <span className="ml-1 font-mono-num text-[#B45309]">×{snap.heatRewardMult.toFixed(2)}</span>
                )}
              </span>
              <div className="mt-0.5 flex items-center gap-1">
                <div className="h-2 w-12 overflow-hidden rounded-full border border-[#2B2118]/40 bg-[#E5D8C1]">
                  <div
                    className={`h-full transition-all duration-150 ${
                      snap.heat >= 75 ? 'bg-[#DC2626]' : snap.heat >= 50 ? 'bg-[#F59E0B]' : 'bg-[#1E8A82]'
                    }`}
                    style={{ width: `${Math.min(100, snap.heat)}%` }}
                  />
                </div>
                <span className="font-mono-num text-[11px] font-bold text-[#2B2118]">{snap.heat}%</span>
              </div>
            </div>

            <div className="hidden h-6 w-px bg-[#2B2118]/15 sm:block" />

            <div className="hidden flex-col leading-tight sm:flex">
              <span className="text-[10px] font-bold text-[#6E5B49]">
                Lv.{snap.level} · {biz.foodPlural} {snap.inventory.tacos}
              </span>
              <div className="mt-0.5 flex items-center gap-1.5">
                <div className="h-2 w-16 overflow-hidden rounded-full border border-[#2B2118]/40 bg-[#E5D8C1]">
                  <div className="h-full bg-[#D95334]" style={{ width: `${xpPct}%` }} />
                </div>
                <span className="font-mono-num text-[11px] font-bold text-[#2B2118]">Boxes {totalStash}</span>
              </div>
            </div>
          </div>

          {/* Right Action Cluster (Daily Gift, Help, Audio, Pause) */}
          <div className="pointer-events-auto flex items-center gap-1">
            {snap.dailyReward.claimable && (
              <button
                type="button"
                onClick={onOpenDailyGift}
                aria-label="Open daily gift"
                className="animate-beacon flex h-10 items-center gap-1 rounded-xl border-2 border-[#2B2118] bg-[#F5C451] px-2 text-xs font-extrabold text-[#2B2118] shadow-[0_3px_0_rgba(43,33,24,0.85)] active:translate-y-0.5"
              >
                <Gift className="h-4 w-4" />
                <span className="hidden sm:inline">Daily</span>
              </button>
            )}
            <button
              type="button"
              onClick={onShowTutorial}
              aria-label="How to play"
              className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#2B2118] bg-[#FBF2E1]/95 text-[#2B2118] shadow-[0_3px_0_rgba(43,33,24,0.85)] active:translate-y-0.5"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={snap.muted ? 'Unmute sound' : 'Mute sound'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#2B2118] bg-[#FBF2E1]/95 text-[#2B2118] shadow-[0_3px_0_rgba(43,33,24,0.85)] active:translate-y-0.5"
            >
              {snap.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onTogglePause}
              aria-label="Open menu"
              className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#2B2118] bg-[#FBF2E1]/95 text-[#2B2118] shadow-[0_3px_0_rgba(43,33,24,0.85)] active:translate-y-0.5"
            >
              {snap.phase === 'PAUSED' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Compact Mobile Strip: Weather, Day, Time + Speed (0.5x–5x) */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-[#2B2118]/60 bg-[#FBF2E1]/92 px-2 py-1 text-[10px] font-bold text-[#2B2118] tabular-nums">
            <span className={`inline-flex shrink-0 items-center gap-0.5 font-extrabold ${wBadge.tone}`}>
              {wBadge.icon}
              {wBadge.label}
            </span>
            <span className="truncate">
              {snap.viewMode === 'city'
                ? `· Desert City · ${snap.unlockedBusinesses.length}/10 Shops · ${snap.ownedLabs.length}/6 Labs`
                : snap.floor === 'lab'
                  ? `· ${lab.name} · ${lab.productChain[2]} · D${snap.day} ${formatClock(snap.dayTime)}`
                  : `· ${biz.name} · ${biz.foodPlural} ${snap.inventory.tacos} · Box ${totalStash} · D${snap.day} ${formatClock(snap.dayTime)}`}
              {snap.alerts.inspectionActive ? ' · Audit!' : snap.nextAuditEtaSec <= 40 ? ` · ~${snap.nextAuditEtaSec}s` : ''}
            </span>
          </div>
          <div className="pointer-events-auto flex shrink-0 items-center gap-0.5 rounded-lg border border-[#2B2118]/70 bg-[#FBF2E1]/95 p-0.5">
            <button
              type="button"
              onClick={() => onSetSpeed(0)}
              aria-label="Pause simulation"
              className={`flex h-7 w-7 items-center justify-center rounded text-[11px] font-extrabold ${
                snap.speed === 0 ? 'bg-[#2B2118] text-[#FBF2E1]' : 'text-[#2B2118]'
              }`}
            >
              <Pause className="h-3 w-3" />
            </button>
            {([0.5, 1, 2, 3, 5] as SpeedSetting[]).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onSetSpeed(spd)}
                className={`h-7 min-w-[24px] rounded px-1 text-[10px] font-extrabold transition-colors ${
                  snap.speed === spd ? 'bg-[#2B2118] text-[#FBF2E1]' : 'text-[#2B2118]'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>

        {/* City Mode Quick Jump Strip for Owned Lots + El Dorado Casino */}
        {snap.viewMode === 'city' && !snap.levelUpBanner && (
          <div className="pointer-events-auto flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={onOpenCasino}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border-2 border-[#2B2118] bg-[#F5C451] px-2.5 py-1 text-[10px] font-extrabold text-[#2B2118] shadow-[0_2px_0_rgba(43,33,24,0.75)] active:translate-y-0.5"
            >
              <Sparkles className="h-3 w-3" />
              Casino
            </button>
            {snap.unlockedBusinesses.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onJumpToPlot(id)}
                className="shrink-0 rounded-lg border-2 border-[#2B2118] bg-[#FBF2E1]/95 px-2.5 py-1 text-[10px] font-extrabold text-[#2B2118] shadow-[0_2px_0_rgba(43,33,24,0.65)] active:translate-y-0.5"
              >
                {BUSINESS_CATALOG[id].name}
              </button>
            ))}
            {snap.ownedLabs.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onJumpToPlot(id)}
                className="shrink-0 rounded-lg border-2 border-[#0F172A] bg-[#1E293B]/95 px-2.5 py-1 text-[10px] font-extrabold shadow-[0_2px_0_rgba(15,23,42,0.75)] active:translate-y-0.5"
                style={{ color: LAB_PROPERTY_CATALOG[id].accent }}
              >
                {LAB_PROPERTY_CATALOG[id].name}
              </button>
            ))}
            {snap.ownedFronts.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onJumpToPlot(id)}
                className="shrink-0 rounded-lg border-2 border-[#0F172A] px-2.5 py-1 text-[10px] font-extrabold text-white shadow-[0_2px_0_rgba(15,23,42,0.75)] active:translate-y-0.5"
                style={{ backgroundColor: CITY_FRONTS_CATALOG[id].color }}
              >
                {CITY_FRONTS_CATALOG[id].name}
              </button>
            ))}
          </div>
        )}

        {/* Level-Up Celebration Banner */}
        {snap.levelUpBanner && (
          <div className="pointer-events-auto mx-auto flex items-center gap-2 rounded-xl border-2 border-[#2B2118] bg-[#F5C451] px-3.5 py-2 text-xs font-extrabold text-[#2B2118] shadow-[0_3px_0_#2B2118] animate-pop-in">
            <span>Level {snap.levelUpBanner.level}! {snap.levelUpBanner.unlockedText}</span>
            <button type="button" onClick={onDismissLevelBanner} className="p-0.5" aria-label="Dismiss banner">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Active Event Notice */}
        {snap.activeEvent && !snap.placementDraft && !snap.levelUpBanner && (
          <div className="mx-auto rounded-lg border border-[#2B2118]/70 bg-[#F5C451]/95 px-3 py-1 text-[11px] font-bold text-[#2B2118] shadow-sm tabular-nums">
            {snap.activeEvent.name} · {snap.activeEvent.detail} ({snap.activeEvent.timer}s)
          </div>
        )}

        {/* Dismissible In-Game Notifications + Clear All */}
        {snap.toasts.length > 0 && !snap.levelUpBanner && (
          <div className="pointer-events-auto mx-auto flex max-w-md flex-col items-center gap-1">
            {snap.toasts.slice(0, 2).map((t) => (
              <div
                key={t.id}
                className={`animate-toast-in flex items-center gap-2 rounded-xl border-2 border-[#2B2118] pl-3 pr-1.5 py-1 text-xs font-bold shadow-md ${
                  t.tone === 'bad'
                    ? 'bg-[#FEE2E2] text-[#991B1B]'
                    : t.tone === 'warn'
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : t.tone === 'good'
                        ? 'bg-[#D1FAE5] text-[#065F46]'
                        : 'bg-[#FBF2E1] text-[#2B2118]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onDismissToast(t.id)}
                  className="text-left leading-snug"
                >
                  <span className="font-extrabold">{t.title}:</span> {t.detail}
                </button>
                <button
                  type="button"
                  onClick={() => onDismissToast(t.id)}
                  aria-label="Dismiss notification"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg hover:bg-black/10"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {snap.toasts.length > 1 && (
              <button
                type="button"
                onClick={onClearToasts}
                className="rounded-lg border border-[#2B2118]/40 bg-[#FBF2E1]/90 px-2.5 py-0.5 text-[10px] font-extrabold text-[#2B2118] shadow-sm active:translate-y-0.5"
              >
                Clear All ({snap.toasts.length})
              </button>
            )}
          </div>
        )}
      </div>

      {/* === UNIFIED MOBILE THUMB DOCK === */}
      <div className="flex flex-col gap-1.5">
        {/* Classic Drag-Confirm Builder Bar (Red X · Flip · Green Check) */}
        {snap.placementDraft && snap.viewMode === 'world' && (() => {
          const d = snap.placementDraft;
          const def = STATION_CATALOG[d.type];
          return (
            <div className="animate-pop-in pointer-events-auto mx-auto flex w-full max-w-sm items-center justify-between gap-2 rounded-2xl border-2 border-[#2B2118] bg-[#FBF2E1]/98 px-3 py-2 shadow-[0_4px_0_#2B2118]">
              <button
                type="button"
                onClick={onCancelPlacement}
                aria-label="Cancel placement"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#2B2118] bg-[#DC2626] text-white shadow-[0_2px_0_#2B2118] active:translate-y-0.5"
              >
                <X className="h-5 w-5" />
              </button>

              <div className="min-w-0 flex-1 text-center leading-tight">
                <div className="truncate text-xs font-extrabold text-[#2B2118]">
                  {d.mode === 'move' ? `Move ${def.shortName}` : def.name}
                </div>
                <div className={`text-[10px] font-bold ${d.valid ? 'text-[#0F766E]' : 'text-[#DC2626]'}`}>
                  {d.valid
                    ? d.mode === 'move'
                      ? 'Drag ghost · Ready'
                      : `Drag ghost · $${def.cost}`
                    : 'Blocked tile'}
                </div>
              </div>

              <button
                type="button"
                onClick={onFlipDraft}
                aria-label="Flip station"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#2B2118] bg-[#EFE4CF] text-[#2B2118] shadow-[0_2px_0_#2B2118] active:translate-y-0.5"
              >
                <FlipHorizontal2 className="h-5 w-5" />
              </button>

              <button
                type="button"
                disabled={!d.valid}
                onClick={onConfirmPlacement}
                aria-label="Confirm placement"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#2B2118] bg-[#16A34A] text-white shadow-[0_2px_0_#2B2118] active:translate-y-0.5 disabled:opacity-40"
              >
                <Check className="h-5 w-5" />
              </button>
            </div>
          );
        })()}

        {/* Single Cohesive 2-Tier Floating Bottom Dock */}
        <div className="pointer-events-auto mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border-2 border-[#2B2118] bg-[#FBF2E1]/96 shadow-[0_5px_0_rgba(43,33,24,0.9)]">
          {/* Top Utility Strip: Mode Switcher + Contextual Care + Code Taco */}
          <div className="flex items-center justify-between gap-1.5 border-b border-[#2B2118]/15 bg-[#EFE4CF]/90 px-1.5 py-1">
            <div className="inline-flex items-center rounded-xl border border-[#2B2118] bg-[#2B2118] p-0.5">
              <button
                type="button"
                onClick={onToggleMap}
                className={`relative flex min-h-[34px] items-center gap-1 rounded-[9px] px-2.5 text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                  snap.tutorialStep === 2
                    ? 'animate-beacon bg-[#F5C451] text-[#2B2118]'
                    : snap.viewMode === 'city'
                      ? 'bg-[#F5C451] text-[#2B2118]'
                      : 'text-[#E7D8C0]'
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                City
              </button>
              <button
                type="button"
                onClick={() => onSetFloor('front')}
                className={`relative flex min-h-[34px] items-center gap-1 rounded-[9px] px-2.5 text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                  snap.viewMode === 'world' && snap.floor === 'front' ? 'bg-[#D95334] text-[#FBF2E1]' : 'text-[#E7D8C0]'
                }`}
              >
                <ArrowUpFromLine className="h-3.5 w-3.5" />
                Shop
                {snap.alerts.front > 0 && (snap.viewMode === 'city' || snap.floor !== 'front') && (
                  <span className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F5C451] px-1 text-[9px] font-black text-[#2B2118]">
                    {snap.alerts.front}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onSetFloor('lab')}
                className={`relative flex min-h-[34px] items-center gap-1 rounded-[9px] px-2.5 text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                  snap.tutorialStep === 3
                    ? 'animate-beacon bg-[#1E8A82] text-[#FBF2E1]'
                    : snap.viewMode === 'world' && snap.floor === 'lab'
                      ? 'bg-[#1E8A82] text-[#FBF2E1]'
                      : 'text-[#E7D8C0]'
                }`}
              >
                <ArrowDownToLine className="h-3.5 w-3.5" />
                Lab
                {snap.alerts.lab > 0 && (snap.viewMode === 'city' || snap.floor !== 'lab') && (
                  <span className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F5C451] px-1 text-[9px] font-black text-[#2B2118]">
                    {snap.alerts.lab}
                  </span>
                )}
              </button>
            </div>

            <div className="flex items-center gap-1">
              {snap.viewMode === 'world' && snap.floor === 'lab' && (
                <button
                  type="button"
                  onClick={onWaterAllPlants}
                  className={`flex min-h-[34px] items-center gap-1 rounded-xl border-2 border-[#2B2118] px-2 text-[11px] font-extrabold active:translate-y-0.5 ${
                    snap.tutorialStep === 4
                      ? 'animate-beacon bg-[#38BDF8] text-[#0F172A]'
                      : snap.alerts.dryPlants > 0
                        ? 'bg-[#0284C7] text-white'
                        : 'bg-[#E0F2FE] text-[#0369A1]'
                  }`}
                >
                  <Droplets className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Water</span>
                  {snap.alerts.dryPlants > 0 && (
                    <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F5C451] px-1 text-[9px] font-black text-[#2B2118]">
                      {snap.alerts.dryPlants}
                    </span>
                  )}
                </button>
              )}

              {crewIssues > 0 && (
                <button
                  type="button"
                  disabled={snap.cleanCash < feedCost}
                  onClick={onFeedAllStaff}
                  aria-label={`Feed crew for $${feedCost}`}
                  className="flex min-h-[34px] items-center gap-1 rounded-xl border-2 border-[#2B2118] bg-[#F5C451] px-2 text-[11px] font-extrabold text-[#2B2118] active:translate-y-0.5 disabled:opacity-45"
                >
                  <Utensils className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Feed</span>
                </button>
              )}

              <button
                type="button"
                onClick={onToggleLockdown}
                className={`flex min-h-[34px] items-center gap-1 rounded-xl border-2 border-[#2B2118] px-2.5 text-[11px] font-extrabold active:translate-y-0.5 whitespace-nowrap ${
                  snap.lockdown
                    ? 'bg-[#F59E0B] text-[#2B2118]'
                    : snap.alerts.inspectionActive
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-white text-[#2B2118]'
                }`}
              >
                {snap.lockdown ? <ShieldAlert className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                <span>{snap.lockdown ? 'Resume' : 'Code Taco'}</span>
              </button>
            </div>
          </div>

          {/* Bottom 5-Tab Navigation Bar */}
          <div className="grid grid-cols-5 gap-1 p-1">
            <DockBtn
              active={activeDrawer === 'build'}
              label="Build"
              icon={<Hammer className="h-4 w-4 sm:h-5 sm:w-5" />}
              onClick={() => onSelectDrawer(activeDrawer === 'build' ? 'none' : 'build')}
            />
            <DockBtn
              active={activeDrawer === 'staff'}
              label="Crew"
              icon={<Users className="h-4 w-4 sm:h-5 sm:w-5" />}
              badge={crewIssues > 0 ? crewIssues : undefined}
              onClick={() => onSelectDrawer(activeDrawer === 'staff' ? 'none' : 'staff')}
            />
            <DockBtn
              active={activeDrawer === 'van'}
              label="Ops"
              icon={<Truck className="h-4 w-4 sm:h-5 sm:w-5" />}
              badge={opsBadge}
              onClick={() => onSelectDrawer(activeDrawer === 'van' ? 'none' : 'van')}
            />
            <DockBtn
              active={activeDrawer === 'research'}
              label="Lab"
              icon={<FlaskConical className="h-4 w-4 sm:h-5 sm:w-5" />}
              badge={snap.alerts.dryPlants > 0 ? snap.alerts.dryPlants : undefined}
              onClick={() => onSelectDrawer(activeDrawer === 'research' ? 'none' : 'research')}
            />
            <DockBtn
              active={activeDrawer === 'empire'}
              label="Empire"
              icon={<Crown className="h-4 w-4 sm:h-5 sm:w-5" />}
              badge={claimableGoals > 0 ? claimableGoals : undefined}
              onClick={() => onSelectDrawer(activeDrawer === 'empire' ? 'none' : 'empire')}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

interface DockBtnProps {
  active: boolean;
  label: string;
  icon: React.ReactNode;
  badge?: number;
  onClick: () => void;
}

const DockBtn: React.FC<DockBtnProps> = ({ active, label, icon, badge, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-extrabold transition-colors whitespace-nowrap ${
      active ? 'bg-[#2B2118] text-[#FBF2E1]' : 'text-[#2B2118] active:bg-[#DBC9AC]'
    }`}
  >
    {icon}
    <span className="max-w-full truncate">{label}</span>
    {badge !== undefined && badge > 0 && (
      <span className="absolute right-1 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D95334] px-1 text-[9px] font-black text-white">
        {badge}
      </span>
    )}
  </button>
);
