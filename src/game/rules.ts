import type {
  BuildingCollider,
  EnemyArchetype,
  InputState,
  PlayerState,
  PunchPhase,
  WeaponId,
  WeaponKind,
  WeaponSlotSnapshot,
  WeatherType,
} from './types';

export const WORLD_LIMITS = {
  minX: -176,
  maxX: 48, // Includes South Palm Ocean Pier and Wynwood West Ave
  minZ: -380,
  maxZ: 380,
} as const;

export const CROSS_STREET_ZS = [-300, -225, -150, -75, 0, 75, 150, 225, 300] as const;

export const SIDEWALK_LANES_X = [-133.8, -114.2, -69.8, -50.2, -8.5, 11.4] as const;

export const MOVE_SPEED = {
  walk: 7.4,
  sprint: 12.6,
  airControl: 0.72,
  jumpVelocity: 11.4,
  gravity: -28.0,
  staminaDrainPerSec: 26,
  staminaRegenPerSec: 21,
  staminaRegenCooldown: 0.55,
  coyoteDuration: 0.11,
  jumpBufferDuration: 0.13,
  punchBufferDuration: 0.14,
} as const;

export const PUNCH_TIMINGS = {
  windup: [0.065, 0.065, 0.105] as const,
  active: [0.11, 0.11, 0.14] as const,
  recovery: [0.13, 0.14, 0.21] as const,
  comboWindow: 0.7,
} as const;

export function createInitialPlayer(x = -7.8, z = 16): PlayerState {
  return {
    x,
    y: groundHeightAt(x, z),
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    facingYaw: Math.PI, // Facing North (-Z) along Ocean Drive
    hp: 100,
    maxHp: 100,
    stamina: 100,
    maxStamina: 100,
    staminaRegenDelay: 0,
    isGrounded: true,
    isSprinting: false,
    coyoteTimer: MOVE_SPEED.coyoteDuration,
    jumpBufferTimer: 0,
    punchBufferTimer: 0,
    punchPhase: 'none',
    punchTimer: 0,
    punchComboStep: 0,
    punchComboWindow: 0,
    punchHitIds: [],
    stridePhase: 0,
    squashX: 1,
    squashY: 1,
    invulnTimer: 0,
    hitFlashTimer: 0,
    inVehicleId: null,
  };
}

/**
 * Deterministic terrain elevation across the 760m GTA-style city:
 * - Wynwood West Ave: x in [-132, -116] -> y = 0.0
 * - Biscayne Midtown Ave: x in [-68, -52] -> y = 0.0
 * - Ocean Drive Blvd: x in [-6.5, 9.5] -> y = 0.0
 * - 9 East-West Cross-Streets: z near +-300, +-225, +-150, +-75, 0 (x < 9.5) -> y = 0.0
 * - City Sidewalk Blocks: y = 0.14
 * - Boardwalk East Sidewalk: x in [9.5, 17.5] -> y = 0.14
 * - South Palm Ocean Pier: x in [17.5, 48], |z - 110| < 4.5 -> y = 0.28
 * - Golden Sand Beach: x in [17.5, 29] -> gently slopes down to 0.0
 * - Ocean Surf: x > 29 -> slopes under water
 */
export function groundHeightAt(x: number, z: number): number {
  const isCrossStreet = CROSS_STREET_ZS.some((cz) => Math.abs(z - cz) < 5.5);
  const isWynwoodAve = x >= -132 && x <= -116;
  const isBiscayneAve = x >= -68 && x <= -52;
  const isOceanDrive = x >= -6.5 && x <= 9.5;
  const isPier = x >= 17.5 && x <= 48 && Math.abs(z - 110) <= 4.4;

  if (isPier) {
    return 0.28;
  }
  if (isOceanDrive || isBiscayneAve || isWynwoodAve) {
    return 0.0;
  }
  if (x < -6.5 && !isCrossStreet) {
    return 0.14;
  }
  if (x < -6.5 && isCrossStreet) {
    return 0.0;
  }
  if (x > 9.5 && x <= 17.5) {
    return 0.14;
  }
  if (x > 17.5 && x <= 28.5) {
    const t = (x - 17.5) / (28.5 - 17.5);
    return 0.14 * (1 - t);
  }
  if (x > 28.5) {
    return -Math.min(0.65, (x - 28.5) * 0.12);
  }
  return 0.0;
}

