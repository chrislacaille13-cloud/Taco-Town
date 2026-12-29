export type GamePhase = 'TITLE' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';
export type FloorId = 'front' | 'lab';
export type ViewMode = 'world' | 'city';
export type WeatherType = 'sunny' | 'breeze' | 'rain' | 'heatwave';
export type FizzTier = 'mint' | 'citrus' | 'grape' | 'spice';
export type SpeedSetting = 0 | 0.5 | 1 | 2 | 3 | 5;
export type PetId = 'pug' | 'cat' | 'gecko' | 'corgi' | 'parakeet';
export type HeatDifficulty = 'easy' | 'normal' | 'hard' | 'extreme';

export type BusinessId =
  | 'taco'
  | 'icecream'
  | 'waffle'
  | 'coffee'
  | 'bakery'
  | 'noodle'
  | 'pizza'
  | 'burger'
  | 'sushi'
  | 'steakhouse';

export type LabPropertyId =
  | 'herb_bunker'
  | 'zest_greenhouse'
  | 'frost_tunnel'
  | 'snooze_cellar'
  | 'blaze_vault'
  | 'ember_foundry';

export type CityFrontId = 'carwash' | 'laundromat' | 'pawnshop';
export type PropertyId = BusinessId | LabPropertyId | CityFrontId;
export type CityPlotId = PropertyId | 'casino';

export type FrontFloorTheme =
  | 'check_cream'
  | 'terracotta'
  | 'turquoise_diner'
  | 'desert_slate'
  | 'walnut_wood'
  | 'rose_marble';

export type LabFloorTheme =
  | 'concrete'
  | 'clean_epoxy'
  | 'hazard_steel'
  | 'dark_basalt'
  | 'moss_tile'
  | 'cobalt_grid';

export type StationCategory = 'diner' | 'lab' | 'utility' | 'decor';

export type StationTypeId =
  // Front diner
  | 'taco_griddle'
  | 'horchata_bar'
  | 'espresso_bar'
  | 'dessert_case'
  | 'cash_register'
  | 'diner_booth'
  | 'patio_table'
  | 'salsa_bar'
  | 'soda_cooler'
  | 'tip_stand'
  | 'lobby_atm'
  | 'menu_board'
  | 'arcade_cabinet'
  | 'pinball_machine'
  | 'gumball_stand'
  | 'neon_sign'
  | 'cactus_planter'
  | 'potted_palm'
  | 'sofa_lounge'
  | 'retro_rug'
  | 'desert_art'
  | 'fish_tank'
  | 'tidy_bin'
  | 'jukebox'
  | 'dumbwaiter_front'
  // Secret lab & utilities
  | 'planter_mint'
  | 'planter_citrus'
  | 'planter_grape'
  | 'planter_spice'
  | 'hydro_lamp'
  | 'sprinkler'
  | 'grow_fan'
  | 'compost_bin'
  | 'drying_rack'
  | 'fizz_extractor'
  | 'carbonator_vat'
  | 'centrifuge'
  | 'packing_bench'
  | 'label_printer'
  | 'vault_shelf'
  | 'cargo_lift'
  | 'money_desk'
  | 'floor_safe'
  | 'generator'
  | 'security_cam'
  | 'safety_station'
  | 'air_scrubber'
  | 'ac_unit'
  | 'lab_sink'
  | 'coffee_station'
  | 'mini_fridge'
  | 'water_cooler'
  | 'boombox'
  | 'recipe_board'
  | 'tool_board'
  | 'pallet_crates'
  | 'decoy_wall'
  | 'break_bench';

export type StaffRole = 'cashier' | 'cook' | 'chemist' | 'packer' | 'fixer' | 'driver' | 'launderer';

export type ItemKind =
  | 'taco'
  | 'horchata'
  | 'herb_mint'
  | 'herb_citrus'
  | 'herb_grape'
  | 'herb_spice'
  | 'syrup_mint'
  | 'syrup_citrus'
  | 'syrup_grape'
  | 'syrup_spice'
  | 'keg_mint'
  | 'keg_citrus'
  | 'keg_grape'
  | 'keg_spice'
  | 'stash_mint'
  | 'stash_citrus'
  | 'stash_grape'
  | 'stash_spice';

export interface RoomDef {
  id: string;
  floor: FloorId;
  name: string;
  roleHint: string;
  x: number;
  y: number;
  w: number;
  h: number;
  tint: string;
  labelColor: string;
  accentBorder: string;
  doors: Array<{ side: 'top' | 'bottom' | 'left' | 'right'; offset: number; width: number }>;
}

