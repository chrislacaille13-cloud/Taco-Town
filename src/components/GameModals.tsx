import React from 'react';
import {
  ArrowRight,
  Bell,
  BellOff,
  CloudRain,
  Flame,
  Gift,
  MoonStar,
  Music,
  Play,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { RECIPES } from '../game/catalog';
import { DailyRewardOffer, GameStateSnapshot, HeatDifficulty, WeatherType } from '../game/types';

interface PauseModalProps {
  snap: GameStateSnapshot;
  onResume: () => void;
  onSave: () => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onToggleReminders: () => void;
  onSetWeather: (w: WeatherType) => void;
  onSetTimeOfDay: (time: number) => void;
  onSetDifficulty: (diff: HeatDifficulty) => void;
  onTitle: () => void;
  onRestart: () => void;
}

const WEATHER_OPTIONS: Array<{ id: WeatherType; label: string; icon: React.ReactNode }> = [
  { id: 'sunny', label: 'Sunny', icon: <Sun className="h-3.5 w-3.5" /> },
  { id: 'breeze', label: 'Breeze', icon: <Wind className="h-3.5 w-3.5" /> },
  { id: 'rain', label: 'Rain', icon: <CloudRain className="h-3.5 w-3.5" /> },
  { id: 'heatwave', label: 'Heat', icon: <Flame className="h-3.5 w-3.5" /> },
];

const TIME_OPTIONS: Array<{ id: string; label: string; time: number; match: (t: number) => boolean; icon: React.ReactNode }> = [
  { id: 'dawn', label: 'Dawn', time: 0.08, match: (t) => t < 0.22, icon: <Sunrise className="h-3.5 w-3.5" /> },
  { id: 'day', label: 'Day', time: 0.34, match: (t) => t >= 0.22 && t < 0.58, icon: <Sun className="h-3.5 w-3.5" /> },
  { id: 'sunset', label: 'Sunset', time: 0.64, match: (t) => t >= 0.58 && t < 0.74, icon: <Sunset className="h-3.5 w-3.5" /> },
  { id: 'night', label: 'Night', time: 0.84, match: (t) => t >= 0.74, icon: <MoonStar className="h-3.5 w-3.5" /> },
];

const DIFFICULTY_OPTIONS: Array<{ id: HeatDifficulty; label: string; heatLabel: string; tone: string }> = [
  { id: 'easy', label: 'Easy', heatLabel: '0.75× Heat', tone: 'bg-[#D1FAE5] text-[#065F46]' },
  { id: 'normal', label: 'Normal', heatLabel: '1.0× Heat', tone: 'bg-[#FEF3C7] text-[#92400E]' },
  { id: 'hard', label: 'Hard', heatLabel: '1.45× Heat', tone: 'bg-[#FFEDD5] text-[#9A3412]' },
  { id: 'extreme', label: 'Extreme', heatLabel: '2.0× Heat', tone: 'bg-[#FEE2E2] text-[#991B1B]' },
];

export const PauseModal: React.FC<PauseModalProps> = ({
  snap,
  onResume,
  onSave,
  onToggleMute,
  onToggleMusic,
  onToggleReminders,
  onSetWeather,
  onSetTimeOfDay,
  onSetDifficulty,
  onTitle,
  onRestart,
}) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#231B14]/70 p-3 sm:p-4">
    <div className="animate-pop-in sheet-scroll max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl border-[3px] border-[#2B2118] bg-[#FBF2E1] p-4 text-[#2B2118] shadow-[0_8px_0_#2B2118] sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-2xl font-extrabold">Shift Paused</h2>
          <p className="mt-0.5 text-xs font-semibold text-[#6E5B49] tabular-nums">
            Day {snap.day} · Net Worth ${snap.netWorth.toLocaleString()} · {snap.reputation}★
          </p>
        </div>
        <span className="rounded-lg border border-[#2B2118]/20 bg-[#EFE4CF] px-2 py-1 font-mono-num text-[11px] font-extrabold text-[#B45309]">
          ×{snap.heatRewardMult.toFixed(2)} Pay
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl border border-[#2B2118]/15 bg-[#EFE4CF] p-2.5 text-xs font-semibold tabular-nums">
        <div>Meals sold: <strong>{snap.stats.tacosSold}</strong></div>
        <div>VIP boxes: <strong>{snap.stats.vipSales}</strong></div>
        <div>Van drops: <strong>{snap.stats.vanRunsCompleted}</strong></div>
        <div>Audits passed: <strong>{snap.stats.inspectionsPassed}</strong></div>
      </div>

      {/* Weather & Time of Day Controls */}
      <div className="mt-3 space-y-2 rounded-xl border border-[#2B2118]/15 bg-white/75 p-2.5">
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] font-extrabold text-[#5A4939]">
            <span>Weather Control</span>
            <span className="capitalize text-[#1E8A82]">{snap.weather}</span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {WEATHER_OPTIONS.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => onSetWeather(w.id)}
                className={`flex min-h-[38px] flex-col items-center justify-center gap-0.5 rounded-lg border-2 text-[10px] font-extrabold transition-colors ${
                  snap.weather === w.id
                    ? 'border-[#2B2118] bg-[#1E8A82] text-[#FBF2E1]'
                    : 'border-[#2B2118]/15 bg-[#FBF2E1] text-[#2B2118]'
                }`}
              >
                {w.icon}
                <span>{w.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] font-extrabold text-[#5A4939]">
            <span>Time of Day</span>
            <span className="text-[#B45309]">
              {snap.dayTime < 0.22 ? 'Dawn' : snap.dayTime < 0.58 ? 'Daylight' : snap.dayTime < 0.74 ? 'Sunset' : 'Night'}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {TIME_OPTIONS.map((opt) => {
              const active = opt.match(snap.dayTime);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSetTimeOfDay(opt.time)}
                  className={`flex min-h-[38px] flex-col items-center justify-center gap-0.5 rounded-lg border-2 text-[10px] font-extrabold transition-colors ${
                    active
                      ? 'border-[#2B2118] bg-[#1E1B4B] text-[#FDE047]'
                      : 'border-[#2B2118]/15 bg-[#FBF2E1] text-[#2B2118]'
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Heat Difficulty Selector */}
      <div className="mt-3 rounded-xl border border-[#2B2118]/15 bg-white/75 p-2.5">
        <div className="mb-1 flex items-center justify-between text-[11px] font-extrabold text-[#5A4939]">
          <span>Heat Difficulty</span>
          <span className="text-[#B45309]">More Heat = Bigger Payouts</span>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {DIFFICULTY_OPTIONS.map((d) => {
            const active = snap.difficulty === d.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => onSetDifficulty(d.id)}
                className={`flex min-h-[42px] flex-col items-center justify-center rounded-lg border-2 px-1 py-1 text-center transition-colors ${
                  active
                    ? 'border-[#2B2118] bg-[#F5C451] text-[#2B2118] shadow-[0_2px_0_#2B2118]'
                    : `border-[#2B2118]/15 ${d.tone}`
                }`}
              >
                <span className="text-[10px] font-extrabold leading-tight">{d.label}</span>
                <span className="text-[9px] font-bold opacity-85">{d.heatLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-2">
        <button
          type="button"
          onClick={onResume}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#2B2118] bg-[#1E8A82] px-4 py-2 text-sm font-extrabold text-[#FBF2E1] shadow-[0_3px_0_#2B2118] active:translate-y-0.5"
        >
          <Play className="h-4 w-4 fill-current" />
          Resume Shift
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onToggleMusic}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border-2 px-3 text-xs font-extrabold ${
              snap.musicEnabled
                ? 'border-[#2B2118] bg-[#F5C451] text-[#2B2118]'
                : 'border-[#2B2118]/30 bg-white text-[#6E5B49]'
            }`}
          >
            <Music className="h-4 w-4" />
            {snap.musicEnabled ? 'Music On' : 'Music Off'}
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#2B2118] bg-white px-3 text-xs font-extrabold hover:bg-[#EFE4CF]"
          >
            {snap.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            {snap.muted ? 'SFX Off' : 'SFX On'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onToggleReminders}
            className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border-2 px-3 text-xs font-extrabold ${
              snap.customization.showReminders
                ? 'border-[#2B2118] bg-[#D1FAE5] text-[#065F46]'
                : 'border-[#2B2118]/30 bg-white text-[#6E5B49]'
            }`}
          >
            {snap.customization.showReminders ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            {snap.customization.showReminders ? 'Tips On' : 'Tips Off'}
          </button>
          <button
            type="button"
            onClick={onSave}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#2B2118] bg-white px-3 text-xs font-extrabold hover:bg-[#EFE4CF]"
          >
            <Save className="h-4 w-4" />
            Save Now
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <button
            type="button"
            onClick={onTitle}
            className="flex min-h-[42px] items-center justify-center rounded-xl border-2 border-[#2B2118]/30 bg-transparent px-3 text-xs font-bold hover:bg-[#E7D8C0]"
          >
            Title Screen
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border-2 border-[#991B1B]/40 bg-[#FEE2E2] px-3 text-xs font-bold text-[#991B1B] hover:bg-[#FECACA]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Run
          </button>
        </div>
      </div>
    </div>
  </div>
);

interface DaySummaryModalProps {
  summary: NonNullable<GameStateSnapshot['daySummary']>;
  onDismiss: () => void;
  onPrep: () => void;
}

export const DaySummaryModal: React.FC<DaySummaryModalProps> = ({ summary, onDismiss, onPrep }) => {
  const expenses = summary.wagesPaid + summary.upkeepPaid;
  const net = summary.cleanEarned + summary.dirtyEarned - expenses;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#141126]/65 p-4 backdrop-blur-[2px]">
      <div className="animate-pop-in w-full max-w-sm rounded-3xl border-[3px] border-[#2B2118] bg-[#FBF2E1] p-5 text-[#2B2118] shadow-[0_8px_0_#2B2118]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="animate-float-slow flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[#2B2118] bg-[#1E1B4B] text-[#FDE047] shadow-[0_2px_0_#2B2118]">
              <MoonStar className="h-6 w-6" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold tracking-wide text-[#1E8A82]">
                SHIFT PAUSED · NIGHTFALL
              </span>
              <h3 className="font-display text-xl font-extrabold leading-tight">
                Day {summary.day} Complete
              </h3>
            </div>
          </div>
          <span
            className={`rounded-xl border-2 border-[#2B2118] px-2.5 py-1 font-mono-num text-xs font-extrabold ${
              net >= 0 ? 'bg-[#D1FAE5] text-[#065F46]' : 'bg-[#FEE2E2] text-[#991B1B]'
            }`}
          >
            {net >= 0 ? `+$${net}` : `-$${Math.abs(net)}`} Net
          </span>
        </div>

        <div className="mt-4 space-y-1.5 rounded-2xl border border-[#2B2118]/15 bg-[#EFE4CF] p-3.5 text-xs font-semibold tabular-nums">
          <div className="flex justify-between">
            <span>Clean meal sales</span>
            <span className="font-extrabold text-[#0F766E]">+${summary.cleanEarned}</span>
          </div>
          <div className="flex justify-between">
            <span>Dirty Herb sales</span>
            <span className="font-extrabold text-[#B45309]">+${summary.dirtyEarned}</span>
          </div>
          <div className="flex justify-between">
            <span>Cash laundered</span>
            <span className="font-extrabold text-[#1E8A82]">${summary.laundered}</span>
          </div>
          <div className="flex justify-between border-t border-[#2B2118]/15 pt-1.5">
            <span>Staff wages & upkeep</span>
            <span className="font-extrabold text-[#B91C1C]">-${expenses}</span>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={onPrep}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#2B2118] bg-[#1E8A82] px-4 text-xs font-extrabold text-[#FBF2E1] shadow-[0_2px_0_#2B2118] active:translate-y-0.5"
          >
            <MoonStar className="h-4 w-4" />
            Prep for Next Shift (Build & Care)
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#2B2118] bg-[#D95334] px-4 text-sm font-extrabold text-[#FBF2E1] shadow-[0_3px_0_#2B2118] active:translate-y-0.5"
          >
            <Sun className="h-4 w-4 text-[#FDE047]" />
            Start Day {summary.day + 1}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface DailyRewardModalProps {
  offer: DailyRewardOffer;
  onClaim: () => void;
  onClose: () => void;
}

export const DailyRewardModal: React.FC<DailyRewardModalProps> = ({ offer, onClaim, onClose }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A120D]/70 p-4 backdrop-blur-[2px]">
    <div className="animate-pop-in relative w-full max-w-sm rounded-3xl border-[3px] border-[#2B2118] bg-[#FBF2E1] p-5 text-[#2B2118] shadow-[0_8px_0_#2B2118]">
      <button
        type="button"
        onClick={onClose}
        aria-label="Close daily gift"
        className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[#E7D8C0]"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="flex flex-col items-center text-center">
        <div className="animate-float-slow flex h-14 w-14 items-center justify-center rounded-2xl border-[2.5px] border-[#2B2118] bg-[#F5C451] text-[#2B2118] shadow-[0_3px_0_#2B2118]">
          <Gift className="h-7 w-7" />
        </div>
        <span className="mt-2.5 inline-flex items-center gap-1 rounded-full border border-[#2B2118]/20 bg-[#EFE4CF] px-3 py-0.5 text-[11px] font-extrabold text-[#B45309]">
          <Sparkles className="h-3 w-3" />
          Daily Login Crate · Streak {offer.streak} {offer.streak === 1 ? 'Day' : 'Days'}
        </span>
        <h2 className="mt-1.5 font-display text-xl font-extrabold">{offer.title}</h2>
        <p className="mt-1 text-xs font-semibold leading-relaxed text-[#5A4939]">{offer.detail}</p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-[#2B2118]/15 bg-[#EFE4CF] p-3 text-xs font-bold tabular-nums">
        {offer.cleanBonus > 0 && (
          <div className="rounded-lg bg-white/80 px-2.5 py-1.5 text-[#0F766E]">+${offer.cleanBonus} Clean Cash</div>
        )}
        {offer.dirtyBonus > 0 && (
          <div className="rounded-lg bg-white/80 px-2.5 py-1.5 text-[#B45309]">+${offer.dirtyBonus} Dirty Cash</div>
        )}
        {offer.boxesBonus > 0 && (
          <div className="rounded-lg bg-white/80 px-2.5 py-1.5 text-[#0F766E]">
            +{offer.boxesBonus} {RECIPES[offer.boxTier].shortName} Boxes
          </div>
        )}
        {offer.heatDrop > 0 && (
          <div className="rounded-lg bg-white/80 px-2.5 py-1.5 text-[#0369A1]">-{offer.heatDrop}% City Heat</div>
        )}
        {offer.xpBonus > 0 && (
          <div className="rounded-lg bg-white/80 px-2.5 py-1.5 text-[#7C3AED]">+{offer.xpBonus} Empire XP</div>
        )}
      </div>

      <button
        type="button"
        onClick={onClaim}
        className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#2B2118] bg-[#1E8A82] px-4 text-sm font-extrabold text-[#FBF2E1] shadow-[0_3px_0_#2B2118] active:translate-y-0.5"
      >
        <Gift className="h-4 w-4" />
        Claim Daily Gift
      </button>
    </div>
  </div>
);

interface GameOverModalProps {
  snap: GameStateSnapshot;
  onRestart: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({ snap, onRestart }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A120D]/80 p-4">
    <div className="animate-pop-in w-full max-w-sm rounded-2xl border-[3px] border-[#2B2118] bg-[#FBF2E1] p-6 text-[#2B2118] shadow-[0_8px_0_#2B2118]">
      <div className="flex items-center gap-2 text-[#DC2626]">
        <ShieldAlert className="h-6 w-6" />
        <h2 className="font-display text-2xl font-extrabold">Shop Shut Down</h2>
      </div>
      <p className="mt-2 text-sm font-semibold text-[#5A4939]">
        {snap.gameOverReason || 'The city padlocked the freezer door.'}
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border border-[#2B2118]/20 bg-[#EFE4CF] p-3.5 text-xs font-semibold tabular-nums">
        <div>Days Open<br /><strong className="text-base">{snap.day}</strong></div>
        <div>Peak Worth<br /><strong className="text-base">${snap.stats.peakNetWorth.toLocaleString()}</strong></div>
        <div>Meals Sold<br /><strong className="text-base">{snap.stats.tacosSold}</strong></div>
        <div>VIP Boxes<br /><strong className="text-base">{snap.stats.vipSales}</strong></div>
        <div>Van Drops<br /><strong className="text-base">{snap.stats.vanRunsCompleted}</strong></div>
        <div>Audits Passed<br /><strong className="text-base">{snap.stats.inspectionsPassed}</strong></div>
      </div>

      <button
        type="button"
        onClick={onRestart}
        className="mt-5 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl border-2 border-[#2B2118] bg-[#D95334] px-4 py-3 font-display text-base font-extrabold text-[#FBF2E1] shadow-[0_4px_0_#2B2118] active:translate-y-0.5"
      >
        <RotateCcw className="h-4 w-4" />
        Open New Shop
      </button>
    </div>
  </div>
);
