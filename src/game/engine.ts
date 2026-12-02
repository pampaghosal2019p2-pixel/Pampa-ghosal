import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { audioEngine } from './audio';
import {
  animateCharacterRig,
  createArtDecoBuilding,
  createCharacterRig,
  createMotorcycle,
  createPalmCrownGeometry,
  createSportsCar,
  createStreetPropMesh,
  type ArticulatedCharacterRig,
  type BuildingSpec,
  type VehicleRig,
} from './models';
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
  CROSS_STREET_ZS,
  cycleWeapon,
  cycleWeather,
  getActiveWeapon,
  getDistrictName,
  groundHeightAt,
  isPointOnRoad,
  lerpAngle,
  nearestSidewalkX,
  normalizeAngle,
  pickNpcHitDialog,
  resolveCircleBuildingCollisions,
  sampleWeatherVisuals,
  selectWeaponByIndex,
  stepPlayerMovement,
  stepWeatherCycle,
  WEAPON_DEFS,
  WORLD_LIMITS,
  type InventoryState,
  type WeatherCycleState,
} from './rules';
import { createProceduralTextures } from './textures';
import type {
  BuildingCollider,
  EnemyArchetype,
  EnemyState,
  GamePhase,
  HudSnapshot,
  InputState,
  JoystickVector,
  NpcDialogBubble,
  PickupState,
  PlayerState,
  PropState,
  RadarBlip,
  RunStats,
  VehicleState,
} from './types';

// Pre-allocated scratch objects for zero-GC 60fps loop
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _raycaster = new THREE.Raycaster();

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
  gravity: number;
}

const MAX_PARTICLES = 180;
const MAX_RAIN = 320;
const MAX_MIST = 36;
const MAX_TRACERS = 16;

interface TracerSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  length: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface NpcDialogEntry {
  id: string;
  speaker: string;
  text: string;
  tone: 'vehicle' | 'weapon' | 'police';
  x: number;
  y: number;
  z: number;
  ttl: number;
}

interface RainDropSlot {
  x: number;
  y: number;
  z: number;
  speed: number;
  len: number;
}

interface MistPuffSlot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  sx: number;
  sy: number;
  sz: number;
  phase: number;
}

const BUILDING_SPECS: BuildingSpec[] = [
  // 1. Ocean Drive Blvd West Frontage (x = -21, pastel Art Deco & coastal condos)
  { id: 'od_n4', x: -21, z: -340, w: 18, d: 38, h: 18, kind: 'artdeco', wallColor: 0xfde2e4, trimColor: 0xf8fafc, neonColor: 0x00f5d4, name: 'NORTH PALM INN' },
  { id: 'od_n3', x: -21, z: -262, w: 19, d: 40, h: 16, kind: 'artdeco', wallColor: 0xcffafe, trimColor: 0xf8fafc, neonColor: 0xff2a85, name: 'NORTH BEACH HOTEL' },
  { id: 'od_n2', x: -21, z: -187, w: 19, d: 40, h: 28, kind: 'condo', wallColor: 0xe0f2fe, trimColor: 0xfef3c7, neonColor: 0x00f5d4, name: 'OCEANAIRE RESIDENCES' },
  { id: 'od_n1', x: -21, z: -112, w: 18, d: 40, h: 15, kind: 'artdeco', wallColor: 0xfde2e4, trimColor: 0xf8fafc, neonColor: 0xff2a85, name: 'THE DELANO PALMS' },
  { id: 'od_c1', x: -21, z: -37, w: 20, d: 42, h: 14, kind: 'artdeco', wallColor: 0xcffafe, trimColor: 0xfef3c7, neonColor: 0x00f5d4, name: 'COLONNADE HOTEL' },
  { id: 'od_c2', x: -21, z: 44, w: 19, d: 34, h: 16, kind: 'artdeco', wallColor: 0xfed7aa, trimColor: 0xffffff, neonColor: 0xff5e7e, name: 'CLEVELANDER 86' },
  { id: 'od_s1', x: -21, z: 112, w: 20, d: 40, h: 26, kind: 'condo', wallColor: 0xe9d5ff, trimColor: 0xfef9c3, neonColor: 0x38bdf8, name: 'LEONIDA TERRACE' },
  { id: 'od_s2', x: -21, z: 187, w: 19, d: 38, h: 15, kind: 'artdeco', wallColor: 0xfef3c7, trimColor: 0xf8fafc, neonColor: 0xfbbf24, name: 'STARLIGHT MOTEL' },
  { id: 'od_s3', x: -21, z: 262, w: 18, d: 40, h: 30, kind: 'condo', wallColor: 0xdbeafe, trimColor: 0xffffff, neonColor: 0x00f5d4, name: 'SOUTH POINT MARINA' },
  { id: 'od_s4', x: -21, z: 340, w: 19, d: 38, h: 22, kind: 'condo', wallColor: 0xfbcfe8, trimColor: 0xffffff, neonColor: 0xff2a85, name: 'KEY BISCAYNE SUITES' },

  // 2. Mid-Block Biscayne East Frontage (x = -41, towering glass & condo skyline)
  { id: 'mb_n3', x: -41, z: -262, w: 16, d: 40, h: 48, kind: 'condo', wallColor: 0xbae6fd, trimColor: 0xf8fafc, neonColor: 0xff2a85, name: 'SURF BAY TOWER' },
  { id: 'mb_n2', x: -41, z: -187, w: 16, d: 40, h: 56, kind: 'skyscraper', wallColor: 0x93c5fd, trimColor: 0xe2e8f0, neonColor: 0x38bdf8, name: 'BISCAYNE PLAZA' },
  { id: 'mb_n1', x: -41, z: -112, w: 16, d: 40, h: 46, kind: 'condo', wallColor: 0xf1f5f9, trimColor: 0xcbd5e1, neonColor: 0xff2a85, name: 'BAYFRONT SUITES' },
  { id: 'mb_c1', x: -41, z: -37, w: 16, d: 42, h: 64, kind: 'skyscraper', wallColor: 0xa5f3fc, trimColor: 0xf8fafc, neonColor: 0x00f5d4, name: 'PALM FINANCIAL TOWER' },
  { id: 'mb_c2', x: -41, z: 37, w: 16, d: 40, h: 54, kind: 'skyscraper', wallColor: 0xc4b5fd, trimColor: 0xf1f5f9, neonColor: 0xff2a85, name: 'VICE MEDIA CENTER' },
  { id: 'mb_s1', x: -41, z: 112, w: 16, d: 40, h: 44, kind: 'condo', wallColor: 0xe2e8f0, trimColor: 0xfef3c7, neonColor: 0xfbbf24, name: 'MIAMI BAY CONDOS' },
  { id: 'mb_s2', x: -41, z: 187, w: 16, d: 40, h: 58, kind: 'skyscraper', wallColor: 0x7dd3fc, trimColor: 0xe2e8f0, neonColor: 0x38bdf8, name: 'ATLANTIC TRADE' },
  { id: 'mb_s3', x: -41, z: 262, w: 16, d: 40, h: 52, kind: 'skyscraper', wallColor: 0xa78bfa, trimColor: 0xf8fafc, neonColor: 0x00f5d4, name: 'HARBOR EXCHANGE' },

  // 3. Biscayne Midtown West Frontage (x = -83, central downtown high-rises)
  { id: 'wm_n3', x: -83, z: -262, w: 20, d: 40, h: 62, kind: 'skyscraper', wallColor: 0x818cf8, trimColor: 0xe2e8f0, neonColor: 0xff2a85, name: 'NORTHDOWN TOWER' },
  { id: 'wm_n2', x: -83, z: -187, w: 21, d: 40, h: 70, kind: 'skyscraper', wallColor: 0x60a5fa, trimColor: 0xe2e8f0, neonColor: 0x00f5d4, name: 'NORTH GATEWAY' },
  { id: 'wm_n1', x: -83, z: -112, w: 20, d: 40, h: 54, kind: 'condo', wallColor: 0xf3e8ff, trimColor: 0xf8fafc, neonColor: 0xff2a85, name: 'MIDTOWN LOFTS' },
  { id: 'wm_c1', x: -83, z: -37, w: 22, d: 42, h: 78, kind: 'skyscraper', wallColor: 0x38bdf8, trimColor: 0xf8fafc, neonColor: 0xff2a85, name: 'LEONIDA ONE' },
  { id: 'wm_c2', x: -83, z: 37, w: 22, d: 40, h: 68, kind: 'skyscraper', wallColor: 0x818cf8, trimColor: 0xe2e8f0, neonColor: 0x00f5d4, name: 'SUNSET EXCHANGE' },
  { id: 'wm_s1', x: -83, z: 112, w: 20, d: 40, h: 50, kind: 'condo', wallColor: 0xfef3c7, trimColor: 0xf8fafc, neonColor: 0xfbbf24, name: 'BRICKELL PALMS' },
  { id: 'wm_s2', x: -83, z: 187, w: 21, d: 40, h: 72, kind: 'skyscraper', wallColor: 0x67e8f9, trimColor: 0xf1f5f9, neonColor: 0x38bdf8, name: 'BAYSIDE COMMERCE' },
  { id: 'wm_s3', x: -83, z: 262, w: 20, d: 40, h: 60, kind: 'skyscraper', wallColor: 0x93c5fd, trimColor: 0xf8fafc, neonColor: 0xff2a85, name: 'PORT LEONIDA' },

  // 4. Wynwood Arts & West Corridor (x = -103 & x = -148 along Wynwood West Ave)
  { id: 'wy_e1', x: -103, z: -187, w: 18, d: 40, h: 24, kind: 'artdeco', wallColor: 0xfecdd3, trimColor: 0xf8fafc, neonColor: 0xff2a85, name: 'WYNWOOD GALLERY' },
  { id: 'wy_e2', x: -103, z: -37, w: 18, d: 40, h: 36, kind: 'condo', wallColor: 0xd9f99d, trimColor: 0xf8fafc, neonColor: 0x00f5d4, name: 'NEON FOUNDRY' },
  { id: 'wy_e3', x: -103, z: 112, w: 18, d: 40, h: 32, kind: 'condo', wallColor: 0xfde68a, trimColor: 0xffffff, neonColor: 0xfbbf24, name: 'CALLE OCHO CLUB' },
  { id: 'wy_w1', x: -148, z: -262, w: 22, d: 42, h: 42, kind: 'condo', wallColor: 0xfed7aa, trimColor: 0xf8fafc, neonColor: 0xf97316, name: 'CORAL WEST APARTMENTS' },
  { id: 'wy_w2', x: -148, z: -112, w: 22, d: 42, h: 62, kind: 'skyscraper', wallColor: 0xa5b4fc, trimColor: 0xf8fafc, neonColor: 0x00f5d4, name: 'WESTSIDE TELECOM' },
  { id: 'wy_w3', x: -148, z: 37, w: 22, d: 42, h: 52, kind: 'condo', wallColor: 0xf5d0fe, trimColor: 0xf8fafc, neonColor: 0xff2a85, name: 'LITTLE VICE PLAZA' },
  { id: 'wy_w4', x: -148, z: 187, w: 22, d: 42, h: 66, kind: 'skyscraper', wallColor: 0x7dd3fc, trimColor: 0xe2e8f0, neonColor: 0x38bdf8, name: 'LEONIDA METRO' },
];

