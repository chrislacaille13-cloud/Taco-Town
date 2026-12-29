import React from 'react';
import { ArrowRight, FlaskConical, Lock, Sparkles, Store, X } from 'lucide-react';
import { BUSINESS_CATALOG, CASINO_DEF, CITY_FRONTS_CATALOG, LAB_PROPERTY_CATALOG } from '../game/catalog';
import { BusinessId, CityFrontId, CityPlotId, GameStateSnapshot, LabPropertyId, PropertyId } from '../game/types';

interface CityPlotCardProps {
  snap: GameStateSnapshot;
  plotId: CityPlotId;
  onClose: () => void;
  onEnter: (id: PropertyId) => void;
  onBuy: (id: PropertyId) => void;
  onOpenCasino: () => void;
}

export const CityPlotCard: React.FC<CityPlotCardProps> = ({ snap, plotId, onClose, onEnter, onBuy, onOpenCasino }) => {
  if (plotId === 'casino') {
    return (
      <div className="pointer-events-auto fixed inset-x-3 bottom-[132px] z-40 mx-auto max-w-md rounded-2xl border-[3px] border-[#F5C451] bg-[#2B0E1A]/98 p-3.5 text-[#FBF2E1] shadow-[0_6px_0_#14070E] animate-sheet-up sm:bottom-[128px]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#F5C451] bg-[#881337] text-[#FDE047]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="truncate font-display text-base font-extrabold text-[#FDE047]">{CASINO_DEF.name}</h3>
                <span className="shrink-0 rounded bg-[#4C0519] px-1.5 py-0.5 text-[9px] font-extrabold text-[#FDE68A]">
                  {CASINO_DEF.district}
                </span>
              </div>
              <p className="text-[11px] font-bold text-[#FDE68A]">{CASINO_DEF.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close plot card"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#FDE68A] hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs font-semibold text-[#F5E7D3]">{CASINO_DEF.desc}</p>

        <div className="mt-2.5 flex flex-wrap gap-1">
          {['Slots 777', 'Blackjack', 'Video Poker', 'Roulette', '2d6 Craps', 'Mystery Packs', 'Cash Cage'].map((g) => (
            <span
              key={g}
              className="rounded-md border border-[#F5C451]/35 bg-[#4C0519] px-2 py-0.5 text-[10px] font-bold text-[#FDE68A]"
            >
              {g}
            </span>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenCasino}
          className="mt-3 flex min-h-[46px] w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#2B2118] bg-[#F5C451] px-4 text-xs font-extrabold text-[#2B2118] shadow-[0_2px_0_#92400E] active:translate-y-0.5"
        >
          Enter El Dorado Casino
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    );
  }

  const isBiz = plotId in BUSINESS_CATALOG;
  const isFront = plotId in CITY_FRONTS_CATALOG;

  if (isBiz) {
    const biz = BUSINESS_CATALOG[plotId as BusinessId];
    const owned = snap.unlockedBusinesses.includes(biz.id);
    const active = owned && snap.customization.businessId === biz.id;
    const lockedLevel = snap.level < biz.unlockLevel;
    const canBuy = !owned && !lockedLevel && snap.cleanCash >= biz.purchaseCost;
    const stock = snap.propertyStocks[biz.id] || { food: 0, drink: 0 };

    return (
      <div className="pointer-events-auto fixed inset-x-3 bottom-[132px] z-40 mx-auto max-w-md rounded-2xl border-[3px] border-[#2B2118] bg-[#FBF2E1]/98 p-3.5 text-[#2B2118] shadow-[0_6px_0_#2B2118] animate-sheet-up sm:bottom-[128px]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#2B2118] text-[#FBF2E1]"
              style={{ backgroundColor: biz.secondaryColor }}
            >
              <Store className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="truncate font-display text-base font-extrabold leading-tight">{biz.name}</h3>
                <span className="shrink-0 rounded bg-[#EFE4CF] px-1.5 py-0.5 text-[9px] font-extrabold text-[#6E5B49]">
                  {biz.district}
                </span>
              </div>
              <p className="text-[11px] font-bold text-[#0F766E]">{biz.uniquePerk}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close plot card"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-[#E7D8C0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[10px] font-bold text-[#4E3E30]">
          <div className="rounded-lg border border-[#2B2118]/15 bg-white px-2.5 py-1.5">
            <div className="text-[9px] uppercase text-[#6E5B49]">Stations</div>
            <div className="truncate font-extrabold text-[#2B2118]">
              {biz.cookStationName} · {biz.drinkStationName}
            </div>
          </div>
          <div className="rounded-lg border border-[#2B2118]/15 bg-white px-2.5 py-1.5 tabular-nums">
            <div className="text-[9px] uppercase text-[#6E5B49]">{owned ? 'Live Stock' : 'Passive Income'}</div>
            <div className="truncate font-extrabold text-[#0F766E]">
              {owned
                ? `${biz.foodPlural} ${stock.food} · ${biz.drinkLabel} ${stock.drink}`
                : `+$${biz.passiveIncomePerMin}/min · ${biz.priceMult.toFixed(1)}×`}
            </div>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap gap-1">
          {biz.menuItems.map((item) => (
            <span
              key={item}
              className="rounded-md border border-[#2B2118]/15 bg-[#EFE4CF] px-2 py-0.5 text-[10px] font-bold text-[#4E3E30]"
            >
              {item}
            </span>
          ))}
        </div>

        <div className="mt-3">
          {owned ? (
            <button
              type="button"
              onClick={() => onEnter(biz.id)}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#2B2118] bg-[#D95334] px-4 text-xs font-extrabold text-[#FBF2E1] shadow-[0_2px_0_#2B2118] active:translate-y-0.5"
            >
              {active ? 'Resume Inside' : `Enter ${biz.name}`}
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!canBuy}
              onClick={() => onBuy(biz.id)}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#2B2118] bg-[#F5C451] px-4 text-xs font-extrabold text-[#2B2118] shadow-[0_2px_0_#2B2118] active:translate-y-0.5 disabled:bg-[#E5D8C1] disabled:text-[#6E5B49]"
            >
              {lockedLevel ? (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  Unlock at Shop Lv.{biz.unlockLevel} (${biz.purchaseCost})
                </>
              ) : (
                `Buy ${biz.name} · $${biz.purchaseCost}`
              )}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (isFront) {
    const front = CITY_FRONTS_CATALOG[plotId as CityFrontId];
    const owned = snap.ownedFronts.includes(front.id);
    const lockedLevel = snap.level < front.unlockLevel;
    const canBuy = !owned && !lockedLevel && snap.cleanCash >= front.purchaseCost;

    return (
      <div className="pointer-events-auto fixed inset-x-3 bottom-[132px] z-40 mx-auto max-w-md rounded-2xl border-[3px] border-[#0F172A] bg-[#F8FAFC]/98 p-3.5 text-[#0F172A] shadow-[0_6px_0_#0F172A] animate-sheet-up sm:bottom-[128px]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#0F172A] text-white"
              style={{ backgroundColor: front.color }}
            >
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="truncate font-display text-base font-extrabold leading-tight">{front.name}</h3>
                <span className="shrink-0 rounded bg-[#E2E8F0] px-1.5 py-0.5 text-[9px] font-extrabold text-[#475569]">
                  Wash Front
                </span>
              </div>
              <p className="text-[11px] font-bold text-[#0369A1]">{front.subtitle} · {front.district}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close plot card"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-[#E2E8F0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-xs font-semibold text-[#334155]">{front.desc}</p>

        <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[10px] font-bold text-[#334155]">
          <div className="rounded-lg border border-[#0F172A]/15 bg-white px-2.5 py-1.5 tabular-nums">
            <div className="text-[9px] uppercase text-[#64748B]">Safe Auto-Wash</div>
            <div className="font-extrabold text-[#0F766E]">+${front.washBonusPerMin}/min · +${front.passiveCleanPerMin}/m</div>
          </div>
          <div className="rounded-lg border border-[#0F172A]/15 bg-white px-2.5 py-1.5 tabular-nums">
            <div className="text-[9px] uppercase text-[#64748B]">Wash All Shield</div>
            <div className="font-extrabold text-[#0369A1]">-{front.washAllHeatSavePct}% Heat · -{front.washAllFeeSavePct}% Skim</div>
          </div>
        </div>

        <div className="mt-3">
          {owned ? (
            <div className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#0F172A] bg-[#D1FAE5] px-4 text-xs font-extrabold text-[#065F46]">
              Laundering Active · +${front.washBonusPerMin}/min & +{front.coverBonus} Cover
            </div>
          ) : (
            <button
              type="button"
              disabled={!canBuy}
              onClick={() => onBuy(front.id)}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#0F172A] bg-[#F5C451] px-4 text-xs font-extrabold text-[#0F172A] shadow-[0_2px_0_#0F172A] active:translate-y-0.5 disabled:bg-[#E2E8F0] disabled:text-[#64748B]"
            >
              {lockedLevel ? (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  Unlock at Shop Lv.{front.unlockLevel} (${front.purchaseCost})
                </>
              ) : (
                `Buy ${front.name} · $${front.purchaseCost}`
              )}
            </button>
          )}
        </div>
      </div>
    );
  }

  const lab = LAB_PROPERTY_CATALOG[plotId as LabPropertyId];
  const owned = snap.ownedLabs.includes(lab.id);
  const active = owned && snap.activeLabId === lab.id;
  const lockedLevel = snap.level < lab.unlockLevel;
  const canBuy = !owned && !lockedLevel && snap.cleanCash >= lab.purchaseCost;

  return (
    <div className="pointer-events-auto fixed inset-x-3 bottom-[132px] z-40 mx-auto max-w-md rounded-2xl border-[3px] border-[#0F172A] bg-[#1E293B]/98 p-3.5 text-[#F1F5F9] shadow-[0_6px_0_#0F172A] animate-sheet-up sm:bottom-[128px]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#0F172A] text-[#0F172A]"
            style={{ backgroundColor: lab.accent }}
          >
            <FlaskConical className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="truncate font-display text-base font-extrabold leading-tight">{lab.name}</h3>
              <span className="shrink-0 rounded bg-[#0F172A] px-1.5 py-0.5 text-[9px] font-extrabold text-[#94A3B8]">
                {lab.district}
              </span>
            </div>
            <p className="text-[11px] font-bold" style={{ color: lab.accent }}>
              {lab.specialtyPerk}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close plot card"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#CBD5E1] hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Distinct 3-step product chain */}
      <div className="mt-2.5 rounded-xl border border-white/10 bg-[#0F172A]/80 px-2.5 py-2">
        <div className="text-[9px] font-extrabold uppercase tracking-wide text-[#94A3B8]">Unique Product Chain</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] font-extrabold" style={{ color: lab.accent }}>
          <span>{lab.productChain[0]}</span>
          <span className="text-[#64748B]">→</span>
          <span>{lab.productChain[1]}</span>
          <span className="text-[#64748B]">→</span>
          <span className="text-[#F8FAFC]">{lab.productChain[2]}</span>
        </div>
        <div className="mt-1 text-[10px] font-semibold text-[#CBD5E1]">
          Gear: {lab.machineLabels.join(' · ')}
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 text-[10px] font-bold">
        <span className="text-[#94A3B8]">Weather Bonus</span>
        <span className="font-extrabold text-[#FDE68A]">{lab.weatherBonusLabel}</span>
      </div>

      <div className="mt-3">
        {owned ? (
          <button
            type="button"
            onClick={() => onEnter(lab.id)}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#0F172A] px-4 text-xs font-extrabold text-[#0F172A] shadow-[0_2px_0_#0F172A] active:translate-y-0.5"
            style={{ backgroundColor: lab.accent }}
          >
            {active ? 'Resume Inside Lab' : `Enter ${lab.name}`}
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={!canBuy}
            onClick={() => onBuy(lab.id)}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border-2 border-[#0F172A] bg-[#F5C451] px-4 text-xs font-extrabold text-[#0F172A] shadow-[0_2px_0_#0F172A] active:translate-y-0.5 disabled:bg-[#334155] disabled:text-[#94A3B8]"
          >
            {lockedLevel ? (
              <>
                <Lock className="h-3.5 w-3.5" />
                Unlock at Shop Lv.{lab.unlockLevel} (${lab.purchaseCost})
              </>
            ) : (
              `Unlock ${lab.name} · $${lab.purchaseCost}`
            )}
          </button>
        )}
      </div>
    </div>
  );
};