export function getDistrictName(x: number, z: number): string {
  if (x >= 17.5 && Math.abs(z - 110) <= 5.5) return 'SOUTH PALM PIER';
  if (x >= 17.5) return 'SOUTH PALM BEACH';
  if (x >= 9.5) return 'OCEAN BOARDWALK';
  if (x <= -116) {
    if (z < -120) return 'WYNWOOD ARTS';
    if (z > 120) return 'LITTLE VICE WEST';
    return 'WYNWOOD CORRIDOR';
  }
  if (x <= -52) {
    if (z < -120) return 'NORTH MIDTOWN';
    if (z > 120) return 'SOUTH FINANCIAL';
    return 'BISCAYNE DOWNTOWN';
  }
  if (x >= -6.5) return 'OCEAN DRIVE BLVD';
  if (z < -150) return 'NORTH ART DECO';
  if (z > 150) return 'SUNSET MARINA';
  return 'PALM BAY PLAZA';
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(current: number, target: number, alpha: number): number {
  const diff = normalizeAngle(target - current);
  return normalizeAngle(current + diff * alpha);
}

export function resolveCircleBuildingCollisions(
  x: number,
  z: number,
  radius: number,
  colliders: readonly BuildingCollider[],
): { x: number; z: number; collided: boolean } {
  let outX = Math.max(WORLD_LIMITS.minX + radius, Math.min(WORLD_LIMITS.maxX - radius, x));
  let outZ = Math.max(WORLD_LIMITS.minZ + radius, Math.min(WORLD_LIMITS.maxZ - radius, z));
  let collided = outX !== x || outZ !== z;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const closestX = Math.max(c.minX, Math.min(outX, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(outZ, c.maxZ));
    const dx = outX - closestX;
    const dz = outZ - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      collided = true;
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const overlap = radius - dist;
        outX += (dx / dist) * overlap;
        outZ += (dz / dist) * overlap;
      } else {
        // Center inside AABB: push out along shallowest axis
        const penLeft = Math.abs(outX - c.minX);
        const penRight = Math.abs(c.maxX - outX);
        const penTop = Math.abs(outZ - c.minZ);
        const penBottom = Math.abs(c.maxZ - outZ);
        const minPen = Math.min(penLeft, penRight, penTop, penBottom);
        if (minPen === penLeft) outX = c.minX - radius;
        else if (minPen === penRight) outX = c.maxX + radius;
        else if (minPen === penTop) outZ = c.minZ - radius;
        else outZ = c.maxZ + radius;
      }
    }
  }

  return { x: outX, z: outZ, collided };
}

export interface PlayerStepEvents {
  jumped: boolean;
  landed: boolean;
  landSpeed: number;
  punchStarted: boolean;
  punchStep: 0 | 1 | 2;
  punchActiveEntered: boolean;
}

