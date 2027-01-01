import * as THREE from 'three';
import {
  FOUNTAIN_RADIUS,
  generateTreeLayout,
  getGroundHeightAt,
  isOnPond,
  isOnRoad,
  LAMP_POSITIONS,
  PLAZA_OUTER_RADIUS,
  POND_CENTER,
  POND_RADII,
  RING_X,
  RING_Z,
  ROAD_HALF_WIDTH,
  TOWN_BUILDINGS,
} from './worldLayout';
import type { BuildingDef } from './types';
import { SnowGrid } from './snowGrid';
import type { ProceduralTexturePack } from './textures';

export interface ChimneyEmitter {
  x: number;
  y: number;
  z: number;
}

export interface TownSceneHandle {
  group: THREE.Group;
  chimneys: ChimneyEmitter[];
  snowOverlayCanvas: HTMLCanvasElement;
  snowOverlayCtx: CanvasRenderingContext2D;
  snowOverlayImg: ImageData;
  snowOverlayTexture: THREE.CanvasTexture;
  syncSnowCells: (snowGrid: SnowGrid, changedIndices: number[] | null) => void;
  updateParticles: (dt: number, elapsed: number) => void;
  spawnSnowBurst: (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number
  ) => void;
  dispose: () => void;
}

const MAX_SPRAY_PARTICLES = 240;
const MAX_AMBIENT_SNOW = 220;

interface SprayParticle {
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
}

const _dummy = new THREE.Object3D();

