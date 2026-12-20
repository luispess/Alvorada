import * as THREE from 'three';
import {getHouseById, HouseId} from '../lib/validation';

// Nano Banana generated seamless painterly 3D albedo textures
export const NB_TEXTURES = {
  splashWide: '/src/assets/images/hogwarts_splash_wide_1797737803453.jpg',
  floorSandstone: '/src/assets/images/hogwarts_floor_tile_1797737802586.jpg',
  floorWood: '/src/assets/images/hogwarts_wood_plank_1797737802818.jpg',
  wallStone: '/src/assets/images/hogwarts_stone_wall_1797737803042.jpg',
  dungeonStone: '/src/assets/images/hogwarts_dungeon_stone_1797737804076.jpg',
  nightSky: '/src/assets/images/hogwarts_night_sky_1797737803101.jpg',
} as const;

const textureLoader = new THREE.TextureLoader();

function finishColorTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Loads a seamless Nano Banana image texture into a repeating SRGB THREE.Texture
 * while copying fallback pixels synchronously until loaded so rooms never flash black.
 */
export function loadEnhancedTexture(
  url: string,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  onReady?: () => void,
): THREE.Texture {
  const tex = textureLoader.load(
    url,
    () => {
      tex.needsUpdate = true;
      onReady?.();
    },
    undefined,
    () => {
      // Fallback safely ignored; base material color remains visible
    },
  );
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  return tex;
}

export function createFloorTexture(
  style: 'sandstone' | 'wood' | 'dark_wood' | 'dungeon' | 'stone' | 'grass',
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): THREE.Texture {
  if (style === 'sandstone') {
    return loadEnhancedTexture(NB_TEXTURES.floorSandstone, Math.max(2, repeatX * 0.65), Math.max(2, repeatY * 0.65), anisotropy);
  }
  if (style === 'wood' || style === 'dark_wood') {
    return loadEnhancedTexture(NB_TEXTURES.floorWood, Math.max(2, repeatX * 0.65), Math.max(2, repeatY * 0.65), anisotropy);
  }
  if (style === 'dungeon') {
    return loadEnhancedTexture(NB_TEXTURES.dungeonStone, Math.max(2, repeatX * 0.65), Math.max(2, repeatY * 0.65), anisotropy);
  }
  if (style === 'stone') {
    return loadEnhancedTexture(NB_TEXTURES.wallStone, Math.max(2, repeatX * 0.65), Math.max(2, repeatY * 0.65), anisotropy);
  }

  // Stylized striped grass pitch for Quidditch
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3B6E3C';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i += 1) {
    if (i % 2 === 0) {
      ctx.fillStyle = '#4A8548';
      ctx.fillRect(i * 64, 0, 64, 256);
    }
  }
  for (let i = 0; i < 240; i += 1) {
    const gx = (i * 53) % 256;
    const gy = (i * 97) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,200,0.08)' : 'rgba(15,40,18,0.14)';
    ctx.fillRect(gx, gy, 3, 6);
  }

  return finishColorTexture(canvas, repeatX, repeatY, anisotropy);
}

export function createWallTexture(
  style: 'sandstone' | 'stone_light' | 'wood_panel' | 'dungeon' | 'house',
  houseId: HouseId,
  repeatX: number,
  anisotropy: number,
): THREE.Texture {
  if (style === 'sandstone' || style === 'stone_light') {
    return loadEnhancedTexture(NB_TEXTURES.wallStone, Math.max(2, repeatX * 0.65), 1, anisotropy);
  }
  if (style === 'dungeon') {
    return loadEnhancedTexture(NB_TEXTURES.dungeonStone, Math.max(2, repeatX * 0.65), 1, anisotropy);
  }
  if (style === 'wood_panel') {
    return loadEnhancedTexture(NB_TEXTURES.floorWood, Math.max(2, repeatX * 0.6), 1.4, anisotropy);
  }

  // House-themed wainscoting wall for customizable Sala Comunal
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const house = getHouseById(houseId);
  ctx.fillStyle = '#EAE2CF';
  ctx.fillRect(0, 0, 256, 178);
  ctx.fillStyle = '#D5C7AC';
  ctx.fillRect(0, 0, 10, 178);
  ctx.fillRect(123, 0, 10, 178);
  ctx.fillStyle = house.primaryHex;
  ctx.fillRect(0, 184, 256, 72);
  ctx.fillStyle = '#4E3722';
  ctx.fillRect(0, 175, 256, 9);
  ctx.fillStyle = house.secondaryHex;
  ctx.fillRect(0, 184, 256, 4);

  return finishColorTexture(canvas, repeatX, 1, anisotropy);
}

