import * as THREE from 'three';

export interface ArticulatedCharacterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  forearmL: THREE.Group;
  armR: THREE.Group;
  forearmR: THREE.Group;
  legL: THREE.Group;
  shinL: THREE.Group;
  legR: THREE.Group;
  shinR: THREE.Group;
  punchTrailMesh: THREE.Mesh;
  telegraphRing: THREE.Mesh;
  contactShadow: THREE.Mesh;
  flashMaterials: THREE.MeshStandardMaterial[];
  baseEmissives: number[];
  beaconMesh?: THREE.Mesh;
  weaponMeshes?: {
    bat: THREE.Group;
    pistol: THREE.Group;
    smg: THREE.Group;
    muzzleFlash: THREE.Mesh;
  };
}

export interface CharacterPalette {
  shirt: number;
  undershirt: number;
  pants: number;
  skin: number;
  hair: number;
  shoes: number;
  accent: number;
  scale?: number;
  hasSunglasses?: boolean;
  isPolice?: boolean;
  isHeavy?: boolean;
}

const _sharedContactGeo = new THREE.CircleGeometry(0.65, 20);
_sharedContactGeo.rotateX(-Math.PI / 2);

const _sharedSwipeGeo = new THREE.TorusGeometry(0.55, 0.055, 6, 18, Math.PI * 0.72);
const _sharedRingGeo = new THREE.RingGeometry(0.9, 1.15, 24);
_sharedRingGeo.rotateX(-Math.PI / 2);