export function stepPlayerMovement(
  player: PlayerState,
  input: InputState,
  dt: number,
  colliders: readonly BuildingCollider[],
  cameraYaw: number,
  playerRadius = 0.5,
): PlayerStepEvents {
  const events: PlayerStepEvents = {
    jumped: false,
    landed: false,
    landSpeed: 0,
    punchStarted: false,
    punchStep: player.punchComboStep,
    punchActiveEntered: false,
  };

  if (player.invulnTimer > 0) {
    player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  }
  if (player.hitFlashTimer > 0) {
    player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);
  }

  // Input buffering
  if (input.jumpJustPressed) {
    player.jumpBufferTimer = MOVE_SPEED.jumpBufferDuration;
  } else {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
  }

  if (input.punchJustPressed) {
    player.punchBufferTimer = MOVE_SPEED.punchBufferDuration;
  } else {
    player.punchBufferTimer = Math.max(0, player.punchBufferTimer - dt);
  }

  // Coyote time
  if (player.isGrounded) {
    player.coyoteTimer = MOVE_SPEED.coyoteDuration;
  } else {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  // Convert 2D input (moveX, moveY) into world space relative to cameraYaw
  // cameraYaw = 0 means camera looks along -Z; +X is right.
  const rawMag = Math.hypot(input.moveX, input.moveY);
  const clampedMag = Math.min(1, rawMag);
  let moveDirX = 0;
  let moveDirZ = 0;

  if (rawMag > 0.04) {
    const nx = input.moveX / rawMag;
    const ny = input.moveY / rawMag;
    const cosY = Math.cos(cameraYaw);
    const sinY = Math.sin(cameraYaw);
    // Forward direction (ny = -1) -> (sinY, -cosY) or rotated basis:
    // When cameraYaw = 0, forward is -Z (0, -1), right is +X (1, 0).
    // Rotating by cameraYaw around Y:
    // worldX = nx * cosY - ny * sinY
    // worldZ = nx * sinY + ny * cosY  (wait: let's verify! At yaw=0: worldX=nx, worldZ=ny. When camera is behind player looking along +X (yaw = -PI/2): sinY = -1, cosY = 0 -> forward ny=-1 gives worldX = -(-1)*(-1)? Wait!)
    // Let's derive cleanly:
    // Forward unit vector on XZ plane for cameraYaw (where yaw=0 looks toward -Z):
    // fwd = (-sin(yaw), -cos(yaw))? Let's check Three.js rotation.y:
    // In Three.js, rotating (0, 0, -1) by +yaw around Y gives (-sin(yaw), 0, -cos(yaw)).
    // Right vector (1, 0, 0) rotated by +yaw around Y gives (cos(yaw), 0, -sin(yaw)).
    // Input moveY = -1 means forward! Input moveX = +1 means right!
    const fwdX = -Math.sin(cameraYaw);
    const fwdZ = -Math.cos(cameraYaw);
    const rightX = Math.cos(cameraYaw);
    const rightZ = -Math.sin(cameraYaw);
    moveDirX = rightX * nx + fwdX * -ny;
    moveDirZ = rightZ * nx + fwdZ * -ny;
  }

  // Sprint & Stamina
  const wantsSprint = input.sprintHeld && clampedMag > 0.2 && player.punchPhase === 'none';
  if (wantsSprint && player.stamina > 1.5) {
    player.isSprinting = true;
    player.stamina = Math.max(0, player.stamina - MOVE_SPEED.staminaDrainPerSec * dt);
    player.staminaRegenDelay = MOVE_SPEED.staminaRegenCooldown;
  } else {
    player.isSprinting = false;
    if (player.staminaRegenDelay > 0) {
      player.staminaRegenDelay = Math.max(0, player.staminaRegenDelay - dt);
    } else {
      player.stamina = Math.min(player.maxStamina, player.stamina + MOVE_SPEED.staminaRegenPerSec * dt);
    }
  }

  // Punch state machine
  if (player.punchComboWindow > 0) {
    player.punchComboWindow = Math.max(0, player.punchComboWindow - dt);
    if (player.punchComboWindow === 0 && player.punchPhase === 'none') {
      player.punchComboStep = 0;
    }
  }

  if (player.punchPhase === 'none' && player.punchBufferTimer > 0 && player.isGrounded) {
    player.punchBufferTimer = 0;
    if (player.punchComboWindow > 0) {
      player.punchComboStep = ((player.punchComboStep + 1) % 3) as 0 | 1 | 2;
    } else {
      player.punchComboStep = 0;
    }
    player.punchPhase = 'windup';
    player.punchTimer = PUNCH_TIMINGS.windup[player.punchComboStep];
    player.punchHitIds = [];
    events.punchStarted = true;
    events.punchStep = player.punchComboStep;
    // Slight forward lunge impulse on punch start
    const lunge = player.punchComboStep === 2 ? 4.8 : 3.0;
    player.vx += Math.sin(player.facingYaw) * lunge;
    player.vz += Math.cos(player.facingYaw) * lunge;
  } else if (player.punchPhase !== 'none') {
    player.punchTimer -= dt;
    if (player.punchTimer <= 0) {
      const nextMap: Record<Exclude<PunchPhase, 'none'>, PunchPhase> = {
        windup: 'active',
        active: 'recovery',
        recovery: 'none',
      };
      const next = nextMap[player.punchPhase];
      player.punchPhase = next;
      if (next === 'active') {
        player.punchTimer = PUNCH_TIMINGS.active[player.punchComboStep];
        events.punchActiveEntered = true;
      } else if (next === 'recovery') {
        player.punchTimer = PUNCH_TIMINGS.recovery[player.punchComboStep];
        player.punchComboWindow = PUNCH_TIMINGS.comboWindow;
      } else {
        player.punchTimer = 0;
      }
    }
  }

  // Horizontal target velocity
  const isPunching = player.punchPhase !== 'none';
  const maxSpeed = isPunching
    ? MOVE_SPEED.walk * 0.28
    : player.isSprinting
      ? MOVE_SPEED.sprint
      : MOVE_SPEED.walk;

  const targetVx = moveDirX * maxSpeed * clampedMag;
  const targetVz = moveDirZ * maxSpeed * clampedMag;
  const accelRate = player.isGrounded ? 15.0 : 15.0 * MOVE_SPEED.airControl;
  const blend = 1 - Math.exp(-accelRate * dt);
  player.vx += (targetVx - player.vx) * blend;
  player.vz += (targetVz - player.vz) * blend;

  // Turn character toward movement direction (unless locked mid-punch)
  if (clampedMag > 0.08 && !isPunching) {
    const targetYaw = Math.atan2(moveDirX, moveDirZ);
    const turnAlpha = 1 - Math.exp(-16 * dt);
    player.facingYaw = lerpAngle(player.facingYaw, targetYaw, turnAlpha);
  } else if (clampedMag > 0.25 && player.punchPhase === 'windup') {
    const targetYaw = Math.atan2(moveDirX, moveDirZ);
    player.facingYaw = lerpAngle(player.facingYaw, targetYaw, 1 - Math.exp(-10 * dt));
  }

  // Jump execution (coyote + buffered)
  if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0 && player.punchPhase !== 'active') {
    player.vy = MOVE_SPEED.jumpVelocity;
    player.isGrounded = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.punchPhase = 'none';
    player.squashX = 0.85;
    player.squashY = 1.2;
    events.jumped = true;
  }

  // Variable jump height cut when jump is released early while ascending
  if (!input.jumpHeld && player.vy > 3.2) {
    player.vy *= Math.pow(0.45, dt * 12);
  }

  // Gravity
  player.vy += MOVE_SPEED.gravity * dt;

  // Integrate positions
  const nextX = player.x + player.vx * dt;
  const nextZ = player.z + player.vz * dt;
  const resolved = resolveCircleBuildingCollisions(nextX, nextZ, playerRadius, colliders);
  player.x = resolved.x;
  player.z = resolved.z;

  player.y += player.vy * dt;
  const floorY = groundHeightAt(player.x, player.z);
  if (player.y <= floorY) {
    if (!player.isGrounded && player.vy < -2.5) {
      events.landed = true;
      events.landSpeed = Math.abs(player.vy);
      const squashAmt = Math.min(0.24, Math.abs(player.vy) * 0.018);
      player.squashX = 1 + squashAmt;
      player.squashY = 1 - squashAmt;
    }
    player.y = floorY;
    player.vy = 0;
    player.isGrounded = true;
  } else {
    player.isGrounded = false;
  }

  // Distance-synced stride phase (prevents skating!)
  const horizSpeed = Math.hypot(player.vx, player.vz);
  if (player.isGrounded && horizSpeed > 0.25) {
    const strideRate = player.isSprinting ? 1.45 : 1.75;
    player.stridePhase = (player.stridePhase + horizSpeed * dt * strideRate) % (Math.PI * 2);
  }

  // Exponentially damp squash & stretch back to 1.0
  const squashDamp = 1 - Math.exp(-14 * dt);
  player.squashX += (1 - player.squashX) * squashDamp;
  player.squashY += (1 - player.squashY) * squashDamp;

  return events;
}

