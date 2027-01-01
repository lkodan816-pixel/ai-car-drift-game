import {
  HudSnapshot,
  PAINT_FINISHES,
  SHOP_UPGRADES,
  UpgradeId,
} from '../game/types';
import { calculateUpgradeCost } from '../game/driftScoring';

interface ShopModalProps {
  hud: HudSnapshot;
  onBuyUpgrade: (id: UpgradeId) => void;
  onSelectPaint: (paintId: string) => void;
  onClose: () => void;
}

export function ShopModal({
  hud,
  onBuyUpgrade,
  onSelectPaint,
  onClose,
}: ShopModalProps) {
  return (
    <div
      data-shop-open="true"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[rgba(10,18,28,0.72)] p-4"
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-md border-2 border-[#0e1926] bg-[#162333] text-[#f1f5f9] shadow-[0_12px_0_rgba(8,14,22,0.85)]">
        {/* M-Stripe Header Bar */}
        <div className="flex h-1.5 w-full">
          <div className="flex-1 bg-[#3a9ad9]" />
          <div className="flex-1 bg-[#1d4489]" />
          <div className="flex-1 bg-[#d1262c]" />
        </div>

        <div className="flex items-center justify-between border-b border-[#283c54] px-6 py-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wider text-white">
              M3 ALPINE GARAGE
            </h2>
            <p className="text-xs font-medium text-[#9eb4cc]">
              Upgrade performance, plow width, and BMW Individual paint
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-[10px] font-bold tracking-[0.14em] text-[#9eb4cc]">
                AVAILABLE
              </div>
              <div className="font-display tabular-nums text-2xl font-bold text-[#ffd166]">
                ${hud.cash.toLocaleString()}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close garage shop"
              className="font-display cursor-pointer rounded border-2 border-[#0e1926] bg-[#24384f] px-3.5 py-2 text-xs font-bold tracking-wider text-white hover:bg-[#314a68]"
            >
              CLOSE [ESC]
            </button>
          </div>
        </div>

        {/* Upgrades Grid */}
        <div className="grid grid-cols-1 gap-3 p-6 sm:grid-cols-2">
          {SHOP_UPGRADES.map((up) => {
            const level = hud.upgrades[up.id];
            const cost = calculateUpgradeCost(up.costs, level);
            const isMax = cost === null;
            const canAfford = cost !== null && hud.cash >= cost;

            return (
              <div
                key={up.id}
                className="flex flex-col justify-between rounded border border-[#2c425b] bg-[#1d2e42] p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold tracking-wide text-white">
                      {up.name}
                    </h3>
                    <span className="tabular-nums rounded bg-[#111c28] px-2 py-0.5 text-[11px] font-bold text-[#ffae42]">
                      {up.statLabel(level)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#9eb4cc]">{up.subtitle}</p>
                </div>

                <div className="mt-3 flex items-center justify-between gap-3">
                  {/* Level pips */}
                  <div className="flex gap-1.5" aria-label={`Level ${level} of ${up.maxLevel}`}>
                    {Array.from({ length: up.maxLevel }).map((_, idx) => (
                      <div
                        key={idx}
                        className={`h-2.5 w-6 rounded-sm border border-[#0e1926] ${
                          idx < level ? 'bg-[#e6841f]' : 'bg-[#101a26]'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={isMax || !canAfford}
                    onClick={() => onBuyUpgrade(up.id)}
                    className={`font-display tabular-nums rounded border-2 border-[#0e1926] px-3.5 py-1.5 text-xs font-bold tracking-wider ${
                      isMax
                        ? 'cursor-default bg-[#284056] text-[#94a8bd]'
                        : canAfford
                        ? 'cursor-pointer bg-[#e6841f] text-[#0e1926] hover:bg-[#f59732]'
                        : 'cursor-not-allowed bg-[#182433] text-[#64748b]'
                    }`}
                  >
                    {isMax ? 'MAXED' : `BUY $${cost}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* BMW Individual Paint Swatches */}
        <div className="border-t border-[#283c54] px-6 py-4">
          <div className="mb-2.5 text-[11px] font-bold tracking-[0.14em] text-[#9eb4cc]">
            BMW INDIVIDUAL PAINT
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {PAINT_FINISHES.map((finish) => {
              const owned = hud.ownedPaints.includes(finish.id);
              const selected = hud.selectedPaint === finish.id;
              const canAfford = hud.cash >= finish.cost;

              return (
                <button
                  key={finish.id}
                  type="button"
                  disabled={!owned && !canAfford}
                  onClick={() => onSelectPaint(finish.id)}
                  className={`flex cursor-pointer items-center gap-2.5 rounded border-2 px-3 py-2 text-left transition-colors ${
                    selected
                      ? 'border-[#e6841f] bg-[#24384f]'
                      : owned || canAfford
                      ? 'border-[#0e1926] bg-[#1d2e42] hover:border-[#4b6785]'
                      : 'cursor-not-allowed border-[#0e1926] bg-[#152130] opacity-55'
                  }`}
                >
                  <span
                    className="h-5 w-5 shrink-0 rounded-full border-2 border-[#0e1926]"
                    style={{ backgroundColor: finish.css }}
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-bold text-white">
                      {finish.name}
                    </span>
                    <span className="tabular-nums block text-[10px] font-bold text-[#ffd166]">
                      {selected ? 'EQUIPPED' : owned ? 'OWNED' : `$${finish.cost}`}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
