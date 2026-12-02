export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type EnemyArchetype = 'bystander' | 'bruiser' | 'officer' | 'heavy';

export type PunchPhase = 'none' | 'windup' | 'active' | 'recovery';

export interface JoystickVector {
  x: number; // -1 (left) to 1 (right)
  y: number; // -1 (up/forward) to 1 (down/backward)
}

export type WeaponId = 'fists' | 'bat' | 'pistol' | 'smg';

export type WeaponKind = 'melee' | 'ranged';

export interface WeaponSlotSnapshot {
  id: WeaponId;
  name: string;
  kind: WeaponKind;
  ammo: number | null;
  maxAmmo: number | null;
}

export interface NpcDialogBubble {
  id: string;
  speaker: string;
  text: string;
  screenX: number; // viewport % 0..100
  screenY: number; // viewport % 0..100
  tone: 'vehicle' | 'weapon' | 'police';
}

export interface InputState {
  moveX: number; // combined keyboard + virtual joystick X (-1..1)
  moveY: number; // combined keyboard + virtual joystick Y (-1..1, -1 is forward)
  sprintHeld: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  punchJustPressed: boolean;
  fireHeld: boolean;
  interactJustPressed: boolean;
}

export interface BuildingCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  name?: string;
}

export interface PlayerState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facingYaw: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  staminaRegenDelay: number;
  isGrounded: boolean;
  isSprinting: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  punchBufferTimer: number;
  punchPhase: PunchPhase;
  punchTimer: number;
  punchComboStep: 0 | 1 | 2;
  punchComboWindow: number;
  punchHitIds: string[];
  stridePhase: number;
  squashX: number;
  squashY: number;
  invulnTimer: number;
  hitFlashTimer: number;
  inVehicleId: string | null;
}

export interface EnemyState {
  id: string;
  archetype: EnemyArchetype;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facingYaw: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  stridePhase: number;
  attackPhase: 'idle' | 'windup' | 'active' | 'cooldown';
  attackTimer: number;
  hasAttackToken: boolean;
  hitFlashTimer: number;
  koTimer: number;
  isKO: boolean;
  aggro: boolean;
  patrolDir: number;
  patrolTimer: number;
  tintHex: number;
  flankSign: 1 | -1;
  sidewalkX: number;
  dodgeCooldown: number;
  stuckTimer: number;
}

export interface VehicleState {
  id: string;
  kind: 'car' | 'bike';
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  steerAngle: number;
  wheelSpin: number;
  leanAngle: number;
  colorHex: number;
  isTraffic: boolean;
  trafficDir: 1 | -1;
  laneX: number;
}

export interface PropState {
  id: string;
  kind: 'crate' | 'hydrant';
  x: number;
  y: number;
  z: number;
  radius: number;
  hp: number;
  broken: boolean;
  hitFlashTimer: number;
  respawnTimer: number;
}

export interface PickupState {
  id: string;
  kind: 'cash' | 'health' | 'ammo';
  x: number;
  y: number;
  z: number;
  amount: number;
  bobPhase: number;
  collected: boolean;
}

export interface RadarBlip {
  x: number;
  z: number;
  kind: 'enemy' | 'officer' | 'heavy' | 'vehicle' | 'pickup';
}

export type WeatherType = 'clear' | 'overcast' | 'rainy';

export interface RunStats {
  cash: number;
  kos: number;
  peakWanted: number;
  timeSurvived: number;
  bestCash: number;
  reason: 'wasted' | 'busted';
}

export interface HudSnapshot {
  phase: GamePhase;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  cash: number;
  bestCash: number;
  wantedStars: number;
  heat: number;
  kos: number;
  comboCount: number;
  isSprinting: boolean;
  isGrounded: boolean;
  punchComboStep: number;
  inVehicle: boolean;
  nearbyVehiclePrompt: boolean;
  vehicleSpeedMph: number;
  timeSurvived: number;
  districtName: string;
  weather: WeatherType;
  bannerText: string | null;
  activeWeapon: WeaponSlotSnapshot;
  inventory: WeaponSlotSnapshot[];
  activeWeaponIndex: number;
  npcDialogs: NpcDialogBubble[];
  playerX: number;
  playerZ: number;
  playerYaw: number;
  blips: RadarBlip[];
  runStats: RunStats | null;
}
