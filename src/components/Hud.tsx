import type { HudSnapshot } from '../game/types';

interface HudProps {
  hud: HudSnapshot;
  onOpenShop: () => void;
  onToggleCamera: () => void;
  onResetCar: () => void;
  onToggleMute: () => void;
  onPause: () => void;
}

const SURFACE_LABEL: Record<HudSnapshot['surface'], string> = {
  asphalt: 'ASPHALT',
  plaza: 'COBBLESTONE',
  snow: 'DEEP SNOW',
  ice: 'FROZEN POND',
};

const SURFACE_COLOR: Record<HudSnapshot['surface'], string> = {
  asphalt: '#cbd5e1',
  plaza: '#e2c598',
  snow: '#dff0ff',
  ice: '#69c9ff',
};

export function Hud({
  hud,
  onOpenShop,
  onToggleCamera,
  onResetCar,
  onToggleMute,
  onPause,
}: HudProps) {
  const clearProgress = Math.min(100, (hud.clearedPct / hud.targetPct) * 100);
  const rpmPct = Math.min(100, Math.max(0, ((hud.rpm - 900) / 6300) * 100));
  const rpmColor =
    hud.rpm >= 6200 ? '#e63946' : hud.rpm >= 4800 ? '#f59e0b' : '#3a9ad9';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-5">
      {/* Top Row: Perimeter Cash/Snow Cluster + Dynamic Drift Banner + Utility Icons */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Cash & Town Plow Progress */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-4 rounded border-2 border-[#0e1926] bg-[rgba(18,30,45,0.88)] px-3.5 py-2 shadow-[0_4px_0_rgba(10,18,30,0.65)]">
            <div>
              <div className="text-[10px] font-bold tracking-[0.14em] text-[#9eb4cc]">
                CASH
              </div>
              <div
                data-testid="hud-cash"
                className="font-display tabular-nums text-2xl leading-none font-bold text-[#ffd166]"
              >
                ${hud.cash.toLocaleString()}
              </div>
            </div>

            <div className="h-8 w-[1.5px] bg-[#2e445c]" />

            <div className="min-w-[120px]">
              <div className="flex items-baseline justify-between gap-2 text-[10px] font-bold tracking-[0.12em] text-[#9eb4cc]">
                <span>STORM {hud.stormLevel}</span>
                <span className="tabular-nums text-[#e6f1fc]">
                  {hud.clearedPct}% / {hud.targetPct}%
                </span>
              </div>
              <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-sm bg-[#0c1621]">
                <div
                  className="h-full bg-[#e6841f] transition-all duration-150"
                  style={{ width: `${clearProgress}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Top-Center: Dynamic Drift Combo Readout (appears while sliding or banking) */}
        <div className="flex flex-col items-center">
          {hud.driftActive && (
            <div className="flex flex-col items-center rounded border-2 border-[#0e1926] bg-[rgba(18,30,45,0.9)] px-5 py-2 shadow-[0_4px_0_rgba(10,18,30,0.7)]">
              <div className="flex items-baseline gap-2.5">
                <span
                  data-testid="hud-drift-points"
                  className="font-display tabular-nums text-3xl leading-none font-bold text-[#ffffff]"
                >
                  {hud.driftPoints.toLocaleString()}
                </span>
                <span className="font-display tabular-nums rounded bg-[#e6841f] px-1.5 py-0.5 text-lg leading-none font-bold text-[#0e1926]">
                  &times;{hud.driftMultiplier}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-3 text-[11px] font-bold tracking-[0.12em] text-[#9ec4ea]">
                <span>DRIFT</span>
                <span className="tabular-nums text-[#ffd166]">
                  {hud.driftAngleDeg}&deg; PEAK
                </span>
              </div>
              <div className="mt-1 h-1.5 w-36 overflow-hidden rounded-sm bg-[#0b141f]">
                <div
                  className="h-full bg-[#3a9ad9]"
                  style={{ width: `${hud.driftComboPct * 100}%` }}
                />
              </div>
            </div>
          )}

          {!hud.driftActive && hud.driftBankedToast && (
            <div className="rounded border-2 border-[#0e1926] bg-[rgba(230,132,31,0.95)] px-4 py-1.5 text-center shadow-[0_4px_0_rgba(10,18,30,0.65)]">
              <div className="font-display text-xs font-bold tracking-[0.14em] text-[#0e1926]">
                {hud.driftBankedToast.label}
              </div>
              <div className="font-display tabular-nums text-lg leading-tight font-bold text-[#fff8e8]">
                +{hud.driftBankedToast.points.toLocaleString()} PTS &middot; +$
                {hud.driftBankedToast.cash}
              </div>
            </div>
          )}
        </div>

        {/* Top-Right: Square Utility Buttons */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Open garage shop"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenShop();
            }}
            className="font-display flex h-10 cursor-pointer items-center gap-1.5 rounded border-2 border-[#0e1926] bg-[#e6841f] px-3 text-xs font-bold tracking-wider text-[#0e1926] shadow-[0_3px_0_#0e1926] hover:bg-[#f59732]"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
            </svg>
            <span>SHOP [B]</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={`Switch camera mode (${hud.cameraMode})`}
            title="Camera [C]"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCamera();
            }}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded border-2 border-[#0e1926] bg-[rgba(18,30,45,0.9)] text-[#eef4fa] shadow-[0_3px_0_#0e1926] hover:bg-[rgba(32,50,72,0.95)]"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M23 7l-7 5 7 5V7z" />
              <rect x="1" y="5" width="15" height="14" rx="2" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Reset car position"
            title="Reset Car [R]"
            onClick={(e) => {
              e.currentTarget.blur();
              onResetCar();
            }}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded border-2 border-[#0e1926] bg-[rgba(18,30,45,0.9)] text-[#eef4fa] shadow-[0_3px_0_#0e1926] hover:bg-[rgba(32,50,72,0.95)]"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            title="Mute [M]"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded border-2 border-[#0e1926] bg-[rgba(18,30,45,0.9)] text-[#eef4fa] shadow-[0_3px_0_#0e1926] hover:bg-[rgba(32,50,72,0.95)]"
          >
            {hud.muted ? (
              <svg viewBox="0 0 24 24" className="h-4 w-4 text-[#f87171]" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause game"
            title="Pause [P / Esc]"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded border-2 border-[#0e1926] bg-[rgba(18,30,45,0.9)] text-[#eef4fa] shadow-[0_3px_0_#0e1926] hover:bg-[rgba(32,50,72,0.95)]"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor">
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </svg>
          </button>
        </div>
      </div>

      {/* Bottom Row: Compact BMW M-Style Telemetry Gauge (Bottom-Left) */}
      <div className="flex items-end justify-between">
        <div className="rounded border-2 border-[#0e1926] bg-[rgba(16,26,38,0.88)] px-4 py-2.5 shadow-[0_4px_0_rgba(10,18,30,0.65)]">
          {/* M tricolor top strip */}
          <div className="-mx-4 -mt-2.5 mb-2 flex h-1 overflow-hidden">
            <div className="flex-1 bg-[#3a9ad9]" />
            <div className="flex-1 bg-[#1d4489]" />
            <div className="flex-1 bg-[#d1262c]" />
          </div>

          <div className="flex items-end gap-4">
            <div className="min-w-[68px]">
              <div
                data-testid="hud-speed"
                className="font-display tabular-nums text-4xl leading-none font-bold text-[#f8fafc]"
              >
                {hud.speedKmh}
              </div>
              <div className="mt-0.5 text-[10px] font-bold tracking-[0.14em] text-[#8ea6c0]">
                KM/H
              </div>
            </div>

            <div className="flex flex-col items-center">
              <div
                className="font-display tabular-nums flex h-9 w-9 items-center justify-center rounded border border-[#2f455e] bg-[#0d1722] text-xl font-bold text-[#ffae42]"
              >
                {hud.gear === -1 ? 'R' : hud.gear}
              </div>
              <div className="mt-0.5 text-[9px] font-bold tracking-[0.14em] text-[#8ea6c0]">
                GEAR
              </div>
            </div>

            <div className="flex min-w-[152px] flex-col gap-1.5">
              {/* RPM Bar */}
              <div>
                <div className="flex justify-between gap-3 text-[9px] font-bold tracking-[0.12em] text-[#8ea6c0]">
                  <span>RPM</span>
                  <span className="tabular-nums text-[#e2edf8]">
                    {hud.rpm}
                  </span>
                </div>
                <div className="mt-0.5 h-2 w-full overflow-hidden rounded-sm bg-[#0b131c]">
                  <div
                    className="h-full transition-all duration-75"
                    style={{ width: `${rpmPct}%`, backgroundColor: rpmColor }}
                  />
                </div>
              </div>

              {/* Boost Bar */}
              <div>
                <div className="flex justify-between gap-3 text-[9px] font-bold tracking-[0.12em] text-[#8ea6c0]">
                  <span>BOOST</span>
                  <span
                    className="tabular-nums shrink-0 font-bold"
                    style={{ color: SURFACE_COLOR[hud.surface] }}
                  >
                    {SURFACE_LABEL[hud.surface]}
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-sm bg-[#0b131c]">
                  <div
                    className="h-full bg-[#38bdf8] transition-all duration-75"
                    style={{ width: `${hud.boostFuel}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Subtle bottom-right live slip angle badge while drifting or camera indicator */}
        <div className="rounded border-2 border-[#0e1926] bg-[rgba(16,26,38,0.82)] px-3 py-1.5 text-right text-[10px] font-bold tracking-[0.14em] text-[#9eb4cc]">
          <div>
            PLOW{' '}
            <span className="tabular-nums text-[#f8fafc]">
              {hud.plowWidthMeters.toFixed(1)}M
            </span>
          </div>
          <div>
            ANGLE{' '}
            <span className="tabular-nums text-[#ffd166]">
              {hud.slipAngleDeg}&deg;
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