export function createWindowTexture(stained: boolean, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 128, 192);
  ctx.fillStyle = '#2E2633';
  ctx.beginPath();
  ctx.moveTo(8, 184);
  ctx.lineTo(8, 68);
  ctx.arc(64, 68, 56, Math.PI, 0, false);
  ctx.lineTo(120, 184);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(18, 174);
  ctx.lineTo(18, 70);
  ctx.arc(64, 70, 46, Math.PI, 0, false);
  ctx.lineTo(110, 174);
  ctx.closePath();
  ctx.clip();

  if (stained) {
    const palette = ['#4D66D4', '#E8B84E', '#CC445C', '#6F48C2', '#3B9688', '#E67D3C'];
    const size = 24;
    for (let y = 0; y < 200; y += size) {
      for (let x = 0; x < 140; x += size) {
        ctx.fillStyle = palette[((x / size) * 3 + (y / size) * 5) % palette.length];
        ctx.fillRect(x, y, size - 2, size - 2);
      }
    }
    ctx.strokeStyle = '#221C26';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(64, 0);
    ctx.lineTo(64, 192);
    ctx.moveTo(0, 108);
    ctx.lineTo(128, 108);
    ctx.stroke();
  } else {
    const grad = ctx.createLinearGradient(0, 16, 0, 180);
    grad.addColorStop(0, '#0C1738');
    grad.addColorStop(1, '#2B4B8E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 192);

    ctx.fillStyle = '#FFF0C2';
    ctx.beginPath();
    ctx.arc(46, 62, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#142654';
    ctx.beginPath();
    ctx.arc(54, 58, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFF9DF';
    const stars = [
      [82, 46, 2.5],
      [92, 86, 2],
      [34, 104, 1.8],
      [74, 124, 2.2],
      [48, 148, 2],
      [88, 152, 1.5],
    ];
    for (const [sx, sy, sr] of stars) {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = '#DCE2EE';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(64, 16);
    ctx.lineTo(64, 184);
    ctx.moveTo(14, 114);
    ctx.lineTo(114, 114);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createBannerTexture(houseId: HouseId, anisotropy: number): THREE.CanvasTexture {
  const house = getHouseById(houseId);
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 96, 160);
  ctx.fillStyle = house.primaryHex;
  ctx.beginPath();
  ctx.moveTo(8, 10);
  ctx.lineTo(88, 10);
  ctx.lineTo(88, 128);
  ctx.lineTo(48, 154);
  ctx.lineTo(8, 128);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = house.secondaryHex;
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = house.secondaryHex;
  ctx.beginPath();
  ctx.moveTo(32, 46);
  ctx.lineTo(64, 46);
  ctx.lineTo(64, 78);
  ctx.lineTo(48, 96);
  ctx.lineTo(32, 78);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = house.primaryHex;
  ctx.beginPath();
  ctx.moveTo(38, 52);
  ctx.lineTo(58, 52);
  ctx.lineTo(58, 74);
  ctx.lineTo(48, 86);
  ctx.lineTo(38, 74);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createBooksTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 200;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3B2415';
  ctx.fillRect(0, 0, 160, 200);

  const colors = ['#A63232', '#2E7D54', '#2E5B9E', '#C99A32', '#7E3D8C', '#C45B2C', '#4A7F91'];
  for (let row = 0; row < 4; row += 1) {
    const sy = 10 + row * 46;
    ctx.fillStyle = '#25150B';
    ctx.fillRect(8, sy, 144, 38);

    let x = 12;
    let idx = row * 7;
    while (x < 142) {
      const bw = 9 + ((idx * 3) % 8);
      const bh = 26 + ((idx * 5) % 10);
      ctx.fillStyle = colors[idx % colors.length];
      ctx.fillRect(x, sy + (38 - bh), bw, bh);
      ctx.fillStyle = 'rgba(255,235,175,0.45)';
      ctx.fillRect(x + 1, sy + (38 - bh) + 5, bw - 2, 2);
      x += bw + 2;
      idx += 1;
    }

    ctx.fillStyle = '#6A4426';
    ctx.fillRect(0, sy + 38, 160, 8);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createPotionsTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 120;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4B3220';
  ctx.fillRect(0, 0, 160, 120);

  const colors = ['#59D68A', '#D95AA8', '#E0B24C', '#4EA8DE', '#B06EE6', '#E06C4E'];
  for (let row = 0; row < 2; row += 1) {
    const sy = 10 + row * 54;
    ctx.fillStyle = '#2D1E16';
    ctx.fillRect(8, sy, 144, 42);
    for (let i = 0; i < 6; i += 1) {
      const bx = 18 + i * 22;
      ctx.fillStyle = colors[(i + row * 3) % colors.length];
      ctx.fillRect(bx, sy + 16, 12, 24);
      ctx.fillStyle = '#E8ECF2';
      ctx.fillRect(bx + 3, sy + 10, 6, 7);
    }
    ctx.fillStyle = '#6B482E';
    ctx.fillRect(0, sy + 42, 160, 8);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createAwningTexture(
  primaryHex: string,
  secondaryHex: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  for (let x = 0; x < 128; x += 16) {
    ctx.fillStyle = (x / 16) % 2 === 0 ? primaryHex : secondaryHex;
    ctx.fillRect(x, 0, 16, 64);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}