export interface BusinessDef {
  id: BusinessId;
  name: string;
  subtitle: string;
  district: string;
  unlockLevel: number;
  purchaseCost: number;
  passiveIncomePerMin: number;
  foodLabel: string;
  foodPlural: string;
  drinkLabel: string;
  cookStationName: string;
  drinkStationName: string;
  uniquePerk: string;
  perkShort: string;
  menuItems: string[];
  signWord: string;
  primaryColor: string;
  secondaryColor: string;
  awningA: string;
  awningB: string;
  floorHint: FrontFloorTheme;
  signatureTier: FizzTier;
  priceMult: number;
  coverBonus: number;
  mapX: number; // 0..100 legacy
  mapY: number; // 0..100 legacy
  // World city block coordinates (inside 48x34 city tile grid)
  cityX: number;
  cityY: number;
  cityW: number;
  cityH: number;
  desc: string;
}

export interface LabPropertyDef {
  id: LabPropertyId;
  name: string;
  subtitle: string;
  district: string;
  tier: FizzTier;
  unlockLevel: number;
  purchaseCost: number;
  passiveBoxesPerMin: number;
  heatReduction: number;
  productChain: [string, string, string]; // [Raw crop, Refined extract, Final box]
  machineLabels: [string, string, string, string]; // [Planter, Extractor, Vat, Bench]
  weatherBonus: WeatherType;
  weatherBonusLabel: string;
  specialtyPerk: string;
  floorColorA: string;
  floorColorB: string;
  wallColor: string;
  mapX: number;
  mapY: number;
  cityX: number;
  cityY: number;
  cityW: number;
  cityH: number;
  linkedBusinessId: BusinessId;
  accent: string;
  desc: string;
}

export interface CityFrontDef {
  id: CityFrontId;
  name: string;
  subtitle: string;
  district: string;
  unlockLevel: number;
  purchaseCost: number;
  washBonusPerMin: number;
  washAllHeatSavePct: number;
  washAllFeeSavePct: number;
  passiveCleanPerMin: number;
  coverBonus: number;
  cityX: number;
  cityY: number;
  cityW: number;
  cityH: number;
  accent: string;
  color: string;
  desc: string;
}

export interface CustomizationSettings {
  businessId: BusinessId;
  customName: string;
  frontFloorTheme: FrontFloorTheme;
  labFloorTheme: LabFloorTheme;
  wallColor: string;
  awningColor: string;
  uniformColor: string;
  showLabels: boolean;
  showRoomNames: boolean;
  showReminders: boolean;
}

export interface StationDef {
  id: StationTypeId;
  name: string;
  shortName: string;
  floor: FloorId;
  category: StationCategory;
  cost: number;
  upkeepPerDay: number;
  heatPerSec: number;
  coverBonus: number;
  appealBonus: number;
  decoyScore: number;
  cycleTime: number;
  maxStorage: number;
  desc: string;
  flowStep?: string;
  unlockResearch?: string;
  unlockLevel?: number;
  required?: boolean;
  isDecor?: boolean; // Decorations hide floating name labels!
  walkable?: boolean; // Rugs can sit beneath layout styling
  fizzTier?: FizzTier;
  accent: string;
}

export interface PlacedStation {
  uid: string;
  type: StationTypeId;
  floor: FloorId;
  propertyId: PropertyId;
  gx: number;
  gy: number;
  level: number;
  flipped?: boolean;
  progress: number;
  condition: number;
  broken: boolean;
  // Deeper botanical needs for planters!
  water: number; // 0..100
  nutrients: number; // 0..100
  inputCount: number;
  inputKind: ItemKind | null;
  outputCount: number;
  outputKind: ItemKind | null;
  activeWorkerId: string | null;
  seatedCustomerId: string | null;
  flashTimer: number;
  pulseTimer: number;
  heatShielded: boolean;
  hydroBuffed: boolean;
  wateredBuff: boolean;
  purityBuff: boolean;
  poweredBuff: boolean;
}

