import React, { useEffect, useRef, useState } from 'react';
import { CROSS_STREET_ZS, getWantedProgress } from '../game/rules';
import type { HudSnapshot, WeaponId } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onCycleWeather: () => void;
  onCycleWeapon: (delta?: 1 | -1) => void;
  onSelectWeapon: (index: number) => void;
  onPause: () => void;
  onRestart: () => void;
}

const WeaponIcon: React.FC<{ id: WeaponId; className?: string }> = ({ id, className = 'h-5 w-5' }) => {
  switch (id) {
    case 'fists':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <path d="M7 9a2 2 0 0 1 2-2h1V6a2 2 0 1 1 4 0v1h1a2 2 0 0 1 2 2v1h.5a1.5 1.5 0 0 1 1.5 1.5V15a5 5 0 0 1-5 5h-3.5A4.5 4.5 0 0 1 6 15.5V11a2 2 0 0 1 1-2z" />
        </svg>
      );
    case 'bat':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18.8 3.6l1.6 1.6-9.8 11.4-2.8-2.8L18.8 3.6z" fill="currentColor" fillOpacity="0.25" />
          <path d="M7.8 13.8L4.2 19.8" strokeWidth="2.6" />
          <path d="M3.2 18.8l2 2" strokeWidth="2.6" />
        </svg>
      );
    case 'pistol':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <path d="M3 7h15v4h-6.2l-.8 3H8.8L7.2 20H4.3l1.9-7.5H3V7zm16 1h2v2h-2V8z" />
        </svg>
      );
    case 'smg':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="currentColor">
          <path d="M2 8.5h15.5V7h2v1.5H22v2.4h-4.5v1.6h-2.2l-.7 5.5H12l.7-5.5H9.5l-1.4 6H5.4l1.5-6H4v-1.6H2V8.5z" />
        </svg>
      );
  }
};

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  onToggleMute,
  onCycleWeather,
  onCycleWeapon,
  onSelectWeapon,
  onPause,
  onRestart,
}) => {
  const radarRef = useRef<HTMLCanvasElement>(null);
  const ghostHpRef = useRef(hud.hp);
  const prevStarsRef = useRef(hud.wantedStars);
  const prevHeatRef = useRef(hud.heat);

  const [justUnlockedStars, setJustUnlockedStars] = useState<number[]>([]);
  const [sirenSeqKey, setSirenSeqKey] = useState(0);
  const [sirenActive, setSirenActive] = useState(false);
  const [heatBumpKey, setHeatBumpKey] = useState(0);

  useEffect(() => {
    const prevStars = prevStarsRef.current;
    const prevHeat = prevHeatRef.current;
    prevStarsRef.current = hud.wantedStars;
    prevHeatRef.current = hud.heat;

    if (hud.wantedStars > prevStars) {
      const newlyEarned: number[] = [];
      for (let s = prevStars + 1; s <= hud.wantedStars; s++) {
        newlyEarned.push(s);
      }
      setJustUnlockedStars(newlyEarned);
      setSirenActive(true);
      setSirenSeqKey((k) => k + 1);
      setHeatBumpKey((k) => k + 1);

      const timer = window.setTimeout(() => {
        setJustUnlockedStars([]);
        setSirenActive(false);
      }, 1400);
      return () => window.clearTimeout(timer);
    }

    if (hud.heat > prevHeat + 2) {
      setHeatBumpKey((k) => k + 1);
    }
  }, [hud.wantedStars, hud.heat]);

  useEffect(() => {
    if (ghostHpRef.current > hud.hp) {
      const id = window.setTimeout(() => {
        ghostHpRef.current = hud.hp;
      }, 280);
      return () => window.clearTimeout(id);
    }
    ghostHpRef.current = hud.hp;
  }, [hud.hp]);

  // Draw live projected radar minimap
  useEffect(() => {
    const canvas = radarRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const half = size / 2;
    const scale = 0.78; // pixels per meter across the GTA-scale metropolis

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    // Dark Vice midnight base
    ctx.fillStyle = '#120a24';
    ctx.fillRect(0, 0, size, size);

    // Project real level strips relative to player position
    const toMap = (wx: number, wz: number): [number, number] => [
      half + (wx - hud.playerX) * scale,
      half + (wz - hud.playerZ) * scale,
    ];

    // Beach & Ocean east of x=17.5
    const [beachX] = toMap(17.5, 0);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
    ctx.fillRect(beachX, 0, 12, size);
    const [waterX] = toMap(28.5, 0);
    ctx.fillStyle = 'rgba(6, 182, 212, 0.35)';
    ctx.fillRect(waterX, 0, size, size);

    // South Palm Pier at z = 110
    const [, pierY] = toMap(17.5, 110);
    const [pierEnd] = toMap(48, 110);
    ctx.fillStyle = 'rgba(244, 114, 182, 0.4)';
    ctx.fillRect(beachX, pierY - 3, pierEnd - beachX, 6);

    // Three North-South Avenues: Ocean Drive, Biscayne Midtown, Wynwood West
    const [roadL] = toMap(-6.5, 0);
    const [roadR] = toMap(9.5, 0);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(roadL, 0, roadR - roadL, size);

    const [biscL] = toMap(-68, 0);
    const [biscR] = toMap(-52, 0);
    ctx.fillRect(biscL, 0, biscR - biscL, size);

    const [wynL] = toMap(-132, 0);
    const [wynR] = toMap(-116, 0);
    ctx.fillRect(wynL, 0, wynR - wynL, size);

    // All 9 East-West Cross-Streets
    for (const cz of CROSS_STREET_ZS) {
      const [, ry] = toMap(0, cz);
      ctx.fillRect(0, ry - 4, roadR, 8);
    }

    // Blips
    for (const b of hud.blips) {
      const [bx, by] = toMap(b.x, b.z);
      if (bx < 2 || bx > size - 2 || by < 2 || by > size - 2) continue;
      ctx.beginPath();
      ctx.arc(bx, by, b.kind === 'vehicle' ? 3 : 2.6, 0, Math.PI * 2);
      if (b.kind === 'officer') ctx.fillStyle = '#3b82f6';
      else if (b.kind === 'heavy') ctx.fillStyle = '#ff2a85';
      else if (b.kind === 'enemy') ctx.fillStyle = '#f97316';
      else if (b.kind === 'pickup') ctx.fillStyle = '#4ade80';
      else ctx.fillStyle = '#e2e8f0';
      ctx.fill();
    }

    // Player chevron at center
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-hud.playerYaw + Math.PI);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fillStyle = '#00f5d4';
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }, [hud.playerX, hud.playerZ, hud.playerYaw, hud.blips]);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (ghostHpRef.current / hud.maxHp) * 100));
  const stamPct = Math.max(0, Math.min(100, (hud.stamina / hud.maxStamina) * 100));
  const lowHp = hud.hp <= 30;
  const wantedProgress = getWantedProgress(hud.heat);

  return (
    <>
      {/* Critical low-HP peripheral vignette */}
      {lowHp && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            boxShadow: 'inset 0 0 90px rgba(239, 68, 68, 0.55)',
          }}
        />
      )}

      {/* TOP-LEFT: Radar Minimap + Cash + Wanted Stars */}
      <div className="pointer-events-none fixed top-3 left-3 z-20 flex items-start gap-3">
        <div
          className="relative overflow-hidden rounded-full"
          style={{
            width: 96,
            height: 96,
            border: '2px solid rgba(0, 245, 212, 0.75)',
            boxShadow: '0 6px 20px rgba(8, 4, 18, 0.6)',
          }}
        >
          <canvas ref={radarRef} width={96} height={96} className="block h-full w-full" />
        </div>

        <div className="flex flex-col pt-0.5">
          {/* Wanted Stars (1–5) + Escalation Animation Sequence */}
          <div
            key={heatBumpKey}
            data-testid="wanted-stars"
            data-wanted-stars={hud.wantedStars}
            data-escalating={sirenActive ? 'true' : 'false'}
            className={`flex items-center gap-1 ${heatBumpKey > 0 ? 'animate-heat-bump' : ''}`}
            aria-label={`Wanted level ${hud.wantedStars}`}
          >
            {[1, 2, 3, 4, 5].map((star) => {
              const active = star <= hud.wantedStars;
              const isNewlyUnlocked = justUnlockedStars.includes(star);
              const isNextPending = !active && star === hud.wantedStars + 1 && hud.heat > 0;
              return (
                <div
                  key={`${star}-${isNewlyUnlocked ? sirenSeqKey : 'base'}`}
                  data-testid={`wanted-star-${star}`}
                  data-active={active ? 'true' : 'false'}
                  className="relative flex h-6 w-6 items-center justify-center"
                >
                  {isNewlyUnlocked && (
                    <span
                      className="animate-ring-burst pointer-events-none absolute inset-0 rounded-full"
                      style={{
                        border: '2px solid #fbbf24',
                        boxShadow: '0 0 12px rgba(251, 191, 36, 0.85)',
                      }}
                    />
                  )}
                  <svg
                    viewBox="0 0 24 24"
                    className={`h-5 w-5 ${
                      isNewlyUnlocked
                        ? 'animate-star-unlock'
                        : active && sirenActive
                          ? 'animate-siren-flash'
                          : ''
                    }`}
                    style={{
                      color: active ? '#fbbf24' : 'rgba(18, 10, 36, 0.72)',
                      filter: active ? 'drop-shadow(0 2px 5px rgba(251, 191, 36, 0.55))' : undefined,
                    }}
                  >
                    {/* Outer dark silhouette & state fill */}
                    <path
                      d="M12 2.2l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17l-5.9 3.2 1.2-6.5L2.5 9.1l6.6-.9z"
                      fill={
                        active
                          ? 'currentColor'
                          : isNextPending
                            ? 'rgba(180, 83, 9, 0.65)'
                            : 'rgba(20, 11, 40, 0.78)'
                      }
                      stroke={active ? '#140926' : '#0f0720'}
                      strokeWidth="2.1"
                      strokeLinejoin="round"
                    />
                    {/* Interior highlight facet on lit stars */}
                    {active && (
                      <path
                        d="M12 4.6l1.7 3.6 3.8.5-2.8 2.6.7 3.8L12 13.3V4.6z"
                        fill="rgba(255, 251, 235, 0.45)"
                      />
                    )}
                  </svg>
                </div>
              );
            })}
            {sirenActive && (
              <span className="font-display hud-stroke-sm ml-1 text-sm tracking-widest text-amber-300">
                WANTED
              </span>
            )}
          </div>

          {/* Heat escalation meter toward next star */}
          {(hud.heat > 0 || hud.wantedStars > 0) && (
            <div className="mt-1 flex items-center gap-1.5" data-testid="wanted-heat-bar">
              <div className="h-1.5 w-28 overflow-hidden rounded-full bg-black/65">
                <div
                  className="h-full rounded-full transition-all duration-150"
                  style={{
                    width: `${Math.round(wantedProgress.progressToNext * 100)}%`,
                    backgroundColor: sirenActive ? '#ef4444' : hud.wantedStars >= 3 ? '#ff2a85' : '#fbbf24',
                  }}
                />
              </div>
              <span className="font-mono-num hud-stroke-sm text-[9px] font-bold tracking-wider text-amber-200 uppercase">
                {hud.wantedStars >= 5 ? 'MAX' : `HEAT ${hud.heat}`}
              </span>
            </div>
          )}

          {/* Cash readout */}
          <div
            data-testid="hud-cash"
            className="font-mono-num hud-stroke mt-0.5 text-2xl leading-none font-bold text-emerald-300"
          >
            ${hud.cash.toLocaleString()}
          </div>

          <div className="hud-stroke-sm mt-1 flex max-w-[230px] flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-bold tracking-widest text-amber-100/90 uppercase">
            <span>{hud.districtName}</span>
            <span data-testid="hud-kos" className="font-mono-num text-pink-300">
              {hud.kos} KO
            </span>
            {hud.inVehicle && (
              <span data-testid="hud-speed" className="font-mono-num text-sky-300">
                {hud.vehicleSpeedMph} MPH
              </span>
            )}
          </div>
        </div>
      </div>

      {/* WORLD-PROJECTED NPC ROAD HIT DIALOG BUBBLES */}
      {hud.npcDialogs.length > 0 && (
        <div className="pointer-events-none fixed inset-0 z-15 overflow-hidden">
          {hud.npcDialogs.map((d) => {
            const borderCol =
              d.tone === 'police' ? '#3b82f6' : d.tone === 'vehicle' ? '#fbbf24' : '#ff2a85';
            const labelCol =
              d.tone === 'police' ? '#93c5fd' : d.tone === 'vehicle' ? '#fde68a' : '#f9a8d4';
            return (
              <div
                key={d.id}
                data-testid="npc-dialog-bubble"
                data-tone={d.tone}
                className="pointer-events-none absolute max-w-52 rounded-lg px-2.5 py-1.5"
                style={{
                  left: `${d.screenX}%`,
                  top: `${d.screenY}%`,
                  transform: 'translate(-50%, -100%)',
                  backgroundColor: 'rgba(18, 10, 36, 0.92)',
                  border: `1.5px solid ${borderCol}`,
                  boxShadow: '0 6px 18px rgba(8, 4, 18, 0.72)',
                }}
              >
                <div
                  className="text-[9px] font-black tracking-wider uppercase"
                  style={{ color: labelCol }}
                >
                  {d.speaker}
                </div>
                <div className="text-[11px] leading-tight font-bold text-white">
                  &ldquo;{d.text}&rdquo;
                </div>
                <div
                  className="absolute -bottom-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45"
                  style={{
                    backgroundColor: 'rgba(18, 10, 36, 0.92)',
                    borderRight: `1.5px solid ${borderCol}`,
                    borderBottom: `1.5px solid ${borderCol}`,
                  }}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* TOP-CENTER: Transient Event / Combo Toast */}
      {(hud.bannerText || hud.comboCount >= 2) && (
        <div className="pointer-events-none fixed top-4 left-1/2 z-20 -translate-x-1/2 text-center">
          {hud.bannerText && (
            <div className="font-display hud-stroke text-2xl tracking-wider text-amber-200">
              {hud.bannerText}
            </div>
          )}
          {hud.comboCount >= 2 && (
            <div className="font-display hud-stroke-sm text-lg text-pink-400">
              {hud.comboCount}X COMBO
            </div>
          )}
        </div>
      )}

      {/* TOP-RIGHT: Health & Stamina Bars + Utility Icon Buttons */}
      <div className="pointer-events-none fixed top-3 right-3 z-20 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            data-testid="weather-toggle"
            data-weather={hud.weather}
            aria-label="Cycle Weather"
            title="Cycle Weather (T)"
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleWeather();
            }}
            className="pointer-events-auto flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[10px] font-bold tracking-wider uppercase transition-transform active:scale-95"
            style={{
              backgroundColor: 'rgba(18, 10, 36, 0.82)',
              border: '1.5px solid rgba(255, 255, 255, 0.25)',
              color:
                hud.weather === 'rainy'
                  ? '#7dd3fc'
                  : hud.weather === 'overcast'
                    ? '#e2e8f0'
                    : '#fde68a',
            }}
          >
            {hud.weather === 'clear' && (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" strokeLinecap="round" />
              </svg>
            )}
            {hud.weather === 'overcast' && (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M17.5 19H7a4.5 4.5 0 01-.5-9 6 6 0 0111.5 1.5A3.5 3.5 0 0117.5 19z" strokeLinejoin="round" />
              </svg>
            )}
            {hud.weather === 'rainy' && (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M17.5 15.5H7a4.5 4.5 0 01-.5-9 6 6 0 0111.5 1.5A3.5 3.5 0 0117.5 15.5z" strokeLinejoin="round" />
                <path d="M8 18.5l-1 2.5M12 18.5l-1 2.5M16 18.5l-1 2.5" strokeLinecap="round" />
              </svg>
            )}
            <span>{hud.weather}</span>
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-lg transition-transform active:scale-95"
            style={{
              backgroundColor: 'rgba(18, 10, 36, 0.82)',
              border: '1.5px solid rgba(255, 255, 255, 0.25)',
            }}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 text-amber-100" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              {muted ? (
                <path d="M22 9l-6 6M16 9l6 6" stroke="#ff2a85" />
              ) : (
                <path d="M15.5 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" stroke="#00f5d4" />
              )}
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Restart Game"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-lg transition-transform active:scale-95"
            style={{
              backgroundColor: 'rgba(18, 10, 36, 0.82)',
              border: '1.5px solid rgba(255, 255, 255, 0.25)',
            }}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 text-amber-100" fill="none" stroke="currentColor" strokeWidth="2.1">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M3 3v5h5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause Game"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="pointer-events-auto flex h-9 w-9 items-center justify-center rounded-lg transition-transform active:scale-95"
            style={{
              backgroundColor: 'rgba(18, 10, 36, 0.82)',
              border: '1.5px solid rgba(255, 255, 255, 0.25)',
            }}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 text-amber-100" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          </button>
        </div>

        {/* Health & Stamina Bars with Delayed Trailing Ghost */}
        <div
          className="flex w-44 flex-col gap-1.5 rounded-xl px-2.5 py-2"
          style={{
            backgroundColor: 'rgba(18, 10, 36, 0.82)',
            border: '1.5px solid rgba(255, 255, 255, 0.18)',
          }}
        >
          <div className="flex items-center justify-between text-[10px] font-bold tracking-wider uppercase">
            <span className="text-pink-300">Health</span>
            <span data-testid="hud-hp" className="font-mono-num text-white">
              {hud.hp}
            </span>
          </div>
          <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-black/60">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-amber-300/75 transition-all duration-300"
              style={{ width: `${ghostPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 rounded-full transition-all duration-100"
              style={{
                width: `${hpPct}%`,
                backgroundColor: lowHp ? '#ef4444' : '#ff2a85',
              }}
            />
          </div>

          <div className="flex items-center justify-between text-[10px] font-bold tracking-wider uppercase">
            <span className="text-teal-300">Sprint</span>
            <span data-testid="hud-stamina" className="font-mono-num text-teal-100">
              {hud.stamina}
            </span>
          </div>
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-black/60">
            <div
              className="absolute inset-y-0 left-0 rounded-full transition-all duration-75"
              style={{
                width: `${stamPct}%`,
                backgroundColor: hud.isSprinting ? '#fbbf24' : '#00f5d4',
              }}
            />
          </div>
        </div>

        {/* Weapon Inventory Card: Active Weapon, Icon, Ammo & Cycle Slots */}
        <div
          data-testid="weapon-hud"
          data-weapon-id={hud.activeWeapon.id}
          className="pointer-events-auto flex w-56 flex-col gap-1.5 rounded-xl px-2.5 py-2"
          style={{
            backgroundColor: 'rgba(18, 10, 36, 0.86)',
            border: '1.5px solid rgba(255, 255, 255, 0.2)',
            boxShadow: '0 8px 20px rgba(8, 4, 18, 0.55)',
          }}
        >
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Previous Weapon"
              title="Previous Weapon"
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleWeapon(-1);
              }}
              className="flex h-6 w-5 items-center justify-center rounded bg-white/10 text-xs font-bold text-amber-100 transition-colors hover:bg-white/20 active:scale-95"
            >
              &#x2039;
            </button>

            <div className="flex min-w-0 flex-1 items-center gap-1.5 px-1">
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                style={{
                  backgroundColor:
                    hud.activeWeapon.kind === 'ranged'
                      ? 'rgba(14, 165, 233, 0.25)'
                      : 'rgba(255, 42, 133, 0.25)',
                  color: hud.activeWeapon.kind === 'ranged' ? '#7dd3fc' : '#f9a8d4',
                  border: `1px solid ${
                    hud.activeWeapon.kind === 'ranged'
                      ? 'rgba(56, 189, 248, 0.55)'
                      : 'rgba(244, 114, 182, 0.55)'
                  }`,
                }}
              >
                <WeaponIcon id={hud.activeWeapon.id} className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[10px] font-black tracking-wider text-amber-100 uppercase">
                  {hud.activeWeapon.name}
                </div>
                <div className="text-[9px] font-bold tracking-wider text-teal-200/80 uppercase">
                  {hud.inVehicle ? 'Drive Mode' : '[Q] Cycle'}
                </div>
              </div>
            </div>

            <div
              data-testid="weapon-ammo"
              className="font-mono-num shrink-0 px-1 text-right text-sm font-black"
              style={{
                color:
                  hud.activeWeapon.ammo === null
                    ? '#00f5d4'
                    : hud.activeWeapon.ammo === 0
                      ? '#ef4444'
                      : '#fde68a',
              }}
            >
              {hud.activeWeapon.ammo === null ? '∞' : hud.activeWeapon.ammo}
            </div>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Next Weapon"
              title="Next Weapon (Q)"
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleWeapon(1);
              }}
              className="flex h-6 w-5 items-center justify-center rounded bg-white/10 text-xs font-bold text-amber-100 transition-colors hover:bg-white/20 active:scale-95"
            >
              &#x203A;
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {hud.inventory.map((slot, idx) => {
              const selected = idx === hud.activeWeaponIndex;
              const emptyRanged = slot.ammo !== null && slot.ammo <= 0;
              return (
                <button
                  key={slot.id}
                  type="button"
                  tabIndex={-1}
                  data-testid={`weapon-slot-${slot.id}`}
                  aria-label={`Select ${slot.name}`}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectWeapon(idx);
                  }}
                  className="flex flex-col items-center justify-center rounded-lg py-1 transition-transform active:scale-95"
                  style={{
                    backgroundColor: selected
                      ? 'rgba(0, 245, 212, 0.2)'
                      : 'rgba(255, 255, 255, 0.06)',
                    border: `1.5px solid ${
                      selected ? '#00f5d4' : 'rgba(255, 255, 255, 0.14)'
                    }`,
                    color: emptyRanged ? '#94a3b8' : selected ? '#00f5d4' : '#f1f5f9',
                  }}
                >
                  <WeaponIcon id={slot.id} className="h-3.5 w-3.5" />
                  <span className="font-mono-num mt-0.5 text-[8px] font-bold">
                    {slot.ammo === null ? `${idx + 1}·∞` : `${idx + 1}·${slot.ammo}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
};
