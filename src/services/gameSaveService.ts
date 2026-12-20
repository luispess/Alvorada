import {User} from 'firebase/auth';
import {doc, getDoc, serverTimestamp, setDoc} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../lib/firebase';
import {HouseId, isHouseId} from '../lib/validation';
import {createInitialGameSave, ROOMS} from '../game/data';
import {GameSaveData, PlacedItem, RoomId} from '../game/types';

const LOCAL_KEY_PREFIX = 'mundo_magico_save_v1_';

function storageKey(uid: string): string {
  return `${LOCAL_KEY_PREFIX}${uid}`;
}

export function loadLocalGameSave(uid: string, fallbackHouse: HouseId): GameSaveData {
  try {
    const raw = window.localStorage.getItem(storageKey(uid));
    if (!raw) return createInitialGameSave(fallbackHouse);
    const parsed = JSON.parse(raw) as Partial<GameSaveData>;
    const house = isHouseId(parsed.house) ? parsed.house : fallbackHouse;
    const base = createInitialGameSave(house);
    const currentRoom: RoomId =
      parsed.currentRoom && parsed.currentRoom in ROOMS ? parsed.currentRoom : base.currentRoom;

    return {
      house,
      coins: typeof parsed.coins === 'number' && parsed.coins >= 0 ? Math.floor(parsed.coins) : base.coins,
      cupPoints:
        typeof parsed.cupPoints === 'number' && parsed.cupPoints >= 0
          ? Math.floor(parsed.cupPoints)
          : base.cupPoints,
      currentRoom,
      avatar: parsed.avatar ? {...base.avatar, ...parsed.avatar} : base.avatar,
      inventory: Array.isArray(parsed.inventory) ? parsed.inventory.slice(0, 60) : base.inventory,
      placedItems: Array.isArray(parsed.placedItems)
        ? (parsed.placedItems as PlacedItem[]).slice(0, 40)
        : base.placedItems,
      completedQuests: Array.isArray(parsed.completedQuests)
        ? parsed.completedQuests.slice(0, 40)
        : base.completedQuests,
    };
  } catch {
    return createInitialGameSave(fallbackHouse);
  }
}

export function writeLocalGameSave(uid: string, data: GameSaveData): void {
  try {
    window.localStorage.setItem(storageKey(uid), JSON.stringify(data));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export async function loadGameSave(
  user: User | null,
  fallbackHouse: HouseId,
  guestId = 'guest',
): Promise<GameSaveData> {
  if (!user) {
    return loadLocalGameSave(guestId, fallbackHouse);
  }

  const localFallback = loadLocalGameSave(user.uid, fallbackHouse);
  const path = `users/${user.uid}/gameState/current`;

  try {
    const snap = await getDoc(doc(db, 'users', user.uid, 'gameState', 'current'));
    if (!snap.exists()) {
      return localFallback;
    }
    const raw = snap.data();
    const house = isHouseId(raw.house) ? raw.house : fallbackHouse;
    const base = createInitialGameSave(house);
    const payload = (raw.payload ?? {}) as Partial<GameSaveData>;
    const currentRoom: RoomId =
      typeof raw.currentRoom === 'string' && raw.currentRoom in ROOMS
        ? (raw.currentRoom as RoomId)
        : base.currentRoom;

    const merged: GameSaveData = {
      house,
      coins: typeof raw.coins === 'number' ? Math.max(0, Math.floor(raw.coins)) : base.coins,
      cupPoints:
        typeof raw.cupPoints === 'number' ? Math.max(0, Math.floor(raw.cupPoints)) : base.cupPoints,
      currentRoom,
      avatar: payload.avatar ? {...base.avatar, ...payload.avatar} : base.avatar,
      inventory: Array.isArray(payload.inventory)
        ? payload.inventory.slice(0, 60).map(String)
        : base.inventory,
      placedItems: Array.isArray(payload.placedItems)
        ? (payload.placedItems as PlacedItem[]).slice(0, 40)
        : base.placedItems,
      completedQuests: Array.isArray(payload.completedQuests)
        ? payload.completedQuests.slice(0, 40).map(String)
        : base.completedQuests,
    };
    writeLocalGameSave(user.uid, merged);
    return merged;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveGameState(
  user: User | null,
  data: GameSaveData,
  guestId = 'guest',
): Promise<void> {
  const uid = user?.uid ?? guestId;
  writeLocalGameSave(uid, data);

  if (!user || !user.emailVerified) {
    return;
  }

  const path = `users/${user.uid}/gameState/current`;
  const boundedCoins = Math.min(999999, Math.max(0, Math.floor(data.coins)));
  const boundedCup = Math.min(999999, Math.max(0, Math.floor(data.cupPoints)));

  try {
    await setDoc(doc(db, 'users', user.uid, 'gameState', 'current'), {
      uid: user.uid,
      house: data.house,
      coins: boundedCoins,
      cupPoints: boundedCup,
      currentRoom: data.currentRoom,
      payload: {
        avatar: data.avatar,
        inventory: data.inventory.slice(0, 60),
        placedItems: data.placedItems.slice(0, 40),
        completedQuests: data.completedQuests.slice(0, 40),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