export function createCharacterRig(
  palette: CharacterPalette,
  contactShadowMap: THREE.Texture,
): ArticulatedCharacterRig {
  const s = palette.scale ?? 1.0;
  const root = new THREE.Group();

  // Soft grounded radial contact shadow at y = 0.02
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowMap,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(_sharedContactGeo, shadowMat);
  contactShadow.position.y = 0.02;
  contactShadow.scale.setScalar(s);
  root.add(contactShadow);

  // Enemy windup telegraph ring on ground
  const ringMat = new THREE.MeshBasicMaterial({
    color: palette.isHeavy ? 0xff2a85 : 0xffaa00,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const telegraphRing = new THREE.Mesh(_sharedRingGeo, ringMat);
  telegraphRing.position.y = 0.03;
  telegraphRing.visible = false;
  root.add(telegraphRing);

  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(s);
  root.add(bodyPivot);

  const flashMaterials: THREE.MeshStandardMaterial[] = [];
  const baseEmissives: number[] = [];
  const trackMat = (mat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => {
    flashMaterials.push(mat);
    baseEmissives.push(mat.emissive.getHex());
    return mat;
  };

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.skin, roughness: 0.72, metalness: 0.02 }),
  );
  const shirtMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.shirt, roughness: 0.65, metalness: 0.06 }),
  );
  const underMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.undershirt, roughness: 0.78, metalness: 0.0 }),
  );
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.pants, roughness: 0.82, metalness: 0.05 }),
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.hair, roughness: 0.6, metalness: 0.1 }),
  );
  const shoeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: palette.shoes, roughness: 0.35, metalness: 0.15 }),
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: palette.accent,
      roughness: 0.25,
      metalness: 0.45,
      emissive: palette.accent,
      emissiveIntensity: 0.15,
    }),
  );

  // Pelvis / Hips (bottom-center pivot: legs extend from y = 0.86 down to 0)
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.24), pantsMat);
  pelvis.position.y = 0.86;
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  // Belt buckle detail
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.26), accentMat);
  buckle.position.y = 0.91;
  bodyPivot.add(buckle);

  // Torso group pivoted at waist (y = 0.94)
  const torso = new THREE.Group();
  torso.position.y = 0.94;
  bodyPivot.add(torso);

  const chestW = palette.isHeavy ? 0.56 : 0.48;
  const chestD = palette.isHeavy ? 0.32 : 0.26;
  const chest = new THREE.Mesh(new THREE.BoxGeometry(chestW, 0.52, chestD), underMat);
  chest.position.y = 0.26;
  chest.castShadow = true;
  torso.add(chest);

  // Open Vice Jacket / Vest Panels (left + right + back) for crisp layered silhouette
  const jacketL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.54, chestD + 0.03), shirtMat);
  jacketL.position.set(chestW * 0.34, 0.26, 0);
  jacketL.castShadow = true;
  torso.add(jacketL);

  const jacketR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.54, chestD + 0.03), shirtMat);
  jacketR.position.set(-chestW * 0.34, 0.26, 0);
  jacketR.castShadow = true;
  torso.add(jacketR);

  const jacketBack = new THREE.Mesh(new THREE.BoxGeometry(chestW + 0.02, 0.54, 0.08), shirtMat);
  jacketBack.position.set(0, 0.26, -chestD * 0.42);
  torso.add(jacketBack);

  // Gold/Neon chain or Police badge
  const chestBadge = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.04), accentMat);
  chestBadge.position.set(palette.isPolice ? 0.13 : 0, 0.36, chestD * 0.54);
  torso.add(chestBadge);

  let beaconMesh: THREE.Mesh | undefined;
  if (palette.isPolice) {
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });
    beaconMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.1), beaconMat);
    beaconMesh.position.set(-0.18, 0.56, 0);
    torso.add(beaconMesh);
  }

  // Head group pivoted at neck (y = 0.55 relative to torso)
  const head = new THREE.Group();
  head.position.y = 0.55;
  torso.add(head);

  const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.28), skinMat);
  cranium.position.y = 0.15;
  cranium.castShadow = true;
  head.add(cranium);

  // Swept Vice hair or Police Cap
  const hairTop = new THREE.Mesh(
    new THREE.BoxGeometry(0.31, palette.isPolice ? 0.11 : 0.13, 0.32),
    hairMat,
  );
  hairTop.position.set(0, 0.31, palette.isPolice ? 0.02 : -0.02);
  head.add(hairTop);

  if (palette.isPolice) {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.14), accentMat);
    visor.position.set(0, 0.26, 0.18);
    head.add(visor);
  }

  if (palette.hasSunglasses !== false) {
    const shadesMat = new THREE.MeshStandardMaterial({
      color: 0x111118,
      roughness: 0.1,
      metalness: 0.9,
    });
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.065, 0.06), shadesMat);
    shades.position.set(0, 0.17, 0.145);
    head.add(shades);
  }

  // Articulated Arms (pivoted at shoulders)
  const makeArm = (side: 1 | -1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (chestW * 0.5 + 0.09), 0.47, 0);
    torso.add(shoulder);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.14), shirtMat);
    upper.position.y = -0.12;
    upper.castShadow = true;
    shoulder.add(upper);

    const forearm = new THREE.Group();
    forearm.position.y = -0.26;
    shoulder.add(forearm);

    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.12), skinMat);
    lower.position.y = -0.11;
    lower.castShadow = true;
    forearm.add(lower);

    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.14), skinMat);
    fist.position.y = -0.25;
    forearm.add(fist);

    return { shoulder, forearm };
  };

  const leftArm = makeArm(1);
  const rightArm = makeArm(-1);

  // Articulated Legs (pivoted at hips y = 0.84)
  const makeLeg = (side: 1 | -1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.12, 0.84, 0);
    bodyPivot.add(hip);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.4, 0.18), pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;
    hip.add(thigh);

    const shin = new THREE.Group();
    shin.position.y = -0.4;
    hip.add(shin);

    const calf = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.36, 0.16), pantsMat);
    calf.position.y = -0.18;
    calf.castShadow = true;
    shin.add(calf);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.26), shoeMat);
    shoe.position.set(0, -0.39, 0.04);
    shoe.castShadow = true;
    shin.add(shoe);

    return { hip, shin };
  };

  const leftLeg = makeLeg(1);
  const rightLeg = makeLeg(-1);

  // Punch swing arc trail mesh
  const trailMat = new THREE.MeshBasicMaterial({
    color: palette.accent,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const punchTrailMesh = new THREE.Mesh(_sharedSwipeGeo, trailMat);
  punchTrailMesh.position.set(0, 1.25, 0.55);
  punchTrailMesh.rotation.x = Math.PI / 2;
  punchTrailMesh.visible = false;
  bodyPivot.add(punchTrailMesh);

  // Held Weapon Mount attached to Right Forearm / Fist
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, -0.25, 0.04);
  rightArm.forearm.add(weaponMount);

  const gripMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.75, metalness: 0.2 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });
  const gunBodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.65 });
  const neonCyanMat = new THREE.MeshStandardMaterial({
    color: 0x00f5d4,
    emissive: 0x00f5d4,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });

  // 1. Neon Bat
  const batGroup = new THREE.Group();
  const batHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.28, 8), gripMat);
  batHandle.rotation.x = Math.PI / 2;
  batHandle.position.z = 0.08;
  const batBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.026, 0.54, 10), steelMat);
  batBarrel.rotation.x = Math.PI / 2;
  batBarrel.position.z = 0.44;
  const batRing = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.08, 10), neonCyanMat);
  batRing.rotation.x = Math.PI / 2;
  batRing.position.z = 0.64;
  batGroup.add(batHandle, batBarrel, batRing);
  batGroup.visible = false;

  // 2. 9mm Vice Pistol
  const pistolGroup = new THREE.Group();
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.07), gripMat);
  pGrip.position.set(0, -0.04, 0.03);
  pGrip.rotation.x = 0.16;
  const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.26), steelMat);
  pSlide.position.set(0, 0.04, 0.11);
  const pFrame = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 0.22), gunBodyMat);
  pFrame.position.set(0, 0.0, 0.09);
  pistolGroup.add(pGrip, pSlide, pFrame);
  pistolGroup.visible = false;

  // 3. Leonida SMG
  const smgGroup = new THREE.Group();
  const sBody = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.34), gunBodyMat);
  sBody.position.set(0, 0.03, 0.14);
  const sGrip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.065), gripMat);
  sGrip.position.set(0, -0.06, 0.04);
  const sMag = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.19, 0.055), gripMat);
  sMag.position.set(0, -0.1, 0.19);
  sMag.rotation.x = 0.12;
  const sBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 8), steelMat);
  sBarrel.rotation.x = Math.PI / 2;
  sBarrel.position.set(0, 0.035, 0.38);
  const sStripe = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.022, 0.24), neonCyanMat);
  sStripe.position.set(0, 0.06, 0.14);
  smgGroup.add(sBody, sGrip, sMag, sBarrel, sStripe);
  smgGroup.visible = false;

  // Muzzle Flash Burst
  const muzzleFlash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  );
  muzzleFlash.position.set(0, 0.04, 0.44);
  muzzleFlash.visible = false;

  weaponMount.add(batGroup, pistolGroup, smgGroup, muzzleFlash);

  return {
    root,
    bodyPivot,
    torso,
    head,
    armL: leftArm.shoulder,
    forearmL: leftArm.forearm,
    armR: rightArm.shoulder,
    forearmR: rightArm.forearm,
    legL: leftLeg.hip,
    shinL: leftLeg.shin,
    legR: rightLeg.hip,
    shinR: rightLeg.shin,
    punchTrailMesh,
    telegraphRing,
    contactShadow,
    flashMaterials,
    baseEmissives,
    beaconMesh,
    weaponMeshes: {
      bat: batGroup,
      pistol: pistolGroup,
      smg: smgGroup,
      muzzleFlash,
    },
  };
}