export function checkMeleeHit(
  attackerX: number,
  attackerZ: number,
  attackerYaw: number,
  targetX: number,
  targetZ: number,
  targetRadius: number,
  reach: number,
  minDot = 0.25,
): boolean {
  const dx = targetX - attackerX;
  const dz = targetZ - attackerZ;
  const dist = Math.hypot(dx, dz);
  if (dist > reach + targetRadius) return false;
  if (dist < 0.35) return true;
  const fx = Math.sin(attackerYaw);
  const fz = Math.cos(attackerYaw);
  const dot = (dx / dist) * fx + (dz / dist) * fz;
  return dot >= minDot;
}

export function computePunchImpact(comboStep: 0 | 1 | 2): {
  damage: number;
  knockback: number;
  reach: number;
  hitstop: number;
  shakeTrauma: number;
} {
  if (comboStep === 2) {
    return { damage: 50, knockback: 13.5, reach: 2.35, hitstop: 0.065, shakeTrauma: 0.55 };
  }
  if (comboStep === 1) {
    return { damage: 30, knockback: 8.5, reach: 2.1, hitstop: 0.042, shakeTrauma: 0.34 };
  }
  return { damage: 24, knockback: 6.5, reach: 2.0, hitstop: 0.032, shakeTrauma: 0.26 };
}

export const WANTED_THRESHOLDS = [0, 22, 65, 130, 220, 340] as const;

export function calculateWantedLevel(heat: number): number {
  if (heat >= WANTED_THRESHOLDS[5]) return 5;
  if (heat >= WANTED_THRESHOLDS[4]) return 4;
  if (heat >= WANTED_THRESHOLDS[3]) return 3;
  if (heat >= WANTED_THRESHOLDS[2]) return 2;
  if (heat >= WANTED_THRESHOLDS[1]) return 1;
  return 0;
}

export function getWantedProgress(heat: number): {
  stars: number;
  currentThreshold: number;
  nextThreshold: number | null;
  progressToNext: number;
} {
  const clamped = Math.max(0, heat);
  const stars = calculateWantedLevel(clamped);
  const currentThreshold = WANTED_THRESHOLDS[stars];
  if (stars >= 5) {
    return {
      stars: 5,
      currentThreshold,
      nextThreshold: null,
      progressToNext: 1,
    };
  }
  const nextThreshold = WANTED_THRESHOLDS[stars + 1];
  const span = Math.max(1, nextThreshold - currentThreshold);
  return {
    stars,
    currentThreshold,
    nextThreshold,
    progressToNext: Math.max(0, Math.min(1, (clamped - currentThreshold) / span)),
  };
}

export function nearestSidewalkX(x: number): number {
  let best: number = SIDEWALK_LANES_X[0];
  let bestDist = Infinity;
  for (const lane of SIDEWALK_LANES_X) {
    const d = Math.abs(x - lane);
    if (d < bestDist) {
      bestDist = d;
      best = lane;
    }
  }
  return best;
}

export interface SmartNpcContext {
  npcX: number;
  npcZ: number;
  npcRadius: number;
  npcSpeed: number;
  archetype: 'bystander' | 'bruiser' | 'officer' | 'heavy';
  aggro: boolean;
  flankSign: 1 | -1;
  sidewalkX: number;
  patrolDir: number;
  playerX: number;
  playerZ: number;
  playerVx: number;
  playerVz: number;
  wantedStars: number;
  vehicles: readonly { x: number; z: number; yaw: number; speed: number }[];
  colliders: readonly BuildingCollider[];
}

export interface SmartNpcDecision {
  vx: number;
  vz: number;
  behavior: 'dodge' | 'flee' | 'flank' | 'intercept' | 'patrol' | 'wait_crosswalk' | 'attack_ready';
}

function steerAroundColliders(
  x: number,
  z: number,
  dirX: number,
  dirZ: number,
  radius: number,
  colliders: readonly BuildingCollider[],
): [number, number] {
  const probeDist = 2.1;
  const px = x + dirX * probeDist;
  const pz = z + dirZ * probeDist;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      px >= c.minX - radius &&
      px <= c.maxX + radius &&
      pz >= c.minZ - radius &&
      pz <= c.maxZ + radius
    ) {
      // Try left & right 70-degree tangents to walk smoothly around building corners
      const cosA = 0.34;
      const sinA = 0.94;
      const lx = dirX * cosA - dirZ * sinA;
      const lz = dirX * sinA + dirZ * cosA;
      const lpx = x + lx * probeDist;
      const lpz = z + lz * probeDist;
      const leftBlocked =
        lpx >= c.minX - radius &&
        lpx <= c.maxX + radius &&
        lpz >= c.minZ - radius &&
        lpz <= c.maxZ + radius;
      if (!leftBlocked) return [lx, lz];
      const rx = dirX * cosA + dirZ * sinA;
      const rz = -dirX * sinA + dirZ * cosA;
      return [rx, rz];
    }
  }
  return [dirX, dirZ];
}

