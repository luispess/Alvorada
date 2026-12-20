import * as THREE from 'three';
import {getHouseById, HouseId} from '../lib/validation';
import {
  createAwningTexture,
  createBooksTexture,
  createPotionsTexture,
} from './textures';
import {AvatarLook, FurnitureKind} from './types';

export interface CharacterRig {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  headGroup: THREE.Group;
}

export interface AnimatedRef {
  kind: 'flame' | 'water' | 'bubble' | 'floo' | 'snitch';
  mesh: THREE.Object3D;
  baseY: number;
  phase: number;
}

function makeMat(
  color: string | number,
  roughness = 0.72,
  metalness = 0.05,
  extra?: Partial<THREE.MeshStandardMaterialParameters>,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    ...extra,
  });
}

function addShadowDisc(group: THREE.Group, radius = 0.42, opacity = 0.34): void {
  const geo = new THREE.CircleGeometry(radius, 20);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x050812,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(geo, mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.015;
  group.add(disc);
}

/**
 * Builds a charming composite Habbo-inspired 3D wizard avatar (10+ distinct parts)
 * pivoted cleanly at bottom-center (y = 0).
 */
export function buildCharacterRig(
  look: AvatarLook,
  houseId: HouseId,
  scale = 1,
): CharacterRig {
  const group = new THREE.Group();
  group.scale.setScalar(scale);
  addShadowDisc(group, 0.36, 0.36);

  const house = getHouseById(houseId);
  const skinMat = makeMat(look.skin, 0.62, 0.02);
  const hairMat = makeMat(look.hairColor, 0.78, 0.03);
  const robeMat = makeMat(look.robeColor, 0.74, 0.05);
  const trimMat = makeMat(house.primaryHex, 0.68, 0.05);
  const goldMat = makeMat(house.secondaryHex, 0.32, 0.55);
  const shoeMat = makeMat('#1D1917', 0.48, 0.12);
  const eyeMat = makeMat('#16141A', 0.2, 0.1);
  const wandMat = makeMat(look.wandColor, 0.55, 0.15);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.16, 0.32, 0.17);
  const leftLeg = new THREE.Mesh(legGeo, shoeMat);
  leftLeg.position.set(-0.11, 0.16, 0);
  leftLeg.castShadow = true;
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, shoeMat);
  rightLeg.position.set(0.11, 0.16, 0);
  rightLeg.castShadow = true;
  group.add(rightLeg);

  // Torso (robe body + tunic collar)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.28), robeMat);
  torso.position.y = 0.6;
  torso.castShadow = true;
  torso.receiveShadow = true;
  group.add(torso);

  // Robe skirt flare
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.31), robeMat);
  skirt.position.y = 0.36;
  skirt.castShadow = true;
  group.add(skirt);

  // Shirt V-front + house scarf/tie
  const shirt = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.22, 0.03),
    makeMat('#EDEBE4', 0.8, 0.0),
  );
  shirt.position.set(0, 0.74, 0.14);
  group.add(shirt);

  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.035), trimMat);
  tie.position.set(0, 0.7, 0.145);
  group.add(tie);

  if (look.scarf) {
    const scarfBand = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.09, 0.32), trimMat);
    scarfBand.position.set(0, 0.86, 0);
    group.add(scarfBand);
    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.04), goldMat);
    scarfTail.position.set(-0.1, 0.72, 0.165);
    group.add(scarfTail);
  }

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.31, 0.8, 0);
  const leftSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.16), robeMat);
  leftSleeve.position.y = -0.17;
  leftSleeve.castShadow = true;
  leftArm.add(leftSleeve);
  const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.12), skinMat);
  leftHand.position.y = -0.4;
  leftArm.add(leftHand);
  group.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.31, 0.8, 0);
  const rightSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.38, 0.16), robeMat);
  rightSleeve.position.y = -0.17;
  rightSleeve.castShadow = true;
  rightArm.add(rightSleeve);
  const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.12), skinMat);
  rightHand.position.y = -0.4;
  rightArm.add(rightHand);

  // Wand held in right hand
  const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 0.34, 6), wandMat);
  wand.position.set(0.02, -0.42, 0.15);
  wand.rotation.x = Math.PI * 0.36;
  rightArm.add(wand);
  const wandTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.026, 8, 8),
    new THREE.MeshBasicMaterial({color: 0xf7e19c}),
  );
  wandTip.position.set(0.02, -0.35, 0.31);
  rightArm.add(wandTip);
  group.add(rightArm);

  // Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.15, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.42), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  // Eyes
  const eyeGeo = new THREE.BoxGeometry(0.06, 0.075, 0.03);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.1, 0.02, 0.21);
  headGroup.add(leftEye);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.1, 0.02, 0.21);
  headGroup.add(rightEye);

  // Hair styles
  const hairCap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.46), hairMat);
  hairCap.position.set(0, 0.19, -0.01);
  headGroup.add(hairCap);

  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.12), hairMat);
  hairBack.position.set(0, 0.05, -0.19);
  headGroup.add(hairBack);

  if (look.hairStyle === 'long') {
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.28), hairMat);
    sideL.position.set(-0.24, -0.08, -0.06);
    headGroup.add(sideL);
    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.28), hairMat);
    sideR.position.set(0.24, -0.08, -0.06);
    headGroup.add(sideR);
  } else if (look.hairStyle === 'bun') {
    const bun = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.18), hairMat);
    bun.position.set(0, 0.16, -0.27);
    headGroup.add(bun);
  } else if (look.hairStyle === 'curly') {
    const puffL = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), hairMat);
    puffL.position.set(-0.22, 0.08, -0.02);
    headGroup.add(puffL);
    const puffR = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), hairMat);
    puffR.position.set(0.22, 0.08, -0.02);
    headGroup.add(puffR);
  }

  // Round glasses
  if (look.glasses) {
    const frameMat = makeMat('#2A2825', 0.28, 0.72);
    const ringGeo = new THREE.TorusGeometry(0.065, 0.012, 6, 12);
    const lensL = new THREE.Mesh(ringGeo, frameMat);
    lensL.position.set(-0.1, 0.02, 0.22);
    headGroup.add(lensL);
    const lensR = new THREE.Mesh(ringGeo, frameMat);
    lensR.position.set(0.1, 0.02, 0.22);
    headGroup.add(lensR);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.014, 0.014), frameMat);
    bridge.position.set(0, 0.02, 0.22);
    headGroup.add(bridge);
  }

  // Hat options
  if (look.hat === 'wizard') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.06, 12), robeMat);
    brim.position.set(0, 0.26, 0);
    headGroup.add(brim);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.62, 10), robeMat);
    cone.position.set(0, 0.57, -0.02);
    cone.rotation.x = -0.08;
    headGroup.add(cone);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.275, 0.06, 10), goldMat);
    band.position.set(0, 0.3, 0);
    headGroup.add(band);
  } else if (look.hat === 'beanie') {
    const beanie = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.16, 0.47), trimMat);
    beanie.position.set(0, 0.24, 0);
    headGroup.add(beanie);
  }

  group.add(headGroup);

  return {group, leftLeg, rightLeg, leftArm, rightArm, headGroup};
}