export function animateCharacterRig(
  rig: ArticulatedCharacterRig,
  params: {
    stridePhase: number;
    horizSpeed: number;
    isSprinting: boolean;
    isGrounded: boolean;
    vy: number;
    punchPhase: string;
    punchTimer: number;
    punchComboStep: number;
    squashX: number;
    squashY: number;
    elapsed: number;
    isKO?: boolean;
    koTimer?: number;
    enemyAttackPhase?: string;
    equippedWeapon?: 'fists' | 'bat' | 'pistol' | 'smg';
    gunRecoilTimer?: number;
  },
): void {
  const {
    stridePhase,
    horizSpeed,
    isSprinting,
    isGrounded,
    vy,
    punchPhase,
    punchComboStep,
    squashX,
    squashY,
    elapsed,
    isKO,
    koTimer,
    enemyAttackPhase,
    equippedWeapon = 'fists',
    gunRecoilTimer = 0,
  } = params;

  if (rig.weaponMeshes) {
    rig.weaponMeshes.bat.visible = !isKO && equippedWeapon === 'bat';
    rig.weaponMeshes.pistol.visible = !isKO && equippedWeapon === 'pistol';
    rig.weaponMeshes.smg.visible = !isKO && equippedWeapon === 'smg';
    rig.weaponMeshes.muzzleFlash.visible =
      !isKO &&
      (equippedWeapon === 'pistol' || equippedWeapon === 'smg') &&
      gunRecoilTimer > 0.14;
    if (rig.weaponMeshes.muzzleFlash.visible) {
      rig.weaponMeshes.muzzleFlash.position.z = equippedWeapon === 'smg' ? 0.5 : 0.28;
      rig.weaponMeshes.muzzleFlash.rotation.z = elapsed * 40;
    }
  }

  if (isKO) {
    const t = Math.min(1, (koTimer ?? 0) * 4.5);
    rig.bodyPivot.rotation.x = -t * (Math.PI * 0.48);
    rig.bodyPivot.position.y = t * 0.18;
    rig.punchTrailMesh.visible = false;
    rig.telegraphRing.visible = false;
    return;
  }

  rig.bodyPivot.rotation.x = 0;
  rig.bodyPivot.position.y = 0;
  rig.bodyPivot.scale.set(squashX, squashY, squashX);

  const speedNorm = Math.min(1, horizSpeed / 7.5);
  const sprintBlend = isSprinting ? 1 : 0;

  if (!isGrounded) {
    // Mid-air athletic jump pose
    const airTilt = THREE.MathUtils.clamp(-vy * 0.025, -0.22, 0.22);
    rig.torso.rotation.x = airTilt + 0.1;
    rig.torso.rotation.y = 0;
    rig.legL.rotation.x = -0.65;
    rig.shinL.rotation.x = 0.85;
    rig.legR.rotation.x = 0.35;
    rig.shinR.rotation.x = 0.45;
    rig.armL.rotation.x = -1.2;
    rig.armL.rotation.z = 0.45;
    rig.forearmL.rotation.x = -0.5;
    rig.armR.rotation.x = -0.9;
    rig.armR.rotation.z = -0.45;
    rig.forearmR.rotation.x = -0.5;
  } else if (speedNorm > 0.08) {
    // Distance-synced walk / sprint gait
    const legAmp = (0.58 + sprintBlend * 0.42) * speedNorm;
    const armAmp = (0.5 + sprintBlend * 0.55) * speedNorm;
    const strideSin = Math.sin(stridePhase);
    const strideCos = Math.cos(stridePhase);

    rig.legL.rotation.x = strideSin * legAmp;
    rig.legR.rotation.x = -strideSin * legAmp;
    rig.shinL.rotation.x = Math.max(0, -strideCos * (0.65 + sprintBlend * 0.45) * speedNorm);
    rig.shinR.rotation.x = Math.max(0, strideCos * (0.65 + sprintBlend * 0.45) * speedNorm);

    // Subtle vertical stride bob
    rig.bodyPivot.position.y = Math.abs(strideSin) * (0.045 + sprintBlend * 0.055) * speedNorm;

    rig.torso.rotation.x = (0.06 + sprintBlend * 0.24) * speedNorm;
    rig.torso.rotation.y = strideSin * 0.14 * speedNorm;
    rig.head.rotation.x = -rig.torso.rotation.x * 0.6;

    rig.armL.rotation.x = -strideSin * armAmp;
    rig.armR.rotation.x = strideSin * armAmp;
    rig.armL.rotation.z = 0.14;
    rig.armR.rotation.z = -0.14;
    rig.forearmL.rotation.x = -0.35 - sprintBlend * 0.85;
    rig.forearmR.rotation.x = -0.35 - sprintBlend * 0.85;
  } else {
    // Idle breathing & relaxed street stance
    const breath = Math.sin(elapsed * 2.4);
    rig.torso.rotation.x = breath * 0.025;
    rig.torso.rotation.y = Math.sin(elapsed * 1.1) * 0.04;
    rig.head.rotation.x = -breath * 0.02;
    rig.legL.rotation.x = 0;
    rig.legR.rotation.x = 0;
    rig.shinL.rotation.x = 0.04;
    rig.shinR.rotation.x = 0.04;
    rig.armL.rotation.x = 0.05 + breath * 0.03;
    rig.armR.rotation.x = 0.05 - breath * 0.03;
    rig.armL.rotation.z = 0.12;
    rig.armR.rotation.z = -0.12;
    rig.forearmL.rotation.x = -0.22;
    rig.forearmR.rotation.x = -0.22;
  }

  // Punch animation override (windup -> active -> recovery)
  if (punchPhase !== 'none') {
    const isLeft = punchComboStep === 0;
    const isUppercut = punchComboStep === 2;
    const punchArm = isLeft ? rig.armL : rig.armR;
    const punchForearm = isLeft ? rig.forearmL : rig.forearmR;
    const guardArm = isLeft ? rig.armR : rig.armL;
    const guardForearm = isLeft ? rig.forearmR : rig.forearmL;
    const sideSign = isLeft ? 1 : -1;

    if (punchPhase === 'windup') {
      rig.torso.rotation.y = sideSign * 0.45;
      rig.torso.rotation.x = isUppercut ? 0.25 : -0.08;
      punchArm.rotation.x = isUppercut ? 0.55 : 0.4;
      punchForearm.rotation.x = -1.35;
      guardArm.rotation.x = -0.95;
      guardForearm.rotation.x = -1.25;
      rig.punchTrailMesh.visible = false;
    } else if (punchPhase === 'active') {
      rig.torso.rotation.y = -sideSign * 0.58;
      rig.torso.rotation.x = isUppercut ? -0.12 : 0.22;
      punchArm.rotation.x = isUppercut ? -2.2 : -1.58;
      punchArm.rotation.z = 0;
      punchForearm.rotation.x = -0.05;
      guardArm.rotation.x = -0.85;
      guardForearm.rotation.x = -1.3;

      rig.punchTrailMesh.visible = true;
      rig.punchTrailMesh.rotation.z = isUppercut ? Math.PI * 0.5 : isLeft ? 0.2 : -0.2;
      rig.punchTrailMesh.scale.setScalar(isUppercut ? 1.3 : 1.0);
      (rig.punchTrailMesh.material as THREE.MeshBasicMaterial).opacity = 0.85;
    } else {
      // recovery
      rig.torso.rotation.y = -sideSign * 0.18;
      punchArm.rotation.x = -0.85;
      punchForearm.rotation.x = -0.75;
      rig.punchTrailMesh.visible = false;
    }
  } else if (enemyAttackPhase === 'windup') {
    // Enemy visible telegraph raise
    rig.armR.rotation.x = -2.4;
    rig.forearmR.rotation.x = -0.5;
    rig.torso.rotation.x = -0.15;
    rig.telegraphRing.visible = true;
    const pulse = 0.92 + Math.sin(elapsed * 22) * 0.08;
    rig.telegraphRing.scale.setScalar(pulse);
    (rig.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0.78;
    rig.punchTrailMesh.visible = false;
  } else if (enemyAttackPhase === 'active') {
    rig.armR.rotation.x = -1.55;
    rig.forearmR.rotation.x = -0.05;
    rig.torso.rotation.x = 0.25;
    rig.telegraphRing.visible = false;
    rig.punchTrailMesh.visible = true;
    (rig.punchTrailMesh.material as THREE.MeshBasicMaterial).opacity = 0.65;
  } else if (equippedWeapon === 'pistol' || equippedWeapon === 'smg') {
    const firingNow = gunRecoilTimer > 0;
    const recoilKick = Math.min(1, gunRecoilTimer * 6) * 0.22;
    rig.armR.rotation.x = (firingNow ? -1.52 : -0.95) - recoilKick;
    rig.armR.rotation.z = -0.05;
    rig.forearmR.rotation.x = firingNow ? -0.06 : -0.35;
    if (equippedWeapon === 'smg') {
      rig.armL.rotation.x = firingNow ? -1.32 : -0.78;
      rig.armL.rotation.z = 0.28;
      rig.forearmL.rotation.x = -0.55;
    }
    rig.punchTrailMesh.visible = false;
    rig.telegraphRing.visible = false;
  } else {
    rig.punchTrailMesh.visible = false;
    rig.telegraphRing.visible = false;
  }
}

export interface VehicleRig {
  root: THREE.Group;
  leanPivot: THREE.Group;
  wheels: THREE.Group[];
  steerPivots: THREE.Group[];
  bodyMesh: THREE.Mesh;
  riderGroup?: THREE.Group;
}

export function createSportsCar(
  colorHex: number,
  contactShadowMap: THREE.Texture,
): VehicleRig {
  const root = new THREE.Group();
  const leanPivot = new THREE.Group();
  root.add(leanPivot);

  // Contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 5.1),
    new THREE.MeshBasicMaterial({
      map: contactShadowMap,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  // Sculpted lower chassis profile (y = 0.22..0.82) leaving full open space for visible glass cabin!
  const shape = new THREE.Shape();
  shape.moveTo(-2.15, 0.22);
  shape.lineTo(-2.12, 0.72);
  shape.lineTo(-1.45, 0.84);
  shape.lineTo(1.25, 0.82);
  shape.lineTo(2.15, 0.6);
  shape.lineTo(2.18, 0.22);
  shape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  bodyGeo.translate(0, 0, -0.86);
  bodyGeo.rotateY(-Math.PI / 2); // Align sculpted hood (+X) forward along +Z

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.72,
    roughness: 0.24,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  leanPivot.add(bodyMesh);

  // Matte carbon trim, pillars, interior & seats
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x161620,
    roughness: 0.82,
    metalness: 0.22,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.7,
    metalness: 0.15,
  });

  // Visible Cabin Interior (seats, headrests, dashboard) seen through translucent glass!
  const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.1, 1.65), interiorMat);
  cabinFloor.position.set(0, 0.84, 0.05);
  leanPivot.add(cabinFloor);

  for (const sx of [-0.36, 0.36]) {
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.14), interiorMat);
    seatBack.position.set(sx, 1.01, -0.18);
    seatBack.rotation.x = -0.18;
    leanPivot.add(seatBack);
  }
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.18, 0.32), trimMat);
  dash.position.set(0, 0.94, 0.56);
  leanPivot.add(dash);

  // Glossy Translucent Sky-Tinted Car Glasses (Front Windshield, Rear Glass, Side Windows)
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 0.22,
    metalness: 0.28,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.68,
    side: THREE.DoubleSide,
  });

  // Front sloped windshield
  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.04, 0.78), glassMat);
  frontGlass.position.set(0, 1.06, 0.62);
  frontGlass.rotation.x = 0.56;
  leanPivot.add(frontGlass);

  // Rear sloped fastback window (highly visible from chase camera!)
  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.04, 0.95), glassMat);
  rearGlass.position.set(0, 1.06, -0.68);
  rearGlass.rotation.x = -0.44;
  leanPivot.add(rearGlass);

  // Left & Right Side Door Glass Panes
  const sideGlassGeo = new THREE.BoxGeometry(0.04, 0.34, 1.38);
  const sideGlassL = new THREE.Mesh(sideGlassGeo, glassMat);
  sideGlassL.position.set(0.73, 1.04, -0.02);
  const sideGlassR = sideGlassL.clone();
  sideGlassR.position.x = -0.73;
  leanPivot.add(sideGlassL, sideGlassR);

  // Painted Roof Cap + Matte Black A/B/C Pillars framing the glass cleanly
  const roofPanel = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.07, 1.05), paintMat);
  roofPanel.position.set(0, 1.25, -0.02);
  leanPivot.add(roofPanel);

  const pillarGeo = new THREE.BoxGeometry(0.08, 0.42, 0.08);
  const pillarSpots: [number, number, number, number][] = [
    [0.72, 1.05, 0.52, -0.52],
    [-0.72, 1.05, 0.52, -0.52],
    [0.72, 1.05, -0.05, 0],
    [-0.72, 1.05, -0.05, 0],
    [0.72, 1.05, -0.62, 0.45],
    [-0.72, 1.05, -0.62, 0.45],
  ];
  for (const [px, py, pz, rx] of pillarSpots) {
    const pil = new THREE.Mesh(pillarGeo, trimMat);
    pil.position.set(px, py, pz);
    pil.rotation.x = rx;
    leanPivot.add(pil);
  }

  // Matte carbon splitter, side skirts, front air-intake grille
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.14, 4.35), trimMat);
  skirt.position.set(0, 0.26, 0);
  leanPivot.add(skirt);

  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.18, 0.1), trimMat);
  frontGrille.position.set(0, 0.36, 2.25);
  leanPivot.add(frontGrille);

  // Aerodynamic Side Mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.22, 0.1, 0.16);
  const mirrorL = new THREE.Mesh(mirrorGeo, paintMat);
  mirrorL.position.set(0.96, 0.88, 0.52);
  const mirrorR = mirrorL.clone();
  mirrorR.position.x = -0.96;
  leanPivot.add(mirrorL, mirrorR);

  // Rear GT Spoiler Wing + Struts
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.06, 0.34), trimMat);
  wing.position.set(0, 1.08, -1.94);
  leanPivot.add(wing);

  const strutGeo = new THREE.BoxGeometry(0.06, 0.26, 0.2);
  const strutL = new THREE.Mesh(strutGeo, trimMat);
  strutL.position.set(0.45, 0.94, -1.94);
  const strutR = strutL.clone();
  strutR.position.x = -0.45;
  leanPivot.add(strutL, strutR);

  // Twin Chrome Exhaust Tips (-Z)
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.16, metalness: 0.94 });
  const exGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.2, 10);
  exGeo.rotateX(Math.PI / 2);
  const exL = new THREE.Mesh(exGeo, chromeMat);
  exL.position.set(0.44, 0.32, -2.25);
  const exR = exL.clone();
  exR.position.x = -0.44;
  leanPivot.add(exL, exR);

  // Twin Glowing Headlights (+Z)
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff7d6,
    emissive: 0xffe4a0,
    emissiveIntensity: 2.2,
    roughness: 0.1,
  });
  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.1), headMat);
  hlL.position.set(0.64, 0.53, 2.24);
  const hlR = hlL.clone();
  hlR.position.x = -0.64;
  leanPivot.add(hlL, hlR);

  // Neon Tail Light Bezel + Twin Crimson Tail Lights (-Z)
  const tailHousing = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.16, 0.09), trimMat);
  tailHousing.position.set(0, 0.62, -2.23);
  leanPivot.add(tailHousing);

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff1e38,
    emissive: 0xff0028,
    emissiveIntensity: 3.2,
    roughness: 0.1,
  });
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.09, 0.11), tailMat);
  tailBar.position.set(0, 0.62, -2.25);
  leanPivot.add(tailBar);

  // 4 Composite Wheels (Tire + Chrome Rim)
  const tireGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.28, 12);
  rimGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16161c, roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.92 });

  const wheelPositions: [number, number, number, boolean][] = [
    [0.92, 0.36, 1.38, true],
    [-0.92, 0.36, 1.38, true],
    [0.92, 0.36, -1.35, false],
    [-0.92, 0.36, -1.35, false],
  ];

  const wheels: THREE.Group[] = [];
  const steerPivots: THREE.Group[] = [];

  for (const [wx, wy, wz, isFront] of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    const wheel = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    wheel.add(tire, rim);
    pivot.add(wheel);
    leanPivot.add(pivot);
    wheels.push(wheel);
    if (isFront) steerPivots.push(pivot);
  }

  return { root, leanPivot, wheels, steerPivots, bodyMesh };
}

