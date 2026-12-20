/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useCallback, useEffect, useState} from 'react';
import {signOut} from 'firebase/auth';
import {AuthScreen} from './components/AuthScreen';
import {ErrorBoundary} from './components/ErrorBoundary';
import {GameShell} from './components/GameShell';
import {LandscapeGuard} from './components/LandscapeGuard';
import {SplashScreen} from './components/SplashScreen';
import {auth} from './lib/firebase';
import {HouseId, sanitizeDisplayName} from './lib/validation';
import {createInitialGameSave} from './game/data';
import {GameSaveData} from './game/types';
import {
  AuthResponse,
  checkBackendHealth,
  NeonPlayer,
  setSessionToken,
} from './services/apiClient';
import {loadLocalGameSave} from './services/gameSaveService';

type AppStage = 'SPLASH' | 'AUTH' | 'GAME';

export default function App() {
  const [stage, setStage] = useState<AppStage>('SPLASH');
  const [splashDone, setSplashDone] = useState(false);
  const [dbConfigured, setDbConfigured] = useState(true);
  const [neonPlayer, setNeonPlayer] = useState<NeonPlayer | null>(null);
  const [guestName, setGuestName] = useState<string>('Potter');
  const [gameSave, setGameSave] = useState<GameSaveData | null>(null);

  useEffect(() => {
    void checkBackendHealth().then((status) => {
      setDbConfigured(status.dbConfigured);
    });
  }, []);

  useEffect(() => {
    if (!splashDone) return;
    if (stage === 'SPLASH') {
      setStage(gameSave ? 'GAME' : 'AUTH');
    }
  }, [splashDone, stage, gameSave]);

  const handleSplashComplete = useCallback(() => {
    setSplashDone(true);
    setStage(gameSave ? 'GAME' : 'AUTH');
  }, [gameSave]);

  const handleReplaySplash = useCallback(() => {
    setSplashDone(false);
    setStage('SPLASH');
  }, []);

  const handleNeonAuthenticated = useCallback((res: AuthResponse) => {
    setNeonPlayer(res.player);
    setGameSave(res.save);
    setStage('GAME');
  }, []);

  const handleGuestPlay = useCallback((name: string, house: HouseId) => {
    const clean = sanitizeDisplayName(name) || 'Potter';
    setSessionToken(null);
    setNeonPlayer(null);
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
    setSessionToken(null);
    setNeonPlayer(null);
    setGameSave(null);
    try {
      await signOut(auth);
    } catch {
      // Ignore if not signed into Firebase popup
    }
    setStage('AUTH');
  }, []);

  const activeName = neonPlayer?.displayName ?? guestName;
  const activeId = neonPlayer?.id ?? 'guest';

  return (
    <ErrorBoundary>
      <LandscapeGuard>
        {stage === 'SPLASH' && (
          <SplashScreen key="splash" onComplete={handleSplashComplete} />
        )}

        {stage === 'AUTH' && (
          <AuthScreen
            dbConfigured={dbConfigured}
            onReplaySplash={handleReplaySplash}
            onNeonAuthenticated={handleNeonAuthenticated}
            onGuestPlay={handleGuestPlay}
          />
        )}

        {stage === 'GAME' && gameSave && (
          <GameShell
            playerId={activeId}
            playerName={activeName}
            isNeonSession={Boolean(neonPlayer)}
            initialSave={gameSave}
            onReplaySplash={handleReplaySplash}
            onSignOut={handleSignOut}
          />
        )}
      </LandscapeGuard>
    </ErrorBoundary>
  );
}