export function createTownScene(
  textures: ProceduralTexturePack,
  snowGrid: SnowGrid,
  isSoftwareGl: boolean
): TownSceneHandle {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const localTextures: THREE.Texture[] = [];

  const regG = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const regM = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- 1. Procedural Alpine Golden-Blue Twilight Sky Dome ---
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 4;
  skyCanvas.height = 256;
  const skyCtx = skyCanvas.getContext('2d')!;
  const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 256);
  skyGrad.addColorStop(0.0, '#182f4d'); // deep crisp alpine zenith
  skyGrad.addColorStop(0.32, '#3d6a9c'); // winter cerulean
  skyGrad.addColorStop(0.49, '#88a9cc'); // horizon mist matched to FogExp2
  skyGrad.addColorStop(0.56, '#e5aa78'); // warm golden alpine sunset band
  skyGrad.addColorStop(1.0, '#7c9aba');
  skyCtx.fillStyle = skyGrad;
  skyCtx.fillRect(0, 0, 4, 256);
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  localTextures.push(skyTex);

  const skyDome = new THREE.Mesh(
    regG(new THREE.SphereGeometry(280, 24, 16)),
    regM(new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }))
  );
  group.add(skyDome);

  // --- 2. Extended Sculpted Alpine Terrain & Horizon Peaks (Vertex Colored) ---
  const terrainSize = 340;
  const terrainSegs = isSoftwareGl ? 68 : 96;
  const terrainGeo = regG(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const h = getGroundHeightAt(x, z);
    posAttr.setY(i, h);

    // Rich cool powdery snow contrasting against dark alpine slate cliffs
    if (h < 1.2) {
      tmpCol.setHex(0xb8cde0);
    } else if (h < 14) {
      tmpCol.setHex(0xa8c0d9);
    } else if (h < 28) {
      tmpCol.setHex(0x3f4e60); // dramatic exposed granite mountain band
    } else {
      tmpCol.setHex(0xd6e5f4); // sunlit snow-capped alpine peaks
    }
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: textures.snowMap,
      bumpMap: textures.snowBump,
      bumpScale: 0.28,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.28,
    })
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // --- 3. Crisp Town Asphalt & Cobblestone Base Layer (y = 0.025) ---
  const roadMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0x454d58, // rich dark wet winter asphalt contrasting strongly against snow!
      map: textures.asphaltMap,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.12,
      roughness: 0.44,
      metalness: 0.14,
    })
  );

  const curbMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0x5c6876,
      roughness: 0.78,
      metalness: 0.08,
    })
  );

  const stripeMat = regM(
    new THREE.MeshBasicMaterial({
      color: 0xf0ece1,
      transparent: true,
      opacity: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const addRoadStrip = (x: number, z: number, w: number, d: number) => {
    const slab = new THREE.Mesh(regG(new THREE.PlaneGeometry(w, d)), roadMat);
    slab.rotation.x = -Math.PI / 2;
    slab.position.set(x, 0.025, z);
    slab.receiveShadow = true;
    group.add(slab);
  };

  // Ring road segments
  const rw = ROAD_HALF_WIDTH * 2;
  addRoadStrip(0, RING_Z, RING_X * 2 + rw, rw);
  addRoadStrip(0, -RING_Z, RING_X * 2 + rw, rw);
  addRoadStrip(RING_X, 0, rw, RING_Z * 2);
  addRoadStrip(-RING_X, 0, rw, RING_Z * 2);
  // Cardinal spokes
  addRoadStrip(0, 0, rw * 0.92, RING_Z * 2);
  addRoadStrip(0, 0, RING_X * 2, rw * 0.92);
  // Spur driveway to frozen alpine pond
  addRoadStrip(31, 21, 26, 8.2);

  // Subtle dashed center lane markings along straight ring segments
  const dashGeo = regG(new THREE.PlaneGeometry(3.4, 0.24));
  dashGeo.rotateX(-Math.PI / 2);
  for (let x = -34; x <= 34; x += 7.5) {
    for (const z of [-RING_Z, RING_Z]) {
      const m = new THREE.Mesh(dashGeo, stripeMat);
      m.position.set(x, 0.032, z);
      group.add(m);
    }
  }
  const dashVGeo = regG(new THREE.PlaneGeometry(0.24, 3.4));
  dashVGeo.rotateX(-Math.PI / 2);
  for (let z = -28; z <= 28; z += 7.5) {
    for (const x of [-RING_X, RING_X]) {
      const m = new THREE.Mesh(dashVGeo, stripeMat);
      m.position.set(x, 0.032, z);
      group.add(m);
    }
  }

  // Central Cobblestone Town Plaza
  const plazaDisc = new THREE.Mesh(
    regG(new THREE.CircleGeometry(PLAZA_OUTER_RADIUS, 40)),
    regM(
      new THREE.MeshStandardMaterial({
        color: 0x555e6a, // crisp dark damp granite cobblestone so cleared trails pop!
        map: textures.cobbleMap,
        bumpMap: textures.cobbleBump,
        bumpScale: 0.22,
        roughness: 0.52,
        metalness: 0.1,
      })
    )
  );
  plazaDisc.rotation.x = -Math.PI / 2;
  plazaDisc.position.y = 0.03;
  plazaDisc.receiveShadow = true;
  group.add(plazaDisc);

  // Plaza decorative stone curb ring
  const plazaRing = new THREE.Mesh(
    regG(new THREE.RingGeometry(PLAZA_OUTER_RADIUS - 0.55, PLAZA_OUTER_RADIUS + 0.15, 48)),
    curbMat
  );
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.position.y = 0.036;
  group.add(plazaRing);

  // --- 4. Frozen Alpine Pond (Drivable low-grip ice arena!) ---
  const pondGeo = regG(new THREE.CircleGeometry(1, 32));
  pondGeo.rotateX(-Math.PI / 2);
  pondGeo.scale(POND_RADII.rx, 1, POND_RADII.rz);
  const pondMesh = new THREE.Mesh(
    pondGeo,
    regM(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: textures.iceMap,
        roughness: 0.12,
        metalness: 0.15,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.4,
      })
    )
  );
  pondMesh.position.set(POND_CENTER.x, 0.038, POND_CENTER.z);
  pondMesh.receiveShadow = true;
  group.add(pondMesh);

  // Subtle snowy rim rocks around the frozen pond (leaving entrance from spur open)
  const rockGeo = regG(new THREE.DodecahedronGeometry(0.9, 1));
  const rockMat = regM(new THREE.MeshStandardMaterial({ color: 0x6f7a87, roughness: 0.9, metalness: 0.05 }));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const rx = POND_CENTER.x + Math.cos(a) * (POND_RADII.rx + 0.55);
    const rz = POND_CENTER.z + Math.sin(a) * (POND_RADII.rz + 0.55);
    if (isOnRoad(rx, rz)) continue;
    const rock = new THREE.Mesh(rockGeo, rockMat);
    const s = 0.55 + (i % 3) * 0.25;
    rock.scale.set(s * 1.3, s * 0.7, s);
    rock.position.set(rx, 0.25, rz);
    rock.rotation.y = a;
    rock.castShadow = true;
    group.add(rock);
  }

  // --- 5. Dynamic Real-Time Snow Blanket Overlay (CanvasTexture synced to SnowGrid!) ---
  const snowOverlayCanvas = document.createElement('canvas');
  snowOverlayCanvas.width = snowGrid.size;
  snowOverlayCanvas.height = snowGrid.size;
  const snowOverlayCtx = snowOverlayCanvas.getContext('2d')!;
  const snowOverlayImg = snowOverlayCtx.createImageData(snowGrid.size, snowGrid.size);

  const snowOverlayTexture = new THREE.CanvasTexture(snowOverlayCanvas);
  snowOverlayTexture.colorSpace = THREE.SRGBColorSpace;
  snowOverlayTexture.magFilter = THREE.LinearFilter;
  snowOverlayTexture.minFilter = THREE.LinearFilter;
  localTextures.push(snowOverlayTexture);

  const snowOverlayMat = regM(
    new THREE.MeshStandardMaterial({
      map: snowOverlayTexture,
      transparent: true,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.25,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const snowOverlayMesh = new THREE.Mesh(
    regG(new THREE.PlaneGeometry(snowGrid.span, snowGrid.span)),
    snowOverlayMat
  );
  snowOverlayMesh.rotation.x = -Math.PI / 2;
  snowOverlayMesh.position.y = 0.055;
  snowOverlayMesh.receiveShadow = true;
  group.add(snowOverlayMesh);

  const writePixel = (idx: number) => {
    const px = idx * 4;
    const data = snowOverlayImg.data;
    const plowable = snowGrid.plowable[idx];
    const s = snowGrid.snow[idx];
    const tr = snowGrid.tracks[idx];

    if (!plowable) {
      // Outside roads: terrain mesh already draws sparkling snow; stamp tire tracks only!
      if (tr > 0.04) {
        data[px] = 152;
        data[px + 1] = 172;
        data[px + 2] = 196;
        data[px + 3] = Math.round(tr * 140);
      } else {
        data[px + 3] = 0;
      }
      return;
    }

    // Subtle sparkle variation by index hash
    const grain = ((idx * 37) % 19) - 9;
    if (s > 0.04) {
      // Crisp cool-blue-tinted alpine snow blanket contrasting dramatically against dark plowed roads!
      const tireTint = tr * 52;
      data[px] = Math.max(0, Math.min(255, 198 + grain * 0.9 - tireTint));
      data[px + 1] = Math.max(0, Math.min(255, 214 + grain * 0.8 - tireTint * 0.9));
      data[px + 2] = Math.max(0, Math.min(255, 232 + grain * 0.6 - tireTint * 0.7));
      data[px + 3] = Math.round(Math.min(1, s * 1.12) * 234);
    } else if (tr > 0.04) {
      // Dark rubber drift tire skid marks on freshly plowed wet asphalt!
      data[px] = 12;
      data[px + 1] = 15;
      data[px + 2] = 20;
      data[px + 3] = Math.round(tr * 200);
    } else {
      data[px + 3] = 0;
    }
  };

  const syncSnowCells = (grid: SnowGrid, changedIndices: number[] | null) => {
    if (changedIndices === null) {
      const count = grid.size * grid.size;
      for (let i = 0; i < count; i++) writePixel(i);
    } else {
      if (changedIndices.length === 0) return;
      for (let i = 0; i < changedIndices.length; i++) {
        writePixel(changedIndices[i]);
      }
    }
    snowOverlayCtx.putImageData(snowOverlayImg, 0, 0);
    snowOverlayTexture.needsUpdate = true;
  };
  syncSnowCells(snowGrid, null);

  // --- 6. Central Town Square Stone Fountain Monument ---
  const fountain = new THREE.Group();
  const stoneMat = regM(
    new THREE.MeshStandardMaterial({ color: 0xbec5cc, roughness: 0.78, metalness: 0.05 })
  );
  const darkStoneMat = regM(
    new THREE.MeshStandardMaterial({ color: 0x6c7682, roughness: 0.82, metalness: 0.08 })
  );
  const fountainIceMat = regM(
    new THREE.MeshPhysicalMaterial({
      color: 0x7ec2eb,
      roughness: 0.14,
      metalness: 0.1,
      clearcoat: 1.0,
      emissive: 0x164268,
      emissiveIntensity: 0.25,
    })
  );
  const baseBasin = new THREE.Mesh(
    regG(new THREE.CylinderGeometry(FOUNTAIN_RADIUS - 0.15, FOUNTAIN_RADIUS + 0.1, 0.85, 24)),
    stoneMat
  );
  baseBasin.position.y = 0.425;
  baseBasin.castShadow = true;
  baseBasin.receiveShadow = true;
  fountain.add(baseBasin);

  const basinRim = new THREE.Mesh(
    regG(new THREE.TorusGeometry(FOUNTAIN_RADIUS - 0.18, 0.24, 10, 28)),
    darkStoneMat
  );
  basinRim.rotation.x = Math.PI / 2;
  basinRim.position.y = 0.88;
  fountain.add(basinRim);

  const poolDisk = new THREE.Mesh(
    regG(new THREE.CircleGeometry(FOUNTAIN_RADIUS - 0.35, 24)),
    fountainIceMat
  );
  poolDisk.rotation.x = -Math.PI / 2;
  poolDisk.position.y = 0.82;
  fountain.add(poolDisk);

  const centerCol = new THREE.Mesh(
    regG(new THREE.CylinderGeometry(0.42, 0.72, 2.35, 16)),
    stoneMat
  );
  centerCol.position.y = 1.65;
  centerCol.castShadow = true;
  fountain.add(centerCol);

  const upperBowl = new THREE.Mesh(
    regG(new THREE.CylinderGeometry(1.55, 0.55, 0.52, 16)),
    darkStoneMat
  );
  upperBowl.position.y = 2.65;
  upperBowl.castShadow = true;
  fountain.add(upperBowl);

  const finial = new THREE.Mesh(
    regG(new THREE.SphereGeometry(0.36, 12, 12)),
    regM(new THREE.MeshStandardMaterial({ color: 0xcd9d45, metalness: 0.85, roughness: 0.28 }))
  );
  finial.position.y = 3.25;
  fountain.add(finial);
  group.add(fountain);

  // --- 7. Cozy Composite Alpine Chalets & Iconic Clock Tower ---
  const chimneys: ChimneyEmitter[] = [];
  const timberMat = regM(
    new THREE.MeshStandardMaterial({ color: 0x523421, roughness: 0.88, metalness: 0.02 })
  );
  const windowMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0xffdfb0,
      emissive: 0xffa842,
      emissiveIntensity: 1.55,
      roughness: 0.25,
    })
  );
  const snowCapMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0xf4f8fd,
      roughness: 0.86,
      metalness: 0.0,
    })
  );
  const clockFaceMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: 0xffd58f,
      emissiveIntensity: 0.85,
      roughness: 0.35,
    })
  );

  for (const def of TOWN_BUILDINGS) {
    const built = buildAlpineStructure(def, textures, {
      stoneMat,
      darkStoneMat,
      timberMat,
      windowMat,
      snowCapMat,
      clockFaceMat,
      regG,
      regM,
    });
    group.add(built.mesh);
    if (built.chimney) chimneys.push(built.chimney);
  }

  // --- 8. Warm Alpine Streetlamps with Soft Ground Light Pools ---
  const poleMat = regM(new THREE.MeshStandardMaterial({ color: 0x202730, metalness: 0.72, roughness: 0.42 }));
  const bulbMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0xfff2cf,
      emissive: 0xffbe63,
      emissiveIntensity: 2.3,
    })
  );
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 64;
  glowCanvas.height = 64;
  const gCtx = glowCanvas.getContext('2d')!;
  const lGrad = gCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  lGrad.addColorStop(0, 'rgba(255,172,72,0.34)');
  lGrad.addColorStop(0.55, 'rgba(245,148,54,0.12)');
  lGrad.addColorStop(1, 'rgba(245,148,54,0)');
  gCtx.fillStyle = lGrad;
  gCtx.fillRect(0, 0, 64, 64);
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  localTextures.push(glowTex);

  const glowPoolMat = regM(
    new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    })
  );

  const poleGeo = regG(new THREE.CylinderGeometry(0.11, 0.17, 4.6, 8));
  const armGeo = regG(new THREE.BoxGeometry(0.95, 0.10, 0.10));
  const bulbGeo = regG(new THREE.SphereGeometry(0.24, 10, 8));
  const poolGeo = regG(new THREE.PlaneGeometry(7.6, 7.6));

  for (const lp of LAMP_POSITIONS) {
    const lamp = new THREE.Group();
    lamp.position.set(lp.x, 0, lp.z);

    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 2.3;
    pole.castShadow = !isSoftwareGl;
    lamp.add(pole);

    const towardCenter = Math.atan2(-lp.z, -lp.x);
    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.position.set(Math.cos(towardCenter) * 0.42, 4.55, Math.sin(towardCenter) * 0.42);
    arm.rotation.y = -towardCenter;
    lamp.add(arm);

    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(Math.cos(towardCenter) * 0.85, 4.35, Math.sin(towardCenter) * 0.85);
    lamp.add(bulb);

    const pool = new THREE.Mesh(poolGeo, glowPoolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(Math.cos(towardCenter) * 0.9, 0.068, Math.sin(towardCenter) * 0.9);
    lamp.add(pool);

    group.add(lamp);
  }

  // --- 9. Instanced Snow-Dusted Alpine Pine Trees ---
  const treeDefs = generateTreeLayout();
  const count = treeDefs.length;
  const trunkGeo = regG(new THREE.CylinderGeometry(0.22, 0.34, 2.0, 6));
  const trunkMat = regM(new THREE.MeshStandardMaterial({ color: 0x4b3324, roughness: 0.92 }));
  const tier1Geo = regG(new THREE.ConeGeometry(2.05, 3.2, 7));
  const tier2Geo = regG(new THREE.ConeGeometry(1.58, 2.75, 7));
  const tier3Geo = regG(new THREE.ConeGeometry(1.05, 2.3, 7));
  const snowTierGeo = regG(new THREE.ConeGeometry(1.12, 1.05, 7));

  const pineMat = regM(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 }));
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const t1Inst = new THREE.InstancedMesh(tier1Geo, pineMat, count);
  const t2Inst = new THREE.InstancedMesh(tier2Geo, pineMat, count);
  const t3Inst = new THREE.InstancedMesh(tier3Geo, pineMat, count);
  const snowTopInst = new THREE.InstancedMesh(snowTierGeo, snowCapMat, count);

  const colorObj = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const tr = treeDefs[i];
    const s = tr.scale;
    _dummy.rotation.set(0, tr.rotation, 0);

    _dummy.position.set(tr.x, tr.y + 1.0 * s, tr.z);
    _dummy.scale.set(s, s, s);
    _dummy.updateMatrix();
    trunkInst.setMatrixAt(i, _dummy.matrix);

    _dummy.position.set(tr.x, tr.y + 2.65 * s, tr.z);
    _dummy.updateMatrix();
    t1Inst.setMatrixAt(i, _dummy.matrix);

    _dummy.position.set(tr.x, tr.y + 4.35 * s, tr.z);
    _dummy.updateMatrix();
    t2Inst.setMatrixAt(i, _dummy.matrix);

    _dummy.position.set(tr.x, tr.y + 5.8 * s, tr.z);
    _dummy.updateMatrix();
    t3Inst.setMatrixAt(i, _dummy.matrix);

    _dummy.position.set(tr.x, tr.y + 6.5 * s, tr.z);
    _dummy.updateMatrix();
    snowTopInst.setMatrixAt(i, _dummy.matrix);

    // Rich deep alpine spruce evergreen variation contrasting crisply against snow
    const greenShift = 0.025 * (tr.tint - 0.5);
    colorObj.setHSL(0.41 + greenShift, 0.42 + tr.tint * 0.14, 0.13 + tr.tint * 0.07);
    t1Inst.setColorAt(i, colorObj);
    t2Inst.setColorAt(i, colorObj.clone().multiplyScalar(1.16));
    t3Inst.setColorAt(i, colorObj.clone().multiplyScalar(1.28));
  }
  for (const inst of [trunkInst, t1Inst, t2Inst, t3Inst, snowTopInst]) {
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.castShadow = !isSoftwareGl && inst !== trunkInst;
    inst.receiveShadow = !isSoftwareGl;
    group.add(inst);
  }

  // --- 10. Zero-GC Pooled Snow Spray & Drift Plume Particles ---
  const sprayGeo = regG(new THREE.IcosahedronGeometry(0.32, 0));
  const sprayMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0xf4f9ff,
      roughness: 0.78,
      metalness: 0.0,
    })
  );
  const sprayInst = new THREE.InstancedMesh(sprayGeo, sprayMat, MAX_SPRAY_PARTICLES);
  sprayInst.frustumCulled = false;
  const sprayPool: SprayParticle[] = [];
  for (let i = 0; i < MAX_SPRAY_PARTICLES; i++) {
    sprayPool.push({
      active: false,
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      size: 0.001,
    });
    _dummy.position.set(0, -50, 0);
    _dummy.scale.setScalar(0.001);
    _dummy.updateMatrix();
    sprayInst.setMatrixAt(i, _dummy.matrix);
  }
  sprayInst.instanceMatrix.needsUpdate = true;
  group.add(sprayInst);

  let sprayCursor = 0;
  const spawnSnowBurst = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number
  ) => {
    const p = sprayPool[sprayCursor];
    sprayCursor = (sprayCursor + 1) % MAX_SPRAY_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.size = size;
    p.life = life;
    p.maxLife = life;
  };

  // --- 11. Gentle Falling Ambient Snowflakes (Points) ---
  const flakePositions = new Float32Array(MAX_AMBIENT_SNOW * 3);
  for (let i = 0; i < MAX_AMBIENT_SNOW; i++) {
    flakePositions[i * 3] = (Math.random() - 0.5) * 116;
    flakePositions[i * 3 + 1] = Math.random() * 26;
    flakePositions[i * 3 + 2] = (Math.random() - 0.5) * 116;
  }
  const flakeGeo = regG(new THREE.BufferGeometry());
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePositions, 3));
  const flakeMat = regM(
    new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.34,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    })
  );
  const ambientSnow = new THREE.Points(flakeGeo, flakeMat);
  group.add(ambientSnow);

  let smokeTimer = 0;
  const updateParticles = (dt: number, elapsed: number) => {
    // Emit gentle chimney smoke wisps
    smokeTimer += dt;
    if (smokeTimer > 0.35 && chimneys.length > 0) {
      smokeTimer = 0;
      const c = chimneys[Math.floor(Math.random() * chimneys.length)];
      spawnSnowBurst(
        c.x,
        c.y,
        c.z,
        0.55 + Math.random() * 0.4,
        1.55 + Math.random() * 0.5,
        0.35,
        0.78,
        2.6
      );
    }

    // Update spray/smoke pool in-place
    for (let i = 0; i < MAX_SPRAY_PARTICLES; i++) {
      const p = sprayPool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        sprayInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      // Smoke floats upward, snow spray falls under gravity
      if (p.maxLife > 2.0) {
        p.vx += Math.sin(elapsed + i) * 0.12 * dt;
      } else {
        p.vy -= 9.5 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08 && p.maxLife <= 2.0) {
        p.y = 0.08;
        p.vy *= -0.15;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }
      const lifeRatio = p.life / p.maxLife;
      const s = p.size * (p.maxLife > 2.0 ? 1.4 - lifeRatio * 0.6 : Math.min(1.0, lifeRatio * 1.4));
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.life * 2, i, p.life);
      _dummy.scale.setScalar(Math.max(0.01, s));
      _dummy.updateMatrix();
      sprayInst.setMatrixAt(i, _dummy.matrix);
    }
    sprayInst.instanceMatrix.needsUpdate = true;

    // Drift falling ambient snowflakes smoothly
    const arr = flakeGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < MAX_AMBIENT_SNOW; i++) {
      const base = i * 3;
      arr[base + 1] -= (2.1 + (i % 5) * 0.35) * dt;
      arr[base] += Math.sin(elapsed * 0.7 + i) * 0.85 * dt;
      if (arr[base + 1] < 0.1) {
        arr[base + 1] = 24 + (i % 4);
      }
    }
    flakeGeo.attributes.position.needsUpdate = true;
  };

  return {
    group,
    chimneys,
    snowOverlayCanvas,
    snowOverlayCtx,
    snowOverlayImg,
    snowOverlayTexture,
    syncSnowCells,
    updateParticles,
    spawnSnowBurst,
    dispose: () => {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of localTextures) t.dispose();
    },
  };
}