export function createMotorcycle(
  colorHex: number,
  contactShadowMap: THREE.Texture,
  hasRider = true,
): VehicleRig {
  const root = new THREE.Group();
  const leanPivot = new THREE.Group();
  root.add(leanPivot);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 2.55),
    new THREE.MeshBasicMaterial({
      map: contactShadowMap,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 0.95,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.82 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.9 });

  // Main Chassis Engine + Fairing + Fuel Tank
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.72), frameMat);
  engineBlock.position.set(0, 0.48, 0.02);
  leanPivot.add(engineBlock);

  const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.88), paintMat);
  bodyMesh.position.set(0, 0.78, 0.16);
  bodyMesh.castShadow = true;
  leanPivot.add(bodyMesh);

  // Translucent Sportbike Windscreen (visible glass!)
  const screenMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 0.2,
    transparent: true,
    opacity: 0.72,
    roughness: 0.05,
    side: THREE.DoubleSide,
  });
  const windscreen = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.04), screenMat);
  windscreen.position.set(0, 1.02, 0.68);
  windscreen.rotation.x = -0.58;
  leanPivot.add(windscreen);

  // Seat & Rear Cowl
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.68), tireMat);
  seat.position.set(0, 0.84, -0.34);
  leanPivot.add(seat);

  const tailCowl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.44), paintMat);
  tailCowl.position.set(0, 0.88, -0.78);
  tailCowl.rotation.x = 0.16;
  leanPivot.add(tailCowl);

  // Chrome Exhaust Pipe
  const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.78, 8), rimMat);
  ex.rotation.x = Math.PI / 2 - 0.12;
  ex.position.set(0.22, 0.38, -0.56);
  leanPivot.add(ex);

  // Headlight (+Z) & Neon Tail Light (-Z)
  const headLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.14, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xfff7d6, emissive: 0xffe4a0, emissiveIntensity: 2.2 }),
  );
  headLight.position.set(0, 0.78, 0.64);
  leanPivot.add(headLight);

  const tailLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.08, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xff2a6d, emissive: 0xff2a6d, emissiveIntensity: 2.4 }),
  );
  tailLight.position.set(0, 0.9, -1.01);
  leanPivot.add(tailLight);

  // Wheels + Front Steering Fork & Handlebars
  const tireGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.16, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.18, 12);
  rimGeo.rotateZ(Math.PI / 2);

  const frontPivot = new THREE.Group();
  frontPivot.position.set(0, 0.33, 0.78);
  const frontWheel = new THREE.Group();
  frontWheel.add(new THREE.Mesh(tireGeo, tireMat), new THREE.Mesh(rimGeo, rimMat));
  frontPivot.add(frontWheel);

  // Fork tubes + handlebars attached to steering pivot
  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.68, 8), rimMat);
  fork.position.set(0, 0.32, -0.08);
  fork.rotation.x = -0.3;
  frontPivot.add(fork);

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.68, 8), frameMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.62, -0.18);
  frontPivot.add(bar);
  leanPivot.add(frontPivot);

  const rearPivot = new THREE.Group();
  rearPivot.position.set(0, 0.33, -0.78);
  const rearWheel = new THREE.Group();
  rearWheel.add(new THREE.Mesh(tireGeo, tireMat), new THREE.Mesh(rimGeo, rimMat));
  rearPivot.add(rearWheel);
  leanPivot.add(rearPivot);

  // Seated Street Rider (visible when cruising or ridden!)
  const riderGroup = new THREE.Group();
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 });
  const helmetMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.4,
    roughness: 0.15,
    clearcoat: 1.0,
  });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.24), jacketMat);
  torso.position.set(0, 1.15, -0.22);
  torso.rotation.x = 0.42;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), helmetMat);
  helmet.position.set(0, 1.46, -0.05);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.12), screenMat);
  visor.position.set(0, 1.46, 0.08);
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.28), frameMat);
  legs.position.set(0, 0.78, -0.22);
  riderGroup.add(torso, helmet, visor, legs);
  riderGroup.visible = hasRider;
  leanPivot.add(riderGroup);

  return {
    root,
    leanPivot,
    wheels: [frontWheel, rearWheel],
    steerPivots: [frontPivot],
    bodyMesh,
    riderGroup,
  };
}

