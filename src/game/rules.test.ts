import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addAmmoToInventory,
  calculateWantedLevel,
  checkMeleeHit,
  checkVehicleHitNpc,
  computePunchImpact,
  computeSmartNpcSteer,
  computeVehicleRamDamage,
  consumeActiveAmmo,
  createInitialInventory,
  createInitialPlayer,
  createInitialWeather,
  cycleWeapon,
  cycleWeather,
  getActiveWeapon,
  getDistrictName,
  getWantedProgress,
  groundHeightAt,
  isPointOnRoad,
  pickNpcHitDialog,
  resolveCircleBuildingCollisions,
  sampleWeatherVisuals,
  selectWeaponByIndex,
  stepPlayerMovement,
  stepWeatherCycle,
} from './rules';
import type { BuildingCollider, InputState } from './types';

function emptyInput(): InputState {
  return {
    moveX: 0,
    moveY: 0,
    sprintHeld: false,
    jumpHeld: false,
    jumpJustPressed: false,
    punchJustPressed: false,
    fireHeld: false,
    interactJustPressed: false,
  };
}

test('player moves along joystick/WASD direction and syncs stride phase', () => {
  const player = createInitialPlayer(0, 0);
  const startZ = player.z;
  const input: InputState = { ...emptyInput(), moveY: -1 }; // forward along -Z when cameraYaw=0

  for (let i = 0; i < 20; i++) {
    stepPlayerMovement(player, input, 0.016, [], 0);
  }

  assert.ok(player.z < startZ - 1.5, 'player should advance forward');
  assert.ok(player.stridePhase > 0, 'stridePhase should advance with ground distance');
  assert.equal(player.isSprinting, false);
  assert.equal(groundHeightAt(-60, 20), 0.0, 'Biscayne Midtown Ave is flush road level');
  assert.equal(groundHeightAt(-124, 20), 0.0, 'Wynwood West Ave is flush road level');
  assert.equal(groundHeightAt(-25, 20), 0.14, 'City block sidewalk is raised');
  assert.equal(groundHeightAt(35, 110), 0.28, 'South Palm Pier deck is raised above surf');
  assert.equal(getDistrictName(-124, 0), 'WYNWOOD CORRIDOR');
  assert.equal(getDistrictName(36, 110), 'SOUTH PALM PIER');
});

test('sprint increases speed and drains stamina, then regenerates after release', () => {
  const walkPlayer = createInitialPlayer(0, 0);
  const sprintPlayer = createInitialPlayer(0, 0);
  const walkInput: InputState = { ...emptyInput(), moveY: -1, sprintHeld: false };
  const sprintInput: InputState = { ...emptyInput(), moveY: -1, sprintHeld: true };

  for (let i = 0; i < 30; i++) {
    stepPlayerMovement(walkPlayer, walkInput, 0.016, [], 0);
    stepPlayerMovement(sprintPlayer, sprintInput, 0.016, [], 0);
  }

  assert.ok(sprintPlayer.z < walkPlayer.z - 1.2, 'sprinting covers noticeably more ground');
  assert.ok(sprintPlayer.stamina < 95, 'stamina should drain while sprinting');
  assert.equal(sprintPlayer.isSprinting, true);

  const drainedStamina = sprintPlayer.stamina;
  const idle = emptyInput();
  for (let i = 0; i < 60; i++) {
    stepPlayerMovement(sprintPlayer, idle, 0.02, [], 0);
  }
  assert.ok(sprintPlayer.stamina > drainedStamina + 5, 'stamina regenerates after cooldown');
});

test('jump launches player off ground, applies gravity, and lands cleanly with squash', () => {
  const player = createInitialPlayer(0, 0);
  const jumpPress: InputState = { ...emptyInput(), jumpHeld: true, jumpJustPressed: true };
  const ev = stepPlayerMovement(player, jumpPress, 0.016, [], 0);

  assert.equal(ev.jumped, true);
  assert.equal(player.isGrounded, false);
  assert.ok(player.y > 0.1);

  let landed = false;
  const airInput = { ...emptyInput(), jumpHeld: true };
  for (let i = 0; i < 120; i++) {
    const stepEv = stepPlayerMovement(player, airInput, 0.016, [], 0);
    if (stepEv.landed) {
      landed = true;
      break;
    }
  }
  assert.equal(landed, true, 'player should land back on ground');
  assert.equal(player.isGrounded, true);
  assert.equal(player.y, groundHeightAt(player.x, player.z));
});

