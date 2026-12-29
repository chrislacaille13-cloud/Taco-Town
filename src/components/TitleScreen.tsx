import React from 'react';
import { Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';

const DESKTOP_ART = '/src/assets/images/title_key_art_1798538693187.jpg';
const MOBILE_ART = '/src/assets/images/mobile_key_art_1798538693751.jpg';

interface TitleScreenProps {
  hasSave: boolean;
  muted: boolean;
  onStartNew: () => void;
  onContinue: () => void;
  onToggleMute: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasSave,
  muted,
  onStartNew,
  onContinue,
  onToggleMute,
}) => {
  return (
    <div className="absolute inset-0 z-30 h-full w-full overflow-hidden bg-[#231B14]">
      {/* Responsive Key-Art Diorama Backdrop */}
      <picture className="absolute inset-0 block h-full w-full">
        <source media="(max-width: 767px)" srcSet={MOBILE_ART} />
        <img
          src={DESKTOP_ART}
          alt="Cutaway illustration of Taco Town desert diner above a secret craft soda lab"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center animate-keyart-pan"
        />
      </picture>

      {/* Measured contrast scrim in calm sky zone only */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#231B14]/35 via-transparent to-[#231B14]/70 md:bg-gradient-to-r md:from-[#231B14]/55 md:via-[#231B14]/15 md:to-transparent" />

      {/* Mute toggle top-right */}
      <button
        type="button"
        onClick={onToggleMute}
        aria-label={muted ? 'Unmute audio' : 'Mute audio'}
        className="absolute right-4 top-4 z-20 flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#2B2118] bg-[#FBF2E1]/95 text-[#2B2118] shadow-md transition-transform active:scale-95"
      >
        {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
      </button>

      {/* Main Title Lockup over calm negative space */}
      <div className="relative z-10 flex h-full w-full flex-col justify-between p-6 pt-safe pb-safe md:max-w-xl md:justify-center md:p-12">
        <div className="mt-4 flex flex-col items-center text-center md:mt-0 md:items-start md:text-left">
          {/* Bespoke inline SVG retro diner sign lockup */}
          <svg
            viewBox="0 0 420 148"
            className="w-[290px] max-w-full drop-shadow-[0_6px_0_rgba(43,33,24,0.85)] sm:w-[340px] md:w-[390px]"
            aria-label="Taco Town"
          >
            {/* Outer retro turquoise sign frame */}
            <rect
              x="6"
              y="8"
              width="408"
              height="132"
              rx="22"
              fill="#1E8A82"
              stroke="#2B2118"
              strokeWidth="7"
            />
            <rect
              x="16"
              y="18"
              width="388"
              height="112"
              rx="15"
              fill="#FBF2E1"
              stroke="#2B2118"
              strokeWidth="4"
            />
            {/* Minimal cactus emblem */}
            <g transform="translate(334, 34)">
              <rect x="18" y="8" width="16" height="72" rx="8" fill="#4C9A5A" stroke="#2B2118" strokeWidth="4" />
              <path d="M18 38 H8 A6 6 0 0 1 2 32 V24" fill="none" stroke="#2B2118" strokeWidth="14" strokeLinecap="round" />
              <path d="M18 38 H8 A6 6 0 0 1 2 32 V24" fill="none" stroke="#4C9A5A" strokeWidth="7" strokeLinecap="round" />
              <path d="M34 46 H44 A6 6 0 0 0 50 40 V30" fill="none" stroke="#2B2118" strokeWidth="14" strokeLinecap="round" />
              <path d="M34 46 H44 A6 6 0 0 0 50 40 V30" fill="none" stroke="#4C9A5A" strokeWidth="7" strokeLinecap="round" />
            </g>
            {/* Main Title Typography */}
            <text
              x="36"
              y="69"
              fill="#D95334"
              stroke="#2B2118"
              strokeWidth="4"
              paintOrder="stroke"
              style={{ fontFamily: '"Bricolage Grotesque", sans-serif', fontWeight: 800, fontSize: '54px', letterSpacing: '-0.02em' }}
            >
              TACO
            </text>
            <text
              x="36"
              y="116"
              fill="#E8A838"
              stroke="#2B2118"
              strokeWidth="4"
              paintOrder="stroke"
              style={{ fontFamily: '"Bricolage Grotesque", sans-serif', fontWeight: 800, fontSize: '50px', letterSpacing: '0.01em' }}
            >
              TOWN
            </text>
          </svg>

          <p className="mt-4 max-w-sm rounded-lg bg-[#231B14]/75 px-3.5 py-2 text-sm font-semibold leading-snug text-[#FBF2E1] md:bg-transparent md:px-0 md:py-0 md:text-base md:drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
            A sunny taco diner up front. A secret craft-soda lab below.
          </p>
        </div>

        {/* Actions */}
        <div className="mb-3 flex flex-col items-center gap-3 md:mt-7 md:mb-0 md:items-start">
          <div className="flex w-full max-w-xs flex-col gap-2.5 sm:flex-row md:max-w-none">
            {hasSave ? (
              <>
                <button
                  type="button"
                  onClick={onContinue}
                  className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-xl border-[3px] border-[#2B2118] bg-[#D95334] px-6 py-3 font-display text-lg font-extrabold text-[#FBF2E1] shadow-[0_4px_0_#2B2118] transition-transform hover:bg-[#E15D3E] active:translate-y-0.5 active:shadow-[0_2px_0_#2B2118] whitespace-nowrap"
                >
                  <Play className="h-5 w-5 fill-current" />
                  Continue Shift
                </button>
                <button
                  type="button"
                  onClick={onStartNew}
                  className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-[3px] border-[#2B2118] bg-[#FBF2E1] px-5 py-3 font-display text-base font-bold text-[#2B2118] shadow-[0_4px_0_#2B2118] transition-transform hover:bg-white active:translate-y-0.5 active:shadow-[0_2px_0_#2B2118] whitespace-nowrap"
                >
                  <RotateCcw className="h-4 w-4" />
                  New Game
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onStartNew}
                className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-xl border-[3px] border-[#2B2118] bg-[#D95334] px-8 py-3 font-display text-xl font-extrabold text-[#FBF2E1] shadow-[0_4px_0_#2B2118] transition-transform hover:bg-[#E15D3E] active:translate-y-0.5 active:shadow-[0_2px_0_#2B2118] md:w-auto whitespace-nowrap"
              >
                <Play className="h-5 w-5 fill-current" />
                Open Shop
              </button>
            )}
          </div>

          <p className="text-xs font-medium tracking-wide text-[#FBF2E1]/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
            Tap stations to boost · Drag to pan · Pinch to zoom
          </p>
        </div>
      </div>
    </div>
  );
};
