import {
  BUSINESS_CATALOG,
  CITY_FRONTS_CATALOG,
  DAILY_REWARD_STORAGE_KEY,
  DAY_DURATION_SEC,
  EXPAND_COSTS,
  EXPAND_NAMES,
  FIRST_NAMES,
  GAME_TIPS,
  LAB_PROPERTY_CATALOG,
  MAX_GRID_COLS,
  MAX_GRID_ROWS,
  MILESTONES,
  PET_CATALOG,
  RECIPES,
  RESEARCH_TREE,
  SAVE_STORAGE_KEY,
  STAFF_CATALOG,
  STATION_CATALOG,
  VAN_ROUTES,
  adaptRoomsToDimensions,
  createOpenConceptRooms,
  getFrontRoomsFor,
  getLabRoomsFor,
  unlockedBounds,
} from './catalog';
import { soundEngine } from './audio';
import {
  ActiveVanRun,
  AmbientCar,
  BusinessId,
  CityFrontId,
  CityPlotId,
  Customer,
  CustomizationSettings,
  DailyRewardOffer,
  FizzInventory,
  FizzTier,
  FloatingText,
  FloorId,
  GamePhase,
  GameStateSnapshot,
  HeatDifficulty,
  Inspector,
  ItemKind,
  LabPropertyId,
  Particle,
  PetEntity,
  PetId,
  PlacedStation,
  PlacementDraft,
  PropertyId,
  RoomDef,
  SpecialContract,
  SpeedSetting,
  StaffMember,
  StaffRole,
  StationTypeId,
  StatsSummary,
  ToastNotice,
  ViewMode,
  WeatherType,
} from './types';

