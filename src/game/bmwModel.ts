import * as THREE from 'three';
import type { CarState, PaintFinish } from './types';
import { getPlowWidth, PAINT_FINISHES } from './types';
import type { ProceduralTexturePack } from './textures';

export interface BmwRig {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  frontWheelPivots: [THREE.Group, THREE.Group];
  wheelSpinMeshes: THREE.Group[];
  plowGroup: THREE.Group;
  plowBladeGroup: THREE.Group;
  brakeLightMat: THREE.MeshStandardMaterial;
  headlightConeMat: THREE.MeshBasicMaterial;
  paintMat: THREE.MeshPhysicalMaterial;
  caliperMat: THREE.MeshStandardMaterial;
  boostFlames: THREE.Mesh[];
  setPaintFinish: (finish: PaintFinish) => void;
  setPlowLevel: (level: number) => void;
  syncFromCar: (car: CarState) => void;
  dispose: () => void;
}

/**
 * Builds an unmistakably realistic composite procedural BMW M3 Competition (G80)
 * equipped with forged 826M wheels, carbon roof, iconic vertical twin kidney grilles,
 * angel-eye twin-L LED headlights, quad exhaust tips, M carbon ceramic calipers,
 * and a dynamic upgradable front hydraulic snowplow blade.
 *
 * Local coordinate system: +X front, -X rear, +Y up, +Z right.
 */