export function computeSmartNpcSteer(ctx: SmartNpcContext): SmartNpcDecision {
  // 1. Traffic Danger Avoidance: leap sideways out of fast approaching vehicle lanes
  for (let i = 0; i < ctx.vehicles.length; i++) {
    const v = ctx.vehicles[i];
    if (Math.abs(v.speed) < 4.5) continue;
    const vx = Math.sin(v.yaw) * (v.speed >= 0 ? 1 : -1);
    const vz = Math.cos(v.yaw) * (v.speed >= 0 ? 1 : -1);
    const relX = ctx.npcX - v.x;
    const relZ = ctx.npcZ - v.z;
    const forwardDist = relX * vx + relZ * vz;
    const lateralDist = relX * -vz + relZ * vx;
    if (forwardDist > -1.0 && forwardDist < 10.5 && Math.abs(lateralDist) < 2.6) {
      const evadeSign = lateralDist >= 0 ? 1 : -1;
      const evadeX = -vz * evadeSign;
      const evadeZ = vx * evadeSign;
      const dodgeSpd = ctx.npcSpeed * 1.65;
      return {
        vx: evadeX * dodgeSpd,
        vz: evadeZ * dodgeSpd,
        behavior: 'dodge',
      };
    }
  }

  const dx = ctx.playerX - ctx.npcX;
  const dz = ctx.playerZ - ctx.npcZ;
  const dist = Math.hypot(dx, dz);

  // 2. Bystander Logical Behaviour: Flee danger or walk sidewalks & respect cross-streets
  if (ctx.archetype === 'bystander') {
    if (ctx.aggro || (ctx.wantedStars >= 1 && dist < 16)) {
      const inv = 1 / Math.max(0.1, dist);
      // Flee toward nearest sidewalk & away from player
      const fleeX = -dx * inv * 0.8 + Math.sign(ctx.sidewalkX - ctx.npcX) * 0.2;
      const fleeZ = -dz * inv;
      const mag = Math.max(0.1, Math.hypot(fleeX, fleeZ));
      const [sx, sz] = steerAroundColliders(
        ctx.npcX,
        ctx.npcZ,
        fleeX / mag,
        fleeZ / mag,
        ctx.npcRadius,
        ctx.colliders,
      );
      return { vx: sx * ctx.npcSpeed * 1.45, vz: sz * ctx.npcSpeed * 1.45, behavior: 'flee' };
    }

    // Check if approaching a cross-street with nearby moving traffic -> pause smartly at curb!
    const nearCrossStreet = CROSS_STREET_ZS.some((cz) => {
      const distToCross = Math.abs(ctx.npcZ - cz);
      return distToCross > 4.8 && distToCross < 7.2 && Math.sign(cz - ctx.npcZ) === ctx.patrolDir;
    });
    if (nearCrossStreet) {
      const trafficNear = ctx.vehicles.some(
        (v) => Math.abs(v.speed) > 3.5 && Math.hypot(v.x - ctx.npcX, v.z - ctx.npcZ) < 15,
      );
      if (trafficNear) {
        return { vx: 0, vz: 0, behavior: 'wait_crosswalk' };
      }
    }

    // Walk calmly along sidewalk lane
    const lanePull = Math.max(-1, Math.min(1, (ctx.sidewalkX - ctx.npcX) * 0.65));
    const rawX = lanePull * 0.5;
    const rawZ = ctx.patrolDir;
    const mag = Math.max(0.1, Math.hypot(rawX, rawZ));
    const [sx, sz] = steerAroundColliders(
      ctx.npcX,
      ctx.npcZ,
      rawX / mag,
      rawZ / mag,
      ctx.npcRadius,
      ctx.colliders,
    );
    return { vx: sx * ctx.npcSpeed * 0.68, vz: sz * ctx.npcSpeed * 0.68, behavior: 'patrol' };
  }

  // 3. Combat Archetypes (Bruiser / Officer / Heavy): Predictive Intercept + Coordinated Flank + Obstacle Avoidance
  if (!ctx.aggro) {
    const lanePull = Math.max(-1, Math.min(1, (ctx.sidewalkX - ctx.npcX) * 0.55));
    const mag = Math.max(0.1, Math.hypot(lanePull * 0.4, ctx.patrolDir));
    const [sx, sz] = steerAroundColliders(
      ctx.npcX,
      ctx.npcZ,
      (lanePull * 0.4) / mag,
      ctx.patrolDir / mag,
      ctx.npcRadius,
      ctx.colliders,
    );
    return { vx: sx * ctx.npcSpeed * 0.48, vz: sz * ctx.npcSpeed * 0.48, behavior: 'patrol' };
  }

  const desiredRange = ctx.archetype === 'heavy' ? 1.9 : 1.45;
  if (dist <= desiredRange) {
    return { vx: 0, vz: 0, behavior: 'attack_ready' };
  }

  // Predictive velocity lead for Officers & fast Bruisers
  const leadSec = ctx.archetype === 'officer' ? Math.min(0.65, dist / 16) : ctx.archetype === 'bruiser' ? 0.25 : 0;
  const aimX = ctx.playerX + ctx.playerVx * leadSec - ctx.npcX;
  const aimZ = ctx.playerZ + ctx.playerVz * leadSec - ctx.npcZ;
  const aimDist = Math.max(0.1, Math.hypot(aimX, aimZ));
  const baseDirX = aimX / aimDist;
  const baseDirZ = aimZ / aimDist;

  // Mid-range coordinated flanking arc so enemies spread out instead of single-file stacking
  const shouldFlank = dist > 2.4 && dist < 11.0 && ctx.archetype !== 'heavy';
  const flankStrength = shouldFlank ? (ctx.archetype === 'officer' ? 0.55 : 0.38) * ctx.flankSign : 0;
  const perpX = -baseDirZ;
  const perpZ = baseDirX;
  const combX = baseDirX + perpX * flankStrength;
  const combZ = baseDirZ + perpZ * flankStrength;
  const combMag = Math.max(0.1, Math.hypot(combX, combZ));

  const [sx, sz] = steerAroundColliders(
    ctx.npcX,
    ctx.npcZ,
    combX / combMag,
    combZ / combMag,
    ctx.npcRadius,
    ctx.colliders,
  );

  return {
    vx: sx * ctx.npcSpeed,
    vz: sz * ctx.npcSpeed,
    behavior: shouldFlank ? 'flank' : 'intercept',
  };
}