let uidCounter = 1;
function makeId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter}_${Math.floor(Math.random() * 999)}`;
}

const CUSTOMER_NAMES = [
  'Sam', 'Jo', 'Eli', 'Carmen', 'Greg', 'Nora', 'Toby', 'Vera',
  'Carlos', 'Patti', 'Ray', 'Mina', 'Dan', 'Suki', 'Lou', 'Tess',
];
const CONTRACT_CLIENTS = ['Big Lou', 'Velvet Tony', 'Neon Maya', 'Capt. Briggs', 'DJ Kiko', 'Rico Vance'];
const COAT_COLORS = ['#3B6EA5', '#C05640', '#4F8A6C', '#9C6B98', '#D99B38', '#52606D', '#B85D6F'];
const HAIR_COLORS = ['#2B2118', '#5B3A29', '#A87139', '#1F2937', '#7F3C2E', '#9CA3AF'];
const SKIN_COLORS = ['#F2C9A5', '#E0A97E', '#C6865B', '#9D623D', '#FAD8BE'];
const CAR_COLORS = ['#E8C24E', '#4F8BB8', '#C94B40', '#5EA38C', '#DFDDD3', '#D97B48'];
const ALL_TIERS: FizzTier[] = ['mint', 'citrus', 'grape', 'spice'];

function tierFromItem(kind: ItemKind | null): FizzTier | null {
  if (!kind) return null;
  if (kind.endsWith('_mint')) return 'mint';
  if (kind.endsWith('_citrus')) return 'citrus';
  if (kind.endsWith('_grape')) return 'grape';
  if (kind.endsWith('_spice')) return 'spice';
  return null;
}

function itemFor(stage: 'herb' | 'syrup' | 'keg' | 'stash', tier: FizzTier): ItemKind {
  return `${stage}_${tier}` as ItemKind;
}

function isPlanter(type: StationTypeId): boolean {
  return (
    type === 'planter_mint' ||
    type === 'planter_citrus' ||
    type === 'planter_grape' ||
    type === 'planter_spice'
  );
}

function planterTier(type: StationTypeId): FizzTier {
  if (type === 'planter_citrus') return 'citrus';
  if (type === 'planter_grape') return 'grape';
  if (type === 'planter_spice') return 'spice';
  return 'mint';
}

function emptyStash(): FizzInventory {
  return { mint: 0, citrus: 0, grape: 0, spice: 0 };
}

function totalStashOf(inv: FizzInventory): number {
  return inv.mint + inv.citrus + inv.grape + inv.spice;
}

interface SaveData {
  version: number;
  savedAt: number;
  day: number;
  dayTime: number;
  level: number;
  xp: number;
  cleanCash: number;
  dirtyCash: number;
  heat: number;
  cover: number;
  reputation: number;
  frontExpandLevel?: number;
  labExpandLevel?: number;
  lockdown: boolean;
  preferredRecipe: FizzTier;
  unlockedResearch: string[];
  claimedMilestones: string[];
  unlockedBusinesses: BusinessId[];
  ownedLabs?: LabPropertyId[];
  ownedFronts?: CityFrontId[];
  ownedPets?: PetId[];
  activeLabId?: LabPropertyId;
  weather?: WeatherType;
  propertyStocks?: Partial<Record<BusinessId, { food: number; drink: number }>>;
  customization: CustomizationSettings;
  stations: PlacedStation[];
  staff: StaffMember[];
  vanRuns: ActiveVanRun[];
  inventory: {
    tacos: number;
    horchata: number;
    vaultStash: FizzInventory;
    frontStash: FizzInventory;
  };
  stats: StatsSummary;
  tutorialDone: boolean;
  difficulty?: HeatDifficulty;
  customRooms?: Record<string, RoomDef[]>;
  openConcept?: Record<string, boolean>;
}

function getLocalDateKey(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86400000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

interface StoredDailyData {
  lastClaimDate: string | null;
  streak: number;
  lastClaimedOffer?: DailyRewardOffer | null;
}

export class GameEngine {
  public phase: GamePhase = 'TITLE';
  public viewMode: ViewMode = 'world';
  public floor: FloorId = 'front';
  public activeLabId: LabPropertyId = 'herb_bunker';
  public selectedCityPlot: CityPlotId | null = null;
  public weather: WeatherType = 'sunny';
  public weatherTimer = 55;
  public propertyStocks: Record<BusinessId, { food: number; drink: number }> = {
    taco: { food: 8, drink: 3 },
    icecream: { food: 6, drink: 3 },
    waffle: { food: 6, drink: 3 },
    coffee: { food: 6, drink: 4 },
    bakery: { food: 6, drink: 3 },
    noodle: { food: 8, drink: 3 },
    pizza: { food: 8, drink: 3 },
    burger: { food: 8, drink: 3 },
    sushi: { food: 6, drink: 4 },
    steakhouse: { food: 6, drink: 4 },
  };
  public speed: SpeedSetting = 1;
  public day = 1;
  public dayTime = 0.08;
  public level = 1;
  public xp = 0;
  public levelUpBanner: { level: number; unlockedText: string; timer: number } | null = null;
  public tutorialStep = -1;
  public cleanCash = 320;
  public dirtyCash = 60;
  public heat = 9;
  public cover = 78;
  public appeal = 34;
  public purityBonusPct = 0;
  public reputation = 2.7;
  public frontExpandLevel = 0;
  public labExpandLevel = 0;
  public launderCooldown = 0;
  public lockdown = false;
  public preferredRecipe: FizzTier = 'mint';
  public unlockedResearch: string[] = [];
  public claimedMilestones: string[] = [];
  public unlockedBusinesses: BusinessId[] = ['taco'];
  public ownedLabs: LabPropertyId[] = ['herb_bunker'];
  public ownedFronts: CityFrontId[] = [];
  public ownedPets: PetId[] = [];
  public pets: PetEntity[] = [];
  public dailyClaimable = false;
  public dailyStreak = 0;
  public dailyLastClaimDate: string | null = null;
  public pendingDailyOffer: DailyRewardOffer | null = null;
  public lastClaimedDailyOffer: DailyRewardOffer | null = null;
  public customization: CustomizationSettings = {
    businessId: 'taco',
    customName: 'Taco Town',
    frontFloorTheme: 'check_cream',
    labFloorTheme: 'concrete',
    wallColor: '#D97B59',
    awningColor: '#C94430',
    uniformColor: '#1E8A82',
    showLabels: true,
    showRoomNames: true,
    showReminders: true,
  };
  public stations: PlacedStation[] = [];
  public staff: StaffMember[] = [];
  public customers: Customer[] = [];
  public inspector: Inspector | null = null;
  public vanRuns: ActiveVanRun[] = [];
  public cars: AmbientCar[] = [];
  public floatingTexts: FloatingText[] = [];
  public particles: Particle[] = [];
  public toasts: ToastNotice[] = [];
  public activeEvent: { name: string; detail: string; timer: number; id: string } | null = null;
  public activeContract: SpecialContract | null = null;
  public daySummary: GameStateSnapshot['daySummary'] = null;
  public prepMode = false;
  public difficulty: HeatDifficulty = 'easy';
  public customRooms: Record<string, RoomDef[]> = {};
  public openConcept: Record<string, boolean> = {};
  public selectedRoomId: string | null = null;
  public gameOverReason: string | null = null;
  public selectedStationId: string | null = null;
  public placementDraft: PlacementDraft | null = null;
  public shakeTime = 0;
  public shakePower = 0;
  public clockSec = 0;
  public lastSavedAt: number | null = null;
  public hasSave = false;

  public inventory = {
    tacos: 8,
    horchata: 3,
    vaultStash: { mint: 2, citrus: 0, grape: 0, spice: 0 } as FizzInventory,
    frontStash: { mint: 2, citrus: 0, grape: 0, spice: 0 } as FizzInventory,
  };

  public stats: StatsSummary = this.emptyStats();
  private dayLedger = { cleanEarned: 0, dirtyEarned: 0, laundered: 0 };

  private spawnCustomerTimer = 1.4;
  private spawnCarTimer = 0.4;
  private inspectionCooldown = 92;
  private eventCooldown = 50;
  private contractCooldown = 30;
  private arcadeCoinTimer = 8;
  private pugTipTimer = 15;
  private passiveBizTimer = 10;
  private passiveLabTimer = 20;
  private burgerTipTimer = 14;
  private reminderTimer = 18;
  private tipIndex = 0;
  private ambientTimer = 0;
  private autosaveTimer = 10;
  private snapshotTimer = 0;
  private onSnapshot: ((snap: GameStateSnapshot) => void) | null = null;

  constructor() {
    this.hasSave = this.checkSaveExists();
    this.setupInitialWorld();
    this.refreshDailyRewardStatus();
    this.seedAmbientCars();
  }

  private emptyStats(): StatsSummary {
    return {
      tacosSold: 0,
      horchataSold: 0,
      vipSales: 0,
      vanRunsCompleted: 0,
      contractsCompleted: 0,
      inspectionsPassed: 0,
      finesPaid: 0,
      totalCleanEarned: 0,
      totalDirtyEarned: 0,
      peakNetWorth: 500,
      customersLost: 0,
    };
  }

  public getXpNext(lvl = this.level): number {
    return Math.round(680 + (lvl - 1) * 760);
  }

  public getMaxStaff(): number {
    return 10 + this.level * 2;
  }

  public addXp(amount: number) {
    this.xp += amount;
    while (this.xp >= this.getXpNext()) {
      this.xp -= this.getXpNext();
      this.level += 1;
      const unlocked: string[] = [];
      for (const b of Object.values(BUSINESS_CATALOG)) {
        if (b.unlockLevel === this.level && !this.unlockedBusinesses.includes(b.id)) {
          unlocked.push(`Map Shop: ${b.name}`);
        }
      }
      for (const lab of Object.values(LAB_PROPERTY_CATALOG)) {
        if (lab.unlockLevel === this.level && !this.ownedLabs.includes(lab.id)) {
          unlocked.push(`Map Lab: ${lab.name}`);
        }
      }
      for (const fr of Object.values(CITY_FRONTS_CATALOG)) {
        if (fr.unlockLevel === this.level && !this.ownedFronts.includes(fr.id)) {
          unlocked.push(`Wash Front: ${fr.name}`);
        }
      }
      if (this.level === 5) unlocked.push('Blaze Tier R&D');
      const bonusCash = 140 + this.level * 80;
      this.cleanCash += bonusCash;
      unlocked.push(`+$${bonusCash} bonus`, `+2 crew slots`);
      this.levelUpBanner = {
        level: this.level,
        unlockedText: unlocked.join(' · '),
        timer: 5.5,
      };
      soundEngine.playResearch();
      this.pushToast(`Shop Level ${this.level}!`, unlocked.join(' · '), 'good');
    }
  }

  public dismissLevelBanner() {
    this.levelUpBanner = null;
    this.emitSnapshot();
  }

  public setSnapshotListener(fn: (snap: GameStateSnapshot) => void) {
    this.onSnapshot = fn;
    this.emitSnapshot();
  }

  private checkSaveExists(): boolean {
    try {
      return Boolean(localStorage.getItem(SAVE_STORAGE_KEY));
    } catch {
      return false;
    }
  }

  public startNewGame() {
    soundEngine.unlock();
    soundEngine.startCozyMusic();
    soundEngine.playTap();
    this.setupInitialWorld();
    this.refreshDailyRewardStatus();
    this.phase = 'PLAYING';
    this.viewMode = 'world';
    this.speed = 1;
    this.floor = 'front';
    this.tutorialStep = 0; // Start crisp interactive touch walkthrough!
    this.selectedStationId = null;
    this.placementDraft = null;
    this.gameOverReason = null;
    this.daySummary = null;
    this.saveGame();
    this.emitSnapshot();
  }

  public continueSavedGame() {
    soundEngine.unlock();
    soundEngine.startCozyMusic();
    soundEngine.playTap();
    if (this.loadGame()) {
      this.refreshDailyRewardStatus();
      this.phase = 'PLAYING';
      this.viewMode = 'world';
      this.speed = 1;
      this.pushToast('Shift Resumed', `Welcome back to ${this.customization.customName} · Day ${this.day}.`, 'info');
      this.emitSnapshot();
    } else {
      this.startNewGame();
    }
  }

  public nextTutorialStep() {
    soundEngine.playTap();
    if (this.tutorialStep < 0) return;
    if (this.tutorialStep === 1) {
      this.setViewMode('city');
    } else if (this.tutorialStep === 2) {
      this.setFloor('lab');
    } else if (this.tutorialStep === 4) {
      this.setFloor('front');
    }
    this.tutorialStep += 1;
    if (this.tutorialStep >= 6) {
      this.tutorialStep = -1;
      this.saveGame();
    }
    this.emitSnapshot();
  }

  public skipTutorial() {
    soundEngine.playTap();
    this.tutorialStep = -1;
    this.viewMode = 'world';
    this.saveGame();
    this.emitSnapshot();
  }

  public restartTutorial() {
    soundEngine.playTap();
    this.phase = 'PLAYING';
    this.viewMode = 'world';
    this.floor = 'front';
    this.tutorialStep = 0;
    this.emitSnapshot();
  }

  public togglePause() {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      soundEngine.playTap();
      this.emitSnapshot();
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      soundEngine.playTap();
      this.emitSnapshot();
    }
  }

  public returnToTitle() {
    this.saveGame();
    this.phase = 'TITLE';
    this.placementDraft = null;
    this.selectedStationId = null;
    this.emitSnapshot();
  }

  public resetSaveAndRestart() {
    try {
      localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // ignore
    }
    this.hasSave = false;
    this.startNewGame();
  }

  public setSpeed(s: SpeedSetting) {
    soundEngine.unlock();
    soundEngine.playTap();
    this.speed = s;
    this.emitSnapshot();
  }

  public setFloor(f: FloorId) {
    soundEngine.unlock();
    const changed = this.floor !== f || this.viewMode !== 'world';
    this.floor = f;
    this.viewMode = 'world';
    if (changed) {
      soundEngine.playFloorSwitch(f === 'lab');
      this.selectedStationId = null;
      this.selectedRoomId = null;
      this.placementDraft = null;
    }
    if (f === 'lab' && this.tutorialStep === 3) {
      this.tutorialStep = 4;
      soundEngine.playClaim();
    }
    this.syncPetEntities();
    this.emitSnapshot();
  }

  public setViewMode(mode: ViewMode) {
    if (this.viewMode === mode) return;
    soundEngine.unlock();
    soundEngine.playTap();
    this.viewMode = mode;
    this.selectedStationId = null;
    this.selectedRoomId = null;
    this.placementDraft = null;
    if (mode === 'city' && this.tutorialStep === 2) {
      this.tutorialStep = 3;
      soundEngine.playClaim();
    }
    this.emitSnapshot();
  }

  public getActivePropertyId(floor: FloorId = this.floor): PropertyId {
    return floor === 'front' ? this.customization.businessId : this.activeLabId;
  }

  public isPropertyOwned(id: PropertyId): boolean {
    if (id in BUSINESS_CATALOG) return this.unlockedBusinesses.includes(id as BusinessId);
    if (id in LAB_PROPERTY_CATALOG) return this.ownedLabs.includes(id as LabPropertyId);
    return this.ownedFronts.includes(id as CityFrontId);
  }

  public selectCityPlot(id: CityPlotId | null) {
    soundEngine.playTap();
    this.selectedCityPlot = id;
    this.emitSnapshot();
  }

  public enterProperty(id: PropertyId) {
    if (id in BUSINESS_CATALOG) {
      this.enterBusiness(id as BusinessId);
    } else if (id in LAB_PROPERTY_CATALOG) {
      this.enterLab(id as LabPropertyId);
    } else if (id in CITY_FRONTS_CATALOG) {
      const f = CITY_FRONTS_CATALOG[id as CityFrontId];
      soundEngine.playTap();
      this.pushToast(`${f.name} Running`, `Washing +$${f.washBonusPerMin}/m & cutting Wash All Heat -${f.washAllHeatSavePct}%!`, 'good');
      this.emitSnapshot();
    }
  }

  public buyCityPlot(id: PropertyId): boolean {
    if (id in BUSINESS_CATALOG) {
      return this.buyBusiness(id as BusinessId);
    }
    if (id in LAB_PROPERTY_CATALOG) {
      return this.buyLabProperty(id as LabPropertyId);
    }
    return this.buyCityFront(id as CityFrontId);
  }

  public swapDirtyAtCasino(dirtyAmount: number): { cleanChips: number; fee: number; heatAdded: number } | null {
    const amount = Math.floor(dirtyAmount);
    if (amount < 50 || this.dirtyCash < amount) {
      soundEngine.playError();
      return null;
    }
    const fee = Math.round(amount * 0.14);
    const cleanChips = amount - fee;
    const heatAdded = Math.min(18, Math.max(2, Math.round((amount / 1000) * 4.5)));
    this.dirtyCash -= amount;
    this.cleanCash += cleanChips;
    this.heat = Math.min(100, this.heat + heatAdded);
    this.dayLedger.laundered += cleanChips;
    soundEngine.playSell();
    this.pushToast('Casino Cage Swap', `Converted $${amount} dirty → $${cleanChips} clean chips (+${heatAdded}% Heat).`, 'good');
    this.saveGame();
    this.emitSnapshot();
    return { cleanChips, fee, heatAdded };
  }

  public applyCasinoResult(
    wagerClean: number,
    payoutClean: number,
    gameName: string,
    extra?: { boxes?: number; boxTier?: FizzTier; heatDrop?: number; xpBonus?: number }
  ): boolean {
    const wager = Math.max(0, Math.floor(wagerClean));
    const payout = Math.max(0, Math.floor(payoutClean));
    if (this.cleanCash < wager) {
      soundEngine.playError();
      return false;
    }
    this.cleanCash -= wager;
    this.cleanCash += payout;
    const net = payout - wager;
    if (net > 0) {
      this.dayLedger.cleanEarned += net;
      this.stats.totalCleanEarned += net;
    }
    if (extra?.boxes && extra.boxes > 0) {
      const tier = extra.boxTier || this.preferredRecipe;
      this.inventory.vaultStash[tier] += extra.boxes;
    }
    if (extra?.heatDrop && extra.heatDrop > 0) {
      this.heat = Math.max(0, this.heat - extra.heatDrop);
    }
    if (extra?.xpBonus && extra.xpBonus > 0) {
      this.addXp(extra.xpBonus);
    }
    if (payout > wager || (extra && (extra.boxes || extra.heatDrop || extra.xpBonus))) {
      soundEngine.playClaim();
    } else if (payout > 0) {
      soundEngine.playTap();
    } else {
      soundEngine.playTap();
    }
    if (net >= 400) {
      this.pushToast(`${gameName} Big Win!`, `Cashed out +$${payout.toLocaleString()} clean!`, 'good');
    }
    this.saveGame();
    this.emitSnapshot();
    return true;
  }

  public buyCityFront(id: CityFrontId): boolean {
    if (this.ownedFronts.includes(id)) {
      this.enterProperty(id);
      return true;
    }
    const def = CITY_FRONTS_CATALOG[id];
    if (this.level < def.unlockLevel) {
      soundEngine.playError();
      this.pushToast('Locked Front', `Reach Shop Level ${def.unlockLevel} to unlock ${def.name}.`, 'warn');
      return false;
    }
    if (this.cleanCash < def.purchaseCost) {
      soundEngine.playError();
      this.pushToast('Need Clean Cash', `${def.name} costs $${def.purchaseCost}.`, 'warn');
      return false;
    }
    this.cleanCash -= def.purchaseCost;
    this.ownedFronts.push(id);
    this.addXp(95);
    soundEngine.playResearch();
    this.recomputeEnvironmentStats();
    this.selectedCityPlot = id;
    this.pushToast(`Acquired ${def.name}!`, `+$${def.washBonusPerMin}/m safe cash wash & -${def.washAllHeatSavePct}% Wash All Heat!`, 'good');
    this.saveGame();
    this.emitSnapshot();
    return true;
  }

  public toggleMap() {
    this.setViewMode(this.viewMode === 'city' ? 'world' : 'city');
  }

  public toggleLockdown() {
    soundEngine.unlock();
    this.lockdown = !this.lockdown;
    soundEngine.playFloorSwitch(this.lockdown);
    if (this.lockdown) {
      this.pushToast('Code Taco Active', 'Lab paused to silence noise and hide fumes.', 'warn');
    } else {
      this.pushToast('Lab Resumed', 'Machines humming back online.', 'info');
    }
    this.emitSnapshot();
  }

  public setPreferredRecipe(tier: FizzTier) {
    const rec = RECIPES[tier];
    if (rec.unlockResearch && !this.hasResearch(rec.unlockResearch)) return;
    if (rec.unlockLevel && this.level < rec.unlockLevel) return;
    soundEngine.playTap();
    this.preferredRecipe = tier;
    this.emitSnapshot();
  }

  public getPassiveIncomePerMin(): number {
    const bizIncome = this.unlockedBusinesses.reduce((sum, id) => {
      return sum + (BUSINESS_CATALOG[id]?.passiveIncomePerMin || 0);
    }, 0);
    const frontIncome = this.ownedFronts.reduce((sum, id) => {
      return sum + (CITY_FRONTS_CATALOG[id]?.passiveCleanPerMin || 0);
    }, 0);
    return bizIncome + frontIncome;
  }

  public enterBusiness(id: BusinessId) {
    if (!this.unlockedBusinesses.includes(id)) return;
    this.syncActiveStockOut();
    this.switchBusiness(id);
    this.floor = 'front';
    this.viewMode = 'world';
    this.selectedCityPlot = null;
    this.emitSnapshot();
  }

  public buyBusiness(id: BusinessId): boolean {
    if (this.unlockedBusinesses.includes(id)) {
      this.enterBusiness(id);
      return true;
    }
    const def = BUSINESS_CATALOG[id];
    if (this.level < def.unlockLevel) {
      soundEngine.playError();
      this.pushToast('Locked Business', `Reach Shop Level ${def.unlockLevel} to unlock ${def.name}.`, 'warn');
      return false;
    }
    if (this.cleanCash < def.purchaseCost) {
      soundEngine.playError();
      this.pushToast('Need Clean Cash', `${def.name} costs $${def.purchaseCost}.`, 'warn');
      return false;
    }
    this.cleanCash -= def.purchaseCost;
    this.unlockedBusinesses.push(id);
    this.seedBusinessInterior(id);
    this.addXp(95);
    soundEngine.playResearch();
    this.switchBusiness(id);
    this.floor = 'front';
    this.viewMode = 'world';
    this.selectedCityPlot = null;
    this.pushToast(`Unlocked ${def.name}!`, `${def.cookStationName} & ${def.perkShort} ready!`, 'good');
    this.saveGame();
    this.emitSnapshot();
    return true;
  }

  public enterLab(id: LabPropertyId) {
    if (!this.ownedLabs.includes(id)) return;
    const def = LAB_PROPERTY_CATALOG[id];
    this.activeLabId = id;
    this.floor = 'lab';
    this.viewMode = 'world';
    this.selectedCityPlot = null;
    this.syncPetEntities();
    this.recomputeEnvironmentStats();
    soundEngine.playFloorSwitch(true);
    this.pushToast(`Entered ${def.name}`, `${def.productChain[2]} lab`, 'info');
    this.emitSnapshot();
  }

  public buyLabProperty(id: LabPropertyId): boolean {
    if (this.ownedLabs.includes(id)) {
      this.enterLab(id);
      return true;
    }
    const def = LAB_PROPERTY_CATALOG[id];
    if (this.level < def.unlockLevel) {
      soundEngine.playError();
      this.pushToast('Locked Lab', `Reach Shop Level ${def.unlockLevel} to unlock ${def.name}.`, 'warn');
      return false;
    }
    if (this.cleanCash < def.purchaseCost) {
      soundEngine.playError();
      this.pushToast('Need Clean Cash', `${def.name} costs $${def.purchaseCost}.`, 'warn');
      return false;
    }
    this.cleanCash -= def.purchaseCost;
    this.ownedLabs.push(id);
    this.seedLabInterior(id);
    this.activeLabId = id;
    this.heat = Math.max(0, this.heat - def.heatReduction);
    this.addXp(110);
    soundEngine.playResearch();
    this.floor = 'lab';
    this.viewMode = 'world';
    this.selectedCityPlot = null;
    this.syncPetEntities();
    this.recomputeEnvironmentStats();
    this.pushToast(`Unlocked ${def.name}!`, `Makes ${def.productChain[2]} · -${def.heatReduction} Heat!`, 'good');
    this.saveGame();
    this.emitSnapshot();
    return true;
  }

  private syncActiveStockOut() {
    const curBiz = this.customization.businessId;
    this.propertyStocks[curBiz] = {
      food: this.inventory.tacos,
      drink: this.inventory.horchata,
    };
  }

  public switchBusiness(id: BusinessId) {
    if (!this.unlockedBusinesses.includes(id)) return;
    this.syncActiveStockOut();
    const def = BUSINESS_CATALOG[id];
    soundEngine.playResearch();
    this.customization = {
      ...this.customization,
      businessId: id,
      customName: def.name,
      wallColor: def.primaryColor,
      awningColor: def.awningA,
      uniformColor: def.secondaryColor,
      frontFloorTheme: def.floorHint,
    };
    const nextStock = this.propertyStocks[id] || { food: 6, drink: 3 };
    this.inventory.tacos = nextStock.food;
    this.inventory.horchata = nextStock.drink;
    this.selectedStationId = null;
    this.placementDraft = null;
    this.syncPetEntities();
    this.recomputeEnvironmentStats();
    this.pushToast(`Entered ${def.name}`, `${def.foodPlural} & ${def.drinkLabel} · ${def.perkShort}`, 'good');
    this.saveGame();
    this.emitSnapshot();
  }

  public updateCustomization(partial: Partial<CustomizationSettings>) {
    soundEngine.playTap();
    this.customization = { ...this.customization, ...partial };
    this.saveGame();
    this.emitSnapshot();
  }

  public toggleReminders(): boolean {
    soundEngine.playTap();
    this.customization = { ...this.customization, showReminders: !this.customization.showReminders };
    this.saveGame();
    this.emitSnapshot();
    return this.customization.showReminders;
  }

  public toggleMute(): boolean {
    const muted = soundEngine.toggleMute();
    this.emitSnapshot();
    return muted;
  }

  public toggleMusic(): boolean {
    soundEngine.unlock();
    const enabled = soundEngine.toggleMusic();
    this.emitSnapshot();
    return enabled;
  }

  public hasResearch(id: string): boolean {
    return this.unlockedResearch.includes(id);
  }

  private setupInitialWorld() {
    this.day = 1;
    this.dayTime = 0.08;
    this.level = 1;
    this.xp = 0;
    this.levelUpBanner = null;
    this.cleanCash = 520;
    this.dirtyCash = 60;
    this.heat = 9;
    this.cover = 78;
    this.appeal = 34;
    this.purityBonusPct = 0;
    this.reputation = 2.7;
    this.frontExpandLevel = 0;
    this.labExpandLevel = 0;
    this.launderCooldown = 0;
    this.lockdown = false;
    this.prepMode = false;
    this.difficulty = 'easy';
    this.customRooms = {};
    this.openConcept = {};
    this.selectedRoomId = null;
    this.preferredRecipe = 'mint';
    this.unlockedResearch = [];
    this.claimedMilestones = [];
    this.viewMode = 'world';
    this.activeLabId = 'herb_bunker';
    this.weather = 'sunny';
    this.weatherTimer = 55;
    this.unlockedBusinesses = ['taco'];
    this.ownedLabs = ['herb_bunker'];
    this.ownedFronts = [];
    this.ownedPets = [];
    this.pets = [];
    this.propertyStocks = {
      taco: { food: 8, drink: 3 },
      icecream: { food: 6, drink: 3 },
      waffle: { food: 6, drink: 3 },
      coffee: { food: 6, drink: 4 },
      bakery: { food: 6, drink: 3 },
      noodle: { food: 8, drink: 3 },
      pizza: { food: 8, drink: 3 },
      burger: { food: 8, drink: 3 },
      sushi: { food: 6, drink: 4 },
      steakhouse: { food: 6, drink: 4 },
    };
    this.customization = {
      businessId: 'taco',
      customName: 'Taco Town',
      frontFloorTheme: 'check_cream',
      labFloorTheme: 'concrete',
      wallColor: '#D97B59',
      awningColor: '#C94430',
      uniformColor: '#1E8A82',
      showLabels: true,
      showRoomNames: true,
      showReminders: true,
    };
    this.stations = [];
    this.staff = [];
    this.customers = [];
    this.inspector = null;
    this.vanRuns = [];
    this.floatingTexts = [];
    this.particles = [];
    this.toasts = [];
    this.activeEvent = null;
    this.activeContract = null;
    this.daySummary = null;
    this.gameOverReason = null;
    this.selectedStationId = null;
    this.placementDraft = null;
    this.inventory = {
      tacos: 8,
      horchata: 3,
      vaultStash: { mint: 2, citrus: 0, grape: 0, spice: 0 },
      frontStash: { mint: 2, citrus: 0, grape: 0, spice: 0 },
    };
    this.stats = this.emptyStats();
    this.dayLedger = { cleanEarned: 0, dirtyEarned: 0, laundered: 0 };
    this.inspectionCooldown = 92;
    this.eventCooldown = 48;
    this.contractCooldown = 28;
    this.passiveBizTimer = 10;
    this.passiveLabTimer = 20;
    this.reminderTimer = 16;

    // === FRONT DINER ROOMS (Taco Town #1 12x8 — clean wall-hugging counters, centered queue & balanced arcade) ===
    // 1. Line Kitchen (0..4, 0..2) — top wall equipment bar, open chef prep aisle
    this.createStation('taco_griddle', 'front', 1, 0);
    this.createStation('horchata_bar', 'front', 2, 0);
    this.createStation('salsa_bar', 'front', 3, 0);
    this.createStation('soda_cooler', 'front', 4, 0);
    this.createStation('tidy_bin', 'front', 0, 2);
    // 2. Takeout Counter (5..8, 0..2) — aligned on entrance queue lane x=6
    this.createStation('menu_board', 'front', 6, 0);
    this.createStation('dessert_case', 'front', 7, 0);
    this.createStation('cash_register', 'front', 6, 1);
    this.createStation('tip_stand', 'front', 7, 1);
    // 3. Back Pantry (9..11, 0..2) — tidy supply closet + hidden lab lift
    this.createStation('tidy_bin', 'front', 10, 0);
    this.createStation('dumbwaiter_front', 'front', 11, 0);
    // 4. Main Dining (0..7, 3..7) — crisp symmetric booths, rug runner & unobstructed entrance lane
    this.createStation('desert_art', 'front', 0, 4);
    this.createStation('cactus_planter', 'front', 0, 6);
    this.createStation('jukebox', 'front', 0, 7);
    this.createStation('retro_rug', 'front', 2, 4);
    this.createStation('retro_rug', 'front', 2, 5);
    this.createStation('retro_rug', 'front', 2, 6);
    this.createStation('diner_booth', 'front', 1, 4);
    this.createStation('diner_booth', 'front', 3, 4);
    this.createStation('diner_booth', 'front', 1, 6);
    this.createStation('diner_booth', 'front', 3, 6);
    this.createStation('potted_palm', 'front', 4, 7);
    this.createStation('tidy_bin', 'front', 7, 7);
    // 5. Fiesta Arcade (8..11, 3..7) — wall-lined games, glowing tank, bistro corner & lounge
    this.createStation('neon_sign', 'front', 9, 3);
    this.createStation('fish_tank', 'front', 10, 3);
    this.createStation('potted_palm', 'front', 11, 3);
    this.createStation('arcade_cabinet', 'front', 11, 4);
    this.createStation('pinball_machine', 'front', 11, 5);
    this.createStation('gumball_stand', 'front', 11, 6);
    this.createStation('patio_table', 'front', 9, 6);
    this.createStation('sofa_lounge', 'front', 9, 7);
    this.createStation('cactus_planter', 'front', 11, 7);

    // === SECRET LAB ROOMS (Herb Bunker #1 12x8 — clean L->R pipeline) ===
    // 1. Grow Room (0..2, 0..4)
    this.createStation('planter_mint', 'lab', 0, 1);
    this.createStation('hydro_lamp', 'lab', 1, 1);
    this.createStation('grow_fan', 'lab', 2, 1);
    this.createStation('planter_mint', 'lab', 0, 3);
    this.createStation('sprinkler', 'lab', 1, 3);
    // 2. Brew & Fizz Lab (3..6, 0..4)
    this.createStation('fizz_extractor', 'lab', 3, 2);
    this.createStation('carbonator_vat', 'lab', 5, 2);
    // 3. Pack & Vault (7..11, 0..4)
    this.createStation('packing_bench', 'lab', 8, 1);
    this.createStation('vault_shelf', 'lab', 8, 3);
    this.createStation('cargo_lift', 'lab', 10, 1);
    // Utilities & Decoys (0..4, 5..7)
    this.createStation('air_scrubber', 'lab', 1, 6);
    this.createStation('decoy_wall', 'lab', 3, 6);
    // Break & Office (5..11, 5..7)
    this.createStation('break_bench', 'lab', 6, 6);
    this.createStation('coffee_station', 'lab', 7, 6);
    this.createStation('boombox', 'lab', 8, 6);
    this.createStation('money_desk', 'lab', 9, 6);
    this.createStation('security_cam', 'lab', 11, 6);

    // Full starter crew: one of every Business & Lab specialist right out of the gate!
    this.spawnStaff('cashier', 'front', 6.5, 0.35, 'Mateo');
    this.spawnStaff('cook', 'front', 1.5, 1.4, 'Rosa');
    this.spawnStaff('fixer', 'front', 5.2, 5.2, 'Jules');
    this.spawnStaff('chemist', 'lab', 3.5, 3.1, 'Devin');
    this.spawnStaff('packer', 'lab', 8.5, 2.3, 'Lina');
    this.spawnStaff('driver', 'lab', 9.5, 4.1, 'Tomas');
    this.spawnStaff('launderer', 'lab', 9.2, 5.4, 'Nadia');

    // Immediate bustling customers
    this.spawnCustomer('regular', true);
    this.spawnCustomer('vip', true);
    this.spawnCustomer('regular', true);
    this.syncPetEntities();
    this.recomputeEnvironmentStats();
  }

  private seedBusinessInterior(id: BusinessId) {
    if (this.stations.some((s) => s.propertyId === id)) return;

    if (id === 'waffle') {
      // Pinball Corner (0..2, 0..3)
      this.createStation('pinball_machine', 'front', 0, 1, id);
      this.createStation('arcade_cabinet', 'front', 0, 2, id);
      this.createStation('gumball_stand', 'front', 0, 3, id);
      // Waffle Line (3..7, 0..2)
      this.createStation('taco_griddle', 'front', 3, 0, id);
      this.createStation('horchata_bar', 'front', 4, 0, id);
      this.createStation('espresso_bar', 'front', 5, 0, id);
      this.createStation('dessert_case', 'front', 6, 0, id);
      // Chrome Bar (8..9, 0..2)
      this.createStation('menu_board', 'front', 8, 0, id);
      this.createStation('cash_register', 'front', 8, 1, id);
      this.createStation('tip_stand', 'front', 9, 1, id);
      // Back Freezer (10..11, 0..2)
      this.createStation('soda_cooler', 'front', 10, 0, id);
      this.createStation('dumbwaiter_front', 'front', 11, 1, id);
      // Retro Booths (0..11, 4..7) — entrance x=5..6, queue x=8 open
      this.createStation('retro_rug', 'front', 2, 6, id);
      this.createStation('retro_rug', 'front', 6, 5, id);
      this.createStation('diner_booth', 'front', 1, 5, id);
      this.createStation('diner_booth', 'front', 3, 5, id);
      this.createStation('diner_booth', 'front', 1, 7, id);
      this.createStation('diner_booth', 'front', 3, 7, id);
      this.createStation('diner_booth', 'front', 10, 5, id);
      this.createStation('diner_booth', 'front', 10, 7, id);
      this.createStation('lobby_atm', 'front', 11, 4, id);
      this.createStation('jukebox', 'front', 0, 7, id);
      this.spawnStaff('cashier', 'front', 8.5, 0.35, 'Chloe', id);
      this.spawnStaff('cook', 'front', 3.5, 1.1, 'Benny', id);
    } else if (id === 'coffee') {
      // Reading Lounge (0..3, 0..4)
      this.createStation('desert_art', 'front', 1, 0, id);
      this.createStation('sofa_lounge', 'front', 0, 1, id);
      this.createStation('sofa_lounge', 'front', 0, 2, id);
      this.createStation('potted_palm', 'front', 0, 4, id);
      // Roaster & Bar (4..8, 0..2)
      this.createStation('taco_griddle', 'front', 4, 1, id);
      this.createStation('horchata_bar', 'front', 5, 1, id);
      this.createStation('espresso_bar', 'front', 6, 0, id);
      this.createStation('cash_register', 'front', 7, 1, id);
      this.createStation('tip_stand', 'front', 8, 1, id);
      // Bean Vault (9..11, 0..2)
      this.createStation('dumbwaiter_front', 'front', 10, 0, id);
      this.createStation('dessert_case', 'front', 11, 1, id);
      // Espresso Patio (4..11, 3..7)
      this.createStation('patio_table', 'front', 8, 5, id);
      this.createStation('patio_table', 'front', 10, 5, id);
      this.createStation('patio_table', 'front', 10, 7, id);
      this.createStation('potted_palm', 'front', 11, 3, id);
      this.createStation('fish_tank', 'front', 11, 5, id);
      this.createStation('tidy_bin', 'front', 4, 7, id);
      // Gallery Nook (0..3, 5..7)
      this.createStation('desert_art', 'front', 0, 5, id);
      this.createStation('fish_tank', 'front', 0, 6, id);
      this.createStation('jukebox', 'front', 0, 7, id);
      this.createStation('cactus_planter', 'front', 3, 7, id);
      this.spawnStaff('cashier', 'front', 7.5, 0.35, 'Maya', id);
      this.spawnStaff('cook', 'front', 4.5, 2.0, 'Leo', id);
    } else if (id === 'noodle') {
      // Open Wok Line (0..8, 0..2)
      this.createStation('taco_griddle', 'front', 1, 1, id);
      this.createStation('horchata_bar', 'front', 2, 1, id);
      this.createStation('salsa_bar', 'front', 3, 1, id);
      this.createStation('menu_board', 'front', 6, 0, id);
      this.createStation('cash_register', 'front', 7, 1, id);
      this.createStation('tip_stand', 'front', 8, 1, id);
      // Steam Pantry (9..11, 0..2)
      this.createStation('dumbwaiter_front', 'front', 10, 1, id);
      this.createStation('soda_cooler', 'front', 11, 0, id);
      // Lantern Hall (0..6, 3..7)
      this.createStation('tidy_bin', 'front', 0, 3, id);
      this.createStation('retro_rug', 'front', 2, 5, id);
      this.createStation('diner_booth', 'front', 1, 4, id);
      this.createStation('diner_booth', 'front', 3, 4, id);
      this.createStation('diner_booth', 'front', 1, 6, id);
      this.createStation('diner_booth', 'front', 3, 6, id);
      this.createStation('jukebox', 'front', 0, 7, id);
      // Neon & Koi Wing (7..11, 3..7)
      this.createStation('fish_tank', 'front', 9, 3, id);
      this.createStation('neon_sign', 'front', 10, 3, id);
      this.createStation('potted_palm', 'front', 11, 3, id);
      this.createStation('arcade_cabinet', 'front', 11, 5, id);
      this.createStation('diner_booth', 'front', 9, 6, id);
      this.createStation('cactus_planter', 'front', 11, 7, id);
      this.spawnStaff('cashier', 'front', 7.5, 0.35, 'Ken', id);
      this.spawnStaff('cook', 'front', 1.5, 2.0, 'Hana', id);
    } else if (id === 'pizza') {
      // Brick Oven Bay (0..4, 0..3)
      this.createStation('taco_griddle', 'front', 1, 1, id);
      this.createStation('horchata_bar', 'front', 2, 1, id);
      this.createStation('salsa_bar', 'front', 3, 1, id);
      this.createStation('dessert_case', 'front', 0, 2, id);
      // Pickup Window (5..8, 0..2)
      this.createStation('menu_board', 'front', 6, 0, id);
      this.createStation('cash_register', 'front', 7, 1, id);
      this.createStation('tip_stand', 'front', 8, 1, id);
      // Dough Locker (9..11, 0..2)
      this.createStation('dumbwaiter_front', 'front', 10, 1, id);
      this.createStation('soda_cooler', 'front', 11, 1, id);
      // Family Parlor (0..6, 4..7)
      this.createStation('jukebox', 'front', 0, 4, id);
      this.createStation('diner_booth', 'front', 1, 5, id);
      this.createStation('diner_booth', 'front', 3, 5, id);
      this.createStation('diner_booth', 'front', 1, 7, id);
      this.createStation('diner_booth', 'front', 3, 7, id);
      this.createStation('patio_table', 'front', 5, 5, id);
      // Parlor Arcade (7..11, 3..7)
      this.createStation('gumball_stand', 'front', 9, 3, id);
      this.createStation('neon_sign', 'front', 10, 3, id);
      this.createStation('lobby_atm', 'front', 11, 3, id);
      this.createStation('pinball_machine', 'front', 11, 4, id);
      this.createStation('arcade_cabinet', 'front', 11, 5, id);
      this.createStation('tidy_bin', 'front', 11, 7, id);
      this.spawnStaff('cashier', 'front', 7.5, 0.35, 'Marco', id);
      this.spawnStaff('cook', 'front', 1.5, 2.0, 'Luna', id);
    } else if (id === 'burger') {
      // Flame Grill Deck (0..5, 0..2)
      this.createStation('taco_griddle', 'front', 1, 1, id);
      this.createStation('horchata_bar', 'front', 2, 1, id);
      this.createStation('soda_cooler', 'front', 4, 0, id);
      // Order Strip (6..8, 0..2)
      this.createStation('menu_board', 'front', 6, 0, id);
      this.createStation('cash_register', 'front', 7, 1, id);
      this.createStation('tip_stand', 'front', 8, 1, id);
      // Meat Cooler (9..11, 0..2)
      this.createStation('dumbwaiter_front', 'front', 10, 1, id);
      this.createStation('tidy_bin', 'front', 11, 1, id);
      // Drive-Thru Lane (0..2, 3..7)
      this.createStation('menu_board', 'front', 0, 3, id);
      this.createStation('neon_sign', 'front', 0, 5, id);
      this.createStation('tidy_bin', 'front', 0, 7, id);
      // Highway Booths (3..11, 3..7)
      this.createStation('retro_rug', 'front', 3, 5, id);
      this.createStation('diner_booth', 'front', 4, 4, id);
      this.createStation('diner_booth', 'front', 4, 6, id);
      this.createStation('diner_booth', 'front', 9, 4, id);
      this.createStation('diner_booth', 'front', 9, 6, id);
      this.createStation('gumball_stand', 'front', 11, 3, id);
      this.createStation('arcade_cabinet', 'front', 11, 4, id);
      this.createStation('pinball_machine', 'front', 11, 5, id);
      this.createStation('potted_palm', 'front', 11, 7, id);
      this.spawnStaff('cashier', 'front', 7.5, 0.35, 'Dex', id);
      this.spawnStaff('cook', 'front', 1.5, 2.0, 'Rita', id);
    } else if (id === 'sushi') {
      // Koi Garden (0..2, 0..7)
      this.createStation('desert_art', 'front', 1, 0, id);
      this.createStation('fish_tank', 'front', 0, 1, id);
      this.createStation('potted_palm', 'front', 0, 2, id);
      this.createStation('fish_tank', 'front', 0, 4, id);
      this.createStation('potted_palm', 'front', 0, 6, id);
      this.createStation('cactus_planter', 'front', 1, 7, id);
      // Omakase Belt (3..8, 0..2)
      this.createStation('espresso_bar', 'front', 3, 0, id);
      this.createStation('taco_griddle', 'front', 4, 1, id);
      this.createStation('horchata_bar', 'front', 5, 1, id);
      this.createStation('dessert_case', 'front', 6, 0, id);
      this.createStation('cash_register', 'front', 7, 1, id);
      this.createStation('tip_stand', 'front', 8, 1, id);
      // Tea Vault (9..11, 0..2)
      this.createStation('dumbwaiter_front', 'front', 10, 1, id);
      this.createStation('potted_palm', 'front', 11, 0, id);
      // Rooftop Lounge (3..11, 3..7)
      this.createStation('sofa_lounge', 'front', 4, 4, id);
      this.createStation('diner_booth', 'front', 9, 4, id);
      this.createStation('diner_booth', 'front', 9, 6, id);
      this.createStation('desert_art', 'front', 10, 3, id);
      this.createStation('lobby_atm', 'front', 11, 3, id);
      this.createStation('fish_tank', 'front', 11, 5, id);
      this.createStation('potted_palm', 'front', 11, 7, id);
      this.spawnStaff('cashier', 'front', 7.5, 0.35, 'Sora', id);
      this.spawnStaff('cook', 'front', 4.5, 2.0, 'Yuki', id);
    } else if (id === 'icecream') {
      // Gelato Churns (0..4, 0..2)
      this.createStation('soda_cooler', 'front', 0, 0, id);
      this.createStation('taco_griddle', 'front', 1, 1, id);
      this.createStation('horchata_bar', 'front', 2, 1, id);
      this.createStation('dessert_case', 'front', 3, 1, id);
      // Sprinkle Bar (5..8, 0..2)
      this.createStation('menu_board', 'front', 6, 0, id);
      this.createStation('cash_register', 'front', 7, 1, id);
      this.createStation('tip_stand', 'front', 8, 1, id);
      // Deep Freezer (9..11, 0..2)
      this.createStation('dumbwaiter_front', 'front', 10, 1, id);
      this.createStation('tidy_bin', 'front', 11, 0, id);
      // Pastel Patio (0..7, 3..7)
      this.createStation('potted_palm', 'front', 0, 3, id);
      this.createStation('retro_rug', 'front', 2, 5, id);
      this.createStation('patio_table', 'front', 1, 4, id);
      this.createStation('patio_table', 'front', 3, 4, id);
      this.createStation('patio_table', 'front', 1, 6, id);
      this.createStation('patio_table', 'front', 3, 6, id);
      this.createStation('jukebox', 'front', 0, 7, id);
      // Gumball Corner (8..11, 3..7)
      this.createStation('gumball_stand', 'front', 9, 3, id);
      this.createStation('neon_sign', 'front', 10, 3, id);
      this.createStation('gumball_stand', 'front', 11, 3, id);
      this.createStation('pinball_machine', 'front', 11, 5, id);
      this.createStation('sofa_lounge', 'front', 9, 7, id);
      this.createStation('lobby_atm', 'front', 11, 7, id);
      this.spawnStaff('cashier', 'front', 7.5, 0.35, 'Gigi', id);
      this.spawnStaff('cook', 'front', 1.5, 2.0, 'Paco', id);
    } else if (id === 'bakery') {
      // Stone Hearth Bay (0..5, 0..3)
      this.createStation('taco_griddle', 'front', 1, 1, id);
      this.createStation('horchata_bar', 'front', 2, 1, id);
      this.createStation('espresso_bar', 'front', 3, 1, id);
      this.createStation('salsa_bar', 'front', 0, 2, id);
      this.createStation('tidy_bin', 'front', 0, 3, id);
      // Pastry Display (6..8, 0..2)
      this.createStation('menu_board', 'front', 6, 0, id);
      this.createStation('dessert_case', 'front', 7, 0, id);
      this.createStation('cash_register', 'front', 7, 1, id);
      this.createStation('tip_stand', 'front', 8, 1, id);
      // Flour Cellar (9..11, 0..2)
      this.createStation('dumbwaiter_front', 'front', 10, 1, id);
      this.createStation('soda_cooler', 'front', 11, 1, id);
      // Honey Tea Room (0..7, 4..7)
      this.createStation('desert_art', 'front', 0, 4, id);
      this.createStation('retro_rug', 'front', 2, 6, id);
      this.createStation('diner_booth', 'front', 1, 5, id);
      this.createStation('diner_booth', 'front', 3, 5, id);
      this.createStation('diner_booth', 'front', 1, 7, id);
      this.createStation('diner_booth', 'front', 3, 7, id);
      this.createStation('cactus_planter', 'front', 0, 7, id);
      // Hearth Lounge (8..11, 3..7)
      this.createStation('potted_palm', 'front', 11, 3, id);
      this.createStation('sofa_lounge', 'front', 9, 4, id);
      this.createStation('fish_tank', 'front', 11, 5, id);
      this.createStation('sofa_lounge', 'front', 9, 6, id);
      this.createStation('jukebox', 'front', 11, 7, id);
      this.spawnStaff('cashier', 'front', 7.5, 0.35, 'Brie', id);
      this.spawnStaff('cook', 'front', 1.5, 2.0, 'Otis', id);
    } else if (id === 'steakhouse') {
      // Mesquite Grill Deck (0..4, 0..3)
      this.createStation('taco_griddle', 'front', 1, 1, id);
      this.createStation('horchata_bar', 'front', 2, 1, id);
      this.createStation('salsa_bar', 'front', 3, 1, id);
      this.createStation('soda_cooler', 'front', 0, 2, id);
      // Brass Host Bar (5..8, 0..2)
      this.createStation('menu_board', 'front', 6, 0, id);
      this.createStation('cash_register', 'front', 7, 1, id);
      this.createStation('tip_stand', 'front', 8, 1, id);
      // Vintage Locker (9..11, 0..2)
      this.createStation('dumbwaiter_front', 'front', 10, 1, id);
      this.createStation('lobby_atm', 'front', 11, 1, id);
      // Velvet Dining Room (0..6, 4..7)
      this.createStation('desert_art', 'front', 0, 4, id);
      this.createStation('retro_rug', 'front', 2, 5, id);
      this.createStation('diner_booth', 'front', 1, 4, id);
      this.createStation('diner_booth', 'front', 3, 4, id);
      this.createStation('diner_booth', 'front', 1, 6, id);
      this.createStation('diner_booth', 'front', 3, 6, id);
      this.createStation('jukebox', 'front', 0, 7, id);
      // Brass Cigar Parlor (7..11, 3..7)
      this.createStation('neon_sign', 'front', 10, 3, id);
      this.createStation('potted_palm', 'front', 11, 3, id);
      this.createStation('sofa_lounge', 'front', 9, 4, id);
      this.createStation('fish_tank', 'front', 11, 5, id);
      this.createStation('sofa_lounge', 'front', 9, 6, id);
      this.createStation('cactus_planter', 'front', 11, 7, id);
      this.spawnStaff('cashier', 'front', 7.5, 0.35, 'Cole', id);
      this.spawnStaff('cook', 'front', 1.5, 2.0, 'Elena', id);
    }
  }

  private seedLabInterior(id: LabPropertyId) {
    if (this.stations.some((s) => s.propertyId === id)) return;
    if (id === 'zest_greenhouse') {
      // Solar Glass Grow Bay (0..11, 0..2)
      this.createStation('planter_citrus', 'lab', 1, 1, id);
      this.createStation('hydro_lamp', 'lab', 2, 1, id);
      this.createStation('planter_citrus', 'lab', 3, 1, id);
      this.createStation('sprinkler', 'lab', 4, 1, id);
      this.createStation('planter_citrus', 'lab', 5, 1, id);
      this.createStation('grow_fan', 'lab', 6, 1, id);
      this.createStation('drying_rack', 'lab', 8, 1, id);
      this.createStation('recipe_board', 'lab', 10, 1, id);
      // Juice & Fizz Atrium (0..6, 3..5)
      this.createStation('fizz_extractor', 'lab', 1, 4, id);
      this.createStation('carbonator_vat', 'lab', 3, 4, id);
      this.createStation('air_scrubber', 'lab', 5, 4, id);
      // Bottling & Lift (7..11, 3..7)
      this.createStation('packing_bench', 'lab', 8, 4, id);
      this.createStation('cargo_lift', 'lab', 10, 4, id);
      this.createStation('vault_shelf', 'lab', 8, 6, id);
      // Shade Office (0..6, 6..7)
      this.createStation('break_bench', 'lab', 1, 7, id);
      this.createStation('mini_fridge', 'lab', 2, 7, id);
      this.createStation('money_desk', 'lab', 4, 7, id);
      this.createStation('security_cam', 'lab', 6, 7, id);
      this.spawnStaff('chemist', 'lab', 2.0, 4.9, 'Niko', id);
      this.spawnStaff('packer', 'lab', 8.5, 5.1, 'Zoe', id);
    } else if (id === 'snooze_cellar') {
      // Mist Vine Cave (0..3, 0..4)
      this.createStation('planter_grape', 'lab', 0, 1, id);
      this.createStation('hydro_lamp', 'lab', 1, 1, id);
      this.createStation('compost_bin', 'lab', 2, 1, id);
      this.createStation('planter_grape', 'lab', 0, 3, id);
      this.createStation('sprinkler', 'lab', 1, 3, id);
      this.createStation('drying_rack', 'lab', 2, 3, id);
      // Barrel Distilling Hall (4..7, 0..4)
      this.createStation('fizz_extractor', 'lab', 4, 2, id);
      this.createStation('carbonator_vat', 'lab', 6, 2, id);
      this.createStation('centrifuge', 'lab', 6, 3, id);
      // Foil & Wine Vault (8..11, 0..7)
      this.createStation('cargo_lift', 'lab', 10, 1, id);
      this.createStation('packing_bench', 'lab', 9, 3, id);
      this.createStation('label_printer', 'lab', 10, 3, id);
      this.createStation('vault_shelf', 'lab', 9, 5, id);
      this.createStation('security_cam', 'lab', 11, 7, id);
      // Quiet Accounting (0..7, 5..7)
      this.createStation('air_scrubber', 'lab', 1, 6, id);
      this.createStation('ac_unit', 'lab', 2, 6, id);
      this.createStation('decoy_wall', 'lab', 3, 6, id);
      this.createStation('break_bench', 'lab', 5, 6, id);
      this.createStation('boombox', 'lab', 6, 6, id);
      this.createStation('money_desk', 'lab', 7, 6, id);
      this.spawnStaff('chemist', 'lab', 4.5, 3.1, 'Vance', id);
      this.spawnStaff('packer', 'lab', 9.5, 4.1, 'Ivy', id);
    } else if (id === 'blaze_vault') {
      // Reactor & Safety (0..3, 0..2)
      this.createStation('generator', 'lab', 1, 1, id);
      this.createStation('safety_station', 'lab', 2, 1, id);
      this.createStation('air_scrubber', 'lab', 3, 1, id);
      // Magma Pod Chambers (0..3, 3..7)
      this.createStation('planter_spice', 'lab', 0, 4, id);
      this.createStation('hydro_lamp', 'lab', 1, 4, id);
      this.createStation('sprinkler', 'lab', 1, 5, id);
      this.createStation('grow_fan', 'lab', 2, 5, id);
      this.createStation('planter_spice', 'lab', 0, 6, id);
      // Pressure Synthesis (4..7, 0..7)
      this.createStation('fizz_extractor', 'lab', 5, 1, id);
      this.createStation('carbonator_vat', 'lab', 5, 3, id);
      this.createStation('centrifuge', 'lab', 5, 5, id);
      this.createStation('air_scrubber', 'lab', 6, 6, id);
      this.createStation('tool_board', 'lab', 4, 7, id);
      // Armored Crate Silo (8..11, 0..7)
      this.createStation('security_cam', 'lab', 11, 0, id);
      this.createStation('cargo_lift', 'lab', 10, 1, id);
      this.createStation('packing_bench', 'lab', 9, 3, id);
      this.createStation('vault_shelf', 'lab', 9, 5, id);
      this.createStation('floor_safe', 'lab', 11, 5, id);
      this.createStation('money_desk', 'lab', 9, 7, id);
      this.createStation('break_bench', 'lab', 10, 7, id);
      this.createStation('coffee_station', 'lab', 11, 7, id);
      this.spawnStaff('chemist', 'lab', 5.5, 2.1, 'Rex', id);
      this.spawnStaff('packer', 'lab', 9.5, 4.1, 'Kira', id);
    } else if (id === 'frost_tunnel') {
      // Subzero Hydro Wing (0..5, 0..2)
      this.createStation('planter_citrus', 'lab', 0, 1, id);
      this.createStation('hydro_lamp', 'lab', 1, 1, id);
      this.createStation('sprinkler', 'lab', 2, 1, id);
      this.createStation('planter_citrus', 'lab', 3, 1, id);
      this.createStation('grow_fan', 'lab', 4, 1, id);
      // Cryo Condenser (6..11, 0..3)
      this.createStation('fizz_extractor', 'lab', 7, 1, id);
      this.createStation('carbonator_vat', 'lab', 9, 1, id);
      this.createStation('centrifuge', 'lab', 7, 3, id);
      this.createStation('air_scrubber', 'lab', 11, 1, id);
      this.createStation('ac_unit', 'lab', 11, 3, id);
      // Arctic Break Locker (0..4, 3..7)
      this.createStation('decoy_wall', 'lab', 0, 4, id);
      this.createStation('money_desk', 'lab', 1, 4, id);
      this.createStation('safety_station', 'lab', 0, 6, id);
      this.createStation('break_bench', 'lab', 1, 6, id);
      this.createStation('coffee_station', 'lab', 2, 6, id);
      this.createStation('water_cooler', 'lab', 3, 6, id);
      // Ice-Pack Vault (5..11, 4..7)
      this.createStation('packing_bench', 'lab', 6, 5, id);
      this.createStation('label_printer', 'lab', 7, 5, id);
      this.createStation('vault_shelf', 'lab', 8, 5, id);
      this.createStation('cargo_lift', 'lab', 10, 5, id);
      this.createStation('floor_safe', 'lab', 10, 7, id);
      this.createStation('security_cam', 'lab', 11, 7, id);
      this.spawnStaff('chemist', 'lab', 7.5, 2.0, 'Sven', id);
      this.spawnStaff('packer', 'lab', 6.5, 6.0, 'Freya', id);
    } else if (id === 'ember_foundry') {
      // Gold Spectrum Suite (0..4, 0..3)
      this.createStation('planter_spice', 'lab', 0, 1, id);
      this.createStation('hydro_lamp', 'lab', 1, 1, id);
      this.createStation('sprinkler', 'lab', 2, 1, id);
      this.createStation('planter_spice', 'lab', 3, 1, id);
      this.createStation('grow_fan', 'lab', 2, 2, id);
      this.createStation('compost_bin', 'lab', 0, 3, id);
      // Vacuum Refinery (5..8, 0..4)
      this.createStation('fizz_extractor', 'lab', 5, 1, id);
      this.createStation('carbonator_vat', 'lab', 7, 1, id);
      this.createStation('centrifuge', 'lab', 6, 3, id);
      this.createStation('drying_rack', 'lab', 8, 3, id);
      // Syndicate Penthouse Lift (9..11, 0..7)
      this.createStation('cargo_lift', 'lab', 10, 1, id);
      this.createStation('packing_bench', 'lab', 10, 3, id);
      this.createStation('label_printer', 'lab', 11, 3, id);
      this.createStation('vault_shelf', 'lab', 10, 5, id);
      this.createStation('security_cam', 'lab', 11, 7, id);
      // Obsidian Treasury (0..8, 4..7)
      this.createStation('generator', 'lab', 1, 5, id);
      this.createStation('air_scrubber', 'lab', 2, 5, id);
      this.createStation('ac_unit', 'lab', 3, 5, id);
      this.createStation('floor_safe', 'lab', 5, 5, id);
      this.createStation('money_desk', 'lab', 6, 5, id);
      this.createStation('break_bench', 'lab', 5, 7, id);
      this.createStation('coffee_station', 'lab', 6, 7, id);
      this.createStation('boombox', 'lab', 7, 7, id);
      this.spawnStaff('chemist', 'lab', 5.5, 2.1, 'Ares', id);
      this.spawnStaff('packer', 'lab', 9.5, 4.1, 'Juno', id);
    }
  }

  private createStation(type: StationTypeId, floor: FloorId, gx: number, gy: number, propertyId?: PropertyId): PlacedStation {
    const pid: PropertyId = propertyId || (floor === 'front' ? this.customization.businessId : this.activeLabId);
    const station: PlacedStation = {
      uid: makeId('st'),
      type,
      floor,
      propertyId: pid,
      gx,
      gy,
      level: 1,
      flipped: false,
      progress: 0,
      condition: 100,
      broken: false,
      water: 100,
      nutrients: 100,
      inputCount: 0,
      inputKind: null,
      outputCount: 0,
      outputKind: null,
      activeWorkerId: null,
      seatedCustomerId: null,
      flashTimer: 0,
      pulseTimer: 0,
      heatShielded: false,
      hydroBuffed: false,
      wateredBuff: false,
      purityBuff: false,
      poweredBuff: false,
    };
    this.stations.push(station);
    return station;
  }

  private spawnStaff(role: StaffRole, floor: FloorId, x: number, y: number, customName?: string, propertyId?: PropertyId): StaffMember {
    const pid: PropertyId = propertyId || (floor === 'front' ? this.customization.businessId : this.activeLabId);
    const name = customName || FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
    const member: StaffMember = {
      id: makeId('emp'),
      name,
      role,
      floor,
      propertyId: pid,
      x,
      y,
      targetX: x,
      targetY: y,
      path: [],
      state: 'idle',
      taskLabel: 'Ready',
      targetStationId: null,
      carrying: null,
      energy: 95,
      hunger: 95,
      mood: 92,
      level: 1,
      walkPhase: Math.random() * 6,
      actionTimer: 0,
      facing: 1,
      bubble: null,
      bubbleTimer: 0,
    };
    this.staff.push(member);
    return member;
  }

  private seedAmbientCars() {
    this.cars = [];
    for (let i = 0; i < 4; i++) {
      this.cars.push({
        id: makeId('car'),
        x: Math.random() * (MAX_GRID_COLS + 4) - 2,
        lane: i % 2 === 0 ? 0 : 1,
        speed: 2.1 + Math.random() * 1.4,
        color: CAR_COLORS[i % CAR_COLORS.length],
        length: 1.7 + (i % 2) * 0.25,
      });
    }
    // Parked vintage sedans along the front curb!
    this.cars.push({
      id: makeId('park'),
      x: 2.1,
      lane: 0,
      speed: 0,
      color: '#D97B48',
      length: 1.6,
      parkedSlot: 0,
    });
    this.cars.push({
      id: makeId('park'),
      x: 9.8,
      lane: 0,
      speed: 0,
      color: '#5EA38C',
      length: 1.65,
      parkedSlot: 1,
    });
  }

  public getFloorBounds(floor: FloorId = this.floor): { cols: number; rows: number } {
    return unlockedBounds(floor === 'front' ? this.frontExpandLevel : this.labExpandLevel);
  }

  public expandFloor(floor: FloorId): boolean {
    const cur = floor === 'front' ? this.frontExpandLevel : this.labExpandLevel;
    if (cur >= 4) {
      soundEngine.playError();
      return false;
    }
    const cost = EXPAND_COSTS[cur + 1];
    if (this.cleanCash < cost) {
      soundEngine.playError();
      this.pushToast('Need Clean Cash', `${EXPAND_NAMES[cur + 1]} costs $${cost}.`, 'warn');
      return false;
    }
    this.cleanCash -= cost;
    if (floor === 'front') this.frontExpandLevel += 1;
    else this.labExpandLevel += 1;
    const nextIdx = floor === 'front' ? this.frontExpandLevel : this.labExpandLevel;
    const nextB = this.getFloorBounds(floor);
    this.autoFitRoomsToFloor();
    this.addXp(65 + nextIdx * 15);
    soundEngine.playResearch();
    const peekNext = nextIdx < 4 ? ` Next wing revealed: ${EXPAND_NAMES[nextIdx + 1]}.` : ' Max lot reached!';
    this.pushToast(
      floor === 'front' ? 'Front Shop Expanded!' : 'Secret Lab Expanded!',
      `Now ${nextB.cols}×${nextB.rows} tiles.${peekNext}`,
      'good'
    );
    this.saveGame();
    this.emitSnapshot();
    return true;
  }

  public getStationAt(floor: FloorId, gx: number, gy: number): PlacedStation | undefined {
    const pid = this.getActivePropertyId(floor);
    // Prefer non-walkable station on top of walkable rug when selecting
    const matches = this.stations.filter((s) => s.floor === floor && s.propertyId === pid && s.gx === gx && s.gy === gy);
    if (matches.length <= 1) return matches[0];
    return matches.find((s) => !STATION_CATALOG[s.type].walkable) || matches[0];
  }

  public isTileBlockedForBuild(
    floor: FloorId,
    gx: number,
    gy: number,
    ignoreId?: string,
    placingType?: StationTypeId
  ): boolean {
    const pid = this.getActivePropertyId(floor);
    const bounds = this.getFloorBounds(floor);
    if (gx < 0 || gy < 0 || gx >= bounds.cols || gy >= bounds.rows) return true;
    const isRug = placingType ? Boolean(STATION_CATALOG[placingType].walkable) : false;
    if (!isRug) {
      // Front door entrance clear
      if (floor === 'front' && gy === 7 && (gx === 5 || gx === 6)) return true;
      // Counter queue lane clear
      if (floor === 'front' && (gx === 6 || gx === 7) && gy === 2) return true;
      // Lab lift entry apron clear
      if (floor === 'lab' && gx === 10 && gy === 2) return true;
    }
    return Boolean(
      this.stations.find((s) => {
        if (s.floor !== floor || s.propertyId !== pid || s.gx !== gx || s.gy !== gy || s.uid === ignoreId) return false;
        const existingRug = Boolean(STATION_CATALOG[s.type].walkable);
        // Allow rugs underneath stations, and prevent stacking two rugs on same tile
        if (isRug) return existingRug;
        return !existingRug;
      })
    );
  }

  private findNearestOpenTile(floor: FloorId, type: StationTypeId, startX: number, startY: number): { gx: number; gy: number } {
    const bounds = this.getFloorBounds(floor);
    const sx = Math.max(0, Math.min(bounds.cols - 1, startX));
    const sy = Math.max(0, Math.min(bounds.rows - 1, startY));
    if (!this.isTileBlockedForBuild(floor, sx, sy, undefined, type)) return { gx: sx, gy: sy };
    for (let r = 1; r <= Math.max(bounds.cols, bounds.rows); r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          const nx = sx + dx;
          const ny = sy + dy;
          if (!this.isTileBlockedForBuild(floor, nx, ny, undefined, type)) return { gx: nx, gy: ny };
        }
      }
    }
    return { gx: sx, gy: sy };
  }

  public startPlacingStation(type: StationTypeId | null) {
    soundEngine.playTap();
    if (!type) {
      this.placementDraft = null;
      this.emitSnapshot();
      return;
    }
    this.selectedStationId = null;
    this.selectedRoomId = null;
    const def = STATION_CATALOG[type];
    if (def.floor !== this.floor) {
      this.floor = def.floor;
      soundEngine.playFloorSwitch(def.floor === 'lab');
    }
    const bounds = this.getFloorBounds(def.floor);
    const spot = this.findNearestOpenTile(def.floor, type, Math.floor(bounds.cols / 2), Math.floor(bounds.rows / 2));
    this.placementDraft = {
      mode: 'new',
      type,
      gx: spot.gx,
      gy: spot.gy,
      flipped: false,
      valid: !this.isTileBlockedForBuild(def.floor, spot.gx, spot.gy, undefined, type),
    };
    this.emitSnapshot();
  }

  public startMovingStation(uid: string) {
    const st = this.stations.find((s) => s.uid === uid);
    if (!st) return;
    soundEngine.playTap();
    this.selectedStationId = null;
    this.selectedRoomId = null;
    this.floor = st.floor;
    this.placementDraft = {
      mode: 'move',
      type: st.type,
      gx: st.gx,
      gy: st.gy,
      flipped: Boolean(st.flipped),
      valid: true,
      movingStationId: st.uid,
    };
    this.emitSnapshot();
  }

  public movePlacementDraft(gx: number, gy: number) {
    if (!this.placementDraft) return;
    const bounds = this.getFloorBounds(this.floor);
    const clampedX = Math.max(0, Math.min(bounds.cols - 1, gx));
    const clampedY = Math.max(0, Math.min(bounds.rows - 1, gy));
    const valid = !this.isTileBlockedForBuild(
      this.floor,
      clampedX,
      clampedY,
      this.placementDraft.movingStationId,
      this.placementDraft.type
    );
    if (
      clampedX === this.placementDraft.gx &&
      clampedY === this.placementDraft.gy &&
      valid === this.placementDraft.valid
    ) {
      return;
    }
    this.placementDraft = { ...this.placementDraft, gx: clampedX, gy: clampedY, valid };
    this.emitSnapshot();
  }

  public flipPlacementDraft() {
    if (!this.placementDraft) return;
    soundEngine.playTap();
    this.placementDraft = { ...this.placementDraft, flipped: !this.placementDraft.flipped };
    this.emitSnapshot();
  }

  public confirmPlacementDraft(): boolean {
    if (!this.placementDraft) return false;
    const d = this.placementDraft;
    const def = STATION_CATALOG[d.type];
    const valid = !this.isTileBlockedForBuild(this.floor, d.gx, d.gy, d.movingStationId, d.type);
    if (!valid) {
      soundEngine.playError();
      this.pushToast('Blocked Tile', 'Drag the ghost onto a green open tile.', 'warn');
      return false;
    }

    if (d.mode === 'move' && d.movingStationId) {
      const st = this.stations.find((s) => s.uid === d.movingStationId);
      if (!st) {
        this.placementDraft = null;
        this.emitSnapshot();
        return false;
      }
      st.gx = d.gx;
      st.gy = d.gy;
      st.floor = this.floor;
      st.flipped = d.flipped;
      st.pulseTimer = 0.35;
      this.placementDraft = null;
      this.selectedStationId = st.uid;
      soundEngine.playPlace();
      this.spawnBurst(this.floor, d.gx + 0.5, d.gy + 0.5, '#F2B84B', 8, 'puff');
      this.recomputeEnvironmentStats();
      this.saveGame();
      this.emitSnapshot();
      return true;
    }

    if ((def.unlockResearch && !this.hasResearch(def.unlockResearch)) || (def.unlockLevel && this.level < def.unlockLevel)) {
      soundEngine.playError();
      this.pushToast('Locked', def.unlockLevel ? `Reach Level ${def.unlockLevel} first.` : 'Unlock required R&D first.', 'warn');
      return false;
    }
    if (this.cleanCash < def.cost) {
      soundEngine.playError();
      this.pushToast('Low Clean Cash', `Need $${def.cost} in clean funds.`, 'warn');
      return false;
    }
    this.cleanCash -= def.cost;
    const st = this.createStation(d.type, this.floor, d.gx, d.gy);
    st.flipped = d.flipped;
    st.pulseTimer = 0.4;
    this.addXp(18);
    soundEngine.playPlace();
    this.addFloatingText(this.floor, d.gx + 0.5, d.gy + 0.2, `-$${def.cost}`, '#D95334', 1);
    this.spawnBurst(this.floor, d.gx + 0.5, d.gy + 0.5, def.accent, 10, 'puff');
    this.placementDraft = null;
    this.selectedStationId = st.uid;
    this.recomputeEnvironmentStats();
    this.saveGame();
    this.emitSnapshot();
    return true;
  }

  public flipStation(uid: string) {
    const st = this.stations.find((s) => s.uid === uid);
    if (!st) return;
    st.flipped = !st.flipped;
    st.pulseTimer = 0.2;
    soundEngine.playTap();
    this.emitSnapshot();
  }

  public cancelPlacement() {
    this.placementDraft = null;
    this.emitSnapshot();
  }

  public tryTileTap(gx: number, gy: number): boolean {
    soundEngine.unlock();
    if (this.placementDraft) {
      const bounds = this.getFloorBounds(this.floor);
      if (gx >= 0 && gy >= 0 && gx < bounds.cols && gy < bounds.rows) {
        this.movePlacementDraft(gx, gy);
        soundEngine.playTap();
        return true;
      }
      return false;
    }

    // Tapping a locked expansion wing shows a friendly prompt
    const bounds = this.getFloorBounds(this.floor);
    if (gx >= bounds.cols || gy >= bounds.rows) {
      const curLv = this.floor === 'front' ? this.frontExpandLevel : this.labExpandLevel;
      const nextCost = EXPAND_COSTS[curLv + 1];
      if (nextCost) {
        this.pushToast('Locked Expansion Wing', `Open Build drawer to expand for $${nextCost}!`, 'info');
        soundEngine.playTap();
        this.emitSnapshot();
      }
      return false;
    }

    if (this.inspector && this.inspector.floor === this.floor) {
      const dist = Math.hypot(this.inspector.x - (gx + 0.5), this.inspector.y - (gy + 0.5));
      if (dist < 1.2) {
        this.selectedStationId = '__inspector__';
        this.selectedRoomId = null;
        soundEngine.playTap();
        this.emitSnapshot();
        return true;
      }
    }

    // Check if the player tapped one of their wandering pets!
    if (this.tapPetAt(gx, gy)) {
      return true;
    }

    const hit = this.getStationAt(this.floor, gx, gy);
    if (hit) {
      this.selectedRoomId = null;
      if (this.tutorialStep === 0 && hit.type === 'taco_griddle') {
        this.boostStation(hit.uid);
        this.selectedStationId = hit.uid;
        this.tutorialStep = 1;
        soundEngine.playClaim();
        this.emitSnapshot();
        return true;
      }
      if (this.tutorialStep === 1 && (hit.type === 'cash_register' || hit.type === 'diner_booth')) {
        this.selectedStationId = hit.uid;
        hit.pulseTimer = 0.25;
        this.tutorialStep = 2;
        soundEngine.playClaim();
        this.emitSnapshot();
        return true;
      }
      if (this.selectedStationId === hit.uid) {
        this.boostStation(hit.uid);
      } else {
        this.selectedStationId = hit.uid;
        hit.pulseTimer = 0.22;
        soundEngine.playTap();
        this.emitSnapshot();
      }
      return true;
    }

    if (this.selectedStationId) {
      this.selectedStationId = null;
      this.emitSnapshot();
    }
    return false;
  }

  public clearSelection() {
    this.selectedStationId = null;
    this.selectedRoomId = null;
    this.emitSnapshot();
  }

  public boostStation(uid: string) {
    const st = this.stations.find((s) => s.uid === uid);
    if (!st) return;
    if (st.broken) {
      this.repairStation(uid);
      return;
    }
    const biz = BUSINESS_CATALOG[this.customization.businessId];
    st.flashTimer = 0.16;
    st.pulseTimer = 0.25;
    if (st.type === 'taco_griddle') {
      st.progress += 0.48;
      if (st.progress >= 1) {
        st.progress = 0;
        this.inventory.tacos = Math.min(34, this.inventory.tacos + 1);
        this.addFloatingText(st.floor, st.gx + 0.5, st.gy, `+1 ${biz.foodLabel}`, '#F2B84B', 1);
      }
      this.spawnBurst(st.floor, st.gx + 0.5, st.gy + 0.3, '#F8E3B5', 5, 'puff');
      soundEngine.playFizzPop();
    } else if (st.type === 'horchata_bar') {
      st.progress += 0.48;
      if (st.progress >= 1) {
        st.progress = 0;
        this.inventory.horchata = Math.min(28, this.inventory.horchata + 1);
        this.addFloatingText(st.floor, st.gx + 0.5, st.gy, `+1 ${biz.drinkLabel}`, '#E6C69A', 1);
      }
      this.spawnBurst(st.floor, st.gx + 0.5, st.gy + 0.3, '#FFFFFF', 5, 'bubble');
      soundEngine.playFizzPop();
    } else if (isPlanter(st.type)) {
      const tier = planterTier(st.type);
      st.water = Math.min(100, st.water + 40);
      st.nutrients = Math.min(100, st.nutrients + 30);
      st.progress += 0.5;
      if (st.progress >= 1) {
        st.progress = 0;
        st.outputKind = itemFor('herb', tier);
        st.outputCount = Math.min(STATION_CATALOG[st.type].maxStorage, st.outputCount + 1);
        this.addFloatingText(st.floor, st.gx + 0.5, st.gy, `+1 ${RECIPES[tier].shortName}`, RECIPES[tier].color, 1);
      }
      this.spawnBurst(st.floor, st.gx + 0.5, st.gy + 0.3, '#38BDF8', 6, 'drop');
      soundEngine.playFizzPop();
      if (this.tutorialStep === 4) {
        this.tutorialStep = 5;
        soundEngine.playClaim();
      }
    } else if (st.type === 'fizz_extractor' || st.type === 'carbonator_vat' || st.type === 'packing_bench') {
      if (st.inputCount > 0) {
        st.progress += 0.52;
        this.spawnBurst(st.floor, st.gx + 0.5, st.gy + 0.3, '#7CF7D4', 6, 'bubble');
        soundEngine.playFizzPop();
      } else {
        soundEngine.playTap();
        this.addFloatingText(st.floor, st.gx + 0.5, st.gy, 'Waiting Input', '#F2B84B', 0.85);
      }
    } else if (st.type === 'cargo_lift') {
      this.transferVaultToFront(1);
      soundEngine.playFloorSwitch(false);
    } else if (st.type === 'cash_register') {
      const waiting = this.customers.find((c) => c.state === 'ordering' || c.state === 'queuing');
      if (waiting) {
        waiting.orderTimer += 1.25;
        this.spawnBurst(st.floor, st.gx + 0.5, st.gy + 0.3, '#F2B84B', 5, 'spark');
        soundEngine.playTap();
      }
    } else {
      soundEngine.playTap();
    }
    this.emitSnapshot();
  }

  public repairStation(uid: string) {
    const st = this.stations.find((s) => s.uid === uid);
    if (!st) return;
    const cost = st.broken ? 45 : 20;
    if (this.cleanCash < cost) {
      soundEngine.playError();
      this.pushToast('Need Clean Cash', `Repairs cost $${cost}.`, 'warn');
      return;
    }
    this.cleanCash -= cost;
    st.condition = 100;
    st.broken = false;
    st.flashTimer = 0.2;
    st.pulseTimer = 0.3;
    soundEngine.playRepair();
    this.addFloatingText(st.floor, st.gx + 0.5, st.gy, 'Repaired!', '#4CE0B3', 1);
    this.spawnBurst(st.floor, st.gx + 0.5, st.gy + 0.4, '#F2B84B', 10, 'spark');
    this.emitSnapshot();
  }

  public upgradeStation(uid: string) {
    const st = this.stations.find((s) => s.uid === uid);
    if (!st || st.level >= 3) return;
    const def = STATION_CATALOG[st.type];
    const cost = Math.round(def.cost * (st.level === 1 ? 0.9 : 1.5));
    if (this.cleanCash < cost) {
      soundEngine.playError();
      this.pushToast('Need Clean Cash', `Upgrade costs $${cost}.`, 'warn');
      return;
    }
    this.cleanCash -= cost;
    st.level += 1;
    st.condition = 100;
    st.broken = false;
    st.pulseTimer = 0.4;
    this.addXp(28);
    soundEngine.playResearch();
    this.addFloatingText(st.floor, st.gx + 0.5, st.gy, `Lv.${st.level}!`, '#F5C451', 1.15);
    this.spawnBurst(st.floor, st.gx + 0.5, st.gy + 0.4, '#F5C451', 12, 'spark');
    this.recomputeEnvironmentStats();
    this.saveGame();
    this.emitSnapshot();
  }

  public sellStation(uid: string) {
    const st = this.stations.find((s) => s.uid === uid);
    if (!st) return;
    const def = STATION_CATALOG[st.type];
    if (def.required && this.stations.filter((s) => s.type === st.type).length <= 1) {
      soundEngine.playError();
      this.pushToast('Required Gear', `Keep at least one ${def.name}.`, 'warn');
      return;
    }
    const refund = Math.round(def.cost * 0.7 * (1 + (st.level - 1) * 0.5));
    this.cleanCash += refund;
    this.stations = this.stations.filter((s) => s.uid !== uid);
    this.selectedStationId = null;
    soundEngine.playSell();
    this.addFloatingText(st.floor, st.gx + 0.5, st.gy, `+$${refund}`, '#4CE0B3', 1);
    this.recomputeEnvironmentStats();
    this.saveGame();
    this.emitSnapshot();
  }

  public hireStaff(role: StaffRole) {
    const def = STAFF_CATALOG[role];
    if (this.staff.length >= this.getMaxStaff()) {
      soundEngine.playError();
      this.pushToast('Roster Full', `Level up to hire more than ${this.getMaxStaff()} crew.`, 'warn');
      return;
    }
    if (this.cleanCash < def.hireCost) {
      soundEngine.playError();
      this.pushToast('Low Clean Cash', `Hiring ${def.name} costs $${def.hireCost}.`, 'warn');
      return;
    }
    this.cleanCash -= def.hireCost;
    const spawnX = def.floor === 'front' ? 6.5 : 10;
    const spawnY = def.floor === 'front' ? 6.5 : 2.5;
    const member = this.spawnStaff(role, def.floor, spawnX, spawnY);
    member.bubble = 'Hi!';
    member.bubbleTimer = 2;
    this.addXp(20);
    soundEngine.playPlace();
    this.pushToast('New Hire', `${member.name} joined as ${def.name}.`, 'good');
    this.addFloatingText(def.floor, spawnX, spawnY - 0.5, member.name, '#F2B84B', 1);
    this.saveGame();
    this.emitSnapshot();
  }

  public fireStaff(id: string) {
    const idx = this.staff.findIndex((m) => m.id === id);
    if (idx === -1 || this.staff.length <= 1) {
      soundEngine.playError();
      return;
    }
    const [removed] = this.staff.splice(idx, 1);
    soundEngine.playTap();
    this.pushToast('Dismissed', `${removed.name} clocked out.`, 'info');
    this.emitSnapshot();
  }

  public trainStaff(id: string) {
    const member = this.staff.find((m) => m.id === id);
    if (!member || member.level >= 3) return;
    const cost = member.level === 1 ? 150 : 280;
    if (this.cleanCash < cost) {
      soundEngine.playError();
      return;
    }
    this.cleanCash -= cost;
    member.level += 1;
    member.mood = 100;
    member.energy = 100;
    member.bubble = `Lv.${member.level}!`;
    member.bubbleTimer = 2.2;
    this.addXp(22);
    soundEngine.playResearch();
    this.emitSnapshot();
  }

  public waterPlant(uid: string) {
    const st = this.stations.find((s) => s.uid === uid && isPlanter(s.type));
    if (!st) return;
    st.water = Math.min(100, st.water + 60);
    st.nutrients = Math.min(100, st.nutrients + 25);
    st.pulseTimer = 0.28;
    soundEngine.playFizzPop();
    this.spawnBurst(st.floor, st.gx + 0.5, st.gy + 0.35, '#38BDF8', 7, 'drop');
    this.addFloatingText(st.floor, st.gx + 0.5, st.gy, 'Watered!', '#38BDF8', 0.9);
    if (this.tutorialStep === 4) {
      this.tutorialStep = 5;
      soundEngine.playClaim();
    }
    this.emitSnapshot();
  }

  public waterAllPlants() {
    let count = 0;
    for (const st of this.stations) {
      if (isPlanter(st.type) && (st.water < 85 || st.nutrients < 85)) {
        st.water = 100;
        st.nutrients = Math.min(100, st.nutrients + 40);
        st.pulseTimer = 0.25;
        this.spawnBurst(st.floor, st.gx + 0.5, st.gy + 0.35, '#38BDF8', 6, 'drop');
        count += 1;
      }
    }
    if (this.tutorialStep === 4) {
      this.tutorialStep = 5;
    }
    if (count > 0) {
      soundEngine.playFizzPop();
      this.pushToast('Beds Watered', `Refilled ${count} plant bed${count > 1 ? 's' : ''}.`, 'good');
      this.emitSnapshot();
    } else {
      soundEngine.playTap();
      this.pushToast('All Hydrated', 'Every planter already has plenty of water.', 'info');
      this.emitSnapshot();
    }
  }

  public feedAllStaff() {
    const cost = Math.max(10, this.staff.length * 8);
    if (this.cleanCash < cost) {
      soundEngine.playError();
      this.pushToast('Low Clean Cash', `Snacks for crew cost $${cost}.`, 'warn');
      return;
    }
    this.cleanCash -= cost;
    for (const m of this.staff) {
      m.hunger = 100;
      m.energy = Math.min(100, m.energy + 35);
      m.mood = Math.min(100, m.mood + 28);
      m.bubble = 'Fed!';
      m.bubbleTimer = 2;
    }
    soundEngine.playClaim();
    this.pushToast('Crew Fed', `Boosted Hunger, Energy & Mood for $${cost}.`, 'good');
    this.emitSnapshot();
  }

  public restStaff(id: string) {
    const member = this.staff.find((m) => m.id === id);
    if (!member) return;
    member.energy = Math.min(100, member.energy + 35);
    member.hunger = Math.min(100, member.hunger + 25);
    member.mood = Math.min(100, member.mood + 20);
    member.state = 'resting';
    member.actionTimer = 3.5;
    member.bubble = 'Break';
    member.bubbleTimer = 2;
    soundEngine.playTap();
    this.emitSnapshot();
  }

  public buyResearch(id: string) {
    const def = RESEARCH_TREE.find((r) => r.id === id);
    if (!def || this.hasResearch(id)) return;
    if (def.requires && !this.hasResearch(def.requires)) {
      soundEngine.playError();
      return;
    }
    if (id === 'spice_formula' && this.level < 5) {
      soundEngine.playError();
      this.pushToast('Level 5 Needed', 'Level up your empire to unlock Fire-Blaze Pods.', 'warn');
      return;
    }
    if (this.cleanCash < def.cost) {
      soundEngine.playError();
      this.pushToast('Low Clean Cash', `Research requires $${def.cost}.`, 'warn');
      return;
    }
    this.cleanCash -= def.cost;
    this.unlockedResearch.push(id);
    if (id === 'citrus_formula') this.preferredRecipe = 'citrus';
    if (id === 'grape_formula') this.preferredRecipe = 'grape';
    if (id === 'spice_formula') this.preferredRecipe = 'spice';
    this.addXp(75);
    soundEngine.playResearch();
    this.pushToast('Unlocked', `${def.name}: ${def.effect}`, 'good');
    this.recomputeEnvironmentStats();
    this.saveGame();
    this.emitSnapshot();
  }

  public dispatchVan(routeId: string, tier: FizzTier) {
    const route = VAN_ROUTES.find((r) => r.id === routeId);
    if (!route || (route.unlockResearch && !this.hasResearch(route.unlockResearch))) {
      soundEngine.playError();
      return;
    }
    if (this.vanRuns.length >= 2) {
      soundEngine.playError();
      this.pushToast('Fleet Busy', 'Both box vans are already on the road.', 'warn');
      return;
    }
    const avail = this.inventory.vaultStash[tier] + this.inventory.frontStash[tier];
    if (avail < route.minBoxes) {
      soundEngine.playError();
      this.pushToast('Need More Boxes', `Pack ${route.minBoxes} ${RECIPES[tier].shortName} boxes first.`, 'warn');
      return;
    }
    this.deductStash(tier, route.minBoxes);
    const mult = RECIPES[tier].wholesalePrice / RECIPES.mint.wholesalePrice;
    const purityMult = 1 + this.purityBonusPct / 100;
    const payout = Math.round(route.minBoxes * route.payoutPerBox * mult * purityMult);
    this.vanRuns.push({
      id: makeId('van'),
      routeId: route.id,
      tier,
      boxes: route.minBoxes,
      elapsed: 0,
      duration: route.durationSec,
      payout,
      heatGain: route.heatGain,
      riskPercent: route.riskPercent,
    });
    soundEngine.playVanHorn();
    this.pushToast('Van Dispatched', `${route.minBoxes} ${RECIPES[tier].shortName} boxes en route to ${route.name}.`, 'info');
    this.emitSnapshot();
  }

  private deductStash(tier: FizzTier, qty: number) {
    let needed = qty;
    const takeVault = Math.min(needed, this.inventory.vaultStash[tier]);
    this.inventory.vaultStash[tier] -= takeVault;
    needed -= takeVault;
    if (needed > 0) this.inventory.frontStash[tier] -= needed;
  }

  public fulfillContract() {
    if (!this.activeContract) return;
    const c = this.activeContract;
    const avail = this.inventory.vaultStash[c.tier] + this.inventory.frontStash[c.tier];
    if (avail < c.requiredBoxes) {
      soundEngine.playError();
      this.pushToast('Need Boxes', `Pack ${c.requiredBoxes} ${RECIPES[c.tier].shortName} boxes first.`, 'warn');
      return;
    }
    this.deductStash(c.tier, c.requiredBoxes);
    const riskMult = this.getHeatRewardMultiplier();
    const cleanPayout = Math.round(c.bonusClean * riskMult);
    const dirtyPayout = Math.round(c.bonusDirty * riskMult);
    this.cleanCash += cleanPayout;
    this.dirtyCash += dirtyPayout;
    this.dayLedger.cleanEarned += cleanPayout;
    this.dayLedger.dirtyEarned += dirtyPayout;
    this.stats.contractsCompleted += 1;
    this.addXp(c.xpReward);
    soundEngine.playClaim();
    this.pushToast('Contract Filled!', `${c.client} paid +$${cleanPayout} clean & +$${dirtyPayout} dirty.`, 'good');
    this.activeContract = null;
    this.contractCooldown = 48;
    this.saveGame();
    this.emitSnapshot();
  }

  public claimMilestone(id: string) {
    if (this.claimedMilestones.includes(id)) return;
    const def = MILESTONES.find((m) => m.id === id);
    if (!def || this.getMilestoneProgress(def.metric) < def.target) return;
    this.claimedMilestones.push(id);
    this.cleanCash += def.rewardClean;
    this.heat = Math.max(0, this.heat - def.rewardHeatDrop);
    this.stats.totalCleanEarned += def.rewardClean;
    this.addXp(def.xpReward);
    soundEngine.playClaim();
    this.pushToast('Goal Claimed', `+$${def.rewardClean} · +${def.xpReward} XP · -${def.rewardHeatDrop} Heat`, 'good');
    this.saveGame();
    this.emitSnapshot();
  }

  public getMilestoneProgress(metric: string): number {
    switch (metric) {
      case 'tacosSold': return this.stats.tacosSold;
      case 'vipSales': return this.stats.vipSales;
      case 'vanRuns': return this.stats.vanRunsCompleted;
      case 'netWorth': return this.getNetWorth();
      case 'inspectionsPassed': return this.stats.inspectionsPassed;
      case 'researchCount': return this.unlockedResearch.length;
      case 'staffCount': return this.staff.length;
      case 'day': return this.day;
      case 'shopLevel': return this.level;
      case 'businessesOwned': return this.unlockedBusinesses.length;
      case 'labsOwned': return this.ownedLabs.length;
      case 'petsAdopted': return this.ownedPets.length;
      case 'contractsCompleted': return this.stats.contractsCompleted;
      case 'cleanEarned': return this.stats.totalCleanEarned;
      case 'dirtyEarned': return this.stats.totalDirtyEarned;
      case 'stationsPlaced': return this.stations.length;
      case 'expansionLevel': return this.frontExpandLevel + this.labExpandLevel;
      default: return 0;
    }
  }

  public getWashAllStats(): { feePct: number; heatSavePct: number } {
    const baseFee = this.hasResearch('bookkeeper') ? 20 : 32;
    const feeSave = Math.min(14, this.ownedFronts.reduce((sum, id) => sum + (CITY_FRONTS_CATALOG[id]?.washAllFeeSavePct || 0), 0));
    const heatSavePct = Math.min(68, this.ownedFronts.reduce((sum, id) => sum + (CITY_FRONTS_CATALOG[id]?.washAllHeatSavePct || 0), 0));
    return {
      feePct: Math.max(10, baseFee - feeSave),
      heatSavePct,
    };
  }

  public instantLaunder(amount: number) {
    const actual = Math.min(this.dirtyCash, Math.max(0, Math.floor(amount)));
    if (actual < 20) return;

    const isBulkWash = actual > 150;
    if (isBulkWash && this.launderCooldown > 0) {
      soundEngine.playError();
      this.pushToast('Ledger Cooling Down', `Wait ${Math.ceil(this.launderCooldown)}s before another Wash All rush!`, 'warn');
      this.emitSnapshot();
      return;
    }

    if (isBulkWash) {
      const { feePct, heatSavePct } = this.getWashAllStats();
      const feeRate = feePct / 100;
      const cleanOut = Math.round(actual * (1 - feeRate));
      const rawHeat = 6 + Math.min(28, Math.round(actual / 150));
      const bookkeeperScale = this.hasResearch('bookkeeper') ? 0.72 : 1;
      const heatSpike = Math.max(4, Math.round(rawHeat * bookkeeperScale * (1 - heatSavePct / 100)));

      this.dirtyCash -= actual;
      this.cleanCash += cleanOut;
      this.dayLedger.laundered += cleanOut;
      this.heat = Math.min(100, this.heat + heatSpike);
      this.launderCooldown = 30;

      const auditTriggered = actual >= 450 || (actual >= 200 && Math.random() < 0.55);
      if (auditTriggered && !this.inspector) {
        this.inspectionCooldown = Math.min(this.inspectionCooldown, 4.5);
      }
      if (this.heat >= 65) {
        this.reputation = Number(Math.max(1, this.reputation - 0.1).toFixed(1));
      }

      soundEngine.playSell();
      this.triggerShake(0.24, 3.5);
      this.pushToast(
        auditTriggered ? 'IRS Watch Triggered!' : 'Bulk Wash Complete',
        `$${actual} dirty → $${cleanOut} clean (-${feePct}% skim, +${heatSpike} Heat${auditTriggered ? ' · Auditor dispatched!' : ''})`,
        auditTriggered ? 'bad' : 'warn'
      );
      this.saveGame();
      this.emitSnapshot();
      return;
    }

    if (this.launderCooldown > 0) {
      soundEngine.playError();
      this.pushToast('Ledger Cooling Down', `Wait ${Math.ceil(this.launderCooldown)}s before another cash wash!`, 'warn');
      this.emitSnapshot();
      return;
    }

    const feeRate = this.hasResearch('bookkeeper') ? 0.08 : 0.12;
    const cleanOut = Math.round(actual * (1 - feeRate));
    const smallHeat = 2;
    this.dirtyCash -= actual;
    this.cleanCash += cleanOut;
    this.dayLedger.laundered += cleanOut;
    this.heat = Math.min(100, this.heat + smallHeat);
    this.launderCooldown = 12;
    soundEngine.playSell();
    this.pushToast('Safe Wash Complete', `$${actual} dirty → $${cleanOut} clean (-${Math.round(feeRate * 100)}% skim, +${smallHeat} Heat).`, 'info');
    this.saveGame();
    this.emitSnapshot();
  }

  public inspectorAction(action: 'tacos' | 'bribe' | 'stall') {
    if (!this.inspector) return;
    const insp = this.inspector;
    const biz = BUSINESS_CATALOG[this.customization.businessId];
    if (action === 'tacos') {
      if (this.inventory.tacos >= 2) this.inventory.tacos -= 2;
      else if (this.cleanCash >= 40) this.cleanCash -= 40;
      else {
        soundEngine.playError();
        this.pushToast(`Need ${biz.foodPlural}`, `Cook 2 ${biz.foodPlural.toLowerCase()} or keep $40 clean cash.`, 'warn');
        return;
      }
      const drop = this.cover >= 55 ? 36 : 22;
      insp.suspicion = Math.max(0, insp.suspicion - drop);
      insp.charmed = true;
      insp.message = `These ${biz.foodPlural.toLowerCase()} are incredible!`;
      soundEngine.playSell();
      this.addFloatingText('front', insp.x, insp.y - 0.6, `-${drop} Suspicion`, '#4CE0B3', 1.05);
      if (insp.suspicion <= 12) this.resolveInspection(true, `Won over with fresh ${biz.foodPlural.toLowerCase()}!`);
    } else if (action === 'stall') {
      insp.timer = Math.max(0, insp.timer - 5);
      insp.suspicion = Math.max(0, insp.suspicion - 12);
      insp.message = 'Checking permits... one moment.';
      soundEngine.playTap();
      this.addFloatingText('front', insp.x, insp.y - 0.6, 'Stalled!', '#F5C451', 1);
    } else if (action === 'bribe') {
      const baseCost = insp.kind === 'police' ? 280 : 190;
      const cost = Math.round(baseCost * (this.hasResearch('bribe_playbook') ? 0.6 : 1));
      if (this.cleanCash + this.dirtyCash < cost) {
        soundEngine.playError();
        this.pushToast('Short on Cash', `Envelope requires $${cost}.`, 'warn');
        return;
      }
      const fromDirty = Math.min(this.dirtyCash, cost);
      this.dirtyCash -= fromDirty;
      this.cleanCash -= cost - fromDirty;
      insp.bribed = true;
      if (Math.random() < (this.heat > 88 ? 0.25 : 0)) {
        insp.suspicion = Math.min(100, insp.suspicion + 32);
        insp.message = 'Did you just slip me cash?!';
        soundEngine.playSiren();
        this.triggerShake(0.35, 6);
      } else {
        this.resolveInspection(true, `Quietly settled for $${cost}.`);
      }
    }
    this.emitSnapshot();
  }

  public prepNextShift() {
    if (!this.daySummary) return;
    this.daySummary = null;
    this.prepMode = true;
    this.customers = [];
    this.stations.forEach((s) => {
      s.seatedCustomerId = null;
    });
    this.inspector = null;
    soundEngine.playClaim();
    this.pushToast('Prep Mode Active', 'Store closed & labs paused. Build, upgrade, and tend freely!', 'info');
    this.emitSnapshot();
  }

  public startNewShift() {
    this.prepMode = false;
    this.dismissDaySummary();
  }

  public dismissDaySummary() {
    if (!this.daySummary && !this.prepMode) return;
    this.daySummary = null;
    this.prepMode = false;
    this.dayTime = 0.05;
    soundEngine.playClaim();
    this.addFloatingText(this.floor, 6, 3.2, `Day ${this.day} Open!`, '#F5C451', 1.15);
    this.emitSnapshot();
  }

  // === DIFFICULTY & RISK/REWARD ===
  public setDifficulty(diff: HeatDifficulty) {
    this.difficulty = diff;
    soundEngine.playClaim();
    const diffNames: Record<HeatDifficulty, string> = {
      easy: 'Easy (0.75x Heat, Safe)',
      normal: 'Normal (1.0x Heat, +15% Base)',
      hard: 'Hard (1.45x Heat, +30% Base)',
      extreme: 'Extreme (2.0x Heat, +50% Base)',
    };
    this.pushToast(`Difficulty: ${diff.toUpperCase()}`, diffNames[diff], 'good');
    this.saveGame();
    this.emitSnapshot();
  }

  public getHeatGenMultiplier(): number {
    switch (this.difficulty) {
      case 'extreme': return 2.0;
      case 'hard': return 1.45;
      case 'normal': return 1.0;
      default: return 0.75;
    }
  }

  public getHeatRewardMultiplier(): number {
    const diffBase =
      this.difficulty === 'extreme' ? 1.5 :
      this.difficulty === 'hard' ? 1.3 :
      this.difficulty === 'normal' ? 1.15 : 1.0;
    const heatRiskBonus = (this.heat / 100) * (
      this.difficulty === 'extreme' ? 0.75 :
      this.difficulty === 'hard' ? 0.55 :
      this.difficulty === 'normal' ? 0.40 : 0.30
    );
    return Math.round(diffBase * (1 + heatRiskBonus) * 100) / 100;
  }

  // === WEATHER & TIME OF DAY CONTROLS ===
  public setWeather(w: WeatherType) {
    this.weather = w;
    this.weatherTimer = 65;
    soundEngine.playTap();
    this.pushToast(`Weather: ${w.charAt(0).toUpperCase() + w.slice(1)}`, `Atmosphere shifted.`, 'info');
    this.emitSnapshot();
  }

  public setTimeOfDay(time: number) {
    this.dayTime = Math.max(0, Math.min(0.99, time));
    soundEngine.playTap();
    const label = time < 0.25 ? 'Dawn' : time < 0.55 ? 'Midday' : time < 0.75 ? 'Sunset' : 'Midnight';
    this.pushToast(`Time Set: ${label}`, `Day/night clock adjusted.`, 'info');
    this.emitSnapshot();
  }

  // === ROOM & WALL LAYOUT CUSTOMIZER ===
  public getActiveRooms(): RoomDef[] {
    const propId = this.getActivePropertyId();
    const floor = this.floor;
    const key = `${floor}_${propId}`;
    const bounds = this.getFloorBounds(floor);

    if (this.openConcept[key]) {
      const base = this.customRooms[key] || (floor === 'front' ? getFrontRoomsFor(propId as BusinessId) : getLabRoomsFor(propId as LabPropertyId));
      return createOpenConceptRooms(base, bounds.cols, bounds.rows);
    }

    if (this.customRooms[key]) {
      return this.customRooms[key];
    }

    const defaultRooms = floor === 'front' ? getFrontRoomsFor(propId as BusinessId) : getLabRoomsFor(propId as LabPropertyId);
    if (bounds.cols > 12 || bounds.rows > 8) {
      return adaptRoomsToDimensions(defaultRooms, bounds.cols, bounds.rows);
    }
    return defaultRooms;
  }

  public selectRoom(roomId: string | null) {
    this.selectedRoomId = roomId;
    if (roomId) {
      this.selectedStationId = null;
      this.placementDraft = null;
      soundEngine.playTap();
    }
    this.emitSnapshot();
  }

  public setRoomBounds(roomId: string, dx: number, dy: number, dw: number, dh: number) {
    const propId = this.getActivePropertyId();
    const floor = this.floor;
    const key = `${floor}_${propId}`;
    const bounds = this.getFloorBounds(floor);
    const curRooms = this.getActiveRooms().map((r) => ({ ...r, doors: r.doors.map((d) => ({ ...d })) }));
    const room = curRooms.find((r) => r.id === roomId);
    if (!room) return;

    const newX = Math.max(0, Math.min(bounds.cols - 2, room.x + dx));
    const newY = Math.max(0, Math.min(bounds.rows - 2, room.y + dy));
    const maxW = bounds.cols - newX;
    const maxH = bounds.rows - newY;
    const newW = Math.max(2, Math.min(maxW, room.w + dw));
    const newH = Math.max(2, Math.min(maxH, room.h + dh));

    room.x = newX;
    room.y = newY;
    room.w = newW;
    room.h = newH;

    room.doors = room.doors.filter((d) => {
      const edgeLen = d.side === 'top' || d.side === 'bottom' ? newW : newH;
      return d.offset + d.width <= edgeLen;
    });

    this.customRooms[key] = curRooms;
    soundEngine.playTap();
    this.pushToast('Room Resized', `${room.name}: ${newW}×${newH} at (${newX},${newY})`, 'good');
    this.saveGame();
    this.emitSnapshot();
  }

  public addCustomRoom(label?: string) {
    const propId = this.getActivePropertyId();
    const floor = this.floor;
    const key = `${floor}_${propId}`;
    const bounds = this.getFloorBounds(floor);
    const curRooms = this.getActiveRooms().map((r) => ({ ...r, doors: r.doors.map((d) => ({ ...d })) }));
    const w = Math.min(4, bounds.cols);
    const h = Math.min(3, bounds.rows);
    const x = Math.max(0, bounds.cols - w);
    const y = Math.max(0, bounds.rows - h);
    const idx = curRooms.length + 1;
    const id = makeId('room');
    const isFront = floor === 'front';
    const newRoom: RoomDef = {
      id,
      floor,
      name: (label && label.trim()) || (isFront ? `Zone ${idx}` : `Bay ${idx}`),
      roleHint: isFront ? 'Custom Partition' : 'Custom Lab Zone',
      x,
      y,
      w,
      h,
      tint: isFront ? 'rgba(245, 196, 81, 0.14)' : 'rgba(56, 189, 248, 0.12)',
      labelColor: isFront ? '#8A5212' : '#7DD3FC',
      accentBorder: isFront ? '#D97706' : '#0284C7',
      doors: [
        { side: 'left', offset: Math.max(0, Math.floor(h / 2) - 1), width: 1 },
        { side: 'top', offset: Math.max(0, Math.floor(w / 2) - 1), width: 1 },
      ],
    };
    curRooms.push(newRoom);
    this.openConcept[key] = false;
    this.customRooms[key] = curRooms;
    this.selectedRoomId = id;
    soundEngine.playPlace();
    this.pushToast('New Room & Walls Added', `Move or resize ${newRoom.name} with the pad!`, 'good');
    this.saveGame();
    this.emitSnapshot();
  }

  public deleteRoom(roomId: string) {
    const propId = this.getActivePropertyId();
    const floor = this.floor;
    const key = `${floor}_${propId}`;
    const curRooms = this.getActiveRooms().map((r) => ({ ...r, doors: r.doors.map((d) => ({ ...d })) }));
    if (curRooms.length <= 1) {
      soundEngine.playError();
      this.pushToast('Keep 1 Room', 'At least one room zone must remain on this floor.', 'warn');
      return;
    }
    const target = curRooms.find((r) => r.id === roomId);
    if (!target) return;
    this.customRooms[key] = curRooms.filter((r) => r.id !== roomId);
    this.selectedRoomId = this.customRooms[key][0]?.id || null;
    soundEngine.playTap();
    this.pushToast('Room Removed', `Removed ${target.name} walls.`, 'info');
    this.saveGame();
    this.emitSnapshot();
  }

  public toggleRoomDoor(roomId: string, side: 'top' | 'bottom' | 'left' | 'right') {
    const propId = this.getActivePropertyId();
    const floor = this.floor;
    const key = `${floor}_${propId}`;
    const curRooms = this.getActiveRooms().map((r) => ({ ...r, doors: r.doors.map((d) => ({ ...d })) }));
    const room = curRooms.find((r) => r.id === roomId);
    if (!room) return;
    const hasDoor = room.doors.some((d) => d.side === side);
    if (hasDoor) {
      room.doors = room.doors.filter((d) => d.side !== side);
    } else {
      const len = side === 'top' || side === 'bottom' ? room.w : room.h;
      const doorW = len >= 4 ? 2 : 1;
      const offset = Math.max(0, Math.floor((len - doorW) / 2));
      room.doors.push({ side, offset, width: doorW });
    }
    this.openConcept[key] = false;
    this.customRooms[key] = curRooms;
    soundEngine.playTap();
    this.saveGame();
    this.emitSnapshot();
  }

  public autoFitRoomsToFloor() {
    const propId = this.getActivePropertyId();
    const floor = this.floor;
    const key = `${floor}_${propId}`;
    const bounds = this.getFloorBounds(floor);
    const base = floor === 'front' ? getFrontRoomsFor(propId as BusinessId) : getLabRoomsFor(propId as LabPropertyId);
    this.customRooms[key] = adaptRoomsToDimensions(base, bounds.cols, bounds.rows);
    soundEngine.playClaim();
    this.pushToast('Rooms Auto-Fit', `Expanded rooms to fill ${bounds.cols}×${bounds.rows} blueprint!`, 'good');
    this.saveGame();
    this.emitSnapshot();
  }

  public toggleOpenConcept() {
    const propId = this.getActivePropertyId();
    const floor = this.floor;
    const key = `${floor}_${propId}`;
    this.openConcept[key] = !this.openConcept[key];
    soundEngine.playClaim();
    this.pushToast(
      this.openConcept[key] ? 'Open Concept Enabled' : 'Partition Walls Restored',
      this.openConcept[key] ? 'Divider walls removed for airy floor space.' : 'Partition walls and doorways restored.',
      'info'
    );
    this.saveGame();
    this.emitSnapshot();
  }

  public resetRoomLayout() {
    const propId = this.getActivePropertyId();
    const floor = this.floor;
    const key = `${floor}_${propId}`;
    delete this.customRooms[key];
    delete this.openConcept[key];
    this.selectedRoomId = null;
    soundEngine.playTap();
    this.pushToast('Layout Reset', 'Restored default restaurant blueprint.', 'info');
    this.saveGame();
    this.emitSnapshot();
  }

  public buyPet(id: PetId): boolean {
    if (this.ownedPets.includes(id)) {
      soundEngine.playTap();
      this.pushToast('Already Adopted', `${PET_CATALOG[id].name} is already roaming your lot!`, 'info');
      return false;
    }
    const def = PET_CATALOG[id];
    if (this.cleanCash < def.cost) {
      soundEngine.playError();
      this.pushToast('Need Clean Cash', `Adopting ${def.name} costs $${def.cost}.`, 'warn');
      return false;
    }
    this.cleanCash -= def.cost;
    this.ownedPets.push(id);
    this.syncPetEntities();
    this.addXp(35);
    soundEngine.playClaim();
    this.recomputeEnvironmentStats();
    const targetFloor: FloorId = def.floor === 'both' ? this.floor : def.floor;
    this.spawnBurst(targetFloor, 5.5, 4.5, def.primaryColor, 12, 'spark');
    this.pushToast(`Adopted ${def.name}!`, `${def.species} · ${def.bonusShort}`, 'good');
    this.saveGame();
    this.emitSnapshot();
    return true;
  }

  private syncPetEntities() {
    const activeFront = this.customization.businessId;
    const activeLab = this.activeLabId;
    const nextPets: PetEntity[] = [];
    for (const petId of this.ownedPets) {
      const def = PET_CATALOG[petId];
      if (!def) continue;
      const floor: FloorId = def.floor === 'both' ? this.floor : def.floor;
      const prop: PropertyId = floor === 'front' ? activeFront : activeLab;
      const existing = this.pets.find((p) => p.petId === petId);
      if (existing) {
        existing.floor = floor;
        existing.propertyId = prop;
        const b = this.getFloorBounds(floor);
        existing.x = Math.max(0.8, Math.min(b.cols - 0.8, existing.x));
        existing.y = Math.max(1.2, Math.min(b.rows - 0.8, existing.y));
        nextPets.push(existing);
      } else {
        const startX = floor === 'front' ? 5.2 + Math.random() * 2.2 : 4.5 + Math.random() * 2.5;
        const startY = floor === 'front' ? 4.8 + Math.random() * 1.4 : 3.5 + Math.random() * 2;
        nextPets.push({
          id: makeId('pet'),
          petId,
          floor,
          propertyId: prop,
          x: startX,
          y: startY,
          targetX: startX + 0.8,
          targetY: startY,
          state: 'wandering',
          stateTimer: 2.5,
          walkPhase: Math.random() * 6,
          facing: 1,
          bubble: '♥',
          bubbleTimer: 2.4,
        });
      }
    }
    this.pets = nextPets;
  }

  private updatePets(dt: number) {
    for (const p of this.pets) {
      if (p.bubbleTimer > 0) {
        p.bubbleTimer -= dt;
        if (p.bubbleTimer <= 0) p.bubble = null;
      }
      if (p.state === 'napping' || p.state === 'playing') {
        p.stateTimer -= dt;
        if (p.state === 'playing') p.walkPhase += dt * 11;
        if (p.stateTimer <= 0) {
          const b = this.getFloorBounds(p.floor);
          p.targetX = 1.0 + Math.random() * Math.max(2, b.cols - 2.0);
          p.targetY = 1.6 + Math.random() * Math.max(2, b.rows - 2.4);
          p.state = 'wandering';
          p.stateTimer = 4.5 + Math.random() * 4.0;
        }
        continue;
      }

      const dx = p.targetX - p.x;
      const dy = p.targetY - p.y;
      const dist = Math.hypot(dx, dy);
      p.stateTimer -= dt;
      if (dist > 0.14 && p.stateTimer > 0) {
        const spd = p.petId === 'parakeet' ? 1.75 : 1.2;
        const step = Math.min(dist, spd * dt);
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
        p.facing = dx >= 0 ? 1 : -1;
        p.walkPhase += dt * 8.5;
      } else {
        if (Math.random() < 0.45) {
          p.state = 'napping';
          p.stateTimer = 3.0 + Math.random() * 3.0;
          p.bubble = 'Zzz';
          p.bubbleTimer = 2.0;
        } else {
          p.state = 'playing';
          p.stateTimer = 2.2 + Math.random() * 2.0;
          p.bubble = p.petId === 'parakeet' ? '♪' : '♥';
          p.bubbleTimer = 2.0;
        }
      }
    }
  }

  public tapPetAt(gx: number, gy: number): boolean {
    const activeProp = this.getActivePropertyId();
    const hit = this.pets.find(
      (p) => p.floor === this.floor && p.propertyId === activeProp && Math.hypot(p.x - (gx + 0.5), p.y - (gy + 0.5)) <= 0.95
    );
    if (!hit) return false;
    const def = PET_CATALOG[hit.petId];
    hit.state = 'playing';
    hit.stateTimer = 2.6;
    hit.bubble = '♥';
    hit.bubbleTimer = 2.2;
    this.addXp(5);
    if (hit.petId === 'pug') {
      this.cleanCash += 5;
      this.dayLedger.cleanEarned += 5;
      this.addFloatingText(hit.floor, hit.x, hit.y - 0.45, `♥ ${def.name} +$5`, '#F5C451', 0.95);
    } else {
      this.addFloatingText(hit.floor, hit.x, hit.y - 0.45, `♥ ${def.name}!`, def.primaryColor, 0.95);
    }
    this.spawnBurst(hit.floor, hit.x, hit.y - 0.15, '#F43F5E', 7, 'spark');
    soundEngine.playClaim();
    if (this.tutorialStep === 1) {
      this.tutorialStep = 2;
    }
    this.emitSnapshot();
    return true;
  }

  public refreshDailyRewardStatus() {
    const today = getLocalDateKey(0);
    const yesterday = getLocalDateKey(-1);
    let stored: StoredDailyData = { lastClaimDate: null, streak: 0, lastClaimedOffer: null };
    try {
      const raw = localStorage.getItem(DAILY_REWARD_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredDailyData;
        if (parsed) stored = parsed;
      }
    } catch {
      // ignore
    }
    this.dailyLastClaimDate = stored.lastClaimDate || null;
    this.lastClaimedDailyOffer = stored.lastClaimedOffer || null;
    const alreadyClaimedToday = stored.lastClaimDate === today;
    this.dailyClaimable = !alreadyClaimedToday;
    if (alreadyClaimedToday) {
      this.dailyStreak = Math.max(1, stored.streak || 1);
      this.pendingDailyOffer = null;
    } else {
      const nextStreak = stored.lastClaimDate === yesterday ? Math.max(1, (stored.streak || 0) + 1) : 1;
      this.dailyStreak = nextStreak;
      if (!this.pendingDailyOffer || this.pendingDailyOffer.streak !== nextStreak) {
        this.pendingDailyOffer = this.rollDailyRewardOffer(nextStreak);
      }
    }
  }

  private rollDailyRewardOffer(streak: number): DailyRewardOffer {
    const scale = 1 + (this.level - 1) * 0.45 + Math.min(5, streak - 1) * 0.25;
    const unlockedTiers: FizzTier[] = ['mint'];
    if (this.hasResearch('citrus_formula')) unlockedTiers.push('citrus');
    if (this.hasResearch('grape_formula')) unlockedTiers.push('grape');
    if (this.hasResearch('spice_formula')) unlockedTiers.push('spice');
    const boxTier = unlockedTiers[Math.floor(Math.random() * unlockedTiers.length)];

    const roll = Math.random();
    if (roll < 0.24) {
      const clean = Math.round((160 + Math.random() * 140) * scale);
      return {
        streak,
        kind: 'clean',
        title: 'Fresh Till Envelope',
        detail: `Crisp morning bills straight into Clean Cash (+$${clean})`,
        cleanBonus: clean,
        dirtyBonus: 0,
        boxesBonus: 0,
        boxTier,
        heatDrop: 0,
        xpBonus: 45,
      };
    }
    if (roll < 0.46) {
      const dirty = Math.round((210 + Math.random() * 190) * scale);
      return {
        streak,
        kind: 'dirty',
        title: 'Back-Alley Dropoff',
        detail: `Mystery duffel left by the dumpster (+$${dirty} Dirty Cash)`,
        cleanBonus: 0,
        dirtyBonus: dirty,
        boxesBonus: 0,
        boxTier,
        heatDrop: 0,
        xpBonus: 55,
      };
    }
    if (roll < 0.7) {
      const boxes = 2 + Math.floor(Math.random() * 4);
      return {
        streak,
        kind: 'boxes',
        title: 'Secret Stash Crate',
        detail: `+${boxes} packed ${RECIPES[boxTier].shortName} boxes stocked in your Vault`,
        cleanBonus: 0,
        dirtyBonus: 0,
        boxesBonus: boxes,
        boxTier,
        heatDrop: 0,
        xpBonus: 50,
      };
    }
    if (roll < 0.88) {
      const clean = Math.round((95 + Math.random() * 75) * scale);
      return {
        streak,
        kind: 'heat_wipe',
        title: 'Clean Permit Alibi',
        detail: `-25% Heat cleared from city ledgers + $${clean} Clean Cash`,
        cleanBonus: clean,
        dirtyBonus: 0,
        boxesBonus: 0,
        boxTier,
        heatDrop: 25,
        xpBonus: 50,
      };
    }
    const clean = Math.round((220 + Math.random() * 120) * scale);
    const dirty = Math.round((180 + Math.random() * 140) * scale);
    return {
      streak,
      kind: 'jackpot',
      title: 'Golden Taco Crate!',
      detail: `+$${clean} Clean, +$${dirty} Dirty, +2 ${RECIPES[boxTier].shortName} boxes & -12% Heat!`,
      cleanBonus: clean,
      dirtyBonus: dirty,
      boxesBonus: 2,
      boxTier,
      heatDrop: 12,
      xpBonus: 110,
    };
  }

  public claimDailyReward(): DailyRewardOffer | null {
    this.refreshDailyRewardStatus();
    if (!this.dailyClaimable || !this.pendingDailyOffer) {
      soundEngine.playTap();
      return null;
    }
    const offer = this.pendingDailyOffer;
    if (offer.cleanBonus > 0) {
      this.cleanCash += offer.cleanBonus;
      this.dayLedger.cleanEarned += offer.cleanBonus;
      this.stats.totalCleanEarned += offer.cleanBonus;
    }
    if (offer.dirtyBonus > 0) {
      this.dirtyCash += offer.dirtyBonus;
      this.dayLedger.dirtyEarned += offer.dirtyBonus;
      this.stats.totalDirtyEarned += offer.dirtyBonus;
    }
    if (offer.boxesBonus > 0) {
      this.inventory.vaultStash[offer.boxTier] += offer.boxesBonus;
    }
    if (offer.heatDrop > 0) {
      this.heat = Math.max(0, this.heat - offer.heatDrop);
    }
    if (offer.xpBonus > 0) {
      this.addXp(offer.xpBonus);
    }

    const today = getLocalDateKey(0);
    const stored: StoredDailyData = {
      lastClaimDate: today,
      streak: offer.streak,
      lastClaimedOffer: offer,
    };
    try {
      localStorage.setItem(DAILY_REWARD_STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // ignore
    }
    this.dailyLastClaimDate = today;
    this.dailyStreak = offer.streak;
    this.dailyClaimable = false;
    this.lastClaimedDailyOffer = offer;
    this.pendingDailyOffer = null;

    soundEngine.playResearch();
    this.spawnBurst(this.floor, 6, 4, '#F5C451', 14, 'spark');
    this.pushToast(`Daily Gift (${offer.streak}d Streak)`, `${offer.title}: ${offer.detail}`, 'good');
    this.saveGame();
    this.emitSnapshot();
    return offer;
  }

  public dismissToast(id: string) {
    this.toasts = this.toasts.filter((t) => t.id !== id);
    this.emitSnapshot();
  }

  public clearToasts() {
    this.toasts = [];
    this.emitSnapshot();
  }

  public getNetWorth(): number {
    let stationVal = 0;
    for (const s of this.stations) {
      stationVal += STATION_CATALOG[s.type].cost * (1 + (s.level - 1) * 0.45);
    }
    let stockVal = 0;
    for (const t of ALL_TIERS) {
      stockVal += (this.inventory.vaultStash[t] + this.inventory.frontStash[t]) * RECIPES[t].wholesalePrice;
    }
    return Math.round(this.cleanCash + this.dirtyCash + stationVal * 0.65 + stockVal);
  }

  private getLaunderRatePerMin(): number {
    const desks = this.stations.filter((s) => s.type === 'money_desk' && !s.broken).length;
    const atms = this.stations.filter((s) => (s.type === 'lobby_atm' || s.type === 'floor_safe') && !s.broken).length;
    const activeBookkeepers = this.staff.filter((m) => m.role === 'launderer');
    const bookkeeperBoost = activeBookkeepers.reduce((acc, m) => acc + 95 + (m.level - 1) * 45, 0);
    const deskBonus = desks * 65 + atms * 55;
    const frontsBonus = this.ownedFronts.reduce((acc, id) => acc + (CITY_FRONTS_CATALOG[id]?.washBonusPerMin || 0), 0);
    const base = (this.hasResearch('bookkeeper') ? 160 : 55) + deskBonus + frontsBonus + (desks > 0 ? bookkeeperBoost : bookkeeperBoost * 0.4);
    return Math.round(base * (0.65 + this.cover / 100));
  }

  private recomputeEnvironmentStats() {
    const biz = BUSINESS_CATALOG[this.customization.businessId];
    const frontsCover = this.ownedFronts.reduce((sum, id) => sum + (CITY_FRONTS_CATALOG[id]?.coverBonus || 0), 0);
    let coverBase = 34 + biz.coverBonus + frontsCover;
    let appealBase = 12;
    let decoyTotal = 0;
    let purity = 0;

    for (const st of this.stations) {
      st.hydroBuffed = false;
      st.wateredBuff = false;
      st.heatShielded = false;
      st.purityBuff = false;
      st.poweredBuff = false;
    }

    const activeFront = this.customization.businessId;
    const activeLab = this.activeLabId;
    const envStations = this.stations.filter(
      (st) => (st.floor === 'front' ? st.propertyId === activeFront : st.propertyId === activeLab)
    );
    for (const st of envStations) {
      const def = STATION_CATALOG[st.type];
      const levelMult = 1 + (st.level - 1) * 0.25;
      if (!st.broken) {
        coverBase += def.coverBonus * levelMult;
        appealBase += def.appealBonus * levelMult;
        decoyTotal += def.decoyScore * levelMult;
        if (st.type === 'centrifuge') {
          purity += 30 * levelMult;
          for (const o of envStations) {
            if (o.floor === 'lab' && Math.hypot(o.gx - st.gx, o.gy - st.gy) <= 2.4) o.purityBuff = true;
          }
        }
        if (st.type === 'drying_rack') {
          purity += 15 * levelMult;
        }
        if (st.type === 'recipe_board') {
          purity += 10 * levelMult;
        }
        if (st.type === 'hydro_lamp' && !this.lockdown) {
          for (const o of envStations) {
            if (o.floor === 'lab' && isPlanter(o.type) && Math.hypot(o.gx - st.gx, o.gy - st.gy) <= 1.75) {
              o.hydroBuffed = true;
            }
          }
        }
        if (st.type === 'sprinkler' && !this.lockdown) {
          for (const o of envStations) {
            if (o.floor === 'lab' && isPlanter(o.type) && Math.hypot(o.gx - st.gx, o.gy - st.gy) <= 1.85) {
              o.wateredBuff = true;
            }
          }
        }
        if (st.type === 'generator' && !this.lockdown) {
          for (const o of envStations) {
            if (o.floor === 'lab' && o.uid !== st.uid && Math.hypot(o.gx - st.gx, o.gy - st.gy) <= 3.5) {
              o.poweredBuff = true;
            }
          }
        }
        if (st.type === 'air_scrubber' || st.type === 'decoy_wall' || st.type === 'grow_fan') {
          for (const o of envStations) {
            if (o.floor === 'lab' && o.uid !== st.uid && Math.hypot(o.gx - st.gx, o.gy - st.gy) <= 2.9) {
              o.heatShielded = true;
            }
          }
        }
      }
    }
    // Pet bonuses: Mochi the Calico adds Cover; owning businesses also bolsters cover
    if (this.ownedPets.includes('cat')) {
      coverBase += 14;
    }
    coverBase += Math.max(0, this.unlockedBusinesses.length - 1) * 4;

    if (this.hasResearch('franchise_menu')) {
      coverBase += 14;
      appealBase += 18;
    }
    this.purityBonusPct = Math.round(Math.min(120, purity));
    this.cover = Math.round(Math.max(10, Math.min(100, coverBase + decoyTotal * 0.18 - this.heat * 0.2)));
    this.appeal = Math.round(appealBase);
    this.reputation = Number(Math.max(1, Math.min(5, 1.8 + this.appeal / 38 + this.stats.tacosSold / 45)).toFixed(1));
  }

  public step(rawDt: number) {
    const dt = Math.min(rawDt, 0.05);
    this.clockSec += dt;

    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.levelUpBanner) {
      this.levelUpBanner.timer -= dt;
      if (this.levelUpBanner.timer <= 0) this.levelUpBanner = null;
    }

    this.updateToasts(dt);
    this.updateFloatingTexts(dt);
    this.updateParticles(dt);
    this.updateAmbientCars(dt);

    // Pause full shift progression when game is paused, speed=0, OR day summary modal is open!
    if (this.phase !== 'PLAYING' || this.speed === 0 || this.daySummary !== null) return;

    const simDt = dt * this.speed;
    if (this.launderCooldown > 0) this.launderCooldown = Math.max(0, this.launderCooldown - simDt);

    // Day/night cycle & shift-only timers pause while Store is Closed in Prep Mode!
    if (!this.prepMode) {
      this.dayTime += simDt / DAY_DURATION_SEC;
      if (this.dayTime >= 1) this.advanceDay();

      // Random events
      if (this.activeEvent) {
        this.activeEvent.timer -= simDt;
        if (this.activeEvent.timer <= 0) this.activeEvent = null;
      } else {
        this.eventCooldown -= simDt;
        if (this.eventCooldown <= 0) {
          this.triggerRandomEvent();
          this.eventCooldown = 58 + Math.random() * 35;
        }
      }

      // Special bulk contracts
      if (this.activeContract) {
        this.activeContract.remaining -= simDt;
        if (this.activeContract.remaining <= 0) {
          this.activeContract = null;
          this.contractCooldown = 36;
        }
      } else {
        this.contractCooldown -= simDt;
        if (this.contractCooldown <= 0) {
          this.spawnContract();
        }
      }

      // Weather cycle
      this.weatherTimer -= simDt;
      if (this.weatherTimer <= 0) {
        const options: WeatherType[] = ['sunny', 'breeze', 'rain', 'heatwave'];
        const filtered = options.filter((w) => w !== this.weather);
        this.weather = filtered[Math.floor(Math.random() * filtered.length)];
        this.weatherTimer = 46 + Math.random() * 24;
        if (this.customization.showReminders) {
          const wDesc: Record<WeatherType, string> = {
            sunny: 'Bright desert skies — normal pace!',
            breeze: 'Cool breeze venting lab Heat faster.',
            rain: 'Desert rain! Planters hydrate & Heat cools.',
            heatwave: 'Heatwave! Beds dry fast, drink tips +35%.',
          };
          this.pushToast(`Weather: ${this.weather.charAt(0).toUpperCase() + this.weather.slice(1)}`, wDesc[this.weather], 'info');
        }
      }

      // Passive business income from owned fronts on the Town Map
      this.passiveBizTimer -= simDt;
      if (this.passiveBizTimer <= 0) {
        this.passiveBizTimer = 10;
        const perMin = this.getPassiveIncomePerMin();
        if (perMin > 0) {
          const payout = Math.max(1, Math.round(perMin / 6));
          this.cleanCash += payout;
          this.dayLedger.cleanEarned += payout;
          this.stats.totalCleanEarned += payout;
        }
      }

      // Passive box drip from owned secondary secret labs
      this.passiveLabTimer -= simDt;
      if (this.passiveLabTimer <= 0) {
        this.passiveLabTimer = 20;
        for (const labId of this.ownedLabs) {
          const labDef = LAB_PROPERTY_CATALOG[labId];
          if (labDef && labDef.passiveBoxesPerMin > 0) {
            const produced = Math.max(1, Math.round((labDef.passiveBoxesPerMin * 20) / 60));
            this.inventory.vaultStash[labDef.tier] += produced;
          }
        }
      }

      // Burger Barn Drive-Thru passive tip bonus
      if (this.unlockedBusinesses.includes('burger')) {
        this.burgerTipTimer -= simDt;
        if (this.burgerTipTimer <= 0) {
          this.burgerTipTimer = 14;
          const tip = 18 + Math.floor(this.appeal * 0.2);
          this.cleanCash += tip;
          this.dayLedger.cleanEarned += tip;
          this.stats.totalCleanEarned += tip;
          if (this.viewMode === 'world' && this.floor === 'front' && this.customization.businessId === 'burger') {
            this.addFloatingText('front', 5.8, 7.2, `+$${tip} Drive-Thru`, '#F5C451', 0.9);
          }
        }
      }

      // Smart push reminders & tips (togglable in settings!)
      if (this.customization.showReminders) {
        this.reminderTimer -= simDt;
        if (this.reminderTimer <= 0) {
          this.reminderTimer = 22;
          this.pushSmartReminder();
        }
      }

      // Arcade & pinball passive coin tips
      const arcades = this.stations.filter((s) => (s.type === 'arcade_cabinet' || s.type === 'pinball_machine') && !s.broken).length;
      if (arcades > 0) {
        this.arcadeCoinTimer -= simDt;
        if (this.arcadeCoinTimer <= 0) {
          this.arcadeCoinTimer = 9;
          const coins = arcades * 8;
          this.cleanCash += coins;
          this.dayLedger.cleanEarned += coins;
          if (this.floor === 'front') {
            const arc = this.stations.find((s) => s.type === 'arcade_cabinet' || s.type === 'pinball_machine');
            if (arc) this.addFloatingText('front', arc.gx + 0.5, arc.gy, `+$${coins} coins`, '#A78BFA', 0.85);
          }
        }
      }

      // Churro the Pug passive snack-tip drops!
      if (this.ownedPets.includes('pug')) {
        this.pugTipTimer -= simDt;
        if (this.pugTipTimer <= 0) {
          this.pugTipTimer = 15;
          this.cleanCash += 3;
          this.dayLedger.cleanEarned += 3;
          this.stats.totalCleanEarned += 3;
          const pug = this.pets.find((p) => p.petId === 'pug');
          if (pug && this.viewMode === 'world' && this.floor === 'front') {
            this.addFloatingText('front', pug.x, pug.y - 0.4, '+$3 Pug Tip', '#F5C451', 0.8);
          }
        }
      }
    }

    // Living ambient particles (dust motes, jukebox notes, hydro glow specks)
    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0) {
      this.ambientTimer = 0.45;
      if (this.floor === 'front') {
        const juke = this.stations.find((s) => s.type === 'jukebox' && !s.broken);
        if (juke && Math.random() < 0.7 && !this.prepMode) {
          this.spawnParticle('front', juke.gx + 0.5, juke.gy + 0.15, (Math.random() - 0.5) * 0.25, -0.5, 0.08, '#F5C451', 1.2, 'note');
        }
      } else if (!this.lockdown && !this.prepMode) {
        const lamp = this.stations.find((s) => s.type === 'hydro_lamp' && !s.broken);
        if (lamp && Math.random() < 0.75) {
          this.spawnParticle('lab', lamp.gx + Math.random(), lamp.gy + Math.random(), (Math.random() - 0.5) * 0.15, -0.25, 0.06, '#FFE078', 1.3, 'dust');
        }
      }
    }

    const subSteps = this.speed >= 5 ? 2 : 1;
    const stepDt = simDt / subSteps;
    for (let s = 0; s < subSteps; s++) {
      this.updateStations(stepDt);

      // Dirty-to-clean auto laundering (paused while store is closed in Prep Mode)
      if (!this.prepMode && this.dirtyCash > 0.5 && this.cover >= 30) {
        const ratePerSec = this.getLaunderRatePerMin() / 60;
        const chunk = Math.min(this.dirtyCash, ratePerSec * stepDt);
        this.dirtyCash -= chunk;
        this.cleanCash += chunk;
        this.dayLedger.laundered += chunk;
      }

      this.updateStaff(stepDt);
      this.updatePets(stepDt);
      this.updateCustomerSpawning(stepDt);
      this.updateCustomers(stepDt);
      this.updateVanRuns(stepDt);
      this.updateInspections(stepDt);
    }

    const worth = this.getNetWorth();
    if (worth > this.stats.peakNetWorth) this.stats.peakNetWorth = worth;

    if (Math.floor(this.clockSec * 2) !== Math.floor((this.clockSec - dt) * 2)) {
      this.recomputeEnvironmentStats();
    }

    this.autosaveTimer -= dt;
    if (this.autosaveTimer <= 0) {
      this.autosaveTimer = 12;
      this.saveGame();
    }

    this.snapshotTimer -= dt;
    if (this.snapshotTimer <= 0) {
      this.snapshotTimer = 0.16;
      this.emitSnapshot();
    }
  }

  private spawnContract() {
    const avail: FizzTier[] = ['mint'];
    if (this.hasResearch('citrus_formula')) avail.push('citrus');
    if (this.hasResearch('grape_formula')) avail.push('grape');
    if (this.hasResearch('spice_formula')) avail.push('spice');
    const tier = avail[Math.floor(Math.random() * avail.length)];
    const qty = 2 + Math.min(4, Math.floor(this.level * 0.8));
    const unit = RECIPES[tier].wholesalePrice;
    this.activeContract = {
      id: makeId('ctr'),
      client: CONTRACT_CLIENTS[Math.floor(Math.random() * CONTRACT_CLIENTS.length)],
      tier,
      requiredBoxes: qty,
      bonusClean: Math.round(qty * unit * 0.45),
      bonusDirty: Math.round(qty * unit * 1.15),
      xpReward: 70 + qty * 18,
      remaining: 95,
      duration: 95,
    };
    this.pushToast('Bulk Order Offer', `${this.activeContract.client} wants ${qty} ${RECIPES[tier].shortName} boxes!`, 'info');
  }

  private advanceDay() {
    this.dayTime = 0;
    const prevDay = this.day;
    this.day += 1;

    let wages = 0;
    for (const m of this.staff) {
      wages += STAFF_CATALOG[m.role].wagePerDay;
      m.energy = Math.min(100, m.energy + 30);
      m.hunger = Math.min(100, m.hunger + 35);
      m.mood = Math.min(100, m.mood + 15);
    }
    let upkeep = 0;
    for (const s of this.stations) upkeep += STATION_CATALOG[s.type].upkeepPerDay;
    this.cleanCash = Math.max(0, this.cleanCash - (wages + upkeep));
    if (this.cover >= 60) this.heat = Math.max(0, this.heat - 8);
    this.addXp(65);

    this.daySummary = {
      day: prevDay,
      cleanEarned: Math.round(this.dayLedger.cleanEarned),
      dirtyEarned: Math.round(this.dayLedger.dirtyEarned),
      wagesPaid: wages,
      upkeepPaid: upkeep,
      laundered: Math.round(this.dayLedger.laundered),
    };
    this.dayLedger = { cleanEarned: 0, dirtyEarned: 0, laundered: 0 };
    soundEngine.playClaim();
    this.saveGame();
    this.emitSnapshot();
  }

  private triggerRandomEvent() {
    const events = [
      { id: 'lunch_rush', name: 'Lunch Rush', detail: 'Double diner traffic for 25s!', timer: 25 },
      { id: 'vip_wave', name: 'After-Hours VIPs', detail: 'Wealthy buyers pulling up!', timer: 26 },
      { id: 'tip_jar', name: 'Radio Shoutout', detail: 'Customers tip +50% on meals!', timer: 28 },
      { id: 'foggy_night', name: 'Desert Breeze', detail: 'Heat vents faster for 24s.', timer: 24 },
    ];
    const pick = events[Math.floor(Math.random() * events.length)];
    this.activeEvent = pick;
    this.pushToast(pick.name, pick.detail, 'info');
    if (pick.id === 'foggy_night') this.heat = Math.max(0, this.heat - 8);
  }

  private updateStations(dt: number) {
    const frontMult = this.hasResearch('turbo_fryers') ? 1.35 : 1;
    const labMult = this.hasResearch('hydro_sync') ? 1.3 : 1;
    const heatDamp = this.hasResearch('whisper_baffles') ? 0.65 : 1;
    const biz = BUSINESS_CATALOG[this.customization.businessId];
    let netHeatDelta = 0;

    for (const st of this.stations) {
      if (st.flashTimer > 0) st.flashTimer = Math.max(0, st.flashTimer - dt);
      if (st.pulseTimer > 0) st.pulseTimer = Math.max(0, st.pulseTimer - dt);

      const def = STATION_CATALOG[st.type];
      const levelMult = 1 + (st.level - 1) * 0.35;
      const powerMult = st.poweredBuff ? 1.25 : 1;
      const wearMult = st.poweredBuff ? 0.65 : 1;

      if (!st.broken) {
        if (!(st.floor === 'lab' && this.lockdown && def.heatPerSec > 0)) {
          const shieldedMult = st.heatShielded && def.heatPerSec > 0 ? 0.6 : 1;
          netHeatDelta += def.heatPerSec * (def.heatPerSec > 0 ? heatDamp * shieldedMult : levelMult);
        }
      }
      if (st.broken) continue;

      if (st.type === 'cargo_lift' && !this.lockdown && !this.prepMode) {
        const liftSpeed = this.hasResearch('dual_chute') ? 2 : 1;
        st.progress += (dt / def.cycleTime) * liftSpeed * levelMult;
        if (st.progress >= 1) {
          st.progress = 0;
          this.transferVaultToFront(1);
        }
      }

      if (st.type === 'taco_griddle' && !this.prepMode) {
        const isCurrent = st.propertyId === this.customization.businessId;
        const curFood = isCurrent ? this.inventory.tacos : (this.propertyStocks[st.propertyId as BusinessId]?.food ?? 0);
        if (curFood >= 32) continue;
        const noodleBoost = st.propertyId === 'noodle' ? 1.45 : 1;
        const workerBoost = st.activeWorkerId ? 1.5 : 0.45;
        st.progress += (dt / def.cycleTime) * workerBoost * levelMult * frontMult * noodleBoost;
        if (Math.random() < dt * 2.6 && isCurrent) {
          this.spawnParticle(st.floor, st.gx + 0.3 + Math.random() * 0.4, st.gy + 0.2, 0, -0.45, 0.08, '#F8F1E4', 0.9, 'puff');
        }
        if (st.progress >= 1) {
          st.progress = 0;
          if (isCurrent) {
            this.inventory.tacos += 1;
            this.propertyStocks[this.customization.businessId].food = this.inventory.tacos;
            this.addFloatingText(st.floor, st.gx + 0.5, st.gy, `+1 ${biz.foodLabel}`, '#E0803C', 0.85);
          } else if (st.propertyId in BUSINESS_CATALOG) {
            const p = st.propertyId as BusinessId;
            this.propertyStocks[p].food = Math.min(32, (this.propertyStocks[p].food || 0) + 1);
          }
          st.condition = Math.max(0, st.condition - 1.0);
          st.flashTimer = 0.1;
        }
      }

      if (st.type === 'horchata_bar' && !this.prepMode) {
        const isCurrent = st.propertyId === this.customization.businessId;
        const curDrink = isCurrent ? this.inventory.horchata : (this.propertyStocks[st.propertyId as BusinessId]?.drink ?? 0);
        if (curDrink >= 26) continue;
        const workerBoost = st.activeWorkerId ? 1.45 : 0.4;
        st.progress += (dt / def.cycleTime) * workerBoost * levelMult * frontMult;
        if (st.progress >= 1) {
          st.progress = 0;
          if (isCurrent) {
            this.inventory.horchata += 1;
            this.propertyStocks[this.customization.businessId].drink = this.inventory.horchata;
          } else if (st.propertyId in BUSINESS_CATALOG) {
            const p = st.propertyId as BusinessId;
            this.propertyStocks[p].drink = Math.min(26, (this.propertyStocks[p].drink || 0) + 1);
          }
          st.condition = Math.max(0, st.condition - 0.9);
          st.flashTimer = 0.1;
        }
      }

      if (st.floor === 'lab' && (this.lockdown || this.prepMode)) continue;

      if (isPlanter(st.type)) {
        // Deeper botanical needs: water & nutrients drain over time (+ weather & compost_bin & Sprout the Gecko!)
        const nearCompost = this.stations.some((o) => o.propertyId === st.propertyId && o.type === 'compost_bin' && !o.broken && Math.hypot(o.gx - st.gx, o.gy - st.gy) <= 2.1);
        const iceRelief = this.unlockedBusinesses.includes('icecream') ? 0.8 : 1;
        const geckoDryMult = this.ownedPets.includes('gecko') ? 0.7 : 1;
        const dryMult = (this.weather === 'heatwave' ? 1.45 : 1) * iceRelief * geckoDryMult;
        if (st.wateredBuff) {
          st.water = Math.min(100, st.water + dt * 14);
        } else {
          const rainHeal = this.weather === 'rain' ? 1.6 : 0;
          st.water = Math.max(0, Math.min(100, st.water - dt * 2.1 * dryMult + dt * rainHeal));
        }
        if (st.hydroBuffed || nearCompost) {
          st.nutrients = Math.min(100, st.nutrients + dt * (nearCompost ? 10 : 8));
        } else {
          st.nutrients = Math.max(0, st.nutrients - dt * 0.9);
        }

        if (st.outputCount < def.maxStorage) {
          const tier = planterTier(st.type);
          const hydroMult = st.hydroBuffed ? 1.55 : 1;
          const waterBuffMult = st.wateredBuff ? 1.35 : 1;
          const hydrationMult = st.water < 15 ? 0.2 : st.water < 40 ? 0.55 : 1;
          const nutrientMult = st.nutrients < 25 ? 0.65 : 1;
          const geckoYield = this.ownedPets.includes('gecko') ? 1.12 : 1;
          const workerBoost = st.activeWorkerId ? 1.5 : 0.65;
          const labWeatherMult =
            st.propertyId === 'zest_greenhouse' && (this.weather === 'sunny' || this.weather === 'heatwave') ? 1.45 :
            st.propertyId === 'frost_tunnel' && (this.weather === 'rain' || this.weather === 'breeze') ? 1.5 :
            st.propertyId === 'snooze_cellar' && (this.weather === 'breeze' || this.weather === 'rain') ? 1.4 :
            st.propertyId === 'ember_foundry' && this.weather === 'breeze' ? 1.4 : 1;
          st.progress += (dt / def.cycleTime) * workerBoost * hydroMult * waterBuffMult * hydrationMult * nutrientMult * levelMult * labMult * labWeatherMult * geckoYield;
          if (st.progress >= 1) {
            st.progress = 0;
            st.outputKind = itemFor('herb', tier);
            st.outputCount += 1;
            if (this.viewMode === 'world' && this.floor === 'lab' && st.propertyId === this.activeLabId) {
              this.spawnParticle(st.floor, st.gx + 0.5, st.gy + 0.3, 0, -0.4, 0.09, RECIPES[tier].glow, 0.9, 'bubble');
            }
          }
        }
      }

      if (st.type === 'fizz_extractor' && st.inputCount > 0 && st.outputCount < def.maxStorage) {
        const tier = tierFromItem(st.inputKind) || 'mint';
        const workerBoost = st.activeWorkerId ? 1.6 : 0.6;
        const labWeatherMult =
          st.propertyId === 'zest_greenhouse' && (this.weather === 'sunny' || this.weather === 'heatwave') ? 1.45 :
          st.propertyId === 'frost_tunnel' && (this.weather === 'rain' || this.weather === 'breeze') ? 1.5 :
          st.propertyId === 'snooze_cellar' && (this.weather === 'breeze' || this.weather === 'rain') ? 1.4 :
          st.propertyId === 'ember_foundry' && this.weather === 'breeze' ? 1.4 : 1;
        st.progress += (dt / def.cycleTime) * workerBoost * levelMult * labMult * powerMult * labWeatherMult;
        if (Math.random() < dt * 2.5 && this.viewMode === 'world' && this.floor === 'lab' && st.propertyId === this.activeLabId) {
          this.spawnParticle(st.floor, st.gx + 0.5, st.gy + 0.25, (Math.random() - 0.5) * 0.2, -0.5, 0.07, RECIPES[tier].glow, 0.85, 'bubble');
        }
        if (st.progress >= 1) {
          st.progress = 0;
          st.inputCount -= 1;
          if (st.inputCount === 0) st.inputKind = null;
          st.outputKind = itemFor('syrup', tier);
          st.outputCount += 1;
          st.condition = Math.max(0, st.condition - 1.5 * wearMult);
          st.flashTimer = 0.12;
          if (this.floor === 'lab' && st.propertyId === this.activeLabId) soundEngine.playFizzPop();
        }
      }

      if (st.type === 'carbonator_vat' && st.inputCount > 0 && st.outputCount < def.maxStorage) {
        const tier = tierFromItem(st.inputKind) || 'mint';
        const workerBoost = st.activeWorkerId ? 1.6 : 0.6;
        const labWeatherMult =
          st.propertyId === 'zest_greenhouse' && (this.weather === 'sunny' || this.weather === 'heatwave') ? 1.45 :
          st.propertyId === 'frost_tunnel' && (this.weather === 'rain' || this.weather === 'breeze') ? 1.5 :
          st.propertyId === 'snooze_cellar' && (this.weather === 'breeze' || this.weather === 'rain') ? 1.4 :
          st.propertyId === 'ember_foundry' && this.weather === 'breeze' ? 1.4 : 1;
        st.progress += (dt / def.cycleTime) * workerBoost * levelMult * labMult * powerMult * labWeatherMult;
        if (Math.random() < dt * 3.4 && this.viewMode === 'world' && this.floor === 'lab' && st.propertyId === this.activeLabId) {
          this.spawnParticle(st.floor, st.gx + 0.4 + Math.random() * 0.2, st.gy + 0.2, (Math.random() - 0.5) * 0.25, -0.6, 0.08, RECIPES[tier].color, 0.9, 'bubble');
        }
        if (st.progress >= 1) {
          st.progress = 0;
          st.inputCount -= 1;
          if (st.inputCount === 0) st.inputKind = null;
          st.outputKind = itemFor('keg', tier);
          st.outputCount += 1;
          st.condition = Math.max(0, st.condition - 1.8 * wearMult);
          st.flashTimer = 0.14;
          if (this.floor === 'lab' && st.propertyId === this.activeLabId) soundEngine.playFizzPop();
        }
      }

      if (st.type === 'packing_bench' && st.inputCount > 0 && st.outputCount < def.maxStorage) {
        const tier = tierFromItem(st.inputKind) || 'mint';
        const workerBoost = st.activeWorkerId ? 1.65 : 0.55;
        st.progress += (dt / def.cycleTime) * workerBoost * levelMult * labMult * powerMult;
        if (st.progress >= 1) {
          st.progress = 0;
          st.inputCount -= 1;
          if (st.inputCount === 0) st.inputKind = null;
          st.outputKind = itemFor('stash', tier);
          st.outputCount += 1;
          st.condition = Math.max(0, st.condition - 1.1 * wearMult);
          st.flashTimer = 0.1;
          if (this.hasResearch('dual_chute')) {
            this.depositToVault(tier, 1);
            st.outputCount -= 1;
            if (st.outputCount === 0) st.outputKind = null;
          }
        }
      }

      if (st.condition <= 0 && !st.broken && !def.required) {
        st.broken = true;
        this.pushToast('Gear Breakdown', `${def.name} needs repair!`, 'warn');
        this.spawnBurst(st.floor, st.gx + 0.5, st.gy + 0.4, '#E85D4A', 10, 'puff');
      }
    }

    if (this.activeEvent?.id === 'foggy_night') netHeatDelta -= 0.35;
    if (this.weather === 'rain') netHeatDelta -= (this.ownedLabs.includes('blaze_vault') || this.ownedLabs.includes('frost_tunnel')) ? 0.46 : 0.22;
    else if (this.weather === 'breeze') netHeatDelta -= (this.ownedLabs.includes('herb_bunker') || this.ownedLabs.includes('ember_foundry')) ? 0.28 : 0.12;
    if (this.unlockedBusinesses.includes('coffee')) netHeatDelta -= 0.22;
    if (this.ownedLabs.includes('frost_tunnel')) netHeatDelta -= 0.16;
    if (this.ownedPets.includes('corgi')) netHeatDelta -= 0.15;
    if (this.ownedLabs.length > 1) netHeatDelta -= (this.ownedLabs.length - 1) * 0.08;
    if (netHeatDelta > 0) {
      netHeatDelta *= this.getHeatGenMultiplier();
    }
    if (!this.prepMode) {
      this.heat = Math.max(0, Math.min(100, this.heat + netHeatDelta * dt));
    }
  }

  private depositToVault(tier: FizzTier, qty: number) {
    this.inventory.vaultStash[tier] += qty;
  }

  private transferVaultToFront(maxQty: number) {
    if (totalStashOf(this.inventory.frontStash) >= 5) return;
    const order: FizzTier[] = [this.preferredRecipe, 'spice', 'grape', 'citrus', 'mint'];
    let moved = 0;
    for (const tier of order) {
      if (moved >= maxQty) break;
      if (this.inventory.vaultStash[tier] > 0) {
        this.inventory.vaultStash[tier] -= 1;
        this.inventory.frontStash[tier] += 1;
        moved += 1;
        if (this.floor === 'front') {
          const hatch = this.stations.find((s) => s.type === 'dumbwaiter_front');
          if (hatch) {
            hatch.pulseTimer = 0.25;
            this.addFloatingText('front', hatch.gx + 0.5, hatch.gy, `+1 ${RECIPES[tier].shortName}`, RECIPES[tier].color, 0.85);
          }
        }
      }
    }
  }

  private updateStaff(dt: number) {
    for (const st of this.stations) st.activeWorkerId = null;

    const hasComfort = this.stations.some((s) => (s.type === 'ac_unit' || s.type === 'water_cooler' || s.type === 'sofa_lounge' || s.type === 'boombox') && !s.broken);

    for (const m of this.staff) {
      const myStations = this.stations.filter((s) => s.propertyId === m.propertyId);
      if (m.bubbleTimer > 0) {
        m.bubbleTimer -= dt;
        if (m.bubbleTimer <= 0) m.bubble = null;
      }

      // Passive hunger & morale drift (paused during Prep Mode; Biscuit the Corgi boosts recovery!)
      const corgiRecovery = this.ownedPets.includes('corgi') ? 1.3 : 1;
      if (m.state !== 'eating' && !this.prepMode) {
        m.hunger = Math.max(0, m.hunger - dt * 0.92);
      }
      if (m.hunger < 25 || m.energy < 25) {
        m.mood = Math.max(15, m.mood - dt * 1.4);
      } else if (hasComfort || this.ownedPets.includes('corgi')) {
        m.mood = Math.min(100, m.mood + dt * 0.9 * corgiRecovery);
      }

      if (m.state === 'resting') {
        m.actionTimer -= dt;
        m.energy = Math.min(100, m.energy + dt * 17 * corgiRecovery);
        m.mood = Math.min(100, m.mood + dt * 9 * corgiRecovery);
        if (m.actionTimer <= 0 || m.energy >= 95) {
          m.state = 'idle';
          m.taskLabel = 'Ready';
        }
        continue;
      }

      if (m.state === 'eating') {
        m.actionTimer -= dt;
        m.hunger = Math.min(100, m.hunger + dt * 26);
        m.energy = Math.min(100, m.energy + dt * 10);
        m.mood = Math.min(100, m.mood + dt * 10);
        if (m.actionTimer <= 0 || m.hunger >= 95) {
          m.state = 'idle';
          m.taskLabel = 'Ready';
        }
        continue;
      }

      if (m.hunger < 22 && !m.carrying) {
        const snack =
          this.stations.find((s) => (s.type === 'coffee_station' || s.type === 'mini_fridge') && !s.broken) ||
          this.stations.find((s) => s.type === 'taco_griddle' && !s.broken);
        if (snack) {
          m.floor = snack.floor;
          m.targetX = snack.gx + 0.5;
          m.targetY = Math.min(this.getFloorBounds(snack.floor).rows - 0.5, snack.gy + 0.95);
          m.state = 'walking';
          m.taskLabel = 'Getting snack';
          m.bubble = 'Snack';
          m.bubbleTimer = 1.8;
          this.moveStaffTowardTarget(m, dt);
          if (Math.hypot(m.x - m.targetX, m.y - m.targetY) < 0.32) {
            m.state = 'eating';
            m.actionTimer = 3.2;
          }
          continue;
        }
      }

      if (m.energy < 22 && !m.carrying) {
        const bench = this.stations.find((s) => s.type === 'break_bench');
        if (bench) {
          m.floor = 'lab';
          m.targetX = bench.gx + 0.5;
          m.targetY = bench.gy + 0.9;
          m.state = 'walking';
          m.taskLabel = 'Break';
          m.bubble = 'Break';
          m.bubbleTimer = 2;
        }
        this.moveStaffTowardTarget(m, dt);
        if (Math.hypot(m.x - m.targetX, m.y - m.targetY) < 0.28) {
          m.state = 'resting';
          m.actionTimer = 4.2;
        }
        continue;
      }

      if (m.role === 'fixer') {
        if (this.inspector && this.inspector.state !== 'leaving' && !this.inspector.charmed) {
          m.floor = 'front';
          m.targetX = this.inspector.x + 0.7;
          m.targetY = this.inspector.y + 0.2;
          m.taskLabel = 'Stalling';
          m.state = 'stalling';
          this.moveStaffTowardTarget(m, dt);
          if (Math.hypot(m.x - m.targetX, m.y - m.targetY) < 0.65) {
            this.inspector.suspicion = Math.max(0, this.inspector.suspicion - dt * 5.5);
            this.inspector.stalledBy = m.name;
            m.bubble = 'Small talk';
            m.bubbleTimer = 1;
          }
          continue;
        }
        const broken = myStations.find((s) => s.broken || s.condition < 45) || this.stations.find((s) => s.broken || s.condition < 45);
        if (broken) {
          m.floor = broken.floor;
          m.targetX = broken.gx + 0.5;
          m.targetY = Math.min(this.getFloorBounds(broken.floor).rows - 0.5, broken.gy + 1.0);
          m.taskLabel = `Fixing ${STATION_CATALOG[broken.type].shortName}`;
          m.state = 'repairing';
          this.moveStaffTowardTarget(m, dt);
          if (Math.hypot(m.x - m.targetX, m.y - m.targetY) < 0.45) {
            broken.condition = Math.min(100, broken.condition + dt * 38);
            if (broken.condition >= 100 && broken.broken) {
              broken.broken = false;
              soundEngine.playRepair();
              this.addFloatingText(broken.floor, broken.gx + 0.5, broken.gy, 'Fixed!', '#4CE0B3', 0.9);
            }
          }
          continue;
        }
      }

      if (m.role === 'cashier') {
        if (this.prepMode) {
          m.state = 'idle';
          m.taskLabel = 'Closed';
          continue;
        }
        const reg = myStations.find((s) => s.type === 'cash_register' && !s.broken);
        if (reg) {
          m.floor = 'front';
          m.targetX = reg.gx + 0.5;
          m.targetY = Math.max(0.6, reg.gy - 0.65);
          m.taskLabel = 'Counter';
          if (Math.hypot(m.x - m.targetX, m.y - m.targetY) > 0.22) {
            m.state = 'walking';
            this.moveStaffTowardTarget(m, dt);
          } else {
            m.state = 'working';
            reg.activeWorkerId = m.id;
            m.energy = Math.max(0, m.energy - dt * 1.1);
          }
        }
        continue;
      }

      if (m.role === 'cook') {
        if (this.prepMode) {
          m.state = 'idle';
          m.taskLabel = 'Closed';
          continue;
        }
        const griddle = myStations.find((s) => s.type === 'taco_griddle' && !s.broken);
        const horchata = myStations.find((s) => s.type === 'horchata_bar' && !s.broken);
        const bizStock = m.propertyId in BUSINESS_CATALOG ? this.propertyStocks[m.propertyId as BusinessId] : { food: this.inventory.tacos, drink: this.inventory.horchata };
        const chosen = bizStock.food <= bizStock.drink + 2 ? (griddle || horchata) : (horchata || griddle);
        if (chosen) {
          m.floor = 'front';
          m.targetX = chosen.gx + 0.5;
          m.targetY = chosen.gy + 1.02;
          m.taskLabel = STATION_CATALOG[chosen.type].shortName;
          if (Math.hypot(m.x - m.targetX, m.y - m.targetY) > 0.22) {
            m.state = 'walking';
            this.moveStaffTowardTarget(m, dt);
          } else {
            m.state = 'working';
            chosen.activeWorkerId = m.id;
            m.energy = Math.max(0, m.energy - dt * 1.2);
          }
        }
        continue;
      }

      if (m.role === 'chemist') {
        if (this.lockdown || this.prepMode) {
          m.state = 'idle';
          m.taskLabel = this.prepMode ? 'Prep Pause' : 'Standby';
          continue;
        }
        if (m.carrying) {
          const isHerb = m.carrying.startsWith('herb_');
          const destType: StationTypeId = isHerb ? 'fizz_extractor' : 'carbonator_vat';
          const dest = myStations.find(
            (s) => s.type === destType && !s.broken && s.inputCount < 5 && (!s.inputKind || s.inputKind === m.carrying)
          );
          if (dest) {
            m.targetX = dest.gx + 0.5;
            m.targetY = dest.gy + 1.02;
            m.taskLabel = `Load ${STATION_CATALOG[dest.type].shortName}`;
            m.state = 'walking';
            this.moveStaffTowardTarget(m, dt);
            if (Math.hypot(m.x - m.targetX, m.y - m.targetY) < 0.35) {
              dest.inputKind = m.carrying;
              dest.inputCount += 1;
              dest.pulseTimer = 0.2;
              m.carrying = null;
            }
          }
          continue;
        }

        const readyExt = myStations.find((s) => s.type === 'fizz_extractor' && s.outputCount > 0 && s.outputKind);
        const carbOpen = myStations.find((s) => s.type === 'carbonator_vat' && !s.broken && s.inputCount < 5);
        if (readyExt && carbOpen) {
          m.targetX = readyExt.gx + 0.5;
          m.targetY = readyExt.gy + 1.02;
          m.taskLabel = 'Haul syrup';
          m.state = 'walking';
          this.moveStaffTowardTarget(m, dt);
          if (Math.hypot(m.x - m.targetX, m.y - m.targetY) < 0.35) {
            m.carrying = readyExt.outputKind;
            readyExt.outputCount -= 1;
            if (readyExt.outputCount === 0) readyExt.outputKind = null;
          }
          continue;
        }

        // Water any dry plant bed before harvesting!
        const dryBed = myStations.find((s) => isPlanter(s.type) && !s.broken && s.water < 38);
        if (dryBed) {
          m.targetX = dryBed.gx + 0.5;
          m.targetY = dryBed.gy + 0.95;
          m.taskLabel = 'Watering';
          m.state = 'walking';
          this.moveStaffTowardTarget(m, dt);
          if (Math.hypot(m.x - m.targetX, m.y - m.targetY) < 0.35) {
            dryBed.water = Math.min(100, dryBed.water + 75);
            dryBed.pulseTimer = 0.22;
            m.bubble = 'Watering';
            m.bubbleTimer = 1.6;
            if (m.propertyId === this.activeLabId) {
              this.spawnBurst('lab', dryBed.gx + 0.5, dryBed.gy + 0.35, '#38BDF8', 5, 'drop');
            }
          }
          continue;
        }

        const readyBed = myStations.find((s) => isPlanter(s.type) && s.outputCount > 0 && s.outputKind);
        const extOpen = myStations.find((s) => s.type === 'fizz_extractor' && !s.broken && s.inputCount < 5);
        if (readyBed && extOpen) {
          m.targetX = readyBed.gx + 0.5;
          m.targetY = readyBed.gy + 0.95;
          m.taskLabel = 'Harvest';
          m.state = 'walking';
          this.moveStaffTowardTarget(m, dt);
          if (Math.hypot(m.x - m.targetX, m.y - m.targetY) < 0.35) {
            m.carrying = readyBed.outputKind;
            readyBed.outputCount -= 1;
            if (readyBed.outputCount === 0) readyBed.outputKind = null;
          }
          continue;
        }

        const workTarget =
          myStations.find((s) => (s.type === 'carbonator_vat' || s.type === 'fizz_extractor') && s.inputCount > 0 && !s.broken) ||
          myStations.find((s) => isPlanter(s.type) && !s.broken);
        if (workTarget) {
          m.targetX = workTarget.gx + 0.5;
          m.targetY = workTarget.gy + 0.98;
          m.taskLabel = STATION_CATALOG[workTarget.type].shortName;
          if (Math.hypot(m.x - m.targetX, m.y - m.targetY) > 0.25) {
            m.state = 'walking';
            this.moveStaffTowardTarget(m, dt);
          } else {
            m.state = 'working';
            workTarget.activeWorkerId = m.id;
            m.energy = Math.max(0, m.energy - dt * 1.1);
          }
        }
        continue;
      }

      if (m.role === 'packer') {
        if (this.lockdown || this.prepMode) {
          m.state = 'idle';
          m.taskLabel = this.prepMode ? 'Prep Pause' : 'Standby';
          continue;
        }
        if (m.carrying) {
          if (m.carrying.startsWith('keg_')) {
            const bench = myStations.find((s) => s.type === 'packing_bench' && !s.broken && s.inputCount < 5);
            if (bench) {
              m.targetX = bench.gx + 0.5;
              m.targetY = bench.gy + 0.98;
              m.taskLabel = 'Boxing';
              m.state = 'walking';
              this.moveStaffTowardTarget(m, dt);
              if (Math.hypot(m.x - m.targetX, m.y - m.targetY) < 0.35) {
                bench.inputKind = m.carrying;
                bench.inputCount += 1;
                bench.pulseTimer = 0.2;
                m.carrying = null;
              }
            }
          } else if (m.carrying.startsWith('stash_')) {
            const tier = tierFromItem(m.carrying) || 'mint';
            const vault = myStations.find((s) => s.type === 'vault_shelf');
            if (vault) {
              m.targetX = vault.gx + 0.5;
              m.targetY = vault.gy + 0.9;
              m.taskLabel = 'To vault';
              m.state = 'walking';
              this.moveStaffTowardTarget(m, dt);
              if (Math.hypot(m.x - m.targetX, m.y - m.targetY) < 0.35) {
                this.depositToVault(tier, 1);
                vault.pulseTimer = 0.22;
                m.carrying = null;
              }
            } else {
              this.depositToVault(tier, 1);
              m.carrying = null;
            }
          }
          continue;
        }

        const packed = myStations.find((s) => s.type === 'packing_bench' && s.outputCount > 0 && s.outputKind);
        if (packed) {
          m.targetX = packed.gx + 0.5;
          m.targetY = packed.gy + 0.98;
          m.taskLabel = 'Pickup box';
          m.state = 'walking';
          this.moveStaffTowardTarget(m, dt);
          if (Math.hypot(m.x - m.targetX, m.y - m.targetY) < 0.35) {
            m.carrying = packed.outputKind;
            packed.outputCount -= 1;
            if (packed.outputCount === 0) packed.outputKind = null;
          }
          continue;
        }

        const kegReady = myStations.find((s) => s.type === 'carbonator_vat' && s.outputCount > 0 && s.outputKind);
        const benchOpen = myStations.find((s) => s.type === 'packing_bench' && !s.broken && s.inputCount < 5);
        if (kegReady && benchOpen) {
          m.targetX = kegReady.gx + 0.5;
          m.targetY = kegReady.gy + 1.02;
          m.taskLabel = 'Haul keg';
          m.state = 'walking';
          this.moveStaffTowardTarget(m, dt);
          if (Math.hypot(m.x - m.targetX, m.y - m.targetY) < 0.35) {
            m.carrying = kegReady.outputKind;
            kegReady.outputCount -= 1;
            if (kegReady.outputCount === 0) kegReady.outputKind = null;
          }
          continue;
        }

        const benchWork = myStations.find((s) => s.type === 'packing_bench' && s.inputCount > 0 && !s.broken);
        if (benchWork) {
          m.targetX = benchWork.gx + 0.5;
          m.targetY = benchWork.gy + 0.98;
          m.taskLabel = 'Packing';
          if (Math.hypot(m.x - m.targetX, m.y - m.targetY) > 0.25) {
            m.state = 'walking';
            this.moveStaffTowardTarget(m, dt);
          } else {
            m.state = 'working';
            benchWork.activeWorkerId = m.id;
            m.energy = Math.max(0, m.energy - dt * 1.1);
          }
        }
        continue;
      }

      if (m.role === 'driver') {
        if (this.lockdown || this.prepMode) {
          m.state = 'idle';
          m.taskLabel = this.prepMode ? 'Prep Pause' : 'Standby';
          continue;
        }
        const vault = myStations.find((s) => s.type === 'vault_shelf') || this.stations.find((s) => s.type === 'vault_shelf');
        if (vault) {
          m.floor = 'lab';
          m.targetX = vault.gx + 0.5;
          m.targetY = Math.min(this.getFloorBounds('lab').rows - 0.5, vault.gy + 0.95);
          if (Math.hypot(m.x - m.targetX, m.y - m.targetY) > 0.3) {
            m.state = 'walking';
            m.taskLabel = 'To vault';
            this.moveStaffTowardTarget(m, dt);
          } else {
            m.state = 'working';
            m.taskLabel = this.vanRuns.length >= 2 ? 'Fleet out' : 'Staging drops';
            m.energy = Math.max(0, m.energy - dt * 0.75);
            // Auto-dispatch a wholesale run whenever Vault has enough stock!
            if (this.vanRuns.length < 2) {
              const tier = (['spice', 'grape', 'citrus', 'mint'] as FizzTier[]).find(
                (t) => this.inventory.vaultStash[t] >= 2
              );
              if (tier) {
                const routeId = this.inventory.vaultStash[tier] >= 3 ? 'night_arcade' : 'corner_mart';
                const route = VAN_ROUTES.find((r) => r.id === routeId)!;
                this.inventory.vaultStash[tier] -= route.minBoxes;
                const mult = RECIPES[tier].wholesalePrice / RECIPES.mint.wholesalePrice;
                const purityMult = 1 + this.purityBonusPct / 100;
                const payout = Math.round(route.minBoxes * route.payoutPerBox * mult * purityMult);
                this.vanRuns.push({
                  id: makeId('van'),
                  routeId: route.id,
                  tier,
                  boxes: route.minBoxes,
                  elapsed: 0,
                  duration: Math.max(14, route.durationSec - (m.level - 1) * 4),
                  payout,
                  heatGain: route.heatGain,
                  riskPercent: Math.max(4, route.riskPercent - (m.level - 1) * 3),
                  autoByDriver: true,
                });
                m.bubble = 'Delivering!';
                m.bubbleTimer = 2.4;
                soundEngine.playVanHorn();
                this.pushToast('Auto Delivery', `${m.name} dispatched ${route.minBoxes} ${RECIPES[tier].shortName} to ${route.name}.`, 'info');
              }
            }
          }
        }
        continue;
      }

      if (m.role === 'launderer') {
        if (this.prepMode) {
          m.state = 'idle';
          m.taskLabel = 'Prep Pause';
          continue;
        }
        const desk = myStations.find((s) => s.type === 'money_desk' && !s.broken) || this.stations.find((s) => s.type === 'money_desk' && !s.broken);
        if (desk) {
          m.floor = 'lab';
          m.targetX = desk.gx + 0.5;
          m.targetY = Math.min(this.getFloorBounds('lab').rows - 0.5, desk.gy + 0.92);
          if (Math.hypot(m.x - m.targetX, m.y - m.targetY) > 0.28) {
            m.state = 'walking';
            m.taskLabel = 'To ledger';
            this.moveStaffTowardTarget(m, dt);
          } else {
            m.state = 'working';
            desk.activeWorkerId = m.id;
            m.taskLabel = this.dirtyCash >= 5 ? 'Washing $' : 'Balancing';
            m.energy = Math.max(0, m.energy - dt * 0.8);
            if (this.dirtyCash >= 15 && Math.random() < dt * 0.28) {
              m.bubble = 'Washing $';
              m.bubbleTimer = 1.6;
            }
          }
        } else {
          m.state = 'idle';
          m.taskLabel = 'Need Desk';
        }
      }
    }
  }

  private moveStaffTowardTarget(m: StaffMember, dt: number) {
    const def = STAFF_CATALOG[m.role];
    const moraleMult = m.hunger < 25 || m.mood < 35 ? 0.72 : 1;
    const speed = def.speed * (1 + (m.level - 1) * 0.22) * moraleMult;
    const dx = m.targetX - m.x;
    const dy = m.targetY - m.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.05) {
      const step = Math.min(dist, speed * dt);
      m.x += (dx / dist) * step;
      m.y += (dy / dist) * step;
      m.facing = dx >= 0 ? 1 : -1;
      m.walkPhase += dt * 9;
      if (Math.random() < dt * 2.5) {
        this.spawnParticle(m.floor, m.x, m.y + 0.16, 0, -0.1, 0.05, 'rgba(200,190,170,0.6)', 0.45, 'dust');
      }
    }
  }

  private updateCustomerSpawning(dt: number) {
    if (this.prepMode) return;
    this.spawnCustomerTimer -= dt;
    if (this.spawnCustomerTimer <= 0 && this.customers.length < 13) {
      const rushMult = this.activeEvent?.id === 'lunch_rush' ? 0.55 : 1;
      const baseRate = Math.max(2.3, 5.8 - this.appeal / 26);
      this.spawnCustomerTimer = baseRate * rushMult * (0.8 + Math.random() * 0.4);

      const sushiVipBonus = (this.unlockedBusinesses.includes('sushi') ? 0.16 : 0) + (this.unlockedBusinesses.includes('steakhouse') ? 0.14 : 0);
      const vipChance = (this.activeEvent?.id === 'vip_wave' ? 0.58 : this.dayTime > 0.55 ? 0.36 : 0.28) + sushiVipBonus;
      const roll = Math.random();
      const kind: Customer['kind'] = roll < vipChance ? 'vip' : roll < vipChance + 0.08 ? 'critic' : 'regular';
      this.spawnCustomer(kind, false);
    }
  }

  private spawnCustomer(kind: Customer['kind'], immediate = false) {
    const reg = this.stations.find((s) => s.propertyId === this.customization.businessId && s.type === 'cash_register');
    const biz = BUSINESS_CATALOG[this.customization.businessId];
    const qX = reg ? reg.gx + 0.5 : 7.5;
    const qY = reg ? reg.gy + 1.15 : 2.3;
    const tiers: FizzTier[] = ['mint'];
    if (this.hasResearch('citrus_formula')) tiers.push('citrus');
    if (this.hasResearch('grape_formula')) tiers.push('grape');
    if (this.hasResearch('spice_formula')) tiers.push('spice');
    const wantTier = kind === 'vip' ? (tiers.includes(this.preferredRecipe) ? this.preferredRecipe : tiers[tiers.length - 1]) : null;
    const orderItem = biz.menuItems[Math.floor(Math.random() * biz.menuItems.length)] || biz.foodLabel;

    this.customers.push({
      id: makeId('cust'),
      name: CUSTOMER_NAMES[Math.floor(Math.random() * CUSTOMER_NAMES.length)],
      kind,
      x: immediate ? qX + (Math.random() - 0.5) * 2.2 : 5.2 + Math.random() * 1.4,
      y: immediate ? qY + 1.9 + Math.random() * 1.2 : 8.4,
      targetX: qX,
      targetY: qY,
      state: 'entering',
      wantHorchata: Math.random() < 0.55,
      orderItem,
      fizzTier: wantTier,
      patience: 100,
      maxPatience: kind === 'critic' ? 82 : 100,
      orderTimer: 0,
      eatTimer: 0,
      seatStationId: null,
      queueIndex: 0,
      coatColor: kind === 'vip' ? '#2B2118' : kind === 'critic' ? '#7B3452' : COAT_COLORS[Math.floor(Math.random() * COAT_COLORS.length)],
      hairColor: HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)],
      skinColor: SKIN_COLORS[Math.floor(Math.random() * SKIN_COLORS.length)],
      walkPhase: Math.random() * 6,
      satisfied: true,
      carColor: null,
      bubble: kind === 'vip' ? 'VIP' : kind === 'critic' ? 'Critic' : null,
    });
  }

  private updateCustomers(dt: number) {
    if (this.prepMode) {
      this.customers = [];
      return;
    }
    const reg = this.stations.find((s) => s.propertyId === this.customization.businessId && s.type === 'cash_register' && !s.broken);
    const hasPatienceBoost = this.stations.some((s) => s.propertyId === this.customization.businessId && (s.type === 'jukebox' || s.type === 'arcade_cabinet') && !s.broken);
    const bakeryPatience = (this.unlockedBusinesses.includes('bakery') ? 0.75 : 1) * (this.ownedPets.includes('pug') ? 0.86 : 1);
    const queuers = this.customers.filter((c) => c.state === 'queuing' || c.state === 'ordering');

    for (let i = this.customers.length - 1; i >= 0; i--) {
      const c = this.customers[i];
      if (c.state === 'entering') {
        const qIdx = queuers.length;
        c.targetX = reg ? reg.gx + 0.5 : 7.5;
        c.targetY = reg ? Math.min(7.1, reg.gy + 1.1 + qIdx * 0.56) : 3.6;
        if (this.moveCustomer(c, dt, 2.4)) c.state = 'queuing';
      } else if (c.state === 'queuing') {
        const idx = queuers.indexOf(c);
        c.targetX = reg ? reg.gx + 0.5 : 7.5;
        c.targetY = reg ? Math.min(7.1, reg.gy + 1.1 + Math.max(0, idx) * 0.55) : 3.6;
        this.moveCustomer(c, dt, 1.95);
        c.patience -= dt * (hasPatienceBoost ? 1.9 : 3.0) * bakeryPatience;
        if (idx === 0 && reg) {
          c.state = 'ordering';
          c.orderTimer = 0;
        }
        if (c.patience <= 0) {
          c.state = 'leaving';
          c.targetX = 5.5;
          c.targetY = 8.9;
          this.stats.customersLost += 1;
        }
      } else if (c.state === 'ordering') {
        c.orderTimer += dt * (reg && reg.activeWorkerId ? 1.2 : 0.45);
        c.patience -= dt * 1.2 * bakeryPatience;
        if (c.orderTimer >= 1.4) this.completeCustomerOrder(c);
        else if (c.patience <= 0) {
          c.state = 'leaving';
          c.targetX = 5.5;
          c.targetY = 8.9;
          this.stats.customersLost += 1;
        }
      } else if (c.state === 'eating') {
        const seat = this.stations.find((s) => s.uid === c.seatStationId);
        if (seat) {
          c.targetX = seat.gx + 0.5;
          c.targetY = seat.gy + 0.48;
          this.moveCustomer(c, dt, 2.2);
        }
        c.eatTimer -= dt;
        if (c.eatTimer <= 0) {
          if (seat) seat.seatedCustomerId = null;
          const biz = BUSINESS_CATALOG[this.customization.businessId];
          const waffleNight = this.unlockedBusinesses.includes('waffle') && this.dayTime > 0.58 ? 1.35 : 1;
          const tip = Math.round((c.kind === 'critic' ? 14 : 6) * biz.priceMult * (this.hasResearch('franchise_menu') ? 1.4 : 1) * (this.activeEvent?.id === 'tip_jar' ? 1.5 : 1) * waffleNight);
          this.cleanCash += tip;
          this.dayLedger.cleanEarned += tip;
          this.stats.totalCleanEarned += tip;
          this.heat = Math.max(0, this.heat - 0.8);
          this.addFloatingText('front', c.x, c.y - 0.5, `+$${tip} tip`, '#4CE0B3', 0.85);
          c.state = 'leaving';
          c.targetX = 5.5;
          c.targetY = 8.9;
        }
      } else if (c.state === 'leaving') {
        if (this.moveCustomer(c, dt, 2.4)) this.customers.splice(i, 1);
      }
    }
  }

  private moveCustomer(c: Customer, dt: number, speed: number): boolean {
    const dx = c.targetX - c.x;
    const dy = c.targetY - c.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.14) return true;
    const step = Math.min(dist, speed * dt);
    c.x += (dx / dist) * step;
    c.y += (dy / dist) * step;
    c.walkPhase += dt * 8;
    return false;
  }

  private completeCustomerOrder(c: Customer) {
    const biz = BUSINESS_CATALOG[this.customization.businessId];
    const parakeetMult = this.ownedPets.includes('parakeet') ? 1.15 : 1;
    const menuMult = biz.priceMult * (this.hasResearch('franchise_menu') ? 1.4 : 1) * parakeetMult;
    const purityMult = 1 + this.purityBonusPct / 100;

    if (c.kind === 'vip' && c.fizzTier) {
      let soldTier: FizzTier | null = this.inventory.frontStash[c.fizzTier] > 0 ? c.fizzTier : null;
      if (!soldTier) {
        soldTier = (['spice', 'grape', 'citrus', 'mint'] as FizzTier[]).find((t) => this.inventory.frontStash[t] > 0) || null;
      }
      if (soldTier) {
        this.inventory.frontStash[soldTier] -= 1;
        const riskReward = this.getHeatRewardMultiplier();
        const price = Math.round(RECIPES[soldTier].retailPrice * purityMult * parakeetMult * riskReward);
        this.dirtyCash += price;
        this.dayLedger.dirtyEarned += price;
        this.stats.totalDirtyEarned += price;
        this.stats.vipSales += 1;
        this.addXp(24);
        const heatMult = (this.cover >= 70 ? 0.6 : 1.1) * this.getHeatGenMultiplier();
        this.heat = Math.min(100, this.heat + RECIPES[soldTier].heatPerSale * heatMult);
        this.addFloatingText('front', c.x, c.y - 0.6, `+$${price} ${RECIPES[soldTier].shortName}`, '#F2B84B', 1.1);
        this.spawnBurst('front', c.x, c.y - 0.2, RECIPES[soldTier].color, 10, 'spark');
        soundEngine.playVipSell();
        c.bubble = 'Sweet!';
        c.state = 'leaving';
        c.targetX = 5.5;
        c.targetY = 8.9;
        return;
      }
    }

    if (this.inventory.tacos > 0) {
      this.inventory.tacos -= 1;
      const tipBoost =
        (this.stations.some((s) => s.type === 'tip_stand' && !s.broken) ? 1.15 : 1) *
        (this.stations.some((s) => s.type === 'espresso_bar' && !s.broken) ? 1.18 : 1) *
        (this.unlockedBusinesses.includes('steakhouse') ? 1.45 : 1);
      const heatHustleMult = 1 + (this.getHeatRewardMultiplier() - 1) * 0.55;
      let total = Math.round(14 * menuMult * tipBoost * heatHustleMult);
      this.stats.tacosSold += 1;
      this.addXp(10);
      if (c.wantHorchata && this.inventory.horchata > 0) {
        this.inventory.horchata -= 1;
        const drinkMult = (this.weather === 'heatwave' ? 1.35 : 1) * (this.unlockedBusinesses.includes('icecream') ? 1.3 : 1);
        total += Math.round(9 * menuMult * drinkMult * heatHustleMult);
        this.stats.horchataSold += 1;
      }
      if (c.kind === 'critic') {
        total += 18;
        this.heat = Math.max(0, this.heat - 3.8);
        this.addXp(16);
        this.pushToast('Critic Loved It', `Great review for ${this.customization.customName}!`, 'good');
      } else {
        this.heat = Math.max(0, this.heat - 1.1);
      }
      this.cleanCash += total;
      this.dayLedger.cleanEarned += total;
      this.stats.totalCleanEarned += total;
      this.addFloatingText('front', c.x, c.y - 0.55, `+$${total} ${c.orderItem}`, '#2E9E76', 0.95);
      this.spawnBurst('front', c.x, c.y - 0.2, '#4CE0B3', 6, 'spark');
      soundEngine.playSell();

      const openBooth = this.stations.find((s) => s.propertyId === this.customization.businessId && s.type === 'diner_booth' && !s.seatedCustomerId && !s.broken);
      if (openBooth && Math.random() < 0.78) {
        openBooth.seatedCustomerId = c.id;
        c.seatStationId = openBooth.uid;
        c.state = 'eating';
        c.eatTimer = 5.8;
        c.bubble = 'Yum!';
      } else {
        c.state = 'leaving';
        c.targetX = 5.5;
        c.targetY = 8.9;
      }
    } else {
      c.bubble = 'Sold out!';
      this.stats.customersLost += 1;
      c.state = 'leaving';
      c.targetX = 5.5;
      c.targetY = 8.9;
    }
  }

  private updateVanRuns(dt: number) {
    for (let i = this.vanRuns.length - 1; i >= 0; i--) {
      const run = this.vanRuns[i];
      run.elapsed += dt;
      if (run.elapsed >= run.duration) {
        const route = VAN_ROUTES.find((r) => r.id === run.routeId);
        const caughtChance = (run.riskPercent / 100) * (this.heat > 65 ? 1.4 : 0.7);
        if (Math.random() < caughtChance) {
          const reduced = Math.round(run.payout * 0.45 * this.getHeatRewardMultiplier());
          this.dirtyCash += reduced;
          this.heat = Math.min(100, this.heat + (run.heatGain + 8) * this.getHeatGenMultiplier());
          this.pushToast('Close Call Drop', `Checkpoint near ${route?.name || 'drop'}. Kept $${reduced}.`, 'warn');
          soundEngine.playSiren();
        } else {
          const finalPayout = Math.round(run.payout * this.getHeatRewardMultiplier());
          this.dirtyCash += finalPayout;
          this.dayLedger.dirtyEarned += finalPayout;
          this.stats.totalDirtyEarned += finalPayout;
          this.stats.vanRunsCompleted += 1;
          this.addXp(45);
          this.heat = Math.min(100, this.heat + run.heatGain * this.getHeatGenMultiplier());
          this.pushToast('Drop Complete', `${route?.name || 'Van'} returned with $${finalPayout}!`, 'good');
          soundEngine.playVipSell();
        }
        this.vanRuns.splice(i, 1);
      }
    }
  }

  private updateInspections(dt: number) {
    if (this.prepMode) return;
    const camCount = this.stations.filter((s) => s.type === 'security_cam' && !s.broken).length;
    const camDamp = Math.max(0.45, 1 - camCount * 0.2);

    if (this.inspector) {
      const insp = this.inspector;
      if (insp.state === 'arriving') {
        const dx = 6.5 - insp.x;
        const dy = 4.6 - insp.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.15) {
          insp.x += (dx / dist) * 1.9 * dt;
          insp.y += (dy / dist) * 1.9 * dt;
          insp.walkPhase += dt * 7;
        } else {
          insp.state = 'scanning_front';
          insp.message = insp.kind === 'police' ? 'Routine checkup.' : 'Health inspection time!';
        }
      } else if (insp.state === 'scanning_front') {
        insp.timer += dt;
        insp.x = 6.0 + Math.sin(insp.timer * 0.9) * 2.2;
        insp.walkPhase += dt * 3;
        const coverFactor = this.cover >= 70 ? 0.48 : this.cover >= 45 ? 1.0 : 1.75;
        const noiseFactor = this.lockdown ? 0.22 : 1.05;
        const playbookFactor = this.hasResearch('bribe_playbook') ? 0.7 : 1;
        const weatherBreezeFactor = this.weather === 'breeze' ? 0.72 : 1;
        const safetyDamp = this.stations.some((s) => s.type === 'safety_station' && !s.broken) ? 0.88 : 1;
        const pizzaCover = this.unlockedBusinesses.includes('pizza') ? 0.82 : 1;
        const catCalm = this.ownedPets.includes('cat') ? 0.85 : 1;
        insp.suspicion = Math.min(100, insp.suspicion + (this.heat / 24) * coverFactor * noiseFactor * playbookFactor * camDamp * weatherBreezeFactor * safetyDamp * pizzaCover * catCalm * dt * 2.3);
        if (insp.suspicion >= 100) this.resolveInspection(false, 'Exposed the secret lab behind the freezer!');
        else if (insp.timer >= insp.maxTimer) this.resolveInspection(true, 'Clean report. Carry on!');
      } else if (insp.state === 'leaving') {
        insp.y += dt * 2.2;
        insp.walkPhase += dt * 7;
        if (insp.y > 9.1) this.inspector = null;
      }
      return;
    }

    this.inspectionCooldown -= dt * (this.heat > 60 ? 1.7 : this.heat > 35 ? 1.15 : 0.65);
    if (this.inspectionCooldown <= 0 && (this.heat >= 24 || this.day >= 2)) {
      const kind: Inspector['kind'] = this.heat >= 58 ? 'police' : 'health';
      this.inspector = {
        id: makeId('insp'),
        kind,
        name: kind === 'police' ? 'Sgt. Morales' : 'Inspector Vega',
        x: 5.5,
        y: 8.6,
        floor: 'front',
        state: 'arriving',
        suspicion: Math.round((12 + this.heat * 0.3) * camDamp),
        timer: 0,
        maxTimer: kind === 'police' ? 24 : 20,
        charmed: false,
        bribed: false,
        stalledBy: null,
        walkPhase: 0,
        message: 'Pulling up out front!',
      };
      this.inspectionCooldown = Math.max(60, 112 - this.heat * 0.45);
      soundEngine.playSiren();
      this.triggerShake(0.28, 4.5);
      this.pushToast(kind === 'police' ? 'Police Cruiser Outside' : 'Health Inspector Here', 'Tap them or hit Code Taco!', 'bad');
      if (this.floor === 'front') this.selectedStationId = '__inspector__';
      this.emitSnapshot();
    }
  }

  private resolveInspection(passed: boolean, reason: string) {
    if (!this.inspector) return;
    this.inspector.state = 'leaving';
    this.inspector.message = reason;
    if (this.selectedStationId === '__inspector__') this.selectedStationId = null;
    if (passed) {
      this.stats.inspectionsPassed += 1;
      this.addXp(65);
      this.heat = Math.max(0, this.heat - 18);
      this.cover = Math.min(100, this.cover + 5);
      soundEngine.playClaim();
      this.pushToast('Audit Passed', reason, 'good');
    } else {
      const fine = Math.round(350 + this.day * 90 + this.heat * 4);
      this.stats.finesPaid += fine;
      this.triggerShake(0.55, 10);
      soundEngine.playRaid();
      if (this.cleanCash >= fine) {
        this.cleanCash -= fine;
        this.heat = Math.max(15, this.heat - 32);
        this.pushToast('Heavy Fine!', `Paid $${fine} to stay open.`, 'bad');
      } else {
        this.phase = 'GAME_OVER';
        this.gameOverReason = `${reason} Couldn't cover the $${fine} city fine.`;
        this.speed = 0;
      }
    }
    this.saveGame();
    this.emitSnapshot();
  }

  public triggerShake(duration: number, power: number) {
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakePower = Math.max(this.shakePower, power);
  }

  private updateAmbientCars(dt: number) {
    this.spawnCarTimer -= dt;
    if (this.spawnCarTimer <= 0 && this.cars.length < 8) {
      this.spawnCarTimer = 2.2 + Math.random() * 2.2;
      const lane: 0 | 1 = Math.random() < 0.5 ? 0 : 1;
      this.cars.push({
        id: makeId('car'),
        x: lane === 0 ? -2.8 : MAX_GRID_COLS + 2.8,
        lane,
        speed: 2.1 + Math.random() * 1.5,
        color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)],
        length: 1.65 + Math.random() * 0.3,
      });
    }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const car = this.cars[i];
      if (car.parkedSlot !== undefined) continue;
      car.x += (car.lane === 0 ? 1 : -1) * car.speed * dt;
      if (car.x < -4 || car.x > MAX_GRID_COLS + 4) this.cars.splice(i, 1);
    }
  }

  private addFloatingText(floor: FloorId, x: number, y: number, text: string, color: string, scale = 1) {
    this.floatingTexts.push({ id: makeId('ft'), floor, x, y, text, color, life: 1.15, maxLife: 1.15, scale });
  }

  private updateFloatingTexts(dt: number) {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= dt * 0.72;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private spawnParticle(floor: FloorId, x: number, y: number, vx: number, vy: number, size: number, color: string, maxLife: number, kind: Particle['kind']) {
    if (this.particles.length > 180) return;
    this.particles.push({ floor, x, y, vx, vy, size, color, alpha: 1, life: maxLife, maxLife, kind });
  }

  private spawnBurst(floor: FloorId, x: number, y: number, color: string, count: number, kind: Particle['kind']) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 0.6 + Math.random() * 1.1;
      this.spawnParticle(floor, x, y, Math.cos(angle) * spd, Math.sin(angle) * spd - 0.3, 0.08 + Math.random() * 0.05, color, 0.5 + Math.random() * 0.35, kind);
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      p.alpha = Math.max(0, p.life / p.maxLife);
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  public pushToast(title: string, detail: string, tone: ToastNotice['tone']) {
    this.toasts.unshift({ id: makeId('t'), title, detail, tone, life: 4.0 });
    if (this.toasts.length > 3) this.toasts.pop();
  }

  private updateToasts(dt: number) {
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      this.toasts[i].life -= dt;
      if (this.toasts[i].life <= 0) this.toasts.splice(i, 1);
    }
  }

  private pushSmartReminder() {
    const dryPlants = this.stations.filter((s) => isPlanter(s.type) && s.water < 35).length;
    const hungryStaff = this.staff.filter((m) => m.hunger < 30).length;
    const tiredStaff = this.staff.filter((m) => m.energy < 28).length;
    const vaultTotal = totalStashOf(this.inventory.vaultStash);

    if (dryPlants > 0) {
      this.pushToast('Water Your Herbs!', `${dryPlants} Herb bed${dryPlants > 1 ? 's are' : ' is'} dry — tap Water All in the lab!`, 'warn');
      return;
    }
    if (this.inventory.tacos <= 2) {
      this.pushToast('Kitchen Running Low', 'Tap the Griddle or hire a Line Cook so guests stay happy.', 'warn');
      return;
    }
    if (hungryStaff > 0 || tiredStaff > 0) {
      this.pushToast('Crew Needs Care', 'Feed or rest tired workers in the Crew drawer.', 'warn');
      return;
    }
    if (this.heat >= 62) {
      this.pushToast('Heat Rising!', 'Toggle Code Taco or add Hush Scrubbers downstairs.', 'bad');
      return;
    }
    if (vaultTotal >= 5 && this.vanRuns.length === 0) {
      this.pushToast('Boxes Ready!', 'Open Drops or hire a Van Driver to deliver your Herb.', 'info');
      return;
    }
    if (this.dirtyCash >= 250) {
      this.pushToast('Dirty Cash Piling Up', 'Hire a Bookkeeper or add an ATM to wash money faster.', 'info');
      return;
    }
    const nextExpCost = EXPAND_COSTS[this.frontExpandLevel + 1];
    if (this.frontExpandLevel < 4 && nextExpCost && this.cleanCash >= nextExpCost) {
      this.pushToast('Expansion Ready!', `Build menu: unlock ${EXPAND_NAMES[this.frontExpandLevel + 1]}!`, 'good');
      return;
    }
    const buyableBiz = Object.values(BUSINESS_CATALOG).find(
      (b) => !this.unlockedBusinesses.includes(b.id) && this.level >= b.unlockLevel && this.cleanCash >= b.purchaseCost
    );
    if (buyableBiz) {
      this.pushToast('New Shop in City!', `Tap City to discover & buy ${buyableBiz.name}!`, 'good');
      return;
    }
    const buyableLab = Object.values(LAB_PROPERTY_CATALOG).find(
      (l) => !this.ownedLabs.includes(l.id) && this.level >= l.unlockLevel && this.cleanCash >= l.purchaseCost
    );
    if (buyableLab) {
      this.pushToast('New Secret Lab!', `Tap City to unlock ${buyableLab.name}!`, 'good');
      return;
    }
    const buyableFront = Object.values(CITY_FRONTS_CATALOG).find(
      (f) => !this.ownedFronts.includes(f.id) && this.level >= f.unlockLevel && this.cleanCash >= f.purchaseCost
    );
    if (buyableFront) {
      this.pushToast('Wash Front Available!', `Tap City to buy ${buyableFront.name} for safe cash laundering!`, 'good');
      return;
    }
    const tip = GAME_TIPS[this.tipIndex % GAME_TIPS.length];
    this.tipIndex += 1;
    this.pushToast('Pro Tip', tip.replace(/^Tip:\s*/, ''), 'info');
  }

  public saveGame() {
    try {
      const payload: SaveData = {
        version: 4,
        savedAt: Date.now(),
        day: this.day,
        dayTime: this.dayTime,
        level: this.level,
        xp: this.xp,
        cleanCash: Math.round(this.cleanCash),
        dirtyCash: Math.round(this.dirtyCash),
        heat: Math.round(this.heat * 10) / 10,
        cover: this.cover,
        reputation: this.reputation,
        frontExpandLevel: this.frontExpandLevel,
        labExpandLevel: this.labExpandLevel,
        lockdown: this.lockdown,
        preferredRecipe: this.preferredRecipe,
        unlockedResearch: this.unlockedResearch,
        claimedMilestones: this.claimedMilestones,
        unlockedBusinesses: this.unlockedBusinesses,
        ownedLabs: this.ownedLabs,
        ownedFronts: this.ownedFronts,
        ownedPets: this.ownedPets,
        activeLabId: this.activeLabId,
        weather: this.weather,
        propertyStocks: this.propertyStocks,
        customization: this.customization,
        stations: this.stations,
        staff: this.staff,
        vanRuns: this.vanRuns,
        inventory: this.inventory,
        stats: this.stats,
        tutorialDone: this.tutorialStep === -1,
        difficulty: this.difficulty,
        customRooms: this.customRooms,
        openConcept: this.openConcept,
      };
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
      this.lastSavedAt = payload.savedAt;
      this.hasSave = true;
    } catch {
      // ignore
    }
  }

  public loadGame(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw) as SaveData;
      if (!data || !Array.isArray(data.stations) || data.stations.length === 0) return false;
      this.day = data.day || 1;
      this.dayTime = data.dayTime || 0.1;
      this.level = data.level || 1;
      this.xp = data.xp || 0;
      this.cleanCash = data.cleanCash ?? 520;
      this.dirtyCash = data.dirtyCash ?? 0;
      this.heat = data.heat ?? 5;
      this.cover = data.cover ?? 75;
      this.reputation = data.reputation ?? 2.6;
      this.frontExpandLevel = Math.min(4, data.frontExpandLevel ?? 0);
      this.labExpandLevel = Math.min(4, data.labExpandLevel ?? 0);
      this.launderCooldown = 0;
      this.lockdown = Boolean(data.lockdown);
      this.preferredRecipe = data.preferredRecipe || 'mint';
      this.unlockedResearch = data.unlockedResearch || [];
      this.claimedMilestones = data.claimedMilestones || [];
      this.unlockedBusinesses = data.unlockedBusinesses && data.unlockedBusinesses.length > 0 ? data.unlockedBusinesses : ['taco'];
      this.ownedLabs = data.ownedLabs && data.ownedLabs.length > 0 ? data.ownedLabs : ['herb_bunker'];
      this.ownedFronts = data.ownedFronts || [];
      this.ownedPets = data.ownedPets || [];
      this.activeLabId = data.activeLabId || 'herb_bunker';
      this.weather = data.weather || 'sunny';
      if (data.propertyStocks) {
        this.propertyStocks = { ...this.propertyStocks, ...data.propertyStocks };
      }
      this.customization = {
        ...this.customization,
        ...(data.customization || {}),
        wallColor: data.customization?.wallColor || '#D97B59',
        showReminders: data.customization?.showReminders ?? true,
      };
      this.stations = data.stations.map((s) => ({
        ...s,
        propertyId: s.propertyId || (s.floor === 'front' ? this.customization.businessId : this.activeLabId),
        water: s.water ?? 100,
        nutrients: s.nutrients ?? 100,
      }));
      this.staff = (data.staff || []).map((m) => ({
        ...m,
        propertyId: m.propertyId || (m.floor === 'front' ? this.customization.businessId : this.activeLabId),
        hunger: m.hunger ?? 95,
      }));
      this.vanRuns = data.vanRuns || [];
      this.inventory = {
        tacos: data.inventory?.tacos ?? 6,
        horchata: data.inventory?.horchata ?? 2,
        vaultStash: { ...emptyStash(), ...(data.inventory?.vaultStash || {}) },
        frontStash: { ...emptyStash(), ...(data.inventory?.frontStash || {}) },
      };
      this.stats = { ...this.emptyStats(), ...(data.stats || {}) };
      this.tutorialStep = data.tutorialDone ? -1 : 0;
      this.difficulty = data.difficulty || 'easy';
      this.customRooms = data.customRooms || {};
      this.openConcept = data.openConcept || {};
      this.lastSavedAt = data.savedAt || Date.now();
      this.syncPetEntities();
      this.recomputeEnvironmentStats();
      return true;
    } catch {
      return false;
    }
  }

  public getSnapshot(): GameStateSnapshot {
    const frontStash = this.inventory.frontStash;
    const vaultStash = this.inventory.vaultStash;
    const activeFrontId = this.customization.businessId;
    const activeLabId = this.activeLabId;
    const brokenFront = this.stations.filter((s) => s.floor === 'front' && s.propertyId === activeFrontId && s.broken).length;
    const brokenLab = this.stations.filter((s) => s.floor === 'lab' && s.propertyId === activeLabId && s.broken).length;
    const dryPlants = this.stations.filter((s) => isPlanter(s.type) && s.propertyId === activeLabId && s.water < 35).length;
    const tiredStaff = this.staff.filter((m) => m.energy < 25).length;
    const hungryStaff = this.staff.filter((m) => m.hunger < 25).length;
    const inspectionActive = Boolean(this.inspector && this.inspector.state !== 'leaving');
    const lowStock = this.inventory.tacos <= 2;
    const auditRate = this.heat > 60 ? 1.7 : this.heat > 35 ? 1.15 : 0.65;
    const nextAuditEtaSec = inspectionActive ? 0 : Math.max(0, Math.round(this.inspectionCooldown / auditRate));
    const washStats = this.getWashAllStats();

    return {
      phase: this.phase,
      viewMode: this.viewMode,
      floor: this.floor,
      activeLabId: this.activeLabId,
      activePropertyId: this.getActivePropertyId(),
      selectedCityPlot: this.selectedCityPlot,
      weather: this.weather,
      weatherTimer: Math.ceil(this.weatherTimer),
      speed: this.speed,
      day: this.day,
      dayTime: this.dayTime,
      level: this.level,
      xp: this.xp,
      xpNext: this.getXpNext(),
      levelUpBanner: this.levelUpBanner ? { level: this.levelUpBanner.level, unlockedText: this.levelUpBanner.unlockedText } : null,
      tutorialStep: this.tutorialStep,
      cleanCash: Math.floor(this.cleanCash),
      dirtyCash: Math.floor(this.dirtyCash),
      netWorth: this.getNetWorth(),
      heat: Math.round(this.heat),
      cover: this.cover,
      appeal: this.appeal,
      purityBonusPct: this.purityBonusPct,
      lockdown: this.lockdown,
      reputation: this.reputation,
      frontExpandLevel: this.frontExpandLevel,
      labExpandLevel: this.labExpandLevel,
      launderCooldown: Math.ceil(this.launderCooldown),
      washAllFeePct: washStats.feePct,
      washAllHeatSavePct: washStats.heatSavePct,
      nextAuditEtaSec,
      customization: { ...this.customization },
      unlockedBusinesses: [...this.unlockedBusinesses],
      ownedLabs: [...this.ownedLabs],
      ownedFronts: [...this.ownedFronts],
      propertyStocks: {
        taco: { ...this.propertyStocks.taco },
        icecream: { ...this.propertyStocks.icecream },
        waffle: { ...this.propertyStocks.waffle },
        coffee: { ...this.propertyStocks.coffee },
        bakery: { ...this.propertyStocks.bakery },
        noodle: { ...this.propertyStocks.noodle },
        pizza: { ...this.propertyStocks.pizza },
        burger: { ...this.propertyStocks.burger },
        sushi: { ...this.propertyStocks.sushi },
        steakhouse: { ...this.propertyStocks.steakhouse },
      },
      passiveIncomePerMin: this.getPassiveIncomePerMin(),
      activeEvent: this.activeEvent ? { name: this.activeEvent.name, detail: this.activeEvent.detail, timer: Math.ceil(this.activeEvent.timer) } : null,
      activeContract: this.activeContract ? { ...this.activeContract } : null,
      inventory: {
        tacos: this.inventory.tacos,
        horchata: this.inventory.horchata,
        vaultStash: { ...vaultStash },
        frontStash: { ...frontStash },
        stash: {
          mint: vaultStash.mint + frontStash.mint,
          citrus: vaultStash.citrus + frontStash.citrus,
          grape: vaultStash.grape + frontStash.grape,
          spice: vaultStash.spice + frontStash.spice,
        },
      },
      unlockedResearch: [...this.unlockedResearch],
      claimedMilestones: [...this.claimedMilestones],
      stations: this.stations.map((s) => ({ ...s })),
      staff: this.staff.map((m) => ({ ...m })),
      pets: this.pets.map((p) => ({ ...p })),
      ownedPets: [...this.ownedPets],
      dailyReward: {
        claimable: this.dailyClaimable,
        streak: this.dailyStreak,
        lastClaimDate: this.dailyLastClaimDate,
        pendingOffer: this.pendingDailyOffer ? { ...this.pendingDailyOffer } : null,
        lastClaimedOffer: this.lastClaimedDailyOffer ? { ...this.lastClaimedDailyOffer } : null,
      },
      customers: this.customers.map((c) => ({ ...c })),
      inspector: this.inspector ? { ...this.inspector } : null,
      vanRuns: this.vanRuns.map((v) => ({ ...v })),
      preferredRecipe: this.preferredRecipe,
      stats: { ...this.stats },
      alerts: {
        front: brokenFront + (inspectionActive ? 1 : 0) + (lowStock ? 1 : 0),
        lab: brokenLab + dryPlants + tiredStaff + hungryStaff,
        brokenCount: brokenFront + brokenLab,
        lowStock,
        dryPlants,
        inspectionActive,
        tiredStaff,
        hungryStaff,
      },
      toasts: this.toasts.map((t) => ({ ...t })),
      gameOverReason: this.gameOverReason,
      daySummary: this.daySummary ? { ...this.daySummary } : null,
      muted: soundEngine.muted,
      musicEnabled: soundEngine.musicEnabled,
      hasSave: this.hasSave,
      lastSavedAt: this.lastSavedAt,
      selectedStationId: this.selectedStationId,
      placementDraft: this.placementDraft ? { ...this.placementDraft } : null,
      launderRatePerMin: this.getLaunderRatePerMin(),
      maxStaff: this.getMaxStaff(),
      prepMode: this.prepMode,
      difficulty: this.difficulty,
      heatRewardMult: this.getHeatRewardMultiplier(),
      activeRooms: this.getActiveRooms(),
      selectedRoomId: this.selectedRoomId,
      openConcept: Boolean(this.openConcept[`${this.floor}_${this.getActivePropertyId()}`]),
    };
  }

  public emitSnapshot() {
    if (this.onSnapshot) this.onSnapshot(this.getSnapshot());
  }
}