export type BuildingKind = 'artdeco' | 'skyscraper' | 'condo';

export interface BuildingSpec {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  kind: BuildingKind;
  wallColor: number;
  trimColor: number;
  neonColor: number;
  name: string;
}

export interface BuildingTextures {
  stuccoBump: THREE.Texture;
  facadeGlassMap: THREE.Texture;
  masonryMap: THREE.Texture;
}

export function createArtDecoBuilding(
  spec: BuildingSpec,
  textures: BuildingTextures,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(spec.x, 0, spec.z);

  const podiumH = 4.4;
  const upperH = Math.max(8, spec.h - podiumH);

  // Dark granite / slate lobby podium base
  const podiumMat = new THREE.MeshStandardMaterial({
    color: 0x262936,
    roughness: 0.55,
    metalness: 0.25,
    bumpMap: textures.stuccoBump,
    bumpScale: 0.025,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: spec.trimColor,
    roughness: 0.42,
    metalness: 0.22,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.3,
    metalness: 0.78,
  });

  const neonMat = new THREE.MeshStandardMaterial({
    color: spec.neonColor,
    emissive: spec.neonColor,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  // 1. Ground-floor Lobby Podium + Warm Recessed Storefront Windows (East & West sides)
  const podiumMesh = new THREE.Mesh(
    new THREE.BoxGeometry(spec.w + 0.4, podiumH, spec.d + 0.4),
    podiumMat,
  );
  podiumMesh.position.y = podiumH / 2;
  podiumMesh.castShadow = true;
  podiumMesh.receiveShadow = true;
  group.add(podiumMesh);

  const shopGlassMat = new THREE.MeshStandardMaterial({
    color: 0x142638,
    emissive: 0xd97736,
    emissiveIntensity: 0.18,
    roughness: 0.1,
    metalness: 0.88,
  });
  const bayCount = Math.max(2, Math.floor((spec.d - 4) / 5.2));
  const baySpan = (spec.d - 3.6) / bayCount;
  const shopGeo = new THREE.BoxGeometry(spec.w + 0.52, 2.7, baySpan * 0.72);
  const mullionGeo = new THREE.BoxGeometry(spec.w + 0.62, 2.74, 0.16);
  for (let b = 0; b < bayCount; b++) {
    const bz = -((bayCount - 1) * baySpan) / 2 + b * baySpan;
    const shopBay = new THREE.Mesh(shopGeo, shopGlassMat);
    shopBay.position.set(0, 2.05, bz);
    group.add(shopBay);

    const mullion = new THREE.Mesh(mullionGeo, metalMat);
    mullion.position.set(0, 2.05, bz);
    group.add(mullion);
  }

  // Podium cornice ledge + street-facing entrance canopy
  const podiumCornice = new THREE.Mesh(
    new THREE.BoxGeometry(spec.w + 1.1, 0.42, spec.d + 1.1),
    trimMat,
  );
  podiumCornice.position.y = podiumH + 0.15;
  group.add(podiumCornice);

  const awningSide = spec.x < -38 && spec.x > -62 ? -1 : 1; // Face nearest avenue
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.22, spec.d * 0.58),
    metalMat,
  );
  awning.position.set(awningSide * (spec.w * 0.5 + 1.05), 3.4, 0);
  awning.castShadow = true;
  group.add(awning);

  const awningNeon = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.12, spec.d * 0.58),
    neonMat,
  );
  awningNeon.position.set(awningSide * (spec.w * 0.5 + 2.08), 3.4, 0);
  group.add(awningNeon);

  // 2. Main Architectural Tower Body
  const isSkyscraper = spec.kind === 'skyscraper';
  const upperMat = isSkyscraper
    ? new THREE.MeshStandardMaterial({
        color: spec.wallColor,
        map: textures.facadeGlassMap,
        roughness: 0.18,
        metalness: 0.72,
      })
    : new THREE.MeshStandardMaterial({
        color: spec.wallColor,
        map: textures.masonryMap,
        bumpMap: textures.stuccoBump,
        bumpScale: 0.035,
        roughness: 0.68,
        metalness: 0.08,
      });

  const towerMesh = new THREE.Mesh(
    new THREE.BoxGeometry(spec.w, upperH, spec.d),
    upperMat,
  );
  towerMesh.position.y = podiumH + upperH / 2;
  towerMesh.castShadow = true;
  towerMesh.receiveShadow = true;
  group.add(towerMesh);

  // 3. Structural Corner Pilasters for crisp real-world depth
  const pilasterGeo = new THREE.BoxGeometry(0.85, upperH + 0.4, 0.85);
  const corners: [number, number][] = [
    [-spec.w * 0.5, -spec.d * 0.5],
    [spec.w * 0.5, -spec.d * 0.5],
    [-spec.w * 0.5, spec.d * 0.5],
    [spec.w * 0.5, spec.d * 0.5],
  ];
  for (const [cx, cz] of corners) {
    const pil = new THREE.Mesh(pilasterGeo, trimMat);
    pil.position.set(cx, podiumH + upperH / 2, cz);
    group.add(pil);
  }

  // 4. Facade Details: Curtain-Wall Floor Bands (skyscrapers) OR Projecting Balconies + Windows (condo/artdeco)
  if (isSkyscraper) {
    // Upper stepped glass crown setback
    const setbackH = Math.max(5.5, spec.h * 0.22);
    const setback = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w * 0.76, setbackH, spec.d * 0.76),
      upperMat,
    );
    setback.position.y = spec.h + setbackH / 2;
    setback.castShadow = true;
    group.add(setback);

    const roofBorder = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w * 0.78, 0.35, spec.d * 0.78),
      neonMat,
    );
    roofBorder.position.y = spec.h + setbackH + 0.1;
    group.add(roofBorder);

    // Tall communication spire
    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.24, 9.5, 8),
      metalMat,
    );
    spire.position.y = spec.h + setbackH + 4.75;
    group.add(spire);
  } else {
    // Art Deco / Coastal Condo projecting floor balconies + recessed lit window rows
    const floors = Math.max(2, Math.floor((upperH - 1.5) / 3.4));
    const balconyGeo = new THREE.BoxGeometry(spec.w + 1.5, 0.24, spec.d * 0.74);
    const railGeo = new THREE.BoxGeometry(spec.w + 1.56, 0.36, spec.d * 0.75);
    const winMat = new THREE.MeshStandardMaterial({
      color: 0x162d42,
      emissive: 0xe68a45,
      emissiveIntensity: 0.22,
      roughness: 0.1,
      metalness: 0.88,
    });
    const cols = Math.max(2, Math.floor((spec.d - 4) / 3.6));
    const winGeo = new THREE.BoxGeometry(spec.w + 0.14, 1.55, 1.45);
    const frameGeo = new THREE.BoxGeometry(spec.w + 0.1, 1.72, 1.62);

    const colsNS = Math.max(2, Math.floor((spec.w - 4) / 4.0));
    const winGeoNS = new THREE.BoxGeometry(1.55, 1.55, spec.d + 0.14);
    const frameGeoNS = new THREE.BoxGeometry(1.72, 1.72, spec.d + 0.1);

    for (let f = 0; f < floors; f++) {
      const wy = podiumH + 2.2 + f * 3.4;
      // Balcony slab & guardrail on condo/hotel floors
      if (spec.kind === 'condo' || f % 2 === 1) {
        const slab = new THREE.Mesh(balconyGeo, trimMat);
        slab.position.set(0, wy - 0.95, 0);
        group.add(slab);

        const rail = new THREE.Mesh(railGeo, metalMat);
        rail.position.set(0, wy - 0.65, 0);
        group.add(rail);
      }
      for (let c = 0; c < cols; c++) {
        const wz = -((cols - 1) * 3.3) / 2 + c * 3.3;
        const frame = new THREE.Mesh(frameGeo, metalMat);
        frame.position.set(0, wy, wz);
        const win = new THREE.Mesh(winGeo, winMat);
        win.position.set(0, wy, wz);
        group.add(frame, win);
      }
      for (let cx = 0; cx < colsNS; cx++) {
        const wx = -((colsNS - 1) * 3.6) / 2 + cx * 3.6;
        const frameNS = new THREE.Mesh(frameGeoNS, metalMat);
        frameNS.position.set(wx, wy, 0);
        const winNS = new THREE.Mesh(winGeoNS, winMat);
        winNS.position.set(wx, wy, 0);
        group.add(frameNS, winNS);
      }
    }

    // Stepped Art Deco Rooftop Crown + Mechanical HVAC Penthouse
    const crownH = 2.0;
    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w + 0.55, 0.55, spec.d + 0.55),
      trimMat,
    );
    crown.position.y = spec.h + 0.25;
    group.add(crown);

    const penthouse = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w * 0.52, crownH, spec.d * 0.48),
      podiumMat,
    );
    penthouse.position.set(-spec.w * 0.12, spec.h + crownH / 2 + 0.4, 0);
    group.add(penthouse);

    const hvac = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.3, 2.2),
      metalMat,
    );
    hvac.position.set(spec.w * 0.22, spec.h + 0.9, spec.d * 0.18);
    group.add(hvac);

    // Crisp Horizontal Neon Cornice Strip along avenue-facing roofline
    const roofNeon = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.22, spec.d + 0.18),
      neonMat,
    );
    roofNeon.position.set(awningSide * (spec.w * 0.5 + 0.22), spec.h + 0.25, 0);
    group.add(roofNeon);
  }

  return group;
}