test('3-hit punch combo cycles windup -> active -> recovery and escalates damage', () => {
  const player = createInitialPlayer(0, 0);

  // Hit 1: Jab
  const pEv = stepPlayerMovement(player, { ...emptyInput(), punchJustPressed: true }, 0.016, [], 0);
  assert.equal(pEv.punchStarted, true);
  assert.equal(player.punchComboStep, 0);
  assert.equal(player.punchPhase, 'windup');

  // Step through windup into active
  let sawActive = false;
  for (let i = 0; i < 30; i++) {
    const ev = stepPlayerMovement(player, emptyInput(), 0.016, [], 0);
    if (ev.punchActiveEntered) sawActive = true;
    if ((player.punchPhase as string) === 'none') break;
  }
  assert.equal(sawActive, true, 'punch should enter active phase');

  // Hit 2: Cross within combo window
  stepPlayerMovement(player, { ...emptyInput(), punchJustPressed: true }, 0.016, [], 0);
  assert.equal(player.punchComboStep, 1);
  for (let i = 0; i < 30; i++) {
    stepPlayerMovement(player, emptyInput(), 0.016, [], 0);
    if ((player.punchPhase as string) === 'none') break;
  }

  // Hit 3: Heavy Uppercut
  stepPlayerMovement(player, { ...emptyInput(), punchJustPressed: true }, 0.016, [], 0);
  assert.equal(player.punchComboStep, 2);

  assert.ok(computePunchImpact(2).damage > computePunchImpact(1).damage);
  assert.ok(computePunchImpact(1).damage > computePunchImpact(0).damage);
});

test('melee hit detection respects facing direction and reach', () => {
  // Attacker at origin facing +Z (yaw = 0)
  assert.equal(checkMeleeHit(0, 0, 0, 0, 1.5, 0.5, 2.0), true);
  assert.equal(checkMeleeHit(0, 0, 0, 0, -1.5, 0.5, 2.0), false); // behind attacker
  assert.equal(checkMeleeHit(0, 0, 0, 0, 4.0, 0.5, 2.0), false); // out of reach
});

test('building circle collider resolves overlap cleanly', () => {
  const colliders: BuildingCollider[] = [
    { id: 'hotel', minX: -20, maxX: -10, minZ: -10, maxZ: 10, height: 14 },
  ];
  const res = resolveCircleBuildingCollisions(-10.2, 0, 0.5, colliders);
  assert.equal(res.collided, true);
  assert.ok(res.x >= -9.5 - 1e-4, 'player pushed outside east face of building');
});

test('wanted level scales from 0 to 5 stars cleanly', () => {
  assert.equal(calculateWantedLevel(0), 0);
  assert.equal(calculateWantedLevel(25), 1);
  assert.equal(calculateWantedLevel(80), 2);
  assert.equal(calculateWantedLevel(150), 3);
  assert.equal(calculateWantedLevel(240), 4);
  assert.equal(calculateWantedLevel(360), 5);
});

test('getWantedProgress returns accurate progress toward the next star', () => {
  const zero = getWantedProgress(0);
  assert.equal(zero.stars, 0);
  assert.equal(zero.nextThreshold, 22);
  assert.equal(zero.progressToNext, 0);

  const midZero = getWantedProgress(11);
  assert.equal(midZero.stars, 0);
  assert.ok(Math.abs(midZero.progressToNext - 0.5) < 1e-6);

  const max = getWantedProgress(400);
  assert.equal(max.stars, 5);
  assert.equal(max.nextThreshold, null);
  assert.equal(max.progressToNext, 1);
});

test('smart NPC AI dodges oncoming vehicles, waits at crosswalks, and flanks/intercepts', () => {
  // 1. Dodge speeding car approaching along +Z
  const dodge = computeSmartNpcSteer({
    npcX: 5.5,
    npcZ: 10,
    npcRadius: 0.48,
    npcSpeed: 3.5,
    archetype: 'bystander',
    aggro: false,
    flankSign: 1,
    sidewalkX: 11.4,
    patrolDir: 1,
    playerX: -10,
    playerZ: -40,
    playerVx: 0,
    playerVz: 0,
    wantedStars: 0,
    vehicles: [{ x: 5.2, z: 3, yaw: 0, speed: 18 }],
    colliders: [],
  });
  assert.equal(dodge.behavior, 'dodge');
  assert.ok(Math.abs(dodge.vx) > 3.5, 'NPC should leap sideways off lane');

  // 2. Bystander waits at curb before stepping into cross-street with moving traffic
  const wait = computeSmartNpcSteer({
    npcX: -8.5,
    npcZ: -6.0,
    npcRadius: 0.48,
    npcSpeed: 3.1,
    archetype: 'bystander',
    aggro: false,
    flankSign: 1,
    sidewalkX: -8.5,
    patrolDir: 1,
    playerX: -40,
    playerZ: 40,
    playerVx: 0,
    playerVz: 0,
    wantedStars: 0,
    vehicles: [{ x: -14, z: 0, yaw: Math.PI / 2, speed: 12 }],
    colliders: [],
  });
  assert.equal(wait.behavior, 'wait_crosswalk');
  assert.equal(wait.vx, 0);
  assert.equal(wait.vz, 0);

  // 3. Aggro officer flanks & predicts player movement
  const flank = computeSmartNpcSteer({
    npcX: -8,
    npcZ: 0,
    npcRadius: 0.48,
    npcSpeed: 6.4,
    archetype: 'officer',
    aggro: true,
    flankSign: 1,
    sidewalkX: -8.5,
    patrolDir: 1,
    playerX: -8,
    playerZ: 7,
    playerVx: 6,
    playerVz: 0,
    wantedStars: 1,
    vehicles: [],
    colliders: [],
  });
  assert.equal(flank.behavior, 'flank');
  assert.ok(Math.hypot(flank.vx, flank.vz) > 5.0);
});

