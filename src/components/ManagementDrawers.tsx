import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpCircle,
  CheckCircle2,
  Coins,
  DoorOpen,
  Droplets,
  Expand,
  Flame,
  FlipHorizontal2,
  FlaskConical,
  LayoutGrid,
  Lock,
  Move,
  Paintbrush,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Store,
  Trash2,
  Trophy,
  Truck,
  Utensils,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  AWNING_SWATCHES,
  BUSINESS_CATALOG,
  CITY_FRONTS_CATALOG,
  EXPAND_COSTS,
  EXPAND_NAMES,
  FRONT_FLOOR_THEMES,
  FRONT_STATION_IDS,
  LAB_FLOOR_THEMES,
  LAB_PROPERTY_CATALOG,
  LAB_STATION_IDS,
  MILESTONES,
  PET_CATALOG,
  RECIPES,
  RESEARCH_TREE,
  STAFF_CATALOG,
  STATION_CATALOG,
  UNIFORM_SWATCHES,
  VAN_ROUTES,
  WALL_SWATCHES,
  unlockedBounds,
} from '../game/catalog';
import {
  BusinessId,
  CityFrontId,
  CustomizationSettings,
  FizzTier,
  FloorId,
  FrontFloorTheme,
  GameStateSnapshot,
  HeatDifficulty,
  LabFloorTheme,
  LabPropertyId,
  PetId,
  StaffRole,
  StationTypeId,
} from '../game/types';
import { DrawerTab } from './HudOverlay';

const ALL_TIERS: FizzTier[] = ['mint', 'citrus', 'grape', 'spice'];

type FrontCatFilter = 'all' | 'diner' | 'utility' | 'decor';
type LabCatFilter = 'all' | 'chain' | 'boost' | 'safety';
type CrewSubTab = 'roster' | 'hire' | 'pets';
type OpsSubTab = 'drops' | 'wash';
type ResearchFilter = 'available' | 'all' | 'done';

const RESEARCH_CAT_STYLE: Record<string, { label: string; color: string; bg: string }> = {
  production: { label: 'Production', color: '#0F766E', bg: '#CCFBF1' },
  cover: { label: 'Cover & Stealth', color: '#B91C1C', bg: '#FEE2E2' },
  logistics: { label: 'Logistics', color: '#B45309', bg: '#FEF3C7' },
  finance: { label: 'Finance', color: '#1D4ED8', bg: '#DBEAFE' },
};

const LAB_BOOST_IDS = new Set<StationTypeId>([
  'hydro_lamp',
  'sprinkler',
  'grow_fan',
  'compost_bin',
  'drying_rack',
  'centrifuge',
  'label_printer',
  'vault_shelf',
  'cargo_lift',
]);

interface ManagementDrawersProps {
  snap: GameStateSnapshot;
  activeDrawer: DrawerTab;
  onCloseDrawer: () => void;
  onStartPlace: (type: StationTypeId) => void;
  onHireStaff: (role: StaffRole) => void;
  onFireStaff: (id: string) => void;
  onTrainStaff: (id: string) => void;
  onRestStaff: (id: string) => void;
  onBuyPet: (id: PetId) => void;
  onBuyResearch: (id: string) => void;
  onDispatchVan: (routeId: string, tier: FizzTier) => void;
  onFulfillContract: () => void;
  onClaimMilestone: (id: string) => void;
  onSetRecipe: (tier: FizzTier) => void;
  onLaunder: (amount: number) => void;
  onBoostStation: (uid: string) => void;
  onRepairStation: (uid: string) => void;
  onUpgradeStation: (uid: string) => void;
  onFlipStation: (uid: string) => void;
  onMoveStation: (uid: string) => void;
  onSellStation: (uid: string) => void;
  onInspectorAction: (action: 'tacos' | 'bribe' | 'stall') => void;
  onSwitchBusiness: (id: BusinessId) => void;
  onBuyBusiness: (id: BusinessId) => void;
  onToggleMusic: () => void;
  onToggleReminders: () => void;
  onUpdateCustomization: (partial: Partial<CustomizationSettings>) => void;
  onExpandFloor: (floor: FloorId) => void;
  onWaterPlant: (uid: string) => void;
  onWaterAllPlants: () => void;
  onFeedAllStaff: () => void;
  onClearSelection: () => void;
  onOpenCasino: () => void;
  onSetFloor: (floor: FloorId) => void;
  onSetDifficulty: (diff: HeatDifficulty) => void;
  onSelectRoom: (roomId: string | null) => void;
  onResizeRoom: (roomId: string, dx: number, dy: number, dw: number, dh: number) => void;
  onAddCustomRoom: () => void;
  onDeleteRoom: (roomId: string) => void;
  onToggleRoomDoor: (roomId: string, side: 'top' | 'bottom' | 'left' | 'right') => void;
  onAutoFitRooms: () => void;
  onToggleOpenConcept: () => void;
  onResetRoomLayout: () => void;
  getMilestoneProgress: (metric: string) => number;
}