export const WEATHER_ORDER: readonly WeatherType[] = ['clear', 'overcast', 'rainy'] as const;

export const WEATHER_HOLD_SECONDS: Record<WeatherType, number> = {
  clear: 28,
  overcast: 18,
  rainy: 24,
};

export interface WeatherPreset {
  skyTop: [number, number, number];
  skyMid: [number, number, number];
  skyHorizon: [number, number, number];
  sunColor: [number, number, number];
  hemiSkyColor: [number, number, number];
  hemiGroundColor: [number, number, number];
  fogColor: [number, number, number];
  fogDensity: number;
  sunIntensity: number;
  hemiIntensity: number;
  sunVisibility: number;
  cloudDensity: number;
  roadRoughness: number;
  rainIntensity: number;
  mistIntensity: number;
  exposure: number;
}

export const WEATHER_PRESETS: Record<WeatherType, WeatherPreset> = {
  clear: {
    skyTop: [0.122, 0.078, 0.239],     // #1f143d
    skyMid: [0.784, 0.243, 0.467],     // #c83e77
    skyHorizon: [0.984, 0.549, 0.384], // #fb8c62
    sunColor: [1.0, 0.706, 0.439],     // #ffb470
    hemiSkyColor: [0.533, 0.8, 0.945], // #88ccf1
    hemiGroundColor: [0.231, 0.114, 0.353], // #3b1d5a
    fogColor: [0.976, 0.518, 0.357],   // #f9845b
    fogDensity: 0.0021,
    sunIntensity: 2.5,
    hemiIntensity: 0.95,
    sunVisibility: 1.0,
    cloudDensity: 0.12,
    roadRoughness: 0.72,
    rainIntensity: 0.0,
    mistIntensity: 0.0,
    exposure: 1.12,
  },
  overcast: {
    skyTop: [0.165, 0.204, 0.314],     // #2a3450
    skyMid: [0.392, 0.431, 0.529],     // #646e87
    skyHorizon: [0.647, 0.678, 0.745], // #a5adbe
    sunColor: [0.84, 0.86, 0.91],      // diffused cool-white sun
    hemiSkyColor: [0.67, 0.73, 0.84],
    hemiGroundColor: [0.2, 0.22, 0.29],
    fogColor: [0.58, 0.616, 0.69],     // #949db0
    fogDensity: 0.0044,
    sunIntensity: 1.15,
    hemiIntensity: 1.12,
    sunVisibility: 0.18,
    cloudDensity: 0.76,
    roadRoughness: 0.56,
    rainIntensity: 0.0,
    mistIntensity: 0.68,
    exposure: 1.04,
  },
  rainy: {
    skyTop: [0.067, 0.094, 0.165],     // #11182a
    skyMid: [0.165, 0.216, 0.325],     // #2a3753
    skyHorizon: [0.325, 0.392, 0.494], // #53647e
    sunColor: [0.58, 0.76, 0.98],      // cool storm skylight
    hemiSkyColor: [0.46, 0.58, 0.76],
    hemiGroundColor: [0.12, 0.14, 0.22],
    fogColor: [0.275, 0.333, 0.431],   // #46556e
    fogDensity: 0.0062,
    sunIntensity: 0.75,
    hemiIntensity: 0.92,
    sunVisibility: 0.0,
    cloudDensity: 0.98,
    roadRoughness: 0.2,                // wet specular asphalt
    rainIntensity: 1.0,
    mistIntensity: 1.0,
    exposure: 1.02,
  },
};

export interface WeatherCycleState {
  current: WeatherType;
  target: WeatherType;
  blend: number; // 0 = at current, 1 = reached target
  holdTimer: number;
  transitionDuration: number;
}

export function createInitialWeather(initial: WeatherType = 'clear'): WeatherCycleState {
  return {
    current: initial,
    target: initial,
    blend: 0,
    holdTimer: WEATHER_HOLD_SECONDS[initial],
    transitionDuration: 4.5,
  };
}

export function getNextWeather(current: WeatherType): WeatherType {
  const idx = WEATHER_ORDER.indexOf(current);
  return WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
}

export function cycleWeather(state: WeatherCycleState, transitionDuration = 1.2): WeatherType {
  const activeBase = state.current !== state.target ? state.target : state.current;
  const next = getNextWeather(activeBase);
  state.current = activeBase;
  state.target = next;
  state.blend = 0;
  state.transitionDuration = Math.max(0.2, transitionDuration);
  state.holdTimer = WEATHER_HOLD_SECONDS[next];
  return next;
}

