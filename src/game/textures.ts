import * as THREE from 'three';

function makeCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isSRGB: boolean,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTexturePack {
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  snowMap: THREE.CanvasTexture;
  snowBump: THREE.CanvasTexture;
  cobbleMap: THREE.CanvasTexture;
  cobbleBump: THREE.CanvasTexture;
  woodWallMap: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  iceMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Dark wet winter asphalt with aggregate speckle
  const { canvas: aspC, ctx: asp } = makeCanvas(256, 256);
  const { canvas: aspBC, ctx: aspB } = makeCanvas(256, 256);
  asp.fillStyle = '#2d333b';
  asp.fillRect(0, 0, 256, 256);
  aspB.fillStyle = '#808080';
  aspB.fillRect(0, 0, 256, 256);
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 6500; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const v = 34 + Math.floor(rand() * 34);
    const sz = 1 + (rand() > 0.85 ? 1 : 0);
    asp.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
    asp.fillRect(x, y, sz, sz);
    const bv = 90 + Math.floor(rand() * 90);
    aspB.fillStyle = `rgb(${bv},${bv},${bv})`;
    aspB.fillRect(x, y, sz, sz);
  }
  const asphaltMap = finalizeTexture(aspC, true, 16, 16, aniso);
  const asphaltBump = finalizeTexture(aspBC, false, 16, 16, aniso);

  // 2. Sparkling alpine snow albedo + subtle wind-drift bump
  const { canvas: snC, ctx: sn } = makeCanvas(256, 256);
  const { canvas: snBC, ctx: snB } = makeCanvas(256, 256);
  sn.fillStyle = '#ebf3fa';
  sn.fillRect(0, 0, 256, 256);
  snB.fillStyle = '#808080';
  snB.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 8 + rand() * 26;
    const g = sn.createRadialGradient(x, y, 0, x, y, r);
    const cool = rand() > 0.5;
    g.addColorStop(0, cool ? 'rgba(216,232,248,0.28)' : 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(235,243,250,0)');
    sn.fillStyle = g;
    sn.fillRect(x - r, y - r, r * 2, r * 2);

    const bg = snB.createRadialGradient(x, y, 0, x, y, r);
    const bright = rand() > 0.5;
    bg.addColorStop(0, bright ? 'rgba(200,200,200,0.32)' : 'rgba(70,70,70,0.26)');
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    snB.fillStyle = bg;
    snB.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Fine ice-crystal sparkles
  for (let i = 0; i < 700; i++) {
    sn.fillStyle = rand() > 0.35 ? 'rgba(255,255,255,0.92)' : 'rgba(195,220,248,0.65)';
    sn.fillRect(rand() * 256, rand() * 256, 1.5, 1.5);
  }
  const snowMap = finalizeTexture(snC, true, 14, 14, aniso);
  const snowBump = finalizeTexture(snBC, false, 14, 14, aniso);

  // 3. Cobblestone plaza tile
  const { canvas: cbC, ctx: cb } = makeCanvas(256, 256);
  const { canvas: cbBC, ctx: cbB } = makeCanvas(256, 256);
  cb.fillStyle = '#38404a';
  cb.fillRect(0, 0, 256, 256);
  cbB.fillStyle = '#383838';
  cbB.fillRect(0, 0, 256, 256);
  const rows = 8;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 6;
    const colW = 256 / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const shade = 78 + Math.floor(rand() * 30);
      const warm = Math.floor(rand() * 12);
      const x = c * colW + offset + 2;
      const y = r * rowH + 2;
      const w = colW - 4;
      const h = rowH - 4;
      cb.fillStyle = `rgb(${shade + warm},${shade + 4},${shade + 8})`;
      cb.beginPath();
      cb.roundRect(x, y, w, h, 4);
      cb.fill();

      const bs = 165 + Math.floor(rand() * 55);
      cbB.fillStyle = `rgb(${bs},${bs},${bs})`;
      cbB.beginPath();
      cbB.roundRect(x, y, w, h, 4);
      cbB.fill();
    }
  }
  const cobbleMap = finalizeTexture(cbC, true, 6, 6, aniso);
  const cobbleBump = finalizeTexture(cbBC, false, 6, 6, aniso);

  // 4. Timber chalet wood plank siding
  const { canvas: wdC, ctx: wd } = makeCanvas(256, 256);
  wd.fillStyle = '#8b623f';
  wd.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const shade = Math.floor((rand() - 0.5) * 20);
    wd.fillStyle = `rgb(${132 + shade},${93 + shade * 0.7},${60 + shade * 0.5})`;
    wd.fillRect(0, y, 256, 14);
    wd.fillStyle = 'rgba(42,26,14,0.45)';
    wd.fillRect(0, y + 14, 256, 2);
  }
  const woodWallMap = finalizeTexture(wdC, true, 2, 1, aniso);

  // 5. Carbon-fiber twill weave for BMW M3 roof & front splitter
  const { canvas: cfC, ctx: cf } = makeCanvas(64, 64);
  cf.fillStyle = '#14171c';
  cf.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const parity = ((x / 8) + (y / 8)) % 2 === 0;
      cf.fillStyle = parity ? '#232830' : '#181c23';
      cf.fillRect(x, y, 7, 7);
      cf.fillStyle = parity ? '#2e3540' : '#1f242c';
      cf.fillRect(x + 1, y + 1, 3, 5);
    }
  }
  const carbonMap = finalizeTexture(cfC, true, 6, 4, aniso);

  // 6. Soft radial contact shadow decal
  const { canvas: shC, ctx: sh } = makeCanvas(128, 128);
  const shGrad = sh.createRadialGradient(64, 64, 14, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(8,14,24,0.68)');
  shGrad.addColorStop(0.62, 'rgba(10,18,30,0.42)');
  shGrad.addColorStop(1, 'rgba(10,18,30,0)');
  sh.fillStyle = shGrad;
  sh.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shC);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;
  contactShadowMap.needsUpdate = true;

  // 7. Frozen alpine pond cracked ice surface
  const { canvas: icC, ctx: ic } = makeCanvas(256, 256);
  const iceGrad = ic.createRadialGradient(128, 128, 20, 128, 128, 150);
  iceGrad.addColorStop(0, '#9bd0ec');
  iceGrad.addColorStop(0.7, '#7cb8db');
  iceGrad.addColorStop(1, '#b6dff2');
  ic.fillStyle = iceGrad;
  ic.fillRect(0, 0, 256, 256);
  ic.strokeStyle = 'rgba(235,248,255,0.55)';
  ic.lineWidth = 1.5;
  for (let i = 0; i < 18; i++) {
    let cx = rand() * 256;
    let cy = rand() * 256;
    ic.beginPath();
    ic.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rand() - 0.5) * 44;
      cy += (rand() - 0.5) * 44;
      ic.lineTo(cx, cy);
    }
    ic.stroke();
  }
  const iceMap = finalizeTexture(icC, true, 1, 1, aniso);

  return {
    asphaltMap,
    asphaltBump,
    snowMap,
    snowBump,
    cobbleMap,
    cobbleBump,
    woodWallMap,
    carbonMap,
    contactShadowMap,
    iceMap,
    dispose: () => {
      asphaltMap.dispose();
      asphaltBump.dispose();
      snowMap.dispose();
      snowBump.dispose();
      cobbleMap.dispose();
      cobbleBump.dispose();
      woodWallMap.dispose();
      carbonMap.dispose();
      contactShadowMap.dispose();
      iceMap.dispose();
    },
  };
}
