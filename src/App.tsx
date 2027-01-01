import { useEffect, useRef, useState } from 'react';
import { AlpineGameEngine } from './game/engine';
import { DEFAULT_UPGRADES, HudSnapshot, PAINT_FINISHES } from './game/types';
import { TitleScreen } from './components/TitleScreen';
import { Hud } from './components/Hud';
import { ShopModal } from './components/ShopModal';
import { StatusModal } from './components/StatusModal';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  shopOpen: false,
  cameraMode: 'iso',
  muted: false,
  cash: 0,
  totalCashEarned: 0,
  stormLevel: 1,
  clearedPct: 0,
  targetPct: 85,
  shiftTime: 0,
  speedKmh: 0,
  gear: 1,
  rpm: 950,
  boostFuel: 100,
  slipAngleDeg: 0,
  surface: 'plaza',
  driftActive: false,
  driftPoints: 0,
  driftMultiplier: 1,
  driftAngleDeg: 0,
  driftComboPct: 0,
  driftBankedToast: null,
  bestCombo: 0,
  maxAngleDeg: 0,
  totalDriftPoints: 0,
  upgrades: DEFAULT_UPGRADES,
  selectedPaint: PAINT_FINISHES[0].id,
  ownedPaints: [PAINT_FINISHES[0].id],
  plowWidthMeters: 2.9,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AlpineGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const autostart =
      new URLSearchParams(window.location.search).get('autostart') === '1';
    const engine = new AlpineGameEngine(mount, (snap) => setHud(snap), autostart);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#162436]">
      {/* Isolated WebGL canvas container (never torn down by React HUD updates) */}
      <div
        ref={mountRef}
        data-testid="game-canvas-mount"
        className="absolute inset-0 h-full w-full"
      />

      {hud.phase === 'title' && (
        <TitleScreen onStart={() => engineRef.current?.startGame()} />
      )}

      {hud.phase !== 'title' && (
        <Hud
          hud={hud}
          onOpenShop={() => engineRef.current?.setShopOpen(true)}
          onToggleCamera={() => engineRef.current?.toggleCameraMode()}
          onResetCar={() => engineRef.current?.resetCarPose()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onPause={() => engineRef.current?.setPaused(true)}
        />
      )}

      {hud.shopOpen && (
        <ShopModal
          hud={hud}
          onBuyUpgrade={(id) => engineRef.current?.buyUpgrade(id)}
          onSelectPaint={(paintId) => engineRef.current?.selectOrBuyPaint(paintId)}
          onClose={() => engineRef.current?.setShopOpen(false)}
        />
      )}

      {hud.phase === 'paused' && !hud.shopOpen && (
        <StatusModal
          hud={hud}
          mode="paused"
          onResume={() => engineRef.current?.setPaused(false)}
          onRestart={() => engineRef.current?.restartShift(false)}
          onNextStorm={() => engineRef.current?.restartShift(true)}
          onOpenShop={() => engineRef.current?.setShopOpen(true)}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {hud.phase === 'victory' && !hud.shopOpen && (
        <StatusModal
          hud={hud}
          mode="victory"
          onResume={() => engineRef.current?.continueFreeRoam()}
          onRestart={() => engineRef.current?.restartShift(false)}
          onNextStorm={() => engineRef.current?.restartShift(true)}
          onOpenShop={() => engineRef.current?.setShopOpen(true)}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}
    </main>
  );
}