export function stepWeatherCycle(state: WeatherCycleState, dt: number): boolean {
  if (state.current !== state.target) {
    state.blend = Math.min(1, state.blend + dt / Math.max(0.1, state.transitionDuration));
    if (state.blend >= 1) {
      state.current = state.target;
      state.blend = 0;
      state.holdTimer = WEATHER_HOLD_SECONDS[state.current];
      return true;
    }
    return false;
  }

  state.holdTimer -= dt;
  if (state.holdTimer <= 0) {
    state.target = getNextWeather(state.current);
    state.blend = 0;
    state.transitionDuration = 4.5;
  }
  return false;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): [number, number, number] {
  return [lerpNum(a[0], b[0], t), lerpNum(a[1], b[1], t), lerpNum(a[2], b[2], t)];
}

export function sampleWeatherVisuals(state: Pick<WeatherCycleState, 'current' | 'target' | 'blend'>): WeatherPreset {
  const a = WEATHER_PRESETS[state.current];
  const b = WEATHER_PRESETS[state.target];
  const raw = Math.max(0, Math.min(1, state.blend));
  // Smoothstep easing for atmospheric transitions
  const t = state.current === state.target ? 0 : raw * raw * (3 - 2 * raw);

  return {
    skyTop: lerpRgb(a.skyTop, b.skyTop, t),
    skyMid: lerpRgb(a.skyMid, b.skyMid, t),
    skyHorizon: lerpRgb(a.skyHorizon, b.skyHorizon, t),
    sunColor: lerpRgb(a.sunColor, b.sunColor, t),
    hemiSkyColor: lerpRgb(a.hemiSkyColor, b.hemiSkyColor, t),
    hemiGroundColor: lerpRgb(a.hemiGroundColor, b.hemiGroundColor, t),
    fogColor: lerpRgb(a.fogColor, b.fogColor, t),
    fogDensity: lerpNum(a.fogDensity, b.fogDensity, t),
    sunIntensity: lerpNum(a.sunIntensity, b.sunIntensity, t),
    hemiIntensity: lerpNum(a.hemiIntensity, b.hemiIntensity, t),
    sunVisibility: lerpNum(a.sunVisibility, b.sunVisibility, t),
    cloudDensity: lerpNum(a.cloudDensity, b.cloudDensity, t),
    roadRoughness: lerpNum(a.roadRoughness, b.roadRoughness, t),
    rainIntensity: lerpNum(a.rainIntensity, b.rainIntensity, t),
    mistIntensity: lerpNum(a.mistIntensity, b.mistIntensity, t),
    exposure: lerpNum(a.exposure, b.exposure, t),
  };
}

// --- Weapon & Inventory System ---

export interface WeaponDef {
  id: WeaponId;
  name: string;
  kind: WeaponKind;
  damage: number;
  reach: number;
  range: number;
  cooldown: number;
  knockback: number;
  spreadRad: number;
  ammoStart: number | null;
  maxAmmo: number | null;
}

export const WEAPON_ORDER: readonly WeaponId[] = ['fists', 'bat', 'pistol', 'smg'] as const;

export const WEAPON_DEFS: Record<WeaponId, WeaponDef> = {
  fists: {
    id: 'fists',
    name: 'VICE FISTS',
    kind: 'melee',
    damage: 24,
    reach: 2.05,
    range: 2.05,
    cooldown: 0.25,
    knockback: 7.5,
    spreadRad: 0,
    ammoStart: null,
    maxAmmo: null,
  },
  bat: {
    id: 'bat',
    name: 'NEON BAT',
    kind: 'melee',
    damage: 58,
    reach: 2.85,
    range: 2.85,
    cooldown: 0.34,
    knockback: 15.5,
    spreadRad: 0,
    ammoStart: null,
    maxAmmo: null,
  },
  pistol: {
    id: 'pistol',
    name: '9MM VICE',
    kind: 'ranged',
    damage: 54,
    reach: 0,
    range: 54,
    cooldown: 0.26,
    knockback: 9.5,
    spreadRad: 0.014,
    ammoStart: 36,
    maxAmmo: 96,
  },
  smg: {
    id: 'smg',
    name: 'LEONIDA SMG',
    kind: 'ranged',
    damage: 26,
    reach: 0,
    range: 46,
    cooldown: 0.105,
    knockback: 5.5,
    spreadRad: 0.052,
    ammoStart: 90,
    maxAmmo: 240,
  },
};

export interface InventoryState {
  items: WeaponSlotSnapshot[];
  activeIndex: number;
}

export function createInitialInventory(): InventoryState {
  return {
    items: WEAPON_ORDER.map((id) => {
      const def = WEAPON_DEFS[id];
      return {
        id: def.id,
        name: def.name,
        kind: def.kind,
        ammo: def.ammoStart,
        maxAmmo: def.maxAmmo,
      };
    }),
    activeIndex: 0,
  };
}

export function getActiveWeapon(inv: InventoryState): WeaponSlotSnapshot {
  const idx = Math.max(0, Math.min(inv.items.length - 1, inv.activeIndex));
  return inv.items[idx];
}

export function cycleWeapon(inv: InventoryState, delta: 1 | -1 = 1): WeaponSlotSnapshot {
  if (inv.items.length === 0) {
    throw new Error('Inventory cannot be empty');
  }
  inv.activeIndex = (inv.activeIndex + delta + inv.items.length) % inv.items.length;
  return inv.items[inv.activeIndex];
}

export function selectWeaponByIndex(inv: InventoryState, index: number): WeaponSlotSnapshot {
  if (index >= 0 && index < inv.items.length) {
    inv.activeIndex = index;
  }
  return getActiveWeapon(inv);
}

export function consumeActiveAmmo(inv: InventoryState): boolean {
  const weapon = getActiveWeapon(inv);
  if (weapon.ammo === null) return true; // unlimited melee
  if (weapon.ammo <= 0) return false;
  weapon.ammo -= 1;
  return true;
}