export interface StaffDef {
  role: StaffRole;
  name: string;
  hireCost: number;
  wagePerDay: number;
  floor: FloorId;
  speed: number;
  color: string;
  hatColor: string;
  desc: string;
}

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  floor: FloorId;
  propertyId: PropertyId;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  path: Array<{ x: number; y: number }>;
  state: 'idle' | 'walking' | 'working' | 'resting' | 'eating' | 'repairing' | 'stalling';
  taskLabel: string;
  targetStationId: string | null;
  carrying: ItemKind | null;
  energy: number; // 0..100
  hunger: number; // 0..100
  mood: number; // 0..100
  level: number;
  walkPhase: number;
  actionTimer: number;
  facing: number;
  bubble: string | null;
  bubbleTimer: number;
}

export interface PetDef {
  id: PetId;
  name: string;
  species: string;
  floor: FloorId | 'both';
  cost: number;
  bonusShort: string;
  desc: string;
  primaryColor: string;
  accentColor: string;
}

export interface PetEntity {
  id: string;
  petId: PetId;
  floor: FloorId;
  propertyId: PropertyId;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  state: 'wandering' | 'napping' | 'playing';
  stateTimer: number;
  walkPhase: number;
  facing: number;
  bubble: string | null;
  bubbleTimer: number;
}

export interface DailyRewardOffer {
  streak: number;
  kind: 'clean' | 'dirty' | 'boxes' | 'heat_wipe' | 'jackpot';
  title: string;
  detail: string;
  cleanBonus: number;
  dirtyBonus: number;
  boxesBonus: number;
  boxTier: FizzTier;
  heatDrop: number;
  xpBonus: number;
}

export interface Customer {
  id: string;
  name: string;
  kind: 'regular' | 'vip' | 'critic';
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  state: 'entering' | 'queuing' | 'ordering' | 'eating' | 'leaving';
  wantHorchata: boolean;
  orderItem: string;
  fizzTier: FizzTier | null;
  patience: number;
  maxPatience: number;
  orderTimer: number;
  eatTimer: number;
  seatStationId: string | null;
  queueIndex: number;
  coatColor: string;
  hairColor: string;
  skinColor: string;
  walkPhase: number;
  satisfied: boolean;
  carColor: string | null;
  bubble: string | null;
}

export interface Inspector {
  id: string;
  kind: 'health' | 'police';
  name: string;
  x: number;
  y: number;
  floor: FloorId;
  state: 'arriving' | 'scanning_front' | 'checking_door' | 'leaving';
  suspicion: number;
  timer: number;
  maxTimer: number;
  charmed: boolean;
  bribed: boolean;
  stalledBy: string | null;
  walkPhase: number;
  message: string;
}

export interface AmbientCar {
  id: string;
  x: number;
  lane: 0 | 1;
  speed: number;
  color: string;
  length: number;
  parkedSlot?: number;
}

export interface SpecialContract {
  id: string;
  client: string;
  tier: FizzTier;
  requiredBoxes: number;
  bonusClean: number;
  bonusDirty: number;
  xpReward: number;
  remaining: number;
  duration: number;
}

export interface VanRouteDef {
  id: string;
  name: string;
  district: string;
  minBoxes: number;
  payoutPerBox: number;
  durationSec: number;
  heatGain: number;
  riskPercent: number;
  mapX: number;
  mapY: number;
  unlockResearch?: string;
}

export interface ActiveVanRun {
  id: string;
  routeId: string;
  tier: FizzTier;
  boxes: number;
  elapsed: number;
  duration: number;
  payout: number;
  heatGain: number;
  riskPercent: number;
  autoByDriver?: boolean;
}

export interface ResearchDef {
  id: string;
  name: string;
  category: 'production' | 'cover' | 'logistics' | 'finance';
  cost: number;
  summary: string;
  effect: string;
  requires?: string;
}

export interface MilestoneDef {
  id: string;
  title: string;
  target: number;
  metric:
    | 'tacosSold'
    | 'vipSales'
    | 'vanRuns'
    | 'netWorth'
    | 'inspectionsPassed'
    | 'researchCount'
    | 'staffCount'
    | 'day'
    | 'shopLevel'
    | 'businessesOwned'
    | 'labsOwned'
    | 'petsAdopted'
    | 'contractsCompleted'
    | 'cleanEarned'
    | 'dirtyEarned'
    | 'stationsPlaced'
    | 'expansionLevel';
  rewardClean: number;
  rewardHeatDrop: number;
  xpReward: number;
}

export interface PlacementDraft {
  mode: 'new' | 'move';
  type: StationTypeId;
  gx: number;
  gy: number;
  flipped: boolean;
  valid: boolean;
  movingStationId?: string;
}

