import React, { useMemo, useRef, useState } from 'react';
import { Coins, Dices, Flame, Package, RefreshCw, Sparkles, Spade, Trophy, X } from 'lucide-react';
import { FizzTier, GameStateSnapshot } from '../game/types';

type CasinoGameTab = 'slots' | 'blackjack' | 'poker' | 'roulette' | 'packs';

interface CasinoModalProps {
  snap: GameStateSnapshot;
  onClose: () => void;
  onSwapDirty: (dirtyAmount: number) => { cleanChips: number; fee: number; heatAdded: number } | null;
  onApplyResult: (
    wagerClean: number,
    payoutClean: number,
    gameName: string,
    extra?: { boxes?: number; boxTier?: FizzTier; heatDrop?: number; xpBonus?: number }
  ) => boolean;
}

const BET_TIERS = [25, 50, 100, 250, 500];

// === CARDS HELPERS ===
type Suit = '♠' | '♥' | '♦' | '♣';
interface Card {
  rank: number; // 2..14 (14 = Ace)
  suit: Suit;
}
const SUITS: Suit[] = ['♠', '♥', '♦', '♣'];
const RANK_LABEL: Record<number, string> = {
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};
function rankStr(r: number): string {
  return RANK_LABEL[r] || String(r);
}
function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (let rank = 2; rank <= 14; rank++) deck.push({ rank, suit });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
function bjScore(hand: Card[]): number {
  let total = 0;
  let aces = 0;
  for (const c of hand) {
    if (c.rank === 14) {
      aces += 1;
      total += 11;
    } else if (c.rank >= 10) {
      total += 10;
    } else {
      total += c.rank;
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
}

function evalVideoPoker(hand: Card[]): { name: string; mult: number } {
  const ranks = hand.map((c) => c.rank).sort((a, b) => a - b);
  const suits = new Set(hand.map((c) => c.suit));
  const flush = suits.size === 1;
  const counts: Record<number, number> = {};
  for (const r of ranks) counts[r] = (counts[r] || 0) + 1;
  const freq = Object.values(counts).sort((a, b) => b - a);
  const unique = Object.keys(counts).length;
  const isWheel = ranks.join(',') === '2,3,4,5,14';
  const isNormalStraight = unique === 5 && ranks[4] - ranks[0] === 4;
  const straight = isWheel || isNormalStraight;

  if (flush && ranks.join(',') === '10,11,12,13,14') return { name: 'Royal Flush!', mult: 50 };
  if (flush && straight) return { name: 'Straight Flush!', mult: 25 };
  if (freq[0] === 4) return { name: 'Four of a Kind!', mult: 15 };
  if (freq[0] === 3 && freq[1] === 2) return { name: 'Full House!', mult: 9 };
  if (flush) return { name: 'Flush!', mult: 6 };
  if (straight) return { name: 'Straight!', mult: 4 };
  if (freq[0] === 3) return { name: 'Three of a Kind!', mult: 3 };
  if (freq[0] === 2 && freq[1] === 2) return { name: 'Two Pair!', mult: 2 };
  const hasHighPair = Object.entries(counts).some(([r, cnt]) => Number(r) >= 11 && cnt === 2);
  if (hasHighPair) return { name: 'Jacks or Better', mult: 1.5 };
  return { name: 'No Winner', mult: 0 };
}

// === SLOTS DATA ===
const SLOT_SYMBOLS = [
  { id: '7', glyph: '7', bg: '#DC2626', fg: '#FEF08A', weight: 1 },
  { id: 'gem', glyph: '💎', bg: '#0284C7', fg: '#FFFFFF', weight: 2 },
  { id: 'taco', glyph: '🌮', bg: '#D97706', fg: '#FFFBEB', weight: 3 },
  { id: 'bell', glyph: '🔔', bg: '#CA8A04', fg: '#FFFFFF', weight: 3 },
  { id: 'clover', glyph: '🍀', bg: '#15803D', fg: '#FFFFFF', weight: 4 },
  { id: 'lemon', glyph: '🍋', bg: '#EAB308', fg: '#2B2118', weight: 5 },
] as const;

type SlotSymbol = (typeof SLOT_SYMBOLS)[number];

function pickWeightedSlot(): SlotSymbol {
  const total = SLOT_SYMBOLS.reduce((s, x) => s + x.weight, 0);
  let r = Math.random() * total;
  for (const s of SLOT_SYMBOLS) {
    r -= s.weight;
    if (r <= 0) return s;
  }
  return SLOT_SYMBOLS[SLOT_SYMBOLS.length - 1];
}

// === ROULETTE ===
const RED_NUMS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
type RoulettePick = 'red' | 'black' | 'even' | 'odd' | 'low' | 'mid' | 'high' | 'lucky7';

export const CasinoModal: React.FC<CasinoModalProps> = ({ snap, onClose, onSwapDirty, onApplyResult }) => {
  const [tab, setTab] = useState<CasinoGameTab>('slots');
  const [bet, setBet] = useState<number>(50);
  const [cageOpen, setCageOpen] = useState(false);
  const [banner, setBanner] = useState<{ text: string; tone: 'win' | 'lose' | 'info' }>({
    text: 'Welcome to El Dorado Casino! Pick a table or trade Dirty Cash at the Cage.',
    tone: 'info',
  });

  // Slots state
  const [reels, setReels] = useState<[SlotSymbol, SlotSymbol, SlotSymbol]>([SLOT_SYMBOLS[0], SLOT_SYMBOLS[2], SLOT_SYMBOLS[0]]);
  const [spinningSlots, setSpinningSlots] = useState(false);

  // Blackjack state
  const [bjDeck, setBjDeck] = useState<Card[]>([]);
  const [bjPlayer, setBjPlayer] = useState<Card[]>([]);
  const [bjDealer, setBjDealer] = useState<Card[]>([]);
  const [bjActiveBet, setBjActiveBet] = useState(0);
  const [bjStage, setBjStage] = useState<'idle' | 'playing' | 'done'>('idle');

  // Video Poker state
  const [vpDeck, setVpDeck] = useState<Card[]>([]);
  const [vpHand, setVpHand] = useState<Card[]>([]);
  const [vpHeld, setVpHeld] = useState<boolean[]>([false, false, false, false, false]);
  const [vpStage, setVpStage] = useState<'idle' | 'hold' | 'done'>('idle');
  const [vpActiveBet, setVpActiveBet] = useState(0);

  // Roulette state
  const [rPick, setRPick] = useState<RoulettePick>('red');
  const [rAngle, setRAngle] = useState(0);
  const [rSpinning, setRSpinning] = useState(false);
  const [rNumber, setRNumber] = useState<number | null>(null);

  // Dice & Mystery Packs state
  const [dicePick, setDicePick] = useState<'under' | 'seven' | 'over'>('over');
  const [diceVals, setDiceVals] = useState<[number, number]>([4, 5]);
  const [packDrop, setPackDrop] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);

  const spinSlots = () => {
    if (spinningSlots) return;
    if (snap.cleanCash < bet) {
      setBanner({ text: `Need $${bet} Clean Cash — swap Dirty Cash at the Cage!`, tone: 'lose' });
      return;
    }
    setSpinningSlots(true);
    setBanner({ text: `Spinning for $${bet}...`, tone: 'info' });
    let ticks = 0;
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      ticks += 1;
      setReels([pickWeightedSlot(), pickWeightedSlot(), pickWeightedSlot()]);
      if (ticks >= 10) {
        if (timerRef.current) window.clearInterval(timerRef.current);
        const r1 = pickWeightedSlot();
        const r2 = pickWeightedSlot();
        const r3 = pickWeightedSlot();
        setReels([r1, r2, r3]);
        setSpinningSlots(false);
        let mult = 0;
        let label = 'No match';
        if (r1.id === '7' && r2.id === '7' && r3.id === '7') {
          mult = 25;
          label = 'TRIPLE 777 JACKPOT!';
        } else if (r1.id === 'gem' && r2.id === 'gem' && r3.id === 'gem') {
          mult = 14;
          label = 'TRIPLE DIAMONDS!';
        } else if (r1.id === 'taco' && r2.id === 'taco' && r3.id === 'taco') {
          mult = 12;
          label = 'GOLDEN TACO JACKPOT!';
        } else if (r1.id === r2.id && r2.id === r3.id) {
          mult = 8;
          label = 'TRIPLE MATCH!';
        } else if (r1.id === r2.id || r2.id === r3.id || r1.id === r3.id) {
          mult = 2.2;
          label = 'Lucky Pair!';
        }
        const payout = Math.round(bet * mult);
        onApplyResult(bet, payout, 'El Dorado Slots', payout >= bet * 8 ? { xpBonus: 45 } : undefined);
        setBanner(
          payout > 0
            ? { text: `${label} Won $${payout.toLocaleString()}!`, tone: 'win' }
            : { text: 'Close! Spin again.', tone: 'lose' }
        );
      }
    }, 65);
  };

  // === BLACKJACK ===
  const dealBlackjack = () => {
    if (snap.cleanCash < bet) {
      setBanner({ text: `Need $${bet} Clean Cash to deal Blackjack.`, tone: 'lose' });
      return;
    }
    const deck = createDeck();
    const p = [deck.pop()!, deck.pop()!];
    const d = [deck.pop()!, deck.pop()!];
    setBjDeck(deck);
    setBjPlayer(p);
    setBjDealer(d);
    setBjActiveBet(bet);
    const pScore = bjScore(p);
    if (pScore === 21) {
      const win = Math.round(bet * 2.5);
      onApplyResult(bet, win, 'Blackjack', { xpBonus: 25 });
      setBjStage('done');
      setBanner({ text: `NATURAL BLACKJACK! Won $${win.toLocaleString()}!`, tone: 'win' });
    } else {
      onApplyResult(bet, 0, 'Blackjack');
      setBjStage('playing');
      setBanner({ text: `Your hand: ${pScore}. Hit, Stand, or Double!`, tone: 'info' });
    }
  };

  const finishDealerBj = (playerHand: Card[], wagerTotal: number, deckCopy: Card[]) => {
    const dealerHand = [...bjDealer];
    while (bjScore(dealerHand) < 17 && deckCopy.length > 0) {
      dealerHand.push(deckCopy.pop()!);
    }
    setBjDealer(dealerHand);
    setBjStage('done');
    const pVal = bjScore(playerHand);
    const dVal = bjScore(dealerHand);
    if (pVal > 21) {
      setBanner({ text: `Bust (${pVal})! House wins.`, tone: 'lose' });
      return;
    }
    if (dVal > 21 || pVal > dVal) {
      const payout = wagerTotal * 2;
      onApplyResult(0, payout, 'Blackjack', { xpBonus: 15 });
      setBanner({ text: `You beat Dealer (${pVal} vs ${dVal})! +$${payout.toLocaleString()}!`, tone: 'win' });
    } else if (pVal === dVal) {
      onApplyResult(0, wagerTotal, 'Blackjack');
      setBanner({ text: `Push (${pVal}). Returned $${wagerTotal}.`, tone: 'info' });
    } else {
      setBanner({ text: `Dealer wins (${dVal} vs ${pVal}).`, tone: 'lose' });
    }
  };

  const hitBlackjack = () => {
    if (bjStage !== 'playing') return;
    const nextDeck = [...bjDeck];
    const nextPlayer = [...bjPlayer, nextDeck.pop()!];
    setBjDeck(nextDeck);
    setBjPlayer(nextPlayer);
    const score = bjScore(nextPlayer);
    if (score >= 21) {
      finishDealerBj(nextPlayer, bjActiveBet, nextDeck);
    } else {
      setBanner({ text: `Hand at ${score}. Hit or Stand?`, tone: 'info' });
    }
  };

  const doubleBlackjack = () => {
    if (bjStage !== 'playing' || bjPlayer.length !== 2) return;
    if (snap.cleanCash < bjActiveBet) {
      setBanner({ text: `Need $${bjActiveBet} more Clean Cash to Double Down.`, tone: 'lose' });
      return;
    }
    onApplyResult(bjActiveBet, 0, 'Blackjack');
    const newWager = bjActiveBet * 2;
    setBjActiveBet(newWager);
    const nextDeck = [...bjDeck];
    const nextPlayer = [...bjPlayer, nextDeck.pop()!];
    setBjDeck(nextDeck);
    setBjPlayer(nextPlayer);
    finishDealerBj(nextPlayer, newWager, nextDeck);
  };

  // === VIDEO POKER ===
  const dealPoker = () => {
    if (snap.cleanCash < bet) {
      setBanner({ text: `Need $${bet} Clean Cash to play Video Poker.`, tone: 'lose' });
      return;
    }
    const deck = createDeck();
    const hand = [deck.pop()!, deck.pop()!, deck.pop()!, deck.pop()!, deck.pop()!];
    onApplyResult(bet, 0, 'Video Poker');
    setVpDeck(deck);
    setVpHand(hand);
    setVpHeld([false, false, false, false, false]);
    setVpActiveBet(bet);
    setVpStage('hold');
    setBanner({ text: 'Tap cards to HOLD, then press DRAW!', tone: 'info' });
  };

  const drawPoker = () => {
    if (vpStage !== 'hold') return;
    const deck = [...vpDeck];
    const finalHand = vpHand.map((card, i) => (vpHeld[i] ? card : deck.pop()!));
    setVpHand(finalHand);
    setVpStage('done');
    const res = evalVideoPoker(finalHand);
    const payout = Math.round(vpActiveBet * res.mult);
    if (payout > 0) {
      onApplyResult(0, payout, 'Video Poker', res.mult >= 6 ? { xpBonus: 35 } : { xpBonus: 10 });
      setBanner({ text: `${res.name} Won $${payout.toLocaleString()}!`, tone: 'win' });
    } else {
      setBanner({ text: 'No winning pair. Deal again!', tone: 'lose' });
    }
  };

  // === ROULETTE ===
  const spinRoulette = () => {
    if (rSpinning) return;
    if (snap.cleanCash < bet) {
      setBanner({ text: `Need $${bet} Clean Cash to spin Roulette.`, tone: 'lose' });
      return;
    }
    setRSpinning(true);
    const outcome = Math.floor(Math.random() * 37);
    setRAngle((prev) => prev + 720 + Math.floor(Math.random() * 360));
    setBanner({ text: `Wheel spinning ($${bet} on ${rPick.toUpperCase()})...`, tone: 'info' });
    window.setTimeout(() => {
      setRSpinning(false);
      setRNumber(outcome);
      const isRed = RED_NUMS.has(outcome);
      let mult = 0;
      if (rPick === 'red' && isRed) mult = 2;
      else if (rPick === 'black' && outcome > 0 && !isRed) mult = 2;
      else if (rPick === 'even' && outcome > 0 && outcome % 2 === 0) mult = 2;
      else if (rPick === 'odd' && outcome % 2 === 1) mult = 2;
      else if (rPick === 'low' && outcome >= 1 && outcome <= 12) mult = 3;
      else if (rPick === 'mid' && outcome >= 13 && outcome <= 24) mult = 3;
      else if (rPick === 'high' && outcome >= 25 && outcome <= 36) mult = 3;
      else if (rPick === 'lucky7' && (outcome === 7 || outcome === 0)) mult = 18;
      const payout = Math.round(bet * mult);
      onApplyResult(bet, payout, 'El Dorado Roulette', payout >= bet * 3 ? { xpBonus: 25 } : undefined);
      const colLabel = outcome === 0 ? 'GREEN 0' : isRed ? `RED ${outcome}` : `BLACK ${outcome}`;
      setBanner(
        payout > 0
          ? { text: `Ball landed on ${colLabel}! Won $${payout.toLocaleString()}!`, tone: 'win' }
          : { text: `Ball landed on ${colLabel}. Try again!`, tone: 'lose' }
      );
    }, 650);
  };

  // === DICE & MYSTERY PACKS ===
  const rollDice = () => {
    if (snap.cleanCash < bet) {
      setBanner({ text: `Need $${bet} Clean Cash to roll.`, tone: 'lose' });
      return;
    }
    const d1 = 1 + Math.floor(Math.random() * 6);
    const d2 = 1 + Math.floor(Math.random() * 6);
    setDiceVals([d1, d2]);
    const total = d1 + d2;
    let mult = 0;
    if (dicePick === 'under' && total < 7) mult = 2.2;
    else if (dicePick === 'seven' && total === 7) mult = 5;
    else if (dicePick === 'over' && total > 7) mult = 2.2;
    const payout = Math.round(bet * mult);
    onApplyResult(bet, payout, 'High-Low Craps', payout > 0 ? { xpBonus: 12 } : undefined);
    setBanner(
      payout > 0
        ? { text: `Rolled ${d1} + ${d2} = ${total}! Won $${payout.toLocaleString()}!`, tone: 'win' }
        : { text: `Rolled ${d1} + ${d2} = ${total}. House takes $${bet}.`, tone: 'lose' }
    );
  };

  const openMysteryPack = (cost: number, tierName: string) => {
    if (snap.cleanCash < cost) {
      setBanner({ text: `Need $${cost} Clean Cash for ${tierName}.`, tone: 'lose' });
      return;
    }
    const roll = Math.random();
    const scale = cost === 900 ? 6 : cost === 400 ? 2.6 : 1;
    if (roll < 0.42) {
      const cash = Math.round((90 + Math.random() * 340) * scale);
      onApplyResult(cost, cash, tierName, { xpBonus: Math.round(35 * scale) });
      setPackDrop(`${tierName}: Found $${cash.toLocaleString()} Clean Cash inside!`);
      setBanner({ text: `Unpacked $${cash.toLocaleString()} Clean Cash!`, tone: 'win' });
    } else if (roll < 0.72) {
      const boxes = Math.max(1, Math.round((1 + Math.floor(Math.random() * 2)) * scale));
      const boxTier: FizzTier = snap.preferredRecipe;
      onApplyResult(cost, 0, tierName, { boxes, boxTier, xpBonus: Math.round(40 * scale) });
      setPackDrop(`${tierName}: Stashed +${boxes} premium ${boxTier.toUpperCase()} boxes into your Vault!`);
      setBanner({ text: `Unpacked +${boxes} Vault Boxes!`, tone: 'win' });
    } else if (roll < 0.9) {
      const heatDrop = Math.round((5 + Math.random() * 5) * scale);
      const bonusCash = Math.round(60 * scale);
      onApplyResult(cost, bonusCash, tierName, { heatDrop, xpBonus: Math.round(45 * scale) });
      setPackDrop(`${tierName}: Bribe Pass (-${heatDrop}% Heat) + $${bonusCash} Clean Cash!`);
      setBanner({ text: `Heat dropped -${heatDrop}% & +$${bonusCash}!`, tone: 'win' });
    } else {
      const jackpot = Math.round(cost * 3.4);
      onApplyResult(cost, jackpot, tierName, { xpBonus: Math.round(90 * scale) });
      setPackDrop(`GOLD JACKPOT ${tierName}: $${jackpot.toLocaleString()} Clean Cash!`);
      setBanner({ text: `MEGA PACK JACKPOT +$${jackpot.toLocaleString()}!`, tone: 'win' });
    }
  };

  const bjPlayerScore = useMemo(() => bjScore(bjPlayer), [bjPlayer]);
  const bjDealerScore = useMemo(() => bjScore(bjDealer), [bjDealer]);

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-sm sm:p-4">
      <div className="animate-pop-in flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border-[3px] border-[#F5C451] bg-[#1D0B14] text-[#FBF2E1] shadow-[0_12px_40px_rgba(0,0,0,0.65)]">
        {/* Top Casino Marquee Header */}
        <div className="flex items-center justify-between gap-2 border-b-2 border-[#F5C451]/40 bg-gradient-to-r from-[#4C0519] via-[#7F1D1D] to-[#4C0519] px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-[#F5C451]" />
              <h2 className="truncate font-display text-lg font-extrabold tracking-tight text-[#FDE047]">
                El Dorado Casino
              </h2>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[11px] font-bold tabular-nums">
              <span className="text-[#4CE0B3]">Clean: ${snap.cleanCash.toLocaleString()}</span>
              <span className="text-[#F5C451]">Dirty: ${snap.dirtyCash.toLocaleString()}</span>
              <span className="text-[#FCA5A5]">Heat: {snap.heat}%</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCageOpen((v) => !v)}
              className={`min-h-[38px] rounded-xl border-2 px-2.5 text-[11px] font-extrabold transition-colors ${
                cageOpen
                  ? 'border-[#FDE047] bg-[#F5C451] text-[#2B2118]'
                  : 'border-[#F5C451]/60 bg-[#2B0E1A] text-[#FDE047]'
              }`}
            >
              Cash Cage
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Leave casino"
              className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#F5C451]/40 bg-[#2B0E1A] text-[#FBF2E1]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* High-Roller Cash Cage Drawer */}
        {cageOpen && (
          <div className="border-b border-[#F5C451]/30 bg-[#2A101B] px-4 py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-extrabold text-[#FDE047]">High-Roller Cashier Cage</div>
                <div className="text-[10px] font-semibold text-[#FDE68A]/80">
                  Swap Dirty Cash for Clean Chips (-14% house skim · slight Heat)
                </div>
              </div>
              <div className="flex gap-1.5">
                {[100, 500].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={snap.dirtyCash < amt}
                    onClick={() => onSwapDirty(amt)}
                    className="min-h-[36px] rounded-lg border border-[#F5C451] bg-[#4C0519] px-2.5 text-[11px] font-extrabold text-[#FDE047] disabled:opacity-35"
                  >
                    ${amt}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={snap.dirtyCash < 50}
                  onClick={() => onSwapDirty(snap.dirtyCash)}
                  className="min-h-[36px] rounded-lg bg-[#F5C451] px-2.5 text-[11px] font-extrabold text-[#2B2118] disabled:opacity-35"
                >
                  All (${snap.dirtyCash})
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Game Selector Tabs */}
        <div className="grid grid-cols-5 gap-1 border-b border-white/10 bg-[#14070E] p-1.5">
          {(
            [
              { id: 'slots', label: 'Slots', icon: <Coins className="h-3.5 w-3.5" /> },
              { id: 'blackjack', label: 'Blackjack', icon: <Spade className="h-3.5 w-3.5" /> },
              { id: 'poker', label: 'Poker', icon: <Trophy className="h-3.5 w-3.5" /> },
              { id: 'roulette', label: 'Roulette', icon: <RefreshCw className="h-3.5 w-3.5" /> },
              { id: 'packs', label: 'Dice/Packs', icon: <Package className="h-3.5 w-3.5" /> },
            ] as const
          ).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setTab(g.id)}
              className={`flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[10px] font-extrabold transition-colors ${
                tab === g.id ? 'bg-[#F5C451] text-[#2B2118]' : 'bg-[#260E1B] text-[#F5E7D3] active:bg-[#3A1629]'
              }`}
            >
              {g.icon}
              <span>{g.label}</span>
            </button>
          ))}
        </div>

        {/* Scrollable Felt Table Area */}
        <div className="sheet-scroll flex-1 space-y-3 overflow-y-auto p-3.5">
          {/* Status Banner */}
          <div
            className={`rounded-xl border px-3 py-2 text-center text-xs font-extrabold ${
              banner.tone === 'win'
                ? 'border-[#34D399] bg-[#064E3B] text-[#A7F3D0]'
                : banner.tone === 'lose'
                  ? 'border-[#F87171]/60 bg-[#450A0A] text-[#FECACA]'
                  : 'border-[#F5C451]/40 bg-[#2C1220] text-[#FDE68A]'
            }`}
          >
            {banner.text}
          </div>

          {/* Bet Selector (for Slots, Blackjack, Poker, Roulette, Craps) */}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#260E1B] px-3 py-2">
            <span className="text-[11px] font-extrabold text-[#FDE68A]">Wager</span>
            <div className="flex flex-wrap gap-1">
              {BET_TIERS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setBet(amt)}
                  className={`min-h-[34px] rounded-lg px-2.5 text-xs font-extrabold tabular-nums ${
                    bet === amt
                      ? 'bg-[#F5C451] text-[#2B2118]'
                      : 'border border-white/15 bg-[#190912] text-[#FBF2E1]'
                  }`}
                >
                  ${amt}
                </button>
              ))}
            </div>
          </div>

          {/* === GAME 1: SLOTS === */}
          {tab === 'slots' && (
            <div className="rounded-2xl border-2 border-[#F5C451]/70 bg-gradient-to-b from-[#0F5132] to-[#0B3B24] p-4 shadow-inner">
              <div className="grid grid-cols-3 gap-2.5 rounded-2xl border-[3px] border-[#F5C451] bg-[#140B10] p-3">
                {reels.map((r, idx) => (
                  <div
                    key={idx}
                    className="flex h-24 items-center justify-center rounded-xl border-2 border-white/20 text-4xl font-black shadow-inner"
                    style={{ backgroundColor: r.bg, color: r.fg }}
                  >
                    {r.glyph}
                  </div>
                ))}
              </div>
              <div className="mt-2.5 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] font-bold text-[#D1FAE5]">
                <span>7-7-7: 25×</span>
                <span>💎💎💎: 14×</span>
                <span>🌮🌮🌮: 12×</span>
                <span>Any 3: 8×</span>
                <span>Pair: 2.2×</span>
              </div>
              <button
                type="button"
                disabled={spinningSlots}
                onClick={spinSlots}
                className="mt-3 min-h-[48px] w-full rounded-2xl border-2 border-[#2B2118] bg-[#F5C451] text-sm font-extrabold text-[#2B2118] shadow-[0_3px_0_#92400E] active:translate-y-0.5 disabled:opacity-50"
              >
                {spinningSlots ? 'Spinning...' : `Spin Reels · $${bet}`}
              </button>
            </div>
          )}

          {/* === GAME 2: BLACKJACK === */}
          {tab === 'blackjack' && (
            <div className="space-y-3 rounded-2xl border-2 border-[#F5C451]/60 bg-[#0F5132] p-4">
              <div>
                <div className="mb-1 flex justify-between text-[11px] font-extrabold text-[#D1FAE5]">
                  <span>Dealer</span>
                  <span className="tabular-nums">
                    {bjStage === 'done' ? `Total: ${bjDealerScore}` : bjDealer.length ? 'Showing 1 card' : '--'}
                  </span>
                </div>
                <div className="flex min-h-[72px] flex-wrap gap-2">
                  {bjDealer.map((c, idx) => (
                    <PlayingCard key={idx} card={c} hidden={bjStage === 'playing' && idx === 1} />
                  ))}
                </div>
              </div>

              <div className="border-t border-white/15 pt-3">
                <div className="mb-1 flex justify-between text-[11px] font-extrabold text-[#FEF3C7]">
                  <span>Your Hand</span>
                  <span className="tabular-nums">{bjPlayer.length ? `Total: ${bjPlayerScore}` : '--'}</span>
                </div>
                <div className="flex min-h-[72px] flex-wrap gap-2">
                  {bjPlayer.map((c, idx) => (
                    <PlayingCard key={idx} card={c} />
                  ))}
                </div>
              </div>

              {bjStage === 'playing' ? (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={hitBlackjack}
                    className="min-h-[46px] rounded-xl border-2 border-[#2B2118] bg-[#F5C451] text-xs font-extrabold text-[#2B2118]"
                  >
                    Hit
                  </button>
                  <button
                    type="button"
                    onClick={() => finishDealerBj(bjPlayer, bjActiveBet, [...bjDeck])}
                    className="min-h-[46px] rounded-xl border-2 border-[#2B2118] bg-[#FBF2E1] text-xs font-extrabold text-[#2B2118]"
                  >
                    Stand
                  </button>
                  <button
                    type="button"
                    disabled={bjPlayer.length !== 2 || snap.cleanCash < bjActiveBet}
                    onClick={doubleBlackjack}
                    className="min-h-[46px] rounded-xl border-2 border-[#F5C451] bg-[#7F1D1D] text-xs font-extrabold text-[#FEF3C7] disabled:opacity-40"
                  >
                    Double
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={dealBlackjack}
                  className="min-h-[48px] w-full rounded-2xl border-2 border-[#2B2118] bg-[#F5C451] text-sm font-extrabold text-[#2B2118] shadow-[0_3px_0_#92400E]"
                >
                  Deal Blackjack · ${bet}
                </button>
              )}
            </div>
          )}

          {/* === GAME 3: VIDEO POKER === */}
          {tab === 'poker' && (
            <div className="space-y-3 rounded-2xl border-2 border-[#F5C451]/60 bg-[#0F5132] p-4">
              <div className="grid grid-cols-5 gap-1.5">
                {(vpHand.length > 0 ? vpHand : [null, null, null, null, null]).map((c, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={vpStage !== 'hold'}
                    onClick={() =>
                      setVpHeld((prev) => prev.map((v, i) => (i === idx ? !v : v)))
                    }
                    className="flex flex-col items-center gap-1"
                  >
                    {c ? (
                      <PlayingCard card={c} held={vpStage === 'hold' && vpHeld[idx]} fullWidth />
                    ) : (
                      <div className="flex h-20 w-full items-center justify-center rounded-xl border-2 border-white/25 bg-[#14532D] text-lg font-black text-[#F5C451]">
                        ♠
                      </div>
                    )}
                    {vpStage === 'hold' && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-black ${
                          vpHeld[idx] ? 'bg-[#F5C451] text-[#2B2118]' : 'bg-black/35 text-white/75'
                        }`}
                      >
                        {vpHeld[idx] ? 'HELD' : 'TAP'}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap justify-center gap-x-2.5 gap-y-0.5 text-[10px] font-bold text-[#D1FAE5]">
                <span>Royal 50×</span>
                <span>4-Kind 15×</span>
                <span>Full House 9×</span>
                <span>Flush 6×</span>
                <span>Straight 4×</span>
                <span>3-Kind 3×</span>
                <span>2-Pair 2×</span>
                <span>Jacks+ 1.5×</span>
              </div>
              {vpStage === 'hold' ? (
                <button
                  type="button"
                  onClick={drawPoker}
                  className="min-h-[48px] w-full rounded-2xl border-2 border-[#2B2118] bg-[#34D399] text-sm font-extrabold text-[#064E3B] shadow-[0_3px_0_#065F46]"
                >
                  Draw Replacement Cards
                </button>
              ) : (
                <button
                  type="button"
                  onClick={dealPoker}
                  className="min-h-[48px] w-full rounded-2xl border-2 border-[#2B2118] bg-[#F5C451] text-sm font-extrabold text-[#2B2118] shadow-[0_3px_0_#92400E]"
                >
                  Deal 5-Card Poker · ${bet}
                </button>
              )}
            </div>
          )}

          {/* === GAME 4: ROULETTE === */}
          {tab === 'roulette' && (
            <div className="space-y-3 rounded-2xl border-2 border-[#F5C451]/60 bg-[#0F5132] p-4">
              <div className="flex items-center justify-center gap-5">
                <div
                  className="relative flex h-28 w-28 items-center justify-center rounded-full border-4 border-[#F5C451] bg-[#1E293B] shadow-lg transition-transform duration-500 ease-out"
                  style={{ transform: `rotate(${rAngle}deg)` }}
                >
                  <div className="absolute inset-1 rounded-full border-4 border-dashed border-[#DC2626]" />
                  <div className="h-3 w-3 rounded-full bg-[#FDE047]" />
                  <div className="absolute -top-1 h-3 w-3 rounded-full bg-white shadow" />
                </div>
                <div className="text-center">
                  <div className="text-[10px] font-bold uppercase text-[#D1FAE5]">Last Ball</div>
                  <div
                    className={`mt-1 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#F5C451] font-mono-num text-xl font-black ${
                      rNumber === null
                        ? 'bg-[#14532D] text-[#D1FAE5]'
                        : rNumber === 0
                          ? 'bg-[#16A34A] text-white'
                          : RED_NUMS.has(rNumber)
                            ? 'bg-[#DC2626] text-white'
                            : 'bg-[#111827] text-white'
                    }`}
                  >
                    {rNumber === null ? '--' : rNumber}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'red', label: 'Red (2×)', bg: 'bg-[#B91C1C] text-white' },
                    { id: 'black', label: 'Black (2×)', bg: 'bg-[#111827] text-white' },
                    { id: 'even', label: 'Even (2×)', bg: 'bg-[#14532D] text-[#FEF3C7]' },
                    { id: 'odd', label: 'Odd (2×)', bg: 'bg-[#14532D] text-[#FEF3C7]' },
                    { id: 'low', label: '1-12 (3×)', bg: 'bg-[#1E3A8A] text-white' },
                    { id: 'mid', label: '13-24 (3×)', bg: 'bg-[#1E3A8A] text-white' },
                    { id: 'high', label: '25-36 (3×)', bg: 'bg-[#1E3A8A] text-white' },
                    { id: 'lucky7', label: '0 or 7 (18×)', bg: 'bg-[#78350F] text-[#FDE047]' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRPick(opt.id)}
                    className={`min-h-[42px] rounded-xl border-2 px-1 text-[10px] font-extrabold ${opt.bg} ${
                      rPick === opt.id ? 'border-[#FDE047] ring-2 ring-[#FDE047]' : 'border-white/20 opacity-85'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={rSpinning}
                onClick={spinRoulette}
                className="min-h-[48px] w-full rounded-2xl border-2 border-[#2B2118] bg-[#F5C451] text-sm font-extrabold text-[#2B2118] shadow-[0_3px_0_#92400E] disabled:opacity-50"
              >
                {rSpinning ? 'Spinning Wheel...' : `Spin Roulette · $${bet}`}
              </button>
            </div>
          )}

          {/* === GAME 5: HIGH-LOW DICE & MYSTERY VAULT PACKS === */}
          {tab === 'packs' && (
            <div className="space-y-3">
              {/* Craps High-Low 2d6 */}
              <div className="rounded-2xl border-2 border-[#F5C451]/60 bg-[#0F5132] p-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FEF3C7]">
                    <Dices className="h-4 w-4 text-[#F5C451]" />
                    High-Low 2d6 Craps
                  </div>
                  <div className="flex items-center gap-1.5">
                    {diceVals.map((v, idx) => (
                      <span
                        key={idx}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border-2 border-[#2B2118] bg-[#FBF2E1] font-mono-num text-base font-black text-[#2B2118]"
                      >
                        {v}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'under', label: 'Under 7 (2.2×)' },
                      { id: 'seven', label: 'Lucky 7 (5×)' },
                      { id: 'over', label: 'Over 7 (2.2×)' },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDicePick(d.id)}
                      className={`min-h-[40px] rounded-xl border-2 text-[10px] font-extrabold ${
                        dicePick === d.id
                          ? 'border-[#2B2118] bg-[#F5C451] text-[#2B2118]'
                          : 'border-white/20 bg-[#14532D] text-[#FBF2E1]'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={rollDice}
                  className="mt-2.5 min-h-[44px] w-full rounded-xl border-2 border-[#2B2118] bg-[#FBF2E1] text-xs font-extrabold text-[#2B2118]"
                >
                  Roll 2d6 · ${bet}
                </button>
              </div>

              {/* Mystery Vault Backpacks / Briefcases */}
              <div className="rounded-2xl border-2 border-[#F5C451]/60 bg-[#2A101B] p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FDE047]">
                    <Package className="h-4 w-4" />
                    Mystery Casino Packs
                  </div>
                  <span className="flex items-center gap-1 text-[10px] font-bold text-[#FCA5A5]">
                    <Flame className="h-3 w-3" /> Cash · Vault Boxes · Heat Drops
                  </span>
                </div>
                {packDrop && (
                  <div className="mb-2 rounded-xl border border-[#F5C451]/40 bg-[#4C0519] px-3 py-1.5 text-[11px] font-extrabold text-[#FEF08A]">
                    {packDrop}
                  </div>
                )}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { cost: 150, name: 'Street Pack', color: 'bg-[#1E3A8A]' },
                    { cost: 400, name: 'Cartel Case', color: 'bg-[#7C3AED]' },
                    { cost: 900, name: 'El Dorado', color: 'bg-[#B45309]' },
                  ].map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      disabled={snap.cleanCash < p.cost}
                      onClick={() => openMysteryPack(p.cost, p.name)}
                      className={`flex min-h-[68px] flex-col items-center justify-center rounded-xl border-2 border-[#F5C451]/70 p-2 text-center shadow active:translate-y-0.5 disabled:opacity-40 ${p.color}`}
                    >
                      <span className="text-[11px] font-extrabold text-white">{p.name}</span>
                      <span className="mt-1 rounded bg-[#F5C451] px-2 py-0.5 font-mono-num text-[11px] font-black text-[#2B2118]">
                        ${p.cost}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const PlayingCard: React.FC<{ card: Card; hidden?: boolean; held?: boolean; fullWidth?: boolean }> = ({
  card,
  hidden,
  held,
  fullWidth,
}) => {
  const isRed = card.suit === '♥' || card.suit === '♦';
  if (hidden) {
    return (
      <div
        className={`flex h-20 items-center justify-center rounded-xl border-2 border-[#F5C451] bg-[#7F1D1D] text-lg font-black text-[#F5C451] shadow ${
          fullWidth ? 'w-full' : 'w-14'
        }`}
      >
        ★
      </div>
    );
  }
  return (
    <div
      className={`flex h-20 flex-col justify-between rounded-xl border-2 bg-[#FFFDF7] p-1.5 font-mono-num font-black shadow ${
        fullWidth ? 'w-full' : 'w-14'
      } ${held ? 'border-[#F5C451] ring-2 ring-[#F5C451]' : 'border-[#2B2118]'} ${
        isRed ? 'text-[#DC2626]' : 'text-[#111827]'
      }`}
    >
      <div className="text-left text-xs leading-none">{rankStr(card.rank)}</div>
      <div className="text-center text-xl leading-none">{card.suit}</div>
      <div className="text-right text-xs leading-none">{card.suit}</div>
    </div>
  );
};
