import {User} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../lib/firebase';
import {
  ArchetypeId,
  AuthProviderId,
  EMAIL_MAX_LENGTH,
  getArchetypeById,
  isValidArchetype,
  REALM_NAME_MAX_LENGTH,
  sanitizeDisplayName,
} from '../lib/validation';

export interface PlayerProfile {
  uid: string;
  displayName: string;
  archetype: ArchetypeId;
  realmName: string;
  authProvider: AuthProviderId;
  createdAt: Date | null;
  updatedAt: Date | null;
}

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) {
    return value.toDate();
  }
  return null;
}

function inferProvider(user: User): AuthProviderId {
  const usesGoogle = user.providerData.some((p) => p.providerId === 'google.com');
  return usesGoogle ? 'google' : 'password';
}

export function buildFallbackProfile(
  user: User,
  overrides?: {displayName?: string; archetype?: ArchetypeId},
): PlayerProfile {
  const archetype: ArchetypeId = overrides?.archetype ?? 'aventureiro';
  const archetypeMeta = getArchetypeById(archetype);
  const rawName =
    overrides?.displayName ??
    user.displayName ??
    user.email?.split('@')[0] ??
    'Viajante';
  const safeName = sanitizeDisplayName(rawName);
  return {
    uid: user.uid,
    displayName: safeName.length >= 2 ? safeName : 'Viajante',
    archetype,
    realmName: archetypeMeta.realmName.slice(0, REALM_NAME_MAX_LENGTH),
    authProvider: inferProvider(user),
    createdAt: null,
    updatedAt: null,
  };
}

export async function fetchPlayerProfile(userId: string): Promise<PlayerProfile | null> {
  const path = `users/${userId}`;
  try {
    const snap = await getDoc(doc(db, 'users', userId));
    if (!snap.exists()) {
      return null;
    }
    const data = snap.data();
    return {
      uid: String(data.uid ?? userId),
      displayName: String(data.displayName ?? 'Viajante'),
      archetype: isValidArchetype(data.archetype) ? data.archetype : 'aventureiro',
      realmName: String(data.realmName ?? getArchetypeById('aventureiro').realmName),
      authProvider: data.authProvider === 'google' ? 'google' : 'password',
      createdAt: toDate(data.createdAt),
      updatedAt: toDate(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensurePlayerProfile(
  user: User,
  preferred?: {displayName?: string; archetype?: ArchetypeId},
): Promise<PlayerProfile> {
  const existing = await fetchPlayerProfile(user.uid);
  if (existing) {
    if (user.emailVerified && user.email) {
      await syncPlayerPrivateInfo(user);
    }
    return existing;
  }

  // Only verified users may write per hardened firestore.rules
  if (!user.emailVerified) {
    return buildFallbackProfile(user, preferred);
  }

  const profileData = buildFallbackProfile(user, preferred);
  const path = `users/${user.uid}`;
  try {
    await setDoc(doc(db, 'users', user.uid), {
      uid: profileData.uid,
      displayName: profileData.displayName,
      archetype: profileData.archetype,
      realmName: profileData.realmName,
      authProvider: profileData.authProvider,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  await syncPlayerPrivateInfo(user);
  return (await fetchPlayerProfile(user.uid)) ?? profileData;
}

export async function syncPlayerPrivateInfo(user: User): Promise<void> {
  if (!user.emailVerified || !user.email) {
    return;
  }
  const path = `users/${user.uid}/private/info`;
  const cleanEmail = user.email.trim().slice(0, EMAIL_MAX_LENGTH);
  try {
    await setDoc(doc(db, 'users', user.uid, 'private', 'info'), {
      uid: user.uid,
      email: cleanEmail,
      emailVerified: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updatePlayerProfile(
  user: User,
  updates: {displayName: string; archetype: ArchetypeId},
): Promise<PlayerProfile> {
  if (!user.emailVerified) {
    throw new Error('EMAIL_NOT_VERIFIED');
  }

  const cleanName = sanitizeDisplayName(updates.displayName);
  const archetypeMeta = getArchetypeById(updates.archetype);
  const path = `users/${user.uid}`;

  try {
    await updateDoc(doc(db, 'users', user.uid), {
      displayName: cleanName,
      archetype: updates.archetype,
      realmName: archetypeMeta.realmName.slice(0, REALM_NAME_MAX_LENGTH),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return (await fetchPlayerProfile(user.uid)) ?? buildFallbackProfile(user, {
    displayName: cleanName,
    archetype: updates.archetype,
  });
}