export interface FloatingText {
  id: string;
  floor: FloorId;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface Particle {
  floor: FloorId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'circle' | 'puff' | 'spark' | 'bubble' | 'note' | 'dust' | 'drop';
}

export interface ToastNotice {
  id: string;
  title: string;
  detail: string;
  tone: 'good' | 'warn' | 'bad' | 'info';
  life: number;
}

export interface StatsSummary {
  tacosSold: number;
  horchataSold: number;
  vipSales: number;
  vanRunsCompleted: number;
  contractsCompleted: number;
  inspectionsPassed: number;
  finesPaid: number;
  totalCleanEarned: number;
  totalDirtyEarned: number;
  peakNetWorth: number;
  customersLost: number;
}

export interface FizzInventory {
  mint: number;
  citrus: number;
  grape: number;
  spice: number;
}

export interface RecipeInfo {
  id: FizzTier;
  name: string;
  shortName: string;
  color: string;
  glow: string;
  retailPrice: number;
  wholesalePrice: number;
  heatPerSale: number;
  unlockResearch?: string;
  unlockLevel?: number;
}

export interface GameStateSnapshot {
  phase: GamePhase;
  viewMode: ViewMode;
  floor: FloorId;
  activeLabId: LabPropertyId;
  activePropertyId: PropertyId;
  selectedCityPlot: CityPlotId | null;
  weather: WeatherType;
  weatherTimer: number;
  speed: SpeedSetting;
  day: number;
  dayTime: number;
  level: number;
  xp: number;
  xpNext: number;
  levelUpBanner: { level: number; unlockedText: string } | null;
  tutorialStep: number;
  cleanCash: number;
  dirtyCash: number;
  netWorth: number;
  heat: number;
  cover: number;
  appeal: number;
  purityBonusPct: number;
  lockdown: boolean;
  reputation: number;
  frontExpandLevel: number; // 0: 12x8 -> 1: 14x8 -> 2: 14x10 -> 3: 16x10 -> 4: 16x12
  labExpandLevel: number;   // 0: 12x8 -> 1: 14x8 -> 2: 14x10 -> 3: 16x10 -> 4: 16x12
  nextAuditEtaSec: number;
  customization: CustomizationSettings;
  unlockedBusinesses: BusinessId[];
  ownedLabs: LabPropertyId[];
  ownedFronts: CityFrontId[];
  propertyStocks: Record<BusinessId, { food: number; drink: number }>;
  passiveIncomePerMin: number;
  activeEvent: { name: string; detail: string; timer: number } | null;
  activeContract: SpecialContract | null;
  inventory: {
    tacos: number;
    horchata: number;
    stash: FizzInventory;
    vaultStash: FizzInventory;
    frontStash: FizzInventory;
  };
  unlockedResearch: string[];
  claimedMilestones: string[];
  stations: PlacedStation[];
  staff: StaffMember[];
  pets: PetEntity[];
  ownedPets: PetId[];
  dailyReward: {
    claimable: boolean;
    streak: number;
    lastClaimDate: string | null;
    pendingOffer: DailyRewardOffer | null;
    lastClaimedOffer: DailyRewardOffer | null;
  };
  customers: Customer[];
  inspector: Inspector | null;
  vanRuns: ActiveVanRun[];
  preferredRecipe: FizzTier;
  stats: StatsSummary;
  alerts: {
    front: number;
    lab: number;
    brokenCount: number;
    lowStock: boolean;
    dryPlants: number;
    inspectionActive: boolean;
    tiredStaff: number;
    hungryStaff: number;
  };
  toasts: ToastNotice[];
  gameOverReason: string | null;
  daySummary: {
    day: number;
    cleanEarned: number;
    dirtyEarned: number;
    wagesPaid: number;
    upkeepPaid: number;
    laundered: number;
  } | null;
  prepMode: boolean;
  muted: boolean;
  musicEnabled: boolean;
  hasSave: boolean;
  lastSavedAt: number | null;
  selectedStationId: string | null;
  placementDraft: PlacementDraft | null;
  launderRatePerMin: number;
  launderCooldown: number;
  washAllFeePct: number;
  washAllHeatSavePct: number;
  maxStaff: number;
  difficulty: HeatDifficulty;
  heatRewardMult: number;
  activeRooms: RoomDef[];
  selectedRoomId: string | null;
  openConcept: boolean;
}
