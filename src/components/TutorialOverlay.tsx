import React from 'react';
import { ArrowRight, Sparkles, X } from 'lucide-react';

interface TutorialOverlayProps {
  step: number;
  businessName: string;
  onNext: () => void;
  onSkip: () => void;
}

const STEPS = [
  {
    title: '1. Tap the Glowing Griddle',
    body: 'Try it now! Tap the highlighted Main Griddle on the kitchen floor to speed up cooking right away. You already start with a full 7-role crew across Shop & Lab.',
    actionHint: 'Tap Main Griddle on floor',
    cta: 'Next',
  },
  {
    title: '2. Orders, VIPs & Pets',
    body: 'Check little icons over guests to see what food they want, or adopt wandering Pets in the Crew tab for permanent buffs. Tap the Counter, a Booth, or a Pet to continue!',
    actionHint: 'Tap Counter or a Booth',
    cta: 'Next: City',
  },
  {
    title: '3. Explore Desert City',
    body: 'Tap the pulsing City button below to roam the full valley map! Find and unlock unique restaurants, cash-wash fronts (like Car Washes), and hidden underground labs.',
    actionHint: 'Tap City button below',
    cta: 'Open City',
  },
  {
    title: '4. Visit Your Secret Lab',
    body: 'Your hidden Herb empire runs downstairs! Tap the pulsing Lab button below to descend beneath the freezer hatch.',
    actionHint: 'Tap Lab button below',
    cta: 'Go to Lab',
  },
  {
    title: '5. Keep Herb Beds Watered',
    body: 'Use the Water quick button on the dock bar—or tap a glowing Herb Bed directly! Follow the colored pipe from Plants → Extractor → Vat → Vault.',
    actionHint: 'Tap Water button or a Planter',
    cta: 'Next: Finish',
  },
  {
    title: '6. Ready to Run Your Empire!',
    body: 'Use 0.5x–5x speeds top-right, claim Daily Gift crates, watch Weather & Heat, and flip/drag any new Build before tapping the Green Check. Have fun!',
    actionHint: 'All set!',
    cta: 'Start Playing',
  },
];

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({ step, businessName, onNext, onSkip }) => {
  if (step < 0 || step >= STEPS.length) return null;
  const current = STEPS[step];

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-[132px] z-40 flex justify-center sm:bottom-[128px]">
      <div className="animate-pop-in pointer-events-auto w-full max-w-md rounded-2xl border-[3px] border-[#2B2118] bg-[#FBF2E1] p-4 text-[#2B2118] shadow-[0_6px_0_#2B2118]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-extrabold tracking-wide text-[#1E8A82]">
                {businessName} Guide · {step + 1}/{STEPS.length}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-extrabold text-[#B45309]">
                <Sparkles className="h-2.5 w-2.5" />
                {current.actionHint}
              </span>
            </div>
            <h3 className="mt-0.5 font-display text-base font-extrabold leading-tight">{current.title}</h3>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Skip tutorial"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-[#E7D8C0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1.5 text-xs font-semibold leading-relaxed text-[#4E3E30]">{current.body}</p>

        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {STEPS.map((_, idx) => (
              <span
                key={idx}
                className={`h-2 rounded-full transition-all ${
                  idx === step ? 'w-5 bg-[#D95334]' : idx < step ? 'w-2 bg-[#1E8A82]' : 'w-2 bg-[#2B2118]/20'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSkip}
              className="min-h-[38px] rounded-xl px-2.5 text-xs font-bold text-[#6E5B49] hover:bg-[#E7D8C0]"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={onNext}
              className="flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-[#2B2118] bg-[#D95334] px-3.5 text-xs font-extrabold text-[#FBF2E1] shadow-[0_2px_0_#2B2118] active:translate-y-0.5"
            >
              {current.cta}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