export function addAmmoToInventory(inv: InventoryState, pistolAmmo: number, smgAmmo: number): void {
  for (const item of inv.items) {
    if (item.id === 'pistol' && item.ammo !== null && item.maxAmmo !== null) {
      item.ammo = Math.min(item.maxAmmo, item.ammo + pistolAmmo);
    } else if (item.id === 'smg' && item.ammo !== null && item.maxAmmo !== null) {
      item.ammo = Math.min(item.maxAmmo, item.ammo + smgAmmo);
    }
  }
}

// --- Road Detection, Lethal Vehicle Impact & NPC Hit Dialogs ---

export function isPointOnRoad(x: number, z: number): boolean {
  const onAvenue =
    (x >= -7.2 && x <= 10.2) ||
    (x >= -68.8 && x <= -51.2) ||
    (x >= -132.8 && x <= -115.2);
  if (onAvenue) return true;
  if (x >= -176 && x <= -6.5) {
    for (let i = 0; i < CROSS_STREET_ZS.length; i++) {
      if (Math.abs(z - CROSS_STREET_ZS[i]) <= 6.2) return true;
    }
  }
  return false;
}

export function checkVehicleHitNpc(
  carX: number,
  carZ: number,
  carYaw: number,
  carKind: 'car' | 'bike',
  carSpeed: number,
  npcX: number,
  npcZ: number,
  npcRadius: number,
): boolean {
  if (Math.abs(carSpeed) < 2.6) return false;
  const fx = Math.sin(carYaw);
  const fz = Math.cos(carYaw);
  const frontOff = carKind === 'bike' ? 0.85 : 1.55;
  const rearOff = carKind === 'bike' ? -0.75 : -1.45;
  const hitRadius = (carKind === 'bike' ? 1.15 : 1.45) + npcRadius;
  const rSq = hitRadius * hitRadius;

  const dcSq = (npcX - carX) * (npcX - carX) + (npcZ - carZ) * (npcZ - carZ);
  if (dcSq <= rSq) return true;

  const fpx = carX + fx * frontOff;
  const fpz = carZ + fz * frontOff;
  if ((npcX - fpx) * (npcX - fpx) + (npcZ - fpz) * (npcZ - fpz) <= rSq) return true;

  const rpx = carX + fx * rearOff;
  const rpz = carZ + fz * rearOff;
  return (npcX - rpx) * (npcX - rpx) + (npcZ - rpz) * (npcZ - rpz) <= rSq;
}

export function computeVehicleRamDamage(carSpeed: number, targetHp: number): number {
  if (Math.abs(carSpeed) < 2.6) return 0;
  return Math.max(999, targetHp + 50);
}

const ROAD_VEHICLE_LINES: Record<EnemyArchetype, readonly string[]> = {
  bystander: [
    'Watch the road, maniac!',
    'My legs! Somebody call 911!',
    'Hey! That was a hit and run!',
    'Look where you are driving!',
  ],
  bruiser: [
    'You lunatic! Watch the street!',
    'Hey! That bumper hit me!',
    'Crazy driver—you just ruined my suit!',
  ],
  officer: [
    'Vehicular assault! Stop the vehicle!',
    'Dispatch! Suspect hit a pedestrian on the road!',
    'Pull over now! Leonida PD!',
  ],
  heavy: [
    'Argh! That ride packed a punch!',
    'Crazy driver on the avenue!',
  ],
};

const WEAPON_HIT_LINES: Record<EnemyArchetype, readonly string[]> = {
  bystander: [
    'Whoa! Dont hurt me—Im just crossing!',
    'Somebody help! Call the cops!',
    'Hey, take the cash and leave me alone!',
  ],
  bruiser: [
    'Nice shot—now taste mine!',
    'You picked the wrong block, pal!',
    'Oh, it is on right now!',
  ],
  officer: [
    'Shots fired! Officer under attack!',
    'Drop your weapon immediately!',
    'Requesting backup on Ocean Drive!',
  ],
  heavy: [
    'Is that all you have got?!',
    'Wrong move, tourist!',
  ],
};

const SPEAKER_LABELS: Record<EnemyArchetype, string> = {
  bystander: 'CITIZEN',
  bruiser: 'RIVAL',
  officer: 'LEONIDA PD',
  heavy: 'ENFORCER',
};

export function pickNpcHitDialog(
  archetype: EnemyArchetype,
  hitBy: 'car' | 'bike' | 'weapon',
  onRoad: boolean,
  seed: number,
): { speaker: string; text: string; tone: 'vehicle' | 'weapon' | 'police' } {
  const useVehiclePool = hitBy === 'car' || hitBy === 'bike';
  const pool = useVehiclePool ? ROAD_VEHICLE_LINES[archetype] : WEAPON_HIT_LINES[archetype];
  const idx = Math.abs(Math.floor(seed)) % pool.length;
  const line =
    onRoad && useVehiclePool && archetype === 'bystander' && idx === 0
      ? `Watch the ${hitBy === 'bike' ? 'bike' : 'road'}, maniac!`
      : pool[idx];
  const tone: 'vehicle' | 'weapon' | 'police' =
    archetype === 'officer' ? 'police' : useVehiclePool ? 'vehicle' : 'weapon';
  return {
    speaker: SPEAKER_LABELS[archetype],
    text: line,
    tone,
  };
}


