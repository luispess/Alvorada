import {HouseId} from '../lib/validation';
import {GameSaveData} from '../game/types';

export interface NeonPlayer {
  id: string;
  email: string;
  displayName: string;
  house: HouseId;
  authProvider: string;
}

export interface AuthResponse {
  token: string;
  player: NeonPlayer;
  save: GameSaveData;
}

// Keep Bearer token strictly in JS memory (never localStorage)
let sessionToken: string | null = null;

export function setSessionToken(token: string | null): void {
  sessionToken = token;
}

export function getSessionToken(): string | null {
  return sessionToken;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (sessionToken) {
    headers.Authorization = `Bearer ${sessionToken}`;
  }
  const resp = await fetch(url, {...options, headers});
  const data = (await resp.json().catch(() => ({}))) as T & {error?: string; code?: string};
  if (!resp.ok) {
    const err = new Error(data.error ?? 'Falha na comunicação com o servidor.') as Error & {
      code?: string;
      status?: number;
    };
    err.code = data.code;
    err.status = resp.status;
    throw err;
  }
  return data;
}

export async function checkBackendHealth(): Promise<{ok: boolean; dbConfigured: boolean}> {
  try {
    return await apiFetch<{ok: boolean; dbConfigured: boolean}>('/api/health');
  } catch {
    return {ok: false, dbConfigured: false};
  }
}

export async function registerWithNeon(payload: {
  displayName: string;
  email: string;
  password: string;
  house: HouseId;
}): Promise<AuthResponse> {
  const res = await apiFetch<AuthResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setSessionToken(res.token);
  return res;
}

export async function loginWithNeon(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const res = await apiFetch<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setSessionToken(res.token);
  return res;
}

export async function syncGoogleWithNeon(idToken: string, house: HouseId): Promise<AuthResponse> {
  const res = await apiFetch<AuthResponse>('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({idToken, house}),
  });
  setSessionToken(res.token);
  return res;
}

export async function saveGameToNeon(data: GameSaveData): Promise<void> {
  if (!sessionToken) return;
  await apiFetch<{ok: boolean}>('/api/save', {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}
