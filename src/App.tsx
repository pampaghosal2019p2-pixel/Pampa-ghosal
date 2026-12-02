import { useEffect, useRef, useState } from 'react';
import { ActionControls } from './components/ActionControls';
import { GameHud } from './components/GameHud';
import { GameModals } from './components/GameModals';
import { OfflineIndicator } from './components/PWAInstallButton';
import { VirtualJoystick } from './components/VirtualJoystick';
import { audioEngine } from './game/audio';
import { ViceGameEngine } from './game/engine';
import { createInitialInventory, getActiveWeapon } from './game/rules';
import type { HudSnapshot } from './game/types';

const defaultInv = createInitialInventory();

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  hp: 100,
  maxHp: 100,
  stamina: 100,
  maxStamina: 100,
  cash: 0,
  bestCash: 0,
  wantedStars: 0,
  heat: 0,
  kos: 0,
  comboCount: 0,
  isSprinting: false,
  isGrounded: true,
  punchComboStep: 0,
  inVehicle: false,
  nearbyVehiclePrompt: false,
  vehicleSpeedMph: 0,
  timeSurvived: 0,
  districtName: 'PALM BAY DISTRICT',
  weather: 'clear',
  bannerText: null,
  activeWeapon: getActiveWeapon(defaultInv),
  inventory: defaultInv.items,
  activeWeaponIndex: defaultInv.activeIndex,
  npcDialogs: [],
  playerX: -8.2,
  playerZ: 0,
  playerYaw: Math.PI * 0.5,
  blips: [],
  runStats: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ViceGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    const engine = new ViceGameEngine(container, (snap) => setHud(snap), autostart);
    engineRef.current = engine;

    const onMuteKey = (e: KeyboardEvent) => {
      if (!e.repeat && e.code === 'KeyM') {
        setMuted(audioEngine.toggleMute());
      }
    };
    window.addEventListener('keydown', onMuteKey);

    return () => {
      window.removeEventListener('keydown', onMuteKey);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleToggleMute = () => {
    setMuted(audioEngine.toggleMute());
  };

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#160c24]">
      {/* Isolated WebGL Canvas Mount — never re-rendered by HUD state updates */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Active Gameplay HUD & Tactile Controls */}
      {hud.phase === 'playing' && (
        <div className="pointer-events-none fixed inset-0 z-20">
          <GameHud
            hud={hud}
            muted={muted}
            onToggleMute={handleToggleMute}
            onCycleWeather={() => engineRef.current?.cycleWeatherState()}
            onCycleWeapon={(delta) => engineRef.current?.cycleWeaponSlot(delta ?? 1)}
            onSelectWeapon={(index) => engineRef.current?.selectWeaponSlot(index)}
            onPause={() => engineRef.current?.pauseGame()}
            onRestart={() => engineRef.current?.restartGame()}
          />

          <div className="pointer-events-none fixed bottom-4 left-4 z-20">
            <VirtualJoystick
              isSprinting={hud.isSprinting}
              onChange={(vec) => engineRef.current?.setVirtualJoystick(vec)}
            />
          </div>

          <div className="pointer-events-none fixed right-4 bottom-4 z-20">
            <ActionControls
              isSprinting={hud.isSprinting}
              inVehicle={hud.inVehicle}
              nearbyVehiclePrompt={hud.nearbyVehiclePrompt}
              punchComboStep={hud.punchComboStep}
              activeWeapon={hud.activeWeapon}
              onSprintChange={(held) => engineRef.current?.setTouchSprint(held)}
              onJump={() => engineRef.current?.triggerJump()}
              onPunch={() => engineRef.current?.triggerPunch()}
              onFireChange={(held) => engineRef.current?.setTouchFire(held)}
              onCycleWeapon={() => engineRef.current?.cycleWeaponSlot(1)}
              onInteract={() => engineRef.current?.triggerInteract()}
            />
          </div>
        </div>
      )}

      {/* Title, Pause & Game Over Modals */}
      <GameModals
        phase={hud.phase}
        bestCash={hud.bestCash}
        runStats={hud.runStats}
        onStart={() => engineRef.current?.startGame()}
        onResume={() => engineRef.current?.resumeGame()}
        onRestart={() => engineRef.current?.restartGame()}
        onReturnTitle={() => engineRef.current?.returnToTitle()}
      />
      <OfflineIndicator />
    </main>
  );
}
