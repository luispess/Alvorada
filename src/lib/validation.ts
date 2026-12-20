/**
 * Validation constants synced verbatim with firebase-blueprint.json
 * and firestore.rules for Mundo Mágico.
 */

export const UID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const UID_MAX_LENGTH = 128;

export const DISPLAY_NAME_MIN_LENGTH = 2;
export const DISPLAY_NAME_MAX_LENGTH = 32;

export const REALM_NAME_MIN_LENGTH = 2;
export const REALM_NAME_MAX_LENGTH = 48;

export const EMAIL_MAX_LENGTH = 254;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const PASSWORD_MIN_LENGTH = 6;

export type HouseId = 'grifinoria' | 'sonserina' | 'corvinal' | 'lufalufa';
export type LegacyArchetypeId = 'guardiao' | 'alquimista' | 'bardo' | 'aventureiro';
export type ArchetypeId = HouseId | LegacyArchetypeId;
export type AuthProviderId = 'google' | 'password';

export interface HouseMeta {
  id: HouseId;
  label: string;
  realmName: string;
  primaryHex: string;
  secondaryHex: string;
  badgeBg: string;
  badgeText: string;
  summary: string;
}

export const HOUSE_OPTIONS: readonly HouseMeta[] = [
  {
    id: 'grifinoria',
    label: 'Grifinória',
    realmName: 'Torre da Grifinória',
    primaryHex: '#9E2A2B',
    secondaryHex: '#E0B24C',
    badgeBg: '#9E2A2B',
    badgeText: '#F8EED6',
    summary: 'Coragem, bravura e espírito destemido.',
  },
  {
    id: 'sonserina',
    label: 'Sonserina',
    realmName: 'Sala da Sonserina',
    primaryHex: '#1F6E4A',
    secondaryHex: '#BFC9CE',
    badgeBg: '#1F6E4A',
    badgeText: '#E6F5EC',
    summary: 'Ambição, astúcia e nobreza clássica.',
  },
  {
    id: 'corvinal',
    label: 'Corvinal',
    realmName: 'Torre da Corvinal',
    primaryHex: '#254E8F',
    secondaryHex: '#C69E5B',
    badgeBg: '#254E8F',
    badgeText: '#E7F0FC',
    summary: 'Sabedoria, curiosidade e intelecto.',
  },
  {
    id: 'lufalufa',
    label: 'Lufa-Lufa',
    realmName: 'Toca da Lufa-Lufa',
    primaryHex: '#C89B2B',
    secondaryHex: '#1E242E',
    badgeBg: '#C89B2B',
    badgeText: '#1A160B',
    summary: 'Lealdade, gentileza e dedicação.',
  },
] as const;

export const ARCHETYPE_OPTIONS = HOUSE_OPTIONS;

export const HOUSE_IDS: readonly HouseId[] = ['grifinoria', 'sonserina', 'corvinal', 'lufalufa'];

export function isHouseId(value: unknown): value is HouseId {
  return typeof value === 'string' && HOUSE_IDS.includes(value as HouseId);
}

export function normalizeToHouseId(value: unknown): HouseId {
  if (isHouseId(value)) return value;
  switch (value) {
    case 'guardiao':
      return 'grifinoria';
    case 'alquimista':
      return 'sonserina';
    case 'bardo':
      return 'corvinal';
    case 'aventureiro':
    default:
      return 'lufalufa';
  }
}

export function getHouseById(id: ArchetypeId | string): HouseMeta {
  const houseId = normalizeToHouseId(id);
  return HOUSE_OPTIONS.find((item) => item.id === houseId) ?? HOUSE_OPTIONS[0];
}

export const getArchetypeById = getHouseById;

export function isValidArchetype(value: unknown): value is ArchetypeId {
  return (
    isHouseId(value) ||
    value === 'guardiao' ||
    value === 'alquimista' ||
    value === 'bardo' ||
    value === 'aventureiro'
  );
}

export function sanitizeDisplayName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, DISPLAY_NAME_MAX_LENGTH);
}

export function validateDisplayName(raw: string): string | null {
  const cleaned = sanitizeDisplayName(raw);
  if (cleaned.length < DISPLAY_NAME_MIN_LENGTH) {
    return `O nome precisa ter pelo menos ${DISPLAY_NAME_MIN_LENGTH} caracteres.`;
  }
  if (cleaned.length > DISPLAY_NAME_MAX_LENGTH) {
    return `O nome pode ter no máximo ${DISPLAY_NAME_MAX_LENGTH} caracteres.`;
  }
  return null;
}

export function validateEmail(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned) {
    return 'Informe seu endereço de e-mail.';
  }
  if (cleaned.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(cleaned)) {
    return 'Informe um e-mail válido.';
  }
  return null;
}

export function validatePassword(raw: string): string | null {
  if (!raw) {
    return 'Informe sua senha.';
  }
  if (raw.length < PASSWORD_MIN_LENGTH) {
    return `A senha deve ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`;
  }
  return null;
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3;
  label: string;
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  if (!password) {
    return {score: 0, label: 'Mín. 6 caracteres'};
  }
  let points = 0;
  if (password.length >= 6) points += 1;
  if (password.length >= 10) points += 1;
  if (/[A-Z]/.test(password) && /[0-9]/.test(password)) points += 1;
  if (/[^a-zA-Z0-9]/.test(password)) points += 1;

  if (points <= 1) return {score: 1, label: 'Fraca'};
  if (points === 2) return {score: 2, label: 'Média'};
  return {score: 3, label: 'Forte'};
}