export function createStreetPropMesh(
  kind: 'crate' | 'hydrant',
  contactShadowMap: THREE.Texture,
): { group: THREE.Group; flashMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 14),
    new THREE.MeshBasicMaterial({
      map: contactShadowMap,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  if (kind === 'crate') {
    const flashMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.78,
      metalness: 0.08,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0x00f5d4,
      emissive: 0x00f5d4,
      emissiveIntensity: 0.5,
      roughness: 0.35,
      metalness: 0.5,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.95), flashMat);
    box.position.y = 0.48;
    box.castShadow = true;
    const strap = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 1.0), bandMat);
    strap.position.y = 0.48;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.1, 0.82), bandMat);
    lid.position.y = 0.98;
    group.add(box, strap, lid);
    return { group, flashMat };
  }

  // Fire Hydrant (3+ composite parts)
  const flashMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.38,
    metalness: 0.45,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.85,
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.16, 12), capMat);
  base.position.y = 0.08;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.68, 12), flashMat);
  stem.position.y = 0.46;
  stem.castShadow = true;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 8), flashMat);
  dome.position.y = 0.8;
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.54, 10), capMat);
  nozzle.rotation.z = Math.PI / 2;
  nozzle.position.y = 0.6;
  group.add(base, stem, dome, nozzle);
  return { group, flashMat };
}

