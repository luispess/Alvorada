import * as THREE from 'three';
import {getHouseById, HouseId} from '../lib/validation';

/**
 * Procedural CanvasTexture generators for Hogwarts Hotel 3D diorama.
 * Zero external image dependencies — 100% deterministic in-memory PBR textures.
 */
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

export function createFloorTexture(
  style: 'sandstone' | 'wood' | 'dark_wood' | 'dungeon' | 'stone' | 'grass',
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  if (style === 'wood' || style === 'dark_wood') {
    const base = style === 'wood' ? '#7E5431' : '#654126';
    const plankA = style === 'wood' ? '#8C603A' : '#70492B';
    const plankB = style === 'wood' ? '#724B2A' : '#5B3A20';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);

    const rows = 8;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r += 1) {
      ctx.fillStyle = r % 2 === 0 ? plankA : plankB;
      ctx.fillRect(0, r * rh, 256, rh);

      // Subtle wood grain streaks
      ctx.fillStyle = 'rgba(255,220,180,0.06)';
      ctx.fillRect(0, r * rh + 4, 256, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(0, r * rh + rh - 2, 256, 2);

      // Vertical plank joint
      const jointX = ((r * 83) % 200) + 24;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(jointX, r * rh, 2, rh);
    }
  } else if (style === 'grass') {
    ctx.fillStyle = '#3B6E3C';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i += 1) {
      if (i % 2 === 0) {
        ctx.fillStyle = '#477F45';
        ctx.fillRect(i * 64, 0, 64, 256);
      }
    }
    for (let i = 0; i < 180; i += 1) {
      const gx = (i * 53) % 256;
      const gy = (i * 97) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,200,0.07)' : 'rgba(15,40,18,0.12)';
      ctx.fillRect(gx, gy, 3, 6);
    }
  } else {
    // Tile-based sandstone / stone / dungeon
    const bg =
      style === 'sandstone' ? '#A8967B' : style === 'stone' ? '#8B878F' : '#585763';
    const tileA =
      style === 'sandstone' ? '#B8A68B' : style === 'stone' ? '#9B969E' : '#63626F';
    const tileB =
      style === 'sandstone' ? '#9D8C72' : style === 'stone' ? '#7E7A83' : '#4E4D59';
    const mortar = style === 'dungeon' ? '#363541' : '#6F6354';

    ctx.fillStyle = mortar;
    ctx.fillRect(0, 0, 256, 256);

    const grid = 4;
    const cell = 256 / grid;
    for (let r = 0; r < grid; r += 1) {
      for (let c = 0; c < grid; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? tileA : tileB;
        ctx.fillRect(c * cell + 3, r * cell + 3, cell - 6, cell - 6);
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        ctx.fillRect(c * cell + 3, r * cell + 3, cell - 6, 4);
        ctx.fillStyle = bg;
        ctx.fillRect(c * cell + 14, r * cell + 20, 8, 4);
        ctx.fillRect(c * cell + 36, r * cell + 42, 6, 4);
      }
    }
  }

  return finishColorTexture(canvas, repeatX, repeatY, anisotropy);
}

export function createWallTexture(
  style: 'sandstone' | 'stone_light' | 'wood_panel' | 'dungeon' | 'house',
  houseId: HouseId,
  repeatX: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  if (style === 'wood_panel') {
    ctx.fillStyle = '#5E3D23';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = x % 64 === 0 ? '#6E482A' : '#563720';
      ctx.fillRect(x, 0, 30, 256);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x + 30, 0, 2, 256);
    }
    ctx.fillStyle = '#402614';
    ctx.fillRect(0, 210, 256, 46);
    ctx.fillStyle = '#9C7A46';
    ctx.fillRect(0, 204, 256, 6);
  } else if (style === 'house') {
    const house = getHouseById(houseId);
    // Warm cream plaster upper wall + house-colored wainscoting lower wall
    ctx.fillStyle = '#E6DEC9';
    ctx.fillRect(0, 0, 256, 178);
    ctx.fillStyle = '#D4C7AC';
    ctx.fillRect(0, 0, 8, 178);
    ctx.fillRect(124, 0, 8, 178);
    ctx.fillStyle = house.primaryHex;
    ctx.fillRect(0, 184, 256, 72);
    ctx.fillStyle = '#4E3722';
    ctx.fillRect(0, 176, 256, 8);
    ctx.fillStyle = house.secondaryHex;
    ctx.fillRect(0, 184, 256, 3);
  } else {
    const mortar =
      style === 'dungeon' ? '#363644' : style === 'stone_light' ? '#9C979E' : '#9B876C';
    const brickA =
      style === 'dungeon' ? '#6B6A7A' : style === 'stone_light' ? '#CFC9CF' : '#D6C29E';
    const brickB =
      style === 'dungeon' ? '#5E5D6B' : style === 'stone_light' ? '#C1BAC2' : '#CAB48E';

    ctx.fillStyle = mortar;
    ctx.fillRect(0, 0, 256, 256);

    const rows = 8;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r += 1) {
      const offset = (r % 2) * 32;
      for (let c = -1; c < 5; c += 1) {
        const bx = c * 64 + offset;
        ctx.fillStyle = (r + c) % 2 === 0 ? brickA : brickB;
        ctx.fillRect(bx + 2, r * rh + 2, 60, rh - 4);
        ctx.fillStyle = 'rgba(255,255,255,0.09)';
        ctx.fillRect(bx + 2, r * rh + 2, 60, 3);
      }
    }
  }

  return finishColorTexture(canvas, repeatX, 1, anisotropy);
}

export function createWindowTexture(stained: boolean, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 128, 192);
  ctx.fillStyle = '#332C35';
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
    const palette = ['#4D66D4', '#E0B24C', '#C44558', '#6B48B8', '#3B8A7E', '#DF7B3C'];
    const size = 24;
    for (let y = 0; y < 200; y += size) {
      for (let x = 0; x < 140; x += size) {
        ctx.fillStyle = palette[((x / size) * 3 + (y / size) * 5) % palette.length];
        ctx.fillRect(x, y, size - 2, size - 2);
      }
    }
    ctx.strokeStyle = '#252028';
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
    grad.addColorStop(1, '#26427C');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 192);

    // Crescent moon
    ctx.fillStyle = '#F7ECC2';
    ctx.beginPath();
    ctx.arc(46, 62, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#142654';
    ctx.beginPath();
    ctx.arc(54, 58, 14, 0, Math.PI * 2);
    ctx.fill();

    // Twinkling stars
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

    // Window mullions
    ctx.strokeStyle = '#D9DEE7';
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
  // Banner body with pointed pennant bottom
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

  // Center shield emblem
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
