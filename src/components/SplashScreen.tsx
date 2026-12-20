import {useCallback, useEffect, useRef, useState} from 'react';
import {AmbientEmbers} from './AmbientEmbers';
import {BrandCrest} from './BrandCrest';

interface SplashScreenProps {
  onComplete: () => void;
}

const BACKDROP_SRC = '/src/assets/images/mundo_magico_crest_bg_1797736428362.jpg';
const AUTO_ADVANCE_MS = 2800;
const EXIT_FADE_MS = 450;

/**
 * Horizontal landscape company splash intro featuring crest on the left
 * and studio/game lockup on the right with smooth fade-in choreography.
 */
export function SplashScreen({onComplete}: SplashScreenProps) {
  const [isExiting, setIsExiting] = useState(false);
  const [bgFailed, setBgFailed] = useState(false);
  const completedRef = useRef(false);

  const triggerExit = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    setIsExiting(true);
    window.setTimeout(() => {
      onComplete();
    }, EXIT_FADE_MS);
  }, [onComplete]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      triggerExit();
    }, AUTO_ADVANCE_MS);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape') {
        event.preventDefault();
        triggerExit();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [triggerExit]);

  return (
    <main
      onClick={triggerExit}
      className={`relative h-screen w-full overflow-hidden bg-[#0B1220] flex items-center justify-center cursor-pointer ${
        isExiting ? 'animate-screen-exit pointer-events-none' : ''
      }`}
    >
      {!bgFailed && (
        <img
          src={BACKDROP_SRC}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          onError={() => setBgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover opacity-80"
        />
      )}

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(212,168,83,0.08)_0%,rgba(11,18,32,0.45)_45%,rgba(11,18,32,0.92)_100%)]"
      />

      <AmbientEmbers density={26} className="absolute inset-0 w-full h-full opacity-70" />

      {/* Horizontal Landscape Company Lockup */}
      <div className="relative z-10 flex flex-row items-center gap-6 sm:gap-10 px-6 max-w-4xl">
        <div className="animate-splash-logo shrink-0">
          <BrandCrest
            size="lg"
            className="w-24 h-24 sm:w-36 sm:h-36 lg:w-44 lg:h-44"
            alt="Alvorada Studios"
          />
        </div>

        <div className="flex flex-col items-start text-left">
          <h1 className="animate-splash-title font-display text-2xl sm:text-4xl lg:text-5xl font-semibold tracking-[0.12em] text-[#F3F0E8] whitespace-nowrap">
            Alvorada Studios
          </h1>

          <div
            aria-hidden="true"
            className="animate-splash-rule mt-2.5 sm:mt-3.5 h-px w-44 sm:w-64 bg-gradient-to-r from-[#D4A853]/90 via-[#D4A853]/50 to-transparent"
          />

          <p className="animate-splash-subtitle mt-2.5 sm:mt-3 font-display text-xs sm:text-sm lg:text-base tracking-[0.26em] text-[#D4A853] whitespace-nowrap">
            Mundo Mágico · Castelo 3D
          </p>

          <div
            aria-hidden="true"
            className="mt-5 sm:mt-7 h-1 w-48 sm:w-64 rounded-full bg-[#F3F0E8]/12 overflow-hidden"
          >
            <div className="animate-splash-progress h-full w-full bg-[#D4A853]" />
          </div>
        </div>
      </div>

      {/* Horizontal bottom-right skip control */}
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          triggerExit();
        }}
        className="absolute bottom-4 right-6 z-10 px-4 py-1.5 text-xs font-medium tracking-[0.1em] text-[#B2BDD0] hover:text-[#F3F0E8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        Pular abertura
      </button>
    </main>
  );
}