export class ViceGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private isSoftwareGl = false;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private hudEmitAccum = 0;

  private phase: GamePhase = 'title';
  private player: PlayerState = createInitialPlayer();
  private colliders: BuildingCollider[] = [];
  private buildingMeshes: THREE.Object3D[] = [];

  private playerRig!: ArticulatedCharacterRig;
  private enemies: { state: EnemyState; rig: ArticulatedCharacterRig }[] = [];
  private vehicles: { state: VehicleState; rig: VehicleRig }[] = [];
  private props: { state: PropState; group: THREE.Group; flashMat: THREE.MeshStandardMaterial }[] = [];
  private pickups: { state: PickupState; mesh: THREE.Group }[] = [];

  private textures!: ReturnType<typeof createProceduralTextures>;
  private waterMesh!: THREE.Mesh;
  private waterUniforms = { uTime: { value: 0 } };
  private skyUniforms = {
    uTop: { value: new THREE.Color(0x1f143d) },
    uMid: { value: new THREE.Color(0xc83e77) },
    uHorizon: { value: new THREE.Color(0xfb8c62) },
    uSunDir: { value: new THREE.Vector3(0.85, 0.24, -0.35).normalize() },
    uTime: { value: 0 },
    uCloudDensity: { value: 0.12 },
    uSunVisibility: { value: 1.0 },
  };
  private roadMat!: THREE.MeshStandardMaterial;
  private crossRoadMat!: THREE.MeshStandardMaterial;

  // Dynamic weather state & instanced atmosphere pools
  private weatherState: WeatherCycleState = createInitialWeather('clear');
  private rainMesh!: THREE.InstancedMesh;
  private rainMat!: THREE.MeshBasicMaterial;
  private rainDrops: RainDropSlot[] = [];
  private mistMesh!: THREE.InstancedMesh;
  private mistMat!: THREE.MeshBasicMaterial;
  private mistPuffs: MistPuffSlot[] = [];

  // Pooled particles & weapon tracers
  private particleMesh!: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private tracerMesh!: THREE.InstancedMesh;
  private tracers: TracerSlot[] = [];
  private tracerCursor = 0;

  // Input state
  private keys = new Set<string>();
  private joystick: JoystickVector = { x: 0, y: 0 };
  private touchSprint = false;
  private touchFireHeld = false;
  private fireHeldMouse = false;
  private pendingJump = false;
  private pendingPunch = false;
  private pendingInteract = false;
  private mousePunchBuffered = false;

  // Camera state
  private cameraYaw = 0; // Looking North (-Z) down palm-lined Ocean Drive
  private cameraPitch = 0.28;
  private cameraPos = new THREE.Vector3(18, 7.5, 22);
  private cameraLook = new THREE.Vector3(-8, 4.5, -10);
  private cameraTrauma = 0;
  private currentFov = 60;
  private isDraggingCamera = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Combat, Inventory, Dialogs & Game Loop State
  private inventory: InventoryState = createInitialInventory();
  private weaponCooldown = 0;
  private gunRecoilTimer = 0;
  private npcDialogEntries: NpcDialogEntry[] = [];
  private dialogSeed = 1;
  private hitstopTimer = 0;
  private cash = 0;
  private bestCash = 0;
  private heat = 0;
  private wantedStars = 0;
  private peakWanted = 0;
  private kos = 0;
  private comboCount = 0;
  private comboDecayTimer = 0;
  private timeSurvived = 0;
  private bannerText: string | null = null;
  private bannerTimer = 0;
  private spawnTimer = 2.0;
  private stepSoundAccum = 0;
  private screechCooldown = 0;
  private runStats: RunStats | null = null;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    initialAutostart = false,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    try {
      const saved = localStorage.getItem('vice_palm_best_cash');
      if (saved) this.bestCash = Math.max(0, parseInt(saved, 10) || 0);
    } catch {
      // ignore storage errors
    }

    this.initRendererAndScene();
    this.buildEnvironment();
    this.buildActorsAndVehicles();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.bindEvents();

    if (initialAutostart) {
      this.startGame();
    } else {
      this.setPhase('title');
    }

    this.lastTime = performance.now();
    this.tick();
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = this.detectSoftwareGl();
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'webgl-canvas';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf9845b);
    this.scene.fog = new THREE.FogExp2(0xf9845b, 0.0021);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.25, 920);
    this.camera.position.copy(this.cameraPos);
    this.camera.lookAt(this.cameraLook);

    // Warm Golden-Hour Key Light + Cool Twilight Hemisphere Fill
    this.sunLight = new THREE.DirectionalLight(0xffb470, 2.5);
    this.sunLight.position.set(55, 38, -28);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const d = 34;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x88ccf1, 0x3b1d5a, 0.95);
    this.scene.add(this.hemiLight);

    const rimLight = new THREE.DirectionalLight(0xff4d9e, 0.7);
    rimLight.position.set(-45, 22, 30);
    this.scene.add(rimLight);

    this.textures = createProceduralTextures(
      this.isSoftwareGl ? 1 : this.renderer.capabilities.getMaxAnisotropy(),
    );
  }

  private buildEnvironment(): void {
    // Sky dome with sunset/storm gradient, solar disc, and drifting procedural clouds
    const skyGeo = new THREE.SphereGeometry(760, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunDir;
        uniform float uTime;
        uniform float uCloudDensity;
        uniform float uSunVisibility;
        varying vec3 vWorldPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2D(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 3; i++) {
            v += a * noise2D(p);
            p *= 2.08;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
          col = mix(col, uTop, smoothstep(0.24, 0.78, h));

          float sunAmt = max(dot(dir, uSunDir), 0.0);
          col += vec3(1.0, 0.78, 0.42) * pow(sunAmt, 24.0) * 0.65 * uSunVisibility;
          col += vec3(1.0, 0.92, 0.72) * smoothstep(0.9965, 0.9985, sunAmt) * uSunVisibility;

          vec2 cloudUv = dir.xz / (max(0.06, dir.y) + 0.16) * 0.88 + vec2(uTime * 0.018, uTime * 0.009);
          float cNoise = fbm(cloudUv);
          float coverage = smoothstep(0.66 - uCloudDensity * 0.46, 0.96 - uCloudDensity * 0.24, cNoise);
          float horizonFade = smoothstep(0.01, 0.22, h);
          vec3 cloudHighlight = mix(uHorizon * 1.12, vec3(0.86, 0.9, 0.96), uCloudDensity * 0.72);
          vec3 cloudCol = mix(uMid * 0.78, cloudHighlight, smoothstep(0.32, 0.82, cNoise));
          col = mix(col, cloudCol, coverage * horizonFade * clamp(uCloudDensity * 1.02, 0.0, 0.92));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Base ground foundation extending to horizon so no void ever shows
    const baseEarth = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      new THREE.MeshStandardMaterial({ color: 0x2a2238, roughness: 0.95 }),
    );
    baseEarth.rotation.x = -Math.PI / 2;
    baseEarth.position.set(-70, -0.5, 0);
    this.scene.add(baseEarth);

    // 1. Three Parallel 820m North-South Avenues (Ocean Drive, Biscayne Midtown, Wynwood West)
    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphaltMap,
      bumpMap: this.textures.asphaltBump,
      bumpScale: 0.03,
      roughness: 0.72,
      metalness: 0.08,
    });
    for (const roadX of [1.5, -60, -124]) {
      const ave = new THREE.Mesh(new THREE.PlaneGeometry(16, 820), this.roadMat);
      ave.rotation.x = -Math.PI / 2;
      ave.position.set(roadX, 0.0, 0);
      ave.receiveShadow = true;
      this.scene.add(ave);
    }

    // 2. 9 East-West Cross-Streets connecting Wynwood West, Biscayne Midtown & Ocean Drive
    this.crossRoadMat = new THREE.MeshStandardMaterial({
      color: 0x282736,
      bumpMap: this.textures.asphaltBump,
      bumpScale: 0.03,
      roughness: 0.75,
      metalness: 0.08,
    });
    const crossRoadMat = this.crossRoadMat;
    for (const cz of CROSS_STREET_ZS) {
      // Mid-East block between Biscayne (-52) and Ocean Drive (-6.5)
      const crEast = new THREE.Mesh(new THREE.PlaneGeometry(45.5, 11), crossRoadMat);
      crEast.rotation.x = -Math.PI / 2;
      crEast.position.set(-29.25, 0.012, cz);
      crEast.receiveShadow = true;
      this.scene.add(crEast);

      // Mid-West block between Wynwood (-116) and Biscayne (-68)
      const crMid = new THREE.Mesh(new THREE.PlaneGeometry(48, 11), crossRoadMat);
      crMid.rotation.x = -Math.PI / 2;
      crMid.position.set(-92, 0.012, cz);
      crMid.receiveShadow = true;
      this.scene.add(crMid);

      // Far-West Wynwood corridor (-176 to -132)
      const crWest = new THREE.Mesh(new THREE.PlaneGeometry(44, 11), crossRoadMat);
      crWest.rotation.x = -Math.PI / 2;
      crWest.position.set(-154, 0.012, cz);
      crWest.receiveShadow = true;
      this.scene.add(crWest);
    }

    // 3. Raised City Sidewalk Blocks between cross-streets (y = 0.14)
    const sideMat = new THREE.MeshStandardMaterial({
      map: this.textures.sidewalkMap,
      roughness: 0.78,
      metalness: 0.04,
    });
    const blockSpans: [number, number][] = [
      [-342.75, 74.5],
      [-262.5, 64],
      [-187.5, 64],
      [-112.5, 64],
      [-37.5, 64],
      [37.5, 64],
      [112.5, 64],
      [187.5, 64],
      [262.5, 64],
      [342.75, 74.5],
    ];
    for (const [sz, sd] of blockSpans) {
      const eastBlock = new THREE.Mesh(new THREE.BoxGeometry(45.5, 0.28, sd), sideMat);
      eastBlock.position.set(-29.25, 0.0, sz);
      eastBlock.receiveShadow = true;
      this.scene.add(eastBlock);

      const midBlock = new THREE.Mesh(new THREE.BoxGeometry(48, 0.28, sd), sideMat);
      midBlock.position.set(-92, 0.0, sz);
      midBlock.receiveShadow = true;
      this.scene.add(midBlock);

      const westBlock = new THREE.Mesh(new THREE.BoxGeometry(44, 0.28, sd), sideMat);
      westBlock.position.set(-154, 0.0, sz);
      westBlock.receiveShadow = true;
      this.scene.add(westBlock);
    }

    // East Ocean Boardwalk (x in [9.5, 17.5], y = 0.14)
    const boardwalk = new THREE.Mesh(new THREE.BoxGeometry(8, 0.28, 780), sideMat);
    boardwalk.position.set(13.5, 0.0, 0);
    boardwalk.receiveShadow = true;
    this.scene.add(boardwalk);

    // Golden Beach Sand Strip (x in [17.5, 34])
    const sandMat = new THREE.MeshStandardMaterial({
      map: this.textures.sandMap,
      roughness: 0.92,
      metalness: 0.0,
    });
    const beach = new THREE.Mesh(new THREE.PlaneGeometry(18, 800), sandMat);
    beach.rotation.x = -Math.PI / 2;
    beach.rotation.y = 0.032; // Gentle slope into the surf
    beach.position.set(25, -0.02, 0);
    beach.receiveShadow = true;
    this.scene.add(beach);

    // South Palm Ocean Pier (x in [17.5, 48], z = 110, y = 0.28)
    const pierDeckMat = new THREE.MeshStandardMaterial({
      color: 0x7c5338,
      roughness: 0.85,
      metalness: 0.05,
    });
    const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(31, 0.36, 8.8), pierDeckMat);
    pierDeck.position.set(32.75, 0.1, 110);
    pierDeck.receiveShadow = true;
    this.scene.add(pierDeck);

    const pilingMat = new THREE.MeshStandardMaterial({ color: 0x3b261b, roughness: 0.9 });
    const pilingGeo = new THREE.CylinderGeometry(0.24, 0.26, 2.4, 8);
    for (const px of [21, 27, 33, 39, 45, 47.4]) {
      for (const pz of [106.1, 113.9]) {
        const piling = new THREE.Mesh(pilingGeo, pilingMat);
        piling.position.set(px, -0.45, pz);
        this.scene.add(piling);
      }
    }
    const pierNeonMat = new THREE.MeshStandardMaterial({
      color: 0xff2a85,
      emissive: 0xff2a85,
      emissiveIntensity: 1.8,
    });
    const pierTrim = new THREE.Mesh(new THREE.BoxGeometry(31, 0.12, 0.14), pierNeonMat);
    pierTrim.position.set(32.75, 0.3, 105.6);
    const pierTrimS = pierTrim.clone();
    pierTrimS.position.z = 114.4;
    this.scene.add(pierTrim, pierTrimS);

    // Shimmering Turquoise Ocean Bay with custom world-space wave ripple shader
    const waterGeo = new THREE.PlaneGeometry(420, 1020, 1, 1);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      roughness: 0.16,
      metalness: 0.55,
    });
    waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.waterUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vOceanPos;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vOceanPos = (modelMatrix * vec4(position, 1.0)).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uTime;
           varying vec3 vOceanPos;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
           float wave = sin(vOceanPos.x * 0.65 + uTime * 2.2) * cos(vOceanPos.z * 0.45 - uTime * 1.4);
           diffuseColor.rgb += vec3(0.08, 0.14, 0.16) * max(0.0, wave);`,
        );
    };
    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.rotation.x = -Math.PI / 2;
    this.waterMesh.position.set(238, -0.18, 0);
    this.scene.add(this.waterMesh);

    // Realistic Multi-Story Architectural Buildings across Ocean Drive, Biscayne & Wynwood
    this.colliders = [];
    this.buildingMeshes = [];
    for (const spec of BUILDING_SPECS) {
      const bGroup = createArtDecoBuilding(spec, this.textures);
      this.scene.add(bGroup);
      this.buildingMeshes.push(bGroup);
      this.colliders.push({
        id: spec.id,
        minX: spec.x - spec.w / 2,
        maxX: spec.x + spec.w / 2,
        minZ: spec.z - spec.d / 2,
        maxZ: spec.z + spec.d / 2,
        height: spec.h,
        name: spec.name,
      });
    }

    // Distant Sunset Skyline Silhouette Towers around city perimeter
    const skylineMat = new THREE.MeshStandardMaterial({
      color: 0x311d4d,
      roughness: 0.65,
      metalness: 0.3,
    });
    const skylineCoords: [number, number, number, number, number][] = [
      [-192, -310, 26, 26, 74],
      [-196, -195, 28, 30, 94],
      [-190, -80, 26, 28, 82],
      [-198, 45, 30, 30, 98],
      [-192, 165, 26, 28, 78],
      [-194, 290, 28, 26, 86],
      [-120, -415, 32, 24, 68],
      [-60, -418, 28, 24, 62],
      [-18, -415, 24, 22, 48],
      [-120, 415, 32, 24, 70],
      [-60, 418, 28, 24, 64],
      [-18, 415, 24, 22, 46],
    ];
    for (const [sx, sz, sw, sd, sh] of skylineCoords) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), skylineMat);
      tower.position.set(sx, sh / 2, sz);
      this.scene.add(tower);
    }

    // Instanced Palm Trees along all 3 avenues & beachfront
    this.buildInstancedPalms();

    // Instanced Street Lamps along all 3 avenues
    this.buildStreetLamps();

    // Pooled Particle InstancedMesh
    const pGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 0,
        color: new THREE.Color(0xffffff),
        gravity: 0,
      });
      _m4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _m4);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.scene.add(this.particleMesh);
    this.buildWeatherParticles();
  }

  private buildWeatherParticles(): void {
    // 1. Diagonal wind-blown rain streaks (InstancedMesh)
    const rainGeo = new THREE.BoxGeometry(0.026, 1.55, 0.026);
    this.rainMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, this.rainMat, MAX_RAIN);
    this.rainMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;

    for (let i = 0; i < MAX_RAIN; i++) {
      this.rainDrops.push({
        x: (Math.random() - 0.5) * 46,
        y: 0.5 + Math.random() * 22,
        z: (Math.random() - 0.5) * 46,
        speed: 24 + Math.random() * 10,
        len: 0.75 + Math.random() * 0.65,
      });
      _m4.makeScale(0, 0, 0);
      this.rainMesh.setMatrixAt(i, _m4);
    }
    this.scene.add(this.rainMesh);

    // 2. Feathered radial atmospheric mist wisps (InstancedMesh, zero box edges)
    const mistCanvas = document.createElement('canvas');
    mistCanvas.width = 64;
    mistCanvas.height = 64;
    const mctx = mistCanvas.getContext('2d');
    if (mctx) {
      const grad = mctx.createRadialGradient(32, 32, 2, 32, 32, 31);
      grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.45)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      mctx.fillStyle = grad;
      mctx.fillRect(0, 0, 64, 64);
    }
    const mistTex = new THREE.CanvasTexture(mistCanvas);
    const mistGeo = new THREE.PlaneGeometry(1, 1);
    mistGeo.rotateX(-Math.PI * 0.44);
    this.mistMat = new THREE.MeshBasicMaterial({
      color: 0xcbd5e1,
      map: mistTex,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mistMesh = new THREE.InstancedMesh(mistGeo, this.mistMat, MAX_MIST);
    this.mistMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mistMesh.frustumCulled = false;
    this.mistMesh.visible = false;

    for (let i = 0; i < MAX_MIST; i++) {
      this.mistPuffs.push({
        x: (Math.random() - 0.5) * 68,
        y: 0.9 + Math.random() * 5.2,
        z: (Math.random() - 0.5) * 68,
        vx: 1.2 + Math.random() * 1.4,
        vz: (Math.random() - 0.5) * 0.9,
        sx: 9.0 + Math.random() * 6.0,
        sy: 1,
        sz: 8.5 + Math.random() * 5.5,
        phase: Math.random() * Math.PI * 2,
      });
      _m4.makeScale(0, 0, 0);
      this.mistMesh.setMatrixAt(i, _m4);
    }
    this.scene.add(this.mistMesh);

    // 3. Pooled Bullet Tracer Streaks (InstancedMesh)
    const tracerGeo = new THREE.BoxGeometry(0.055, 0.055, 1.0);
    const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.tracerMesh = new THREE.InstancedMesh(tracerGeo, tracerMat, MAX_TRACERS);
    this.tracerMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.tracerMesh.frustumCulled = false;
    for (let i = 0; i < MAX_TRACERS; i++) {
      this.tracers.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        yaw: 0,
        length: 1,
        life: 0,
        maxLife: 0.1,
        color: new THREE.Color(0xfef08a),
      });
      _m4.makeScale(0, 0, 0);
      this.tracerMesh.setMatrixAt(i, _m4);
      this.tracerMesh.setColorAt(i, _color.setHex(0xfef08a));
    }
    this.scene.add(this.tracerMesh);
  }

  private updateWeatherVisuals(dt: number): number {
    const visuals = sampleWeatherVisuals(this.weatherState);

    // Sky shader uniforms (convert sRGB preset colors into linear working space)
    this.skyUniforms.uTime.value = this.elapsed;
    this.skyUniforms.uTop.value.setRGB(visuals.skyTop[0], visuals.skyTop[1], visuals.skyTop[2], THREE.SRGBColorSpace);
    this.skyUniforms.uMid.value.setRGB(visuals.skyMid[0], visuals.skyMid[1], visuals.skyMid[2], THREE.SRGBColorSpace);
    this.skyUniforms.uHorizon.value.setRGB(visuals.skyHorizon[0], visuals.skyHorizon[1], visuals.skyHorizon[2], THREE.SRGBColorSpace);
    this.skyUniforms.uCloudDensity.value = visuals.cloudDensity;
    this.skyUniforms.uSunVisibility.value = visuals.sunVisibility;

    // Scene fog, background & tone-mapping exposure
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.setRGB(visuals.fogColor[0], visuals.fogColor[1], visuals.fogColor[2], THREE.SRGBColorSpace);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setRGB(visuals.fogColor[0], visuals.fogColor[1], visuals.fogColor[2], THREE.SRGBColorSpace);
      this.scene.fog.density = visuals.fogDensity;
    }
    this.renderer.toneMappingExposure = visuals.exposure;

    // Lighting & wet asphalt specular sheen
    this.sunLight.color.setRGB(visuals.sunColor[0], visuals.sunColor[1], visuals.sunColor[2], THREE.SRGBColorSpace);
    this.sunLight.intensity = visuals.sunIntensity;
    this.hemiLight.color.setRGB(visuals.hemiSkyColor[0], visuals.hemiSkyColor[1], visuals.hemiSkyColor[2], THREE.SRGBColorSpace);
    this.hemiLight.groundColor.setRGB(
      visuals.hemiGroundColor[0],
      visuals.hemiGroundColor[1],
      visuals.hemiGroundColor[2],
      THREE.SRGBColorSpace,
    );
    this.hemiLight.intensity = visuals.hemiIntensity;
    this.roadMat.roughness = visuals.roadRoughness;
    this.crossRoadMat.roughness = Math.min(0.8, visuals.roadRoughness + 0.04);

    // Subtle rain streak particles anchored around camera focus
    const cx = this.cameraLook.x;
    const cz = this.cameraLook.z;
    if (visuals.rainIntensity > 0.02) {
      this.rainMesh.visible = true;
      this.rainMat.opacity = 0.28 + visuals.rainIntensity * 0.42;
      const activeCount = Math.round(MAX_RAIN * visuals.rainIntensity);
      _quat.setFromEuler(new THREE.Euler(0.06, 0, -0.14));

      for (let i = 0; i < MAX_RAIN; i++) {
        if (i >= activeCount) {
          _m4.makeScale(0, 0, 0);
          this.rainMesh.setMatrixAt(i, _m4);
          continue;
        }
        const drop = this.rainDrops[i];
        drop.x += 3.2 * dt;
        drop.y -= drop.speed * dt;
        drop.z += 1.4 * dt;

        // Wrap drop inside 46x46m camera volume
        let dx = drop.x - cx;
        let dz = drop.z - cz;
        if (dx > 23) drop.x -= 46;
        else if (dx < -23) drop.x += 46;
        if (dz > 23) drop.z -= 46;
        else if (dz < -23) drop.z += 46;
        if (drop.y < 0.2) {
          drop.y = 18 + Math.random() * 6;
          dx = (Math.random() - 0.5) * 46;
          dz = (Math.random() - 0.5) * 46;
          drop.x = cx + dx;
          drop.z = cz + dz;
        }

        _v1.set(drop.x, drop.y, drop.z);
        _scale.set(1, drop.len, 1);
        _m4.compose(_v1, _quat, _scale);
        this.rainMesh.setMatrixAt(i, _m4);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.rainMesh.visible = false;
    }

    // Subtle drifting light mist wisps during overcast & rainy weather
    if (visuals.mistIntensity > 0.02) {
      this.mistMesh.visible = true;
      this.mistMat.opacity = 0.14 * visuals.mistIntensity;
      this.mistMat.color.setRGB(
        0.55 + visuals.fogColor[0] * 0.45,
        0.58 + visuals.fogColor[1] * 0.42,
        0.64 + visuals.fogColor[2] * 0.36,
        THREE.SRGBColorSpace,
      );
      _quat.identity();
      for (let i = 0; i < MAX_MIST; i++) {
        const puff = this.mistPuffs[i];
        puff.x += puff.vx * dt;
        puff.z += puff.vz * dt;
        if (puff.x - cx > 34) puff.x -= 68;
        else if (puff.x - cx < -34) puff.x += 68;
        if (puff.z - cz > 34) puff.z -= 68;
        else if (puff.z - cz < -34) puff.z += 68;

        const bobY = puff.y + Math.sin(this.elapsed * 0.65 + puff.phase) * 0.35;
        _v1.set(puff.x, bobY, puff.z);
        _scale.set(puff.sx, puff.sy, puff.sz);
        _m4.compose(_v1, _quat, _scale);
        this.mistMesh.setMatrixAt(i, _m4);
      }
      this.mistMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.mistMesh.visible = false;
    }

    return visuals.rainIntensity;
  }

  private buildInstancedPalms(): void {
    const spots: [number, number][] = [];
    for (let z = -364; z <= 364; z += 18) {
      if (CROSS_STREET_ZS.some((cz) => Math.abs(z - cz) < 7)) continue;
      // Keep spawn sidewalk camera lane (z in [8, 26]) clear of West-curb palm trunks
      if (z < 8 || z > 26) {
        spots.push([-9.6, z]); // Ocean Drive west palms
      }
      spots.push([11.0, z + 3]); // East boardwalk palms
      if (Math.abs(z - 110) > 8) {
        spots.push([19.2, z - 2]); // Beach palms (skip pier entrance)
      }
      if (Math.abs(z) % 36 < 18) {
        spots.push([-50.0, z]); // Biscayne East palms
        spots.push([-70.2, z + 4]); // Biscayne West palms
        spots.push([-114.2, z + 2]); // Wynwood East palms
        spots.push([-133.8, z - 2]); // Wynwood West palms
      }
    }

    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 6.2, 8);
    trunkGeo.translate(0, 3.1, 0);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x7c5842,
      roughness: 0.9,
      metalness: 0.02,
    });

    const frondMat = new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      roughness: 0.62,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
    trunks.castShadow = true;
    const frondGeo = createPalmCrownGeometry();
    const crowns = new THREE.InstancedMesh(frondGeo, frondMat, spots.length * 2);
    crowns.castShadow = true;

    spots.forEach(([px, pz], idx) => {
      const py = groundHeightAt(px, pz);
      const s = 0.88 + ((idx * 37) % 100) / 360; // ±14% organic variation
      const lean = Math.sin(idx * 1.7) * 0.08;
      _quat.setFromEuler(new THREE.Euler(lean, idx * 1.1, Math.cos(idx) * 0.06));
      _scale.set(s, s, s);
      _v1.set(px, py, pz);
      _m4.compose(_v1, _quat, _scale);
      trunks.setMatrixAt(idx, _m4);

      const topY = py + 6.1 * s;
      // Lower & upper frond tiers
      _v1.set(px + Math.sin(idx * 1.1) * 0.15, topY, pz);
      _quat.setFromEuler(new THREE.Euler(0, idx * 0.8, 0));
      _scale.set(1.12 * s, 1.0 * s, 1.12 * s);
      _m4.compose(_v1, _quat, _scale);
      crowns.setMatrixAt(idx * 2, _m4);

      _v1.set(px + Math.sin(idx * 1.1) * 0.15, topY + 0.35 * s, pz);
      _quat.setFromEuler(new THREE.Euler(0.1, idx * 0.8 + 0.45, 0));
      _scale.set(0.84 * s, 0.9 * s, 0.84 * s);
      _m4.compose(_v1, _quat, _scale);
      crowns.setMatrixAt(idx * 2 + 1, _m4);

      const tint = idx % 3 === 0 ? 0x22c55e : idx % 3 === 1 ? 0x16a34a : 0x34d399;
      crowns.setColorAt(idx * 2, _color.setHex(tint));
      crowns.setColorAt(idx * 2 + 1, _color.setHex(0x4ade80));
    });

    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    this.scene.add(trunks, crowns);
  }

  private buildStreetLamps(): void {
    const lampZs: number[] = [];
    for (let z = -350; z <= 350; z += 30) {
      if (!CROSS_STREET_ZS.some((cz) => Math.abs(z - cz) < 7)) {
        lampZs.push(z);
      }
    }
    const lampXs = [-7.0, 10.2, -51.4, -68.6, -115.4, -132.6];
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 5.2, 8);
    poleGeo.translate(0, 2.6, 0);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.85 });
    const bulbGeo = new THREE.SphereGeometry(0.24, 10, 8);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffd1e8,
      emissive: 0xff4fa3,
      emissiveIntensity: 2.2,
    });

    const total = lampZs.length * lampXs.length;
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, total);
    const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, total);

    let idx = 0;
    for (const lz of lampZs) {
      for (const lx of lampXs) {
        const ly = groundHeightAt(lx, lz);
        _v1.set(lx, ly, lz);
        _quat.identity();
        _scale.set(1, 1, 1);
        _m4.compose(_v1, _quat, _scale);
        poles.setMatrixAt(idx, _m4);

        _v1.set(lx, ly + 5.25, lz);
        _m4.compose(_v1, _quat, _scale);
        bulbs.setMatrixAt(idx, _m4);
        idx++;
      }
    }
    poles.computeBoundingSphere();
    bulbs.computeBoundingSphere();
    this.scene.add(poles, bulbs);
  }

  private buildActorsAndVehicles(): void {
    // Protagonist: Vice Hero in Teal/Coral Hawaiian Open Jacket & Shades
    this.playerRig = createCharacterRig(
      {
        shirt: 0x00e5c3,
        undershirt: 0xfff8f0,
        pants: 0x1e293b,
        skin: 0xd99b72,
        hair: 0x231710,
        shoes: 0xf8fafc,
        accent: 0xff2a85,
        hasSunglasses: true,
      },
      this.textures.contactShadowMap,
    );
    this.scene.add(this.playerRig.root);

    this.resetWorldEntities();
  }

  private clearDynamicEntities(): void {
    for (const e of this.enemies) this.scene.remove(e.rig.root);
    for (const v of this.vehicles) this.scene.remove(v.rig.root);
    for (const p of this.props) this.scene.remove(p.group);
    for (const pk of this.pickups) this.scene.remove(pk.mesh);
    this.enemies = [];
    this.vehicles = [];
    this.props = [];
    this.pickups = [];
  }

  private resetWorldEntities(): void {
    this.clearDynamicEntities();

    this.player = createInitialPlayer(-7.8, 16);
    this.player.facingYaw = Math.PI; // Facing North (-Z) along Ocean Drive
    this.playerRig.root.visible = true;
    this.cameraYaw = 0; // Looking North down palm-lined boulevard with hotels left & bay right
    this.cameraPitch = 0.28;
    this.cameraPos.set(-7.8, 4.2, 22);
    this.cameraLook.set(-7.8, 1.8, 10);
    this.cameraTrauma = 0;
    this.hitstopTimer = 0;
    this.cash = 0;
    this.heat = 0;
    this.wantedStars = 0;
    this.peakWanted = 0;
    this.kos = 0;
    this.comboCount = 0;
    this.comboDecayTimer = 0;
    this.timeSurvived = 0;
    this.bannerText = null;
    this.bannerTimer = 0;
    this.spawnTimer = 1.6;
    this.runStats = null;
    this.weatherState = createInitialWeather('clear');
    this.inventory = createInitialInventory();
    this.weaponCooldown = 0;
    this.gunRecoilTimer = 0;
    this.npcDialogEntries = [];
    this.touchFireHeld = false;
    this.fireHeldMouse = false;

    // Parked Drivable Vice Supercars & Sportbikes across Ocean Drive, Biscayne & Wynwood
    const parkedVehicles: [number, number, number, number, string, 'car' | 'bike'][] = [
      [-2.6, 12.6, Math.PI, 0xff2a85, 'car_hero', 'car'], // Supercar right beside spawn lane!
      [-5.5, 4.5, Math.PI, 0x00f5d4, 'bike_hero', 'bike'], // Sportbike just ahead on Ocean Drive curb lane!
      [8.0, 19.5, 0, 0xf97316, 'bike_boardwalk', 'bike'],
      [-4.2, -58, Math.PI, 0x00e5ff, 'car_teal', 'car'],
      [7.0, -112, 0, 0xfbbf24, 'car_gold', 'car'],
      [-4.2, -198, Math.PI, 0x22c55e, 'car_emerald', 'car'],
      [-55.5, 18, Math.PI, 0xf43f5e, 'car_biscayne_1', 'car'],
      [-64.5, -82, 0, 0xa855f7, 'car_biscayne_2', 'car'],
      [-56.0, -142, Math.PI, 0x38bdf8, 'bike_biscayne', 'bike'],
      [-119.5, -24, Math.PI, 0xfbbf24, 'car_wynwood', 'car'],
      [-128.5, 58, 0, 0xff2a85, 'bike_wynwood', 'bike'],
      [7.0, 126, 0, 0xe2e8f0, 'car_silver', 'car'],
      [26.0, 110, Math.PI / 2, 0x00f5d4, 'bike_pier', 'bike'], // Parked out on South Palm Ocean Pier!
    ];
    for (const [vx, vz, vyaw, color, id, kind] of parkedVehicles) {
      this.spawnVehicle({
        id,
        kind,
        x: vx,
        y: groundHeightAt(vx, vz),
        z: vz,
        yaw: vyaw,
        speed: 0,
        steerAngle: 0,
        wheelSpin: 0,
        leanAngle: 0,
        colorHex: color,
        isTraffic: false,
        trafficDir: 1,
        laneX: vx,
      });
    }

    // 19 Cruising Drivable Traffic Cars & Sportbikes across all 3 North-South Avenues
    const trafficSpecs: [number, number, 1 | -1, number, string, 'car' | 'bike', number][] = [
      // Ocean Drive Traffic (cars + bikes)
      [5.5, -310, 1, 0xf43f5e, 'traf_c1', 'car', 11.5],
      [5.5, -145, 1, 0xa855f7, 'traf_c2', 'car', 11.2],
      [5.5, -18, 1, 0x38bdf8, 'traf_b1', 'bike', 14.5],
      [5.5, 95, 1, 0x00f5d4, 'traf_c3', 'car', 11.5],
      [5.5, 230, 1, 0xfbbf24, 'traf_b2', 'bike', 14.2],
      [-2.0, 290, -1, 0xf97316, 'traf_c4', 'car', 11.6],
      [-2.0, 165, -1, 0x22c55e, 'traf_b3', 'bike', 14.0],
      [-2.0, 32, -1, 0x10b981, 'traf_c5', 'car', 11.4],
      [-2.0, -95, -1, 0xff2a85, 'traf_b4', 'bike', 14.6],
      [-2.0, -235, -1, 0xfbbf24, 'traf_c6', 'car', 11.5],

      // Biscayne Midtown Ave Traffic (cars + bikes)
      [-56.0, -250, 1, 0xec4899, 'traf_c7', 'car', 12.0],
      [-56.0, -65, 1, 0xf97316, 'traf_b5', 'bike', 15.0],
      [-56.0, 125, 1, 0x06b6d4, 'traf_c8', 'car', 12.2],
      [-64.0, 210, -1, 0x8b5cf6, 'traf_c9', 'car', 12.0],
      [-64.0, 15, -1, 0x00f5d4, 'traf_b6', 'bike', 14.8],
      [-64.0, -170, -1, 0xf43f5e, 'traf_c10', 'car', 11.8],

      // Wynwood West Ave Traffic (cars + bikes)
      [-120.0, -190, 1, 0x38bdf8, 'traf_c11', 'car', 11.8],
      [-120.0, 45, 1, 0xff2a85, 'traf_b7', 'bike', 14.5],
      [-128.0, 140, -1, 0xfbbf24, 'traf_c12', 'car', 12.0],
      [-128.0, -85, -1, 0x22c55e, 'traf_b8', 'bike', 14.4],
    ];
    for (const [tx, tz, dir, color, id, kind, spd] of trafficSpecs) {
      this.spawnVehicle({
        id,
        kind,
        x: tx,
        y: 0,
        z: tz,
        yaw: dir === 1 ? 0 : Math.PI,
        speed: spd,
        steerAngle: 0,
        wheelSpin: 0,
        leanAngle: 0,
        colorHex: color,
        isTraffic: true,
        trafficDir: dir,
        laneX: tx,
      });
    }

    // Street Props (Neon Crates & Fire Hydrants) across the 760m city
    const propPlacements: [string, 'crate' | 'hydrant', number, number][] = [
      ['prop_1', 'crate', -10.5, -8],
      ['prop_2', 'crate', -10.5, 8],
      ['prop_3', 'hydrant', -7.2, 22],
      ['prop_4', 'hydrant', -7.2, -24],
      ['prop_5', 'crate', 11.8, -14],
      ['prop_6', 'crate', 11.8, 18],
      ['prop_7', 'crate', -11.0, -95],
      ['prop_8', 'hydrant', 10.8, 95],
      ['prop_9', 'crate', -50.8, -22],
      ['prop_10', 'hydrant', -69.2, 26],
      ['prop_11', 'crate', -10.5, -195],
      ['prop_12', 'hydrant', 10.8, 195],
      ['prop_13', 'crate', -114.8, -20],
      ['prop_14', 'hydrant', -133.2, 42],
      ['prop_15', 'crate', 36.0, 112],
    ];
    for (const [id, kind, px, pz] of propPlacements) {
      const py = groundHeightAt(px, pz);
      const { group, flashMat } = createStreetPropMesh(kind, this.textures.contactShadowMap);
      group.position.set(px, py, pz);
      this.scene.add(group);
      this.props.push({
        state: {
          id,
          kind,
          x: px,
          y: py,
          z: pz,
          radius: 0.65,
          hp: kind === 'crate' ? 35 : 55,
          broken: false,
          hitFlashTimer: 0,
          respawnTimer: 0,
        },
        group,
        flashMat,
      });
    }

    // Initial Smart Rival Bruisers & Street Pedestrians across all 3 avenues
    this.spawnEnemy('bruiser', -7.8, 6.5, false);
    this.spawnEnemy('bruiser', 11.5, -26.0, false);
    this.spawnEnemy('bruiser', -10.5, -62.0, false);
    this.spawnEnemy('bruiser', -50.5, 10.0, false);
    this.spawnEnemy('bruiser', -114.2, -14.0, false);
    this.spawnEnemy('bystander', 12.2, 4.0, false);
    this.spawnEnemy('bystander', -8.6, 32.0, false);
    this.spawnEnemy('bystander', -9.2, -16.0, false);
    this.spawnEnemy('bystander', -69.5, -18.0, false);
    this.spawnEnemy('bystander', -50.2, 46.0, false);
    this.spawnEnemy('bystander', -133.8, 20.0, false);
    this.spawnEnemy('bystander', 32.0, 109.5, false);

    // Starter Cash & Health Pickups across the city & pier
    this.spawnPickup('cash', -7.8, 12.5, 60);
    this.spawnPickup('cash', 12.2, 6.0, 60);
    this.spawnPickup('cash', -30.0, 0.0, 120);
    this.spawnPickup('cash', -59.5, -75.0, 150);
    this.spawnPickup('cash', -124.0, 0.0, 180);
    this.spawnPickup('cash', 44.0, 110.0, 220);
    this.spawnPickup('health', -12.0, -14.0, 30);
    this.spawnPickup('health', -50.5, 60.0, 35);
    this.spawnPickup('health', -114.5, -75.0, 40);
    this.spawnPickup('ammo', -7.2, 2.0, 18);
    this.spawnPickup('ammo', -52.5, -18.0, 24);
    this.spawnPickup('ammo', -116.5, 18.0, 24);
  }

  private spawnVehicle(state: VehicleState): void {
    const rig =
      state.kind === 'bike'
        ? createMotorcycle(state.colorHex, this.textures.contactShadowMap, state.isTraffic)
        : createSportsCar(state.colorHex, this.textures.contactShadowMap);
    rig.root.position.set(state.x, state.y, state.z);
    rig.root.rotation.y = state.yaw;
    this.scene.add(rig.root);
    this.vehicles.push({ state, rig });
  }

  private spawnEnemy(archetype: EnemyArchetype, x: number, z: number, aggro = false): void {
    const palettes: Record<EnemyArchetype, Parameters<typeof createCharacterRig>[0]> = {
      bystander: {
        shirt: 0xf472b6,
        undershirt: 0xffffff,
        pants: 0xfef3c7,
        skin: 0xd99b72,
        hair: 0x3b2314,
        shoes: 0x334155,
        accent: 0x38bdf8,
        hasSunglasses: false,
      },
      bruiser: {
        shirt: 0xef4444,
        undershirt: 0x1e1b2e,
        pants: 0x111827,
        skin: 0xc6865c,
        hair: 0x0f172a,
        shoes: 0xfef08a,
        accent: 0xfbbf24,
        hasSunglasses: true,
      },
      officer: {
        shirt: 0x1d4ed8,
        undershirt: 0x0f172a,
        pants: 0x0f172a,
        skin: 0xe0ac88,
        hair: 0x1e293b,
        shoes: 0x09090b,
        accent: 0xfacc15,
        isPolice: true,
        hasSunglasses: true,
      },
      heavy: {
        shirt: 0x7c3aed,
        undershirt: 0x18181b,
        pants: 0x27272a,
        skin: 0x8d5534,
        hair: 0x09090b,
        shoes: 0x111827,
        accent: 0xff2a85,
        scale: 1.24,
        isHeavy: true,
        hasSunglasses: true,
      },
    };

    const rig = createCharacterRig(palettes[archetype], this.textures.contactShadowMap);
    const y = groundHeightAt(x, z);
    rig.root.position.set(x, y, z);
    this.scene.add(rig.root);

    const hpMap: Record<EnemyArchetype, number> = {
      bystander: 45,
      bruiser: 80,
      officer: 95,
      heavy: 165,
    };
    const speedMap: Record<EnemyArchetype, number> = {
      bystander: 3.2,
      bruiser: 4.9,
      officer: 6.5,
      heavy: 4.2,
    };

    this.enemies.push({
      state: {
        id: `en_${Math.random().toString(36).slice(2, 8)}`,
        archetype,
        x,
        y,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        facingYaw: Math.random() * Math.PI * 2,
        radius: archetype === 'heavy' ? 0.65 : 0.48,
        hp: hpMap[archetype],
        maxHp: hpMap[archetype],
        speed: speedMap[archetype],
        stridePhase: Math.random() * Math.PI * 2,
        attackPhase: 'idle',
        attackTimer: 0,
        hasAttackToken: false,
        hitFlashTimer: 0,
        koTimer: 0,
        isKO: false,
        aggro,
        patrolDir: Math.random() > 0.5 ? 1 : -1,
        patrolTimer: 2 + Math.random() * 3,
        tintHex: palettes[archetype].shirt,
        flankSign: Math.random() > 0.5 ? 1 : -1,
        sidewalkX: nearestSidewalkX(x),
        dodgeCooldown: 0,
        stuckTimer: 0,
      },
      rig,
    });
  }

  private spawnPickup(kind: 'cash' | 'health' | 'ammo', x: number, z: number, amount: number): void {
    const group = new THREE.Group();
    const y = groundHeightAt(x, z);
    group.position.set(x, y + 0.45, z);

    if (kind === 'cash') {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x16a34a,
        emissiveIntensity: 0.75,
        roughness: 0.3,
      });
      const bandMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 });
      const stack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.2, 0.28), mat);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.3), bandMat);
      group.add(stack, band);
    } else if (kind === 'ammo') {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.7,
        roughness: 0.32,
        metalness: 0.35,
      });
      const stripeMat = new THREE.MeshStandardMaterial({
        color: 0x00f5d4,
        emissive: 0x00f5d4,
        emissiveIntensity: 0.55,
      });
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.28), mat);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.3), stripeMat);
      stripe.position.y = 0.05;
      group.add(box, stripe);
    } else {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xff2a85,
        emissive: 0xff2a85,
        emissiveIntensity: 0.85,
        roughness: 0.2,
      });
      const capMat = new THREE.MeshStandardMaterial({ color: 0x00f5d4, roughness: 0.25, metalness: 0.7 });
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.44, 10), mat);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.08, 10), capMat);
      cap.position.y = 0.24;
      group.add(can, cap);
    }

    this.scene.add(group);
    this.pickups.push({
      state: {
        id: `pk_${Math.random().toString(36).slice(2, 8)}`,
        kind,
        x,
        y,
        z,
        amount,
        bobPhase: Math.random() * Math.PI * 2,
        collected: false,
      },
      mesh: group,
    });
  }

  private emitParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed: number,
    gravity = -14,
    size = 0.18,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.45 + Math.random() * 0.75);
      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * 0.25;
      slot.y = y + Math.random() * 0.25;
      slot.z = z + (Math.random() - 0.5) * 0.25;
      slot.vx = Math.cos(angle) * spd;
      slot.vy = speed * (0.35 + Math.random() * 0.8);
      slot.vz = Math.sin(angle) * spd;
      slot.maxLife = 0.35 + Math.random() * 0.32;
      slot.life = slot.maxLife;
      slot.size = size * (0.75 + Math.random() * 0.5);
      slot.color.setHex(colorHex);
      slot.gravity = gravity;
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _m4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _m4);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.size * (p.life / p.maxLife);
      _v1.set(p.x, p.y, p.z);
      _quat.identity();
      _scale.set(s, s, s);
      _m4.compose(_v1, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _m4);
      this.particleMesh.setColorAt(i, p.color);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  // Public Controls API for React UI (Joystick, Sprint, Jump, Punch, Phase Transitions)
  public setVirtualJoystick(vec: JoystickVector): void {
    this.joystick.x = THREE.MathUtils.clamp(vec.x, -1, 1);
    this.joystick.y = THREE.MathUtils.clamp(vec.y, -1, 1);
  }

  public setTouchSprint(held: boolean): void {
    this.touchSprint = held;
  }

  public setTouchFire(held: boolean): void {
    this.touchFireHeld = held;
  }

  public triggerJump(): void {
    audioEngine.unlock();
    if (this.phase === 'playing') {
      this.pendingJump = true;
    }
  }

  public triggerPunch(): void {
    audioEngine.unlock();
    if (this.phase === 'playing') {
      this.pendingPunch = true;
    }
  }

  public triggerInteract(): void {
    audioEngine.unlock();
    if (this.phase === 'playing') {
      this.pendingInteract = true;
    }
  }

  public cycleWeaponSlot(delta: 1 | -1 = 1): void {
    audioEngine.unlock();
    if (this.phase !== 'playing') return;
    const weapon = cycleWeapon(this.inventory, delta);
    this.player.punchPhase = 'none';
    audioEngine.playWeaponSwitch();
    const ammoStr = weapon.ammo === null ? 'MELEE' : `${weapon.ammo} RDS`;
    this.showBanner(`${weapon.name} · ${ammoStr}`);
    this.emitHud();
  }

  public selectWeaponSlot(index: number): void {
    audioEngine.unlock();
    if (this.phase !== 'playing') return;
    const prevIdx = this.inventory.activeIndex;
    const weapon = selectWeaponByIndex(this.inventory, index);
    if (this.inventory.activeIndex !== prevIdx) {
      this.player.punchPhase = 'none';
      audioEngine.playWeaponSwitch();
      const ammoStr = weapon.ammo === null ? 'MELEE' : `${weapon.ammo} RDS`;
      this.showBanner(`${weapon.name} · ${ammoStr}`);
      this.emitHud();
    }
  }

  public startGame(): void {
    audioEngine.unlock();
    if (this.phase === 'gameover') {
      this.resetWorldEntities();
    }
    this.keys.clear();
    this.touchSprint = false;
    this.cameraYaw = 0;
    this.cameraPos.set(this.player.x, this.player.y + 3.8, this.player.z + 6.2);
    this.cameraLook.set(this.player.x, this.player.y + 1.5, this.player.z - 2.0);
    this.setPhase('playing');
    this.showBanner('PALM BAY DISTRICT · MAKE YOUR MARK');
  }

  public restartGame(): void {
    audioEngine.unlock();
    this.resetWorldEntities();
    this.keys.clear();
    this.touchSprint = false;
    this.setPhase('playing');
    this.showBanner('FRESH HEAT · OCEAN DRIVE');
  }

  public pauseGame(): void {
    if (this.phase === 'playing') {
      this.keys.clear();
      this.touchSprint = false;
      this.setPhase('paused');
    }
  }

  public resumeGame(): void {
    if (this.phase === 'paused') {
      this.keys.clear();
      this.setPhase('playing');
    }
  }

  public returnToTitle(): void {
    this.resetWorldEntities();
    this.keys.clear();
    this.setPhase('title');
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public cycleWeatherState(): void {
    audioEngine.unlock();
    const next = cycleWeather(this.weatherState, 1.2);
    const label = next === 'clear' ? 'GOLDEN CLEAR' : next === 'overcast' ? 'COASTAL OVERCAST' : 'TROPICAL RAIN';
    this.showBanner(`WEATHER · ${label}`);
    this.emitHud();
  }

  private setPhase(next: GamePhase): void {
    this.phase = next;
    document.body.dataset.state = next;
    this.emitHud();
  }

  private showBanner(text: string): void {
    this.bannerText = text;
    this.bannerTimer = 2.6;
  }

  private bindEvents(): void {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) {
        this.keys.add(e.code);
        return;
      }
      this.keys.add(e.code);

      if (this.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        this.startGame();
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.phase === 'playing') {
          e.preventDefault();
          this.pauseGame();
        } else if (this.phase === 'paused') {
          e.preventDefault();
          this.resumeGame();
        }
        return;
      }

      if (this.phase === 'playing') {
        audioEngine.unlock();
        if (e.code === 'Space') {
          e.preventDefault();
          this.pendingJump = true;
        }
        if (e.code === 'KeyF' || e.code === 'KeyJ') {
          this.pendingPunch = true;
        }
        if (e.code === 'KeyE') {
          this.pendingInteract = true;
        }
        if (e.code === 'KeyQ' || e.code === 'Tab') {
          e.preventDefault();
          this.cycleWeaponSlot(1);
        }
        if (e.code === 'Digit1') this.selectWeaponSlot(0);
        if (e.code === 'Digit2') this.selectWeaponSlot(1);
        if (e.code === 'Digit3') this.selectWeaponSlot(2);
        if (e.code === 'Digit4') this.selectWeaponSlot(3);
        if (e.code === 'KeyT') {
          this.cycleWeatherState();
        }
        if (e.code === 'KeyR') {
          this.restartGame();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    const clearInputs = () => {
      this.keys.clear();
      this.touchSprint = false;
      this.touchFireHeld = false;
      this.fireHeldMouse = false;
      this.isDraggingCamera = false;
    };

    const canvas = this.renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      if (this.phase !== 'playing') return;
      audioEngine.unlock();
      if (e.button === 0) {
        this.isDraggingCamera = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.mousePunchBuffered = true;
        this.fireHeldMouse = true;
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!this.isDraggingCamera || this.phase !== 'playing') return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      if (Math.hypot(dx, dy) > 4) {
        this.mousePunchBuffered = false;
        this.fireHeldMouse = false;
      }
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.cameraYaw = normalizeAngle(this.cameraYaw - dx * 0.0055);
      this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * 0.004, 0.12, 0.72);
    };
    const onPointerUp = () => {
      if (this.mousePunchBuffered && this.phase === 'playing') {
        this.pendingPunch = true;
      }
      this.mousePunchBuffered = false;
      this.fireHeldMouse = false;
      this.isDraggingCamera = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (this.phase !== 'playing' || this.player.inVehicleId) return;
      if (Math.abs(e.deltaY) > 4) {
        this.cycleWeaponSlot(e.deltaY > 0 ? 1 : -1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', clearInputs);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    this.resizeObserver = new ResizeObserver(() => {
      if (this.disposed) return;
      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });
    this.resizeObserver.observe(this.container);

    this.cleanupListeners = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', clearInputs);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }

  private cleanupListeners: () => void = () => {};

  private buildCombinedInput(): InputState {
    let kx = 0;
    let ky = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky += 1;

    const moveX = Math.abs(this.joystick.x) > 0.05 ? this.joystick.x : kx;
    const moveY = Math.abs(this.joystick.y) > 0.05 ? this.joystick.y : ky;
    const sprintHeld =
      this.touchSprint ||
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight');
    const jumpHeld = this.keys.has('Space');
    const fireHeld =
      this.touchFireHeld ||
      this.fireHeldMouse ||
      this.keys.has('KeyF') ||
      this.keys.has('KeyJ');

    const input: InputState = {
      moveX: THREE.MathUtils.clamp(moveX, -1, 1),
      moveY: THREE.MathUtils.clamp(moveY, -1, 1),
      sprintHeld,
      jumpHeld,
      jumpJustPressed: this.pendingJump,
      punchJustPressed: this.pendingPunch,
      fireHeld,
      interactJustPressed: this.pendingInteract,
    };

    this.pendingJump = false;
    this.pendingPunch = false;
    this.pendingInteract = false;
    return input;
  }

  private stepGameplay(dt: number): void {
    // Hitstop freeze for heavy melee punch impacts while camera shake/particles continue
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    this.timeSurvived += dt;
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) this.bannerText = null;
    }
    if (this.comboDecayTimer > 0) {
      this.comboDecayTimer = Math.max(0, this.comboDecayTimer - dt);
      if (this.comboDecayTimer === 0) this.comboCount = 0;
    }

    // Gradual heat decay if calm
    if (this.heat > 0) {
      this.heat = Math.max(0, this.heat - dt * 2.2);
      this.wantedStars = calculateWantedLevel(this.heat);
    }

    const input = this.buildCombinedInput();

    // Check Enter / Exit Driveable Vehicle (Cars & Motorcycles)
    if (input.interactJustPressed) {
      if (this.player.inVehicleId) {
        const veh = this.vehicles.find((v) => v.state.id === this.player.inVehicleId);
        if (veh) {
          const sideOffset = veh.state.kind === 'bike' ? 1.3 : 1.9;
          this.player.x = veh.state.x - Math.cos(veh.state.yaw) * sideOffset;
          this.player.z = veh.state.z + Math.sin(veh.state.yaw) * sideOffset;
          this.player.y = groundHeightAt(this.player.x, this.player.z);
          this.player.vx = 0;
          this.player.vz = 0;
          veh.state.speed *= 0.3;
          veh.state.leanAngle = 0;
          if (veh.rig.riderGroup) {
            veh.rig.riderGroup.visible = false;
          }
        }
        this.player.inVehicleId = null;
        this.playerRig.root.visible = true;
        audioEngine.playCarEnter();
      } else {
        let bestEntry: { state: VehicleState; rig: VehicleRig } | null = null;
        let bestDist = 4.6;
        for (const v of this.vehicles) {
          const d = Math.hypot(v.state.x - this.player.x, v.state.z - this.player.z);
          if (d < bestDist) {
            bestDist = d;
            bestEntry = v;
          }
        }
        if (bestEntry) {
          this.player.inVehicleId = bestEntry.state.id;
          bestEntry.state.isTraffic = false;
          this.playerRig.root.visible = false;
          if (bestEntry.rig.riderGroup) {
            bestEntry.rig.riderGroup.visible = true;
          }
          audioEngine.playCarEnter();
          this.showBanner(
            bestEntry.state.kind === 'bike'
              ? 'SPORTBIKE · SHIFT NITRO WHEELIE · SPACE DRIFT · E EXIT'
              : 'DRIVING · SHIFT NITRO · SPACE DRIFT · E EXIT',
          );
        }
      }
    }

    // Tick weapon cooldowns & NPC dialog lifetimes
    if (this.weaponCooldown > 0) this.weaponCooldown = Math.max(0, this.weaponCooldown - dt);
    if (this.gunRecoilTimer > 0) this.gunRecoilTimer = Math.max(0, this.gunRecoilTimer - dt);
    for (let i = this.npcDialogEntries.length - 1; i >= 0; i--) {
      this.npcDialogEntries[i].ttl -= dt;
      if (this.npcDialogEntries[i].ttl <= 0) {
        this.npcDialogEntries.splice(i, 1);
      }
    }

    if (this.player.inVehicleId) {
      this.stepDrivenVehicle(input, dt);
    } else {
      const activeWeapon = getActiveWeapon(this.inventory);
      const isRanged = activeWeapon.kind === 'ranged';
      const wantsGunTrigger =
        isRanged && (input.punchJustPressed || (activeWeapon.id === 'smg' && input.fireHeld));

      // Prevent ranged weapons from triggering melee punch animation
      const moveInput = isRanged ? { ...input, punchJustPressed: false } : input;
      const ev = stepPlayerMovement(this.player, moveInput, dt, this.colliders, this.cameraYaw);

      if (ev.jumped) {
        audioEngine.playJump();
        this.emitParticles(this.player.x, this.player.y + 0.1, this.player.z, 7, 0xfef3c7, 3.2, -10, 0.16);
      }
      if (ev.landed) {
        audioEngine.playLand(ev.landSpeed / 10);
        this.emitParticles(this.player.x, this.player.y + 0.08, this.player.z, 9, 0xfde68a, 4.2, -12, 0.18);
      }
      if (ev.punchStarted) {
        audioEngine.playPunchSwing(ev.punchStep);
      }
      if (ev.punchActiveEntered || this.player.punchPhase === 'active') {
        this.resolvePlayerPunchHits();
      }
      if (wantsGunTrigger && this.weaponCooldown <= 0) {
        this.tryFireRangedWeapon(input.punchJustPressed);
      }

      // Footsteps & Sprint Dust
      const hSpeed = Math.hypot(this.player.vx, this.player.vz);
      if (this.player.isGrounded && hSpeed > 1.2) {
        this.stepSoundAccum += hSpeed * dt;
        const stepThreshold = this.player.isSprinting ? 2.15 : 1.75;
        if (this.stepSoundAccum >= stepThreshold) {
          this.stepSoundAccum = 0;
          audioEngine.playFootstep(this.player.isSprinting);
          if (this.player.isSprinting) {
            this.emitParticles(
              this.player.x,
              this.player.y + 0.08,
              this.player.z,
              3,
              0xfed7aa,
              1.6,
              -4,
              0.14,
            );
          }
        }
      }
    }

    this.stepVehicles(dt);
    this.stepEnemies(dt);
    this.stepProps(dt);
    this.stepPickups(dt);
    this.stepSpawner(dt);
  }

  private stepDrivenVehicle(input: InputState, dt: number): void {
    const entry = this.vehicles.find((v) => v.state.id === this.player.inVehicleId);
    if (!entry) {
      this.player.inVehicleId = null;
      this.playerRig.root.visible = true;
      return;
    }
    const car = entry.state;
    const isBike = car.kind === 'bike';
    const accel = -input.moveY; // W / Joystick Up = +1
    const steer = -input.moveX; // A = +1 left
    const isNitro = input.sprintHeld && accel > 0.1;
    const isDrifting = input.jumpHeld && Math.abs(car.speed) > 6.5;
    const topSpeed = isBike ? (isNitro ? 38 : 27) : isNitro ? 34 : 23;
    const accelForce = isBike ? (isNitro ? 38 : 27) : isNitro ? 34 : 23;

    if (this.screechCooldown > 0) {
      this.screechCooldown = Math.max(0, this.screechCooldown - dt);
    }

    if (Math.abs(accel) > 0.05 && !isDrifting) {
      car.speed = THREE.MathUtils.clamp(car.speed + accel * accelForce * dt, -11, topSpeed);
    } else if (isDrifting) {
      car.speed *= Math.exp(-1.15 * dt);
    } else {
      car.speed *= Math.exp(-2.8 * dt);
    }

    const maxSteer = isDrifting ? 0.56 : isBike ? 0.48 : 0.42;
    const turnRate = (isDrifting ? 4.4 : 3.1) * (isBike ? 1.28 : 1.0);
    car.steerAngle = THREE.MathUtils.lerp(car.steerAngle, steer * maxSteer, 1 - Math.exp(-13 * dt));
    const speedFactor = THREE.MathUtils.clamp(Math.abs(car.speed) / 4, 0, 1);
    const dirSign = car.speed >= 0 ? 1 : -1;
    car.yaw = normalizeAngle(car.yaw + car.steerAngle * turnRate * speedFactor * dirSign * dt);

    const targetLean = steer * speedFactor * (isBike ? 0.46 : 0.12) * dirSign;
    car.leanAngle = THREE.MathUtils.lerp(car.leanAngle, targetLean, 1 - Math.exp(-10 * dt));

    // Exhaust Nitro & Tire Drift Particles
    if (isNitro && Math.abs(car.speed) > 10) {
      const exhaustOff = isBike ? 1.15 : 2.25;
      const rx = car.x - Math.sin(car.yaw) * exhaustOff;
      const rz = car.z - Math.cos(car.yaw) * exhaustOff;
      this.emitParticles(rx, car.y + 0.35, rz, 1, 0x00f5d4, 2.2, 0, 0.15);
    }
    if (isDrifting) {
      const rearOff = isBike ? 0.85 : 1.45;
      const rx = car.x - Math.sin(car.yaw) * rearOff;
      const rz = car.z - Math.cos(car.yaw) * rearOff;
      this.emitParticles(rx, car.y + 0.18, rz, 2, 0xe2e8f0, 2.6, 2, 0.22);
      if (this.screechCooldown <= 0) {
        audioEngine.playTireScreech();
        this.screechCooldown = 0.18;
      }
    }

    const nx = car.x + Math.sin(car.yaw) * car.speed * dt;
    const nz = car.z + Math.cos(car.yaw) * car.speed * dt;
    const colRadius = isBike ? 0.9 : 1.5;
    const res = resolveCircleBuildingCollisions(nx, nz, colRadius, this.colliders);
    if (res.collided) {
      car.speed *= -0.35;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.35);
    }
    car.x = res.x;
    car.z = res.z;

    // Vehicle-vs-vehicle separation & bump physics
    for (const other of this.vehicles) {
      if (other.state.id === car.id) continue;
      const dx = car.x - other.state.x;
      const dz = car.z - other.state.z;
      const d = Math.hypot(dx, dz);
      const minSep = isBike || other.state.kind === 'bike' ? 2.0 : 2.85;
      if (d < minSep && d > 1e-4) {
        const otherIsBike = other.state.kind === 'bike';
        const selfShare = isBike === otherIsBike ? 0.5 : isBike ? 0.78 : 0.22;
        const otherShare = 1 - selfShare;
        const overlap = minSep - d;
        car.x += (dx / d) * overlap * selfShare;
        car.z += (dz / d) * overlap * selfShare;
        other.state.x -= (dx / d) * overlap * otherShare;
        other.state.z -= (dz / d) * overlap * otherShare;
        if (Math.abs(car.speed) > 8 && !( !isBike && otherIsBike )) {
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.22);
          car.speed *= 0.68;
        }
      }
    }

    car.y = groundHeightAt(car.x, car.z);
    const wheelR = isBike ? 0.33 : 0.36;
    car.wheelSpin += (car.speed / wheelR) * dt;

    this.player.x = car.x;
    this.player.y = car.y;
    this.player.z = car.z;
    this.player.facingYaw = car.yaw;
    this.player.isSprinting = isNitro;

    // Gentle camera chase behind vehicle
    if (!this.isDraggingCamera) {
      const desiredCamYaw = normalizeAngle(car.yaw + Math.PI);
      this.cameraYaw = lerpAngle(this.cameraYaw, desiredCamYaw, 1 - Math.exp(-3.5 * dt));
    }

    // Ram enemies (instant lethal hit on car or bike!) & break props
    if (Math.abs(car.speed) >= 2.6) {
      const hitRadius = isBike ? 1.5 : 2.1;
      for (const e of this.enemies) {
        if (e.state.isKO) continue;
        if (
          checkVehicleHitNpc(
            car.x,
            car.z,
            car.yaw,
            car.kind,
            car.speed,
            e.state.x,
            e.state.z,
            e.state.radius,
          )
        ) {
          const lethalDmg = computeVehicleRamDamage(car.speed, e.state.hp);
          const knock = Math.max(18, Math.abs(car.speed) * 1.1);
          this.damageEnemy(e.state, e.rig, lethalDmg, car.yaw, knock, car.kind);
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.42);
          audioEngine.playPunchHit(true);
        }
      }
      for (const p of this.props) {
        if (p.state.broken) continue;
        const d = Math.hypot(p.state.x - car.x, p.state.z - car.z);
        if (d < hitRadius) {
          p.state.broken = true;
          p.state.respawnTimer = 18;
          p.group.visible = false;
          if (p.state.kind === 'hydrant') {
            this.emitParticles(p.state.x, p.state.y + 0.8, p.state.z, 24, 0x38bdf8, 8.5, -16, 0.2);
            this.addHeat(14);
          } else {
            this.emitParticles(p.state.x, p.state.y + 0.5, p.state.z, 16, 0xfbbf24, 6.5, -15, 0.18);
            this.spawnPickup('cash', p.state.x, p.state.z, 45);
          }
          audioEngine.playPunchHit(false);
        }
      }
    }
  }

  private tryFireRangedWeapon(justPressed: boolean): void {
    const active = getActiveWeapon(this.inventory);
    if (active.id !== 'pistol' && active.id !== 'smg') return;
    const def = WEAPON_DEFS[active.id];

    if (!consumeActiveAmmo(this.inventory)) {
      if (justPressed) {
        audioEngine.playDryFire();
        this.showBanner('OUT OF AMMO · PRESS Q TO SWITCH');
        this.weaponCooldown = 0.22;
      }
      this.emitHud();
      return;
    }

    this.weaponCooldown = def.cooldown;
    this.gunRecoilTimer = 0.2;
    audioEngine.playGunshot(active.id);
    this.cameraTrauma = Math.min(1, this.cameraTrauma + (active.id === 'pistol' ? 0.2 : 0.13));

    // Gentle forward aim assist within ±18° cone so third-person gunplay feels crisp
    let aimYaw = this.player.facingYaw;
    const fx = Math.sin(this.player.facingYaw);
    const fz = Math.cos(this.player.facingYaw);
    let bestTargetDist = def.range;
    for (const e of this.enemies) {
      if (e.state.isKO) continue;
      const dx = e.state.x - this.player.x;
      const dz = e.state.z - this.player.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.8 || dist > bestTargetDist) continue;
      const dot = (dx / dist) * fx + (dz / dist) * fz;
      if (dot > 0.94) {
        bestTargetDist = dist;
        aimYaw = Math.atan2(dx, dz);
        this.player.facingYaw = aimYaw;
      }
    }

    const shotYaw = aimYaw + (Math.random() - 0.5) * def.spreadRad * 2;
    const dirX = Math.sin(shotYaw);
    const dirZ = Math.cos(shotYaw);
    const muzzleX = this.player.x + dirX * 0.65;
    const muzzleY = this.player.y + 1.32;
    const muzzleZ = this.player.z + dirZ * 0.65;

    let hitDist = def.range;
    let hitEnemy: { state: EnemyState; rig: ArticulatedCharacterRig } | null = null;
    let hitProp: { state: PropState; group: THREE.Group; flashMat: THREE.MeshStandardMaterial } | null = null;

    // 1. Check ray intersection with buildings (stops bullets behind walls)
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      const tMinX = ((dirX >= 0 ? c.minX : c.maxX) - muzzleX) / (Math.abs(dirX) < 1e-5 ? 1e-5 : dirX);
      const tMaxX = ((dirX >= 0 ? c.maxX : c.minX) - muzzleX) / (Math.abs(dirX) < 1e-5 ? 1e-5 : dirX);
      const tMinZ = ((dirZ >= 0 ? c.minZ : c.maxZ) - muzzleZ) / (Math.abs(dirZ) < 1e-5 ? 1e-5 : dirZ);
      const tMaxZ = ((dirZ >= 0 ? c.maxZ : c.minZ) - muzzleZ) / (Math.abs(dirZ) < 1e-5 ? 1e-5 : dirZ);
      const tEnter = Math.max(Math.min(tMinX, tMaxX), Math.min(tMinZ, tMaxZ));
      const tExit = Math.min(Math.max(tMinX, tMaxX), Math.max(tMinZ, tMaxZ));
      if (tExit >= Math.max(0, tEnter) && tEnter > 0 && tEnter < hitDist) {
        hitDist = tEnter;
      }
    }

    // 2. Check closest enemy along shot ray
    for (const e of this.enemies) {
      if (e.state.isKO) continue;
      const rx = e.state.x - muzzleX;
      const rz = e.state.z - muzzleZ;
      const proj = rx * dirX + rz * dirZ;
      if (proj < 0 || proj >= hitDist) continue;
      const perpSq = rx * rx + rz * rz - proj * proj;
      const r = e.state.radius + 0.35;
      if (perpSq <= r * r) {
        hitDist = proj;
        hitEnemy = e;
        hitProp = null;
      }
    }

    // 3. Check breakable street props along shot ray
    for (const p of this.props) {
      if (p.state.broken) continue;
      const rx = p.state.x - muzzleX;
      const rz = p.state.z - muzzleZ;
      const proj = rx * dirX + rz * dirZ;
      if (proj < 0 || proj >= hitDist) continue;
      const perpSq = rx * rx + rz * rz - proj * proj;
      const r = p.state.radius + 0.25;
      if (perpSq <= r * r) {
        hitDist = proj;
        hitProp = p;
        hitEnemy = null;
      }
    }

    this.spawnTracer(
      muzzleX,
      muzzleY,
      muzzleZ,
      shotYaw,
      hitDist,
      active.id === 'smg' ? 0x00f5d4 : 0xfef08a,
    );
    this.emitParticles(muzzleX, muzzleY, muzzleZ, 4, 0xfef08a, 4.5, -4, 0.11);

    if (hitEnemy) {
      this.damageEnemy(hitEnemy.state, hitEnemy.rig, def.damage, shotYaw, def.knockback, 'weapon');
      this.comboCount += 1;
      this.comboDecayTimer = 3.2;
      audioEngine.playPunchHit(active.id === 'pistol');
    } else if (hitProp) {
      hitProp.state.hp -= def.damage;
      hitProp.state.hitFlashTimer = 0.08;
      if (hitProp.state.hp <= 0) {
        hitProp.state.broken = true;
        hitProp.state.respawnTimer = 18;
        hitProp.group.visible = false;
        if (hitProp.state.kind === 'hydrant') {
          this.emitParticles(hitProp.state.x, hitProp.state.y + 0.8, hitProp.state.z, 24, 0x38bdf8, 8.5, -16, 0.2);
          this.addHeat(14);
        } else {
          this.emitParticles(hitProp.state.x, hitProp.state.y + 0.5, hitProp.state.z, 16, 0xfbbf24, 6.5, -15, 0.18);
          this.spawnPickup('cash', hitProp.state.x, hitProp.state.z, 45);
        }
      } else {
        this.emitParticles(hitProp.state.x, hitProp.state.y + 0.5, hitProp.state.z, 6, 0xfef08a, 4.5, -12, 0.14);
      }
    } else if (hitDist < def.range) {
      // Bullet spark on building wall
      this.emitParticles(
        muzzleX + dirX * hitDist,
        muzzleY,
        muzzleZ + dirZ * hitDist,
        5,
        0xfef08a,
        4.2,
        -12,
        0.12,
      );
    }

    this.emitHud();
  }

  private spawnTracer(
    x: number,
    y: number,
    z: number,
    yaw: number,
    length: number,
    colorHex: number,
  ): void {
    const slot = this.tracers[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % MAX_TRACERS;
    slot.active = true;
    slot.x = x + Math.sin(yaw) * (length * 0.5);
    slot.y = y;
    slot.z = z + Math.cos(yaw) * (length * 0.5);
    slot.yaw = yaw;
    slot.length = Math.max(0.5, length);
    slot.maxLife = 0.095;
    slot.life = slot.maxLife;
    slot.color.setHex(colorHex);
  }

  private updateTracers(dt: number): void {
    for (let i = 0; i < MAX_TRACERS; i++) {
      const t = this.tracers[i];
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        _m4.makeScale(0, 0, 0);
        this.tracerMesh.setMatrixAt(i, _m4);
        continue;
      }
      const wScale = 0.4 + 0.6 * (t.life / t.maxLife);
      _v1.set(t.x, t.y, t.z);
      _quat.setFromEuler(new THREE.Euler(0, t.yaw, 0));
      _scale.set(wScale, wScale, t.length);
      _m4.compose(_v1, _quat, _scale);
      this.tracerMesh.setMatrixAt(i, _m4);
      this.tracerMesh.setColorAt(i, t.color);
    }
    this.tracerMesh.instanceMatrix.needsUpdate = true;
    if (this.tracerMesh.instanceColor) this.tracerMesh.instanceColor.needsUpdate = true;
  }

  private resolvePlayerPunchHits(): void {
    const active = getActiveWeapon(this.inventory);
    const isBat = active.id === 'bat';
    const impact = computePunchImpact(this.player.punchComboStep);
    const dmg = isBat ? Math.round(WEAPON_DEFS.bat.damage * (this.player.punchComboStep === 2 ? 1.3 : 1)) : impact.damage;
    const reach = isBat ? WEAPON_DEFS.bat.reach : impact.reach;
    const knockback = isBat ? WEAPON_DEFS.bat.knockback : impact.knockback;
    const isHeavy = isBat || this.player.punchComboStep === 2;
    let landedAny = false;

    // Check Enemies
    for (const e of this.enemies) {
      if (e.state.isKO || this.player.punchHitIds.includes(e.state.id)) continue;
      const hit = checkMeleeHit(
        this.player.x,
        this.player.z,
        this.player.facingYaw,
        e.state.x,
        e.state.z,
        e.state.radius,
        reach,
      );
      if (hit) {
        this.player.punchHitIds.push(e.state.id);
        this.damageEnemy(e.state, e.rig, dmg, this.player.facingYaw, knockback, 'weapon');
        landedAny = true;
      }
    }

    // Check Breakable Street Props (Crates & Fire Hydrants)
    for (const p of this.props) {
      if (p.state.broken || this.player.punchHitIds.includes(p.state.id)) continue;
      const hit = checkMeleeHit(
        this.player.x,
        this.player.z,
        this.player.facingYaw,
        p.state.x,
        p.state.z,
        p.state.radius,
        reach,
      );
      if (hit) {
        this.player.punchHitIds.push(p.state.id);
        p.state.hp -= dmg;
        p.state.hitFlashTimer = 0.08;
        landedAny = true;
        if (p.state.hp <= 0) {
          p.state.broken = true;
          p.state.respawnTimer = 18;
          p.group.visible = false;
          if (p.state.kind === 'hydrant') {
            this.emitParticles(p.state.x, p.state.y + 0.8, p.state.z, 26, 0x38bdf8, 8.5, -16, 0.2);
            this.addHeat(14);
          } else {
            this.emitParticles(p.state.x, p.state.y + 0.5, p.state.z, 18, 0xfbbf24, 6.5, -15, 0.18);
            this.spawnPickup('cash', p.state.x, p.state.z, 45);
          }
        } else {
          this.emitParticles(p.state.x, p.state.y + 0.5, p.state.z, 8, 0xfef08a, 4.5, -12, 0.14);
        }
      }
    }

    if (landedAny) {
      audioEngine.playPunchHit(isHeavy);
      this.hitstopTimer = impact.hitstop;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + impact.shakeTrauma);
      this.comboCount += 1;
      this.comboDecayTimer = 3.2;
    }
  }

  private triggerNpcHitDialog(
    en: EnemyState,
    hitBy: 'car' | 'bike' | 'weapon',
    lethal: boolean,
  ): void {
    const onRoad = isPointOnRoad(en.x, en.z);
    // Avoid spamming duplicate dialog for the same NPC unless hit lethally on road
    const existing = this.npcDialogEntries.find((d) => d.id === en.id);
    if (existing && !lethal) return;
    if (!onRoad && hitBy === 'weapon' && existing) return;

    const picked = pickNpcHitDialog(en.archetype, hitBy, onRoad, this.dialogSeed++);
    audioEngine.playNpcReaction(en.archetype, lethal);

    if (existing) {
      existing.speaker = picked.speaker;
      existing.text = picked.text;
      existing.tone = picked.tone;
      existing.x = en.x;
      existing.y = en.y;
      existing.z = en.z;
      existing.ttl = 2.6;
    } else {
      this.npcDialogEntries.push({
        id: en.id,
        speaker: picked.speaker,
        text: picked.text,
        tone: picked.tone,
        x: en.x,
        y: en.y,
        z: en.z,
        ttl: 2.6,
      });
      if (this.npcDialogEntries.length > 3) {
        this.npcDialogEntries.shift();
      }
    }
    this.emitHud();
  }

  private damageEnemy(
    en: EnemyState,
    rig: ArticulatedCharacterRig,
    dmg: number,
    hitYaw: number,
    knockback: number,
    hitBy: 'car' | 'bike' | 'weapon' = 'weapon',
  ): void {
    en.hp -= dmg;
    en.hitFlashTimer = 0.075;
    en.aggro = true;
    en.attackPhase = 'idle';
    en.hasAttackToken = false;
    en.vx += Math.sin(hitYaw) * knockback;
    en.vz += Math.cos(hitYaw) * knockback;

    this.emitParticles(en.x, en.y + 1.15, en.z, 14, 0xff2a85, 6.2, -16, 0.16);
    this.addHeat(en.archetype === 'officer' ? 24 : 16);

    const lethal = en.hp <= 0 && !en.isKO;
    if (isPointOnRoad(en.x, en.z) || hitBy === 'car' || hitBy === 'bike' || lethal) {
      this.triggerNpcHitDialog(en, hitBy, lethal);
    }

    if (lethal) {
      en.isKO = true;
      en.koTimer = 0.01;
      this.kos += 1;
      this.emitParticles(en.x, en.y + 1.0, en.z, 22, 0x00f5d4, 7.5, -14, 0.2);
      const dropCash = en.archetype === 'heavy' ? 150 : en.archetype === 'officer' ? 100 : 65;
      this.spawnPickup('cash', en.x, en.z, dropCash);
      if (en.archetype === 'officer' || en.archetype === 'heavy' || Math.random() < 0.35) {
        this.spawnPickup('ammo', en.x - 0.55, en.z + 0.35, 24);
      }
      if (this.player.hp < 75 && Math.random() < 0.45) {
        this.spawnPickup('health', en.x + 0.6, en.z, 25);
      }
    }
    void rig;
  }

  private addHeat(amount: number): void {
    const prevStars = this.wantedStars;
    this.heat = Math.min(420, this.heat + amount);
    this.wantedStars = calculateWantedLevel(this.heat);
    if (this.wantedStars > this.peakWanted) {
      this.peakWanted = this.wantedStars;
    }
    if (this.wantedStars > prevStars) {
      audioEngine.playSirenChirp();
      this.showBanner(`WANTED LEVEL ${this.wantedStars} ★`);
    }
    this.emitHud();
  }

  private stepVehicles(dt: number): void {
    for (const v of this.vehicles) {
      const car = v.state;
      const wheelR = car.kind === 'bike' ? 0.33 : 0.36;
      if (car.id === this.player.inVehicleId) continue;

      if (car.isTraffic) {
        // Smart Traffic Lane Spacing: brake smoothly behind slower vehicles or pedestrians ahead
        const baseCruise = car.kind === 'bike' ? 14.5 : 11.6;
        let desiredSpeed = baseCruise;

        for (const other of this.vehicles) {
          if (other === v) continue;
          if (Math.abs(other.state.x - car.x) < 2.3) {
            const dzAhead = (other.state.z - car.z) * car.trafficDir;
            if (dzAhead > 0 && dzAhead < 12.5) {
              desiredSpeed = dzAhead < 6.5 ? 0 : Math.min(desiredSpeed, Math.max(0, other.state.speed * 0.9));
            }
          }
        }

        if (!this.player.inVehicleId && Math.abs(this.player.x - car.x) < 2.1) {
          const playerAhead = (this.player.z - car.z) * car.trafficDir;
          if (playerAhead > 0 && playerAhead < 7.5) {
            desiredSpeed = 0;
          }
        }

        car.speed = THREE.MathUtils.lerp(car.speed, desiredSpeed, 1 - Math.exp(-5.5 * dt));
        car.z += car.trafficDir * car.speed * dt;
        if (car.z > 375) car.z = -375;
        if (car.z < -375) car.z = 375;
        car.y = groundHeightAt(car.x, car.z);
        car.wheelSpin += (car.speed / wheelR) * dt;
        car.leanAngle = THREE.MathUtils.lerp(car.leanAngle, 0, 1 - Math.exp(-8 * dt));
      } else {
        car.speed *= Math.exp(-3 * dt);
        car.wheelSpin += (car.speed / wheelR) * dt;
        car.leanAngle = THREE.MathUtils.lerp(car.leanAngle, 0, 1 - Math.exp(-8 * dt));
      }

      v.rig.root.position.set(car.x, car.y, car.z);
      v.rig.root.rotation.y = car.yaw;
      v.rig.leanPivot.rotation.z = -car.leanAngle;
      v.rig.leanPivot.rotation.x = 0;
      for (const w of v.rig.wheels) w.rotation.x = car.wheelSpin;
      for (const sp of v.rig.steerPivots) sp.rotation.y = car.steerAngle;
    }

    // Update driven car/bike visual transform too (including bike turn lean & nitro wheelie)
    if (this.player.inVehicleId) {
      const entry = this.vehicles.find((v) => v.state.id === this.player.inVehicleId);
      if (entry) {
        const isWheelie = entry.state.kind === 'bike' && this.player.isSprinting && entry.state.speed > 8;
        entry.rig.root.position.set(entry.state.x, entry.state.y, entry.state.z);
        entry.rig.root.rotation.y = entry.state.yaw;
        entry.rig.leanPivot.rotation.z = -entry.state.leanAngle;
        entry.rig.leanPivot.rotation.x = THREE.MathUtils.lerp(
          entry.rig.leanPivot.rotation.x,
          isWheelie ? -0.17 : 0,
          1 - Math.exp(-10 * dt),
        );
        for (const w of entry.rig.wheels) w.rotation.x = entry.state.wheelSpin;
        for (const sp of entry.rig.steerPivots) sp.rotation.y = entry.state.steerAngle;
      }
    }
  }

  private stepEnemies(dt: number): void {
    // Count currently active attack tokens (max 2 concurrent windups/swings)
    let usedTokens = 0;
    for (const e of this.enemies) {
      if (e.state.hasAttackToken) usedTokens++;
    }

    // Snapshot moving vehicles once per frame for smart traffic avoidance & crosswalk AI
    const movingVehicles = this.vehicles
      .filter((v) => Math.abs(v.state.speed) > 1.0)
      .map((v) => ({
        x: v.state.x,
        z: v.state.z,
        yaw: v.state.yaw,
        speed: v.state.speed,
      }));

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const { state: en, rig } = this.enemies[i];

      if (en.hitFlashTimer > 0) {
        en.hitFlashTimer = Math.max(0, en.hitFlashTimer - dt);
      }
      if (en.dodgeCooldown > 0) {
        en.dodgeCooldown = Math.max(0, en.dodgeCooldown - dt);
      }

      if (en.isKO) {
        en.koTimer += dt;
        en.vx *= Math.exp(-8 * dt);
        en.vz *= Math.exp(-8 * dt);
        en.x += en.vx * dt;
        en.z += en.vz * dt;
        rig.root.position.set(en.x, groundHeightAt(en.x, en.z), en.z);
        rig.root.rotation.y = en.facingYaw;
        animateCharacterRig(rig, {
          stridePhase: en.stridePhase,
          horizSpeed: 0,
          isSprinting: false,
          isGrounded: true,
          vy: 0,
          punchPhase: 'none',
          punchTimer: 0,
          punchComboStep: 0,
          squashX: 1,
          squashY: 1,
          elapsed: this.elapsed,
          isKO: true,
          koTimer: en.koTimer,
        });
        if (en.koTimer > 0.48) {
          this.scene.remove(rig.root);
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // Flash police shoulder beacon
      if (rig.beaconMesh) {
        const isBlue = Math.floor(this.elapsed * 8) % 2 === 0;
        const mat = rig.beaconMesh.material as THREE.MeshStandardMaterial;
        mat.color.setHex(isBlue ? 0x3b82f6 : 0xef4444);
        mat.emissive.setHex(isBlue ? 0x3b82f6 : 0xef4444);
      }

      // Hit flash emissive feedback
      for (let m = 0; m < rig.flashMaterials.length; m++) {
        const mat = rig.flashMaterials[m];
        if (en.hitFlashTimer > 0) {
          mat.emissive.setHex(0xffffff);
          mat.emissiveIntensity = 1.1;
        } else {
          mat.emissive.setHex(rig.baseEmissives[m]);
          mat.emissiveIntensity = rig.baseEmissives[m] === 0 ? 0 : 0.15;
        }
      }

      const dx = this.player.x - en.x;
      const dz = this.player.z - en.z;
      const dist = Math.hypot(dx, dz);

      if (en.archetype !== 'bystander') {
        if (!en.aggro && dist < 13.5) {
          en.aggro = true;
        }
        if (en.archetype === 'officer' || en.archetype === 'heavy') {
          en.aggro = true;
        }
      }

      let targetVx = 0;
      let targetVz = 0;

      if (en.attackPhase === 'windup') {
        en.attackTimer -= dt;
        en.facingYaw = lerpAngle(en.facingYaw, Math.atan2(dx, dz), 1 - Math.exp(-8 * dt));
        if (en.attackTimer <= 0) {
          en.attackPhase = 'active';
          en.attackTimer = 0.15;
          if (en.archetype === 'officer') {
            en.vx += Math.sin(en.facingYaw) * 8.5;
            en.vz += Math.cos(en.facingYaw) * 8.5;
          }
          const hitReach = en.archetype === 'heavy' ? 2.4 : 1.75;
          if (!this.player.inVehicleId && dist < hitReach && this.player.invulnTimer <= 0) {
            const dmg = en.archetype === 'heavy' ? 22 : en.archetype === 'officer' ? 14 : 10;
            this.damagePlayer(dmg, en.facingYaw);
          }
        }
      } else if (en.attackPhase === 'active') {
        en.attackTimer -= dt;
        if (en.attackTimer <= 0) {
          en.attackPhase = 'cooldown';
          en.attackTimer = en.archetype === 'officer' ? 0.85 : 1.1;
          if (en.hasAttackToken) {
            en.hasAttackToken = false;
            usedTokens = Math.max(0, usedTokens - 1);
          }
        }
      } else {
        if (en.attackPhase === 'cooldown') {
          en.attackTimer -= dt;
          if (en.attackTimer <= 0) en.attackPhase = 'idle';
        }

        en.patrolTimer -= dt;
        if (en.patrolTimer <= 0) {
          en.patrolDir *= -1;
          en.patrolTimer = 4 + Math.random() * 4;
          en.sidewalkX = nearestSidewalkX(en.x);
        }

        const decision = computeSmartNpcSteer({
          npcX: en.x,
          npcZ: en.z,
          npcRadius: en.radius,
          npcSpeed: en.speed,
          archetype: en.archetype,
          aggro: en.aggro,
          flankSign: en.flankSign,
          sidewalkX: en.sidewalkX,
          patrolDir: en.patrolDir,
          playerX: this.player.x,
          playerZ: this.player.z,
          playerVx: this.player.vx,
          playerVz: this.player.vz,
          wantedStars: this.wantedStars,
          vehicles: movingVehicles,
          colliders: this.colliders,
        });

        targetVx = decision.vx;
        targetVz = decision.vz;

        if (decision.behavior === 'dodge' && en.dodgeCooldown <= 0) {
          en.dodgeCooldown = 0.7;
          en.vx = decision.vx * 1.15;
          en.vz = decision.vz * 1.15;
        } else if (
          decision.behavior === 'attack_ready' &&
          en.archetype !== 'bystander' &&
          en.attackPhase === 'idle' &&
          usedTokens < 2 &&
          !this.player.inVehicleId
        ) {
          en.attackPhase = 'windup';
          en.attackTimer = en.archetype === 'heavy' ? 0.62 : 0.44;
          en.hasAttackToken = true;
          usedTokens++;
        }

        if (en.aggro && en.archetype !== 'bystander' && decision.behavior !== 'dodge') {
          const inv = 1 / Math.max(0.1, dist);
          en.facingYaw = lerpAngle(en.facingYaw, Math.atan2(dx * inv, dz * inv), 1 - Math.exp(-10 * dt));
        }
      }

      const blend = 1 - Math.exp(-10 * dt);
      en.vx += (targetVx - en.vx) * blend;
      en.vz += (targetVz - en.vz) * blend;

      const res = resolveCircleBuildingCollisions(
        en.x + en.vx * dt,
        en.z + en.vz * dt,
        en.radius,
        this.colliders,
      );
      en.x = res.x;
      en.z = res.z;

      if (res.collided) {
        en.stuckTimer += dt;
        if (en.stuckTimer > 0.6) {
          en.patrolDir *= -1;
          en.flankSign = en.flankSign === 1 ? -1 : 1;
          en.stuckTimer = 0;
        }
      } else {
        en.stuckTimer = Math.max(0, en.stuckTimer - dt);
      }

      // NPC-to-NPC solid separation so pedestrians and enemies never overlap
      for (let j = i - 1; j >= 0; j--) {
        const other = this.enemies[j].state;
        if (other.isKO) continue;
        const ndx = en.x - other.x;
        const ndz = en.z - other.z;
        const nDist = Math.hypot(ndx, ndz);
        const minNpcSep = en.radius + other.radius + 0.12;
        if (nDist < minNpcSep && nDist > 1e-4) {
          const push = (minNpcSep - nDist) * 0.5;
          en.x += (ndx / nDist) * push;
          en.z += (ndz / nDist) * push;
          other.x -= (ndx / nDist) * push;
          other.z -= (ndz / nDist) * push;
        }
      }

      // Solid separation so enemies never clip inside player's body
      if (!this.player.inVehicleId) {
        const sdx = en.x - this.player.x;
        const sdz = en.z - this.player.z;
        const sDist = Math.hypot(sdx, sdz);
        const minSep = 0.5 + en.radius;
        if (sDist < minSep && sDist > 1e-4) {
          const push = minSep - sDist;
          en.x += (sdx / sDist) * push;
          en.z += (sdz / sDist) * push;
        }
      }
      en.y = groundHeightAt(en.x, en.z);

      const spd = Math.hypot(en.vx, en.vz);
      if (spd > 0.3 && en.attackPhase === 'idle') {
        if (!en.aggro || en.archetype === 'bystander') {
          en.facingYaw = lerpAngle(en.facingYaw, Math.atan2(en.vx, en.vz), 1 - Math.exp(-10 * dt));
        }
        en.stridePhase = (en.stridePhase + spd * dt * 1.65) % (Math.PI * 2);
      }

      rig.root.position.set(en.x, en.y, en.z);
      rig.root.rotation.y = en.facingYaw;
      animateCharacterRig(rig, {
        stridePhase: en.stridePhase,
        horizSpeed: spd,
        isSprinting: spd > 5.2,
        isGrounded: true,
        vy: 0,
        punchPhase: 'none',
        punchTimer: 0,
        punchComboStep: 0,
        squashX: 1,
        squashY: 1,
        elapsed: this.elapsed,
        enemyAttackPhase: en.attackPhase,
      });
    }
  }

  private damagePlayer(amount: number, hitYaw: number): void {
    this.player.hp = Math.max(0, this.player.hp - amount);
    this.player.invulnTimer = 0.45;
    this.player.hitFlashTimer = 0.1;
    this.player.vx += Math.sin(hitYaw) * 6.5;
    this.player.vz += Math.cos(hitYaw) * 6.5;
    this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.45);
    audioEngine.playPlayerHurt();
    this.emitParticles(this.player.x, this.player.y + 1.1, this.player.z, 10, 0xef4444, 5.2, -14, 0.16);

    if (this.player.hp <= 0) {
      audioEngine.playGameOver();
      if (this.cash > this.bestCash) {
        this.bestCash = this.cash;
        try {
          localStorage.setItem('vice_palm_best_cash', String(this.bestCash));
        } catch {
          // ignore
        }
      }
      this.runStats = {
        cash: this.cash,
        kos: this.kos,
        peakWanted: this.peakWanted,
        timeSurvived: this.timeSurvived,
        bestCash: this.bestCash,
        reason: this.wantedStars >= 1 ? 'busted' : 'wasted',
      };
      this.setPhase('gameover');
    }
  }

  private stepProps(dt: number): void {
    for (const p of this.props) {
      if (p.state.broken) {
        p.state.respawnTimer -= dt;
        if (p.state.respawnTimer <= 0) {
          p.state.broken = false;
          p.state.hp = p.state.kind === 'crate' ? 35 : 55;
          p.group.visible = true;
        }
      } else if (p.state.hitFlashTimer > 0) {
        p.state.hitFlashTimer = Math.max(0, p.state.hitFlashTimer - dt);
        p.flashMat.emissive.setHex(p.state.hitFlashTimer > 0 ? 0xffffff : 0x000000);
        p.flashMat.emissiveIntensity = p.state.hitFlashTimer > 0 ? 0.9 : 0;
      }
    }
  }

  private stepPickups(dt: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.state.bobPhase += dt * 3.4;
      pk.mesh.position.y = pk.state.y + 0.45 + Math.sin(pk.state.bobPhase) * 0.14;
      pk.mesh.rotation.y += dt * 2.4;

      const d = Math.hypot(pk.state.x - this.player.x, pk.state.z - this.player.z);
      if (d < 1.35) {
        if (pk.state.kind === 'cash') {
          this.cash += pk.state.amount;
          if (this.cash > this.bestCash) this.bestCash = this.cash;
          this.emitParticles(pk.state.x, pk.state.y + 0.6, pk.state.z, 10, 0x4ade80, 4.5, -8, 0.15);
        } else if (pk.state.kind === 'ammo') {
          addAmmoToInventory(this.inventory, pk.state.amount, Math.round(pk.state.amount * 1.5));
          this.emitParticles(pk.state.x, pk.state.y + 0.6, pk.state.z, 10, 0xf59e0b, 4.5, -8, 0.15);
          this.showBanner(`AMMO +${pk.state.amount}`);
        } else {
          this.player.hp = Math.min(this.player.maxHp, this.player.hp + pk.state.amount);
          this.emitParticles(pk.state.x, pk.state.y + 0.6, pk.state.z, 10, 0xff2a85, 4.5, -8, 0.15);
        }
        audioEngine.playPickup(pk.state.kind);
        this.scene.remove(pk.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  private stepSpawner(dt: number): void {
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    const maxActive = Math.min(18, 9 + this.wantedStars * 2);
    const activeCount = this.enemies.filter((e) => !e.state.isKO).length;
    this.spawnTimer = Math.max(1.6, 3.8 - this.wantedStars * 0.45);

    if (activeCount >= maxActive) return;

    // Spawn around player at a readable 14–28m distance along sidewalks within the 760m city
    const sign = Math.random() > 0.5 ? 1 : -1;
    const sz = THREE.MathUtils.clamp(
      this.player.z + sign * (14 + Math.random() * 14),
      WORLD_LIMITS.minZ + 12,
      WORLD_LIMITS.maxZ - 12,
    );
    const rawX = THREE.MathUtils.clamp(
      this.player.x + (Math.random() - 0.5) * 42,
      WORLD_LIMITS.minX + 8,
      21,
    );
    const sx = nearestSidewalkX(rawX);

    let arch: EnemyArchetype = Math.random() < 0.35 ? 'bystander' : 'bruiser';
    if (this.wantedStars >= 2 && Math.random() < 0.35) arch = 'heavy';
    else if (this.wantedStars >= 1 && Math.random() < 0.68) arch = 'officer';

    this.spawnEnemy(arch, sx, sz, this.wantedStars >= 1 && arch !== 'bystander');
  }

  private updateCameraAndVisuals(dt: number): void {
    if (this.phase === 'title') {
      // Atmospheric Live World Camera Tour gliding down Ocean Drive at sunset
      const t = this.elapsed * 0.18;
      const tourZ = Math.sin(t) * 32;
      const tourX = 18 + Math.cos(t * 0.7) * 5;
      _v1.set(tourX, 7.5 + Math.sin(t * 1.4) * 1.2, tourZ);
      _v2.set(-14, 4.5, tourZ - 14);
      this.camera.position.lerp(_v1, 1 - Math.exp(-4 * dt));
      this.cameraLook.lerp(_v2, 1 - Math.exp(-4 * dt));
      this.camera.lookAt(this.cameraLook);

      // Keep idle player & traffic alive on title tour
      this.playerRig.root.position.set(this.player.x, this.player.y, this.player.z);
      this.playerRig.root.rotation.y = this.player.facingYaw;
      animateCharacterRig(this.playerRig, {
        stridePhase: 0,
        horizSpeed: 0,
        isSprinting: false,
        isGrounded: true,
        vy: 0,
        punchPhase: 'none',
        punchTimer: 0,
        punchComboStep: 0,
        squashX: 1,
        squashY: 1,
        elapsed: this.elapsed,
      });
      this.stepVehicles(dt * 0.6);
      return;
    }

    // Update protagonist mesh & procedural skeletal animation
    const hSpeed = Math.hypot(this.player.vx, this.player.vz);
    this.playerRig.root.position.set(this.player.x, this.player.y, this.player.z);
    this.playerRig.root.rotation.y = this.player.facingYaw;

    // Player hit flash
    for (let m = 0; m < this.playerRig.flashMaterials.length; m++) {
      const mat = this.playerRig.flashMaterials[m];
      if (this.player.hitFlashTimer > 0) {
        mat.emissive.setHex(0xffffff);
        mat.emissiveIntensity = 1.0;
      } else {
        mat.emissive.setHex(this.playerRig.baseEmissives[m]);
        mat.emissiveIntensity = this.playerRig.baseEmissives[m] === 0 ? 0 : 0.15;
      }
    }

    animateCharacterRig(this.playerRig, {
      stridePhase: this.player.stridePhase,
      horizSpeed: hSpeed,
      isSprinting: this.player.isSprinting,
      isGrounded: this.player.isGrounded,
      vy: this.player.vy,
      punchPhase: this.player.punchPhase,
      punchTimer: this.player.punchTimer,
      punchComboStep: this.player.punchComboStep,
      squashX: this.player.squashX,
      squashY: this.player.squashY,
      elapsed: this.elapsed,
      equippedWeapon: getActiveWeapon(this.inventory).id,
      gunRecoilTimer: this.gunRecoilTimer,
    });

    // Damped Third-Person Camera with Wall Pull-In Raycast & Trauma Shake
    const inCar = Boolean(this.player.inVehicleId);
    const camDist = inCar ? 8.2 : 6.0;
    const targetHeight = inCar ? 1.9 : 1.55;

    _v2.set(this.player.x, this.player.y + targetHeight, this.player.z);
    const cosP = Math.cos(this.cameraPitch);
    const desiredCamX = _v2.x + Math.sin(this.cameraYaw) * cosP * camDist;
    const desiredCamY = _v2.y + Math.sin(this.cameraPitch) * camDist;
    const desiredCamZ = _v2.z + Math.cos(this.cameraYaw) * cosP * camDist;

    _v1.set(desiredCamX, desiredCamY, desiredCamZ);

    // Wall pull-in raycast against building facades
    _v3.subVectors(_v1, _v2);
    const rayLen = _v3.length();
    if (rayLen > 0.1 && this.buildingMeshes.length > 0) {
      _v3.normalize();
      _raycaster.set(_v2, _v3);
      _raycaster.far = rayLen;
      const hits = _raycaster.intersectObjects(this.buildingMeshes, true);
      if (hits.length > 0) {
        const safeDist = Math.max(1.4, hits[0].distance - 0.45);
        _v1.copy(_v2).addScaledVector(_v3, safeDist);
      }
    }

    const camDamp = 1 - Math.exp(-12 * dt);
    this.cameraPos.lerp(_v1, camDamp);
    this.cameraLook.lerp(_v2, 1 - Math.exp(-15 * dt));

    // Trauma * trauma shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.cameraTrauma > 0) {
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.8);
      const shake = this.cameraTrauma * this.cameraTrauma;
      shakeX = (Math.random() * 2 - 1) * shake * 0.35;
      shakeY = (Math.random() * 2 - 1) * shake * 0.28;
    }

    this.camera.position.set(
      this.cameraPos.x + shakeX,
      Math.max(0.8, this.cameraPos.y + shakeY),
      this.cameraPos.z,
    );
    this.camera.lookAt(this.cameraLook);

    // Sprint / Nitro / Driving FOV Kick
    const targetFov = inCar ? (this.player.isSprinting ? 76 : 69) : this.player.isSprinting ? 67 : 60;
    if (Math.abs(targetFov - this.currentFov) > 0.05) {
      this.currentFov += (targetFov - this.currentFov) * (1 - Math.exp(-8 * dt));
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Keep tight directional shadow frustum centered around player
    this.sunLight.position.set(this.player.x + 55, 38, this.player.z - 28);
    this.sunLight.target.position.set(this.player.x, 0, this.player.z);
    this.sunLight.target.updateMatrixWorld();
  }

  private emitHud(): void {
    const blips: RadarBlip[] = [];
    for (const e of this.enemies) {
      if (e.state.isKO) continue;
      blips.push({
        x: e.state.x,
        z: e.state.z,
        kind:
          e.state.archetype === 'officer'
            ? 'officer'
            : e.state.archetype === 'heavy'
              ? 'heavy'
              : 'enemy',
      });
    }
    for (const v of this.vehicles) {
      blips.push({ x: v.state.x, z: v.state.z, kind: 'vehicle' });
    }
    for (const p of this.pickups) {
      blips.push({ x: p.state.x, z: p.state.z, kind: 'pickup' });
    }

    let nearbyVehiclePrompt = false;
    let vehicleSpeedMph = 0;
    if (this.player.inVehicleId) {
      const car = this.vehicles.find((v) => v.state.id === this.player.inVehicleId);
      vehicleSpeedMph = car ? Math.round(Math.abs(car.state.speed) * 3.4) : 0;
    } else {
      for (const v of this.vehicles) {
        if (Math.hypot(v.state.x - this.player.x, v.state.z - this.player.z) < 4.6) {
          nearbyVehiclePrompt = true;
          break;
        }
      }
    }

    // Project active NPC road/hit dialogs to clamped viewport percentages (clear of corner HUD panels)
    const npcDialogs: NpcDialogBubble[] = [];
    for (const d of this.npcDialogEntries) {
      _v1.set(d.x, d.y + 2.25, d.z).project(this.camera);
      const inFront = _v1.z >= -1 && _v1.z <= 1;
      const rawSy = inFront ? (-_v1.y * 0.5 + 0.5) * 100 : 28;
      const sy = THREE.MathUtils.clamp(rawSy, 20, 70);
      const maxSx = sy < 48 ? 68 : 80;
      const minSx = sy < 30 ? 28 : 18;
      const sx = inFront ? THREE.MathUtils.clamp((_v1.x * 0.5 + 0.5) * 100, minSx, maxSx) : 50;
      npcDialogs.push({
        id: d.id,
        speaker: d.speaker,
        text: d.text,
        screenX: Math.round(sx * 10) / 10,
        screenY: Math.round(sy * 10) / 10,
        tone: d.tone,
      });
    }

    const activeWeapon = getActiveWeapon(this.inventory);

    this.onHudUpdate({
      phase: this.phase,
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      stamina: Math.round(this.player.stamina),
      maxStamina: this.player.maxStamina,
      cash: Math.round(this.cash),
      bestCash: Math.round(this.bestCash),
      wantedStars: this.wantedStars,
      heat: Math.round(this.heat),
      kos: this.kos,
      comboCount: this.comboCount,
      isSprinting: this.player.isSprinting,
      isGrounded: this.player.isGrounded,
      punchComboStep: this.player.punchComboStep,
      inVehicle: Boolean(this.player.inVehicleId),
      nearbyVehiclePrompt,
      vehicleSpeedMph,
      timeSurvived: Math.round(this.timeSurvived),
      districtName: getDistrictName(this.player.x, this.player.z),
      weather: this.weatherState.target,
      bannerText: this.bannerText,
      activeWeapon: { ...activeWeapon },
      inventory: this.inventory.items.map((item) => ({ ...item })),
      activeWeaponIndex: this.inventory.activeIndex,
      npcDialogs,
      playerX: this.player.x,
      playerZ: this.player.z,
      playerYaw: this.player.facingYaw,
      blips,
      runStats: this.runStats,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);
    const weatherDt = Math.min(rawDt, 0.35);

    if (this.phase !== 'paused') {
      this.elapsed += dt;
      this.waterUniforms.uTime.value = this.elapsed;
    }

    if (this.phase === 'playing') {
      stepWeatherCycle(this.weatherState, weatherDt);
      this.stepGameplay(dt);
      this.updateParticles(dt);
      this.updateTracers(dt);
    } else if (this.phase === 'gameover') {
      this.updateParticles(dt);
      this.updateTracers(dt);
    }

    if (this.phase !== 'paused') {
      this.updateCameraAndVisuals(dt);
    }

    const rainIntensity = this.updateWeatherVisuals(this.phase === 'paused' ? 0 : weatherDt);

    // Update procedural ambient ocean surf, city traffic hum, synth pad, rain & vehicle engine
    const drivenEntry = this.player.inVehicleId
      ? this.vehicles.find((v) => v.state.id === this.player.inVehicleId)
      : undefined;
    audioEngine.updateAmbient({
      active: this.phase === 'playing',
      nearOcean01: THREE.MathUtils.clamp((this.player.x + 15) / 42, 0, 1),
      inVehicle: Boolean(drivenEntry),
      vehicleSpeed01: drivenEntry ? Math.min(1, Math.abs(drivenEntry.state.speed) / 30) : 0,
      isBike: drivenEntry?.state.kind === 'bike',
      isNitro: Boolean(drivenEntry) && this.player.isSprinting,
      rainIntensity,
    });

    this.renderer.render(this.scene, this.camera);

    // Throttle React HUD updates to ~10Hz
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.095) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.cleanupListeners();
    this.resizeObserver?.disconnect();
    this.textures.dispose();
    this.mistMat?.map?.dispose();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
