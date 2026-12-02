import React from 'react';
import type { WeaponSlotSnapshot } from '../game/types';

interface ActionControlsProps {
  onSprintChange: (held: boolean) => void;
  onJump: () => void;
  onPunch: () => void;
  onFireChange: (held: boolean) => void;
  onCycleWeapon: () => void;
  onInteract: () => void;
  isSprinting: boolean;
  inVehicle: boolean;
  nearbyVehiclePrompt: boolean;
  punchComboStep: number;
  activeWeapon: WeaponSlotSnapshot;
}

export const ActionControls: React.FC<ActionControlsProps> = ({
  onSprintChange,
  onJump,
  onPunch,
  onFireChange,
  onCycleWeapon,
  onInteract,
  isSprinting,
  inVehicle,
  nearbyVehiclePrompt,
  punchComboStep,
  activeWeapon,
}) => {
  const combatLabel =
    activeWeapon.id === 'pistol'
      ? 'Shoot'
      : activeWeapon.id === 'smg'
        ? 'Fire'
        : activeWeapon.id === 'bat'
          ? 'Swing'
          : punchComboStep === 2
            ? 'Heavy'
            : 'Punch';

  return (
    <div className="pointer-events-auto flex items-end gap-2.5">
      {/* Contextual Enter/Exit Car button */}
      {(nearbyVehiclePrompt || inVehicle) && (
        <button
          type="button"
          data-testid="btn-drive"
          aria-label={inVehicle ? 'Exit Car' : 'Enter Car'}
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            onInteract();
          }}
          className="flex h-14 w-16 flex-col items-center justify-center rounded-2xl text-white transition-transform active:scale-95"
          style={{
            backgroundColor: inVehicle ? 'rgba(255, 42, 133, 0.88)' : 'rgba(14, 116, 144, 0.92)',
            border: `2px solid ${inVehicle ? '#fbcfe8' : '#38bdf8'}`,
            boxShadow: '0 6px 18px rgba(8, 4, 18, 0.65)',
          }}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M5 13l2-5h10l2 5v5h-2v-2H7v2H5v-5z" strokeLinejoin="round" />
            <circle cx="8" cy="14" r="1" fill="currentColor" />
            <circle cx="16" cy="14" r="1" fill="currentColor" />
          </svg>
          <span className="text-[9px] font-black tracking-wider uppercase">
            {inVehicle ? 'Exit [E]' : 'Drive [E]'}
          </span>
        </button>
      )}

      {/* CYCLE WEAPON (On foot) */}
      {!inVehicle && (
        <button
          type="button"
          data-testid="btn-cycle-weapon"
          aria-label="Cycle Weapon"
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            onCycleWeapon();
          }}
          className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl transition-transform active:scale-95"
          style={{
            backgroundColor: 'rgba(18, 10, 36, 0.86)',
            border: '2px solid #f472b6',
            color: '#fbcfe8',
            boxShadow: '0 6px 18px rgba(8, 4, 18, 0.6)',
          }}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 7h12l-3-3M20 17H8l3 3" />
          </svg>
          <span className="text-[9px] font-extrabold tracking-wider uppercase">Arm [Q]</span>
        </button>
      )}

      {/* SPRINT / NITRO (Hold) */}
      <button
        type="button"
        data-testid="btn-sprint"
        aria-label={inVehicle ? 'Nitro' : 'Sprint'}
        tabIndex={-1}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          onSprintChange(true);
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          e.currentTarget.blur();
          onSprintChange(false);
        }}
        onPointerCancel={() => onSprintChange(false)}
        onPointerLeave={() => onSprintChange(false)}
        className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl transition-transform active:scale-95"
        style={{
          backgroundColor: isSprinting ? '#f59e0b' : 'rgba(18, 10, 36, 0.84)',
          border: `2px solid ${isSprinting ? '#fef08a' : '#fbbf24'}`,
          color: isSprinting ? '#160c24' : '#fde68a',
          boxShadow: '0 6px 18px rgba(8, 4, 18, 0.6)',
        }}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
          <path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" />
        </svg>
        <span className="text-[9px] font-extrabold tracking-wider uppercase">
          {inVehicle ? 'Nitro' : 'Sprint'}
        </span>
      </button>

      {/* JUMP / DRIFT (Tap or Hold Space) */}
      <button
        type="button"
        data-testid="btn-jump"
        aria-label={inVehicle ? 'Drift' : 'Jump'}
        tabIndex={-1}
        onPointerDown={(e) => {
          e.stopPropagation();
          onJump();
        }}
        onClick={(e) => {
          e.stopPropagation();
          e.currentTarget.blur();
        }}
        className="flex h-15 w-15 flex-col items-center justify-center rounded-2xl transition-transform active:scale-90"
        style={{
          backgroundColor: 'rgba(18, 10, 36, 0.86)',
          border: '2px solid #00f5d4',
          color: '#00f5d4',
          boxShadow: '0 6px 18px rgba(8, 4, 18, 0.6)',
        }}
      >
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.4">
          <path d="M12 19V5M6 11l6-6 6 6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="text-[9px] font-extrabold tracking-wider uppercase">
          {inVehicle ? 'Drift' : 'Jump'}
        </span>
      </button>

      {/* ATTACK / FIRE (Tap or Hold — hidden while driving) */}
      {!inVehicle && (
        <button
          type="button"
          data-testid="btn-punch"
          aria-label={combatLabel}
          tabIndex={-1}
          onPointerDown={(e) => {
            e.stopPropagation();
            onPunch();
            onFireChange(true);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            e.currentTarget.blur();
            onFireChange(false);
          }}
          onPointerCancel={() => onFireChange(false)}
          onPointerLeave={() => onFireChange(false)}
          className="flex h-17 w-17 flex-col items-center justify-center rounded-2xl transition-transform active:scale-90"
          style={{
            backgroundColor: activeWeapon.kind === 'ranged' ? '#0ea5e9' : '#ff2a85',
            border: '2px solid #fff8f0',
            color: '#fff8f0',
            boxShadow:
              activeWeapon.kind === 'ranged'
                ? '0 8px 22px rgba(14, 165, 233, 0.45)'
                : '0 8px 22px rgba(255, 42, 133, 0.4)',
          }}
        >
          {activeWeapon.kind === 'ranged' ? (
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.2">
              <circle cx="12" cy="12" r="6" />
              <path d="M12 2v4M12 18v4M2 12h4M18 12h4" strokeLinecap="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor">
              <path d="M7 9a2 2 0 0 1 2-2h1V6a2 2 0 1 1 4 0v1h1a2 2 0 0 1 2 2v1h.5a1.5 1.5 0 0 1 1.5 1.5V15a5 5 0 0 1-5 5h-3.5A4.5 4.5 0 0 1 6 15.5V11a2 2 0 0 1 1-2z" />
            </svg>
          )}
          <span className="text-[10px] font-black tracking-wider uppercase">{combatLabel}</span>
        </button>
      )}
    </div>
  );
};