/**
 * Builds composite 3–12 part procedural furniture & interactive props.
 * Every prop is grounded with bottom-center pivot at y = 0.
 */
export function buildFurnitureMesh(
  kind: FurnitureKind,
  anisotropy: number,
  animated: AnimatedRef[],
  customColor?: string,
): THREE.Group {
  const g = new THREE.Group();
  const woodMat = makeMat('#6E4728', 0.78, 0.05);
  const darkWoodMat = makeMat('#4B2E1A', 0.82, 0.04);
  const brassMat = makeMat('#CFA146', 0.24, 0.88);
  const stoneMat = makeMat('#9E9A94', 0.88, 0.04);
  const ironMat = makeMat('#2B2E36', 0.42, 0.78);
  const flameMat = new THREE.MeshBasicMaterial({color: 0xffb347});
  const flameInnerMat = new THREE.MeshBasicMaterial({color: 0xfff0a3});

  switch (kind) {
    case 'fountain': {
      addShadowDisc(g, 1.35, 0.32);
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 2.2), stoneMat);
      base.position.y = 0.175;
      base.castShadow = true;
      base.receiveShadow = true;
      g.add(base);

      const basin = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 1.9), makeMat('#8B8884', 0.82));
      basin.position.y = 0.4;
      g.add(basin);

      const water = new THREE.Mesh(
        new THREE.BoxGeometry(1.72, 0.08, 1.72),
        new THREE.MeshStandardMaterial({
          color: '#52A8E8',
          roughness: 0.12,
          metalness: 0.15,
          transparent: true,
          opacity: 0.88,
          emissive: '#1D4D7A',
          emissiveIntensity: 0.25,
        }),
      );
      water.position.y = 0.48;
      g.add(water);
      animated.push({kind: 'water', mesh: water, baseY: 0.48, phase: 0});

      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.9, 10), stoneMat);
      pillar.position.y = 0.78;
      pillar.castShadow = true;
      g.add(pillar);

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.18, 0.16, 12), stoneMat);
      bowl.position.y = 1.24;
      g.add(bowl);

      const spout = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 10),
        new THREE.MeshBasicMaterial({color: 0xbce6ff}),
      );
      spout.position.y = 1.44;
      g.add(spout);
      animated.push({kind: 'bubble', mesh: spout, baseY: 1.44, phase: 1.2});
      break;
    }

    case 'bookshelf': {
      addShadowDisc(g, 0.85, 0.3);
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.25, 0.48), darkWoodMat);
      body.position.y = 1.125;
      body.castShadow = true;
      body.receiveShadow = true;
      g.add(body);

      const crown = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 0.56), woodMat);
      crown.position.y = 2.28;
      g.add(crown);

      const booksTex = createBooksTexture(anisotropy);
      const booksFace = new THREE.Mesh(
        new THREE.PlaneGeometry(1.26, 1.98),
        new THREE.MeshStandardMaterial({map: booksTex, roughness: 0.8}),
      );
      booksFace.position.set(0, 1.12, 0.245);
      g.add(booksFace);
      break;
    }

    case 'potion_rack': {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 0.22), darkWoodMat);
      frame.position.y = 1.85;
      g.add(frame);
      const potTex = createPotionsTexture(anisotropy);
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(1.48, 0.98),
        new THREE.MeshStandardMaterial({
          map: potTex,
          roughness: 0.35,
          emissive: '#1D2930',
          emissiveIntensity: 0.35,
        }),
      );
      face.position.set(0, 1.85, 0.115);
      g.add(face);
      break;
    }

    case 'desk':
    case 'table':
    case 'feast_table': {
      const isFeast = kind === 'feast_table';
      const w = isFeast ? 2.6 : kind === 'desk' ? 1.2 : 1.7;
      const d = isFeast ? 1.1 : kind === 'desk' ? 0.78 : 0.9;
      addShadowDisc(g, w * 0.45, 0.28);

      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), woodMat);
      top.position.y = 0.72;
      top.castShadow = true;
      top.receiveShadow = true;
      g.add(top);

      const legGeo = new THREE.BoxGeometry(0.11, 0.68, 0.11);
      for (const lx of [-w / 2 + 0.12, w / 2 - 0.12]) {
        for (const lz of [-d / 2 + 0.1, d / 2 - 0.1]) {
          const leg = new THREE.Mesh(legGeo, darkWoodMat);
          leg.position.set(lx, 0.34, lz);
          leg.castShadow = true;
          g.add(leg);
        }
      }

      if (kind === 'desk') {
        const book = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.26), makeMat('#EFE8D4', 0.85));
        book.position.set(-0.08, 0.8, 0.04);
        g.add(book);
        const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 8), makeMat('#F5E6C4', 0.8));
        candle.position.set(0.34, 0.88, -0.1);
        g.add(candle);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.11, 6), flameMat);
        flame.position.set(0.34, 1.03, -0.1);
        g.add(flame);
        animated.push({kind: 'flame', mesh: flame, baseY: 1.03, phase: Math.random() * 6});
      } else if (isFeast) {
        const cloth = new THREE.Mesh(new THREE.BoxGeometry(w - 0.18, 0.03, d - 0.14), makeMat('#EFEAD9', 0.9));
        cloth.position.y = 0.795;
        g.add(cloth);
        for (const gx of [-0.75, -0.2, 0.35, 0.82]) {
          const goblet = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.035, 0.16, 8), brassMat);
          goblet.position.set(gx, 0.89, 0.14);
          g.add(goblet);
        }
        const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 8), makeMat('#F5E6C4', 0.8));
        candle.position.set(0, 0.91, -0.12);
        g.add(candle);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 6), flameMat);
        flame.position.set(0, 1.07, -0.12);
        g.add(flame);
        animated.push({kind: 'flame', mesh: flame, baseY: 1.07, phase: 2.1});
      }
      break;
    }

    case 'cauldron':
    case 'cauldron_big': {
      const s = kind === 'cauldron_big' ? 1.55 : 0.9;
      addShadowDisc(g, 0.58 * s, 0.34);

      if (kind === 'cauldron_big') {
        // Hearth flame underneath
        const log1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 6), darkWoodMat);
        log1.rotation.z = Math.PI / 2;
        log1.position.y = 0.08;
        g.add(log1);
        for (const fx of [-0.32, 0, 0.32]) {
          const fire = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 7), flameMat);
          fire.position.set(fx, 0.2, 0.22);
          g.add(fire);
          animated.push({kind: 'flame', mesh: fire, baseY: 0.2, phase: fx * 5});
        }
      }

      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.46 * s, 0.38 * s, 0.62 * s, 14), ironMat);
      pot.position.y = 0.44 * s;
      pot.castShadow = true;
      g.add(pot);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46 * s, 0.065 * s, 8, 16), ironMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.74 * s;
      g.add(rim);

      const brew = new THREE.Mesh(
        new THREE.CircleGeometry(0.43 * s, 14),
        new THREE.MeshStandardMaterial({
          color: '#3CF07A',
          emissive: '#1DC75B',
          emissiveIntensity: 0.8,
          roughness: 0.2,
        }),
      );
      brew.rotation.x = -Math.PI / 2;
      brew.position.y = 0.75 * s;
      g.add(brew);

      const bubble = new THREE.Mesh(
        new THREE.SphereGeometry(0.08 * s, 8, 8),
        new THREE.MeshBasicMaterial({color: 0x8dffb4, transparent: true, opacity: 0.8}),
      );
      bubble.position.set(0.1 * s, 0.82 * s, 0.05 * s);
      g.add(bubble);
      animated.push({kind: 'bubble', mesh: bubble, baseY: 0.82 * s, phase: 0.6});

      const ladle = new THREE.Mesh(new THREE.CylinderGeometry(0.035 * s, 0.035 * s, 0.78 * s, 6), woodMat);
      ladle.position.set(0.28 * s, 0.92 * s, -0.05 * s);
      ladle.rotation.z = -0.38;
      g.add(ladle);
      break;
    }

    case 'fireplace': {
      addShadowDisc(g, 0.95, 0.34);
      const surround = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.85, 0.56), stoneMat);
      surround.position.y = 0.925;
      surround.castShadow = true;
      g.add(surround);

      const mantel = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.16, 0.68), makeMat('#7E7A75', 0.82));
      mantel.position.y = 1.9;
      g.add(mantel);

      const recess = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.0, 0.26), makeMat('#1D1615', 0.9));
      recess.position.set(0, 0.56, 0.2);
      g.add(recess);

      for (const fx of [-0.26, 0, 0.26]) {
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.52, 7), flameMat);
        f.position.set(fx, 0.42, 0.26);
        g.add(f);
        animated.push({kind: 'flame', mesh: f, baseY: 0.42, phase: fx * 8 + 1});
      }
      const core = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.34, 6), flameInnerMat);
      core.position.set(0, 0.36, 0.3);
      g.add(core);
      animated.push({kind: 'flame', mesh: core, baseY: 0.36, phase: 3.1});
      break;
    }

    case 'candelabra': {
      addShadowDisc(g, 0.32, 0.25);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.24, 0.18, 10), brassMat);
      base.position.y = 0.09;
      g.add(base);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 1.5, 8), brassMat);
      stem.position.y = 0.9;
      stem.castShadow = true;
      g.add(stem);

      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.055, 0.055), brassMat);
      crossbar.position.y = 1.52;
      g.add(crossbar);

      for (const cx of [-0.28, 0, 0.28]) {
        const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.26, 8), makeMat('#F5E6C4', 0.8));
        candle.position.set(cx, cx === 0 ? 1.72 : 1.66, 0);
        g.add(candle);

        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.13, 6), flameMat);
        flame.position.set(cx, cx === 0 ? 1.9 : 1.84, 0);
        g.add(flame);
        animated.push({kind: 'flame', mesh: flame, baseY: flame.position.y, phase: cx * 7});
      }
      break;
    }

    case 'armor': {
      addShadowDisc(g, 0.5, 0.32);
      const steel = makeMat('#B4BDC8', 0.26, 0.86);
      const darkSteel = makeMat('#7B8492', 0.34, 0.82);

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.2, 0.7), stoneMat);
      plinth.position.y = 0.1;
      g.add(plinth);

      for (const lx of [-0.14, 0.14]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.2), steel);
        leg.position.set(lx, 0.51, 0);
        leg.castShadow = true;
        g.add(leg);
      }

      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.34), steel);
      chest.position.y = 1.12;
      chest.castShadow = true;
      g.add(chest);

      for (const sx of [-0.36, 0.36]) {
        const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), darkSteel);
        pauldron.position.set(sx, 1.34, 0);
        g.add(pauldron);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.52, 0.16), steel);
        arm.position.set(sx, 1.04, 0);
        g.add(arm);
      }

      const helm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.32), steel);
      helm.position.y = 1.62;
      g.add(helm);
      const plume = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 6), makeMat('#B83636', 0.8));
      plume.position.set(0, 1.9, 0);
      g.add(plume);
      break;
    }

    case 'bed': {
      addShadowDisc(g, 1.15, 0.28);
      const quiltColor = customColor ?? '#1F6E4A';
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.34, 1.98), darkWoodMat);
      frame.position.y = 0.17;
      frame.castShadow = true;
      g.add(frame);

      const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.96, 0.14), woodMat);
      headboard.position.set(0, 0.48, -0.94);
      headboard.castShadow = true;
      g.add(headboard);

      const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.2, 1.82), makeMat('#EDE9DD', 0.9));
      mattress.position.y = 0.4;
      g.add(mattress);

      const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.29, 0.22, 1.18), makeMat(quiltColor, 0.86));
      blanket.position.set(0, 0.42, 0.32);
      g.add(blanket);

      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 0.38), makeMat('#F7F4EC', 0.92));
      pillow.position.set(0, 0.56, -0.62);
      g.add(pillow);
      break;
    }

    case 'armchair': {
      addShadowDisc(g, 0.52, 0.28);
      const fabric = makeMat(customColor ?? '#1F6E4A', 0.85, 0.04);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.38, 0.78), fabric);
      seat.position.y = 0.26;
      seat.castShadow = true;
      g.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.68, 0.2), fabric);
      back.position.set(0, 0.62, -0.3);
      back.castShadow = true;
      g.add(back);
      for (const ax of [-0.36, 0.36]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.3, 0.72), fabric);
        arm.position.set(ax, 0.5, 0);
        g.add(arm);
      }
      break;
    }

    case 'chair': {
      addShadowDisc(g, 0.36, 0.24);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.54), woodMat);
      seat.position.y = 0.42;
      seat.castShadow = true;
      g.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.54, 0.08), woodMat);
      back.position.set(0, 0.7, -0.23);
      g.add(back);
      for (const lx of [-0.22, 0.22]) {
        for (const lz of [-0.2, 0.2]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.4, 0.07), darkWoodMat);
          leg.position.set(lx, 0.2, lz);
          g.add(leg);
        }
      }
      break;
    }

    case 'rug': {
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.03, 2.0),
        makeMat(customColor ?? '#254E8F', 0.94, 0.0),
      );
      base.position.y = 0.02;
      base.receiveShadow = true;
      g.add(base);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(2.48, 0.036, 1.68),
        makeMat('#D4A853', 0.88, 0.05),
      );
      trim.position.y = 0.022;
      g.add(trim);
      const inner = new THREE.Mesh(
        new THREE.BoxGeometry(2.26, 0.04, 1.48),
        makeMat(customColor ?? '#254E8F', 0.94, 0.0),
      );
      inner.position.y = 0.024;
      g.add(inner);
      break;
    }

    case 'chest':
    case 'trunk': {
      addShadowDisc(g, 0.55, 0.28);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.52, 0.58), darkWoodMat);
      box.position.y = 0.26;
      box.castShadow = true;
      g.add(box);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.99, 0.14, 0.62), woodMat);
      lid.position.y = 0.55;
      g.add(lid);
      const lock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.06), brassMat);
      lock.position.set(0, 0.44, 0.3);
      g.add(lock);
      break;
    }

    case 'plant': {
      addShadowDisc(g, 0.34, 0.24);
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.16, 0.34, 10), makeMat('#A9603B', 0.86));
      pot.position.y = 0.17;
      pot.castShadow = true;
      g.add(pot);
      const leafMat = makeMat('#3B8A4A', 0.82);
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), leafMat);
      b1.position.set(0, 0.52, 0);
      b1.castShadow = true;
      g.add(b1);
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), makeMat('#4DA15C', 0.82));
      b2.position.set(0.14, 0.48, 0.08);
      g.add(b2);
      break;
    }

    case 'mandrake': {
      addShadowDisc(g, 0.32, 0.24);
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.18, 0.36, 10), makeMat('#9E5A38', 0.86));
      pot.position.y = 0.18;
      g.add(pot);
      const root = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), makeMat('#B59A76', 0.9));
      root.position.y = 0.4;
      g.add(root);
      for (const ang of [-0.5, 0, 0.5]) {
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 5), makeMat('#47944C', 0.8));
        leaf.position.set(Math.sin(ang) * 0.12, 0.62, Math.cos(ang) * 0.04);
        leaf.rotation.z = -ang;
        g.add(leaf);
      }
      break;
    }

    case 'book_stack': {
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.32), makeMat('#8E2828', 0.78));
      b1.position.y = 0.82;
      g.add(b1);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.28), makeMat('#254E8F', 0.78));
      b2.position.y = 0.9;
      b2.rotation.y = 0.25;
      g.add(b2);
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.13, 0),
        new THREE.MeshBasicMaterial({color: 0xf4ce6c}),
      );
      orb.position.y = 1.32;
      g.add(orb);
      animated.push({kind: 'snitch', mesh: orb, baseY: 1.32, phase: 0.4});
      break;
    }

    case 'shop_olivaras':
    case 'shop_malkin':
    case 'shop_florean': {
      const primary =
        kind === 'shop_olivaras' ? '#5E3B8A' : kind === 'shop_malkin' ? '#A3456F' : '#2E7D5E';
      const secondary = '#E8DFC8';
      addShadowDisc(g, 1.0, 0.32);

      const counter = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.9, 0.85), makeMat(primary, 0.72));
      counter.position.y = 0.45;
      counter.castShadow = true;
      g.add(counter);

      const top = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.09, 0.94), woodMat);
      top.position.y = 0.92;
      g.add(top);

      // Striped shop awning
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.22, 1.02),
        new THREE.MeshStandardMaterial({
          map: createAwningTexture(primary, secondary, anisotropy),
          roughness: 0.85,
        }),
      );
      awning.position.set(0, 2.25, 0.1);
      awning.rotation.x = 0.18;
      g.add(awning);

      // Awning poles
      for (const px of [-0.84, 0.84]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.32, 6), brassMat);
        pole.position.set(px, 1.58, 0.38);
        g.add(pole);
      }

      // Signature merchandise on counter
      if (kind === 'shop_olivaras') {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.1, 0.22), makeMat('#3B2A52', 0.8));
        box.position.set(-0.2, 1.01, 0);
        g.add(box);
      } else if (kind === 'shop_malkin') {
        const fabric = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.34), makeMat('#2E6DA4', 0.85));
        fabric.position.set(0.18, 1.04, 0);
        g.add(fabric);
      } else {
        const frog = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.22), makeMat('#4BB85E', 0.72));
        frog.position.set(0, 1.04, 0.05);
        g.add(frog);
      }
      break;
    }

    case 'quidditch_hoops': {
      for (const [hx, hh] of [
        [-1.8, 2.8],
        [0, 3.6],
        [1.8, 2.5],
      ]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, hh, 8), brassMat);
        pole.position.set(hx, hh / 2, 0);
        pole.castShadow = true;
        g.add(pole);
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.065, 8, 20), brassMat);
        hoop.position.set(hx, hh + 0.56, 0);
        hoop.castShadow = true;
        g.add(hoop);
      }
      break;
    }

    case 'snitch': {
      const snitchGroup = new THREE.Group();
      snitchGroup.position.y = 1.6;
      const body = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 12, 12),
        makeMat('#F5C84B', 0.16, 0.94, {emissive: '#B8861A', emissiveIntensity: 0.45}),
      );
      snitchGroup.add(body);
      const wingMat = new THREE.MeshBasicMaterial({color: 0xf9f7f0, transparent: true, opacity: 0.9});
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.02), wingMat);
      wingL.position.set(-0.28, 0.04, 0);
      snitchGroup.add(wingL);
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.02), wingMat);
      wingR.position.set(0.28, 0.04, 0);
      snitchGroup.add(wingR);
      g.add(snitchGroup);
      animated.push({kind: 'snitch', mesh: snitchGroup, baseY: 1.6, phase: 0});
      break;
    }

    case 'broom_rack': {
      addShadowDisc(g, 0.65, 0.24);
      const rack = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.16, 0.4), darkWoodMat);
      rack.position.y = 0.08;
      g.add(rack);
      for (const bx of [-0.42, 0, 0.42]) {
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.35, 6), woodMat);
        handle.position.set(bx, 0.85, 0);
        handle.rotation.z = 0.08;
        g.add(handle);
        const bristles = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.42, 6), makeMat('#C99A32', 0.9));
        bristles.position.set(bx - 0.05, 0.26, 0);
        g.add(bristles);
      }
      break;
    }
  }

  return g;
}
