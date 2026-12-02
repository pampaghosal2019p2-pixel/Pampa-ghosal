import React, { useRef, useState } from 'react';
import type { JoystickVector } from '../game/types';

interface VirtualJoystickProps {
  onChange: (vec: JoystickVector) => void;
  isSprinting: boolean;
}

const OUTER_SIZE = 112;
const KNOB_SIZE = 44;
const MAX_RADIUS = (OUTER_SIZE - KNOB_SIZE) / 2;

export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({ onChange, isSprinting }) => {
  const baseRef = useRef<HTMLDivElement>(null);
  const activePointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, MAX_RADIUS);
    const angle = Math.atan2(dy, dx);
    const ox = dist > 0.5 ? Math.cos(angle) * clamped : 0;
    const oy = dist > 0.5 ? Math.sin(angle) * clamped : 0;
    setKnobOffset({ x: ox, y: oy });
    onChange({
      x: ox / MAX_RADIUS,
      y: oy / MAX_RADIUS,
    });
  };

  const resetStick = () => {
    activePointerId.current = null;
    setActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onChange({ x: 0, y: 0 });
  };

  return (
    <div className="pointer-events-auto flex flex-col items-center gap-1">
      <div
        ref={baseRef}
        data-testid="virtual-joystick"
        role="application"
        aria-label="Movement Joystick"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          activePointerId.current = e.pointerId;
          setActive(true);
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          resetStick();
        }}
        onPointerCancel={(e) => {
          if (activePointerId.current !== e.pointerId) return;
          resetStick();
        }}
        className="relative flex items-center justify-center rounded-full touch-none cursor-grab active:cursor-grabbing"
        style={{
          width: OUTER_SIZE,
          height: OUTER_SIZE,
          backgroundColor: active ? 'rgba(18, 10, 36, 0.85)' : 'rgba(18, 10, 36, 0.68)',
          border: `2px solid ${isSprinting ? '#fbbf24' : active ? '#00f5d4' : 'rgba(255, 255, 255, 0.24)'}`,
          boxShadow: '0 8px 24px rgba(8, 4, 18, 0.55)',
        }}
      >
        {/* Cardinal notches */}
        <span className="pointer-events-none absolute top-1.5 h-1.5 w-1.5 rounded-full bg-white/35" />
        <span className="pointer-events-none absolute bottom-1.5 h-1.5 w-1.5 rounded-full bg-white/35" />
        <span className="pointer-events-none absolute left-1.5 h-1.5 w-1.5 rounded-full bg-white/35" />
        <span className="pointer-events-none absolute right-1.5 h-1.5 w-1.5 rounded-full bg-white/35" />

        {/* Inner thumb puck */}
        <div
          className="pointer-events-none rounded-full transition-transform duration-75"
          style={{
            width: KNOB_SIZE,
            height: KNOB_SIZE,
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
            backgroundColor: isSprinting ? '#f59e0b' : active ? '#00f5d4' : '#ff2a85',
            border: '2px solid #fff8f0',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.55)',
          }}
        />
      </div>
      <span className="hud-stroke-sm text-[10px] font-bold tracking-widest text-amber-100/85 uppercase">
        Move · WASD
      </span>
    </div>
  );
};
