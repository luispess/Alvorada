import {HouseId} from '../lib/validation';

export type RoomId =
  | 'patio'
  | 'salao_principal'
  | 'torre_feiticos'
  | 'biblioteca'
  | 'masmorras'
  | 'beco_diagonal'
  | 'sala_comunal'
  | 'quadribol';

export type FurnitureKind =
  | 'fountain'
  | 'bookshelf'
  | 'desk'
  | 'table'
  | 'feast_table'
  | 'cauldron'
  | 'cauldron_big'
  | 'fireplace'
  | 'candelabra'
  | 'armor'
  | 'bed'
  | 'armchair'
  | 'chair'
  | 'rug'
  | 'chest'
  | 'plant'
  | 'trunk'
  | 'mandrake'
  | 'book_stack'
  | 'shop_olivaras'
  | 'shop_malkin'
  | 'shop_florean'
  | 'quidditch_hoops'
  | 'snitch'
  | 'broom_rack'
  | 'potion_rack';

export interface AvatarLook {
  skin: string;
  hairColor: string;
  hairStyle: 'short' | 'long' | 'bun' | 'curly';
  robeColor: string;
  hat: 'none' | 'wizard' | 'beanie';
  glasses: boolean;
  scarf: boolean;
  wandColor: string;
}

export interface RoomProp {
  id: string;
  kind: FurnitureKind;
  x: number;
  z: number;
  rot?: number; // 0, 1, 2, 3 quarter turns
  color?: string;
  label?: string;
  action?: 'brew' | 'study' | 'wish' | 'snitch' | 'shop_wands' | 'shop_robes' | 'shop_sweets';
  solid?: boolean;
  radius?: number;
}

export interface RoomPortal {
  id: string;
  label: string;
  targetRoom: RoomId;
  x: number;
  z: number;
  color: string;
  isFloo?: boolean;
}

export interface NpcConfig {
  id: string;
  name: string;
  role: string;
  x: number;
  z: number;
  facing: number;
  look: AvatarLook;
  lines: string[];
  questId?: string;
  action?: 'shop_wands' | 'shop_robes' | 'shop_sweets' | 'open_journal' | 'brew_lesson' | 'spell_lesson' | 'library_lesson';
}

export interface WallBanner {
  wall: 'back' | 'left';
  offset: number;
  house: HouseId;
}

export interface WallWindow {
  wall: 'back' | 'left';
  offset: number;
  stained?: boolean;
}

export interface RoomDef {
  id: RoomId;
  title: string;
  subtitle: string;
  width: number;
  depth: number;
  wallHeight: number;
  isOutdoor?: boolean;
  floorStyle: 'sandstone' | 'wood' | 'dark_wood' | 'dungeon' | 'stone' | 'grass';
  wallStyle: 'sandstone' | 'stone_light' | 'wood_panel' | 'dungeon' | 'house' | 'open';
  bgHex: string;
  spawn: {x: number; z: number};
  windows: WallWindow[];
  banners: WallBanner[];
  props: RoomProp[];
  portals: RoomPortal[];
  npcs: NpcConfig[];
  useHouseTheme?: boolean;
}

export interface CatalogItem {
  id: string;
  kind: FurnitureKind;
  name: string;
  category: 'moveis' | 'magia' | 'decoracao';
  price: number;
  color?: string;
  solid?: boolean;
  description: string;
}

export interface PlacedItem {
  instanceId: string;
  itemId: string;
  x: number;
  z: number;
  rot: number;
}

export interface QuestDef {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  room: RoomId;
  targetName: string;
  rewardCoins: number;
  rewardCup: number;
}

export interface ChatBubbleEntry {
  id: string;
  senderId: string; // 'player' or npc.id
  senderName: string;
  text: string;
  createdAt: number;
  isPlayer: boolean;
}

export interface GameSaveData {
  house: HouseId;
  coins: number;
  cupPoints: number;
  currentRoom: RoomId;
  avatar: AvatarLook;
  inventory: string[];
  placedItems: PlacedItem[];
  completedQuests: string[];
}

export interface ProjectedLabel {
  id: string;
  kind: 'player' | 'npc' | 'portal' | 'action' | 'bubble';
  text: string;
  subtext?: string;
  isFloo?: boolean;
  isPlayer?: boolean;
  color?: string;
  x: number;
  y: number;
  visible: boolean;
}