test('weather system transitions smoothly between clear, overcast, and rainy states', () => {
  const weather = createInitialWeather('clear');
  const clearVis = sampleWeatherVisuals(weather);
  assert.equal(clearVis.rainIntensity, 0);
  assert.equal(clearVis.mistIntensity, 0);
  assert.ok(clearVis.sunVisibility === 1);

  // Manual cycle -> overcast
  const next1 = cycleWeather(weather, 1.0);
  assert.equal(next1, 'overcast');
  stepWeatherCycle(weather, 0.5);
  const midOvercast = sampleWeatherVisuals(weather);
  assert.ok(midOvercast.fogDensity > clearVis.fogDensity, 'fog thickens during overcast transition');
  assert.ok(midOvercast.mistIntensity > 0 && midOvercast.mistIntensity < 0.68);
  assert.equal(midOvercast.rainIntensity, 0);

  // Complete overcast transition
  stepWeatherCycle(weather, 0.6);
  assert.equal(weather.current, 'overcast');
  assert.equal(weather.target, 'overcast');

  // Auto-cycle triggers after holdTimer expires -> rainy
  stepWeatherCycle(weather, 20);
  assert.equal(weather.target, 'rainy');
  for (let i = 0; i < 10; i++) {
    stepWeatherCycle(weather, 0.5);
  }
  assert.equal(weather.current, 'rainy');
  const rainyVis = sampleWeatherVisuals(weather);
  assert.equal(rainyVis.rainIntensity, 1);
  assert.ok(rainyVis.roadRoughness < 0.3, 'rain makes asphalt wet and specular');

  // Cycle wraps back to clear
  const next3 = cycleWeather(weather, 1.0);
  assert.equal(next3, 'clear');
});

test('weapon inventory cycles through available weapons and tracks ammo accurately', () => {
  const inv = createInitialInventory();
  assert.equal(getActiveWeapon(inv).id, 'fists');
  assert.equal(getActiveWeapon(inv).ammo, null);
  assert.equal(consumeActiveAmmo(inv), true);

  assert.equal(cycleWeapon(inv, 1).id, 'bat');
  assert.equal(cycleWeapon(inv, 1).id, 'pistol');
  assert.equal(getActiveWeapon(inv).ammo, 36);
  assert.equal(consumeActiveAmmo(inv), true);
  assert.equal(getActiveWeapon(inv).ammo, 35);

  assert.equal(cycleWeapon(inv, 1).id, 'smg');
  assert.equal(getActiveWeapon(inv).ammo, 90);
  assert.equal(cycleWeapon(inv, 1).id, 'fists'); // wraps around

  // Select pistol and deplete ammo
  const pistol = selectWeaponByIndex(inv, 2);
  assert.equal(pistol.id, 'pistol');
  pistol.ammo = 1;
  assert.equal(consumeActiveAmmo(inv), true);
  assert.equal(pistol.ammo, 0);
  assert.equal(consumeActiveAmmo(inv), false);

  addAmmoToInventory(inv, 12, 30);
  assert.equal(pistol.ammo, 12);
});

test('hitting an NPC with a car or bike registers lethal impact and road NPC dialogs', () => {
  assert.equal(isPointOnRoad(2.0, 10), true);
  assert.equal(isPointOnRoad(-9.5, 10), false);

  // Car hitting NPC with front bumper at driving speed
  const carHit = checkVehicleHitNpc(0, 0, 0, 'car', 9.0, 0.4, 2.2, 0.48);
  assert.equal(carHit, true);
  assert.ok(computeVehicleRamDamage(9.0, 165) >= 165, 'car impact kills even heavy NPCs');

  // Bike hitting NPC at speed >= 2.6
  const bikeHit = checkVehicleHitNpc(2, 10, Math.PI, 'bike', 6.0, 2.1, 8.6, 0.48);
  assert.equal(bikeHit, true);
  assert.ok(computeVehicleRamDamage(6.0, 95) >= 95, 'bike impact kills NPCs');

  // Stationary vehicle does not kill
  assert.equal(checkVehicleHitNpc(0, 0, 0, 'car', 0.4, 0, 1.0, 0.48), false);

  // Road NPC dialogs return contextual speaker & line
  const dlgBike = pickNpcHitDialog('bystander', 'bike', true, 0);
  assert.equal(dlgBike.speaker, 'CITIZEN');
  assert.equal(dlgBike.tone, 'vehicle');
  assert.ok(dlgBike.text.toLowerCase().includes('bike'));

  const dlgPolice = pickNpcHitDialog('officer', 'car', true, 1);
  assert.equal(dlgPolice.speaker, 'LEONIDA PD');
  assert.equal(dlgPolice.tone, 'police');
  assert.ok(dlgPolice.text.length > 5);
});


