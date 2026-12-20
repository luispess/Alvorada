/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useCallback, useEffect, useState} from 'react';
import {onAuthStateChanged, signOut, User} from 'firebase/auth';
import {AuthScreen} from './components/AuthScreen';
import {ErrorBoundary} from './components/ErrorBoundary';
import {GameShell} from './components/GameShell';
import {SplashScreen} from './components/SplashScreen';
import {auth} from './lib/firebase';
import {HouseId, normalizeToHouseId, sanitizeDisplayName} from './lib/validation';
import {createInitialGameSave} from './game/data';
import {GameSaveData} from './game/types';
import {loadGameSave, loadLocalGameSave} from './services/gameSaveService';
import {
  buildFallbackProfile,
  ensurePlayerProfile,
  PlayerProfile,
} from './services/playerService';

type AppStage = 'SPLASH' | 'AUTH' | 'GAME';

export default function App() {
  const [stage, setStage] = useState<AppStage>('SPLASH');
  const [splashDone, setSplashDone] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [playerProfile, setPlayerProfile] = useState<PlayerProfile | null>(null);
  const [guestName, setGuestName] = useState<string>('Potter');
  const [gameSave, setGameSave] = useState<GameSaveData | null>(null);

  const loadSessionData = useCallback(
    async (
      user: User,
      preferred?: {displayName?: string; archetype?: HouseId},
    ): Promise<{profile: PlayerProfile; save: GameSaveData}> => {
      let profile: PlayerProfile;
      try {
        profile = await ensurePlayerProfile(user, preferred);
      } catch (error) {
        console.error('Erro ao carregar perfil:', error);
        profile = buildFallbackProfile(user, preferred);
      }
      const house = preferred?.archetype ?? normalizeToHouseId(profile.archetype);
      let save: GameSaveData;
      try {
        save = await loadGameSave(user, house);
      } catch (error) {
        console.error('Erro ao carregar progresso do jogo:', error);
        save = loadLocalGameSave(user.uid, house);
      }
      return {profile, save};
    },
    [],
  );

  // Resolve Firebase session in background while horizontal splash fades in
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        const {profile, save} = await loadSessionData(user);
        setPlayerProfile((prev) => prev ?? profile);
        setGameSave((prev) => prev ?? save);
      } else {
        setPlayerProfile(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadSessionData]);

  // Move smoothly once splash and initial auth check both settle
  useEffect(() => {
    if (!splashDone || !authReady) return;
    if (stage === 'SPLASH') {
      setStage(currentUser && gameSave ? 'GAME' : 'AUTH');
    }
  }, [splashDone, authReady, stage, currentUser, gameSave]);

  const handleSplashComplete = useCallback(() => {
    setSplashDone(true);
    if (authReady) {
      setStage(currentUser && gameSave ? 'GAME' : 'AUTH');
    }
  }, [authReady, currentUser, gameSave]);

  const handleReplaySplash = useCallback(() => {
    setSplashDone(false);
    setStage('SPLASH');
  }, []);

  const handleAuthenticated = useCallback(
    async (
      user: User,
      preferred?: {displayName?: string; archetype?: HouseId},
    ) => {
      setCurrentUser(user);
      const {profile, save} = await loadSessionData(user, preferred);
      setPlayerProfile(profile);
      setGameSave(save);
      setStage('GAME');
    },
    [loadSessionData],
  );

  const handleGuestPlay = useCallback((name: string, house: HouseId) => {
    const clean = sanitizeDisplayName(name) || 'Potter';
    setGuestName(clean);
    const localSave = loadLocalGameSave('guest', house);
    setGameSave({
      ...createInitialGameSave(house),
      ...localSave,
      house,
    });
    setStage('GAME');
  }, []);

  const handleSignOut = useCallback(async () => {
    if (currentUser) {
      await signOut(auth);
    }
    setCurrentUser(null);
    setPlayerProfile(null);
    setGameSave(null);
    setStage('AUTH');
  }, [currentUser]);

  const activeName =
    playerProfile?.displayName ?? currentUser?.displayName ?? guestName;

  return (
    <ErrorBoundary>
      {stage === 'SPLASH' && (
        <SplashScreen key="splash" onComplete={handleSplashComplete} />
      )}

      {stage === 'AUTH' && (
        <AuthScreen
          onReplaySplash={handleReplaySplash}
          onAuthenticated={handleAuthenticated}
          onGuestPlay={handleGuestPlay}
        />
      )}

      {stage === 'GAME' && gameSave && (
        <GameShell
          user={currentUser}
          playerName={activeName}
          initialSave={gameSave}
          onReplaySplash={handleReplaySplash}
          onSignOut={handleSignOut}
        />
      )}
    </ErrorBoundary>
  );
}
