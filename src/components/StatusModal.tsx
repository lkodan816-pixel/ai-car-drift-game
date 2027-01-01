import type { HudSnapshot } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  mode: 'paused' | 'victory';
  onResume: () => void;
  onRestart: () => void;
  onNextStorm: () => void;
  onOpenShop: () => void;
  onTitle: () => void;
}

function formatTime(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export function StatusModal({
  hud,
  mode,
  onResume,
  onRestart,
  onNextStorm,
  onOpenShop,
  onTitle,
}: StatusModalProps) {
  const isVictory = mode === 'victory';

  return (
    <div
      data-outcome={isVictory ? 'victory' : 'paused'}
      className="fixed inset-0 z-30 flex items-center justify-center bg-[rgba(10,18,28,0.68)] p-4"
    >
      <div className="w-full max-w-md overflow-hidden rounded-md border-2 border-[#0e1926] bg-[#162333] text-[#f1f5f9] shadow-[0_12px_0_rgba(8,14,22,0.85)]">
        <div className="flex h-1.5 w-full">
          <div className="flex-1 bg-[#3a9ad9]" />
          <div className="flex-1 bg-[#1d4489]" />
          <div className="flex-1 bg-[#d1262c]" />
        </div>

        <div className="p-6 text-center">
          <h2 className="font-display text-3xl font-bold tracking-wider text-white">
            {isVictory ? `STORM ${hud.stormLevel} CLEARED` : 'PAUSED'}
          </h2>
          <p className="mt-1 text-xs font-medium text-[#9eb4cc]">
            {isVictory
              ? 'Town streets cleared in style — take on a heavier storm or upgrade in the garage.'
              : 'Alpine town is on hold. Jump back in whenever ready.'}
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2.5">
            <div className="rounded border border-[#2c425b] bg-[#1d2e42] p-2.5">
              <div className="text-[10px] font-bold tracking-[0.12em] text-[#9eb4cc]">
                {isVictory ? 'TIME' : 'CLEARED'}
              </div>
              <div className="font-display tabular-nums mt-0.5 text-xl font-bold text-white">
                {isVictory ? formatTime(hud.shiftTime) : `${hud.clearedPct}%`}
              </div>
            </div>
            <div className="rounded border border-[#2c425b] bg-[#1d2e42] p-2.5">
              <div className="text-[10px] font-bold tracking-[0.12em] text-[#9eb4cc]">
                BEST DRIFT
              </div>
              <div className="font-display tabular-nums mt-0.5 text-xl font-bold text-[#ffd166]">
                {hud.bestCombo.toLocaleString()}
              </div>
            </div>
            <div className="rounded border border-[#2c425b] bg-[#1d2e42] p-2.5">
              <div className="text-[10px] font-bold tracking-[0.12em] text-[#9eb4cc]">
                MAX ANGLE
              </div>
              <div className="font-display tabular-nums mt-0.5 text-xl font-bold text-[#3a9ad9]">
                {hud.maxAngleDeg}&deg;
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-2.5">
            {isVictory ? (
              <>
                <button
                  type="button"
                  data-start="true"
                  onClick={onNextStorm}
                  className="font-display cursor-pointer rounded border-2 border-[#0e1926] bg-[#e6841f] py-3 text-base font-bold tracking-[0.12em] text-[#0e1926] shadow-[0_4px_0_#0e1926] hover:bg-[#f59732]"
                >
                  NEXT STORM
                </button>
                <button
                  type="button"
                  onClick={onOpenShop}
                  className="font-display cursor-pointer rounded border-2 border-[#0e1926] bg-[#24384f] py-2.5 text-sm font-bold tracking-wider text-white hover:bg-[#314a68]"
                >
                  OPEN GARAGE SHOP
                </button>
                <button
                  type="button"
                  onClick={onResume}
                  className="font-display cursor-pointer rounded border border-[#344d69] bg-transparent py-2 text-xs font-bold tracking-wider text-[#bfd1e4] hover:bg-[#1e3045]"
                >
                  KEEP DRIFTING
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onResume}
                  className="font-display cursor-pointer rounded border-2 border-[#0e1926] bg-[#e6841f] py-3 text-base font-bold tracking-[0.12em] text-[#0e1926] shadow-[0_4px_0_#0e1926] hover:bg-[#f59732]"
                >
                  RESUME
                </button>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={onOpenShop}
                    className="font-display cursor-pointer rounded border-2 border-[#0e1926] bg-[#24384f] py-2.5 text-xs font-bold tracking-wider text-white hover:bg-[#314a68]"
                  >
                    SHOP [B]
                  </button>
                  <button
                    type="button"
                    onClick={onRestart}
                    className="font-display cursor-pointer rounded border-2 border-[#0e1926] bg-[#24384f] py-2.5 text-xs font-bold tracking-wider text-white hover:bg-[#314a68]"
                  >
                    RESTART
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onTitle}
                  className="font-display cursor-pointer rounded border border-[#344d69] bg-transparent py-2 text-xs font-bold tracking-wider text-[#bfd1e4] hover:bg-[#1e3045]"
                >
                  TITLE SCREEN
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
