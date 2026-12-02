import React from 'react';
import type { GamePhase, RunStats } from '../game/types';
import { PWAInstallButton } from './PWAInstallButton';

interface GameModalsProps {
  phase: GamePhase;
  bestCash: number;
  runStats: RunStats | null;
  onStart: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const GameModals: React.FC<GameModalsProps> = ({
  phase,
  bestCash,
  runStats,
  onStart,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  if (phase === 'title') {
    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-6 sm:p-10">
        {/* Top-Left Sunset Sky Lockup over calm negative space */}
        <div className="pointer-events-auto max-w-md pt-2">
          <svg
            viewBox="0 0 490 160"
            className="w-full max-w-[430px] drop-shadow-[0_10px_24px_rgba(12,4,26,0.75)]"
            role="img"
            aria-label="Vice Palm: Leonida 86"
          >
            {/* Sunset horizon emblem bar */}
            <path d="M8 104 H350 L336 112 H8 Z" fill="#00f5d4" />
            <path d="M8 117 H280 L270 123 H8 Z" fill="#ff2a85" />
            {/* Palm silhouette accent */}
            <path
              d="M388 122 C390 92 394 68 398 46 M398 46 C382 38 366 42 354 52 M398 46 C386 28 370 22 356 26 M398 46 C412 28 430 26 444 36 M398 46 C418 44 434 56 442 72"
              stroke="#140926"
              strokeWidth="4.5"
              strokeLinecap="round"
              fill="none"
            />
            <text
              x="8"
              y="76"
              fill="#fff8f0"
              stroke="#140926"
              strokeWidth="7"
              paintOrder="stroke fill"
              fontFamily="Bebas Neue, Impact, sans-serif"
              fontSize="82"
              letterSpacing="5"
            >
              VICE PALM
            </text>
            <text
              x="12"
              y="148"
              fill="#fde68a"
              stroke="#140926"
              strokeWidth="4"
              paintOrder="stroke fill"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontWeight="800"
              fontSize="19"
              letterSpacing="5"
            >
              LEONIDA · OCEAN DRIVE &apos;86
            </text>
          </svg>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onStart();
              }}
              className="font-display cursor-pointer rounded-xl px-9 py-3 text-3xl tracking-widest text-[#140926] transition-transform hover:scale-105 active:scale-95"
              style={{
                backgroundColor: '#00f5d4',
                border: '2px solid #fff8f0',
                boxShadow: '0 10px 26px rgba(0, 245, 212, 0.35)',
              }}
            >
              PLAY
            </button>
            <PWAInstallButton />
            {bestCash > 0 && (
              <div className="hud-stroke-sm text-sm font-bold tracking-wider text-amber-200 uppercase">
                Best <span className="font-mono-num text-emerald-300">${bestCash.toLocaleString()}</span>
              </div>
            )}
          </div>
        </div>

        {/* Single flat, borderless bottom control hint line */}
        <div className="hud-stroke-sm text-center text-xs font-semibold tracking-wider text-amber-100/90 uppercase sm:text-sm">
          WASD / Joystick Move · Shift Sprint · Space Jump · F / Click Attack · Q / 1-4 Weapons · E Drive · Esc Pause
        </div>
      </div>
    );
  }

  if (phase === 'paused') {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4">
        <div
          role="dialog"
          aria-label="Game Paused"
          className="w-full max-w-sm rounded-2xl p-6 text-center"
          style={{
            backgroundColor: 'rgba(20, 11, 40, 0.96)',
            border: '2px solid #00f5d4',
            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.75)',
          }}
        >
          <h2 className="font-display text-5xl tracking-widest text-white">PAUSED</h2>
          <p className="mt-1 text-xs font-semibold tracking-widest text-teal-300 uppercase">
            Ocean Drive Boulevard
          </p>

          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              onClick={onResume}
              className="font-display cursor-pointer rounded-xl py-2.5 text-2xl tracking-wider text-[#140926] transition-transform active:scale-95"
              style={{ backgroundColor: '#00f5d4', border: '2px solid #fff8f0' }}
            >
              RESUME
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="font-display cursor-pointer rounded-xl py-2.5 text-2xl tracking-wider text-white transition-transform active:scale-95"
              style={{ backgroundColor: '#ff2a85', border: '2px solid rgba(255,255,255,0.4)' }}
            >
              RESTART
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="cursor-pointer rounded-xl py-2.5 text-sm font-bold tracking-widest text-amber-100 uppercase transition-colors hover:bg-white/10"
              style={{ border: '1.5px solid rgba(255,255,255,0.22)' }}
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'gameover' && runStats) {
    const isBusted = runStats.reason === 'busted';
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
        <div
          role="dialog"
          aria-label="Game Over"
          className="w-full max-w-md rounded-2xl p-6 text-center"
          style={{
            backgroundColor: 'rgba(20, 11, 40, 0.96)',
            border: `2px solid ${isBusted ? '#38bdf8' : '#ff2a85'}`,
            boxShadow: '0 22px 54px rgba(0, 0, 0, 0.8)',
          }}
        >
          <h2
            className="font-display text-6xl tracking-widest"
            style={{ color: isBusted ? '#38bdf8' : '#ff2a85' }}
          >
            {isBusted ? 'BUSTED' : 'WASTED'}
          </h2>

          <div className="mt-5 grid grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-black/40 p-3">
              <div className="text-[10px] font-bold tracking-wider text-amber-200/75 uppercase">Cash</div>
              <div className="font-mono-num mt-0.5 text-xl font-bold text-emerald-300">
                ${runStats.cash.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl bg-black/40 p-3">
              <div className="text-[10px] font-bold tracking-wider text-amber-200/75 uppercase">KOs</div>
              <div className="font-mono-num mt-0.5 text-xl font-bold text-white">
                {runStats.kos}
              </div>
            </div>
            <div className="rounded-xl bg-black/40 p-3">
              <div className="text-[10px] font-bold tracking-wider text-amber-200/75 uppercase">Peak Heat</div>
              <div className="font-mono-num mt-0.5 text-xl font-bold text-amber-300">
                {runStats.peakWanted} ★
              </div>
            </div>
          </div>

          <div className="mt-3 text-xs font-semibold tracking-wider text-amber-100/75 uppercase">
            Best Haul: <span className="font-mono-num text-emerald-300">${runStats.bestCash.toLocaleString()}</span> · Survived{' '}
            <span className="font-mono-num text-white">{runStats.timeSurvived}s</span>
          </div>

          <div className="mt-6 flex gap-3">
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="font-display flex-1 cursor-pointer rounded-xl py-3 text-2xl tracking-wider text-[#140926] transition-transform active:scale-95"
              style={{ backgroundColor: '#00f5d4', border: '2px solid #fff8f0' }}
            >
              PLAY AGAIN
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="cursor-pointer rounded-xl px-5 py-3 text-xs font-bold tracking-widest text-amber-100 uppercase hover:bg-white/10"
              style={{ border: '1.5px solid rgba(255,255,255,0.25)' }}
            >
              Title
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