export function createBmwM3Model(textures: ProceduralTexturePack): BmwRig {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  const initialFinish = PAINT_FINISHES[0];

  // Track created geometries & materials for clean disposal
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const regG = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const regM = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // --- PBR Material Palette ---
  const paintMat = regM(
    new THREE.MeshPhysicalMaterial({
      color: initialFinish.hex,
      metalness: initialFinish.metalness,
      roughness: initialFinish.roughness,
      clearcoat: initialFinish.clearcoat,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.25,
    })
  );

  const carbonMat = regM(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: textures.carbonMap,
      metalness: 0.35,
      roughness: 0.28,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
    })
  );

  const glossBlackMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0x0f1216,
      metalness: 0.65,
      roughness: 0.22,
    })
  );

  const matteTrimMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0x1e2228,
      metalness: 0.1,
      roughness: 0.82,
    })
  );

  const tireMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0x181a1e,
      metalness: 0.05,
      roughness: 0.88,
    })
  );

  const rimMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0x262b33,
      metalness: 0.92,
      roughness: 0.24,
    })
  );

  const rotorMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0x8b929c,
      metalness: 0.95,
      roughness: 0.34,
    })
  );

  const caliperMat = regM(
    new THREE.MeshStandardMaterial({
      color: initialFinish.caliperHex,
      metalness: 0.45,
      roughness: 0.28,
    })
  );

  const chromeMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0xdce2e8,
      metalness: 0.96,
      roughness: 0.14,
    })
  );

  const glassMat = regM(
    new THREE.MeshPhysicalMaterial({
      color: 0x111924,
      metalness: 0.15,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.5,
    })
  );

  const drlMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xdbeeff,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    })
  );

  const brakeLightMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0x99121a,
      emissive: 0xe61922,
      emissiveIntensity: 1.35,
      roughness: 0.22,
    })
  );

  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 32;
  beamCanvas.height = 64;
  const bCtx = beamCanvas.getContext('2d')!;
  const bGrad = bCtx.createLinearGradient(0, 0, 0, 64);
  bGrad.addColorStop(0, 'rgba(255,228,160,0.42)');
  bGrad.addColorStop(0.5, 'rgba(255,214,132,0.14)');
  bGrad.addColorStop(1, 'rgba(255,210,120,0)');
  bCtx.fillStyle = bGrad;
  bCtx.fillRect(0, 0, 32, 64);
  const beamTex = new THREE.CanvasTexture(beamCanvas);
  beamTex.colorSpace = THREE.SRGBColorSpace;

  const headlightConeMat = regM(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: beamTex,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );

  // Soft radial contact shadow flush on y = 0.02
  const shadowPlane = new THREE.Mesh(
    regG(new THREE.PlaneGeometry(6.2, 3.2)),
    regM(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadowMap,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      })
    )
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0.15, 0.025, 0);
  root.add(shadowPlane);

  // --- 1. Sculpted Lower Chassis & Upper Body Silhouette (Beveled ExtrudeGeometry) ---
  // Side profile in X-Y plane, extruded symmetrically along Z
  const lowerShape = new THREE.Shape();
  lowerShape.moveTo(-2.34, 0.28);
  lowerShape.lineTo(-2.39, 0.62); // aggressive rear bumper
  lowerShape.lineTo(-2.30, 0.90); // trunk deck edge
  lowerShape.lineTo(-1.42, 0.96); // trunk base
  lowerShape.lineTo(0.82, 0.96); // beltline
  lowerShape.lineTo(2.14, 0.80); // sculpted downward nose
  lowerShape.lineTo(2.38, 0.58); // aggressive vertical M3 snout
  lowerShape.lineTo(2.36, 0.26); // lower splitter mount
  lowerShape.lineTo(1.88, 0.24);
  lowerShape.lineTo(1.82, 0.28);
  lowerShape.lineTo(-1.82, 0.28);
  lowerShape.lineTo(-1.90, 0.24);
  lowerShape.closePath();

  const lowerGeo = regG(
    new THREE.ExtrudeGeometry(lowerShape, {
      depth: 1.72,
      bevelEnabled: true,
      bevelThickness: 0.085,
      bevelSize: 0.055,
      bevelSegments: 3,
      curveSegments: 8,
    })
  );
  lowerGeo.translate(0, 0, -0.86);
  const lowerBody = new THREE.Mesh(lowerGeo, paintMat);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  bodyTilt.add(lowerBody);

  // Upper Greenhouse / Fastback Cabin
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-1.66, 0.93);
  cabinShape.lineTo(-0.84, 1.38); // crisp rear glass rake
  cabinShape.lineTo(0.32, 1.39); // taut M3 roofline
  cabinShape.lineTo(1.06, 0.95); // steep windshield rake
  cabinShape.closePath();

  const cabinGeo = regG(
    new THREE.ExtrudeGeometry(cabinShape, {
      depth: 1.44,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.04,
      bevelSegments: 2,
    })
  );
  cabinGeo.translate(0, 0, -0.72);
  const cabinGlassMesh = new THREE.Mesh(cabinGeo, glassMat);
  cabinGlassMesh.castShadow = true;
  bodyTilt.add(cabinGlassMesh);

  // Body-colored roof arch rails framing the signature Carbon Fiber roof panel
  const carbonRoof = new THREE.Mesh(
    regG(new THREE.BoxGeometry(1.18, 0.045, 1.24)),
    carbonMat
  );
  carbonRoof.position.set(-0.26, 1.425, 0);
  carbonRoof.castShadow = true;
  bodyTilt.add(carbonRoof);

  // Roof side rails (body paint)
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(
      regG(new THREE.BoxGeometry(1.24, 0.05, 0.12)),
      paintMat
    );
    rail.position.set(-0.26, 1.41, side * 0.66);
    bodyTilt.add(rail);
  }

  // Iconic BMW Shark-Fin roof antenna
  const finShape = new THREE.Shape();
  finShape.moveTo(-0.14, 0);
  finShape.lineTo(0.14, 0);
  finShape.lineTo(-0.08, 0.11);
  finShape.closePath();
  const finGeo = regG(
    new THREE.ExtrudeGeometry(finShape, { depth: 0.045, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008 })
  );
  finGeo.translate(0, 0, -0.0225);
  const fin = new THREE.Mesh(finGeo, glossBlackMat);
  fin.position.set(-0.62, 1.44, 0);
  bodyTilt.add(fin);

  // --- 2. Wide Flared G80 M3 Rear & Front Fender Blisters + Power-Dome Hood ---
  const fenderGeo = regG(new THREE.BoxGeometry(1.06, 0.42, 0.15));
  const fenderPositions: Array<[number, number, number]> = [
    [1.44, 0.56, 0.92],
    [1.44, 0.56, -0.92],
    [-1.42, 0.58, 0.95], // extra-wide rear M3 haunches!
    [-1.42, 0.58, -0.95],
  ];
  for (const [fx, fy, fz] of fenderPositions) {
    const arch = new THREE.Mesh(fenderGeo, paintMat);
    arch.position.set(fx, fy, fz);
    arch.castShadow = true;
    bodyTilt.add(arch);
  }

  // Twin sculpted hood power-domes converging toward the kidney grilles
  for (const side of [-1, 1]) {
    const dome = new THREE.Mesh(
      regG(new THREE.BoxGeometry(1.12, 0.055, 0.34)),
      paintMat
    );
    dome.position.set(1.56, 0.93, side * 0.30);
    dome.rotation.z = -0.105;
    dome.rotation.y = side * 0.05;
    bodyTilt.add(dome);
  }

  // Side aero skirts (matte black carbon trim)
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(
      regG(new THREE.BoxGeometry(2.12, 0.075, 0.10)),
      matteTrimMat
    );
    skirt.position.set(0.0, 0.25, side * 0.95);
    bodyTilt.add(skirt);

    // M3 front fender side breather vent
    const gill = new THREE.Mesh(
      regG(new THREE.BoxGeometry(0.28, 0.14, 0.04)),
      glossBlackMat
    );
    gill.position.set(0.84, 0.66, side * 0.955);
    bodyTilt.add(gill);

    // Iconic M Aero Twin-Stalk Wing Mirrors
    const stalk = new THREE.Mesh(
      regG(new THREE.BoxGeometry(0.10, 0.06, 0.16)),
      glossBlackMat
    );
    stalk.position.set(0.72, 1.00, side * 0.88);
    bodyTilt.add(stalk);

    const mirrorCap = new THREE.Mesh(
      regG(new THREE.BoxGeometry(0.22, 0.11, 0.18)),
      carbonMat
    );
    mirrorCap.position.set(0.68, 1.04, side * 1.00);
    mirrorCap.rotation.y = side * -0.18;
    mirrorCap.castShadow = true;
    bodyTilt.add(mirrorCap);
  }

  // Subtle Carbon Front Lip Splitter
  const splitter = new THREE.Mesh(
    regG(new THREE.BoxGeometry(0.28, 0.055, 1.88)),
    carbonMat
  );
  splitter.position.set(2.34, 0.24, 0);
  bodyTilt.add(splitter);

  // --- 3. Iconic Twin Vertical BMW G80 Kidney Grilles ---
  const grilleFrameGeo = regG(new THREE.BoxGeometry(0.11, 0.46, 0.28));
  const slatGeo = regG(new THREE.BoxGeometry(0.125, 0.025, 0.22));
  for (const side of [-1, 1]) {
    const grille = new THREE.Mesh(grilleFrameGeo, glossBlackMat);
    grille.position.set(2.37, 0.56, side * 0.175);
    grille.rotation.z = 0.08;
    bodyTilt.add(grille);

    // Horizontal double M Competition slats
    for (let s = 0; s < 5; s++) {
      const slat = new THREE.Mesh(slatGeo, matteTrimMat);
      slat.position.set(2.375, 0.40 + s * 0.078, side * 0.175);
      slat.rotation.z = 0.08;
      bodyTilt.add(slat);
    }
  }

  // Tiny iconic M tricolor badge bars inside left kidney grille
  const mColors = [0x3c97d3, 0x1c4587, 0xcc2229];
  for (let i = 0; i < 3; i++) {
    const stripe = new THREE.Mesh(
      regG(new THREE.BoxGeometry(0.03, 0.14, 0.025)),
      regM(new THREE.MeshBasicMaterial({ color: mColors[i] }))
    );
    stripe.position.set(2.435, 0.62, -0.25 + i * 0.03);
    bodyTilt.add(stripe);
  }

  // Lower side brake cooling intakes
  for (const side of [-1, 1]) {
    const duct = new THREE.Mesh(
      regG(new THREE.BoxGeometry(0.14, 0.24, 0.34)),
      glossBlackMat
    );
    duct.position.set(2.31, 0.40, side * 0.64);
    duct.rotation.y = side * -0.18;
    bodyTilt.add(duct);
  }

  // Roundel BMW Hood Emblem
  const badge = new THREE.Mesh(
    regG(new THREE.CylinderGeometry(0.055, 0.055, 0.015, 16)),
    regM(new THREE.MeshStandardMaterial({ color: 0x1f6fb8, metalness: 0.7, roughness: 0.2 }))
  );
  badge.position.set(2.22, 0.815, 0);
  badge.rotation.z = -0.35;
  bodyTilt.add(badge);

  // --- 4. Signature Twin-L Angel-Eye LED Headlights & Soft Forward Cones ---
  for (const side of [-1, 1]) {
    const housing = new THREE.Mesh(
      regG(new THREE.BoxGeometry(0.28, 0.12, 0.40)),
      glossBlackMat
    );
    housing.position.set(2.21, 0.70, side * 0.64);
    housing.rotation.y = side * -0.24;
    bodyTilt.add(housing);

    // Inner & Outer LED L-shaped DRL tubes
    for (const offset of [-0.08, 0.09]) {
      const drl = new THREE.Mesh(
        regG(new THREE.BoxGeometry(0.08, 0.032, 0.12)),
        drlMat
      );
      drl.position.set(2.33, 0.685, side * (0.64 + offset));
      drl.rotation.y = side * -0.24;
      bodyTilt.add(drl);
    }

    // Soft additive headlight beam cone on snow ahead
    const cone = new THREE.Mesh(
      regG(new THREE.ConeGeometry(1.55, 7.2, 16, 1, true)),
      headlightConeMat
    );
    cone.rotation.z = Math.PI / 2;
    cone.position.set(5.9, 0.36, side * 0.68);
    bodyTilt.add(cone);
  }

  // --- 5. Rear Carbon Diffuser, Lip Spoiler, L-Shaped Taillights & Quad M Exhaust ---
  const spoiler = new THREE.Mesh(
    regG(new THREE.BoxGeometry(0.18, 0.055, 1.48)),
    carbonMat
  );
  spoiler.position.set(-2.31, 0.96, 0);
  spoiler.rotation.z = 0.22;
  spoiler.castShadow = true;
  bodyTilt.add(spoiler);

  const diffuser = new THREE.Mesh(
    regG(new THREE.BoxGeometry(0.20, 0.19, 1.56)),
    carbonMat
  );
  diffuser.position.set(-2.36, 0.32, 0);
  bodyTilt.add(diffuser);

  // Iconic M Quad Exhaust Tips (2 per side!)
  const tipGeo = regG(new THREE.CylinderGeometry(0.052, 0.056, 0.20, 14));
  const boostFlames: THREE.Mesh[] = [];
  const flameMat = regM(
    new THREE.MeshBasicMaterial({
      color: 0xffa63d,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  for (const side of [-1, 1]) {
    for (const inner of [-0.068, 0.068]) {
      const tip = new THREE.Mesh(tipGeo, chromeMat);
      tip.rotation.z = Math.PI / 2;
      tip.position.set(-2.47, 0.31, side * 0.50 + inner);
      bodyTilt.add(tip);

      // Exhaust tip soot core
      const core = new THREE.Mesh(
        regG(new THREE.CylinderGeometry(0.038, 0.038, 0.03, 10)),
        glossBlackMat
      );
      core.rotation.z = Math.PI / 2;
      core.position.set(-2.56, 0.31, side * 0.50 + inner);
      bodyTilt.add(core);

      // Boost / backfire flame cone
      const flame = new THREE.Mesh(
        regG(new THREE.ConeGeometry(0.06, 0.55, 8)),
        flameMat
      );
      flame.rotation.z = Math.PI / 2;
      flame.position.set(-2.82, 0.31, side * 0.50 + inner);
      flame.visible = false;
      bodyTilt.add(flame);
      boostFlames.push(flame);
    }

    // L-Shaped Sculpted LED Taillights
    const tail = new THREE.Mesh(
      regG(new THREE.BoxGeometry(0.10, 0.11, 0.48)),
      brakeLightMat
    );
    tail.position.set(-2.38, 0.78, side * 0.62);
    bodyTilt.add(tail);
  }

  // --- 6. Forged M Competition 826M Wheels + Cross-Drilled Rotors + Ceramic Calipers ---
  const wheelPositions: Array<{ x: number; z: number; isFront: boolean; side: number }> = [
    { x: 1.44, z: 0.90, isFront: true, side: 1 },
    { x: 1.44, z: -0.90, isFront: true, side: -1 },
    { x: -1.42, z: 0.93, isFront: false, side: 1 },
    { x: -1.42, z: -0.93, isFront: false, side: -1 },
  ];

  const tireGeo = regG(new THREE.CylinderGeometry(0.35, 0.35, 0.28, 24));
  const rimOuterGeo = regG(new THREE.CylinderGeometry(0.245, 0.245, 0.295, 20));
  const spokeGeo = regG(new THREE.BoxGeometry(0.45, 0.036, 0.035));
  const hubGeo = regG(new THREE.CylinderGeometry(0.065, 0.065, 0.315, 12));
  const rotorGeo = regG(new THREE.CylinderGeometry(0.195, 0.195, 0.055, 18));
  const caliperGeo = regG(new THREE.BoxGeometry(0.12, 0.18, 0.09));

  const frontWheelPivots: THREE.Group[] = [];
  const wheelSpinMeshes: THREE.Group[] = [];

  for (const wp of wheelPositions) {
    const mount = new THREE.Group();
    mount.position.set(wp.x, 0.35, wp.z);
    root.add(mount);

    if (wp.isFront) {
      frontWheelPivots.push(mount);
    }

    // Non-spinning brake caliper mounted relative to steering knuckle
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(wp.isFront ? -0.13 : 0.13, 0.04, wp.side * 0.06);
    mount.add(caliper);

    const spinner = new THREE.Group();
    mount.add(spinner);
    wheelSpinMeshes.push(spinner);

    // Tire (rotated so cylinder axis runs along Z)
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.rotation.x = Math.PI / 2;
    tire.castShadow = true;
    spinner.add(tire);

    // Forged alloy barrel
    const rim = new THREE.Mesh(rimOuterGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    spinner.add(rim);

    // Brake disc rotor visible inside spokes
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    rotor.rotation.x = Math.PI / 2;
    rotor.position.z = wp.side * 0.04;
    spinner.add(rotor);

    // 5-pair Y-spoke M826M forged wheel face
    for (let i = 0; i < 5; i++) {
      const spoke = new THREE.Mesh(spokeGeo, chromeMat);
      spoke.rotation.z = (i * Math.PI) / 5;
      spoke.position.z = wp.side * 0.138;
      spinner.add(spoke);
    }

    // Center hub cap
    const hub = new THREE.Mesh(hubGeo, glossBlackMat);
    hub.rotation.x = Math.PI / 2;
    spinner.add(hub);
  }

  // --- 7. Heavy-Duty Hydraulic Snowplow Blade (Upgradable Width!) ---
  const plowGroup = new THREE.Group();
  plowGroup.position.set(2.38, 0.0, 0);
  bodyTilt.add(plowGroup);

  const plowSteelMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0x2a313a,
      metalness: 0.78,
      roughness: 0.36,
    })
  );
  const plowAccentMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0xe6841f, // crisp alpine plow orange-amber
      metalness: 0.25,
      roughness: 0.34,
    })
  );
  const plowMarkerMat = regM(
    new THREE.MeshStandardMaterial({
      color: 0xffd25a,
      emissive: 0xffa629,
      emissiveIntensity: 1.8,
    })
  );

  // Twin steel push arms & hydraulic lift piston
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(
      regG(new THREE.BoxGeometry(0.68, 0.08, 0.09)),
      plowSteelMat
    );
    arm.position.set(0.24, 0.26, side * 0.44);
    plowGroup.add(arm);
  }
  const piston = new THREE.Mesh(
    regG(new THREE.CylinderGeometry(0.045, 0.055, 0.42, 10)),
    chromeMat
  );
  piston.position.set(0.28, 0.44, 0);
  piston.rotation.z = -0.68;
  plowGroup.add(piston);

  // Concave curved snowplow blade (scaled along Z by upgrade level!)
  const plowBladeGroup = new THREE.Group();
  plowBladeGroup.position.set(0.60, 0.0, 0);
  plowGroup.add(plowBladeGroup);

  const bladeProfile = new THREE.Shape();
  bladeProfile.moveTo(0.06, 0.06);
  bladeProfile.quadraticCurveTo(-0.22, 0.36, 0.14, 0.66);
  bladeProfile.lineTo(0.22, 0.63);
  bladeProfile.quadraticCurveTo(-0.08, 0.36, 0.16, 0.06);
  bladeProfile.closePath();

  const baseBladeWidth = 2.9;
  const bladeGeo = regG(
    new THREE.ExtrudeGeometry(bladeProfile, {
      depth: baseBladeWidth,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 2,
      curveSegments: 10,
    })
  );
  bladeGeo.translate(0, 0, -baseBladeWidth * 0.5);
  const bladeMesh = new THREE.Mesh(bladeGeo, plowAccentMat);
  bladeMesh.castShadow = true;
  plowBladeGroup.add(bladeMesh);

  // Matte black rubber cutting edge along snow surface
  const rubberEdge = new THREE.Mesh(
    regG(new THREE.BoxGeometry(0.11, 0.075, baseBladeWidth + 0.04)),
    matteTrimMat
  );
  rubberEdge.position.set(0.12, 0.06, 0);
  plowBladeGroup.add(rubberEdge);

  // Rear structural reinforcement rib
  const backRib = new THREE.Mesh(
    regG(new THREE.BoxGeometry(0.10, 0.10, baseBladeWidth - 0.16)),
    plowSteelMat
  );
  backRib.position.set(-0.04, 0.34, 0);
  plowBladeGroup.add(backRib);

  // Glowing amber edge markers on top tips of plow blade
  for (const side of [-1, 1]) {
    const markerStick = new THREE.Mesh(
      regG(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 6)),
      matteTrimMat
    );
    markerStick.position.set(0.16, 0.80, side * (baseBladeWidth * 0.5 - 0.05));
    plowBladeGroup.add(markerStick);

    const markerTip = new THREE.Mesh(
      regG(new THREE.SphereGeometry(0.042, 8, 8)),
      plowMarkerMat
    );
    markerTip.position.set(0.16, 0.99, side * (baseBladeWidth * 0.5 - 0.05));
    plowBladeGroup.add(markerTip);
  }

  const setPaintFinish = (finish: PaintFinish) => {
    paintMat.color.setHex(finish.hex);
    paintMat.metalness = finish.metalness;
    paintMat.roughness = finish.roughness;
    paintMat.clearcoat = finish.clearcoat;
    caliperMat.color.setHex(finish.caliperHex);
  };

  const setPlowLevel = (level: number) => {
    const targetW = getPlowWidth(level);
    plowBladeGroup.scale.set(1, 1, targetW / baseBladeWidth);
  };

  const syncFromCar = (car: CarState) => {
    root.position.set(car.x, 0, car.z);
    // Right-handed Y rotation: negative rotation.y rotates +X toward +Z
    root.rotation.y = -car.yaw;

    // Physical squat/dive pitch & corner lean roll
    bodyTilt.rotation.z = car.pitch;
    bodyTilt.rotation.x = car.roll;

    // Subtle impact flash on heavy wall scrape
    if (car.hitFlashTimer > 0) {
      paintMat.emissive.setHex(0xffffff);
      paintMat.emissiveIntensity = 0.25 * (car.hitFlashTimer / 0.06);
    } else {
      paintMat.emissive.setHex(0x000000);
      paintMat.emissiveIntensity = 0;
    }

    // Front wheel steering angle
    for (const p of frontWheelPivots) {
      p.rotation.y = car.steerAngle;
    }

    // Spin all 4 wheels around Z axis (negative Z rotates top forward toward +X)
    for (const s of wheelSpinMeshes) {
      s.rotation.z = -car.wheelSpin;
    }

    // Brighten LED brake lights under braking / handbrake
    brakeLightMat.emissiveIntensity = car.isBraking || car.isHandbraking ? 3.8 : 1.3;

    // Twin-turbo boost flames from quad exhaust tips
    const showFlames = car.isBoosting && car.speedMag > 3;
    for (let i = 0; i < boostFlames.length; i++) {
      const f = boostFlames[i];
      f.visible = showFlames;
      if (showFlames) {
        const flicker = 0.78 + Math.sin(performance.now() * 0.045 + i * 1.9) * 0.35;
        f.scale.set(1, flicker, 1);
      }
    }
  };

  return {
    root,
    bodyTilt,
    frontWheelPivots: [frontWheelPivots[0], frontWheelPivots[1]],
    wheelSpinMeshes,
    plowGroup,
    plowBladeGroup,
    brakeLightMat,
    headlightConeMat,
    paintMat,
    caliperMat,
    boostFlames,
    setPaintFinish,
    setPlowLevel,
    syncFromCar,
    dispose: () => {
      beamTex.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
