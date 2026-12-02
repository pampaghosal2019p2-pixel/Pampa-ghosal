import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  sandMap: THREE.CanvasTexture;
  stuccoBump: THREE.CanvasTexture;
  facadeGlassMap: THREE.CanvasTexture;
  masonryMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Ocean Drive Asphalt (SRGB color + lane lines)
  const [asphC, asphCtx] = makeCanvas(512, 512);
  asphCtx.fillStyle = '#242330';
  asphCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 26 + Math.floor(Math.random() * 30);
    asphCtx.fillStyle = `rgb(${v},${v},${v + 8})`;
    asphCtx.fillRect(x, y, 2, 2);
  }
  // Subtle wheel wear tracks
  asphCtx.fillStyle = 'rgba(12,10,20,0.24)';
  asphCtx.fillRect(70, 0, 64, 512);
  asphCtx.fillRect(156, 0, 64, 512);
  asphCtx.fillRect(292, 0, 64, 512);
  asphCtx.fillRect(378, 0, 64, 512);
  // Double center amber line
  asphCtx.fillStyle = '#f59e0b';
  asphCtx.fillRect(247, 0, 6, 512);
  asphCtx.fillRect(259, 0, 6, 512);
  // White edge lines
  asphCtx.fillStyle = 'rgba(255,248,236,0.75)';
  asphCtx.fillRect(16, 0, 8, 512);
  asphCtx.fillRect(488, 0, 8, 512);

  const asphaltMap = new THREE.CanvasTexture(asphC);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = THREE.RepeatWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.repeat.set(1, 56);
  asphaltMap.anisotropy = maxAnisotropy;

  // Asphalt micro-aggregate bump map (linear NoColorSpace)
  const [bumpC, bumpCtx] = makeCanvas(256, 256);
  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const g = 90 + Math.floor(Math.random() * 90);
    bumpCtx.fillStyle = `rgb(${g},${g},${g})`;
    bumpCtx.fillRect(x, y, 2, 2);
  }
  const asphaltBump = new THREE.CanvasTexture(bumpC);
  asphaltBump.wrapS = THREE.RepeatWrapping;
  asphaltBump.wrapT = THREE.RepeatWrapping;
  asphaltBump.repeat.set(6, 150);
  asphaltBump.anisotropy = maxAnisotropy;

  // 2. Art Deco Sidewalk Terrazzo Pavers
  const [sideC, sideCtx] = makeCanvas(256, 256);
  sideCtx.fillStyle = '#dfd0c0';
  sideCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const shade = ((x + y) / 64) % 2 === 0 ? '#e6d6c6' : '#d5c2b0';
      sideCtx.fillStyle = shade;
      sideCtx.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  sideCtx.strokeStyle = 'rgba(110,88,78,0.4)';
  sideCtx.lineWidth = 2;
  for (let k = 0; k <= 256; k += 64) {
    sideCtx.beginPath();
    sideCtx.moveTo(k, 0);
    sideCtx.lineTo(k, 256);
    sideCtx.stroke();
    sideCtx.beginPath();
    sideCtx.moveTo(0, k);
    sideCtx.lineTo(256, k);
    sideCtx.stroke();
  }
  const sidewalkMap = new THREE.CanvasTexture(sideC);
  sidewalkMap.colorSpace = THREE.SRGBColorSpace;
  sidewalkMap.wrapS = THREE.RepeatWrapping;
  sidewalkMap.wrapT = THREE.RepeatWrapping;
  sidewalkMap.repeat.set(12, 145);
  sidewalkMap.anisotropy = maxAnisotropy;

  // 3. Golden Sunset Beach Sand with wind ripples
  const [sandC, sandCtx] = makeCanvas(256, 256);
  sandCtx.fillStyle = '#e8c49a';
  sandCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    const wave = Math.sin(y * 0.16) * 8;
    sandCtx.fillStyle = wave > 0 ? 'rgba(255,232,196,0.22)' : 'rgba(196,148,104,0.2)';
    sandCtx.fillRect(0, y, 256, 2);
  }
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    sandCtx.fillStyle = Math.random() > 0.5 ? 'rgba(255,244,225,0.25)' : 'rgba(180,130,88,0.22)';
    sandCtx.fillRect(x, y, 2, 2);
  }
  const sandMap = new THREE.CanvasTexture(sandC);
  sandMap.colorSpace = THREE.SRGBColorSpace;
  sandMap.wrapS = THREE.RepeatWrapping;
  sandMap.wrapT = THREE.RepeatWrapping;
  sandMap.repeat.set(4, 110);
  sandMap.anisotropy = maxAnisotropy;

  // 4. Stucco / Concrete Bump Map (linear)
  const [stC, stCtx] = makeCanvas(128, 128);
  stCtx.fillStyle = '#808080';
  stCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2200; i++) {
    const g = 100 + Math.floor(Math.random() * 58);
    stCtx.fillStyle = `rgb(${g},${g},${g})`;
    stCtx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  const stuccoBump = new THREE.CanvasTexture(stC);
  stuccoBump.wrapS = THREE.RepeatWrapping;
  stuccoBump.wrapT = THREE.RepeatWrapping;
  stuccoBump.repeat.set(3, 3);

  // 5. Realistic Curtain-Wall Skyscraper Glass Facade (SRGB)
  const [glC, glCtx] = makeCanvas(256, 256);
  glCtx.fillStyle = '#182b3a';
  glCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const px = col * 32;
      const py = row * 32;
      const lit = ((row * 7 + col * 13) % 11) < 3;
      const warm = ((row + col) % 5) === 0;
      glCtx.fillStyle = lit
        ? warm
          ? '#d98a4e'
          : '#60a5fa'
        : (row + col) % 2 === 0
          ? '#1e3a4c'
          : '#162c3d';
      glCtx.fillRect(px + 2, py + 3, 28, 22);
      // Blinds / interior depth gradient
      glCtx.fillStyle = 'rgba(10, 18, 28, 0.32)';
      glCtx.fillRect(px + 2, py + 3, 28, 8);
    }
    // Concrete floor spandrel band
    glCtx.fillStyle = '#2d3748';
    glCtx.fillRect(0, row * 32 + 25, 256, 7);
  }
  // Vertical aluminum mullions
  glCtx.fillStyle = '#475569';
  for (let col = 0; col <= 8; col++) {
    glCtx.fillRect(col * 32 - 1, 0, 2, 256);
  }
  const facadeGlassMap = new THREE.CanvasTexture(glC);
  facadeGlassMap.colorSpace = THREE.SRGBColorSpace;
  facadeGlassMap.wrapS = THREE.RepeatWrapping;
  facadeGlassMap.wrapT = THREE.RepeatWrapping;
  facadeGlassMap.repeat.set(2, 4);
  facadeGlassMap.anisotropy = maxAnisotropy;

  // 6. Architectural Limestone / Concrete Panel Masonry (SRGB)
  const [msC, msCtx] = makeCanvas(256, 256);
  msCtx.fillStyle = '#e5ded5';
  msCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 64) {
      const off = (y / 32) % 2 === 0 ? 0 : 32;
      const tone = 212 + Math.floor(Math.random() * 18);
      msCtx.fillStyle = `rgb(${tone}, ${tone - 5}, ${tone - 12})`;
      msCtx.fillRect((x + off) % 256, y, 62, 30);
    }
  }
  msCtx.strokeStyle = 'rgba(95, 86, 78, 0.28)';
  msCtx.lineWidth = 2;
  for (let y = 0; y <= 256; y += 32) {
    msCtx.beginPath();
    msCtx.moveTo(0, y);
    msCtx.lineTo(256, y);
    msCtx.stroke();
  }
  const masonryMap = new THREE.CanvasTexture(msC);
  masonryMap.colorSpace = THREE.SRGBColorSpace;
  masonryMap.wrapS = THREE.RepeatWrapping;
  masonryMap.wrapT = THREE.RepeatWrapping;
  masonryMap.repeat.set(3, 4);
  masonryMap.anisotropy = maxAnisotropy;

  // 7. Soft Radial Contact Shadow Disc
  const [shC, shCtx] = makeCanvas(128, 128);
  const grad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(10, 6, 20, 0.72)');
  grad.addColorStop(0.55, 'rgba(10, 6, 20, 0.34)');
  grad.addColorStop(1, 'rgba(10, 6, 20, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shC);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;

  return {
    asphaltMap,
    asphaltBump,
    sidewalkMap,
    sandMap,
    stuccoBump,
    facadeGlassMap,
    masonryMap,
    contactShadowMap,
    dispose: () => {
      asphaltMap.dispose();
      asphaltBump.dispose();
      sidewalkMap.dispose();
      sandMap.dispose();
      stuccoBump.dispose();
      facadeGlassMap.dispose();
      masonryMap.dispose();
      contactShadowMap.dispose();
    },
  };
}