export const ManagementDrawers: React.FC<ManagementDrawersProps> = (props) => {
  const { snap, activeDrawer, onCloseDrawer } = props;
  const [buildFilter, setBuildFilter] = useState<'front' | 'lab'>(snap.floor);
  const [frontCat, setFrontCat] = useState<FrontCatFilter>('all');
  const [labCat, setLabCat] = useState<LabCatFilter>('all');
  const [crewTab, setCrewTab] = useState<CrewSubTab>('roster');
  const [opsTab, setOpsTab] = useState<OpsSubTab>('drops');
  const [researchFilter, setResearchFilter] = useState<ResearchFilter>('available');
  const [empireTab, setEmpireTab] = useState<'goals' | 'shops' | 'style'>('goals');
  const [vanTier, setVanTier] = useState<FizzTier>(snap.preferredRecipe);

  useEffect(() => {
    if (activeDrawer === 'build') setBuildFilter(snap.floor);
    if (activeDrawer === 'van') setVanTier(snap.preferredRecipe);
  }, [activeDrawer, snap.floor, snap.preferredRecipe]);

  const rawStationList = buildFilter === 'front' ? FRONT_STATION_IDS : LAB_STATION_IDS;
  const stationList = rawStationList.filter((id) => {
    const def = STATION_CATALOG[id];
    if (buildFilter === 'front') {
      if (frontCat === 'all') return true;
      return def.category === frontCat;
    }
    if (labCat === 'all') return true;
    if (labCat === 'chain') {
      return Boolean(def.flowStep && def.flowStep.match(/^[1-5]\./)) || def.category === 'lab';
    }
    if (labCat === 'boost') return LAB_BOOST_IDS.has(id);
    return !LAB_BOOST_IDS.has(id) && !(def.flowStep && def.flowStep.match(/^[1-5]\./)) && def.category !== 'lab';
  });

  const selectedStation =
    snap.selectedStationId && snap.selectedStationId !== '__inspector__'
      ? snap.stations.find((s) => s.uid === snap.selectedStationId) || null
      : null;
  const showInspectorCard =
    snap.selectedStationId === '__inspector__' && snap.inspector && snap.inspector.state !== 'leaving';
  const selectedRoom =
    snap.selectedRoomId && snap.viewMode === 'world'
      ? snap.activeRooms.find((r) => r.id === snap.selectedRoomId) || null
      : null;

  const activeBiz = BUSINESS_CATALOG[snap.customization.businessId];
  const activeLab = LAB_PROPERTY_CATALOG[snap.activeLabId];

  return (
    <>
      {/* === STATION CONTEXT CARD === */}
      {activeDrawer === 'none' && selectedStation && snap.tutorialStep < 0 && (
        <div className="pointer-events-auto fixed inset-x-3 bottom-[130px] z-30 mx-auto max-w-md rounded-2xl border-2 border-[#2B2118] bg-[#FBF2E1]/98 p-3.5 text-[#2B2118] shadow-[0_5px_0_rgba(43,33,24,0.88)] animate-sheet-up sm:bottom-[128px]">
          {(() => {
            const def = STATION_CATALOG[selectedStation.type];
            const upCost = Math.round(def.cost * (selectedStation.level === 1 ? 0.9 : 1.5));
            const refund = Math.round(def.cost * 0.7 * (1 + (selectedStation.level - 1) * 0.5));
            const buffs: string[] = [];
            if (selectedStation.hydroBuffed) buffs.push('Lamp +55%');
            if (selectedStation.wateredBuff) buffs.push('Mist +40%');
            if (selectedStation.purityBuff) buffs.push('Pure +30%');
            if (selectedStation.poweredBuff) buffs.push('Power +25%');
            if (selectedStation.heatShielded) buffs.push('Shielded');
            const isPlant = selectedStation.type.startsWith('planter_');
            return (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-base font-extrabold">{def.name}</h3>
                      <span className="text-[11px] font-bold text-[#1E8A82]">Lv.{selectedStation.level}/3</span>
                    </div>
                    <p className="text-[11px] font-medium leading-snug text-[#4E3E30]">{def.desc}</p>
                    <p className="mt-0.5 text-[10px] font-bold text-[#6E5B49] tabular-nums">
                      Cond {Math.round(selectedStation.condition)}%
                      {isPlant ? ` · Water ${Math.round(selectedStation.water)}% · Light ${Math.round(selectedStation.nutrients)}%` : ''}
                      {selectedStation.outputCount > 0 ? ` · Stock ${selectedStation.outputCount}` : ''}
                      {buffs.length > 0 ? ` · ${buffs.join(' · ')}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={props.onClearSelection}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-[#E7D8C0]"
                    aria-label="Close"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className={`mt-2.5 grid gap-1 ${isPlant ? 'grid-cols-7' : 'grid-cols-6'}`}>
                  <CtxBtn onClick={() => props.onBoostStation(selectedStation.uid)} bg="bg-[#F5C451]" icon={<Zap className="h-3.5 w-3.5" />} label="Boost" />
                  {isPlant && (
                    <CtxBtn onClick={() => props.onWaterPlant(selectedStation.uid)} bg="bg-[#E0F2FE] text-[#0369A1]" icon={<Droplets className="h-3.5 w-3.5" />} label="Water" />
                  )}
                  <CtxBtn onClick={() => props.onRepairStation(selectedStation.uid)} bg="bg-white" icon={<Wrench className="h-3.5 w-3.5" />} label={selectedStation.broken ? '$45' : 'Fix'} />
                  <CtxBtn
                    disabled={selectedStation.level >= 3 || snap.cleanCash < upCost}
                    onClick={() => props.onUpgradeStation(selectedStation.uid)}
                    bg="bg-[#1E8A82] text-[#FBF2E1]"
                    icon={<ArrowUpCircle className="h-3.5 w-3.5" />}
                    label={selectedStation.level >= 3 ? 'Max' : `$${upCost}`}
                  />
                  <CtxBtn onClick={() => props.onFlipStation(selectedStation.uid)} bg="bg-white" icon={<FlipHorizontal2 className="h-3.5 w-3.5" />} label="Flip" />
                  <CtxBtn onClick={() => props.onMoveStation(selectedStation.uid)} bg="bg-white" icon={<Move className="h-3.5 w-3.5" />} label="Move" />
                  <CtxBtn onClick={() => props.onSellStation(selectedStation.uid)} bg="bg-[#FEE2E2] text-[#991B1B]" icon={<Trash2 className="h-3.5 w-3.5" />} label={`+$${refund}`} />
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* === VISITING INSPECTOR CARD === */}
      {activeDrawer === 'none' && showInspectorCard && snap.inspector && (
        <div className="pointer-events-auto fixed inset-x-3 bottom-[130px] z-30 mx-auto max-w-md rounded-2xl border-[3px] border-[#991B1B] bg-[#FEF2F2] p-3.5 text-[#2B2118] shadow-[0_5px_0_#2B2118] animate-sheet-up sm:bottom-[128px]">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-[#DC2626]" />
              <div>
                <h3 className="font-display text-sm font-extrabold text-[#991B1B]">
                  {snap.inspector.name} · Suspicion {Math.round(snap.inspector.suspicion)}%
                </h3>
                <p className="text-[11px] font-semibold text-[#5A4939]">{snap.inspector.message}</p>
              </div>
            </div>
            <button type="button" onClick={props.onClearSelection} className="p-1" aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-1.5">
            <button type="button" onClick={() => props.onInspectorAction('tacos')} className="min-h-[44px] rounded-xl border-2 border-[#2B2118] bg-[#F5C451] px-2 text-[11px] font-extrabold">
              Free Food
            </button>
            <button type="button" onClick={() => props.onInspectorAction('stall')} className="min-h-[44px] rounded-xl border-2 border-[#2B2118] bg-white px-2 text-[11px] font-extrabold">
              Small Talk
            </button>
            <button type="button" onClick={() => props.onInspectorAction('bribe')} className="min-h-[44px] rounded-xl border-2 border-[#2B2118] bg-[#2B2118] px-2 text-[11px] font-extrabold text-[#FBF2E1]">
              Slip Cash
            </button>
          </div>
        </div>
      )}

      {/* === ROOM & WALL EDITOR FLOATING PAD === */}
      {activeDrawer === 'none' && !selectedStation && !showInspectorCard && selectedRoom && snap.tutorialStep < 0 && (
        <div className="pointer-events-auto fixed inset-x-3 bottom-[130px] z-30 mx-auto max-w-md rounded-2xl border-2 border-[#2B2118] bg-[#FBF2E1]/98 p-3 text-[#2B2118] shadow-[0_5px_0_rgba(43,33,24,0.88)] animate-sheet-up sm:bottom-[128px]">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <LayoutGrid className="h-4 w-4 shrink-0 text-[#1E8A82]" />
                <h3 className="truncate font-display text-sm font-extrabold">{selectedRoom.name} Walls</h3>
                <span className="rounded bg-[#EFE4CF] px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold text-[#5A4939]">
                  {selectedRoom.w}×{selectedRoom.h} @ ({selectedRoom.x},{selectedRoom.y})
                </span>
              </div>
              <p className="mt-0.5 text-[10px] font-semibold text-[#6E5B49]">
                Move, resize, or toggle doorway openings on each wall edge.
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={snap.activeRooms.length <= 1}
                onClick={() => props.onDeleteRoom(selectedRoom.id)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#991B1B]/30 bg-[#FEE2E2] text-[#991B1B] disabled:opacity-40"
                aria-label="Delete room"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => props.onSelectRoom(null)}
                className="flex h-8 items-center justify-center rounded-lg border border-[#2B2118] bg-[#1E8A82] px-2.5 text-[11px] font-extrabold text-[#FBF2E1]"
              >
                Done
              </button>
            </div>
          </div>

          {/* Move & Resize Grid */}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-[#2B2118]/15 bg-[#EFE4CF] p-1.5">
              <div className="mb-1 text-center text-[9px] font-extrabold uppercase tracking-wide text-[#5A4939]">Move Room</div>
              <div className="grid grid-cols-4 gap-1">
                <button
                  type="button"
                  onClick={() => props.onResizeRoom(selectedRoom.id, -1, 0, 0, 0)}
                  className="flex min-h-[36px] items-center justify-center rounded-lg border border-[#2B2118]/30 bg-white active:bg-[#E8DAC0]"
                  aria-label="Move left"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => props.onResizeRoom(selectedRoom.id, 0, -1, 0, 0)}
                  className="flex min-h-[36px] items-center justify-center rounded-lg border border-[#2B2118]/30 bg-white active:bg-[#E8DAC0]"
                  aria-label="Move up"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => props.onResizeRoom(selectedRoom.id, 0, 1, 0, 0)}
                  className="flex min-h-[36px] items-center justify-center rounded-lg border border-[#2B2118]/30 bg-white active:bg-[#E8DAC0]"
                  aria-label="Move down"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => props.onResizeRoom(selectedRoom.id, 1, 0, 0, 0)}
                  className="flex min-h-[36px] items-center justify-center rounded-lg border border-[#2B2118]/30 bg-white active:bg-[#E8DAC0]"
                  aria-label="Move right"
                >
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[#2B2118]/15 bg-[#EFE4CF] p-1.5">
              <div className="mb-1 text-center text-[9px] font-extrabold uppercase tracking-wide text-[#5A4939]">Resize Walls</div>
              <div className="grid grid-cols-4 gap-1">
                <button
                  type="button"
                  onClick={() => props.onResizeRoom(selectedRoom.id, 0, 0, -1, 0)}
                  className="flex min-h-[36px] items-center justify-center rounded-lg border border-[#2B2118]/30 bg-white text-[11px] font-extrabold active:bg-[#E8DAC0]"
                >
                  W-
                </button>
                <button
                  type="button"
                  onClick={() => props.onResizeRoom(selectedRoom.id, 0, 0, 1, 0)}
                  className="flex min-h-[36px] items-center justify-center rounded-lg border border-[#2B2118]/30 bg-white text-[11px] font-extrabold active:bg-[#E8DAC0]"
                >
                  W+
                </button>
                <button
                  type="button"
                  onClick={() => props.onResizeRoom(selectedRoom.id, 0, 0, 0, -1)}
                  className="flex min-h-[36px] items-center justify-center rounded-lg border border-[#2B2118]/30 bg-white text-[11px] font-extrabold active:bg-[#E8DAC0]"
                >
                  H-
                </button>
                <button
                  type="button"
                  onClick={() => props.onResizeRoom(selectedRoom.id, 0, 0, 0, 1)}
                  className="flex min-h-[36px] items-center justify-center rounded-lg border border-[#2B2118]/30 bg-white text-[11px] font-extrabold active:bg-[#E8DAC0]"
                >
                  H+
                </button>
              </div>
            </div>
          </div>

          {/* Doorway Wall Toggles */}
          <div className="mt-2 flex items-center gap-1.5">
            <span className="flex shrink-0 items-center gap-1 text-[10px] font-extrabold text-[#5A4939]">
              <DoorOpen className="h-3.5 w-3.5 text-[#1E8A82]" />
              Doors:
            </span>
            <div className="grid flex-1 grid-cols-4 gap-1">
              {(['top', 'bottom', 'left', 'right'] as const).map((side) => {
                const hasDoor = selectedRoom.doors.some((d) => d.side === side);
                return (
                  <button
                    key={side}
                    type="button"
                    onClick={() => props.onToggleRoomDoor(selectedRoom.id, side)}
                    className={`min-h-[34px] rounded-lg border text-[10px] font-extrabold capitalize transition-colors ${
                      hasDoor
                        ? 'border-[#2B2118] bg-[#1E8A82] text-[#FBF2E1]'
                        : 'border-[#2B2118]/20 bg-white text-[#5A4939]'
                    }`}
                  >
                    {side}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* === FULL BOTTOM DRAWERS === */}
      {activeDrawer !== 'none' && (
        <div className="pointer-events-auto fixed inset-x-0 bottom-0 z-40 flex max-h-[72dvh] flex-col rounded-t-3xl border-t-[3px] border-[#2B2118] bg-[#FBF2E1] text-[#2B2118] shadow-[0_-8px_24px_rgba(0,0,0,0.35)] animate-sheet-up pb-safe sm:inset-x-auto sm:left-1/2 sm:w-full sm:max-w-2xl sm:-translate-x-1/2 sm:rounded-t-2xl sm:border-x-[3px]">
          <div className="flex flex-col border-b border-[#2B2118]/15 px-4 pb-2.5 pt-2">
            <div className="mx-auto mb-1.5 h-1.5 w-10 rounded-full bg-[#2B2118]/20" />
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-extrabold leading-tight">
                  {activeDrawer === 'build' && 'Build & Expand'}
                  {activeDrawer === 'staff' && 'Crew & Pets'}
                  {activeDrawer === 'van' && 'Ops, Drops & Cash Wash'}
                  {activeDrawer === 'research' && 'Lab Care & R&D'}
                  {activeDrawer === 'empire' && 'Empire, Goals & Style'}
                </h2>
                <p className="text-[11px] font-semibold text-[#6E5B49] tabular-nums">
                  {activeDrawer === 'build' && `Clean Cash $${snap.cleanCash.toLocaleString()} · Shop Lv.${snap.level}`}
                  {activeDrawer === 'staff' && `Crew ${snap.staff.length}/${snap.maxStaff} · Pets ${snap.ownedPets.length}/5 · Clean $${snap.cleanCash.toLocaleString()}`}
                  {activeDrawer === 'van' && `Dirty $${snap.dirtyCash.toLocaleString()} · Purity +${snap.purityBonusPct}% · Active Vans ${snap.vanRuns.length}/2`}
                  {activeDrawer === 'research' && `${activeLab.name} · ${snap.unlockedResearch.length}/${RESEARCH_TREE.length} Unlocked · Dry Beds ${snap.alerts.dryPlants}`}
                  {activeDrawer === 'empire' && `Shops ${snap.unlockedBusinesses.length}/10 · Labs ${snap.ownedLabs.length}/6 · Fronts ${snap.ownedFronts.length}/3`}
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseDrawer}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#2B2118]/20 bg-[#EFE4CF]"
                aria-label="Close panel"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="sheet-scroll flex-1 overflow-y-auto p-3.5">
            {/* ============================================================== */}
            {/* === 1. BUILD DRAWER === */}
            {/* ============================================================== */}
            {activeDrawer === 'build' && (
              <div className="space-y-3">
                {/* Floor Toggle */}
                <div className="flex gap-1.5 rounded-xl bg-[#E8DAC0] p-1">
                  <button
                    type="button"
                    onClick={() => setBuildFilter('front')}
                    className={`min-h-[40px] flex-1 rounded-lg text-xs font-extrabold transition-colors ${
                      buildFilter === 'front' ? 'bg-[#D95334] text-[#FBF2E1]' : 'text-[#2B2118]'
                    }`}
                  >
                    Front Shop ({activeBiz.name})
                  </button>
                  <button
                    type="button"
                    onClick={() => setBuildFilter('lab')}
                    className={`min-h-[40px] flex-1 rounded-lg text-xs font-extrabold transition-colors ${
                      buildFilter === 'lab' ? 'bg-[#1E8A82] text-[#FBF2E1]' : 'text-[#2B2118]'
                    }`}
                  >
                    Secret Lab ({activeLab.name})
                  </button>
                </div>

                {/* Building Expansion Progress Card */}
                {(() => {
                  const expLv = buildFilter === 'front' ? snap.frontExpandLevel : snap.labExpandLevel;
                  const b = unlockedBounds(expLv);
                  const nextCost = expLv < 4 ? EXPAND_COSTS[expLv + 1] : 0;
                  const wingName = expLv < 4 ? EXPAND_NAMES[expLv + 1] : 'Max Grand Lot Unlocked';
                  return (
                    <div className="rounded-xl border-2 border-[#2B2118]/20 bg-[#EFE4CF] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1E8A82]/15 text-[#1E8A82]">
                            <Expand className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold">
                              Floor Footprint: {b.cols}×{b.rows} tiles
                            </div>
                            <div className="truncate text-[10px] font-semibold text-[#5A4939]">
                              {expLv >= 4 ? wingName : `Next: ${wingName}`}
                            </div>
                          </div>
                        </div>
                        {expLv < 4 ? (
                          <button
                            type="button"
                            disabled={snap.cleanCash < nextCost}
                            onClick={() => props.onExpandFloor(buildFilter)}
                            className="min-h-[38px] shrink-0 rounded-lg border-2 border-[#2B2118] bg-[#1E8A82] px-3 text-xs font-extrabold text-[#FBF2E1] tabular-nums disabled:opacity-45"
                          >
                            Expand ${nextCost}
                          </button>
                        ) : (
                          <span className="rounded-lg bg-[#D1FAE5] px-2.5 py-1 text-[11px] font-extrabold text-[#065F46]">
                            Max Size
                          </span>
                        )}
                      </div>
                      <div className="mt-2 grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((step) => (
                          <div
                            key={step}
                            className={`h-1.5 rounded-full ${expLv >= step ? 'bg-[#1E8A82]' : 'bg-[#2B2118]/15'}`}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Rooms & Partition Walls Editor */}
                <div className="rounded-xl border-2 border-[#2B2118]/20 bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#D95334]/15 text-[#D95334]">
                        <LayoutGrid className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold">Rooms & Partition Walls</div>
                        <div className="truncate text-[10px] font-semibold text-[#5A4939]">
                          Add, move, resize walls, or open up expanded floor space
                        </div>
                      </div>
                    </div>
                  </div>

                  {snap.viewMode === 'world' && snap.floor === buildFilter ? (
                    <div className="mt-2.5 space-y-2">
                      <div className="grid grid-cols-4 gap-1">
                        <button
                          type="button"
                          onClick={props.onAddCustomRoom}
                          className="flex min-h-[36px] items-center justify-center gap-1 rounded-lg border-2 border-[#2B2118] bg-[#F5C451] px-1.5 text-[10px] font-extrabold text-[#2B2118]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Room
                        </button>
                        <button
                          type="button"
                          onClick={props.onAutoFitRooms}
                          className="flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#2B2118]/30 bg-[#EFE4CF] px-1.5 text-[10px] font-extrabold text-[#2B2118]"
                        >
                          <Expand className="h-3 w-3" />
                          Auto-Fit
                        </button>
                        <button
                          type="button"
                          onClick={props.onToggleOpenConcept}
                          className={`flex min-h-[36px] items-center justify-center rounded-lg border px-1.5 text-[10px] font-extrabold ${
                            snap.openConcept
                              ? 'border-[#2B2118] bg-[#1E8A82] text-[#FBF2E1]'
                              : 'border-[#2B2118]/30 bg-[#EFE4CF] text-[#2B2118]'
                          }`}
                        >
                          {snap.openConcept ? 'Walls Off' : 'Open Plan'}
                        </button>
                        <button
                          type="button"
                          onClick={props.onResetRoomLayout}
                          className="flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#2B2118]/25 bg-white px-1.5 text-[10px] font-extrabold text-[#5A4939]"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Reset
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {snap.activeRooms.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                              props.onSelectRoom(r.id);
                              onCloseDrawer();
                            }}
                            className={`flex min-h-[34px] items-center gap-1.5 rounded-lg border-2 px-2.5 text-[11px] font-extrabold transition-colors ${
                              snap.selectedRoomId === r.id
                                ? 'border-[#2B2118] bg-[#2B2118] text-[#FBF2E1]'
                                : 'border-[#2B2118]/20 bg-[#FBF2E1] text-[#2B2118]'
                            }`}
                          >
                            <span>{r.name}</span>
                            <span className="font-mono-num text-[9px] opacity-75">{r.w}×{r.h}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => props.onSetFloor(buildFilter)}
                      className="mt-2.5 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border-2 border-[#2B2118] bg-[#EFE4CF] text-xs font-extrabold text-[#2B2118]"
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                      Switch View to {buildFilter === 'front' ? 'Front Shop' : 'Secret Lab'} to Edit Walls
                    </button>
                  )}
                </div>

                {/* Category Filter Tabs */}
                {buildFilter === 'front' ? (
                  <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#EFE4CF] p-1">
                    {([
                      { id: 'all', label: 'All' },
                      { id: 'diner', label: 'Kitchen' },
                      { id: 'utility', label: 'Ops & Cash' },
                      { id: 'decor', label: 'Seats & Art' },
                    ] as const).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFrontCat(tab.id)}
                        className={`min-h-[34px] rounded-lg px-1.5 text-[11px] font-extrabold transition-colors ${
                          frontCat === tab.id ? 'bg-[#2B2118] text-[#FBF2E1]' : 'text-[#5A4939]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#EFE4CF] p-1">
                    {([
                      { id: 'all', label: 'All' },
                      { id: 'chain', label: '1–4 Chain' },
                      { id: 'boost', label: 'Boosts' },
                      { id: 'safety', label: 'Safety & Crew' },
                    ] as const).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setLabCat(tab.id)}
                        className={`min-h-[34px] rounded-lg px-1.5 text-[11px] font-extrabold transition-colors ${
                          labCat === tab.id ? 'bg-[#2B2118] text-[#FBF2E1]' : 'text-[#5A4939]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Station Cards Grid */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {stationList.map((id) => {
                    const def = STATION_CATALOG[id];
                    let displayName = def.name;
                    if (id === 'taco_griddle') displayName = activeBiz.cookStationName;
                    else if (id === 'horchata_bar') displayName = activeBiz.drinkStationName;
                    else if (id.startsWith('planter_')) displayName = activeLab.machineLabels[0];
                    else if (id === 'fizz_extractor') displayName = activeLab.machineLabels[1];
                    else if (id === 'carbonator_vat') displayName = activeLab.machineLabels[2];
                    else if (id === 'packing_bench') displayName = activeLab.machineLabels[3];

                    const lockResearch = Boolean(def.unlockResearch && !snap.unlockedResearch.includes(def.unlockResearch));
                    const lockLevel = Boolean(def.unlockLevel && snap.level < def.unlockLevel);
                    const locked = lockResearch || lockLevel;
                    const canAfford = snap.cleanCash >= def.cost;

                    const statTag = def.flowStep
                      ? def.flowStep
                      : def.coverBonus > 0
                        ? `+${def.coverBonus} Cover`
                        : def.appealBonus > 0
                          ? `+${def.appealBonus} Appeal`
                          : def.heatPerSec < 0
                            ? `${def.heatPerSec.toFixed(2)} Heat/s`
                            : 'Utility';

                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={locked || !canAfford}
                        onClick={() => {
                          props.onStartPlace(id);
                          onCloseDrawer();
                        }}
                        className="flex min-h-[82px] flex-col justify-between gap-2 rounded-xl border-2 border-[#2B2118]/20 bg-white p-2.5 text-left transition-colors active:bg-[#EFE4CF] disabled:opacity-50"
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="h-3 w-3 shrink-0 rounded-sm border border-[#2B2118]" style={{ backgroundColor: def.accent }} />
                              <span className="truncate text-sm font-extrabold">{displayName}</span>
                              {locked && <Lock className="h-3.5 w-3.5 shrink-0 text-[#991B1B]" />}
                            </div>
                            <p className="mt-1 line-clamp-2 text-[11px] font-medium leading-snug text-[#5A4939]">
                              {locked
                                ? lockLevel
                                  ? `Unlocks at Shop Level ${def.unlockLevel}`
                                  : `Requires R&D upgrade first`
                                : def.desc}
                            </p>
                          </div>
                          <span className="font-mono-num shrink-0 rounded-lg bg-[#EFE4CF] px-2 py-1 text-xs font-extrabold">
                            ${def.cost}
                          </span>
                        </div>
                        <div className="flex items-center justify-between border-t border-[#2B2118]/10 pt-1 text-[10px] font-bold text-[#1E8A82]">
                          <span>{statTag}</span>
                          {def.upkeepPerDay > 0 && <span className="text-[#6E5B49]">${def.upkeepPerDay}/d upkeep</span>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* === 2. CREW & PETS DRAWER === */}
            {/* ============================================================== */}
            {activeDrawer === 'staff' && (
              <div className="space-y-3">
                {/* 3 Sub-Tabs: Roster | Hire | Pets */}
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#E8DAC0] p-1">
                  <button
                    type="button"
                    onClick={() => setCrewTab('roster')}
                    className={`min-h-[38px] rounded-lg text-xs font-extrabold transition-colors ${
                      crewTab === 'roster' ? 'bg-[#2B2118] text-[#FBF2E1]' : 'text-[#2B2118]'
                    }`}
                  >
                    Roster ({snap.staff.length}/{snap.maxStaff})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCrewTab('hire')}
                    className={`min-h-[38px] rounded-lg text-xs font-extrabold transition-colors ${
                      crewTab === 'hire' ? 'bg-[#D95334] text-[#FBF2E1]' : 'text-[#2B2118]'
                    }`}
                  >
                    Hire Staff
                  </button>
                  <button
                    type="button"
                    onClick={() => setCrewTab('pets')}
                    className={`min-h-[38px] rounded-lg text-xs font-extrabold transition-colors ${
                      crewTab === 'pets' ? 'bg-[#1E8A82] text-[#FBF2E1]' : 'text-[#2B2118]'
                    }`}
                  >
                    Pets ({snap.ownedPets.length}/5)
                  </button>
                </div>

                {/* ROSTER TAB */}
                {crewTab === 'roster' && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-[#2B2118]/15 bg-[#EFE4CF] p-3">
                      <div>
                        <div className="text-xs font-extrabold">Crew Needs & Morale</div>
                        <div className="text-[11px] font-semibold text-[#5A4939] tabular-nums">
                          {snap.alerts.hungryStaff === 0 && snap.alerts.tiredStaff === 0
                            ? 'All staff energized & fed!'
                            : `Hungry: ${snap.alerts.hungryStaff} · Tired: ${snap.alerts.tiredStaff}`}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={snap.cleanCash < Math.max(10, snap.staff.length * 8)}
                        onClick={props.onFeedAllStaff}
                        className="flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border-2 border-[#2B2118] bg-[#F5C451] px-3 text-xs font-extrabold shadow-[0_2px_0_#2B2118] active:translate-y-0.5 disabled:opacity-45"
                      >
                        <Utensils className="h-3.5 w-3.5" />
                        Feed All ${Math.max(10, snap.staff.length * 8)}
                      </button>
                    </div>

                    {snap.staff.length === 0 ? (
                      <div className="rounded-xl border border-[#2B2118]/15 bg-white p-4 text-center text-xs font-semibold text-[#5A4939]">
                        No employees hired yet. Switch to Hire Staff to build your team.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {snap.staff.map((m) => {
                          const roleDef = STAFF_CATALOG[m.role];
                          return (
                            <div key={m.id} className="rounded-xl border-2 border-[#2B2118]/15 bg-white p-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="h-4 w-4 shrink-0 rounded-full border-2 border-[#2B2118]"
                                    style={{ backgroundColor: roleDef.color }}
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 text-sm font-extrabold">
                                      <span className="truncate">{m.name}</span>
                                      <span className="rounded bg-[#EFE4CF] px-1.5 py-0.5 text-[10px] font-extrabold text-[#2B2118]">
                                        {roleDef.name} Lv.{m.level}
                                      </span>
                                      <span className="text-[10px] font-bold text-[#6E5B49]">
                                        {roleDef.floor === 'front' ? 'Front' : 'Lab'}
                                      </span>
                                    </div>
                                    <div className="truncate text-[11px] font-semibold text-[#5A4939]">{m.taskLabel}</div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => props.onRestStaff(m.id)}
                                    className="min-h-[36px] rounded-lg border border-[#2B2118]/30 bg-[#EFE4CF] px-2.5 text-[11px] font-extrabold"
                                  >
                                    Break
                                  </button>
                                  <button
                                    type="button"
                                    disabled={m.level >= 3}
                                    onClick={() => props.onTrainStaff(m.id)}
                                    className="min-h-[36px] rounded-lg border border-[#2B2118] bg-[#1E8A82] px-2.5 text-[11px] font-extrabold text-[#FBF2E1] disabled:opacity-40"
                                  >
                                    {m.level >= 3 ? 'Max' : `Train $${m.level === 1 ? 150 : 280}`}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => props.onFireStaff(m.id)}
                                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#FEE2E2] text-[#991B1B]"
                                    aria-label={`Dismiss ${m.name}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                              <div className="mt-2.5 grid grid-cols-3 gap-2 text-[10px] font-bold text-[#5A4939] tabular-nums">
                                <NeedBar label="Energy" val={m.energy} color="#1E8A82" />
                                <NeedBar label="Hunger" val={m.hunger} color="#D97706" />
                                <NeedBar label="Mood" val={m.mood} color="#7C3AED" />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* HIRE TAB */}
                {crewTab === 'hire' && (
                  <div className="space-y-4">
                    {snap.staff.length >= snap.maxStaff && (
                      <div className="rounded-xl border border-[#D95334]/40 bg-[#FEF3C7] px-3 py-2 text-xs font-bold text-[#9A3412]">
                        Roster full ({snap.staff.length}/{snap.maxStaff}). Buy more businesses or level up to raise cap!
                      </div>
                    )}
                    {(['front', 'lab'] as const).map((floorGroup) => {
                      const roles = (Object.keys(STAFF_CATALOG) as StaffRole[]).filter(
                        (r) => STAFF_CATALOG[r].floor === floorGroup,
                      );
                      return (
                        <div key={floorGroup}>
                          <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[#6E5B49]">
                            {floorGroup === 'front' ? 'Front Shop Specialists' : 'Secret Lab Specialists'}
                          </h3>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {roles.map((role) => {
                              const def = STAFF_CATALOG[role];
                              const count = snap.staff.filter((s) => s.role === role).length;
                              const canAfford = snap.cleanCash >= def.hireCost && snap.staff.length < snap.maxStaff;
                              return (
                                <button
                                  key={role}
                                  type="button"
                                  disabled={!canAfford}
                                  onClick={() => props.onHireStaff(role)}
                                  className="flex min-h-[78px] items-center justify-between gap-2 rounded-xl border-2 border-[#2B2118]/20 bg-white p-3 text-left disabled:opacity-50"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="h-3 w-3 rounded-full border border-[#2B2118]" style={{ backgroundColor: def.color }} />
                                      <span className="text-sm font-extrabold">{def.name}</span>
                                      {count > 0 && (
                                        <span className="rounded bg-[#EFE4CF] px-1.5 py-0.5 text-[10px] font-bold text-[#5A4939]">
                                          ×{count}
                                        </span>
                                      )}
                                    </div>
                                    <p className="mt-0.5 text-[11px] font-medium leading-snug text-[#5A4939]">{def.desc}</p>
                                    <p className="mt-0.5 text-[10px] font-bold text-[#6E5B49]">Wage ${def.wagePerDay}/day</p>
                                  </div>
                                  <span className="font-mono-num shrink-0 rounded-lg bg-[#D95334] px-2.5 py-1.5 text-xs font-extrabold text-[#FBF2E1]">
                                    ${def.hireCost}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* PETS TAB */}
                {crewTab === 'pets' && (
                  <div className="space-y-2.5">
                    <p className="rounded-xl border border-[#2B2118]/15 bg-[#EFE4CF] px-3 py-2 text-[11px] font-semibold text-[#4E3E30]">
                      Adopted pets wander freely across your Shops or Labs, grant passive perks, and can be tapped anytime for instant hearts & bonus vibes.
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {(Object.keys(PET_CATALOG) as PetId[]).map((id) => {
                        const pet = PET_CATALOG[id];
                        const owned = snap.ownedPets.includes(id);
                        const canAfford = snap.cleanCash >= pet.cost;
                        return (
                          <div
                            key={id}
                            className={`animate-pop-in flex flex-col justify-between rounded-xl border-2 p-3 ${
                              owned ? 'border-[#1E8A82] bg-[#E6F6F4]' : 'border-[#2B2118]/20 bg-white'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="h-3.5 w-3.5 rounded-full border border-[#2B2118]"
                                    style={{ backgroundColor: pet.primaryColor }}
                                  />
                                  <span className="text-sm font-extrabold">{pet.name}</span>
                                  <span className="text-[10px] font-bold text-[#6E5B49]">· {pet.species}</span>
                                </div>
                                <span className="rounded-md bg-[#EFE4CF] px-1.5 py-0.5 text-[10px] font-extrabold text-[#2B2118]">
                                  {pet.floor === 'both' ? 'Shop & Lab' : pet.floor === 'front' ? 'Front' : 'Lab'}
                                </span>
                              </div>
                              <p className="mt-1 text-[11px] font-medium text-[#5A4939]">{pet.desc}</p>
                              <p className="mt-1 text-[11px] font-extrabold text-[#1E8A82]">{pet.bonusShort}</p>
                            </div>
                            <div className="mt-2.5">
                              {owned ? (
                                <div className="flex min-h-[38px] items-center justify-center gap-1 rounded-lg bg-[#D1FAE5] text-xs font-extrabold text-[#065F46]">
                                  <CheckCircle2 className="h-4 w-4" />
                                  Roaming Your Lot!
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canAfford}
                                  onClick={() => props.onBuyPet(id)}
                                  className="min-h-[40px] w-full rounded-lg border-2 border-[#2B2118] bg-[#D95334] text-xs font-extrabold text-[#FBF2E1] shadow-[0_2px_0_#2B2118] active:translate-y-0.5 disabled:opacity-45"
                                >
                                  Adopt · ${pet.cost}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ============================================================== */}
            {/* === 3. OPS DRAWER (DROPS & WASH/CASINO) === */}
            {/* ============================================================== */}
            {activeDrawer === 'van' && (
              <div className="space-y-3">
                {/* Live Vault Stash Strip */}
                <div className="grid grid-cols-4 gap-1.5 rounded-xl border-2 border-[#2B2118]/15 bg-[#EFE4CF] p-2">
                  {ALL_TIERS.map((tier) => {
                    const rec = RECIPES[tier];
                    return (
                      <div key={tier} className="rounded-lg bg-white/85 px-2 py-1.5 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <span className="h-2 w-2 rounded-full border border-[#2B2118]" style={{ backgroundColor: rec.color }} />
                          <span className="text-[10px] font-extrabold text-[#5A4939]">{rec.shortName}</span>
                        </div>
                        <div className="font-mono-num text-sm font-extrabold text-[#2B2118]">
                          {snap.inventory.stash[tier]}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Sub-tabs: Drops & Tiers | Wash & Casino */}
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#E8DAC0] p-1">
                  <button
                    type="button"
                    onClick={() => setOpsTab('drops')}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-extrabold transition-colors ${
                      opsTab === 'drops' ? 'bg-[#D95334] text-[#FBF2E1]' : 'text-[#2B2118]'
                    }`}
                  >
                    <Truck className="h-3.5 w-3.5" />
                    Drops & Product Tiers
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpsTab('wash')}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-extrabold transition-colors ${
                      opsTab === 'wash' ? 'bg-[#2B2118] text-[#FBF2E1]' : 'text-[#2B2118]'
                    }`}
                  >
                    <Coins className="h-3.5 w-3.5" />
                    Wash Cash & Casino
                  </button>
                </div>

                {opsTab === 'drops' ? (
                  <div className="space-y-3">
                    {snap.activeContract && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#D95334] bg-[#FEF3C7] p-3">
                        <div>
                          <h4 className="text-xs font-extrabold text-[#9A3412]">
                            VIP Special Order · {snap.activeContract.client} ({Math.ceil(snap.activeContract.remaining)}s left)
                          </h4>
                          <p className="text-[11px] font-semibold text-[#5A4939] tabular-nums">
                            Needs {snap.activeContract.requiredBoxes} {RECIPES[snap.activeContract.tier].shortName} boxes · +${snap.activeContract.bonusClean} clean & +${snap.activeContract.bonusDirty} dirty
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={snap.inventory.stash[snap.activeContract.tier] < snap.activeContract.requiredBoxes}
                          onClick={props.onFulfillContract}
                          className="min-h-[40px] rounded-xl border-2 border-[#2B2118] bg-[#D95334] px-3 text-xs font-extrabold text-[#FBF2E1] disabled:opacity-40"
                        >
                          Deliver Order
                        </button>
                      </div>
                    )}

                    {/* Product Tiers Selector */}
                    <div>
                      <h3 className="mb-1.5 text-xs font-extrabold text-[#6E5B49]">
                        Active Product Tier (Purity +{snap.purityBonusPct}%)
                      </h3>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {ALL_TIERS.map((tier) => {
                          const rec = RECIPES[tier];
                          const locked = Boolean((rec.unlockResearch && !snap.unlockedResearch.includes(rec.unlockResearch)) || (rec.unlockLevel && snap.level < rec.unlockLevel));
                          const active = snap.preferredRecipe === tier;
                          return (
                            <button
                              key={tier}
                              type="button"
                              disabled={locked}
                              onClick={() => {
                                props.onSetRecipe(tier);
                                setVanTier(tier);
                              }}
                              className={`rounded-xl border-2 p-2.5 text-left disabled:opacity-45 ${
                                active ? 'border-[#2B2118] bg-[#EFE4CF]' : 'border-[#2B2118]/15 bg-white'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="h-2.5 w-2.5 rounded-full border border-[#2B2118]" style={{ backgroundColor: rec.color }} />
                                  <span className="text-xs font-extrabold">{rec.shortName}</span>
                                </div>
                                {active && <span className="text-[9px] font-extrabold text-[#1E8A82]">ACTIVE</span>}
                              </div>
                              <div className="mt-1 font-mono-num text-xs font-bold">
                                ${Math.round(rec.retailPrice * (1 + snap.purityBonusPct / 100))} retail
                              </div>
                              <div className="text-[10px] font-semibold text-[#6E5B49] tabular-nums">
                                {locked ? (rec.unlockLevel ? `Lv.${rec.unlockLevel} + R&D` : 'Locked R&D') : `${snap.inventory.stash[tier]} ready`}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Active Van Runs */}
                    {snap.vanRuns.length > 0 && (
                      <div className="space-y-1.5">
                        <h3 className="text-xs font-extrabold text-[#6E5B49]">Vans On The Road</h3>
                        {snap.vanRuns.map((run) => {
                          const route = VAN_ROUTES.find((r) => r.id === run.routeId);
                          const pct = Math.min(100, Math.round((run.elapsed / run.duration) * 100));
                          return (
                            <div key={run.id} className="rounded-xl border border-[#2B2118]/20 bg-white p-2.5 text-xs">
                              <div className="flex justify-between font-bold tabular-nums">
                                <span>
                                  {route?.name} ({run.boxes} {RECIPES[run.tier].shortName})
                                  {run.autoByDriver ? ' · Driver' : ''}
                                </span>
                                <span className="text-[#0F766E]">+${run.payout} · {Math.ceil(run.duration - run.elapsed)}s</span>
                              </div>
                              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#E5D8C1]">
                                <div className="h-full bg-[#1E8A82]" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Wholesale Routes */}
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <h3 className="text-xs font-extrabold text-[#6E5B49]">
                          Dispatch Wholesale ({RECIPES[vanTier].shortName})
                        </h3>
                        <span className="text-[11px] font-bold text-[#1E8A82] tabular-nums">
                          Auto-Drivers: {snap.staff.filter((s) => s.role === 'driver').length}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {VAN_ROUTES.map((route) => {
                          const locked = Boolean(route.unlockResearch && !snap.unlockedResearch.includes(route.unlockResearch));
                          const mult = RECIPES[vanTier].wholesalePrice / RECIPES.mint.wholesalePrice;
                          const payout = Math.round(route.minBoxes * route.payoutPerBox * mult * (1 + snap.purityBonusPct / 100));
                          const canSend = !locked && snap.inventory.stash[vanTier] >= route.minBoxes && snap.vanRuns.length < 2;
                          return (
                            <div key={route.id} className="flex items-center justify-between gap-2 rounded-xl border-2 border-[#2B2118]/15 bg-white p-3">
                              <div>
                                <div className="text-sm font-extrabold">{route.name}</div>
                                <div className="text-[11px] font-semibold text-[#5A4939] tabular-nums">
                                  {route.minBoxes} boxes · {route.durationSec}s · +{route.heatGain} Heat
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={!canSend}
                                onClick={() => props.onDispatchVan(route.id, vanTier)}
                                className="min-h-[42px] shrink-0 rounded-xl border-2 border-[#2B2118] bg-[#D95334] px-3 text-xs font-extrabold text-[#FBF2E1] disabled:opacity-40"
                              >
                                {locked ? 'Locked R&D' : `+$${payout}`}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Backroom Ledger Wash */}
                    <div className="rounded-xl border-2 border-[#2B2118]/20 bg-[#EFE4CF] p-3.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-extrabold">Backroom Ledger Wash</h4>
                          <p className="mt-0.5 text-xs font-semibold text-[#4E3E30] tabular-nums">
                            Dirty Cash: <span className="font-extrabold text-[#2B2118]">${snap.dirtyCash.toLocaleString()}</span> · Auto Wash: ${snap.launderRatePerMin}/min
                          </p>
                        </div>
                        <span className="rounded-lg bg-white px-2 py-1 text-[10px] font-extrabold text-[#1E8A82]">
                          {snap.ownedFronts.length}/3 Wash Fronts
                        </span>
                      </div>
                      <p className="mt-2 rounded-lg bg-[#FEF3C7] px-2.5 py-1.5 text-[11px] font-bold text-[#9A3412] tabular-nums">
                        Wash All penalty: -{snap.washAllFeePct}% rush skim · Heat spike · IRS audit chance
                        {snap.washAllHeatSavePct > 0 ? ` (Fronts cut -${snap.washAllHeatSavePct}% Heat)` : ''}
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={snap.dirtyCash < 100}
                          onClick={() => props.onLaunder(100)}
                          className="min-h-[44px] rounded-xl border-2 border-[#2B2118] bg-white px-3 text-xs font-extrabold disabled:opacity-40"
                        >
                          Safe Wash $100
                        </button>
                        <button
                          type="button"
                          disabled={snap.dirtyCash < 200 || snap.launderCooldown > 0}
                          onClick={() => props.onLaunder(snap.dirtyCash)}
                          className="min-h-[44px] rounded-xl border-2 border-[#2B2118] bg-[#2B2118] px-3 text-xs font-extrabold text-[#FBF2E1] disabled:opacity-40"
                        >
                          {snap.launderCooldown > 0 ? `Wait ${snap.launderCooldown}s` : `Wash All (-${snap.washAllFeePct}%)`}
                        </button>
                      </div>
                    </div>

                    {/* El Dorado Casino Quick Jump */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[#2B2118] bg-[#2B0E1A] p-3.5 text-[#FBF2E1]">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-sm font-extrabold text-[#FDE047]">
                          <Sparkles className="h-4 w-4 shrink-0" />
                          El Dorado Casino & Cage
                        </div>
                        <p className="mt-1 text-[11px] font-semibold text-[#F5E7D3]">
                          Play Slots, Blackjack, Video Poker, Roulette, 2d6 Craps, Mystery Vault Packs, or swap Dirty Cash at the Casino Cage.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onCloseDrawer();
                          props.onOpenCasino();
                        }}
                        className="min-h-[44px] shrink-0 rounded-xl border-2 border-[#F5C451] bg-[#F5C451] px-4 text-xs font-extrabold text-[#2B2118]"
                      >
                        Enter Casino
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ============================================================== */}
            {/* === 4. LAB CARE & R&D DRAWER === */}
            {/* ============================================================== */}
            {activeDrawer === 'research' && (
              <div className="space-y-3">
                {/* Active Lab Botanical Care Hero Card */}
                <div className="rounded-xl border-2 border-[#2B2118]/20 bg-[#E0F2FE] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0369A1]">
                        <FlaskConical className="h-4 w-4 shrink-0" />
                        {activeLab.name} · {activeLab.productChain.join(' → ')}
                      </div>
                      <p className="mt-0.5 text-[11px] font-semibold text-[#0C4A6E] tabular-nums">
                        Dry Herb beds: {snap.alerts.dryPlants} · Synergy: {activeLab.weatherBonusLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={props.onWaterAllPlants}
                      className="flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border-2 border-[#2B2118] bg-[#0284C7] px-3 text-xs font-extrabold text-white shadow-[0_2px_0_#2B2118] active:translate-y-0.5"
                    >
                      <Droplets className="h-3.5 w-3.5" />
                      Water All Beds
                    </button>
                  </div>
                </div>

                {/* Research Filter Tabs */}
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#E8DAC0] p-1">
                  {([
                    { id: 'available', label: 'Next Up' },
                    { id: 'all', label: `All (${RESEARCH_TREE.length})` },
                    { id: 'done', label: `Done (${snap.unlockedResearch.length})` },
                  ] as const).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setResearchFilter(tab.id)}
                      className={`min-h-[36px] rounded-lg text-xs font-extrabold transition-colors ${
                        researchFilter === tab.id ? 'bg-[#2B2118] text-[#FBF2E1]' : 'text-[#2B2118]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {RESEARCH_TREE.filter((node) => {
                    const owned = snap.unlockedResearch.includes(node.id);
                    if (researchFilter === 'done') return owned;
                    if (researchFilter === 'available') return !owned;
                    return true;
                  }).map((node) => {
                    const owned = snap.unlockedResearch.includes(node.id);
                    const prereqMet = !node.requires || snap.unlockedResearch.includes(node.requires);
                    const prereqName = node.requires
                      ? RESEARCH_TREE.find((r) => r.id === node.requires)?.name || node.requires
                      : '';
                    const levelMet = node.id !== 'spice_formula' || snap.level >= 4;
                    const canBuy = !owned && prereqMet && levelMet && snap.cleanCash >= node.cost;
                    const cat = RESEARCH_CAT_STYLE[node.category] || RESEARCH_CAT_STYLE.production;
                    return (
                      <div
                        key={node.id}
                        className={`flex flex-col justify-between rounded-xl border-2 p-3 ${
                          owned ? 'border-[#1E8A82] bg-[#E6F6F4]' : 'border-[#2B2118]/20 bg-white'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-extrabold"
                              style={{ backgroundColor: cat.bg, color: cat.color }}
                            >
                              {cat.label}
                            </span>
                            {owned && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F766E]" />}
                          </div>
                          <div className="mt-1.5 text-sm font-extrabold">{node.name}</div>
                          <p className="mt-0.5 text-[11px] font-medium text-[#5A4939]">{node.summary}</p>
                          <p className="mt-1 text-[11px] font-extrabold text-[#1E8A82]">{node.effect}</p>
                        </div>
                        {!owned && (
                          <button
                            type="button"
                            disabled={!canBuy}
                            onClick={() => props.onBuyResearch(node.id)}
                            className="mt-2.5 min-h-[40px] w-full rounded-lg border-2 border-[#2B2118] bg-[#2B2118] text-xs font-extrabold text-[#FBF2E1] disabled:opacity-40"
                          >
                            {!levelMet
                              ? 'Requires Shop Level 4'
                              : prereqMet
                                ? `Unlock · $${node.cost}`
                                : `Needs: ${prereqName}`}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* === 5. EMPIRE DRAWER (GOALS | PROPERTIES & CASINO | STYLE) === */}
            {/* ============================================================== */}
            {activeDrawer === 'empire' && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#E8DAC0] p-1">
                  <button
                    type="button"
                    onClick={() => setEmpireTab('goals')}
                    className={`flex min-h-[38px] items-center justify-center gap-1 rounded-lg text-xs font-extrabold transition-colors ${
                      empireTab === 'goals' ? 'bg-[#2B2118] text-[#FBF2E1]' : 'text-[#2B2118]'
                    }`}
                  >
                    <Trophy className="h-3.5 w-3.5" />
                    Goals ({snap.claimedMilestones.length}/{MILESTONES.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmpireTab('shops')}
                    className={`flex min-h-[38px] items-center justify-center gap-1 rounded-lg text-xs font-extrabold transition-colors ${
                      empireTab === 'shops' ? 'bg-[#D95334] text-[#FBF2E1]' : 'text-[#2B2118]'
                    }`}
                  >
                    <Store className="h-3.5 w-3.5" />
                    Properties
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmpireTab('style')}
                    className={`flex min-h-[38px] items-center justify-center gap-1 rounded-lg text-xs font-extrabold transition-colors ${
                      empireTab === 'style' ? 'bg-[#1E8A82] text-[#FBF2E1]' : 'text-[#2B2118]'
                    }`}
                  >
                    <Paintbrush className="h-3.5 w-3.5" />
                    Style & Audio
                  </button>
                </div>

                {/* GOALS TAB */}
                {empireTab === 'goals' && (
                  <div className="space-y-2">
                    {[...MILESTONES]
                      .sort((a, b) => {
                        const aClaimed = snap.claimedMilestones.includes(a.id);
                        const bClaimed = snap.claimedMilestones.includes(b.id);
                        const aReady = !aClaimed && props.getMilestoneProgress(a.metric) >= a.target;
                        const bReady = !bClaimed && props.getMilestoneProgress(b.metric) >= b.target;
                        if (aReady !== bReady) return aReady ? -1 : 1;
                        if (aClaimed !== bClaimed) return aClaimed ? 1 : -1;
                        return 0;
                      })
                      .map((goal) => {
                        const claimed = snap.claimedMilestones.includes(goal.id);
                        const progress = props.getMilestoneProgress(goal.metric);
                        const pct = Math.min(100, Math.round((progress / goal.target) * 100));
                        const ready = !claimed && progress >= goal.target;
                        return (
                          <div
                            key={goal.id}
                            className={`flex items-center justify-between gap-3 rounded-xl border-2 p-3 ${
                              ready
                                ? 'border-[#D95334] bg-[#FEF3C7]'
                                : claimed
                                  ? 'border-[#1E8A82]/30 bg-[#E6F6F4]/60'
                                  : 'border-[#2B2118]/15 bg-white'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-extrabold">{goal.title}</span>
                                {claimed && <CheckCircle2 className="h-4 w-4 text-[#0F766E]" />}
                              </div>
                              <div className="mt-1 text-[11px] font-semibold text-[#5A4939] tabular-nums">
                                {Math.min(progress, goal.target).toLocaleString()} / {goal.target.toLocaleString()} · +${goal.rewardClean} · +{goal.xpReward} XP · -{goal.rewardHeatDrop} Heat
                              </div>
                              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#E5D8C1]">
                                <div className="h-full bg-[#D95334]" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!ready}
                              onClick={() => props.onClaimMilestone(goal.id)}
                              className={`min-h-[42px] shrink-0 rounded-xl border-2 px-3 text-xs font-extrabold ${
                                claimed
                                  ? 'border-[#1E8A82]/30 bg-[#E6F6F4] text-[#0F766E]'
                                  : ready
                                    ? 'border-[#2B2118] bg-[#F5C451] shadow-[0_2px_0_#2B2118]'
                                    : 'border-[#2B2118]/15 bg-[#EFE4CF] text-[#6E5B49]'
                              }`}
                            >
                              {claimed ? 'Done' : ready ? 'Claim!' : `${pct}%`}
                            </button>
                          </div>
                        );
                      })}
                  </div>
                )}

                {/* PROPERTIES & CASINO TAB */}
                {empireTab === 'shops' && (
                  <div className="space-y-4">
                    {/* El Dorado Casino Card */}
                    <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-[#2B2118] bg-[#2B0E1A] p-3 text-[#FBF2E1]">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FDE047]">
                          <Sparkles className="h-3.5 w-3.5" />
                          El Dorado Casino · East Neon Strip
                        </div>
                        <p className="mt-0.5 text-[10px] font-semibold text-[#F5E7D3]">
                          Slots, Blackjack, Poker, Roulette, 2d6 Craps & Mystery Vault Packs
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onCloseDrawer();
                          props.onOpenCasino();
                        }}
                        className="min-h-[40px] shrink-0 rounded-lg border-2 border-[#F5C451] bg-[#F5C451] px-3 text-xs font-extrabold text-[#2B2118]"
                      >
                        Enter Casino
                      </button>
                    </div>

                    {/* Front Businesses */}
                    <div>
                      <h3 className="mb-2 text-xs font-extrabold text-[#6E5B49]">
                        Front Restaurants ({snap.unlockedBusinesses.length}/10 Owned · Tap to Switch or Buy)
                      </h3>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {(Object.keys(BUSINESS_CATALOG) as BusinessId[]).map((id) => {
                          const b = BUSINESS_CATALOG[id];
                          const owned = snap.unlockedBusinesses.includes(id);
                          const active = snap.customization.businessId === id;
                          const canBuy = !owned && snap.level >= b.unlockLevel && snap.cleanCash >= b.purchaseCost;
                          return (
                            <button
                              key={id}
                              type="button"
                              disabled={!owned && !canBuy}
                              onClick={() => (owned ? props.onSwitchBusiness(id) : props.onBuyBusiness(id))}
                              className={`rounded-xl border-2 p-2.5 text-left disabled:opacity-50 ${
                                active ? 'border-[#2B2118] bg-[#EFE4CF]' : 'border-[#2B2118]/15 bg-white'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-sm font-extrabold">{b.name}</span>
                                <span className={`shrink-0 text-[10px] font-extrabold tabular-nums ${owned ? 'text-[#1E8A82]' : 'text-[#D95334]'}`}>
                                  {active ? 'Active' : owned ? 'Switch' : snap.level < b.unlockLevel ? `Lv.${b.unlockLevel}` : `Buy $${b.purchaseCost}`}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[11px] font-medium text-[#5A4939]">
                                +${b.passiveIncomePerMin}/m · {b.perkShort}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Secret Labs & Wash Fronts Summary */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-[#2B2118]/15 bg-[#EFE4CF]/70 p-2.5">
                        <h4 className="mb-1.5 text-xs font-extrabold text-[#1E8A82]">
                          Secret Labs ({snap.ownedLabs.length}/6 · Buy on City Map)
                        </h4>
                        <div className="space-y-1">
                          {(Object.keys(LAB_PROPERTY_CATALOG) as LabPropertyId[]).map((id) => {
                            const lab = LAB_PROPERTY_CATALOG[id];
                            const owned = snap.ownedLabs.includes(id);
                            return (
                              <div key={id} className="flex items-center justify-between rounded-lg bg-white/80 px-2 py-1 text-[11px]">
                                <span className="truncate font-bold">{lab.name}</span>
                                <span className={`font-extrabold tabular-nums ${owned ? 'text-[#0F766E]' : 'text-[#6E5B49]'}`}>
                                  {owned ? `+${lab.passiveBoxesPerMin}/m` : `Lv.${lab.unlockLevel} · $${lab.purchaseCost}`}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#2B2118]/15 bg-[#EFE4CF]/70 p-2.5">
                        <h4 className="mb-1.5 text-xs font-extrabold text-[#0369A1]">
                          Cash-Wash Fronts ({snap.ownedFronts.length}/3 · Buy on City Map)
                        </h4>
                        <div className="space-y-1">
                          {(Object.keys(CITY_FRONTS_CATALOG) as CityFrontId[]).map((id) => {
                            const f = CITY_FRONTS_CATALOG[id];
                            const owned = snap.ownedFronts.includes(id);
                            return (
                              <div key={id} className="flex items-center justify-between rounded-lg bg-white/80 px-2 py-1 text-[11px]">
                                <span className="truncate font-bold">{f.name}</span>
                                <span className={`font-extrabold tabular-nums ${owned ? 'text-[#0369A1]' : 'text-[#6E5B49]'}`}>
                                  {owned ? `+$${f.washBonusPerMin}/m wash` : `Lv.${f.unlockLevel} · $${f.purchaseCost}`}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* STYLE & AUDIO TAB */}
                {empireTab === 'style' && (
                  <div className="space-y-3">
                    {/* Heat Difficulty & Payout Multiplier */}
                    <div className="rounded-xl border border-[#2B2118]/15 bg-white p-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#6E5B49]">
                          <Flame className="h-3.5 w-3.5 text-[#D95334]" />
                          Heat Difficulty & Payout Bonus
                        </div>
                        <span className="rounded bg-[#FEF3C7] px-2 py-0.5 font-mono-num text-[11px] font-extrabold text-[#B45309]">
                          ×{snap.heatRewardMult.toFixed(2)} Active Pay
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {([
                          { id: 'easy', label: 'Easy', sub: '0.75× Heat' },
                          { id: 'normal', label: 'Normal', sub: '1.0× Heat' },
                          { id: 'hard', label: 'Hard', sub: '1.45× Heat' },
                          { id: 'extreme', label: 'Extreme', sub: '2.0× Heat' },
                        ] as const).map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => props.onSetDifficulty(d.id)}
                            className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl border-2 px-1 text-center ${
                              snap.difficulty === d.id
                                ? 'border-[#2B2118] bg-[#F5C451] text-[#2B2118] shadow-[0_2px_0_#2B2118]'
                                : 'border-[#2B2118]/15 bg-[#FBF2E1]/60 text-[#5A4939]'
                            }`}
                          >
                            <span className="text-[11px] font-extrabold leading-tight">{d.label}</span>
                            <span className="text-[9px] font-bold opacity-80">{d.sub}</span>
                          </button>
                        ))}
                      </div>
                      <p className="mt-1.5 text-[10px] font-semibold text-[#5A4939]">
                        Higher difficulty spawns more Heat, while carrying higher Heat boosts all cash payouts.
                      </p>
                    </div>

                    {/* Audio & Smart Reminders */}
                    <div className="rounded-xl border border-[#2B2118]/15 bg-white p-3">
                      <h3 className="mb-2 text-xs font-extrabold text-[#6E5B49]">Audio & Push Reminders</h3>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={props.onToggleMusic}
                          className={`min-h-[42px] rounded-xl border-2 px-3 text-xs font-extrabold ${
                            snap.musicEnabled ? 'border-[#2B2118] bg-[#F5C451] text-[#2B2118]' : 'border-[#2B2118]/20 bg-[#EFE4CF]/50 text-[#6E5B49]'
                          }`}
                        >
                          Cozy Music: {snap.musicEnabled ? 'On' : 'Off'}
                        </button>
                        <button
                          type="button"
                          onClick={props.onToggleReminders}
                          className={`min-h-[42px] rounded-xl border-2 px-3 text-xs font-extrabold ${
                            snap.customization.showReminders ? 'border-[#2B2118] bg-[#1E8A82] text-[#FBF2E1]' : 'border-[#2B2118]/20 bg-[#EFE4CF]/50 text-[#6E5B49]'
                          }`}
                        >
                          Tips & Nudges: {snap.customization.showReminders ? 'On' : 'Off'}
                        </button>
                      </div>
                    </div>

                    {/* Storefront Sign & Canvas Labels */}
                    <div className="rounded-xl border border-[#2B2118]/15 bg-white p-3 space-y-2.5">
                      <div>
                        <label className="mb-1 block text-xs font-extrabold text-[#6E5B49]">Exterior Sign Name</label>
                        <input
                          type="text"
                          maxLength={18}
                          value={snap.customization.customName}
                          onChange={(e) => props.onUpdateCustomization({ customName: e.target.value })}
                          className="min-h-[42px] w-full rounded-xl border-2 border-[#2B2118]/25 bg-[#FBF2E1]/50 px-3 text-sm font-bold text-[#2B2118] focus:border-[#1E8A82] focus:outline-none"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => props.onUpdateCustomization({ showLabels: !snap.customization.showLabels })}
                          className={`min-h-[40px] rounded-xl border-2 px-3 text-xs font-extrabold ${
                            snap.customization.showLabels ? 'border-[#2B2118] bg-[#1E8A82] text-[#FBF2E1]' : 'border-[#2B2118]/20 bg-[#EFE4CF]/50 text-[#2B2118]'
                          }`}
                        >
                          Gear Labels: {snap.customization.showLabels ? 'On' : 'Off'}
                        </button>
                        <button
                          type="button"
                          onClick={() => props.onUpdateCustomization({ showRoomNames: !snap.customization.showRoomNames })}
                          className={`min-h-[40px] rounded-xl border-2 px-3 text-xs font-extrabold ${
                            snap.customization.showRoomNames ? 'border-[#2B2118] bg-[#1E8A82] text-[#FBF2E1]' : 'border-[#2B2118]/20 bg-[#EFE4CF]/50 text-[#2B2118]'
                          }`}
                        >
                          Room Names: {snap.customization.showRoomNames ? 'On' : 'Off'}
                        </button>
                      </div>
                    </div>

                    {/* Floor Themes */}
                    <div className="rounded-xl border border-[#2B2118]/15 bg-white p-3 space-y-3">
                      <div>
                        <h3 className="mb-1.5 text-xs font-extrabold text-[#6E5B49]">Front Floor Tile</h3>
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                          {(Object.keys(FRONT_FLOOR_THEMES) as FrontFloorTheme[]).map((k) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => props.onUpdateCustomization({ frontFloorTheme: k })}
                              className={`min-h-[38px] rounded-lg border-2 px-2 text-xs font-extrabold ${
                                snap.customization.frontFloorTheme === k ? 'border-[#2B2118] bg-[#EFE4CF]' : 'border-[#2B2118]/15 bg-white'
                              }`}
                            >
                              {FRONT_FLOOR_THEMES[k].label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <h3 className="mb-1.5 text-xs font-extrabold text-[#6E5B49]">Secret Lab Floor</h3>
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                          {(Object.keys(LAB_FLOOR_THEMES) as LabFloorTheme[]).map((k) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => props.onUpdateCustomization({ labFloorTheme: k })}
                              className={`min-h-[38px] rounded-lg border-2 px-2 text-xs font-extrabold ${
                                snap.customization.labFloorTheme === k ? 'border-[#2B2118] bg-[#EFE4CF]' : 'border-[#2B2118]/15 bg-white'
                              }`}
                            >
                              {LAB_FLOOR_THEMES[k].label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Paint Swatches */}
                    <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-[#2B2118]/15 bg-white p-3 sm:grid-cols-3">
                      <div>
                        <h3 className="mb-1.5 text-xs font-extrabold text-[#6E5B49]">Exterior Paint</h3>
                        <div className="flex flex-wrap gap-2">
                          {WALL_SWATCHES.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => props.onUpdateCustomization({ wallColor: c })}
                              style={{ backgroundColor: c }}
                              aria-label={`Wall ${c}`}
                              className={`h-8 w-8 rounded-lg border-2 ${snap.customization.wallColor === c ? 'border-[#2B2118] scale-110' : 'border-[#2B2118]/30'}`}
                            />
                          ))}
                        </div>
                      </div>
                      <div>
                        <h3 className="mb-1.5 text-xs font-extrabold text-[#6E5B49]">Awning Color</h3>
                        <div className="flex flex-wrap gap-2">
                          {AWNING_SWATCHES.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => props.onUpdateCustomization({ awningColor: c })}
                              style={{ backgroundColor: c }}
                              aria-label={`Awning ${c}`}
                              className={`h-8 w-8 rounded-lg border-2 ${snap.customization.awningColor === c ? 'border-[#2B2118] scale-110' : 'border-[#2B2118]/30'}`}
                            />
                          ))}
                        </div>
                      </div>
                      <div>
                        <h3 className="mb-1.5 text-xs font-extrabold text-[#6E5B49]">Sign & Uniform</h3>
                        <div className="flex flex-wrap gap-2">
                          {UNIFORM_SWATCHES.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => props.onUpdateCustomization({ uniformColor: c })}
                              style={{ backgroundColor: c }}
                              aria-label={`Uniform ${c}`}
                              className={`h-8 w-8 rounded-lg border-2 ${snap.customization.uniformColor === c ? 'border-[#2B2118] scale-110' : 'border-[#2B2118]/30'}`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};

interface CtxBtnProps {
  onClick: () => void;
  bg: string;
  icon: React.ReactNode;
  label: string;
  disabled?: boolean;
}

const NeedBar: React.FC<{ label: string; val: number; color: string }> = ({ label, val, color }) => (
  <div>
    <div className="flex justify-between">
      <span>{label}</span>
      <span>{Math.round(val)}%</span>
    </div>
    <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-[#E5D8C1]">
      <div className="h-full" style={{ width: `${Math.max(0, Math.min(100, val))}%`, backgroundColor: val < 25 ? '#DC2626' : color }} />
    </div>
  </div>
);

const CtxBtn: React.FC<CtxBtnProps> = ({ onClick, bg, icon, label, disabled }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl border-2 border-[#2B2118] text-[9px] font-extrabold active:scale-95 disabled:opacity-40 ${bg}`}
  >
    {icon}
    <span>{label}</span>
  </button>
);