function buildAlpineStructure(
  def: BuildingDef,
  textures: ProceduralTexturePack,
  ctx: {
    stoneMat: THREE.Material;
    darkStoneMat: THREE.Material;
    timberMat: THREE.Material;
    windowMat: THREE.Material;
    snowCapMat: THREE.Material;
    clockFaceMat: THREE.Material;
    regG: <T extends THREE.BufferGeometry>(g: T) => T;
    regM: <T extends THREE.Material>(m: T) => T;
  }
): { mesh: THREE.Group; chimney?: ChimneyEmitter } {
  const g = new THREE.Group();
  g.position.set(def.x, 0, def.z);
  g.rotation.y = def.rotation;

  const { width: w, depth: d, height: h } = def;
  const wallMat = ctx.regM(
    new THREE.MeshStandardMaterial({
      color: def.wallColor,
      map: def.style === 'lodge' || def.style === 'barn' ? textures.woodWallMap : null,
      roughness: 0.85,
      metalness: 0.02,
    })
  );
  const roofMat = ctx.regM(
    new THREE.MeshStandardMaterial({
      color: def.roofColor,
      roughness: 0.76,
      metalness: 0.08,
    })
  );

  // Special Tall Alpine Clock Tower Landmark
  if (def.style === 'tower') {
    const plinth = new THREE.Mesh(ctx.regG(new THREE.BoxGeometry(w + 0.6, 2.2, d + 0.6)), ctx.darkStoneMat);
    plinth.position.y = 1.1;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    g.add(plinth);

    const shaft = new THREE.Mesh(ctx.regG(new THREE.BoxGeometry(w * 0.84, h - 2.2, d * 0.84)), wallMat);
    shaft.position.y = 2.2 + (h - 2.2) * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);

    // Corner stone trims
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const trim = new THREE.Mesh(ctx.regG(new THREE.BoxGeometry(0.45, h, 0.45)), ctx.stoneMat);
        trim.position.set(sx * (w * 0.41), h * 0.5, sz * (d * 0.41));
        g.add(trim);
      }
    }

    // Glowing clock faces on all 4 walls
    const faceGeo = ctx.regG(new THREE.CylinderGeometry(1.18, 1.18, 0.14, 20));
    const handGeo = ctx.regG(new THREE.BoxGeometry(0.12, 0.8, 0.18));
    const faceOffsets: Array<[number, number, number, number, number]> = [
      [0, h - 3.6, d * 0.42, Math.PI / 2, 0],
      [0, h - 3.6, -d * 0.42, Math.PI / 2, 0],
      [w * 0.42, h - 3.6, 0, 0, Math.PI / 2],
      [-w * 0.42, h - 3.6, 0, 0, Math.PI / 2],
    ];
    for (const [fx, fy, fz, rx, rz] of faceOffsets) {
      const face = new THREE.Mesh(faceGeo, ctx.clockFaceMat);
      face.position.set(fx, fy, fz);
      face.rotation.set(rx, 0, rz);
      g.add(face);
      const hand = new THREE.Mesh(handGeo, ctx.timberMat);
      hand.position.set(fx, fy + 0.16, fz);
      g.add(hand);
    }

    // Steep alpine spire roof + snow-rimmed eaves
    const eaves = new THREE.Mesh(ctx.regG(new THREE.BoxGeometry(w + 0.8, 0.45, d + 0.8)), ctx.snowCapMat);
    eaves.position.y = h;
    g.add(eaves);

    const spire = new THREE.Mesh(ctx.regG(new THREE.ConeGeometry(w * 0.72, 7.6, 4)), roofMat);
    spire.position.y = h + 3.9;
    spire.rotation.y = Math.PI / 4;
    spire.castShadow = true;
    g.add(spire);

    const spireSnow = new THREE.Mesh(ctx.regG(new THREE.ConeGeometry(w * 0.36, 3.8, 4)), ctx.snowCapMat);
    spireSnow.position.y = h + 5.9;
    spireSnow.rotation.y = Math.PI / 4;
    g.add(spireSnow);

    return { mesh: g };
  }

  // Standard Cozy Alpine Chalet / Lodge / Bakery
  const plinth = new THREE.Mesh(ctx.regG(new THREE.BoxGeometry(w + 0.25, 1.35, d + 0.25)), ctx.stoneMat);
  plinth.position.y = 0.675;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  const upperBody = new THREE.Mesh(ctx.regG(new THREE.BoxGeometry(w, h - 1.3, d)), wallMat);
  upperBody.position.y = 1.3 + (h - 1.3) * 0.5;
  upperBody.castShadow = true;
  upperBody.receiveShadow = true;
  g.add(upperBody);

  // Corner timber posts & wooden balcony railing
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(ctx.regG(new THREE.BoxGeometry(0.32, h, 0.32)), ctx.timberMat);
      post.position.set(sx * (w * 0.49), h * 0.5, sz * (d * 0.49));
      g.add(post);
    }
  }
  const balcony = new THREE.Mesh(ctx.regG(new THREE.BoxGeometry(w * 0.78, 0.62, 0.95)), ctx.timberMat);
  balcony.position.set(0, 2.7, d * 0.5 + 0.4);
  balcony.castShadow = true;
  g.add(balcony);

  // Glowing golden mullioned windows (front + back)
  const winGeo = ctx.regG(new THREE.BoxGeometry(1.15, 1.25, 0.16));
  const winCount = Math.max(2, Math.floor(w / 3.4));
  for (let i = 0; i < winCount; i++) {
    const wx = -((winCount - 1) * 2.6) * 0.5 + i * 2.6;
    for (const sz of [-1, 1]) {
      const win = new THREE.Mesh(winGeo, ctx.windowMat);
      win.position.set(wx, h * 0.62, sz * (d * 0.5 + 0.03));
      g.add(win);
    }
  }

  // Front wooden door
  const door = new THREE.Mesh(ctx.regG(new THREE.BoxGeometry(1.25, 2.0, 0.18)), ctx.timberMat);
  door.position.set(0, 1.0, d * 0.5 + 0.05);
  g.add(door);

  // Pitched overhanging gable roof with thick sparkling snow blanket
  const roofShape = new THREE.Shape();
  const halfSpan = d * 0.5 + 1.05;
  const roofH = 2.75;
  roofShape.moveTo(-halfSpan, 0);
  roofShape.lineTo(0, roofH);
  roofShape.lineTo(halfSpan, 0);
  roofShape.lineTo(halfSpan - 0.35, -0.22);
  roofShape.lineTo(0, roofH - 0.45);
  roofShape.lineTo(-halfSpan + 0.35, -0.22);
  roofShape.closePath();

  const roofGeo = ctx.regG(
    new THREE.ExtrudeGeometry(roofShape, {
      depth: w + 1.8,
      bevelEnabled: false,
    })
  );
  roofGeo.translate(0, 0, -(w + 1.8) * 0.5);
  roofGeo.rotateY(Math.PI / 2);
  const roofMesh = new THREE.Mesh(roofGeo, roofMat);
  roofMesh.position.y = h - 0.15;
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  g.add(roofMesh);

  // Thick rounded snow cap resting atop gable roof
  const snowRoofShape = new THREE.Shape();
  snowRoofShape.moveTo(-halfSpan + 0.08, 0.08);
  snowRoofShape.lineTo(0, roofH + 0.28);
  snowRoofShape.lineTo(halfSpan - 0.08, 0.08);
  snowRoofShape.lineTo(halfSpan - 0.25, -0.02);
  snowRoofShape.lineTo(0, roofH + 0.02);
  snowRoofShape.lineTo(-halfSpan + 0.25, -0.02);
  snowRoofShape.closePath();

  const snowRoofGeo = ctx.regG(
    new THREE.ExtrudeGeometry(snowRoofShape, { depth: w + 1.65, bevelEnabled: false })
  );
  snowRoofGeo.translate(0, 0, -(w + 1.65) * 0.5);
  snowRoofGeo.rotateY(Math.PI / 2);
  const snowRoof = new THREE.Mesh(snowRoofGeo, ctx.snowCapMat);
  snowRoof.position.y = h - 0.04;
  snowRoof.receiveShadow = true;
  g.add(snowRoof);

  let chimney: ChimneyEmitter | undefined;
  if (def.hasChimney) {
    const cx = w * 0.26;
    const cz = -d * 0.18;
    const chimMesh = new THREE.Mesh(ctx.regG(new THREE.BoxGeometry(0.95, 2.3, 0.95)), ctx.darkStoneMat);
    chimMesh.position.set(cx, h + 1.7, cz);
    chimMesh.castShadow = true;
    g.add(chimMesh);

    const cos = Math.cos(def.rotation);
    const sin = Math.sin(def.rotation);
    chimney = {
      x: def.x + cx * cos + cz * sin,
      y: h + 3.0,
      z: def.z - cx * sin + cz * cos,
    };
  }

  return { mesh: g, chimney };
}

export { isOnPond };