export function createPalmCrownGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const frondCount = 7;

  for (let f = 0; f < frondCount; f++) {
    const yaw = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.15;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const segs = 5;
    const length = 2.45;
    const droop = 0.95;

    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const r0 = t0 * length;
      const r1 = t1 * length;
      const y0 = Math.sin(t0 * Math.PI * 0.65) * 0.45 - t0 * t0 * droop;
      const y1 = Math.sin(t1 * Math.PI * 0.65) * 0.45 - t1 * t1 * droop;
      const w0 = Math.sin(t0 * Math.PI * 0.85 + 0.25) * 0.34;
      const w1 = Math.sin(t1 * Math.PI * 0.85 + 0.25) * 0.34;

      // Local right vector perpendicular to frond direction
      const rx = -sinY;
      const rz = cosY;

      const p0L = [cosY * r0 - rx * w0, y0, sinY * r0 - rz * w0];
      const p0R = [cosY * r0 + rx * w0, y0, sinY * r0 + rz * w0];
      const p1L = [cosY * r1 - rx * w1, y1, sinY * r1 - rz * w1];
      const p1R = [cosY * r1 + rx * w1, y1, sinY * r1 + rz * w1];

      // Two triangles per frond segment (double-sided visual via top & bottom or DoubleSide mat)
      positions.push(
        ...p0L, ...p1L, ...p1R,
        ...p0L, ...p1R, ...p0R,
      );
      for (let k = 0; k < 6; k++) {
        normals.push(0, 1, 0);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.computeVertexNormals();
  return geo;
}
