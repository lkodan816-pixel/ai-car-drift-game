interface TitleScreenProps {
  onStart: () => void;
}

export function TitleScreen({ onStart }: TitleScreenProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10">
      {/* Upper-left lockup anchored in calm sky/snow negative space */}
      <div className="pointer-events-auto flex max-w-md flex-col items-start gap-5">
        <svg
          viewBox="0 0 380 124"
          className="w-[300px] sm:w-[370px]"
          role="img"
          aria-label="Alpine M3 Drift and Plow"
        >
          {/* Classic M-inspired tricolor diagonal bars */}
          <polygon points="8,14 26,14 14,56 -4,56" fill="#3a9ad9" transform="translate(8,0)" />
          <polygon points="28,14 46,14 34,56 16,56" fill="#1d4489" transform="translate(8,0)" />
          <polygon points="48,14 66,14 54,56 36,56" fill="#d1262c" transform="translate(8,0)" />

          {/* Bold emblem typography */}
          <text
            x="84"
            y="49"
            fill="#f5f8fc"
            stroke="#0e1926"
            strokeWidth="7"
            paintOrder="stroke fill"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="44"
            letterSpacing="2"
          >
            M3 ALPINE
          </text>

          {/* Stylized mountain crest divider */}
          <polyline
            points="10,72 195,72 212,60 228,72 365,72"
            fill="none"
            stroke="#e6841f"
            strokeWidth="3.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          <text
            x="14"
            y="108"
            fill="#ffae42"
            stroke="#0e1926"
            strokeWidth="6"
            paintOrder="stroke fill"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="32"
            letterSpacing="6"
          >
            DRIFT &amp; PLOW
          </text>
        </svg>

        <button
          type="button"
          data-start="true"
          onClick={(e) => {
            e.currentTarget.blur();
            onStart();
          }}
          className="font-display cursor-pointer rounded border-2 border-[#0e1926] bg-[#e6841f] px-9 py-3.5 text-xl font-bold tracking-[0.14em] text-[#0e1926] shadow-[0_6px_0_#0e1926,0_10px_24px_rgba(10,18,30,0.45)] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#f59732] active:translate-y-1 active:shadow-[0_2px_0_#0e1926]"
        >
          START DRIVE
        </button>
      </div>

      {/* Single flat, borderless control-hint line + version tag */}
      <div className="relative flex flex-col items-center justify-center gap-1 pb-1 text-center sm:flex-row">
        <div className="hud-text-shadow text-xs font-semibold tracking-wider text-[#eef4fa] sm:text-sm">
          WASD / Arrows Drive &middot; Space Handbrake Drift &middot; Shift Boost &middot; B Shop &middot; C Camera &middot; Esc Pause
        </div>
        <span className="hud-text-shadow font-display text-xs font-bold tracking-[0.12em] text-[#ffd166] sm:absolute sm:right-0">
          v0.1 Beta
        </span>
      </div>
    </div>
  );
}
